// ============================================================
// File Purpose: Shared client data contracts and default settings.
// Primary Components: Chat records, web backend types, native inference policy.
// Inputs/Outputs: Typed application state in; validated defaults and labels out.
// ============================================================

export type ConnectionMode = "local" | "remote" | "cloud";
export type BackendType = "mlx" | "ollama" | "llamacpp" | "lmstudio";
export type NativeInferenceMode = "on-device" | "cloud";

export interface OllamaToolFunction {
  name: string;
  description: string;
  parameters: {
    type: string;
    required?: string[];
    properties: Record<
      string,
      {
        type: string;
        description?: string;
        enum?: string[];
      }
    >;
  };
}

export interface OllamaTool {
  type: "function";
  function: OllamaToolFunction;
}

export interface ToolCall {
  function: {
    name: string;
    arguments: Record<string, unknown>;
  };
}

export interface ToolResult {
  toolName: string;
  result: string;
  status: "pending" | "running" | "success" | "error";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  toolCalls?: ToolCall[];
  toolResults?: ToolResult[];
  toolName?: string;
  thinking?: string;
  timestamp: number;
  isStreaming?: boolean;
  isError?: boolean;
  model?: string;
  images?: string[];
  suggestions?: string[];
  tokenStats?: {
    evalCount: number;
    evalDuration: number;
    promptEvalCount: number;
    totalDuration: number;
  };
}

export type ViewMode = "chat" | "grid";

export type NodeType =
  | "root"
  | "concept"
  | "action"
  | "technical"
  | "question"
  | "risk";

export interface BrainstormNode {
  q: number;
  r: number;
  text: string;
  description?: string;
  type: NodeType;
  depth: number;
  parentId?: string | null; // "q,r" format
  pinned: boolean;
  isKeyTheme?: boolean;
  wasInteracted?: boolean;
  clusterId?: string;
  isClusterRoot?: boolean;
}

export interface HexViewState {
  x: number;
  y: number;
  zoom: number;
}

export interface HexState {
  nodes: Record<string, BrainstormNode>;
  viewState: HexViewState;
}

export interface PlanItem {
  id: string;
  text: string;
  completed: boolean;
  pinned: boolean;
  createdAt: number;
}

export interface ClusterOverride {
  mergedInto?: string;
  label?: string;
  connectedTo?: string[];
  collapsed?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  model: string;
  createdAt: number;
  updatedAt: number;
  systemPrompt?: string;
  viewMode?: ViewMode;
  hexState?: HexState;
  plans?: PlanItem[];
  clusterOverrides?: Record<string, ClusterOverride>;
}

export interface OllamaModel {
  name: string;
  model: string;
  modified_at: string;
  size: number;
  digest: string;
  details: {
    parent_model?: string;
    format: string;
    family: string;
    families: string[];
    parameter_size: string;
    quantization_level: string;
  };
}

export type ModelCapability = "vision" | "tools" | "reasoning" | "fast";

export interface DiscoveredModel {
  id: string;
  name: string;
  source: "ollama" | "mlx-server" | "hf-cache" | "lmstudio";
  format: "ollama" | "mlx" | "gguf";
  sizeBytes: number;
  capabilities: ModelCapability[];
  servingBackend: BackendType;
  isRunning: boolean;
}

export interface OllamaChatRequest {
  model: string;
  messages: Array<{
    role: string;
    content: string;
    images?: string[];
    tool_calls?: ToolCall[];
    tool_name?: string;
  }>;
  stream?: boolean;
  tools?: OllamaTool[];
  options?: {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    num_predict?: number;
    seed?: number;
    repeat_penalty?: number;
  };
  think?: boolean;
}

export interface OllamaChatChunk {
  model: string;
  created_at: string;
  message: {
    role: string;
    content: string;
    thinking?: string;
    tool_calls?: ToolCall[];
  };
  done: boolean;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  eval_count?: number;
  eval_duration?: number;
}

export interface GeepersConfig {
  ollama: {
    url: string;
    model: string;
    keyId: string;
    keySecret: string;
  };
  app: {
    temperature: number;
    topP: number;
    maxTokens: number;
    systemPrompt: string;
    enableTools: boolean;
  };
  api?: {
    gatewayUrl: string;
    gatewayKey: string;
    allowedDomains: string[];
  };
}

export interface AppSettings {
  // Native iOS inference — Apple Intelligence is primary; Geepers Cloud is opt-in.
  nativeInferenceMode: NativeInferenceMode;
  allowCloudFallback: boolean;
  // Provider — always 'ollama' in this fork
  provider: string;
  // Backend — which LLM server to use
  backend: BackendType;
  backendUrl: string;
  // Connection (Ollama-specific)
  connectionMode: ConnectionMode;
  ollamaUrl: string;
  // Model
  defaultModel: string;
  systemPrompt: string;
  // Generation
  temperature: number;
  topP: number;
  maxTokens: number;
  // Features
  enableTools: boolean;
  enableThinking: boolean;
  streamResponses: boolean;
  // Tool modules — which remote tool categories are enabled
  // Empty array = all enabled; populated = only those modules
  enabledToolModules: string[];
  // Smart routing — auto-select model based on query context
  enableSmartRouting: boolean;
  // Background model — small model for titles, summaries, etc.
  backgroundModel: string;
  backgroundBackend: BackendType;
  backgroundBackendUrl: string;
  // Voice — TTS / STT providers + auto-speak + language + voice name
  sttProvider: SttProvider;
  ttsProvider: TtsProvider;
  voiceAutoSpeak: boolean;
  voiceLang: string;
  voiceName: string;
}

// Voice provider ids mirror the server's server/voice/types.ts unions.
// "browser" is the client-side fallback (Web Speech API / SpeechSynthesis)
// advertised always; server-hosted providers are surfaced via
// /api/voice/capabilities based on which env keys are present.
export type SttProvider =
  | "browser"
  | "local"
  | "openai"
  | "elevenlabs"
  | "forge";
export type TtsProvider =
  | "browser"
  | "gateway"
  | "openai"
  | "elevenlabs"
  | "piper";

// Shape of /api/voice/capabilities — fetched once on mount by ChatContext.
export interface VoiceCapabilities {
  stt: {
    enabled: boolean;
    providers: string[];
    defaultProvider: string;
  };
  tts: {
    enabled: boolean;
    providers: string[];
    defaultProvider: string;
    gatewayProvider?: string;
    gatewayVoice?: string;
  };
}

export const OLLAMA_CLOUD_URL = "https://ollama.com";

export const DEFAULT_SETTINGS: AppSettings = {
  nativeInferenceMode: "on-device",
  allowCloudFallback: false,
  provider: "ollama",
  backend: "ollama",
  backendUrl: "http://localhost:11434",
  connectionMode: "local",
  ollamaUrl: "http://localhost:11434",
  defaultModel: "",
  systemPrompt: "",
  temperature: 0.85,
  topP: 0.9,
  maxTokens: 4096,
  enableTools: true,
  enableThinking: true,
  streamResponses: true,
  enabledToolModules: [],
  enableSmartRouting: false,
  backgroundModel: "",
  backgroundBackend: "ollama",
  backgroundBackendUrl: "http://localhost:11434",
  // Voice defaults — browser-native everywhere so the app still works
  // offline / without server keys. ChatContext's config-load effect
  // upgrades these when capabilities advertise a server provider and
  // localStorage hasn't pinned a user choice.
  sttProvider: "browser",
  ttsProvider: "browser",
  voiceAutoSpeak: false,
  voiceLang: "en-US",
  voiceName: "nova",
};

/** Present internal inference identifiers as stable, user-facing product names. */
export function inferenceSourceLabel(source: string): string {
  switch (source) {
    case "on-device":
    case "apple-intelligence":
      return "On Device";
    case "geepers-cloud":
    case "dreamer":
      return "Geepers Cloud";
    default:
      return source;
  }
}

export const BACKEND_DEFAULTS: Record<
  BackendType,
  { url: string; label: string; description: string }
> = {
  mlx: {
    url: "http://localhost:8080",
    label: "MLX-LM",
    description: "Apple Silicon native (fastest)",
  },
  ollama: {
    url: "https://ollama.com",
    label: "Ollama Cloud",
    description: "Ollama cloud inference",
  },
  llamacpp: {
    url: "http://localhost:8080",
    label: "llama.cpp",
    description: "Cross-platform LLM server",
  },
  lmstudio: {
    url: "http://localhost:1234",
    label: "LM Studio",
    description: "Local model discovery & serving",
  },
};

// Built-in tools are now defined in tool-service.ts
// Remote tools are fetched dynamically from the API gateway
