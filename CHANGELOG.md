# Changelog

## Unreleased

### Security

- Updated Express and its request parser to releases with published security
  fixes.
- Updated the iOS app shell from Capacitor 8.4.1 to 8.7.2, including the bundled
  frameworks. It takes effect in the next iOS build.

### Changed

- Restored Apple Intelligence as the default native response model.
- Replaced native web-provider controls with On Device and Geepers Cloud choices.
- Made automatic cloud fallback opt-in.
- Routed Geepers Cloud through the app server so credentials and provider selection stay server-side.
- Added clear response provenance labels and native availability status.
- Disabled unsupported image attachment controls in the native app.
- Aligned the shared chat shell with the Figma Make interaction target: compact
  history rail, centered model chip, spacious transcript, coral accents,
  elevated composer, and responsive settings/reference surfaces.
- Added a keyboard skip link, larger recurring touch targets, reduced-motion,
  increased-contrast, and forced-colors treatments.
- Restored browser zoom, aligned tablet drawer behavior with the desktop
  breakpoint, and added explicit names/states to model, generation, feature,
  voice, theme, panel, image, and disclosure controls.
- Made Chat/Grid switching persistent, matched the target's 288px history rail,
  and renamed the user-facing utility surface to References.
- Added keyboard/switch tile merging and explicit expand, collapse, and close
  controls to the mobile References sheet.

### Security

- `/api/tools/execute` validates and URL-encodes tool names before building the
  gateway URL, closing a path-traversal route to arbitrary gateway endpoints.

### Fixed

- Voice, brainstorm, and enrich requests use their own rate-limit buckets, so a
  spoken turn no longer exhausts the chat limiter after a few exchanges.
- The Geepers Cloud daily quota counts only requests the gateway accepted;
  upstream failures no longer burn quota.
- Pressing Stop keeps the text that already streamed instead of replacing the
  answer with "[Stopped]".
- Native chat no longer depends on Ollama connection health.
- Native users can start a new conversation from the empty state without the
  web backend connection flag.
- The mobile history drawer starts closed so it no longer obscures the chat on
  first launch.
- Settings and References are mutually exclusive, preventing two utility rails
  from opening together and crushing the transcript.
- References remains reachable on mobile before any tool result exists, and its
  sheet now traps/restores focus without blocking touch scrolling at high zoom.
- Apple Intelligence availability refreshes when the app returns to the foreground.
- Native tools no longer depend on successful web model discovery.
- Native network failures reported by WebKit as `Load failed` now use the
  specific Geepers Cloud connection message.
- Restored the missing port-3461 web/API service and Caddy handlers.
- Replaced the incomplete `/io/chat/` static capture with the current hosted
  Geepers application.
- Repointed `geepers.ai` away from the unrelated fleet-admin service.
- Replaced the revoked gateway credential with a dedicated Geepers service key.
- Interrupted cloud streams now fail explicitly instead of presenting partial
  text as a completed answer.
- Daily quota exhaustion keeps its “try again tomorrow” guidance instead of
  being mislabeled as temporary congestion.
- The Express service defaults to a loopback-only listener.

### Verified

- Both branded web surfaces load with zero console errors and all startup APIs
  return HTTP 200.
- Capacitor CORS preflight succeeds through both public origins.
- A real Geepers Cloud request returned successfully.
- The iOS app built, installed, and launched on an iOS 26.5 simulator.
