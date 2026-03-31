// ============================================================
// ConnectionStatus — Shows backend connection state
// ============================================================

import { useChat } from "@/contexts/ChatContext";
import { cn } from "@/lib/utils";
import { BACKEND_DEFAULTS } from "@/lib/types";

export default function ConnectionStatus() {
  const { state } = useChat();
  const label = BACKEND_DEFAULTS[state.settings.backend]?.label || state.settings.backend;

  return (
    <div
      className={cn(
        "flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full transition-colors",
        state.isConnected
          ? "text-green-700 bg-green-50 dark:text-green-400 dark:bg-green-950/40"
          : "text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-950/40"
      )}
    >
      <div
        className={cn(
          "w-1.5 h-1.5 rounded-full",
          state.isConnected ? "bg-green-500" : "bg-red-400 animate-pulse"
        )}
      />
      <span className="font-medium">
        {label} — {state.isConnected ? "Connected" : "Disconnected"}
      </span>
    </div>
  );
}
