// ============================================================
// File Purpose: Compose global providers and select the active application page.
// Primary Components: Error, theme, motion, chat, prompt-chain, and route shells.
// Inputs/Outputs: Browser path and persisted preferences in; rendered app page out.
// ============================================================

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MotionConfig } from "framer-motion";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { ChatProvider } from "./contexts/ChatContext";
import { PromptChainProvider } from "./contexts/PromptChainContext";
import Home from "./pages/Home";
import Brainstorm from "./pages/Brainstorm";
import Voice from "./pages/Voice";

// Minimal path-based routing: /geepers/voice/* → Voice,
// /geepers/brainstorm/* → Brainstorm, else → Home.
function pickPage() {
  if (typeof window === "undefined") return <Home />;
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  const path = window.location.pathname;
  if (path.startsWith(`${base}/voice`)) return <Voice />;
  if (path.startsWith(`${base}/brainstorm`)) return <Brainstorm />;
  return <Home />;
}

function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ThemeProvider defaultTheme="light" switchable>
          <TooltipProvider>
            <ChatProvider>
              <PromptChainProvider>
                <Toaster />
                {pickPage()}
              </PromptChainProvider>
            </ChatProvider>
          </TooltipProvider>
        </ThemeProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
