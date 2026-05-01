// ============================================================
// useReferenceItems — Derives reference items, clusters, and
// pin/dismiss state from conversation messages.
// Extracted from Home.tsx to reduce its size.
// ============================================================

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import type { ChatMessage, Conversation } from "@/lib/types";
import type { ReferenceItem } from "@/components/ReferencePanel";
import { extractUrls } from "@/components/RichEmbed";
import { HIDDEN_UTILITY_TOOLS } from "@/lib/tool-meta";
import { clusterItems, type TopicCluster } from "@/lib/topic-clustering";

interface UseReferenceItemsParams {
  messages: ChatMessage[];
  activeConversation: Conversation | null | undefined;
  isMobile: boolean;
  referencePanelOpen: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dispatch: (action: any) => void;
  enableThinking: boolean;
  reflect: (context: string) => Promise<string | null>;
}

export function useReferenceItems({
  messages,
  activeConversation,
  isMobile,
  referencePanelOpen,
  dispatch,
  enableThinking: _enableThinking,
  reflect,
}: UseReferenceItemsParams) {
  // --- Pin/dismiss state ---
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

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

  // --- Derive reference items from messages ---
  const referenceItems: ReferenceItem[] = useMemo(() => {
    const items: ReferenceItem[] = [];

    for (const msg of messages) {
      if (msg.role === "assistant" && msg.thinking) {
        items.push({
          id: `thinking-${msg.id}`,
          type: "thinking",
          title: msg.isStreaming ? "Thinking" : "Thoughts",
          content: msg.thinking,
          timestamp: msg.timestamp,
          metadata: { status: msg.isStreaming ? "running" : "success" },
        });
      }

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

    // Pinned hex tiles → reference items (bridges brainstorm into Magic Panel)
    const hexNodes = activeConversation?.hexState?.nodes || {};
    for (const [key, node] of Object.entries(hexNodes)) {
      if (!node.pinned) continue;
      items.push({
        id: `hextile-${activeConversation?.id}-${key}`,
        type: "brainstorm_tile",
        title: node.text,
        content: node.description || node.text,
        timestamp: Date.now(),
        metadata: { toolName: node.type },
      });
    }

    return items
      .filter(item => !dismissedIds.has(item.id))
      .sort((a, b) => {
        const aPinned = pinnedIds.has(a.id) ? 0 : 1;
        const bPinned = pinnedIds.has(b.id) ? 0 : 1;
        return aPinned - bPinned;
      });
  }, [
    messages,
    dismissedIds,
    pinnedIds,
    activeConversation?.id,
    activeConversation?.hexState?.nodes,
  ]);

  // Auto-sync hex-pinned tiles into pinnedIds (so they flow to chat context)
  useEffect(() => {
    const hexNodes = activeConversation?.hexState?.nodes || {};
    const hexPinnedIds = new Set<string>();
    for (const [key, node] of Object.entries(hexNodes)) {
      if (node.pinned) {
        hexPinnedIds.add(`hextile-${activeConversation?.id}-${key}`);
      }
    }
    setPinnedIds(prev => {
      const next = new Set(prev);
      // Add all current hex-pinned
      hexPinnedIds.forEach(id => next.add(id));
      // Remove any hextile-* IDs that are no longer pinned
      Array.from(next).forEach(id => {
        if (
          id.startsWith(`hextile-${activeConversation?.id}-`) &&
          !hexPinnedIds.has(id)
        ) {
          next.delete(id);
        }
      });
      return next;
    });
  }, [activeConversation?.id, activeConversation?.hexState?.nodes]);

  // --- Reflect items ---
  const toolResultCount = useRef(0);
  const isReflecting = useRef(false);
  const [reflectItems, setReflectItems] = useState<ReferenceItem[]>([]);

  useEffect(() => {
    if (isReflecting.current) return;
    const currentToolResults = messages.filter(m => m.role === "tool").length;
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
              type: "thinking" as const,
              title: "Observation",
              content: thought,
              timestamp: Date.now(),
            },
          ]);
        }
      });
    }
  }, [messages, reflect, reflectItems.length]);

  useEffect(() => {
    toolResultCount.current = 0;
    isReflecting.current = false;
    setReflectItems([]);
  }, [activeConversation?.id]);

  // --- Merge + cluster ---
  const allReferenceItems = useMemo(
    () => [...referenceItems, ...reflectItems],
    [referenceItems, reflectItems]
  );

  const clusters: TopicCluster[] = useMemo(
    () =>
      clusterItems(
        allReferenceItems,
        activeConversation?.clusterOverrides || {},
        pinnedIds
      ),
    [allReferenceItems, activeConversation?.clusterOverrides, pinnedIds]
  );

  // --- Auto-open panel ---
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
      !referencePanelOpen &&
      !hasAutoOpened.current
    ) {
      hasAutoOpened.current = true;
      dispatch({ type: "SET_REFERENCE_PANEL", payload: true });
    } else if (referenceItems.length === 0 && referencePanelOpen) {
      dispatch({ type: "SET_REFERENCE_PANEL", payload: false });
    }
  }, [referenceItems, isMobile, referencePanelOpen, dispatch]);

  // --- Mobile peek ---
  // Persistent dock: while mobile + panel-closed + items exist, show the latest
  // non-thinking item as a tap-to-open pill. Updates as new items arrive; clears
  // when the panel opens or the list empties. Replaces the old "notification then
  // fade" model — the peek is now both the notification AND the doorway, so
  // there's only one bottom-anchored magic-panel control on mobile.
  const [peekItem, setPeekItem] = useState<ReferenceItem | null>(null);

  useEffect(() => {
    if (!isMobile || referencePanelOpen) {
      setPeekItem(null);
      return;
    }
    const visible = referenceItems.filter(i => i.type !== "thinking");
    setPeekItem(visible.length > 0 ? visible[visible.length - 1] : null);
  }, [referenceItems, isMobile, referencePanelOpen]);

  return {
    referenceItems,
    allReferenceItems,
    clusters,
    pinnedIds,
    dismissedIds,
    togglePin,
    dismissItem,
    peekItem,
  };
}
