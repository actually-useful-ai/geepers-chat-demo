// ============================================================
// Shared Ollama utilities — connection resolution + JSON extraction
// Used by ollama-proxy, brainstorm-proxy, and enrich
// ============================================================

import type { GeepersConfig } from "./types.js";

export const OLLAMA_CLOUD_URL = "https://ollama.com";

/**
 * Resolve the target Ollama server URL and auth headers from config.
 * Does NOT set Content-Type — callers add their own as needed.
 */
export function resolveOllama(config: GeepersConfig): {
  baseUrl: string;
  headers: Record<string, string>;
} {
  const rawUrl = config.ollama.url || "";
  const keyId = config.ollama.keyId || "";
  const keySecret = config.ollama.keySecret || "";
  const apiKey = keyId && keySecret ? `${keyId}.${keySecret}` : "";

  let baseUrl: string;
  if (!rawUrl || rawUrl === "cloud" || rawUrl === OLLAMA_CLOUD_URL) {
    baseUrl = OLLAMA_CLOUD_URL;
  } else {
    baseUrl = rawUrl.replace(/\/$/, "");
  }

  const headers: Record<string, string> = {};
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  return { baseUrl, headers };
}

/** Strip markdown fences and extract JSON from LLM response. */
export function extractJson(text: string): string {
  let cleaned = text.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) cleaned = fenceMatch[1].trim();
  return cleaned;
}
