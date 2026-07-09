import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { geminiComplete, GeminiError } from '../_shared/gemini.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function scrapeCompanySite(url: string, firecrawlKey: string): Promise<string> {
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    console.log(`Scraping company site with Firecrawl (attempt ${attempt}):`, url);
    try {
      const scrapeRes = await fetch('https://api.firecrawl.dev/v1/scrape', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${firecrawlKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: url.trim(),
          formats: ['markdown'],
          onlyMainContent: true,
          waitFor: 8000,
        }),
      });

      if (scrapeRes.ok) {
        const scrapeData = await scrapeRes.json();
        const markdown = scrapeData.data?.markdown || scrapeData.markdown || '';
        if (markdown.length > 100) {
          console.log("Successfully scraped company site, content length:", markdown.length);
          return markdown;
        }
        console.warn(`Attempt ${attempt}: Scraped content too short (${markdown.length} chars)`);
      } else {
        console.warn(`Attempt ${attempt}: Firecrawl scrape failed with status ${scrapeRes.status}`);
        await scrapeRes.text();
      }
    } catch (scrapeErr) {
      console.error(`Attempt ${attempt}: Firecrawl error:`, scrapeErr);
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  return '';
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { companyUrl } = await req.json();
    if (!companyUrl || typeof companyUrl !== 'string') {
      return new Response(JSON.stringify({ error: 'companyUrl is required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    let normalizedUrl: string;
    try {
      normalizedUrl = new URL(companyUrl.trim()).toString();
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid URL format.' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Service role: shared cache table has no client write policy, and reads
    // here need to see the cache regardless of who populated it.
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: cached } = await admin
      .from('company_profiles')
      .select('*')
      .eq('company_url', normalizedUrl)
      .maybeSingle();
    if (cached) {
      return new Response(JSON.stringify(cached), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");
    const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");

    let siteText = '';
    if (FIRECRAWL_API_KEY) {
      siteText = await scrapeCompanySite(normalizedUrl, FIRECRAWL_API_KEY);
    }
    if (!siteText || siteText.trim().length < 50) {
      return new Response(JSON.stringify({ error: "Could not read the company website. Try a different URL." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (siteText.length > 50000) siteText = siteText.substring(0, 50000);

    const systemPrompt = `You are analyzing a company's website to extract information useful for writing a job application cover letter. Return a JSON object with these fields:
- companyName: the company's name (string)
- mission: the company's stated mission or purpose, in 1-2 sentences (string, empty string if not found)
- culture: notable culture/values themes mentioned (string, empty string if not found)
- products: brief description of what the company builds/sells (string, empty string if not found)

Return ONLY valid JSON, no markdown or other formatting.`;

    let content: string;
    try {
      content = await geminiComplete(GEMINI_API_KEY, "gemini-2.5-flash-lite", [
        { role: "system", content: systemPrompt },
        { role: "user", content: siteText },
      ]);
    } catch (err) {
      if (err instanceof GeminiError) {
        console.error("Gemini API error:", err.status, err.message);
        if (err.status === 429) {
          return new Response(JSON.stringify({ error: "Rate limited. Please try again in a moment." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
      throw err;
    }

    let parsed: { companyName?: string; mission?: string; culture?: string; products?: string };
    try {
      const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
      const jsonStr = jsonMatch ? jsonMatch[1].trim() : content.trim();
      parsed = JSON.parse(jsonStr);
    } catch {
      console.error("Failed to parse AI response:", content);
      return new Response(JSON.stringify({ error: "Failed to extract company info. Try again." }), { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Upsert (not insert): two users hitting an uncached URL concurrently would
    // otherwise race on the UNIQUE(company_url) constraint.
    const { data: saved, error: saveError } = await admin
      .from('company_profiles')
      .upsert({
        company_url: normalizedUrl,
        company_name: parsed.companyName || null,
        mission: parsed.mission || null,
        culture: parsed.culture || null,
        products: parsed.products || null,
      }, { onConflict: 'company_url' })
      .select('*')
      .single();
    if (saveError) throw saveError;

    return new Response(JSON.stringify(saved), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("extract-company-info error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
