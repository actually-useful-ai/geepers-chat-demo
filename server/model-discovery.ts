// ============================================================
// Unified model discovery — scans all local AI backends & dirs
// ============================================================

import { type Express } from "express";
import { readdirSync, statSync, existsSync, readFileSync } from "fs";
import { resolve, join, basename } from "path";
import { homedir } from "os";
import { type GeepersConfig } from "./types.js";
import { openAIModelsToOllama } from "./mlx-adapter.js";
import { detectCapabilities, type ModelCapability } from "./model-registry.js";

export interface DiscoveredModel {
  id: string;
  name: string;
  source: "ollama" | "mlx-server" | "hf-cache" | "lmstudio";
  format: "ollama" | "mlx" | "gguf";
  sizeBytes: number;
  capabilities: ModelCapability[];
  servingBackend: "ollama" | "mlx" | "llamacpp" | "lmstudio";
  isRunning: boolean;
}

// Cache for discovery results
let cachedResult: { models: DiscoveredModel[]; timestamp: number } | null = null;
const CACHE_TTL = 30_000; // 30 seconds

// ---------------------------------------------------------------------------
// Source scanners
// ---------------------------------------------------------------------------

async function scanOllama(): Promise<DiscoveredModel[]> {
  try {
    const res = await fetch("http://localhost:11434/api/tags", {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const models = (data.models || []) as Array<{
      name: string;
      size?: number;
      details?: Record<string, unknown>;
    }>;
    return models.map((m) => ({
      id: `ollama:${m.name}`,
      name: m.name,
      source: "ollama" as const,
      format: "ollama" as const,
      sizeBytes: m.size || 0,
      capabilities: detectCapabilities(m.name),
      servingBackend: "ollama" as const,
      isRunning: true,
    }));
  } catch {
    return [];
  }
}

async function scanMlxServer(): Promise<DiscoveredModel[]> {
  try {
    const res = await fetch("http://localhost:8080/v1/models", {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const translated = openAIModelsToOllama(data);
    return translated.models.map((m) => ({
      id: `mlx-server:${m.name}`,
      name: String(m.name),
      source: "mlx-server" as const,
      format: "mlx" as const,
      sizeBytes: 0,
      capabilities: detectCapabilities(String(m.name)),
      servingBackend: "mlx" as const,
      isRunning: true,
    }));
  } catch {
    return [];
  }
}

function scanHfCache(): DiscoveredModel[] {
  const models: DiscoveredModel[] = [];
  const cacheDir = join(homedir(), ".cache", "huggingface", "hub");
  if (!existsSync(cacheDir)) return models;

  try {
    const entries = readdirSync(cacheDir).filter((e) =>
      e.startsWith("models--")
    );

    for (const entry of entries) {
      const modelDir = join(cacheDir, entry);
      const stat = statSync(modelDir);
      if (!stat.isDirectory()) continue;

      // Parse model name from dir: models--org--name → org/name
      const parts = entry.replace(/^models--/, "").split("--");
      const modelName = parts.join("/");

      // Find the latest snapshot
      const snapshotDir = join(modelDir, "snapshots");
      if (!existsSync(snapshotDir)) continue;
      const snapshots = readdirSync(snapshotDir);
      if (snapshots.length === 0) continue;
      const latestSnapshot = join(snapshotDir, snapshots[snapshots.length - 1]);

      // Determine format and size
      let format: "mlx" | "gguf" = "mlx";
      let totalSize = 0;
      let hasVisionProjector = false;

      try {
        const files = readdirSync(latestSnapshot);
        for (const file of files) {
          if (file.endsWith(".gguf")) format = "gguf";
          if (file.startsWith("mmproj")) hasVisionProjector = true;
          try {
            const filePath = join(latestSnapshot, file);
            const fileStat = statSync(filePath);
            if (fileStat.isFile()) totalSize += fileStat.size;
            // Follow symlinks to blobs for actual size
            else if (fileStat.isSymbolicLink?.()) {
              const realPath = readFileSync(filePath, "utf-8");
              if (existsSync(realPath)) {
                totalSize += statSync(realPath).size;
              }
            }
          } catch {
            // Skip files we can't stat
          }
        }
      } catch {
        continue;
      }

      // Compute real size from blobs dir as fallback
      if (totalSize === 0) {
        const blobsDir = join(modelDir, "blobs");
        if (existsSync(blobsDir)) {
          try {
            for (const blob of readdirSync(blobsDir)) {
              try {
                totalSize += statSync(join(blobsDir, blob)).size;
              } catch { /* skip */ }
            }
          } catch { /* skip */ }
        }
      }

      const capabilities = detectCapabilities(modelName);
      if (hasVisionProjector && !capabilities.includes("vision")) {
        capabilities.push("vision");
      }

      models.push({
        id: `hf-cache:${modelName}`,
        name: modelName,
        source: "hf-cache",
        format,
        sizeBytes: totalSize,
        capabilities,
        servingBackend: format === "gguf" ? "llamacpp" : "mlx",
        isRunning: false,
      });
    }
  } catch {
    // HF cache dir not readable
  }

  return models;
}

function scanLmStudio(): DiscoveredModel[] {
  const models: DiscoveredModel[] = [];
  const lmsDir = join(homedir(), ".lmstudio", "models");
  if (!existsSync(lmsDir)) return models;

  function walkDir(dir: string, depth = 0) {
    if (depth > 3) return; // Don't recurse too deep
    try {
      const entries = readdirSync(dir);
      // Check if this directory contains model files
      const hasModel = entries.some(
        (e) =>
          e.endsWith(".gguf") ||
          e.endsWith(".safetensors") ||
          e === "config.json"
      );

      if (hasModel) {
        const name = dir
          .replace(lmsDir + "/", "")
          .replace(/\//g, "/");
        let totalSize = 0;
        for (const file of entries) {
          try {
            totalSize += statSync(join(dir, file)).size;
          } catch { /* skip */ }
        }
        const isGguf = entries.some((e) => e.endsWith(".gguf"));
        models.push({
          id: `lmstudio:${name}`,
          name,
          source: "lmstudio",
          format: isGguf ? "gguf" : "mlx",
          sizeBytes: totalSize,
          capabilities: detectCapabilities(name),
          servingBackend: "lmstudio",
          isRunning: false,
        });
        return;
      }

      // Recurse into subdirectories
      for (const entry of entries) {
        const fullPath = join(dir, entry);
        try {
          if (statSync(fullPath).isDirectory()) {
            walkDir(fullPath, depth + 1);
          }
        } catch { /* skip */ }
      }
    } catch { /* skip */ }
  }

  walkDir(lmsDir);
  return models;
}

// ---------------------------------------------------------------------------
// Route registration
// ---------------------------------------------------------------------------

export function registerDiscoveryRoutes(app: Express, _config: GeepersConfig) {
  app.get("/api/models/discover", async (_req, res) => {
    // Return cached if fresh
    if (cachedResult && Date.now() - cachedResult.timestamp < CACHE_TTL) {
      return res.json({ models: cachedResult.models });
    }

    try {
      const [ollamaModels, mlxModels] = await Promise.all([
        scanOllama(),
        scanMlxServer(),
      ]);

      // Filesystem scans are sync but fast
      const hfModels = scanHfCache();
      const lmsModels = scanLmStudio();

      // Combine and deduplicate — prefer running instances over cache entries
      const allModels = [...ollamaModels, ...mlxModels, ...hfModels, ...lmsModels];

      // Deduplicate: if a model is both in cache and running, mark the running one
      const seen = new Map<string, DiscoveredModel>();
      for (const model of allModels) {
        // Normalize name for dedup (strip org prefix variations)
        const normName = model.name
          .replace(/^(mlx-community|unsloth|bartowski|ggml-org)\//, "")
          .replace(/-GGUF$/i, "")
          .replace(/-\d+bit$/i, "")
          .toLowerCase();

        const existing = seen.get(normName);
        if (!existing || (model.isRunning && !existing.isRunning)) {
          seen.set(normName, model);
        }
      }

      const models = Array.from(seen.values());

      // Cache result
      cachedResult = { models, timestamp: Date.now() };

      res.json({ models });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Discovery failed";
      res.status(500).json({ error: message, models: [] });
    }
  });
}
