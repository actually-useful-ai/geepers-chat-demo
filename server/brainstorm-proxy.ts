// ============================================================
// Brainstorm Proxy — LLM tile generation for hex grid
// Routes: /api/brainstorm/expand, /api/brainstorm/convert
// ============================================================

import type { Express, Request, Response } from "express";
import type { GeepersConfig } from "./types.js";
import { resolveOllama, extractJson } from "./ollama-utils.js";

const TIMEOUT = 30_000;
const BRAINSTORM_MODEL = "gemini-3-flash-preview";

const EXPAND_SYSTEM_PROMPT = `You are a spatial brainstorming engine for a hex mind map.

Given a central idea, generate EXACTLY N distinct related concepts as hex neighbors (N is specified per-request, 1-6).
Each explores a different angle: operational, conceptual, risk, action, technical, or question.

RULES:
- title: 2-4 words MAXIMUM. Short, punchy, scannable. Never a full sentence.
- type: one of concept | action | technical | question | risk
- description: ONE sentence elaborating the idea (optional but preferred)
- Return ONLY valid JSON. No commentary, no markdown.

WEIGHTING:
- When BOARD CONTEXT is provided, tiles tagged (starred) or (pinned) are the user's priorities — let their framing dominate the angles you generate.
- Adjacent tiles show the local neighborhood; build on them, do not duplicate.
- POSITION CONTEXT blocks tell you what each new tile will sit next to — generate each tile to fit its own neighborhood.
- The N branches must be mutually distinct angles — each covers a different axis. Before finalizing, check that no two branches collapse into the same idea.

JSON schema:
{ "branches": [{ "title": "Short Label", "type": "concept", "description": "Brief elaboration." }] }`;

const MERGE_SYSTEM_PROMPT = `You are consolidating two related ideas on a hex mind-map into a single fused tile.

Given a source and a target tile, synthesize ONE new tile that captures the essential combined idea. Reclassify the type based on the merged concept, not by inheriting either input's type.

RULES:
- title: 2-4 words MAXIMUM. Short, punchy, scannable. The merged title should feel like a natural label for both source and target combined, not a literal "X + Y" concat.
- type: one of concept | action | technical | question | risk — pick the type that best fits the combined idea
- description: ONE sentence (under 30 words) explaining how the two ideas come together
- Return ONLY valid JSON. No commentary, no markdown.

JSON schema:
{ "title": "Merged Label", "type": "concept", "description": "One-sentence synthesis." }`;

const CONVERT_SYSTEM_PROMPT = `Extract the core topic and 6 key themes from this conversation.
Return a root concept (the central theme) and exactly 6 branches representing the main ideas discussed.

RULES:
- root title: 2-4 words capturing the central topic
- branch titles: 2-4 words each, short and scannable
- type: one of concept | action | technical | question | risk
- description: ONE sentence summary
- Return ONLY valid JSON. No commentary.

JSON schema:
{ "root": { "title": "Central Topic", "type": "root", "description": "..." }, "branches": [{ "title": "Key Theme", "type": "concept", "description": "..." }] }`;

export function registerBrainstormProxy(app: Express, config: GeepersConfig) {
  // -----------------------------------------------------------------------
  // POST /api/brainstorm/expand — generate 6 neighbors for a tile
  // -----------------------------------------------------------------------
  app.post("/api/brainstorm/expand", async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { parentText, parentType, boardContext, creativity, count } =
        req.body as {
          parentText: string;
          parentType?: string;
          boardContext?: string;
          creativity?: number;
          count?: number;
        };
      const n = Math.max(1, Math.min(6, count ?? 6));

      if (!parentText) {
        res.status(400).json({ error: "Missing parentText" });
        return;
      }

      const { baseUrl, headers } = resolveOllama(config);
      const temp = 0.7 + (creativity ?? 0.5) * 0.6;

      let systemPrompt = EXPAND_SYSTEM_PROMPT;
      if (boardContext) {
        systemPrompt += `\n\nBOARD CONTEXT (nearby and starred nodes):\n${boardContext}\n\nConsider these when generating branches — build on existing themes and find connections.`;
      }

      const userPrompt = `Central idea: "${parentText}"${parentType ? ` [${parentType}]` : ""}\n\nGenerate EXACTLY ${n} neighbor nodes.`;

      const ollamaRes = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: BRAINSTORM_MODEL,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          stream: false,
          format: "json",
          options: { temperature: temp, num_predict: 4096 },
        }),
        signal: AbortSignal.timeout(TIMEOUT),
      });

      if (!ollamaRes.ok) {
        const text = await ollamaRes.text().catch(() => "");
        console.log(
          `[brainstorm] expand failed: ${ollamaRes.status} ${Date.now() - start}ms`
        );
        res.status(ollamaRes.status).json({
          error: `LLM returned ${ollamaRes.status}`,
          details: text.slice(0, 200),
        });
        return;
      }

      const data = (await ollamaRes.json()) as {
        message?: { content?: string };
      };
      const raw = data.message?.content || "";
      const json = extractJson(raw);

      let parsed: {
        branches?: Array<{
          title: string;
          type?: string;
          description?: string;
        }>;
      };
      try {
        parsed = JSON.parse(json);
      } catch {
        console.log(`[brainstorm] JSON parse failed: ${json.slice(0, 200)}`);
        res.status(502).json({ error: "LLM returned invalid JSON" });
        return;
      }

      // Ensure exactly N branches, pad if needed
      const branches = (parsed.branches || []).slice(0, n);
      const validTypes = new Set([
        "concept",
        "action",
        "technical",
        "question",
        "risk",
      ]);
      const padded = branches.map(b => ({
        title: (b.title || "Untitled").slice(0, 40),
        type: validTypes.has(b.type || "") ? b.type! : "concept",
        description: b.description?.slice(0, 200) || "",
      }));

      // Pad to N if LLM returned fewer
      while (padded.length < n) {
        padded.push({
          title: "Explore further",
          type: "concept",
          description: "",
        });
      }

      console.log(
        `[brainstorm] expand "${parentText}" -> ${padded.length} branches ${Date.now() - start}ms`
      );
      res.json({ branches: padded });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Expansion failed";
      console.log(`[brainstorm] expand error: ${msg} ${Date.now() - start}ms`);
      if (msg.includes("timeout") || msg.includes("TimeoutError")) {
        res.status(504).json({ error: "LLM timed out" });
      } else {
        res.status(500).json({ error: msg });
      }
    }
  });

  // -----------------------------------------------------------------------
  // POST /api/brainstorm/merge — fuse two tiles into one synthesized tile
  // -----------------------------------------------------------------------
  app.post("/api/brainstorm/merge", async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { source, target, boardContext } = req.body as {
        source: { title: string; type?: string; description?: string };
        target: { title: string; type?: string; description?: string };
        boardContext?: string;
      };

      if (!source?.title || !target?.title) {
        res.status(400).json({ error: "Missing source or target" });
        return;
      }

      const { baseUrl, headers } = resolveOllama(config);

      let systemPrompt = MERGE_SYSTEM_PROMPT;
      if (boardContext) {
        systemPrompt += `\n\nBOARD CONTEXT:\n${boardContext}`;
      }

      const userPrompt =
        `SOURCE tile: "${source.title}"${source.type ? ` [${source.type}]` : ""}` +
        `${source.description ? `\nSource description: ${source.description}` : ""}\n\n` +
        `TARGET tile: "${target.title}"${target.type ? ` [${target.type}]` : ""}` +
        `${target.description ? `\nTarget description: ${target.description}` : ""}\n\n` +
        `Synthesize ONE merged tile.`;

      const ollamaRes = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: BRAINSTORM_MODEL,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          stream: false,
          format: "json",
          options: { temperature: 0.6, num_predict: 512 },
        }),
        signal: AbortSignal.timeout(TIMEOUT),
      });

      if (!ollamaRes.ok) {
        const text = await ollamaRes.text().catch(() => "");
        console.log(
          `[brainstorm] merge failed: ${ollamaRes.status} ${Date.now() - start}ms`
        );
        res.status(ollamaRes.status).json({
          error: `LLM returned ${ollamaRes.status}`,
          details: text.slice(0, 200),
        });
        return;
      }

      const data = (await ollamaRes.json()) as {
        message?: { content?: string };
      };
      const raw = data.message?.content || "";
      const json = extractJson(raw);

      let parsed: { title?: string; type?: string; description?: string };
      try {
        parsed = JSON.parse(json);
      } catch {
        console.log(
          `[brainstorm] merge JSON parse failed: ${json.slice(0, 200)}`
        );
        res.status(502).json({ error: "LLM returned invalid JSON" });
        return;
      }

      const validTypes = new Set([
        "concept",
        "action",
        "technical",
        "question",
        "risk",
      ]);
      const merged = {
        title: (parsed.title || `${target.title} + ${source.title}`).slice(
          0,
          40
        ),
        type: validTypes.has(parsed.type || "") ? parsed.type! : "concept",
        description: parsed.description?.slice(0, 200) || "",
      };

      console.log(
        `[brainstorm] merge "${source.title}" + "${target.title}" -> "${merged.title}" ${Date.now() - start}ms`
      );
      res.json(merged);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Merge failed";
      console.log(`[brainstorm] merge error: ${msg} ${Date.now() - start}ms`);
      if (msg.includes("timeout") || msg.includes("TimeoutError")) {
        res.status(504).json({ error: "LLM timed out" });
      } else {
        res.status(500).json({ error: msg });
      }
    }
  });

  // -----------------------------------------------------------------------
  // POST /api/brainstorm/convert — extract hex grid seed from chat history
  // -----------------------------------------------------------------------
  app.post("/api/brainstorm/convert", async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { messages } = req.body as {
        messages: Array<{ role: string; content: string }>;
      };

      if (!messages?.length) {
        res.status(400).json({ error: "No messages provided" });
        return;
      }

      const { baseUrl, headers } = resolveOllama(config);

      // Truncate to last 20 messages and 4000 chars each
      const trimmed = messages
        .filter(m => m.role === "user" || m.role === "assistant")
        .slice(-20)
        .map(m => `${m.role}: ${m.content.slice(0, 4000)}`)
        .join("\n\n");

      const ollamaRes = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: BRAINSTORM_MODEL,
          messages: [
            { role: "system", content: CONVERT_SYSTEM_PROMPT },
            { role: "user", content: `Conversation:\n${trimmed}` },
          ],
          stream: false,
          format: "json",
          options: { temperature: 0.7, num_predict: 4096 },
        }),
        signal: AbortSignal.timeout(TIMEOUT),
      });

      if (!ollamaRes.ok) {
        res
          .status(ollamaRes.status)
          .json({ error: `LLM returned ${ollamaRes.status}` });
        return;
      }

      const data = (await ollamaRes.json()) as {
        message?: { content?: string };
      };
      const raw = data.message?.content || "";
      const json = extractJson(raw);

      let parsed: {
        root?: { title: string; type?: string; description?: string };
        branches?: Array<{
          title: string;
          type?: string;
          description?: string;
        }>;
      };
      try {
        parsed = JSON.parse(json);
      } catch {
        res.status(502).json({ error: "LLM returned invalid JSON" });
        return;
      }

      const root = {
        title: parsed.root?.title || "Conversation",
        type: "root" as const,
        description: parsed.root?.description || "",
      };

      const branches = (parsed.branches || []).slice(0, 6).map(b => ({
        title: (b.title || "Theme").slice(0, 40),
        type: b.type || "concept",
        description: b.description?.slice(0, 200) || "",
      }));

      console.log(
        `[brainstorm] convert -> root="${root.title}" + ${branches.length} branches ${Date.now() - start}ms`
      );
      res.json({ root, branches });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Conversion failed";
      res.status(500).json({ error: msg });
    }
  });

  // -----------------------------------------------------------------------
  // POST /api/brainstorm/reflect — generate a brief observation about the conversation
  // -----------------------------------------------------------------------
  app.post("/api/brainstorm/reflect", async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const { context } = req.body as { context: string };

      if (!context) {
        res.status(400).json({ error: "No context provided" });
        return;
      }

      const { baseUrl, headers } = resolveOllama(config);

      const ollamaRes = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: BRAINSTORM_MODEL,
          messages: [
            {
              role: "system",
              content:
                "You are a thoughtful research companion. Given recent conversation context, generate ONE brief observation — a connection between ideas, a follow-up question worth exploring, or a pattern you notice. Keep it to 1-2 sentences. Be specific and insightful, not generic. Return only the observation text, no JSON.",
            },
            { role: "user", content: context },
          ],
          stream: false,
          options: { temperature: 0.9, num_predict: 150 },
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (!ollamaRes.ok) {
        res
          .status(ollamaRes.status)
          .json({ error: `LLM returned ${ollamaRes.status}` });
        return;
      }

      const data = (await ollamaRes.json()) as {
        message?: { content?: string };
      };
      const thought = (data.message?.content || "").trim();

      console.log(
        `[brainstorm] reflect -> "${thought.slice(0, 60)}..." ${Date.now() - start}ms`
      );
      res.json({ thought });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Reflection failed";
      res.status(500).json({ error: msg });
    }
  });
}
