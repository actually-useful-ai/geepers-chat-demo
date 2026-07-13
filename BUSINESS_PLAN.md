# Geepers Chat Demo: Business Plan

> Generated: 2026-05-08 · Mode: --full · Verdict: portfolio + library
>
> **Staleness note (2026-07-13):** written before the iOS app existed. Now stale on several facts: an iOS Capacitor app ships from this repo (native Apple Foundation Models + opt-in Geepers Cloud), the cloud route defaults to `xai` not DeepSeek, `LICENSE`/`PRIVACY.md`/`TERMS.md`/`ACCEPTABLE_USE.md` all exist, and deployment moved to immutable releases on drummer (`tools/deploy-drummer.sh`), not `sm restart`. The commercial verdict and kill criteria have not been re-evaluated since.

## Verdict

This repo is a **portfolio piece and a reference implementation**, not a product. The commercial vehicle, if there is one, is the sibling npm package `@geepers/chat`. Keep `geepers.ai` running as a free showcase, do not add billing to it, and treat downloads of the npm widget plus stars on this repo as the only success signal worth reading. The structural debt (1,235-LOC `ChatContext.tsx`, 872-LOC `tools-proxy.ts` if/else dispatch, zero tests, single-shared-key model) makes the path to paid SaaS roughly 3-5 person-weeks of structural pre-pass plus 4-6 weeks of auth, billing, and tenancy. That investment is hard to justify against the next idea on Luke's stack and against the hosted competitors (Perplexity, ChatGPT-with-tools, Claude with web search) that already serve the same job for $20/month with no self-hosting friction. Kill criteria below force this to be falsifiable: if the npm widget does not clear 100 weekly downloads by 2026-08-01 after one Show HN and one r/LocalLLaMA post, retire active development on the commercial story and freeze the reference implementation.

## What This Is (Facts)

- **Stack.** React 19.2 + Vite 7 + Tailwind 4 + Express 4 + Radix UI. ~17.2k LOC TS/TSX. PWA-installable. Live at `dr.eamer.dev/geepers/dev/` and `geepers.ai` (cloudflared tunnel through workbox).
- **Surface.** 21 HTTP routes including `/api/ollama/chat/stream`, `/api/tools/execute`, `/api/brainstorm/{expand,merge,convert,reflect}`, `/api/voice/{capabilities,tts,stt}`. Three pages (chat, hex-grid brainstorm, voice) on one SPA, path-based routing.
- **Monetization wiring.** Zero. No Stripe, no auth, no per-user billing, no usage metering. Single-config-file deployment shares one Ollama Cloud key + one gateway key across all visitors. Anonymous IP-based `express-rate-limit` is the only abuse control.
- **Distribution.** Not on npm, not on PyPI, not on Docker Hub, no GitHub releases. Only deployment path is `cp -r dist/* ~/servers/geepers-chat-demo/dist/ && sm restart`. Sibling packages `@geepers/chat` (npm) and `geepers-chat` (PyPI) live in separate trees with no shared workspace.
- **Tool count discrepancy.** README says 23 tools; server has 19 curated schemas in `tools-proxy.ts`; client `tool-meta.ts` lists 32+ keys. The actual deliverable count depends on what the gateway accepts at runtime.

## Audience and Beachhead

Three audiences considered.

- **Researchers (PhD students, R&D analysts).** Pain is paywalls plus citation rigor. Budget is institutional and slow. Reject. Wrong buyer.
- **Knowledge workers (PMs, analysts, consultants).** Already pay for Perplexity Pro or ChatGPT Plus. Real pain is "my company will not let me paste data into OpenAI." Real budget but corporate procurement gate, undifferentiated against Perplexity Enterprise. Reject as beachhead.
- **Self-hosting hobbyist-pros (the r/LocalLLaMA + r/selfhosted overlap).** Senior engineers, indie hackers, privacy-leaning consultants who already run Ollama, OpenWebUI, or LibreChat. Pain: OpenWebUI is great at chat but weak at tool-calling research; Perplexity is great at research but you cannot self-host it or bring your own keys. Budget is $5-25/mo for tools or $50-200 one-time for a polished install. They congregate on r/LocalLLaMA and r/selfhosted and convert publicly. **Chosen beachhead.**

The chasm is the gap between _technical enthusiasts who clone any repo_ and _pragmatists who need it to "just work" with their existing Ollama Cloud or Anthropic key_. Geepers is past clone-and-run; the chasm to cross is "polished enough to deploy for a team without rebuilding it."

## Positioning (Dunford)

> For self-hosting power users who already run Ollama or LibreChat and want Perplexity-grade tool-calling research without sending queries to a third party, **`@geepers/chat`** is a self-hostable research chat that streams answers from your own model keys across 23 live data tools (Wikipedia, arXiv, NASA, GitHub, news, finance, weather), with a hex-grid brainstorm canvas for non-linear thinking. Unlike **OpenWebUI**, which leaves tool integration as DIY plugin work, Geepers ships a curated tool catalog and an LLM-synthesized mind-map mode out of the box. Unlike **Perplexity Pro**, you bring your own keys, own your logs, and pay nothing per query. This matters now because Perplexity raised Max to $200/month in 2026, OpenWebUI and LibreChat crossed mainstream self-hosted adoption, and tool-calling commoditized across providers (Anthropic, OpenAI, Gemini, DeepSeek) in the last 12 months.

Note: positioning anchors on the **npm widget**, not this demo repo. This repo is the proof.

## Job to Be Done

The actual job: _"Give me a Perplexity I can run on my own infra, with my own API keys, that will not ration me."_ The README's "research companion with tool calling" framing buries the hire-trigger. Lead instead with **"self-hostable Perplexity with tool calling, MIT licensed, BYO keys."** The brainstorm hex grid and drag-to-merge are differentiation, not the wedge.

## Pricing

Comparables: Perplexity Pro $20/mo, Perplexity Max $200/mo, ChatGPT Plus $20, Phind Pro $15, You.com $20, OpenWebUI free, LibreChat free.

The category floor for OSS chat UIs is $0. Monetization vehicle is **not this demo**. Three tiers anchored on the npm widget plus a managed gateway:

- **Free / OSS.** Self-host, BYO keys. Forever. This is the npm widget plus this reference implementation.
- **Solo Hosted: $9/mo.** Managed instance at `geepers.ai` (or successor), BYO model keys, gateway API included covering the curated tool catalog, 1k tool calls/mo. Sit _below_ Perplexity ($20) because BYO keys mean no inference margin to fund the spread.
- **Team: $29/user/mo.** Shared workspace, SSO, audit log, 10k tool calls. Sit _below_ the LibreChat-on-managed-infra crowd ($40+) by leaning on the gateway's existing tool catalog as the moat.

The moat is the gateway's tool runtime, not the chat UI. Charge for the runtime, give the UI away. Solo-Hosted unit economics depend on whether the gateway tool calls cost less than $9 minus payment fees minus roughly 20% margin. That math is unvalidated and is the load-bearing assumption under any paid tier.

## GTM (Bullseye)

Three channels worth running.

1. **r/LocalLLaMA Show post.** "I built a self-hostable Perplexity that does tool-calling across 23 APIs: MIT, BYO Ollama keys." Lead screenshot: hex-grid mind map with drag-to-merge. This subreddit converts on "self-hostable + tool-calling" combos because the audience is exactly the beachhead persona.
2. **Show HN.** Angle: "Show HN: Perplexity-style research, but it runs on your Ollama and your keys." Hacker News rewards "I own my data" plus a working live demo. The `dr.eamer.dev/geepers/dev/` URL is the proof.
3. **awesome-ollama / awesome-selfhosted PRs plus a 2-minute Fireship-style YouTube of the drag-to-fuse hex tiles.** The brainstorm canvas is shareable in a way OpenWebUI screenshots are not.

Avoid:

- **Google Ads on "perplexity alternative."** Perplexity outbids you. CAC will exceed any plausible $9 LTV.
- **Product Hunt as primary channel.** Wrong audience (PMs, not self-hosters). The launch-day spike does not retain in this category.

## Legal Posture

| Posture                                 | Status | Why                                                                                                                                                                                                                                                                                                 |
| --------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open-source as-is                       | YELLOW | MIT declared in `package.json` but no `LICENSE` file ships. Easy fix. Trademark on "Geepers" unverified.                                                                                                                                                                                            |
| Sell as-is                              | RED    | No ToS, no Privacy Policy, no AUP. Voice capture without consent disclosure. Default config routes to DeepSeek/Ollama Cloud (third-party data egress) with no user disclosure. Tool aggregation hits APIs (YouTube, news APIs) whose ToS forbid commercial repackaging without separate agreements. |
| Sell with disclaimers + ToS/Privacy/AUP | YELLOW | Achievable. Several tools (YouTube, GitHub, some news APIs) require commercial agreements regardless of disclaimers. Voice routing through OpenAI/ElevenLabs requires their commercial tier and end-user notice.                                                                                    |
| Enterprise/edu/gov                      | RED    | DeepSeek default plus PRC data-flow concerns disqualify gov/defense procurement. FedRAMP, StateRAMP, FERPA require provenance audits the current voice + tool fan-out cannot satisfy. Edu possible if DeepSeek default is swapped and provider-of-record agreements are signed.                     |

Required mitigations before any commercial launch (sorted by blocking-ness):

1. Add `LICENSE` file with full MIT text plus `Copyright (c) 2024-2026 Luke Steuber`. Blocking for any distribution.
2. Write Privacy Policy + ToS + AUP. Disclose all third-party data flows (Ollama Cloud, DeepSeek, OpenAI, ElevenLabs, gateway, each of the 19+ tool providers). Blocking for commercial.
3. Voice consent modal before first mic activation; document retention. Blocking in two-party-consent states (CA, FL, IL, MD, MA, MT, NV, NH, PA, WA) and EU.
4. Swap DeepSeek default to a non-PRC model for any enterprise/gov pitch. Blocking for those segments.
5. Audit each of the 19+ tool ToS for commercial-use eligibility; sign commercial agreements where required (YouTube, news APIs). Blocking for paid tier.
6. Trademark clearance search on "Geepers" before paid launch (Scott Staniewicz / JPL owns the bare PyPI name in a non-overlapping field; real risk is third-party software trademarks). Blocking for branded commercial.
7. CLA for the `actually-useful-ai` GitHub org. Blocking before accepting external commercial-relevant PRs.
8. Attribution surface in UI for CC BY-SA / CC BY tool outputs (Wikipedia, arXiv). Required by license.
9. Rate-limit + caching audit against per-API ToS, especially YouTube's 30-day cache rule.

Not legal advice. Verify with counsel before launch.

## Maintenance Cost

Annual maintenance floor at current scale (free hosted demo, no paying users): **80-120 hours**.

- Radix UI (9 packages) plus framer-motion plus sonner patch bumps: ~12hr/yr.
- React 19 → 20 cycle (~18 months out): 8-16hr.
- Vite 7 → 8 plus Tailwind 4 minor: 4-8hr/yr.
- Ollama Cloud API drift (`x-backend` header, auth, model rename): 6-10hr/yr. **DeepSeek-V4-Flash and Gemini-3-Flash-Preview are both preview tier; expect rename or deprecation within 12 months.**
- Gateway tool surface (19 curated schemas in 872-LOC `tools-proxy.ts`): **20-30hr/yr, the single biggest sink.** Each gateway change is a silent break.
- Voice (5 backends × API drift): 8-12hr/yr.
- PWA manifest/icon/SW rot: 2-4hr/yr.
- Cloudflared + Caddy: 2-4hr/yr.

What breaks first after 6 weeks untouched:

1. Gateway tool schema drift. Hand-curated schemas plus "gateway returns empty" means schemas live here. One tool rename = silent 500.
2. Ollama Cloud preview model deprecation. Both default chat and brainstorm models are preview-tier. Vendor rotates names; chat plus brainstorm both die at once.
3. Radix/React peer-dep transitive break.

Debt items that block any paid-product story (numbered, fixable, with effort):

1. **No auth, no tenancy.** Per-user config + session middleware: 6-10 days.
2. **No billing or metering.** Stripe + per-user token accounting: 4-7 days.
3. **Zero tests.** No vitest, no playwright. Recursive `runToolChain()` and SSE think-tag parser have zero regression coverage. 40% coverage on hot paths: 5-8 days.
4. **`tools-proxy.ts` 872-LOC if/else dispatch.** Refactor to schema registry plus adapter map: 2-3 days, halves interest rate on tool churn.
5. **`ChatContext.tsx` 1,235 LOC.** Split into `useChatReducer`, `useToolChain`, `useStreamParser`: 3-5 days. Prerequisite for extracting `@geepers/core`.
6. **`Home.tsx` 885-LOC layout orchestrator.** Decompose: 2-3 days.
7. **Reference-impl drift.** Three codebases (this demo, `@geepers/chat` npm, `geepers-chat` PyPI) with no shared workspace. Letting them drift costs ~20+hr/yr in support pain. Extracting a `core/` package this demo consumes: 8-12 days.

Cost ceiling at scale (per user/day: 20 chat turns plus 5 brainstorm expansions):

- DeepSeek-V4-Flash via Ollama Cloud: ~$0.05-0.15/user/month at 20 turns/day. 100 users ≈ $10/mo, 1k users ≈ $100, 10k users ≈ $1000+.
- STT via OpenAI Whisper at 5min/user/day: 10k users ≈ $9k/mo. Local Piper or faster-whisper kills this if quality drop is acceptable.
- Floor break: **~500 active concurrent users.** SSE fan-out plus single-process Express plus in-memory state plus single config file = first death.

Solo-maintainer reality: Luke runs ~53 services. Shipping this as a paid product solo is not realistic. The 15-25 days to add auth/billing/tests is doable; the 150-200hr/yr ongoing for support tickets, abuse handling, payment disputes, and SOC-adjacent paperwork is what kills it. **Recommended posture: portfolio piece + free hosted demo + npm widget as the actual product surface. Do not monetize the demo. Monetize the library; charge for support contracts if anyone asks.**

## Kill Criteria

Three to five falsifiable conditions, sorted by detectability.

1. **`@geepers/chat` weekly npm downloads < 100 OR GitHub stars on this repo < 150 by 2026-08-01** after one Show HN post and one r/LocalLLaMA Show post. Most detectable. npmjs.com is public.
2. **Hosted `geepers.ai` cost per session > $0.08 for 7 consecutive days** OR median session length on hosted < 2 turns for 14 consecutive days. Means the funnel does not justify the gateway burn even with the demo running free.
3. **Two consecutive 30-day windows with zero new external contributors AND zero issues filed by non-Luke accounts.** No audience = no product.
4. **Maintenance time exceeds 6 hours/week without revenue offset for 4 consecutive weeks.** Solo-maintainer overload signal.

The strongest single criterion: **npm weekly downloads < 100 by 2026-08-01.** Public, binary, cannot be faked.

## 30/60/90 Day Plan

**0-30 days (the wedge bet, the legal hygiene, the falsifiability gate).**

1. Add `LICENSE` file with MIT text and copyright line. Required to call any of this commercial.
2. Write a one-page Privacy Policy + ToS + AUP, link from the app footer. Cover voice capture, third-party data flows, retention. Required even for the free demo.
3. Add a voice-capture consent modal before first mic activation. Cover two-party-consent states.
4. Fix `trust proxy` value in `server/index.ts` to match the actual hop count (Cloudflare → workbox-Flask → Caddy → Express = ~3); switch `express-rate-limit` to a Redis store if multi-instance is on the roadmap.
5. Add a daily cost circuit breaker: track tokens spent server-side, refuse over $X/hr. Eliminates the shared-key cost-bomb risk before any traffic spike.
6. Fix README tool-count discrepancy (19 server-curated vs 32+ client meta vs "23" claimed). Audit which tools the gateway actually delivers; document accurately.
7. Ship the wedge channel test: one Show HN post and one r/LocalLLaMA Show post, both led with "self-hostable Perplexity, BYO keys, MIT." Track the npm download curve for `@geepers/chat`.
8. Write the 8 minimum tests (3 unit + 3 integration + 2 Playwright E2E) per tester seat. ~1.5 days. Catches ~70% of recent bug patterns.

**30-60 days (decide).**

9. Read the kill criteria. If npm weekly downloads < 100 by 2026-08-01, stop the commercial story and freeze the reference impl. If the funnel is alive, proceed.
10. If proceeding: extract `@geepers/core` with `runToolChain` + tool schemas + streaming parser. Prerequisite for the npm widget and any future CLI to share logic. 8-12 days.
11. Decompose `ChatContext.tsx` into hooks during the extraction.
12. Document the self-host path explicitly: ship a Docker image (multi-stage build, distroless, env-var config only). Drops the "polished enough to deploy" friction.

**60-90 days (scale or close).**

13. If retained traffic exists: add per-user auth (handrolled JWT or Lucia), per-user config (SQLite + sessions), Stripe metering on `/api/ollama/chat/stream`. ~10-14 days total.
14. Refactor `tools-proxy.ts` to a strategy/registry pattern (lift the `voice/registry.ts` shape to LLM providers and tools). Prerequisite for per-tool pricing.
15. Real `/health` endpoint that probes Ollama, gateway, whisper. Pino structured logs. Sentry free tier for error reporting.
16. If retained traffic does not exist: announce the freeze, link the npm package as the surviving artifact, and move on.

## Risks Not Yet Assessed

- **Operational failure recovery.** No `team:safety` seat ran. Specific blast-recovery procedures (Cloudflare incident, workbox restart cascading SSE drops, Ollama key compromise rotation) are not designed. The greybeard seat enumerated the failure modes but did not write the runbooks.
- **Unit economics validation.** The $9 Solo Hosted tier assumes gateway tool-call costs sit comfortably below $9 minus fees minus margin. That math is unrun. Could be the deciding factor whether any paid tier is viable.
- **External traction baseline.** I do not have current `@geepers/chat` weekly download numbers, current GitHub stars on this repo, or current `geepers.ai` traffic. The kill criteria assume those baselines are knowable; running them requires actually checking.
- **Competitive response.** Anthropic shipping native web search inside claude.ai during the 0-90 day window collapses the JTBD for the casual half of the audience. No mitigation in this plan.
- **Drag-to-merge brainstorm as a separate wedge.** The cynic seat argued the only non-commoditized surface is the hex-grid brainstorm and proposed shipping `@geepers/brainstorm` standalone. I did not pursue that here because the audience for "standalone hex-grid brainstorm widget" is unknown and likely smaller than for the chat widget. If the chat widget kill criteria fire, this is the next thing to test before retiring the commercial story entirely.
