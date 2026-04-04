// ============================================================
// EmptyState — Mode selection: Chat or Brainstorm
// One click to enter a mode. Suggestions are inline hints, not gates.
// ============================================================

import { useState } from "react";
import {
  Search,
  TrendingUp,
  CloudSun,
  BookOpen,
  MessageSquare,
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

const chatHints = [
  { icon: Search, label: "Fact-check something", color: "text-rose-400" },
  { icon: TrendingUp, label: "Check a stock price", color: "text-emerald-400" },
  { icon: CloudSun, label: "Weather anywhere", color: "text-sky-400" },
  { icon: BookOpen, label: "Look something up", color: "text-amber-400" },
];

const brainstormHints = [
  "Map out a business idea",
  "Explore a research topic",
  "Plan a project",
  "Break down a concept",
];

interface EmptyStateProps {
  onModeSelect?: (mode: ViewMode, prompt?: string) => void;
}

export default function EmptyState({ onModeSelect }: EmptyStateProps) {
  const { state } = useChat();
  const [greeting] = useState(
    () => greetings[Math.floor(Math.random() * greetings.length)]
  );

  const enterMode = (mode: ViewMode) => {
    if (onModeSelect) onModeSelect(mode);
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="text-center max-w-md"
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
          Research companion with tools. Pick a mode to get started.
        </p>

        {/* Mode cards — single click enters the mode */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {/* Chat card */}
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            onClick={() => enterMode("chat")}
            disabled={!state.isConnected}
            className="flex-1 flex flex-col items-center gap-3 p-5 rounded-2xl border-2 border-border bg-card hover:border-primary/40 hover:bg-accent/30 hover:shadow-md transition-all group disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <div className="w-12 h-12 rounded-xl bg-sky-500/10 flex items-center justify-center group-hover:bg-sky-500/20 transition-colors">
              <MessageSquare className="w-6 h-6 text-sky-400" />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                Chat
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Ask questions, use tools
              </p>
            </div>
            {/* Hints */}
            <div className="flex flex-wrap justify-center gap-1.5 mt-1">
              {chatHints.map((h, i) => (
                <span
                  key={i}
                  className="flex items-center gap-1 text-[10px] text-muted-foreground/60 bg-muted/40 px-2 py-0.5 rounded-full"
                >
                  <h.icon className={`w-2.5 h-2.5 ${h.color}`} />
                  {h.label}
                </span>
              ))}
            </div>
          </motion.button>

          {/* Brainstorm card */}
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.15 }}
            onClick={() => enterMode("grid")}
            disabled={!state.isConnected}
            className="flex-1 flex flex-col items-center gap-3 p-5 rounded-2xl border-2 border-border bg-card hover:border-primary/40 hover:bg-accent/30 hover:shadow-md transition-all group disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500/20 transition-colors">
              <Hexagon className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                Brainstorm
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Explore ideas on a hex grid
              </p>
            </div>
            {/* Hints */}
            <div className="flex flex-wrap justify-center gap-1.5 mt-1">
              {brainstormHints.map((h, i) => (
                <span
                  key={i}
                  className="text-[10px] text-muted-foreground/60 bg-muted/40 px-2 py-0.5 rounded-full"
                >
                  {h}
                </span>
              ))}
            </div>
          </motion.button>
        </div>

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
