// ============================================================
// Ollama API Client — Uses Backend Proxy to bypass CORS
// All requests go through /api/ollama/* on our server
// The server relays to the actual Ollama endpoint
// ============================================================

import type {
  OllamaChatRequest,
  OllamaChatChunk,
  OllamaModel,
  DiscoveredModel,
  ToolCall,
  AppSettings,
  ConnectionMode,
  BackendType,
} from "./types";
import { OLLAMA_CLOUD_URL } from "./types";
import { apiUrl } from "./api-base";

export class OllamaClient {
  private baseUrl: string;
  private apiKey: string;
  private connectionMode: ConnectionMode;
  private backend: BackendType = "mlx";
  private backendUrl: string = "http://localhost:8080";

  constructor() {
    this.baseUrl = "http://localhost:8080";
    this.apiKey = "";
    this.connectionMode = "local";
  }

  configure(settings: {
    baseUrl?: string;
    apiKey?: string;
    connectionMode?: ConnectionMode;
    backend?: BackendType;
    backendUrl?: string;
  }) {
    if (settings.baseUrl) this.baseUrl = settings.baseUrl.replace(/\/$/, "");
    if (settings.apiKey !== undefined) this.apiKey = settings.apiKey;
    if (settings.connectionMode) this.connectionMode = settings.connectionMode;
    if (settings.backend) this.backend = settings.backend;
    if (settings.backendUrl) this.backendUrl = settings.backendUrl.replace(/\/$/, "");
  }

  setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/$/, "");
  }

  setApiKey(key: string) {
    this.apiKey = key;
  }

  setConnectionMode(mode: ConnectionMode) {
    this.connectionMode = mode;
  }

  /** Build common request headers including backend routing */
  private getProxyHeaders(): Record<string, string> {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (this.backend) h["x-backend"] = this.backend;
    if (this.backendUrl) h["x-backend-url"] = this.backendUrl;
    return h;
  }

  async listModels(): Promise<OllamaModel[]> {
    const res = await fetch(apiUrl("/api/ollama/tags"), {
      headers: this.getProxyHeaders(),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const data = await res
        .json()
        .catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.models || [];
  }

  async discoverModels(): Promise<DiscoveredModel[]> {
    try {
      const res = await fetch(apiUrl("/api/models/discover"), {
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return data.models || [];
    } catch {
      return [];
    }
  }

  /**
   * One-shot non-streaming chat with a specific model/backend.
   * Used for background tasks (title generation, summaries).
   */
  static async quickChat(
    model: string,
    backend: BackendType,
    backendUrl: string,
    messages: Array<{ role: string; content: string }>,
    maxTokens = 100
  ): Promise<string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-backend": backend,
      "x-backend-url": backendUrl,
    };
    const res = await fetch(apiUrl("/api/ollama/chat"), {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        options: { num_predict: maxTokens },
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`quickChat failed: HTTP ${res.status}`);
    const data = await res.json();
    return data.message?.content?.trim() || "";
  }

  async checkConnection(): Promise<boolean> {
    try {
      const res = await fetch(apiUrl("/api/ollama/health"), {
        headers: this.getProxyHeaders(),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return false;
      const data = await res.json();
      return data.connected === true;
    } catch {
      return false;
    }
  }

  async *streamChat(
    request: OllamaChatRequest,
    signal?: AbortSignal
  ): AsyncGenerator<OllamaChatChunk> {
    const res = await fetch(apiUrl("/api/ollama/chat/stream"), {
      method: "POST",
      headers: this.getProxyHeaders(),
      body: JSON.stringify(request),
      signal,
    });

    if (!res.ok) {
      const data = await res
        .json()
        .catch(() => ({ error: `HTTP ${res.status}` }));
      const detail = data.details ? `: ${data.details}` : "";
      throw new Error(
        (data.error || `Ollama error (${res.status})`) + detail
      );
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const chunk: OllamaChatChunk = JSON.parse(trimmed);
            yield chunk;
          } catch {
            // Skip malformed JSON lines
          }
        }
      }

      // Process remaining buffer
      if (buffer.trim()) {
        try {
          yield JSON.parse(buffer.trim());
        } catch {
          // Skip
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  async chat(
    request: OllamaChatRequest,
    signal?: AbortSignal
  ): Promise<OllamaChatChunk> {
    const res = await fetch(apiUrl("/api/ollama/chat"), {
      method: "POST",
      headers: this.getProxyHeaders(),
      body: JSON.stringify(request),
      signal,
    });

    if (!res.ok) {
      const data = await res
        .json()
        .catch(() => ({ error: `HTTP ${res.status}` }));
      const detail = data.details ? `: ${data.details}` : "";
      throw new Error(
        (data.error || `Ollama error (${res.status})`) + detail
      );
    }

    return res.json();
  }

  buildRequest(
    messages: Array<{
      role: string;
      content: string;
      images?: string[];
      tool_calls?: ToolCall[];
      tool_name?: string;
    }>,
    settings: AppSettings,
    model?: string
  ): OllamaChatRequest {
    const req: OllamaChatRequest = {
      model: model || settings.defaultModel,
      messages: messages.map(m => {
        const msg: Record<string, unknown> = {
          role: m.role,
          content: m.content,
        };
        if (m.images?.length) msg.images = m.images;
        if (m.tool_calls?.length) msg.tool_calls = m.tool_calls;
        if (m.tool_name) msg.tool_name = m.tool_name;
        return msg as OllamaChatRequest["messages"][0];
      }),
      options: {
        temperature: settings.temperature,
        top_p: settings.topP,
        num_predict: settings.maxTokens,
      },
    };

    if (settings.enableThinking) {
      req.think = true;
    }

    return req;
  }
}

// Tool execution is now handled by tool-service.ts
// import { executeTool } from './tool-service' for builtin + remote tool execution

// Singleton client
export const ollamaClient = new OllamaClient();
