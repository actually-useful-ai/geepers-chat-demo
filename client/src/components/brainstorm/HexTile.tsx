// ============================================================
// HexTile — Single hex tile on the brainstorm canvas
// Pointy-top hex with clip-path, indicators + controls outside clip
// ============================================================

import { memo } from "react";
import {
  Star,
  Pin,
  Loader2,
  Lightbulb,
  Zap,
  Cpu,
  HelpCircle,
  AlertTriangle,
  Hexagon,
  RefreshCw,
  Merge,
} from "lucide-react";
import type { BrainstormNode, NodeType } from "@/lib/types";
import { NODE_TYPE_COLORS, HEX_WIDTH, HEX_HEIGHT } from "@/lib/hexConstants";

const TYPE_ICONS: Record<NodeType | "default", typeof Lightbulb> = {
  root: Hexagon,
  concept: Lightbulb,
  action: Zap,
  technical: Cpu,
  question: HelpCircle,
  risk: AlertTriangle,
  default: Lightbulb,
};

// Pointy-top hex clip path
const HEX_CLIP =
  "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)";

interface HexTileProps {
  node: BrainstormNode;
  nodeKey: string;
  x: number;
  y: number;
  isSelected: boolean;
  isExpanding: boolean;
  isRegenerating?: boolean;
  isMerging?: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onTap: (node: BrainstormNode) => void;
  onTogglePin: (node: BrainstormNode) => void;
  onToggleStar: (node: BrainstormNode) => void;
  onRegenerate?: (node: BrainstormNode) => void;
  onMergeRequest?: (node: BrainstormNode, trigger: HTMLButtonElement) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onDragOver?: () => void;
  onDragLeave?: () => void;
  onDrop?: () => void;
  onTouchStart?: (e: React.TouchEvent) => void;
}

export default memo(function HexTile({
  node,
  nodeKey,
  x,
  y,
  isSelected,
  isExpanding,
  isRegenerating,
  isMerging,
  isDragging,
  isDropTarget,
  onTap,
  onTogglePin,
  onToggleStar,
  onRegenerate,
  onMergeRequest,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onTouchStart,
}: HexTileProps) {
  const colors = NODE_TYPE_COLORS[node.type] || NODE_TYPE_COLORS.concept;
  const Icon = TYPE_ICONS[node.type] || TYPE_ICONS.default;
  const hasChildren = node.wasInteracted;
  const dragEnabled = !!(onDragStart && onDragEnd);

  // Compose translate + scale in one inline transform — Tailwind's scale-* would
  // otherwise be overridden by the centering translate (inline style wins over
  // class). iOS also needs touch-action:none + -webkit-touch-callout:none on the
  // tile itself so Safari hands long-press touchmove to JS instead of treating
  // it as a scroll/selection gesture.
  const dragScale = isDropTarget ? 1.1 : isDragging ? 0.95 : 1;
  return (
    <div
      className={`absolute select-none group transition-transform duration-150 ${
        isDragging ? "opacity-40" : ""
      }`}
      style={{
        left: x,
        top: y,
        width: HEX_WIDTH,
        height: HEX_HEIGHT,
        transform: `translate(-50%, -50%) scale(${dragScale})`,
        zIndex: isSelected || isDropTarget ? 20 : 10,
        touchAction: "none",
        WebkitTouchCallout: "none",
        WebkitUserSelect: "none",
      }}
      draggable={dragEnabled}
      onDragStart={e => {
        if (!dragEnabled) return;
        // Required for HTML5 drag to actually carry — the value is ignored, the source is read from state.
        e.dataTransfer.setData("text/plain", node.text);
        e.dataTransfer.effectAllowed = "move";
        onDragStart?.();
      }}
      onDragEnd={() => onDragEnd?.()}
      onDragOver={e => {
        if (!onDragOver) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        onDragOver();
      }}
      onDragLeave={() => onDragLeave?.()}
      onDrop={e => {
        if (!onDrop) return;
        e.preventDefault();
        e.stopPropagation();
        onDrop();
      }}
      onTouchStart={e => onTouchStart?.(e)}
    >
      {/* Glow layer — behind the hex, gives depth */}
      <div
        className={`absolute inset-0 transition-all duration-300 ${
          isSelected
            ? "scale-[1.15] opacity-100"
            : node.isKeyTheme
              ? "scale-110 opacity-60"
              : hasChildren
                ? "scale-105 opacity-40"
                : "scale-100 opacity-0 group-hover:opacity-30 group-hover:scale-105"
        }`}
        style={{
          width: HEX_WIDTH,
          height: HEX_HEIGHT,
          clipPath: HEX_CLIP,
          background: isDropTarget
            ? "radial-gradient(ellipse at center, rgba(132,204,22,0.55) 0%, transparent 70%)"
            : isSelected
              ? "radial-gradient(ellipse at center, rgba(251,146,60,0.4) 0%, transparent 70%)"
              : node.isKeyTheme
                ? "radial-gradient(ellipse at center, rgba(251,191,36,0.5) 0%, transparent 70%)"
                : "radial-gradient(ellipse at center, rgba(255,255,255,0.15) 0%, transparent 70%)",
          filter: "blur(8px)",
        }}
      />

      {/* Main hex shape */}
      <button
        data-brainstorm-key={nodeKey}
        onClick={() => onTap(node)}
        className={`
          relative flex flex-col items-center justify-center
          transition-all duration-200 cursor-pointer
          ${isSelected ? "scale-110" : "hover:scale-[1.06]"}
          ${isExpanding ? "animate-pulse" : ""}
        `}
        style={{ width: HEX_WIDTH, height: HEX_HEIGHT, clipPath: HEX_CLIP }}
        aria-label={`${node.text} (${node.type})`}
      >
        {/* Background fill */}
        <div
          className={`absolute inset-0 ${colors.bg} dark:backdrop-blur-sm`}
        />

        {/* Inner border highlight — gives the raised look */}
        <div
          className="absolute inset-[2px] opacity-20"
          style={{
            clipPath: HEX_CLIP,
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.3) 0%, transparent 50%, rgba(0,0,0,0.15) 100%)",
          }}
        />

        {/* Content */}
        <div className="relative z-10 flex flex-col items-center justify-center px-3">
          <Icon className={`w-5 h-5 mb-1.5 ${colors.icon}`} />
          <span
            className={`text-xs font-semibold leading-tight text-center line-clamp-3 ${colors.text}`}
          >
            {node.text}
          </span>
        </div>

        {/* Loading spinner overlay (expand or regenerate) */}
        {(isExpanding || isRegenerating || isMerging) && (
          <div
            className="absolute inset-0 flex items-center justify-center bg-black/40"
            style={{ clipPath: HEX_CLIP }}
          >
            <Loader2 className="w-6 h-6 text-white animate-spin" />
          </div>
        )}
      </button>

      {/* Status indicators — OUTSIDE the clip, top-right of the hex */}
      {(node.isKeyTheme || node.pinned) && (
        <div className="absolute -top-1 right-1 flex gap-0.5 z-20">
          {node.isKeyTheme && (
            <span className="w-5 h-5 rounded-full bg-amber-500 shadow-md shadow-amber-500/40 flex items-center justify-center">
              <Star className="w-3 h-3 text-white" />
            </span>
          )}
          {node.pinned && (
            <span className="w-5 h-5 rounded-full bg-primary shadow-md shadow-primary/40 flex items-center justify-center">
              <Pin className="w-3 h-3 text-white" />
            </span>
          )}
        </div>
      )}

      {/* Action buttons — visible on hover (desktop) or when selected (mobile) */}
      <div
        className={`absolute -bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5 transition-all duration-200 z-20 ${
          isSelected
            ? "opacity-100"
            : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        }`}
      >
        <button
          onClick={e => {
            e.stopPropagation();
            onToggleStar(node);
          }}
          className={`w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-150 ${
            node.isKeyTheme
              ? "bg-amber-500 text-white shadow-amber-500/30 scale-100"
              : "bg-card/95 border border-border text-muted-foreground hover:bg-amber-500 hover:text-white hover:border-amber-500 hover:shadow-amber-500/30"
          }`}
          title={node.isKeyTheme ? "Unstar" : "Star as key theme"}
          aria-label={node.isKeyTheme ? "Unstar" : "Star"}
        >
          <Star className="w-3.5 h-3.5" />
        </button>
        {onRegenerate && (
          <button
            onClick={e => {
              e.stopPropagation();
              onRegenerate(node);
            }}
            disabled={isRegenerating}
            className={`w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-150 ${
              isRegenerating
                ? "bg-indigo-500 text-white shadow-indigo-500/30"
                : "bg-card/95 border border-border text-muted-foreground hover:bg-indigo-500 hover:text-white hover:border-indigo-500 hover:shadow-indigo-500/30"
            }`}
            title="Regenerate tile (drops any children)"
            aria-label="Regenerate tile"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRegenerating ? "animate-spin" : ""}`}
            />
          </button>
        )}
        {onMergeRequest && (
          <button
            onClick={e => {
              e.stopPropagation();
              onMergeRequest(node, e.currentTarget);
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-150 bg-card/95 border border-border text-muted-foreground hover:bg-lime-500 hover:text-white hover:border-lime-500"
            title="Merge with another tile"
            aria-label={`Merge ${node.text} with another tile`}
          >
            <Merge className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={e => {
            e.stopPropagation();
            onTogglePin(node);
          }}
          className={`w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-150 ${
            node.pinned
              ? "bg-primary text-white shadow-primary/30 scale-100"
              : "bg-card/95 border border-border text-muted-foreground hover:bg-primary hover:text-white hover:border-primary hover:shadow-primary/30"
          }`}
          title={node.pinned ? "Unpin" : "Pin to References"}
          aria-label={node.pinned ? "Unpin" : "Pin"}
        >
          <Pin className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Description tooltip — appears below on hover */}
      {node.description && (
        <div
          className={`absolute top-[calc(100%+8px)] left-1/2 -translate-x-1/2 transition-opacity duration-200 pointer-events-none z-30 ${
            isSelected
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          }`}
        >
          <div className="bg-popover/95 backdrop-blur-md border border-border rounded-lg px-3 py-2.5 text-[11px] text-popover-foreground min-w-40 max-w-xs sm:max-w-sm shadow-xl leading-relaxed whitespace-normal">
            {node.description}
          </div>
        </div>
      )}
    </div>
  );
});
