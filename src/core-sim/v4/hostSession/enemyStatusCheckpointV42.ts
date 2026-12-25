/**
 * PerpetualDusk V4.2 / V4.6 · Enemy Status Runtime Factory, Wave Reset & Deterministic Checkpoint Codec (Pure Zero-DOM).
 */

import {
  clampNumV42,
  ENEMY_AFFIX_DEFS_V42,
  STATUS_CONSTANTS_V42,
  type ActiveDotStateV42,
  type LiveEnemyStatusUnitV42,
  type DotKindV42,
  type EnemyAffixIdV42,
  type EnemyStatusCheckpointV42,
  type EnemyStatusRuntimeStateV42,
  type PendingEnemyDeathEventV46,
  type StackedDotEntryV46,
  type TeleportBlinkEnemyStateV46,
} from './monsterEcologyAndResistV42.js';
import { DOT_ORDER_V46, projectSummaryDotsFromStacksV46 } from './enemyStackedDotsAndAffixesV46.js';

export function createEnemyStatusRuntimeStateV42(
  startFrame = 0,
  options?: { readonly stackedModeV46?: boolean },
): EnemyStatusRuntimeStateV42 {
  const stacked = Boolean(options?.stackedModeV46);
  return Object.freeze({
    frame: Math.max(0, Math.floor(startFrame)),
    curses: Object.freeze({ amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }),
    dots: Object.freeze({}),
    arcaneWardTicks: 0,
    wardCooldownTicks: 0,
    electricThornsIcdByEnemyId: Object.freeze({}),
    ...(stacked
      ? {
          stackedModeV46: true,
          nextMountSeqV46: 1,
          nextDeathEventSeqV46: 1,
          dotStacksV46: Object.freeze([]),
          mercDotStacksV46: Object.freeze([]),
          pendingDeathEventsV46: Object.freeze([]),
          leBoltIcdByEnemyIdV46: Object.freeze({}),
          leBoltsFrameV46: -1,
          leBoltsCountInFrameV46: 0,
          teleportStateByEnemyIdV46: Object.freeze({}),
        }
      : {}),
  });
}

export function createEnemyStatusRuntimeStateV46(startFrame = 0): EnemyStatusRuntimeStateV42 {
  return createEnemyStatusRuntimeStateV42(startFrame, { stackedModeV46: true });
}

export function clearStatusStateOnWaveChangeV42(
  state: EnemyStatusRuntimeStateV42,
  options: { readonly preserveHeroWard?: boolean; readonly keepStackedModeV46?: boolean } = {},
): EnemyStatusRuntimeStateV42 {
  const stacked = options.keepStackedModeV46 ?? Boolean(state.stackedModeV46);
  return Object.freeze({
    frame: state.frame,
    curses: Object.freeze({ amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 }),
    dots: Object.freeze({}),
    arcaneWardTicks: options.preserveHeroWard ? state.arcaneWardTicks : 0,
    wardCooldownTicks: options.preserveHeroWard ? state.wardCooldownTicks : 0,
    electricThornsIcdByEnemyId: Object.freeze({}),
    ...(stacked
      ? {
          stackedModeV46: true,
          nextMountSeqV46: state.nextMountSeqV46 ?? 1,
          nextDeathEventSeqV46: state.nextDeathEventSeqV46 ?? 1,
          dotStacksV46: Object.freeze([]),
          mercDotStacksV46: Object.freeze([]),
          pendingDeathEventsV46: Object.freeze([]),
          leBoltIcdByEnemyIdV46: Object.freeze({}),
          leBoltsFrameV46: -1,
          leBoltsCountInFrameV46: 0,
          teleportStateByEnemyIdV46: Object.freeze({}),
        }
      : {}),
  });
}

export function serializeEnemyStatusCheckpointV42(state: EnemyStatusRuntimeStateV42): EnemyStatusCheckpointV42 {
  const dots: Partial<Record<DotKindV42, ActiveDotStateV42>> = {};
  for (const kind of DOT_ORDER_V46) {
    const d = state.dots[kind];
    if (d && d.remainingFrames > 0) dots[kind] = { ...d };
  }
  return {
    schema: 'enemy_status_v42',
    frame: state.frame,
    curses: { ...state.curses },
    dots,
    arcaneWardTicks: state.arcaneWardTicks,
    wardCooldownTicks: state.wardCooldownTicks,
    electricThornsIcdByEnemyId: { ...state.electricThornsIcdByEnemyId },
    ...(state.stackedModeV46
      ? {
          stackedModeV46: true,
          nextMountSeqV46: state.nextMountSeqV46 ?? 1,
          nextDeathEventSeqV46: state.nextDeathEventSeqV46 ?? 1,
          dotStacksV46: (state.dotStacksV46 ?? []).map((s) => ({ ...s })),
          mercDotStacksV46: (state.mercDotStacksV46 ?? []).map((s) => ({ ...s })),
          pendingDeathEventsV46: (state.pendingDeathEventsV46 ?? []).map((ev) => ({ ...ev, affixIds: [...ev.affixIds] })),
          leBoltIcdByEnemyIdV46: { ...(state.leBoltIcdByEnemyIdV46 ?? {}) },
          leBoltsFrameV46: state.leBoltsFrameV46 ?? -1,
          leBoltsCountInFrameV46: state.leBoltsCountInFrameV46 ?? 0,
          teleportStateByEnemyIdV46: Object.fromEntries(
            Object.entries(state.teleportStateByEnemyIdV46 ?? {}).map(([k, v]) => [k, { ...v }]),
          ),
        }
      : {}),
  };
}

function sanitizeStackedListV46(rawList: unknown): readonly StackedDotEntryV46[] {
  if (!Array.isArray(rawList)) return Object.freeze([]);
  const out: StackedDotEntryV46[] = [];
  for (const r of rawList) {
    if (!r || typeof r !== 'object') continue;
    const kind = (r as any).kind as DotKindV42;
    if (!DOT_ORDER_V46.includes(kind)) continue;
    const rem = Math.max(0, Math.floor(Number((r as any).remainingFrames ?? 0)));
    if (rem <= 0) continue;
    out.push(Object.freeze({
      kind,
      sourceEnemyId: String((r as any).sourceEnemyId ?? ''),
      sourceName: String((r as any).sourceName ?? (r as any).sourceEnemyId ?? ''),
      attackerLevel: Math.max(1, Math.floor(Number((r as any).attackerLevel ?? 1))),
      mountSeq: Math.max(1, Math.floor(Number((r as any).mountSeq ?? 1))),
      rawTickDamage: Math.max(0, Number((r as any).rawTickDamage ?? 0)),
      remainingFrames: rem,
      nextTickInFrames: Math.max(1, Math.floor(Number((r as any).nextTickInFrames ?? 1))),
    }));
  }
  return Object.freeze(out);
}

function deserializeStackedCheckpointV46(
  src: Partial<EnemyStatusCheckpointV42>,
  curses: EnemyStatusRuntimeStateV42['curses'],
  thorns: Readonly<Record<string, number>>,
): EnemyStatusRuntimeStateV42 {
  const heroStacks = sanitizeStackedListV46(src.dotStacksV46);
  const mercStacks = sanitizeStackedListV46(src.mercDotStacksV46);
  const pending: PendingEnemyDeathEventV46[] = [];
  for (const ev of Array.isArray(src.pendingDeathEventsV46) ? src.pendingDeathEventsV46 : []) {
    if (!ev || (ev.kind !== 'fire_enchanted_burst' && ev.kind !== 'cold_enchanted_nova')) continue;
    pending.push(Object.freeze({
      eventSeq: Math.max(1, Math.floor(Number(ev.eventSeq ?? 1))),
      kind: ev.kind,
      sourceEnemyId: String(ev.sourceEnemyId ?? ''),
      sourceName: String(ev.sourceName ?? ''),
      attackerLevel: Math.max(1, Math.floor(Number(ev.attackerLevel ?? 1))),
      atkDmg: Math.max(0, Number(ev.atkDmg ?? 0)),
      dueFrame: Math.max(0, Math.floor(Number(ev.dueFrame ?? 0))),
      affixIds: Object.freeze((Array.isArray(ev.affixIds) ? ev.affixIds : []) as EnemyAffixIdV42[]),
    }));
  }
  const leIcd: Record<string, number> = {};
  for (const [eid, val] of Object.entries(src.leBoltIcdByEnemyIdV46 ?? {})) {
    const n = Math.max(0, Math.floor(Number(val ?? 0)));
    if (n > 0) leIcd[eid] = n;
  }
  const tpMap: Record<string, TeleportBlinkEnemyStateV46> = {};
  for (const [eid, tp] of Object.entries(src.teleportStateByEnemyIdV46 ?? {})) {
    if (!tp || typeof tp !== 'object') continue;
    tpMap[eid] = Object.freeze({
      triggersUsed: Math.max(0, Math.floor(Number(tp.triggersUsed ?? 0))),
      usedBelow50: Boolean(tp.usedBelow50),
      usedBelow25: Boolean(tp.usedBelow25),
      icdRemainingFrames: Math.max(0, Math.floor(Number(tp.icdRemainingFrames ?? 0))),
      ambushPending: Boolean(tp.ambushPending),
    });
  }
  return Object.freeze({
    frame: Math.max(0, Math.floor(Number(src.frame ?? 0))),
    curses,
    dots: projectSummaryDotsFromStacksV46(heroStacks),
    arcaneWardTicks: Math.max(0, Math.floor(Number(src.arcaneWardTicks ?? 0))),
    wardCooldownTicks: Math.max(0, Math.floor(Number(src.wardCooldownTicks ?? 0))),
    electricThornsIcdByEnemyId: thorns,
    stackedModeV46: true,
    nextMountSeqV46: Math.max(1, Math.floor(Number(src.nextMountSeqV46 ?? 1))),
    nextDeathEventSeqV46: Math.max(1, Math.floor(Number(src.nextDeathEventSeqV46 ?? 1))),
    dotStacksV46: heroStacks,
    mercDotStacksV46: mercStacks,
    pendingDeathEventsV46: Object.freeze(pending),
    leBoltIcdByEnemyIdV46: Object.freeze(leIcd),
    leBoltsFrameV46: Math.floor(Number(src.leBoltsFrameV46 ?? -1)),
    leBoltsCountInFrameV46: Math.max(0, Math.floor(Number(src.leBoltsCountInFrameV46 ?? 0))),
    teleportStateByEnemyIdV46: Object.freeze(tpMap),
  });
}

export function deserializeEnemyStatusCheckpointV42(raw: unknown): EnemyStatusRuntimeStateV42 {
  if (!raw || typeof raw !== 'object') return createEnemyStatusRuntimeStateV42(0);
  const src = raw as Partial<EnemyStatusCheckpointV42>;
  const thorns: Record<string, number> = {};
  for (const [eid, val] of Object.entries(src.electricThornsIcdByEnemyId ?? {})) {
    const n = Math.max(0, Math.floor(Number(val ?? 0)));
    if (n > 0) thorns[eid] = n;
  }
  const curses = Object.freeze({
    amplify: Math.max(0, Math.floor(Number(src.curses?.amplify ?? 0))),
    decrepify: Math.max(0, Math.floor(Number(src.curses?.decrepify ?? 0))),
    lower_resist: Math.max(0, Math.floor(Number(src.curses?.lower_resist ?? 0))),
    blood_mana: Math.max(0, Math.floor(Number(src.curses?.blood_mana ?? 0))),
  });
  if (src.stackedModeV46) return deserializeStackedCheckpointV46(src, curses, Object.freeze(thorns));

  const dots: Partial<Record<DotKindV42, ActiveDotStateV42>> = {};
  for (const kind of DOT_ORDER_V46) {
    const d = src.dots?.[kind];
    if (!d || typeof d !== 'object') continue;
    const rem = Math.max(0, Math.floor(Number(d.remainingFrames ?? 0)));
    if (rem <= 0) continue;
    dots[kind] = Object.freeze({
      kind, remainingFrames: rem,
      nextTickInFrames: Math.max(1, Math.floor(Number(d.nextTickInFrames ?? STATUS_CONSTANTS_V42.dotTickIntervalFrames))),
      rawTickDamage: Math.max(0, Number(d.rawTickDamage ?? 0)),
      attackerLevel: Math.max(1, Math.floor(Number(d.attackerLevel ?? 1))),
      sourceEnemyId: String(d.sourceEnemyId ?? ''),
    });
  }
  return Object.freeze({
    frame: Math.max(0, Math.floor(Number(src.frame ?? 0))), curses, dots: Object.freeze(dots),
    arcaneWardTicks: Math.max(0, Math.floor(Number(src.arcaneWardTicks ?? 0))),
    wardCooldownTicks: Math.max(0, Math.floor(Number(src.wardCooldownTicks ?? 0))),
    electricThornsIcdByEnemyId: Object.freeze(thorns),
  });
}

export function decayEnemyStatusTimersV46(base: EnemyStatusRuntimeStateV42) {
  const nextThorns: Record<string, number> = {};
  for (const [eid, rem] of Object.entries(base.electricThornsIcdByEnemyId)) if (rem > 1) nextThorns[eid] = rem - 1;
  const nextLe: Record<string, number> = {};
  for (const [eid, rem] of Object.entries(base.leBoltIcdByEnemyIdV46 ?? {})) if (rem > 1) nextLe[eid] = rem - 1;
  let nextTp: Readonly<Record<string, TeleportBlinkEnemyStateV46>> | undefined;
  if (base.teleportStateByEnemyIdV46) {
    const tpObj: Record<string, TeleportBlinkEnemyStateV46> = {};
    for (const [eid, e] of Object.entries(base.teleportStateByEnemyIdV46)) {
      tpObj[eid] = e.icdRemainingFrames > 0 ? Object.freeze({ ...e, icdRemainingFrames: Math.max(0, e.icdRemainingFrames - 1) }) : e;
    }
    nextTp = Object.freeze(tpObj);
  }
  return {
    curses: Object.freeze({
      amplify: Math.max(0, base.curses.amplify - 1), decrepify: Math.max(0, base.curses.decrepify - 1),
      lower_resist: Math.max(0, base.curses.lower_resist - 1), blood_mana: Math.max(0, base.curses.blood_mana - 1),
    }),
    arcaneWardTicks: Math.max(0, base.arcaneWardTicks - 1), wardCooldownTicks: Math.max(0, base.wardCooldownTicks - 1),
    nextThorns: Object.freeze(nextThorns), nextLe: Object.freeze(nextLe), nextTp,
  };
}

export function calcEffectiveMonsterRegenPctV42(baseRegenPctPerSec: number, hasPoison: boolean, hasBleed: boolean): number {
  const base = Math.max(0, Number.isFinite(baseRegenPctPerSec) ? baseRegenPctPerSec : 0);
  return hasPoison || hasBleed ? base * 0.5 : base;
}

export function resolveBloodManaOnSpendV42(state: EnemyStatusRuntimeStateV42, heroHp: number, actualManaSpent: number) {
  const hp = Math.max(0, heroHp);
  if (state.curses.blood_mana <= 0 || actualManaSpent <= 0 || hp <= 1) return { hpLost: 0, nextHp: hp };
  const hpLost = Math.min(hp - 1, actualManaSpent * STATUS_CONSTANTS_V42.bloodManaHpPerMana);
  return { hpLost, nextHp: hp - hpLost };
}

export function resolveEnemyManaBurnOnHitV42(currentMana: number, manaTacticalFloor: number, enemy: Pick<LiveEnemyStatusUnitV42, 'manaBurnPct' | 'affixIds'>) {
  const mana = Math.max(0, currentMana);
  const affixBurn = enemy.affixIds?.includes('mana_burn') ? (ENEMY_AFFIX_DEFS_V42.mana_burn.manaBurn ?? 0) : 0;
  const rawPct = Math.max(Math.max(0, enemy.manaBurnPct ?? 0), affixBurn);
  if (rawPct <= 0 || mana <= 0) return { manaBurned: 0, nextMana: mana, effectivePct: 0 };
  const effectivePct = clampNumV42(rawPct, STATUS_CONSTANTS_V42.manaBurnMinPct, STATUS_CONSTANTS_V42.manaBurnMaxPct);
  const manaBurned = Math.min(Math.max(0, mana - clampNumV42(manaTacticalFloor, 0, mana)), mana * effectivePct);
  return { manaBurned, nextMana: mana - manaBurned, effectivePct };
}
