// ============================================================
// Shared helpers for HTTP-based voice backends.
// Each backend keeps its own auth + field-name quirks; this file
// only absorbs the three patterns that were byte-identical across
// backends: Buffer→Blob wrapping, mime→extension mapping, and
// response error shaping.
// ============================================================

/**
 * Wrap a Node Buffer as a Blob for FormData uploads without
 * tripping TypeScript's ArrayBufferLike / SharedArrayBuffer split.
 */
export function audioBlob(audio: Buffer, mimeType: string): Blob {
  return new Blob([new Uint8Array(audio)], { type: mimeType });
}

/** Map a MediaRecorder mime type to a conventional file extension. */
export function audioExt(mime: string): string {
  if (mime.includes("webm")) return ".webm";
  if (mime.includes("ogg")) return ".ogg";
  if (mime.includes("wav")) return ".wav";
  if (mime.includes("mp4") || mime.includes("m4a")) return ".mp4";
  if (mime.includes("mpeg") || mime.includes("mp3")) return ".mp3";
  return ".webm";
}

/**
 * Throw a uniform Error if a fetch Response is non-2xx, including
 * a truncated body snippet for debugging. Consumes the body.
 */
export async function throwIfNotOk(
  res: Response,
  provider: string
): Promise<void> {
  if (res.ok) return;
  const body = await res.text().catch(() => "");
  throw new Error(`${provider} failed: ${res.status} ${body.slice(0, 200)}`);
}
