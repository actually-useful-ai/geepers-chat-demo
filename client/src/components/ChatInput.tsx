// ============================================================
// ChatInput — Message input with mode selector, send, and attachments
// Modes: Chat (default), Research (DreamCascade), Search (DreamSwarm)
// ============================================================

import { useState, useRef, useCallback, useEffect } from "react";
import {
  Send,
  Square,
  X,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Telescope,
  Radar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChat } from "@/contexts/ChatContext";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import type { DispatchMode } from "@/lib/types";

const MAX_FILE_SIZE_MB = 10;
const MAX_FILE_SIZE = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_IMAGE_COUNT = 10;

const MODE_CONFIG = {
  chat: {
    label: "Chat",
    icon: MessageSquare,
    placeholder: "Ask anything...",
    placeholderOffline: "Waiting for connection to Ollama...",
  },
  research: {
    label: "Research",
    icon: Telescope,
    placeholder: "What do you want to research?",
    placeholderOffline: "Waiting for connection...",
  },
  search: {
    label: "Search",
    icon: Radar,
    placeholder: "What are you looking for?",
    placeholderOffline: "Waiting for connection...",
  },
} as const;

const SEARCH_SOURCES = [
  { id: "text", label: "Web" },
  { id: "news", label: "News" },
  { id: "academic", label: "Academic" },
  { id: "social", label: "Social" },
  { id: "technical", label: "Technical" },
];

export default function ChatInput() {
  const { sendMessage, stopGeneration, state, dispatch } = useChat();
  const [input, setInput] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { isGenerating, dispatchConfig } = state;
  const mode = dispatchConfig.mode;
  const modeInfo = MODE_CONFIG[mode];

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
    }
  }, [input]);

  // Focus textarea on mount
  useEffect(() => {
    if (state.isConnected && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [state.isConnected, state.activeConversationId]);

  const setMode = (m: DispatchMode) =>
    dispatch({ type: "SET_DISPATCH", payload: { mode: m } });
  const setAgentCount = (n: number) =>
    dispatch({ type: "SET_DISPATCH", payload: { agentCount: n } });
  const toggleSource = (id: string) => {
    const current = dispatchConfig.searchSources;
    const next = current.includes(id)
      ? current.filter(s => s !== id)
      : [...current, id];
    dispatch({ type: "SET_DISPATCH", payload: { searchSources: next } });
  };

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed && images.length === 0) return;
    if (isGenerating) return;

    sendMessage(trimmed, images.length > 0 ? images : undefined);
    setInput("");
    setImages([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.focus();
    }
  }, [input, images, isGenerating, sendMessage]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const processFiles = (files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter(file => {
      if (!file.type.startsWith("image/")) {
        toast.error(`"${file.name}" is not an image and was skipped.`);
        return false;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error(
          `"${file.name}" exceeds the ${MAX_FILE_SIZE_MB} MB size limit.`,
        );
        return false;
      }
      return true;
    });

    const remaining = MAX_IMAGE_COUNT - images.length;
    if (imageFiles.length > remaining) {
      toast.error(`Only ${MAX_IMAGE_COUNT} images can be attached at once.`);
    }

    imageFiles.slice(0, remaining).forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        setImages(prev => {
          if (prev.length >= MAX_IMAGE_COUNT) return prev;
          return [...prev, reader.result as string];
        });
      };
      reader.onerror = () => {
        toast.error(`Failed to read "${file.name}".`);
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
      className={`border-t border-border bg-background/80 backdrop-blur-sm px-3 py-2 transition-colors ${
        dragOver ? "bg-primary/5 border-primary/30" : ""
      }`}
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      <div className="max-w-3xl mx-auto">
        {/* Mode pills */}
        <div className="flex items-center gap-1 mb-2">
          {(Object.keys(MODE_CONFIG) as DispatchMode[]).map(m => {
            const cfg = MODE_CONFIG[m];
            const Icon = cfg.icon;
            const active = mode === m;
            return (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all ${
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                <Icon className="w-3 h-3" />
                {cfg.label}
              </button>
            );
          })}
        </div>

        {/* Mode-specific controls */}
        <AnimatePresence>
          {mode !== "chat" && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="flex flex-wrap items-center gap-3 mb-2 text-xs">
                {/* Agent count dots */}
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Agents:</span>
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button
                        key={n}
                        onClick={() => setAgentCount(n)}
                        className={`w-4 h-4 rounded-full border transition-all ${
                          n <= dispatchConfig.agentCount
                            ? "bg-primary border-primary"
                            : "border-border hover:border-primary/50"
                        }`}
                        aria-label={`${n} agents`}
                      />
                    ))}
                  </div>
                  <span className="text-muted-foreground tabular-nums w-3">
                    {dispatchConfig.agentCount}
                  </span>
                </div>

                {/* Research: depth selector */}
                {mode === "research" && (
                  <div className="flex items-center gap-1">
                    <span className="text-muted-foreground">Depth:</span>
                    {(["quick", "standard", "deep"] as const).map(d => (
                      <button
                        key={d}
                        onClick={() =>
                          dispatch({
                            type: "SET_DISPATCH",
                            payload: { researchDepth: d },
                          })
                        }
                        className={`px-2 py-0.5 rounded-full transition-all ${
                          dispatchConfig.researchDepth === d
                            ? "bg-primary/15 text-primary font-medium"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                )}

                {/* Search: source toggles */}
                {mode === "search" && (
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-muted-foreground">Sources:</span>
                    {SEARCH_SOURCES.map(s => {
                      const active =
                        dispatchConfig.searchSources.length === 0 ||
                        dispatchConfig.searchSources.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          onClick={() => toggleSource(s.id)}
                          className={`px-2 py-0.5 rounded-full transition-all ${
                            active
                              ? "bg-primary/15 text-primary font-medium"
                              : "text-muted-foreground/50 line-through"
                          }`}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Generating indicator */}
        <AnimatePresence>
          {isGenerating && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="flex items-center gap-2 mb-2 text-xs text-muted-foreground"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>
                {mode === "research"
                  ? `Researching with ${dispatchConfig.agentCount} agents...`
                  : mode === "search"
                    ? `Searching with ${dispatchConfig.agentCount} agents...`
                    : "Generating response..."}
              </span>
              <button
                onClick={stopGeneration}
                className="text-destructive hover:underline ml-auto"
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
                    onClick={() => removeImage(i)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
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
        <div className="flex items-end gap-2">
          {/* Attachment button */}
          <Button
            variant="ghost"
            size="sm"
            className="h-10 w-10 shrink-0 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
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

          {/* Text input */}
          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                state.isConnected
                  ? modeInfo.placeholder
                  : modeInfo.placeholderOffline
              }
              disabled={!state.isConnected && !isGenerating}
              rows={1}
              className="w-full resize-none rounded-xl border border-border bg-card px-3 py-2.5 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ maxHeight: "200px" }}
            />
          </div>

          {/* Send / Stop button */}
          {isGenerating ? (
            <Button
              onClick={stopGeneration}
              size="sm"
              variant="destructive"
              className="h-10 w-10 shrink-0 rounded-full p-0"
              title="Stop generating"
              aria-label="Stop generating"
            >
              <Square className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              onClick={handleSend}
              size="sm"
              disabled={
                (!input.trim() && images.length === 0) || !state.isConnected
              }
              className="h-10 w-10 shrink-0 rounded-full p-0 bg-primary hover:bg-primary/90 disabled:opacity-40"
              title="Send message (Enter)"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </Button>
          )}
        </div>

        {/* Helper text — desktop only */}
        <div className="hidden sm:flex items-center justify-center gap-3 mt-1.5">
          <p className="text-[11px] text-muted-foreground/40">
            Enter to send · Shift+Enter for new line · Drag & drop images
          </p>
        </div>
      </div>
    </div>
  );
}
