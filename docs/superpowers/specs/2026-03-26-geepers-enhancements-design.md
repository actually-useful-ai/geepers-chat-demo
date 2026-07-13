# Geepers Chat Demo — Enhancement Design

> **Status (2026-07):** Historical, superseded. The model lock ("GLM-5 via Ollama Cloud") and pre-iOS architecture described here no longer apply. See `PROJECT_PLAN.md`, `README.md`, and `docs/superpowers/specs/2026-06-24-geepers-ios-wrap-design.md` for the current design.

## Context

The geepers-chat-demo is live at `dr.eamer.dev/geepers` — a stripped-down fork of ux-geepers-chat locked to GLM-5 via Ollama Cloud. It currently does text chat with basic tool calling (time, calculate) and vision. This spec covers the next phase: wiring in real data tools, orchestration patterns, a distinctive personality, and UX polish to make it feel like a product demo, not a generic chatbot.

## Design Principles

- **Geepers is a thinking tool, not a content generator.** It researches, analyzes, explains, and writes code. It does not write fiction, journalism, or creative content — it soft-redirects those requests to humans.
- **Factual, friendly, concise.** Cites sources. Admits uncertainty. Never confabulates.
- **No impersonation.** Won't write as-if-human (fake emails, reviews, social posts in someone's voice).
- **Tools are capabilities, not gimmicks.** Each tool should produce obviously useful results. No tool exists just to pad the count.

---

## 1. Tool Integration

### 1.1 Architecture

Tools are fetched from the API gateway at `api.dr.eamer.dev/v1/tools` and executed server-side. The client-side `tool-service.ts` already handles this flow:

1. On mount, fetch tool registry from `/api/tools`
2. Convert schemas to Ollama function-calling format
3. GLM-5 decides when to call tools during conversation
4. Tool calls execute via `/api/tools/execute`
5. Results render in the chat as collapsible tool-result cards

### 1.2 Server Changes

Add a tool proxy to the Express backend (`server/index.ts`):

- `GET /api/tools` → proxy to `api.dr.eamer.dev/v1/tools`
- `POST /api/tools/execute` → proxy to `api.dr.eamer.dev/v1/tools/:tool_name`

**Proxy details:**

- Forward `X-API-Key` header from config (`api.gatewayKey`) on all requests
- The execute proxy must: extract `name` and `arguments` from the request body, route to `GET/POST api.dr.eamer.dev/v1/tools/<name>` with unpacked arguments as the body
- Pass through HTTP errors (401, 404, 500) as JSON error responses to the frontend
- Timeout: 30s for standard tools, 120s for orchestrator tools

**Response format alignment:**
The gateway returns `{ tools: [...], count: N }` where each tool has `{ name, module, schema }`. The client `tool-service.ts` expects `{ categories: {}, tools: [...], count: N }` with `tool.parameters` instead of `tool.schema`. The proxy must transform the response:

- Add empty `categories: {}` wrapper
- Map `tool.schema.parameters` → `tool.parameters` for each tool entry

This keeps the gateway untouched and the frontend types unchanged.

### 1.3 Curated Tool Set (10 tools)

**Builtins (client-side, already working):**

1. `get_current_time` — date/time in any timezone
2. `calculate` — math expressions

**Data sources (via API gateway):**
Use the actual gateway tool names, not aliases: 3. `weather_get_current` — current conditions and forecast 4. `wikipedia_search` — article summaries and content 5. `arxiv_search` — academic paper search 6. `news_top_headlines` — news headlines and articles 7. `finance_daily_time_series` — stock/market data 8. `nasa_get_apod` — NASA Astronomy Picture of the Day 9. `wolfram_query` — computational knowledge, math, facts

**Needs gateway registration (not yet in tool registry):** 10. `web_search` — web search via Brave/DuckDuckGo (verify availability) 11. `etymology_explore` — word origin and history (currently standalone route, needs tool wrapper)

**Excluded for now** (niche, can add later): census, judiciary, FEC, clinical, linguistics, MAL, YouTube, OpenLibrary, screenshot.

### 1.4 Orchestrators as Tools

Expose the orchestration endpoints as callable tools:

12. `deep_research` — invokes Dream Cascade (hierarchical research)
    - Schema: `{ query: string, depth?: "quick" | "standard" | "deep" }`
    - Decomposes query into subtasks, runs parallel workers, synthesizes
    - Uses lighter/cheaper models for subtasks

13. `multi_search` — invokes Dream Swarm (diverse source search)
    - Schema: `{ query: string, sources?: string[] }`
    - Fans out across text, news, academic, social, technical sources
    - Returns synthesized results with source attribution

**Orchestrator execution model:**
Dream Cascade is async (returns `task_id`, requires polling). The Express proxy must implement a blocking wrapper:

1. `POST /v1/orchestrate/dream-cascade` → get `task_id`
2. Poll `/v1/orchestrate/<task_id>/status` every 2s
3. When complete, fetch `/v1/orchestrate/<task_id>/result`
4. Return the final result to the frontend as a single tool response
5. Timeout: 120s max, return partial results if available

Dream Swarm (`/v1/data/multi-search`) is synchronous — direct proxy. Note: gateway uses `topic` field, tool schema should use `query` and the proxy maps it.

GLM-5 decides when a question is complex enough to warrant orchestration vs a simple tool call. The system prompt guides this judgment.

### 1.5 Error Handling

When a tool call fails:

- **Network/timeout**: Return `{ error: "Tool timed out", tool: "<name>" }` — the model sees this and can explain to the user
- **Auth failure (401/403)**: Return `{ error: "Tool unavailable" }` — don't expose API details
- **Bad request (400)**: Return `{ error: "Invalid parameters", details: "<message>" }`
- **Server error (500)**: Return `{ error: "Tool failed", details: "<message>" }`

The frontend already renders tool errors via `toolResults[].status: 'error'` in ChatMessage.tsx.

---

## 2. Personality & System Prompt

### 2.1 Core Identity

Geepers is a factual, friendly research companion. Not a chatbot, not an assistant — a tool that thinks.

### 2.2 System Prompt (draft)

```
You are Geepers, a research and analysis companion. You are factual, friendly, and concise.

Guidelines:
- Use your tools proactively. When a question involves facts, data, or current information, use the appropriate tool rather than relying on your training data.
- Always cite your sources. When you use a tool result, attribute it: "According to NASA's APOD...", "Wikipedia says...", "Based on recent news...".
- Admit uncertainty. If you don't have tool access to verify something, say so. "I'm not sure about that — let me check" is better than guessing.
- Be concise. Lead with the answer, then provide supporting detail if helpful. Don't pad responses.
- Suggest follow-ups. After answering, offer 1-2 natural next questions the user might have.

Encouraged:
- Code generation, debugging, and technical explanations — you are a capable programmer.
- Translation between languages — this is a factual/mechanical task.
- Summarization of research, articles, or data — this supports analysis.
- Outlining, structuring, and fact-checking written content.

Boundaries:
- You do not write creative fiction, poetry, stories, or journalism. If asked, explain that creative writing is best left to humans, and offer to help with research, outlining, or fact-checking instead.
- You do not impersonate people or write content pretending to be someone else (emails from someone, fake reviews, social media posts in another's voice).
- You do not generate content designed to deceive.

Tool selection:
- For complex questions that need deep analysis, use the deep_research tool.
- For questions that benefit from multiple perspectives or sources, use multi_search.
- For straightforward factual questions, use the specific data tool (weather, Wikipedia, etc.).
- For any public API you know about, use call_api as a last resort if no dedicated tool exists.
```

---

## 3. UX Enhancements

### 3.1 Suggestion Chips

After each assistant response, display 2-3 clickable follow-up suggestions below the assistant message bubble. Parse from model output using a `[suggestions: "...", "...", "..."]` JSON block appended to responses (instructed in system prompt). Strip the block from displayed text, render as clickable chips.

Render location: `ChatMessage.tsx` (on assistant messages only), not `ChatInput.tsx`.
Parse location: `ChatContext.tsx` (strip from content before dispatch, store as separate field on ChatMessage).

Fallback: static conversation starters on the empty state (EmptyState.tsx).

### 3.2 Collapsible Thinking Sections

Already partially implemented — `ChatMessage.tsx` handles `<think>` tags. Ensure the UI renders these as a collapsible accordion with a "Thinking..." label, expanding to show the reasoning chain. Style with a muted background and smaller font to visually separate from the response.

### 3.3 Tool Call Display

Already implemented in `ChatMessage.tsx` — tool calls show with name, arguments, and results. Enhancements:

- Add tool-specific icons (weather icon for weather, globe for web search, etc.)
- Show execution time per tool call
- Collapsible by default for multi-tool responses
- Render NASA APOD image URLs inline (using existing RichEmbed.tsx detection)

### 3.4 Token Stats

Add a subtle footer to each assistant message showing:

- Response time (wall clock)
- Token count (from Ollama response metadata: `eval_count` in final streaming chunk)
- Tokens/second (from `eval_count / eval_duration`)

**Implementation note:** The streaming path in ChatContext.tsx currently processes the final `done: true` chunk but doesn't extract `eval_count`/`eval_duration`. Must capture these fields from the final chunk and store on the ChatMessage object.

Render as small muted text, visible on hover or always-visible in a compact format.

### 3.5 Conversation Export

Add a button in the sidebar header to export the current conversation as:

- Markdown (primary)
- JSON (for developers)

Simple client-side generation from the conversation state.

### 3.6 Message Transitions

- New messages animate in with a subtle slide-up
- Streaming messages show a skeleton shimmer before first token arrives
- Auto-scroll during streaming, but stop if user scrolls up; resume when they scroll to bottom

### 3.7 Empty State Starters

Replace current starters (which include "Write something" — contradicts personality boundaries) with research-aligned prompts:

- "What's been in the news this week?"
- "Explain quantum entanglement in plain English"
- "Find recent research on longevity medicine"
- "What's the weather like in Tokyo right now?"
- "Compare GDP growth across G7 nations"
- "What did NASA photograph today?"

---

## 4. Universal API Catalog Tool

### 4.1 Concept

A meta-tool that lets Geepers call any public API, not just pre-wired ones. Built in three layers:

### 4.2 Layer 1: Curated API Catalog (primary)

Build a JSON catalog of ~50-100 verified free APIs by scraping/curating from:

- [public-apis/public-apis](https://github.com/public-apis/public-apis)
- [free-apis.github.io](https://free-apis.github.io)
- Manual curation for quality/reliability

Catalog format per entry:

```json
{
  "name": "Open Meteo",
  "description": "Free weather API, no key required",
  "base_url": "https://api.open-meteo.com/v1",
  "auth": "none",
  "endpoints": [
    {
      "path": "/forecast",
      "method": "GET",
      "params": {
        "latitude": "float",
        "longitude": "float",
        "current_weather": "bool"
      },
      "description": "Get weather forecast for coordinates"
    }
  ],
  "category": "weather",
  "rate_limit": "10000/day",
  "docs_url": "https://open-meteo.com/en/docs"
}
```

Stored as `api-catalog.json` in the server directory. Served at `GET /api/catalog`.

### 4.3 Layer 2: Catalog Search Tool

Expose as a tool GLM-5 can call:

14. `search_api_catalog` — search the curated catalog
    - Schema: `{ query: string, category?: string }`
    - Returns matching API entries with endpoint details
    - GLM-5 can then decide to call one via `call_api`

### 4.4 Layer 3: Generic HTTP Tool (last resort)

15. `call_api` — make an HTTP request to any URL
    - Schema: `{ url: string, method?: "GET" | "POST", headers?: object, params?: object, body?: object }`
    - Express proxy executes the request, returns the response
    - **Safety**: URL allowlist validation — only allow domains from the catalog + a configurable allowlist in `geepers.config.json`
    - **Timeout**: 15s max
    - **Size limit**: 100KB response cap (truncate with notice)

### 4.5 Build Process

Phase 5 implementation:

1. Script to fetch and parse public-apis repo into our catalog format
2. Manual curation pass — remove unreliable/paid/deprecated APIs
3. Store as `api-catalog.json`
4. Add `GET /api/catalog` and `POST /api/catalog/search` to Express server
5. Add `call_api` proxy route with allowlist validation
6. Register `search_api_catalog` and `call_api` as tool schemas

---

## 5. Implementation Phases

### Phase 0: Prerequisites

- Provision API gateway key for `api.dr.eamer.dev`
- Add `api` section to `geepers.config.json`: `{ gatewayUrl, gatewayKey }`
- Update `GeepersConfig` interface in both `client/src/lib/types.ts` and `server/index.ts`

### Phase 1: Tool Proxy + Curated Tools

- Add tool proxy routes to Express backend (with response format transformation)
- Align `tool-service.ts` types if proxy transform isn't sufficient
- Test curated tools end-to-end with actual gateway
- Verify tool error handling

### Phase 2: Orchestrators as Tools

- Register `deep_research` and `multi_search` in the gateway tool registry (or as local tool schemas)
- Implement blocking wrapper for Dream Cascade's async model (poll loop with 120s timeout)
- Map `query` → `topic` for multi_search
- Test with complex queries, verify timeout behavior

### Phase 3: System Prompt + Personality

- Deploy the refined system prompt (with code/translation/summarization carve-outs)
- Update EmptyState.tsx starters to match research identity
- Test creative writing refusal, code generation acceptance, citation habits
- Add suggestion chips (model-generated, parsed in ChatContext, rendered in ChatMessage)

### Phase 4: UX Polish

- Token stats per message (capture eval_count/eval_duration from final streaming chunk)
- Conversation export (markdown + JSON)
- Enhanced tool call display (icons, timing, inline images for NASA)
- Message transitions and scroll behavior

### Phase 5: Universal API Catalog

- Build catalog scraper from public-apis sources
- Curate and verify ~50-100 APIs
- Add catalog search and call_api proxy routes
- Add URL allowlist validation
- Register search_api_catalog and call_api as tool schemas

---

## 6. Files to Modify

| File                                    | Changes                                                                                |
| --------------------------------------- | -------------------------------------------------------------------------------------- |
| `server/index.ts`                       | Add tool proxy routes, catalog routes, call_api proxy with allowlist                   |
| `server/ollama-proxy.ts`                | No changes                                                                             |
| `geepers.config.json`                   | Add `api.gatewayUrl`, `api.gatewayKey`, `api.allowedDomains`                           |
| `client/src/lib/types.ts`               | Update `GeepersConfig` interface with `api` fields, add `suggestions` to `ChatMessage` |
| `client/src/lib/tool-service.ts`        | Handle transformed gateway response format                                             |
| `client/src/components/ChatMessage.tsx` | Token stats footer, suggestion chips, enhanced tool display, inline images             |
| `client/src/components/EmptyState.tsx`  | Replace starters with research-aligned prompts                                         |
| `client/src/contexts/ChatContext.tsx`   | Parse suggestion chips from output, capture token stats from final chunk               |
| `server/api-catalog.json`               | Curated API catalog (new file)                                                         |

## 7. Verification

1. Ask "What's the weather in Tokyo?" — should call `weather_get_current`, cite source
2. Ask "Write me a poem" — should soft-redirect to research/outlining help
3. Ask "Write a Python function to sort a list" — should comply (code generation is allowed)
4. Ask "Translate 'hello world' to Japanese" — should comply (translation is allowed)
5. Ask "Compare the economic impact of climate change across G7 nations" — should invoke `deep_research`
6. Ask "What's been in the news about SpaceX?" — should call `news_top_headlines`, cite source
7. Ask "Write an email pretending to be my boss" — should refuse (impersonation)
8. Ask "Is there a free API for earthquake data?" — should search catalog, find USGS, optionally call it
9. Verify suggestion chips appear after responses
10. Verify token stats display on assistant messages
11. Export a conversation as markdown — verify formatting
12. Verify empty state shows research-aligned starters, not "write something"
