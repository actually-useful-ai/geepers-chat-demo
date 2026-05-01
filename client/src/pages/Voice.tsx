// ============================================================
// Voice — full-screen tap-to-talk page at /geepers/voice/.
//
// Minimal shell over useSpeechRecognition/useServerSTT + useTTS +
// the chat context's sendMessage. Designed for kiosks/touchscreens:
// one big button, obvious visual state, always-on auto-speak.
//
// State machine (derived, not stored):
//   idle      — ready to listen
//   listening — mic open, speech arriving
//   processing — request in-flight / assistant streaming
//   speaking  — TTS playback active
//
// The main /geepers/ view still owns conversation state; we just
// push messages into it and let its reducers do the rest.
// ============================================================

import { useCallback, useEffect, useMemo, useRef } from "react";
import { ArrowLeft, Loader2, Mic, Square, Volume2 } from "lucide-react";
import { useChat } from "@/contexts/ChatContext";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useServerSTT } from "@/hooks/useServerSTT";
import { useTTS } from "@/hooks/useTTS";

const BASE = import.meta.env.BASE_URL || "/";

type VoiceStage = "idle" | "listening" | "processing" | "speaking";

export default function Voice() {
  const { state, sendMessage } = useChat();
  const { settings, isGenerating } = state;

  const browserStt = useSpeechRecognition({ lang: settings.voiceLang });
  const serverStt = useServerSTT({
    provider:
      settings.sttProvider !== "browser" ? settings.sttProvider : undefined,
    language: settings.voiceLang,
  });
  const stt = settings.sttProvider === "browser" ? browserStt : serverStt;
  const tts = useTTS();

  // Track the id of the last message we auto-spoke so we don't repeat.
  const spokenIdRef = useRef<string | null>(null);

  const activeConv = state.conversations.find(
    c => c.id === state.activeConversationId
  );
  const messages = activeConv?.messages ?? [];

  // Derive stage from the three hooks.
  const stage: VoiceStage = useMemo(() => {
    if (tts.speaking) return "speaking";
    if (isGenerating) return "processing";
    if (stt.listening) return "listening";
    return "idle";
  }, [tts.speaking, isGenerating, stt.listening]);

  // Auto-speak every new assistant message once it finishes streaming.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last) return;
    if (last.role !== "assistant") return;
    if (last.isStreaming) return;
    if (!last.content) return;
    if (spokenIdRef.current === last.id) return;
    spokenIdRef.current = last.id;
    tts.speak(last.content).catch(() => {});
  }, [messages, tts]);

  // When STT produces a final transcript and mic has stopped, send it.
  // Use a ref so we only dispatch once per utterance.
  const lastSentTranscriptRef = useRef("");
  useEffect(() => {
    if (stt.listening) return;
    const text = (stt.transcript || "").trim();
    if (!text) return;
    if (text === lastSentTranscriptRef.current) return;
    lastSentTranscriptRef.current = text;
    sendMessage(text).catch(() => {});
  }, [stt.listening, stt.transcript, sendMessage]);

  const handlePointerDown = useCallback(() => {
    if (stage === "speaking") {
      tts.stop();
      return;
    }
    if (stage === "processing") return;
    if (stt.listening) {
      stt.stop();
      return;
    }
    // Fresh press — reset transcript tracking + start.
    lastSentTranscriptRef.current = "";
    stt.start();
  }, [stage, stt, tts]);

  const buttonBg =
    stage === "listening"
      ? "bg-red-500 hover:bg-red-600"
      : stage === "processing"
        ? "bg-amber-500"
        : stage === "speaking"
          ? "bg-emerald-500 hover:bg-emerald-600"
          : "bg-primary hover:bg-primary/90";

  const label =
    stage === "listening"
      ? "Listening… tap to stop"
      : stage === "processing"
        ? "Thinking…"
        : stage === "speaking"
          ? "Speaking… tap to stop"
          : "Tap to speak";

  return (
    <div className="h-screen w-screen flex flex-col bg-background">
      {/* Top bar */}
      <header className="px-4 py-3 border-b border-border flex items-center justify-between shrink-0">
        <a
          href={BASE}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Chat
        </a>
        <h1 className="text-sm font-semibold">Voice</h1>
        <div className="w-12" />
      </header>

      {/* Center — big tap-to-talk button */}
      <main className="flex-1 flex flex-col items-center justify-center gap-6 px-6">
        <button
          type="button"
          onPointerDown={handlePointerDown}
          disabled={!stt.supported}
          className={`
            rounded-full text-white shadow-xl transition-all duration-150
            flex items-center justify-center
            w-[min(64vw,64vh)] h-[min(64vw,64vh)]
            ${buttonBg}
            disabled:opacity-40 disabled:cursor-not-allowed
          `}
          aria-label={label}
        >
          {stage === "listening" && (
            <Square className="w-20 h-20" fill="currentColor" />
          )}
          {stage === "processing" && (
            <Loader2 className="w-20 h-20 animate-spin" />
          )}
          {stage === "speaking" && <Volume2 className="w-20 h-20" />}
          {stage === "idle" && <Mic className="w-24 h-24" />}
        </button>
        <p
          className="text-base font-medium text-muted-foreground"
          aria-live="polite"
        >
          {label}
        </p>
        {stt.error && (
          <p className="text-xs text-destructive">Voice error: {stt.error}</p>
        )}
        {!stt.supported && (
          <p className="text-xs text-muted-foreground">
            This browser doesn't support voice input. Try Chrome or Safari, or
            switch sttProvider to a server backend in Settings.
          </p>
        )}
      </main>

      {/* Bottom — last couple of turns, low-chrome */}
      {messages.length > 0 && (
        <footer className="border-t border-border px-4 py-3 max-h-40 overflow-y-auto shrink-0 space-y-2">
          {messages.slice(-4).map(m => (
            <div key={m.id} className="text-xs flex gap-2">
              <span className="font-semibold shrink-0 w-16 text-muted-foreground">
                {m.role}
              </span>
              <span className="text-foreground/80 line-clamp-2">
                {m.content || (m.isStreaming ? "…" : "")}
              </span>
            </div>
          ))}
        </footer>
      )}
    </div>
  );
}
