// ============================================================
// SettingsPanel — Backend, model, and generation controls
// Local-first version with MLX-LM, Ollama, llama.cpp support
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
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
import type { BackendType } from "@/lib/types";
import { BACKEND_DEFAULTS } from "@/lib/types";

const BACKENDS: { value: BackendType; icon: string }[] = [
  { value: "mlx", icon: "" },
  { value: "ollama", icon: "🦙" },
  { value: "llamacpp", icon: "🔧" },
];

export default function SettingsPanel() {
  const { state, dispatch, refreshModels, checkConnection } = useChat();
  const { theme, toggleTheme } = useTheme();
  const { settings, models, isConnected } = state;
  const [testing, setTesting] = useState(false);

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

  // Refresh models when backend changes
  useEffect(() => {
    const t = setTimeout(() => {
      checkConnection();
      refreshModels();
    }, 800);
    return () => clearTimeout(t);
  }, [settings.backend, settings.backendUrl]);

  const modelNames = models.map((m) => m.name);

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="h-full flex flex-col bg-card border-l border-border"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
        <h2 className="font-semibold text-base">Settings</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => dispatch({ type: "SET_SETTINGS_OPEN", payload: false })}
          className="h-8 w-8 p-0 rounded-full"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-5">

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
              {BACKENDS.map((b) => {
                const info = BACKEND_DEFAULTS[b.value];
                const selected = settings.backend === b.value;
                return (
                  <button
                    key={b.value}
                    onClick={() => handleBackendChange(b.value)}
                    className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-all text-left ${
                      selected
                        ? "border-primary/40 bg-primary/5"
                        : "border-border/50 hover:border-primary/20 hover:bg-accent/20"
                    }`}
                  >
                    <span className="text-lg w-6 text-center">{b.icon}</span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-semibold ${selected ? "text-primary" : ""}`}>
                        {info.label}
                      </p>
                      <p className="text-xs text-muted-foreground/60">{info.description}</p>
                    </div>
                    {selected && <div className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                  </button>
                );
              })}
            </div>

            {/* Server URL */}
            <div className="mt-3">
              <Label className="text-xs text-muted-foreground mb-1 block">Server URL</Label>
              <Input
                value={settings.backendUrl}
                onChange={(e) => {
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
              <RefreshCw className={`w-3.5 h-3.5 ${testing ? "animate-spin" : ""}`} />
              {testing ? "Testing..." : "Test Connection"}
            </Button>
          </section>

          <Separator />

          {/* Model Selection */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <Brain className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">Model</h3>
              {modelNames.length > 0 && (
                <span className="text-xs text-muted-foreground/60 ml-auto">
                  {modelNames.length} available
                </span>
              )}
            </div>

            {modelNames.length > 0 ? (
              <Select
                value={settings.defaultModel}
                onValueChange={(v) => updateSetting("defaultModel", v)}
              >
                <SelectTrigger className="text-sm">
                  <SelectValue placeholder="Select a model" />
                </SelectTrigger>
                <SelectContent>
                  {modelNames.map((name) => (
                    <SelectItem key={name} value={name} className="text-sm">
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                value={settings.defaultModel}
                onChange={(e) => updateSetting("defaultModel", e.target.value)}
                placeholder="Model name..."
                className="text-sm"
              />
            )}
            <p className="text-xs text-muted-foreground/50 mt-1">
              {isConnected
                ? modelNames.length > 0
                  ? "Select from discovered models"
                  : "No models found. Type a model name."
                : "Connect to see available models"}
            </p>
          </section>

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
                  <Label className="text-sm text-muted-foreground">Temperature</Label>
                  <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
                    {settings.temperature.toFixed(1)}
                  </span>
                </div>
                <Slider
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
                  <Label className="text-sm text-muted-foreground">Max Tokens</Label>
                  <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
                    {settings.maxTokens}
                  </span>
                </div>
                <Slider
                  value={[settings.maxTokens]}
                  onValueChange={([v]) => updateSetting("maxTokens", v)}
                  min={256}
                  max={16384}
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
                    Weather, search, Wikipedia, etc.
                  </p>
                </div>
                <Switch
                  checked={settings.enableTools}
                  onCheckedChange={(v) => updateSetting("enableTools", v)}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Show Thinking</Label>
                  <p className="text-xs text-muted-foreground/60">
                    See model reasoning (if supported)
                  </p>
                </div>
                <Switch
                  checked={settings.enableThinking}
                  onCheckedChange={(v) => updateSetting("enableThinking", v)}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Stream Responses</Label>
                  <p className="text-xs text-muted-foreground/60">
                    See words as they're generated
                  </p>
                </div>
                <Switch
                  checked={settings.streamResponses}
                  onCheckedChange={(v) => updateSetting("streamResponses", v)}
                />
              </div>
            </div>
          </section>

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
