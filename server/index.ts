// ============================================================
// File Purpose: Serve the Geepers SPA and its protected API relays.
// Primary Components: Config loading, rate limits, model/tool/cloud routes.
// Inputs/Outputs: HTTP requests in; static assets, JSON, and SSE responses out.
// ============================================================

import express from "express";
import rateLimit from "express-rate-limit";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { isIP } from "net";
import { registerOllamaProxy } from "./ollama-proxy.js";
import { registerToolsProxy } from "./tools-proxy.js";
import { registerCatalogRoutes } from "./catalog-routes.js";
import { registerDiscoveryRoutes } from "./model-discovery.js";
import { registerBrainstormProxy } from "./brainstorm-proxy.js";
import { registerEnrichRoutes } from "./enrich.js";
import { registerVoiceRoutes } from "./voice-proxy.js";
import { registerCloudProxy } from "./cloud-proxy.js";
import {
  type GeepersConfig,
  type SttProvider,
  type TtsProvider,
  coerceAppConfig,
} from "./types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ---------------------------------------------------------------------------
// Config — loads from file with env var overrides
// ---------------------------------------------------------------------------

function loadConfig(): GeepersConfig {
  const configPath = resolve(__dirname, "..", "geepers.config.json");
  let config: GeepersConfig;

  if (existsSync(configPath)) {
    const raw = readFileSync(configPath, "utf-8");
    const parsed = JSON.parse(raw);
    config = {
      ...parsed,
      app: coerceAppConfig(parsed.app || {}),
    } as GeepersConfig;
  } else {
    // Fall back to env vars when no config file exists
    config = {
      ollama: { url: "", model: "", keyId: "", keySecret: "" },
      app: {
        temperature: 0.85,
        topP: 0.9,
        maxTokens: 4096,
        systemPrompt: "",
        enableTools: true,
      },
    };
  }

  // Environment variable overrides (take precedence over file values)
  if (process.env.OLLAMA_URL) config.ollama.url = process.env.OLLAMA_URL;
  if (process.env.OLLAMA_MODEL) config.ollama.model = process.env.OLLAMA_MODEL;
  if (process.env.OLLAMA_KEY_ID)
    config.ollama.keyId = process.env.OLLAMA_KEY_ID;
  if (process.env.OLLAMA_KEY_SECRET)
    config.ollama.keySecret = process.env.OLLAMA_KEY_SECRET;
  if (process.env.OLLAMA_BACKEND)
    config.ollama.backend = process.env.OLLAMA_BACKEND as "ollama" | "mlx";

  if (process.env.GATEWAY_URL || process.env.GATEWAY_KEY) {
    if (!config.api)
      config.api = { gatewayUrl: "", gatewayKey: "", allowedDomains: [] };
    if (process.env.GATEWAY_URL)
      config.api.gatewayUrl = process.env.GATEWAY_URL;
    if (process.env.GATEWAY_KEY)
      config.api.gatewayKey = process.env.GATEWAY_KEY;
  }

  // Voice config — provider defaults; backends read their own env vars
  if (!config.voice) config.voice = {};
  if (!config.voice.stt) config.voice.stt = {};
  if (!config.voice.tts) config.voice.tts = {};
  if (process.env.STT_PROVIDER) {
    config.voice.stt.provider = process.env.STT_PROVIDER as SttProvider;
  }
  if (process.env.TTS_PROVIDER) {
    config.voice.tts.provider = process.env.TTS_PROVIDER as TtsProvider;
  }
  if (process.env.GATEWAY_TTS_PROVIDER) {
    config.voice.tts.gatewayProvider = process.env.GATEWAY_TTS_PROVIDER;
  }
  if (process.env.GATEWAY_TTS_VOICE) {
    config.voice.tts.gatewayVoice = process.env.GATEWAY_TTS_VOICE;
  }

  return config;
}

function validateConfig(config: GeepersConfig) {
  if (!config.ollama.url) {
    console.warn(
      "[config] No Ollama URL configured — set OLLAMA_URL or ollama.url in geepers.config.json"
    );
  }
  if (!config.ollama.model) {
    console.warn(
      "[config] No model configured — set OLLAMA_MODEL or ollama.model in geepers.config.json"
    );
  }
  if (!config.api?.gatewayKey) {
    console.warn(
      "[config] No gateway API key — tool proxying will be disabled. Set GATEWAY_KEY or api.gatewayKey"
    );
  }
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

const app = express();

// Express receives traffic from the local Caddy/proxy layer. Trust that one
// direct hop only. When Cloudflare supplies a valid client address, normalize
// X-Forwarded-For to that single value before rate limiting. This avoids trusting
// a variable-length chain where a client-controlled leftmost address could win.
app.set("trust proxy", 1);

function isInternalProxy(address: string | undefined): boolean {
  if (!address) return false;
  const normalized = address.replace(/^::ffff:/, "");
  if (
    normalized === "::1" ||
    normalized === "127.0.0.1" ||
    normalized.startsWith("10.") ||
    normalized.startsWith("192.168.")
  ) {
    return true;
  }
  const match = normalized.match(/^172\.(\d+)\./);
  return !!match && Number(match[1]) >= 16 && Number(match[1]) <= 31;
}

app.use((req, _res, next) => {
  const forwardedClient = req.get("CF-Connecting-IP")?.trim();
  if (
    forwardedClient &&
    isIP(forwardedClient) > 0 &&
    isInternalProxy(req.socket.remoteAddress)
  ) {
    req.headers["x-forwarded-for"] = forwardedClient;
  }
  next();
});

// Strip /geepers base path prefix so routes work in both dev and production.
// In dev, Vite's proxy rewrites /geepers/api → /api before forwarding to Express.
// In production (or behind a reverse proxy), the frontend sends /geepers/api/...
// but Express routes are registered at /api/..., so we strip the prefix here.
app.use((req, _res, next) => {
  if (req.path.startsWith("/geepers/")) {
    req.url = req.url.replace(/^\/geepers/, "");
  }
  next();
});

// Native WKWebView calls every API route from capacitor://localhost. Handle
// preflight centrally so config, voice, tools, and cloud chat share one explicit
// allowlist instead of relying on route-specific or wildcard CORS behavior.
const DEFAULT_CLIENT_ORIGINS = new Set([
  "capacitor://localhost",
  "ionic://localhost",
  "http://localhost",
  "https://localhost",
  "https://dr.eamer.dev",
  "https://geepers.ai",
]);
const configuredClientOrigins = (process.env.GEEPERS_ALLOWED_ORIGINS || "")
  .split(",")
  .map(value => value.trim())
  .filter(Boolean);

app.use("/api", (req, res, next) => {
  const origin = req.get("Origin");
  if (!origin) {
    next();
    return;
  }
  const localDevelopmentOrigin =
    /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
  const allowed =
    DEFAULT_CLIENT_ORIGINS.has(origin) ||
    localDevelopmentOrigin ||
    configuredClientOrigins.includes(origin);
  if (!allowed) {
    res.status(403).json({ error: "Origin is not allowed." });
    return;
  }

  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Device-Id");
  res.setHeader("Vary", "Origin");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

// Cloud chat is text-only and gets a much smaller parser ceiling. Express skips
// the later parser once this route-specific parser has populated req.body.
app.use("/api/cloud/chat", express.json({ limit: "512kb" }));
app.use(express.json({ limit: "10mb" }));

// Rate limiting — prevent abuse of proxy endpoints.
//
// Two layers, because per-IP limiting alone is not spoof-proof on a public,
// unauthenticated relay:
//   1. Per-IP token bucket (express-rate-limit). Depends on req.ip, which only
//      became trustworthy once `trust proxy` was corrected above. 15/min for the
//      generation path: this is an unauthenticated relay attaching the server's
//      own Ollama Cloud key, so a slower ceiling than the old 30/min is the right
//      default for a single human at a keyboard. Tools/catalog stay at 30/min.
//   2. Global concurrency cap on the generation path: a hard ceiling of
//      MAX_INFLIGHT simultaneous in-flight chat/generation requests, returning
//      503 when saturated. This is independent of per-IP keying, so it holds even
//      if an attacker rotates IPs or forges X-Forwarded-For — it caps total load
//      on the upstream model regardless of who is asking.
const toolLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});
const chatLimiter = rateLimit({
  windowMs: 60_000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
});
// Voice and auxiliary routes get their own buckets. Sharing the chat bucket
// meant a single voice turn (STT -> chat -> enrich -> TTS) burned ~4 of the 15
// chat requests/min and users hit 429s after three or four spoken turns.
const voiceLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});
const auxLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

// Global concurrency backstop for the generation path. Spoof-proof: keyed on a
// single process-wide counter, not on anything the client can set. Decrements on
// response finish/close so a disconnecting client (the SSE path aborts upstream
// on req close) frees its slot — matching the existing disconnect handling in
// ollama-proxy.ts.
const MAX_INFLIGHT = Number(process.env.MAX_INFLIGHT_GENERATION) || 8;
let inFlight = 0;
const concurrencyCap: express.RequestHandler = (req, res, next) => {
  if (inFlight >= MAX_INFLIGHT) {
    res.setHeader("Retry-After", "5");
    res.status(503).json({
      error: "Server busy",
      details:
        "Too many generations in progress right now. Please retry in a few seconds.",
    });
    return;
  }
  inFlight++;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    inFlight--;
  };
  res.on("finish", release);
  res.on("close", release);
  next();
};

app.use("/api/tools/execute", toolLimiter);
app.use("/api/call", toolLimiter);
app.use("/api/ollama/chat", chatLimiter);
app.use("/api/cloud/chat", chatLimiter);
// Concurrency cap covers both the non-streaming and SSE chat endpoints
// (/api/ollama/chat and /api/ollama/chat/stream).
app.use("/api/ollama/chat", concurrencyCap);
app.use("/api/cloud/chat", concurrencyCap);

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

// Public config (secrets stripped)
app.get("/api/config", (_req, res) => {
  try {
    const config = loadConfig();
    const safe = {
      ...config,
      ollama: {
        url: config.ollama.url,
        model: config.ollama.model,
        backend: config.ollama.backend || "ollama",
      },
      api: config.api
        ? {
            gatewayUrl: config.api.gatewayUrl,
            allowedDomains: config.api.allowedDomains,
          }
        : undefined,
    };
    res.json(safe);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load config";
    res.status(500).json({ error: message });
  }
});

// Load and validate config
const config = loadConfig();
validateConfig(config);

// Ollama proxy routes
registerOllamaProxy(app, config);

// Model discovery routes (unified multi-backend scanning)
registerDiscoveryRoutes(app, config);

// Tools & orchestrator proxy routes
registerToolsProxy(app, config);

// App-owned optional cloud inference; provider and credential stay server-side.
registerCloudProxy(app, config);

// API catalog routes (search, proxy)
registerCatalogRoutes(app, config);

// Brainstorm routes (hex tile expansion, chat-to-grid conversion)
app.use("/api/brainstorm", auxLimiter);
registerBrainstormProxy(app, config);

// Enrich routes (tool result enrichment, dynamic presets)
app.use("/api/enrich", auxLimiter);
registerEnrichRoutes(app, config);

// Voice routes (TTS + STT proxy with pluggable provider backends)
app.use("/api/tts", voiceLimiter);
app.use("/api/stt", voiceLimiter);
registerVoiceRoutes(app, config);

// Static files — SPA fallback
const publicDir = resolve(__dirname, "..", "dist", "public");
app.use(express.static(publicDir));
app.get("*", (_req, res) => {
  res.sendFile(resolve(publicDir, "index.html"));
});

// ---------------------------------------------------------------------------
// Listen
// ---------------------------------------------------------------------------

const PORT = Number(process.env.PORT) || 3461;
const HOST = process.env.HOST || "127.0.0.1";
app.listen(PORT, HOST, () => {
  console.log(`Geepers Chat Demo listening on http://${HOST}:${PORT}`);
});
