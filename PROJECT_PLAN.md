# Geepers Project Plan

## Current objective

Ship the native Geepers app as a focused Apple Intelligence chat:

- Apple Foundation Models generates responses on device by default.
- Geepers Cloud remains an explicit option.
- Automatic cloud fallback requires user opt-in.
- The iOS interface does not expose web backend or provider controls.

The web demo keeps its existing backend discovery and model controls.

## Architecture

### Native iOS

1. React sends text through the Capacitor `FoundationModels` bridge.
2. `FoundationModelsPlugin.swift` creates a `LanguageModelSession`.
3. `GeepersTools.swift` provides grammar-constrained weather, Wikipedia, arXiv, and news tools.
4. If the user chooses Geepers Cloud, the client calls `/api/cloud/chat`.
5. Express chooses the cloud provider/model and attaches the gateway credential.

Geepers keeps conversation text on device unless the user selects Geepers Cloud or enables cloud fallback. When users enable Tool Use, live queries can still leave the device.

### Web

The browser build keeps the existing Ollama-compatible routing, model discovery, tool orchestration, brainstorm mode, and voice features.

## Completed

- Restored the native two-option response model.
- Disabled automatic cloud fallback by default.
- Removed Ollama health and model discovery from the native startup path.
- Moved cloud provider selection and credentials behind the Express server.
- Added readable On Device and Geepers Cloud provenance labels.
- Hid image upload on native until the chat path supports image input.
- Added Apple Intelligence availability refresh when the app returns to the foreground.
- Deployed the committed Express/web build as an immutable drummer release.
- Restored `geepers.ai`, `/geepers/`, and `/io/chat/` to the same port-3461
  service; the previous fleet-admin tunnel target remains running separately.
- Issued a dedicated gateway key for Geepers Cloud and verified the Capacitor
  preflight plus a real non-streaming cloud response.
- Built, installed, and launched the iOS app on an iOS 26.5 simulator.
- Made interrupted cloud streams fail explicitly and vendored Capacitor for
  offline builds.
- Hardened `/api/tools/execute` against path traversal (tool names are now
  validated and URL-encoded before reaching the gateway).
- Split the shared rate limiter into chat, voice, and auxiliary buckets so a
  voice turn no longer consumes four chat-bucket requests.
- Cloud daily quota now counts only requests the gateway accepted, so upstream
  outages no longer burn user-facing quota.
- Stop now preserves whatever text already streamed instead of replacing it
  with "[Stopped]".
- Applied the Figma Make prototype as the shared visual/interaction target:
  compact warm history rail, centered model/source chip, spacious transcript,
  coral message accents, elevated composer, and refined empty/settings states.
- Added a skip link, larger recurring touch targets, visible focus treatment,
  reduced-motion and increased-contrast support, forced-colors safeguards, and
  a mobile-first closed history drawer.
- Made References persistently reachable on mobile and upgraded its bottom
  sheet with focus entry/trapping/restoration, inert background content,
  touch-safe scrolling, and explicit expand/collapse/close controls.
- Added an always-visible Chat/Grid selector and a keyboard/switch-accessible
  “Merge with…” tile picker alongside drag and long-press brainstorm merging.
- Fixed the native empty state so On Device chat can start without depending on
  the web backend connection flag.

## Verification

- `pnpm check`
- `pnpm build`
- `pnpm cap:build`
- Generic iOS Simulator build through the shared `Geepers` scheme
- Browser startup APIs and console checks on all hosted aliases
- `POST /api/cloud/chat` from `Origin: capacitor://localhost`
- Ollama Cloud health/model discovery

## Outstanding

- Test Apple Intelligence on a physical iOS 26 device.
- Test cloud-selected and cloud-fallback UI flows on a physical device.
- Confirm native tool calls on device.
- Add request-contract tests for `/api/cloud/chat` (pin the SSE done-sentinel
  contract the client expects in `geepers-cloud-client.ts`).
- Port the explicit stream-error frames from `cloud-proxy.ts` to
  `/api/ollama/chat/stream`, which still ends interrupted streams silently.
- Consider routing native tool lookups through `/api/tools/execute` so the
  `VITE_DREAMER_API_KEY` no longer ships inside the iOS bundle.
- Move the process-local daily quota to shared storage if the server gains multiple workers.
- Decide whether image chat belongs in a later Geepers Cloud release.
- Ollama Cloud chat is currently returning its account-level weekly quota error;
  the web deployment and model discovery are correct, but that upstream account
  needs additional usage or its weekly reset.
