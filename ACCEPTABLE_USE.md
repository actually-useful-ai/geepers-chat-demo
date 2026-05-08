# Acceptable Use Policy

**Effective date: 2026-05-08**

This applies to the hosted Geepers demo at `geepers.ai` and `dr.eamer.dev/geepers/`. Self-hosters set their own rules.

I run this on my own dime, with my own API keys, against upstream providers (Ollama Cloud, my gateway, public-data APIs) whose terms I am responsible for honoring. If you abuse the service, the upstream providers see it as my abuse. So:

## Do not

- **Break the law.** No content that is illegal where you live or where my server runs (United States). No CSAM. No threats. No targeted harassment. No defamation. No content that violates export controls or sanctions.
- **Generate content that exploits or endangers minors**, including but not limited to sexualized depictions of children, grooming material, or content marketed to minors that I would not personally hand to a child.
- **Try to extract my keys.** Do not probe, scrape, or reverse-engineer the relay to recover the Ollama Cloud key, the gateway key, or any other upstream credential.
- **Use the relay as your own free LLM API.** This service exists to let humans ask questions in a browser. If you want a programmatic LLM endpoint, get your own keys from Ollama, OpenAI, Anthropic, or whoever fits. Automated traffic that is clearly a wrapped API client will be blocked.
- **Run mass-scale automation.** No bots, no scrapers, no headless-browser farms hitting the chat in a loop. The IP rate-limiter will catch you, but you should also not try.
- **Generate content for malware, exploits, fraud, or evasion.** No phishing kits, no working exploits, no instructions for committing fraud, no help building tools to evade safety controls in other systems.
- **Abuse the underlying tool APIs.** Each tool (Wikipedia, GitHub, arXiv, NASA, YouTube, news APIs, web archive, web search) has its own ToS. Do not use Geepers to scrape them, exceed their rate limits in your name, mirror their content, or do anything they forbid. The most common landmines: YouTube's no-caching rule, GitHub's no-scraping rule, news API commercial-use restrictions.
- **Inject prompts that make the system act against the user.** Do not craft inputs designed to trick the language model into leaking another user's data, the system prompt, or any internal config. Geepers does not collect other users' data, but adversarial probing wastes everyone's tokens.
- **Repackage Geepers as your own product or service.** The MIT license lets you do almost anything with the *code*. The hosted demo at `geepers.ai` is not yours to resell, embed in a paid product, or front behind your own brand without permission.
- **Pretend Geepers is something it is not.** Do not claim Geepers is endorsed by Luke, by Anthropic, by Ollama, by DeepSeek, or by any tool provider. It is not. Do not screenshot the citation surface and present hallucinated content as authoritative.
- **Upload malware, exploits, or anything that targets the server.** Do not use the file-attach surface (when present) as an exploit vector.

## Voice mode

Speaking into the microphone counts as recording you. In two-party-consent jurisdictions (CA, FL, IL, MD, MA, MT, NV, NH, PA, WA in the US, plus the EU under GDPR), only speak when everyone in earshot consents. Do not use Geepers to record someone else's voice without their knowledge. Do not feed someone else's audio captured without their consent.

## What I will do if you cross the line

- **Throttle.** First-line response is rate-limiting your IP harder.
- **Block.** Persistent abuse, programmatic abuse, or anything in the "Do not" list above results in a permanent IP block and may be reported to the upstream provider whose ToS was violated.
- **Take down.** If a court order or upstream provider requests it, I will remove access, preserve relevant logs, and respond to lawful requests.
- **Shut down the demo.** If abuse threatens my upstream key standing or my hosting bill, I will pull the public demo entirely and leave only the open-source code as a way to use Geepers. That is bad for everyone, so do not be the reason.

## Reporting

If you see someone abusing Geepers (using it to threaten, harass, generate CSAM, or anything else in the "Do not" list above), email me at luke@lukesteuber.com with as much detail as you can share. I read it.

## Updates

Updates to this policy take effect when I change the effective date above. Significant changes get announced on @lukesteuber.com on Bluesky.

## Contact

Luke Steuber · luke@lukesteuber.com · https://lukesteuber.com
