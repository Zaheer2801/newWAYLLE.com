import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

    const { resume, job } = await req.json();
    if (!resume || !job) {
      return new Response(JSON.stringify({ error: "Resume and job data are required." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const systemPrompt = `You are an expert ATS resume optimizer. Given a resume and a target job description, generate specific optimization suggestions to make the resume better match the job.

IMPORTANT RULES:
- The suggestions MUST be relevant to the actual job description provided. Do NOT suggest generic software engineering improvements.
- For the summary: rewrite it to highlight skills and experience that match the TARGET JOB.
- For experience bullets: rewrite them to emphasize keywords, skills, and responsibilities from the TARGET JOB while keeping the candidate's actual achievements truthful.
- Use action verbs, quantifiable metrics where possible, and incorporate keywords from the job description.
- Keep the candidate's domain expertise — if they're an SAP consultant, keep SAP focus. If they're a marketer, keep marketing focus.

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

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited. Please try again in a moment." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const aiData = await response.json();
    const content = aiData.choices?.[0]?.message?.content || "";

    let parsed;
    try {
      const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
      const jsonStr = jsonMatch ? jsonMatch[1].trim() : content.trim();
      parsed = JSON.parse(jsonStr);
    } catch {
      console.error("Failed to parse AI response:", content);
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
