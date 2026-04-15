// ============================================================
// Smart model routing — selects best model based on query context
// ============================================================

import type { DiscoveredModel } from "./types";

interface RouteContext {
  hasImages: boolean;
  isResearch: boolean;
}

/**
 * Selects the best model for a given query context.
 * Returns null if the current model should be used (no routing needed).
 */
export function selectModel(
  context: RouteContext,
  discoveredModels: DiscoveredModel[],
  currentModel: string
): { model: string; reason: string } | null {
  const running = discoveredModels.filter((m) => m.isRunning);
  if (running.length === 0) return null;

  if (context.hasImages) {
    const visionModel = running.find(
      (m) => m.capabilities.includes("vision") && m.name !== currentModel
    );
    if (visionModel) {
      return { model: visionModel.name, reason: "vision" };
    }
    // Current model might support vision too — check
    const current = running.find((m) => m.name === currentModel);
    if (current?.capabilities.includes("vision")) return null;
    // No vision model available — proceed with current
    return null;
  }

  if (context.isResearch) {
    const reasoningModel = running.find(
      (m) =>
        m.capabilities.includes("reasoning") && m.name !== currentModel
    );
    if (reasoningModel) {
      return { model: reasoningModel.name, reason: "reasoning" };
    }
  }

  return null;
}

/** Detect if a message is a research-style query */
export function isResearchQuery(content: string): boolean {
  const patterns = [
    /\bresearch\b/i,
    /\banalyze\b.*\bin.depth\b/i,
    /\bcompare\b.*\band\b/i,
    /\bexplain\b.*\bin.detail\b/i,
    /\bdeep[\s-]dive\b/i,
  ];
  return patterns.some((p) => p.test(content));
}
