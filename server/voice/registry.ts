// ============================================================
// Voice backend registry — single place that composes all providers.
// Backends self-report `enabled()` based on env/config; the registry
// filters to the enabled set and picks by requested provider id.
// ============================================================

import type { GeepersConfig } from "../types.js";
import type { SttBackend, TtsBackend } from "./types.js";
import { elevenlabsSttBackend } from "./stt-elevenlabs.js";
import { forgeSttBackend } from "./stt-forge.js";
import { localSttBackend } from "./stt-local.js";
import { openaiSttBackend } from "./stt-openai.js";
import { elevenlabsTtsBackend } from "./tts-elevenlabs.js";
import { gatewayTtsBackend } from "./tts-gateway.js";
import { openaiTtsBackend } from "./tts-openai.js";
import { piperTtsBackend } from "./tts-piper.js";

// STT order controls the "default" when none is configured.
// "browser" provider lives client-side only — listed in capabilities
// response but not in the server registry.
export function sttBackends(cfg: GeepersConfig): SttBackend[] {
  return [
    localSttBackend(cfg),
    openaiSttBackend(cfg),
    elevenlabsSttBackend(cfg),
    forgeSttBackend(cfg),
  ].filter((b) => b.enabled());
}

export function ttsBackends(cfg: GeepersConfig): TtsBackend[] {
  return [
    gatewayTtsBackend(cfg),
    openaiTtsBackend(cfg),
    elevenlabsTtsBackend(cfg),
    piperTtsBackend(cfg),
  ].filter((b) => b.enabled());
}

export function getSttBackend(
  cfg: GeepersConfig,
  requested?: string
): SttBackend | null {
  const enabled = sttBackends(cfg);
  if (requested) return enabled.find((b) => b.id === requested) ?? null;
  const preferred = cfg.voice?.stt?.provider;
  if (preferred && preferred !== "browser") {
    return enabled.find((b) => b.id === preferred) ?? enabled[0] ?? null;
  }
  return enabled[0] ?? null;
}

export function getTtsBackend(
  cfg: GeepersConfig,
  requested?: string
): TtsBackend | null {
  const enabled = ttsBackends(cfg);
  if (requested) return enabled.find((b) => b.id === requested) ?? null;
  const preferred = cfg.voice?.tts?.provider;
  if (preferred && preferred !== "browser") {
    return enabled.find((b) => b.id === preferred) ?? enabled[0] ?? null;
  }
  return enabled[0] ?? null;
}
