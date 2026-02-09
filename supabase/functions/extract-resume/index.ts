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

    const { text } = await req.json();
    if (!text || typeof text !== "string" || text.trim().length < 20) {
      return new Response(
        JSON.stringify({ error: "Please provide the resume text content." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Limit input size to prevent abuse (max ~50KB)
    if (text.length > 50000) {
      return new Response(
        JSON.stringify({ error: "Resume text is too long. Please provide a shorter version." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const systemPrompt = `You are a resume parser. Extract structured information from the provided resume text. Return a JSON object with exactly these fields:
- name: full name (string)
- email: email address (string, empty string if not found)
- phone: phone number (string, empty string if not found)
- location: city/state/country (string, empty string if not found)
- linkedin: LinkedIn URL or profile (string, empty string if not found)
- summary: professional summary or objective paragraph (string, empty string if not found)
- experience: array of objects, each with:
  - title: job title (string)
  - company: company name (string)
  - location: work location (string, empty string if not found)
  - dateRange: employment dates like "Jan 2020 - Present" (string)
  - bullets: array of bullet point strings describing responsibilities/achievements
- education: array of objects, each with:
  - degree: degree name (string)
  - university: school name (string)
  - location: school location (string, empty string if not found)
  - year: graduation year or date range (string)
- skills: array of objects, each with:
  - category: skill category name like "Languages", "Frameworks", "Tools" (string)
  - skills: array of individual skill strings
- certifications: array of certification name strings (empty array if none)

Be thorough. Group skills into logical categories. Extract ALL bullet points from experience sections.
Return ONLY valid JSON, no markdown or other formatting.`;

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
          { role: "user", content: text },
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
        JSON.stringify({ error: "Failed to parse resume. Please try again or paste as text." }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const result = {
      name: parsed.name || "Unknown",
      email: parsed.email || "",
      phone: parsed.phone || "",
      location: parsed.location || "",
      linkedin: parsed.linkedin || "",
      summary: parsed.summary || "",
      experience: Array.isArray(parsed.experience) ? parsed.experience.map((e: any) => ({
        title: e.title || "",
        company: e.company || "",
        location: e.location || "",
        dateRange: e.dateRange || "",
        bullets: Array.isArray(e.bullets) ? e.bullets : [],
      })) : [],
      education: Array.isArray(parsed.education) ? parsed.education.map((e: any) => ({
        degree: e.degree || "",
        university: e.university || "",
        location: e.location || "",
        year: e.year || "",
      })) : [],
      skills: Array.isArray(parsed.skills) ? parsed.skills.map((s: any) => ({
        category: s.category || "General",
        skills: Array.isArray(s.skills) ? s.skills : [],
      })) : [],
      certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
    };

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("extract-resume error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
