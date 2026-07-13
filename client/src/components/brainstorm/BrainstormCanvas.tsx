// ============================================================
// BrainstormCanvas — SVG + DOM hex grid renderer
// Renders hex outlines via SVG, tile content via positioned DOM nodes
// ============================================================

import { useMemo, useCallback, useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ZoomIn, ZoomOut, Locate, Loader2, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hexToPixel } from "@/lib/hexGrid";
import { HEX_SIZE, CLUSTER_COLORS } from "@/lib/hexConstants";
import type { BrainstormNode } from "@/lib/types";
import { useBrainstormCanvas } from "@/hooks/useBrainstormCanvas";
import { useTouchDrag } from "@/hooks/useTouchDrag";
import HexTile from "./HexTile";

// Pointy-top hex SVG path centered at origin
const HEX_POINTS = Array.from({ length: 6 }, (_, i) => {
  const angle = (Math.PI / 3) * i - Math.PI / 6;
  return `${Math.cos(angle) * HEX_SIZE},${Math.sin(angle) * HEX_SIZE}`;
}).join(" ");

interface BrainstormCanvasProps {
  nodes: Record<string, BrainstormNode>;
  selectedKey: string | null;
  expandingKey: string | null;
  regeneratingKey?: string | null;
  mergingKey?: string | null;
  draggingKey?: string | null;
  dropTargetKey?: string | null;
  isLoading?: boolean;
  onTileTap: (node: BrainstormNode) => void;
  onTogglePin: (node: BrainstormNode) => void;
  onToggleStar: (node: BrainstormNode) => void;
  onRegenerate?: (node: BrainstormNode) => void;
  onMerge?: (sourceKey: string, targetKey: string) => void;
  onDragStart?: (key: string) => void;
  onDragEnd?: () => void;
  onDragOverTile?: (key: string | null) => void;
  onSendToChat?: () => void;
  onViewChange?: (view: { x: number; y: number; zoom: number }) => void;
  panToRef?: React.MutableRefObject<((x: number, y: number) => void) | null>;
}

export default function BrainstormCanvas({
  nodes,
  selectedKey,
  expandingKey,
  regeneratingKey,
  mergingKey,
  draggingKey,
  dropTargetKey,
  isLoading,
  onTileTap,
  onTogglePin,
  onToggleStar,
  onRegenerate,
  onMerge,
  onDragStart,
  onDragEnd,
  onDragOverTile,
  onSendToChat,
  onViewChange,
  panToRef,
}: BrainstormCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mergeSelectRef = useRef<HTMLSelectElement>(null);
  const mergeReturnFocusRef = useRef<HTMLElement | null>(null);
  const [mergeSourceKey, setMergeSourceKey] = useState<string | null>(null);
  const [mergeTargetKey, setMergeTargetKey] = useState("");
  // Shared with useTouchDrag so canvas pan suppresses itself while a tile drag is active.
  const touchDragActiveRef = useRef(false);
  const {
    view,
    setView,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    attachWheel,
    resetView,
    panTo,
  } = useBrainstormCanvas(undefined, touchDragActiveRef);

  // Track previous touch-drag key so we can fire onDragStart only on transition.
  const prevTouchDragKey = useRef<string | null>(null);
  const {
    handleTouchStart: tdStart,
    handleTouchMove: tdMove,
    handleTouchEnd: tdEnd,
  } = useTouchDrag({
    nodes,
    viewState: view,
    canvasRef: containerRef,
    onMerge: (s, t) => onMerge?.(s, t),
    onDragStateChange: (dragKey, dropKey) => {
      if (dragKey && prevTouchDragKey.current !== dragKey) {
        onDragStart?.(dragKey);
      } else if (!dragKey && prevTouchDragKey.current) {
        onDragEnd?.();
      }
      prevTouchDragKey.current = dragKey;
      onDragOverTile?.(dropKey);
    },
    hexToPixel,
    touchDragActiveRef,
  });

  // Attach non-passive touch handlers at the canvas level so preventDefault works.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const move = (e: TouchEvent) =>
      tdMove(e as unknown as React.TouchEvent<HTMLDivElement>);
    const end = () => tdEnd();
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [tdMove, tdEnd]);

  // Expose panTo to parent via mutable ref
  if (panToRef) panToRef.current = panTo;

  const wasDragRef = useRef(false);

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      wasDragRef.current = onPointerUp();
    },
    [onPointerUp]
  );

  const handleTileTap = useCallback(
    (node: BrainstormNode) => {
      if (wasDragRef.current) return;
      onTileTap(node);
    },
    [onTileTap]
  );

  // Compute node positions
  const nodeEntries = useMemo(
    () =>
      Object.entries(nodes).map(([key, node]) => ({
        key,
        node,
        ...hexToPixel(node.q, node.r),
      })),
    [nodes]
  );

  useEffect(() => {
    if (!mergeSourceKey) return;
    if (!nodes[mergeSourceKey]) {
      setMergeSourceKey(null);
      setMergeTargetKey("");
      return;
    }
    requestAnimationFrame(() => mergeSelectRef.current?.focus());
  }, [mergeSourceKey, nodes]);

  const closeMergePicker = useCallback((destinationKey?: string) => {
    setMergeSourceKey(null);
    setMergeTargetKey("");
    requestAnimationFrame(() => {
      const destination = destinationKey
        ? Array.from(
            containerRef.current?.querySelectorAll<HTMLButtonElement>(
              "[data-brainstorm-key]"
            ) || []
          ).find(button => button.dataset.brainstormKey === destinationKey)
        : null;
      (
        destination ||
        mergeReturnFocusRef.current ||
        containerRef.current
      )?.focus();
      mergeReturnFocusRef.current = null;
    });
  }, []);

  // Connection lines (parent → child) with depth-aware styling
  const connections = useMemo(() => {
    const lines: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      depth: number;
      isKeyTheme: boolean;
    }> = [];
    for (const { node } of nodeEntries) {
      if (!node.parentId) continue;
      const parent = nodes[node.parentId];
      if (!parent) continue;
      const from = hexToPixel(parent.q, parent.r);
      const to = hexToPixel(node.q, node.r);
      const colorIdx =
        (node.clusterId?.charCodeAt(0) ?? 0) % CLUSTER_COLORS.length;
      lines.push({
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        color: node.isKeyTheme ? "#fbbf24" : CLUSTER_COLORS[colorIdx],
        depth: node.depth,
        isKeyTheme: !!node.isKeyTheme,
      });
    }
    return lines;
  }, [nodeEntries, nodes]);

  // A2: Sibling index map for staggered tile entrance
  const siblingIndex = useMemo(() => {
    const parentGroups: Record<string, string[]> = {};
    for (const { key, node } of nodeEntries) {
      const pid = node.parentId || "__root__";
      if (!parentGroups[pid]) parentGroups[pid] = [];
      parentGroups[pid].push(key);
    }
    const map: Record<string, number> = {};
    for (const children of Object.values(parentGroups)) {
      children.forEach((k, i) => {
        map[k] = i;
      });
    }
    return map;
  }, [nodeEntries]);

  // Viewport bounds for SVG
  const svgSize = 10000;

  return (
    <div
      ref={el => {
        (
          containerRef as React.MutableRefObject<HTMLDivElement | null>
        ).current = el;
        attachWheel(el);
      }}
      data-canvas
      className="relative flex-1 overflow-hidden bg-background cursor-grab active:cursor-grabbing touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={handlePointerUp}
      tabIndex={-1}
    >
      {/* Keyboard and switch-accessible alternative to drag-to-merge. */}
      {mergeSourceKey && onMerge && nodes[mergeSourceKey] && (
        <div
          role="region"
          aria-label="Merge brainstorm tiles"
          className="absolute left-1/2 top-3 z-40 w-[min(28rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-2xl border border-border bg-card/95 p-3 shadow-xl backdrop-blur-md"
          onPointerDown={event => event.stopPropagation()}
        >
          <p className="mb-2 text-xs font-semibold text-foreground">
            Merge “{nodes[mergeSourceKey].text}” with:
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="merge-target">
              Destination tile
            </label>
            <select
              ref={mergeSelectRef}
              id="merge-target"
              value={mergeTargetKey}
              onChange={event => setMergeTargetKey(event.target.value)}
              className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="">Choose a tile</option>
              {nodeEntries
                .filter(entry => entry.key !== mergeSourceKey)
                .map(entry => (
                  <option key={entry.key} value={entry.key}>
                    {entry.node.text}
                  </option>
                ))}
            </select>
            <Button
              type="button"
              className="min-h-11"
              disabled={!mergeTargetKey}
              onClick={() => {
                if (!mergeTargetKey) return;
                const destinationKey = mergeTargetKey;
                onMerge(mergeSourceKey, destinationKey);
                closeMergePicker(destinationKey);
              }}
            >
              Merge
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => closeMergePicker()}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Subtle grid dots background */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "radial-gradient(circle, currentColor 1px, transparent 1px)",
          backgroundSize: `${32 * view.zoom}px ${32 * view.zoom}px`,
          backgroundPosition: `${view.x % (32 * view.zoom)}px ${view.y % (32 * view.zoom)}px`,
        }}
      />

      {/* Transform layer */}
      <div
        className="absolute"
        style={{
          left: "50%",
          top: "50%",
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
          transformOrigin: "0 0",
        }}
      >
        {/* SVG layer — hex outlines + connection lines */}
        <svg
          className="absolute overflow-visible pointer-events-none"
          style={{ left: 0, top: 0 }}
          width="1"
          height="1"
        >
          {/* Connection lines */}
          {connections.map((line, i) => (
            <line
              key={`conn-${i}`}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke={line.color}
              strokeWidth={line.depth <= 1 ? 2.5 : 1.5}
              strokeOpacity={line.depth <= 1 ? 0.35 : 0.2}
            />
          ))}

          {/* Hex outlines */}
          {nodeEntries.map(({ key, x, y, node }) => {
            const colorIdx =
              (node.clusterId?.charCodeAt(0) ?? 0) % CLUSTER_COLORS.length;
            const isKey = node.isKeyTheme;
            const isSel = key === selectedKey;
            return (
              <polygon
                key={`hex-${key}`}
                points={HEX_POINTS}
                transform={`translate(${x}, ${y})`}
                fill="none"
                stroke={isKey ? "#fbbf24" : CLUSTER_COLORS[colorIdx]}
                strokeWidth={isKey ? 3 : isSel ? 2.5 : 1.5}
                strokeOpacity={isKey ? 0.6 : isSel ? 0.5 : 0.2}
              />
            );
          })}
        </svg>

        {/* DOM layer — tile content */}
        <AnimatePresence>
          {nodeEntries.map(({ key, x, y, node }) => (
            <motion.div
              key={key}
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{
                type: "spring",
                stiffness: 300,
                damping: 22,
                delay: (siblingIndex[key] ?? 0) * 0.06,
              }}
              style={{ position: "absolute", left: 0, top: 0 }}
            >
              <HexTile
                node={node}
                nodeKey={key}
                x={x}
                y={y}
                isSelected={key === selectedKey}
                isExpanding={key === expandingKey}
                isRegenerating={key === regeneratingKey}
                isMerging={key === mergingKey}
                isDragging={key === draggingKey}
                isDropTarget={key === dropTargetKey}
                onTap={handleTileTap}
                onTogglePin={onTogglePin}
                onToggleStar={onToggleStar}
                onRegenerate={onRegenerate}
                onMergeRequest={
                  onMerge
                    ? (_node, trigger) => {
                        mergeReturnFocusRef.current = trigger;
                        setMergeSourceKey(key);
                        setMergeTargetKey("");
                      }
                    : undefined
                }
                onDragStart={onDragStart ? () => onDragStart(key) : undefined}
                onDragEnd={onDragEnd}
                onDragOver={
                  onDragOverTile ? () => onDragOverTile(key) : undefined
                }
                onDragLeave={
                  onDragOverTile
                    ? () => {
                        if (dropTargetKey === key) onDragOverTile(null);
                      }
                    : undefined
                }
                onDrop={
                  onMerge && draggingKey
                    ? () => onMerge(draggingKey, key)
                    : undefined
                }
                onTouchStart={
                  onMerge ? (e: React.TouchEvent) => tdStart(key, e) : undefined
                }
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Empty state hint */}
      {Object.keys(nodes).length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <p className="text-sm text-muted-foreground/40 font-medium">
            Type a topic below to start brainstorming
          </p>
        </div>
      )}

      {/* Loading overlay */}
      {isLoading && Object.keys(nodes).length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center z-30 bg-background/60 backdrop-blur-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm font-medium">Converting chat...</span>
          </div>
        </div>
      )}

      {/* Zoom controls — bottom right. Lifted off the home indicator on iOS. */}
      <div
        className="absolute right-3 flex flex-col gap-1 z-20"
        style={{ bottom: "calc(5rem + env(safe-area-inset-bottom))" }}
      >
        <Button
          variant="outline"
          size="sm"
          className="h-11 w-11 p-0 rounded-xl bg-card/90 backdrop-blur-sm shadow-sm"
          onClick={() =>
            setView(v => ({
              ...v,
              zoom: Math.min(2.5, v.zoom * 1.2),
            }))
          }
          aria-label="Zoom in"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-11 w-11 p-0 rounded-xl bg-card/90 backdrop-blur-sm shadow-sm"
          onClick={() =>
            setView(v => ({
              ...v,
              zoom: Math.max(0.3, v.zoom / 1.2),
            }))
          }
          aria-label="Zoom out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-11 w-11 p-0 rounded-xl bg-card/90 backdrop-blur-sm shadow-sm"
          onClick={resetView}
          aria-label="Reset view"
        >
          <Locate className="w-3.5 h-3.5" />
        </Button>
        {onSendToChat && Object.keys(nodes).length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="h-11 w-auto px-3 rounded-xl bg-card/90 backdrop-blur-sm shadow-sm gap-1 mt-1"
            onClick={onSendToChat}
            title="Send brainstorm to chat"
            aria-label="Send brainstorm to chat"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="text-[10px]">To Chat</span>
          </Button>
        )}
      </div>
    </div>
  );
}
