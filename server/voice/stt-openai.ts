// ============================================================
// STT via OpenAI Whisper (cloud) — POST /v1/audio/transcriptions.
// Env: OPENAI_API_KEY, OPENAI_STT_MODEL (default "whisper-1").
// ============================================================

import type { GeepersConfig } from "../types.js";
import type { SttBackend } from "./types.js";
import { audioBlob, audioExt, throwIfNotOk } from "./http-helpers.js";

export function openaiSttBackend(_cfg: GeepersConfig): SttBackend {
  return {
    id: "openai",
    enabled: () => Boolean(process.env.OPENAI_API_KEY),
    async transcribe(audio, mimeType, language) {
      const key = process.env.OPENAI_API_KEY;
      if (!key) throw new Error("OPENAI_API_KEY not set");
      const form = new FormData();
      form.append(
        "file",
        audioBlob(audio, mimeType),
        `audio${audioExt(mimeType)}`
      );
      form.append("model", process.env.OPENAI_STT_MODEL || "whisper-1");
      if (language) form.append("language", language);
      const res = await fetch(
        "https://api.openai.com/v1/audio/transcriptions",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${key}` },
          body: form,
          signal: AbortSignal.timeout(30_000),
        }
      );
      await throwIfNotOk(res, "openai STT");
      const data = (await res.json()) as { text?: string; language?: string };
      return { text: data.text ?? "", language: data.language };
    },
  };
}
