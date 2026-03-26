// ============================================================
// EmptyState — Welcome screen for new conversations
// Design: Warm Companion — inviting, with suggested prompts
// ============================================================

import { Newspaper, Lightbulb, Globe, Star } from "lucide-react";
import { useChat } from "@/contexts/ChatContext";
import { motion } from "framer-motion";

const suggestions = [
  {
    icon: Newspaper,
    label: "Latest news",
    prompt: "What's been in the news this week?",
    iconColor: "text-rose-500",
    bgColor: "bg-rose-50 dark:bg-rose-950/30",
  },
  {
    icon: Lightbulb,
    label: "Explain a concept",
    prompt: "Explain quantum entanglement in plain English",
    iconColor: "text-amber-500",
    bgColor: "bg-amber-50 dark:bg-amber-950/30",
  },
  {
    icon: Globe,
    label: "Live weather",
    prompt: "What's the weather like in Tokyo right now?",
    iconColor: "text-sky-500",
    bgColor: "bg-sky-50 dark:bg-sky-950/30",
  },
  {
    icon: Star,
    label: "NASA today",
    prompt: "What did NASA photograph today?",
    iconColor: "text-indigo-500",
    bgColor: "bg-indigo-50 dark:bg-indigo-950/30",
  },
];

export default function EmptyState() {
  const { sendMessage, state } = useChat();

  const handleSuggestion = (prompt: string) => {
    if (!state.isConnected) return;
    sendMessage(prompt);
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

        {/* Welcome text */}
        <h1
          className="text-2xl font-bold text-foreground mb-2"
          style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
        >
          geepers
        </h1>
        <p className="text-muted-foreground text-base mb-8">
          I'm a research companion. Ask me about anything factual — I'll use
          tools to find answers and cite my sources.
        </p>

        {/* Suggestion cards */}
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
              <span className="font-medium">Connecting to Ollama...</span>
            </div>
            <p className="text-xs text-amber-500/70 dark:text-amber-400/60 text-center">
              Make sure Ollama is running and accessible.
            </p>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
