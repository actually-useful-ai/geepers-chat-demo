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

// Snap points as fractions of viewport height
const SNAP_HALF = 0.4;
const SNAP_FULL = 0.9;
const VELOCITY_THRESHOLD = 500;
const DRAG_CLOSE_THRESHOLD = 0.5;
const DRAG_EXPAND_THRESHOLD = 0.6;

export function BottomSheet({
  open,
  onOpenChange,
  children,
  defaultSnap = "half",
}: BottomSheetProps) {
  const controls = useAnimation();
  const y = useMotionValue(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const snapRef = useRef<"half" | "full">(defaultSnap);

  // Track viewport height (handles iOS keyboard)
  const getVh = useCallback(() => {
    return window.visualViewport?.height ?? window.innerHeight;
  }, []);

  const getSnapY = useCallback(
    (snap: "half" | "full") => {
      const vh = getVh();
      return snap === "half" ? vh * (1 - SNAP_HALF) : vh * (1 - SNAP_FULL);
    },
    [getVh]
  );

  // Animate to a snap point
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

  // Dismiss (slide off screen)
  const dismiss = useCallback(() => {
    controls.start({
      y: getVh(),
      transition: { type: "spring", damping: 30, stiffness: 300 },
    });
    onOpenChange(false);
  }, [controls, getVh, onOpenChange]);

  // Open/close effect
  useEffect(() => {
    if (open) {
      animateToSnap(defaultSnap);
    } else {
      controls.start({
        y: getVh(),
        transition: { duration: 0.2 },
      });
    }
  }, [open, defaultSnap, animateToSnap, controls, getVh]);

  // Handle iOS keyboard resize
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      if (open) {
        animateToSnap(snapRef.current);
      }
    };
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, [open, animateToSnap]);

  // Drag end handler — determines which snap to land on
  const onDragEnd = useCallback(
    (_: unknown, info: PanInfo) => {
      const vh = getVh();
      const currentY = y.get();
      const velocity = info.velocity.y;

      // Fast downward swipe → dismiss
      if (velocity > VELOCITY_THRESHOLD) {
        dismiss();
        return;
      }

      // Fast upward swipe → expand to full
      if (velocity < -VELOCITY_THRESHOLD) {
        animateToSnap("full");
        return;
      }

      // Position-based snap
      const halfY = getSnapY("half");
      const fullY = getSnapY("full");

      if (snapRef.current === "half") {
        // If dragged down past threshold → dismiss
        if (currentY > halfY + (vh - halfY) * DRAG_CLOSE_THRESHOLD) {
          dismiss();
        }
        // If dragged up past threshold → expand
        else if (currentY < halfY - (halfY - fullY) * DRAG_EXPAND_THRESHOLD) {
          animateToSnap("full");
        }
        // Otherwise snap back to half
        else {
          animateToSnap("half");
        }
      } else {
        // full snap
        // If dragged down past the half point → go to half
        if (currentY > halfY) {
          // If way down → dismiss
          if (currentY > halfY + (vh - halfY) * DRAG_CLOSE_THRESHOLD) {
            dismiss();
          } else {
            animateToSnap("half");
          }
        }
        // If dragged down a bit → half
        else if (currentY > fullY + (halfY - fullY) * DRAG_CLOSE_THRESHOLD) {
          animateToSnap("half");
        }
        // Snap back to full
        else {
          animateToSnap("full");
        }
      }
    },
    [y, getVh, getSnapY, dismiss, animateToSnap]
  );

  // Backdrop opacity tied to sheet position
  const vh = getVh();
  const backdropOpacity = useTransform(
    y,
    [getSnapY("full"), getSnapY("half"), vh],
    [0.3, 0.15, 0]
  );

  if (!open) return null;

  return (
    <>
      {/* Backdrop — allows tap-through when at half, dismisses on tap at full */}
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
        className="fixed left-0 right-0 z-50 md:hidden flex flex-col bg-background rounded-t-2xl shadow-2xl border-t border-border/50"
        style={{
          y,
          height: `${SNAP_FULL * 100}vh`,
          bottom: 0,
          touchAction: "none",
        }}
        drag="y"
        dragConstraints={{ top: getSnapY("full"), bottom: vh }}
        dragElastic={0.1}
        onDragEnd={onDragEnd}
        animate={controls}
        role="dialog"
        aria-modal="false"
        aria-label="Reference panel"
      >
        {/* Drag handle */}
        <div className="flex justify-center py-2.5 cursor-grab active:cursor-grabbing shrink-0">
          <div className="w-8 h-1 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </motion.div>
    </>
  );
}
