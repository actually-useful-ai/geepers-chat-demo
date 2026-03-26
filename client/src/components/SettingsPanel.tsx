// ============================================================
// SettingsPanel — Appearance + About (read-only model info)
// Geepers Chat Demo — config-file-driven, no provider selection
// ============================================================

import {
  X,
  Sun,
  Moon,
  Palette,
  ExternalLink,
  HelpCircle,
  Info,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useChat } from "@/contexts/ChatContext";
import { useTheme } from "@/contexts/ThemeContext";
import { motion } from "framer-motion";

export default function SettingsPanel() {
  const { state, dispatch } = useChat();
  const { theme, toggleTheme } = useTheme();
  const { settings, isConnected } = state;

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
          onClick={() =>
            dispatch({ type: "SET_SETTINGS_OPEN", payload: false })
          }
          className="h-8 w-8 p-0 rounded-full"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6">
          {/* About — read-only model & connection info */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <Info className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">About</h3>
            </div>

            <div className="space-y-3">
              {/* Model */}
              <div className="bg-muted/50 rounded-lg px-3 py-2.5">
                <Label className="text-xs text-muted-foreground/60 uppercase tracking-wider">
                  Model
                </Label>
                <p className="text-sm font-mono font-medium text-foreground mt-0.5">
                  Geepers
                </p>
              </div>

              {/* Connection status */}
              <div className="bg-muted/50 rounded-lg px-3 py-2.5">
                <Label className="text-xs text-muted-foreground/60 uppercase tracking-wider">
                  Connection
                </Label>
                <div className="flex items-center gap-2 mt-1">
                  {isConnected ? (
                    <span className="flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Connected
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-sm text-red-600 dark:text-red-400">
                      <XCircle className="w-3.5 h-3.5" />
                      Disconnected
                    </span>
                  )}
                </div>
              </div>

              {/* Server URL */}
              <div className="bg-muted/50 rounded-lg px-3 py-2.5">
                <Label className="text-xs text-muted-foreground/60 uppercase tracking-wider">
                  Server
                </Label>
                <p className="text-sm font-mono text-foreground/70 mt-0.5 break-all">
                  {settings.ollamaUrl}
                </p>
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
              <div className="flex-1">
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

          <Separator />

          {/* Links */}
          <section>
            <div className="space-y-2">
              <a
                href="https://lukesteuber.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                <HelpCircle className="w-4 h-4" />
                <span>lukesteuber.com</span>
                <ExternalLink className="w-3 h-3 ml-auto" />
              </a>
              <a
                href="https://dr.eamer.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                <HelpCircle className="w-4 h-4" />
                <span>dr.eamer.dev</span>
                <ExternalLink className="w-3 h-3 ml-auto" />
              </a>
            </div>
          </section>
        </div>
      </ScrollArea>
    </motion.div>
  );
}
