// ============================================================
// File Purpose: Provide the app-owned Geepers Cloud chat route.
// Primary Components: Request validation and fixed-provider gateway proxy.
// Inputs/Outputs: Public chat requests in; JSON or SSE completions out.
// ============================================================

import type { Express, Request, Response } from "express";
import type { GeepersConfig } from "./types.js";
import { sanitizeErrorDetail } from "./types.js";

type CloudRole = "system" | "user" | "assistant";

interface CloudMessage {
  role: CloudRole;
  content: string;
}

const DAILY_REQUEST_CAP = Math.max(
  1,
  Number(process.env.GEEPERS_CLOUD_DAILY_REQUESTS) || 400
);
let dailyUsage = { day: "", count: 0 };

function hasDailyCloudBudget(): boolean {
  const day = new Date().toISOString().slice(0, 10);
  if (dailyUsage.day !== day) dailyUsage = { day, count: 0 };
  return dailyUsage.count < DAILY_REQUEST_CAP;
}

// Counted only after the upstream accepts the request, so gateway outages and
// timeouts don't burn the user-facing daily quota with failed attempts.
function recordDailyCloudRequest(): void {
  const day = new Date().toISOString().slice(0, 10);
  if (dailyUsage.day !== day) dailyUsage = { day, count: 0 };
  dailyUsage.count += 1;
}

function validateMessages(value: unknown): CloudMessage[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 40) {
    return null;
  }

  let totalCharacters = 0;
  const messages: CloudMessage[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const candidate = item as Record<string, unknown>;
    if (
      !["system", "user", "assistant"].includes(String(candidate.role)) ||
      typeof candidate.content !== "string" ||
      candidate.content.length > 20_000
    ) {
      return null;
    }
    totalCharacters += candidate.content.length;
    if (totalCharacters > 80_000) return null;
    messages.push({
      role: candidate.role as CloudRole,
      content: candidate.content,
    });
  }
  return messages;
}

function boundedNumber(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
}

/** Register a fixed Geepers Cloud route without exposing gateway credentials. */
export function registerCloudProxy(app: Express, config: GeepersConfig): void {
  app.post("/api/cloud/chat", async (req: Request, res: Response) => {
    const gatewayUrl = config.api?.gatewayUrl?.replace(/\/$/, "");
    const gatewayKey = config.api?.gatewayKey;
    if (!gatewayUrl || !gatewayKey) {
      res.status(503).json({ error: "Geepers Cloud is not configured." });
      return;
    }

    const messages = validateMessages(req.body?.messages);
    if (!messages) {
      res.status(400).json({ error: "A valid chat history is required." });
      return;
    }
    if (!hasDailyCloudBudget()) {
      res.status(429).json({
        code: "daily_quota_exhausted",
        error: "Today's Geepers Cloud quota is used up. Try again tomorrow.",
      });
      return;
    }

    const stream = req.body?.stream !== false;
    const provider = process.env.GEEPERS_CLOUD_PROVIDER || "xai";
    const model = process.env.GEEPERS_CLOUD_MODEL;
    const controller = new AbortController();
    const abortState: {
      reason: "client" | "timeout" | "size" | null;
    } = { reason: null };
    const abortForClient = () => {
      abortState.reason = "client";
      controller.abort();
    };
    const abortOnResponseClose = () => {
      if (!res.writableEnded) abortForClient();
    };
    req.once("aborted", abortForClient);
    res.once("close", abortOnResponseClose);
    const timeout = setTimeout(() => {
      abortState.reason = "timeout";
      controller.abort();
    }, 60_000);

    try {
      const upstream = await fetch(`${gatewayUrl}/v1/llm/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": gatewayKey,
        },
        body: JSON.stringify({
          messages,
          provider,
          ...(model ? { model } : {}),
          temperature: boundedNumber(req.body?.temperature, 0.85, 0, 2),
          max_tokens: boundedNumber(req.body?.max_tokens, 2048, 128, 4096),
          stream,
        }),
        signal: controller.signal,
      });

      if (!upstream.ok) {
        const detail = await upstream.text().catch(() => "");
        res.status(upstream.status).json({
          error: "Geepers Cloud request failed.",
          details: sanitizeErrorDetail(detail),
        });
        return;
      }

      recordDailyCloudRequest();

      if (!stream) {
        const data = (await upstream.json()) as {
          content?: string;
          model?: string;
        };
        res.json({ content: data.content || "", model: data.model });
        return;
      }

      if (!upstream.body) {
        res.status(502).json({ error: "Geepers Cloud returned no response." });
        return;
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");

      const reader = upstream.body.getReader();
      let streamedBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          streamedBytes += value.byteLength;
          if (streamedBytes > 2_000_000) {
            abortState.reason = "size";
            controller.abort();
            throw new Error("Cloud response exceeded the stream limit.");
          }
          res.write(Buffer.from(value));
        }
      } finally {
        reader.releaseLock();
        res.end();
      }
    } catch (error) {
      if (abortState.reason === "client") return;
      if (res.headersSent) {
        const payload =
          abortState.reason === "timeout"
            ? {
                code: "stream_timeout",
                error:
                  "Geepers Cloud timed out before completing the response.",
              }
            : abortState.reason === "size"
              ? {
                  code: "stream_size_limit",
                  error: "Geepers Cloud exceeded the response size limit.",
                }
              : {
                  code: "stream_interrupted",
                  error: "Geepers Cloud ended before completing the response.",
                };
        res.write(`event: error\ndata: ${JSON.stringify(payload)}\n\n`);
        res.end();
        return;
      }
      if (abortState.reason === "timeout") {
        res.status(504).json({ error: "Geepers Cloud timed out." });
        return;
      }
      if (!res.headersSent) {
        res.status(502).json({
          error: "Geepers Cloud is unavailable.",
          details: sanitizeErrorDetail(
            error instanceof Error ? error.message : String(error)
          ),
        });
      }
    } finally {
      clearTimeout(timeout);
      req.removeListener("aborted", abortForClient);
      res.removeListener("close", abortOnResponseClose);
    }
  });
}
