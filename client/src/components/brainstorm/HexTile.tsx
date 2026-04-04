// ============================================================
// HexTile — Single hex tile on the brainstorm canvas
// Memoized to prevent re-renders on pan/zoom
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
} from "lucide-react";
import type { BrainstormNode, NodeType } from "@/lib/types";
import { NODE_TYPE_COLORS } from "@/lib/hexConstants";

const TYPE_ICONS: Record<NodeType | "default", typeof Lightbulb> = {
  root: Hexagon,
  concept: Lightbulb,
  action: Zap,
  technical: Cpu,
  question: HelpCircle,
  risk: AlertTriangle,
  default: Lightbulb,
};

interface HexTileProps {
  node: BrainstormNode;
  x: number;
  y: number;
  isSelected: boolean;
  isExpanding: boolean;
  onTap: (node: BrainstormNode) => void;
  onTogglePin: (node: BrainstormNode) => void;
  onToggleStar: (node: BrainstormNode) => void;
}

export default memo(function HexTile({
  node,
  x,
  y,
  isSelected,
  isExpanding,
  onTap,
  onTogglePin,
  onToggleStar,
}: HexTileProps) {
  const colors = NODE_TYPE_COLORS[node.type] || NODE_TYPE_COLORS.concept;
  const Icon = TYPE_ICONS[node.type] || TYPE_ICONS.default;

  return (
    <div
      className="absolute select-none"
      style={{
        left: x,
        top: y,
        transform: "translate(-50%, -50%)",
        zIndex: isSelected ? 20 : 10,
      }}
    >
      <button
        onClick={() => onTap(node)}
        className={`
          relative w-[124px] h-[144px] flex flex-col items-center justify-center
          backdrop-blur-sm transition-all duration-200 cursor-pointer group
          ${colors.bg}
          ${isSelected ? "scale-110 drop-shadow-lg" : "hover:scale-105 hover:drop-shadow-md"}
          ${isExpanding ? "animate-pulse" : ""}
        `}
        style={{
          // Pointy-top hexagon: top point, upper-right, lower-right, bottom point, lower-left, upper-left
          clipPath: "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)",
          // The aspect ratio (124:144 ≈ 0.86:1) matches pointy-top hex geometry (√3:2)
        }}
        aria-label={`${node.text} (${node.type})`}
      >
        {/* Type icon */}
        <Icon className={`w-4 h-4 mb-1 ${colors.icon} opacity-60`} />

        {/* Title */}
        <span
          className={`text-[11px] font-semibold leading-tight text-center px-2 line-clamp-2 ${colors.text}`}
        >
          {node.text}
        </span>

        {/* Loading spinner overlay */}
        {isExpanding && (
          <div className="absolute inset-0 flex items-center justify-center rounded-[1.75rem] bg-black/30">
            <Loader2 className="w-5 h-5 text-white animate-spin" />
          </div>
        )}

        {/* Indicators — top right */}
        <div className="absolute -top-1 -right-1 flex gap-0.5">
          {node.isKeyTheme && (
            <span className="w-5 h-5 rounded-full bg-amber-500/90 flex items-center justify-center">
              <Star className="w-3 h-3 text-white" />
            </span>
          )}
          {node.pinned && (
            <span className="w-5 h-5 rounded-full bg-primary/90 flex items-center justify-center">
              <Pin className="w-3 h-3 text-white" />
            </span>
          )}
        </div>

        {/* Hover controls */}
        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={e => {
              e.stopPropagation();
              onToggleStar(node);
            }}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
              node.isKeyTheme
                ? "bg-amber-500/80 text-white"
                : "bg-muted/90 text-muted-foreground hover:bg-amber-500/60 hover:text-white"
            }`}
            title={node.isKeyTheme ? "Unstar" : "Star as key theme"}
            aria-label={node.isKeyTheme ? "Unstar" : "Star"}
          >
            <Star className="w-3 h-3" />
          </button>
          <button
            onClick={e => {
              e.stopPropagation();
              onTogglePin(node);
            }}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
              node.pinned
                ? "bg-primary/80 text-white"
                : "bg-muted/90 text-muted-foreground hover:bg-primary/60 hover:text-white"
            }`}
            title={node.pinned ? "Unpin" : "Pin to Magic Panel"}
            aria-label={node.pinned ? "Unpin" : "Pin"}
          >
            <Pin className="w-3 h-3" />
          </button>
        </div>
      </button>

      {/* Description tooltip on hover */}
      {node.description && (
        <div className="absolute top-full mt-1 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-30">
          <div className="bg-popover/95 backdrop-blur-sm border border-border rounded-lg px-3 py-2 text-xs text-popover-foreground max-w-48 shadow-lg">
            {node.description}
          </div>
        </div>
      )}
    </div>
  );
});
