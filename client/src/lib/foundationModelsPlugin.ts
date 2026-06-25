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
}

export interface FMResponse {
  text: string;
}

interface FoundationModelsPluginShape {
  isAvailable(): Promise<FMAvailability>;
  generate(options: FMGenerateOptions): Promise<FMResponse>;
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

  const timeoutMs = opts.timeoutMs ?? 20000;
  try {
    return await Promise.race([
      FoundationModels.generate({
        prompt: opts.prompt,
        systemPrompt: opts.systemPrompt,
        temperature: opts.temperature,
        maxTokens: opts.maxTokens,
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
