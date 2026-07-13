// ============================================================
// EmptyState — Chat suggestions + brainstorm entry
// 4 chat suggestion cards plus a brainstorm option
// ============================================================

import { useState, useMemo } from "react";
import { Hexagon } from "lucide-react";
import { useChat } from "@/contexts/ChatContext";
import { motion } from "framer-motion";
import type { ViewMode } from "@/lib/types";
import { generatePresets } from "@/lib/dynamic-presets";
import { Capacitor } from "@capacitor/core";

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

interface EmptyStateProps {
  onModeSelect?: (mode: ViewMode, prompt?: string) => void;
}

export default function EmptyState({ onModeSelect }: EmptyStateProps) {
  const { sendMessage, state } = useChat();
  const [greeting] = useState(
    () => greetings[Math.floor(Math.random() * greetings.length)]
  );
  const [hour] = useState(() => new Date().getHours());
  const isNativeIos =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
  const canStart = isNativeIos || state.isConnected;

  const suggestions = useMemo(
    () =>
      generatePresets({
        hour,
        recentConversations: state.conversations,
        lastUsedTools: [],
        isConnected: state.isConnected,
      }),
    [hour, state.conversations, state.isConnected]
  );

  const handleSuggestion = (prompt: string) => {
    if (!canStart) return;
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
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-10 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="text-center max-w-xl"
      >
        {/* Logo */}
        <div className="w-20 h-20 mx-auto mb-6 rounded-[1.65rem] bg-gradient-to-br from-orange-400 to-rose-400 flex items-center justify-center shadow-lg shadow-primary/15 ring-8 ring-primary/5">
          <img
            src={`${import.meta.env.BASE_URL}images/ai-avatar.svg`}
            alt="Geepers"
            className="w-14 h-14"
          />
        </div>

        {/* Greeting */}
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground mb-2">
          {greeting}
        </h1>
        <p className="mx-auto max-w-md text-muted-foreground text-sm leading-relaxed mb-8">
          Research companion with tools. I look things up and cite sources — you
          decide what to believe.
        </p>

        {/* Chat suggestion cards + brainstorm */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg mx-auto">
          {suggestions.map((s, i) => (
            <motion.button
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.1 + i * 0.08 }}
              onClick={() => handleSuggestion(s.prompt)}
              disabled={!canStart}
              className="flex min-h-24 items-start gap-3 p-4 rounded-2xl border border-border/90 bg-card/85 hover:bg-accent/55 hover:border-primary/25 hover:-translate-y-0.5 transition-all text-left group shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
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
            disabled={!canStart}
            className="sm:col-span-2 flex min-h-14 items-center justify-center gap-2.5 p-3.5 rounded-2xl border border-primary/20 bg-primary/5 hover:bg-primary/10 hover:border-primary/35 transition-all group disabled:opacity-50"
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
            onSubmit={e => {
              e.preventDefault();
              const input = (e.target as HTMLFormElement).elements.namedItem(
                "q"
              ) as HTMLInputElement;
              const val = input?.value.trim();
              if (val && canStart) {
                handleSuggestion(val);
              }
            }}
            className="flex gap-2"
          >
            <input
              name="q"
              type="text"
              placeholder="or just ask anything..."
              disabled={!canStart}
              aria-label="Message Geepers"
              className="flex-1 min-h-12 rounded-2xl border border-border bg-card px-4 py-3 text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all shadow-sm disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!canStart}
              className="min-h-12 px-5 py-2.5 rounded-2xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-40 transition-colors shadow-sm shrink-0"
            >
              Go
            </button>
          </form>
        </motion.div>

        {/* Connection status */}
        {!canStart && (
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
