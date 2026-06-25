// ============================================================
// foundationModelsPlugin — JS bridge to the on-device Apple
// Intelligence (Foundation Models) Capacitor plugin.
//
// Primary inference path: tryOnDeviceFirst() returns {text} when the
// on-device model produced a reply, or null to signal "fall back"
// (to the dreamer gateway). It NEVER calls the network itself — the
// caller owns the fallback. Mirrors the idea-tiles pattern.
// ============================================================

import { registerPlugin, Capacitor } from "@capacitor/core";

export interface FMAvailability {
  available: boolean;
  // "deviceNotEligible" | "appleIntelligenceNotEnabled" | "modelNotReady" | "unsupportedOS"
  reason?: string;
  // true only for modelNotReady — a recoverable, never-cached negative.
  transient?: boolean;
}

export interface FMGenerateOptions {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  /** Register the native @Generable tools (weather/arxiv/wikipedia/news). */
  enableTools?: boolean;
}

export interface FMToolEvent {
  name: string;
  args: string;
  result: string;
}

export interface FMResponse {
  text: string;
  toolEvents?: FMToolEvent[];
}

interface FoundationModelsPluginShape {
  isAvailable(): Promise<FMAvailability>;
  generate(
    options: FMGenerateOptions & {
      dreamerApiUrl?: string;
      dreamerApiKey?: string;
    }
  ): Promise<FMResponse>;
}

const FoundationModels = registerPlugin<FoundationModelsPluginShape>(
  "FoundationModels"
);

let cached: FMAvailability | null = null;

/** Drop the cached availability — call on app foreground or after a timeout. */
export function invalidateFoundationModelsCache(): void {
  cached = null;
}

/**
 * Cached availability probe. Caches permanent results (available, or
 * non-transient negatives) but NEVER latches a transient `modelNotReady`,
 * since Apple Intelligence can finish downloading or be toggled on later.
 */
export async function isFoundationModelsAvailable(): Promise<FMAvailability> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios") {
    return { available: false, reason: "unsupportedOS" };
  }
  if (cached && (cached.available || !cached.transient)) return cached;
  try {
    const a = await FoundationModels.isAvailable();
    if (a.available || !a.transient) cached = a;
    return a;
  } catch (e) {
    return { available: false, reason: String(e) };
  }
}

export interface OnDeviceOptions extends FMGenerateOptions {
  timeoutMs?: number;
}

/**
 * Try on-device generation. Returns the reply, or null to mean
 * "on-device couldn't — fall back to the dreamer gateway".
 * Dual-layer timeout: native deadline (15s) + this JS race (20s default,
 * must outlast native so real errors propagate before the race fires).
 */
export async function tryOnDeviceFirst(
  opts: OnDeviceOptions
): Promise<FMResponse | null> {
  const avail = await isFoundationModelsAvailable();
  if (!avail.available) return null;

  // Native tools (when enabled) hit the dreamer data endpoints from Swift; the
  // url/key are build-injected here so the caller just flips `enableTools`.
  const dreamerApiUrl =
    (import.meta.env.VITE_DREAMER_API_URL as string | undefined) ||
    "https://api.dr.eamer.dev";
  const dreamerApiKey =
    (import.meta.env.VITE_DREAMER_API_KEY as string | undefined) || "";
  const wantTools = !!opts.enableTools && dreamerApiKey.length > 0;
  // Tool turns get a longer native budget (30s) — outlast it on the JS side.
  const timeoutMs = opts.timeoutMs ?? (wantTools ? 35000 : 20000);
  try {
    return await Promise.race([
      FoundationModels.generate({
        prompt: opts.prompt,
        systemPrompt: opts.systemPrompt,
        temperature: opts.temperature,
        maxTokens: opts.maxTokens,
        ...(wantTools
          ? { enableTools: true, dreamerApiUrl, dreamerApiKey }
          : {}),
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("fm-timeout")), timeoutMs)
      ),
    ]);
  } catch {
    // Timeout or generation failure → re-probe next time, fall back now.
    invalidateFoundationModelsCache();
    return null;
  }
}
