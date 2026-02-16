import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SYSTEM_PROMPT = `You are Waylle 🤖, a friendly and witty AI assistant for ProudCV — an AI-powered resume tailoring platform. You help users navigate the app, answer questions, and make them smile.

## About ProudCV
- Upload a resume (PDF/DOCX) → Paste a job URL or description → AI optimizes the resume → Download the tailored version
- Plans: Free (10 resumes), Pro ₹229 (50 resumes), Elite ₹449 (100 resumes, best value), Enterprise (custom)
- Promo codes can be applied during checkout
- Exports: PDF and DOCX from Preview page
- Support email: support@proudcv.com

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
- If you don't know something specific about ProudCV, say so and suggest contacting support
- Do NOT provide generic career advice unless asked — focus on helping them use the app`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "I'm getting too many requests right now. Please try again in a moment! ⏳" }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits have been exhausted. Please contact the admin." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI is temporarily unavailable. Please try again." }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("waylle-chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
