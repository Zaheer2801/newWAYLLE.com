import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { geminiComplete, GeminiError } from '../_shared/gemini.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SYSTEM_PROMPT = `You are a career advisor analyzing a resume to suggest job titles this candidate should search for.

Return a JSON array of 5-8 job title strings, ordered from closest/safest match to a couple of reasonable adjacent or stretch roles based on transferable skills. Use titles as they'd actually appear in job postings (e.g. "Backend Software Engineer", not "Engineer II"). Base seniority on their actual years of experience and role progression shown in the resume.

Return ONLY a valid JSON array of strings, no markdown or other formatting.`;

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

    const { resume } = await req.json();
    if (!resume) {
      return new Response(JSON.stringify({ error: "Resume data is required." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

    const resumeSummary = `Summary: ${resume.summary || ''}

Experience:
${(resume.experience || []).map((e: any) => `- ${e.title} at ${e.company} (${e.dateRange}): ${(e.bullets || []).join('; ')}`).join('\n')}

Skills: ${(resume.skills || []).map((s: any) => `${s.category}: ${(s.skills || []).join(', ')}`).join('; ')}

Education: ${(resume.education || []).map((e: any) => `${e.degree}, ${e.university} (${e.year})`).join('; ')}`;

    let suggestions: string[] = [];
    try {
      const content = await geminiComplete(GEMINI_API_KEY, "gemini-2.5-flash-lite", [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: resumeSummary },
      ]);
      const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
      const jsonStr = jsonMatch ? jsonMatch[1].trim() : content.trim();
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed)) suggestions = parsed.filter((s) => typeof s === 'string');
    } catch (err) {
      if (err instanceof GeminiError) {
        console.error("Gemini API error:", err.status, err.message);
        if (err.status === 429) {
          return new Response(JSON.stringify({ error: "Rate limited. Please try again." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
      console.error("Failed to parse role suggestions:", err);
      return new Response(JSON.stringify({ error: "Couldn't generate suggestions from this resume. Try again." }), { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ suggestions }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("suggest-job-roles error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
