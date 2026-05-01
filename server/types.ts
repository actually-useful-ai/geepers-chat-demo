// ============================================================
// Shared server types and utilities
// ============================================================

/**
 * Sanitize error detail text before sending to clients.
 * Strips HTML, truncates, and removes stack traces or file paths.
 */
export function sanitizeErrorDetail(raw: string, maxLen = 200): string {
  if (!raw) return "";
  let text = raw
    .replace(/<[^>]*>/g, "") // Strip HTML tags
    .replace(/\bat\s+\S+\s+\(.*?\)/g, "") // Strip stack trace lines
    .replace(/\/[a-z_/]+\.[a-z]+/gi, "[path]") // Mask file paths
    .replace(/\s+/g, " ") // Collapse whitespace
    .trim();
  if (text.length > maxLen) {
    text = text.slice(0, maxLen) + "...";
  }
  return text;
}

export interface GeepersAppConfig {
  temperature: number;
  topP: number;
  maxTokens: number;
  systemPrompt: string;
  enableTools: boolean;
}

export type SttProvider =
  | "browser"
  | "local"
  | "openai"
  | "elevenlabs"
  | "forge";
export type TtsProvider =
  | "gateway"
  | "openai"
  | "elevenlabs"
  | "piper"
  | "browser";

export interface VoiceConfig {
  stt?: {
    provider?: SttProvider;
  };
  tts?: {
    provider?: TtsProvider;
    gatewayProvider?: string; // e.g. "openai" inside the dreamer gateway
    gatewayVoice?: string; // voice name for gateway provider
  };
}

export interface GeepersConfig {
  ollama: {
    url: string;
    model: string;
    keyId: string;
    keySecret: string;
    backend?: "ollama" | "mlx" | "llamacpp" | "lmstudio";
  };
  app: GeepersAppConfig;
  api?: {
    gatewayUrl: string;
    gatewayKey: string;
    allowedDomains: string[];
  };
  voice?: VoiceConfig;
}

export type BackendType = "ollama" | "mlx" | "llamacpp" | "lmstudio";
export type ModelCapability = "vision" | "tools" | "reasoning" | "fast";

export interface DiscoveredModel {
  id: string;
  name: string;
  source: "ollama" | "mlx-server" | "hf-cache" | "lmstudio";
  format: "ollama" | "mlx" | "gguf";
  sizeBytes: number;
  capabilities: ModelCapability[];
  servingBackend: BackendType;
  isRunning: boolean;
}

/** Coerce and validate app config values after parsing JSON. */
export function coerceAppConfig(
  raw: Record<string, unknown>
): GeepersAppConfig {
  return {
    temperature: Math.min(2, Math.max(0, Number(raw.temperature) || 0.85)),
    topP: Math.min(1, Math.max(0, Number(raw.topP) || 0.9)),
    maxTokens: Math.min(32768, Math.max(256, Number(raw.maxTokens) || 4096)),
    systemPrompt: typeof raw.systemPrompt === "string" ? raw.systemPrompt : "",
    enableTools: raw.enableTools !== false,
  };
}
