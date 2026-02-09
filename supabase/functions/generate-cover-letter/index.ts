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

Write a professional cover letter (3-4 paragraphs). Include today's date, proper formatting with sender/recipient info. Be specific about how the candidate's experience matches the job requirements. Return ONLY the cover letter text, no extra commentary.`;

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("OPENROUTER_API_KEY")}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://lovable.dev",
        "X-Title": "Rezumy",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: prompt }],
      }),
    });

    const data = await res.json();
    const coverLetter = data.choices?.[0]?.message?.content || "";

    return new Response(JSON.stringify({ coverLetter }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
