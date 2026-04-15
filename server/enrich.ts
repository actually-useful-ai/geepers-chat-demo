// ============================================================
// Enrich — Server-side tool result enrichment
// Routes: /api/enrich
// ============================================================

import type { Express, Request, Response } from "express";
import type { GeepersConfig } from "./types.js";
import { resolveOllama, extractJson } from "./ollama-utils.js";

const TIMEOUT = 30_000;
const ENRICH_MODEL = "gemini-3-flash-preview";

// ---------------------------------------------------------------------------
// Fallback helpers — regex-based extraction when LLM is unavailable
// ---------------------------------------------------------------------------

function extractImageUrls(text: string): string[] {
  const urls = text.match(
    /https?:\/\/[^\s"]+\.(?:jpg|jpeg|png|gif|webp|svg)/gi
  );
  return Array.from(new Set(urls || []));
}

function extractLinks(text: string): string[] {
  const urls = text.match(/https?:\/\/[^\s"}\]]+/gi);
  return Array.from(new Set(urls || [])).filter(
    u => !u.match(/\.(jpg|jpeg|png|gif|webp|svg)$/i)
  );
}

function clusterLabelFromToolName(name: string): string {
  const map: Record<string, string> = {
    web_search: "Web Search",
    multi_search: "Research",
    deep_research: "Deep Research",
    wikipedia: "Encyclopedia",
    arxiv: "Academic Papers",
    news: "News",
    weather: "Weather",
    calculator: "Calculations",
    time: "Time",
    geolocation: "Location",
  };
  return (
    map[name] || name.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())
  );
}

// ---------------------------------------------------------------------------
// Types — inline, not exported
// ---------------------------------------------------------------------------

interface EnrichInput {
  toolResults: Array<{
    name: string;
    args: Record<string, unknown>;
    result: unknown;
  }>;
  conversationContext: {
    title: string;
    recentMessages: Array<{ role: string; content: string }>;
    existingClusters: Array<{ id: string; topic: string; items: string[] }>;
    pinnedItems: Array<{ id: string; content: string }>;
  };
}

interface EnrichedResult {
  toolResultId: string;
  summary: string;
  entities: string[];
  suggestedCluster: string;
  crossReferences: Array<{ itemId: string; relationship: string }>;
  images: string[];
  links: string[];
}

interface ClusterUpdate {
  clusterId: string;
  topic: string;
  mergeWith?: string;
  relationship?: { targetClusterId: string; label: string };
}

interface EnrichOutput {
  enrichedResults: EnrichedResult[];
  clusterUpdates: ClusterUpdate[];
  conversationTitle?: string;
  dynamicPresets?: Array<{
    label: string;
    prompt: string;
    icon: string;
    color: string;
  }>;
}

// ---------------------------------------------------------------------------
// Fallback enrichment — no LLM required
// ---------------------------------------------------------------------------

function buildFallbackEnrichment(input: EnrichInput): EnrichOutput {
  const enrichedResults: EnrichedResult[] = input.toolResults.map((tr, i) => {
    const text =
      typeof tr.result === "string"
        ? tr.result
        : JSON.stringify(tr.result ?? "");
    return {
      toolResultId: `tool-${i}`,
      summary: text.slice(0, 200),
      entities: [],
      suggestedCluster: clusterLabelFromToolName(tr.name),
      crossReferences: [],
      images: extractImageUrls(text),
      links: extractLinks(text),
    };
  });

  return { enrichedResults, clusterUpdates: [] };
}

// ---------------------------------------------------------------------------
// System prompt for enrichment
// ---------------------------------------------------------------------------

const ENRICH_SYSTEM_PROMPT = `You are a research enrichment engine. Given a batch of tool results and conversation context, produce structured JSON that enriches each result for a reference panel.

For each tool result, produce:
- toolResultId: "tool-0", "tool-1", etc. matching the input order
- summary: 1-2 sentence summary of the key finding
- entities: named entities (people, places, organizations, concepts) found in the result
- suggestedCluster: a short topic label for grouping this result (reuse existing cluster topics when appropriate)
- crossReferences: array of {itemId, relationship} linking to existing pinned items or other tool results when relevant
- images: URLs of any images found in the result
- links: URLs of any non-image links found in the result

Also produce:
- clusterUpdates: suggest merging similar clusters or adding relationships between them
- conversationTitle: if the current title is empty or generic, suggest a concise title (otherwise omit)
- dynamicPresets: 0-2 suggested follow-up prompts based on the results (research/analysis only, never creative writing, art, or journalism)

Return ONLY valid JSON matching this schema:
{
  "enrichedResults": [...],
  "clusterUpdates": [...],
  "conversationTitle": "optional string",
  "dynamicPresets": [{ "label": "short label", "prompt": "full prompt", "icon": "lucide icon name", "color": "tailwind color" }]
}`;

// ---------------------------------------------------------------------------
// Route registration
// ---------------------------------------------------------------------------

export function registerEnrichRoutes(app: Express, config: GeepersConfig) {
  // -----------------------------------------------------------------------
  // POST /api/enrich — batch enrich tool results
  // -----------------------------------------------------------------------
  app.post("/api/enrich", async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const input = req.body as EnrichInput;

      if (!input.toolResults?.length) {
        res.status(400).json({ error: "Missing toolResults" });
        return;
      }

      const { baseUrl, headers } = resolveOllama(config);

      // Cap tool results at 2000 chars each, messages at 500 chars each
      const cappedResults = input.toolResults.map((tr, i) => {
        const resultText =
          typeof tr.result === "string"
            ? tr.result.slice(0, 2000)
            : JSON.stringify(tr.result ?? "").slice(0, 2000);
        return { index: i, name: tr.name, args: tr.args, result: resultText };
      });

      const cappedMessages = (input.conversationContext?.recentMessages || [])
        .slice(-10)
        .map(m => ({ role: m.role, content: m.content.slice(0, 500) }));

      const userPayload = JSON.stringify({
        toolResults: cappedResults,
        context: {
          title: input.conversationContext?.title || "",
          recentMessages: cappedMessages,
          existingClusters: input.conversationContext?.existingClusters || [],
          pinnedItems: input.conversationContext?.pinnedItems || [],
        },
      });

      const ollamaRes = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: ENRICH_MODEL,
          messages: [
            { role: "system", content: ENRICH_SYSTEM_PROMPT },
            { role: "user", content: userPayload },
          ],
          stream: false,
          format: "json",
          options: { temperature: 0.4, num_predict: 4096 },
        }),
        signal: AbortSignal.timeout(TIMEOUT),
      });

      if (!ollamaRes.ok) {
        const text = await ollamaRes.text().catch(() => "");
        console.log(
          `[enrich] LLM failed: ${ollamaRes.status} ${Date.now() - start}ms — falling back`
        );
        console.log(`[enrich] detail: ${text.slice(0, 200)}`);
        res.json(buildFallbackEnrichment(input));
        return;
      }

      const data = (await ollamaRes.json()) as {
        message?: { content?: string };
      };
      const raw = data.message?.content || "";
      const json = extractJson(raw);

      let parsed: EnrichOutput;
      try {
        parsed = JSON.parse(json);
      } catch {
        console.log(
          `[enrich] JSON parse failed: ${json.slice(0, 200)} — falling back`
        );
        res.json(buildFallbackEnrichment(input));
        return;
      }

      // Validate and sanitize the parsed output
      const enrichedResults: EnrichedResult[] = (
        parsed.enrichedResults || []
      ).map((r, i) => ({
        toolResultId: r.toolResultId || `tool-${i}`,
        summary: (r.summary || "").slice(0, 500),
        entities: Array.isArray(r.entities)
          ? r.entities.map(e => String(e).slice(0, 100))
          : [],
        suggestedCluster: (r.suggestedCluster || "").slice(0, 50),
        crossReferences: Array.isArray(r.crossReferences)
          ? r.crossReferences.map(cr => ({
              itemId: String(cr.itemId || ""),
              relationship: String(cr.relationship || "").slice(0, 100),
            }))
          : [],
        images: Array.isArray(r.images)
          ? r.images.filter((u): u is string => typeof u === "string")
          : [],
        links: Array.isArray(r.links)
          ? r.links.filter((u): u is string => typeof u === "string")
          : [],
      }));

      const clusterUpdates: ClusterUpdate[] = (parsed.clusterUpdates || []).map(
        cu => ({
          clusterId: String(cu.clusterId || ""),
          topic: String(cu.topic || "").slice(0, 50),
          ...(cu.mergeWith ? { mergeWith: String(cu.mergeWith) } : {}),
          ...(cu.relationship
            ? {
                relationship: {
                  targetClusterId: String(
                    cu.relationship.targetClusterId || ""
                  ),
                  label: String(cu.relationship.label || "").slice(0, 50),
                },
              }
            : {}),
        })
      );

      const output: EnrichOutput = {
        enrichedResults,
        clusterUpdates,
        ...(parsed.conversationTitle
          ? {
              conversationTitle: String(parsed.conversationTitle).slice(0, 100),
            }
          : {}),
        ...(Array.isArray(parsed.dynamicPresets) &&
        parsed.dynamicPresets.length > 0
          ? {
              dynamicPresets: parsed.dynamicPresets.slice(0, 4).map(p => ({
                label: String(p.label || "").slice(0, 40),
                prompt: String(p.prompt || "").slice(0, 300),
                icon: String(p.icon || "sparkles").slice(0, 30),
                color: String(p.color || "blue-500").slice(0, 20),
              })),
            }
          : {}),
      };

      console.log(
        `[enrich] ${enrichedResults.length} results enriched, ${clusterUpdates.length} cluster updates ${Date.now() - start}ms`
      );
      res.json(output);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Enrichment failed";
      console.log(
        `[enrich] error: ${msg} ${Date.now() - start}ms — falling back`
      );

      // Graceful degradation: never 5xx for LLM failures
      if (
        msg.includes("timeout") ||
        msg.includes("TimeoutError") ||
        msg.includes("fetch")
      ) {
        const input = req.body as EnrichInput;
        if (input.toolResults?.length) {
          res.json(buildFallbackEnrichment(input));
          return;
        }
      }

      // Only 5xx for truly unexpected errors (bad request body, etc.)
      res.status(500).json({ error: msg });
    }
  });
}
