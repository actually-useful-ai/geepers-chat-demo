// Buffered <think>...</think> tag parser for streaming SSE chunks.
// Tags can split across chunk boundaries; the parser holds a partial tag in
// its buffer until enough text arrives to disambiguate. Caller accumulates
// the deltas returned from feed() / flush().

export interface ThinkParser {
  /** Process a chunk; returns content and thinking deltas to append. */
  feed(text: string): { content: string; thinking: string };
  /** Drain any remaining buffer at end-of-stream. Partial tags become literal text. */
  flush(): { content: string; thinking: string };
}

const OPEN_TAG = "<think>";
const CLOSE_TAG = "</think>";

export function createThinkParser(): ThinkParser {
  let tagBuffer = "";
  let inThinking = false;

  function feed(raw: string): { content: string; thinking: string } {
    tagBuffer += raw;
    let content = "";
    let thinking = "";

    while (tagBuffer.length > 0) {
      if (inThinking) {
        const closeIdx = tagBuffer.indexOf(CLOSE_TAG);
        if (closeIdx === -1) {
          const ltIdx = tagBuffer.lastIndexOf("<");
          if (ltIdx >= 0 && CLOSE_TAG.startsWith(tagBuffer.slice(ltIdx))) {
            thinking += tagBuffer.slice(0, ltIdx);
            tagBuffer = tagBuffer.slice(ltIdx);
            return { content, thinking };
          }
          thinking += tagBuffer;
          tagBuffer = "";
          return { content, thinking };
        }
        thinking += tagBuffer.slice(0, closeIdx);
        inThinking = false;
        tagBuffer = tagBuffer.slice(closeIdx + CLOSE_TAG.length);
      } else {
        const openIdx = tagBuffer.indexOf(OPEN_TAG);
        if (openIdx === -1) {
          const ltIdx = tagBuffer.lastIndexOf("<");
          if (ltIdx >= 0 && OPEN_TAG.startsWith(tagBuffer.slice(ltIdx))) {
            content += tagBuffer.slice(0, ltIdx);
            tagBuffer = tagBuffer.slice(ltIdx);
            return { content, thinking };
          }
          content += tagBuffer;
          tagBuffer = "";
          return { content, thinking };
        }
        content += tagBuffer.slice(0, openIdx);
        inThinking = true;
        tagBuffer = tagBuffer.slice(openIdx + OPEN_TAG.length);
      }
    }
    return { content, thinking };
  }

  function flush(): { content: string; thinking: string } {
    if (!tagBuffer) return { content: "", thinking: "" };
    const out = inThinking
      ? { content: "", thinking: tagBuffer }
      : { content: tagBuffer, thinking: "" };
    tagBuffer = "";
    inThinking = false;
    return out;
  }

  return { feed, flush };
}
