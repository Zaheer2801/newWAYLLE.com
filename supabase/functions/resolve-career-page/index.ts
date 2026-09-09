import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { geminiCompleteWithFallback } from '../_shared/gemini.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Common third-party ATS domains are a strong signal a search result IS the
// real career page, even when the company's own domain isn't obvious.
const ATS_HINTS = ['greenhouse.io', 'lever.co', 'myworkdayjobs.com', 'ashbyhq.com', 'smartrecruiters.com', 'workable.com', 'bamboohr.com', 'icims.com', 'jobvite.com'];

interface SearchResult {
  url: string;
  title?: string;
  description?: string;
}

async function firecrawlSearch(query: string, firecrawlKey: string): Promise<SearchResult[]> {
  try {
    const res = await fetch('https://api.firecrawl.dev/v1/search', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${firecrawlKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, limit: 6 }),
    });
    if (!res.ok) {
      console.warn('Firecrawl search failed with status', res.status, await res.text());
      return [];
    }
    const json = await res.json();
    // Defensive: Firecrawl's search response shape has shifted between API
    // versions (flat `data` array vs `data.web`). Handle both.
    const raw = Array.isArray(json.data) ? json.data : (json.data?.web ?? []);
    return raw
      .map((r: any) => ({ url: r.url, title: r.title, description: r.description }))
      .filter((r: SearchResult) => !!r.url);
  } catch (err) {
    console.error('Firecrawl search error:', err);
    return [];
  }
}

async function scrapeForValidation(url: string, firecrawlKey: string): Promise<string> {
  try {
    const res = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${firecrawlKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: url.trim(), formats: ['markdown'], onlyMainContent: true, waitFor: 6000 }),
    });
    if (!res.ok) {
      await res.text();
      return '';
    }
    const data = await res.json();
    return data.data?.markdown || data.markdown || '';
  } catch (err) {
    console.error('Validation scrape error for', url, err);
    return '';
  }
}

async function looksLikeCareerPage(markdown: string, geminiKey: string): Promise<boolean> {
  if (!markdown || markdown.trim().length < 100) return false;
  try {
    const content = await geminiCompleteWithFallback(geminiKey, "gemini-2.5-flash-lite", [
      {
        role: "system",
        content: `You are checking whether a scraped web page is a company careers/jobs listing page (i.e. it lists one or more actual open job postings with titles, or is clearly the entry point to a job board). Reply with ONLY the single word "yes" or "no".`,
      },
      { role: "user", content: markdown.substring(0, 8000) },
    ], { fallbackModel: "gemini-2.5-flash" });
    return content.trim().toLowerCase().startsWith('yes');
  } catch (err) {
    console.error('Validation classification error:', err);
    return false;
  }
}

function rankCandidates(companyName: string, results: SearchResult[]): SearchResult[] {
  const nameWords = companyName.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  return [...results].sort((a, b) => scoreCandidate(b, nameWords) - scoreCandidate(a, nameWords));
}

function scoreCandidate(r: SearchResult, nameWords: string[]): number {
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

    const results = await firecrawlSearch(`${companyName} careers jobs`, FIRECRAWL_API_KEY);
    if (results.length === 0) {
      return new Response(JSON.stringify({ resolved: false, reason: 'No search results found. Add the career page URL manually.' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const ranked = rankCandidates(companyName, results).slice(0, 3);
    for (const candidate of ranked) {
      const markdown = await scrapeForValidation(candidate.url, FIRECRAWL_API_KEY);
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
