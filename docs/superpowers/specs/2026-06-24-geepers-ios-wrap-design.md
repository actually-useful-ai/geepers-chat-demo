# Geepers iOS App — Capacitor Web-Wrap Design

**Date:** 2026-06-24
**Status:** Shipped, partially superseded — the "call the hosted backend for chat" decision was replaced in July 2026 by native-first Apple Foundation Models with opt-in Geepers Cloud. See `PROJECT_PLAN.md` and `README.md` for current behavior.
**Scope:** Bootstrap — a launching, functional iOS app in the Simulator and a device build target. No App Store metadata yet.

## Goal

Ship the existing Geepers Chat web app (`geepers-chat-demo`, the reference implementation behind geepers.ai) as a native iOS app by wrapping the React SPA in Capacitor, without forking the web codebase. iOS-first, Android-ready.

## Decisions (locked)

| Decision                  | Choice                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| Wrap mode                 | Bundle the built SPA locally (`capacitor://localhost`); call the hosted backend for chat + tools |
| Platforms                 | iOS-first, Android-ready (Capacitor keeps `android/` addable later)                              |
| v1 scope                  | Bootstrap: builds, launches, and works in the iOS Simulator + device build target                |
| App name                  | Geepers                                                                                          |
| Bundle id                 | `ai.geepers.app`                                                                                 |
| Local folder              | `geepers-app` (renamed from `geepers-chat-demo`, per the `-app` = iOS+Android convention)        |
| API origin (mobile build) | `https://dr.eamer.dev/geepers` (verified reachable; see Verification)                            |
| Streaming transport       | Native WKWebView `fetch()` — **not** CapacitorHttp (it buffers and would kill live streaming)    |

## Background: what is being wrapped

- **React 19 SPA** in `client/`, built by Vite to `dist/public` with `base: "/geepers/"`.
- **Express backend** in `server/` (port 3461) that holds the Ollama Cloud credentials and proxies:
  - `/api/ollama/*` — chat, streaming chat, tags, health (Ollama Cloud, DeepSeek-V4-Flash)
  - `/api/tools/*`, `/api/catalog/*`, `/api/brainstorm/*`, `/api/enrich`, `/api/models/*` — tool execution + enrichment via the gateway API (`api.dr.eamer.dev`)
- The backend **must stay server-hosted** — an iOS app cannot bundle a Node server, and the Ollama keys must not ship in the client (the June 9 security commit `a9648f5` specifically stopped leaking the Ollama key). The iOS app is therefore a thin _client_ of the live hosted backend.

## Architecture

```
iOS app (WKWebView, capacitor://localhost)
   ├─ bundled static assets: client build in dist/public  (in-app, offline shell)
   └─ apiUrl("/api/...") ── native fetch ──► https://dr.eamer.dev/geepers/api/...
                                              ├─ Ollama Cloud (SSE chat stream)
                                              └─ Gateway API (tool execution)
```

The bundled SPA is identical to the web build except for two compile-time differences (asset base + API origin), both driven by env/flags — no source fork.

## Component changes

### 1. Hosted backend — CORS (Caddy-only, reuse existing pattern)

The streaming chat request is a non-simple CORS request: it POSTs `Content-Type: application/json` with custom headers `x-backend` / `x-backend-url` (`ollama-client.ts:getProxyHeaders`). A `capacitor://localhost` origin therefore triggers a preflight.

**The Express app sets no CORS itself** — no `cors` dependency, no `Access-Control` anywhere in source. The `Access-Control-Allow-Origin: *` on live responses is added by **Caddy**: the `dr.eamer.dev` site-level `header { }` block (`Caddyfile:1973-1981`) sets `ACAO *` and already clears `Alt-Svc` ("to stabilize EventSource streams" — this origin is pre-tuned for SSE). That block sets `ACAO` only, which is exactly why the preflight currently lacks Methods/Headers. The `/geepers/*` reverse-proxy handler also already has `flush_interval -1` (streaming passthrough).

Fix in Caddy, reusing the full-triplet pattern already present for other handlers (`Caddyfile:1077-1082` Stagehand, `1107-1112` Moria). Add to the `/geepers/*` handler (`Caddyfile:~1888`):

```
Access-Control-Allow-Methods "GET, POST, OPTIONS"
Access-Control-Allow-Headers "Content-Type, x-backend, x-backend-url"
```

`ACAO *` is already inherited from the site block; `OPTIONS /api/*` already returns `200` via Express's default handler (both verified). Apply per Caddy-safety rules: `cp Caddyfile Caddyfile.bak.<ts>` → edit → `caddy validate` → `systemctl reload caddy`. **No app source change, no rebuild, no `sm restart`.** Unblocks native-fetch SSE with **no CapacitorHttp**, preserving token-by-token streaming.

> Note: this is lighter than the original plan (Express middleware + app redeploy). If a self-hosted build ever runs without this Caddy in front, app-level CORS would be needed — out of scope here.

### 2. Client — API origin seam (`client/src/lib/api-base.ts`)

Single seam. Add an optional absolute origin used only by native builds; web builds are unchanged (relative, same-origin):

```ts
const rawBase = import.meta.env.BASE_URL || "/";
const localBase = rawBase.endsWith("/") ? rawBase.slice(0, -1) : rawBase;
// Native/mobile builds set an absolute origin (incl. the /geepers prefix);
// web builds leave it empty and stay same-origin/relative.
const apiOrigin = import.meta.env.VITE_API_ORIGIN ?? "";
export const API_BASE = apiOrigin || localBase;
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
```

With `VITE_API_ORIGIN=https://dr.eamer.dev/geepers`, `apiUrl("/api/ollama/chat/stream")` → `https://dr.eamer.dev/geepers/api/ollama/chat/stream` (verified-working URL).

### 3. Client — mobile build mode

A dedicated build invocation for the app bundle:

- `base: "./"` in Vite (relative asset paths — required under `capacitor://localhost`; the default `/geepers/` base would 404 every asset).
- `VITE_API_ORIGIN=https://dr.eamer.dev/geepers`.
- Output stays `dist/public` → Capacitor `webDir`.

Asset base and API origin are decoupled, so this does not affect the hosted web build.

### 4. Client — connection defaults

`OllamaClient`'s constructor defaults to a local backend (`mlx` @ `http://localhost:8080`). The mobile build must boot in the same cloud/gateway connection mode the live geepers.ai client uses, so requests route to the hosted server's configured Ollama Cloud backend rather than a non-existent localhost. Mirror the hosted demo's default settings; do not ship the localhost default in the app.

### 5. Capacitor scaffolding (new, committed to the repo)

- `capacitor.config.ts`: `appId: "ai.geepers.app"`, `appName: "Geepers"`, `webDir: "dist/public"`, `loggingBehavior: "production"`, `SplashScreen` configured like the sibling apps (`launchAutoHide: false`, hidden from JS after mount). **CapacitorHttp NOT enabled.**
- `ios/` Capacitor iOS shell. Project kept Android-capable (`android/` added in a later pass).
- Minimal plugins: `@capacitor/splash-screen`, `@capacitor/status-bar`. No custom native plugins for v1.
- `package.json` scripts: `cap:build` (mobile vite build + `npx cap sync ios`), `cap:open` (`npx cap open ios`).

## Build / run flow

```
pnpm install
pnpm cap:build        # vite build (base ./, VITE_API_ORIGIN set) + cap sync ios
pnpm cap:open         # open ios/App in Xcode
# Run on iOS Simulator → streaming chat + tools hit live dr.eamer.dev/geepers
```

Acceptance for bootstrap: app launches in the Simulator, the chat streams token-by-token, at least one tool call (e.g. weather) executes and renders in the reference panel.

## Out of scope for v1

- App Store metadata, app icon / splash artwork, privacy nutrition label, screenshots, TestFlight.
- On-device Foundation Models. Geepers is inherently cloud-tool-driven (live data tools + cloud model); on-device LLM does not fit, unlike CYOA / Idea Tiles.
- Android build (`android/` added later; project stays capable).
- Universal Links / deep linking.

## Risks & open items

1. **GitHub push access.** beast's `lukeslp` token cannot push to the private `actually-useful-ai/geepers-chat-demo`. Local commits + the `dreamer` remote work for bootstrap; pushing to GitHub origin is a separate access fix (not blocking).
2. **Caddy reload coupling.** Streaming cross-origin needs the Caddy CORS lines (§1) live before device/Simulator testing — a `caddy validate` + `systemctl reload caddy`, no app rebuild. Follow the Caddy-safety rules (backup, validate, reload).
3. **API origin confirmation.** `https://dr.eamer.dev/geepers` is verified; confirm `https://geepers.ai` also serves the API cleanly (Cloudflare path mapping) if we later prefer the brand domain in the binary.
4. **Streaming read path.** `streamChat` reads `res.body` as a stream; ensure no global fetch shim (CapacitorHttp) intercepts it. Verify live streaming on a physical device, not just Simulator.

## Verification already performed

- `OPTIONS https://dr.eamer.dev/geepers/api/ollama/chat` with `Origin: capacitor://localhost` + `Access-Control-Request-Method: POST` → **HTTP 200**, `access-control-allow-origin: *`, but only a bare `Allow: POST,GET,HEAD` (no CORS methods/headers) — confirming the preflight gap that item 1 fixes.
- Single API seam confirmed: every call routes through `apiUrl()` in `client/src/lib/api-base.ts`.
- Streaming endpoint confirmed: `client/src/lib/ollama-client.ts:streamChat` POSTs JSON to `/api/ollama/chat/stream` and reads a streamed body.
