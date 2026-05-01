// ============================================================
// STT via local faster-whisper (Python subprocess).
// Enabled only when WHISPER_ENABLED=1 and faster-whisper is
// installed (pip install --user faster-whisper). Each call spawns
// python once; model download on first invocation (~75-300 MB
// depending on size). Good for privacy / offline, slower cold.
// Env: WHISPER_ENABLED, WHISPER_MODEL (default "tiny.en"),
// WHISPER_PYTHON (default "python3"), WHISPER_DEVICE (default "cpu"),
// WHISPER_COMPUTE (default "int8").
// ============================================================

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GeepersConfig } from "../types.js";
import type { SttBackend } from "./types.js";
import { audioExt } from "./http-helpers.js";

export function localSttBackend(_cfg: GeepersConfig): SttBackend {
  const python = process.env.WHISPER_PYTHON || "python3";
  const model = process.env.WHISPER_MODEL || "tiny.en";
  const device = process.env.WHISPER_DEVICE || "cpu";
  const compute = process.env.WHISPER_COMPUTE || "int8";

  return {
    id: "local",
    enabled: () => process.env.WHISPER_ENABLED === "1",
    async transcribe(audio, mimeType, language) {
      const dir = await mkdtemp(join(tmpdir(), "whisper-"));
      const inPath = join(dir, `in${audioExt(mimeType)}`);
      try {
        await writeFile(inPath, audio);
        const script = `
import json
from faster_whisper import WhisperModel
m = WhisperModel(${JSON.stringify(model)}, device=${JSON.stringify(device)}, compute_type=${JSON.stringify(compute)})
segments, info = m.transcribe(${JSON.stringify(inPath)}, language=${language ? JSON.stringify(language) : "None"}, beam_size=1)
text = "".join(s.text for s in segments).strip()
print(json.dumps({"text": text, "language": info.language}))
`;
        const { stdout, code, stderr } = await runCapture(python, [
          "-c",
          script,
        ]);
        if (code !== 0) {
          throw new Error(
            `whisper subprocess exit ${code}: ${stderr.toString("utf-8").slice(-400)}`
          );
        }
        const data = JSON.parse(stdout.toString("utf-8"));
        return { text: data.text ?? "", language: data.language };
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}

function runCapture(
  cmd: string,
  args: string[]
): Promise<{ stdout: Buffer; stderr: Buffer; code: number }> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    p.stdout.on("data", (c: Buffer) => out.push(c));
    p.stderr.on("data", (c: Buffer) => err.push(c));
    p.on("error", reject);
    p.on("close", code =>
      resolve({
        stdout: Buffer.concat(out),
        stderr: Buffer.concat(err),
        code: code ?? 0,
      })
    );
  });
}
