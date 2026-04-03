# Remove Orchestrator Dispatch — Pure Tool Chain

**Date**: 2026-04-03
**Status**: Draft

## Problem

The demo has Research/Search dispatch modes that bypass GLM-5 and call gateway orchestrators (DreamCascade via Perplexity/xAI). This contradicts the demo's purpose: showcasing open-weight models. GLM-5 can already call all 23 tools through normal tool chaining.

## Changes

### Remove from ChatContext.tsx
- Entire forced dispatch block (~lines 431-527): the `if (dc.mode === "research" || dc.mode === "search")` path
- `dispatchConfig` from state, reducer cases (`SET_DISPATCH_CONFIG`), and initial state
- Remove `DispatchConfig` type import if unused elsewhere

### Remove from ChatInput.tsx
- Chat/Research/Search mode selector buttons
- Any dispatch config state/handlers

### Remove from tools-proxy.ts
- `deep_research` handler (lines ~896-934)
- `multi_search` handler (lines ~936-970)
- `pollTaskStatus` function (lines ~412-450)
- `ORCHESTRATOR_TIMEOUT` and `POLL_INTERVAL` constants if unused after removal

### Remove from types.ts
- `DispatchConfig` interface
- `DEFAULT_DISPATCH` constant

### Update system prompt (geepers.config.json on servers/)
- Remove references to `deep_research` and `multi_search`
- Update tool selection guidance: "For complex questions, use multiple tools in sequence"

### Keep
- All 23 individual gateway tools
- Recursive tool chain (depth 5)
- The tool schemas, execution relay, everything else

## Future: Swarm Tool
A "parallel search swarm" using multiple small open-weight models (gemma3:4b, ministral-3:3b) could be built as a single tool that GLM-5 calls. Not in this scope.

## Verification
- No Research/Search buttons in UI
- Send "research climate change effects on coral reefs" — GLM-5 calls arXiv, Wikipedia, news etc. through tool chain
- No Perplexity or xAI calls in server logs
- `pnpm check` passes
