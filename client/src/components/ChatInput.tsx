// ============================================================
// File Purpose: Collect chat text, voice input, and web image attachments.
// Primary Components: Accessible composer, send/stop controls, mode toggle.
// Inputs/Outputs: User input in; validated chat submissions out.
// ============================================================

import { useState, useRef, useCallback, useEffect } from "react";
import {
  Send,
  Square,
  X,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Hexagon,
  HelpCircle,
  Mic,
  MicOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useChat } from "@/contexts/ChatContext";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useServerSTT } from "@/hooks/useServerSTT";
import { motion, AnimatePresence } from "framer-motion";
import type { ViewMode } from "@/lib/types";
import { Capacitor } from "@capacitor/core";

interface ChatInputProps {
  onSend?: (content: string, images?: string[]) => void;
}

export default function ChatInput({ onSend }: ChatInputProps = {}) {
  const { sendMessage, stopGeneration, state, dispatch, activeConversation } =
    useChat();
  const send = onSend || sendMessage;
  const [input, setInput] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { isGenerating, settings, capabilities } = state;
  const viewMode: ViewMode = activeConversation?.viewMode || "chat";
  const hasHexState = !!activeConversation?.hexState;
  const isNativeIos =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
  const canSend = isNativeIos || state.isConnected;

  // Voice input — pick the right STT hook based on provider setting.
  // Both hooks are always instantiated (React rules); the unused one
  // does no work. We only READ from the chosen one.
  const browserStt = useSpeechRecognition({ lang: settings.voiceLang });
  const serverStt = useServerSTT({
    provider:
      settings.sttProvider !== "browser" ? settings.sttProvider : undefined,
    language: settings.voiceLang,
  });
  const stt = settings.sttProvider === "browser" ? browserStt : serverStt;

  // Track where the latest voice segment began in the input so repeated
  // interim updates replace only that span (not the user's pre-mic typing).
  const voiceStartIndexRef = useRef<number | null>(null);

  // Merge interim + final transcript into the input as the user speaks.
  useEffect(() => {
    if (!stt.listening && !stt.transcript && !stt.interim) return;
    if (voiceStartIndexRef.current === null) return;
    const base = input.slice(0, voiceStartIndexRef.current);
    const next = base + (stt.transcript || "") + (stt.interim || "");
    if (next !== input) setInput(next);
    // Intentionally not depending on `input` — we drive input from stt events.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stt.listening, stt.transcript, stt.interim]);

  // When the mic session ends, commit the voice segment so the next
  // session appends instead of replacing.
  useEffect(() => {
    if (!stt.listening && voiceStartIndexRef.current !== null && !stt.interim) {
      voiceStartIndexRef.current = null;
    }
  }, [stt.listening, stt.interim]);

  const sttAvailable =
    stt.supported &&
    (settings.sttProvider === "browser" ||
      capabilities?.stt?.enabled !== false);

  // Surface STT errors as toasts — the tooltip-only error is invisible on mobile
  useEffect(() => {
    if (!stt.error) return;
    const err = stt.error;
    if (
      err === "not-allowed" ||
      err.includes("not-allowed") ||
      err.includes("denied")
    ) {
      toast.error(
        "Microphone permission denied. Allow mic access in browser settings."
      );
    } else if (err === "no-speech") {
      toast.info("No speech detected. Try again.");
    } else if (err === "audio-capture" || err.includes("NotFound")) {
      toast.error("No microphone found.");
    } else {
      toast.error(`Voice input: ${err}`);
    }
  }, [stt.error]);

  const handleMicToggle = useCallback(() => {
    if (!stt.supported) {
      toast.error(
        settings.sttProvider === "browser"
          ? "Voice input not supported in this browser. Try Chrome/Safari, or switch to a server provider in Settings."
          : "Voice recording not supported in this browser."
      );
      return;
    }
    if (stt.listening) {
      stt.stop();
      return;
    }
    voiceStartIndexRef.current = input.length;
    stt.start();
  }, [stt, input, settings.sttProvider]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
    }
  }, [input]);

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed && images.length === 0) return;
    if (isGenerating) return;

    send(trimmed, images.length > 0 ? images : undefined);
    setInput("");
    setImages([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.focus();
    }
  }, [input, images, isGenerating, send]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const processFiles = (files: FileList | File[]) => {
    if (isNativeIos) {
      toast.info("Image chat is not available in this version of Geepers.");
      return;
    }
    Array.from(files).forEach(file => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => {
        setImages(prev => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    processFiles(files);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => setDragOver(false);

  const removeImage = (index: number) => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <div
      className={`bg-gradient-to-t from-background via-background/95 to-transparent px-3 pb-3 pt-4 transition-colors ${
        dragOver ? "bg-primary/5 border-primary/30" : ""
      }`}
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      <div className="geepers-message-column">
        {/* Mode toggle — shows when conversation has hex state or is in grid mode */}
        {activeConversation && (hasHexState || viewMode === "grid") && (
          <div className="flex items-center justify-center gap-1 mb-2">
            <div className="flex bg-muted/80 rounded-full border border-border/60 p-0.5 gap-0.5 shadow-sm">
              <button
                type="button"
                onClick={() =>
                  dispatch({ type: "SET_VIEW_MODE", payload: "chat" })
                }
                aria-pressed={viewMode === "chat"}
                className={`flex min-h-10 items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  viewMode === "chat"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <MessageSquare className="w-3 h-3" />
                Chat
              </button>
              <button
                type="button"
                onClick={() =>
                  dispatch({ type: "SET_VIEW_MODE", payload: "grid" })
                }
                aria-pressed={viewMode === "grid"}
                className={`flex min-h-10 items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  viewMode === "grid"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Hexagon className="w-3 h-3" />
                Grid
              </button>
            </div>
          </div>
        )}

        {/* Generating indicator */}
        <AnimatePresence>
          {isGenerating && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="flex items-center gap-2 mb-2 text-xs text-muted-foreground"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Generating response...</span>
              <button
                type="button"
                onClick={stopGeneration}
                className="ml-auto min-h-11 rounded-lg px-2 font-semibold text-destructive hover:bg-destructive/10"
              >
                Stop
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Image previews */}
        <AnimatePresence>
          {images.length > 0 && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="flex flex-wrap gap-2 mb-2"
            >
              {images.map((img, i) => (
                <div key={i} className="relative group">
                  <img
                    src={
                      img.startsWith("data:")
                        ? img
                        : `data:image/png;base64,${img}`
                    }
                    alt="Upload preview"
                    className="w-16 h-16 rounded-lg object-cover border border-border"
                  />
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                    aria-label={`Remove image ${i + 1}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Drag overlay hint */}
        {dragOver && (
          <div className="flex items-center justify-center py-3 mb-2 border-2 border-dashed border-primary/30 rounded-xl bg-primary/5">
            <p className="text-sm text-primary/70 font-medium">
              Drop images here
            </p>
          </div>
        )}

        {/* Input area */}
        <div className="geepers-composer flex items-end gap-1.5 rounded-2xl border border-border/90 bg-card/95 p-2 backdrop-blur-xl">
          {/* Help button */}
          <div className="relative">
            <Button
              variant="ghost"
              size="sm"
              className="h-11 w-11 shrink-0 rounded-full text-muted-foreground/50 hover:text-muted-foreground hover:bg-muted"
              onClick={() => setShowHelp(!showHelp)}
              title="Keyboard shortcuts"
              aria-label="Help"
              aria-expanded={showHelp}
              aria-controls="composer-help"
            >
              <HelpCircle className="w-4 h-4" />
            </Button>
            {showHelp && (
              <div
                id="composer-help"
                className="absolute bottom-12 left-0 bg-popover border border-border rounded-lg px-3 py-2 text-xs text-popover-foreground shadow-lg whitespace-nowrap z-30"
              >
                <p>Enter to send</p>
                <p>Shift+Enter for new line</p>
                {!isNativeIos && <p>Drag & drop images</p>}
              </div>
            )}
          </div>

          {/* Native Foundation Models chat is text-only; do not accept files
              that would otherwise be silently discarded. */}
          {!isNativeIos && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="h-11 w-11 shrink-0 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
                onClick={() => fileInputRef.current?.click()}
                title="Attach an image"
                aria-label="Attach an image"
              >
                <ImageIcon className="w-5 h-5" />
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleImageUpload}
              />
            </>
          )}

          {/* Text input */}
          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                canSend
                  ? viewMode === "grid"
                    ? "Type a topic to brainstorm..."
                    : "Ask anything..."
                  : "Waiting for connection..."
              }
              disabled={!canSend && !isGenerating}
              rows={1}
              aria-label={
                viewMode === "grid" ? "Brainstorm topic" : "Message Geepers"
              }
              className="w-full resize-none overflow-hidden rounded-xl border-0 bg-transparent px-3 py-2.5 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-0 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ maxHeight: "200px" }}
            />
          </div>

          {/* Mic button — STT via settings.sttProvider */}
          {sttAvailable && !isGenerating && (
            <Button
              onClick={handleMicToggle}
              size="sm"
              variant={stt.listening ? "destructive" : "outline"}
              className="h-11 w-11 shrink-0 rounded-full p-0"
              title={
                stt.listening
                  ? "Stop listening"
                  : stt.error
                    ? `Voice error: ${stt.error}`
                    : "Dictate (Voice input)"
              }
              aria-label={stt.listening ? "Stop listening" : "Start dictation"}
            >
              {stt.listening ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </Button>
          )}

          {/* Send / Stop button */}
          {isGenerating ? (
            <Button
              onClick={stopGeneration}
              size="sm"
              variant="destructive"
              className="h-11 w-11 shrink-0 rounded-full p-0"
              title="Stop generating"
              aria-label="Stop generating"
            >
              <Square className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              onClick={handleSend}
              size="sm"
              disabled={(!input.trim() && images.length === 0) || !canSend}
              className="h-11 w-11 shrink-0 rounded-full p-0 bg-primary hover:bg-primary/90 disabled:opacity-40 shadow-sm"
              title="Send message (Enter)"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
