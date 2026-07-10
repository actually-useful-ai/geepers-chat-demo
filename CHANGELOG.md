# Changelog

## Unreleased

### Changed

- Restored Apple Intelligence as the default native response model.
- Replaced native web-provider controls with On Device and Geepers Cloud choices.
- Made automatic cloud fallback opt-in.
- Routed Geepers Cloud through the app server so credentials and provider selection stay server-side.
- Added clear response provenance labels and native availability status.
- Disabled unsupported image attachment controls in the native app.

### Fixed

- Native chat no longer depends on Ollama connection health.
- Apple Intelligence availability refreshes when the app returns to the foreground.
- Native tools no longer depend on successful web model discovery.
