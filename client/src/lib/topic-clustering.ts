// ============================================================
// Topic Clustering — Groups reference items by detected topic
// Strategy: tool-name prefix > keyword overlap > temporal proximity
// ============================================================

import type { ReferenceItem } from "@/components/ReferencePanel";
import { getToolMeta } from "@/lib/tool-meta";

// --- Types ---

export interface ClusterOverride {
  mergedInto?: string;
  label?: string;
  connectedTo?: string[];
  collapsed?: boolean;
}

export interface TopicCluster {
  id: string;
  label: string;
  items: ReferenceItem[];
  isPinned: boolean;
  isCollapsed: boolean;
  color: string;
  connectedClusterIds: string[];
}

// --- Helpers ---

const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "could",
  "should",
  "may",
  "might",
  "shall",
  "can",
  "to",
  "of",
  "in",
  "for",
  "on",
  "with",
  "at",
  "by",
  "from",
  "as",
  "into",
  "through",
  "during",
  "before",
  "after",
  "above",
  "below",
  "between",
  "and",
  "but",
  "or",
  "not",
  "no",
  "this",
  "that",
  "it",
  "its",
  "i",
  "me",
  "my",
  "we",
  "our",
  "you",
  "your",
  "he",
  "she",
  "they",
  "them",
  "their",
  "what",
  "which",
  "who",
  "when",
  "where",
  "how",
  "all",
  "each",
  "every",
  "both",
  "few",
  "more",
  "most",
  "other",
  "some",
  "such",
  "than",
  "too",
  "very",
  "just",
  "about",
  "up",
  "out",
  "so",
  "if",
  "then",
  "also",
  "here",
  "there",
  "data",
  "result",
  "results",
  "error",
  "null",
  "true",
  "false",
  "undefined",
]);

function extractKeywords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOP_WORDS.has(w));
  return new Set(words);
}

function keywordOverlap(a: Set<string>, b: Set<string>): number {
  let count = 0;
  Array.from(a).forEach(word => {
    if (b.has(word)) count++;
  });
  // Jaccard-like: overlap / min(size_a, size_b)
  const minSize = Math.min(a.size, b.size);
  return minSize > 0 ? count / minSize : 0;
}

/** Get a category prefix from tool name (e.g., "weather_get_current" -> "weather") */
function toolCategory(toolName: string): string {
  if (!toolName) return "general";
  const parts = toolName.split("_");
  return parts[0] || "general";
}

// --- Main clustering function ---

const TEMPORAL_WINDOW_MS = 30_000; // 30 seconds
const KEYWORD_OVERLAP_THRESHOLD = 0.25;

export function clusterItems(
  items: ReferenceItem[],
  overrides: Record<string, ClusterOverride> = {},
  pinnedIds?: Set<string>
): TopicCluster[] {
  if (items.length === 0) return [];

  // Step 1: Assign each item to a preliminary cluster
  // Strategy: tool category first, then merge by keyword overlap + temporal proximity
  const assignments: Map<string, string> = new Map(); // item.id -> cluster.id
  const clusterItemsMap: Map<string, ReferenceItem[]> = new Map();
  const itemKeywords: Map<string, Set<string>> = new Map();

  // Pre-compute keywords for each item
  for (const item of items) {
    const kw = extractKeywords(`${item.title} ${item.content.slice(0, 500)}`);
    itemKeywords.set(item.id, kw);
  }

  // Phase 1: Group by tool category
  for (const item of items) {
    const category = item.metadata?.toolName
      ? toolCategory(item.metadata.toolName)
      : item.type === "thinking"
        ? "thinking"
        : "general";

    // Check if this item should be merged into an existing cluster
    let assignedCluster: string | null = null;

    for (const entry of Array.from(clusterItemsMap.entries())) {
      const [clusterId, clusterItems] = entry;
      // Check temporal proximity with the last item in the cluster
      const lastItem = clusterItems[clusterItems.length - 1];
      const timeDiff = Math.abs(item.timestamp - lastItem.timestamp);

      if (timeDiff < TEMPORAL_WINDOW_MS) {
        // Same time window — check keyword overlap
        const itemKw = itemKeywords.get(item.id)!;
        const lastKw = itemKeywords.get(lastItem.id)!;
        const overlap = keywordOverlap(itemKw, lastKw);

        if (overlap >= KEYWORD_OVERLAP_THRESHOLD) {
          assignedCluster = clusterId;
          break;
        }
      }

      // Same tool category — merge if cluster is the same category
      const firstItem = clusterItems[0];
      const clusterCategory = firstItem.metadata?.toolName
        ? toolCategory(firstItem.metadata.toolName)
        : firstItem.type;
      if (
        category === clusterCategory &&
        category !== "general" &&
        category !== "thinking"
      ) {
        assignedCluster = clusterId;
        break;
      }
    }

    if (assignedCluster) {
      clusterItemsMap.get(assignedCluster)!.push(item);
      assignments.set(item.id, assignedCluster);
    } else {
      // New cluster — use first item's ID as cluster ID (stable)
      const clusterId = item.id;
      clusterItemsMap.set(clusterId, [item]);
      assignments.set(item.id, clusterId);
    }
  }

  // Phase 2: Merge small clusters with high keyword overlap
  const clusterIds = Array.from(clusterItemsMap.keys());
  const mergedAway = new Set<string>();

  for (let i = 0; i < clusterIds.length; i++) {
    if (mergedAway.has(clusterIds[i])) continue;
    const aItems = clusterItemsMap.get(clusterIds[i])!;
    const aKw = new Set<string>();
    aItems.forEach(item => {
      Array.from(itemKeywords.get(item.id)!).forEach(kw => {
        aKw.add(kw);
      });
    });

    for (let j = i + 1; j < clusterIds.length; j++) {
      if (mergedAway.has(clusterIds[j])) continue;
      const bItems = clusterItemsMap.get(clusterIds[j])!;
      const bKw = new Set<string>();
      bItems.forEach(item => {
        Array.from(itemKeywords.get(item.id)!).forEach(kw => {
          bKw.add(kw);
        });
      });

      if (keywordOverlap(aKw, bKw) >= KEYWORD_OVERLAP_THRESHOLD) {
        // Merge b into a
        aItems.push(...bItems);
        mergedAway.add(clusterIds[j]);
      }
    }
  }

  // Phase 3: Apply overrides (user merges, renames, connections)
  for (const entry of Object.entries(overrides)) {
    const [clusterId, override] = entry;
    if (override.mergedInto && clusterItemsMap.has(clusterId)) {
      const targetItems = clusterItemsMap.get(override.mergedInto);
      if (targetItems) {
        targetItems.push(...clusterItemsMap.get(clusterId)!);
        mergedAway.add(clusterId);
      }
    }
  }

  // Phase 4: Build TopicCluster objects
  const clusters: TopicCluster[] = [];

  for (const entry2 of Array.from(clusterItemsMap.entries())) {
    const [clusterId, clstItems] = entry2;
    if (mergedAway.has(clusterId)) continue;
    if (clstItems.length === 0) continue;

    // Generate label from dominant tool or first item
    const override = overrides[clusterId];
    let label = override?.label || "";
    if (!label) {
      // Use the most common tool category
      const categories: Record<string, number> = {};
      clstItems.forEach((item: ReferenceItem) => {
        const cat = item.metadata?.toolName
          ? getToolMeta(item.metadata.toolName).label
          : item.type === "thinking"
            ? "Thinking"
            : "General";
        categories[cat] = (categories[cat] || 0) + 1;
      });
      label = Object.entries(categories).sort((a, b) => b[1] - a[1])[0][0];
    }

    // Get color from first tool item
    const firstToolItem = clstItems.find(
      (i: ReferenceItem) => i.metadata?.toolName
    );
    const color = firstToolItem
      ? getToolMeta(firstToolItem.metadata!.toolName!).color
      : "slate";

    const isPinned = pinnedIds
      ? clstItems.some((item: ReferenceItem) => pinnedIds.has(item.id))
      : false;

    clusters.push({
      id: clusterId,
      label,
      items: clstItems,
      isPinned,
      isCollapsed: override?.collapsed ?? false,
      color,
      connectedClusterIds: override?.connectedTo ?? [],
    });
  }

  return clusters;
}
