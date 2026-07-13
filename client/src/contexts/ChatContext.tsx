// ============================================================
// File Purpose: Manage conversations and route web/native inference.
// Primary Components: Chat reducer, persistence, tool loops, native policy.
// Inputs/Outputs: User messages and settings in; persisted model responses out.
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
  DiscoveredModel,
  ToolCall,
  ViewMode,
  HexState,
  BrainstormNode,
  VoiceCapabilities,
  SttProvider,
  TtsProvider,
} from "@/lib/types";
import { DEFAULT_SETTINGS } from "@/lib/types";
import { ollamaClient, OllamaClient } from "@/lib/ollama-client";
import { apiUrl } from "@/lib/api-base";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import {
  tryOnDeviceFirst,
  isFoundationModelsAvailable,
  invalidateFoundationModelsCache,
  type FMAvailability,
} from "@/lib/foundationModelsPlugin";
import {
  streamGeepersCloudChat,
  geepersCloudChat,
} from "@/lib/geepers-cloud-client";
import { selectModel, isResearchQuery } from "@/lib/model-router";
import { createThinkParser } from "@/lib/think-parser";
import {
  getToolSchemas,
  executeTool,
  fetchToolRegistry,
  type ToolRegistry,
  type ToolCategory,
} from "@/lib/tool-service";

const IS_NATIVE_IOS =
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";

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
  discoveredModels: DiscoveredModel[];
  capabilities: VoiceCapabilities | null;
  nativeAvailability: FMAvailability | null;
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
  discoveredModels: [],
  capabilities: null,
  nativeAvailability: null,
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
  | { type: "SET_DISCOVERED_MODELS"; payload: DiscoveredModel[] }
  | { type: "SET_VIEW_MODE"; payload: ViewMode }
  | { type: "UPDATE_HEX_STATE"; payload: Partial<HexState> }
  | { type: "SET_HEX_NODES"; payload: Record<string, BrainstormNode> }
  | {
      type: "MERGE_CLUSTERS";
      payload: { sourceId: string; targetId: string };
    }
  | {
      type: "CONNECT_CLUSTERS";
      payload: { id1: string; id2: string };
    }
  | {
      type: "SET_CLUSTER_COLLAPSED";
      payload: { clusterId: string; collapsed: boolean };
    }
  | {
      type: "SET_CLUSTER_LABEL";
      payload: { clusterId: string; label: string };
    }
  | { type: "ADD_PLAN"; payload: { text: string } }
  | {
      type: "UPDATE_PLAN";
      payload: {
        planId: string;
        updates: Partial<import("@/lib/types").PlanItem>;
      };
    }
  | { type: "DELETE_PLAN"; payload: string }
  | { type: "TOGGLE_PLAN_PIN"; payload: string }
  | { type: "SET_CAPABILITIES"; payload: VoiceCapabilities }
  | { type: "SET_NATIVE_AVAILABILITY"; payload: FMAvailability };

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
    case "TOGGLE_SETTINGS": {
      const settingsOpen = !state.settingsOpen;
      return {
        ...state,
        settingsOpen,
        referencePanelOpen: settingsOpen ? false : state.referencePanelOpen,
      };
    }
    case "SET_SETTINGS_OPEN":
      return {
        ...state,
        settingsOpen: action.payload,
        referencePanelOpen: action.payload ? false : state.referencePanelOpen,
      };
    case "TOGGLE_REFERENCE_PANEL": {
      const referencePanelOpen = !state.referencePanelOpen;
      return {
        ...state,
        referencePanelOpen,
        settingsOpen: referencePanelOpen ? false : state.settingsOpen,
      };
    }
    case "SET_REFERENCE_PANEL":
      return {
        ...state,
        referencePanelOpen: action.payload,
        settingsOpen: action.payload ? false : state.settingsOpen,
      };
    case "SET_TOOL_REGISTRY":
      return { ...state, toolRegistry: action.payload };
    case "SET_TOOL_SCHEMAS":
      return { ...state, toolSchemas: action.payload };
    case "SET_DISCOVERED_MODELS":
      return { ...state, discoveredModels: action.payload };
    case "SET_VIEW_MODE": {
      const activeConv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!activeConv) return state;
      const updated = {
        ...activeConv,
        viewMode: action.payload,
        hexState: activeConv.hexState || {
          nodes: {},
          viewState: { x: 0, y: 0, zoom: 1 },
        },
      };
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === updated.id ? updated : c
        ),
      };
    }
    case "UPDATE_HEX_STATE": {
      const conv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv) return state;
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv.id
            ? { ...c, hexState: { ...c.hexState!, ...action.payload } }
            : c
        ),
      };
    }
    case "SET_HEX_NODES": {
      const conv2 = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv2?.hexState) return state;
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv2.id
            ? {
                ...c,
                hexState: { ...c.hexState!, nodes: action.payload },
              }
            : c
        ),
      };
    }
    // --- Cluster actions ---
    case "MERGE_CLUSTERS": {
      const conv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv) return state;
      const overrides = { ...(conv.clusterOverrides || {}) };
      overrides[action.payload.sourceId] = {
        ...overrides[action.payload.sourceId],
        mergedInto: action.payload.targetId,
      };
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv.id ? { ...c, clusterOverrides: overrides } : c
        ),
      };
    }
    case "CONNECT_CLUSTERS": {
      const conv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv) return state;
      const overrides = { ...(conv.clusterOverrides || {}) };
      const existing1 = overrides[action.payload.id1]?.connectedTo || [];
      const existing2 = overrides[action.payload.id2]?.connectedTo || [];
      overrides[action.payload.id1] = {
        ...overrides[action.payload.id1],
        connectedTo: [...existing1, action.payload.id2],
      };
      overrides[action.payload.id2] = {
        ...overrides[action.payload.id2],
        connectedTo: [...existing2, action.payload.id1],
      };
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv.id ? { ...c, clusterOverrides: overrides } : c
        ),
      };
    }
    case "SET_CLUSTER_COLLAPSED": {
      const conv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv) return state;
      const overrides = { ...(conv.clusterOverrides || {}) };
      overrides[action.payload.clusterId] = {
        ...overrides[action.payload.clusterId],
        collapsed: action.payload.collapsed,
      };
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv.id ? { ...c, clusterOverrides: overrides } : c
        ),
      };
    }
    case "SET_CLUSTER_LABEL": {
      const conv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv) return state;
      const overrides = { ...(conv.clusterOverrides || {}) };
      overrides[action.payload.clusterId] = {
        ...overrides[action.payload.clusterId],
        label: action.payload.label,
      };
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv.id ? { ...c, clusterOverrides: overrides } : c
        ),
      };
    }

    // --- Plan actions ---
    case "ADD_PLAN": {
      const conv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv) return state;
      const newPlan = {
        id: crypto.randomUUID(),
        text: action.payload.text,
        completed: false,
        pinned: false,
        createdAt: Date.now(),
      };
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv.id ? { ...c, plans: [...(c.plans || []), newPlan] } : c
        ),
      };
    }
    case "UPDATE_PLAN": {
      const conv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv) return state;
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv.id
            ? {
                ...c,
                plans: (c.plans || []).map(p =>
                  p.id === action.payload.planId
                    ? { ...p, ...action.payload.updates }
                    : p
                ),
              }
            : c
        ),
      };
    }
    case "DELETE_PLAN": {
      const conv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv) return state;
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv.id
            ? {
                ...c,
                plans: (c.plans || []).filter(p => p.id !== action.payload),
              }
            : c
        ),
      };
    }
    case "TOGGLE_PLAN_PIN": {
      const conv = state.conversations.find(
        c => c.id === state.activeConversationId
      );
      if (!conv) return state;
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === conv.id
            ? {
                ...c,
                plans: (c.plans || []).map(p =>
                  p.id === action.payload ? { ...p, pinned: !p.pinned } : p
                ),
              }
            : c
        ),
      };
    }
    case "SET_CAPABILITIES":
      return { ...state, capabilities: action.payload };
    case "SET_NATIVE_AVAILABILITY":
      return { ...state, nativeAvailability: action.payload };

    default:
      return state;
  }
}

// Context
interface ChatContextType {
  state: ChatState;
  dispatch: React.Dispatch<ChatAction>;
  sendMessage: (
    content: string,
    images?: string[],
    pinnedContext?: string
  ) => Promise<void>;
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
const SETTINGS_VERSION = 4; // v4: native-first inference policy.

function loadFromStorage(): {
  conversations: Conversation[];
  settings: AppSettings;
} {
  try {
    const convData = localStorage.getItem(STORAGE_KEY);
    const settingsData = localStorage.getItem(SETTINGS_KEY);
    const parsed = settingsData ? JSON.parse(settingsData) : {};
    // v4 only adds native policy fields. Preserve v3 web backend, model, prompt,
    // tool, and voice choices while DEFAULT_SETTINGS supplies the new fields.
    const storedSettings: Partial<AppSettings> =
      parsed._v === SETTINGS_VERSION || parsed._v === 3 ? parsed : {};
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
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ ...settings, _v: SETTINGS_VERSION })
    );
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
  useEffect(() => {
    conversationsRef.current = state.conversations;
  }, [state.conversations]);
  const activeIdRef = useRef(state.activeConversationId);
  useEffect(() => {
    activeIdRef.current = state.activeConversationId;
  }, [state.activeConversationId]);
  const settingsRef = useRef(state.settings);
  useEffect(() => {
    settingsRef.current = state.settings;
  }, [state.settings]);
  // Concurrent-send guard: sendMessage's deps don't include isGenerating, so reading
  // state.isGenerating directly inside the callback gives the captured-at-creation value.
  const isGeneratingRef = useRef(state.isGenerating);
  useEffect(() => {
    isGeneratingRef.current = state.isGenerating;
  }, [state.isGenerating]);

  // Conversations now persist across page reloads via localStorage.
  // Use the "New Chat" button or sidebar to start fresh.

  // Fetch server config on mount
  const [configLoaded, setConfigLoaded] = useState(false);
  useEffect(() => {
    fetch(apiUrl("/api/config"))
      .then(r => r.json())
      .then((config: GeepersConfig) => {
        // Apply config-file values as defaults for fields not yet in localStorage
        const backend =
          ((config.ollama as Record<string, unknown>).backend as string) ||
          "mlx";
        dispatch({
          type: "SET_SETTINGS",
          payload: {
            // Only set if not already configured by localStorage
            ...(state.settings.defaultModel
              ? {}
              : { defaultModel: config.ollama.model }),
            ...(state.settings.systemPrompt
              ? {}
              : { systemPrompt: config.app.systemPrompt }),
            // Always sync these from config (they're the source of truth for server connection)
            enableTools: config.app.enableTools,
          },
        });
        setConfigLoaded(true);
      })
      .catch(() => setConfigLoaded(true)); // Use defaults on failure
  }, []);

  // Fetch voice capabilities on mount — orthogonal to /api/config. The
  // UI gates mic/speaker affordances on this; missing providers simply
  // don't appear in the Settings dropdowns. See server/voice-proxy.ts.
  useEffect(() => {
    fetch(apiUrl("/api/voice/capabilities"))
      .then(r => (r.ok ? r.json() : null))
      .then((caps: VoiceCapabilities | null) => {
        if (caps) dispatch({ type: "SET_CAPABILITIES", payload: caps });
      })
      .catch(() => {
        // Silent — capabilities stay null, hooks fall back to browser engines.
      });
  }, []);

  // Persist conversations
  useEffect(() => {
    saveConversations(state.conversations);
  }, [state.conversations]);

  // Persist settings and sync client configuration
  useEffect(() => {
    saveSettings(state.settings);
    if (IS_NATIVE_IOS) return;
    ollamaClient.configure({
      baseUrl: state.settings.ollamaUrl,
      connectionMode: state.settings.connectionMode,
      backend: state.settings.backend,
      backendUrl: state.settings.backendUrl,
    });
  }, [state.settings]);

  // Check connection on mount and when URL changes
  const checkConnection = useCallback(async () => {
    if (IS_NATIVE_IOS) {
      const availability = await isFoundationModelsAvailable();
      dispatch({ type: "SET_NATIVE_AVAILABILITY", payload: availability });
      // The native shell remains usable when the local model is unavailable:
      // Settings can explicitly select the app-owned cloud route.
      dispatch({ type: "SET_CONNECTED", payload: true });
      return;
    }
    const connected = await ollamaClient.checkConnection();
    dispatch({ type: "SET_CONNECTED", payload: connected });
    if (connected) {
      dispatch({ type: "SET_ERROR", payload: null });
    }
  }, []);

  const refreshModels = useCallback(async () => {
    if (IS_NATIVE_IOS) return;
    try {
      // Discover models from all backends in parallel
      const [models, discovered] = await Promise.all([
        ollamaClient.listModels().catch(() => [] as OllamaModel[]),
        ollamaClient.discoverModels(),
      ]);
      dispatch({ type: "SET_MODELS", payload: models });
      if (discovered.length > 0) {
        dispatch({ type: "SET_DISCOVERED_MODELS", payload: discovered });
      }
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
    refreshTools();
    if (IS_NATIVE_IOS) return;
    refreshModels();
    const interval = setInterval(checkConnection, 30000);
    return () => clearInterval(interval);
  }, [checkConnection, refreshModels, refreshTools]);

  // Apple Intelligence can be enabled or finish downloading while Geepers is
  // backgrounded. Re-probe whenever the native app becomes active.
  useEffect(() => {
    if (!IS_NATIVE_IOS) return;
    let cancelled = false;
    let removeListener: (() => Promise<void>) | undefined;

    void CapacitorApp.addListener("appStateChange", async ({ isActive }) => {
      if (!isActive || cancelled) return;
      invalidateFoundationModelsCache();
      const availability = await isFoundationModelsAvailable();
      if (!cancelled) {
        dispatch({ type: "SET_NATIVE_AVAILABILITY", payload: availability });
      }
    }).then(handle => {
      removeListener = () => handle.remove();
    });

    return () => {
      cancelled = true;
      void removeListener?.();
    };
  }, []);

  const activeConversation =
    state.conversations.find(c => c.id === state.activeConversationId) || null;

  const createConversation = useCallback(() => {
    const id = uuidv4();
    const conv: Conversation = {
      id,
      title: "New Chat",
      messages: [],
      model: IS_NATIVE_IOS
        ? state.settings.nativeInferenceMode === "cloud"
          ? "geepers-cloud"
          : "on-device"
        : state.settings.defaultModel,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      systemPrompt: state.settings.systemPrompt,
    };
    dispatch({ type: "ADD_CONVERSATION", payload: conv });
    dispatch({ type: "SET_ACTIVE_CONVERSATION", payload: id });
    return id;
  }, [
    state.settings.defaultModel,
    state.settings.nativeInferenceMode,
    state.settings.systemPrompt,
  ]);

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
    async (content: string, images?: string[], pinnedContext?: string) => {
      if (isGeneratingRef.current) return; // Prevent concurrent sends
      if (IS_NATIVE_IOS && images?.length) {
        dispatch({
          type: "SET_ERROR",
          payload: "Image chat is not available in this version of Geepers.",
        });
        return;
      }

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
        // Immediate fallback title
        const tempTitle =
          content.slice(0, 50) + (content.length > 50 ? "..." : "");
        dispatch({
          type: "UPDATE_CONVERSATION",
          payload: { id: convId!, updates: { title: tempTitle } },
        });

        // Smart title generation via background model (fire-and-forget)
        const bgModel = settingsRef.current.backgroundModel;
        if (!IS_NATIVE_IOS && bgModel) {
          OllamaClient.quickChat(
            bgModel,
            settingsRef.current.backgroundBackend,
            settingsRef.current.backgroundBackendUrl,
            [
              {
                role: "user",
                content: `Generate a short, descriptive title (max 6 words) for a conversation that starts with: "${content.slice(0, 200)}". Reply with ONLY the title, no quotes or punctuation.`,
              },
            ],
            50
          )
            .then(smartTitle => {
              if (smartTitle && smartTitle.length < 80) {
                dispatch({
                  type: "UPDATE_CONVERSATION",
                  payload: { id: convId!, updates: { title: smartTitle } },
                });
              }
            })
            .catch(() => {
              // Keep the fallback title
            });
        }
      }

      // Create assistant message placeholder
      const assistantMsgId = uuidv4();
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
        isStreaming: true,
        model: IS_NATIVE_IOS
          ? settingsRef.current.nativeInferenceMode === "cloud"
            ? "geepers-cloud"
            : "on-device"
          : settingsRef.current.defaultModel,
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

      // Add system prompt (with pinned context appended if any)
      let sysPrompt = currentConv?.systemPrompt || state.settings.systemPrompt;
      if (pinnedContext) {
        sysPrompt =
          (sysPrompt ? sysPrompt + "\n\n" : "") +
          "Pinned references (the user marked these as important):\n" +
          pinnedContext;
      }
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
          const thinkParser = createThinkParser();

          for await (const chunk of ollamaClient.streamChat(request, signal)) {
            const text = chunk.message?.content || "";
            const nativeThinking = chunk.message?.thinking || "";

            if (nativeThinking) {
              thinking += nativeThinking;
              dispatch({
                type: "UPDATE_MESSAGE",
                payload: {
                  conversationId: convId!,
                  messageId: msgId,
                  updates: { content, thinking },
                },
              });
            }

            if (text) {
              const delta = thinkParser.feed(text);
              content += delta.content;
              thinking += delta.thinking;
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
          const tail = thinkParser.flush();
          content += tail.content;
          thinking += tail.thinking;
        } else {
          const response = await ollamaClient.chat(request, signal);
          content = response.message?.content || "";
          if (response.message?.thinking) {
            thinking = response.message.thinking;
          }
          if (response.message?.tool_calls?.length) {
            toolCalls = response.message.tool_calls;
          }
        }

        return { content, thinking, toolCalls, tokenStats };
      }

      /** Fire non-blocking enrichment call after tool execution */
      async function fireEnrichment(
        toolCalls: ToolCall[],
        toolResults: Array<{ name: string; result: string }>,
        conversationId: string
      ) {
        try {
          const conv = state.conversations.find(c => c.id === conversationId);
          const recent = (conv?.messages || []).slice(-10).map(m => ({
            role: m.role,
            content: m.content.slice(0, 500),
          }));
          const body = {
            toolResults: toolResults.map((tr, i) => ({
              name: tr.name,
              args: toolCalls[i]?.function?.arguments || {},
              result: (() => {
                try {
                  return JSON.parse(tr.result);
                } catch {
                  return tr.result;
                }
              })(),
            })),
            conversationContext: {
              title: conv?.title || "New Chat",
              recentMessages: recent,
              existingClusters: [],
              pinnedItems: [],
            },
          };
          const { apiUrl } = await import("@/lib/api-base");
          const res = await fetch(apiUrl("/api/enrich"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (res.ok) {
            const data = await res.json();
            // Update conversation title if enrichment suggests a better one
            if (data.conversationTitle && conv?.title === "New Chat") {
              dispatch({
                type: "UPDATE_CONVERSATION",
                payload: {
                  id: conversationId,
                  updates: { title: data.conversationTitle },
                },
              });
            }
          }
        } catch {
          // Enrichment is best-effort — never block the tool chain
        }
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
          const isError = result.startsWith("Error executing ");
          results.push({ name: tc.function.name, result });

          dispatch({
            type: "UPDATE_MESSAGE",
            payload: {
              conversationId: convId!,
              messageId: toolMsg.id,
              updates: {
                content: result,
                isError,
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

        // Smart model routing — pick best model based on context
        let routedModel: string | undefined;
        if (settingsRef.current.enableSmartRouting && depth === 0) {
          const hasImages = messages.some(m => m.images?.length);
          const route = selectModel(
            {
              hasImages,
              isResearch: isResearchQuery(
                messages[messages.length - 1]?.content || ""
              ),
            },
            state.discoveredModels,
            settingsRef.current.defaultModel
          );
          if (route) routedModel = route.model;
        }

        // Build request — include tools unless we've hit max depth
        const request = ollamaClient.buildRequest(
          messages,
          state.settings,
          routedModel
        );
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

          // Fire non-blocking enrichment for magic panel
          fireEnrichment(toolCalls, toolResults, convId!).catch(() => {});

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

      /**
       * Native inference policy: Apple Intelligence is primary. Geepers Cloud
       * runs only when selected or when the user enabled automatic fallback.
       * Web builds keep their existing hosted tool-orchestrated flow.
       */
      /** Fuzzy-resolve an emitted tool name to one of the available tools. */
      function resolveToolName(
        emitted: string,
        toolNames: string[]
      ): string | null {
        if (toolNames.includes(emitted)) return emitted;
        const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
        const en = norm(emitted);
        const exactNorm = toolNames.find(t => norm(t) === en);
        if (exactNorm) return exactNorm;
        const etok = new Set(
          emitted
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter(Boolean)
        );
        let best: string | null = null;
        let bestScore = 0;
        for (const t of toolNames) {
          const overlap = t
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter(Boolean)
            .filter(x => etok.has(x)).length;
          if (overlap > bestScore) {
            bestScore = overlap;
            best = t;
          }
        }
        return bestScore >= 1 ? best : null;
      }

      /**
       * Parse a tool request from the model's reply. Handles the requested
       * <tool>{json}</tool> form used by the cloud route, plus the historical
       * function-call style emitted by earlier native implementations, e.g.
       * weather_get_current(latitude=40.7, longitude=-74). The emitted name is
       * fuzzy-resolved against the real tools.
       */
      function parseToolRequest(
        text: string,
        toolNames: string[]
      ): { name: string; args: Record<string, unknown> } | null {
        const trimmed = text.trim();
        let rawName: string | undefined;
        let args: Record<string, unknown> = {};

        // 1) JSON: <tool>{json}</tool>, a bare object, or a {json} blob embedded
        //    after an invented tag (the on-device model emits things like
        //    <search_api_catalog>{...}). Extract the outermost {...} and parse.
        const tagged = trimmed.match(/<tool>\s*([\s\S]*?)\s*<\/tool>/i);
        let jsonStr: string | null = tagged ? tagged[1] : null;
        if (!jsonStr) {
          const a = trimmed.indexOf("{");
          const b = trimmed.lastIndexOf("}");
          if (a >= 0 && b > a) jsonStr = trimmed.slice(a, b + 1);
        }
        if (jsonStr) {
          try {
            const o = JSON.parse(jsonStr) as Record<string, unknown>;
            rawName = (o.name || o.tool) as string | undefined;
            args = (o.args || o.arguments || {}) as Record<string, unknown>;
          } catch {
            /* fall through to function-call parsing */
          }
        }

        // 2) Function-call style: name(key=val, key2: "val2").
        if (!rawName) {
          const fc = trimmed.match(/([A-Za-z_][\w]*)\s*\(([^)]*)\)/);
          if (fc) {
            const parsed: Record<string, unknown> = {};
            for (const part of fc[2].split(",")) {
              const kv = part.match(/\s*([A-Za-z_]\w*)\s*[:=]\s*(.+?)\s*$/);
              if (kv) {
                const v = kv[2].trim().replace(/^["']|["']$/g, "");
                const num = Number(v);
                parsed[kv[1]] = v !== "" && !Number.isNaN(num) ? num : v;
              }
            }
            // Treat as a call only if it has args or IS ~the whole reply, so
            // prose like "Paris (the capital)" doesn't false-trigger.
            if (
              Object.keys(parsed).length > 0 ||
              fc[0].length >= trimmed.length * 0.6
            ) {
              rawName = fc[1];
              args = parsed;
            }
          }
        }

        if (!rawName) return null;
        const resolved = resolveToolName(rawName, toolNames);
        return resolved ? { name: resolved, args } : null;
      }

      async function runNativeInference(
        messages: Array<{ role: string; content: string }>,
        msgId: string,
        signal: AbortSignal
      ) {
        const systemPrompt = messages.find(m => m.role === "system")?.content;
        const convMsgs = messages.filter(
          m => m.role === "user" || m.role === "assistant"
        );
        const lastUser = convMsgs.length
          ? convMsgs[convMsgs.length - 1].content
          : "";
        // On-device is one-shot with no memory. Fold the system prompt + recent
        // turns into the instructions and prompt ONLY with the latest user
        // message — passing a "User:/Assistant:" transcript as the prompt makes
        // the model continue the transcript instead of answering it.
        const recent = convMsgs.slice(-7, -1);
        let instructions =
          systemPrompt ||
          "You are Geepers, a concise, factual research companion.";
        if (recent.length) {
          const grounding = recent
            .map(m => `${m.role === "user" ? "User" : "Geepers"}: ${m.content}`)
            .join("\n");
          instructions += `\n\nEarlier in this conversation (context only — answer the new message, do not repeat this back):\n${grounding}`;
        }

        const settings = settingsRef.current;
        const temperature = settings.temperature;
        const maxTokens = Math.min(settings.maxTokens, 2048);
        const wantsTools = settings.enableTools;
        const tools = wantsTools ? state.toolSchemas : [];
        const shouldTryOnDevice = settings.nativeInferenceMode === "on-device";
        const cloudMessages = [
          ...(systemPrompt
            ? [{ role: "system" as const, content: systemPrompt }]
            : []),
          ...convMsgs.map(m => ({
            role: m.role as "user" | "assistant",
            content: m.content,
          })),
        ];

        const recordSource = (source: "on-device" | "geepers-cloud") => {
          dispatch({
            type: "UPDATE_CONVERSATION",
            payload: { id: convId!, updates: { model: source } },
          });
          if (source === "on-device") {
            dispatch({
              type: "SET_NATIVE_AVAILABILITY",
              payload: { available: true },
            });
          }
        };

        const refreshNativeAvailability = async () => {
          const availability = await isFoundationModelsAvailable();
          dispatch({ type: "SET_NATIVE_AVAILABILITY", payload: availability });
        };

        const requireCloudPermission = () => {
          if (shouldTryOnDevice && !settings.allowCloudFallback) {
            throw new Error(
              "Apple Intelligence is unavailable. Choose Geepers Cloud or enable cloud fallback in Settings."
            );
          }
        };

        const runCloudStream = async () => {
          requireCloudPermission();
          recordSource("geepers-cloud");
          let content = "";
          for await (const delta of streamGeepersCloudChat(cloudMessages, {
            temperature,
            maxTokens,
            signal,
          })) {
            content += delta;
            dispatch({
              type: "UPDATE_MESSAGE",
              payload: {
                conversationId: convId!,
                messageId: msgId,
                updates: {
                  content,
                  isStreaming: true,
                  model: "geepers-cloud",
                },
              },
            });
          }
          dispatch({
            type: "UPDATE_MESSAGE",
            payload: {
              conversationId: convId!,
              messageId: msgId,
              updates: {
                content,
                isStreaming: false,
                model: "geepers-cloud",
              },
            },
          });
        };

        // Local-only chat: Apple Intelligence is the default and never sends
        // text to the cloud unless the user selected or enabled that option.
        if (!wantsTools) {
          if (shouldTryOnDevice) {
            const fm = await tryOnDeviceFirst({
              prompt: lastUser,
              systemPrompt: instructions,
              temperature,
              maxTokens,
            });
            if (fm) {
              recordSource("on-device");
              dispatch({
                type: "UPDATE_MESSAGE",
                payload: {
                  conversationId: convId!,
                  messageId: msgId,
                  updates: {
                    content: fm.text,
                    isStreaming: false,
                    model: "on-device",
                  },
                },
              });
              return;
            }
            await refreshNativeAvailability();
          }
          await runCloudStream();
          return;
        }

        // With tools enabled, Foundation Models uses native @Generable tools.
        // Tool queries may call the Geepers data API, while response generation
        // remains on device.
        if (shouldTryOnDevice) {
          const fmTooled = await tryOnDeviceFirst({
            prompt: lastUser,
            systemPrompt: instructions,
            temperature,
            maxTokens,
            enableTools: true,
          });
          if (fmTooled) {
            for (const ev of fmTooled.toolEvents || []) {
              dispatch({
                type: "ADD_MESSAGE",
                payload: {
                  conversationId: convId!,
                  message: {
                    id: uuidv4(),
                    role: "tool",
                    content: ev.result,
                    toolName: ev.name,
                    timestamp: Date.now(),
                    toolResults: [
                      {
                        toolName: ev.name,
                        result: ev.result,
                        status: "success",
                      },
                    ],
                  },
                },
              });
            }
            recordSource("on-device");
            dispatch({
              type: "UPDATE_MESSAGE",
              payload: {
                conversationId: convId!,
                messageId: msgId,
                updates: {
                  content: fmTooled.text.replace(/<\/?tool>/gi, "").trim(),
                  isStreaming: false,
                  model: "on-device",
                },
              },
            });
            return;
          }
          await refreshNativeAvailability();
        }

        requireCloudPermission();
        if (!tools.length) {
          await runCloudStream();
          return;
        }

        // Geepers Cloud tool loop. The hosted app route fixes the cloud model
        // server-side; the native client sends no provider or credential.
        const toolList = tools
          .map(t => {
            const params = Object.keys(
              t.function.parameters?.properties || {}
            ).join(", ");
            return `- ${t.function.name}(${params}): ${t.function.description}`;
          })
          .join("\n");
        const toolInstructions =
          instructions +
          `\n\nYou can call tools to look up live data.\nAvailable tools:\n${toolList}\n\n` +
          `When you need data, reply with ONLY a tool call and nothing else, in this exact form:\n` +
          `<tool>{"name":"<tool_name>","args":{ ... }}</tool>\n` +
          `Call one tool at a time. After the result is given to you, call another tool or write the final answer, citing the sources you used. When you have enough information, answer normally with no <tool> tag.`;

        async function inferCloud(
          promptText: string
        ): Promise<{ text: string; source: string }> {
          const text = await geepersCloudChat(
            [
              { role: "system", content: toolInstructions },
              { role: "user", content: promptText },
            ],
            { temperature, maxTokens, signal }
          );
          return { text, source: "geepers-cloud" };
        }

        recordSource("geepers-cloud");
        const MAX_TOOL_ROUNDS = 4;
        let prompt = lastUser;
        const gatheredToolResults: string[] = [];
        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          dispatch({
            type: "UPDATE_MESSAGE",
            payload: {
              conversationId: convId!,
              messageId: msgId,
              updates: { isStreaming: true },
            },
          });
          const res = await inferCloud(prompt);
          const toolReq = parseToolRequest(
            res.text,
            tools.map(t => t.function.name)
          );
          if (!toolReq) {
            dispatch({
              type: "UPDATE_MESSAGE",
              payload: {
                conversationId: convId!,
                messageId: msgId,
                updates: {
                  content: res.text.replace(/<\/?tool>/gi, "").trim(),
                  isStreaming: false,
                  model: res.source,
                },
              },
            });
            return;
          }
          const toolResults = await executeToolCalls([
            {
              id: uuidv4(),
              type: "function",
              function: { name: toolReq.name, arguments: toolReq.args },
            } as ToolCall,
          ]);
          const resultStr = toolResults[0]?.result || "(no result)";
          gatheredToolResults.push(
            `Result from tool "${toolReq.name}":\n${resultStr}`
          );
          prompt = `Original question: "${lastUser}"\n\n${gatheredToolResults.join("\n\n")}\n\nUsing all results above, either call another tool (same <tool> format) or write the final answer with citations.`;
        }
        const final = await inferCloud(
          `Original question: "${lastUser}"\n\n${gatheredToolResults.join("\n\n")}\n\nWrite the final answer now using all results above. Do not call any more tools.`
        );
        dispatch({
          type: "UPDATE_MESSAGE",
          payload: {
            conversationId: convId!,
            messageId: msgId,
            updates: {
              content: final.text.replace(/<\/?tool>/gi, "").trim(),
              isStreaming: false,
              model: final.source,
            },
          },
        });
      }

      try {
        if (IS_NATIVE_IOS) {
          await runNativeInference(
            apiMessages,
            assistantMsgId,
            abortController.signal
          );
        } else {
          await runToolChain(apiMessages);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          // Keep whatever streamed before Stop was pressed — users stop
          // generation because they've seen enough, not to discard the text.
          const stoppedConv = conversationsRef.current.find(
            c => c.id === convId
          );
          const streamedContent = stoppedConv?.messages
            .find(m => m.id === activeMsgId)
            ?.content?.trim();
          dispatch({
            type: "UPDATE_MESSAGE",
            payload: {
              conversationId: convId!,
              messageId: activeMsgId,
              updates: {
                isStreaming: false,
                ...(streamedContent ? {} : { content: "[Stopped]" }),
              },
            },
          });
        } else {
          const raw =
            err instanceof Error ? err.message : "Something went wrong";
          const normalizedError = raw.toLowerCase();
          // Classify error for user-facing message
          let userMessage: string;
          if (
            normalizedError.includes("timeout") ||
            normalizedError.includes("timed out")
          ) {
            userMessage =
              "Response took too long. Try again or simplify your question.";
          } else if (
            normalizedError.includes("econnrefused") ||
            normalizedError.includes("fetch failed") ||
            normalizedError.includes("load failed") ||
            normalizedError.includes("network request failed") ||
            normalizedError.includes("cannot connect")
          ) {
            userMessage = IS_NATIVE_IOS
              ? "Can't reach Geepers Cloud. Check your connection and try again."
              : "Can't reach the language model server. Check that Ollama is running.";
          } else if (raw.includes("Gateway returned")) {
            userMessage =
              "The tool service returned an error. Try again without tools.";
          } else if (raw.includes("does not support image")) {
            userMessage = IS_NATIVE_IOS
              ? "Image chat is not available in this version of Geepers."
              : "This model doesn't support images. Switch to a vision model or enable smart routing in settings.";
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
                isError: true,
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
