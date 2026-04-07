# Geepers Chat Demo — UX Overhaul Design Spec

**Date**: 2026-04-06
**Scope**: Mobile panel, adaptive dedup, magic panel enrichment, dynamic presets, code deduplication

## Context

The app has grown organically from a simple chat interface into a research companion with tool chaining, brainstorm grids, and a reference panel. Three UX problems have emerged:

1. **Mobile panel covers the entire screen** — users lose chat context when viewing tool results
2. **Tool results are duplicated** — same rich cards appear in both the chat stream and the reference panel
3. **The reference panel is passive** — it displays raw tool results without summarization, cross-referencing, or organization

This overhaul transforms the reference panel into a "magic panel" — an active research workspace that organizes tool results into topic clusters, enriches them with summaries and cross-references via a background LLM agent, and presents them in a mobile-friendly bottom sheet.

## Ethical Constraint

Dynamic presets and any LLM-generated suggestions must be limited to **research, fact-checking, data lookup, and analysis**. Never suggest creative writing, essays, poetry, journalism, art, or image/video generation — things a human is best left to do.

---

## Phase 1: Foundation (No Visible Change)

Establishes shared infrastructure. Ships independently. Zero behavior change.

### 1A. Consolidate Mobile Detection

**Problem**: Home.tsx (lines 49, 75-80) has a manual `window.innerWidth < 768` resize listener. A `useMobile` hook already exists at `hooks/useMobile.tsx` using the superior `matchMedia` API.

**Change**: Delete the manual listener in Home.tsx. Import and use `useIsMobile()` from the hook.

**Files**: `client/src/pages/Home.tsx`

### 1B. Extract Tool Renderers into Shared Module

**Problem**: 10+ visual renderers (NasaApodRenderer, WeatherRenderer, StockRenderer, etc.) and `detectResultLayout()` are defined inside ReferencePanel.tsx. ChatMessage.tsx imports them from ReferencePanel — a backwards dependency.

**Change**: Create `client/src/components/tool-renderers/` with:
- `detectResultLayout.ts` — layout detection function
- `renderers.tsx` — all visual renderers
- `index.ts` — barrel export

Both ChatMessage and ReferencePanel import from tool-renderers/.

**Files**: New `tool-renderers/` directory, modify imports in `ChatMessage.tsx`, `ReferencePanel.tsx`

### 1C. Unified ToolCard Component

**Problem**: ChatMessage has its own `ToolResultCard` (lines 47-181) and ReferencePanel has a separate `ToolCallCard` (lines 99-146). Both render similar headers (icon + title + status badge) with the same tool metadata lookups.

**Change**: Create `client/src/components/tool-renderers/ToolCard.tsx`:

```typescript
interface ToolCardProps {
  toolName: string;
  content: string;
  status?: "running" | "success" | "error";
  mode: "full" | "compact";
  onTap?: () => void;
}
```

- `mode="full"`: Current rich card behavior (header + visual renderer dispatch)
- `mode="compact"`: Single-line chip: `[icon] [one-line summary] [→]`

Both ChatMessage and ReferencePanel use `<ToolCard>`.

**Files**: New `ToolCard.tsx`, modify `ChatMessage.tsx`, `ReferencePanel.tsx`

### 1D. Panel State Prop

**Change**: Pass `panelOpen={state.referencePanelOpen}` from Home.tsx to `<ChatMessage>`. ChatMessage uses this to choose ToolCard mode.

**Files**: `Home.tsx`, `ChatMessage.tsx`

---

## Phase 2: Mobile Bottom Sheet

Replaces full-screen Radix Sheet with a draggable bottom sheet for the mobile reference panel.

### 2A. BottomSheet Component

**New file**: `client/src/components/ui/BottomSheet.tsx`

```typescript
interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  defaultSnap?: "half" | "full";
}
```

**Implementation**:
- Uses framer-motion `motion.div` with `drag="y"` for swipe gestures
- Three snap points: dismissed (off-screen), half (~40vh), full (~90vh with safe area)
- Drag handle bar at top (visual pill indicator)
- `onDragEnd` with velocity threshold: drag down past 50% → dismiss, drag up past 60% → expand
- `useMotionValue` for y position, `useTransform` for backdrop opacity
- Semi-transparent backdrop allows passthrough at half height
- `role="dialog"`, `aria-modal="false"` (chat stays interactive)
- NOT built on Radix Dialog — avoids focus trap that blocks chat interaction
- Keyboard-aware: listens for `visualViewport.resize` on iOS Safari to adjust max height

**Position**: Sits above the input bar. Input bar uses `position: sticky` at bottom. Bottom sheet positioned with `bottom: [input-bar-height]px`.

### 2B. Integration

**Change**: In Home.tsx mobile layout (lines 691-714), replace `<Sheet side="right">` for reference panel with `<BottomSheet>`. Desktop AnimatePresence panels unchanged.

The existing peek card animation (lines 755-790) becomes optional — the bottom sheet at minimal height can serve as a peek affordance.

**Files**: `Home.tsx`

---

## Phase 3: Adaptive Dedup + Server Enrichment

### 3A. Adaptive Tool Rendering

**Logic in ChatMessage**:
- `panelOpen && hasCorrespondingPanelItem` → `<ToolCard mode="compact" onTap={openPanelToItem}>`
- `!panelOpen` → `<ToolCard mode="full">`
- Tool calls (assistant messages with `toolCalls`): always show status card but compact when panel open

**Compact chip design**: `[colored-icon-dot] Weather: Portland, 62°, Partly Cloudy [>]`
- Single line, ~40px height
- Uses `extractSummary()` from tool-formatters.ts
- Tap dispatches `SET_REFERENCE_PANEL: true` and sets `highlightedItemId`

**Panel scroll-to-item**: New `highlightedItemId` prop on ReferencePanel. When set, auto-scrolls to that item and briefly highlights with a pulse animation. Fades after 2s.

**Mode transitions**: When user opens/closes panel, ToolCards animate between compact/full via framer-motion `layout` prop. Debounce panel state by 150ms before updating card modes to prevent layout thrashing.

**Files**: `ChatMessage.tsx`, `ReferencePanel.tsx`, `Home.tsx`

### 3B. Server Enrichment Module

**New file**: `server/enrich.ts` (~250-300 lines)

**Pattern**: Matches `brainstorm-proxy.ts` exactly — `registerEnrichRoutes(app, config)` function, same `resolveOllama` + `extractJson` helpers, same model selection.

**POST /api/enrich**

Input:
```typescript
{
  toolResults: Array<{ name: string, args: object, result: object }>,
  conversationContext: {
    title: string,
    recentMessages: Array<{ role: string, content: string }>,
    existingClusters: Array<{ id: string, topic: string, items: string[] }>,
    pinnedItems: Array<{ id: string, content: string }>
  }
}
```

Output:
```typescript
{
  enrichedResults: Array<{
    toolResultId: string,
    summary: string,
    entities: string[],
    suggestedCluster: string,
    crossReferences: Array<{ itemId: string, relationship: string }>,
    images: string[],
    links: string[]
  }>,
  clusterUpdates: Array<{
    clusterId: string,
    topic: string,
    mergeWith?: string,
    relationship?: { targetClusterId: string, label: string }
  }>,
  conversationTitle?: string,
  dynamicPresets?: Array<{ label: string, prompt: string, icon: string, color: string }>
}
```

**Model**: Gemini 3 Flash (same as brainstorm-proxy) — fast, cheap, JSON-capable.

**Prompt strategy**: Single LLM call per batch. System prompt instructs structured JSON extraction. User message serializes all tool results + conversation context. Tool results capped at 2000 chars each, messages at 500 chars. Total prompt stays under ~8000 tokens.

**Graceful degradation**: If LLM fails (non-200, invalid JSON, timeout at 30s, network error), return fallback enrichment using regex-based URL/image extraction and tool-name-based cluster labels. Client always gets the same response shape.

**Client integration**: After `executeToolCalls()` in ChatContext.tsx (line ~846), fire a non-blocking `POST /api/enrich`. Enrichment is async — does not block tool chain recursion. Results dispatched to update reference panel items.

**Registration in index.ts**: Import and call `registerEnrichRoutes(app, config)`, reuse `chatLimiter` (30 req/min).

**Files**: New `server/enrich.ts`, modify `server/index.ts` (~4 lines), `client/src/contexts/ChatContext.tsx`

---

## Phase 4: Magic Panel + Topic Clusters

### 4A. Topic Clustering Engine

**New file**: `client/src/lib/topic-clustering.ts`

```typescript
interface TopicCluster {
  id: string;
  label: string;
  items: ReferenceItem[];
  isPinned: boolean;
  isCollapsed: boolean;
  color: string;
  connectedClusterIds: string[];
}
```

**Clustering strategy** (client-side, no ML):
1. **Tool-name grouping**: Items from same tool category (weather_*, finance_*, news_*) cluster by prefix from tool-meta.ts
2. **Keyword overlap**: Different-category items with >threshold shared keywords (from `formatToolResult().summary`) cluster together
3. **Temporal proximity**: Items within 30 seconds sharing any content keywords cluster together
4. **LLM labeling** (background, optional): `OllamaClient.quickChat()` generates 2-3 word cluster labels from items' summaries. Fallback: most common tool category label.

Runs as `useMemo` in Home.tsx over `referenceItems`. LLM labeling is fire-and-forget side effect (same pattern as auto-titling).

**Stable cluster IDs**: Based on first item's ID in each cluster. New items added to existing clusters maintain position — no re-sorting during streaming.

### 4B. Cluster State Management

**New state in ChatContext**:
```typescript
interface ChatState {
  // ... existing ...
  clusterOverrides: Record<string, ClusterOverride>;
}

interface ClusterOverride {
  mergedInto?: string;
  label?: string;
  connectedTo?: string[];
  collapsed?: boolean;
}
```

**New actions**:
- `MERGE_CLUSTERS` — merge source into target
- `CONNECT_CLUSTERS` — create relationship between two clusters
- `SET_CLUSTER_COLLAPSED` — toggle collapse
- `SET_CLUSTER_LABEL` — rename cluster

State stored per-conversation (new field on `Conversation` type) so layouts persist.

### 4C. Cluster UI in ReferencePanel

**Component hierarchy**:
```
ReferencePanel
  ClusterList
    ClusterGroup (per TopicCluster)
      ClusterHeader — label, item count, collapse chevron, merge/connect actions
      AnimatePresence — collapse animation
        ToolCard (per item)
    PlansCluster — special persistent section
      PlanItem — editable text, checkbox, pin toggle
```

**ClusterGroup features**:
- Collapsible with framer-motion height animation
- Colored left border matching dominant tool color
- Header: cluster label, count badge, chevron, actions menu (merge, connect, rename)
- Merge: "Merge" button → other clusters highlight as targets → click to merge
- Connect: "Connect" button → click another cluster → dotted relationship line + "related" indicator

### 4D. Plans Section

**New types**:
```typescript
interface PlanItem {
  id: string;
  text: string;
  completed: boolean;
  pinned: boolean;
  createdAt: number;
}

interface Conversation {
  // ... existing ...
  plans?: PlanItem[];
}
```

Always-present section at bottom of panel. Two ways to create plans:
1. **Manual**: "Add plan" button, user types text
2. **Auto-suggested**: Enrichment agent can suggest follow-up items (e.g., "Check MSFT for comparison") which appear as suggested plans the user can accept or dismiss

Each plan item has: editable text, completion checkbox, pin toggle, delete button. Pinning a plan item works the same as pinning a tool result — injected into system prompt.

### 4E. Pin = LLM Context

Pinning any item (tool result, plan, thinking block) injects its content into the model's system prompt for future responses. The `sendMessage` function in ChatContext collects all pinned items' content and appends to the conversation's system prompt as "Pinned references".

This already partially exists — extending to plans and cluster-level pinning (pin a cluster = pin all its items).

**Files**: `ChatContext.tsx`, `ReferencePanel.tsx` (major refactor), new `topic-clustering.ts`, new `PlansCluster.tsx`, `types.ts`

---

## Phase 5: Dynamic Presets + Polish

### 5A. Dynamic Presets

**New file**: `client/src/lib/dynamic-presets.ts`

```typescript
function generatePresets(context: {
  hour: number;
  recentConversations: Conversation[];
  lastUsedTools: string[];
  isConnected: boolean;
}): DynamicPreset[]
```

**Time-of-day categories**:
- Morning (5-11): "Check this morning's headlines", market opening, weather
- Afternoon (12-17): Deep research, fact-checking, data analysis
- Evening (18-23): Wrap-up summaries, review today's findings
- Night (0-4): Exploratory research, encyclopedia dives

**History-based**: Scan last 3 conversations for tool names and topics. Offer "Updated forecast for [location]", "Check on [stock symbol]", "Continue [topic] research".

**Ethical constraint**: All presets must be research, fact-checking, data lookup, or analysis. Hardcoded exclusion list: no creative writing, essays, poems, stories, art, images, video, journalism suggestions. The `generatePresets` function validates output against this list.

**Server endpoint**: GET /api/presets (in enrich.ts). Heuristic-first with optional LLM enhancement for topic-specific presets. The LLM system prompt includes the ethical constraint explicitly.

**Implementation**: Pure function for time-of-day and history. Optional LLM call for 2 additional context-aware presets (rate-limited, not blocking). EmptyState calls `generatePresets()` in `useMemo` with hour + conversations deps.

**Files**: New `dynamic-presets.ts`, modify `EmptyState.tsx`, `server/enrich.ts`

### 5B. Home.tsx Decomposition

Break the 793-line Home.tsx into focused components:

- `client/src/components/layout/ChatArea.tsx` — messages scroll area, scroll-to-bottom, error banner
- `client/src/components/layout/MobileSheets.tsx` — all mobile bottom sheet/sheet wrappers
- `client/src/components/layout/DesktopPanels.tsx` — desktop sidebar + reference panel + settings AnimatePresence

Home.tsx becomes an orchestrator at ~200-300 lines.

### 5C. Reference Items Hook

**New file**: `client/src/hooks/useReferenceItems.ts`

Move derivation logic (currently Home.tsx lines 245-485) into:
```typescript
function useReferenceItems(messages: ChatMessage[], options: {
  pinnedIds: Set<string>;
  dismissedIds: Set<string>;
  reflectEnabled: boolean;
}) => {
  referenceItems: ReferenceItem[];
  reflectItems: ReferenceItem[];
  allItems: ReferenceItem[];
  clusters: TopicCluster[];
}
```

---

## Implementation Sequencing

| Increment | Phases | Dependencies | Can Ship Independently |
|-----------|--------|-------------|----------------------|
| 1 | 1A, 1B, 1D | None | Yes (zero behavior change) |
| 2 | 1C, 5A | 1B (renderers extracted) | Yes |
| 3 | 2A, 2B, 3A | 1C + 1D (ToolCard + panel prop) | Must ship together |
| 4 | 3B | None (server-only) | Yes |
| 5 | 4A, 4B, 4C, 4D, 4E | 3B (enrichment data), 1C (ToolCard) | Largest; can be internal increments |
| 6 | 5B, 5C | All above (cleanup) | Yes |

## Key Technical Risks

1. **Bottom sheet + iOS keyboard**: Safari's virtual keyboard changes viewport. BottomSheet must listen for `visualViewport.resize` and adjust.
2. **Cluster stability during streaming**: Items arriving mid-stream could re-sort clusters. Mitigate with stable IDs based on first item per cluster.
3. **ToolCard mode transitions**: Panel open/close triggers all cards to re-render. Use framer-motion `layout` prop + 150ms debounce.
4. **Enrichment latency**: Gemini Flash is fast (~500ms) but adds delay to panel updates. Show "Enriching..." shimmer while pending.
5. **Backward compatibility**: Moving renderers from ReferencePanel is a breaking import change. Must update all imports atomically.

## Verification

1. **Build**: `pnpm build` succeeds with no type errors
2. **Type check**: `pnpm check` passes
3. **Lint**: `pnpm lint` passes
4. **Manual mobile test**: Open on phone or Chrome DevTools mobile, verify bottom sheet at 40vh with chat visible above
5. **Adaptive dedup test**: Toggle reference panel, verify tool cards switch between chip and full
6. **Enrichment test**: Send a tool-using message, verify POST /api/enrich fires and panel shows enriched data
7. **Cluster test**: Send multiple tool queries on related topics, verify they group into clusters
8. **Pin test**: Pin an item, send next message, verify pinned content appears in model's context
9. **Presets test**: Open app with recent conversations, verify dynamic suggestions appear
10. **Deploy**: Copy dist/ to ~/servers/geepers-chat-demo/, `sm restart geepers-chat-demo`

## Files Modified (Summary)

**New files**:
- `client/src/components/tool-renderers/index.ts`
- `client/src/components/tool-renderers/detectResultLayout.ts`
- `client/src/components/tool-renderers/renderers.tsx`
- `client/src/components/tool-renderers/ToolCard.tsx`
- `client/src/components/ui/BottomSheet.tsx`
- `client/src/components/PlansCluster.tsx`
- `client/src/components/layout/ChatArea.tsx`
- `client/src/components/layout/MobileSheets.tsx`
- `client/src/components/layout/DesktopPanels.tsx`
- `client/src/lib/topic-clustering.ts`
- `client/src/lib/dynamic-presets.ts`
- `client/src/hooks/useReferenceItems.ts`
- `server/enrich.ts`

**Modified files**:
- `client/src/pages/Home.tsx` (major refactor → decomposition)
- `client/src/components/ReferencePanel.tsx` (major refactor → cluster UI)
- `client/src/components/ChatMessage.tsx` (adaptive ToolCard mode)
- `client/src/contexts/ChatContext.tsx` (cluster state, enrichment call, pin-to-context)
- `client/src/components/EmptyState.tsx` (dynamic presets)
- `client/src/lib/types.ts` (PlanItem, cluster types, Conversation extension)
- `server/index.ts` (register enrich routes)
