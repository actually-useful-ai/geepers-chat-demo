// ============================================================
// File Purpose: Render chat, tool, streaming, and spoken responses.
// Primary Components: Message bubbles, tool cards, actions, provenance labels.
// Inputs/Outputs: Stored message state in; accessible conversation UI out.
// ============================================================

import { useState, useMemo, useEffect, useRef } from "react";
import { Streamdown } from "streamdown";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  Hexagon,
  ChevronUp,
  ChevronDown,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChatMessage as ChatMessageType } from "@/lib/types";
import { useChat } from "@/contexts/ChatContext";
import { useTTS } from "@/hooks/useTTS";
import RichEmbed, { extractUrls } from "@/components/RichEmbed";
import {
  getToolMeta,
  toolColorClasses,
  HIDDEN_UTILITY_TOOLS,
} from "@/lib/tool-meta";
import { ToolCard } from "@/components/tool-renderers";
import { usePromptChain } from "@/contexts/PromptChainContext";
import { inferenceSourceLabel } from "@/lib/types";

const AI_AVATAR_URL = `${import.meta.env.BASE_URL}images/ai-avatar.svg`;

// --- Tool Result Card (for tool role messages) ---
// Uses typed renderers from tool-renderers/ with a preserved raw-data toggle.
function ToolResultCard({ message }: { message: ChatMessageType }) {
  const [expanded, setExpanded] = useState(false);
  const toolName = message.toolName || "";
  const isError =
    message.isError === true || message.toolResults?.[0]?.status === "error";
  const meta = getToolMeta(toolName);
  const colors = isError
    ? toolColorClasses("red")
    : toolColorClasses(meta.color);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="geepers-message-column flex gap-3 px-4 py-1.5"
    >
      <div className="w-8 shrink-0" />
      <div className="flex-1 min-w-0">
        <ToolCard
          toolName={toolName}
          content={message.content}
          status={isError ? "error" : "success"}
          mode="full"
        />
        {/* Raw-data toggle — preserved from beast's original card */}
        {!isError && (
          <div className="px-4 py-1">
            <button
              onClick={() => setExpanded(!expanded)}
              aria-expanded={expanded}
              aria-controls={`raw-tool-data-${message.id}`}
              className={`flex items-center gap-1 text-[11px] ${colors.text} opacity-50 hover:opacity-80 transition-opacity`}
            >
              {expanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
              {expanded ? "Hide" : "Show"} raw data
            </button>
            <AnimatePresence>
              {expanded && (
                <motion.div
                  id={`raw-tool-data-${message.id}`}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <pre className="mt-1.5 bg-white/60 dark:bg-black/20 rounded-lg px-3 py-2 whitespace-pre-wrap font-mono text-[11px] text-foreground/60 break-all leading-relaxed max-h-48 overflow-y-auto chat-scroll">
                    {message.content}
                  </pre>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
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
  onOpenPanel?: () => void;
}

export default function ChatMessage({
  message,
  isLast,
  onSuggestionClick,
  panelOpen,
  onOpenPanel,
}: Props) {
  const [copied, setCopied] = useState(false);
  const { chain } = usePromptChain();
  const { state: chatState } = useChat();
  const tts = useTTS();
  const autoSpokenRef = useRef(false);

  const isUser = message.role === "user";
  const isTool = message.role === "tool";
  const isAssistant = message.role === "assistant";

  // Auto-speak: fire exactly once per message when streaming finishes,
  // the user has auto-speak on, and we haven't already spoken this one.
  // Ref-guard prevents replay on re-render (state changes don't reset it).
  useEffect(() => {
    if (
      !autoSpokenRef.current &&
      isAssistant &&
      !message.isStreaming &&
      message.content &&
      chatState.settings.voiceAutoSpeak &&
      tts.available
    ) {
      autoSpokenRef.current = true;
      tts.speak(message.content).catch(() => {
        // Silent — useTTS already logs internally.
      });
    }
  }, [
    isAssistant,
    message.isStreaming,
    message.content,
    chatState.settings.voiceAutoSpeak,
    tts,
  ]);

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

  // Tool result message — hide utility tools, show adaptive card for others
  if (isTool) {
    if (message.toolName && HIDDEN_UTILITY_TOOLS.has(message.toolName)) {
      return null;
    }
    const toolStatus: "success" | "error" =
      message.isError === true || message.toolResults?.[0]?.status === "error"
        ? "error"
        : "success";
    return (
      <div className="geepers-message-column flex gap-3 px-4 py-1.5">
        <div className="w-8 shrink-0" />
        <div className="flex-1 min-w-0">
          <ToolCard
            toolName={message.toolName || ""}
            content={message.content}
            status={toolStatus}
            mode={panelOpen ? "compact" : "full"}
            onTap={onOpenPanel}
          />
        </div>
      </div>
    );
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
      className={`geepers-message-column flex gap-3 px-4 py-4 sm:px-6 ${isUser ? "flex-row-reverse" : ""}`}
    >
      {/* Avatar */}
      <div className="shrink-0 mt-0.5">
        {isUser ? (
          <div className="w-8 h-8 rounded-full bg-primary/12 flex items-center justify-center ring-1 ring-primary/15">
            <User className="w-4 h-4 text-primary" />
          </div>
        ) : (
          <div className="w-8 h-8 rounded-full overflow-hidden shadow-sm ring-2 ring-primary/10">
            <img
              src={AI_AVATAR_URL}
              alt="Geepers"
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
            <span className="geepers-source-pill rounded-full border border-border/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {inferenceSourceLabel(message.model)}
            </span>
          )}
        </div>
        {isAssistant &&
          isLast &&
          !message.isStreaming &&
          message.content &&
          !message.isError && (
            <span className="sr-only" role="status" aria-live="polite">
              Geepers response ready.
            </span>
          )}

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
                ? "bg-primary text-primary-foreground rounded-br-md max-w-lg shadow-sm"
                : "w-full max-w-none overflow-x-hidden bg-transparent px-0 py-1"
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
              message.thinking ? (
                <div className="flex items-center gap-1.5 py-1">
                  <Loader2 className="w-3 h-3 animate-spin text-purple-400" />
                  <span className="text-xs text-purple-400 italic">
                    Thinking...
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 py-1">
                  <div className="typing-dot w-2 h-2 rounded-full bg-primary/40" />
                  <div className="typing-dot w-2 h-2 rounded-full bg-primary/40" />
                  <div className="typing-dot w-2 h-2 rounded-full bg-primary/40" />
                </div>
              )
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
        {isAssistant && message.isError && message.content && (
          <div className="flex items-center gap-1.5 mt-1.5 text-xs text-destructive">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>There was an issue getting a response</span>
          </div>
        )}

        {/* Actions bar for assistant messages */}
        {isAssistant && !message.isStreaming && message.content && (
          <div className="flex items-center gap-0.5 mt-2 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 md:hover:!opacity-100 transition-opacity duration-200">
            <Button
              variant="ghost"
              size="sm"
              className="h-11 px-3 text-xs text-muted-foreground hover:text-foreground rounded-lg"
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
            {tts.available && (
              <Button
                variant="ghost"
                size="sm"
                className="h-11 px-3 text-xs text-muted-foreground hover:text-foreground rounded-lg"
                onClick={() =>
                  tts.speaking ? tts.stop() : tts.speak(message.content)
                }
                title={tts.speaking ? "Stop speaking" : "Speak response"}
                aria-label={tts.speaking ? "Stop speaking" : "Speak response"}
              >
                {tts.speaking ? (
                  <VolumeX className="w-3.5 h-3.5 mr-1" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 mr-1" />
                )}
                {tts.speaking ? "Stop" : "Speak"}
              </Button>
            )}
            {isLast && (
              <Button
                variant="ghost"
                size="sm"
                className="h-11 px-3 text-xs text-muted-foreground hover:text-foreground rounded-lg"
                onClick={() =>
                  chain({ content: "FULL_CHAT", target: "brainstorm" })
                }
                title="Send conversation to brainstorm"
              >
                <Hexagon className="w-3.5 h-3.5 mr-1" />
                Brainstorm
              </Button>
            )}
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
