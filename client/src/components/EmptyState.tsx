// ============================================================
// EmptyState — Welcome screen with mode choice + starter prompts
// ============================================================

import { useState } from "react";
import {
  Search,
  TrendingUp,
  CloudSun,
  BookOpen,
  MessageSquare,
  Hexagon,
  Lightbulb,
  Map,
  Compass,
  FlaskConical,
} from "lucide-react";
import { useChat } from "@/contexts/ChatContext";
import { motion } from "framer-motion";
import type { ViewMode } from "@/lib/types";

const greetings = [
  "hallo!",
  "oh hey",
  "well well well",
  "ask me things",
  "fancy seeing you here",
  "go ahead, I'm listening",
  "what's on your mind?",
  "hit me with a question",
  "beep boop... just kidding",
  "I brought receipts",
];

const chatSuggestions = [
  {
    icon: Search,
    label: "Fact-check something",
    prompt:
      "Is it true that mass timber buildings can be taller than 18 stories?",
    iconColor: "text-rose-500",
    bgColor: "bg-rose-50 dark:bg-rose-950/30",
  },
  {
    icon: TrendingUp,
    label: "Check a stock price",
    prompt: "What's AAPL trading at right now?",
    iconColor: "text-emerald-500",
    bgColor: "bg-emerald-50 dark:bg-emerald-950/30",
  },
  {
    icon: CloudSun,
    label: "Weather anywhere",
    prompt: "What's the weather like where I am?",
    iconColor: "text-sky-500",
    bgColor: "bg-sky-50 dark:bg-sky-950/30",
  },
  {
    icon: BookOpen,
    label: "Look something up",
    prompt: "What does the research say about screen time and sleep?",
    iconColor: "text-amber-500",
    bgColor: "bg-amber-50 dark:bg-amber-950/30",
  },
];

const brainstormSuggestions = [
  {
    icon: Lightbulb,
    label: "Map a business idea",
    prompt: "Accessible technology startup ideas",
    iconColor: "text-amber-500",
    bgColor: "bg-amber-50 dark:bg-amber-950/30",
  },
  {
    icon: FlaskConical,
    label: "Explore a research topic",
    prompt: "Applications of large language models in education",
    iconColor: "text-violet-500",
    bgColor: "bg-violet-50 dark:bg-violet-950/30",
  },
  {
    icon: Map,
    label: "Plan a project",
    prompt: "Building a personal portfolio website",
    iconColor: "text-cyan-500",
    bgColor: "bg-cyan-50 dark:bg-cyan-950/30",
  },
  {
    icon: Compass,
    label: "Explore a concept",
    prompt: "The future of remote work and distributed teams",
    iconColor: "text-rose-500",
    bgColor: "bg-rose-50 dark:bg-rose-950/30",
  },
];

interface EmptyStateProps {
  onModeSelect?: (mode: ViewMode, prompt?: string) => void;
}

export default function EmptyState({ onModeSelect }: EmptyStateProps) {
  const { sendMessage, state, dispatch } = useChat();
  const [greeting] = useState(
    () => greetings[Math.floor(Math.random() * greetings.length)]
  );
  const [selectedMode, setSelectedMode] = useState<ViewMode | null>(null);

  const handleModeSelect = (mode: ViewMode) => {
    if (selectedMode === mode) {
      // Double-tap: enter mode immediately (no prompt)
      if (onModeSelect) {
        onModeSelect(mode);
      }
      return;
    }
    setSelectedMode(mode);
  };

  const handleSuggestion = (prompt: string) => {
    if (!state.isConnected) return;
    const mode = selectedMode || "chat";
    if (onModeSelect) {
      onModeSelect(mode, prompt);
    } else {
      dispatch({ type: "SET_VIEW_MODE", payload: mode });
      sendMessage(prompt);
    }
  };

  const suggestions =
    selectedMode === "grid" ? brainstormSuggestions : chatSuggestions;

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="text-center max-w-lg"
      >
        {/* Logo */}
        <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-orange-400 to-rose-400 flex items-center justify-center shadow-lg">
          <img
            src={`${import.meta.env.BASE_URL}images/ai-avatar.svg`}
            alt="Geepers"
            className="w-14 h-14"
          />
        </div>

        {/* Greeting */}
        <h1 className="text-2xl font-bold text-foreground mb-2">{greeting}</h1>
        <p className="text-muted-foreground text-sm mb-6">
          Research companion with tools. I look things up and cite sources — you
          decide what to believe.
        </p>

        {/* Mode choice */}
        <div className="flex justify-center gap-3 mb-6">
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            onClick={() => handleModeSelect("chat")}
            className={`flex items-center gap-2.5 px-5 py-3 rounded-xl border-2 transition-all ${
              selectedMode === "chat"
                ? "border-primary bg-primary/10 shadow-sm"
                : selectedMode === null
                  ? "border-border bg-card hover:border-primary/40 hover:bg-accent/50"
                  : "border-border/50 bg-card/50 opacity-60 hover:opacity-100"
            }`}
          >
            <MessageSquare
              className={`w-5 h-5 ${selectedMode === "chat" ? "text-primary" : "text-muted-foreground"}`}
            />
            <div className="text-left">
              <p
                className={`text-sm font-semibold ${selectedMode === "chat" ? "text-primary" : "text-foreground"}`}
              >
                Chat
              </p>
              <p className="text-[11px] text-muted-foreground">
                Ask questions
              </p>
            </div>
          </motion.button>

          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.15 }}
            onClick={() => handleModeSelect("grid")}
            className={`flex items-center gap-2.5 px-5 py-3 rounded-xl border-2 transition-all ${
              selectedMode === "grid"
                ? "border-primary bg-primary/10 shadow-sm"
                : selectedMode === null
                  ? "border-border bg-card hover:border-primary/40 hover:bg-accent/50"
                  : "border-border/50 bg-card/50 opacity-60 hover:opacity-100"
            }`}
          >
            <Hexagon
              className={`w-5 h-5 ${selectedMode === "grid" ? "text-primary" : "text-muted-foreground"}`}
            />
            <div className="text-left">
              <p
                className={`text-sm font-semibold ${selectedMode === "grid" ? "text-primary" : "text-foreground"}`}
              >
                Brainstorm
              </p>
              <p className="text-[11px] text-muted-foreground">
                Explore on a hex grid
              </p>
            </div>
          </motion.button>
        </div>

        {/* Suggestion cards — appear after mode selection */}
        {selectedMode && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            transition={{ duration: 0.3 }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto">
              {suggestions.map((s, i) => (
                <motion.button
                  key={`${selectedMode}-${i}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: i * 0.06 }}
                  onClick={() => handleSuggestion(s.prompt)}
                  disabled={!state.isConnected}
                  className="flex items-start gap-3 p-3.5 rounded-xl border border-border bg-card hover:bg-accent/50 hover:border-primary/20 transition-all text-left group disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <div
                    className={`w-8 h-8 rounded-lg ${s.bgColor} ${s.iconColor} flex items-center justify-center shrink-0`}
                  >
                    <s.icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                      {s.label}
                    </p>
                    <p className="text-xs text-muted-foreground/70 line-clamp-2 mt-0.5">
                      {s.prompt}
                    </p>
                  </div>
                </motion.button>
              ))}
            </div>

            {/* Blank canvas option for brainstorm */}
            {selectedMode === "grid" && (
              <motion.button
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.25 }}
                onClick={() => onModeSelect?.("grid")}
                className="mt-3 text-xs text-muted-foreground hover:text-primary transition-colors"
              >
                or start with a blank canvas
              </motion.button>
            )}
          </motion.div>
        )}

        {/* Connection status */}
        {!state.isConnected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-6 flex flex-col items-center gap-2 text-sm text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-5 py-3 rounded-2xl max-w-sm"
          >
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span className="font-medium">Connecting to server...</span>
            </div>
            <p className="text-xs text-amber-500/70 dark:text-amber-400/60 text-center">
              Check that your LLM server is running.
            </p>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
