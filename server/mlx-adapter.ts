// ============================================================
// MLX-LM Adapter — Translates between Ollama and OpenAI formats
// Used when config.ollama.backend === "mlx"
// ============================================================

// ---------------------------------------------------------------------------
// Request translation: Ollama → OpenAI
// ---------------------------------------------------------------------------

export function ollamaRequestToOpenAI(
  body: Record<string, unknown>
): Record<string, unknown> {
  const options = (body.options || {}) as Record<string, unknown>;
  const req: Record<string, unknown> = {
    model: body.model,
    messages: body.messages,
    stream: body.stream ?? false,
  };
  if (options.temperature != null) req.temperature = options.temperature;
  if (options.top_p != null) req.top_p = options.top_p;
  if (options.num_predict != null) req.max_tokens = options.num_predict;
  if (body.tools) req.tools = body.tools;
  return req;
}

// ---------------------------------------------------------------------------
// Non-streaming response translation: OpenAI → Ollama
// ---------------------------------------------------------------------------

export function openAIResponseToOllama(
  data: Record<string, unknown>,
  model: string
): Record<string, unknown> {
  const choices = data.choices as Array<Record<string, unknown>> | undefined;
  const choice = choices?.[0] || {};
  const message = choice.message as Record<string, unknown> | undefined;
  const usage = data.usage as Record<string, number> | undefined;

  return {
    model,
    created_at: new Date().toISOString(),
    message: {
      role: message?.role || "assistant",
      content: message?.content || "",
      ...(message?.tool_calls
        ? { tool_calls: translateToolCalls(message.tool_calls as unknown[]) }
        : {}),
    },
    done: true,
    ...(usage
      ? {
          prompt_eval_count: usage.prompt_tokens,
          eval_count: usage.completion_tokens,
        }
      : {}),
  };
}

// ---------------------------------------------------------------------------
// Streaming: Parse SSE and emit NDJSON chunks
// ---------------------------------------------------------------------------

/**
 * Transform an OpenAI SSE stream into Ollama NDJSON chunks.
 * Reads from a fetch Response body, writes translated lines to the Express response.
 */
export async function streamOpenAIToOllama(
  upstream: ReadableStream<Uint8Array>,
  res: {
    write: (chunk: string) => boolean;
    end: () => void;
  },
  model: string
): Promise<void> {
  const reader = upstream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  // Accumulate tool call arguments across chunks
  const toolCallBuffers: Map<
    number,
    { id: string; name: string; args: string }
  > = new Map();
  let inThinkBlock = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // Process complete lines
      const lines = buffer.split("\n");
      buffer = lines.pop() || ""; // Keep incomplete last line

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(":")) continue; // Skip empty lines and comments
        if (trimmed === "data: [DONE]") {
          // Close any open think block and emit final chunk
          const finalContent = inThinkBlock ? "</think>" : "";
          inThinkBlock = false;
          const finalChunk: Record<string, unknown> = {
            model,
            created_at: new Date().toISOString(),
            message: { role: "assistant", content: finalContent },
            done: true,
          };
          if (toolCallBuffers.size > 0) {
            finalChunk.message = {
              role: "assistant",
              content: finalContent,
              tool_calls: flushToolCallBuffers(toolCallBuffers),
            };
          }
          res.write(JSON.stringify(finalChunk) + "\n");
          continue;
        }
        if (!trimmed.startsWith("data: ")) continue;

        try {
          const json = JSON.parse(trimmed.slice(6));
          const choices = json.choices as Array<Record<string, unknown>>;
          const delta = choices?.[0]?.delta as
            | Record<string, unknown>
            | undefined;
          const finishReason = choices?.[0]?.finish_reason;

          if (!delta) continue;

          // Buffer tool call fragments
          const rawToolCalls = delta.tool_calls as
            | Array<Record<string, unknown>>
            | undefined;
          if (
            rawToolCalls &&
            rawToolCalls.length > 0 &&
            rawToolCalls[0].function
          ) {
            for (const tc of rawToolCalls) {
              const idx = (tc.index as number) ?? 0;
              const fn = tc.function as Record<string, string> | undefined;
              if (!toolCallBuffers.has(idx)) {
                toolCallBuffers.set(idx, {
                  id: (tc.id as string) || "",
                  name: fn?.name || "",
                  args: "",
                });
              }
              const buf = toolCallBuffers.get(idx)!;
              if (fn?.name) buf.name = fn.name;
              if (fn?.arguments) buf.args += fn.arguments;
            }
            continue; // Don't emit content chunks for tool call fragments
          }

          // Build content: include reasoning in <think> tags for frontend parsing
          const reasoning = delta.reasoning as string | undefined;
          const content = delta.content as string | undefined;
          let outputContent = "";

          if (reasoning && !inThinkBlock) {
            outputContent = "<think>" + reasoning;
            inThinkBlock = true;
          } else if (reasoning && inThinkBlock) {
            outputContent = reasoning;
          } else if (content && inThinkBlock) {
            outputContent = "</think>" + content;
            inThinkBlock = false;
          } else if (content) {
            outputContent = content;
          }

          // Skip empty chunks (no content or reasoning)
          if (!outputContent && !finishReason) continue;

          // Emit content chunk
          const ollamaChunk: Record<string, unknown> = {
            model,
            created_at: new Date().toISOString(),
            message: {
              role: "assistant",
              content: outputContent,
            },
            done: finishReason === "stop",
          };

          // If finish_reason is tool_calls, flush buffered tool calls
          if (finishReason === "tool_calls" && toolCallBuffers.size > 0) {
            ollamaChunk.message = {
              role: "assistant",
              content: "",
              tool_calls: flushToolCallBuffers(toolCallBuffers),
            };
            ollamaChunk.done = true;
          }

          res.write(JSON.stringify(ollamaChunk) + "\n");
        } catch {
          // Skip malformed SSE lines
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Model list translation: OpenAI → Ollama
// ---------------------------------------------------------------------------

export function openAIModelsToOllama(data: {
  data: Array<{ id: string; [k: string]: unknown }>;
}): { models: Array<Record<string, unknown>> } {
  return {
    models: data.data.map(m => ({
      name: m.id,
      model: m.id,
      modified_at: new Date().toISOString(),
      size: 0,
      digest: "",
      details: {
        format: "mlx",
        family: "mlx",
        families: ["mlx"],
        parameter_size: "",
        quantization_level: "",
      },
    })),
  };
}

// ---------------------------------------------------------------------------
// Tool call helpers
// ---------------------------------------------------------------------------

function translateToolCalls(
  toolCalls: unknown[]
): Array<{ function: { name: string; arguments: Record<string, unknown> } }> {
  return (toolCalls as Array<Record<string, unknown>>).map(tc => {
    const fn = tc.function as Record<string, unknown>;
    let args: Record<string, unknown> = {};
    if (typeof fn.arguments === "string") {
      try {
        args = JSON.parse(fn.arguments);
      } catch {
        args = { _raw: fn.arguments };
      }
    } else if (typeof fn.arguments === "object" && fn.arguments) {
      args = fn.arguments as Record<string, unknown>;
    }
    return {
      function: {
        name: fn.name as string,
        arguments: args,
      },
    };
  });
}

function flushToolCallBuffers(
  buffers: Map<number, { id: string; name: string; args: string }>
): Array<{ function: { name: string; arguments: Record<string, unknown> } }> {
  const result = Array.from(buffers.values()).map(buf => {
    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(buf.args);
    } catch {
      args = { _raw: buf.args };
    }
    return {
      function: {
        name: buf.name,
        arguments: args,
      },
    };
  });
  buffers.clear();
  return result;
}
