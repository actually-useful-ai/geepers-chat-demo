// ============================================================
// File Purpose: Classify drawer-mode layouts from the viewport width.
// Primary Components: Reactive matchMedia-based useIsMobile hook.
// Inputs/Outputs: Browser width changes in; boolean drawer-mode state out.
// ============================================================

import * as React from "react";

// Matches Tailwind's `lg` boundary used by the desktop rails. Tablets below
// 1024px use sheets instead of falling into the old 768–1023px visibility gap.
const MOBILE_BREAKPOINT = 1024;

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(
    undefined
  );

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };
    mql.addEventListener("change", onChange);
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return !!isMobile;
}
