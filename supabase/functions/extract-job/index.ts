import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GEMINI_FLASH_MODEL, GEMINI_LITE_MODEL, geminiCompleteJSON, GeminiError } from '../_shared/gemini.ts';
import { scrapeUrlMarkdown } from '../_shared/firecrawl.ts';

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
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

    let jobText = text || "";

    // If URL provided, scrape page content via Firecrawl v2 with direct HTML/JSON-LD fallback
    if (url && !text) {
      let normalizedUrl = String(url).trim();
      if (!/^https?:\/\//i.test(normalizedUrl)) {
        normalizedUrl = `https://${normalizedUrl}`;
      }
      try { new URL(normalizedUrl); } catch {
        return new Response(JSON.stringify({ error: "Invalid URL format." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");
      const { markdown, errorDetail } = await scrapeUrlMarkdown(normalizedUrl, FIRECRAWL_API_KEY, {
        waitFor: 2500,
        timeoutMs: 15000,
      });

      if (markdown && markdown.trim().length > 80) {
        jobText = markdown;
        console.log("Successfully scraped job page, content length:", markdown.length);
      } else {
        console.warn("Job page scrape failed or empty:", errorDetail || "insufficient content");
        return new Response(
          JSON.stringify({
            error: "Could not scrape the job page. This site may require login or block automated readers — please paste the job description text directly.",
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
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
- positionType: one of "Full-time", "Part-time", "Contract", "Internship", "Freelance" if evident from the text, else empty string
- hrContact: a named recruiter/HR contact's name, email, and/or phone if explicitly mentioned in the text (e.g. "Jane Doe, jane@acme.com"), else empty string. Do NOT invent a contact — only include this if it is literally present in the text.

Be thorough in extracting skills - include programming languages, frameworks, tools, soft skills, and methodologies mentioned.
Return ONLY valid JSON, no markdown or other formatting.`;

    let parsed: any;
    try {
      parsed = await geminiCompleteJSON(GEMINI_API_KEY, GEMINI_LITE_MODEL, [
        { role: "system", content: systemPrompt },
        { role: "user", content: jobText },
      ], { fallbackModel: GEMINI_FLASH_MODEL });
    } catch (err) {
      if (err instanceof GeminiError) {
        console.error("Gemini API error:", err.status, err.message);
        if (err.status === 429) {
          return new Response(JSON.stringify({ error: "Rate limited. Please try again in a moment." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        if (err.status === 503) {
          return new Response(JSON.stringify({ error: "The AI service is temporarily overloaded. Please try again in a moment." }), { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
      console.error("Failed to parse AI response after retries:", err);
      return new Response(
        JSON.stringify({ error: "Could not structure job details from this page. Please paste the job description text directly." }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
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
