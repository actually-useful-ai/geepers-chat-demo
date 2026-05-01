// ============================================================
// useTouchDrag — Long-press touch drag-merge for hex tiles (mobile)
// Port of hivemind's useTouchDrag, adapted for BrainstormNode.
// 400ms long-press to pick up; 10px move threshold to abort.
// While drag is active, touchmove preventDefaults to block canvas pan.
// ============================================================

import { useRef, useCallback, useState, type RefObject } from "react";
import { HEX_WIDTH } from "@/lib/hexConstants";
import type { BrainstormNode, HexViewState } from "@/lib/types";

const LONG_PRESS_MS = 400;
const MOVE_THRESHOLD = 10;

interface TouchDragState {
  isDragging: boolean;
  draggedKey: string | null;
  ghostPos: { x: number; y: number } | null;
  dropTargetKey: string | null;
}

interface UseTouchDragOptions {
  nodes: Record<string, BrainstormNode>;
  viewState: HexViewState;
  canvasRef: RefObject<HTMLDivElement | null>;
  onMerge: (sourceKey: string, targetKey: string) => void;
  onDragStateChange: (
    draggedKey: string | null,
    dropTargetKey: string | null
  ) => void;
  hexToPixel: (q: number, r: number) => { x: number; y: number };
  /** Shared ref so useBrainstormCanvas can suppress pan while drag is active. */
  touchDragActiveRef: React.MutableRefObject<boolean>;
}

const EMPTY_STATE: TouchDragState = {
  isDragging: false,
  draggedKey: null,
  ghostPos: null,
  dropTargetKey: null,
};

export function useTouchDrag({
  nodes,
  viewState,
  canvasRef,
  onMerge,
  onDragStateChange,
  hexToPixel,
  touchDragActiveRef,
}: UseTouchDragOptions) {
  const [state, setState] = useState<TouchDragState>(EMPTY_STATE);

  const draggedKeyRef = useRef<string | null>(null);
  const dropTargetKeyRef = useRef<string | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartPos = useRef<{ x: number; y: number } | null>(null);

  // Latest-prop refs: touch handlers run inside long-running timeouts where
  // closure-captured values would otherwise drift.
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const viewStateRef = useRef(viewState);
  viewStateRef.current = viewState;
  const onMergeRef = useRef(onMerge);
  onMergeRef.current = onMerge;
  const onDragStateChangeRef = useRef(onDragStateChange);
  onDragStateChangeRef.current = onDragStateChange;
  const hexToPixelRef = useRef(hexToPixel);
  hexToPixelRef.current = hexToPixel;

  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      if (!canvasRef.current) return null;
      const rect = canvasRef.current.getBoundingClientRect();
      const vs = viewStateRef.current;
      const x = (clientX - rect.left - rect.width / 2) / vs.zoom - vs.x;
      const y = (clientY - rect.top - rect.height / 2) / vs.zoom - vs.y;
      return { x, y };
    },
    [canvasRef]
  );

  const findNodeAt = useCallback(
    (canvasX: number, canvasY: number): string | null => {
      let closest: string | null = null;
      let closestDist = Infinity;
      const currentNodes = nodesRef.current;
      const currentDraggedKey = draggedKeyRef.current;

      for (const [key, node] of Object.entries(currentNodes)) {
        if (key === currentDraggedKey) continue;
        const pos = hexToPixelRef.current(node.q, node.r);
        const dx = canvasX - pos.x;
        const dy = canvasY - pos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < HEX_WIDTH * 0.6 && dist < closestDist) {
          closest = key;
          closestDist = dist;
        }
      }
      return closest;
    },
    []
  );

  const cancelLongPress = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  const resetDrag = useCallback(() => {
    cancelLongPress();
    touchDragActiveRef.current = false;
    draggedKeyRef.current = null;
    dropTargetKeyRef.current = null;
    touchStartPos.current = null;
    setState(EMPTY_STATE);
    onDragStateChangeRef.current(null, null);
  }, [cancelLongPress, touchDragActiveRef]);

  const handleTouchStart = useCallback(
    (key: string, e: React.TouchEvent) => {
      const node = nodesRef.current[key];
      // Don't allow dragging the root tile (would orphan the tree).
      if (!node || node.type === "root") return;

      const touch = e.touches[0];
      touchStartPos.current = { x: touch.clientX, y: touch.clientY };
      draggedKeyRef.current = key;

      longPressTimer.current = setTimeout(() => {
        longPressTimer.current = null;
        touchDragActiveRef.current = true;
        draggedKeyRef.current = key;

        // Web Vibration API — ~no-op on iOS Safari, fires on Android Chrome.
        navigator.vibrate?.(15);

        setState({
          isDragging: true,
          draggedKey: key,
          ghostPos: { x: touch.clientX, y: touch.clientY },
          dropTargetKey: null,
        });
        onDragStateChangeRef.current(key, null);
      }, LONG_PRESS_MS);
    },
    [touchDragActiveRef]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      const touch = e.touches[0];

      // Pre-long-press: cancel the timer if finger moves past threshold (it's a pan, not a drag).
      if (
        !touchDragActiveRef.current &&
        longPressTimer.current &&
        touchStartPos.current
      ) {
        const dx = touch.clientX - touchStartPos.current.x;
        const dy = touch.clientY - touchStartPos.current.y;
        if (Math.sqrt(dx * dx + dy * dy) > MOVE_THRESHOLD) {
          cancelLongPress();
          draggedKeyRef.current = null;
          touchStartPos.current = null;
          return;
        }
      }

      if (!touchDragActiveRef.current || !draggedKeyRef.current) return;

      // Drag is live: block canvas pan from receiving the move.
      e.preventDefault();
      e.stopPropagation();

      const canvasPos = screenToCanvas(touch.clientX, touch.clientY);
      const dropTarget = canvasPos
        ? findNodeAt(canvasPos.x, canvasPos.y)
        : null;

      if (dropTarget && dropTarget !== dropTargetKeyRef.current) {
        navigator.vibrate?.(8);
      }

      dropTargetKeyRef.current = dropTarget;

      setState({
        isDragging: true,
        draggedKey: draggedKeyRef.current,
        ghostPos: { x: touch.clientX, y: touch.clientY },
        dropTargetKey: dropTarget,
      });
      onDragStateChangeRef.current(draggedKeyRef.current, dropTarget);
    },
    [screenToCanvas, findNodeAt, cancelLongPress, touchDragActiveRef]
  );

  const handleTouchEnd = useCallback(() => {
    cancelLongPress();

    if (
      touchDragActiveRef.current &&
      draggedKeyRef.current &&
      dropTargetKeyRef.current
    ) {
      navigator.vibrate?.(20);
      onMergeRef.current(draggedKeyRef.current, dropTargetKeyRef.current);
    }

    resetDrag();
  }, [cancelLongPress, resetDrag, touchDragActiveRef]);

  return {
    touchDragState: state,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  };
}
