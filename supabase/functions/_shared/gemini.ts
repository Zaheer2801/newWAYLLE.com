// Thin wrapper around Google's Gemini REST API. Uses current Gemini 3.5 models
// and transparently falls back on 404/503/429 when a fallback model is available.

export const GEMINI_LITE_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_FLASH_MODEL = "gemini-3.5-flash";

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

async function geminiCompleteWithRetry<T>(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  transform: (content: string) => T,
  options?: { maxAttempts?: number; fallbackModel?: string }
): Promise<T> {
  const maxAttempts = options?.maxAttempts ?? 3;
  const fallbackModel = options?.fallbackModel ?? (model === GEMINI_LITE_MODEL ? GEMINI_FLASH_MODEL : GEMINI_LITE_MODEL);
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const content = await geminiComplete(apiKey, model, messages);
      return transform(content);
    } catch (err) {
      lastError = err;
      const status = err instanceof GeminiError ? err.status : undefined;
      if (status === 404 || attempt === maxAttempts) break;
      const delay = status === 429 ? 4000 * attempt : status === 503 ? 1500 * attempt : 500 * attempt;
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  const lastStatus = lastError instanceof GeminiError ? lastError.status : undefined;
  if (fallbackModel && fallbackModel !== model && (lastStatus === 404 || lastStatus === 503 || lastStatus === 429)) {
    try {
      const content = await geminiComplete(apiKey, fallbackModel, messages);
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
  try {
    const res = await fetch(`${GEMINI_BASE}/${model}:streamGenerateContent?alt=sse&key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toGeminiRequest(messages)),
    });
    if (!res.ok) {
      throw new GeminiError(res.status, await res.text());
    }
    return res;
  } catch (err) {
    const status = err instanceof GeminiError ? err.status : undefined;
    const alt = model === GEMINI_LITE_MODEL ? GEMINI_FLASH_MODEL : GEMINI_LITE_MODEL;
    if ((status === 404 || status === 503) && alt !== model) {
      const retry = await fetch(`${GEMINI_BASE}/${alt}:streamGenerateContent?alt=sse&key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toGeminiRequest(messages)),
      });
      if (!retry.ok) throw new GeminiError(retry.status, await retry.text());
      return retry;
    }
    throw err;
  }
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
