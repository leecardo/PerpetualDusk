import type { SimBattleWorldV4 } from './battleWorld.js';

type DecisionObserver = (phase: string, slot?: string, cost?: number, floor?: number) => void;

// Keep diagnostic callbacks out of serialized worlds and replay hashes.
export const decisionObserversV48 = new WeakMap<SimBattleWorldV4, DecisionObserver>();
