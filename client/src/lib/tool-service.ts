// ============================================================
// Tool Service — Dynamic tool discovery and execution
// Fetches tools from dr.eamer.dev API gateway via server proxy
// Executes tools server-side and returns results
// ============================================================

import { apiUrl } from "./api-base";
import type { OllamaTool } from "./types";

// --- Types ---

export interface ToolInfo {
  name: string;
  module: string;
  description: string;
  parameters: {
    type: string;
    required?: string[];
    properties: Record<string, unknown>;
  };
}

export interface ToolCategory {
  name: string;
  icon: string;
  description: string;
  tools: Array<{
    name: string;
    description: string;
    parameters: unknown;
  }>;
}

export interface ToolRegistry {
  categories: Record<string, ToolCategory>;
  tools: ToolInfo[];
  count: number;
}

export interface ToolExecutionResult {
  tool: string;
  result: unknown;
  error?: string;
}

// --- Safe math expression evaluator (recursive descent parser) ---

const MATH_CONSTANTS: Record<string, number> = {
  PI: Math.PI,
  E: Math.E,
};

const MATH_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  ceil: Math.ceil,
  floor: Math.floor,
  round: Math.round,
  log: Math.log,
  log2: Math.log2,
  log10: Math.log10,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  pow: Math.pow,
  min: Math.min,
  max: Math.max,
};

// Token types for the lexer
type Token =
  | { type: "number"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" }
  | { type: "eof" };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];

    // Skip whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Numbers (including decimals like .5 or 3.14)
    if (/[0-9.]/.test(ch)) {
      let num = "";
      let hasDot = false;
      while (
        i < expr.length &&
        (/[0-9]/.test(expr[i]) || (expr[i] === "." && !hasDot))
      ) {
        if (expr[i] === ".") hasDot = true;
        num += expr[i++];
      }
      if (num === ".") throw new Error('Unexpected "."');
      tokens.push({ type: "number", value: parseFloat(num) });
      continue;
    }

    // Identifiers (function names and constants)
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = "";
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
        ident += expr[i++];
      }
      tokens.push({ type: "ident", value: ident });
      continue;
    }

    // Two-character operators
    if (ch === "*" && expr[i + 1] === "*") {
      tokens.push({ type: "op", value: "**" });
      i += 2;
      continue;
    }

    // Single-character operators
    if ("+-*/%".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma" });
      i++;
      continue;
    }

    throw new Error(`Unexpected character: "${ch}"`);
  }
  tokens.push({ type: "eof" });
  return tokens;
}

/**
 * Safely evaluate a math expression using a recursive descent parser.
 * Supports: +, -, *, /, %, **, parentheses, unary negation,
 * and whitelisted Math functions/constants.
 * Rejects any non-math content (variables, property access, assignments, etc.)
 *
 * Grammar:
 *   expr       → additive
 *   additive   → multiplicative ( ('+' | '-') multiplicative )*
 *   multiplicative → exponent ( ('*' | '/' | '%') exponent )*
 *   exponent   → unary ( '**' exponent )?       // right-associative
 *   unary      → '-' unary | primary
 *   primary    → NUMBER | '(' expr ')' | IDENT '(' arglist ')' | IDENT
 *   arglist    → expr ( ',' expr )*
 */
function safeEvaluate(expr: string): number {
  const tokens = tokenize(expr);
  let pos = 0;

  function peek(): Token {
    return tokens[pos];
  }
  function advance(): Token {
    return tokens[pos++];
  }

  function expect(type: Token["type"]): Token {
    const t = peek();
    if (t.type !== type) throw new Error(`Expected ${type}, got ${t.type}`);
    return advance();
  }

  // expr → additive
  function parseExpr(): number {
    return parseAdditive();
  }

  // additive → multiplicative ( ('+' | '-') multiplicative )*
  function parseAdditive(): number {
    let left = parseMultiplicative();
    while (
      (peek().type === "op" &&
        (peek() as { type: "op"; value: string }).value === "+") ||
      (peek().type === "op" &&
        (peek() as { type: "op"; value: string }).value === "-")
    ) {
      const op = (advance() as { type: "op"; value: string }).value;
      const right = parseMultiplicative();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  // multiplicative → exponent ( ('*' | '/' | '%') exponent )*
  function parseMultiplicative(): number {
    let left = parseExponent();
    while (
      peek().type === "op" &&
      ["*", "/", "%"].includes((peek() as { type: "op"; value: string }).value)
    ) {
      const op = (advance() as { type: "op"; value: string }).value;
      const right = parseExponent();
      if (op === "*") left = left * right;
      else if (op === "/") left = left / right;
      else left = left % right;
    }
    return left;
  }

  // exponent → unary ( '**' exponent )?   (right-associative via recursion)
  function parseExponent(): number {
    const base = parseUnary();
    if (
      peek().type === "op" &&
      (peek() as { type: "op"; value: string }).value === "**"
    ) {
      advance();
      const exp = parseExponent(); // right-associative
      return Math.pow(base, exp);
    }
    return base;
  }

  // unary → '-' unary | '+' unary | primary
  function parseUnary(): number {
    if (
      peek().type === "op" &&
      (peek() as { type: "op"; value: string }).value === "-"
    ) {
      advance();
      return -parseUnary();
    }
    if (
      peek().type === "op" &&
      (peek() as { type: "op"; value: string }).value === "+"
    ) {
      advance();
      return parseUnary();
    }
    return parsePrimary();
  }

  // primary → NUMBER | '(' expr ')' | IDENT '(' arglist ')' | IDENT
  function parsePrimary(): number {
    const t = peek();

    // Number literal
    if (t.type === "number") {
      advance();
      return t.value;
    }

    // Parenthesized expression
    if (t.type === "lparen") {
      advance();
      const val = parseExpr();
      expect("rparen");
      return val;
    }

    // Identifier: constant or function call
    if (t.type === "ident") {
      advance();
      const name = t.value;

      // Strip optional "Math." prefix (e.g. "Math.sqrt" → "sqrt", "Math.PI" → "PI")
      const stripped =
        name === "Math" && peek().type === "ident"
          ? null // handled below
          : name;

      // Handle "Math.xxx" dotted form — since our lexer doesn't have a dot token,
      // check if the original expression has "Math." and the lexer split it.
      // Actually, our lexer will choke on '.', so we pre-strip "Math." in a wrapper.
      // For "Math" as standalone identifier: reject it.
      if (stripped === "Math") {
        throw new Error(
          'Use function names directly (e.g. "sqrt(4)") instead of "Math.sqrt(4)"'
        );
      }

      // Function call: ident '(' arglist ')'
      if (peek().type === "lparen") {
        const fn = MATH_FUNCTIONS[name];
        if (!fn) throw new Error(`Unknown function: "${name}"`);
        advance(); // consume '('
        const args: number[] = [];
        if (peek().type !== "rparen") {
          args.push(parseExpr());
          while (peek().type === "comma") {
            advance();
            args.push(parseExpr());
          }
        }
        expect("rparen");
        return fn(...args);
      }

      // Constant
      if (name in MATH_CONSTANTS) return MATH_CONSTANTS[name];

      throw new Error(
        `Unknown identifier: "${name}". Allowed constants: PI, E`
      );
    }

    throw new Error(`Unexpected token: ${t.type}`);
  }

  const result = parseExpr();

  // Ensure we consumed everything
  if (peek().type !== "eof") {
    throw new Error(`Unexpected token after expression: ${peek().type}`);
  }

  return result;
}

// --- Built-in tools (always available, executed client-side) ---

const BUILTIN_TOOL_NAMES = new Set([
  "get_current_time",
  "calculate",
  "get_user_location",
]);

export function isBuiltinTool(name: string): boolean {
  return BUILTIN_TOOL_NAMES.has(name);
}

export function executeBuiltinTool(
  name: string,
  args: Record<string, unknown>
): string | Promise<string> {
  switch (name) {
    case "get_current_time": {
      const tz =
        (args.timezone as string) ||
        Intl.DateTimeFormat().resolvedOptions().timeZone;
      try {
        return new Date().toLocaleString("en-US", {
          timeZone: tz,
          dateStyle: "full",
          timeStyle: "long",
        });
      } catch {
        return new Date().toLocaleString();
      }
    }
    case "calculate": {
      const expr = (args.expression as string).replace(/\bMath\./g, ""); // normalize "Math.sqrt" → "sqrt", "Math.PI" → "PI"
      try {
        const result = safeEvaluate(expr);
        return String(result);
      } catch (e) {
        return `Error: Could not evaluate "${args.expression}" — ${e instanceof Error ? e.message : "unknown error"}`;
      }
    }
    case "get_user_location": {
      return new Promise<string>(resolve => {
        if (!navigator.geolocation) {
          resolve(
            JSON.stringify({
              error: "Geolocation not available in this browser",
            })
          );
          return;
        }
        navigator.geolocation.getCurrentPosition(
          pos => {
            resolve(
              JSON.stringify({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracy: pos.coords.accuracy,
                timestamp: new Date(pos.timestamp).toISOString(),
              })
            );
          },
          err => {
            resolve(
              JSON.stringify({
                error: `Location access denied: ${err.message}`,
              })
            );
          },
          { enableHighAccuracy: false, timeout: 10000 }
        );
      });
    }
    default:
      return `Unknown built-in tool: ${name}`;
  }
}

// --- Builtin tool schemas (always included) ---

export const BUILTIN_TOOLS: OllamaTool[] = [
  {
    type: "function",
    function: {
      name: "get_current_time",
      description: "Get the current date and time in any timezone",
      parameters: {
        type: "object",
        properties: {
          timezone: {
            type: "string",
            description:
              'IANA timezone, e.g. "America/New_York", "Europe/London"',
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "calculate",
      description: "Evaluate a mathematical expression",
      parameters: {
        type: "object",
        required: ["expression"],
        properties: {
          expression: {
            type: "string",
            description:
              'Math expression, e.g. "2 + 2", "sqrt(144)", "PI * 3**2". Supports: +, -, *, /, %, **, parentheses, sqrt, abs, ceil, floor, round, log, log2, log10, sin, cos, tan, pow, min, max, PI, E',
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_user_location",
      description:
        'Get the user\'s current geographic location via browser GPS. Returns latitude and longitude. Use this before weather queries when the user asks about weather "here" or "nearby" without specifying a city.',
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
];

// --- Remote tool fetching ---

let cachedRegistry: ToolRegistry | null = null;
let cacheTimestamp = 0;
const CLIENT_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export async function fetchToolRegistry(): Promise<ToolRegistry> {
  if (cachedRegistry && Date.now() - cacheTimestamp < CLIENT_CACHE_TTL) {
    return cachedRegistry;
  }
  try {
    const res = await fetch(apiUrl("/api/tools"), {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: ToolRegistry = await res.json();
    cachedRegistry = data;
    cacheTimestamp = Date.now();
    return data;
  } catch {
    return cachedRegistry || { categories: {}, tools: [], count: 0 };
  }
}

/**
 * Get all tool schemas in Ollama/OpenAI function-calling format.
 * Combines built-in tools with remote API tools.
 * Filters by enabled tool modules if provided.
 */
export async function getToolSchemas(
  enabledModules?: Set<string>
): Promise<OllamaTool[]> {
  const tools: OllamaTool[] = [...BUILTIN_TOOLS];

  try {
    const registry = await fetchToolRegistry();
    for (const tool of registry.tools) {
      // Skip if module filtering is active and this module is disabled
      if (enabledModules && !enabledModules.has(tool.module)) continue;

      tools.push({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description || tool.name,
          parameters: (tool.parameters || {
            type: "object",
            properties: {},
          }) as OllamaTool["function"]["parameters"],
        },
      });
    }
  } catch {
    // If remote tools fail, we still have builtins
  }

  return tools;
}

// --- Remote tool execution ---

export async function executeRemoteTool(
  name: string,
  args: Record<string, unknown>
): Promise<string> {
  const toolLabel = name
    .replace(/_/g, " ")
    .replace(/^(get|search|fetch)\s/, "");
  try {
    const res = await fetch(apiUrl("/api/tools/execute"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, arguments: args }),
    });

    let data: Record<string, unknown>;
    try {
      data = await res.json();
    } catch {
      if (!res.ok) {
        return `Error executing ${toolLabel}: server returned ${res.status}`;
      }
      return `Error executing ${toolLabel}: invalid response`;
    }

    if (!res.ok) {
      const errorDetail = data.error || data.details || "";
      if (
        String(errorDetail).includes("timed out") ||
        res.status === 504
      ) {
        return `Error executing ${toolLabel}: request timed out — try again`;
      }
      if (
        String(errorDetail).includes("Cannot connect") ||
        res.status === 502
      ) {
        return `Error executing ${toolLabel}: tool service is unreachable`;
      }
      return `Error executing ${toolLabel}: ${errorDetail || `HTTP ${res.status}`}`;
    }

    // Return result — keep JSON structure for the LLM to interpret
    const result = data.result ?? data;
    if (typeof result === "string") return result;
    return JSON.stringify(result, null, 2);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("timeout") || msg.includes("TimeoutError")) {
      return `Error executing ${toolLabel}: request timed out — try again`;
    }
    if (msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return `Error executing ${toolLabel}: can't reach the server`;
    }
    return `Error executing ${toolLabel}: ${msg || "network error"}`;
  }
}

/**
 * Check if a tool result is an error string.
 */
export function isToolError(result: string): boolean {
  return result.startsWith("Error executing ");
}

/**
 * Execute a tool call — routes to builtin or remote execution.
 */
export async function executeTool(
  name: string,
  args: Record<string, unknown>
): Promise<string> {
  if (isBuiltinTool(name)) {
    return await executeBuiltinTool(name, args);
  }
  return executeRemoteTool(name, args);
}
