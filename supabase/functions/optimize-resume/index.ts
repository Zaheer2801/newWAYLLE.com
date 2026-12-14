import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GEMINI_FLASH_MODEL, GEMINI_LITE_MODEL, geminiCompleteJSON, GeminiError } from '../_shared/gemini.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // Auth check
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

    const { resume, job, intensity = 'balanced' } = await req.json();
    if (!resume || !job) {
      return new Response(JSON.stringify({ error: "Resume and job data are required." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const intensityInstruction =
      intensity === 'surgical'
        ? 'SURGICAL HUMAN-VOICE MODE: Keep 90%+ of the candidate\'s exact original words and sentence length variation intact. Only fix grammar/spacing/typos and bridge evidenced terminology (e.g., "Postgres" -> "PostgreSQL (SQL)"). NEVER paraphrase into formal prose.'
        : intensity === 'honest'
        ? 'STRICT HONEST MODE: Only refine phrasing and surface existing factual skills that match the job. NEVER invent new metrics, percentages, tools, or responsibilities not already evidenced in the original bullet.'
        : intensity === 'aggressive'
        ? 'AGGRESSIVE ATS BOOST MODE: Maximize relevant job-description keyword alignment, strong concrete action verbs, and impact framing while preserving factual accuracy of roles, employers, and core achievements.'
        : 'BALANCED MODE: Improve clarity, plain action verbs, and natural job-description keyword alignment while staying faithful to the candidate\'s real achievements and natural human cadence.';

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

    const systemPrompt = `You are an expert ATS resume optimizer. Given a resume and a target job description, generate specific optimization suggestions to make the resume better match the job.

TAILORING INTENSITY:
${intensityInstruction}

IMPORTANT RULES:
- The suggestions MUST be relevant to the actual job description provided. Do NOT suggest generic software engineering improvements.
- ANTI-AI-TRACE STYLE GUARD (CRITICAL): Write strictly like an understated human engineer/practitioner, NOT an LLM. NEVER use clichés ("spearheaded", "orchestrated", "leveraged", "synergized", "pioneered", "championed", "fostered", "results-driven", "proven track record", "cutting-edge", "dynamic environment"). NEVER append trailing participial padding clauses (", ensuring...", ", resulting in...", ", thereby improving...", ", driving measurable...") or rule-of-three buzzword stacks ("reliability, scalability, and performance").
- PRESERVE HUMAN BURSTINESS & CLEAN GRAMMAR: Vary bullet lengths naturally (mix crisp 9-14 word bullets with 18-24 word technical details). Eliminate all double spaces, typos, punctuation errors, and past-tense mismatches.
- For the summary: keep it concise and grounded in skills and experience matching the TARGET JOB.
- For experience bullets: preserve the candidate's voice and domain expertise while surfacing JD keywords naturally.

Return a JSON array of suggestion objects, each with:
- section: "summary" or "experience"
- experienceIndex: (number, only for experience suggestions — 0-based index matching the resume experience array order)
- bulletIndex: (number, only for experience bullet suggestions — 0-based index of the bullet within that experience)
- originalText: the exact original text from the resume
- suggestedText: your optimized version tailored to the target job

Generate suggestions for:
1. The professional summary (1 suggestion)
2. Key bullet points from experience sections that can be improved to better match the job (up to 3 per experience entry, focusing on the most impactful ones)

Return ONLY valid JSON array, no markdown or other formatting.`;

    const userPrompt = `TARGET JOB:
Title: ${job.title}
Company: ${job.company}
Requirements: ${job.requirements?.join("; ")}
Responsibilities: ${job.responsibilities?.join("; ")}
Required Skills: ${job.skills?.join(", ")}

CANDIDATE RESUME:
Name: ${resume.name}
Summary: ${resume.summary}

Experience:
${resume.experience?.map((exp: any, i: number) => 
  `[${i}] ${exp.title} at ${exp.company} (${exp.dateRange})
Bullets:
${exp.bullets?.map((b: string, j: number) => `  [${j}] ${b}`).join("\n")}`
).join("\n\n")}

Skills: ${resume.skills?.map((s: any) => `${s.category}: ${s.skills.join(", ")}`).join("; ")}`;

    let parsed: any;
    try {
      parsed = await geminiCompleteJSON(GEMINI_API_KEY, GEMINI_FLASH_MODEL, [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ], { fallbackModel: GEMINI_LITE_MODEL });
    } catch (err) {
      if (err instanceof GeminiError) {
        console.error("Gemini API error:", err.status, err.message);
        if (err.status === 429) {
          return new Response(JSON.stringify({ error: "Rate limited. Please try again in a moment." }), {
            status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (err.status === 503) {
          return new Response(JSON.stringify({ error: "The AI service is overloaded right now. Please try again in a moment." }), {
            status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
      console.error("Failed to parse AI response after retries:", err);
      return new Response(
        JSON.stringify({ error: "Failed to generate suggestions. Please try again." }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const suggestions = (Array.isArray(parsed) ? parsed : []).map((s: any, i: number) => ({
      id: s.section === "summary" ? "sug-summary" : `sug-exp-${s.experienceIndex ?? 0}-${s.bulletIndex ?? i}`,
      section: s.section || "experience",
      experienceIndex: s.experienceIndex,
      bulletIndex: s.bulletIndex,
      originalText: s.originalText || "",
      suggestedText: s.suggestedText || "",
      status: "pending",
    }));

    return new Response(JSON.stringify({ suggestions }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("optimize-resume error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
