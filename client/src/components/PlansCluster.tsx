// ============================================================
// PlansCluster — Persistent plans section in the magic panel
// Shows plan items with add/edit/pin/complete/delete
// ============================================================

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Pin, Trash2, Check } from "lucide-react";
import type { PlanItem } from "@/lib/types";

interface PlansClusterProps {
  plans: PlanItem[];
  onAdd: (text: string) => void;
  onUpdate: (planId: string, updates: Partial<PlanItem>) => void;
  onDelete: (planId: string) => void;
  onTogglePin: (planId: string) => void;
}

export default function PlansCluster({
  plans,
  onAdd,
  onUpdate,
  onDelete,
  onTogglePin,
}: PlansClusterProps) {
  const [newText, setNewText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleAdd = () => {
    const trimmed = newText.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setNewText("");
  };

  return (
    <div className="border-t border-border/50 mt-2">
      <div className="px-3 py-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Plans
        </span>
        <span className="text-[10px] text-muted-foreground">
          {plans.filter(p => !p.completed).length} remaining
        </span>
      </div>

      <AnimatePresence initial={false}>
        {plans.map(plan => (
          <motion.div
            key={plan.id}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex items-start gap-2 px-3 py-1.5 group hover:bg-accent/30 transition-colors">
              {/* Completion checkbox */}
              <button
                onClick={() =>
                  onUpdate(plan.id, { completed: !plan.completed })
                }
                aria-label={
                  plan.completed ? "Mark incomplete" : "Mark complete"
                }
                className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                  plan.completed
                    ? "bg-primary/20 border-primary/40 text-primary"
                    : "border-border hover:border-primary/40"
                }`}
              >
                {plan.completed && <Check className="w-4 h-4" />}
              </button>

              {/* Text */}
              {editingId === plan.id ? (
                <input
                  autoFocus
                  defaultValue={plan.text}
                  onBlur={e => {
                    const val = e.target.value.trim();
                    if (val && val !== plan.text) {
                      onUpdate(plan.id, { text: val });
                    }
                    setEditingId(null);
                  }}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      (e.target as HTMLInputElement).blur();
                    }
                    if (e.key === "Escape") {
                      setEditingId(null);
                    }
                  }}
                  className="flex-1 min-w-0 text-[11px] text-foreground bg-transparent border-b border-primary/30 outline-none py-0.5"
                />
              ) : (
                <button
                  onClick={() => setEditingId(plan.id)}
                  aria-label={`Edit plan: ${plan.text}`}
                  className={`flex-1 min-w-0 min-h-10 text-left text-[11px] ${
                    plan.completed
                      ? "text-muted-foreground line-through"
                      : "text-foreground"
                  }`}
                >
                  {plan.text}
                </button>
              )}

              {/* Actions */}
              <div className="flex items-center gap-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity shrink-0">
                <button
                  onClick={() => onTogglePin(plan.id)}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                    plan.pinned
                      ? "text-primary bg-primary/10"
                      : "text-muted-foreground hover:text-primary"
                  }`}
                  title={plan.pinned ? "Unpin from context" : "Pin to context"}
                  aria-label={
                    plan.pinned
                      ? "Unpin plan from context"
                      : "Pin plan to context"
                  }
                >
                  <Pin className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onDelete(plan.id)}
                  className="w-10 h-10 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors"
                  title="Delete plan"
                  aria-label="Delete plan"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Add plan input */}
      <div className="flex items-center gap-1.5 px-3 py-2">
        <input
          value={newText}
          onChange={e => setNewText(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter") handleAdd();
          }}
          placeholder="Add a plan..."
          aria-label="New plan"
          className="flex-1 min-w-0 text-[11px] text-foreground bg-transparent border-b border-border/50 outline-none py-1 placeholder:text-muted-foreground/50 focus:border-primary/50 transition-colors"
        />
        <button
          onClick={handleAdd}
          aria-label="Add plan"
          disabled={!newText.trim()}
          className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center disabled:opacity-30 hover:bg-primary/20 transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
