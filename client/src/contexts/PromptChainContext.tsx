// ============================================================
// PromptChainContext — Pass content between surfaces
// e.g., "Send this tool result to Brainstorm"
// Ported from ux-glm-chat, adapted for geepers targets.
// ============================================================

import { createContext, useContext, useState, type ReactNode } from "react";

type ChainTarget = "brainstorm" | "research" | "tool";

interface ChainPayload {
  content: string;
  prompt?: string;
  target: ChainTarget;
}

interface PromptChainContextValue {
  pending: ChainPayload | null;
  chain: (payload: ChainPayload) => void;
  consume: () => ChainPayload | null;
}

const PromptChainContext = createContext<PromptChainContextValue | null>(null);

export function PromptChainProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<ChainPayload | null>(null);

  const chain = (payload: ChainPayload) => setPending(payload);

  const consume = () => {
    const current = pending;
    setPending(null);
    return current;
  };

  return (
    <PromptChainContext.Provider value={{ pending, chain, consume }}>
      {children}
    </PromptChainContext.Provider>
  );
}

export function usePromptChain() {
  const ctx = useContext(PromptChainContext);
  if (!ctx)
    throw new Error("usePromptChain must be used within PromptChainProvider");
  return ctx;
}

export type { ChainPayload, ChainTarget };
