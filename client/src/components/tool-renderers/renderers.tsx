// ============================================================
// Tool Result Renderers — Visual components for structured data
// Shared by ChatMessage and ReferencePanel
// ============================================================

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, ChevronUp } from "lucide-react";
import { toolColorClasses } from "@/lib/tool-meta";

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

export function SearchResultsRenderer({
  data,
}: {
  data: Record<string, unknown>;
}) {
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
          $
          {price >= 1
            ? price.toLocaleString("en-US", { maximumFractionDigits: 2 })
            : price}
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

export function DictionaryRenderer({
  data,
}: {
  data: Record<string, unknown>;
}) {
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
                <span>
                  {di + 1}. {d.definition}
                </span>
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

export function ExchangeRateRenderer({
  data,
}: {
  data: Record<string, unknown>;
}) {
  const rate = Number(data.rate);
  const from = data.from as string;
  const to = data.to as string;

  return (
    <div className="px-3 py-3 text-center">
      <p className="text-xs text-muted-foreground">1 {from}</p>
      <p className="text-2xl font-bold text-foreground mt-0.5">
        {rate.toFixed(4)}{" "}
        <span className="text-base font-normal text-muted-foreground">
          {to}
        </span>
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
        const authors = Array.isArray(b.author)
          ? b.author.join(", ")
          : b.author || "";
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
                onError={e => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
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
                <p className="text-[11px] font-medium text-foreground line-clamp-1">
                  {b.title}
                </p>
              )}
              <p className="text-[10px] text-muted-foreground">
                {authors}
                {b.first_publish_year ? ` (${b.first_publish_year})` : ""}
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
