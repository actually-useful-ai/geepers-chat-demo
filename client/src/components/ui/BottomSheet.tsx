// ============================================================
// File Purpose: Present references in a focus-managed mobile bottom sheet.
// Primary Components: Modal backdrop, half/full snap controls, drag handle.
// Inputs/Outputs: Open state and panel content in; accessible mobile dialog out.
// ============================================================

import { useRef, useEffect, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minimize2, X } from "lucide-react";
import {
  motion,
  useMotionValue,
  useTransform,
  useAnimation,
  useDragControls,
  type PanInfo,
} from "framer-motion";

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  defaultSnap?: "half" | "full";
}

// Sheet height as fraction of viewport
const SHEET_HEIGHT = 0.9; // 90vh
// Snap points as fractions of the sheet height that are VISIBLE
const SNAP_HALF_VISIBLE = 0.44; // ~40% of viewport visible
const VELOCITY_THRESHOLD = 500;

export function BottomSheet({
  open,
  onOpenChange,
  children,
  defaultSnap = "half",
}: BottomSheetProps) {
  const controls = useAnimation();
  // y = 0 means sheet fully visible; y = sheetHeight means fully hidden
  const sheetHeight = useCallback(() => {
    const vh = window.visualViewport?.height ?? window.innerHeight;
    return vh * SHEET_HEIGHT;
  }, []);
  const y = useMotionValue(sheetHeight());
  const containerRef = useRef<HTMLDivElement>(null);
  const snapRef = useRef<"half" | "full">(defaultSnap);
  const [snap, setSnap] = useState<"half" | "full">(defaultSnap);
  const dragControls = useDragControls();
  const returnFocusRef = useRef<HTMLElement | null>(null);

  // Translate snap names to y values
  // "full" = y:0 (sheet fully visible)
  // "half" = sheet pushed down so only ~40% of viewport is visible
  // "dismissed" = sheet pushed fully below viewport
  const getSnapY = useCallback(
    (snap: "half" | "full" | "dismissed") => {
      const h = sheetHeight();
      if (snap === "full") return 0;
      if (snap === "half") return h * (1 - SNAP_HALF_VISIBLE / SHEET_HEIGHT);
      return h; // dismissed
    },
    [sheetHeight]
  );

  const animateToSnap = useCallback(
    (snap: "half" | "full") => {
      snapRef.current = snap;
      setSnap(snap);
      controls.start({
        y: getSnapY(snap),
        transition: { type: "spring", damping: 30, stiffness: 300 },
      });
    },
    [controls, getSnapY]
  );

  const dismiss = useCallback(() => {
    controls.start({
      y: getSnapY("dismissed"),
      transition: { type: "spring", damping: 30, stiffness: 300 },
    });
    onOpenChange(false);
  }, [controls, getSnapY, onOpenChange]);

  // Open/close
  useEffect(() => {
    if (open) {
      animateToSnap(defaultSnap);
    } else {
      controls.start({
        y: getSnapY("dismissed"),
        transition: { duration: 0.2 },
      });
    }
  }, [open, defaultSnap, animateToSnap, controls, getSnapY]);

  // iOS keyboard resize
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      if (open) animateToSnap(snapRef.current);
    };
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, [open, animateToSnap]);

  // Treat the sheet as a true modal: enter it on open, keep keyboard focus
  // inside it, make the app shell inert, and restore the invoking control.
  useEffect(() => {
    if (!open) return;
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const appShell = document.querySelector<HTMLElement>(".geepers-shell");
    appShell?.setAttribute("inert", "");
    const focusFrame = requestAnimationFrame(() => {
      containerRef.current
        ?.querySelector<HTMLElement>("[data-bottom-sheet-initial-focus]")
        ?.focus();
    });

    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dismiss();
        return;
      }
      if (e.key !== "Tab" || !containerRef.current) return;
      const focusable = Array.from(
        containerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusable.length === 0) {
        e.preventDefault();
        containerRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handler);
      appShell?.removeAttribute("inert");
      returnFocusRef.current?.focus();
      returnFocusRef.current = null;
    };
  }, [open, dismiss]);

  // Drag end — determine which snap to land on
  const onDragEnd = useCallback(
    (_: unknown, info: PanInfo) => {
      const currentY = y.get();
      const velocity = info.velocity.y;
      const halfY = getSnapY("half");
      const h = sheetHeight();

      // Fast downward swipe → dismiss
      if (velocity > VELOCITY_THRESHOLD) {
        dismiss();
        return;
      }
      // Fast upward swipe → full
      if (velocity < -VELOCITY_THRESHOLD) {
        animateToSnap("full");
        return;
      }

      // Position-based: which snap point is closest?
      if (currentY > halfY + (h - halfY) * 0.4) {
        dismiss();
      } else if (currentY > halfY * 0.5) {
        animateToSnap("half");
      } else {
        animateToSnap("full");
      }
    },
    [y, getSnapY, sheetHeight, dismiss, animateToSnap]
  );

  // Backdrop opacity: full=0.3, half=0.15, dismissed=0
  const h = sheetHeight();
  const backdropOpacity = useTransform(
    y,
    [0, getSnapY("half"), h],
    [0.3, 0.15, 0]
  );

  if (!open) return null;

  return createPortal(
    <>
      {/* Backdrop */}
      <motion.div
        className="fixed inset-0 bg-black z-40 lg:hidden"
        style={{ opacity: backdropOpacity }}
        onClick={() => {
          if (snapRef.current === "full") {
            animateToSnap("half");
          } else {
            dismiss();
          }
        }}
      />

      {/* Sheet */}
      <motion.div
        ref={containerRef}
        className="fixed left-0 right-0 bottom-0 z-50 lg:hidden flex flex-col bg-background rounded-t-2xl shadow-2xl border-t border-border/50"
        style={{
          y,
          height: `${SHEET_HEIGHT * 100}vh`,
          touchAction: "pan-y",
        }}
        drag="y"
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: h }}
        dragElastic={0.1}
        onDragEnd={onDragEnd}
        animate={controls}
        role="dialog"
        aria-modal="true"
        aria-label="Reference panel"
        tabIndex={-1}
      >
        {/* Drag is restricted to the handle. Explicit controls provide the
            same actions for keyboard, switch, and single-pointer users. */}
        <div className="flex items-center gap-1 px-2 pt-1 shrink-0">
          <button
            type="button"
            className="flex h-11 flex-1 cursor-grab items-center justify-center rounded-xl active:cursor-grabbing"
            style={{ touchAction: "none" }}
            onPointerDown={event => dragControls.start(event)}
            aria-label="Drag reference panel"
          >
            <span className="w-10 h-1.5 rounded-full bg-muted-foreground/50" />
          </button>
          <button
            type="button"
            data-bottom-sheet-initial-focus
            onClick={() => animateToSnap(snap === "full" ? "half" : "full")}
            className="h-11 w-11 rounded-full flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label={snap === "full" ? "Collapse panel" : "Expand panel"}
            aria-expanded={snap === "full"}
          >
            {snap === "full" ? (
              <Minimize2 className="w-5 h-5" />
            ) : (
              <Maximize2 className="w-5 h-5" />
            )}
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="h-11 w-11 rounded-full flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Close reference panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable content */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain"
          style={{ touchAction: "pan-y" }}
        >
          {children}
        </div>
      </motion.div>
    </>,
    document.body
  );
}
