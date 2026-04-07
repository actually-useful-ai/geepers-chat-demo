// ============================================================
// Dynamic Presets — Context-aware suggestion engine
// Returns 4 research/analysis presets based on time + history
// ============================================================

import type { Conversation } from "@/lib/types";
import type { LucideIcon } from "lucide-react";
import {
  Search,
  TrendingUp,
  CloudSun,
  BookOpen,
  Newspaper,
  BarChart3,
  Globe,
  FlaskConical,
} from "lucide-react";

export interface DynamicPreset {
  icon: LucideIcon;
  label: string;
  prompt: string;
  iconColor: string;
  bgColor: string;
}

interface PresetContext {
  hour: number;
  recentConversations: Conversation[];
  lastUsedTools: string[];
  isConnected: boolean;
}

// -----------------------------------------------------------
// Ethical constraint: only research, fact-checking, data
// lookup, and analysis presets. Never creative content.
// -----------------------------------------------------------
const EXCLUDED_KEYWORDS = [
  "write",
  "essay",
  "poem",
  "story",
  "fiction",
  "creative",
  "art",
  "draw",
  "image",
  "video",
  "journalism",
  "article",
  "blog post",
  "song",
  "lyrics",
  "screenplay",
  "novel",
  "generate art",
  "paint",
  "illustration",
];

function isExcluded(text: string): boolean {
  const lower = text.toLowerCase();
  return EXCLUDED_KEYWORDS.some((kw) => lower.includes(kw));
}

// -----------------------------------------------------------
// Time-of-day preset pools
// -----------------------------------------------------------
type TimeSlot = "morning" | "afternoon" | "evening" | "night";

function getTimeSlot(hour: number): TimeSlot {
  if (hour >= 5 && hour <= 11) return "morning";
  if (hour >= 12 && hour <= 17) return "afternoon";
  if (hour >= 18 && hour <= 23) return "evening";
  return "night";
}

const TIME_PRESETS: Record<TimeSlot, DynamicPreset[]> = {
  morning: [
    {
      icon: Newspaper,
      label: "Morning headlines",
      prompt: "What are the top news headlines this morning?",
      iconColor: "text-rose-500",
      bgColor: "bg-rose-50 dark:bg-rose-950/30",
    },
    {
      icon: CloudSun,
      label: "Weather check",
      prompt: "What's the weather like where I am?",
      iconColor: "text-sky-500",
      bgColor: "bg-sky-50 dark:bg-sky-950/30",
    },
    {
      icon: TrendingUp,
      label: "Market opening",
      prompt: "How are the major stock indices looking this morning?",
      iconColor: "text-emerald-500",
      bgColor: "bg-emerald-50 dark:bg-emerald-950/30",
    },
    {
      icon: BookOpen,
      label: "Research briefing",
      prompt:
        "Summarize the latest research papers on large language model efficiency",
      iconColor: "text-amber-500",
      bgColor: "bg-amber-50 dark:bg-amber-950/30",
    },
  ],
  afternoon: [
    {
      icon: FlaskConical,
      label: "Deep research",
      prompt:
        "Do a deep research dive on the current state of solid-state batteries",
      iconColor: "text-violet-500",
      bgColor: "bg-violet-50 dark:bg-violet-950/30",
    },
    {
      icon: Search,
      label: "Fact-check something",
      prompt:
        "Is it true that mass timber buildings can be taller than 18 stories?",
      iconColor: "text-rose-500",
      bgColor: "bg-rose-50 dark:bg-rose-950/30",
    },
    {
      icon: BarChart3,
      label: "Data analysis",
      prompt:
        "Compare US GDP growth rates over the last 5 years with major EU economies",
      iconColor: "text-cyan-500",
      bgColor: "bg-cyan-50 dark:bg-cyan-950/30",
    },
    {
      icon: Globe,
      label: "Compare sources",
      prompt:
        "What do different sources say about the health effects of intermittent fasting?",
      iconColor: "text-indigo-500",
      bgColor: "bg-indigo-50 dark:bg-indigo-950/30",
    },
  ],
  evening: [
    {
      icon: BarChart3,
      label: "Wrap-up summary",
      prompt: "Summarize today's major market movements and economic news",
      iconColor: "text-cyan-500",
      bgColor: "bg-cyan-50 dark:bg-cyan-950/30",
    },
    {
      icon: Search,
      label: "Review findings",
      prompt: "What were the biggest scientific discoveries reported this week?",
      iconColor: "text-rose-500",
      bgColor: "bg-rose-50 dark:bg-rose-950/30",
    },
    {
      icon: CloudSun,
      label: "Forecast check",
      prompt: "What's the weather forecast for tomorrow where I am?",
      iconColor: "text-sky-500",
      bgColor: "bg-sky-50 dark:bg-sky-950/30",
    },
    {
      icon: TrendingUp,
      label: "Market recap",
      prompt: "How did the S&P 500, NASDAQ, and Dow close today?",
      iconColor: "text-emerald-500",
      bgColor: "bg-emerald-50 dark:bg-emerald-950/30",
    },
  ],
  night: [
    {
      icon: BookOpen,
      label: "Explore a topic",
      prompt:
        "Give me an overview of the Fermi Paradox and the leading hypotheses",
      iconColor: "text-amber-500",
      bgColor: "bg-amber-50 dark:bg-amber-950/30",
    },
    {
      icon: Globe,
      label: "Encyclopedia dive",
      prompt:
        "What is the history and current status of the Voyager space probes?",
      iconColor: "text-indigo-500",
      bgColor: "bg-indigo-50 dark:bg-indigo-950/30",
    },
    {
      icon: FlaskConical,
      label: "Historical data",
      prompt:
        "What were the key turning points in the development of the internet?",
      iconColor: "text-violet-500",
      bgColor: "bg-violet-50 dark:bg-violet-950/30",
    },
    {
      icon: Search,
      label: "Exploratory research",
      prompt:
        "What do we currently know about the deep ocean biome below 6000 meters?",
      iconColor: "text-rose-500",
      bgColor: "bg-rose-50 dark:bg-rose-950/30",
    },
  ],
};

// -----------------------------------------------------------
// History-based preset generation
// -----------------------------------------------------------

// Simple pattern matchers for conversation titles
const STOCK_PATTERN = /\b([A-Z]{1,5})\b/; // crude ticker match
const LOCATION_WORDS = [
  "weather",
  "forecast",
  "temperature",
  "rain",
  "snow",
  "climate",
];
const RESEARCH_WORDS = [
  "research",
  "study",
  "analysis",
  "compare",
  "data",
  "statistics",
  "report",
  "investigate",
  "review",
  "explore",
];

function extractHistoryPresets(
  conversations: Conversation[],
): DynamicPreset[] {
  const recent = conversations.slice(0, 3);
  const presets: DynamicPreset[] = [];

  for (const convo of recent) {
    if (presets.length >= 2) break;
    const title = convo.title || "";
    const lower = title.toLowerCase();

    // Skip if the title matches an excluded category
    if (isExcluded(lower)) continue;

    // Check for location / weather references
    const hasLocation = LOCATION_WORDS.some((w) => lower.includes(w));
    if (hasLocation) {
      // Try to extract a location name (words after "in" or "for")
      const locMatch = title.match(/(?:in|for|at)\s+([A-Z][a-zA-Z\s]{2,20})/);
      const location = locMatch ? locMatch[1].trim() : null;
      if (location) {
        const preset: DynamicPreset = {
          icon: CloudSun,
          label: `Updated forecast for ${location}`,
          prompt: `What's the latest weather forecast for ${location}?`,
          iconColor: "text-sky-500",
          bgColor: "bg-sky-50 dark:bg-sky-950/30",
        };
        if (!isExcluded(preset.prompt)) presets.push(preset);
        continue;
      }
    }

    // Check for stock ticker references
    const tickerMatch = title.match(STOCK_PATTERN);
    if (
      tickerMatch &&
      tickerMatch[1].length >= 2 &&
      !["THE", "AND", "FOR", "BUT", "NOT", "ARE", "WAS", "HAS", "NEW"].includes(
        tickerMatch[1],
      )
    ) {
      const symbol = tickerMatch[1];
      const preset: DynamicPreset = {
        icon: TrendingUp,
        label: `Check on ${symbol}`,
        prompt: `What's the current price and recent news for ${symbol}?`,
        iconColor: "text-emerald-500",
        bgColor: "bg-emerald-50 dark:bg-emerald-950/30",
      };
      if (!isExcluded(preset.prompt)) presets.push(preset);
      continue;
    }

    // Check for research topics — offer a follow-up
    const hasResearchWord = RESEARCH_WORDS.some((w) => lower.includes(w));
    if (hasResearchWord && title.length > 10) {
      // Use the title itself as topic context
      const topic = title.length > 50 ? title.slice(0, 50) + "..." : title;
      const preset: DynamicPreset = {
        icon: BookOpen,
        label: `Continue: ${topic}`,
        prompt: `Find the latest updates and new findings related to: ${title}`,
        iconColor: "text-amber-500",
        bgColor: "bg-amber-50 dark:bg-amber-950/30",
      };
      if (!isExcluded(preset.prompt)) presets.push(preset);
      continue;
    }
  }

  return presets;
}

// -----------------------------------------------------------
// Main generator — returns exactly 4 presets
// -----------------------------------------------------------

export function generatePresets(context: PresetContext): DynamicPreset[] {
  const slot = getTimeSlot(context.hour);
  const timePool = TIME_PRESETS[slot];
  const historyPresets = extractHistoryPresets(context.recentConversations);

  // Determine split: 2 history + 2 time, or fill from time pool
  const historyCount = Math.min(historyPresets.length, 2);
  const timeCount = 4 - historyCount;

  // Pick time-based presets (shuffle deterministically by hour so they vary)
  const shuffled = [...timePool].sort(
    (a, b) =>
      hashCode(a.label + context.hour) - hashCode(b.label + context.hour),
  );
  const timePicks = shuffled.slice(0, timeCount);

  // Assemble: history first, then time-based
  const result = [...historyPresets.slice(0, historyCount), ...timePicks];

  // Final ethical filter
  return result.filter((p) => !isExcluded(p.prompt)).slice(0, 4);
}

// Simple string hash for deterministic shuffle
function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return hash;
}
