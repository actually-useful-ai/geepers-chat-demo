// ============================================================
// STT via Forge API — OpenAI-Whisper-compatible fleet endpoint.
// Matches predictive-keyboard's voiceTranscription.ts pattern.
// Env: FORGE_API_URL, FORGE_API_KEY, FORGE_STT_MODEL (default "whisper-1").
// ============================================================

import type { GeepersConfig } from "../types.js";
import type { SttBackend } from "./types.js";
import { audioBlob, throwIfNotOk } from "./http-helpers.js";

export function forgeSttBackend(_cfg: GeepersConfig): SttBackend {
  const baseUrl = process.env.FORGE_API_URL || "";
  const key = process.env.FORGE_API_KEY || "";
  return {
    id: "forge",
    enabled: () => Boolean(baseUrl && key),
    async transcribe(audio, mimeType, language) {
      const form = new FormData();
      form.append("file", audioBlob(audio, mimeType), "audio");
      form.append("model", process.env.FORGE_STT_MODEL || "whisper-1");
      if (language) form.append("language", language);
      const res = await fetch(
        `${baseUrl.replace(/\/$/, "")}/v1/audio/transcriptions`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${key}` },
          body: form,
          signal: AbortSignal.timeout(30_000),
        }
      );
      await throwIfNotOk(res, "forge STT");
      const data = (await res.json()) as { text?: string; language?: string };
      return { text: data.text ?? "", language: data.language };
    },
  };
}
