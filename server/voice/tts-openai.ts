// ============================================================
// TTS via OpenAI direct — POST /v1/audio/speech.
// Response is raw audio/mpeg.
// Env: OPENAI_API_KEY, OPENAI_TTS_VOICE (default "nova"),
// OPENAI_TTS_MODEL (default "tts-1").
// ============================================================

import type { GeepersConfig } from "../types.js";
import type { TtsBackend } from "./types.js";
import { throwIfNotOk } from "./http-helpers.js";

export function openaiTtsBackend(_cfg: GeepersConfig): TtsBackend {
  return {
    id: "openai",
    enabled: () => Boolean(process.env.OPENAI_API_KEY),
    async speak(text, voice) {
      const key = process.env.OPENAI_API_KEY;
      if (!key) throw new Error("OPENAI_API_KEY not set");
      const res = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: process.env.OPENAI_TTS_MODEL || "tts-1",
          input: text,
          voice: voice || process.env.OPENAI_TTS_VOICE || "nova",
        }),
        signal: AbortSignal.timeout(30_000),
      });
      await throwIfNotOk(res, "openai TTS");
      return {
        audio: Buffer.from(await res.arrayBuffer()),
        mimeType: "audio/mpeg",
      };
    },
  };
}
