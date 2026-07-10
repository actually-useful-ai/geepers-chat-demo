// ============================================================
// File Purpose: Summarize the active inference route in the sidebar.
// Primary Components: Native model status and web connection status.
// Inputs/Outputs: Chat state in; accessible status badge out.
// ============================================================

import { useChat } from "@/contexts/ChatContext";
import { cn } from "@/lib/utils";
import { Capacitor } from "@capacitor/core";

export default function ConnectionStatus() {
  const { state } = useChat();
  const isNativeIos =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";

  if (isNativeIos) {
    const cloudSelected = state.settings.nativeInferenceMode === "cloud";
    const checking = !cloudSelected && state.nativeAvailability === null;
    const localAvailable = state.nativeAvailability?.available === true;
    const fallbackReady =
      state.nativeAvailability !== null &&
      !localAvailable &&
      state.settings.allowCloudFallback &&
      !cloudSelected;
    const healthy = cloudSelected || localAvailable || fallbackReady;
    const label = cloudSelected
      ? "Geepers Cloud"
      : checking
        ? "Checking Apple Intelligence"
        : localAvailable
          ? "On Device"
          : fallbackReady
            ? "Cloud fallback ready"
            : "Apple Intelligence unavailable";

    return (
      <div
        role="status"
        className={cn(
          "flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full transition-colors",
          healthy
            ? fallbackReady
              ? "text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/40"
              : "text-green-700 bg-green-50 dark:text-green-400 dark:bg-green-950/40"
            : checking
              ? "text-muted-foreground bg-muted"
              : "text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-950/40"
        )}
      >
        <div
          className={cn(
            "w-1.5 h-1.5 rounded-full",
            healthy
              ? fallbackReady
                ? "bg-amber-500"
                : "bg-green-500"
              : checking
                ? "bg-muted-foreground animate-pulse"
                : "bg-red-400"
          )}
        />
        <span className="font-medium">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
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
        {state.isConnected ? "Connected" : "Connecting..."}
      </span>
    </div>
  );
}
