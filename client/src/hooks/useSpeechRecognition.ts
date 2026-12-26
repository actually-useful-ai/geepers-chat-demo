// ============================================================
// useSpeechRecognition — client-side STT via Web Speech API.
// Wraps window.webkitSpeechRecognition / window.SpeechRecognition.
//
// Chromium/Safari only; Firefox reports supported=false. For those
// browsers (or when settings.sttProvider !== "browser") components
// should switch to useServerSTT, which hits POST /api/stt on the server.
// ============================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// Minimal types for the non-standard Web Speech API. Chromium exposes
// webkitSpeechRecognition; standards track name is SpeechRecognition.
type SpeechRecognitionResult = {
  0: { transcript: string };
  isFinal: boolean;
};

interface ISpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: ((e: Event) => void) | null;
  onend: ((e: Event) => void) | null;
  onerror: ((e: Event & { error?: string }) => void) | null;
  onresult:
    | ((
        e: Event & {
          results: ArrayLike<SpeechRecognitionResult>;
          resultIndex: number;
        }
      ) => void)
    | null;
}

type SpeechRecognitionCtor = new () => ISpeechRecognition;

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    webkitSpeechRecognition?: SpeechRecognitionCtor;
    SpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.webkitSpeechRecognition ?? w.SpeechRecognition ?? null;
}

export interface SpeechRecognitionState {
  supported: boolean;
  listening: boolean;
  transcript: string;
  interim: string;
  error: string | null;
  start: () => void;
  stop: () => void;
}

interface Options {
  lang?: string;
  continuous?: boolean;
  interimResults?: boolean;
}

export function useSpeechRecognition(
  opts: Options = {}
): SpeechRecognitionState {
  const Ctor = useMemo(getCtor, []);
  const supported = Boolean(Ctor);

  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<ISpeechRecognition | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  const start = useCallback(() => {
    if (!Ctor) return;
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    const rec = new Ctor();
    rec.lang = opts.lang || "en-US";
    rec.continuous = opts.continuous ?? false;
    rec.interimResults = opts.interimResults ?? true;
    rec.maxAlternatives = 1;
    rec.onstart = () => {
      setError(null);
      setListening(true);
      setTranscript("");
      setInterim("");
    };
    rec.onend = () => {
      setListening(false);
      setInterim("");
    };
    rec.onerror = e => {
      setError(e.error || "speech recognition error");
      setListening(false);
    };
    rec.onresult = e => {
      let finalText = "";
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interimText += r[0].transcript;
      }
      if (finalText) setTranscript(prev => prev + finalText);
      setInterim(interimText);
    };
    recognitionRef.current = rec;
    try {
      rec.start();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setListening(false);
    }
  }, [Ctor, opts.lang, opts.continuous, opts.interimResults]);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  return { supported, listening, transcript, interim, error, start, stop };
}
