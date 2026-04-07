// ============================================================
// Home — Main chat page layout
// Design: Warm Companion — clean, responsive chat layout
// Header spans full width; sidebar + chat + panels in content row below
// ============================================================

import { useRef, useEffect, useState, useMemo, useCallback } from "react";
import { ChevronDown, PanelLeft, PanelRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { AnimatePresence, motion } from "framer-motion";
import { useChat } from "@/contexts/ChatContext";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useIsMobile } from "@/hooks/useMobile";
import ChatMessage from "@/components/ChatMessage";
import ChatInput from "@/components/ChatInput";
import Sidebar from "@/components/Sidebar";
import SettingsPanel from "@/components/SettingsPanel";
import EmptyState from "@/components/EmptyState";
import { BottomSheet } from "@/components/ui/BottomSheet";
import BrainstormCanvas from "@/components/brainstorm/BrainstormCanvas";
import type { ViewMode, BrainstormNode } from "@/lib/types";
import { nodeKey } from "@/lib/hexGrid";
import { useBrainstormGeneration } from "@/hooks/useBrainstormGeneration";
import ReferencePanel, {
  type ReferenceItem,
} from "@/components/ReferencePanel";
import { extractUrls } from "@/components/RichEmbed";
import {
  HIDDEN_UTILITY_TOOLS,
  getToolMeta,
  toolColorClasses,
} from "@/lib/tool-meta";
import { clusterItems } from "@/lib/topic-clustering";
import type { TopicCluster } from "@/lib/topic-clustering";

export default function Home() {
  const {
    state,
    dispatch,
    activeConversation,
    createConversation,
    sendMessage,
  } = useChat();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [panelHint, setPanelHint] = useState(() => {
    if (typeof window === "undefined") return false;
    return !localStorage.getItem("geepers-panels-seen");
  });

  // Peek animation: briefly show a card from the right edge when new items arrive
  const [peekItem, setPeekItem] = useState<ReferenceItem | null>(null);
  const prevRefCountRef = useRef(0);

  // Pull-to-refresh
  const touchStartY = useRef(0);
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  }, []);
  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    const container = chatContainerRef.current;
    if (!container || container.scrollTop > 0) return;
    const deltaY = e.changedTouches[0].clientY - touchStartY.current;
    if (deltaY > 120) {
      window.location.reload();
    }
  }, []);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeConversation?.messages]);

  // Track scroll position for "scroll to bottom" button
  useEffect(() => {
    const container = chatContainerRef.current;
    if (!container) return;
    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container;
      setShowScrollDown(scrollHeight - scrollTop - clientHeight > 200);
    };
    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, [activeConversation?.id]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onNewChat: createConversation,
    onToggleSidebar: () => dispatch({ type: "TOGGLE_SIDEBAR" }),
    onToggleSettings: () => dispatch({ type: "TOGGLE_SETTINGS" }),
    onFocusInput: () => {
      const textarea = document.querySelector("textarea");
      textarea?.focus();
    },
  });

  const messages = activeConversation?.messages || [];
  const hasMessages = messages.length > 0;
  const viewMode: ViewMode = activeConversation?.viewMode || "chat";
  const hexNodes = activeConversation?.hexState?.nodes || {};
  const hasContent = hasMessages || Object.keys(hexNodes).length > 0;

  // Brainstorm state
  const [selectedTileKey, setSelectedTileKey] = useState<string | null>(null);
  const [pendingExpandKey, setPendingExpandKey] = useState<string | null>(null);
  const [expandingTileKey, setExpandingTileKey] = useState<string | null>(null);
  const { expandTile, convertChat, reflect } = useBrainstormGeneration();

  // Ref to always have latest hex nodes (avoids stale closures)
  const hexNodesRef = useRef(hexNodes);
  useEffect(() => {
    hexNodesRef.current = hexNodes;
  }, [hexNodes]);

  // Effect-driven expansion — fires when pendingExpandKey is set
  useEffect(() => {
    if (!pendingExpandKey) return;
    const nodes = hexNodesRef.current;
    const node = nodes[pendingExpandKey];
    if (!node) {
      setPendingExpandKey(null);
      return;
    }

    // Check if already has children
    const hasChildren = Object.values(nodes).some(
      n => n.parentId === pendingExpandKey
    );
    if (hasChildren) {
      setPendingExpandKey(null);
      return;
    }

    setExpandingTileKey(pendingExpandKey);
    setPendingExpandKey(null);

    expandTile(node, nodes).then(newNodes => {
      setExpandingTileKey(null);
      if (newNodes && Object.keys(newNodes).length > 0) {
        dispatch({
          type: "SET_HEX_NODES",
          payload: { ...hexNodesRef.current, ...newNodes },
        });
      }
    });
  }, [pendingExpandKey, expandTile, dispatch]);

  const handleTileTap = useCallback(
    (node: BrainstormNode) => {
      const key = nodeKey(node.q, node.r);
      setSelectedTileKey(prev => (prev === key ? null : key));
      // Mark as interacted
      const updated = { ...hexNodes, [key]: { ...node, wasInteracted: true } };
      dispatch({ type: "SET_HEX_NODES", payload: updated });
      // Queue expansion (effect handles it after state settles)
      if (!expandingTileKey) {
        setPendingExpandKey(key);
      }
    },
    [hexNodes, dispatch, expandingTileKey]
  );

  const handleToggleTilePin = useCallback(
    (node: BrainstormNode) => {
      const key = nodeKey(node.q, node.r);
      const updated = { ...hexNodes, [key]: { ...node, pinned: !node.pinned } };
      dispatch({ type: "SET_HEX_NODES", payload: updated });
    },
    [hexNodes, dispatch]
  );

  const handleToggleTileStar = useCallback(
    (node: BrainstormNode) => {
      const key = nodeKey(node.q, node.r);
      const updated = {
        ...hexNodes,
        [key]: { ...node, isKeyTheme: !node.isKeyTheme },
      };
      dispatch({ type: "SET_HEX_NODES", payload: updated });
    },
    [hexNodes, dispatch]
  );

  // Create a root tile from a prompt string and queue auto-expansion
  const createRootTile = useCallback(
    (prompt: string, atQ = 0, atR = 0, clusterId = "main") => {
      const key = nodeKey(atQ, atR);
      const root: BrainstormNode = {
        q: atQ,
        r: atR,
        text: prompt.length > 30 ? prompt.slice(0, 30) + "..." : prompt,
        description: prompt,
        type: "root",
        depth: 0,
        parentId: null,
        pinned: false,
        isKeyTheme: true,
        isClusterRoot: true,
        clusterId,
      };
      dispatch({
        type: "SET_HEX_NODES",
        payload: { ...hexNodes, [key]: root },
      });
      // Queue expansion — effect will pick it up after state updates
      setPendingExpandKey(key);
    },
    [dispatch, hexNodes]
  );

  const handleModeSelect = useCallback(
    (mode: ViewMode, prompt?: string) => {
      // Create conversation if none exists
      if (!activeConversation) {
        createConversation();
      }
      // Defer so the new conversation exists in state before we set mode
      setTimeout(() => {
        dispatch({ type: "SET_VIEW_MODE", payload: mode });
        if (prompt && mode === "grid") {
          createRootTile(prompt);
        } else if (prompt && mode === "chat") {
          sendMessage(prompt);
        }
        // No prompt: just enter the mode — grid shows empty canvas with input,
        // chat shows empty chat with input
      }, 0);
    },
    [
      dispatch,
      sendMessage,
      activeConversation,
      createConversation,
      createRootTile,
    ]
  );

  // Pin/dismiss state for magic panel items (resets per conversation)
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  // Reset pin/dismiss when conversation changes
  useEffect(() => {
    setPinnedIds(new Set());
    setDismissedIds(new Set());
  }, [activeConversation?.id]);

  const togglePin = useCallback((id: string) => {
    setPinnedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const dismissItem = useCallback((id: string) => {
    setDismissedIds(prev => new Set(prev).add(id));
    setPinnedIds(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  // Derive reference items from conversation messages
  const referenceItems: ReferenceItem[] = useMemo(() => {
    const items: ReferenceItem[] = [];

    for (const msg of messages) {
      // Thinking blocks from assistant messages → always show in Magic Panel
      if (msg.role === "assistant" && msg.thinking) {
        items.push({
          id: `thinking-${msg.id}`,
          type: "thinking",
          title: "Thinking",
          content: msg.thinking,
          timestamp: msg.timestamp,
        });
      }

      // Tool result messages (skip utility tools) — we skip tool_call entries
      // to avoid duplicates; the tool_result has the actual data
      if (msg.role === "tool" && msg.toolName) {
        if (HIDDEN_UTILITY_TOOLS.has(msg.toolName)) continue;
        const toolLabel = msg.toolName
          .replace(/_/g, " ")
          .replace(/^(get|search|fetch)\s/, "");
        const status =
          msg.toolResults?.[0]?.status === "error" ? "error" : "success";
        items.push({
          id: `toolresult-${msg.id}`,
          type: "tool_result",
          title: toolLabel.charAt(0).toUpperCase() + toolLabel.slice(1),
          content: msg.content || "",
          timestamp: msg.timestamp,
          metadata: {
            toolName: msg.toolName,
            status: status as "success" | "error",
          },
        });
      }

      // URLs from assistant messages (only when not streaming)
      if (msg.role === "assistant" && !msg.isStreaming && msg.content) {
        const urls = extractUrls(msg.content);
        for (const url of urls.slice(0, 5)) {
          if (/\.(jpg|jpeg|png|gif|webp|svg)(\?.*)?$/i.test(url)) {
            items.push({
              id: `image-${msg.id}-${url}`,
              type: "image",
              title: "Image",
              content: url,
              timestamp: msg.timestamp,
              metadata: { imageUrl: url, url },
            });
          } else if (
            url.includes("maps.google") ||
            url.includes("openstreetmap")
          ) {
            items.push({
              id: `map-${msg.id}-${url}`,
              type: "map",
              title: "Map",
              content: url,
              timestamp: msg.timestamp,
              metadata: { url },
            });
          } else {
            let domain = url;
            try {
              domain = new URL(url).hostname;
            } catch {
              /* keep url */
            }
            items.push({
              id: `link-${msg.id}-${url}`,
              type: "link",
              title: domain,
              content: url,
              timestamp: msg.timestamp,
              metadata: { url },
            });
          }
        }
      }
    }

    // Filter dismissed, sort pinned to top
    return items
      .filter(item => !dismissedIds.has(item.id))
      .sort((a, b) => {
        const aPinned = pinnedIds.has(a.id) ? 0 : 1;
        const bPinned = pinnedIds.has(b.id) ? 0 : 1;
        return aPinned - bPinned;
      });
  }, [messages, dismissedIds, pinnedIds, state.settings.enableThinking]);

  // Wrap sendMessage to inject pinned context into system prompt
  const sendMessageWithPins = useCallback(
    (content: string, images?: string[]) => {
      const parts: string[] = [];
      // Pinned reference items
      if (pinnedIds.size > 0) {
        const pinnedItems = referenceItems.filter(item =>
          pinnedIds.has(item.id)
        );
        pinnedItems.forEach(item => {
          parts.push(`[${item.title}]: ${item.content.slice(0, 500)}`);
        });
      }
      // Pinned plan items
      const plans = activeConversation?.plans || [];
      plans
        .filter(p => p.pinned && !p.completed)
        .forEach(p => {
          parts.push(`[Plan]: ${p.text}`);
        });
      const pinnedContext = parts.length > 0 ? parts.join("\n") : undefined;
      sendMessage(content, images, pinnedContext);
    },
    [sendMessage, pinnedIds, referenceItems, activeConversation?.plans]
  );

  // Handle input from ChatInput — routes to grid tile creation or chat
  const handleGridInput = useCallback(
    (content: string, images?: string[]) => {
      if (viewMode === "grid") {
        const hasNodes = Object.keys(hexNodes).length > 0;
        if (!hasNodes) {
          createRootTile(content);
        } else {
          // New cluster root offset from existing nodes
          const maxR = Math.max(
            ...Object.keys(hexNodes).map(k => {
              const [, r] = k.split(",").map(Number);
              return r;
            })
          );
          createRootTile(content, 0, maxR + 4, `cluster-${Date.now()}`);
        }
      } else {
        sendMessageWithPins(content, images);
      }
    },
    [viewMode, hexNodes, dispatch, sendMessageWithPins, createRootTile]
  );

  // Auto-open reference panel once per conversation (first tool result), auto-close when empty
  const hasAutoOpened = useRef(false);
  useEffect(() => {
    hasAutoOpened.current = false;
  }, [activeConversation?.id]);
  useEffect(() => {
    const hasToolItems = referenceItems.some(
      item => item.type === "tool_call" || item.type === "tool_result"
    );
    if (
      !isMobile &&
      hasToolItems &&
      !state.referencePanelOpen &&
      !hasAutoOpened.current
    ) {
      hasAutoOpened.current = true;
      dispatch({ type: "SET_REFERENCE_PANEL", payload: true });
    } else if (referenceItems.length === 0 && state.referencePanelOpen) {
      dispatch({ type: "SET_REFERENCE_PANEL", payload: false });
    }
  }, [referenceItems, isMobile, state.referencePanelOpen, dispatch]);

  // Mobile peek: when new reference items arrive while panel is closed, show a brief peek card
  useEffect(() => {
    if (
      isMobile &&
      !state.referencePanelOpen &&
      referenceItems.length > prevRefCountRef.current &&
      referenceItems.length > 0
    ) {
      const latest = referenceItems[referenceItems.length - 1];
      setPeekItem(latest);
      const timer = setTimeout(() => setPeekItem(null), 2000);
      prevRefCountRef.current = referenceItems.length;
      return () => clearTimeout(timer);
    }
    prevRefCountRef.current = referenceItems.length;
  }, [
    referenceItems.length,
    isMobile,
    state.referencePanelOpen,
    referenceItems,
  ]);

  // Auto-generate hex grid from chat conversation (background)
  const lastConvertedMsgCount = useRef(0);
  useEffect(() => {
    if (viewMode !== "chat" || !activeConversation) return;
    const msgCount = messages.filter(m => m.role === "assistant").length;
    // Convert after 2+ assistant messages, then re-convert every 4 more
    if (
      msgCount >= 2 &&
      msgCount - lastConvertedMsgCount.current >=
        (lastConvertedMsgCount.current === 0 ? 2 : 4)
    ) {
      lastConvertedMsgCount.current = msgCount;
      const chatMsgs = messages
        .filter(m => m.role === "user" || m.role === "assistant")
        .map(m => ({ role: m.role, content: m.content }));
      convertChat(chatMsgs).then(nodes => {
        if (nodes) {
          dispatch({ type: "UPDATE_HEX_STATE", payload: { nodes } });
        }
      });
    }
  }, [messages, viewMode, activeConversation, convertChat, dispatch]);

  // Reset convert counter on conversation change
  useEffect(() => {
    lastConvertedMsgCount.current = 0;
  }, [activeConversation?.id]);

  // Reflect: add occasional observations to magic panel (max 1 per conversation)
  const toolResultCount = useRef(0);
  const isReflecting = useRef(false);
  const [reflectItems, setReflectItems] = useState<ReferenceItem[]>([]);
  useEffect(() => {
    if (isReflecting.current) return; // prevent concurrent calls
    const currentToolResults = messages.filter(m => m.role === "tool").length;
    // Only fire once: after 4+ tool results, and only if we haven't reflected yet
    if (
      currentToolResults >= 4 &&
      toolResultCount.current < 4 &&
      reflectItems.length === 0
    ) {
      toolResultCount.current = currentToolResults;
      isReflecting.current = true;
      const recentMsgs = messages
        .slice(-10)
        .filter(m => m.role === "user" || m.role === "assistant")
        .map(m => `${m.role}: ${m.content.slice(0, 400)}`)
        .join("\n");
      reflect(recentMsgs).then(thought => {
        isReflecting.current = false;
        if (thought && thought.length > 20) {
          setReflectItems([
            {
              id: `reflect-${Date.now()}`,
              type: "link" as const, // renders as a simple card, not "Thinking..."
              title: "Observation",
              content: thought,
              timestamp: Date.now(),
              metadata: { toolName: "reflect" },
            },
          ]);
        }
      });
    }
  }, [messages, reflect, reflectItems.length]);

  // Reset reflect on conversation change
  useEffect(() => {
    toolResultCount.current = 0;
    isReflecting.current = false;
    setReflectItems([]);
  }, [activeConversation?.id]);

  // Merge reflect items into referenceItems
  const allReferenceItems = useMemo(
    () => [...referenceItems, ...reflectItems],
    [referenceItems, reflectItems]
  );

  // Compute topic clusters from reference items
  const clusters = useMemo(
    () =>
      clusterItems(
        allReferenceItems,
        activeConversation?.clusterOverrides || {},
        pinnedIds
      ),
    [allReferenceItems, activeConversation?.clusterOverrides, pinnedIds]
  );

  return (
    <div
      className="flex flex-col overflow-hidden bg-background"
      style={{ height: "100dvh" }}
    >
      {/* Top Bar — full width, always spans above all panels */}
      <header className="flex items-center justify-between px-2 py-2 border-b border-border bg-background shrink-0 z-20">
        {/* Left: Sidebar panel toggle */}
        <Button
          variant="ghost"
          size="sm"
          className={`h-9 w-9 p-0 rounded-full ${state.sidebarOpen ? "bg-accent" : ""}`}
          onClick={() => dispatch({ type: "TOGGLE_SIDEBAR" })}
          title="Chat history"
          aria-label="Chat history"
        >
          <PanelLeft className="w-5 h-5" />
        </Button>

        {/* Center: Logo */}
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-400 to-rose-400 flex items-center justify-center shadow-sm shrink-0 overflow-hidden">
            <img
              src={`${import.meta.env.BASE_URL}images/ai-avatar.svg`}
              alt="Geepers"
              className="w-5 h-5"
            />
          </div>
          <span className="text-sm font-semibold text-foreground">Geepers</span>
        </div>

        {/* Right: Magic panel toggle */}
        <Button
          variant="ghost"
          size="sm"
          className={`h-9 w-9 p-0 rounded-full relative ${state.referencePanelOpen ? "bg-accent" : ""}`}
          onClick={() => {
            dispatch({ type: "TOGGLE_REFERENCE_PANEL" });
            if (panelHint) {
              setPanelHint(false);
              localStorage.setItem("geepers-panels-seen", "1");
            }
          }}
          title="Magic Panel"
          aria-label="Magic Panel"
        >
          <PanelRight className="w-5 h-5" />
          {panelHint && isMobile && (
            <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
          )}
        </Button>
      </header>

      {/* Content row — sidebar, chat, panels all below header */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Sidebar */}
        <AnimatePresence>
          {state.sidebarOpen && !isMobile && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 288, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="hidden lg:flex shrink-0 border-r border-border overflow-hidden"
            >
              <div className="w-72 h-full">
                <Sidebar
                  onClose={() =>
                    dispatch({ type: "SET_SIDEBAR", payload: false })
                  }
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile Sidebar Sheet */}
        {isMobile && (
          <Sheet
            open={state.sidebarOpen}
            onOpenChange={open =>
              dispatch({ type: "SET_SIDEBAR", payload: open })
            }
          >
            <SheetContent side="left" className="p-0 w-80">
              <SheetTitle className="sr-only">Chat History</SheetTitle>
              <SheetDescription className="sr-only">
                Your conversation history
              </SheetDescription>
              <Sidebar
                onClose={() =>
                  dispatch({ type: "SET_SIDEBAR", payload: false })
                }
              />
            </SheetContent>
          </Sheet>
        )}

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 flex min-h-0">
            {/* Content area — chat messages, hex grid, or empty state */}
            <div className="flex-1 flex flex-col min-w-0 relative">
              {!hasContent && viewMode === "chat" ? (
                <EmptyState onModeSelect={handleModeSelect} />
              ) : viewMode === "grid" ? (
                <>
                  <BrainstormCanvas
                    nodes={hexNodes}
                    selectedKey={selectedTileKey}
                    expandingKey={expandingTileKey}
                    onTileTap={handleTileTap}
                    onTogglePin={handleToggleTilePin}
                    onToggleStar={handleToggleTileStar}
                  />
                  {/* Input at bottom of grid */}
                  <ChatInput onSend={handleGridInput} />
                </>
              ) : (
                <>
                  <div
                    ref={chatContainerRef}
                    className="flex-1 overflow-y-auto chat-scroll"
                    onTouchStart={handleTouchStart}
                    onTouchEnd={handleTouchEnd}
                  >
                    <div className="py-4">
                      {messages.map((msg, i) => (
                        <div key={msg.id} className="group">
                          <ChatMessage
                            message={msg}
                            isLast={i === messages.length - 1}
                            onSuggestionClick={sendMessageWithPins}
                            panelOpen={state.referencePanelOpen}
                            onOpenPanel={() =>
                              dispatch({
                                type: "SET_REFERENCE_PANEL",
                                payload: true,
                              })
                            }
                          />
                        </div>
                      ))}
                      <div ref={messagesEndRef} />
                    </div>
                  </div>
                </>
              )}

              {/* Scroll to bottom button — chat mode only */}
              {viewMode === "chat" && (
                <AnimatePresence>
                  {showScrollDown && hasMessages && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute bottom-28 left-1/2 -translate-x-1/2 z-10"
                    >
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={scrollToBottom}
                        className="rounded-full shadow-md bg-card h-8 px-3 gap-1"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span className="text-xs">Scroll down</span>
                      </Button>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}

              {/* Error banner */}
              {state.error && (
                <div className="px-4 py-2 bg-destructive/10 border-t border-destructive/20">
                  <p className="text-sm text-destructive text-center max-w-3xl mx-auto">
                    {state.error}
                  </p>
                </div>
              )}

              {/* Chat input — chat mode only (grid mode has its own) */}
              {viewMode === "chat" && activeConversation && (
                <ChatInput onSend={sendMessageWithPins} />
              )}
            </div>

            {/* Magic Panel — Desktop */}
            <AnimatePresence>
              {state.referencePanelOpen && !isMobile && (
                <motion.div
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 320, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="shrink-0 overflow-hidden border-l border-border"
                >
                  <div className="w-80 h-full">
                    <ReferencePanel
                      items={allReferenceItems}
                      pinnedIds={pinnedIds}
                      onPin={togglePin}
                      onDismiss={dismissItem}
                      onClose={() =>
                        dispatch({
                          type: "SET_REFERENCE_PANEL",
                          payload: false,
                        })
                      }
                      plans={activeConversation?.plans || []}
                      onAddPlan={text =>
                        dispatch({ type: "ADD_PLAN", payload: { text } })
                      }
                      onUpdatePlan={(planId, updates) =>
                        dispatch({
                          type: "UPDATE_PLAN",
                          payload: { planId, updates },
                        })
                      }
                      onDeletePlan={planId =>
                        dispatch({ type: "DELETE_PLAN", payload: planId })
                      }
                      onTogglePlanPin={planId =>
                        dispatch({ type: "TOGGLE_PLAN_PIN", payload: planId })
                      }
                      clusters={clusters}
                      onToggleClusterCollapse={(clusterId, collapsed) =>
                        dispatch({
                          type: "SET_CLUSTER_COLLAPSED",
                          payload: { clusterId, collapsed },
                        })
                      }
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Magic Panel — Mobile Bottom Sheet */}
            {isMobile && (
              <BottomSheet
                open={state.referencePanelOpen}
                onOpenChange={open =>
                  dispatch({ type: "SET_REFERENCE_PANEL", payload: open })
                }
              >
                <ReferencePanel
                  items={referenceItems}
                  pinnedIds={pinnedIds}
                  onPin={togglePin}
                  onDismiss={dismissItem}
                  onClose={() =>
                    dispatch({ type: "SET_REFERENCE_PANEL", payload: false })
                  }
                  plans={activeConversation?.plans || []}
                  onAddPlan={text =>
                    dispatch({ type: "ADD_PLAN", payload: { text } })
                  }
                  onUpdatePlan={(planId, updates) =>
                    dispatch({
                      type: "UPDATE_PLAN",
                      payload: { planId, updates },
                    })
                  }
                  onDeletePlan={planId =>
                    dispatch({ type: "DELETE_PLAN", payload: planId })
                  }
                  onTogglePlanPin={planId =>
                    dispatch({ type: "TOGGLE_PLAN_PIN", payload: planId })
                  }
                  clusters={clusters}
                  onToggleClusterCollapse={(clusterId, collapsed) =>
                    dispatch({
                      type: "SET_CLUSTER_COLLAPSED",
                      payload: { clusterId, collapsed },
                    })
                  }
                />
              </BottomSheet>
            )}

            {/* Settings Panel — Desktop */}
            <AnimatePresence>
              {state.settingsOpen && !isMobile && (
                <motion.div
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 320, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="shrink-0 overflow-hidden border-l border-border"
                >
                  <div className="w-80 h-full">
                    <SettingsPanel />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Settings Panel — Mobile Sheet */}
            {isMobile && (
              <Sheet
                open={state.settingsOpen}
                onOpenChange={open =>
                  dispatch({ type: "SET_SETTINGS_OPEN", payload: open })
                }
              >
                <SheetContent side="right" className="p-0 w-full sm:w-96">
                  <SheetTitle className="sr-only">Settings</SheetTitle>
                  <SheetDescription className="sr-only">
                    Configure your chat settings
                  </SheetDescription>
                  <SettingsPanel />
                </SheetContent>
              </Sheet>
            )}
          </div>
        </div>
      </div>

      {/* Mobile peek card — slides in from right when new reference items arrive */}
      <AnimatePresence>
        {peekItem && isMobile && (
          <motion.button
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "110%" }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="fixed right-0 top-1/3 z-40 flex items-center gap-2 pl-3 pr-2 py-2.5 rounded-l-xl bg-card border border-r-0 border-border shadow-lg max-w-[200px]"
            onClick={() => {
              setPeekItem(null);
              dispatch({ type: "SET_REFERENCE_PANEL", payload: true });
            }}
            aria-label="Open magic panel"
          >
            {(() => {
              const toolName = peekItem.metadata?.toolName || "";
              const meta = getToolMeta(toolName);
              const colors = toolColorClasses(meta.color);
              const Icon = peekItem.type === "thinking" ? null : meta.icon;
              return (
                <>
                  {Icon && (
                    <div
                      className={`w-6 h-6 rounded-lg ${colors.icon} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <span className="text-xs font-medium text-foreground truncate">
                    {peekItem.title}
                  </span>
                  <PanelRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                </>
              );
            })()}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
