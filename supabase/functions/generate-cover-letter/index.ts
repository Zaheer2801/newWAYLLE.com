import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { resume, job } = await req.json();

    const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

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

CRITICAL FORMATTING RULES:
- Use the candidate's ACTUAL name "${resume.name}" — do NOT write "[Your Name]" or any placeholder.
- Use the ACTUAL date "${today}" — do NOT write "[Date]" or any placeholder.
- Use the candidate's ACTUAL contact info (email: ${resume.email}, phone: ${resume.phone}, location: ${resume.location}).
- For the company address, if not known, simply write "${job.company}" and "${job.location}" — do NOT write "[Company Address, if known, otherwise Omit]" or any bracketed placeholder.
- Address the letter to "${job.company} Hiring Team" — do NOT use "[Hiring Manager]" or any placeholder.
- Do NOT include ANY text in square brackets like [Your Name], [Date], [Company Address], etc.

Write a professional cover letter (3-4 paragraphs). Be specific about how the candidate's experience matches the job requirements. Return ONLY the cover letter text, no extra commentary.`;

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    console.log("API key present:", !!apiKey);
    
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: prompt }],
      }),
    });

    const rawText = await res.text();
    console.log("AI response status:", res.status, "raw length:", rawText.length, "start:", rawText.substring(0, 200));
    const data = JSON.parse(rawText);
    
    const coverLetter = data.choices?.[0]?.message?.content || "";

    if (!coverLetter) {
      console.error("Empty cover letter. Full response:", JSON.stringify(data));
      return new Response(JSON.stringify({ error: "Failed to generate cover letter" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ coverLetter }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Cover letter error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
