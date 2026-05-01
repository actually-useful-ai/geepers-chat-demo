// ============================================================
// BottomSheet — Mobile drawer that slides up from bottom
// Three snaps: dismissed, half (~40vh), full (~90vh)
// Uses framer-motion for drag gestures + animations
// ============================================================

import { useRef, useEffect, useCallback } from "react";
import {
  motion,
  useMotionValue,
  useTransform,
  useAnimation,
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

  // Escape key dismiss
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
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

  return (
    <>
      {/* Backdrop */}
      <motion.div
        className="fixed inset-0 bg-black z-40 md:hidden"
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
        className="fixed left-0 right-0 bottom-0 z-50 md:hidden flex flex-col bg-background rounded-t-2xl shadow-2xl border-t border-border/50"
        style={{
          y,
          height: `${SHEET_HEIGHT * 100}vh`,
          touchAction: "none",
        }}
        drag="y"
        dragConstraints={{ top: 0, bottom: h }}
        dragElastic={0.1}
        onDragEnd={onDragEnd}
        animate={controls}
        role="dialog"
        aria-modal="true"
        aria-label="Reference panel"
      >
        {/* Drag handle — primary "I'm a sheet" affordance, sized to read at thumb-distance */}
        <div className="flex justify-center pt-3 pb-2 cursor-grab active:cursor-grabbing shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-muted-foreground/50" />
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </motion.div>
    </>
  );
}
