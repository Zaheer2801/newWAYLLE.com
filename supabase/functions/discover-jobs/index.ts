import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { geminiCompleteJSON } from '../_shared/gemini.ts';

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

interface JobPreferencesRow {
  target_roles: string[];
  experience_years: number | null;
  employment_types: string[];
  work_authorization: string;
  locations: string[];
}

const WORK_AUTH_INSTRUCTIONS: Record<string, string> = {
  us_citizen_gc: 'The candidate is a US Citizen / Green Card holder and cannot take roles that explicitly require a different, more specific clearance the candidate would not hold. If a posting mentions "no sponsorship" or "must be authorized to work without sponsorship," that is fine for this candidate — include it.',
  need_sponsorship: 'The candidate WILL need future visa sponsorship. If a posting explicitly states "no sponsorship available," "must not require sponsorship," or similar, EXCLUDE it. If sponsorship isn\'t mentioned, include it normally.',
  visa_no_sponsorship_needed: 'The candidate is on a valid visa and does not need any future sponsorship — treat this the same as no restriction.',
  no_restriction: 'No work-authorization restriction to apply.',
};

function buildListingPrompt(prefs: JobPreferencesRow): string {
  const rolesList = prefs.target_roles.map((r) => `"${r}"`).join(', ');
  const parts: string[] = [
    `You are extracting job postings from a company's career page that match this candidate's profile:`,
    `- Target roles (match ANY of these, including close title variants and reasonable seniority adjustments): ${rolesList}`,
  ];
  if (prefs.experience_years != null) {
    parts.push(`- Years of experience: ${prefs.experience_years}. Skip postings clearly mismatched on seniority (e.g. an Entry Level/New Grad posting for a candidate with 10+ years, or a Staff/Principal/Director posting for a candidate with 1 year), but don't be overly strict — when a posting's level isn't stated, include it.`);
  }
  if (prefs.employment_types.length > 0) {
    parts.push(`- Employment type(s) wanted: ${prefs.employment_types.join(', ')}. If a posting's type is evident from its title or nearby text and doesn't match any of these, exclude it. If not evident, include it.`);
  }
  if (prefs.locations.length > 0) {
    parts.push(`- Preferred location(s): ${prefs.locations.join(', ')}. If a posting's location is evident and clearly doesn't match any of these (and isn't remote, when remote is acceptable), exclude it. If location isn't evident from the page, include it.`);
  }
  parts.push(`- Work authorization: ${WORK_AUTH_INSTRUCTIONS[prefs.work_authorization] || WORK_AUTH_INSTRUCTIONS.no_restriction}`);
  parts.push(`
Return a JSON array where each item has:
- title: the job title (string)
- url: the absolute URL to that specific job posting, if present in the page content (string, empty string if not determinable)

Do not include navigation links, category headers, or unrelated content. If nothing on the page matches, return an empty array.
Return ONLY a valid JSON array, no markdown or other formatting.`);
  return parts.join('\n');
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // This function is meant to run only on the pg_cron schedule (see
    // supabase/migrations/20260709130000_schedule_job_discovery_cron.sql),
    // not be callable by arbitrary internet clients — each run burns paid
    // Firecrawl/Gemini quota across the whole company watchlist. verify_jwt
    // is off for this function (supabase/config.toml) so pg_cron can call it
    // with no user session, so the caller is instead checked against a
    // shared secret only pg_cron and this function know.
    const CRON_SECRET = Deno.env.get("CRON_SECRET");
    if (!CRON_SECRET) throw new Error("CRON_SECRET is not configured");
    if (req.headers.get("x-cron-secret") !== CRON_SECRET) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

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
    const preferencesCache = new Map<string, JobPreferencesRow | null>();

    for (const company of companies ?? []) {
      try {
        let prefs = preferencesCache.get(company.user_id);
        if (prefs === undefined) {
          const { data: prefsRow } = await admin
            .from('job_preferences')
            .select('target_roles, experience_years, employment_types, work_authorization, locations')
            .eq('user_id', company.user_id)
            .maybeSingle();
          prefs = (prefsRow && prefsRow.target_roles?.length > 0) ? prefsRow as JobPreferencesRow : null;
          preferencesCache.set(company.user_id, prefs);
        }
        if (!prefs) {
          // No preferences set — skip rather than dump the entire career page,
          // but still mark it scraped so it doesn't retry every cron cycle.
          await admin.from('tracked_companies').update({ last_scraped_at: new Date().toISOString() }).eq('id', company.id);
          results.push({ company: company.company_name, newJobs: 0, error: 'no job preferences set for this user' });
          continue;
        }

        const markdown = await scrapeCareerPage(company.career_page_url, FIRECRAWL_API_KEY);
        if (!markdown || markdown.trim().length < 50) {
          results.push({ company: company.company_name, newJobs: 0, error: 'scrape failed or empty' });
          continue;
        }

        let listings: { title?: string; url?: string }[] = [];
        try {
          const parsed = await geminiCompleteJSON<unknown>(GEMINI_API_KEY, "gemini-2.5-flash-lite", [
            { role: "system", content: buildListingPrompt(prefs) },
            { role: "user", content: markdown.substring(0, 50000) },
          ], { fallbackModel: "gemini-2.5-flash" });
          if (Array.isArray(parsed)) listings = parsed as { title?: string; url?: string }[];
        } catch (err) {
          console.error(`Failed to get listings for ${company.company_name}:`, err);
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
