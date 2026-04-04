// ============================================================
// useBrainstormCanvas — Pan/zoom/touch interaction for hex grid
// ============================================================

import { useState, useRef, useCallback, useEffect, type RefObject } from "react";
import type { HexViewState } from "@/lib/types";

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2.5;
const TAP_DISTANCE = 12;
const TAP_MAX_DURATION = 350;

interface PointerStart {
  x: number;
  y: number;
  time: number;
  viewX: number;
  viewY: number;
}

export function useBrainstormCanvas(initial?: Partial<HexViewState>) {
  const [view, setView] = useState<HexViewState>({
    x: initial?.x ?? 0,
    y: initial?.y ?? 0,
    zoom: initial?.zoom ?? 1,
  });

  const pointerRef = useRef<PointerStart | null>(null);
  const isDragging = useRef(false);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      pointerRef.current = {
        x: e.clientX,
        y: e.clientY,
        time: Date.now(),
        viewX: view.x,
        viewY: view.y,
      };
      isDragging.current = false;
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [view.x, view.y]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const start = pointerRef.current;
      if (!start) return;

      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;

      if (
        !isDragging.current &&
        Math.sqrt(dx * dx + dy * dy) > TAP_DISTANCE
      ) {
        isDragging.current = true;
      }

      if (isDragging.current) {
        setView(v => ({ ...v, x: start.viewX + dx, y: start.viewY + dy }));
      }
    },
    []
  );

  const onPointerUp = useCallback(() => {
    const wasDrag = isDragging.current;
    pointerRef.current = null;
    isDragging.current = false;
    return wasDrag;
  }, []);

  /** Returns true if the last pointer up was a drag (not a tap). */
  const wasDrag = useCallback(() => isDragging.current, []);

  // Wheel zoom via ref — must be { passive: false } to allow preventDefault
  const canvasRef = useRef<HTMLDivElement>(null);
  const setViewRef = useRef(setView);
  setViewRef.current = setView;

  const attachWheel = useCallback((el: HTMLDivElement | null) => {
    canvasRef.current = el;
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      setViewRef.current(v => {
        const newZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * delta));
        const rect = el.getBoundingClientRect();
        const cx = e.clientX - rect.left - rect.width / 2;
        const cy = e.clientY - rect.top - rect.height / 2;
        const scale = newZoom / v.zoom;
        return {
          x: cx - scale * (cx - v.x),
          y: cy - scale * (cy - v.y),
          zoom: newZoom,
        };
      });
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);

  const panTo = useCallback(
    (x: number, y: number) => {
      setView(v => ({ ...v, x: -x * v.zoom, y: -y * v.zoom }));
    },
    []
  );

  const resetView = useCallback(() => {
    setView({ x: 0, y: 0, zoom: 1 });
  }, []);

  return {
    view,
    setView,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    wasDrag,
    attachWheel,
    panTo,
    resetView,
  };
}
