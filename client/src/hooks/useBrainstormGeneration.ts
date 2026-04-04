// ============================================================
// useBrainstormGeneration — LLM tile expansion for hex grid
// Calls /api/brainstorm/expand, places returned branches as neighbors
// ============================================================

import { useState, useCallback, useRef } from "react";
import { hexDistance, nodeKey } from "@/lib/hexGrid";
import { DIRECTIONS } from "@/lib/hexConstants";
import type { BrainstormNode } from "@/lib/types";
import { apiUrl } from "@/lib/api-base";

/**
 * Build weighted board context string for the LLM prompt.
 * Adapted from Hexpand's useAIGeneration.ts lines 80-168.
 */
function buildBoardContext(
  centerNode: BrainstormNode,
  allNodes: Record<string, BrainstormNode>,
  maxItems = 12
): string {
  const centerKey = nodeKey(centerNode.q, centerNode.r);
  const entries: Array<{
    node: BrainstormNode;
    weight: number;
    distance: number;
  }> = [];

  for (const [key, node] of Object.entries(allNodes)) {
    if (key === centerKey) continue;
    let weight = 0;
    if (node.isKeyTheme) weight += 5;
    if (node.pinned) weight += 3;
    if (node.wasInteracted) weight += 2;
    if (node.isClusterRoot) weight += 1;
    if (node.description) weight += 1;

    const distance = hexDistance(
      { q: centerNode.q, r: centerNode.r },
      { q: node.q, r: node.r }
    );
    entries.push({ node, weight, distance });
  }

  // Always include immediate neighbors (distance 1) — these are visible and
  // the expansion should build on them regardless of weight
  const neighbors = entries.filter(e => e.distance <= 1);
  const weighted = entries
    .filter(e => e.distance > 1 && (e.weight > 0 || e.distance <= 4))
    .sort((a, b) => b.weight - a.weight || a.distance - b.distance)
    .slice(0, maxItems - neighbors.length);

  const sorted = [...neighbors, ...weighted];
  if (sorted.length === 0) return "";

  const lines: string[] = [];
  if (neighbors.length > 0) {
    lines.push("Adjacent tiles (build on these):");
    for (const { node } of neighbors) {
      lines.push(`- [${node.type}] ${node.text}${node.description ? `: ${node.description.slice(0, 80)}` : ""}`);
    }
  }
  if (weighted.length > 0) {
    lines.push("Other important themes on the board:");
    for (const { node } of weighted) {
      const tags: string[] = [];
      if (node.isKeyTheme) tags.push("starred");
      if (node.pinned) tags.push("pinned");
      lines.push(`- [${node.type}] ${node.text}${tags.length ? ` (${tags.join(", ")})` : ""}`);
    }
  }
  return lines.join("\n");
}

interface Branch {
  title: string;
  type: string;
  description?: string;
}

export function useBrainstormGeneration() {
  const [isExpanding, setIsExpanding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const expandTile = useCallback(
    async (
      node: BrainstormNode,
      allNodes: Record<string, BrainstormNode>
    ): Promise<Record<string, BrainstormNode> | null> => {
      if (isExpanding) return null;

      setIsExpanding(true);
      setError(null);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const boardContext = buildBoardContext(node, allNodes);
        const parentKey = nodeKey(node.q, node.r);

        const res = await fetch(apiUrl("/api/brainstorm/expand"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            parentText: node.description || node.text,
            parentType: node.type,
            boardContext: boardContext || undefined,
            creativity: 0.5,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(
            (errData as { error?: string }).error ||
              `Server returned ${res.status}`
          );
        }

        const data = (await res.json()) as { branches: Branch[] };
        const newNodes: Record<string, BrainstormNode> = {};

        for (let i = 0; i < Math.min(data.branches.length, 6); i++) {
          const dir = DIRECTIONS[i];
          const q = node.q + dir.q;
          const r = node.r + dir.r;
          const key = nodeKey(q, r);

          // Don't overwrite existing nodes
          if (allNodes[key]) continue;

          const branch = data.branches[i];
          newNodes[key] = {
            q,
            r,
            text: branch.title,
            description: branch.description || "",
            type: (branch.type as BrainstormNode["type"]) || "concept",
            depth: node.depth + 1,
            parentId: parentKey,
            pinned: false,
            clusterId: node.clusterId,
          };
        }

        return newNodes;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return null;
        const msg = err instanceof Error ? err.message : "Expansion failed";
        setError(msg);
        return null;
      } finally {
        setIsExpanding(false);
        abortRef.current = null;
      }
    },
    [isExpanding]
  );

  const cancelExpansion = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { expandTile, isExpanding, error, cancelExpansion };
}
