// ============================================================
// useServerSTT — records mic audio via MediaRecorder and POSTs the
// raw Blob to /api/stt on beast. Same surface as useSpeechRecognition
// so components swap based on settings.sttProvider === "browser".
//
// Notes:
// - MediaRecorder MIME varies by browser. Prefers "audio/webm;codecs=opus"
//   (Chromium); falls back to browser default.
// - `transcript` fills in one shot after the server returns — no interim.
//   `interim` stays empty (kept for surface parity with useSpeechRecognition).
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";

export interface ServerSTTState {
  supported: boolean;
  listening: boolean;
  transcript: string;
  interim: string;
  error: string | null;
  start: () => void;
  stop: () => void;
}

interface Options {
  provider?: string;
  language?: string;
}

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  for (const m of candidates) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

export function useServerSTT(opts: Options = {}): ServerSTTState {
  const supported =
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined";

  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const cleanup = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const start = useCallback(async () => {
    if (!supported || listening) return;
    setError(null);
    setTranscript("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickMime();
      const rec = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      recorderRef.current = rec;
      chunksRef.current = [];
      rec.ondataavailable = e => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(chunksRef.current, {
          type: rec.mimeType || "audio/webm",
        });
        cleanup();
        if (blob.size === 0) {
          setListening(false);
          return;
        }
        try {
          const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
          const qs = new URLSearchParams();
          if (opts.provider) qs.set("provider", opts.provider);
          if (opts.language) qs.set("language", opts.language);
          const url = `${base}/api/stt${qs.toString() ? `?${qs}` : ""}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": blob.type || "audio/webm" },
            body: blob,
          });
          if (!res.ok) {
            const body = await res.text().catch(() => "");
            throw new Error(`${res.status} ${body.slice(0, 200)}`);
          }
          const data = (await res.json()) as {
            text?: string;
            language?: string;
          };
          setTranscript(data.text ?? "");
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          setListening(false);
        }
      };
      rec.start();
      setListening(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setListening(false);
      cleanup();
    }
  }, [supported, listening, opts.provider, opts.language, cleanup]);

  const stop = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
  }, []);

  return {
    supported,
    listening,
    transcript,
    interim: "",
    error,
    start,
    stop,
  };
}
