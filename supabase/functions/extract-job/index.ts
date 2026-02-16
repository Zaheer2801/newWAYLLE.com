import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // Auth check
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

    const { text, url } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    let jobText = text || "";

    // If URL provided, scrape the actual page content using Firecrawl
    if (url && !text) {
      try { new URL(url); } catch { 
        return new Response(JSON.stringify({ error: "Invalid URL format." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");
      if (FIRECRAWL_API_KEY) {
        const maxAttempts = 2;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          console.log(`Scraping URL with Firecrawl (attempt ${attempt}):`, url);
          try {
            const scrapeRes = await fetch('https://api.firecrawl.dev/v1/scrape', {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${FIRECRAWL_API_KEY}`,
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
                jobText = markdown;
                console.log("Successfully scraped job page, content length:", markdown.length);
                break;
              } else {
                console.warn(`Attempt ${attempt}: Scraped content too short (${markdown.length} chars)`);
              }
            } else {
              console.warn(`Attempt ${attempt}: Firecrawl scrape failed with status ${scrapeRes.status}`);
              // Consume body to avoid leak
              await scrapeRes.text();
            }
          } catch (scrapeErr) {
            console.error(`Attempt ${attempt}: Firecrawl error:`, scrapeErr);
          }

          if (attempt < maxAttempts) {
            console.log("Retrying in 2 seconds...");
            await new Promise(r => setTimeout(r, 2000));
          }
        }

        if (!jobText || jobText.trim().length < 10) {
          return new Response(JSON.stringify({ error: "Could not scrape the job page. Please paste the job description text instead." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      } else {
        console.warn("FIRECRAWL_API_KEY not set, falling back to URL hint");
        jobText = `Extract job details from this job posting URL: ${url}`;
      }
    }

    if (!jobText || jobText.trim().length < 10) {
      return new Response(JSON.stringify({ error: "Please provide job description text or a URL." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Limit input size
    if (jobText.length > 50000) {
      jobText = jobText.substring(0, 50000);
    }

    const systemPrompt = `You are a job description parser. Extract structured information from the provided job description text. Return a JSON object with these fields:
- title: job title (string)
- company: company name (string)
- location: job location (string)
- requirements: array of requirement strings
- responsibilities: array of responsibility strings
- skills: array of individual skill/technology keywords (e.g., "React", "Python", "AWS")
- rawText: the original text (truncated to 2000 chars max)

Be thorough in extracting skills - include programming languages, frameworks, tools, soft skills, and methodologies mentioned.
Return ONLY valid JSON, no markdown or other formatting.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: jobText },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited. Please try again in a moment." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const aiData = await response.json();
    const content = aiData.choices?.[0]?.message?.content || "";

    let parsed;
    try {
      const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
      const jsonStr = jsonMatch ? jsonMatch[1].trim() : content.trim();
      parsed = JSON.parse(jsonStr);
    } catch {
      console.error("Failed to parse AI response:", content);
      parsed = {
        title: "Unknown Title",
        company: "Unknown Company",
        location: "Not specified",
        requirements: [],
        responsibilities: [],
        skills: [],
        rawText: jobText.substring(0, 2000),
      };
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("extract-job error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
