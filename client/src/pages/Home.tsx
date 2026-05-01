// ============================================================
// Home — Main chat page layout
// Design: Warm Companion — clean, responsive chat layout
// Header spans full width; sidebar + chat + panels in content row below
// ============================================================

import { useRef, useEffect, useState, useCallback, useMemo } from "react";
import {
  ChevronDown,
  ChevronUp,
  PanelLeft,
  PanelRight,
  PanelBottom,
} from "lucide-react";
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
import { useReferenceItems } from "@/hooks/useReferenceItems";
import ChatMessage from "@/components/ChatMessage";
import ChatInput from "@/components/ChatInput";
import Sidebar from "@/components/Sidebar";
import SettingsPanel from "@/components/SettingsPanel";
import EmptyState from "@/components/EmptyState";
import { BottomSheet } from "@/components/ui/BottomSheet";
import BrainstormCanvas from "@/components/brainstorm/BrainstormCanvas";
import { toast } from "sonner";
import type { ViewMode, BrainstormNode } from "@/lib/types";
import { nodeKey, hexToPixel } from "@/lib/hexGrid";
import { DIRECTIONS } from "@/lib/hexConstants";
import { useBrainstormGeneration } from "@/hooks/useBrainstormGeneration";
import ReferencePanel from "@/components/ReferencePanel";
import { AnimatedSidePanel } from "@/components/ui/AnimatedSidePanel";
import { usePromptChain } from "@/contexts/PromptChainContext";
import { getToolMeta, toolColorClasses } from "@/lib/tool-meta";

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
  const { expandTile, convertChat, reflect, summarizeNodes, regenerateTile } =
    useBrainstormGeneration();
  const [regeneratingKey, setRegeneratingKey] = useState<string | null>(null);
  const { pending, consume } = usePromptChain();
  const [isConverting, setIsConverting] = useState(false);
  const canvasPanToRef = useRef<((x: number, y: number) => void) | null>(null);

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

    // Check if any neighbor positions are open
    const openCount = DIRECTIONS.filter(
      d => !nodes[nodeKey(node.q + d.q, node.r + d.r)]
    ).length;
    if (openCount === 0) {
      toast.info(
        "This tile is surrounded. Try regenerating it or a neighbor to free a slot."
      );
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
        const childKeys = Object.keys(newNodes);
        const positions = childKeys.map(k =>
          hexToPixel(newNodes[k].q, newNodes[k].r)
        );
        const cx = positions.reduce((s, p) => s + p.x, 0) / positions.length;
        const cy = positions.reduce((s, p) => s + p.y, 0) / positions.length;
        canvasPanToRef.current?.(cx, cy);
      } else {
        toast.error("Couldn't expand this tile. Try again in a moment.");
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

  // Chat → Brainstorm: consume chain payloads. If the grid already has nodes,
  // confirm via toast before clobbering.
  useEffect(() => {
    if (!pending || pending.target !== "brainstorm") return;
    consume(); // always consume so the effect doesn't loop on its own pending payload

    const msgs = messages.map(m => ({ role: m.role, content: m.content }));
    if (msgs.length === 0) return;

    const runConvert = () => {
      if (!activeConversation) createConversation();
      setIsConverting(true);
      dispatch({ type: "SET_VIEW_MODE", payload: "grid" as ViewMode });
      convertChat(msgs)
        .then(nodes => {
          setIsConverting(false);
          if (nodes && Object.keys(nodes).length > 0) {
            dispatch({ type: "SET_HEX_NODES", payload: nodes });
          }
        })
        .catch(() => setIsConverting(false));
    };

    if (Object.keys(hexNodesRef.current).length > 0) {
      toast.warning("Converting will replace your current brainstorm grid", {
        action: { label: "Replace", onClick: runConvert },
        duration: 8000,
      });
      return;
    }

    runConvert();
  }, [
    pending,
    consume,
    messages,
    activeConversation,
    createConversation,
    dispatch,
    convertChat,
  ]);

  // Regenerate a tile + drop its descendants. Confirms via toast when the
  // drop would lose work (any descendants exist); silent otherwise.
  const handleRegenerateTile = useCallback(
    (node: BrainstormNode) => {
      const key = nodeKey(node.q, node.r);

      // Count descendants up front so the confirm prompt can show the cost.
      const descendants = new Set<string>([key]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const [k, n] of Object.entries(hexNodesRef.current)) {
          if (
            n.parentId &&
            descendants.has(n.parentId) &&
            !descendants.has(k)
          ) {
            descendants.add(k);
            changed = true;
          }
        }
      }
      descendants.delete(key);

      const runRegenerate = async () => {
        setRegeneratingKey(key);
        try {
          const replacement = await regenerateTile(node, hexNodesRef.current);
          if (!replacement) {
            toast.error("Regenerate failed. Try again.");
            return;
          }
          const next: Record<string, BrainstormNode> = {};
          for (const [k, n] of Object.entries(hexNodesRef.current)) {
            if (!descendants.has(k)) next[k] = n;
          }
          next[key] = replacement;
          dispatch({ type: "SET_HEX_NODES", payload: next });
        } finally {
          setRegeneratingKey(null);
        }
      };

      if (descendants.size > 0) {
        const n = descendants.size;
        toast.warning(
          `Regenerating drops ${n} child branch${n === 1 ? "" : "es"}`,
          {
            action: { label: "Regenerate", onClick: runRegenerate },
            duration: 8000,
          }
        );
        return;
      }

      void runRegenerate();
    },
    [regenerateTile, dispatch]
  );

  // Brainstorm → Chat: summarize hex nodes and send as a chat message
  const handleSendToChat = useCallback(() => {
    if (Object.keys(hexNodes).length === 0) return;
    const summary = summarizeNodes(hexNodes);
    dispatch({ type: "SET_VIEW_MODE", payload: "chat" as ViewMode });
    sendMessage(
      "Here\'s what I brainstormed \u2014 help me develop these ideas:\n\n" +
        summary
    );
  }, [hexNodes, summarizeNodes, dispatch, sendMessage]);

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

  // Reference items, clusters, pin/dismiss — extracted to useReferenceItems
  const {
    referenceItems,
    allReferenceItems,
    clusters,
    pinnedIds,
    togglePin,
    dismissItem,
    peekItem,
    setPeekItem,
  } = useReferenceItems({
    messages,
    activeConversation,
    isMobile,
    referencePanelOpen: state.referencePanelOpen,
    dispatch,
    enableThinking: state.settings.enableThinking,
    reflect,
  });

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

  // Shared props for desktop + mobile ReferencePanel (items differ)
  const panelProps = useMemo(
    () => ({
      pinnedIds,
      onPin: togglePin,
      onDismiss: dismissItem,
      onClose: () =>
        dispatch({ type: "SET_REFERENCE_PANEL" as const, payload: false }),
      plans: activeConversation?.plans || [],
      onAddPlan: (text: string) =>
        dispatch({ type: "ADD_PLAN" as const, payload: { text } }),
      onUpdatePlan: (
        planId: string,
        updates: Partial<import("@/lib/types").PlanItem>
      ) =>
        dispatch({
          type: "UPDATE_PLAN" as const,
          payload: { planId, updates },
        }),
      onDeletePlan: (planId: string) =>
        dispatch({ type: "DELETE_PLAN" as const, payload: planId }),
      onTogglePlanPin: (planId: string) =>
        dispatch({ type: "TOGGLE_PLAN_PIN" as const, payload: planId }),
      clusters,
      onToggleClusterCollapse: (clusterId: string, collapsed: boolean) =>
        dispatch({
          type: "SET_CLUSTER_COLLAPSED" as const,
          payload: { clusterId, collapsed },
        }),
    }),
    [
      pinnedIds,
      togglePin,
      dismissItem,
      dispatch,
      activeConversation?.plans,
      clusters,
    ]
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

        {/* Right: Magic panel toggle — desktop only. Mobile uses the bottom-anchored FAB so the control sits where the tray opens. */}
        {!isMobile && (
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
          </Button>
        )}
        {/* Mobile: keep header symmetric with a placeholder so the logo stays centered */}
        {isMobile && <span className="w-9 h-9" aria-hidden="true" />}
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
                    isLoading={isConverting}
                    onTileTap={handleTileTap}
                    onTogglePin={handleToggleTilePin}
                    onToggleStar={handleToggleTileStar}
                    onRegenerate={handleRegenerateTile}
                    regeneratingKey={regeneratingKey}
                    onSendToChat={handleSendToChat}
                    panToRef={canvasPanToRef}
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

            {/* Magic Panel — Desktop side panel | Mobile bottom tray */}
            {!isMobile && (
              <AnimatedSidePanel open={state.referencePanelOpen}>
                <ReferencePanel items={allReferenceItems} {...panelProps} />
              </AnimatedSidePanel>
            )}
            {isMobile && (
              <BottomSheet
                open={state.referencePanelOpen}
                onOpenChange={open =>
                  dispatch({ type: "SET_REFERENCE_PANEL", payload: open })
                }
              >
                <ReferencePanel items={referenceItems} {...panelProps} />
              </BottomSheet>
            )}

            {/* Settings Panel — Desktop side panel | Mobile right sheet (modal) */}
            {!isMobile && (
              <AnimatedSidePanel open={state.settingsOpen}>
                <SettingsPanel />
              </AnimatedSidePanel>
            )}

            {/* Settings Panel — Mobile Sheet */}
            {isMobile && (
              <Sheet
                open={state.settingsOpen}
                onOpenChange={open =>
                  dispatch({ type: "SET_SETTINGS_OPEN", payload: open })
                }
              >
                <SheetContent
                  side="right"
                  className="p-0 w-[calc(100vw-3rem)] sm:w-96"
                >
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

      {/* Mobile magic-panel FAB — persistent toggle anchored to where the tray opens. Hidden when tray is open (sheet itself is the affordance then) and when peek pill is showing (peek is the contextual call-to-action). */}
      {isMobile && !state.referencePanelOpen && !peekItem && (
        <motion.button
          initial={{ y: 40, opacity: 0, scale: 0.9 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 40, opacity: 0, scale: 0.9 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          className="fixed bottom-24 right-4 z-30 h-12 w-12 rounded-full bg-card border border-border shadow-lg flex items-center justify-center hover:bg-accent active:scale-95 transition-transform"
          onClick={() => {
            dispatch({ type: "TOGGLE_REFERENCE_PANEL" });
            if (panelHint) {
              setPanelHint(false);
              localStorage.setItem("geepers-panels-seen", "1");
            }
          }}
          title="Magic Tray"
          aria-label={
            referenceItems.length > 0
              ? `Magic Tray, ${referenceItems.length} item${referenceItems.length === 1 ? "" : "s"}`
              : "Magic Tray"
          }
        >
          <PanelBottom className="w-5 h-5 text-foreground" />
          {referenceItems.length > 0 && (
            <span
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold flex items-center justify-center shadow"
              aria-hidden="true"
            >
              {referenceItems.length > 99 ? "99+" : referenceItems.length}
            </span>
          )}
          {panelHint && (
            <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
          )}
        </motion.button>
      )}

      {/* Mobile peek pill — slides up from bottom when a new reference item arrives */}
      <AnimatePresence>
        {peekItem &&
          isMobile &&
          (() => {
            const peekMeta = getToolMeta(peekItem.metadata?.toolName || "");
            const peekColors = toolColorClasses(peekMeta.color);
            const PeekIcon = peekMeta.icon;
            return (
              <motion.button
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 40, opacity: 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-card border border-border shadow-lg max-w-[280px]"
                onClick={() => {
                  setPeekItem(null);
                  dispatch({ type: "SET_REFERENCE_PANEL", payload: true });
                }}
                aria-label={`Open ${peekItem.title} in reference panel`}
              >
                {PeekIcon && (
                  <div
                    className={`w-6 h-6 rounded-full ${peekColors.icon} flex items-center justify-center shrink-0`}
                  >
                    <PeekIcon className="w-3.5 h-3.5" />
                  </div>
                )}
                <span className="text-xs font-medium text-foreground truncate">
                  {peekItem.title}
                </span>
                <ChevronUp className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              </motion.button>
            );
          })()}
      </AnimatePresence>
    </div>
  );
}
