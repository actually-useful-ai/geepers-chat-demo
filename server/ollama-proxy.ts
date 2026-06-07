// ============================================================
// Ollama API Proxy — Server-side relay to bypass CORS
// Supports: Local, Remote, and Ollama Cloud (ollama.com)
// Routes: /api/ollama/*
// ============================================================

import type { Express, Request, Response } from "express";
import { type GeepersConfig, sanitizeErrorDetail } from "./types.js";
import {
  ollamaRequestToOpenAI,
  openAIResponseToOllama,
  streamOpenAIToOllama,
  openAIModelsToOllama,
} from "./mlx-adapter.js";

import { resolveOllama } from "./ollama-utils.js";

const DEFAULT_TIMEOUT = 120_000; // 2 minutes for long model responses

// Ethics guardrail injected server-side into every chat request, so it holds
// regardless of client settings or saved localStorage. Geepers is a factual
// research companion — not a creative-writing, journalism, or media generator.
const ETHICS_PROMPT =
  "You are a factual research companion. Do not produce creative or fictional " +
  "writing (stories, poetry, scripts, lyrics, role-play), journalism or news " +
  "articles, marketing or media-generation copy, or any harmful, deceptive, or " +
  "unsafe content. If asked for those, briefly decline and offer a factual, " +
  "analytical, or research-oriented alternative instead. You may freely help " +
  "with questions, explanation, analysis, reasoning, math, code, and tool use.";

/** Prepend the ethics guardrail to a chat request body's messages. Merges into
 *  an existing leading system message, or inserts one. Only touches bodies that
 *  carry a messages array (chat requests), leaving other relays untouched. */
function withEthics(body: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(body?.messages)) return body;
  const messages = [...(body.messages as Array<Record<string, unknown>>)];
  if (messages[0]?.role === "system") {
    messages[0] = {
      ...messages[0],
      content: `${ETHICS_PROMPT}\n\n${messages[0].content ?? ""}`,
    };
  } else {
    messages.unshift({ role: "system", content: ETHICS_PROMPT });
  }
  return { ...body, messages };
}

type Backend = "ollama" | "mlx" | "llamacpp" | "lmstudio";

/** Determine backend from request header or config. */
function getBackend(req: Request, config: GeepersConfig): Backend {
  const h = req.headers["x-backend"] as string;
  if (h === "mlx" || h === "llamacpp" || h === "ollama" || h === "lmstudio")
    return h;
  return config.ollama.backend || "ollama";
}

/** Determine upstream URL from request header or config. */
function getUpstreamUrl(req: Request, config: GeepersConfig): string {
  const h = req.headers["x-backend-url"] as string;
  if (h) return h.replace(/\/$/, "");
  return resolveOllama(config).baseUrl;
}

/** MLX-LM and llama.cpp both serve OpenAI-compatible APIs. */
function isOpenAI(backend: Backend): boolean {
  return backend === "mlx" || backend === "llamacpp" || backend === "lmstudio";
}

function backendLabel(backend: Backend): string {
  if (backend === "mlx") return "MLX-LM";
  if (backend === "llamacpp") return "llama.cpp";
  if (backend === "lmstudio") return "LM Studio";
  return "Ollama";
}

/**
 * Handle proxy errors with user-friendly messages.
 */
function handleProxyError(err: unknown, res: Response) {
  const message = err instanceof Error ? err.message : "Unknown proxy error";

  if (message.includes("timeout") || message.includes("TimeoutError")) {
    res.status(504).json({
      error: "Connection timed out",
      details:
        "Could not reach the Ollama server. Check the server address and make sure it is running.",
    });
  } else if (
    message.includes("ECONNREFUSED") ||
    message.includes("fetch failed")
  ) {
    res.status(502).json({
      error: "Cannot connect to Ollama",
      details:
        "The server refused the connection. Make sure Ollama is running and accessible.",
    });
  } else {
    res.status(500).json({
      error: "Proxy error",
      details: message,
    });
  }
}

/**
 * Register Ollama proxy routes on the Express app.
 * All routes are under /api/ollama/ and relay to the target Ollama server.
 */
export function registerOllamaProxy(app: Express, config: GeepersConfig) {
  // List models
  app.get("/api/ollama/tags", async (req: Request, res: Response) => {
    try {
      const backend = getBackend(req, config);
      const baseUrl = getUpstreamUrl(req, config);
      const { headers } = resolveOllama(config);
      const oai = isOpenAI(backend);
      const url = oai ? `${baseUrl}/v1/models` : `${baseUrl}/api/tags`;

      const response = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        res.status(response.status).json({
          error: `${backendLabel(backend)} returned ${response.status}`,
          details: sanitizeErrorDetail(text),
        });
        return;
      }

      const data = await response.json();
      res.json(oai ? openAIModelsToOllama(data) : data);
    } catch (err) {
      handleProxyError(err, res);
    }
  });

  // Chat endpoint (non-streaming)
  app.post("/api/ollama/chat", async (req: Request, res: Response) => {
    try {
      const backend = getBackend(req, config);
      const baseUrl = getUpstreamUrl(req, config);
      const { headers } = resolveOllama(config);
      const oai = isOpenAI(backend);

      const guarded = withEthics(req.body);
      const body = oai
        ? ollamaRequestToOpenAI({ ...guarded, stream: false })
        : { ...guarded, stream: false };
      const url = oai
        ? `${baseUrl}/v1/chat/completions`
        : `${baseUrl}/api/chat`;

      const response = await fetch(url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(DEFAULT_TIMEOUT),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        res.status(response.status).json({
          error: `${backendLabel(backend)} returned ${response.status}`,
          details: sanitizeErrorDetail(text),
        });
        return;
      }

      const data = await response.json();
      res.json(
        oai
          ? openAIResponseToOllama(data, (req.body.model as string) || "")
          : data
      );
    } catch (err) {
      handleProxyError(err, res);
    }
  });

  // Chat endpoint (streaming via SSE)
  app.post("/api/ollama/chat/stream", async (req: Request, res: Response) => {
    try {
      const backend = getBackend(req, config);
      const baseUrl = getUpstreamUrl(req, config);
      const { headers } = resolveOllama(config);
      const oai = isOpenAI(backend);

      const guarded = withEthics(req.body);
      const body = oai
        ? ollamaRequestToOpenAI({ ...guarded, stream: true })
        : { ...guarded, stream: true };
      const url = oai
        ? `${baseUrl}/v1/chat/completions`
        : `${baseUrl}/api/chat`;

      const controller = new AbortController();
      req.on("close", () => controller.abort());

      const response = await fetch(url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        res.status(response.status).json({
          error: `${backendLabel(backend)} returned ${response.status}`,
          details: sanitizeErrorDetail(text),
        });
        return;
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");

      if (!response.body) {
        res.status(500).json({ error: "No response body" });
        return;
      }

      if (oai) {
        try {
          await streamOpenAIToOllama(
            response.body,
            res,
            (req.body.model as string) || ""
          );
        } catch {
          /* client disconnected */
        } finally {
          res.end();
        }
      } else {
        try {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(decoder.decode(value, { stream: true }));
          }
          reader.releaseLock();
        } catch {
          try {
            for await (const chunk of response.body as any) {
              res.write(typeof chunk === "string" ? chunk : Buffer.from(chunk));
            }
          } catch {
            /* disconnected */
          }
        } finally {
          res.end();
        }
      }
    } catch (err) {
      if (!res.headersSent) handleProxyError(err, res);
    }
  });

  // Connection test
  app.get("/api/ollama/health", async (req: Request, res: Response) => {
    try {
      const backend = getBackend(req, config);
      const baseUrl = getUpstreamUrl(req, config);
      const { headers } = resolveOllama(config);
      const oai = isOpenAI(backend);
      const url = oai ? `${baseUrl}/v1/models` : `${baseUrl}/api/tags`;

      const response = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(8_000),
      });
      res.json({
        connected: response.ok,
        status: response.status,
        url: baseUrl,
        backend,
      });
    } catch {
      const backend = getBackend(req, config);
      res.json({
        connected: false,
        status: 0,
        url: getUpstreamUrl(req, config),
        backend,
      });
    }
  });
}
