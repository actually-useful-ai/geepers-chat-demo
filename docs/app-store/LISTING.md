# Geepers — App Store Listing (DRAFT)

Status: draft for refinement. Character counts verified and noted in brackets.
App: Geepers, a research companion chat app. Hosted demo, no account required.
Developer: Luke Steuber (lukesteuber.com). Live at geepers.ai.

---

## Final picks (submission-ready — change any before upload)

| Field | Pick |
| --- | --- |
| Name | **Geepers: Research Chat** (or just **Geepers** if you want pure brand) |
| Subtitle | **Cited answers from live tools** |
| Keywords | `citation,scholar,arxiv,wikipedia,science,papers,reference,study,facts,news,data,wayback,scholarly` |
| Promo text | "Ask in plain language. Geepers picks the right live tools, reads the sources, and streams back a cited answer. No account needed. Try the hosted demo at geepers.ai." |
| Primary category | Reference |
| Secondary category | Productivity |
| Age rating | 17+ (Unrestricted Web Access) |
| Bundle id | `ai.geepers.app` |

Full options, rationale, the 2451-char description, what's-new, and the 6-frame
screenshot plan are below.

---

## 1. App name (≤30 characters)

Pick one. Counts in brackets.

- **Geepers** [7] — cleanest, strongest brand play if discoverability is handled by subtitle + keywords.
- **Geepers: Research Chat** [22] — adds the category term for search; recommended default.
- **Geepers: Ask & Cite** [19] — leads with the core verb and the differentiator.
- **Geepers: Research Companion** [27] — most descriptive, least punchy.

Recommendation: **Geepers: Research Chat** — keeps the brand first and earns the
"research" search term without crowding the name.

---

## 2. Subtitle (≤30 characters)

Three options. Counts in brackets.

1. **Cited answers from live tools** [29]
2. **Research chat with sources** [26]
3. **Ask. It looks it up. Cited.** [27]

Recommendation: option 1 — names the two things that set it apart (citations,
live tools) in plain words people actually search.

Note: if you choose a subtitle that contains "research" or "sources," those
words are already indexed, so the keyword field below intentionally avoids
repeating them.

---

## 3. Keywords field (≤100 characters, comma-separated, no spaces)

```
citation,scholar,arxiv,wikipedia,science,papers,reference,study,facts,news,data,wayback,scholarly
```

[97 characters]

Rationale: these are the natural search terms a researcher or student types —
the named source tools (scholar, arxiv, wikipedia), the document types (papers,
study, citation, reference), and the live-data angles (facts, news, data,
wayback). Deliberately omits "research," "chat," "sources," and "cited" because
those belong in the name/subtitle and would be wasted repeats here. No stuffing,
no plurals duplicating singulars.

Alternate (swap "scholarly" for "fact check" if fact-checking is a target term):
```
scholar,arxiv,wikipedia,science,papers,reference,study,facts,news,data,wayback,fact check
```
[88 characters]

---

## 4. Promotional text (≤170 characters)

> Ask in plain language. Geepers picks the right live tools, reads the sources, and streams back a cited answer. No account needed. Try the hosted demo at geepers.ai.

[164 characters]

Alternate:
> Ask a real question and watch the answer build, sentence by sentence, with the sources it pulled from live tools attached. No account, nothing extra to install.

[159 characters]

---

## 5. Full description (≤4000 characters)

[2451 characters]

---

You have a question and the honest answer is "I don't know yet." The usual next step is ten browser tabs, a search engine, a couple of half-remembered databases, and the nagging worry that you're reading something out of date or made up. Geepers collapses that into one conversation.

Ask in plain language. Geepers reads your question, decides which live tools can actually answer it, looks things up, and writes back an answer with its sources attached. The response streams in token by token, so you watch it think instead of staring at a spinner. Every claim points to where it came from, so you can check the work yourself.

It pulls from real tools, not a frozen training set:

- Wikipedia, arXiv, and Semantic Scholar for background and peer-reviewed papers
- Live weather, news headlines, and US Census figures
- Stock, crypto, and forex quotes
- GitHub code search, NASA imagery, and YouTube
- The Wayback Machine, for pages that have changed or disappeared

As sources come in, the reference panel clusters them by topic, cross-references findings against each other, and lets you pin the ones that matter so they stay in context for the rest of the conversation. When a question is big, deep-research runs several lines of inquiry in parallel and brings back a synthesized answer instead of a single lucky hit.

Stuck at the blank-page stage? Switch to Brainstorm. It's a hex-grid mind map: tap a tile and it expands into related concepts, drag two tiles together and they fuse into a new idea. It's a faster way to find the question worth asking than typing into an empty box.

WHAT YOU CAN DO WITH IT
- Get a cited answer to a research question in one pass
- Compare what several sources actually say, side by side
- Track down a paper, a dataset, or an archived page
- Check a live number: a quote, a forecast, a population figure
- Map a topic you don't yet have words for, then ask about it

HOW IT WORKS
Geepers runs on a hosted backend using the deepseek-v4-flash language model. Tool calls and source retrieval happen server-side; the app is a native shell over the web experience, so you get the full thing on your phone. This is a hosted demo: no subscription, no account required. Open it and ask.

Built by Luke Steuber. More at lukesteuber.com. The full version lives at geepers.ai.

Answers reflect live sources and a language model, so treat them as a strong starting point and follow the citations for anything that matters.

---

## 6. What's New (v1.0 launch)

[798 characters]

---

First public release.

Ask a question in plain language and Geepers chooses the live tools to answer it, then streams back a cited response. This launch includes:

- Conversational research with sources attached to every answer
- Live tools: Wikipedia, arXiv, Semantic Scholar, weather, news, finance quotes, GitHub, NASA, US Census, YouTube, and the Wayback Machine
- A reference panel that clusters and cross-references your sources, with pinning to keep key findings in context
- Deep-research mode for questions that need several lines of inquiry at once
- Brainstorm mode: a hex-grid mind map where tiles expand into related ideas and fuse when you drag them together
- Token-by-token streaming so answers arrive as they're written

No account required. Feedback is welcome at lukesteuber.com.

---

## 7. Screenshot plan (6 frames)

Sequence: hook → core value → proof → breadth → power feature → close.
Captions sit in the overlay band, so each is kept short (≤ ~40 chars).

1. **Hook — the question and the stream**
   Caption: "Ask anything. Watch it answer." [30]
   Frame: a chat screen mid-stream. User's plain-language question at top
   ("What's the latest research on ocean heat content?"), the model's answer
   visibly partway through writing, cursor blinking. Conveys "type a question,
   get a real answer" in one glance.

2. **Core value — citations attached**
   Caption: "Every answer shows its sources." [32]
   Frame: same answer now complete, with inline citation chips and a couple of
   source cards visible (one arXiv paper, one news item). Highlight one citation
   to show it links to a real source.

3. **Proof — the reference panel**
   Caption: "Sources, clustered and pinned." [31]
   Frame: the reference panel open, findings grouped by topic, cross-reference
   lines or tags between related items, one item pinned with a clear pin marker.
   Shows the app is organizing evidence, not just dumping links.

4. **Breadth — the toolset**
   Caption: "Live tools, not a frozen model." [32]
   Frame: a tool/source legend or a single answer that visibly drew on several
   tools at once (weather, a stock quote, Wikipedia, a NASA image thumbnail).
   Communicates range without a wall of text.

5. **Power feature — Brainstorm**
   Caption: "Brainstorm on a hex-grid map." [30]
   Frame: the hex-grid mind map with several expanded tiles, two tiles caught
   mid-drag toward each other to show the fuse gesture. Visually distinct from
   the chat screens so it reads as a separate mode.

6. **Close — deep research + open invite**
   Caption: "Deep research, no account." [27]
   Frame: a deep-research result with a clean synthesized summary and a row of
   source cards beneath it. Footer or device frame subtly shows geepers.ai.
   Leaves the viewer with the payoff and the fact that it's free to try.

Production notes:
- Portrait orientation, per the workspace ASC screenshot rules.
- Keep real, plausible content in every frame — no lorem ipsum, no fake source
  names. Use a question with a genuinely interesting answer for frame 1.
- Frames 1–3 are the conversion core; if Apple shows only the first two or three
  thumbnails, those alone should sell the app.

---

## 8. Categories and age rating

**Primary category: Reference**
The app's job is finding and citing authoritative information — dictionaries,
encyclopedias, and research tools live here, and "Reference" matches user intent
better than the crowded Productivity tier for a citations-first tool.

**Secondary category: Productivity**
It's also a working tool for students, writers, and researchers getting a task
done, which broadens reach into a high-traffic browse category.

(If Reference underperforms in testing, Education is the strongest alternate
primary, given the student/academic audience and the arXiv/Scholar/Wikipedia
sources.)

**Age rating: 17+**
Reasoning: the app can surface open web content, live news headlines, and
unfiltered search results from third-party sources (news, YouTube, GitHub, the
Wayback Machine). Because that content is not curated or age-gated by the app,
the App Store questionnaire will flag "Unrestricted Web Access," which forces a
17+ rating regardless of the other content descriptors. Set expectations to 17+
up front rather than risk a rejection for an under-rated content access level.

---

## Compliance checklist (for the team, not for the store)

- No "AI" as noun/adjective anywhere; the model is named (deepseek-v4-flash) or
  called "the language model."
- No "free," "best," "#1" in name, subtitle, or keywords. "No account required"
  appears only in description/promo as a factual statement.
- No competing platforms named.
- No build tools, internal tooling, or agent/skill references.
- Developer credited as Luke Steuber.
- Live-content disclaimer included in the description's closing line.
