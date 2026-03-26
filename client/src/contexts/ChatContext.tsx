// ============================================================
// Chat Context — State management for conversations
// Geepers Chat Demo — Ollama-only with config-file-driven settings
// ============================================================

import React, { createContext, useContext, useReducer, useCallback, useRef, useEffect, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type {
  ChatMessage,
  Conversation,
  AppSettings,
  GeepersConfig,
  OllamaTool,
  OllamaModel,
  ToolCall,
} from '@/lib/types';
import { DEFAULT_SETTINGS } from '@/lib/types';
import { ollamaClient } from '@/lib/ollama-client';
import {
  getToolSchemas,
  executeTool,
  fetchToolRegistry,
  type ToolRegistry,
  type ToolCategory,
} from '@/lib/tool-service';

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
}

const initialState: ChatState = {
  conversations: [],
  activeConversationId: null,
  settings: DEFAULT_SETTINGS,
  models: [],
  isConnected: false,
  isGenerating: false,
  error: null,
  sidebarOpen: false,
  settingsOpen: false,
  referencePanelOpen: false,
  toolRegistry: null,
  toolSchemas: [],
};

// Actions
type ChatAction =
  | { type: 'SET_CONVERSATIONS'; payload: Conversation[] }
  | { type: 'ADD_CONVERSATION'; payload: Conversation }
  | { type: 'UPDATE_CONVERSATION'; payload: { id: string; updates: Partial<Conversation> } }
  | { type: 'DELETE_CONVERSATION'; payload: string }
  | { type: 'SET_ACTIVE_CONVERSATION'; payload: string | null }
  | { type: 'ADD_MESSAGE'; payload: { conversationId: string; message: ChatMessage } }
  | { type: 'UPDATE_MESSAGE'; payload: { conversationId: string; messageId: string; updates: Partial<ChatMessage> } }
  | { type: 'SET_SETTINGS'; payload: Partial<AppSettings> }
  | { type: 'SET_MODELS'; payload: OllamaModel[] }
  | { type: 'SET_CONNECTED'; payload: boolean }
  | { type: 'SET_GENERATING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'TOGGLE_SIDEBAR' }
  | { type: 'SET_SIDEBAR'; payload: boolean }
  | { type: 'TOGGLE_SETTINGS' }
  | { type: 'SET_SETTINGS_OPEN'; payload: boolean }
  | { type: 'TOGGLE_REFERENCE_PANEL' }
  | { type: 'SET_REFERENCE_PANEL'; payload: boolean }
  | { type: 'SET_TOOL_REGISTRY'; payload: ToolRegistry }
  | { type: 'SET_TOOL_SCHEMAS'; payload: OllamaTool[] };

function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'SET_CONVERSATIONS':
      return { ...state, conversations: action.payload };
    case 'ADD_CONVERSATION':
      return { ...state, conversations: [action.payload, ...state.conversations] };
    case 'UPDATE_CONVERSATION':
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === action.payload.id ? { ...c, ...action.payload.updates } : c
        ),
      };
    case 'DELETE_CONVERSATION': {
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
    case 'SET_ACTIVE_CONVERSATION':
      return { ...state, activeConversationId: action.payload };
    case 'ADD_MESSAGE':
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
    case 'UPDATE_MESSAGE':
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === action.payload.conversationId
            ? {
                ...c,
                messages: c.messages.map(m =>
                  m.id === action.payload.messageId ? { ...m, ...action.payload.updates } : m
                ),
              }
            : c
        ),
      };
    case 'SET_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.payload } };
    case 'SET_MODELS':
      return { ...state, models: action.payload };
    case 'SET_CONNECTED':
      return { ...state, isConnected: action.payload };
    case 'SET_GENERATING':
      return { ...state, isGenerating: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'TOGGLE_SIDEBAR':
      return { ...state, sidebarOpen: !state.sidebarOpen };
    case 'SET_SIDEBAR':
      return { ...state, sidebarOpen: action.payload };
    case 'TOGGLE_SETTINGS':
      return { ...state, settingsOpen: !state.settingsOpen };
    case 'SET_SETTINGS_OPEN':
      return { ...state, settingsOpen: action.payload };
    case 'TOGGLE_REFERENCE_PANEL':
      return { ...state, referencePanelOpen: !state.referencePanelOpen };
    case 'SET_REFERENCE_PANEL':
      return { ...state, referencePanelOpen: action.payload };
    case 'SET_TOOL_REGISTRY':
      return { ...state, toolRegistry: action.payload };
    case 'SET_TOOL_SCHEMAS':
      return { ...state, toolSchemas: action.payload };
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
const STORAGE_KEY = 'ollama-chat-data';
const SETTINGS_KEY = 'ollama-chat-settings';

function loadFromStorage(): { conversations: Conversation[]; settings: AppSettings } {
  try {
    const convData = localStorage.getItem(STORAGE_KEY);
    const settingsData = localStorage.getItem(SETTINGS_KEY);
    const storedSettings: Partial<AppSettings> = settingsData ? JSON.parse(settingsData) : {};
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

  // Hard reload clears conversations (sessionStorage survives soft nav only)
  useEffect(() => {
    const SESSION_KEY = 'geepers-session-active';
    if (!sessionStorage.getItem(SESSION_KEY)) {
      // Fresh page load (not a tab restore) — clear old conversations
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.setItem(SESSION_KEY, '1');
      // Reload state from (now empty) storage
      dispatch({ type: 'SET_CONVERSATIONS', payload: [] });
      dispatch({ type: 'SET_ACTIVE_CONVERSATION', payload: null });
    }
  }, []);

  // Fetch server config on mount
  const [configLoaded, setConfigLoaded] = useState(false);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}api/config`.replace('//', '/'))
      .then(r => r.json())
      .then((config: GeepersConfig) => {
        dispatch({
          type: 'SET_SETTINGS',
          payload: {
            provider: 'ollama',
            connectionMode: config.ollama.url.includes('ollama.com') ? 'cloud' : 'local',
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
    dispatch({ type: 'SET_CONNECTED', payload: connected });
    if (connected) {
      dispatch({ type: 'SET_ERROR', payload: null });
    }
  }, []);

  const refreshModels = useCallback(async () => {
    try {
      const models = await ollamaClient.listModels();
      dispatch({ type: 'SET_MODELS', payload: models });
    } catch {
      dispatch({ type: 'SET_MODELS', payload: [] });
    }
  }, []);

  // Fetch tool registry and build schemas
  const refreshTools = useCallback(async () => {
    try {
      const registry = await fetchToolRegistry();
      dispatch({ type: 'SET_TOOL_REGISTRY', payload: registry });

      // Build tool schemas with module filtering
      const enabledModules = state.settings.enabledToolModules.length > 0
        ? new Set(state.settings.enabledToolModules)
        : undefined; // undefined = all enabled
      const schemas = await getToolSchemas(enabledModules);
      dispatch({ type: 'SET_TOOL_SCHEMAS', payload: schemas });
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

  const activeConversation = state.conversations.find(c => c.id === state.activeConversationId) || null;

  const createConversation = useCallback(() => {
    const id = uuidv4();
    const conv: Conversation = {
      id,
      title: 'New Chat',
      messages: [],
      model: state.settings.defaultModel,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      systemPrompt: state.settings.systemPrompt,
    };
    dispatch({ type: 'ADD_CONVERSATION', payload: conv });
    dispatch({ type: 'SET_ACTIVE_CONVERSATION', payload: id });
    return id;
  }, [state.settings.defaultModel, state.settings.systemPrompt]);

  const deleteConversation = useCallback((id: string) => {
    dispatch({ type: 'DELETE_CONVERSATION', payload: id });
  }, []);

  const stopGeneration = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    dispatch({ type: 'SET_GENERATING', payload: false });
  }, []);

  const sendMessage = useCallback(async (content: string, images?: string[]) => {
    let convId = state.activeConversationId;

    // Create conversation if none active
    if (!convId) {
      convId = createConversation();
    }

    const currentConv = state.conversations.find(c => c.id === convId);

    // Add user message
    const userMsg: ChatMessage = {
      id: uuidv4(),
      role: 'user',
      content,
      timestamp: Date.now(),
      images,
    };
    dispatch({ type: 'ADD_MESSAGE', payload: { conversationId: convId!, message: userMsg } });

    // Auto-title from first message
    if (!currentConv || currentConv.messages.length === 0) {
      const title = content.slice(0, 50) + (content.length > 50 ? '...' : '');
      dispatch({ type: 'UPDATE_CONVERSATION', payload: { id: convId!, updates: { title } } });
    }

    // Create assistant message placeholder
    const assistantMsgId = uuidv4();
    const assistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      isStreaming: true,
      model: state.settings.defaultModel,
    };
    dispatch({ type: 'ADD_MESSAGE', payload: { conversationId: convId!, message: assistantMsg } });
    dispatch({ type: 'SET_GENERATING', payload: true });
    dispatch({ type: 'SET_ERROR', payload: null });

    // Build messages array for API
    const allMessages = [...(currentConv?.messages || []), userMsg];
    const apiMessages = [];

    // Add system prompt if set
    const sysPrompt = currentConv?.systemPrompt || state.settings.systemPrompt;
    if (sysPrompt) {
      apiMessages.push({ role: 'system', content: sysPrompt });
    }

    for (const m of allMessages) {
      if (m.role === 'system') continue;
      const apiMsg: Record<string, unknown> = { role: m.role, content: m.content };
      if (m.images?.length) apiMsg.images = m.images;
      if (m.toolCalls?.length) apiMsg.tool_calls = m.toolCalls;
      if (m.toolName) apiMsg.tool_name = m.toolName;
      apiMessages.push(apiMsg as { role: string; content: string; images?: string[]; tool_calls?: ToolCall[]; tool_name?: string });
    }

    const abortController = new AbortController();
    abortRef.current = abortController;

    // Get current tool schemas (builtins + remote)
    const currentTools = state.settings.enableTools ? state.toolSchemas : [];

    try {
      let fullContent = '';
      let thinkingContent = '';
      let isInThinking = false;
      let collectedToolCalls: ToolCall[] = [];
      let tokenStats: ChatMessage['tokenStats'] | undefined;

      // Ollama path
      const request = ollamaClient.buildRequest(apiMessages, state.settings);

      // Add dynamic tools if enabled
      if (state.settings.enableTools && currentTools.length > 0) {
        request.tools = currentTools;
      }

      if (state.settings.streamResponses) {
        for await (const chunk of ollamaClient.streamChat(request, abortController.signal)) {
          const text = chunk.message?.content || '';

          // Handle thinking tags
          if (text.includes('<think>')) {
            isInThinking = true;
            continue;
          }
          if (text.includes('</think>')) {
            isInThinking = false;
            continue;
          }

          if (isInThinking) {
            thinkingContent += text;
            dispatch({
              type: 'UPDATE_MESSAGE',
              payload: {
                conversationId: convId!,
                messageId: assistantMsgId,
                updates: { thinking: thinkingContent },
              },
            });
          } else if (chunk.message?.tool_calls?.length) {
            collectedToolCalls = [...collectedToolCalls, ...chunk.message.tool_calls];
          } else {
            fullContent += text;
            dispatch({
              type: 'UPDATE_MESSAGE',
              payload: {
                conversationId: convId!,
                messageId: assistantMsgId,
                updates: { content: fullContent },
              },
            });
          }

          if (chunk.done) {
            // Capture token stats from final chunk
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
      } else {
        const response = await ollamaClient.chat(request, abortController.signal);
        fullContent = response.message?.content || '';
        if (response.message?.tool_calls?.length) {
          collectedToolCalls = response.message.tool_calls;
        }
      }

      // Handle tool calls — execute via tool-service (builtin or remote)
      if (collectedToolCalls.length > 0) {
        dispatch({
          type: 'UPDATE_MESSAGE',
          payload: {
            conversationId: convId!,
            messageId: assistantMsgId,
            updates: {
              content: fullContent,
              toolCalls: collectedToolCalls,
              isStreaming: false,
              thinking: thinkingContent || undefined,
            },
          },
        });

        // Execute each tool call (async — may be remote)
        const toolResults: Array<{ name: string; result: string }> = [];
        for (const tc of collectedToolCalls) {
          // Show pending tool execution in UI
          const toolMsg: ChatMessage = {
            id: uuidv4(),
            role: 'tool',
            content: '',
            toolName: tc.function.name,
            timestamp: Date.now(),
            toolResults: [{
              toolName: tc.function.name,
              result: '',
              status: 'running',
            }],
          };
          dispatch({ type: 'ADD_MESSAGE', payload: { conversationId: convId!, message: toolMsg } });

          // Execute the tool (routes to builtin or remote via tool-service)
          const result = await executeTool(tc.function.name, tc.function.arguments);
          toolResults.push({ name: tc.function.name, result });

          // Update tool message with result
          dispatch({
            type: 'UPDATE_MESSAGE',
            payload: {
              conversationId: convId!,
              messageId: toolMsg.id,
              updates: {
                content: result,
                toolResults: [{
                  toolName: tc.function.name,
                  result,
                  status: 'success',
                }],
              },
            },
          });
        }

        // Send tool results back to model for final response
        const followUpMessages = [
          ...apiMessages,
          {
            role: 'assistant' as const,
            content: fullContent,
            tool_calls: collectedToolCalls,
          },
          ...toolResults.map(tr => ({
            role: 'tool' as const,
            content: tr.result,
            tool_name: tr.name,
          })),
        ];

        const followUpRequest = ollamaClient.buildRequest(followUpMessages, state.settings);
        // Include tools so the model can chain (e.g., get_user_location -> weather_get_current)
        if (state.settings.enableTools && currentTools.length > 0) {
          followUpRequest.tools = currentTools;
        }

        const followUpMsgId = uuidv4();
        const followUpMsg: ChatMessage = {
          id: followUpMsgId,
          role: 'assistant',
          content: '',
          timestamp: Date.now(),
          isStreaming: true,
          model: state.settings.defaultModel,
        };
        dispatch({ type: 'ADD_MESSAGE', payload: { conversationId: convId!, message: followUpMsg } });

        let followUpContent = '';
        let followUpTokenStats: ChatMessage['tokenStats'] | undefined;
        let followUpToolCalls: ToolCall[] = [];
        for await (const chunk of ollamaClient.streamChat(followUpRequest, abortController.signal)) {
          const text = chunk.message?.content || '';
          if (text.includes('<think>') || text.includes('</think>')) continue;
          if (chunk.message?.tool_calls?.length) {
            followUpToolCalls = [...followUpToolCalls, ...chunk.message.tool_calls];
          } else if (!isInThinking) {
            followUpContent += text;
            dispatch({
              type: 'UPDATE_MESSAGE',
              payload: {
                conversationId: convId!,
                messageId: followUpMsgId,
                updates: { content: followUpContent },
              },
            });
          }
          if (chunk.done) {
            if (chunk.eval_count) {
              followUpTokenStats = {
                evalCount: chunk.eval_count,
                evalDuration: chunk.eval_duration || 0,
                promptEvalCount: chunk.prompt_eval_count || 0,
                totalDuration: chunk.total_duration || 0,
              };
            }
            break;
          }
        }

        // If the follow-up itself produced tool calls, execute them (one more level of chaining)
        if (followUpToolCalls.length > 0) {
          dispatch({
            type: 'UPDATE_MESSAGE',
            payload: {
              conversationId: convId!,
              messageId: followUpMsgId,
              updates: { content: followUpContent, toolCalls: followUpToolCalls, isStreaming: false },
            },
          });

          const followUpToolResults: Array<{ name: string; result: string }> = [];
          for (const tc of followUpToolCalls) {
            const toolMsg2: ChatMessage = {
              id: uuidv4(),
              role: 'tool',
              content: '',
              toolName: tc.function.name,
              timestamp: Date.now(),
              toolResults: [{ toolName: tc.function.name, result: '', status: 'running' }],
            };
            dispatch({ type: 'ADD_MESSAGE', payload: { conversationId: convId!, message: toolMsg2 } });

            const result2 = await executeTool(tc.function.name, tc.function.arguments);
            followUpToolResults.push({ name: tc.function.name, result: result2 });

            dispatch({
              type: 'UPDATE_MESSAGE',
              payload: {
                conversationId: convId!,
                messageId: toolMsg2.id,
                updates: { content: result2, toolResults: [{ toolName: tc.function.name, result: result2, status: 'success' }] },
              },
            });
          }

          // Final round — no tools this time to prevent infinite loops
          const finalMessages = [
            ...followUpMessages,
            { role: 'assistant' as const, content: followUpContent, tool_calls: followUpToolCalls },
            ...followUpToolResults.map(tr => ({ role: 'tool' as const, content: tr.result, tool_name: tr.name })),
          ];
          const finalRequest = ollamaClient.buildRequest(finalMessages, state.settings);

          const finalMsgId = uuidv4();
          dispatch({ type: 'ADD_MESSAGE', payload: { conversationId: convId!, message: { id: finalMsgId, role: 'assistant', content: '', timestamp: Date.now(), isStreaming: true, model: state.settings.defaultModel } } });

          let finalContent = '';
          let finalTokenStats: ChatMessage['tokenStats'] | undefined;
          for await (const chunk of ollamaClient.streamChat(finalRequest, abortController.signal)) {
            const text = chunk.message?.content || '';
            if (text.includes('<think>') || text.includes('</think>')) continue;
            finalContent += text;
            dispatch({ type: 'UPDATE_MESSAGE', payload: { conversationId: convId!, messageId: finalMsgId, updates: { content: finalContent } } });
            if (chunk.done) {
              if (chunk.eval_count) {
                finalTokenStats = { evalCount: chunk.eval_count, evalDuration: chunk.eval_duration || 0, promptEvalCount: chunk.prompt_eval_count || 0, totalDuration: chunk.total_duration || 0 };
              }
              break;
            }
          }

          dispatch({ type: 'UPDATE_MESSAGE', payload: { conversationId: convId!, messageId: finalMsgId, updates: { content: finalContent, isStreaming: false, tokenStats: finalTokenStats } } });
        } else {
        // Parse suggestion chips from model output
        let followUpSuggestions: string[] | undefined;
        const followUpSuggestionsMatch = followUpContent.match(/\[suggestions:\s*(\[[\s\S]*?\])\s*\]/);
        if (followUpSuggestionsMatch) {
          try {
            followUpSuggestions = JSON.parse(followUpSuggestionsMatch[1]);
            followUpContent = followUpContent.replace(followUpSuggestionsMatch[0], '').trim();
          } catch { /* ignore parse failures */ }
        }

        dispatch({
          type: 'UPDATE_MESSAGE',
          payload: {
            conversationId: convId!,
            messageId: followUpMsgId,
            updates: {
              content: followUpContent,
              isStreaming: false,
              suggestions: followUpSuggestions,
              tokenStats: followUpTokenStats,
            },
          },
        });
        }
      } else {
        // Parse suggestion chips from model output
        let suggestions: string[] | undefined;
        const suggestionsMatch = fullContent.match(/\[suggestions:\s*(\[[\s\S]*?\])\s*\]/);
        if (suggestionsMatch) {
          try {
            suggestions = JSON.parse(suggestionsMatch[1]);
            fullContent = fullContent.replace(suggestionsMatch[0], '').trim();
          } catch { /* ignore parse failures */ }
        }

        // Finalize message
        dispatch({
          type: 'UPDATE_MESSAGE',
          payload: {
            conversationId: convId!,
            messageId: assistantMsgId,
            updates: {
              content: fullContent,
              isStreaming: false,
              thinking: thinkingContent || undefined,
              suggestions,
              tokenStats,
            },
          },
        });
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        dispatch({
          type: 'UPDATE_MESSAGE',
          payload: {
            conversationId: convId!,
            messageId: assistantMsgId,
            updates: { isStreaming: false, content: assistantMsg.content || '[Stopped]' },
          },
        });
      } else {
        const errorMessage = err instanceof Error ? err.message : 'Something went wrong';
        dispatch({ type: 'SET_ERROR', payload: errorMessage });
        dispatch({
          type: 'UPDATE_MESSAGE',
          payload: {
            conversationId: convId!,
            messageId: assistantMsgId,
            updates: {
              isStreaming: false,
              content: `Sorry, I couldn't respond. ${errorMessage}`,
            },
          },
        });
      }
    } finally {
      dispatch({ type: 'SET_GENERATING', payload: false });
      abortRef.current = null;
    }
  }, [state.activeConversationId, state.conversations, state.settings, state.toolSchemas, createConversation]);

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
  if (!ctx) throw new Error('useChat must be used within ChatProvider');
  return ctx;
}
