// ============================================================
// Geepers Chat Demo — Minimal Express Server
// Serves the SPA, exposes config, and proxies Ollama requests
// ============================================================

import express from "express";
import rateLimit from "express-rate-limit";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { registerOllamaProxy } from "./ollama-proxy.js";
import { registerToolsProxy } from "./tools-proxy.js";
import { registerCatalogRoutes } from "./catalog-routes.js";
import { registerDiscoveryRoutes } from "./model-discovery.js";
import { registerBrainstormProxy } from "./brainstorm-proxy.js";
import { registerEnrichRoutes } from "./enrich.js";
import { type GeepersConfig, coerceAppConfig } from "./types.js";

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

// Trust proxy — behind Caddy reverse proxy
app.set("trust proxy", 1);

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

app.use(express.json({ limit: "10mb" }));

// Rate limiting — prevent abuse of proxy endpoints
const toolLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});
const chatLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/tools/execute", toolLimiter);
app.use("/api/call", toolLimiter);
app.use("/api/ollama/chat", chatLimiter);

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

// API catalog routes (search, proxy)
registerCatalogRoutes(app, config);

// Brainstorm routes (hex tile expansion, chat-to-grid conversion)
registerBrainstormProxy(app, config);
app.use("/api/brainstorm", chatLimiter);

// Enrich routes (tool result enrichment, dynamic presets)
registerEnrichRoutes(app, config);
app.use("/api/enrich", chatLimiter);

// Download proxy — CORS bypass for file downloads
app.get("/api/download", async (req, res) => {
  const url = req.query.url as string;
  const filename = (req.query.filename as string) || "download";
  if (!url) {
    res.status(400).json({ error: "Missing url parameter" });
    return;
  }
  try {
    const upstream = await fetch(url, {
      signal: AbortSignal.timeout(30_000),
    });
    if (!upstream.ok) {
      res
        .status(upstream.status)
        .json({ error: `Upstream returned ${upstream.status}` });
      return;
    }
    const contentType =
      upstream.headers.get("content-type") || "application/octet-stream";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.send(buffer);
  } catch {
    res.status(502).json({ error: "Failed to fetch file" });
  }
});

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
app.listen(PORT, () => {
  console.log(`Geepers Chat Demo listening on http://localhost:${PORT}`);
});
