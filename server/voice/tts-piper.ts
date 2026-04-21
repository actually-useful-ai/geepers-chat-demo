// ============================================================
// TTS via local Piper binary — offline, free, robotic-but-usable.
// Writes WAV to a temp file because piper's stdout is raw PCM
// and the browser needs framed audio.
// Env: PIPER_BIN (absolute path to piper), PIPER_MODEL (path to .onnx).
// Both required to enable.
// ============================================================

import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GeepersConfig } from "../types.js";
import type { TtsBackend } from "./types.js";

export function piperTtsBackend(_cfg: GeepersConfig): TtsBackend {
  const binary = process.env.PIPER_BIN || "";
  const model = process.env.PIPER_MODEL || "";
  return {
    id: "piper",
    enabled: () => Boolean(binary && model),
    async speak(text) {
      if (!binary || !model) throw new Error("PIPER_BIN or PIPER_MODEL not set");
      const dir = await mkdtemp(join(tmpdir(), "piper-"));
      const outPath = join(dir, "out.wav");
      try {
        await new Promise<void>((resolve, reject) => {
          const p = spawn(binary, ["--model", model, "--output_file", outPath]);
          p.on("error", reject);
          p.on("close", (code) =>
            code === 0
              ? resolve()
              : reject(new Error(`piper exited ${code}`))
          );
          p.stdin.write(text);
          p.stdin.end();
        });
        return { audio: await readFile(outPath), mimeType: "audio/wav" };
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}
