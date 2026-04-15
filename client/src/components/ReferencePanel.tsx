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
  Download,
  ExternalLink,
  FileText,
  Hexagon,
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
import { formatToolResult } from "@/lib/tool-formatters";
import PlansCluster from "@/components/PlansCluster";
import type { PlanItem } from "@/lib/types";
import { downloadMedia } from "@/lib/download";
import { usePromptChain } from "@/contexts/PromptChainContext";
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

function ToolResultCard({ item }: { item: ReferenceItem }) {
  const [showRaw, setShowRaw] = useState(false);
  const toolName = item.metadata?.toolName || "";
  const { icon: Icon, color } = getToolMeta(toolName);
  const colors = toolColorClasses(color);
  const isError = item.metadata?.status === "error";
  const { summary, details } = useMemo(
    () =>
      isError
        ? { summary: item.content.slice(0, 200), details: [] }
        : formatToolResult(toolName, item.content),
    [toolName, item.content, isError]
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

      {/* Summary */}
      {summary && (
        <div className="px-3 pb-1.5">
          <p className={`text-[11px] ${colors.text} opacity-80`}>{summary}</p>
        </div>
      )}

      {/* Structured details */}
      {details.length > 0 && (
        <div className="px-3 pb-2 space-y-1">
          {details.map((d, i) => (
            <div key={i} className="flex items-start gap-1.5 text-[10px]">
              <span
                className={`font-medium ${colors.text} opacity-70 shrink-0`}
              >
                {d.label}:
              </span>
              <span
                className={`${colors.text} opacity-60 flex-1 min-w-0 truncate`}
              >
                {d.value}
                {d.link && (
                  <a
                    href={d.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 ml-1 text-primary"
                  >
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Raw data toggle */}
      {!isError && item.content && (
        <div className="border-t border-border/30">
          <button
            onClick={() => setShowRaw(!showRaw)}
            className="w-full px-3 py-1.5 text-[10px] text-muted-foreground hover:text-foreground transition-colors text-left"
          >
            {showRaw ? "Hide" : "Show"} raw data
          </button>
          {showRaw && (
            <pre className="px-3 pb-2 text-[9px] text-muted-foreground/70 whitespace-pre-wrap break-all max-h-40 overflow-y-auto chat-scroll font-mono">
              {(() => {
                try {
                  return JSON.stringify(JSON.parse(item.content), null, 2);
                } catch {
                  return item.content;
                }
              })()}
            </pre>
          )}
        </div>
      )}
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

// ---- Reference Item Row (shared by flat + clustered views) ----

function ReferenceItemRow({
  item,
  pinnedIds,
  onPin,
  onDismiss,
}: {
  item: ReferenceItem;
  pinnedIds?: Set<string>;
  onPin?: (id: string) => void;
  onDismiss?: (id: string) => void;
}) {
  const { chain } = usePromptChain();

  const canDownload =
    item.type === "image" ||
    (item.type === "tool_result" && item.metadata?.imageUrl);
  const canBrainstorm = item.type === "tool_result" || item.type === "thinking";

  return (
    <div className="relative group">
      <div className="absolute top-1 right-1 flex gap-0.5 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10">
        {/* Send to Brainstorm */}
        {canBrainstorm && (
          <button
            onClick={() =>
              chain({
                content: item.content.slice(0, 500),
                prompt: item.title,
                target: "brainstorm",
              })
            }
            className="w-6 h-6 rounded-full bg-muted/80 text-muted-foreground hover:text-primary flex items-center justify-center transition-colors"
            title="Send to Brainstorm"
            aria-label="Send to Brainstorm"
          >
            <Hexagon className="w-3 h-3" />
          </button>
        )}
        {/* Download */}
        {canDownload && (
          <button
            onClick={() => {
              const url =
                item.metadata?.imageUrl || item.metadata?.url || item.content;
              const ext =
                url.match(/\.(jpg|jpeg|png|gif|webp|svg)/i)?.[1] || "dat";
              downloadMedia(url, `${item.title.replace(/\s+/g, "-")}.${ext}`);
            }}
            className="w-6 h-6 rounded-full bg-muted/80 text-muted-foreground hover:text-primary flex items-center justify-center transition-colors"
            title="Download"
            aria-label="Download"
          >
            <Download className="w-3 h-3" />
          </button>
        )}
        {/* Pin */}
        {onPin && (
          <button
            onClick={() => onPin(item.id)}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
              pinnedIds?.has(item.id)
                ? "bg-primary/20 text-primary"
                : "bg-muted/80 text-muted-foreground hover:text-primary"
            }`}
            title={
              pinnedIds?.has(item.id) ? "Unpin from context" : "Pin to context"
            }
            aria-label={pinnedIds?.has(item.id) ? "Unpin" : "Pin to context"}
          >
            <Pin className="w-3 h-3" />
          </button>
        )}
        {/* Dismiss */}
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
      {pinnedIds?.has(item.id) && (
        <div className="absolute inset-0 rounded-xl ring-2 ring-primary/30 pointer-events-none" />
      )}
      <ReferenceCard item={item} />
    </div>
  );
}

// ---- Main Panel Component ----

interface ReferencePanelProps {
  items: ReferenceItem[];
  pinnedIds?: Set<string>;
  onPin?: (id: string) => void;
  onDismiss?: (id: string) => void;
  onClose?: () => void;
  plans?: PlanItem[];
  onAddPlan?: (text: string) => void;
  onUpdatePlan?: (planId: string, updates: Partial<PlanItem>) => void;
  onDeletePlan?: (planId: string) => void;
  onTogglePlanPin?: (planId: string) => void;
  clusters?: import("@/lib/topic-clustering").TopicCluster[];
  onToggleClusterCollapse?: (clusterId: string, collapsed: boolean) => void;
}

export default function ReferencePanel({
  items,
  pinnedIds,
  onPin,
  onDismiss,
  onClose,
  plans,
  onAddPlan,
  onUpdatePlan,
  onDeletePlan,
  onTogglePlanPin,
  clusters,
  onToggleClusterCollapse,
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
        ) : clusters && clusters.length > 1 ? (
          /* Clustered view — grouped by topic */
          <div className="space-y-3">
            {clusters.map(cluster => (
              <div
                key={cluster.id}
                className={`border-l-2 rounded-r-lg`}
                style={{
                  borderColor: `var(--color-${cluster.color || "slate"}-400, #94a3b8)`,
                }}
              >
                {/* Cluster header */}
                {cluster.items.length > 1 && (
                  <button
                    onClick={() =>
                      onToggleClusterCollapse?.(
                        cluster.id,
                        !cluster.isCollapsed
                      )
                    }
                    className="flex items-center gap-2 w-full px-3 py-1.5 text-left hover:bg-accent/30 transition-colors"
                  >
                    <ChevronDown
                      className={`w-3 h-3 text-muted-foreground transition-transform ${
                        cluster.isCollapsed ? "-rotate-90" : ""
                      }`}
                    />
                    <span className="text-[11px] font-semibold text-muted-foreground truncate">
                      {cluster.label}
                    </span>
                    <span className="text-[10px] text-muted-foreground/50 ml-auto shrink-0">
                      {cluster.items.length}
                    </span>
                  </button>
                )}
                {/* Cluster items */}
                {!cluster.isCollapsed && (
                  <div className="space-y-2 px-1 py-1">
                    <AnimatePresence mode="popLayout">
                      {cluster.items.map(item => (
                        <ReferenceItemRow
                          key={item.id}
                          item={item}
                          pinnedIds={pinnedIds}
                          onPin={onPin}
                          onDismiss={onDismiss}
                        />
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          /* Flat view — when no clusters or single cluster */
          <div className="space-y-2.5">
            <AnimatePresence mode="popLayout">
              {items.map(item => (
                <ReferenceItemRow
                  key={item.id}
                  item={item}
                  pinnedIds={pinnedIds}
                  onPin={onPin}
                  onDismiss={onDismiss}
                />
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* Plans section */}
        {plans &&
          onAddPlan &&
          onUpdatePlan &&
          onDeletePlan &&
          onTogglePlanPin && (
            <PlansCluster
              plans={plans}
              onAdd={onAddPlan}
              onUpdate={onUpdatePlan}
              onDelete={onDeletePlan}
              onTogglePin={onTogglePlanPin}
            />
          )}
      </div>
    </div>
  );
}
