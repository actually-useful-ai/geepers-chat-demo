// ============================================================
// ReferencePanel — Right-side column for accumulated visual artifacts
// Displays thinking blocks, tool results, images, and links
// from the active conversation in a scrollable card stack.
// Design: Warm Companion — matches existing theme
// ============================================================

import { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Brain,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  MapPin,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Pin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getToolMeta, toolColorClasses } from "@/lib/tool-meta";
import {
  extractSummary,
  extractImageFromResult,
  formatToolResult,
} from "@/lib/tool-formatters";

// ---- Reference Item Types ----

export interface ReferenceItem {
  id: string;
  type: "thinking" | "tool_call" | "tool_result" | "image" | "map" | "link";
  title: string;
  content: string;
  timestamp: number;
  metadata?: {
    toolName?: string;
    status?: "running" | "success" | "error";
    imageUrl?: string;
    url?: string;
  };
}

// Tool metadata, colors, and formatters imported from @/lib/tool-meta and @/lib/tool-formatters

// ---- Individual Card Components ----

function ThinkingCard({ item }: { item: ReferenceItem }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-purple-200/60 dark:border-purple-800/30 bg-purple-50/60 dark:bg-purple-950/20 overflow-hidden"
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-purple-100/40 dark:hover:bg-purple-900/20 transition-colors"
      >
        <div className="w-6 h-6 rounded-lg bg-purple-100 dark:bg-purple-900/40 flex items-center justify-center shrink-0">
          <Brain className="w-3.5 h-3.5 text-purple-500" />
        </div>
        <span className="text-xs font-semibold text-purple-800 dark:text-purple-300 flex-1">
          Thinking...
        </span>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-purple-400" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-purple-400" />
        )}
      </button>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3">
              <p className="text-[11px] text-purple-700/70 dark:text-purple-300/70 italic leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto chat-scroll">
                {item.content}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function ToolCallCard({ item }: { item: ReferenceItem }) {
  const toolName = item.metadata?.toolName || "";
  const { icon: Icon, color } = getToolMeta(toolName);
  const colors = toolColorClasses(color);
  const isRunning = item.metadata?.status === "running";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`rounded-xl border ${colors.border} ${colors.bg} overflow-hidden`}
    >
      <div className="flex items-center gap-2 px-3 py-2.5">
        <div
          className={`w-6 h-6 rounded-lg ${colors.icon} flex items-center justify-center shrink-0`}
        >
          {isRunning ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Icon className="w-3.5 h-3.5" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className={`text-xs font-semibold ${colors.text} truncate`}>
            {item.title}
          </p>
        </div>
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${
            isRunning
              ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
              : "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300"
          }`}
        >
          {isRunning ? "Running..." : "Complete"}
        </span>
      </div>
      {item.content && !isRunning && (
        <div className="px-3 pb-2.5">
          <p className={`text-[11px] ${colors.text} opacity-70 line-clamp-2`}>
            {item.content}
          </p>
        </div>
      )}
    </motion.div>
  );
}

// ---- Smart result renderers by data shape ----

export function NasaApodRenderer({ data }: { data: Record<string, unknown> }) {
  const imageUrl = (data.hdurl || data.url) as string;
  const isVideo = data.media_type === "video";

  return (
    <>
      {isVideo ? (
        <div className="aspect-video">
          <iframe
            src={imageUrl}
            className="w-full h-full border-0"
            allowFullScreen
            title={data.title as string}
          />
        </div>
      ) : imageUrl ? (
        <a
          href={imageUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block"
        >
          <img
            src={imageUrl}
            alt={data.title as string}
            className="w-full object-cover"
            onError={e => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        </a>
      ) : null}
      <div className="px-3 py-2.5">
        <p className="text-xs font-semibold text-foreground">
          {data.title as string}
        </p>
        {data.date ? (
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {String(data.date)}
          </p>
        ) : null}
        {data.explanation ? (
          <p className="text-[11px] text-foreground/70 mt-1.5 line-clamp-4 leading-relaxed">
            {String(data.explanation).slice(0, 300)}
          </p>
        ) : null}
      </div>
    </>
  );
}

export function NewsRenderer({ data }: { data: Record<string, unknown> }) {
  const articles = (data.articles || data.results || []) as Array<
    Record<string, unknown>
  >;

  return (
    <div className="divide-y divide-border/40">
      {articles.slice(0, 10).map((article, i) => {
        const imgUrl = article.urlToImage as string;
        const title = (article.title || article.name || "") as string;
        const source =
          ((article.source as Record<string, unknown>)?.name as string) || "";
        const url = (article.url || article.link) as string;

        return (
          <a
            key={i}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex gap-2.5 px-3 py-2 hover:bg-accent/30 transition-colors"
          >
            {imgUrl && (
              <img
                src={imgUrl}
                alt=""
                className="w-16 h-12 rounded-md object-cover shrink-0"
                onError={e => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-foreground line-clamp-2 leading-snug">
                {title}
              </p>
              {source && (
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {source}
                </p>
              )}
            </div>
          </a>
        );
      })}
    </div>
  );
}

export function WeatherRenderer({ data }: { data: Record<string, unknown> }) {
  // Weather data may be nested under 'current' key
  const current = (data.current ?? data) as Record<string, unknown>;
  const locData = data.location as Record<string, unknown> | string | undefined;
  const locStr =
    typeof locData === "object" && locData
      ? [locData.city, locData.state].filter(Boolean).join(", ")
      : typeof locData === "string"
        ? locData
        : (data.name as string) || "";

  const temp =
    current.temperature ?? current.temp ?? data.temperature ?? data.temp;
  const desc = (current.short_forecast ??
    current.detailed_forecast ??
    current.description ??
    current.conditions ??
    data.description ??
    data.weather) as string;
  const humidity = current.humidity ?? data.humidity;
  const wind = current.wind_speed ?? current.windSpeed ?? data.wind_speed;

  return (
    <div className="px-3 py-3">
      {locStr && (
        <p className="text-xs font-semibold text-foreground">{locStr}</p>
      )}
      <div className="flex items-baseline gap-2 mt-1">
        {temp != null && (
          <span className="text-2xl font-bold text-foreground">
            {String(temp)}&deg;
          </span>
        )}
        {desc && (
          <span className="text-xs text-muted-foreground">{String(desc)}</span>
        )}
      </div>
      <div className="flex gap-4 mt-2">
        {humidity != null && (
          <span className="text-[10px] text-muted-foreground">
            Humidity: {String(humidity)}%
          </span>
        )}
        {wind != null && (
          <span className="text-[10px] text-muted-foreground">
            Wind: {String(wind)}
          </span>
        )}
      </div>
    </div>
  );
}

export function ForecastRenderer({ data }: { data: Record<string, unknown> }) {
  // Check for forecast periods in the data
  const forecast = data.forecast ?? data.periods;
  if (!Array.isArray(forecast) || forecast.length === 0) return null;

  return (
    <div className="divide-y divide-border/30">
      {(forecast as Array<Record<string, unknown>>)
        .slice(0, 7)
        .map((period, i) => (
          <div key={i} className="flex items-center gap-2 px-3 py-2">
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-medium text-foreground">
                {String(period.name || `Period ${i + 1}`)}
              </p>
              <p className="text-[10px] text-muted-foreground">
                {String(
                  period.short_forecast || period.detailed_forecast || ""
                ).slice(0, 80)}
              </p>
            </div>
            {period.temperature != null && (
              <span className="text-xs font-bold text-foreground shrink-0">
                {String(period.temperature)}&deg;
              </span>
            )}
          </div>
        ))}
    </div>
  );
}

export function SearchResultsRenderer({ data }: { data: Record<string, unknown> }) {
  const results = (data.results || data.search || []) as Array<
    Record<string, unknown>
  >;
  const total = (data.total_count ?? data.count ?? results.length) as number;

  return (
    <div>
      <div className="px-3 py-2 border-b border-border/30">
        <p className="text-[10px] text-muted-foreground">
          {total} result{total !== 1 ? "s" : ""}
        </p>
      </div>
      <div className="divide-y divide-border/30">
        {results.slice(0, 5).map((r, i) => {
          const title = (r.title || r.name || r.query || "Result") as string;
          const desc = (r.description ||
            r.snippet ||
            r.abstract ||
            "") as string;
          const url = (r.url || r.link || r.html_url) as string;

          return (
            <div key={i} className="px-3 py-2">
              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-medium text-primary hover:underline line-clamp-1"
                >
                  {title}
                </a>
              ) : (
                <p className="text-[11px] font-medium text-foreground line-clamp-1">
                  {title}
                </p>
              )}
              {desc && (
                <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">
                  {desc}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StockRenderer({ data }: { data: Record<string, unknown> }) {
  const price = (data.price ?? data.current_price) as number;
  const change = data.change ?? data.change_percent;
  const isUp = change != null && Number(change) > 0;

  return (
    <div className="px-3 py-3">
      <p className="text-xs font-semibold text-foreground">
        {data.symbol as string}
      </p>
      <div className="flex items-baseline gap-2 mt-1">
        <span className="text-2xl font-bold text-foreground">${price}</span>
        {change != null && (
          <span
            className={`text-xs font-medium ${isUp ? "text-green-600" : "text-red-600"}`}
          >
            {isUp ? "+" : ""}
            {String(change)}%
          </span>
        )}
      </div>
    </div>
  );
}

export function CryptoRenderer({ data }: { data: Record<string, unknown> }) {
  const price = Number(data.price_usd);
  const change = data.change_24h_pct as number | undefined;
  const isUp = change != null && change > 0;
  const fmt = (n: unknown) => {
    const v = Number(n);
    if (!v) return "—";
    return v >= 1e9
      ? `$${(v / 1e9).toFixed(1)}B`
      : v >= 1e6
        ? `$${(v / 1e6).toFixed(1)}M`
        : `$${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  };

  return (
    <div className="px-3 py-3">
      <p className="text-xs font-semibold text-foreground">
        {data.name as string}{" "}
        <span className="text-muted-foreground font-normal">
          {data.symbol as string}
        </span>
      </p>
      <div className="flex items-baseline gap-2 mt-1">
        <span className="text-2xl font-bold text-foreground">
          ${price >= 1 ? price.toLocaleString("en-US", { maximumFractionDigits: 2 }) : price}
        </span>
        {change != null && (
          <span
            className={`text-xs font-medium ${isUp ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}
          >
            {isUp ? "+" : ""}
            {change.toFixed(1)}%
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2 text-[10px] text-muted-foreground">
        <span>Market Cap: {fmt(data.market_cap_usd)}</span>
        <span>Volume: {fmt(data.total_volume_usd)}</span>
        <span>24h High: {fmt(data.high_24h_usd)}</span>
        <span>24h Low: {fmt(data.low_24h_usd)}</span>
      </div>
    </div>
  );
}

export function DictionaryRenderer({ data }: { data: Record<string, unknown> }) {
  const word = data.word as string;
  const phonetic =
    (data.phonetic as string) ||
    ((data.phonetics as Array<{ text?: string }>)?.[0]?.text ?? "");
  const meanings = (data.meanings || []) as Array<{
    partOfSpeech: string;
    definitions: Array<{ definition: string; example?: string }>;
    synonyms?: string[];
  }>;

  return (
    <div className="px-3 py-3">
      <div className="flex items-baseline gap-2">
        <p className="text-base font-bold text-foreground">{word}</p>
        {phonetic && (
          <span className="text-xs text-muted-foreground">{phonetic}</span>
        )}
      </div>
      {meanings.slice(0, 2).map((m, mi) => (
        <div key={mi} className="mt-2">
          <span className="text-[10px] font-medium text-primary/70 uppercase tracking-wider">
            {m.partOfSpeech}
          </span>
          <ol className="mt-0.5 space-y-1">
            {m.definitions.slice(0, 3).map((d, di) => (
              <li key={di} className="text-[11px] text-foreground/80">
                <span>{di + 1}. {d.definition}</span>
                {d.example && (
                  <p className="text-[10px] text-muted-foreground italic mt-0.5 ml-3">
                    "{d.example}"
                  </p>
                )}
              </li>
            ))}
          </ol>
          {m.synonyms && m.synonyms.length > 0 && (
            <p className="text-[10px] text-muted-foreground mt-1">
              Synonyms: {m.synonyms.slice(0, 5).join(", ")}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

export function ExchangeRateRenderer({ data }: { data: Record<string, unknown> }) {
  const rate = Number(data.rate);
  const from = data.from as string;
  const to = data.to as string;

  return (
    <div className="px-3 py-3 text-center">
      <p className="text-xs text-muted-foreground">1 {from}</p>
      <p className="text-2xl font-bold text-foreground mt-0.5">
        {rate.toFixed(4)} <span className="text-base font-normal text-muted-foreground">{to}</span>
      </p>
      {typeof data.time_last_update_utc === "string" && (
        <p className="text-[10px] text-muted-foreground/50 mt-1">
          Updated {data.time_last_update_utc.slice(0, 16)}
        </p>
      )}
    </div>
  );
}

export function BooksRenderer({ data }: { data: Record<string, unknown> }) {
  const books = (data.books || []) as Array<{
    title: string;
    author?: string | string[];
    first_publish_year?: number;
    cover_id?: number;
    key?: string;
  }>;

  return (
    <div className="px-3 py-2 space-y-2">
      {books.slice(0, 5).map((b, i) => {
        const authors = Array.isArray(b.author) ? b.author.join(", ") : b.author || "";
        const coverUrl = b.cover_id
          ? `https://covers.openlibrary.org/b/id/${b.cover_id}-S.jpg`
          : null;
        const url = b.key ? `https://openlibrary.org${b.key}` : undefined;
        return (
          <div key={i} className="flex gap-2">
            {coverUrl && (
              <img
                src={coverUrl}
                alt=""
                className="w-8 h-12 rounded object-cover shrink-0"
                onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
            )}
            <div className="min-w-0">
              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-medium text-primary hover:underline line-clamp-1"
                >
                  {b.title}
                </a>
              ) : (
                <p className="text-[11px] font-medium text-foreground line-clamp-1">{b.title}</p>
              )}
              <p className="text-[10px] text-muted-foreground">
                {authors}{b.first_publish_year ? ` (${b.first_publish_year})` : ""}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function GenericDataRenderer({
  content,
  colors,
}: {
  content: string;
  colors: ReturnType<typeof toolColorClasses>;
}) {
  const [expanded, setExpanded] = useState(false);
  const safeContent = content || "";
  const summary =
    safeContent.slice(0, 150) + (safeContent.length > 150 ? "..." : "");

  return (
    <div className="px-3 py-2">
      <p className={`text-[11px] ${colors.text} opacity-70 line-clamp-3`}>
        {summary}
      </p>
      <button
        onClick={() => setExpanded(!expanded)}
        className={`flex items-center gap-1 mt-1 text-[10px] ${colors.text} opacity-40 hover:opacity-70 transition-opacity`}
      >
        {expanded ? (
          <ChevronUp className="w-3 h-3" />
        ) : (
          <ChevronDown className="w-3 h-3" />
        )}
        {expanded ? "Hide" : "Show"} data
      </button>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <pre className="mt-1.5 bg-white/60 dark:bg-black/20 rounded-lg px-2 py-1.5 whitespace-pre-wrap font-mono text-[10px] text-foreground/60 break-all leading-relaxed max-h-36 overflow-y-auto chat-scroll">
              {content}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Pick the best renderer for a tool result based on data shape */
export function detectResultLayout(
  toolName: string,
  content: string
): {
  renderer: "nasa" | "news" | "weather" | "search" | "stock" | "crypto" | "dictionary" | "exchange" | "books" | "generic";
  hasForecast: boolean;
  data: Record<string, unknown> | null;
} {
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

function ToolResultCard({ item }: { item: ReferenceItem }) {
  const toolName = item.metadata?.toolName || "";
  const { icon: Icon, color } = getToolMeta(toolName);
  const colors = toolColorClasses(color);
  const isError = item.metadata?.status === "error";
  const { renderer, hasForecast, data } = useMemo(
    () => detectResultLayout(toolName, item.content),
    [toolName, item.content]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`rounded-xl border ${colors.border} ${colors.bg} overflow-hidden`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2">
        <div
          className={`w-5 h-5 rounded-md ${colors.icon} flex items-center justify-center shrink-0`}
        >
          <Icon className="w-3 h-3" />
        </div>
        <p
          className={`text-[11px] font-semibold ${colors.text} truncate flex-1`}
        >
          {item.title}
        </p>
        {isError ? (
          <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
        ) : (
          <CheckCircle2 className="w-3 h-3 text-green-500/60 shrink-0" />
        )}
      </div>

      {/* Smart renderer */}
      {!isError && data && renderer === "nasa" && (
        <NasaApodRenderer data={data} />
      )}
      {!isError && data && renderer === "news" && <NewsRenderer data={data} />}
      {!isError && data && renderer === "weather" && (
        <WeatherRenderer data={data} />
      )}
      {!isError && data && renderer === "weather" && hasForecast && (
        <ForecastRenderer data={data} />
      )}
      {!isError && data && renderer === "stock" && (
        <StockRenderer data={data} />
      )}
      {!isError && data && renderer === "crypto" && (
        <CryptoRenderer data={data} />
      )}
      {!isError && data && renderer === "dictionary" && (
        <DictionaryRenderer data={data} />
      )}
      {!isError && data && renderer === "exchange" && (
        <ExchangeRateRenderer data={data} />
      )}
      {!isError && data && renderer === "books" && (
        <BooksRenderer data={data} />
      )}
      {!isError && data && renderer === "search" && (
        <SearchResultsRenderer data={data} />
      )}
      {(isError || renderer === "generic") && (
        <GenericDataRenderer content={item.content} colors={colors} />
      )}

      {/* PDF embed for academic papers */}
      {(() => {
        try {
          const d = JSON.parse(item.content);
          const results = d.results || d.papers || [];
          if (!Array.isArray(results)) return null;
          const pdfs = results
            .filter(
              (r: any) => r.pdf_url || (r.url && r.url.includes("arxiv.org"))
            )
            .map((r: any) => ({
              title: r.title || "Paper",
              url: r.pdf_url || r.url?.replace("/abs/", "/pdf/") + ".pdf",
            }))
            .slice(0, 3);
          if (pdfs.length === 0) return null;
          return (
            <div className="px-3 py-2 border-t border-border/30">
              <p className="text-[10px] font-semibold text-muted-foreground mb-1">
                Papers
              </p>
              {pdfs.map((p: any, i: number) => (
                <a
                  key={i}
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 py-1 text-[11px] text-primary hover:underline"
                >
                  <FileText className="w-3 h-3 shrink-0" />
                  <span className="truncate">{p.title}</span>
                </a>
              ))}
            </div>
          );
        } catch {
          return null;
        }
      })()}

      {/* Source links */}
      {(() => {
        try {
          const d = JSON.parse(item.content);
          const urls: Array<{ title: string; url: string }> = [];
          // Collect URLs from various data shapes
          const collect = (obj: any, title?: string) => {
            if (typeof obj !== "object" || !obj) return;
            for (const [k, v] of Object.entries(obj)) {
              if (
                (k === "url" ||
                  k === "link" ||
                  k === "html_url" ||
                  k === "pdf_url") &&
                typeof v === "string" &&
                v.startsWith("http")
              ) {
                urls.push({
                  title: title || obj.title || obj.name || new URL(v).hostname,
                  url: v,
                });
              }
            }
          };
          if (Array.isArray(d.results))
            d.results.forEach((r: any) => collect(r, r.title));
          else if (Array.isArray(d.articles))
            d.articles.forEach((a: any) => collect(a, a.title));
          else collect(d);
          if (urls.length === 0) return null;
          // Deduplicate
          const seen = new Set<string>();
          const unique = urls.filter(u => {
            if (seen.has(u.url)) return false;
            seen.add(u.url);
            return true;
          });
          return (
            <div className="px-3 py-2 border-t border-border/30">
              <p className="text-[10px] font-semibold text-muted-foreground mb-1">
                Sources
              </p>
              {unique.slice(0, 8).map((s, i) => (
                <a
                  key={i}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 py-0.5 text-[10px] text-primary hover:underline truncate"
                >
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{s.title}</span>
                </a>
              ))}
            </div>
          );
        } catch {
          return null;
        }
      })()}
    </motion.div>
  );
}

function ImageCard({ item }: { item: ReferenceItem }) {
  const imageUrl = item.metadata?.imageUrl || item.content;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      <a
        href={imageUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block"
      >
        <img
          src={imageUrl}
          alt={item.title}
          className="w-full max-h-48 object-cover"
          onError={e => {
            (e.target as HTMLImageElement).style.display = "none";
          }}
        />
      </a>
      <div className="flex items-center gap-2 px-3 py-2">
        <ImageIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <span className="text-xs text-foreground truncate flex-1">
          {item.title}
        </span>
        <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
      </div>
    </motion.div>
  );
}

function MapCard({ item }: { item: ReferenceItem }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      <div className="flex items-center gap-2 px-3 py-2.5">
        <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <a
          href={item.metadata?.url || item.content}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-foreground hover:text-primary truncate flex-1"
        >
          {item.title}
        </a>
        <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
      </div>
    </motion.div>
  );
}

function LinkCard({ item }: { item: ReferenceItem }) {
  const url = item.metadata?.url || item.content;
  let domain = "";
  try {
    domain = new URL(url).hostname;
  } catch {
    domain = url;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-accent/30 transition-colors"
      >
        <div className="w-6 h-6 rounded-lg bg-muted flex items-center justify-center shrink-0">
          <Link2 className="w-3.5 h-3.5 text-muted-foreground" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-foreground truncate">
            {item.title || domain}
          </p>
          <p className="text-[10px] text-muted-foreground truncate">{domain}</p>
        </div>
        <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
      </a>
    </motion.div>
  );
}

// ---- Render dispatcher ----

function ReferenceCard({ item }: { item: ReferenceItem }) {
  switch (item.type) {
    case "thinking":
      return <ThinkingCard item={item} />;
    case "tool_call":
      return <ToolCallCard item={item} />;
    case "tool_result":
      return <ToolResultCard item={item} />;
    case "image":
      return <ImageCard item={item} />;
    case "map":
      return <MapCard item={item} />;
    case "link":
      return <LinkCard item={item} />;
    default:
      return null;
  }
}

// ---- Main Panel Component ----

interface ReferencePanelProps {
  items: ReferenceItem[];
  pinnedIds?: Set<string>;
  onPin?: (id: string) => void;
  onDismiss?: (id: string) => void;
  onClose?: () => void;
}

export default function ReferencePanel({
  items,
  pinnedIds,
  onPin,
  onDismiss,
  onClose,
}: ReferencePanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(items.length);

  // Auto-scroll to latest card when new items arrive
  useEffect(() => {
    if (items.length > prevCountRef.current && scrollRef.current) {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: "smooth",
        });
      });
    }
    prevCountRef.current = items.length;
  }, [items.length]);

  return (
    <div className="h-full flex flex-col bg-background border-l border-border">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground">Magic Panel</h2>
          {items.length > 0 && (
            <span className="text-[10px] font-medium bg-primary/10 text-primary px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
              {items.length}
            </span>
          )}
        </div>
        {onClose && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 rounded-full"
            onClick={onClose}
            aria-label="Close references panel"
          >
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>

      {/* Scrollable card list */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto chat-scroll px-3 py-3"
      >
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center mb-3">
              <FileText className="w-5 h-5 text-muted-foreground/50" />
            </div>
            <p className="text-xs text-muted-foreground/60 leading-relaxed">
              Tool results and references will appear here
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <AnimatePresence mode="popLayout">
              {items.map(item => (
                <div key={item.id} className="relative group">
                  {/* Pin/dismiss controls */}
                  {(onPin || onDismiss) && (
                    <div className="absolute top-1 right-1 flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                      {onPin && (
                        <button
                          onClick={() => onPin(item.id)}
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                            pinnedIds?.has(item.id)
                              ? "bg-primary/20 text-primary"
                              : "bg-muted/80 text-muted-foreground hover:text-primary"
                          }`}
                          title={pinnedIds?.has(item.id) ? "Unpin from context" : "Pin to context"}
                          aria-label={pinnedIds?.has(item.id) ? "Unpin" : "Pin to context"}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                      )}
                      {onDismiss && (
                        <button
                          onClick={() => onDismiss(item.id)}
                          className="w-6 h-6 rounded-full bg-muted/80 text-muted-foreground hover:text-destructive flex items-center justify-center transition-colors"
                          title="Dismiss"
                          aria-label="Dismiss from panel"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                  {pinnedIds?.has(item.id) && (
                    <div className="absolute inset-0 rounded-xl ring-2 ring-primary/30 pointer-events-none" />
                  )}
                  <ReferenceCard item={item} />
                </div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
