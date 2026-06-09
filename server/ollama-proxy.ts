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

// In production this is a public, unauthenticated relay reachable from the
// internet. A client-supplied x-backend-url used to be honored verbatim and the
// server's own Ollama Cloud Bearer key was attached to *every* upstream request,
// so an attacker could exfiltrate the live credential by pointing the proxy at a
// host they control. We now lock the upstream down: only the configured Ollama
// host is trusted, and the Authorization header is attached only when the
// resolved upstream host matches it. Set GEEPERS_ALLOW_CLIENT_BACKEND=1 to opt
// back into client-chosen backends (for local/dev use of MLX, llama.cpp, etc.) —
// even then, credentials are still only attached to the configured host, and
// private/loopback targets are always rejected.
const ALLOW_CLIENT_BACKEND =
  process.env.GEEPERS_ALLOW_CLIENT_BACKEND === "1";

/** Reject upstreams that aren't plain http(s), or that point at the local
 *  network / loopback / link-local / cloud-metadata ranges (SSRF guard). */
function isUnsafeUpstream(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return true; // unparseable → unsafe
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return true;

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  // Loopback / unspecified / link-local hostnames
  if (
    host === "localhost" ||
    host === "::1" ||
    host === "::" ||
    host === "0.0.0.0" ||
    host.endsWith(".localhost")
  ) {
    return true;
  }

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1) → check the embedded v4
  const mapped = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  const v4 = mapped ? mapped[1] : host;
  const octets = v4.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (octets) {
    const [a, b] = [Number(octets[1]), Number(octets[2])];
    if (a === 127) return true; // 127/8 loopback
    if (a === 10) return true; // 10/8 private
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12 private
    if (a === 192 && b === 168) return true; // 192.168/16 private
    if (a === 169 && b === 254) return true; // 169.254/16 link-local (metadata)
    if (a === 0) return true; // 0/8 "this network"
  }

  return false;
}

/** Resolve the upstream URL plus the auth headers that may safely be attached
 *  to it. Credentials are returned ONLY when the resolved upstream host equals
 *  the configured Ollama host; any other (client-supplied) host is proxied with
 *  no Authorization header so the configured key can never leak. Throws on an
 *  unsafe/private/non-http(s) target. */
function resolveUpstream(
  req: Request,
  config: GeepersConfig
): { baseUrl: string; headers: Record<string, string> } {
  const { baseUrl: configuredUrl, headers: configuredHeaders } =
    resolveOllama(config);

  // Default (and the only option in production): force the configured upstream
  // and attach the configured credentials.
  if (!ALLOW_CLIENT_BACKEND) {
    return { baseUrl: configuredUrl, headers: configuredHeaders };
  }

  // Opt-in flexibility for local/dev: honor x-backend-url, but vet it and only
  // attach credentials when it resolves to the configured host.
  const supplied = (req.headers["x-backend-url"] as string | undefined)?.trim();
  if (!supplied) {
    return { baseUrl: configuredUrl, headers: configuredHeaders };
  }

  const candidate = supplied.replace(/\/$/, "");
  if (isUnsafeUpstream(candidate)) {
    throw new Error("Disallowed upstream URL");
  }

  let sameHost = false;
  try {
    sameHost = new URL(candidate).host === new URL(configuredUrl).host;
  } catch {
    sameHost = false;
  }

  return {
    baseUrl: candidate,
    headers: sameHost ? configuredHeaders : {},
  };
}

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
      const { baseUrl, headers } = resolveUpstream(req, config);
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
      const { baseUrl, headers } = resolveUpstream(req, config);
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
      const { baseUrl, headers } = resolveUpstream(req, config);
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
    const backend = getBackend(req, config);
    let baseUrl = "";
    try {
      const upstream = resolveUpstream(req, config);
      baseUrl = upstream.baseUrl;
      const oai = isOpenAI(backend);
      const url = oai ? `${baseUrl}/v1/models` : `${baseUrl}/api/tags`;

      const response = await fetch(url, {
        headers: upstream.headers,
        signal: AbortSignal.timeout(8_000),
      });
      res.json({
        connected: response.ok,
        status: response.status,
        url: baseUrl,
        backend,
      });
    } catch {
      res.json({
        connected: false,
        status: 0,
        url: baseUrl,
        backend,
      });
    }
  });
}
