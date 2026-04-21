import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { ChatProvider } from "./contexts/ChatContext";
import { PromptChainProvider } from "./contexts/PromptChainContext";
import Home from "./pages/Home";
import Brainstorm from "./pages/Brainstorm";

// Minimal path-based routing: /geepers/brainstorm/* → Brainstorm, else → Home.
function pickPage() {
  if (typeof window === "undefined") return <Home />;
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  if (window.location.pathname.startsWith(`${base}/brainstorm`)) {
    return <Brainstorm />;
  }
  return <Home />;
}

function App() {
  return (
    <ErrorBoundary>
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
    </ErrorBoundary>
  );
}

export default App;
