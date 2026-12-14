import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GEMINI_FLASH_MODEL, GEMINI_LITE_MODEL, geminiCompleteWithFallback } from '../_shared/gemini.ts';
import { scrapeUrlMarkdown, searchFirecrawl, type FirecrawlSearchResult } from '../_shared/firecrawl.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Common third-party ATS domains are a strong signal a search result IS the
// real career page, even when the company's own domain isn't obvious.
const ATS_HINTS = ['greenhouse.io', 'lever.co', 'myworkdayjobs.com', 'ashbyhq.com', 'smartrecruiters.com', 'workable.com', 'bamboohr.com', 'icims.com', 'jobvite.com'];

async function looksLikeCareerPage(markdown: string, geminiKey: string): Promise<boolean> {
  if (!markdown || markdown.trim().length < 100) return false;
  try {
    const content = await geminiCompleteWithFallback(geminiKey, GEMINI_LITE_MODEL, [
      {
        role: "system",
        content: `You are checking whether a scraped web page is a company careers/jobs listing page (i.e. it lists one or more actual open job postings with titles, or is clearly the entry point to a job board). Reply with ONLY the single word "yes" or "no".`,
      },
      { role: "user", content: markdown.substring(0, 8000) },
    ], { fallbackModel: GEMINI_FLASH_MODEL });
    return content.trim().toLowerCase().startsWith('yes');
  } catch (err) {
    console.error('Validation classification error:', err);
    return false;
  }
}

function rankCandidates(companyName: string, results: FirecrawlSearchResult[]): FirecrawlSearchResult[] {
  const nameWords = companyName.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  return [...results].sort((a, b) => scoreCandidate(b, nameWords) - scoreCandidate(a, nameWords));
}

function scoreCandidate(r: FirecrawlSearchResult, nameWords: string[]): number {
  const url = r.url.toLowerCase();
  let score = 0;
  if (ATS_HINTS.some((h) => url.includes(h))) score += 3;
  if (url.includes('career')) score += 2;
  if (url.includes('job')) score += 1;
  if (nameWords.some((w) => url.includes(w))) score += 2;
  return score;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(authHeader.replace('Bearer ', ''));
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }

    const { companyName } = await req.json();
    if (!companyName || typeof companyName !== 'string') {
      return new Response(JSON.stringify({ error: 'companyName is required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!FIRECRAWL_API_KEY) throw new Error("FIRECRAWL_API_KEY is not configured");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

    const results = await searchFirecrawl(`${companyName} careers jobs`, FIRECRAWL_API_KEY, 6);
    if (results.length === 0) {
      return new Response(JSON.stringify({ resolved: false, reason: 'No search results found. Add the career page URL manually.' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const ranked = rankCandidates(companyName, results).slice(0, 3);
    for (const candidate of ranked) {
      const { markdown } = await scrapeUrlMarkdown(candidate.url, FIRECRAWL_API_KEY, { waitFor: 4000, timeoutMs: 15000 });
      const isCareerPage = await looksLikeCareerPage(markdown, GEMINI_API_KEY);
      if (isCareerPage) {
        return new Response(JSON.stringify({ resolved: true, careerPageUrl: candidate.url }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }

    return new Response(JSON.stringify({ resolved: false, reason: `Couldn't confirm a real careers page for "${companyName}". Add the URL manually.` }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error("resolve-career-page error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
