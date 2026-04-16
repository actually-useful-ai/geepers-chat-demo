# CLAUDE.md — Geepers Chat Demo

## Project Overview

Geepers Chat Demo is a full-stack AI research companion. A React 19 frontend talks to an Express backend that proxies requests to LLM backends (Ollama Cloud, MLX-LM, llama.cpp, LM Studio). The AI model decides which tools to call from 23+ data sources, streams answers with citations, and displays results in a rich reference panel.

This is a reference implementation for the `@geepers/chat` package. The default model is GLM-5 via Ollama Cloud, with tool execution routed through a gateway API at `api.dr.eamer.dev`.

## Quick Reference

```bash
pnpm install              # Install dependencies (pnpm required)
pnpm dev                  # Vite dev server on :5173, proxies /api to :3461
pnpm dev:server           # Express server with hot reload (tsx watch)
pnpm build                # Vite builds client + esbuild bundles server
pnpm start                # Production: node dist/index.js on :3461
pnpm check                # TypeScript type check (tsc --noEmit)
pnpm lint                 # Prettier format check
pnpm lint:fix             # Prettier auto-fix
pnpm ci                   # check + lint (CI pipeline)
```

**Development requires two terminals:** `pnpm dev` (frontend) + `pnpm dev:server` (backend).

## Tech Stack

| Layer    | Technology                                                    |
| -------- | ------------------------------------------------------------- |
| Frontend | React 19, TypeScript (strict), Vite 7, Tailwind CSS 4        |
| UI       | shadcn/ui (New York style), Radix UI primitives, Lucide icons |
| Anim     | Framer Motion                                                 |
| Markdown | Streamdown                                                    |
| Backend  | Express 4, TypeScript, esbuild (production bundle)            |
| Dev      | pnpm, tsx (dev server), Prettier                              |

## Repository Structure

```
geepers-chat-demo/
├── client/                      # Frontend (Vite root)
│   ├── public/                  # Static assets, PWA manifest, service worker
│   └── src/
│       ├── main.tsx             # React entry point
│       ├── App.tsx              # Provider composition (Theme, Chat, PromptChain)
│       ├── index.css            # Tailwind CSS entry + custom theme vars
│       ├── pages/
│       │   └── Home.tsx         # Main layout: sidebar, chat, reference panel
│       ├── components/
│       │   ├── ChatInput.tsx    # Message input with model/settings switcher
│       │   ├── ChatMessage.tsx  # Renders messages, tool calls, suggestions
│       │   ├── Sidebar.tsx      # Conversation list, new chat
│       │   ├── SettingsPanel.tsx # Config: URL, model, temperature, tools
│       │   ├── ReferencePanel.tsx # Right panel: tool results, thinking, images
│       │   ├── PlansCluster.tsx # Plan items with add/edit/complete/pin
│       │   ├── ConnectionStatus.tsx # Health indicator badge
│       │   ├── EmptyState.tsx   # Welcome screen
│       │   ├── ErrorBoundary.tsx # Global error catch
│       │   ├── RichEmbed.tsx    # Image/video/embed rendering
│       │   ├── brainstorm/      # Hex grid mind map (BrainstormCanvas, HexTile)
│       │   ├── tool-renderers/  # Layout-aware tool result cards
│       │   └── ui/              # shadcn/ui primitives (button, dialog, sheet, etc.)
│       ├── contexts/
│       │   ├── ChatContext.tsx   # Core state: conversations, messages, settings
│       │   ├── PromptChainContext.tsx # Cross-component content passing
│       │   └── ThemeContext.tsx  # Dark/light theme (next-themes)
│       ├── hooks/
│       │   ├── useKeyboardShortcuts.ts # Cmd/Ctrl+K, slash, etc.
│       │   ├── useMobile.tsx    # Responsive breakpoint detection (<768px)
│       │   ├── useReferenceItems.ts # Extract tool results/links from messages
│       │   ├── useBrainstormCanvas.ts # Pan/zoom/pointer for hex grid
│       │   └── useBrainstormGeneration.ts # LLM-driven tile expansion
│       └── lib/
│           ├── types.ts         # All shared TypeScript interfaces
│           ├── ollama-client.ts # OllamaClient class (stream, models, backends)
│           ├── tool-service.ts  # Tool registry, execution, built-in math parser
│           ├── tool-meta.ts     # Tool icons, labels, colors
│           ├── tool-formatters.ts # Format results as weather cards, tables, etc.
│           ├── topic-clustering.ts # Group reference items by topic
│           ├── model-router.ts  # Smart model selection (vision, reasoning)
│           ├── dynamic-presets.ts # Context-aware follow-up suggestions
│           ├── hexGrid.ts       # Hex math (axial coords, neighbors)
│           ├── hexConstants.ts  # Hex visual constants
│           ├── api-base.ts      # apiUrl() helper (dev vs prod origin)
│           ├── download.ts      # Export conversation as JSON/Markdown
│           └── utils.ts         # cn() class merger (clsx + tailwind-merge)
├── server/
│   ├── index.ts             # Express app, config loading, route registration
│   ├── types.ts             # GeepersConfig, DiscoveredModel, BackendType
│   ├── ollama-proxy.ts      # /api/ollama/* — proxies chat/tags/health
│   ├── ollama-utils.ts      # URL resolution, auth headers, JSON extraction
│   ├── mlx-adapter.ts       # Ollama <-> OpenAI API format translation
│   ├── tools-proxy.ts       # /api/tools — tool list + execution proxy
│   ├── brainstorm-proxy.ts  # /api/brainstorm — hex tile generation via LLM
│   ├── enrich.ts            # /api/enrich — tool result enrichment
│   ├── catalog-routes.ts    # /api/catalog — API catalog search + HTTP proxy
│   ├── model-discovery.ts   # /api/models/discover — multi-backend scanning
│   ├── model-registry.ts    # Pattern-based model capability detection
│   └── api-catalog.json     # Public API catalog (Open Meteo, ip-api, etc.)
├── docs/                    # Design specs
├── package.json
├── tsconfig.json            # Strict mode, @/* path alias
├── vite.config.ts           # React + Tailwind, /geepers/ base path
├── components.json          # shadcn/ui config
├── .prettierrc              # Formatting rules
└── geepers.config.example.json  # Config template
```

## Architecture

### Data Flow

```
User Input → ChatContext (reducer) → OllamaClient.streamChat()
  → Express /api/ollama/chat → Ollama Cloud (SSE streaming)
  → Tool calls detected → /api/tools/execute → Gateway/built-in APIs
  → Tool results appended → Model continues with context
  → Streaming response rendered in ChatMessage
  → Tool results displayed in ReferencePanel (topic-clustered)
```

### State Management

- **ChatContext** (`contexts/ChatContext.tsx`): Core state via `useReducer`. Holds conversations, messages, settings, models, tool registry, and generation state. Persisted to `localStorage`.
- **PromptChainContext**: Simple queue for cross-component content passing (e.g., sending a tool result to brainstorm mode).
- **ThemeContext**: Dark/light toggle via `next-themes`.
- Reducer actions follow the pattern: `SET_*`, `ADD_*`, `UPDATE_*`, `DELETE_*`, `TOGGLE_*`.

### Server Routing

All API routes are under `/api/*`. A middleware strips the `/geepers/` prefix for compatibility between dev (Vite proxy) and production (reverse proxy).

| Route                    | Module              | Purpose                            |
| ------------------------ | ------------------- | ---------------------------------- |
| `/api/config`            | `index.ts`          | Public config (secrets stripped)    |
| `/api/ollama/*`          | `ollama-proxy.ts`   | Chat, tags, health (SSE streaming) |
| `/api/tools`             | `tools-proxy.ts`    | Tool list                          |
| `/api/tools/execute`     | `tools-proxy.ts`    | Tool execution                     |
| `/api/brainstorm/*`      | `brainstorm-proxy.ts` | Hex tile expand/convert/reflect  |
| `/api/enrich`            | `enrich.ts`         | Tool result enrichment             |
| `/api/catalog`           | `catalog-routes.ts` | API catalog search                 |
| `/api/call`              | `catalog-routes.ts` | Generic HTTP proxy (whitelisted)   |
| `/api/models/discover`   | `model-discovery.ts`| Multi-backend model scanning       |
| `/health`                | `index.ts`          | Uptime check                       |

Rate limits: 30/min on `/api/tools/execute`, `/api/call`, `/api/ollama/chat`, `/api/brainstorm`, `/api/enrich`.

### Multi-Backend Support

Backend selection via `x-backend` request header or config. Supported:

- **Ollama** (cloud or local, port 11434)
- **MLX-LM** (Apple Silicon, port 8080) — uses `mlx-adapter.ts` to translate between Ollama and OpenAI API formats
- **llama.cpp**
- **LM Studio**

## Configuration

Copy `geepers.config.example.json` to `geepers.config.json` and fill in values. Environment variables override file values.

| Env Variable        | Config Path           | Purpose                          |
| ------------------- | --------------------- | -------------------------------- |
| `OLLAMA_URL`        | `ollama.url`          | Ollama endpoint                  |
| `OLLAMA_MODEL`      | `ollama.model`        | Default model name               |
| `OLLAMA_KEY_ID`     | `ollama.keyId`        | Ollama Cloud auth key ID         |
| `OLLAMA_KEY_SECRET` | `ollama.keySecret`    | Ollama Cloud auth secret         |
| `OLLAMA_BACKEND`    | `ollama.backend`      | Backend type (ollama/mlx/etc.)   |
| `GATEWAY_URL`       | `api.gatewayUrl`      | Tool gateway API URL             |
| `GATEWAY_KEY`       | `api.gatewayKey`      | Tool gateway API key             |
| `BRAVE_API_KEY`     | —                     | Brave Search (server-side tools) |
| `PORT`              | —                     | Server port (default: 3461)      |

**Precedence:** environment variables > `geepers.config.json` > defaults.

**Never commit** `geepers.config.json` or `.env` files — they contain secrets.

## Code Conventions

### Formatting (Prettier)

- Double quotes, semicolons, 2-space indent, 80-char line width
- Trailing commas (ES5 style), LF line endings
- `arrowParens: "avoid"`, `bracketSameLine: false`
- Run `pnpm lint:fix` before committing

### TypeScript

- **Strict mode** enabled — no implicit `any`, strict null checks
- Path alias: `@/*` maps to `client/src/*`
- All interfaces defined in `client/src/lib/types.ts` (client) and `server/types.ts` (server)
- Target: ESNext, module resolution: bundler

### React Patterns

- Functional components only (no class components)
- `useReducer` for complex state (ChatContext), `useState` for simple local state
- Custom hooks prefixed with `use*` in `hooks/` directory
- Context providers suffixed with `*Provider`
- Framer Motion for animations (`AnimatePresence`, `motion.div`)
- Responsive design via Tailwind breakpoints + `useMobile()` hook

### Naming

- `camelCase` for functions, variables, hook names
- `PascalCase` for React components, type/interface names
- `SCREAMING_SNAKE_CASE` for constants
- Boolean variables/props: `is*` / `has*` / `enable*` prefix
- Files: `PascalCase.tsx` for components, `camelCase.ts` for utilities/hooks

### Imports

- ESM imports throughout (`"type": "module"` in package.json)
- `@/*` alias for client source imports
- Server imports use relative paths with `.js` extensions (for ESM compatibility)

### Component Organization

- `components/` — Feature components
- `components/ui/` — shadcn/ui primitives (generated, avoid modifying)
- `components/brainstorm/` — Hex grid brainstorm feature
- `components/tool-renderers/` — Tool result display components

## Key Implementation Details

### Streaming Chat

`OllamaClient.streamChat()` in `lib/ollama-client.ts` handles SSE streaming. Responses are read line-by-line from the stream, parsed as JSON, and dispatched to the ChatContext reducer which updates the message in-place.

### Tool System

1. **Tool registry** fetched from `/api/tools` on app load
2. **Built-in client tools** (time, calculator) run locally via `tool-service.ts`
3. **Server tools** (weather, search, finance) executed via `/api/tools/execute`
4. **Gateway tools** proxied through the gateway API with hand-written schemas
5. **Recursive tool chaining**: model can request multiple rounds of tool calls (up to 5 in brainstorm mode)
6. **Tool formatters** in `tool-formatters.ts` and `tool-renderers/` auto-detect result type and render appropriately

### Brainstorm Mode (Hex Mind Map)

An SVG hex grid where each tile is an LLM-generated idea. Users click to expand a tile, which generates 6 neighboring tiles. Uses axial hex coordinates (`q`, `r`) from `lib/hexGrid.ts`. Generation logic in `hooks/useBrainstormGeneration.ts`, API in `server/brainstorm-proxy.ts`.

### Reference Panel

Right-side panel that extracts tool results, thinking blocks, images, and links from the message history (`hooks/useReferenceItems.ts`). Groups them into topic clusters (`lib/topic-clustering.ts`) with pin support. On mobile, renders as a draggable bottom sheet (`components/ui/BottomSheet.tsx`).

## Testing

No automated test suite is configured. Quality is maintained through:

- TypeScript strict mode (catches type errors at compile time)
- `pnpm ci` runs `tsc --noEmit` + `prettier --check`
- Manual testing checklist (from README):
  1. Send a chat message, verify streaming response
  2. Ask about weather, verify tool call + synthesis
  3. Switch to Research mode, verify streaming synthesis
  4. Check reference panel displays tool results

## Common Tasks

### Adding a new tool

1. Add the tool schema to the gateway tools array in `server/tools-proxy.ts`
2. Add meta (icon, label, color) in `client/src/lib/tool-meta.ts`
3. Add a formatter in `client/src/lib/tool-formatters.ts` if the result needs custom rendering
4. Optionally add a rich renderer in `client/src/components/tool-renderers/renderers.tsx`

### Adding a new shadcn/ui component

Use the shadcn CLI: `npx shadcn@latest add <component-name>`. The `components.json` configures output paths.

### Adding a new page or feature

1. Create the component in `client/src/components/` or `client/src/pages/`
2. Add any needed state to `ChatContext.tsx` if global, or use local `useState`
3. Create custom hooks in `hooks/` for reusable logic
4. Add types to `client/src/lib/types.ts`

### Modifying the server

Server modules register routes via `register*()` functions called from `server/index.ts`. Follow the existing pattern: export a `register*` function that takes `(app, config)`.

## Gotchas

- **Base path**: The app runs under `/geepers/` in production. Vite config sets `base: "/geepers/"`. The server strips this prefix via middleware. Asset URLs use `import.meta.env.BASE_URL`.
- **Server imports**: Use `.js` extensions in server-side imports (ESM requirement), even though source files are `.ts`.
- **Config file vs env vars**: Config is loaded once at server start. Env vars override file values. The `/api/config` endpoint returns a sanitized version (no secrets).
- **Rate limiting**: Tool and chat endpoints are rate-limited to 30 requests/minute per IP.
- **No hot module reload for server**: `pnpm dev:server` uses `tsx watch` which restarts the entire process on file changes.
- **shadcn/ui components**: Files in `components/ui/` are generated by shadcn. Avoid modifying them directly unless necessary.
