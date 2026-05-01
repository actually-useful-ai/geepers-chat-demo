// ============================================================
// Model capability registry — pattern-based capability detection
// ============================================================

export type ModelCapability = "vision" | "tools" | "reasoning" | "fast";

interface CapabilityPattern {
  pattern: RegExp;
  capabilities: ModelCapability[];
}

const MODEL_PATTERNS: CapabilityPattern[] = [
  // Vision models
  { pattern: /qwen.*vl/i, capabilities: ["vision", "tools"] },
  { pattern: /gemma-4.*(?:26b|31b)/i, capabilities: ["vision", "tools"] },
  { pattern: /gemma-4.*e[24]b/i, capabilities: ["vision", "fast"] },
  { pattern: /gemma-3/i, capabilities: ["vision", "fast"] },
  { pattern: /llama.*vision/i, capabilities: ["vision"] },
  { pattern: /pixtral/i, capabilities: ["vision", "tools"] },
  { pattern: /mistral.*small.*3\.[12]/i, capabilities: ["vision", "tools"] },
  { pattern: /phi-4.*multimodal/i, capabilities: ["vision", "fast"] },

  // Reasoning models
  { pattern: /deepseek.*r1/i, capabilities: ["reasoning"] },
  { pattern: /deepseek.*v4.*flash/i, capabilities: ["tools", "fast"] },
  { pattern: /deepseek.*v4/i, capabilities: ["tools"] },

  // Tool-calling / coding models
  { pattern: /qwen3.*coder/i, capabilities: ["tools"] },
  { pattern: /qwen3\.5/i, capabilities: ["tools"] },
  { pattern: /qwen3.*32b/i, capabilities: ["tools"] },
  { pattern: /qwen3.*8b/i, capabilities: ["tools", "fast"] },
  { pattern: /gpt-oss/i, capabilities: ["tools"] },
  { pattern: /glm/i, capabilities: ["tools"] },
  { pattern: /granite/i, capabilities: ["tools"] },
  { pattern: /devstral/i, capabilities: ["tools"] },
  { pattern: /llama.*3\.[13]/i, capabilities: ["tools"] },
  { pattern: /mistral/i, capabilities: ["tools"] },
  { pattern: /command.r/i, capabilities: ["tools"] },
  { pattern: /hermes/i, capabilities: ["tools"] },

  // Small / fast models
  { pattern: /phi-4.*mini/i, capabilities: ["tools", "fast"] },
  { pattern: /nemotron.*nano/i, capabilities: ["fast"] },
];

export function detectCapabilities(modelName: string): ModelCapability[] {
  const caps = new Set<ModelCapability>();
  for (const { pattern, capabilities } of MODEL_PATTERNS) {
    if (pattern.test(modelName)) {
      for (const c of capabilities) caps.add(c);
    }
  }
  return Array.from(caps);
}
