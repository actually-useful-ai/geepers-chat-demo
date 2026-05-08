# Privacy Policy

**Effective date: 2026-05-08**

This policy covers Geepers (the chat app at `geepers.ai` and `dr.eamer.dev/geepers/`), the open-source code in this repository, and the hosted demo I run from those URLs. I am Luke Steuber, the sole operator and developer. Email me at luke@lukesteuber.com.

If you self-host this code on your own server, this policy describes what the *code* does. The data routes to your own keys and your own infrastructure, and you become the operator.

## What I collect

When you use the hosted demo at `geepers.ai` or `dr.eamer.dev/geepers/`:

- **Chat content.** Whatever you type into the chat box. Whatever you say if you use the voice mode. Files or images you attach. Brainstorm tile titles you create or merge.
- **Tool inputs.** Search queries, location coordinates, ticker symbols, and other parameters the language model passes to the tool catalog on your behalf.
- **Connection metadata.** Your IP address (used for rate-limiting), your User-Agent (used for routing decisions), and standard server access logs.
- **No accounts, no profile.** I do not collect a name, email, phone number, payment info, or any identity field. There is no signup.
- **No analytics or tracking pixels.** No Google Analytics, no Segment, no Mixpanel.
- **Browser-local state.** Your conversation history, pinned items, theme preference, and brainstorm board live in your browser's `localStorage`. They never leave your browser. Clearing browser data deletes them. I do not back them up.

## Where your messages go

Geepers is a relay. When you send a message, the server forwards parts of it to third parties:

- **The language model.** By default, your chat messages go to **Ollama Cloud** (`https://ollama.com`) running **DeepSeek-V4-Flash**. The brainstorm board uses **Gemini-3-Flash-Preview** via my gateway. Your messages are subject to those providers' policies. If you self-host with your own keys, replace this with whatever you point Ollama at.
- **The tool catalog.** When the language model decides to call a tool (Wikipedia search, arXiv lookup, weather, NASA, GitHub, YouTube, news, finance, web archive, web search, etc.), the server forwards the tool's parameters to my gateway at `api.dr.eamer.dev`, which forwards to the underlying public APIs. Each tool provider has its own privacy terms.
- **Voice providers (only if you use voice mode).** Microphone audio routes to whichever STT provider is configured: **faster-whisper** (a local subprocess on my server, audio not sent off-server), **OpenAI Whisper**, **ElevenLabs**, **Forge**, or your browser's built-in Web Speech API (audio handled by your browser vendor). TTS routes similarly to OpenAI, ElevenLabs, my gateway, Piper (local), or your browser.
- **Cloudflare.** `geepers.ai` fronts through a Cloudflare tunnel. Cloudflare sees the connection and may log it per their standard policy.

I do not sell your data, share it with advertisers, or use it to train any model.

## How long I keep things

- **Chat content and tool inputs:** I do not store these on the server. The relay forwards them to the model provider and the tool catalog and discards them. Server access logs (IP, timestamp, route, status code) are retained for up to 30 days for abuse triage and then rotated out.
- **Voice audio:** the local Whisper path holds audio only for the duration of the transcription request. Cloud providers (OpenAI, ElevenLabs) follow their own retention policies, which I cannot control. If voice privacy matters, use the local Whisper option or the browser's Web Speech API.
- **Browser localStorage:** lives on your device until you clear it. I have no copy.

## Voice consent

Speaking into the microphone in voice mode counts as recording. Some US states (California, Florida, Illinois, Maryland, Massachusetts, Montana, Nevada, New Hampshire, Pennsylvania, Washington) require all-party consent before recording a conversation. Only speak when everyone in earshot is okay with it. The browser will prompt you for microphone permission before any audio is captured.

## Your rights

- **Access and deletion.** Because I do not store chat content, there is nothing to export or delete from my server. Your browser holds your history; clear it any time.
- **EU / UK (GDPR), California (CCPA/CPRA), and similar.** Email me at luke@lukesteuber.com with any data-rights request and I will respond within 30 days. If your request relates to data held by Ollama, OpenAI, ElevenLabs, or another upstream provider, I can point you to their relevant contact.
- **Children.** Geepers is not directed at children under 13 and is not appropriate for them. Do not let a child under 13 use it.

## Security

- TLS everywhere at the edge.
- API keys for upstream providers stay on the server, never exposed to your browser.
- I do not have a bug bounty program. If you find a vulnerability, please email luke@lukesteuber.com before disclosing.
- This is a single-operator hobby-grade service. It does not have SOC 2, HIPAA, FedRAMP, or any formal compliance attestation. Do not paste health info, legal-privileged content, payment data, or anything covered by a regulated framework into the chat.

## Changes

If I change this policy I will update the effective date above and announce significant changes on the public Bluesky account (@lukesteuber.com).

## Contact

Luke Steuber · luke@lukesteuber.com · https://lukesteuber.com · Bluesky: @lukesteuber.com
