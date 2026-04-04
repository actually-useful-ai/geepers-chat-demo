// ============================================================
// EmptyState — Chat suggestions + brainstorm entry
// 4 chat suggestion cards plus a brainstorm option
// ============================================================

import { useState } from "react";
import {
  Search,
  TrendingUp,
  CloudSun,
  BookOpen,
  Hexagon,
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

const suggestions = [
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

interface EmptyStateProps {
  onModeSelect?: (mode: ViewMode, prompt?: string) => void;
}

export default function EmptyState({ onModeSelect }: EmptyStateProps) {
  const { sendMessage, state } = useChat();
  const [greeting] = useState(
    () => greetings[Math.floor(Math.random() * greetings.length)]
  );

  const handleSuggestion = (prompt: string) => {
    if (!state.isConnected) return;
    if (onModeSelect) {
      onModeSelect("chat", prompt);
    } else {
      sendMessage(prompt);
    }
  };

  const handleBrainstorm = () => {
    if (onModeSelect) onModeSelect("grid");
  };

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
        <p className="text-muted-foreground text-sm mb-8">
          Research companion with tools. I look things up and cite sources — you
          decide what to believe.
        </p>

        {/* Chat suggestion cards + brainstorm */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto">
          {suggestions.map((s, i) => (
            <motion.button
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.1 + i * 0.08 }}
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

          {/* Brainstorm — spans both columns */}
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.45 }}
            onClick={handleBrainstorm}
            disabled={!state.isConnected}
            className="sm:col-span-2 flex items-center justify-center gap-2.5 p-3.5 rounded-xl border border-amber-500/20 bg-amber-500/5 hover:bg-amber-500/10 hover:border-amber-500/40 transition-all group disabled:opacity-50"
          >
            <Hexagon className="w-5 h-5 text-amber-400 group-hover:text-amber-500" />
            <span className="text-sm font-semibold text-foreground group-hover:text-amber-500 transition-colors">
              Brainstorm on a hex grid
            </span>
          </motion.button>
        </div>

        {/* Quick input — type anything without picking a suggestion */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.55 }}
          className="mt-5 max-w-md mx-auto"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const input = (e.target as HTMLFormElement).elements.namedItem("q") as HTMLInputElement;
              const val = input?.value.trim();
              if (val && state.isConnected) {
                handleSuggestion(val);
              }
            }}
            className="flex gap-2"
          >
            <input
              name="q"
              type="text"
              placeholder="or just ask anything..."
              disabled={!state.isConnected}
              className="flex-1 rounded-xl border border-border bg-card px-3 py-2.5 text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!state.isConnected}
              className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-40 transition-colors shrink-0"
            >
              Go
            </button>
          </form>
        </motion.div>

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
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
