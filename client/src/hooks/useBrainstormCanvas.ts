// ============================================================
// useBrainstormCanvas — Pan/zoom/touch interaction for hex grid
// ============================================================

import {
  useState,
  useRef,
  useCallback,
  useEffect,
  type RefObject,
} from "react";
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

export function useBrainstormCanvas(
  initial?: Partial<HexViewState>,
  /** When set true by an external hook (useTouchDrag), pan is suppressed. */
  touchDragActiveRef?: React.MutableRefObject<boolean>
) {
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
      // If a tile drag is already active, don't start a pan.
      if (touchDragActiveRef?.current) return;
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
    [view.x, view.y, touchDragActiveRef]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const start = pointerRef.current;
      if (!start) return;
      // A tile drag took over mid-gesture; abandon any pan in progress.
      if (touchDragActiveRef?.current) {
        pointerRef.current = null;
        isDragging.current = false;
        return;
      }

      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;

      if (!isDragging.current && Math.sqrt(dx * dx + dy * dy) > TAP_DISTANCE) {
        isDragging.current = true;
      }

      if (isDragging.current) {
        setView(v => ({ ...v, x: start.viewX + dx, y: start.viewY + dy }));
      }
    },
    [touchDragActiveRef]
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

    // Pinch zoom via touch events
    let pinchStartDist = 0;
    let pinchStartZoom = 1;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDist = Math.sqrt(dx * dx + dy * dy);
        pinchStartZoom = setViewRef.current === setView ? 1 : 1; // read from ref
        // Read current zoom
        setViewRef.current(v => {
          pinchStartZoom = v.zoom;
          return v;
        });
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const scale = dist / pinchStartDist;
        const newZoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, pinchStartZoom * scale)
        );
        setViewRef.current(v => ({ ...v, zoom: newZoom }));
      }
    };

    const onTouchEnd = () => {
      pinchStartDist = 0;
    };

    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);

    return () => {
      el.removeEventListener("wheel", handler);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  const panTo = useCallback(
    (targetX: number, targetY: number, duration = 300) => {
      setView(current => {
        const startX = current.x;
        const startY = current.y;
        const endX = -targetX * current.zoom;
        const endY = -targetY * current.zoom;
        const start = performance.now();
        const step = (now: number) => {
          const t = Math.min((now - start) / duration, 1);
          const ease = t * (2 - t);
          setView(v => ({
            ...v,
            x: startX + (endX - startX) * ease,
            y: startY + (endY - startY) * ease,
          }));
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        return current;
      });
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
