// ============================================================
// Chat Context — State management for conversations
// Geepers Chat Demo — Ollama-only with config-file-driven settings
// ============================================================

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useRef,
  useEffect,
  useState,
} from "react";
import { v4 as uuidv4 } from "uuid";
import type {
  ChatMessage,
  Conversation,
  AppSettings,
  GeepersConfig,
  OllamaTool,
  OllamaModel,
  ToolCall,
  DispatchConfig,
} from "@/lib/types";
import { DEFAULT_SETTINGS, DEFAULT_DISPATCH } from "@/lib/types";
import { ollamaClient } from "@/lib/ollama-client";
import {
  getToolSchemas,
  executeTool,
  isToolError,
  fetchToolRegistry,
  type ToolRegistry,
  type ToolCategory,
} from "@/lib/tool-service";

// State
interface ChatState {
  conversations: Conversation[];
  activeConversationId: string | null;
  settings: AppSettings;
  models: OllamaModel[];
  isConnected: boolean;
  isGenerating: boolean;
  error: string | null;
  sidebarOpen: boolean;
  settingsOpen: boolean;
  referencePanelOpen: boolean;
  toolRegistry: ToolRegistry | null;
  toolSchemas: OllamaTool[];
  dispatchConfig: DispatchConfig;
}

const initialState: ChatState = {
  conversations: [],
  activeConversationId: null,
  settings: DEFAULT_SETTINGS,
  models: [],
  isConnected: false,
  isGenerating: false,
  error: null,
  sidebarOpen: typeof window !== "undefined" && window.innerWidth >= 1024,
  settingsOpen: false,
  referencePanelOpen: false,
  toolRegistry: null,
  toolSchemas: [],
  dispatchConfig: DEFAULT_DISPATCH,
};

// Actions
type ChatAction =
  | { type: "SET_CONVERSATIONS"; payload: Conversation[] }
  | { type: "ADD_CONVERSATION"; payload: Conversation }
  | {
      type: "UPDATE_CONVERSATION";
      payload: { id: string; updates: Partial<Conversation> };
    }
  | { type: "DELETE_CONVERSATION"; payload: string }
  | { type: "SET_ACTIVE_CONVERSATION"; payload: string | null }
  | {
      type: "ADD_MESSAGE";
      payload: { conversationId: string; message: ChatMessage };
    }
  | {
      type: "UPDATE_MESSAGE";
      payload: {
        conversationId: string;
        messageId: string;
        updates: Partial<ChatMessage>;
      };
    }
  | { type: "SET_SETTINGS"; payload: Partial<AppSettings> }
  | { type: "SET_MODELS"; payload: OllamaModel[] }
  | { type: "SET_CONNECTED"; payload: boolean }
  | { type: "SET_GENERATING"; payload: boolean }
  | { type: "SET_ERROR"; payload: string | null }
  | { type: "TOGGLE_SIDEBAR" }
  | { type: "SET_SIDEBAR"; payload: boolean }
  | { type: "TOGGLE_SETTINGS" }
  | { type: "SET_SETTINGS_OPEN"; payload: boolean }
  | { type: "TOGGLE_REFERENCE_PANEL" }
  | { type: "SET_REFERENCE_PANEL"; payload: boolean }
  | { type: "SET_TOOL_REGISTRY"; payload: ToolRegistry }
  | { type: "SET_TOOL_SCHEMAS"; payload: OllamaTool[] }
  | { type: "SET_DISPATCH"; payload: Partial<DispatchConfig> };

function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "SET_CONVERSATIONS":
      return { ...state, conversations: action.payload };
    case "ADD_CONVERSATION":
      return {
        ...state,
        conversations: [action.payload, ...state.conversations],
      };
    case "UPDATE_CONVERSATION":
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === action.payload.id ? { ...c, ...action.payload.updates } : c
        ),
      };
    case "DELETE_CONVERSATION": {
      const filtered = state.conversations.filter(c => c.id !== action.payload);
      return {
        ...state,
        conversations: filtered,
        activeConversationId:
          state.activeConversationId === action.payload
            ? filtered[0]?.id || null
            : state.activeConversationId,
      };
    }
    case "SET_ACTIVE_CONVERSATION":
      return { ...state, activeConversationId: action.payload };
    case "ADD_MESSAGE":
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === action.payload.conversationId
            ? {
                ...c,
                messages: [...c.messages, action.payload.message],
                updatedAt: Date.now(),
              }
            : c
        ),
      };
    case "UPDATE_MESSAGE":
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === action.payload.conversationId
            ? {
                ...c,
                messages: c.messages.map(m =>
                  m.id === action.payload.messageId
                    ? { ...m, ...action.payload.updates }
                    : m
                ),
              }
            : c
        ),
      };
    case "SET_SETTINGS":
      return { ...state, settings: { ...state.settings, ...action.payload } };
    case "SET_MODELS":
      return { ...state, models: action.payload };
    case "SET_CONNECTED":
      return { ...state, isConnected: action.payload };
    case "SET_GENERATING":
      return { ...state, isGenerating: action.payload };
    case "SET_ERROR":
      return { ...state, error: action.payload };
    case "TOGGLE_SIDEBAR":
      return { ...state, sidebarOpen: !state.sidebarOpen };
    case "SET_SIDEBAR":
      return { ...state, sidebarOpen: action.payload };
    case "TOGGLE_SETTINGS":
      return { ...state, settingsOpen: !state.settingsOpen };
    case "SET_SETTINGS_OPEN":
      return { ...state, settingsOpen: action.payload };
    case "TOGGLE_REFERENCE_PANEL":
      return { ...state, referencePanelOpen: !state.referencePanelOpen };
    case "SET_REFERENCE_PANEL":
      return { ...state, referencePanelOpen: action.payload };
    case "SET_TOOL_REGISTRY":
      return { ...state, toolRegistry: action.payload };
    case "SET_TOOL_SCHEMAS":
      return { ...state, toolSchemas: action.payload };
    case "SET_DISPATCH":
      return {
        ...state,
        dispatchConfig: { ...state.dispatchConfig, ...action.payload },
      };
    default:
      return state;
  }
}

// Context
interface ChatContextType {
  state: ChatState;
  dispatch: React.Dispatch<ChatAction>;
  sendMessage: (content: string, images?: string[]) => Promise<void>;
  createConversation: () => string;
  deleteConversation: (id: string) => void;
  stopGeneration: () => void;
  refreshModels: () => Promise<void>;
  refreshTools: () => Promise<void>;
  checkConnection: () => Promise<void>;
  activeConversation: Conversation | null;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

// Storage helpers
const STORAGE_KEY = "ollama-chat-data";
const SETTINGS_KEY = "ollama-chat-settings";

function loadFromStorage(): {
  conversations: Conversation[];
  settings: AppSettings;
} {
  try {
    const convData = localStorage.getItem(STORAGE_KEY);
    const settingsData = localStorage.getItem(SETTINGS_KEY);
    const storedSettings: Partial<AppSettings> = settingsData
      ? JSON.parse(settingsData)
      : {};
    return {
      conversations: convData ? JSON.parse(convData) : [],
      settings: { ...DEFAULT_SETTINGS, ...storedSettings },
    };
  } catch {
    return { conversations: [], settings: DEFAULT_SETTINGS };
  }
}

function saveConversations(conversations: Conversation[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  } catch {
    // Storage full or unavailable
  }
}

function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or unavailable
  }
}

// Provider
export function ChatProvider({ children }: { children: React.ReactNode }) {
  const stored = loadFromStorage();
  const [state, dispatch] = useReducer(chatReducer, {
    ...initialState,
    conversations: stored.conversations,
    settings: stored.settings,
    activeConversationId: stored.conversations[0]?.id || null,
  });

  const abortRef = useRef<AbortController | null>(null);

  // Refs for latest state — avoids stale closures in sendMessage
  const conversationsRef = useRef(state.conversations);
  useEffect(() => { conversationsRef.current = state.conversations; }, [state.conversations]);
  const activeIdRef = useRef(state.activeConversationId);
  useEffect(() => { activeIdRef.current = state.activeConversationId; }, [state.activeConversationId]);

  // Conversations now persist across page reloads via localStorage.
  // Use the "New Chat" button or sidebar to start fresh.

  // Fetch server config on mount
  const [configLoaded, setConfigLoaded] = useState(false);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}api/config`.replace("//", "/"))
      .then(r => r.json())
      .then((config: GeepersConfig) => {
        dispatch({
          type: "SET_SETTINGS",
          payload: {
            provider: "ollama",
            connectionMode: config.ollama.url.includes("ollama.com")
              ? "cloud"
              : "local",
            ollamaUrl: config.ollama.url,
            defaultModel: config.ollama.model,
            temperature: config.app.temperature,
            topP: config.app.topP,
            maxTokens: config.app.maxTokens,
            systemPrompt: config.app.systemPrompt,
            enableTools: config.app.enableTools,
          },
        });
        setConfigLoaded(true);
      })
      .catch(() => setConfigLoaded(true)); // Use defaults on failure
  }, []);

  // Persist conversations
  useEffect(() => {
    saveConversations(state.conversations);
  }, [state.conversations]);

  // Persist settings and sync client configuration
  useEffect(() => {
    saveSettings(state.settings);
    ollamaClient.configure({
      baseUrl: state.settings.ollamaUrl,
      connectionMode: state.settings.connectionMode,
    });
  }, [state.settings]);

  // Check connection on mount and when URL changes
  const checkConnection = useCallback(async () => {
    const connected = await ollamaClient.checkConnection();
    dispatch({ type: "SET_CONNECTED", payload: connected });
    if (connected) {
      dispatch({ type: "SET_ERROR", payload: null });
    }
  }, []);

  const refreshModels = useCallback(async () => {
    try {
      const models = await ollamaClient.listModels();
      dispatch({ type: "SET_MODELS", payload: models });
    } catch {
      dispatch({ type: "SET_MODELS", payload: [] });
    }
  }, []);

  // Fetch tool registry and build schemas
  const refreshTools = useCallback(async () => {
    try {
      const registry = await fetchToolRegistry();
      dispatch({ type: "SET_TOOL_REGISTRY", payload: registry });

      // Build tool schemas with module filtering
      const enabledModules =
        state.settings.enabledToolModules.length > 0
          ? new Set(state.settings.enabledToolModules)
          : undefined; // undefined = all enabled
      const schemas = await getToolSchemas(enabledModules);
      dispatch({ type: "SET_TOOL_SCHEMAS", payload: schemas });
    } catch {
      // Silently fail — builtins still work
    }
  }, [state.settings.enabledToolModules]);

  useEffect(() => {
    checkConnection();
    refreshModels();
    refreshTools();
    const interval = setInterval(checkConnection, 30000);
    return () => clearInterval(interval);
  }, [checkConnection, refreshModels, refreshTools]);

  const activeConversation =
    state.conversations.find(c => c.id === state.activeConversationId) || null;

  const createConversation = useCallback(() => {
    const id = uuidv4();
    const conv: Conversation = {
      id,
      title: "New Chat",
      messages: [],
      model: state.settings.defaultModel,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      systemPrompt: state.settings.systemPrompt,
    };
    dispatch({ type: "ADD_CONVERSATION", payload: conv });
    dispatch({ type: "SET_ACTIVE_CONVERSATION", payload: id });
    return id;
  }, [state.settings.defaultModel, state.settings.systemPrompt]);

  const deleteConversation = useCallback((id: string) => {
    dispatch({ type: "DELETE_CONVERSATION", payload: id });
  }, []);

  const stopGeneration = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    dispatch({ type: "SET_GENERATING", payload: false });
  }, []);

  const sendMessage = useCallback(
    async (content: string, images?: string[]) => {
      if (state.isGenerating) return; // Prevent concurrent sends

      let convId = activeIdRef.current;

      // Create conversation if none active
      if (!convId) {
        convId = createConversation();
      }

      const currentConv = conversationsRef.current.find(c => c.id === convId);

      // Add user message
      const userMsg: ChatMessage = {
        id: uuidv4(),
        role: "user",
        content,
        timestamp: Date.now(),
        images,
      };
      dispatch({
        type: "ADD_MESSAGE",
        payload: { conversationId: convId!, message: userMsg },
      });

      // Auto-title from first message
      if (!currentConv || currentConv.messages.length === 0) {
        const title = content.slice(0, 50) + (content.length > 50 ? "..." : "");
        dispatch({
          type: "UPDATE_CONVERSATION",
          payload: { id: convId!, updates: { title } },
        });
      }

      // ----- Forced dispatch: Research or Search mode -----
      // Executes the orchestrator tool directly, then feeds the result
      // to the LLM for synthesis via the normal tool chain path.
      const dc = state.dispatchConfig;
      if (dc.mode === "research" || dc.mode === "search") {
        const toolName =
          dc.mode === "research" ? "deep_research" : "multi_search";
        const toolArgs: Record<string, unknown> = {
          query: content,
          num_agents: dc.agentCount,
        };
        if (dc.mode === "research") {
          toolArgs.depth = dc.researchDepth;
        } else if (dc.searchSources.length > 0) {
          toolArgs.sources = dc.searchSources;
        }

        dispatch({ type: "SET_GENERATING", payload: true });
        dispatch({ type: "SET_ERROR", payload: null });

        const abortController = new AbortController();
        abortRef.current = abortController;

        // Show tool execution card
        const toolMsgId = uuidv4();
        dispatch({
          type: "ADD_MESSAGE",
          payload: {
            conversationId: convId!,
            message: {
              id: toolMsgId,
              role: "tool",
              content: "",
              toolName,
              timestamp: Date.now(),
              toolResults: [
                { toolName, result: "", status: "running" },
              ],
            },
          },
        });

        try {
          const result = await executeTool(toolName, toolArgs);
          const isError = isToolError(result);
          dispatch({
            type: "UPDATE_MESSAGE",
            payload: {
              conversationId: convId!,
              messageId: toolMsgId,
              updates: {
                content: result,
                toolResults: [
                  { toolName, result, status: isError ? "error" : "success" },
                ],
              },
            },
          });

          if (!isError) {
            // Build proper message history with assistant tool_calls + tool result
            const synthMsgs: Array<{ role: string; content: string; tool_calls?: ToolCall[]; tool_name?: string }> = [];
            const sysPrompt =
              currentConv?.systemPrompt || state.settings.systemPrompt;
            if (sysPrompt) synthMsgs.push({ role: "system", content: sysPrompt });
            for (const m of currentConv?.messages || []) {
              if (m.role !== "system") synthMsgs.push({ role: m.role, content: m.content });
            }
            synthMsgs.push({ role: "user", content });
            // Assistant message that "called" the tool (proper conversation flow)
            synthMsgs.push({
              role: "assistant",
              content: "",
              tool_calls: [{ function: { name: toolName, arguments: toolArgs } }] as ToolCall[],
            });
            synthMsgs.push({ role: "tool", content: result, tool_name: toolName });

            // Stream synthesis response
            const assistantId = uuidv4();
            dispatch({
              type: "ADD_MESSAGE",
              payload: {
                conversationId: convId!,
                message: {
                  id: assistantId,
                  role: "assistant",
                  content: "",
                  timestamp: Date.now(),
                  isStreaming: true,
                  model: state.settings.defaultModel,
                },
              },
            });

            const request = ollamaClient.buildRequest(synthMsgs, state.settings);
            let synthContent = "";
            for await (const chunk of ollamaClient.streamChat(request, abortController.signal)) {
              const text = chunk.message?.content || "";
              if (text) {
                synthContent += text;
                dispatch({
                  type: "UPDATE_MESSAGE",
                  payload: {
                    conversationId: convId!,
                    messageId: assistantId,
                    updates: { content: synthContent },
                  },
                });
              }
              if (chunk.done) break;
            }

            dispatch({
              type: "UPDATE_MESSAGE",
              payload: {
                conversationId: convId!,
                messageId: assistantId,
                updates: { content: synthContent, isStreaming: false },
              },
            });
          }
        } catch (err) {
          if (!(err instanceof Error && err.name === "AbortError")) {
            const msg =
              err instanceof Error ? err.message : "Something went wrong";
            dispatch({ type: "SET_ERROR", payload: msg });
          }
        } finally {
          dispatch({ type: "SET_GENERATING", payload: false });
          abortRef.current = null;
        }
        return;
      }

      // Create assistant message placeholder
      const assistantMsgId = uuidv4();
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
        isStreaming: true,
        model: state.settings.defaultModel,
      };
      dispatch({
        type: "ADD_MESSAGE",
        payload: { conversationId: convId!, message: assistantMsg },
      });
      dispatch({ type: "SET_GENERATING", payload: true });
      dispatch({ type: "SET_ERROR", payload: null });

      // Build messages array for API
      const allMessages = [...(currentConv?.messages || []), userMsg];
      const apiMessages = [];

      // Add system prompt if set
      const sysPrompt =
        currentConv?.systemPrompt || state.settings.systemPrompt;
      if (sysPrompt) {
        apiMessages.push({ role: "system", content: sysPrompt });
      }

      for (const m of allMessages) {
        if (m.role === "system") continue;
        const apiMsg: Record<string, unknown> = {
          role: m.role,
          content: m.content,
        };
        if (m.images?.length)
          apiMsg.images = m.images.map(img =>
            img.includes(",") ? img.split(",")[1] : img
          );
        if (m.toolCalls?.length) apiMsg.tool_calls = m.toolCalls;
        if (m.toolName) apiMsg.tool_name = m.toolName;
        apiMessages.push(
          apiMsg as {
            role: string;
            content: string;
            images?: string[];
            tool_calls?: ToolCall[];
            tool_name?: string;
          }
        );
      }

      const abortController = new AbortController();
      abortRef.current = abortController;

      // Get current tool schemas (builtins + remote)
      const currentTools = state.settings.enableTools ? state.toolSchemas : [];

      // --- Recursive tool chain ---
      const MAX_CHAIN_DEPTH = 5;
      let activeMsgId = assistantMsgId; // tracks the current assistant message for error handling

      /** Stream a model response, returning content, thinking, tool calls, and token stats. */
      async function streamModelResponse(
        request: ReturnType<typeof ollamaClient.buildRequest>,
        msgId: string,
        signal: AbortSignal
      ) {
        let content = "";
        let thinking = "";
        let toolCalls: ToolCall[] = [];
        let tokenStats: ChatMessage["tokenStats"] | undefined;

        if (state.settings.streamResponses) {
          // Buffered think-tag parser: handles tags split across SSE chunks
          let tagBuffer = "";
          let inThinking = false;

          const processText = (raw: string) => {
            tagBuffer += raw;

            while (tagBuffer.length > 0) {
              if (inThinking) {
                const closeIdx = tagBuffer.indexOf("</think>");
                if (closeIdx === -1) {
                  // No closing tag yet — check for potential partial </think> at end
                  const ltIdx = tagBuffer.lastIndexOf("<");
                  if (ltIdx >= 0 && "</think>".startsWith(tagBuffer.slice(ltIdx))) {
                    thinking += tagBuffer.slice(0, ltIdx);
                    tagBuffer = tagBuffer.slice(ltIdx);
                    return;
                  }
                  thinking += tagBuffer;
                  tagBuffer = "";
                  return;
                }
                thinking += tagBuffer.slice(0, closeIdx);
                inThinking = false;
                tagBuffer = tagBuffer.slice(closeIdx + 8); // 8 = "</think>".length
              } else {
                const openIdx = tagBuffer.indexOf("<think>");
                if (openIdx === -1) {
                  // No opening tag — check for potential partial tag at end
                  const ltIdx = tagBuffer.lastIndexOf("<");
                  if (ltIdx >= 0 && "<think>".startsWith(tagBuffer.slice(ltIdx))) {
                    content += tagBuffer.slice(0, ltIdx);
                    tagBuffer = tagBuffer.slice(ltIdx);
                    return;
                  }
                  content += tagBuffer;
                  tagBuffer = "";
                  return;
                }
                content += tagBuffer.slice(0, openIdx);
                inThinking = true;
                tagBuffer = tagBuffer.slice(openIdx + 7); // 7 = "<think>".length
              }
            }
          }

          for await (const chunk of ollamaClient.streamChat(request, signal)) {
            const text = chunk.message?.content || "";

            if (text) {
              processText(text);
              dispatch({
                type: "UPDATE_MESSAGE",
                payload: {
                  conversationId: convId!,
                  messageId: msgId,
                  updates: {
                    content,
                    ...(thinking ? { thinking } : {}),
                  },
                },
              });
            }

            if (chunk.message?.tool_calls?.length) {
              toolCalls = [...toolCalls, ...chunk.message.tool_calls];
              // Dispatch so UI reflects tool call collection (even without text)
              dispatch({
                type: "UPDATE_MESSAGE",
                payload: {
                  conversationId: convId!,
                  messageId: msgId,
                  updates: {
                    content,
                    toolCalls,
                    ...(thinking ? { thinking } : {}),
                  },
                },
              });
            }

            if (chunk.done) {
              if (chunk.eval_count) {
                tokenStats = {
                  evalCount: chunk.eval_count,
                  evalDuration: chunk.eval_duration || 0,
                  promptEvalCount: chunk.prompt_eval_count || 0,
                  totalDuration: chunk.total_duration || 0,
                };
              }
              break;
            }
          }
          // Flush any remaining buffer content (partial tags become literal text)
          if (tagBuffer) {
            if (inThinking) thinking += tagBuffer;
            else content += tagBuffer;
          }
        } else {
          const response = await ollamaClient.chat(request, signal);
          content = response.message?.content || "";
          if (response.message?.tool_calls?.length) {
            toolCalls = response.message.tool_calls;
          }
        }

        return { content, thinking, toolCalls, tokenStats };
      }

      /** Execute tool calls and dispatch UI messages for each. */
      async function executeToolCalls(toolCalls: ToolCall[]) {
        const results: Array<{ name: string; result: string }> = [];
        for (const tc of toolCalls) {
          const toolMsg: ChatMessage = {
            id: uuidv4(),
            role: "tool",
            content: "",
            toolName: tc.function.name,
            timestamp: Date.now(),
            toolResults: [
              { toolName: tc.function.name, result: "", status: "running" },
            ],
          };
          dispatch({
            type: "ADD_MESSAGE",
            payload: { conversationId: convId!, message: toolMsg },
          });

          const result = await executeTool(
            tc.function.name,
            tc.function.arguments
          );
          const isError = isToolError(result);
          results.push({ name: tc.function.name, result });

          dispatch({
            type: "UPDATE_MESSAGE",
            payload: {
              conversationId: convId!,
              messageId: toolMsg.id,
              updates: {
                content: result,
                toolResults: [
                  {
                    toolName: tc.function.name,
                    result,
                    status: isError ? "error" : "success",
                  },
                ],
              },
            },
          });
        }
        return results;
      }

      /** Parse and strip suggestion chips from content. */
      function extractSuggestions(text: string): {
        content: string;
        suggestions?: string[];
      } {
        const match = text.match(/\[suggestions:\s*(\[[\s\S]*?\])\s*\]/);
        if (!match) return { content: text };
        try {
          const suggestions = JSON.parse(match[1]);
          return { content: text.replace(match[0], "").trim(), suggestions };
        } catch {
          return { content: text };
        }
      }

      /** Recursive tool chain: stream response, execute tools if needed, recurse. */
      async function runToolChain(
        messages: Array<{
          role: string;
          content: string;
          images?: string[];
          tool_calls?: ToolCall[];
          tool_name?: string;
        }>,
        depth: number = 0
      ): Promise<void> {
        // Create assistant message placeholder
        const msgId = depth === 0 ? assistantMsgId : uuidv4();
        if (depth > 0) {
          dispatch({
            type: "ADD_MESSAGE",
            payload: {
              conversationId: convId!,
              message: {
                id: msgId,
                role: "assistant",
                content: "",
                timestamp: Date.now(),
                isStreaming: true,
                model: state.settings.defaultModel,
              },
            },
          });
        }
        activeMsgId = msgId;

        // Build request — include tools unless we've hit max depth
        const request = ollamaClient.buildRequest(messages, state.settings);
        if (
          state.settings.enableTools &&
          currentTools.length > 0 &&
          depth < MAX_CHAIN_DEPTH - 1
        ) {
          request.tools = currentTools;
        }

        // Stream model response
        const { content, thinking, toolCalls, tokenStats } =
          await streamModelResponse(request, msgId, abortController.signal);

        // If model produced tool calls and we haven't hit max depth, chain
        if (toolCalls.length > 0 && depth < MAX_CHAIN_DEPTH - 1) {
          dispatch({
            type: "UPDATE_MESSAGE",
            payload: {
              conversationId: convId!,
              messageId: msgId,
              updates: {
                content,
                toolCalls,
                isStreaming: false,
                thinking: thinking || undefined,
              },
            },
          });

          const toolResults = await executeToolCalls(toolCalls);

          // Build follow-up messages and recurse
          const nextMessages = [
            ...messages,
            { role: "assistant" as const, content, tool_calls: toolCalls },
            ...toolResults.map(tr => ({
              role: "tool" as const,
              content: tr.result,
              tool_name: tr.name,
            })),
          ];

          return runToolChain(nextMessages, depth + 1);
        }

        // No tool calls (or max depth reached) — finalize
        const { content: finalContent, suggestions } =
          extractSuggestions(content);
        dispatch({
          type: "UPDATE_MESSAGE",
          payload: {
            conversationId: convId!,
            messageId: msgId,
            updates: {
              content: finalContent,
              isStreaming: false,
              thinking: thinking || undefined,
              suggestions,
              tokenStats,
            },
          },
        });
      }

      try {
        await runToolChain(apiMessages);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          dispatch({
            type: "UPDATE_MESSAGE",
            payload: {
              conversationId: convId!,
              messageId: activeMsgId,
              updates: { isStreaming: false, content: "[Stopped]" },
            },
          });
        } else {
          const raw =
            err instanceof Error ? err.message : "Something went wrong";
          // Classify error for user-facing message
          let userMessage: string;
          if (
            raw.includes("timeout") ||
            raw.includes("TimeoutError")
          ) {
            userMessage = "Response took too long. Try again or simplify your question.";
          } else if (
            raw.includes("ECONNREFUSED") ||
            raw.includes("fetch failed") ||
            raw.includes("Cannot connect")
          ) {
            userMessage = "Can't reach the language model server. Check that Ollama is running.";
          } else if (raw.includes("Gateway returned")) {
            userMessage = "The tool service returned an error. Try again without tools.";
          } else {
            userMessage = `Something went wrong: ${raw}`;
          }
          dispatch({ type: "SET_ERROR", payload: userMessage });
          dispatch({
            type: "UPDATE_MESSAGE",
            payload: {
              conversationId: convId!,
              messageId: activeMsgId,
              updates: {
                isStreaming: false,
                content: userMessage,
              },
            },
          });
        }
      } finally {
        dispatch({ type: "SET_GENERATING", payload: false });
        abortRef.current = null;
      }
    },
    [
      state.activeConversationId,
      state.conversations,
      state.settings,
      state.toolSchemas,
      state.dispatchConfig,
      createConversation,
    ]
  );

  return (
    <ChatContext.Provider
      value={{
        state,
        dispatch,
        sendMessage,
        createConversation,
        deleteConversation,
        stopGeneration,
        refreshModels,
        refreshTools,
        checkConnection,
        activeConversation,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat must be used within ChatProvider");
  return ctx;
}
