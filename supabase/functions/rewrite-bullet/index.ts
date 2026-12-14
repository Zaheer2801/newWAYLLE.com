import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GEMINI_FLASH_MODEL, GEMINI_LITE_MODEL, geminiCompleteWithFallback, GeminiError } from '../_shared/gemini.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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

    const { bulletText, jobTitle, company } = await req.json();
    if (!bulletText) {
      return new Response(JSON.stringify({ error: "Bullet text is required." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

    const contextLine = jobTitle ? `The candidate is applying for ${jobTitle}${company ? ` at ${company}` : ''}.` : '';

    let rewritten: string;
    try {
      const raw = await geminiCompleteWithFallback(GEMINI_API_KEY, GEMINI_FLASH_MODEL, [
        {
          role: "system",
          content: `You are an expert resume writer. Rewrite the given resume bullet point to be more impactful, using strong action verbs, quantifiable metrics where possible, and professional language. ${contextLine} Return ONLY the rewritten bullet text, nothing else. No quotes, no bullet symbol, no prefix.`
        },
        { role: "user", content: bulletText },
      ], { fallbackModel: GEMINI_LITE_MODEL });
      rewritten = raw.trim();
    } catch (err) {
      if (err instanceof GeminiError) {
        console.error("Gemini API error:", err.status, err.message);
        if (err.status === 429) {
          return new Response(JSON.stringify({ error: "Rate limited. Please try again." }), {
            status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
      throw err;
    }

    return new Response(JSON.stringify({ rewritten }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("rewrite-bullet error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
