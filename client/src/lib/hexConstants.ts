/**
 * Hex Grid Constants
 *
 * Geometry, directions, and visual styling for the brainstorm hex grid.
 */

// --- Hex Geometry ---

export const HEX_SIZE = 72;
export const HEX_WIDTH = Math.sqrt(3) * HEX_SIZE;
export const HEX_HEIGHT = 2 * HEX_SIZE;

// --- Hex Directions (pointy-top hexagon neighbors) ---

export const DIRECTIONS = [
  { q: 1, r: 0 }, // East
  { q: 1, r: -1 }, // Northeast
  { q: 0, r: -1 }, // Northwest
  { q: -1, r: 0 }, // West
  { q: -1, r: 1 }, // Southwest
  { q: 0, r: 1 }, // Southeast
] as const;

// --- Node Type Styles ---

export const NODE_TYPE_COLORS: Record<
  string,
  { bg: string; border: string; text: string; icon: string }
> = {
  root: {
    bg: "bg-amber-500/15 dark:bg-amber-500/15",
    border: "border-amber-500/40",
    text: "text-amber-700 dark:text-amber-200",
    icon: "text-amber-500 dark:text-amber-400",
  },
  concept: {
    bg: "bg-sky-500/15 dark:bg-sky-500/15",
    border: "border-sky-500/40",
    text: "text-sky-700 dark:text-sky-200",
    icon: "text-sky-500 dark:text-sky-400",
  },
  action: {
    bg: "bg-rose-500/15 dark:bg-rose-500/15",
    border: "border-rose-500/40",
    text: "text-rose-700 dark:text-rose-200",
    icon: "text-rose-500 dark:text-rose-400",
  },
  technical: {
    bg: "bg-cyan-500/15 dark:bg-cyan-500/15",
    border: "border-cyan-500/40",
    text: "text-cyan-700 dark:text-cyan-200",
    icon: "text-cyan-500 dark:text-cyan-400",
  },
  question: {
    bg: "bg-violet-500/15 dark:bg-violet-500/15",
    border: "border-violet-500/40",
    text: "text-violet-700 dark:text-violet-200",
    icon: "text-violet-500 dark:text-violet-400",
  },
  risk: {
    bg: "bg-red-500/15 dark:bg-red-500/15",
    border: "border-red-500/40",
    text: "text-red-700 dark:text-red-200",
    icon: "text-red-500 dark:text-red-400",
  },
};

// --- Cluster Color Palette (for SVG strokes) ---

export const CLUSTER_COLORS = [
  "#eab308", // yellow
  "#22d3ee", // cyan
  "#f472b6", // pink
  "#34d399", // emerald
  "#fb923c", // orange
  "#a78bfa", // violet
];
