// ============================================================
// ToolCard — Unified tool result card with full/compact modes
// Full mode: rich card with header + visual renderer (current behavior)
// Compact mode: single-line chip for adaptive dedup
// ============================================================

import { useMemo } from "react";
import { motion } from "framer-motion";
import { AlertCircle, ChevronRight } from "lucide-react";
import { getToolMeta, toolColorClasses } from "@/lib/tool-meta";
import { formatToolResult, extractSummary } from "@/lib/tool-formatters";
import { detectResultLayout } from "./detectResultLayout";
import {
  NasaApodRenderer,
  NewsRenderer,
  WeatherRenderer,
  ForecastRenderer,
  SearchResultsRenderer,
  StockRenderer,
  CryptoRenderer,
  DictionaryRenderer,
  ExchangeRateRenderer,
  BooksRenderer,
} from "./renderers";
import type { RendererType } from "./detectResultLayout";

// Renderer lookup map — replaces 10 repeated conditional lines
const RENDERERS: Partial<
  Record<RendererType, React.FC<{ data: Record<string, unknown> }>>
> = {
  nasa: NasaApodRenderer,
  news: NewsRenderer,
  weather: WeatherRenderer,
  stock: StockRenderer,
  crypto: CryptoRenderer,
  dictionary: DictionaryRenderer,
  exchange: ExchangeRateRenderer,
  books: BooksRenderer,
  search: SearchResultsRenderer,
};

interface ToolCardProps {
  toolName: string;
  content: string;
  status?: "running" | "success" | "error";
  mode: "full" | "compact";
  onTap?: () => void;
}

export function ToolCard({
  toolName,
  content,
  status = "success",
  mode,
  onTap,
}: ToolCardProps) {
  const meta = getToolMeta(toolName);
  const isError = status === "error";
  const colors = isError
    ? toolColorClasses("red")
    : toolColorClasses(meta.color);
  const Icon = isError ? AlertCircle : meta.icon;

  const { renderer, hasForecast, data } = useMemo(
    () => detectResultLayout(toolName, content),
    [toolName, content]
  );

  const summary = useMemo(
    () => extractSummary(toolName, content),
    [toolName, content]
  );

  // --- Compact mode: single-line chip ---
  if (mode === "compact") {
    return (
      <motion.button
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onTap}
        className={`flex items-center gap-2 ${colors.bg} border ${colors.border} rounded-full px-3 py-1.5 max-w-full hover:brightness-95 transition-all cursor-pointer`}
      >
        <div
          className={`w-5 h-5 rounded-md ${colors.icon} flex items-center justify-center shrink-0`}
        >
          <Icon className="w-3 h-3" />
        </div>
        <span
          className={`text-xs ${colors.text} truncate flex-1 min-w-0 text-left`}
        >
          {summary || meta.label}
        </span>
        <ChevronRight
          className={`w-3 h-3 ${colors.text} opacity-40 shrink-0`}
        />
      </motion.button>
    );
  }

  // --- Full mode: rich card with visual renderer ---
  const errorSummary = isError
    ? content.replace(/^Error executing \S+:\s*/, "").slice(0, 200)
    : "";

  const Renderer = !isError && data ? RENDERERS[renderer] : undefined;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`${colors.bg} border ${colors.border} rounded-xl overflow-hidden`}
    >
      {/* Header */}
      <div className="flex items-center gap-2.5 px-4 py-2.5">
        <div
          className={`w-7 h-7 rounded-lg ${colors.icon} flex items-center justify-center shrink-0`}
        >
          <Icon className="w-3.5 h-3.5" />
        </div>
        <div className="flex-1 min-w-0">
          <span className={`text-sm font-semibold ${colors.text}`}>
            {meta.label}
          </span>
        </div>
        {isError ? (
          <span className="text-[11px] text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-2 py-0.5 rounded-full font-medium shrink-0">
            Failed
          </span>
        ) : (
          <span className="text-[11px] text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/40 px-2 py-0.5 rounded-full font-medium shrink-0">
            Done
          </span>
        )}
      </div>

      {/* Visual renderer */}
      {Renderer && <Renderer data={data!} />}

      {/* Forecast (weather only — renders alongside weather) */}
      {!isError && data && renderer === "weather" && hasForecast && (
        <ForecastRenderer data={data} />
      )}

      {/* Generic fallback */}
      {!isError &&
        renderer === "generic" &&
        (() => {
          const { summary: genSummary, details } = formatToolResult(
            toolName,
            content
          );
          return (
            <>
              {genSummary && (
                <div className="px-4 pb-2">
                  <p className={`text-sm ${colors.text} opacity-80`}>
                    {genSummary}
                  </p>
                </div>
              )}
              {details.length > 0 && (
                <div className="px-4 pb-2 space-y-1">
                  {details.slice(0, 4).map((d, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs">
                      <span
                        className={`font-medium ${colors.text} opacity-70 shrink-0`}
                      >
                        {d.label}
                      </span>
                      <span
                        className={`${colors.text} opacity-60 flex-1 min-w-0 truncate`}
                      >
                        {d.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          );
        })()}

      {/* Error summary */}
      {isError && errorSummary && (
        <div className="px-4 pb-2">
          <p className={`text-sm ${colors.text} opacity-80`}>{errorSummary}</p>
        </div>
      )}

      {/* Inline image — explicit image fields */}
      {(() => {
        try {
          const d = JSON.parse(content);
          const imageUrl =
            d.hdurl ||
            d.image_url ||
            (d.media_type === "image" && d.url) ||
            (d.url &&
              /\.(jpg|jpeg|png|gif|webp|svg)(\?|$)/i.test(d.url) &&
              d.url);
          if (!imageUrl) return null;
          return (
            <div className="px-4 pb-3">
              <a
                href={d.hdurl || imageUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <img
                  src={imageUrl}
                  alt={d.title || ""}
                  className="w-full rounded-lg max-h-64 object-cover"
                  onError={e => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
              </a>
            </div>
          );
        } catch {}
        return null;
      })()}
    </motion.div>
  );
}
