# Geepers

Research companion with tool calling. Ask a question, it looks things up and cites sources.

This repository contains two related builds:

- **Geepers for iOS** uses Apple Intelligence on device by default. Geepers Cloud is an explicit option.
- **Geepers Chat Demo** is the web reference implementation for [**@geepers/chat**](https://www.npmjs.com/package/@geepers/chat). It runs through the hosted web backend and streams responses in real time.

**Live demo**: [geepers.ai](https://geepers.ai/). Compatibility aliases remain
at [dr.eamer.dev/geepers/](https://dr.eamer.dev/geepers/) and
[dr.eamer.dev/io/chat/](https://dr.eamer.dev/io/chat/).

## What it does

You type a question. The model decides which tools to use (weather, Wikipedia, arXiv, GitHub, news, stocks, NASA, census data, YouTube, web search, and more), fetches the data, and synthesizes an answer with citations.

Tool results feed into a **References panel** that organizes findings into topic clusters, cross-references related results, and lets you pin items to keep them in the model's context. On mobile, the focus-managed bottom sheet supports drag gestures plus explicit expand, collapse, and close controls.

Also supports a **brainstorm mode**: a hex-grid mind map where each tile expands into related concepts via LLM generation. Drag any tile onto another to fuse them into a single LLM-synthesized hex (long-press on mobile), or use the keyboard-accessible **Merge with…** picker. Recursive tool chaining up to 5 rounds, Research mode (deep multi-agent analysis), and Search mode (parallel multi-source search).

The shared interface uses a warm, paper-like shell with a compact chat-history
rail, a persistent model/source chip, a spacious reading column, an elevated
composer, and responsive reference/settings trays. The same interaction model
works with keyboard and switch input, preserves visible focus, respects reduced
motion and increased-contrast preferences, and keeps recurring controls in
stable positions for motor planning.

## iOS inference and privacy

The native app presents two choices:

- **On Device** is the default. Apple Foundation Models generates the response locally.
- **Geepers Cloud** sends the conversation to the hosted Geepers model. Its chat path exposes neither a provider picker nor the cloud gateway credential.

Automatic cloud fallback starts off. A user can select Geepers Cloud directly or enable fallback in Settings. If fallback stays off and Apple Intelligence is unavailable, Geepers asks the user to choose instead of silently uploading the message.

Tool use is separate from response generation. With Tool Use enabled, weather, Wikipedia, arXiv, and news queries may go to the Geepers data API even while Apple Intelligence writes the response on device.

Build the native bundle with:

```bash
pnpm cap:build
pnpm cap:open
```

The iOS project requires iOS 26 for Apple Foundation Models. Older or ineligible devices can use Geepers Cloud when the server has a gateway credential.

## Quick start

```bash
git clone https://github.com/actually-useful-ai/geepers-chat-demo.git
cd geepers-chat-demo
pnpm install
```

Copy the example config and fill in your credentials:

```bash
cp geepers.config.example.json geepers.config.json
```

Edit `geepers.config.json`:

```json
{
  "ollama": {
    "url": "https://ollama.com",
    "model": "deepseek-v4-flash",
    "keyId": "your-ollama-cloud-key-id",
    "keySecret": "your-ollama-cloud-key-secret"
  },
  "app": {
    "systemPrompt": "You are Geepers, a research companion.",
    "enableTools": true
  },
  "api": {
    "gatewayUrl": "https://api.dr.eamer.dev",
    "gatewayKey": "your-gateway-key"
  }
}
```

For local Ollama instead of cloud, set `url` to `http://localhost:11434` and leave `keyId`/`keySecret` empty.

### Development

```bash
pnpm dev          # Vite dev server (client, proxies /api to :3461)
pnpm dev:server   # Express server with hot reload
```

### Production

```bash
pnpm build        # Build client (Vite) + server (esbuild) into dist/
pnpm start        # Run from dist/
```

The server runs on port 3461 by default.

The release script at `tools/deploy-drummer.sh` requires `GEEPERS_REMOTE`
(the SSH destination) and defaults `GEEPERS_RELEASE_ROOT` to
`/srv/geepers-chat-demo`. The systemd unit in `deploy/` is an example using a
`geepers` service account and `/etc/geepers-chat-demo.env`. Adapt its account,
paths, and Node executable to the target host before using the script; keep
its working directory consistent with the release root.

A packaged release needs `dist/`, production dependencies, configuration, and
`server/api-catalog.json` alongside `dist/`. The release script copies the
catalog and checks that it is a nonempty JSON array before activating a release.
It retains the previous release and restores it if the deployment health checks
fail.

## Environment variable overrides

These override values in `geepers.config.json`:

| Variable                       | Overrides                                |
| ------------------------------ | ---------------------------------------- |
| `OLLAMA_URL`                   | `ollama.url`                             |
| `OLLAMA_MODEL`                 | `ollama.model`                           |
| `OLLAMA_KEY_ID`                | `ollama.keyId`                           |
| `OLLAMA_KEY_SECRET`            | `ollama.keySecret`                       |
| `GATEWAY_URL`                  | `api.gatewayUrl`                         |
| `GATEWAY_KEY`                  | `api.gatewayKey`                         |
| `GEEPERS_CLOUD_PROVIDER`       | Server-side Geepers Cloud provider       |
| `GEEPERS_CLOUD_MODEL`          | Optional server-side Geepers Cloud model |
| `GEEPERS_CLOUD_DAILY_REQUESTS` | Per-process daily cloud request cap      |
| `GEEPERS_ALLOWED_ORIGINS`      | Extra comma-separated cloud CORS origins |

## Architecture

React 19 talks to an Express backend for hosted web inference, tools, and the optional native cloud route.

```
Browser → Express (port 3461) → Hosted web model
                               → Gateway API (tool execution)

iOS → Apple Foundation Models (default, on device)
    → Express /api/cloud/chat (optional) → fixed server-side cloud model
    → Gateway data APIs (only when live tools run)
```

The `/api/cloud/chat` route accepts chat messages and generation limits. Express supplies the gateway key and chooses the provider/model from server environment variables. Native clients cannot override them.

The cloud route allows `capacitor://localhost`, local development, and the production Geepers origins. Add deployments with `GEEPERS_ALLOWED_ORIGINS`; the route does not use wildcard Cross-Origin Resource Sharing (CORS).

### Server modules

| Module                | Route                         | Purpose                                  |
| --------------------- | ----------------------------- | ---------------------------------------- |
| `ollama-proxy.ts`     | `/api/ollama/*`               | Proxies chat, tags, models to Ollama     |
| `cloud-proxy.ts`      | `/api/cloud/chat`             | Fixed Geepers Cloud relay                |
| `tools-proxy.ts`      | `/api/tools/*`                | Tool schemas + execution relay           |
| `catalog-routes.ts`   | `/api/catalog/*`              | API catalog search + generic HTTP proxy  |
| `brainstorm-proxy.ts` | `/api/brainstorm/*`           | Hex grid tile generation via LLM         |
| `enrich.ts`           | `/api/enrich`, `/api/presets` | Tool result enrichment + dynamic presets |
| `model-discovery.ts`  | `/api/models/*`               | Multi-backend model discovery            |

### Client architecture

| File                                     | Purpose                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `contexts/ChatContext.tsx`               | State management, recursive tool chain, streaming, cluster/plan actions |
| `lib/foundationModelsPlugin.ts`          | Capacitor bridge for on-device Apple Foundation Models                  |
| `lib/geepers-cloud-client.ts`            | Optional app-owned cloud chat client                                    |
| `lib/ollama-client.ts`                   | SSE streaming client for Ollama                                         |
| `lib/tool-service.ts`                    | Builtin tools + remote tool execution                                   |
| `lib/tool-meta.ts`                       | Tool icons, colors, labels                                              |
| `lib/topic-clustering.ts`                | Groups reference items into topic clusters                              |
| `lib/dynamic-presets.ts`                 | Context-aware suggestion generation                                     |
| `components/tool-renderers/`             | Shared visual renderers for structured data (weather, stocks, etc.)     |
| `components/tool-renderers/ToolCard.tsx` | Unified tool card with full/compact adaptive modes                      |
| `components/ChatMessage.tsx`             | Message rendering with adaptive tool dedup                              |
| `components/ReferencePanel.tsx`          | Magic panel with topic clusters and pinning                             |
| `components/PlansCluster.tsx`            | Plan items with add/edit/pin/complete                                   |
| `components/ui/BottomSheet.tsx`          | Mobile draggable bottom sheet (framer-motion)                           |

## Available tools

Tool categories surfaced through the chat UI:

- **Weather**: current conditions, forecasts, alerts
- **Wikipedia**: search, summaries, full articles
- **arXiv**: paper search
- **Semantic Scholar**: academic paper search
- **News**: top headlines, search
- **Finance**: stock quotes, crypto prices, forex
- **GitHub**: repo search, code search, issues
- **NASA**: APOD, Mars rover photos, Earth imagery
- **Census**: population estimates, ACS data
- **YouTube**: video search, channel stats
- **Web Archive**: Wayback Machine snapshots
- **Orchestrators**: deep research (multi-agent), multi-search (parallel)
- **Builtins**: time, calculator, geolocation

The exact tool list resolves at runtime: `server/tools-proxy.ts` ships hand-curated schemas for the most-used tools, and `/api/call` falls back through the gateway catalog for anything else the gateway exposes.

## The @geepers ecosystem

This demo is one piece of a larger toolkit:

### npm: @geepers/chat

Drop-in chat widget for any web page. Framework-agnostic, 9 providers, streaming.

```bash
npm install @geepers/chat
```

```javascript
import { ChatUI } from "@geepers/chat";
const chat = new ChatUI("#app", {
  gateway: "https://api.dr.eamer.dev/v1",
  apiKey: "sk_...",
  provider: "anthropic",
});
```

Or use `ChatCore` for headless mode (no DOM, just state + events).

[npm](https://www.npmjs.com/package/@geepers/chat) | [GitHub](https://github.com/lukeslp/geepers-chat)

### PyPI: geepers-chat

One command to run the full chat UI locally. Detects your API keys from environment variables, spins up a Flask server, opens the browser.

```bash
pip install geepers-chat
export ANTHROPIC_API_KEY=sk-ant-...
python -m geepers_chat
```

Supports 18 providers via [geepers-kernel](https://pypi.org/project/geepers-kernel/). Also works in gateway mode if you don't have provider keys.

[PyPI](https://pypi.org/project/geepers-chat/) | [GitHub](https://github.com/lukeslp/geepers-chat)

## Testing

```bash
pnpm check        # TypeScript type-checking
pnpm lint         # Prettier format check
pnpm lint:fix     # Auto-format
pnpm run ci       # check + lint combined
pnpm cap:build     # Build and sync the native Capacitor bundle
```

Manual testing:

1. Send a chat message, confirm streaming response
2. Ask about weather in a city, confirm tool call + synthesis
3. Switch to Research mode, ask a question, confirm streaming synthesis
4. Check the reference panel shows tool results

## Current limits

- Hosted chat and live tools need network access and configured services.
- Apple Foundation Models requires an eligible device with Apple Intelligence
  available. Physical-device testing of native chat, fallback, and tools remains
  on the project plan.
- Native tools currently use a build-time gateway key. Keep credentials out of
  distributed app builds; routing these requests through the backend remains
  unfinished.
- The cloud daily request cap is process-local and is not shared across workers.
- The iOS project currently depends on checked-in binary frameworks. Resolving
  those dependencies reproducibly and restoring upstream notices remain open.

## License

MIT. See [LICENSE](LICENSE).

The iOS project includes third-party Capacitor and Cordova frameworks in
`ios/App/Vendor/capacitor-swift-pm`, plus the Capacitor App and Splash Screen
plugins in `ios/App/Vendor/CapacitorApp` and
`ios/App/Vendor/CapacitorSplashScreen`. The plugins include their own MIT
licenses. Cordova headers reference Apache-2.0 and a NOTICE file; the vendored
framework package is missing its accompanying upstream license and notice
files. The repository's MIT license does not replace those upstream terms.

## Hosted-demo policies

If you use the hosted demo at `geepers.ai` or `dr.eamer.dev/geepers/`, these apply (self-hosters set their own):

- [Privacy Policy](PRIVACY.md)
- [Terms of Service](TERMS.md)
- [Acceptable Use](ACCEPTABLE_USE.md)
