import { ELEMENT_INDEX_V4, type ElementV4, type Vec6 } from '../contracts/index.js';
import { rollChanceV4 } from '../foundation/rng.js';
import {
  computeSameKindStackScaleMapV46,
  DOT_SPECS_V46,
  projectSummaryDotsFromStacksV46,
  mitigateHeroHitOrDotElementV46,
  THREAT_CONSTANTS_V46,
} from '../hostSession/enemyStackedDotsAndAffixesV46.js';
import { STATUS_CONSTANTS_V42, type HeroStatusDefenseInputV42, type HeroStatusModifiersV42 } from '../hostSession/monsterEcologyAndResistV42.js';
import {
  refundHeroManaWithLedgerV44,
  resolveEffectiveHeroLiveArmorV44,
  resolveEffectiveHeroMaxResCapsV46,
  resolveEffectiveHeroPhysDrV46,
  resolveEffectiveHeroResistancesV44,
} from '../masteries/tacticalSlotMilestonesV44.js';
import { resolveResistancesAndArmorV4 } from '../math/defenseMitigation.js';
import { classifyAilmentOriginV47 } from '../math/dotAndPersistentContractsV47.js';
import type { SimBattleWorldV4, SimEnemyEntityV4 } from './battleWorld.js';
import { addChillProgressV48, resolveSubEntityDamageAgainstEnemyV4, type IndependentEffectsV4 } from './frameAilmentAndDefenseV43.js';
import type { RegisteredTriggerV4, TriggerEventCandidateV4 } from './triggerEngine.js';
import { recordVitalV48 } from './settledEffectsV48.js';

type GearTrigger = RegisteredTriggerV4 & { readonly effectId?: string };
type GearEvent = TriggerEventCandidateV4 & { readonly carrierBase?: number };
type Point = { x: number; y: number };

export interface GearStatusDefenseSnapshotV48 {
  readonly defense: HeroStatusDefenseInputV42;
  readonly mods: HeroStatusModifiersV42;
}

function targets(w: SimBattleWorldV4, primary: SimEnemyEntityV4 | undefined, id: string): SimEnemyEntityV4[] {
  const selected: SimEnemyEntityV4[] = [];
  const hero = w.hero.pos;
  function pick(origin: Point, radius: number, limit: number, chain = false): void {
    while (selected.length < limit) {
      let nearest: SimEnemyEntityV4 | undefined;
      let best = radius * radius;
      for (const e of w.enemies) {
        if (e.life <= 0 || selected.some((s) => s.id === e.id)) continue;
        const dx = e.x - origin.x;
        const d2 = dx * dx + (e.y - origin.y) ** 2;
        if (d2 > best || (d2 === best && nearest && e.id >= nearest.id)) continue;
        if (id === 'proc_parry_riposte' && e.x < hero.x) continue;
        if (id === 'proc_holy_pulse' && (dx < 0 || 4 * dx * dx < d2)) continue;
        nearest = e;
        best = d2;
      }
      if (!nearest) break;
      selected.push(nearest);
      if (chain) origin = nearest;
    }
  }
  switch (id) {
    case 'proc_holy_pulse': pick(hero, 4, 3); return selected;
    case 'uniq_c1_shield_frost': pick(hero, Infinity, 5); return selected;
    case 'proc_dodge_shadow_dart': pick(hero, 5, 2, true); return selected;
  }
  if (!primary || (id === 'proc_kill_soul_feast' ? primary.life > 0 : primary.life <= 0)) return [];
  switch (id) {
    // The attacker is the melee contact point; live packs spawn beyond 3m from the hero.
    case 'proc_parry_riposte': pick(primary, 3, 2); break;
    case 'proc_kill_soul_feast': pick(primary, 4, 3); break;
    case 'proc_arc_bolt':
    case 'rw_thunder_sky_arc':
      selected.push(primary);
      pick(primary, 6, id === 'proc_arc_bolt' ? 3 : 4, true);
      break;
    case 'proc_frost_nova': selected.push(primary); pick(primary, 4.5, 4); break;
    case 'proc_catalysis_spore_bloom': selected.push(primary); pick(primary, 3, 3); break;
  }
  return selected;
}

export function hasGearEffectTargetV48(w: SimBattleWorldV4, ev: GearEvent, trig: GearTrigger): boolean {
  const id = trig.effectId;
  if (id === 'proc_holy_pulse' || id === 'uniq_c1_shield_frost' || id === 'proc_dodge_shadow_dart') return w.hero.life > 0;
  const primary = w.enemies.find((e) => e.id === ev.targetId);
  if (!id || !primary) return false;
  if (id === 'proc_kill_soul_feast') return primary.life <= 0;
  if (id === 'proc_parry_riposte') return targets(w, primary, id).length > 0;
  return primary.life > 0 && (id === 'proc_arc_bolt' || id === 'rw_thunder_sky_arc' || id === 'proc_frost_nova' || id === 'proc_catalysis_spore_bloom');
}

// Frost absorbs first. Return only the remainder chargeable against other shield layers.
export function consumeFrostShieldV48(w: SimBattleWorldV4, absorbed: number): number {
  const frost = w.hero.frostShieldV48 ?? 0;
  if (frost <= 0 || absorbed <= 0) return absorbed;
  w.hero.frostShieldV48 = Math.max(0, frost - absorbed);
  return Math.max(0, absorbed - frost);
}

function cleanseWeakestDot(w: SimBattleWorldV4): void {
  const h = w.hero;
  const state = h.enemyStatusV46;
  if (!state) return;
  const stacked = state.stackedModeV46;
  const stacks = state.dotStacksV46 ?? [];
  const scales = computeSameKindStackScaleMapV46(stacks);
  const dots = stacked ? stacks : Object.values(state.dots).sort((a, b) => a.kind < b.kind ? -1 : 1).map((dot, mountSeq) => ({ ...dot, mountSeq }));
  // Hosts supply the same defense/modifiers used by their current status step; pure worlds retain base-defense fallback.
  const snapshot = (h as typeof h & { enemyStatusDefenseV48?: GearStatusDefenseSnapshotV48 }).enemyStatusDefenseV48;
  const defense = {
    isMonster: false, currentLife: h.life, currentShield: 0, currentMana: 0,
    resistances: resolveEffectiveHeroResistancesV44(w), playerMaxResCaps: resolveEffectiveHeroMaxResCapsV46(w),
    armor: stacked ? 0 : resolveEffectiveHeroLiveArmorV44(w), physDr: resolveEffectiveHeroPhysDrV46(w),
    vulnerabilityByElement: [h.physVuln ?? 0, 0, 0, 0, 0, 0] as Vec6,
  };
  let weakest: typeof dots[number] | undefined;
  let min = Infinity;
  for (const dot of dots) {
    if (dot.remainingFrames <= 0) continue;
    const spec = DOT_SPECS_V46[dot.kind];
    const interval = stacked ? spec.intervalFrames : STATUS_CONSTANTS_V42.dotTickIntervalFrames;
    const ticks = Math.max(0, 1 + Math.floor((dot.remainingFrames - dot.nextTickInFrames) / interval));
    const amp = stacked && dot.kind === 'bleed' && w.activeAction && !(snapshot?.defense.bleedActionAmpImmune ?? h.bleedActionAmpImmune) && h.shield <= 0
      ? THREAT_CONSTANTS_V46.bleedActionStateAmpMult : 1;
    const pre: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    pre[ELEMENT_INDEX_V4[spec.element]] = dot.rawTickDamage * ticks * (scales.get(dot.mountSeq) ?? 1) * amp;
    const damage = snapshot
      ? mitigateHeroHitOrDotElementV46({ element: spec.element, rawDamage: pre[ELEMENT_INDEX_V4[spec.element]],
        attackerLevel: dot.attackerLevel, defense: snapshot.defense, mods: snapshot.mods,
        bypassArmor: Boolean(stacked), applyDotMitigation: Boolean(stacked) })
      : resolveResistancesAndArmorV4({ preMitByElement: pre, attackerLevel: dot.attackerLevel, target: defense }).totalMitigatedDamage;
    if (!weakest || damage < min || (damage === min && dot.mountSeq < weakest.mountSeq)) {
      weakest = dot;
      min = damage;
    }
  }
  if (!weakest) return;
  if (stacked) {
    const remaining = Object.freeze(stacks.filter((dot) => dot.mountSeq !== weakest.mountSeq));
    h.enemyStatusV46 = Object.freeze({ ...state, dotStacksV46: remaining, dots: projectSummaryDotsFromStacksV46(remaining) });
  } else {
    const remaining = { ...state.dots };
    delete remaining[weakest.kind];
    h.enemyStatusV46 = Object.freeze({ ...state, dots: Object.freeze(remaining) });
  }
}

function applyHitStatus(w: SimBattleWorldV4, enemy: SimEnemyEntityV4, id: string, triggerId: string, lost: number): void {
  switch (id) {
    case 'proc_arc_bolt': {
      const roll = rollChanceV4(w.rng, 'triggerAndProc', 0.15);
      w.rng = roll.streams;
      if (roll.hit) (enemy.gearArcVulnUntilV48 ??= {})[triggerId] = w.frame + 75;
      break;
    }
    case 'rw_thunder_sky_arc':
      (enemy.gearThunderStripUntilV48 ??= {})[triggerId] = w.frame + 75;
      break;
    case 'proc_frost_nova': addChillProgressV48(w, enemy, 45); break;
    case 'uniq_c1_shield_frost': enemy.chilledUntil = Math.max(enemy.chilledUntil ?? 0, w.frame + 50); break;
    case 'proc_parry_riposte': {
      const instanceId = `riposte:${triggerId}`;
      enemy.ailments = enemy.ailments.filter((a) => a.instanceId !== instanceId);
      enemy.ailments.push({ instanceId, triggerId, effectId: id, element: 'phys', remainingFrames: 75, tickProgress: 0, unamplifiedBasePerSec: lost * 0.20 / 3, dotMultiplier: 1 });
      break;
    }
    case 'proc_catalysis_spore_bloom':
      enemy.ailments = enemy.ailments.map((a) => {
        if (a.remainingFrames <= 0 || a.sporeExtendedV48) return a;
        const origin = classifyAilmentOriginV47(a);
        if (origin !== 'plague_primary' && origin !== 'bloodsworn_bleed' && !a.instanceId.startsWith('6c_poison_') && !a.instanceId.startsWith('6c_bleed_')) return a;
        return { ...a, remainingFrames: a.remainingFrames + 15, sporeExtendedV48: true };
      });
      break;
  }
}

export function executeGearEffectV48(w: SimBattleWorldV4, ev: GearEvent, trig: GearTrigger, effects?: IndependentEffectsV4): void {
  const { effectId, triggerId, damageScalar } = trig;
  if (!effectId || !Number.isFinite(damageScalar) || damageScalar < 0) return;
  const primary = w.enemies.find((e) => e.id === ev.targetId);
  const h = w.hero;
  const inc = h.globalIncByElement;
  const base = Math.max(0, ev.carrierBase ?? 0);
  let element: ElementV4;
  let bonus = 0;
  let inheritance = 0.85;
  let heal = 0;
  switch (effectId) {
    case 'proc_arc_bolt': element = 'light'; bonus = 0.35 * base; break;
    case 'proc_frost_nova': element = 'cold'; bonus = 0.40 * base; break;
    case 'rw_thunder_sky_arc': element = 'light'; bonus = 0.50 * base; inheritance = 0.90; break;
    case 'proc_holy_pulse':
      element = 'magic';
      bonus = 0.25 * resolveEffectiveHeroLiveArmorV44(w) ** 0.65;
      heal = 0.025;
      cleanseWeakestDot(w);
      break;
    case 'uniq_c1_shield_frost': {
      element = 'cold';
      bonus = 0.30 * h.maxMana;
      const old = Math.min(h.shield, h.frostShieldV48 ?? 0);
      h.frostShieldV48 = Math.max(old, h.maxLife * 0.12);
      h.shield += h.frostShieldV48 - old;
      h.frostShieldExpireFrameV48 = w.frame + 100;
      break;
    }
    case 'proc_parry_riposte': element = 'phys'; bonus = 0.65 * base; break;
    case 'proc_dodge_shadow_dart': {
      element = 'poison';
      bonus = 0.45 * base;
      const hero = h as typeof h & { maneuverReductionFrames?: number };
      hero.maneuverReductionFrames = (hero.maneuverReductionFrames ?? 0) + 25;
      break;
    }
    case 'proc_kill_soul_feast': {
      if (!primary || primary.life > 0) return;
      element = 'magic';
      const cap = primary.isBoss ? 10000 : primary.isEliteOrBoss ? 5000 : 2000;
      bonus = 0.04 * Math.min(primary.maxLife, cap);
      inheritance = 0.80;
      heal = 0.04;
      refundHeroManaWithLedgerV44(w, 0.06 * (h.maxMana - h.reservedMana), triggerId);
      break;
    }
    case 'proc_catalysis_spore_bloom': element = (inc?.[0] ?? 0) > (inc?.[4] ?? 0) ? 'phys' : 'poison'; break;
    default: return;
  }
  const beforeHeal = h.life;
  if (heal && h.life > 0) h.life = Math.min(h.maxLife, h.life + h.maxLife * heal * Math.max(0, h.healEfficiencyMult ?? 1));
  recordVitalV48(effects, h.life - beforeHeal, triggerId, { triggerId, effectId, rootId: ev.rootId });
  const raw = (damageScalar + bonus) * (1 + inheritance * Math.max(0, inc?.[ELEMENT_INDEX_V4[element]] ?? 0));
  const chain = effectId === 'proc_arc_bolt' || effectId === 'rw_thunder_sky_arc';
  for (const [i, enemy] of targets(w, primary, effectId).entries()) {
    let spatial = chain ? 0.80 ** i : 1;
    if (effectId === 'rw_thunder_sky_arc' && i === 0) spatial = 1.25;
    const damage = Math.min(enemy.life, resolveSubEntityDamageAgainstEnemyV4(w, enemy, raw * spatial, element, h.sourcePenetration, true, 'hero'));
    if (!(damage > 0)) continue;
    enemy.life -= damage;
    const hit = { rootId: ev.rootId, triggerId, effectId, element, targetId: enemy.id, source: 'trigger' as const, damage };
    effects?.hits.push(hit);
    applyHitStatus(w, enemy, effectId, triggerId, damage);
  }
}
