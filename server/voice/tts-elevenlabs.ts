// ============================================================
// TTS via ElevenLabs direct.
// Env: ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID (overrides the name
// map below; if set, used literally), ELEVENLABS_MODEL
// (default "eleven_flash_v2_5" — matches geepers-dash/voice/tts.py).
// Accepts either an ElevenLabs voice id (opaque string) or an
// OpenAI-style voice name ("nova", "alloy", "echo", "fable",
// "onyx", "shimmer") which is mapped to the fleet-canonical id.
// ============================================================

import type { GeepersConfig } from "../types.js";
import type { TtsBackend } from "./types.js";
import { throwIfNotOk } from "./http-helpers.js";

// Lifted verbatim from geepers-dash/routes/media.py:_EL_VOICE_MAP so
// "nova"/"alloy"/… resolve to the same ElevenLabs voices fleet-wide.
const EL_VOICE_MAP: Record<string, string> = {
  nova: "21m00Tcm4TlvDq8ikWAM",
  alloy: "EXAVITQu4vr4xnSDxMaL",
  echo: "ErXwobaYiN019PkySvjV",
  fable: "MF3mGyEYCl7XYWbV9V6O",
  onyx: "TxGEqnHWrfWFTfGW9XjX",
  shimmer: "pNInz6obpgDQGcFmaJgB",
  rachel: "21m00Tcm4TlvDq8ikWAM",
  bella: "EXAVITQu4vr4xnSDxMaL",
  antoni: "ErXwobaYiN019PkySvjV",
  elli: "MF3mGyEYCl7XYWbV9V6O",
  josh: "TxGEqnHWrfWFTfGW9XjX",
  adam: "pNInz6obpgDQGcFmaJgB",
};

function resolveVoiceId(voice: string | undefined): string {
  const explicit = voice || process.env.ELEVENLABS_VOICE_ID || "nova";
  return EL_VOICE_MAP[explicit.toLowerCase()] ?? explicit;
}

export function elevenlabsTtsBackend(_cfg: GeepersConfig): TtsBackend {
  return {
    id: "elevenlabs",
    enabled: () => Boolean(process.env.ELEVENLABS_API_KEY),
    async speak(text, voice) {
      const key = process.env.ELEVENLABS_API_KEY;
      if (!key) throw new Error("ELEVENLABS_API_KEY not set");
      const voiceId = resolveVoiceId(voice);
      const model = process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5";
      // `/stream` over the plain endpoint — ElevenLabs chunks audio/mpeg
      // back as it synthesises; fetch.arrayBuffer() aggregates transparently
      // and we still write a clean file. Matches geepers-dash.
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
            "xi-api-key": key,
          },
          body: JSON.stringify({
            text,
            model_id: model,
            voice_settings: { stability: 0.5, similarity_boost: 0.75 },
          }),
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
