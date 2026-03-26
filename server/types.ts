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

export interface GeepersConfig {
  ollama: {
    url: string;
    model: string;
    keyId: string;
    keySecret: string;
  };
  app: Record<string, unknown>;
  api?: {
    gatewayUrl: string;
    gatewayKey: string;
    allowedDomains: string[];
  };
}
