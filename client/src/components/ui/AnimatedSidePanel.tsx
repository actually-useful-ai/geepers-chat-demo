import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";

interface AnimatedSidePanelProps {
  open: boolean;
  children: ReactNode;
}

// Pure animation — responsive gating lives at call sites.
// Mobile counterparts (BottomSheet for magic, Sheet for settings) are mounted
// next to this in Home.tsx; the call-site `!isMobile` check keeps which-renders-where visible.
export function AnimatedSidePanel({ open, children }: AnimatedSidePanelProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 320, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="shrink-0 overflow-hidden border-l border-border"
        >
          <div className="w-80 h-full overflow-y-auto">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
