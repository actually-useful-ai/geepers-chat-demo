// ============================================================
// Tools & Orchestrator Proxy — Server-side relay to gateway API
// Routes: /api/tools, /api/tools/execute
// ============================================================

import type { Express, Request, Response } from "express";
import {
  CATALOG_TOOLS,
  loadCatalog,
  buildAllowedDomains,
  searchCatalog,
  callExternalApi,
} from "./catalog-routes.js";
import { type GeepersConfig, sanitizeErrorDetail } from "./types.js";

const STANDARD_TIMEOUT = 30_000; // 30s for regular tools
const ORCHESTRATOR_TIMEOUT = 120_000; // 2 min for orchestrators
const POLL_INTERVAL = 2_000; // 2s between status polls

/**
 * Curated gateway tools with hand-written schemas.
 * The gateway's tool registry returns empty schemas, so we supply our own.
 * Only tools verified to work are included.
 */
const CURATED_GATEWAY_TOOLS = [
  {
    name: "weather_get_current",
    module: "weather_data",
    description:
      "Get current weather conditions. Accepts a city name (geocoded automatically) or latitude/longitude.",
    parameters: {
      type: "object",
      properties: {
        location: {
          type: "string",
          description: 'City name, e.g. "Tokyo" or "New York, NY"',
        },
        latitude: {
          type: "number",
          description: "Latitude (use instead of location if known)",
        },
        longitude: {
          type: "number",
          description: "Longitude (use instead of location if known)",
        },
      },
    },
  },
  {
    name: "weather_get_forecast",
    module: "weather_data",
    description:
      "Get weather forecast. Accepts a city name (geocoded automatically) or latitude/longitude.",
    parameters: {
      type: "object",
      properties: {
        location: {
          type: "string",
          description: 'City name, e.g. "Tokyo" or "New York, NY"',
        },
        latitude: {
          type: "number",
          description: "Latitude (use instead of location if known)",
        },
        longitude: {
          type: "number",
          description: "Longitude (use instead of location if known)",
        },
        periods: {
          type: "number",
          description: "Number of forecast periods (default 7)",
        },
      },
    },
  },
  {
    name: "wikipedia_search",
    module: "wikipedia_data",
    description: "Search Wikipedia articles by keyword",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        limit: { type: "number", description: "Max results (default 5)" },
      },
      required: ["query"],
    },
  },
  {
    name: "wikipedia_get_summary",
    module: "wikipedia_data",
    description: "Get a summary of a specific Wikipedia article",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Wikipedia article title" },
      },
      required: ["title"],
    },
  },
  {
    name: "arxiv_search",
    module: "arxiv_data",
    description: "Search academic papers on arXiv",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query for academic papers",
        },
        max_results: { type: "number", description: "Max results (default 5)" },
        category: {
          type: "string",
          description: "arXiv category (e.g. cs.AI, physics.hep-th)",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "nasa_get_apod",
    module: "nasa_data",
    description: "Get NASA Astronomy Picture of the Day",
    parameters: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "Date in YYYY-MM-DD format (default: today)",
        },
      },
    },
  },
  {
    name: "news_top_headlines",
    module: "news_data",
    description: "Get top news headlines",
    parameters: {
      type: "object",
      properties: {
        country: {
          type: "string",
          description: "Country code (e.g. us, gb, au)",
        },
        category: {
          type: "string",
          description:
            "Category: business, entertainment, health, science, sports, technology",
        },
        q: { type: "string", description: "Search keyword in headlines" },
      },
    },
  },
  {
    name: "news_search",
    module: "news_data",
    description: "Search news articles by keyword",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        language: {
          type: "string",
          description: "Language code (default: en)",
        },
        sort_by: {
          type: "string",
          description: "Sort: relevancy, popularity, publishedAt",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "semantic_scholar_search",
    module: "semantic_scholar_data",
    description: "Search academic papers on Semantic Scholar",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        limit: { type: "number", description: "Max results (default 5)" },
        year: {
          type: "string",
          description: "Filter by year (e.g. 2024, 2020-2024)",
        },
      },
      required: ["query"],
    },
  },
];

/**
 * Orchestrator tool definitions.
 */
const ORCHESTRATOR_TOOLS = [
  {
    name: "deep_research",
    module: "orchestration",
    description: "Perform deep hierarchical research on a complex topic",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "The research question" },
        depth: {
          type: "string",
          enum: ["quick", "standard", "deep"],
          description: "Research depth",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "multi_search",
    module: "orchestration",
    description: "Search across multiple sources for diverse perspectives",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        sources: {
          type: "array",
          items: { type: "string" },
          description: "Source types: text, news, academic, social, technical",
        },
      },
      required: ["query"],
    },
  },
];

/** Set of curated tool names for quick lookup */
const CURATED_TOOL_NAMES = new Set(CURATED_GATEWAY_TOOLS.map(t => t.name));

/**
 * Poll a gateway orchestration task until it completes or times out.
 */
async function pollTaskStatus(
  gatewayUrl: string,
  taskId: string,
  headers: Record<string, string>
): Promise<unknown> {
  const deadline = Date.now() + ORCHESTRATOR_TIMEOUT;

  while (Date.now() < deadline) {
    const statusRes = await fetch(
      `${gatewayUrl}/v1/orchestrate/${taskId}/status`,
      {
        headers,
        signal: AbortSignal.timeout(10_000),
      }
    );

    if (!statusRes.ok) {
      const text = await statusRes.text().catch(() => "");
      throw new Error(`Status poll returned ${statusRes.status}: ${text}`);
    }

    const statusData = (await statusRes.json()) as Record<string, unknown>;

    if (statusData.status === "complete" || statusData.status === "completed") {
      return statusData.result ?? statusData;
    }

    if (statusData.status === "error" || statusData.status === "failed") {
      throw new Error(
        (statusData.error as string) || "Orchestration task failed"
      );
    }

    // Wait before next poll
    await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL));
  }

  throw new Error("Orchestration timed out after 120s");
}

/**
 * Map WMO weather interpretation codes to descriptions.
 * https://open-meteo.com/en/docs#weathervariables
 */
function weatherCodeToDescription(code: number | undefined): string {
  if (code === undefined) return "Unknown";
  const descriptions: Record<number, string> = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
  };
  return descriptions[code] || `Weather code ${code}`;
}

/**
 * Check if coordinates are likely within the US (continental + Alaska + Hawaii).
 */
function isLikelyUS(lat: number, lon: number): boolean {
  return (
    (lat >= 24 && lat <= 50 && lon >= -125 && lon <= -66) || // Continental US
    (lat >= 51 && lat <= 72 && lon >= -180 && lon <= -130) || // Alaska
    (lat >= 18 && lat <= 23 && lon >= -161 && lon <= -154) // Hawaii
  );
}

/**
 * Register tool proxy routes on the Express app.
 * All routes are under /api/tools/ and relay to the gateway API.
 */
export function registerToolsProxy(app: Express, config: GeepersConfig) {
  const apiConfig = config.api;

  // -----------------------------------------------------------------------
  // GET /api/tools — list available tools
  // -----------------------------------------------------------------------
  app.get("/api/tools", async (_req: Request, res: Response) => {
    try {
      const categories: Record<string, string[]> = {};

      // Use curated tools with hand-written schemas instead of gateway's empty schemas
      const allTools = [
        ...CURATED_GATEWAY_TOOLS,
        ...ORCHESTRATOR_TOOLS,
        ...CATALOG_TOOLS,
      ];

      // Build categories index
      for (const tool of allTools) {
        const mod = (tool.module as string) || "uncategorized";
        if (!categories[mod]) {
          categories[mod] = [];
        }
        categories[mod].push(tool.name as string);
      }

      res.json({
        categories,
        tools: allTools,
        count: allTools.length,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to fetch tools";
      res.status(500).json({ error: message });
    }
  });

  // -----------------------------------------------------------------------
  // POST /api/tools/execute — execute a tool by name
  // -----------------------------------------------------------------------
  app.post("/api/tools/execute", async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { name, arguments: args } = req.body as {
        name: string;
        arguments: Record<string, unknown>;
      };

      if (!name) {
        res.status(400).json({ error: "Missing required field: name" });
        return;
      }

      console.log(`[tools] executing ${name}`, args ? Object.keys(args) : []);

      // ----- Geocode weather location if needed -----
      if (
        (name === "weather_get_current" || name === "weather_get_forecast") &&
        args?.location &&
        !args?.latitude
      ) {
        try {
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(String(args.location))}&format=json&limit=1`,
            {
              headers: { "User-Agent": "Geepers/1.0" },
              signal: AbortSignal.timeout(5000),
            }
          );
          const geoData = (await geoRes.json()) as Array<{
            lat: string;
            lon: string;
            display_name: string;
          }>;
          if (geoData.length > 0) {
            const lat = parseFloat(geoData[0].lat);
            const lon = parseFloat(geoData[0].lon);

            // Non-US locations: use Open-Meteo (free, global, no key)
            if (!isLikelyUS(lat, lon)) {
              console.log(
                `[tools] ${name}: non-US location (${lat},${lon}), using Open-Meteo`
              );
              const omParams = new URLSearchParams({
                latitude: String(lat),
                longitude: String(lon),
                current_weather: "true",
                daily:
                  "temperature_2m_max,temperature_2m_min,precipitation_sum",
                timezone: "auto",
              });
              const omRes = await fetch(
                `https://api.open-meteo.com/v1/forecast?${omParams}`,
                { signal: AbortSignal.timeout(10_000) }
              );
              if (omRes.ok) {
                const data = (await omRes.json()) as Record<string, unknown>;
                const cw = data.current_weather as Record<string, unknown> | undefined;
                console.log(
                  `[tools] ${name} -> 200 (Open-Meteo) ${Date.now() - start}ms`
                );
                res.json({
                  result: {
                    location: geoData[0].display_name,
                    temperature: cw?.temperature,
                    unit: "\u00b0C",
                    conditions: weatherCodeToDescription(
                      cw?.weathercode as number | undefined
                    ),
                    wind_speed: cw?.windspeed,
                    wind_unit: "km/h",
                    source: "Open-Meteo",
                  },
                });
                return;
              }
              // Fall through to gateway on Open-Meteo failure
              console.log(
                `[tools] ${name}: Open-Meteo failed (${omRes.status}), trying gateway`
              );
            }

            // US locations: set coordinates for NWS via gateway
            args.latitude = lat;
            args.longitude = lon;
            delete args.location;
          } else {
            res.json({
              result: `Could not find coordinates for "${args.location}". Try a more specific location name.`,
            });
            return;
          }
        } catch {
          res.json({
            result: `Could not geocode "${args.location}". Try providing latitude and longitude directly.`,
          });
          return;
        }
      }

      // ----- search_api_catalog (local catalog search) -----
      if (name === "search_api_catalog") {
        const result = searchCatalog(
          String(args?.query || ""),
          args?.category as string | undefined
        );
        console.log(
          `[tools] ${name} -> ${result.count} results ${Date.now() - start}ms`
        );
        res.json({ result });
        return;
      }

      // ----- call_api (local HTTP proxy) -----
      if (name === "call_api") {
        const catalog = loadCatalog();
        const allowedDomains = buildAllowedDomains(catalog, config);
        try {
          const result = await callExternalApi(
            String(args?.url || ""),
            String(args?.method || "GET"),
            allowedDomains,
            args?.headers as Record<string, string> | undefined,
            args?.params as Record<string, string> | undefined,
            args?.body as Record<string, unknown> | undefined
          );
          console.log(
            `[tools] ${name} -> ${result.status} ${Date.now() - start}ms`
          );
          res.json({ result });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "API call failed";
          console.log(`[tools] ${name} failed: ${msg}`);
          if (msg.includes("Domain not allowed")) {
            res.status(403).json({ error: msg });
          } else {
            res.status(500).json({ error: msg });
          }
        }
        return;
      }

      // ----- Gateway tools require API config -----
      if (!apiConfig) {
        res.status(503).json({ error: "Gateway API is not configured" });
        return;
      }

      const { gatewayUrl, gatewayKey } = apiConfig;
      const headers: Record<string, string> = {
        "X-API-Key": gatewayKey,
        "Content-Type": "application/json",
      };

      // ----- deep_research (orchestrator) -----
      if (name === "deep_research") {
        const startRes = await fetch(
          `${gatewayUrl}/v1/orchestrate/dream-cascade`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ query: args?.query, depth: args?.depth }),
            signal: AbortSignal.timeout(STANDARD_TIMEOUT),
          }
        );

        if (!startRes.ok) {
          const text = await startRes.text().catch(() => "");
          console.log(
            `[tools] ${name} failed: gateway ${startRes.status} ${Date.now() - start}ms`
          );
          res.status(startRes.status).json({
            error: `Gateway returned ${startRes.status}`,
            details: sanitizeErrorDetail(text),
          });
          return;
        }

        const startData = (await startRes.json()) as { task_id: string };
        const result = await pollTaskStatus(gatewayUrl, startData.task_id, {
          "X-API-Key": gatewayKey,
        });

        console.log(
          `[tools] ${name} -> complete ${Date.now() - start}ms`
        );
        res.json(result);
        return;
      }

      // ----- multi_search (orchestrator) -----
      if (name === "multi_search") {
        const response = await fetch(`${gatewayUrl}/v1/data/multi-search`, {
          method: "POST",
          headers,
          body: JSON.stringify({ topic: args?.query, sources: args?.sources }),
          signal: AbortSignal.timeout(ORCHESTRATOR_TIMEOUT),
        });

        if (!response.ok) {
          const text = await response.text().catch(() => "");
          console.log(
            `[tools] ${name} failed: gateway ${response.status} ${Date.now() - start}ms`
          );
          res.status(response.status).json({
            error: `Gateway returned ${response.status}`,
            details: sanitizeErrorDetail(text),
          });
          return;
        }

        const data = await response.json();
        console.log(`[tools] ${name} -> 200 ${Date.now() - start}ms`);
        res.json(data);
        return;
      }

      // ----- Standard tool execution -----
      const response = await fetch(`${gatewayUrl}/v1/tools/${name}`, {
        method: "POST",
        headers,
        body: JSON.stringify(args || {}),
        signal: AbortSignal.timeout(STANDARD_TIMEOUT),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        console.log(
          `[tools] ${name} failed: gateway ${response.status} ${Date.now() - start}ms`
        );
        res.status(response.status).json({
          error: `Gateway returned ${response.status}`,
          details: sanitizeErrorDetail(text),
        });
        return;
      }

      const data = await response.json();
      console.log(`[tools] ${name} -> 200 ${Date.now() - start}ms`);
      res.json(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Tool execution failed";
      console.log(
        `[tools] ${req.body?.name || "unknown"} error: ${message} ${Date.now() - start}ms`
      );

      if (message.includes("timeout") || message.includes("TimeoutError")) {
        res.status(504).json({ error: "Tool execution timed out" });
      } else if (
        message.includes("ECONNREFUSED") ||
        message.includes("fetch failed")
      ) {
        res.status(502).json({ error: "Cannot connect to gateway API" });
      } else {
        res.status(500).json({ error: message });
      }
    }
  });
}
