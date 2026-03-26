// ============================================================
// Shared server types
// ============================================================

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
