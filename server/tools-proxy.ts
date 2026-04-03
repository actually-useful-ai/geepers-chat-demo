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
        query: { type: "string", description: "Search keyword in headlines" },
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
        page_size: {
          type: "number",
          description: "Number of results (default 20)",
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
  // --- Books ---
  {
    name: "openlibrary_search_books",
    module: "openlibrary_data",
    description: "Search books by title, author, or subject",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        limit: { type: "number", description: "Max results (default 5)" },
      },
      required: ["query"],
    },
  },
  // --- GitHub ---
  {
    name: "github_search_repositories",
    module: "github_data",
    description: "Search GitHub repositories by keyword",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query (supports GitHub search syntax)",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "github_search_code",
    module: "github_data",
    description: "Search code across GitHub repositories",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Code search query (supports GitHub code search syntax)",
        },
      },
      required: ["query"],
    },
  },
  // --- Wikipedia full content ---
  {
    name: "wikipedia_get_full_content",
    module: "wikipedia_data",
    description:
      "Get the full text content of a Wikipedia article (use when summary is not enough)",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Wikipedia article title" },
      },
      required: ["title"],
    },
  },
  // --- Weather alerts (US only) ---
  {
    name: "weather_get_alerts",
    module: "weather_data",
    description: "Get active weather alerts for a US location",
    parameters: {
      type: "object",
      properties: {
        latitude: { type: "number", description: "Latitude" },
        longitude: { type: "number", description: "Longitude" },
      },
      required: ["latitude", "longitude"],
    },
  },
];

/**
 * Server-side tools — executed directly, not via gateway.
 * These use third-party APIs with keys stored on the server.
 */
const SERVER_SIDE_TOOLS = [
  {
    name: "web_search",
    module: "search",
    description:
      "Search the web for current information, news, documentation, or any topic. Use this for general questions not covered by specific tools.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        count: {
          type: "number",
          description: "Number of results (default 5, max 10)",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "dictionary_lookup",
    module: "reference",
    description:
      "Look up word definitions, pronunciations, and etymology from Free Dictionary API",
    parameters: {
      type: "object",
      properties: {
        word: { type: "string", description: "Word to look up" },
      },
      required: ["word"],
    },
  },
  {
    name: "exchange_rate",
    module: "finance",
    description: "Get current exchange rate between two currencies",
    parameters: {
      type: "object",
      properties: {
        from: {
          type: "string",
          description: "Source currency code (e.g. USD, EUR, GBP)",
        },
        to: {
          type: "string",
          description: "Target currency code (e.g. EUR, JPY, GBP)",
        },
      },
      required: ["from", "to"],
    },
  },
  {
    name: "stock_quote",
    module: "finance",
    description:
      "Get current stock price, day range, 52-week range, and volume for a ticker symbol",
    parameters: {
      type: "object",
      properties: {
        symbol: {
          type: "string",
          description:
            'Stock ticker symbol (e.g. AAPL, MSFT, TSLA, GOOGL, BRK-B)',
        },
      },
      required: ["symbol"],
    },
  },
  {
    name: "crypto_price",
    module: "finance",
    description:
      "Get current cryptocurrency price, 24h change, market cap, and trading volume",
    parameters: {
      type: "object",
      properties: {
        coin: {
          type: "string",
          description:
            'Coin ID (e.g. bitcoin, ethereum, solana, dogecoin) or symbol (e.g. BTC, ETH)',
        },
      },
      required: ["coin"],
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
        num_agents: {
          type: "number",
          description: "Number of research agents to dispatch (1-10, default 5)",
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
        num_agents: {
          type: "number",
          description: "Number of search agents to dispatch (1-10, default 5)",
        },
      },
      required: ["query"],
    },
  },
];

/** Set of curated tool names for quick lookup */
const CURATED_TOOL_NAMES = new Set(CURATED_GATEWAY_TOOLS.map(t => t.name));
const SERVER_SIDE_TOOL_NAMES = new Set(SERVER_SIDE_TOOLS.map(t => t.name));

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
        ...SERVER_SIDE_TOOLS,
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

      // ----- web_search (Brave Search API, server-side) -----
      if (name === "web_search") {
        const braveKey = process.env.BRAVE_API_KEY;
        if (!braveKey) {
          res.status(503).json({ error: "Web search API key not configured" });
          return;
        }
        const count = Math.min(Number(args?.count) || 5, 10);
        const searchUrl = new URL("https://api.search.brave.com/res/v1/web/search");
        searchUrl.searchParams.set("q", String(args?.query || ""));
        searchUrl.searchParams.set("count", String(count));
        const searchRes = await fetch(searchUrl.toString(), {
          headers: {
            Accept: "application/json",
            "X-Subscription-Token": braveKey,
          },
          signal: AbortSignal.timeout(10_000),
        });
        if (!searchRes.ok) {
          console.log(
            `[tools] web_search failed: Brave ${searchRes.status} ${Date.now() - start}ms`
          );
          res.status(searchRes.status).json({
            error: `Search API returned ${searchRes.status}`,
          });
          return;
        }
        const searchData = (await searchRes.json()) as Record<string, unknown>;
        const stripHtml = (s: unknown) =>
          typeof s === "string"
            ? s.replace(/<[^>]*>/g, "").replace(/&[a-z]+;/gi, " ").trim()
            : "";
        const webResults = (
          (searchData.web as Record<string, unknown>)?.results as Array<
            Record<string, unknown>
          >
        )?.map(r => ({
          title: stripHtml(r.title),
          url: r.url,
          description: stripHtml(r.description),
        }));
        console.log(
          `[tools] web_search -> ${webResults?.length ?? 0} results ${Date.now() - start}ms`
        );
        res.json({ result: { query: args?.query, results: webResults || [] } });
        return;
      }

      // ----- dictionary_lookup (Free Dictionary API, no key) -----
      if (name === "dictionary_lookup") {
        const word = encodeURIComponent(String(args?.word || ""));
        const dictRes = await fetch(
          `https://api.dictionaryapi.dev/api/v2/entries/en/${word}`,
          { signal: AbortSignal.timeout(10_000) }
        );
        if (!dictRes.ok) {
          console.log(
            `[tools] dictionary_lookup failed: ${dictRes.status} ${Date.now() - start}ms`
          );
          res.json({
            result: `No dictionary entry found for "${args?.word}".`,
          });
          return;
        }
        const entries = (await dictRes.json()) as Array<Record<string, unknown>>;
        const entry = entries[0];
        console.log(
          `[tools] dictionary_lookup -> found ${Date.now() - start}ms`
        );
        res.json({ result: entry });
        return;
      }

      // ----- exchange_rate (Exchange Rate API, no key) -----
      if (name === "exchange_rate") {
        const from = String(args?.from || "USD").toUpperCase();
        const to = String(args?.to || "EUR").toUpperCase();
        const fxRes = await fetch(
          `https://open.er-api.com/v6/latest/${from}`,
          { signal: AbortSignal.timeout(10_000) }
        );
        if (!fxRes.ok) {
          console.log(
            `[tools] exchange_rate failed: ${fxRes.status} ${Date.now() - start}ms`
          );
          res.json({ result: `Could not fetch exchange rate for ${from}.` });
          return;
        }
        const fxData = (await fxRes.json()) as Record<string, unknown>;
        const rates = fxData.rates as Record<string, number> | undefined;
        const rate = rates?.[to];
        console.log(
          `[tools] exchange_rate -> ${from}/${to}=${rate} ${Date.now() - start}ms`
        );
        res.json({
          result: {
            from,
            to,
            rate: rate ?? null,
            time_last_update: fxData.time_last_update_utc,
            error: rate === undefined ? `Unknown currency: ${to}` : undefined,
          },
        });
        return;
      }

      // ----- stock_quote (Yahoo Finance, no key) -----
      if (name === "stock_quote") {
        const symbol = String(args?.symbol || "").toUpperCase();
        const yUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`;
        const yRes = await fetch(yUrl, {
          headers: { "User-Agent": "Geepers/1.0" },
          signal: AbortSignal.timeout(10_000),
        });
        if (!yRes.ok) {
          console.log(
            `[tools] stock_quote failed: Yahoo ${yRes.status} ${Date.now() - start}ms`
          );
          res.json({ result: `Could not find stock data for "${symbol}".` });
          return;
        }
        const yData = (await yRes.json()) as Record<string, unknown>;
        const chart = yData.chart as Record<string, unknown> | undefined;
        const results = (chart?.result as Array<Record<string, unknown>>) || [];
        const meta = (results[0]?.meta as Record<string, unknown>) || {};
        console.log(
          `[tools] stock_quote -> ${symbol} $${meta.regularMarketPrice} ${Date.now() - start}ms`
        );
        res.json({
          result: {
            symbol: meta.symbol,
            price: meta.regularMarketPrice,
            currency: meta.currency,
            day_high: meta.regularMarketDayHigh,
            day_low: meta.regularMarketDayLow,
            volume: meta.regularMarketVolume,
            fifty_two_week_high: meta.fiftyTwoWeekHigh,
            fifty_two_week_low: meta.fiftyTwoWeekLow,
            exchange: meta.exchangeName,
          },
        });
        return;
      }

      // ----- crypto_price (CoinGecko, no key) -----
      if (name === "crypto_price") {
        // Map common symbols to CoinGecko IDs
        const symbolMap: Record<string, string> = {
          btc: "bitcoin",
          eth: "ethereum",
          sol: "solana",
          doge: "dogecoin",
          ada: "cardano",
          xrp: "ripple",
          dot: "polkadot",
          bnb: "binancecoin",
          avax: "avalanche-2",
          matic: "matic-network",
          link: "chainlink",
          ltc: "litecoin",
          atom: "cosmos",
        };
        const raw = String(args?.coin || "").toLowerCase();
        const coinId = symbolMap[raw] || raw;
        const cgRes = await fetch(
          `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(coinId)}?localization=false&tickers=false&community_data=false&developer_data=false`,
          { signal: AbortSignal.timeout(10_000) }
        );
        if (!cgRes.ok) {
          console.log(
            `[tools] crypto_price failed: CoinGecko ${cgRes.status} ${Date.now() - start}ms`
          );
          res.json({
            result: `Could not find crypto data for "${args?.coin}". Try the full name (e.g. "bitcoin" not "BTC").`,
          });
          return;
        }
        const cgData = (await cgRes.json()) as Record<string, unknown>;
        const md = cgData.market_data as Record<string, unknown> | undefined;
        const price = (md?.current_price as Record<string, number>)?.usd;
        console.log(
          `[tools] crypto_price -> ${cgData.name} $${price} ${Date.now() - start}ms`
        );
        res.json({
          result: {
            name: cgData.name,
            symbol: (cgData.symbol as string)?.toUpperCase(),
            price_usd: price,
            change_24h_pct: md?.price_change_percentage_24h,
            market_cap_usd: (md?.market_cap as Record<string, number>)?.usd,
            high_24h_usd: (md?.high_24h as Record<string, number>)?.usd,
            low_24h_usd: (md?.low_24h as Record<string, number>)?.usd,
            total_volume_usd: (md?.total_volume as Record<string, number>)?.usd,
          },
        });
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
            body: JSON.stringify({
              task: args?.query,
              num_agents: args?.num_agents || 5,
              provider_name: "ollama",
              model: "glm-5",
              async: true,
            }),
            signal: AbortSignal.timeout(ORCHESTRATOR_TIMEOUT),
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
          body: JSON.stringify({
            topic: args?.query,
            sources: args?.sources,
            num_agents: args?.num_agents || 5,
          }),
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
