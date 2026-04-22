// ============================================================
// API Catalog Routes — Browse, search, and proxy public APIs
// Routes: /api/catalog, /api/catalog/search, /api/call
// ============================================================

import type { Express, Request, Response } from "express";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import type { GeepersConfig } from "./types.js";
import { sanitizeErrorDetail } from "./types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PROXY_TIMEOUT = 15_000; // 15s timeout for proxied API calls
const MAX_RESPONSE_SIZE = 100 * 1024; // 100KB max response

interface CatalogEndpoint {
  path: string;
  method: string;
  params: Record<
    string,
    { type: string; description: string; required?: boolean }
  >;
  description: string;
}

interface CatalogEntry {
  name: string;
  description: string;
  base_url: string;
  auth: string;
  endpoints: CatalogEndpoint[];
  category: string;
  docs_url: string;
}

/**
 * Load the API catalog from the JSON file (cached after first read).
 */
let _catalogCache: CatalogEntry[] | null = null;
export function loadCatalog(): CatalogEntry[] {
  if (_catalogCache) return _catalogCache;
  const catalogPath = resolve(__dirname, "..", "server", "api-catalog.json");
  const raw = readFileSync(catalogPath, "utf-8");
  _catalogCache = JSON.parse(raw) as CatalogEntry[];
  return _catalogCache;
}

/**
 * Build the set of allowed domains from the catalog base_urls
 * plus any additional domains from the config.
 */
export function buildAllowedDomains(
  catalog: CatalogEntry[],
  config: GeepersConfig
): Set<string> {
  const domains = new Set<string>();

  for (const entry of catalog) {
    try {
      const url = new URL(entry.base_url);
      domains.add(url.hostname);
    } catch {
      // Skip invalid URLs
    }
  }

  // Add configured allowed domains
  if (config.api?.allowedDomains) {
    for (const d of config.api.allowedDomains) {
      domains.add(d);
    }
  }

  return domains;
}

/**
 * Search the API catalog by keyword.
 */
export function searchCatalog(
  query: string,
  category?: string
): {
  query: string;
  category: string | null;
  results: CatalogEntry[];
  count: number;
} {
  const catalog = loadCatalog();
  const q = query.toLowerCase();

  const matches = catalog.filter(entry => {
    if (category && entry.category.toLowerCase() !== category.toLowerCase()) {
      return false;
    }
    const searchable = [
      entry.name,
      entry.description,
      entry.category,
      ...entry.endpoints.map(e => e.description),
    ]
      .join(" ")
      .toLowerCase();
    return q.split(/\s+/).every(term => searchable.includes(term));
  });

  return {
    query,
    category: category || null,
    results: matches,
    count: matches.length,
  };
}

/**
 * Call an external API with domain allowlist enforcement.
 */
export async function callExternalApi(
  url: string,
  method: string,
  allowedDomains: Set<string>,
  reqHeaders?: Record<string, string>,
  params?: Record<string, string>,
  body?: Record<string, unknown>
): Promise<{ status: number; data: unknown; truncated: boolean }> {
  const parsedUrl = new URL(url); // throws on invalid URL

  if (!allowedDomains.has(parsedUrl.hostname)) {
    throw new Error(`Domain not allowed: ${parsedUrl.hostname}`);
  }

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      parsedUrl.searchParams.set(key, String(value));
    }
  }

  const fetchOptions: RequestInit = {
    method: method.toUpperCase(),
    signal: AbortSignal.timeout(PROXY_TIMEOUT),
    headers: { Accept: "application/json", ...reqHeaders },
  };

  if (body && method.toUpperCase() === "POST") {
    fetchOptions.body = JSON.stringify(body);
    (fetchOptions.headers as Record<string, string>)["Content-Type"] =
      "application/json";
  }

  const response = await fetch(parsedUrl.toString(), fetchOptions);
  const responseText = await response.text();
  const truncated = responseText.length > MAX_RESPONSE_SIZE;
  const resultText = truncated
    ? responseText.slice(0, MAX_RESPONSE_SIZE)
    : responseText;

  let result: unknown;
  try {
    result = JSON.parse(resultText);
  } catch {
    result = resultText;
  }

  return { status: response.status, data: result, truncated };
}

/**
 * Catalog tool schemas for the tool registry.
 */
export const CATALOG_TOOLS = [
  {
    name: "search_api_catalog",
    module: "catalog",
    description:
      "Search the curated catalog of free public APIs to find an API for a specific purpose",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query describing what kind of API you need",
        },
        category: { type: "string", description: "Optional category filter" },
      },
      required: ["query"],
    },
  },
  {
    name: "call_api",
    module: "catalog",
    description:
      "Make an HTTP request to a public API. Only use this as a last resort when no dedicated tool exists. The URL domain must be in the allowed list.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "Full URL to call" },
        method: {
          type: "string",
          enum: ["GET", "POST"],
          description: "HTTP method",
        },
        params: { type: "object", description: "Query parameters" },
        body: { type: "object", description: "Request body (for POST)" },
      },
      required: ["url"],
    },
  },
];

/**
 * Register catalog routes on the Express app.
 */
export function registerCatalogRoutes(app: Express, config: GeepersConfig) {
  // -----------------------------------------------------------------------
  // GET /api/catalog — return the full catalog
  // -----------------------------------------------------------------------
  app.get("/api/catalog", (_req: Request, res: Response) => {
    try {
      const catalog = loadCatalog();
      res.json(catalog);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load catalog";
      res.status(500).json({ error: sanitizeErrorDetail(message) });
    }
  });

  // -----------------------------------------------------------------------
  // POST /api/catalog/search — keyword search across catalog entries
  // -----------------------------------------------------------------------
  app.post("/api/catalog/search", (req: Request, res: Response) => {
    try {
      const { query, category } = req.body as {
        query: string;
        category?: string;
      };

      if (!query) {
        res.status(400).json({ error: "Missing required field: query" });
        return;
      }

      res.json(searchCatalog(query, category));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Search failed";
      res.status(500).json({ error: sanitizeErrorDetail(message) });
    }
  });

  // -----------------------------------------------------------------------
  // POST /api/call — generic HTTP proxy with domain allowlist
  // -----------------------------------------------------------------------
  app.post("/api/call", async (req: Request, res: Response) => {
    try {
      const {
        url,
        method = "GET",
        headers: reqHeaders,
        params,
        body,
      } = req.body as {
        url: string;
        method?: string;
        headers?: Record<string, string>;
        params?: Record<string, string>;
        body?: Record<string, unknown>;
      };

      if (!url) {
        res.status(400).json({ error: "Missing required field: url" });
        return;
      }

      // Validate URL format
      try {
        new URL(url);
      } catch {
        res.status(400).json({ error: "Invalid URL" });
        return;
      }

      const catalog = loadCatalog();
      const allowedDomains = buildAllowedDomains(catalog, config);

      const result = await callExternalApi(
        url,
        method,
        allowedDomains,
        reqHeaders,
        params,
        body
      );
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "API call failed";

      if (message.includes("Domain not allowed")) {
        res.status(403).json({ error: "Domain not allowed" });
      } else if (
        message.includes("timeout") ||
        message.includes("TimeoutError")
      ) {
        res.status(504).json({ error: "API call timed out (15s limit)" });
      } else if (
        message.includes("ECONNREFUSED") ||
        message.includes("fetch failed")
      ) {
        res.status(502).json({ error: "Cannot connect to target API" });
      } else {
        res.status(500).json({ error: sanitizeErrorDetail(message) });
      }
    }
  });
}
