// ============================================================
// Geepers Chat Demo — Minimal Express Server
// Serves the SPA, exposes config, and proxies Ollama requests
// ============================================================

import express from 'express';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { registerOllamaProxy } from './ollama-proxy.js';
import { registerToolsProxy } from './tools-proxy.js';
import { registerCatalogRoutes } from './catalog-routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

interface GeepersConfig {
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

function loadConfig(): GeepersConfig {
  const configPath = resolve(__dirname, '..', 'geepers.config.json');
  const raw = readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as GeepersConfig;
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

const app = express();
app.use(express.json());

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// Public config (secrets stripped)
app.get('/api/config', (_req, res) => {
  try {
    const config = loadConfig();
    const safe = {
      ...config,
      ollama: {
        url: config.ollama.url,
        model: config.ollama.model,
      },
      api: config.api ? {
        gatewayUrl: config.api.gatewayUrl,
        allowedDomains: config.api.allowedDomains,
      } : undefined,
    };
    res.json(safe);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load config';
    res.status(500).json({ error: message });
  }
});

// Ollama proxy routes
const config = loadConfig();
registerOllamaProxy(app, config);

// Tools & orchestrator proxy routes
registerToolsProxy(app, config);

// API catalog routes (search, proxy)
registerCatalogRoutes(app, config);

// Static files — SPA fallback
const publicDir = resolve(__dirname, '..', 'dist', 'public');
app.use(express.static(publicDir));
app.get('*', (_req, res) => {
  res.sendFile(resolve(publicDir, 'index.html'));
});

// ---------------------------------------------------------------------------
// Listen
// ---------------------------------------------------------------------------

const PORT = Number(process.env.PORT) || 3461;
app.listen(PORT, () => {
  console.log(`Geepers Chat Demo listening on http://localhost:${PORT}`);
});
