// ============================================================
// File Purpose: Call the fixed Geepers Cloud chat endpoint.
// Primary Components: Streaming and one-shot chat clients.
// Inputs/Outputs: Conversation messages in; generated text deltas or text out.
// ============================================================

import { apiUrl } from "@/lib/api-base";

export interface GeepersCloudMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface GeepersCloudOptions {
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

function buildBody(
  messages: GeepersCloudMessage[],
  opts: GeepersCloudOptions,
  stream: boolean
): string {
  return JSON.stringify({
    messages,
    ...(opts.temperature != null ? { temperature: opts.temperature } : {}),
    ...(opts.maxTokens != null ? { max_tokens: opts.maxTokens } : {}),
    stream,
  });
}

function cloudError(status: number, detail: string): Error {
  let code = "";
  let safeDetail = detail.trim().slice(0, 200);
  try {
    const parsed = JSON.parse(detail) as {
      code?: string;
      error?: string;
      message?: string;
    };
    code = parsed.code ?? "";
    safeDetail = (parsed.error || parsed.message || safeDetail).slice(0, 200);
  } catch {
    // Preserve the bounded plain-text detail.
  }
  if (status === 429) {
    if (code === "daily_quota_exhausted" || /tomorrow/i.test(safeDetail)) {
      return new Error(
        safeDetail || "Today's Geepers Cloud quota is used up. Try again tomorrow."
      );
    }
    return new Error("Geepers Cloud is busy. Wait a moment and try again.");
  }
  if (status === 503) {
    return new Error("Geepers Cloud is temporarily unavailable.");
  }
  return new Error(
    `Geepers Cloud returned ${status}${safeDetail ? `: ${safeDetail}` : ""}`
  );
}

/** Stream a completion from the app-owned cloud route. */
export async function* streamGeepersCloudChat(
  messages: GeepersCloudMessage[],
  opts: GeepersCloudOptions = {}
): AsyncGenerator<string> {
  const response = await fetch(apiUrl("/api/cloud/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: buildBody(messages, opts, true),
    signal: opts.signal,
  });

  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => "");
    throw cloudError(response.status, detail);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        if (payload === "[DONE]") return;

        try {
          const event = JSON.parse(payload) as {
            content?: string;
            done?: boolean;
            error?: string;
            code?: string;
          };
          if (event.error) throw new Error(event.error);
          if (event.done) return;
          if (event.content) yield event.content;
        } catch (error) {
          if (error instanceof SyntaxError) {
            // Ignore malformed SSE frames; a later valid frame may still complete.
            continue;
          }
          throw error;
        }
      }
    }
    throw new Error("Geepers Cloud ended before completing the response.");
  } finally {
    reader.releaseLock();
  }
}

/** Request a one-shot completion for tool orchestration. */
export async function geepersCloudChat(
  messages: GeepersCloudMessage[],
  opts: GeepersCloudOptions = {}
): Promise<string> {
  const response = await fetch(apiUrl("/api/cloud/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: buildBody(messages, opts, false),
    signal: opts.signal,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw cloudError(response.status, detail);
  }

  const data = (await response.json()) as { content?: string };
  const content = data.content?.trim() ?? "";
  if (!content) throw new Error("Geepers Cloud returned an empty response.");
  return content;
}
