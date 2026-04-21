// ============================================================
// TTS via the dreamer gateway — POST /v1/llm/speech.
// Response: { audio_data: <base64 mp3> } — decoded server-side
// so the browser gets clean audio/mpeg bytes.
//
// `gatewayProvider` / `GATEWAY_TTS_PROVIDER` selects which provider
// the gateway itself should use (e.g. "openai", "elevenlabs"); it is
// NOT a top-level TtsProvider — from the client's perspective the
// provider is still "gateway". `gatewayVoice` / `GATEWAY_TTS_VOICE`
// then picks that provider's voice (e.g. "nova" for openai).
// ============================================================

import type { GeepersConfig } from "../types.js";
import type { TtsBackend } from "./types.js";
import { throwIfNotOk } from "./http-helpers.js";

export function gatewayTtsBackend(cfg: GeepersConfig): TtsBackend {
  return {
    id: "gateway",
    enabled: () => Boolean(cfg.api?.gatewayKey && cfg.api?.gatewayUrl),
    async speak(text, voice) {
      if (!cfg.api?.gatewayKey || !cfg.api?.gatewayUrl) {
        throw new Error("gateway TTS: no API key or URL configured");
      }
      const provider = cfg.voice?.tts?.gatewayProvider || "openai";
      const selectedVoice = voice || cfg.voice?.tts?.gatewayVoice || "nova";
      const url = `${cfg.api.gatewayUrl.replace(/\/$/, "")}/v1/llm/speech`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": cfg.api.gatewayKey,
        },
        body: JSON.stringify({ text, provider, voice: selectedVoice }),
        signal: AbortSignal.timeout(30_000),
      });
      await throwIfNotOk(res, "gateway TTS");
      const data = (await res.json()) as { audio_data?: string };
      if (!data.audio_data) {
        throw new Error("gateway TTS: response missing audio_data");
      }
      return {
        audio: Buffer.from(data.audio_data, "base64"),
        mimeType: "audio/mpeg",
      };
    },
  };
}
