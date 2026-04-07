// ============================================================
// detectResultLayout — Classify tool result JSON by data shape
// Returns renderer type, forecast flag, and parsed data
// ============================================================

export type RendererType =
  | "nasa"
  | "news"
  | "weather"
  | "search"
  | "stock"
  | "crypto"
  | "dictionary"
  | "exchange"
  | "books"
  | "generic";

export interface ResultLayout {
  renderer: RendererType;
  hasForecast: boolean;
  data: Record<string, unknown> | null;
}

export function detectResultLayout(
  toolName: string,
  content: string
): ResultLayout {
  if (!content) return { renderer: "generic", hasForecast: false, data: null };
  try {
    const data = JSON.parse(content) as Record<string, unknown>;
    const hasForecast =
      Array.isArray(data.forecast) || Array.isArray(data.periods);

    // NASA APOD — has title + explanation + media_type
    if (data.title && data.explanation && (data.url || data.hdurl))
      return { renderer: "nasa", hasForecast: false, data };

    // News — has articles array
    if (data.articles && Array.isArray(data.articles))
      return { renderer: "news", hasForecast: false, data };

    // Weather — has temperature/conditions or current/location structure
    if (
      toolName.includes("weather") ||
      data.current ||
      data.temperature != null ||
      (data.temp != null && data.description)
    )
      return { renderer: "weather", hasForecast, data };

    // Crypto — has price_usd + symbol (check before stock)
    if (data.price_usd != null && data.symbol)
      return { renderer: "crypto", hasForecast: false, data };

    // Stock — has symbol + price
    if (data.symbol && (data.price != null || data.current_price != null))
      return { renderer: "stock", hasForecast: false, data };

    // Dictionary — has word + meanings array
    if (data.word && Array.isArray(data.meanings))
      return { renderer: "dictionary", hasForecast: false, data };

    // Exchange rate — has from + to + rate
    if (data.from && data.to && data.rate != null)
      return { renderer: "exchange", hasForecast: false, data };

    // Books — has books array (gateway-wrapped)
    if (data.books && Array.isArray(data.books))
      return { renderer: "books", hasForecast: false, data };

    // Search results — has results array
    if (data.results && Array.isArray(data.results))
      return { renderer: "search", hasForecast: false, data };

    return { renderer: "generic", hasForecast: false, data };
  } catch {
    return { renderer: "generic", hasForecast: false, data: null };
  }
}
