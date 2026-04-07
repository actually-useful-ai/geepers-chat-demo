// ============================================================
// ChatMessage — Individual message bubble with rich content
// Design: Warm Companion — soft bubbles, friendly avatars
// ============================================================

import { useState, useMemo } from "react";
import { Streamdown } from "streamdown";
import { motion } from "framer-motion";
import { User, Copy, Check, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChatMessage as ChatMessageType } from "@/lib/types";
import RichEmbed, { extractUrls } from "@/components/RichEmbed";
import {
  getToolMeta,
  toolColorClasses,
  HIDDEN_UTILITY_TOOLS,
} from "@/lib/tool-meta";
import { formatToolResult } from "@/lib/tool-formatters";
import {
  detectResultLayout,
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
  GenericDataRenderer,
} from "@/components/tool-renderers";

const AI_AVATAR_URL = `${import.meta.env.BASE_URL}images/ai-avatar.svg`;

// --- Tool Result Card (for tool role messages) ---
function ToolResultCard({ message }: { message: ChatMessageType }) {
  const meta = getToolMeta(message.toolName || "");
  const isError =
    message.toolResults?.[0]?.status === "error" ||
    message.content.startsWith("Error executing ");
  const colors = isError
    ? toolColorClasses("red")
    : toolColorClasses(meta.color);
  const Icon = isError ? AlertCircle : meta.icon;

  // Use visual renderer for rich tool results
  const { renderer, hasForecast, data } = useMemo(
    () => detectResultLayout(message.toolName || "", message.content),
    [message.toolName, message.content]
  );

  const errorSummary = isError
    ? message.content.replace(/^Error executing \S+:\s*/, "").slice(0, 200)
    : "";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex gap-3 px-4 py-1.5 max-w-3xl mx-auto"
    >
      <div className="w-8 shrink-0" />
      <div className="flex-1 min-w-0">
        <div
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

          {/* Visual renderers — rich cards for structured data */}
          {!isError && data && renderer === "nasa" && (
            <NasaApodRenderer data={data} />
          )}
          {!isError && data && renderer === "news" && (
            <NewsRenderer data={data} />
          )}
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
          {!isError &&
            renderer === "generic" &&
            (() => {
              const { summary, details } = formatToolResult(
                message.toolName || "",
                message.content
              );
              return (
                <>
                  {summary && (
                    <div className="px-4 pb-2">
                      <p className={`text-sm ${colors.text} opacity-80`}>
                        {summary}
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
              <p className={`text-sm ${colors.text} opacity-80`}>
                {errorSummary}
              </p>
            </div>
          )}

          {/* Inline image — render when tool result has explicit image fields */}
          {(() => {
            try {
              const d = JSON.parse(message.content);
              // Look for explicit image fields (hdurl, image_url, media_type)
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

          {/* Raw data is now in the Magic Panel — not shown in chat */}
        </div>
      </div>
    </motion.div>
  );
}

// --- Tool Call Card (for assistant messages with tool_calls) ---
function ToolCallCard({
  tc,
  isExecuting,
}: {
  tc: { function: { name: string; arguments: Record<string, unknown> } };
  isExecuting?: boolean;
}) {
  const meta = getToolMeta(tc.function.name);
  const colors = toolColorClasses(meta.color);
  const Icon = meta.icon;
  const args = tc.function.arguments;
  const argEntries = Object.entries(args).filter(
    ([, v]) => v != null && v !== ""
  );

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`${colors.bg} border ${colors.border} rounded-xl overflow-hidden`}
    >
      <div className="flex items-center gap-2.5 px-4 py-2.5">
        <div
          className={`w-7 h-7 rounded-lg ${colors.icon} flex items-center justify-center shrink-0`}
        >
          {isExecuting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Icon className="w-3.5 h-3.5" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-semibold ${colors.text}`}>{meta.label}</p>
          <p className={`text-xs ${colors.text} opacity-60`}>
            {meta.description}
          </p>
        </div>
        {isExecuting && (
          <span
            className={`text-[11px] ${colors.badge} px-2 py-0.5 rounded-full font-medium shrink-0`}
          >
            Running...
          </span>
        )}
      </div>
      {argEntries.length > 0 && (
        <div className="px-4 pb-2.5 flex flex-wrap gap-1.5">
          {argEntries.map(([k, v]) => (
            <span
              key={k}
              className={`inline-flex items-center gap-1 text-[11px] ${colors.badge} px-2 py-0.5 rounded-full`}
            >
              <span className="opacity-70">{k}:</span> {String(v).slice(0, 50)}
            </span>
          ))}
        </div>
      )}
    </motion.div>
  );
}

// --- Main ChatMessage Component ---

interface Props {
  message: ChatMessageType;
  isLast?: boolean;
  onSuggestionClick?: (suggestion: string) => void;
  panelOpen?: boolean;
}

export default function ChatMessage({
  message,
  isLast,
  onSuggestionClick,
  panelOpen,
}: Props) {
  const [copied, setCopied] = useState(false);

  const isUser = message.role === "user";
  const isTool = message.role === "tool";
  const isAssistant = message.role === "assistant";

  // Extract URLs for rich embeds (only for assistant messages)
  const urls = useMemo(() => {
    if (!isAssistant || message.isStreaming) return [];
    return extractUrls(message.content);
  }, [message.content, isAssistant, message.isStreaming]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatTime = (ts: number) => {
    return new Date(ts).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  // Tool result message — hide utility tools, show smart card for others
  if (isTool) {
    if (message.toolName && HIDDEN_UTILITY_TOOLS.has(message.toolName)) {
      return null;
    }
    return <ToolResultCard message={message} />;
  }

  // Hide empty assistant messages that only triggered tool calls
  if (
    isAssistant &&
    !message.content &&
    !message.isStreaming &&
    message.toolCalls?.length
  ) {
    return null;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`flex gap-3 px-4 py-3 max-w-3xl mx-auto ${isUser ? "flex-row-reverse" : ""}`}
    >
      {/* Avatar */}
      <div className="shrink-0 mt-0.5">
        {isUser ? (
          <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center">
            <User className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
        ) : (
          <div className="w-8 h-8 rounded-full overflow-hidden shadow-sm ring-2 ring-orange-100 dark:ring-orange-900/40">
            <img
              src={AI_AVATAR_URL}
              alt="AI"
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </div>

      {/* Message content */}
      <div
        className={`flex-1 min-w-0 ${isUser ? "flex flex-col items-end" : ""}`}
      >
        {/* Role label */}
        <div
          className={`flex items-center gap-2 mb-1 ${isUser ? "flex-row-reverse" : ""}`}
        >
          <span className="text-xs font-semibold text-muted-foreground">
            {isUser ? "You" : "Geepers"}
          </span>
          <span className="text-xs text-muted-foreground/50">
            {formatTime(message.timestamp)}
          </span>
          {message.model && isAssistant && (
            <span className="text-xs text-muted-foreground/40 bg-muted px-1.5 py-0.5 rounded text-[10px]">
              {message.model}
            </span>
          )}
        </div>

        {/* Thinking blocks now render only in the Magic Panel */}

        {/* Tool calls display — color-coded cards */}
        {isAssistant &&
          message.toolCalls &&
          message.toolCalls.length > 0 &&
          (() => {
            const visibleCalls = message.toolCalls!.filter(
              tc => !HIDDEN_UTILITY_TOOLS.has(tc.function.name)
            );
            if (visibleCalls.length === 0) return null;
            return (
              <div className="mb-2 space-y-2 w-full max-w-lg">
                {visibleCalls.map((tc, i) => (
                  <ToolCallCard
                    key={i}
                    tc={tc}
                    isExecuting={message.isStreaming}
                  />
                ))}
              </div>
            );
          })()}

        {/* Message bubble — hide empty assistant messages (tool-call-only) */}
        {(isUser || message.content || message.isStreaming) && (
          <div
            className={`rounded-2xl px-4 py-3 ${
              isUser
                ? "bg-blue-500 text-white rounded-br-md max-w-lg"
                : "bg-card border border-border shadow-sm rounded-bl-md w-full max-w-none overflow-x-hidden"
            }`}
          >
            {/* User images */}
            {message.images && message.images.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {message.images.map((img, i) => (
                  <img
                    key={i}
                    src={
                      img.startsWith("data:")
                        ? img
                        : `data:image/png;base64,${img}`
                    }
                    alt="Uploaded"
                    className="max-w-48 max-h-48 rounded-lg object-cover"
                  />
                ))}
              </div>
            )}

            {message.content ? (
              isUser ? (
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                  {message.content}
                </p>
              ) : (
                <div
                  className={`prose-chat ${message.isStreaming && isLast ? "streaming-cursor" : ""}`}
                >
                  <Streamdown>{message.content}</Streamdown>
                </div>
              )
            ) : message.isStreaming ? (
              <div className="flex items-center gap-1.5 py-1">
                <div className="typing-dot w-2 h-2 rounded-full bg-primary/40" />
                <div className="typing-dot w-2 h-2 rounded-full bg-primary/40" />
                <div className="typing-dot w-2 h-2 rounded-full bg-primary/40" />
              </div>
            ) : null}
          </div>
        )}

        {/* Rich embeds for URLs in assistant messages */}
        {urls.length > 0 && (
          <div className="space-y-1">
            {urls.slice(0, 3).map((url, i) => (
              <RichEmbed key={i} url={url} />
            ))}
          </div>
        )}

        {/* Error indicator */}
        {isAssistant &&
          message.content &&
          (message.content.startsWith("Something went wrong") ||
            message.content.startsWith("Can't reach") ||
            message.content.startsWith("Response took too long") ||
            message.content.startsWith("The tool service")) && (
            <div className="flex items-center gap-1.5 mt-1.5 text-xs text-destructive">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>There was an issue getting a response</span>
            </div>
          )}

        {/* Actions bar for assistant messages */}
        {isAssistant && !message.isStreaming && message.content && (
          <div className="flex items-center gap-0.5 mt-2 md:opacity-0 md:group-hover:opacity-100 md:hover:!opacity-100 transition-opacity duration-200">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground rounded-lg"
              onClick={handleCopy}
              title="Copy response"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 mr-1 text-green-500" />
              ) : (
                <Copy className="w-3.5 h-3.5 mr-1" />
              )}
              {copied ? "Copied!" : "Copy"}
            </Button>
          </div>
        )}

        {/* Token stats footer */}
        {isAssistant &&
          !message.isStreaming &&
          message.tokenStats &&
          message.tokenStats.evalCount > 0 && (
            <div className="text-[10px] text-muted-foreground/50 mt-2 font-mono">
              {message.tokenStats.evalCount} tokens
              {message.tokenStats.evalDuration > 0 && (
                <>
                  {" "}
                  &middot;{" "}
                  {(
                    message.tokenStats.evalCount /
                    (message.tokenStats.evalDuration / 1e9)
                  ).toFixed(1)}{" "}
                  tok/s
                </>
              )}
              {message.tokenStats.totalDuration > 0 && (
                <>
                  {" "}
                  &middot; {(message.tokenStats.totalDuration / 1e9).toFixed(1)}
                  s
                </>
              )}
            </div>
          )}

        {/* Suggestion chips */}
        {isAssistant &&
          !message.isStreaming &&
          message.suggestions &&
          message.suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-border/30">
              {message.suggestions.map((suggestion, i) => (
                <button
                  key={i}
                  onClick={() => onSuggestionClick?.(suggestion)}
                  className="text-sm px-3.5 py-2 rounded-full bg-primary/15 hover:bg-primary/25 text-primary border border-primary/20 hover:border-primary/30 transition-colors font-medium"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
      </div>
    </motion.div>
  );
}
