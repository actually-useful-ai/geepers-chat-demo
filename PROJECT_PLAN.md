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
