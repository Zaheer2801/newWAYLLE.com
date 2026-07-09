import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { geminiComplete } from '../_shared/gemini.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Companies aren't re-scraped more often than this, to keep Firecrawl spend
// proportional to watchlist size rather than cron frequency.
const RESCRAPE_INTERVAL_HOURS = 12;

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function scrapeCareerPage(url: string, firecrawlKey: string): Promise<string> {
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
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
        if (markdown.length > 100) return markdown;
        console.warn(`Attempt ${attempt}: scraped content too short for ${url}`);
      } else {
        console.warn(`Attempt ${attempt}: Firecrawl scrape failed with status ${scrapeRes.status} for ${url}`);
        await scrapeRes.text();
      }
    } catch (err) {
      console.error(`Attempt ${attempt}: Firecrawl error for ${url}:`, err);
    }
    if (attempt < maxAttempts) await new Promise((r) => setTimeout(r, 2000));
  }
  return '';
}

function buildListingPrompt(roleKeywords: string): string {
  return `You are extracting job postings from a company's career page that match a specific role the user is looking for: "${roleKeywords}".

Return a JSON array where each item has:
- title: the job title (string)
- url: the absolute URL to that specific job posting, if present in the page content (string, empty string if not determinable)

Rules:
- Only include postings whose title or evident focus reasonably matches "${roleKeywords}" (same discipline/seniority family — be reasonably inclusive of close variants, e.g. "Software Engineer" also matches "Senior Software Engineer" or "Backend Software Engineer", but exclude clearly unrelated roles like Sales or Legal).
- Do not include navigation links, category headers, or unrelated content.
- If nothing on the page matches, return an empty array.
Return ONLY a valid JSON array, no markdown or other formatting.`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");
    if (!FIRECRAWL_API_KEY) throw new Error("FIRECRAWL_API_KEY is not configured");

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const staleBefore = new Date(Date.now() - RESCRAPE_INTERVAL_HOURS * 60 * 60 * 1000).toISOString();
    const { data: companies, error: companiesError } = await admin
      .from('tracked_companies')
      .select('*')
      .or(`last_scraped_at.is.null,last_scraped_at.lt.${staleBefore}`);
    if (companiesError) throw companiesError;

    let totalNewJobs = 0;
    const results: { company: string; newJobs: number; error?: string }[] = [];

    for (const company of companies ?? []) {
      try {
        const markdown = await scrapeCareerPage(company.career_page_url, FIRECRAWL_API_KEY);
        if (!markdown || markdown.trim().length < 50) {
          results.push({ company: company.company_name, newJobs: 0, error: 'scrape failed or empty' });
          continue;
        }

        const roleKeywords = (company.role_keywords || '').trim();
        if (!roleKeywords) {
          // No role specified (e.g. a row added before this field existed) —
          // skip rather than dump the entire career page, but still mark it
          // scraped so it doesn't retry every cron cycle.
          await admin.from('tracked_companies').update({ last_scraped_at: new Date().toISOString() }).eq('id', company.id);
          results.push({ company: company.company_name, newJobs: 0, error: 'no role_keywords set — edit this company to add one' });
          continue;
        }

        const content = await geminiComplete(GEMINI_API_KEY, "gemini-2.5-flash-lite", [
          { role: "system", content: buildListingPrompt(roleKeywords) },
          { role: "user", content: markdown.substring(0, 50000) },
        ]);

        let listings: { title?: string; url?: string }[] = [];
        try {
          const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
          const jsonStr = jsonMatch ? jsonMatch[1].trim() : content.trim();
          const parsed = JSON.parse(jsonStr);
          if (Array.isArray(parsed)) listings = parsed;
        } catch {
          console.error(`Failed to parse listings for ${company.company_name}:`, content);
        }

        let newJobsForCompany = 0;
        for (const listing of listings) {
          if (!listing.title || !listing.url) continue;
          const contentHash = await sha256Hex(`${listing.title}|${listing.url}`);
          const { error: insertError } = await admin
            .from('discovered_jobs')
            .insert({
              tracked_company_id: company.id,
              title: listing.title,
              url: listing.url,
              content_hash: contentHash,
            });
          // Unique violation on (tracked_company_id, url) means it's already known — expected, not an error.
          if (!insertError) newJobsForCompany += 1;
        }

        await admin
          .from('tracked_companies')
          .update({ last_scraped_at: new Date().toISOString() })
          .eq('id', company.id);

        totalNewJobs += newJobsForCompany;
        results.push({ company: company.company_name, newJobs: newJobsForCompany });
      } catch (err) {
        console.error(`Error processing ${company.company_name}:`, err);
        results.push({ company: company.company_name, newJobs: 0, error: err instanceof Error ? err.message : 'unknown error' });
      }
    }

    return new Response(JSON.stringify({ companiesProcessed: companies?.length ?? 0, totalNewJobs, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("discover-jobs error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
