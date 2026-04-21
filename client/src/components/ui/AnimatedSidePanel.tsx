import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";

interface AnimatedSidePanelProps {
  open: boolean;
  isMobile: boolean;
  children: ReactNode;
}

export function AnimatedSidePanel({
  open,
  isMobile,
  children,
}: AnimatedSidePanelProps) {
  return (
    <AnimatePresence>
      {open && !isMobile && (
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
