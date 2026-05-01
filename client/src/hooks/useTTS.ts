// ============================================================
// useTTS — text-to-speech. Dispatches based on provider:
//   - "browser" → window.speechSynthesis (offline, flat voices)
//   - anything else → POST /api/tts on beast, play the returned audio
//
// One module-level <Audio> element is shared; a new speak() cancels
// the prior utterance (prevents overlapping replies).
// ============================================================

import { useCallback, useState } from "react";
import { useChat } from "@/contexts/ChatContext";

let sharedAudio: HTMLAudioElement | null = null;
let sharedUrl: string | null = null;

function releaseSharedUrl() {
  if (sharedUrl) {
    URL.revokeObjectURL(sharedUrl);
    sharedUrl = null;
  }
}

function stopSharedAudio() {
  if (sharedAudio) {
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
    sharedAudio.src = "";
  }
  releaseSharedUrl();
}

function stopBrowserSpeech() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export interface TTSState {
  speak: (text: string, voice?: string) => Promise<void>;
  stop: () => void;
  speaking: boolean;
  available: boolean;
}

export function useTTS(): TTSState {
  const { state } = useChat();
  const { settings, capabilities } = state;
  const [speaking, setSpeaking] = useState(false);

  const available =
    (capabilities?.tts?.enabled ?? false) ||
    (typeof window !== "undefined" && "speechSynthesis" in window);

  const stop = useCallback(() => {
    stopBrowserSpeech();
    stopSharedAudio();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    async (text: string, voice?: string) => {
      const clean = (text || "").trim();
      if (!clean) return;

      // Cancel anything currently playing.
      stop();

      const provider = settings.ttsProvider;
      const selectedVoice = voice ?? settings.voiceName;

      if (provider === "browser") {
        if (typeof window === "undefined" || !("speechSynthesis" in window))
          return;
        const utter = new SpeechSynthesisUtterance(clean);
        if (settings.voiceLang) utter.lang = settings.voiceLang;
        // Best-effort voice match by name substring (browser voices vary).
        const match = window.speechSynthesis
          .getVoices()
          .find(v =>
            v.name.toLowerCase().includes(selectedVoice.toLowerCase())
          );
        if (match) utter.voice = match;
        utter.onstart = () => setSpeaking(true);
        utter.onend = () => setSpeaking(false);
        utter.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utter);
        return;
      }

      // Server-proxied path.
      try {
        const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
        const res = await fetch(`${base}/api/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: clean,
            provider,
            voice: selectedVoice || undefined,
          }),
        });
        if (!res.ok) {
          const body = await res.text().catch(() => "");
          throw new Error(`TTS ${res.status} ${body.slice(0, 200)}`);
        }
        const blob = await res.blob();
        releaseSharedUrl();
        sharedUrl = URL.createObjectURL(blob);
        if (!sharedAudio) sharedAudio = new Audio();
        sharedAudio.src = sharedUrl;
        sharedAudio.onplay = () => setSpeaking(true);
        sharedAudio.onended = () => {
          setSpeaking(false);
          releaseSharedUrl();
        };
        sharedAudio.onerror = () => setSpeaking(false);
        await sharedAudio.play();
      } catch (err) {
        // Silent failure is acceptable for TTS — log for debugging.
        if (typeof console !== "undefined") console.warn("[useTTS]", err);
        setSpeaking(false);
      }
    },
    [settings.ttsProvider, settings.voiceName, settings.voiceLang, stop]
  );

  return { speak, stop, speaking, available };
}
