# server/voice — TTS + STT subsystem

Pluggable voice backends behind three routes on the main Express app.

## Routes

| Route                         | Request                                                                         | Response                                                                                                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/voice/capabilities` | none                                                                            | `{stt: {enabled, providers[], defaultProvider}, tts: {enabled, providers[], defaultProvider, gatewayProvider?, gatewayVoice?}}` — advertises only providers whose env keys are set; `"browser"` is always advertised as a client-side engine |
| `POST /api/tts`               | JSON `{text, voice?, provider?}`                                                | `audio/mpeg` (or `audio/wav` for piper) bytes. 4000-char cap on text.                                                                                                                                                                        |
| `POST /api/stt`               | raw audio bytes, `Content-Type: audio/*`, `?provider=` + `?language=` via query | `{text, language?}`. 4 MB body cap.                                                                                                                                                                                                          |

All three routes registered from `server/index.ts` via `registerVoiceRoutes(app, config)`. Rate-limited via the shared `chatLimiter` (30/min).

## Provider registry (`server/voice/registry.ts`)

Each backend is a factory returning `{id, enabled(), ...methods}`. The registry filters to `enabled()` backends and picks by requested id or the config default. Adding a provider = one new file + one line in the registry arrays.

### STT providers

| id           | source                                 | env required                      |
| ------------ | -------------------------------------- | --------------------------------- |
| `browser`    | client-side `webkitSpeechRecognition`  | (none — advertised always)        |
| `local`      | faster-whisper Python subprocess       | `WHISPER_ENABLED=1` + pip install |
| `openai`     | OpenAI `/v1/audio/transcriptions`      | `OPENAI_API_KEY`                  |
| `elevenlabs` | ElevenLabs Scribe `/v1/speech-to-text` | `ELEVENLABS_API_KEY`              |
| `forge`      | Fleet Forge (OpenAI-compatible)        | `FORGE_API_URL` + `FORGE_API_KEY` |

### TTS providers

| id           | source                                      | env required                  |
| ------------ | ------------------------------------------- | ----------------------------- |
| `gateway`    | dreamer `/v1/llm/speech`                    | `GATEWAY_KEY` + `GATEWAY_URL` |
| `openai`     | OpenAI `/v1/audio/speech`                   | `OPENAI_API_KEY`              |
| `elevenlabs` | ElevenLabs `/v1/text-to-speech/{id}/stream` | `ELEVENLABS_API_KEY`          |
| `piper`      | local Piper binary subprocess               | `PIPER_BIN` + `PIPER_MODEL`   |
| `browser`    | client-side `window.speechSynthesis`        | (none — advertised always)    |

## Shared helpers (`server/voice/http-helpers.ts`)

Three tiny helpers absorb the byte-identical patterns across backends:

- `audioBlob(audio, mimeType)` — Buffer → Blob wrap (sidesteps TS ArrayBufferLike type friction)
- `audioExt(mime)` — mime type → conventional file extension for multipart filenames
- `throwIfNotOk(res, provider)` — uniform error message with status + truncated body

Per-backend quirks (auth header shape, field names like `model` vs `model_id`, response keys like `language` vs `language_code`) stay explicit in each backend file — intentional.

## ElevenLabs voice map (`tts-elevenlabs.ts`)

`EL_VOICE_MAP` resolves friendly names to ElevenLabs voice IDs. Union of two fleet sources:

- OpenAI-style aliases from `geepers-dash/routes/media.py:_EL_VOICE_MAP` — `nova`, `alloy`, `echo`, `fable`, `onyx`, `shimmer`. Lets a client set `voice: "nova"` and have it work on both `openai` and `elevenlabs` TTS backends.
- ElevenLabs-native names from `~/shared/llm_providers/elevenlabs_provider.py:PREMADE_VOICES` — the full 14-voice catalog.

Unknown inputs pass through literally so explicit voice IDs still work. `ELEVENLABS_VOICE_ID` env overrides the default.

## Gateway terminology

`gatewayProvider` / `GATEWAY_TTS_PROVIDER` selects which provider the **dreamer gateway** should use internally (e.g. `"openai"`). From the client's perspective the provider is still `"gateway"`. `gatewayVoice` / `GATEWAY_TTS_VOICE` then picks that provider's voice (e.g. `"nova"` for openai).

## Testing

```bash
# Server-side curls (run from beast or any LAN host)
curl -s http://localhost:3461/api/voice/capabilities | jq

curl -s -X POST http://localhost:3461/api/tts \
  -H 'content-type: application/json' \
  -d '{"text":"hello","provider":"elevenlabs","voice":"nova"}' \
  -o /tmp/t.mp3 && file /tmp/t.mp3
# expect: Audio file with ID3 … / MPEG ADTS, layer III …

# STT round-trip (record sample.wav first)
curl -s -X POST http://localhost:3461/api/stt \
  -H 'content-type: audio/wav' \
  --data-binary @sample.wav \
  '?provider=openai&language=en' | jq
```

`X-Voice-Provider` response header echoes which backend served the request (useful for debugging).

## Reference implementations

- `~/workspace/raspberry-pi/geepers-dash/voice/*.py` — Python sibling (Flask); hands-off per the active-agent rule.
- `~/shared/llm_providers/elevenlabs_provider.py` — canonical voice catalog on dreamer.
- `~/workspace/predictive-keyboard/server/_core/voiceTranscription.ts` — Forge STT precedent.
- `~/workspace/ux-glm-chat/server/dreamer-proxy.ts` — provider-capabilities pattern precedent.
