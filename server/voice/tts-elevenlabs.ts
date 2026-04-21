// ============================================================
// TTS via ElevenLabs direct.
// Env: ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID (default = Rachel
// preset), ELEVENLABS_MODEL (default "eleven_monolingual_v1").
// ============================================================

import type { GeepersConfig } from "../types.js";
import type { TtsBackend } from "./types.js";
import { throwIfNotOk } from "./http-helpers.js";

const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"; // Rachel

export function elevenlabsTtsBackend(_cfg: GeepersConfig): TtsBackend {
  return {
    id: "elevenlabs",
    enabled: () => Boolean(process.env.ELEVENLABS_API_KEY),
    async speak(text, voice) {
      const key = process.env.ELEVENLABS_API_KEY;
      if (!key) throw new Error("ELEVENLABS_API_KEY not set");
      const voiceId = voice || process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;
      const model = process.env.ELEVENLABS_MODEL || "eleven_monolingual_v1";
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
            "xi-api-key": key,
          },
          body: JSON.stringify({ text, model_id: model }),
          signal: AbortSignal.timeout(30_000),
        }
      );
      await throwIfNotOk(res, "elevenlabs TTS");
      return {
        audio: Buffer.from(await res.arrayBuffer()),
        mimeType: "audio/mpeg",
      };
    },
  };
}
