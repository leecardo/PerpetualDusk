import type { ElementV4, Vec6 } from '../contracts/index.js';
import type { SettledHitV48 } from '../../../render-stage/v48HitProjection.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import { applySecondaryDamageV4, type IndependentEffectsV4 } from './frameAilmentAndDefenseV43.js';

export interface SettlementV48 {
  targetId?: string;
  kind?: 'hero' | 'resident' | 'summon' | 'clone' | 'inheritance' | 'merc' | 'counter';
  ownerId?: string;
  sourceId?: string;
  eventSeq?: number;
  rootId?: string;
  element?: ElementV4;
  crit?: boolean;
  result?: 'damage' | 'burst' | 'dot' | 'heal' | 'payment' | 'absorb';
  subtype?: string;
  triggerId?: string;
  effectId?: string;
}
export type EffectHitV48 = IndependentEffectsV4['hits'][number];
export type EffectsV48 = IndependentEffectsV4;

// Synchronous scopes never enter the world, advance event sequences, or affect settlement.
const frames = new WeakMap<SimBattleWorldV4, { effects: EffectsV48; commitRoot?: string; detail?: SettlementV48 }>();
export function collectFrameEffectsV48(w: SimBattleWorldV4, effects: EffectsV48 | undefined, run: () => void, detail?: SettlementV48): void {
  if (!effects) return run();
  effects.dotTicksV47 ??= [];
  const previous = frames.get(w);
  frames.set(w, { effects, detail });
  try { run(); } finally {
    if (previous) frames.set(w, previous);
    else frames.delete(w);
  }
}

export function markCommitV48(w: SimBattleWorldV4, rootId: string): void {
  const frame = frames.get(w);
  if (frame) frame.commitRoot = rootId;
}

export function recordOffenseV48(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, damage: number, element: ElementV4, detail?: SettlementV48): void {
  const frame = frames.get(w);
  if (!frame || !(damage > 0)) return;
  const { effects, commitRoot } = frame;
  effects.hits.push({ targetId: enemy.id, damage, element, source: commitRoot ? 'instant' : 'secondary',
    sourceId: w.activeAction?.skillId ?? w.build.primaryMasteryId, rootId: commitRoot ?? w.activeAction?.rootId,
    ...frame.detail, ...detail });
}

export function settleOffenseV48(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, mitigated: number, element: ElementV4, detail?: SettlementV48): void {
  const before = enemy.life;
  enemy.life = Math.max(0, before - mitigated);
  recordOffenseV48(w, enemy, before - enemy.life, element, detail);
}

export function applyOffenseDamageV48(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, raw: number, element: ElementV4, pen?: Vec6, detail?: SettlementV48): number {
  const lost = applySecondaryDamageV4(w, enemy, raw, element, pen);
  recordOffenseV48(w, enemy, lost, element, detail);
  return lost;
}

export function recordVitalV48(effects: EffectsV48 | undefined, delta: number, sourceId: string, detail?: SettlementV48): void {
  if (!effects || !delta) return;
  (effects.vitalsV48 ??= []).push({ targetId: 'hero', source: 'secondary', damage: Math.abs(delta),
    result: delta > 0 ? 'heal' : 'payment', sourceId, ...detail });
}

export function recordAbsorptionV48(effects: EffectsV48 | undefined, before: number, after: number, sourceId: string): void {
  recordVitalV48(effects, Math.max(0, before - after), sourceId, { result: 'absorb' });
}
export function setHeroLifeV48(w: SimBattleWorldV4, life: number, sourceId: string, detail?: SettlementV48): void {
  const frame = frames.get(w);
  if (frame) recordVitalV48(frame.effects, life - w.hero.life, sourceId,
    { rootId: frame.commitRoot ?? w.activeAction?.rootId, ...frame.detail, ...detail });
  w.hero.life = life;
}

const projectionCursors = new WeakMap<EffectsV48, { hits: number; dots: number; vitals: number }>();
const identities = new WeakMap<SimBattleWorldV4, { battle: string; enemies: SimEnemyEntityV4[]; wave: number }>();
let nextBattle = 0;

function sourceForHit(hit: EffectHitV48): SettledHitV48['source'] {
  if (hit.triggerId) {
    const effectId = hit.effectId;
    if (hit.triggerId.startsWith('hero:') && effectId) return { kind: 'gear', triggerId: hit.triggerId, effectId };
    return { kind: 'inheritance' };
  }
  if (hit.effectId === 'blade_parry_counter' || hit.effectId === 'shield_counter') return { kind: 'counter' };
  return { kind: hit.kind ?? (hit.source === 'companion' ? 'summon' : hit.source === 'pulse' ? 'resident' : 'hero') };
}

function appendSettledHit(w: SimBattleWorldV4, effects: EffectsV48, hit: EffectHitV48, battle: string, wave: string): void {
  if (!Number.isFinite(hit.damage) || hit.damage < 0) throw new RangeError('Invalid settled amount');
  if (!hit.damage) return;
  const target = w.enemies.find(e => e.id === hit.targetId);
  const source = sourceForHit(hit);
  const output = effects.settledHitsV48 ??= [];
  const trigger = hit.triggerId && w.triggers.find(t => t.triggerId === hit.triggerId);
  output.push({ battle, wave, frame: w.frame, sequence: hit.eventSeq ?? output.length, hitIndex: output.length,
    ownerId: hit.ownerId ?? 'hero', sourceId: hit.sourceId ?? hit.triggerId ?? hit.effectId ?? hit.rootId ?? w.build.primaryMasteryId,
    source, rootId: hit.rootId ?? '', actionId: hit.rootId ?? '', targetId: hit.targetId,
    x: target?.x ?? w.hero.pos.x, y: target?.y ?? w.hero.pos.y,
    element: hit.element ?? (trigger ? trigger.element : 'phys'), crit: hit.crit ?? false,
    result: hit.result ?? 'damage', subtype: hit.subtype ?? hit.effectId ?? source.kind, amount: hit.damage });
}

// Incremental: host merc/defense/vitals append to the same result without replaying core hits.
export function projectSettledEffectsV48(w: SimBattleWorldV4, effects?: EffectsV48, identity?: { battle?: string; wave?: string }): void {
  if (!effects) return;
  let ids = identities.get(w);
  if (!ids) { ids = { battle: `battle_${++nextBattle}`, enemies: w.enemies, wave: 1 }; identities.set(w, ids); }
  if (ids.enemies !== w.enemies) { ids.enemies = w.enemies; ids.wave++; }
  const battle = identity?.battle ?? ids.battle;
  const wave = identity?.wave ?? `wave_${ids.wave}`;
  const cursor = projectionCursors.get(effects) ?? { hits: 0, dots: 0, vitals: 0 };
  const dots = effects.dotTicksV47 ?? [];
  for (const hit of effects.hits.slice(cursor.hits)) {
    // Natural DoT has both a legacy per-target total and per-instance details; take only details.
    if (hit.source === 'dot' && !hit.sourceId && dots.some(d => d.targetId === hit.targetId)) continue;
    appendSettledHit(w, effects, hit, battle, wave);
  }
  for (const dot of dots.slice(cursor.dots)) appendSettledHit(w, effects, {
    ...dot, source: 'dot', result: 'dot', sourceId: dot.sourceId ?? dot.sourceCategory, subtype: dot.sourceCategory,
  }, battle, wave);
  for (const vital of (effects.vitalsV48 ?? []).slice(cursor.vitals)) appendSettledHit(w, effects, vital, battle, wave);
  projectionCursors.set(effects, { hits: effects.hits.length, dots: dots.length, vitals: effects.vitalsV48?.length ?? 0 });
}
