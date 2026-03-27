// ============================================================
// Tool Metadata — Shared icons, colors, and labels for tool UI
// Used by ChatMessage.tsx and ReferencePanel.tsx
// ============================================================

import {
  Cloud,
  Search,
  BookOpen,
  Globe,
  Newspaper,
  TrendingUp,
  Github,
  Rocket,
  GraduationCap,
  Youtube,
  Archive,
  ArrowRightLeft,
  BarChart3,
  Wrench,
  type LucideIcon,
} from "lucide-react";

// --- Tool metadata: icons, labels, and descriptions ---

export interface ToolMeta {
  label: string;
  description: string;
  icon: LucideIcon;
  color: string; // tailwind color class base e.g. "blue", "amber", "green"
}

export const TOOL_META: Record<string, ToolMeta> = {
  // Weather
  weather_get_current: {
    label: "Weather",
    description: "Checking current conditions",
    icon: Cloud,
    color: "sky",
  },
  weather_get_forecast: {
    label: "Forecast",
    description: "Looking up weather forecast",
    icon: Cloud,
    color: "sky",
  },
  weather_get_alerts: {
    label: "Weather Alerts",
    description: "Checking for alerts",
    icon: Cloud,
    color: "orange",
  },
  // News
  news_top_headlines: {
    label: "Headlines",
    description: "Fetching top stories",
    icon: Newspaper,
    color: "rose",
  },
  news_search: {
    label: "News Search",
    description: "Searching news articles",
    icon: Newspaper,
    color: "rose",
  },
  news_sources: {
    label: "News Sources",
    description: "Getting news sources",
    icon: Newspaper,
    color: "rose",
  },
  // Finance
  finance_daily_time_series: {
    label: "Stock Data",
    description: "Looking up stock prices",
    icon: TrendingUp,
    color: "emerald",
  },
  finance_fx_rate: {
    label: "Forex Rate",
    description: "Checking exchange rate",
    icon: TrendingUp,
    color: "emerald",
  },
  finance_crypto_quote: {
    label: "Crypto Price",
    description: "Checking crypto price",
    icon: TrendingUp,
    color: "emerald",
  },
  // Server-side finance tools
  stock_quote: {
    label: "Stock Quote",
    description: "Looking up stock price",
    icon: TrendingUp,
    color: "emerald",
  },
  crypto_price: {
    label: "Crypto Price",
    description: "Checking crypto price",
    icon: TrendingUp,
    color: "emerald",
  },
  exchange_rate: {
    label: "Exchange Rate",
    description: "Checking exchange rate",
    icon: ArrowRightLeft,
    color: "emerald",
  },
  // Server-side reference tools
  web_search: {
    label: "Web Search",
    description: "Searching the web",
    icon: Search,
    color: "blue",
  },
  dictionary_lookup: {
    label: "Dictionary",
    description: "Looking up definition",
    icon: BookOpen,
    color: "violet",
  },
  // GitHub
  github_search_repositories: {
    label: "GitHub Search",
    description: "Searching repositories",
    icon: Github,
    color: "slate",
  },
  github_search_code: {
    label: "Code Search",
    description: "Searching code on GitHub",
    icon: Github,
    color: "slate",
  },
  github_get_repository: {
    label: "Repo Info",
    description: "Getting repository details",
    icon: Github,
    color: "slate",
  },
  github_search_issues: {
    label: "Issue Search",
    description: "Searching GitHub issues",
    icon: Github,
    color: "slate",
  },
  // NASA
  nasa_get_apod: {
    label: "NASA APOD",
    description: "Astronomy Picture of the Day",
    icon: Rocket,
    color: "indigo",
  },
  nasa_get_mars_photos: {
    label: "Mars Photos",
    description: "Getting Mars rover images",
    icon: Rocket,
    color: "indigo",
  },
  nasa_get_earth_imagery: {
    label: "Earth Imagery",
    description: "Getting satellite imagery",
    icon: Rocket,
    color: "indigo",
  },
  nasa_get_neo_feed: {
    label: "Near Earth Objects",
    description: "Checking nearby asteroids",
    icon: Rocket,
    color: "indigo",
  },
  // Wikipedia
  wikipedia_search: {
    label: "Wikipedia",
    description: "Searching Wikipedia",
    icon: Globe,
    color: "zinc",
  },
  wikipedia_get_summary: {
    label: "Wikipedia",
    description: "Getting article summary",
    icon: Globe,
    color: "zinc",
  },
  wikipedia_get_full_content: {
    label: "Wikipedia",
    description: "Reading full article",
    icon: Globe,
    color: "zinc",
  },
  // YouTube
  youtube_search_videos: {
    label: "YouTube",
    description: "Searching videos",
    icon: Youtube,
    color: "red",
  },
  youtube_channel_statistics: {
    label: "YouTube Channel",
    description: "Getting channel stats",
    icon: Youtube,
    color: "red",
  },
  youtube_playlist_items: {
    label: "YouTube Playlist",
    description: "Getting playlist items",
    icon: Youtube,
    color: "red",
  },
  // arXiv
  arxiv_search: {
    label: "arXiv",
    description: "Searching academic papers",
    icon: GraduationCap,
    color: "amber",
  },
  arxiv_get_paper: {
    label: "arXiv Paper",
    description: "Getting paper details",
    icon: GraduationCap,
    color: "amber",
  },
  // Semantic Scholar
  semantic_scholar_search: {
    label: "Scholar Search",
    description: "Searching research papers",
    icon: GraduationCap,
    color: "teal",
  },
  semantic_scholar_get_paper: {
    label: "Paper Details",
    description: "Getting paper info",
    icon: GraduationCap,
    color: "teal",
  },
  semantic_scholar_search_author: {
    label: "Author Search",
    description: "Searching for authors",
    icon: GraduationCap,
    color: "teal",
  },
  // Open Library
  openlibrary_search_books: {
    label: "Book Search",
    description: "Searching for books",
    icon: BookOpen,
    color: "orange",
  },
  openlibrary_get_book: {
    label: "Book Details",
    description: "Getting book info",
    icon: BookOpen,
    color: "orange",
  },
  openlibrary_get_author: {
    label: "Author Info",
    description: "Getting author details",
    icon: BookOpen,
    color: "orange",
  },
  // Census
  census_fetch_population: {
    label: "Census Data",
    description: "Looking up population data",
    icon: BarChart3,
    color: "cyan",
  },
  census_fetch_acs: {
    label: "Census ACS",
    description: "Getting ACS survey data",
    icon: BarChart3,
    color: "cyan",
  },
  // Archive
  archive_get_latest_snapshot: {
    label: "Web Archive",
    description: "Looking up archived page",
    icon: Archive,
    color: "stone",
  },
  archive_list_snapshots: {
    label: "Archive History",
    description: "Listing page snapshots",
    icon: Archive,
    color: "stone",
  },
  archive_url: {
    label: "Archive URL",
    description: "Getting archive URL",
    icon: Archive,
    color: "stone",
  },
  // Builtins
  get_current_time: {
    label: "Current Time",
    description: "Checking the time",
    icon: Cloud,
    color: "blue",
  },
  calculate: {
    label: "Calculator",
    description: "Running a calculation",
    icon: BarChart3,
    color: "blue",
  },
};

export function getToolMeta(name: string): ToolMeta {
  if (TOOL_META[name]) return TOOL_META[name];
  const readable = name.replace(/_/g, " ").replace(/^(get|search|fetch)\s/, "");
  const capitalized = readable.charAt(0).toUpperCase() + readable.slice(1);
  return {
    label: capitalized,
    description: `Running ${readable}...`,
    icon: Wrench,
    color: "blue",
  };
}

// --- Color utility ---

export interface ToolColorSet {
  bg: string;
  border: string;
  text: string;
  icon: string;
  badge: string;
}

const COLOR_MAP: Record<string, ToolColorSet> = {
  sky: {
    bg: "bg-sky-50/80 dark:bg-sky-950/20",
    border: "border-sky-200/60 dark:border-sky-800/30",
    text: "text-sky-800 dark:text-sky-300",
    icon: "bg-sky-100 dark:bg-sky-900/40 text-sky-500",
    badge: "bg-sky-100 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300",
  },
  blue: {
    bg: "bg-blue-50/80 dark:bg-blue-950/20",
    border: "border-blue-200/60 dark:border-blue-800/30",
    text: "text-blue-800 dark:text-blue-300",
    icon: "bg-blue-100 dark:bg-blue-900/40 text-blue-500",
    badge: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300",
  },
  violet: {
    bg: "bg-violet-50/80 dark:bg-violet-950/20",
    border: "border-violet-200/60 dark:border-violet-800/30",
    text: "text-violet-800 dark:text-violet-300",
    icon: "bg-violet-100 dark:bg-violet-900/40 text-violet-500",
    badge:
      "bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300",
  },
  green: {
    bg: "bg-green-50/80 dark:bg-green-950/20",
    border: "border-green-200/60 dark:border-green-800/30",
    text: "text-green-800 dark:text-green-300",
    icon: "bg-green-100 dark:bg-green-900/40 text-green-500",
    badge:
      "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300",
  },
  emerald: {
    bg: "bg-emerald-50/80 dark:bg-emerald-950/20",
    border: "border-emerald-200/60 dark:border-emerald-800/30",
    text: "text-emerald-800 dark:text-emerald-300",
    icon: "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-500",
    badge:
      "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300",
  },
  rose: {
    bg: "bg-rose-50/80 dark:bg-rose-950/20",
    border: "border-rose-200/60 dark:border-rose-800/30",
    text: "text-rose-800 dark:text-rose-300",
    icon: "bg-rose-100 dark:bg-rose-900/40 text-rose-500",
    badge: "bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300",
  },
  amber: {
    bg: "bg-amber-50/80 dark:bg-amber-950/20",
    border: "border-amber-200/60 dark:border-amber-800/30",
    text: "text-amber-800 dark:text-amber-300",
    icon: "bg-amber-100 dark:bg-amber-900/40 text-amber-500",
    badge:
      "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300",
  },
  orange: {
    bg: "bg-orange-50/80 dark:bg-orange-950/20",
    border: "border-orange-200/60 dark:border-orange-800/30",
    text: "text-orange-800 dark:text-orange-300",
    icon: "bg-orange-100 dark:bg-orange-900/40 text-orange-500",
    badge:
      "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300",
  },
  red: {
    bg: "bg-red-50/80 dark:bg-red-950/20",
    border: "border-red-200/60 dark:border-red-800/30",
    text: "text-red-800 dark:text-red-300",
    icon: "bg-red-100 dark:bg-red-900/40 text-red-500",
    badge: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300",
  },
  indigo: {
    bg: "bg-indigo-50/80 dark:bg-indigo-950/20",
    border: "border-indigo-200/60 dark:border-indigo-800/30",
    text: "text-indigo-800 dark:text-indigo-300",
    icon: "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-500",
    badge:
      "bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300",
  },
  teal: {
    bg: "bg-teal-50/80 dark:bg-teal-950/20",
    border: "border-teal-200/60 dark:border-teal-800/30",
    text: "text-teal-800 dark:text-teal-300",
    icon: "bg-teal-100 dark:bg-teal-900/40 text-teal-500",
    badge: "bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300",
  },
  cyan: {
    bg: "bg-cyan-50/80 dark:bg-cyan-950/20",
    border: "border-cyan-200/60 dark:border-cyan-800/30",
    text: "text-cyan-800 dark:text-cyan-300",
    icon: "bg-cyan-100 dark:bg-cyan-900/40 text-cyan-500",
    badge: "bg-cyan-100 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300",
  },
  slate: {
    bg: "bg-slate-50/80 dark:bg-slate-800/20",
    border: "border-slate-200/60 dark:border-slate-700/30",
    text: "text-slate-800 dark:text-slate-300",
    icon: "bg-slate-100 dark:bg-slate-800/40 text-slate-500",
    badge:
      "bg-slate-100 dark:bg-slate-800/30 text-slate-700 dark:text-slate-300",
  },
  zinc: {
    bg: "bg-zinc-50/80 dark:bg-zinc-800/20",
    border: "border-zinc-200/60 dark:border-zinc-700/30",
    text: "text-zinc-800 dark:text-zinc-300",
    icon: "bg-zinc-100 dark:bg-zinc-800/40 text-zinc-500",
    badge: "bg-zinc-100 dark:bg-zinc-800/30 text-zinc-700 dark:text-zinc-300",
  },
  stone: {
    bg: "bg-stone-50/80 dark:bg-stone-800/20",
    border: "border-stone-200/60 dark:border-stone-700/30",
    text: "text-stone-800 dark:text-stone-300",
    icon: "bg-stone-100 dark:bg-stone-800/40 text-stone-500",
    badge:
      "bg-stone-100 dark:bg-stone-800/30 text-stone-700 dark:text-stone-300",
  },
};

export function toolColorClasses(color: string): ToolColorSet {
  return COLOR_MAP[color] || COLOR_MAP.blue;
}

/** Utility tools that produce internal results — hide from UI */
export const HIDDEN_UTILITY_TOOLS = new Set([
  "get_user_location",
  "get_current_time",
  "calculate",
]);
