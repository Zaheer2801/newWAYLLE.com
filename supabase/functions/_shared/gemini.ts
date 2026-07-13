// Thin wrapper around Google's Gemini REST API, replacing the Lovable AI
// gateway. Callers keep using OpenAI-style { role, content } messages so the
// per-function prompt code didn't need to change shape, just the transport.

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export class GeminiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function toGeminiRequest(messages: ChatMessage[]) {
  const systemText = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));
  return {
    contents,
    ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
  };
}

export async function geminiComplete(apiKey: string, model: string, messages: ChatMessage[]): Promise<string> {
  const res = await fetch(`${GEMINI_BASE}/${model}:generateContent?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toGeminiRequest(messages)),
  });

  if (!res.ok) {
    throw new GeminiError(res.status, await res.text());
  }

  const data = await res.json();
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  return parts.map((p: { text?: string }) => p.text ?? "").join("");
}

function extractJson(content: string): unknown {
  const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  const jsonStr = jsonMatch ? jsonMatch[1].trim() : content.trim();
  return JSON.parse(jsonStr);
}

// Gemini occasionally returns a malformed/truncated response or a transient
// 429/503 — a single bad response otherwise means a hard failure for the
// user (e.g. "resume extraction failed"). Retries the whole call (including
// re-parsing, for the JSON variant) before giving up, and if the primary
// model was specifically overloaded (503, not a content/auth issue), tries
// once on a sibling model — a same-family outage rarely hits both at once.
async function geminiCompleteWithRetry<T>(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  transform: (content: string) => T,
  options?: { maxAttempts?: number; fallbackModel?: string }
): Promise<T> {
  const maxAttempts = options?.maxAttempts ?? 4;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const content = await geminiComplete(apiKey, model, messages);
      return transform(content);
    } catch (err) {
      lastError = err;
      if (attempt === maxAttempts) break;
      const status = err instanceof GeminiError ? err.status : undefined;
      // 429: free/lower-tier quota resets per-minute, not per-request — a
      // short fixed delay does nothing if we're already at the ceiling.
      // 503: "model overloaded" on Google's side, which is common and
      // usually clears within a couple seconds, so a shorter wait suffices.
      const delay = status === 429 ? 4000 * attempt : status === 503 ? 1500 * attempt : 500 * attempt;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  if (options?.fallbackModel && lastError instanceof GeminiError && lastError.status === 503) {
    try {
      const content = await geminiComplete(apiKey, options.fallbackModel, messages);
      return transform(content);
    } catch (fallbackErr) {
      lastError = fallbackErr;
    }
  }
  throw lastError;
}

export async function geminiCompleteJSON<T = unknown>(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  options?: { maxAttempts?: number; fallbackModel?: string }
): Promise<T> {
  return geminiCompleteWithRetry(apiKey, model, messages, (content) => extractJson(content) as T, options);
}

export async function geminiCompleteWithFallback(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  options?: { maxAttempts?: number; fallbackModel?: string }
): Promise<string> {
  return geminiCompleteWithRetry(apiKey, model, messages, (content) => content, options);
}

export async function geminiStreamRaw(apiKey: string, model: string, messages: ChatMessage[]): Promise<Response> {
  const res = await fetch(`${GEMINI_BASE}/${model}:streamGenerateContent?alt=sse&key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toGeminiRequest(messages)),
  });
  if (!res.ok) {
    throw new GeminiError(res.status, await res.text());
  }
  return res;
}

// Translates Gemini's SSE stream into the OpenAI-compatible
// `data: {"choices":[{"delta":{"content":"..."}}]}` shape the client's
// stream parser already expects, ending with `data: [DONE]`.
export function toOpenAiCompatibleSSE(geminiBody: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const reader = geminiBody.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        try {
          const chunk = JSON.parse(jsonStr);
          const text = (chunk.candidates?.[0]?.content?.parts ?? [])
            .map((p: { text?: string }) => p.text ?? "")
            .join("");
          if (text) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`));
          }
        } catch {
          // Gemini SSE lines are complete JSON objects; ignore stray partials
        }
      }
    },
  });
}
