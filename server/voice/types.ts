// ============================================================
// Voice backend interfaces
// Each provider (STT/TTS) implements one of these; registry picks.
// ============================================================

import type { SttProvider, TtsProvider } from "../types.js";

export interface SttBackend {
  id: SttProvider;
  enabled(): boolean;
  transcribe(
    audio: Buffer,
    mimeType: string,
    language?: string
  ): Promise<{ text: string; language?: string }>;
}

export interface TtsBackend {
  id: TtsProvider;
  enabled(): boolean;
  speak(
    text: string,
    voice?: string
  ): Promise<{ audio: Buffer; mimeType: string }>;
}
