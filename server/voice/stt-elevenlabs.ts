// ============================================================
// STT via ElevenLabs Scribe — POST /v1/speech-to-text.
// Env: ELEVENLABS_API_KEY, ELEVENLABS_STT_MODEL (default "scribe_v1").
// ============================================================

import type { GeepersConfig } from "../types.js";
import type { SttBackend } from "./types.js";
import { audioBlob, throwIfNotOk } from "./http-helpers.js";

export function elevenlabsSttBackend(_cfg: GeepersConfig): SttBackend {
  return {
    id: "elevenlabs",
    enabled: () => Boolean(process.env.ELEVENLABS_API_KEY),
    async transcribe(audio, mimeType, language) {
      const key = process.env.ELEVENLABS_API_KEY;
      if (!key) throw new Error("ELEVENLABS_API_KEY not set");
      const form = new FormData();
      form.append("file", audioBlob(audio, mimeType), "audio");
      form.append("model_id", process.env.ELEVENLABS_STT_MODEL || "scribe_v1");
      if (language) form.append("language_code", language);
      const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
        method: "POST",
        headers: { "xi-api-key": key },
        body: form,
        signal: AbortSignal.timeout(30_000),
      });
      await throwIfNotOk(res, "elevenlabs STT");
      const data = (await res.json()) as {
        text?: string;
        language_code?: string;
      };
      return { text: data.text ?? "", language: data.language_code };
    },
  };
}
