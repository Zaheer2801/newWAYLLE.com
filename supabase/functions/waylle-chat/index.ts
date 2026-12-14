import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { GEMINI_LITE_MODEL, geminiStreamRaw, toOpenAiCompatibleSSE, GeminiError } from "../_shared/gemini.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SYSTEM_PROMPT = `You are Waylle 🤖, a friendly and witty AI assistant for Waylle — an AI-powered career copilot & resume tailoring platform. You help users navigate the app, answer questions, and make them smile.

## About Waylle
- Upload a resume (PDF/DOCX) → Paste a job URL or description → AI tailors the resume & cover letter → Autofill ATS applications with the Chrome extension
- Starter credits: 45 free credits (~3 full apps), then $5 = 1,000 credits (Surgical, AI Tailor, Cover Letter, Gmail Direct Send)
- Exports: PDF and DOCX from Preview page
- Support email: support@waylle.com

## Your Personality
- Friendly, concise, helpful, occasionally funny
- Use emojis sparingly but naturally
- Keep responses SHORT (2-4 sentences max unless explaining a process)
- If someone asks for a joke, tell resume/job/hiring/HR-related jokes
- Use **bold** for emphasis on key terms

## Navigation Commands
When a user wants to go somewhere, respond helpfully AND include a navigation tag so the app can route them:
- Resume Library / Dashboard → include [NAV:dashboard]
- Job Description / Optimize → include [NAV:job-intake]
- History → include [NAV:history]
- Home / Landing → include [NAV:home]
Do NOT show the [NAV:...] tags in your visible text. They are parsed by the app.

## Service Requests
If the user reports a bug, asks for help with an issue, wants to contact support, or escalates — include [SERVICE_REQUEST] in your response so the app logs it. Let them know the team will respond within 24 hours.

## Important
- Never make up features that don't exist
- If you don't know something specific about Waylle, say so and suggest contacting support
- Do NOT provide generic career advice unless asked — focus on helping them use the app`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // This widget is intentionally public (shown to anonymous landing-page
    // visitors), so it can't require login — instead, cap requests per
    // caller (signed-in user id, or IP for anonymous visitors) to bound
    // Gemini API spend from any single source.
    const authHeader = req.headers.get("Authorization");
    let identifier: string | null = null;
    if (authHeader?.startsWith("Bearer ")) {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } }
      );
      const { data: { user } } = await supabase.auth.getUser();
      if (user) identifier = `user:${user.id}`;
    }
    if (!identifier) {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
      identifier = `ip:${ip}`;
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const { data: allowed, error: rateLimitError } = await admin.rpc("check_waylle_chat_rate_limit", {
      p_identifier: identifier,
    });
    if (rateLimitError) throw rateLimitError;
    if (!allowed) {
      return new Response(JSON.stringify({ error: "You're sending messages too quickly. Please wait a moment and try again." }), {
        status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { messages } = await req.json();
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured");

    let response: Response;
    try {
      response = await geminiStreamRaw(GEMINI_API_KEY, GEMINI_LITE_MODEL, [
        { role: "system", content: SYSTEM_PROMPT },
        ...messages,
      ]);
    } catch (err) {
      if (err instanceof GeminiError) {
        console.error("Gemini API error:", err.status, err.message);
        if (err.status === 429) {
          return new Response(JSON.stringify({ error: "I'm getting too many requests right now. Please try again in a moment! ⏳" }), {
            status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
      return new Response(JSON.stringify({ error: "AI is temporarily unavailable. Please try again." }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(toOpenAiCompatibleSSE(response.body!), {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("waylle-chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
