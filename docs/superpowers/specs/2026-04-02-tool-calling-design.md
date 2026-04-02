# Tool Calling for @geepers/chat

**Date**: 2026-04-02
**Status**: Draft
**Package**: @geepers/chat (npm), geepers-chat (PyPI)
**Target version**: @geepers/chat 3.0.0

## Problem

@geepers/chat is a streaming chat widget with 10 providers but no tool calling. The full /io/chat app at dr.eamer.dev has 23+ tools (weather, Wikipedia, arXiv, GitHub, news, stocks, etc.) with an agentic loop that calls tools and feeds results back to the model. This spec adds tool calling to the npm package so any consumer gets the same capability.

## Design Decisions

- **Server-side execution only**. Tools execute on the server (CLI mode or gateway). The client sends tool call requests, the server runs them, returns results. No CORS/auth issues in the browser.
- **Reuse proven patterns**. The geepers-chat-demo codebase has battle-tested TypeScript for tool service, formatting, and metadata. Adapt rather than rewrite.
- **Additive, not breaking**. Tool calling is opt-in via `enableTools: true`. Existing consumers see no changes.
- **Gateway-compatible**. Tools execute via the gateway API (api.dr.eamer.dev). The CLI server proxies to it. Direct consumers can point to any compatible endpoint.

## Architecture

```
ChatCore (client)
  ├── sends chat request with tool schemas
  ├── receives tool_calls in streaming response
  ├── POSTs each to /tools/execute
  ├── feeds results back to model
  └── recurses (max 5 rounds)

Server (CLI / gateway)
  ├── GET  /tools          → returns available tool schemas
  └── POST /tools/execute  → runs tool, returns result
```

## Changes by Module

### 1. New module: `src/core/tools.ts`

Adapted from geepers-chat-demo's `tool-service.ts` (592 lines). Simplified for the package context.

**Exports:**
```typescript
// Tool types
interface ToolSchema {
  name: string;
  module: string;
  description: string;
  parameters: { type: string; properties: Record<string, unknown>; required?: string[] };
}

interface ToolCall {
  function: { name: string; arguments: Record<string, unknown> };
}

interface ToolResult {
  toolName: string;
  result: string;
  status: 'running' | 'success' | 'error';
}

// Registry with TTL cache (5 min)
async function fetchToolSchemas(endpoint: string): Promise<ToolSchema[]>

// Execution
async function executeTool(endpoint: string, name: string, args: Record<string, unknown>): Promise<string>

// Error classification
function isToolError(result: string): boolean
```

**Reuses from geepers-chat-demo:**
- `tool-service.ts` fetch + cache pattern (lines 464-484)
- `tool-service.ts` error classification (lines 524-578)
- `tool-service.ts` remote execution format (lines 523-592)

**Does NOT include builtin tools** (time, calc, geolocation). Those stay in geepers-chat-demo only. The npm package routes everything through the server.

### 2. New module: `src/core/tool-format.ts`

Adapted from geepers-chat-demo's `tool-formatters.ts` (284 lines). Parses tool result JSON into structured summaries.

**Exports:**
```typescript
interface FormattedResult {
  summary: string;
  details: Array<{ label: string; value: string; link?: string }>;
  images?: string[];
}

function formatToolResult(toolName: string, rawResult: string): FormattedResult
```

Handles: weather, search results, repos, stocks, news, NASA, books, crypto, exchange rates, dictionary. Falls back to generic field extraction for unknown types.

### 3. ChatCore changes (`src/core/ChatCore.ts`)

**New config fields:**
```typescript
interface ChatConfig {
  // ... existing fields ...
  enableTools?: boolean;       // default false
  toolsEndpoint?: string;      // default: gateway + '/tools'
  maxToolDepth?: number;       // default 5
}
```

**New events:**
```typescript
type ChatEventType =
  | /* existing events */
  | 'tool-call'      // { toolName, args } — tool execution starting
  | 'tool-result'    // { toolName, result, status } — tool completed
  | 'tool-chain'     // { depth, maxDepth } — chain progress
```

**Streaming changes:**

Current flow in `ChatCore.send()`:
1. Build messages array
2. Start SSE stream
3. Accumulate text chunks
4. Emit `stream-end`

New flow:
1. Build messages array
2. If enableTools, fetch schemas (cached), add to request
3. Start SSE stream
4. Accumulate text chunks AND collect tool_calls
5. If tool_calls present and depth < maxToolDepth:
   a. Emit `tool-call` for each
   b. Execute all tools (parallel where possible, per SNIPPETS/streaming-tool-execution pattern)
   c. Emit `tool-result` for each
   d. Append assistant message (with tool_calls) + tool results to messages
   e. Recurse from step 2 with depth + 1
6. Emit `stream-end` with final content

**Message type update:**
```typescript
interface Message {
  // ... existing fields ...
  toolCalls?: ToolCall[];
  toolName?: string;      // for tool-role messages
  toolResults?: ToolResult[];
}
```

### 4. ChatUI changes (`src/ui/ChatUI.ts`)

**Tool call rendering:**

When ChatCore emits `tool-call`, ChatUI appends a tool card to the message list:
```html
<div class="gchat-tool-card gchat-tool-running">
  <span class="gchat-tool-icon">🔧</span>
  <span class="gchat-tool-name">weather_get_current</span>
  <span class="gchat-tool-status">Running...</span>
</div>
```

On `tool-result`, update the card:
```html
<div class="gchat-tool-card gchat-tool-success">
  <span class="gchat-tool-icon">✓</span>
  <span class="gchat-tool-name">weather_get_current</span>
  <div class="gchat-tool-summary">Tokyo: 22°C, partly cloudy</div>
  <details class="gchat-tool-details">
    <summary>Details</summary>
    <!-- formatted result -->
  </details>
</div>
```

**New CSS classes** (prefixed with `gchat-tool-`):
- `.gchat-tool-card` — container with border, padding
- `.gchat-tool-running` — pulsing animation
- `.gchat-tool-success` — green accent
- `.gchat-tool-error` — red accent
- `.gchat-tool-summary` — one-line result
- `.gchat-tool-details` — expandable full result

### 5. Server changes (`src/server/`)

**New file: `src/server/tools.ts`**

Two Express routes:

```typescript
// GET /tools — return available tool schemas
app.get('/tools', async (req, res) => {
  // In gateway mode: proxy to gatewayUrl + '/v1/tools'
  // In direct mode: return curated schemas (same as gateway)
  const schemas = await fetchFromGateway(config.gatewayUrl + '/v1/tools');
  res.json({ tools: schemas, count: schemas.length });
});

// POST /tools/execute — execute a tool
app.post('/tools/execute', async (req, res) => {
  const { name, arguments: args } = req.body;
  // Proxy to gateway: POST gatewayUrl + '/v1/tools/' + name
  const result = await proxyToGateway(config.gatewayUrl, name, args);
  res.json({ result });
});
```

**server.ts update:** Mount the tools routes.

**CLI server auto-detection:** If gateway URL is configured, tools are available. If not, tools are disabled and a startup message says so.

### 6. IIFE bundle impact

The IIFE bundle grows by approximately:
- `tools.ts` — ~200 lines → ~3KB minified
- `tool-format.ts` — ~200 lines → ~3KB minified
- CSS additions — ~50 lines → ~1KB
- Total: ~7KB added to the 47KB bundle (~15% increase)

Tools are tree-shakeable in ESM/CJS builds. Only included when `enableTools` is used.

### 7. PyPI package changes

After npm package is built:
1. Copy new `dist/index.iife.global.js` to `geepers_chat/static/`
2. Add `/tools` and `/tools/execute` routes to `server.py` (proxy to gateway)
3. Update HTML template: add `enableTools: true` to ChatUI config when gateway is configured
4. Bump version to 1.1.0

### 8. Type exports

Add to `src/types/index.ts`:
```typescript
export type { ToolSchema, ToolCall, ToolResult, FormattedResult }
```

These are available to consumers building custom UIs with ChatCore.

## Files to Create

| File | Lines (est.) | Adapted from |
|------|-------------|--------------|
| `src/core/tools.ts` | ~200 | geepers-chat-demo/tool-service.ts |
| `src/core/tool-format.ts` | ~200 | geepers-chat-demo/tool-formatters.ts |
| `src/server/tools.ts` | ~80 | geepers-chat-demo/tools-proxy.ts (simplified) |

## Files to Modify

| File | Changes |
|------|---------|
| `src/core/ChatCore.ts` | Add tool chain loop, new events, schema injection |
| `src/ui/ChatUI.ts` | Tool card rendering, event subscriptions |
| `src/ui/ChatUI.css` | Tool card styles |
| `src/types/index.ts` | New type exports |
| `src/server/server.ts` | Mount tools routes |
| `src/index.ts` | Export new types |
| `package.json` | Version bump to 3.0.0 |

## Testing

**Unit tests** (`src/__tests__/`):
- `tools.test.ts` — schema fetching, caching, execution, error handling
- `tool-format.test.ts` — each domain formatter + fallback
- `ChatCore.test.ts` — add tool chain tests (mock SSE + mock tool endpoint)

**Manual verification:**
1. `npx @geepers/chat --gateway` → chat should show tools
2. Ask "what's the weather in Tokyo" → tool card appears → model synthesizes
3. Ask something requiring 2+ tools → both execute, model uses both
4. Kill gateway → tool returns error, model continues without tools
5. IIFE bundle: load in plain HTML page, verify tools work via gateway

**Ecosystem verification:**
1. PyPI: `pip install geepers-chat && python -m geepers_chat --gateway` → tools work
2. Showcase page: update unpkg URL to @3, verify live demo uses tools

## Migration

**For existing @geepers/chat consumers:**
- No action needed. Tool calling is opt-in.
- `enableTools: false` (or omitted) gives identical behavior to v2.x.
- Version bump to 3.0.0 because new types are exported (additive but significant).

## Out of Scope

These are separate sub-projects:
- Think-tag parsing (sub-project 2)
- Vision/image upload (sub-project 3)
- Media generation (sub-project 6)
- Research mode / orchestration (sub-project 7)
- Artifacts / persistence (sub-project 8)
- Builtin client-side tools (stay in geepers-chat-demo only)
