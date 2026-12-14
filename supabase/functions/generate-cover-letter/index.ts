import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GEMINI_FLASH_MODEL, GEMINI_LITE_MODEL, geminiCompleteWithFallback, GeminiError } from '../_shared/gemini.ts';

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

    const { resume, job, companyProfile } = await req.json();
    if (!resume || !job) {
      return new Response(JSON.stringify({ error: "Resume and job data are required." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    const companyContext = companyProfile
      ? `\nCOMPANY CONTEXT (use this to make the letter specific to ${job.company}, not generic — reference their actual mission/products where it naturally fits):
${companyProfile.mission ? `Mission: ${companyProfile.mission}` : ''}
${companyProfile.culture ? `Culture: ${companyProfile.culture}` : ''}
${companyProfile.products ? `Products: ${companyProfile.products}` : ''}`
      : '';

    const prompt = `You are a professional cover letter writer. Write a compelling, tailored cover letter for the following candidate applying to the specified job.

CANDIDATE INFO:
Name: ${resume.name}
Email: ${resume.email}
Phone: ${resume.phone}
Location: ${resume.location}

Summary: ${resume.summary}

Experience:
${resume.experience.map((e: any) => `- ${e.title} at ${e.company} (${e.dateRange}): ${e.bullets.join('; ')}`).join('\n')}

Skills: ${resume.skills.map((s: any) => `${s.category}: ${s.skills.join(', ')}`).join('; ')}

JOB DETAILS:
Title: ${job.title}
Company: ${job.company}
Location: ${job.location}
Requirements: ${job.requirements.join(', ')}
Skills needed: ${job.skills.join(', ')}
${companyContext}

CRITICAL FORMATTING RULES:
- Use the candidate's ACTUAL name "${resume.name}" — do NOT write "[Your Name]" or any placeholder.
- Use the ACTUAL date "${today}" — do NOT write "[Date]" or any placeholder.
- Use the candidate's ACTUAL contact info (email: ${resume.email}, phone: ${resume.phone}, location: ${resume.location}).
- For the company address, if not known, simply write "${job.company}" and "${job.location}" — do NOT write "[Company Address, if known, otherwise Omit]" or any bracketed placeholder.
- Address the letter to "${job.company} Hiring Team" — do NOT use "[Hiring Manager]" or any placeholder.
- Do NOT include ANY text in square brackets like [Your Name], [Date], [Company Address], etc.
- HUMAN-VOICE STYLE GUARD: Write in crisp, direct, grounded prose like an experienced practitioner writing personally. NEVER use AI cover letter clichés ("I am thrilled/excited to apply", "express strong interest", "proven track record", "leverage my expertise", "dynamic fast-paced environment", "cutting-edge", "compelling fit"). Vary sentence lengths naturally and avoid double spaces or punctuation errors.

Write a crisp, grounded cover letter (3 concise paragraphs). Connect specific projects and verified skills cleanly to the role. Return ONLY the cover letter text, no extra commentary.`;

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

    let coverLetter: string;
    try {
      coverLetter = await geminiCompleteWithFallback(apiKey, GEMINI_FLASH_MODEL, [{ role: "user", content: prompt }], {
        fallbackModel: GEMINI_LITE_MODEL,
      });
    } catch (err) {
      if (err instanceof GeminiError) {
        console.error("Gemini API error:", err.status, err.message);
        if (err.status === 429) {
          return new Response(JSON.stringify({ error: "Rate limited. Please try again." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
      throw err;
    }

    if (!coverLetter) {
      return new Response(JSON.stringify({ error: "Failed to generate cover letter" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ coverLetter }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Cover letter error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
