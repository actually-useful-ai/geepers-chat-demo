// ============================================================
// Brainstorm — Standalone hex-grid brainstorm page.
// Mounts at /geepers/brainstorm/ as a minimal surface over
// BrainstormCanvas + useBrainstormGeneration. Local state only;
// does not touch ChatContext or conversation persistence.
// ============================================================

import { useState, useCallback } from "react";
import BrainstormCanvas from "@/components/brainstorm/BrainstormCanvas";
import { useBrainstormGeneration } from "@/hooks/useBrainstormGeneration";
import { nodeKey } from "@/lib/hexGrid";
import type { BrainstormNode } from "@/lib/types";

const BASE = import.meta.env.BASE_URL || "/";

const ROOT: BrainstormNode = {
  q: 0,
  r: 0,
  text: "Start here",
  description: "Tap me and pick Expand to grow the map.",
  type: "root",
  depth: 0,
  parentId: null,
  pinned: true,
};

export default function Brainstorm() {
  const [nodes, setNodes] = useState<Record<string, BrainstormNode>>({
    [nodeKey(ROOT.q, ROOT.r)]: ROOT,
  });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [expandingKey, setExpandingKey] = useState<string | null>(null);
  const [regeneratingKey, setRegeneratingKey] = useState<string | null>(null);
  const { expandTile, isExpanding, error, regenerateTile } =
    useBrainstormGeneration();

  const handleTileTap = useCallback(
    async (node: BrainstormNode) => {
      const key = nodeKey(node.q, node.r);
      setSelectedKey(key);
      if (isExpanding) return;
      setExpandingKey(key);
      try {
        const newNodes = await expandTile(node, nodes);
        if (newNodes) setNodes(prev => ({ ...prev, ...newNodes }));
      } finally {
        setExpandingKey(null);
      }
    },
    [expandTile, nodes, isExpanding]
  );

  const handleTogglePin = useCallback((node: BrainstormNode) => {
    const key = nodeKey(node.q, node.r);
    setNodes(prev => ({
      ...prev,
      [key]: { ...prev[key], pinned: !prev[key].pinned },
    }));
  }, []);

  const handleToggleStar = useCallback((node: BrainstormNode) => {
    const key = nodeKey(node.q, node.r);
    setNodes(prev => ({
      ...prev,
      [key]: { ...prev[key], isKeyTheme: !prev[key].isKeyTheme },
    }));
  }, []);

  const handleRegenerate = useCallback(
    async (node: BrainstormNode) => {
      const key = nodeKey(node.q, node.r);
      setRegeneratingKey(key);
      try {
        const updated = await regenerateTile(node, nodes);
        if (updated) {
          setNodes(prev => ({
            ...prev,
            [nodeKey(updated.q, updated.r)]: updated,
          }));
        }
      } finally {
        setRegeneratingKey(null);
      }
    },
    [regenerateTile, nodes]
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-background">
      <header className="px-4 py-2 border-b border-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <a
            href={BASE}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            ← Chat
          </a>
          <h1 className="text-sm font-semibold">Brainstorm</h1>
        </div>
        {error && <span className="text-xs text-red-500">{error}</span>}
      </header>
      <div className="flex-1 relative">
        <BrainstormCanvas
          nodes={nodes}
          selectedKey={selectedKey}
          expandingKey={expandingKey}
          regeneratingKey={regeneratingKey}
          isLoading={isExpanding}
          onTileTap={handleTileTap}
          onTogglePin={handleTogglePin}
          onToggleStar={handleToggleStar}
          onRegenerate={handleRegenerate}
        />
      </div>
    </div>
  );
}
