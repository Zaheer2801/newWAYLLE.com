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
