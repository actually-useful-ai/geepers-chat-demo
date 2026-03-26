// ============================================================
// ReferencePanel — Right-side column for accumulated visual artifacts
// Displays thinking blocks, tool results, images, and links
// from the active conversation in a scrollable card stack.
// Design: Warm Companion — matches existing theme
// ============================================================

import { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Brain,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  MapPin,
  Loader2,
  Cloud,
  Newspaper,
  TrendingUp,
  Github,
  Rocket,
  GraduationCap,
  Youtube,
  BookOpen,
  Archive,
  BarChart3,
  Globe,
  Wrench,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

// ---- Reference Item Types ----

export interface ReferenceItem {
  id: string;
  type: 'thinking' | 'tool_call' | 'tool_result' | 'image' | 'map' | 'link';
  title: string;
  content: string;
  timestamp: number;
  metadata?: {
    toolName?: string;
    status?: 'running' | 'success' | 'error';
    imageUrl?: string;
    url?: string;
  };
}

// ---- Tool icon/color mapping (mirrors TOOL_META from ChatMessage) ----

interface ToolVisual {
  icon: typeof Cloud;
  color: string;
}

const TOOL_VISUALS: Record<string, ToolVisual> = {
  weather_get_current: { icon: Cloud, color: 'sky' },
  weather_get_forecast: { icon: Cloud, color: 'sky' },
  weather_get_alerts: { icon: Cloud, color: 'orange' },
  news_top_headlines: { icon: Newspaper, color: 'rose' },
  news_search: { icon: Newspaper, color: 'rose' },
  news_sources: { icon: Newspaper, color: 'rose' },
  finance_daily_time_series: { icon: TrendingUp, color: 'emerald' },
  finance_fx_rate: { icon: TrendingUp, color: 'emerald' },
  finance_crypto_quote: { icon: TrendingUp, color: 'emerald' },
  github_search_repositories: { icon: Github, color: 'slate' },
  github_search_code: { icon: Github, color: 'slate' },
  github_get_repository: { icon: Github, color: 'slate' },
  github_search_issues: { icon: Github, color: 'slate' },
  nasa_get_apod: { icon: Rocket, color: 'indigo' },
  nasa_get_mars_photos: { icon: Rocket, color: 'indigo' },
  nasa_get_earth_imagery: { icon: Rocket, color: 'indigo' },
  nasa_get_neo_feed: { icon: Rocket, color: 'indigo' },
  wikipedia_search: { icon: Globe, color: 'zinc' },
  wikipedia_get_summary: { icon: Globe, color: 'zinc' },
  wikipedia_get_full_content: { icon: Globe, color: 'zinc' },
  youtube_search_videos: { icon: Youtube, color: 'red' },
  youtube_channel_statistics: { icon: Youtube, color: 'red' },
  youtube_playlist_items: { icon: Youtube, color: 'red' },
  arxiv_search: { icon: GraduationCap, color: 'amber' },
  arxiv_get_paper: { icon: GraduationCap, color: 'amber' },
  semantic_scholar_search: { icon: GraduationCap, color: 'teal' },
  semantic_scholar_get_paper: { icon: GraduationCap, color: 'teal' },
  semantic_scholar_search_author: { icon: GraduationCap, color: 'teal' },
  openlibrary_search_books: { icon: BookOpen, color: 'orange' },
  openlibrary_get_book: { icon: BookOpen, color: 'orange' },
  openlibrary_get_author: { icon: BookOpen, color: 'orange' },
  census_fetch_population: { icon: BarChart3, color: 'cyan' },
  census_fetch_acs: { icon: BarChart3, color: 'cyan' },
  archive_get_latest_snapshot: { icon: Archive, color: 'stone' },
  archive_list_snapshots: { icon: Archive, color: 'stone' },
  archive_url: { icon: Archive, color: 'stone' },
  get_current_time: { icon: Cloud, color: 'blue' },
  calculate: { icon: BarChart3, color: 'blue' },
};

function getToolVisual(name: string): ToolVisual {
  return TOOL_VISUALS[name] || { icon: Wrench, color: 'blue' };
}

// ---- Color classes (subset matching ChatMessage's toolColorClasses) ----

function refColorClasses(color: string) {
  const map: Record<string, { bg: string; border: string; text: string; icon: string }> = {
    sky: { bg: 'bg-sky-50/80 dark:bg-sky-950/20', border: 'border-sky-200/60 dark:border-sky-800/30', text: 'text-sky-800 dark:text-sky-300', icon: 'bg-sky-100 dark:bg-sky-900/40 text-sky-500' },
    blue: { bg: 'bg-blue-50/80 dark:bg-blue-950/20', border: 'border-blue-200/60 dark:border-blue-800/30', text: 'text-blue-800 dark:text-blue-300', icon: 'bg-blue-100 dark:bg-blue-900/40 text-blue-500' },
    violet: { bg: 'bg-violet-50/80 dark:bg-violet-950/20', border: 'border-violet-200/60 dark:border-violet-800/30', text: 'text-violet-800 dark:text-violet-300', icon: 'bg-violet-100 dark:bg-violet-900/40 text-violet-500' },
    green: { bg: 'bg-green-50/80 dark:bg-green-950/20', border: 'border-green-200/60 dark:border-green-800/30', text: 'text-green-800 dark:text-green-300', icon: 'bg-green-100 dark:bg-green-900/40 text-green-500' },
    emerald: { bg: 'bg-emerald-50/80 dark:bg-emerald-950/20', border: 'border-emerald-200/60 dark:border-emerald-800/30', text: 'text-emerald-800 dark:text-emerald-300', icon: 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-500' },
    rose: { bg: 'bg-rose-50/80 dark:bg-rose-950/20', border: 'border-rose-200/60 dark:border-rose-800/30', text: 'text-rose-800 dark:text-rose-300', icon: 'bg-rose-100 dark:bg-rose-900/40 text-rose-500' },
    amber: { bg: 'bg-amber-50/80 dark:bg-amber-950/20', border: 'border-amber-200/60 dark:border-amber-800/30', text: 'text-amber-800 dark:text-amber-300', icon: 'bg-amber-100 dark:bg-amber-900/40 text-amber-500' },
    orange: { bg: 'bg-orange-50/80 dark:bg-orange-950/20', border: 'border-orange-200/60 dark:border-orange-800/30', text: 'text-orange-800 dark:text-orange-300', icon: 'bg-orange-100 dark:bg-orange-900/40 text-orange-500' },
    red: { bg: 'bg-red-50/80 dark:bg-red-950/20', border: 'border-red-200/60 dark:border-red-800/30', text: 'text-red-800 dark:text-red-300', icon: 'bg-red-100 dark:bg-red-900/40 text-red-500' },
    indigo: { bg: 'bg-indigo-50/80 dark:bg-indigo-950/20', border: 'border-indigo-200/60 dark:border-indigo-800/30', text: 'text-indigo-800 dark:text-indigo-300', icon: 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-500' },
    teal: { bg: 'bg-teal-50/80 dark:bg-teal-950/20', border: 'border-teal-200/60 dark:border-teal-800/30', text: 'text-teal-800 dark:text-teal-300', icon: 'bg-teal-100 dark:bg-teal-900/40 text-teal-500' },
    cyan: { bg: 'bg-cyan-50/80 dark:bg-cyan-950/20', border: 'border-cyan-200/60 dark:border-cyan-800/30', text: 'text-cyan-800 dark:text-cyan-300', icon: 'bg-cyan-100 dark:bg-cyan-900/40 text-cyan-500' },
    slate: { bg: 'bg-slate-50/80 dark:bg-slate-800/20', border: 'border-slate-200/60 dark:border-slate-700/30', text: 'text-slate-800 dark:text-slate-300', icon: 'bg-slate-100 dark:bg-slate-800/40 text-slate-500' },
    zinc: { bg: 'bg-zinc-50/80 dark:bg-zinc-800/20', border: 'border-zinc-200/60 dark:border-zinc-700/30', text: 'text-zinc-800 dark:text-zinc-300', icon: 'bg-zinc-100 dark:bg-zinc-800/40 text-zinc-500' },
    stone: { bg: 'bg-stone-50/80 dark:bg-stone-800/20', border: 'border-stone-200/60 dark:border-stone-700/30', text: 'text-stone-800 dark:text-stone-300', icon: 'bg-stone-100 dark:bg-stone-800/40 text-stone-500' },
  };
  return map[color] || map.blue;
}

// ---- Try to extract an image URL from tool result JSON ----

function extractImageFromResult(content: string): string | null {
  if (!content) return null;
  try {
    const data = JSON.parse(content);
    // NASA APOD
    if (data.hdurl) return data.hdurl;
    if (data.url && /\.(jpg|jpeg|png|gif|webp)$/i.test(data.url)) return data.url;
    // Mars photos
    if (data.photos?.[0]?.img_src) return data.photos[0].img_src;
    // News article thumbnail
    if (data.articles?.[0]?.urlToImage) return data.articles[0].urlToImage;
    return null;
  } catch {
    return null;
  }
}

// ---- Try to extract a summary from tool result JSON ----

function extractSummary(toolName: string, content: string): string {
  if (!content) return '';
  try {
    const data = JSON.parse(content);

    // Weather
    if (toolName.includes('weather')) {
      const current = (data.current ?? data) as Record<string, unknown>;
      const temp = current.temperature ?? current.temp ?? data.temperature;
      const desc = current.short_forecast ?? current.description ?? data.description;
      const locData = data.location;
      const loc = typeof locData === 'object' && locData
        ? [(locData as Record<string, unknown>).city, (locData as Record<string, unknown>).state].filter(Boolean).join(', ')
        : typeof locData === 'string' ? locData : (data.name as string) || '';
      return [loc, temp != null ? `${temp} deg` : '', desc].filter(Boolean).join(' - ');
    }

    // NASA APOD
    if (data.title && data.explanation) {
      return data.explanation.slice(0, 150) + (data.explanation.length > 150 ? '...' : '');
    }

    // Search results
    if (data.results && Array.isArray(data.results)) {
      const count = data.total_count ?? data.results.length;
      const first = data.results[0];
      const snippet = first?.title || first?.name || '';
      return `${count} result${count !== 1 ? 's' : ''}${snippet ? ` - "${snippet}"` : ''}`;
    }

    // News
    if (data.articles && Array.isArray(data.articles)) {
      return `${data.articles.length} article${data.articles.length !== 1 ? 's' : ''}`;
    }

    // Stock
    if (data.symbol && (data.price != null || data.current_price != null)) {
      const price = data.price ?? data.current_price;
      return `${data.symbol}: $${price}`;
    }

    // Generic
    if (typeof data === 'object' && data !== null) {
      for (const key of ['title', 'name', 'summary', 'message', 'description']) {
        if (data[key] && typeof data[key] === 'string') {
          return data[key].slice(0, 150);
        }
      }
    }

    return (content || '').slice(0, 100) + ((content || '').length > 100 ? '...' : '');
  } catch {
    return (content || '').slice(0, 100) + ((content || '').length > 100 ? '...' : '');
  }
}

// ---- Individual Card Components ----

function ThinkingCard({ item }: { item: ReferenceItem }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-purple-200/60 dark:border-purple-800/30 bg-purple-50/60 dark:bg-purple-950/20 overflow-hidden"
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-purple-100/40 dark:hover:bg-purple-900/20 transition-colors"
      >
        <div className="w-6 h-6 rounded-lg bg-purple-100 dark:bg-purple-900/40 flex items-center justify-center shrink-0">
          <Brain className="w-3.5 h-3.5 text-purple-500" />
        </div>
        <span className="text-xs font-semibold text-purple-800 dark:text-purple-300 flex-1">
          Thinking...
        </span>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-purple-400" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-purple-400" />
        )}
      </button>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3">
              <p className="text-[11px] text-purple-700/70 dark:text-purple-300/70 italic leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto chat-scroll">
                {item.content}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function ToolCallCard({ item }: { item: ReferenceItem }) {
  const toolName = item.metadata?.toolName || '';
  const { icon: Icon, color } = getToolVisual(toolName);
  const colors = refColorClasses(color);
  const isRunning = item.metadata?.status === 'running';

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`rounded-xl border ${colors.border} ${colors.bg} overflow-hidden`}
    >
      <div className="flex items-center gap-2 px-3 py-2.5">
        <div className={`w-6 h-6 rounded-lg ${colors.icon} flex items-center justify-center shrink-0`}>
          {isRunning ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Icon className="w-3.5 h-3.5" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className={`text-xs font-semibold ${colors.text} truncate`}>{item.title}</p>
        </div>
        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${
          isRunning
            ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
            : 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
        }`}>
          {isRunning ? 'Running...' : 'Complete'}
        </span>
      </div>
      {item.content && !isRunning && (
        <div className="px-3 pb-2.5">
          <p className={`text-[11px] ${colors.text} opacity-70 line-clamp-2`}>
            {item.content}
          </p>
        </div>
      )}
    </motion.div>
  );
}

// ---- Smart result renderers by data shape ----

function NasaApodRenderer({ data }: { data: Record<string, unknown> }) {
  const imageUrl = (data.hdurl || data.url) as string;
  const isVideo = data.media_type === 'video';

  return (
    <>
      {isVideo ? (
        <div className="aspect-video">
          <iframe src={imageUrl} className="w-full h-full border-0" allowFullScreen title={data.title as string} />
        </div>
      ) : imageUrl ? (
        <a href={imageUrl} target="_blank" rel="noopener noreferrer" className="block">
          <img src={imageUrl} alt={data.title as string} className="w-full object-cover" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        </a>
      ) : null}
      <div className="px-3 py-2.5">
        <p className="text-xs font-semibold text-foreground">{data.title as string}</p>
        {data.date && <p className="text-[10px] text-muted-foreground mt-0.5">{data.date as string}</p>}
        {data.explanation && (
          <p className="text-[11px] text-foreground/70 mt-1.5 line-clamp-4 leading-relaxed">{(data.explanation as string).slice(0, 300)}</p>
        )}
      </div>
    </>
  );
}

function NewsRenderer({ data }: { data: Record<string, unknown> }) {
  const articles = (data.articles || data.results || []) as Array<Record<string, unknown>>;

  return (
    <div className="divide-y divide-border/40">
      {articles.slice(0, 10).map((article, i) => {
        const imgUrl = article.urlToImage as string;
        const title = (article.title || article.name || '') as string;
        const source = (article.source as Record<string, unknown>)?.name as string || '';
        const url = (article.url || article.link) as string;

        return (
          <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="flex gap-2.5 px-3 py-2 hover:bg-accent/30 transition-colors">
            {imgUrl && (
              <img src={imgUrl} alt="" className="w-16 h-12 rounded-md object-cover shrink-0" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-foreground line-clamp-2 leading-snug">{title}</p>
              {source && <p className="text-[10px] text-muted-foreground mt-0.5">{source}</p>}
            </div>
          </a>
        );
      })}
    </div>
  );
}

function WeatherRenderer({ data }: { data: Record<string, unknown> }) {
  // Weather data may be nested under 'current' key
  const current = (data.current ?? data) as Record<string, unknown>;
  const locData = data.location as Record<string, unknown> | string | undefined;
  const locStr = typeof locData === 'object' && locData
    ? [locData.city, locData.state].filter(Boolean).join(', ')
    : typeof locData === 'string' ? locData : (data.name as string) || '';

  const temp = current.temperature ?? current.temp ?? data.temperature ?? data.temp;
  const desc = (current.short_forecast ?? current.detailed_forecast ?? current.description ?? current.conditions ?? data.description ?? data.weather) as string;
  const humidity = current.humidity ?? data.humidity;
  const wind = current.wind_speed ?? current.windSpeed ?? data.wind_speed;

  return (
    <div className="px-3 py-3">
      {locStr && <p className="text-xs font-semibold text-foreground">{locStr}</p>}
      <div className="flex items-baseline gap-2 mt-1">
        {temp != null && <span className="text-2xl font-bold text-foreground">{String(temp)}&deg;</span>}
        {desc && <span className="text-xs text-muted-foreground">{String(desc)}</span>}
      </div>
      <div className="flex gap-4 mt-2">
        {humidity != null && <span className="text-[10px] text-muted-foreground">Humidity: {String(humidity)}%</span>}
        {wind != null && <span className="text-[10px] text-muted-foreground">Wind: {String(wind)}</span>}
      </div>
    </div>
  );
}

function ForecastRenderer({ data }: { data: Record<string, unknown> }) {
  // Check for forecast periods in the data
  const forecast = data.forecast ?? data.periods;
  if (!Array.isArray(forecast) || forecast.length === 0) return null;

  return (
    <div className="divide-y divide-border/30">
      {(forecast as Array<Record<string, unknown>>).slice(0, 7).map((period, i) => (
        <div key={i} className="flex items-center gap-2 px-3 py-2">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-medium text-foreground">{String(period.name || `Period ${i + 1}`)}</p>
            <p className="text-[10px] text-muted-foreground">{String(period.short_forecast || period.detailed_forecast || '').slice(0, 80)}</p>
          </div>
          {period.temperature != null && (
            <span className="text-xs font-bold text-foreground shrink-0">{String(period.temperature)}&deg;</span>
          )}
        </div>
      ))}
    </div>
  );
}

function SearchResultsRenderer({ data }: { data: Record<string, unknown> }) {
  const results = (data.results || data.search || []) as Array<Record<string, unknown>>;
  const total = (data.total_count ?? data.count ?? results.length) as number;

  return (
    <div>
      <div className="px-3 py-2 border-b border-border/30">
        <p className="text-[10px] text-muted-foreground">{total} result{total !== 1 ? 's' : ''}</p>
      </div>
      <div className="divide-y divide-border/30">
        {results.slice(0, 5).map((r, i) => {
          const title = (r.title || r.name || r.query || 'Result') as string;
          const desc = (r.description || r.snippet || r.abstract || '') as string;
          const url = (r.url || r.link || r.html_url) as string;

          return (
            <div key={i} className="px-3 py-2">
              {url ? (
                <a href={url} target="_blank" rel="noopener noreferrer" className="text-[11px] font-medium text-primary hover:underline line-clamp-1">{title}</a>
              ) : (
                <p className="text-[11px] font-medium text-foreground line-clamp-1">{title}</p>
              )}
              {desc && <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">{desc}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StockRenderer({ data }: { data: Record<string, unknown> }) {
  const price = (data.price ?? data.current_price) as number;
  const change = data.change ?? data.change_percent;
  const isUp = change != null && Number(change) > 0;

  return (
    <div className="px-3 py-3">
      <p className="text-xs font-semibold text-foreground">{data.symbol as string}</p>
      <div className="flex items-baseline gap-2 mt-1">
        <span className="text-2xl font-bold text-foreground">${price}</span>
        {change != null && (
          <span className={`text-xs font-medium ${isUp ? 'text-green-600' : 'text-red-600'}`}>
            {isUp ? '+' : ''}{String(change)}%
          </span>
        )}
      </div>
    </div>
  );
}

function GenericDataRenderer({ content, colors }: { content: string; colors: ReturnType<typeof refColorClasses> }) {
  const [expanded, setExpanded] = useState(false);
  const safeContent = content || '';
  const summary = safeContent.slice(0, 150) + (safeContent.length > 150 ? '...' : '');

  return (
    <div className="px-3 py-2">
      <p className={`text-[11px] ${colors.text} opacity-70 line-clamp-3`}>{summary}</p>
      <button
        onClick={() => setExpanded(!expanded)}
        className={`flex items-center gap-1 mt-1 text-[10px] ${colors.text} opacity-40 hover:opacity-70 transition-opacity`}
      >
        {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        {expanded ? 'Hide' : 'Show'} data
      </button>
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <pre className="mt-1.5 bg-white/60 dark:bg-black/20 rounded-lg px-2 py-1.5 whitespace-pre-wrap font-mono text-[10px] text-foreground/60 break-all leading-relaxed max-h-36 overflow-y-auto chat-scroll">
              {content}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Pick the best renderer for a tool result based on data shape */
function detectResultLayout(toolName: string, content: string): { renderer: 'nasa' | 'news' | 'weather' | 'search' | 'stock' | 'generic'; hasForecast: boolean; data: Record<string, unknown> | null } {
  if (!content) return { renderer: 'generic', hasForecast: false, data: null };
  try {
    const data = JSON.parse(content) as Record<string, unknown>;
    const hasForecast = Array.isArray(data.forecast) || Array.isArray(data.periods);

    // NASA APOD — has title + explanation + media_type
    if (data.title && data.explanation && (data.url || data.hdurl)) return { renderer: 'nasa', hasForecast: false, data };

    // News — has articles array
    if (data.articles && Array.isArray(data.articles)) return { renderer: 'news', hasForecast: false, data };

    // Weather — has temperature/conditions or current/location structure
    if (toolName.includes('weather') || data.current || (data.temperature != null) || (data.temp != null && data.description)) return { renderer: 'weather', hasForecast, data };

    // Stock — has symbol + price
    if (data.symbol && (data.price != null || data.current_price != null)) return { renderer: 'stock', hasForecast: false, data };

    // Search results — has results array
    if (data.results && Array.isArray(data.results)) return { renderer: 'search', hasForecast: false, data };

    return { renderer: 'generic', hasForecast: false, data };
  } catch {
    return { renderer: 'generic', hasForecast: false, data: null };
  }
}

function ToolResultCard({ item }: { item: ReferenceItem }) {
  const toolName = item.metadata?.toolName || '';
  const { icon: Icon, color } = getToolVisual(toolName);
  const colors = refColorClasses(color);
  const isError = item.metadata?.status === 'error';
  const { renderer, hasForecast, data } = useMemo(() => detectResultLayout(toolName, item.content), [toolName, item.content]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`rounded-xl border ${colors.border} ${colors.bg} overflow-hidden`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2">
        <div className={`w-5 h-5 rounded-md ${colors.icon} flex items-center justify-center shrink-0`}>
          <Icon className="w-3 h-3" />
        </div>
        <p className={`text-[11px] font-semibold ${colors.text} truncate flex-1`}>{item.title}</p>
        {isError ? (
          <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
        ) : (
          <CheckCircle2 className="w-3 h-3 text-green-500/60 shrink-0" />
        )}
      </div>

      {/* Smart renderer */}
      {!isError && data && renderer === 'nasa' && <NasaApodRenderer data={data} />}
      {!isError && data && renderer === 'news' && <NewsRenderer data={data} />}
      {!isError && data && renderer === 'weather' && <WeatherRenderer data={data} />}
      {!isError && data && renderer === 'weather' && hasForecast && <ForecastRenderer data={data} />}
      {!isError && data && renderer === 'stock' && <StockRenderer data={data} />}
      {!isError && data && renderer === 'search' && <SearchResultsRenderer data={data} />}
      {(isError || renderer === 'generic') && <GenericDataRenderer content={item.content} colors={colors} />}

      {/* PDF embed for academic papers */}
      {(() => {
        try {
          const d = JSON.parse(item.content);
          const results = d.results || d.papers || [];
          if (!Array.isArray(results)) return null;
          const pdfs = results
            .filter((r: any) => r.pdf_url || (r.url && r.url.includes('arxiv.org')))
            .map((r: any) => ({
              title: r.title || 'Paper',
              url: r.pdf_url || r.url?.replace('/abs/', '/pdf/') + '.pdf',
            }))
            .slice(0, 3);
          if (pdfs.length === 0) return null;
          return (
            <div className="px-3 py-2 border-t border-border/30">
              <p className="text-[10px] font-semibold text-muted-foreground mb-1">Papers</p>
              {pdfs.map((p: any, i: number) => (
                <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 py-1 text-[11px] text-primary hover:underline">
                  <FileText className="w-3 h-3 shrink-0" />
                  <span className="truncate">{p.title}</span>
                </a>
              ))}
            </div>
          );
        } catch { return null; }
      })()}

      {/* Source links */}
      {(() => {
        try {
          const d = JSON.parse(item.content);
          const urls: Array<{ title: string; url: string }> = [];
          // Collect URLs from various data shapes
          const collect = (obj: any, title?: string) => {
            if (typeof obj !== 'object' || !obj) return;
            for (const [k, v] of Object.entries(obj)) {
              if ((k === 'url' || k === 'link' || k === 'html_url' || k === 'pdf_url') && typeof v === 'string' && v.startsWith('http')) {
                urls.push({ title: title || obj.title || obj.name || new URL(v).hostname, url: v });
              }
            }
          };
          if (Array.isArray(d.results)) d.results.forEach((r: any) => collect(r, r.title));
          else if (Array.isArray(d.articles)) d.articles.forEach((a: any) => collect(a, a.title));
          else collect(d);
          if (urls.length === 0) return null;
          // Deduplicate
          const seen = new Set<string>();
          const unique = urls.filter(u => { if (seen.has(u.url)) return false; seen.add(u.url); return true; });
          return (
            <div className="px-3 py-2 border-t border-border/30">
              <p className="text-[10px] font-semibold text-muted-foreground mb-1">Sources</p>
              {unique.slice(0, 8).map((s, i) => (
                <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 py-0.5 text-[10px] text-primary hover:underline truncate">
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{s.title}</span>
                </a>
              ))}
            </div>
          );
        } catch { return null; }
      })()}
    </motion.div>
  );
}

function ImageCard({ item }: { item: ReferenceItem }) {
  const imageUrl = item.metadata?.imageUrl || item.content;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      <a href={imageUrl} target="_blank" rel="noopener noreferrer" className="block">
        <img
          src={imageUrl}
          alt={item.title}
          className="w-full max-h-48 object-cover"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
      </a>
      <div className="flex items-center gap-2 px-3 py-2">
        <ImageIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <span className="text-xs text-foreground truncate flex-1">{item.title}</span>
        <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
      </div>
    </motion.div>
  );
}

function MapCard({ item }: { item: ReferenceItem }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      <div className="flex items-center gap-2 px-3 py-2.5">
        <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <a
          href={item.metadata?.url || item.content}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-foreground hover:text-primary truncate flex-1"
        >
          {item.title}
        </a>
        <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
      </div>
    </motion.div>
  );
}

function LinkCard({ item }: { item: ReferenceItem }) {
  const url = item.metadata?.url || item.content;
  let domain = '';
  try {
    domain = new URL(url).hostname;
  } catch {
    domain = url;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-accent/30 transition-colors"
      >
        <div className="w-6 h-6 rounded-lg bg-muted flex items-center justify-center shrink-0">
          <Link2 className="w-3.5 h-3.5 text-muted-foreground" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-foreground truncate">{item.title || domain}</p>
          <p className="text-[10px] text-muted-foreground truncate">{domain}</p>
        </div>
        <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
      </a>
    </motion.div>
  );
}

// ---- Render dispatcher ----

function ReferenceCard({ item }: { item: ReferenceItem }) {
  switch (item.type) {
    case 'thinking':
      return <ThinkingCard item={item} />;
    case 'tool_call':
      return <ToolCallCard item={item} />;
    case 'tool_result':
      return <ToolResultCard item={item} />;
    case 'image':
      return <ImageCard item={item} />;
    case 'map':
      return <MapCard item={item} />;
    case 'link':
      return <LinkCard item={item} />;
    default:
      return null;
  }
}

// ---- Main Panel Component ----

interface ReferencePanelProps {
  items: ReferenceItem[];
  onClose?: () => void;
}

export default function ReferencePanel({ items, onClose }: ReferencePanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(items.length);

  // Auto-scroll to latest card when new items arrive
  useEffect(() => {
    if (items.length > prevCountRef.current && scrollRef.current) {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      });
    }
    prevCountRef.current = items.length;
  }, [items.length]);

  return (
    <div className="h-full flex flex-col bg-background border-l border-border">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground">References</h2>
          {items.length > 0 && (
            <span className="text-[10px] font-medium bg-primary/10 text-primary px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
              {items.length}
            </span>
          )}
        </div>
        {onClose && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 rounded-full"
            onClick={onClose}
          >
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>

      {/* Scrollable card list */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto chat-scroll px-3 py-3"
      >
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center mb-3">
              <BookOpen className="w-5 h-5 text-muted-foreground/50" />
            </div>
            <p className="text-xs text-muted-foreground/60 leading-relaxed">
              Tool results and references will appear here
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <AnimatePresence mode="popLayout">
              {items.map(item => (
                <ReferenceCard key={item.id} item={item} />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
