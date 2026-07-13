// ============================================================
// File Purpose: Configure inference, tools, voice, and appearance.
// Primary Components: Native two-option policy and web backend controls.
// Inputs/Outputs: Chat settings in; persisted setting updates out.
// ============================================================

import { useState, useEffect } from "react";
import {
  X,
  Sun,
  Moon,
  Palette,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Cpu,
  Brain,
  Thermometer,
  Zap,
  Mic,
  Cloud,
  Smartphone,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Button } from "@/components/ui/button";
import { useTTS } from "@/hooks/useTTS";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useChat } from "@/contexts/ChatContext";
import { useTheme } from "@/contexts/ThemeContext";
import { motion } from "framer-motion";
import type {
  BackendType,
  DiscoveredModel,
  NativeInferenceMode,
  SttProvider,
  TtsProvider,
} from "@/lib/types";
import { BACKEND_DEFAULTS } from "@/lib/types";
import type { FMAvailability } from "@/lib/foundationModelsPlugin";

const BACKENDS: { value: BackendType; icon: string }[] = [
  { value: "mlx", icon: "" },
  { value: "ollama", icon: "🦙" },
  { value: "llamacpp", icon: "🔧" },
  { value: "lmstudio", icon: "🖥️" },
];

function formatSize(bytes: number): string {
  if (bytes === 0) return "";
  const gb = bytes / (1024 * 1024 * 1024);
  return gb >= 1
    ? `${gb.toFixed(1)}GB`
    : `${(bytes / (1024 * 1024)).toFixed(0)}MB`;
}

function groupModelsBySource(
  models: DiscoveredModel[]
): Record<string, DiscoveredModel[]> {
  const groups: Record<string, DiscoveredModel[]> = {};
  for (const m of models) {
    (groups[m.source] ??= []).push(m);
  }
  for (const key of Object.keys(groups)) {
    groups[key].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true })
    );
  }
  return groups;
}

function sourceLabel(source: string): string {
  switch (source) {
    case "ollama":
      return "Ollama";
    case "mlx-server":
      return "MLX-LM (running)";
    case "hf-cache":
      return "Downloaded (HF Cache)";
    case "lmstudio":
      return "LM Studio";
    default:
      return source;
  }
}

function capColor(cap: string): string {
  switch (cap) {
    case "vision":
      return "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300";
    case "tools":
      return "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300";
    case "reasoning":
      return "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300";
    case "fast":
      return "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300";
    default:
      return "bg-gray-100 text-gray-600";
  }
}

export default function SettingsPanel() {
  const { state, dispatch, refreshModels, checkConnection } = useChat();
  const { theme, toggleTheme } = useTheme();
  const { settings, models, isConnected, discoveredModels } = state;
  const [testing, setTesting] = useState(false);
  const isNativeIos =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";

  const updateSetting = (key: string, value: unknown) => {
    dispatch({ type: "SET_SETTINGS", payload: { [key]: value } });
  };

  const handleBackendChange = (backend: BackendType) => {
    const defaults = BACKEND_DEFAULTS[backend];
    dispatch({
      type: "SET_SETTINGS",
      payload: {
        backend,
        backendUrl: defaults.url,
        ollamaUrl: defaults.url,
        defaultModel: "",
      },
    });
  };

  const handleTestConnection = async () => {
    setTesting(true);
    await checkConnection();
    await refreshModels();
    setTesting(false);
  };

  const handleDiscoveredModelSelect = (m: DiscoveredModel) => {
    const backend = m.isRunning ? m.servingBackend : settings.backend;
    const backendUrl = m.isRunning
      ? BACKEND_DEFAULTS[m.servingBackend]?.url || settings.backendUrl
      : settings.backendUrl;
    dispatch({
      type: "SET_SETTINGS",
      payload: {
        defaultModel: m.name,
        backend,
        backendUrl,
        ollamaUrl: backendUrl,
      },
    });
  };

  // Refresh models when backend changes
  useEffect(() => {
    if (isNativeIos) return;
    const t = setTimeout(() => {
      checkConnection();
      refreshModels();
    }, 800);
    return () => clearTimeout(t);
  }, [
    isNativeIos,
    settings.backend,
    settings.backendUrl,
    checkConnection,
    refreshModels,
  ]);

  // Foundation Models has a much smaller practical output budget than the web
  // backends. Migrate a stale web value when this settings panel opens on iOS.
  useEffect(() => {
    if (isNativeIos && settings.maxTokens > 2048) {
      dispatch({ type: "SET_SETTINGS", payload: { maxTokens: 2048 } });
    }
  }, [dispatch, isNativeIos, settings.maxTokens]);

  const modelNames = models
    .map(m => m.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  // Filter small/fast models for background tasks (< 10GB or tagged "fast")
  const smallModels = discoveredModels.filter(
    m =>
      m.capabilities.includes("fast") ||
      (m.sizeBytes > 0 && m.sizeBytes < 10 * 1024 * 1024 * 1024)
  );

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="geepers-panel h-full flex flex-col bg-card border-l border-border"
    >
      {/* Header */}
      <div className="flex min-h-16 items-center justify-between px-4 py-2.5 border-b border-border">
        <div>
          <h2 className="font-bold text-base tracking-tight">Settings</h2>
          <p className="text-xs text-muted-foreground">
            Models, tools, voice, and appearance
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            dispatch({ type: "SET_SETTINGS_OPEN", payload: false })
          }
          className="h-11 w-11 p-0 rounded-full"
          aria-label="Close settings"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-5">
          {isNativeIos ? (
            <NativeInferenceSection
              mode={settings.nativeInferenceMode}
              allowCloudFallback={settings.allowCloudFallback}
              availability={state.nativeAvailability}
              updateSetting={updateSetting}
            />
          ) : (
            <>
              {/* Backend Selection */}
              <section>
                <div className="flex items-center gap-2 mb-3">
                  <Cpu className="w-4 h-4 text-primary" />
                  <h3 className="font-semibold text-sm">Backend</h3>
                  {isConnected ? (
                    <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/40 px-2 py-0.5 rounded-full ml-auto">
                      <CheckCircle2 className="w-3 h-3" /> Connected
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-2 py-0.5 rounded-full ml-auto">
                      <XCircle className="w-3 h-3" /> Disconnected
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {BACKENDS.map(b => {
                    const info = BACKEND_DEFAULTS[b.value];
                    const selected = settings.backend === b.value;
                    return (
                      <button
                        key={b.value}
                        onClick={() => handleBackendChange(b.value)}
                        aria-pressed={selected}
                        className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-all text-left ${
                          selected
                            ? "border-primary/40 bg-primary/5"
                            : "border-border/50 hover:border-primary/20 hover:bg-accent/20"
                        }`}
                      >
                        <span className="text-lg w-6 text-center">
                          {b.icon}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm font-semibold ${selected ? "text-primary" : ""}`}
                          >
                            {info.label}
                          </p>
                          <p className="text-xs text-muted-foreground/60">
                            {info.description}
                          </p>
                        </div>
                        {selected && (
                          <div className="w-2 h-2 rounded-full bg-primary shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Server URL */}
                <div className="mt-3">
                  <Label
                    htmlFor="backend-url"
                    className="text-xs text-muted-foreground mb-1 block"
                  >
                    Server URL
                  </Label>
                  <Input
                    id="backend-url"
                    value={settings.backendUrl}
                    onChange={e => {
                      updateSetting("backendUrl", e.target.value);
                      updateSetting("ollamaUrl", e.target.value);
                    }}
                    placeholder="http://localhost:8080"
                    className="text-sm font-mono"
                  />
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleTestConnection}
                  disabled={testing}
                  className="w-full gap-2 mt-2"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${testing ? "animate-spin" : ""}`}
                  />
                  {testing ? "Testing..." : "Test Connection"}
                </Button>
              </section>

              <Separator />

              {/* Model Selection — Unified Discovery */}
              <section>
                <div className="flex items-center gap-2 mb-3">
                  <Brain className="w-4 h-4 text-primary" />
                  <h3 className="font-semibold text-sm">Model</h3>
                  {discoveredModels.length > 0 && (
                    <span className="text-xs text-muted-foreground/60 ml-auto">
                      {discoveredModels.length} discovered
                    </span>
                  )}
                </div>

                {discoveredModels.length > 0 ? (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {Object.entries(groupModelsBySource(discoveredModels)).map(
                      ([source, models]) => (
                        <div key={source}>
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 font-semibold mb-1 mt-2">
                            {sourceLabel(source)}
                          </p>
                          {models.map(m => {
                            const selected = settings.defaultModel === m.name;
                            return (
                              <button
                                key={m.id}
                                onClick={() => handleDiscoveredModelSelect(m)}
                                aria-pressed={selected}
                                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left transition-all text-sm ${
                                  selected
                                    ? "bg-primary/10 border border-primary/30"
                                    : "hover:bg-accent/30 border border-transparent"
                                }`}
                              >
                                <div className="flex-1 min-w-0">
                                  <p
                                    className={`text-xs font-medium truncate ${selected ? "text-primary" : ""}`}
                                  >
                                    {m.name.replace(
                                      /^(mlx-community|unsloth)\//,
                                      ""
                                    )}
                                  </p>
                                  <div className="flex items-center gap-1 mt-0.5">
                                    {m.sizeBytes > 0 && (
                                      <span className="text-[10px] text-muted-foreground/50">
                                        {formatSize(m.sizeBytes)}
                                      </span>
                                    )}
                                    {m.capabilities.map(cap => (
                                      <span
                                        key={cap}
                                        className={`text-[9px] px-1 py-0 rounded ${capColor(cap)}`}
                                      >
                                        {cap}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                                {m.isRunning && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0"
                                    title="Running"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                ) : modelNames.length > 0 ? (
                  <Select
                    value={settings.defaultModel}
                    onValueChange={v => updateSetting("defaultModel", v)}
                  >
                    <SelectTrigger
                      className="text-sm"
                      aria-label="Default model"
                    >
                      <SelectValue placeholder="Select a model" />
                    </SelectTrigger>
                    <SelectContent>
                      {modelNames.map(name => (
                        <SelectItem key={name} value={name} className="text-sm">
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    aria-label="Default model name"
                    value={settings.defaultModel}
                    onChange={e =>
                      updateSetting("defaultModel", e.target.value)
                    }
                    placeholder="Model name..."
                    className="text-sm"
                  />
                )}
              </section>
            </>
          )}

          <Separator />

          {/* Generation Controls */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <Thermometer className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">Generation</h3>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-sm text-muted-foreground">
                    Temperature
                  </Label>
                  <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
                    {settings.temperature.toFixed(1)}
                  </span>
                </div>
                <Slider
                  aria-label="Temperature"
                  value={[settings.temperature]}
                  onValueChange={([v]) => updateSetting("temperature", v)}
                  min={0}
                  max={2}
                  step={0.1}
                />
                <div className="flex justify-between text-xs text-muted-foreground/40 mt-1">
                  <span>Precise</span>
                  <span>Creative</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-sm text-muted-foreground">
                    Max Tokens
                  </Label>
                  <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
                    {settings.maxTokens}
                  </span>
                </div>
                <Slider
                  aria-label="Maximum response tokens"
                  value={[
                    Math.min(settings.maxTokens, isNativeIos ? 2048 : 16384),
                  ]}
                  onValueChange={([v]) => updateSetting("maxTokens", v)}
                  min={256}
                  max={isNativeIos ? 2048 : 16384}
                  step={256}
                />
                <div className="flex justify-between text-xs text-muted-foreground/40 mt-1">
                  <span>Short</span>
                  <span>Long</span>
                </div>
              </div>
            </div>
          </section>

          <Separator />

          {/* Feature Toggles */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <Zap className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">Features</h3>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Tool Use</Label>
                  <p className="text-xs text-muted-foreground/60">
                    {isNativeIos
                      ? "Live lookups use the Geepers data API."
                      : "Weather, search, Wikipedia, etc."}
                  </p>
                </div>
                <Switch
                  aria-label="Enable tool use"
                  checked={settings.enableTools}
                  onCheckedChange={v => updateSetting("enableTools", v)}
                />
              </div>

              {!isNativeIos && (
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-medium">Show Thinking</Label>
                    <p className="text-xs text-muted-foreground/60">
                      See model reasoning (if supported)
                    </p>
                  </div>
                  <Switch
                    aria-label="Show model thinking"
                    checked={settings.enableThinking}
                    onCheckedChange={v => updateSetting("enableThinking", v)}
                  />
                </div>
              )}

              {!isNativeIos && (
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-medium">
                      Stream Responses
                    </Label>
                    <p className="text-xs text-muted-foreground/60">
                      See words as they're generated
                    </p>
                  </div>
                  <Switch
                    aria-label="Stream responses"
                    checked={settings.streamResponses}
                    onCheckedChange={v => updateSetting("streamResponses", v)}
                  />
                </div>
              )}

              {!isNativeIos && (
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-medium">Smart Routing</Label>
                    <p className="text-xs text-muted-foreground/60">
                      Auto-pick best model per query
                    </p>
                  </div>
                  <Switch
                    aria-label="Enable smart model routing"
                    checked={settings.enableSmartRouting}
                    onCheckedChange={v =>
                      updateSetting("enableSmartRouting", v)
                    }
                  />
                </div>
              )}
            </div>
          </section>

          {!isNativeIos && (
            <>
              <Separator />

              {/* Background Model */}
              <section>
                <div className="flex items-center gap-2 mb-2">
                  <Brain className="w-4 h-4 text-muted-foreground" />
                  <h3 className="font-semibold text-sm">Background Model</h3>
                </div>
                <p className="text-xs text-muted-foreground/50 mb-2">
                  Small model for chat titles and summaries
                </p>
                {smallModels.length > 0 ? (
                  <Select
                    value={settings.backgroundModel}
                    onValueChange={v => {
                      const m = discoveredModels.find(dm => dm.name === v);
                      updateSetting("backgroundModel", v);
                      if (m) {
                        updateSetting("backgroundBackend", m.servingBackend);
                        updateSetting(
                          "backgroundBackendUrl",
                          BACKEND_DEFAULTS[m.servingBackend]?.url ||
                            "http://localhost:8080"
                        );
                      }
                    }}
                  >
                    <SelectTrigger
                      className="text-sm"
                      aria-label="Background model"
                    >
                      <SelectValue placeholder="None (use truncation)" />
                    </SelectTrigger>
                    <SelectContent>
                      {smallModels.map(m => (
                        <SelectItem
                          key={m.id}
                          value={m.name}
                          className="text-sm"
                        >
                          {m.name.replace(/^(mlx-community|unsloth)\//, "")}
                          {m.sizeBytes > 0
                            ? ` (${formatSize(m.sizeBytes)})`
                            : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    aria-label="Background model name"
                    value={settings.backgroundModel}
                    onChange={e =>
                      updateSetting("backgroundModel", e.target.value)
                    }
                    placeholder="Small model name (optional)"
                    className="text-sm"
                  />
                )}
              </section>
            </>
          )}

          <Separator />

          {/* Voice — TTS + STT providers, auto-speak, voice name.
              Only rendered when any engine is available. */}
          {(() => {
            const caps = state.capabilities;
            const hasBrowserTts =
              typeof window !== "undefined" && "speechSynthesis" in window;
            const hasBrowserStt =
              typeof window !== "undefined" &&
              ("SpeechRecognition" in window ||
                "webkitSpeechRecognition" in window);
            const hasAnyVoice =
              (caps?.stt.enabled ?? false) ||
              (caps?.tts.enabled ?? false) ||
              hasBrowserTts ||
              hasBrowserStt;
            if (!hasAnyVoice) return null;

            const sttOptions = Array.from(
              new Set<string>(
                [
                  ...(caps?.stt.providers ?? []),
                  hasBrowserStt ? "browser" : null,
                ].filter((v): v is string => !!v)
              )
            ) as SttProvider[];
            const ttsOptions = Array.from(
              new Set<string>(
                [
                  ...(caps?.tts.providers ?? []),
                  hasBrowserTts ? "browser" : null,
                ].filter((v): v is string => !!v)
              )
            ) as TtsProvider[];

            return (
              <VoiceSection
                settings={settings}
                updateSetting={updateSetting}
                sttOptions={sttOptions}
                ttsOptions={ttsOptions}
              />
            );
          })()}

          <Separator />

          {/* Appearance */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <Palette className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">Appearance</h3>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-medium">Dark Mode</Label>
                <p className="text-xs text-muted-foreground/60">
                  Easier on the eyes in low light
                </p>
              </div>
              <button
                onClick={toggleTheme}
                role="switch"
                aria-checked={theme === "dark"}
                aria-label="Dark mode"
                className="relative w-14 h-8 rounded-full bg-muted border border-border transition-colors hover:bg-accent"
              >
                <div
                  className={`absolute top-1 w-6 h-6 rounded-full bg-card shadow-sm border border-border flex items-center justify-center transition-all duration-300 ${
                    theme === "dark" ? "left-7" : "left-1"
                  }`}
                >
                  {theme === "dark" ? (
                    <Moon className="w-3.5 h-3.5 text-blue-400" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                  )}
                </div>
              </button>
            </div>
          </section>
        </div>
      </ScrollArea>
    </motion.div>
  );
}

interface NativeInferenceSectionProps {
  mode: NativeInferenceMode;
  allowCloudFallback: boolean;
  availability: FMAvailability | null;
  updateSetting: (key: string, value: unknown) => void;
}

function nativeAvailabilityLabel(availability: FMAvailability | null): string {
  if (!availability) return "Checking availability…";
  if (availability.available) return "Available on this device";
  switch (availability.reason) {
    case "deviceNotEligible":
      return "This device does not support Apple Intelligence";
    case "appleIntelligenceNotEnabled":
      return "Enable Apple Intelligence in iOS Settings";
    case "modelNotReady":
      return "Apple Intelligence is still preparing";
    case "unsupportedOS":
      return "Requires iOS 26 or later";
    default:
      return "Apple Intelligence is unavailable";
  }
}

function NativeInferenceSection({
  mode,
  allowCloudFallback,
  availability,
  updateSetting,
}: NativeInferenceSectionProps) {
  const options: Array<{
    value: NativeInferenceMode;
    label: string;
    description: string;
    icon: typeof Smartphone;
  }> = [
    {
      value: "on-device",
      label: "On Device",
      description: "Apple Intelligence processes your conversation locally.",
      icon: Smartphone,
    },
    {
      value: "cloud",
      label: "Geepers Cloud",
      description: "Send messages to the hosted Geepers model when you choose.",
      icon: Cloud,
    },
  ];

  return (
    <section aria-labelledby="inference-heading">
      <div className="mb-3">
        <h3 id="inference-heading" className="font-semibold text-sm">
          Response Model
        </h3>
        <p className="text-xs text-muted-foreground mt-1">
          Local first. Cloud only when you choose it.
        </p>
      </div>

      <div className="space-y-2" role="radiogroup" aria-label="Response model">
        {options.map(option => {
          const selected = mode === option.value;
          const Icon = option.icon;
          return (
            <label
              key={option.value}
              className={`relative w-full min-h-16 flex items-start gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                selected
                  ? "border-primary/50 bg-primary/10"
                  : "border-border hover:bg-accent/30"
              }`}
            >
              <input
                type="radio"
                name="native-inference-mode"
                value={option.value}
                checked={selected}
                onChange={() =>
                  updateSetting("nativeInferenceMode", option.value)
                }
                className="peer sr-only"
              />
              <span
                className="absolute inset-0 rounded-xl pointer-events-none peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2"
                aria-hidden="true"
              />
              <span className="relative w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-primary" aria-hidden="true" />
              </span>
              <span className="relative flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{option.label}</span>
                  {selected && (
                    <CheckCircle2
                      className="w-4 h-4 text-primary"
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span className="block text-xs text-muted-foreground mt-0.5">
                  {option.description}
                </span>
                {option.value === "on-device" && (
                  <span
                    className={`block text-[11px] mt-1 ${
                      availability?.available
                        ? "text-green-600 dark:text-green-400"
                        : "text-amber-700 dark:text-amber-400"
                    }`}
                  >
                    {nativeAvailabilityLabel(availability)}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>

      {mode === "on-device" && (
        <div className="flex min-h-11 items-start justify-between gap-4 mt-4">
          <div>
            <Label
              htmlFor="cloud-fallback"
              className="text-sm font-medium cursor-pointer"
            >
              Cloud fallback
            </Label>
            <p className="text-xs text-muted-foreground mt-0.5">
              If Apple Intelligence cannot answer, allow Geepers to send your
              system instructions and conversation history to Geepers Cloud.
            </p>
          </div>
          <Switch
            id="cloud-fallback"
            checked={allowCloudFallback}
            onCheckedChange={value =>
              updateSetting("allowCloudFallback", value)
            }
            aria-label="Allow Geepers Cloud fallback"
          />
        </div>
      )}
    </section>
  );
}

// ============================================================
// VoiceSection — TTS/STT provider pickers, auto-speak, voice name
// Split out so the useTTS hook can fire a preview on voice-name change
// without rerunning the whole SettingsPanel for every keystroke.
// ============================================================

interface VoiceSectionProps {
  settings: import("@/lib/types").AppSettings;
  updateSetting: (key: string, value: unknown) => void;
  sttOptions: SttProvider[];
  ttsOptions: TtsProvider[];
}

function VoiceSection({
  settings,
  updateSetting,
  sttOptions,
  ttsOptions,
}: VoiceSectionProps) {
  const tts = useTTS();
  const [voiceDraft, setVoiceDraft] = useState(settings.voiceName);

  // Debounced preview — 800 ms after the last keystroke, speak a sample
  // in the new voice so the user hears the change.
  useEffect(() => {
    if (voiceDraft === settings.voiceName) return;
    const t = setTimeout(() => {
      updateSetting("voiceName", voiceDraft);
      if (tts.available) {
        tts.speak("Testing one two", voiceDraft).catch(() => {});
      }
    }, 800);
    return () => clearTimeout(t);
  }, [voiceDraft, settings.voiceName, updateSetting, tts]);

  return (
    <section>
      <div className="flex items-center gap-2 mb-3">
        <Mic className="w-4 h-4 text-primary" />
        <h3 className="font-semibold text-sm">Voice</h3>
      </div>

      <div className="space-y-3">
        <div>
          <Label
            htmlFor="stt-provider"
            className="text-xs text-muted-foreground mb-1 block"
          >
            Speech-to-text provider
          </Label>
          <Select
            value={settings.sttProvider}
            onValueChange={v => updateSetting("sttProvider", v as SttProvider)}
          >
            <SelectTrigger
              id="stt-provider"
              className="text-sm"
              aria-label="Speech-to-text provider"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sttOptions.map(id => (
                <SelectItem key={id} value={id}>
                  {id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label
            htmlFor="tts-provider"
            className="text-xs text-muted-foreground mb-1 block"
          >
            Text-to-speech provider
          </Label>
          <Select
            value={settings.ttsProvider}
            onValueChange={v => updateSetting("ttsProvider", v as TtsProvider)}
          >
            <SelectTrigger
              id="tts-provider"
              className="text-sm"
              aria-label="Text-to-speech provider"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ttsOptions.map(id => (
                <SelectItem key={id} value={id}>
                  {id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <Label className="text-sm font-medium">Auto-speak replies</Label>
            <p className="text-xs text-muted-foreground/60">
              Read assistant responses aloud when they finish
            </p>
          </div>
          <Switch
            aria-label="Automatically speak replies"
            checked={settings.voiceAutoSpeak}
            onCheckedChange={v => updateSetting("voiceAutoSpeak", v)}
          />
        </div>

        <div>
          <Label
            htmlFor="voice-name"
            className="text-xs text-muted-foreground mb-1 block"
          >
            Voice name
          </Label>
          <Input
            id="voice-name"
            value={voiceDraft}
            onChange={e => setVoiceDraft(e.target.value)}
            placeholder="nova / alloy / rachel / voice id"
            className="text-sm"
          />
          <p className="text-[11px] text-muted-foreground/60 mt-1">
            OpenAI: nova / alloy / echo / fable / onyx / shimmer. ElevenLabs:
            same aliases map to fleet voices; any ElevenLabs voice id works
            literally.
          </p>
        </div>

        <div>
          <Label
            htmlFor="voice-language"
            className="text-xs text-muted-foreground mb-1 block"
          >
            Language (BCP-47)
          </Label>
          <Input
            id="voice-language"
            value={settings.voiceLang}
            onChange={e => updateSetting("voiceLang", e.target.value)}
            placeholder="en-US"
            className="text-sm"
          />
        </div>
      </div>
    </section>
  );
}
