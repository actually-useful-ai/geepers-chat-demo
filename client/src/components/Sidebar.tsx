// ============================================================
// File Purpose: Navigate, rename, export, and delete conversations.
// Primary Components: History list, inference status, settings entry point.
// Inputs/Outputs: Conversation state in; navigation and file exports out.
// ============================================================

import { useState, useRef } from "react";
import {
  Plus,
  MessageSquare,
  Trash2,
  X,
  HelpCircle,
  ExternalLink,
  Download,
  Pencil,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useChat } from "@/contexts/ChatContext";
import ConnectionStatus from "@/components/ConnectionStatus";
import { cn } from "@/lib/utils";
import { formatToolResult } from "@/lib/tool-formatters";
import { inferenceSourceLabel } from "@/lib/types";

interface Props {
  onClose?: () => void;
}

export default function Sidebar({ onClose }: Props) {
  const {
    state,
    dispatch,
    createConversation,
    deleteConversation,
    activeConversation,
  } = useChat();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const editInputRef = useRef<HTMLInputElement>(null);

  const handleStartRename = (convId: string, currentTitle: string) => {
    setEditingId(convId);
    setEditTitle(currentTitle);
    setTimeout(() => editInputRef.current?.select(), 0);
  };

  const handleFinishRename = () => {
    if (editingId && editTitle.trim()) {
      dispatch({
        type: "UPDATE_CONVERSATION",
        payload: { id: editingId, updates: { title: editTitle.trim() } },
      });
    }
    setEditingId(null);
  };

  const handleNewChat = () => {
    createConversation();
    onClose?.();
  };

  const handleExport = () => {
    if (!activeConversation) return;

    const lines: string[] = [`# ${activeConversation.title}\n`];
    for (const msg of activeConversation.messages) {
      if (msg.role === "user") {
        lines.push(`### User\n\n${msg.content}\n`);
      } else if (msg.role === "assistant") {
        let block = `### Geepers\n\n${msg.content}\n`;
        if (msg.thinking) {
          block += `\n<details><summary>Thinking</summary>\n\n${msg.thinking}\n\n</details>\n`;
        }
        lines.push(block);
      } else if (msg.role === "tool" && msg.toolName && msg.content) {
        const { summary, details } = formatToolResult(
          msg.toolName,
          msg.content
        );
        const label =
          msg.toolName.replace(/_/g, " ").charAt(0).toUpperCase() +
          msg.toolName.replace(/_/g, " ").slice(1);
        let block = `> **${label}** — ${summary}`;
        if (details.length > 0) {
          block +=
            "\n> " + details.map(d => `${d.label}: ${d.value}`).join(" | ");
        }
        lines.push(block + "\n");
      } else if (msg.role === "system" && msg.content) {
        lines.push(
          `> **System**\n>\n> ${msg.content.split("\n").join("\n> ")}\n`
        );
      }
    }

    const markdown = lines.join("\n");
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `geepers-chat-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSelectConversation = (id: string) => {
    dispatch({ type: "SET_ACTIVE_CONVERSATION", payload: id });
    onClose?.();
  };

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const grouped = state.conversations.reduce<
    Record<string, typeof state.conversations>
  >((acc, conv) => {
    const label = formatDate(conv.updatedAt);
    if (!acc[label]) acc[label] = [];
    acc[label].push(conv);
    return acc;
  }, {});

  return (
    <aside
      className="geepers-panel h-full flex flex-col bg-sidebar text-sidebar-foreground"
      aria-label="Chat history"
    >
      {/* Header */}
      <div className="flex min-h-16 items-center justify-between px-3 py-2.5 border-b border-sidebar-border">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 to-rose-400 flex items-center justify-center overflow-hidden shadow-sm">
            <img
              src={`${import.meta.env.BASE_URL}images/ai-avatar.svg`}
              alt=""
              className="w-6 h-6"
            />
          </div>
          <h2 className="font-semibold text-base">Chats</h2>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleExport}
            disabled={
              !activeConversation || activeConversation.messages.length === 0
            }
            className="h-11 w-11 p-0 rounded-full hover:bg-sidebar-accent disabled:opacity-30"
            title="Export chat"
            aria-label="Export chat"
          >
            <Download className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleNewChat}
            className="h-11 w-11 p-0 rounded-full hover:bg-sidebar-accent"
            title="New chat"
            aria-label="New chat"
          >
            <Plus className="w-4 h-4" />
          </Button>
          {onClose && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="h-11 w-11 p-0 rounded-full hover:bg-sidebar-accent lg:hidden"
              aria-label="Close chat history"
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Conversation list */}
      <ScrollArea className="flex-1">
        <div className="p-2.5">
          {state.conversations.length === 0 ? (
            <div className="text-center py-8 px-4">
              <MessageSquare className="w-8 h-8 mx-auto text-muted-foreground/30 mb-2" />
              <p className="text-sm text-muted-foreground/60">
                No conversations yet
              </p>
              <p className="text-xs text-muted-foreground/40 mt-1">
                Start a new chat to begin
              </p>
            </div>
          ) : (
            Object.entries(grouped).map(([label, convs]) => (
              <div key={label} className="mb-3">
                <p className="text-xs font-medium text-muted-foreground/60 px-3 py-1 uppercase tracking-wider">
                  {label}
                </p>
                {convs.map(conv => (
                  <div
                    key={conv.id}
                    role="button"
                    tabIndex={0}
                    aria-current={
                      conv.id === state.activeConversationId
                        ? "page"
                        : undefined
                    }
                    className={cn(
                      "group flex min-h-14 items-center gap-2 px-3 py-2.5 rounded-2xl cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      conv.id === state.activeConversationId
                        ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm ring-1 ring-primary/10"
                        : "hover:bg-sidebar-accent/55"
                    )}
                    onClick={() => handleSelectConversation(conv.id)}
                    onKeyDown={event => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleSelectConversation(conv.id);
                      }
                    }}
                  >
                    <MessageSquare className="w-4 h-4 shrink-0 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      {editingId === conv.id ? (
                        <input
                          ref={editInputRef}
                          value={editTitle}
                          onChange={e => setEditTitle(e.target.value)}
                          onBlur={handleFinishRename}
                          onKeyDown={e => {
                            if (e.key === "Enter") handleFinishRename();
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="text-sm font-medium w-full bg-transparent border-b border-primary outline-none"
                          onClick={e => e.stopPropagation()}
                        />
                      ) : (
                        <p
                          className="text-sm font-medium truncate"
                          onDoubleClick={e => {
                            e.stopPropagation();
                            handleStartRename(conv.id, conv.title);
                          }}
                        >
                          {conv.title}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground/60 truncate">
                        {conv.messages.length} message
                        {conv.messages.length !== 1 ? "s" : ""}
                        {conv.model
                          ? ` · ${inferenceSourceLabel(conv.model)}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-9 w-9 p-0 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity hover:bg-accent"
                        onClick={e => {
                          e.stopPropagation();
                          handleStartRename(conv.id, conv.title);
                        }}
                        title="Rename chat"
                        aria-label="Rename chat"
                      >
                        <Pencil className="w-3 h-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-9 w-9 p-0 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity hover:bg-destructive/10 hover:text-destructive"
                        onClick={e => {
                          e.stopPropagation();
                          deleteConversation(conv.id);
                        }}
                        title="Delete chat"
                        aria-label="Delete chat"
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </ScrollArea>

      {/* Footer — connection, new chat, settings */}
      <div className="p-3 border-t border-sidebar-border space-y-2.5">
        <div className="rounded-2xl border border-sidebar-border bg-card/70 p-2.5 shadow-sm">
          <ConnectionStatus />
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="flex-1 justify-start gap-2 h-11 rounded-xl text-sm font-semibold"
            onClick={handleNewChat}
          >
            <Plus className="w-4 h-4" />
            New Chat
          </Button>
          <Button
            variant="outline"
            className="h-11 w-11 p-0 rounded-xl shrink-0"
            onClick={() => dispatch({ type: "TOGGLE_SETTINGS" })}
            title="Settings"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
          </Button>
        </div>

        <div className="flex items-center justify-center gap-3 pt-1">
          <a
            href="https://lukesteuber.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-[11px] text-muted-foreground/40 hover:text-muted-foreground/70 transition-colors"
          >
            <HelpCircle className="w-3 h-3" />
            <span>lukesteuber.com</span>
          </a>
          <span className="text-muted-foreground/20">·</span>
          <a
            href="https://dr.eamer.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-[11px] text-muted-foreground/40 hover:text-muted-foreground/70 transition-colors"
          >
            <span>dr.eamer.dev</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>
    </aside>
  );
}
