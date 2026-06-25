// ============================================================
// dreamer-client — fallback chat inference via the dreamer API
// gateway (api.dr.eamer.dev /v1/llm/chat). Used when on-device
// Apple Intelligence is unavailable. Streams tokens over SSE.
//
// Contract (verified 2026-06-24):
//   POST {origin}/v1/llm/chat   header X-API-Key: sk_...
//   body { messages, provider, model?, temperature?, max_tokens?, stream }
//   stream:true -> text/event-stream, lines `data: {"content":"…"}`
//                  terminated by `data: {"done":true}`
// ============================================================

export interface DreamerMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface DreamerChatOptions {
  provider?: string; // default "xai" (Grok); "anthropic" | "openai" | "gemini" | …
  model?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

const DREAMER_URL =
  (import.meta.env.VITE_DREAMER_API_URL as string | undefined)?.replace(
    /\/$/,
    ""
  ) || "https://api.dr.eamer.dev";

// Key is injected at build time from .env.capacitor.local (gitignored).
// NOTE: an embedded client key is leakable — productionize via a proxy.
const DREAMER_KEY =
  (import.meta.env.VITE_DREAMER_API_KEY as string | undefined) || "";

export function isDreamerConfigured(): boolean {
  return DREAMER_KEY.length > 0;
}

function buildBody(messages: DreamerMessage[], opts: DreamerChatOptions, stream: boolean) {
  return JSON.stringify({
    messages,
    provider: opts.provider || "xai",
    ...(opts.model ? { model: opts.model } : {}),
    ...(opts.temperature != null ? { temperature: opts.temperature } : {}),
    ...(opts.maxTokens != null ? { max_tokens: opts.maxTokens } : {}),
    stream,
  });
}

/** Stream a chat completion from the gateway, yielding text deltas. */
export async function* streamDreamerChat(
  messages: DreamerMessage[],
  opts: DreamerChatOptions = {}
): AsyncGenerator<string> {
  const res = await fetch(`${DREAMER_URL}/v1/llm/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-Key": DREAMER_KEY },
    body: buildBody(messages, opts, true),
    signal: opts.signal,
  });

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `dreamer chat ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // Each SSE line is `data: {json}`; frames separated by newlines.
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      let evt: { content?: string; done?: boolean };
      try {
        evt = JSON.parse(payload);
      } catch {
        continue;
      }
      if (evt.done) return;
      if (evt.content) yield evt.content;
    }
  }
}

/** Non-streaming completion (titles, summaries, background tasks). */
export async function dreamerChat(
  messages: DreamerMessage[],
  opts: DreamerChatOptions = {}
): Promise<string> {
  const res = await fetch(`${DREAMER_URL}/v1/llm/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-Key": DREAMER_KEY },
    body: buildBody(messages, opts, false),
    signal: opts.signal,
  });
  if (!res.ok) throw new Error(`dreamer chat ${res.status}`);
  const data = (await res.json()) as { content?: string };
  return data.content || "";
}
