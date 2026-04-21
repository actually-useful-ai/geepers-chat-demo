// ============================================================
// Voice proxy — /api/voice/capabilities, /api/tts, /api/stt.
// Dispatches to pluggable backends via voice/registry.ts.
// ============================================================

import express, { type Express, type Request, type Response } from "express";
import type { GeepersConfig } from "./types.js";
import {
  getSttBackend,
  getTtsBackend,
  sttBackends,
  ttsBackends,
} from "./voice/registry.js";

const MAX_TTS_CHARS = 4000;

export function registerVoiceRoutes(app: Express, config: GeepersConfig): void {
  // Capabilities — what providers are actually usable right now.
  app.get("/api/voice/capabilities", (_req: Request, res: Response) => {
    const stts = sttBackends(config).map((b) => b.id);
    // "browser" is a client-only STT engine; advertise it so the UI
    // shows it as an option even when no server backends are enabled.
    const sttWithBrowser = Array.from(new Set<string>([...stts, "browser"]));
    const ttss = ttsBackends(config).map((b) => b.id);
    const ttsWithBrowser = Array.from(new Set<string>([...ttss, "browser"]));

    const defaultStt =
      config.voice?.stt?.provider ?? stts[0] ?? "browser";
    const defaultTts =
      config.voice?.tts?.provider ?? ttss[0] ?? "browser";

    res.json({
      stt: {
        enabled: sttWithBrowser.length > 0,
        providers: sttWithBrowser,
        defaultProvider: defaultStt,
      },
      tts: {
        enabled: ttsWithBrowser.length > 0,
        providers: ttsWithBrowser,
        defaultProvider: defaultTts,
        gatewayProvider: config.voice?.tts?.gatewayProvider,
        gatewayVoice: config.voice?.tts?.gatewayVoice,
      },
    });
  });

  // TTS — JSON body { text, voice?, provider? } → audio bytes.
  app.post("/api/tts", async (req: Request, res: Response) => {
    const body = req.body as {
      text?: unknown;
      voice?: unknown;
      provider?: unknown;
    };
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      res.status(400).json({ error: "text required" });
      return;
    }
    if (text.length > MAX_TTS_CHARS) {
      res
        .status(400)
        .json({ error: `text too long (${text.length} > ${MAX_TTS_CHARS})` });
      return;
    }
    const provider = typeof body.provider === "string" ? body.provider : undefined;
    const voice = typeof body.voice === "string" ? body.voice : undefined;
    const backend = getTtsBackend(config, provider);
    if (!backend) {
      res.status(503).json({
        error: `TTS provider '${provider ?? "default"}' not enabled`,
      });
      return;
    }
    try {
      const result = await backend.speak(text, voice);
      res.set("Content-Type", result.mimeType);
      res.set("Cache-Control", "no-store");
      res.set("X-Voice-Provider", backend.id);
      res.send(result.audio);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(502).json({ error: message });
    }
  });

  // STT — raw audio bytes in body (Content-Type: audio/*),
  // provider + language via query string.
  app.post(
    "/api/stt",
    express.raw({ type: "audio/*", limit: "4mb" }),
    async (req: Request, res: Response) => {
      const audio = req.body as Buffer;
      if (!Buffer.isBuffer(audio) || audio.length === 0) {
        res.status(400).json({
          error: "audio body required (Content-Type: audio/...)",
        });
        return;
      }
      const mimeType =
        (req.headers["content-type"] as string | undefined) || "audio/webm";
      const provider =
        typeof req.query.provider === "string" ? req.query.provider : undefined;
      const language =
        typeof req.query.language === "string" ? req.query.language : undefined;
      const backend = getSttBackend(config, provider);
      if (!backend) {
        res.status(503).json({
          error: `STT provider '${provider ?? "default"}' not enabled`,
        });
        return;
      }
      try {
        const result = await backend.transcribe(audio, mimeType, language);
        res.set("X-Voice-Provider", backend.id);
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        res.status(502).json({ error: message });
      }
    }
  );
}
