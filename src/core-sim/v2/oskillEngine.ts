/**
 * Core-Sim v2 5th-Slot Oskill Engine & Gambit Scheduler (`src/core-sim/v2/oskillEngine.ts`)
 * Implements:
 *  - Explicit mounts, configured opening casts and declared equipment rescues
 *  - Cooldowns and native ranks keyed by canonical skill, charges by item
 */

import {
  EquippedOskillSourceV2,
  AggregatedStatsV2,
  OskillSpecV2,
  ResolvedOskillMountV2,
} from './types';
import { calcEffectiveActionFramesV2 } from './damageEngine';

const oskillRegistry = new Map<string, OskillSpecV2>();

export function registerOskillSpecV2(spec: OskillSpecV2): void {
  oskillRegistry.set(spec.id, spec);
}

export function getOskillSpecV2(oskillId: string): OskillSpecV2 | undefined {
  return oskillRegistry.get(oskillId);
}

export function listRegisteredOskillsV2(): OskillSpecV2[] {
  return Array.from(oskillRegistry.values());
}

// ==================== 7 INITIAL FIRST-CLASS OSKILL DEFINITIONS ====================
[
  {
    id: 'oskill_battle_orders',
    name: '亚瑞特战斗体制 (CTA)',
    gambitCategory: 'buff_ward',
    defaultPriority: 90,
    skillId: 'pen_battle_orders_cry',
    castFrames: 12,
    allowPreparation: true,
    persistence: 'snapshot',
    allowWeaponSwapCast: true,
    swapCastCostFrames: 4,
    durationTicks: 120 * 25,
    activeBuffEffects: (effLv: number) => ({
      life_more_aura_pct: Math.min(72, 26 + effLv * 3),
      flat_shield_ward: 80 + effLv * 18,
    }),
    defaultGambitRuleDesc: '配置开场准备或挂载后施放；副手切换另占4帧，增益持续120秒',
  },
  {
    id: 'oskill_teleport',
    name: '相位秘法传送 (Enigma)',
    gambitCategory: 'blink_mobility',
    defaultPriority: 70,
    skillId: 'teleport',
    castFrames: 9,
    manaCost: 15,
    cooldownTicks: 0,
    persistence: 'instant',
    allowWeaponSwapCast: false,
    swapCastCostFrames: 0,
    defaultGambitRuleDesc: '消耗15法力，牵引濒危随从或解除围堵',
  },
  {
    id: 'oskill_teleport_charge',
    name: '聚气解谜传送 (Naj)',
    gambitCategory: 'blink_mobility',
    defaultPriority: 60,
    skillId: 'teleport',
    castFrames: 9,
    cooldownTicks: 0,
    persistence: 'instant',
    allowWeaponSwapCast: true,
    swapCastCostFrames: 4,
    isChargeBased: true,
    defaultMaxCharges: 69,
    defaultGambitRuleDesc: '濒危时消耗1发聚气闪现；副手切换另占4帧',
  },
  {
    id: 'oskill_inquisitor_seal',
    name: '审判官净罪圣印',
    gambitCategory: 'tactical_zone',
    defaultPriority: 85,
    skillId: 'inquisitor_seal',
    castFrames: 12,
    persistence: 'equipped',
    allowWeaponSwapCast: false,
    swapCastCostFrames: 0,
    durationTicks: 10 * 25,
    activeBuffEffects: (effLv: number) => ({
      phys_dr_pct: Math.min(12, 4 + effLv),
      inc_dmg_all: 18 + effLv * 4,
      pierce_all_elem: Math.min(8, 3 + Math.floor(effLv * 0.6)),
    }),
    defaultGambitRuleDesc: '开战或脚下净罪法阵消失且场上有精英/多目标时抢帧铺设 10s 减伤破抗圣印',
  },
  {
    id: 'oskill_chaos_whirlwind',
    name: '混沌魔影旋风 (Chaos)',
    gambitCategory: 'active_combat',
    defaultPriority: 95,
    skillId: 'pen_whirlwind',
    persistence: 'instant',
    allowWeaponSwapCast: false,
    swapCastCostFrames: 0,
    requiredMainWeaponTag: 'claw',
    combatSkill: {
      id: 'oskill_chaos_whirlwind',
      name: '混沌魔影旋风',
      role: 'oskill',
      archetypeTag: 'Strike',
      tags: ['Attack', 'Melee', 'Area'],
      speedDriver: 'ias',
      baseFrames: 8,
      minFramesFloor: 4,
      cooldownTicks: 0,
      procCoeff: 0.22,
      aoeTargetCap: 4,
      strikesPerAction: 1,
      baseDamageWeights: { phys: 0.55, magic: 0.25, cold: 0.20 },
      weaponScaleAtLv1: 1.15,
      weaponScalePerLvl: 0.045,
      flatDamageCurve: { baseAtLv1: 45, perLvl1To20: 14, perLvl21To28: 10, perLvl29Plus: 6 },
      summary: '跨职双爪旋风持续顺劈并附带混沌冰魔混伤',
    },
    defaultGambitRuleDesc: '主手佩戴拳爪且挂载后，有存活敌人时优先使用混沌旋风顺劈',
  },
  {
    id: 'oskill_ancient_grizzly',
    name: '古树巨熊统御令',
    gambitCategory: 'cross_summon',
    defaultPriority: 82,
    skillId: 'ancient_grizzly',
    castFrames: 14,
    persistence: 'equipped',
    allowWeaponSwapCast: false,
    swapCastCostFrames: 0,
    activeBuffEffects: (effLv: number) => ({
      pack_intercept_pct: Math.min(16, 7 + effLv),
      inc_minion_construct_pct: 15 + effLv * 3,
    }),
    defaultGambitRuleDesc: '主激活栏穿戴时召唤 1 头前排重装古树灰熊驻场嘲讽拍击（切走装备立即消散）',
  },
  {
    id: 'oskill_vampire_meteor',
    name: '冥河陨火天降 (塔格奥化身)',
    gambitCategory: 'active_combat',
    defaultPriority: 88,
    skillId: 'sorc_meteor_pyre',
    persistence: 'snapshot',
    allowWeaponSwapCast: false,
    swapCastCostFrames: 0,
    combatSkill: {
      id: 'oskill_vampire_meteor',
      name: '冥河陨火天降',
      role: 'oskill',
      archetypeTag: 'Field',
      tags: ['Spell', 'Area'],
      speedDriver: 'fcr',
      baseFrames: 15,
      minFramesFloor: 9,
      cooldownTicks: 50,
      procCoeff: 0.85,
      aoeTargetCap: 5,
      strikesPerAction: 1,
      baseDamageWeights: { fire: 0.75, magic: 0.25 },
      weaponScaleAtLv1: 0,
      weaponScalePerLvl: 0,
      flatDamageCurve: { baseAtLv1: 165, perLvl1To20: 32, perLvl21To28: 24, perLvl29Plus: 14 },
      summary: '跨职召唤冥河陨石轰击并留下焦土火海，天然补足高毒抗/免疫精英打击',
    },
    defaultGambitRuleDesc: '挂载后遭遇精英、首领或至少3个目标时按冷却砸落冥河陨石',
  },
].forEach((s) => registerOskillSpecV2(s as OskillSpecV2));

/**
 * Resolves equipment grants against the active doctrine's actual learned skill IDs,
 * weapon requirement rules, charge counts, and the offhand weapon-swap firewall.
 */
export function resolveAvailableOskillMountsV2(params: {
  nativeRanks?: Record<string, number>;
  allSkillsBonus: number;
  sources: EquippedOskillSourceV2[];
  activeMainWeaponTag?: string | null;
}): ResolvedOskillMountV2[] {
  const { nativeRanks = {}, allSkillsBonus, sources, activeMainWeaponTag = null } = params;
  const resolved: ResolvedOskillMountV2[] = [];

  for (const src of sources) {
    const spec = oskillRegistry.get(src.oskillId);
    if (!spec || src.rawGrantedLevel < 1 || !Number.isInteger(src.rawGrantedLevel)) continue;
    if (src.passiveRescue && (spec.gambitCategory !== 'blink_mobility' || src.slotGroup !== 'main_active' ||
        !Number.isInteger(src.passiveRescue.actionFrames) || src.passiveRescue.actionFrames < 0)) continue;

    const native = Math.max(0, nativeRanks[spec.skillId] || 0);
    const granted = src.rawGrantedLevel;
    const sameClassCappedBaseLevel = native && !spec.isChargeBased ? Math.min(3, granted) : granted;
    const effectiveSkillLevel = spec.isChargeBased ? granted
      : native + sameClassCappedBaseLevel + Math.max(0, allSkillsBonus);

    // 2. Offhand Weapon-Swap Firewall
    const isSwapSlot = src.slotGroup === 'weapon_swap';
    let eligibleToActivate = true;
    let ineligibleReason: string | undefined;

    if (isSwapSlot && !spec.allowWeaponSwapCast) {
      eligibleToActivate = false;
      ineligibleReason = '驻场召唤/地面圣印/主动战斗类 oskill 必须穿戴在当前主激活装备栏位';
    }

    // 3. Weapon tag gate (e.g., Chaos Whirlwind requires claw on active mainhand)
    if (
      eligibleToActivate &&
      spec.requiredMainWeaponTag &&
      activeMainWeaponTag !== spec.requiredMainWeaponTag
    ) {
      eligibleToActivate = false;
      ineligibleReason = `需要主手装备匹配 [${spec.requiredMainWeaponTag}] 武器类型`;
    }

    // 4. Charge exhaustion gate
    const charges = src.curCharges ?? src.maxCharges ?? spec.defaultMaxCharges ?? 0;
    const curCharges = spec.isChargeBased ? (Number.isInteger(charges) ? Math.max(0, charges) : 0) : null;
    if (eligibleToActivate && spec.isChargeBased && (curCharges ?? 0) <= 0) {
      eligibleToActivate = false;
      ineligibleReason = '聚气次数已耗尽（回营地或通关首领后自动充能）';
    }

    resolved.push({
      oskillId: spec.id,
      spec,
      sourceItemId: src.itemId,
      sourceItemName: src.itemName,
      slotGroup: src.slotGroup,
      rawGrantedLevel: src.rawGrantedLevel,
      passiveRescue: src.passiveRescue,
      sameClassCappedBaseLevel,
      effectiveSkillLevel,
      requiresWeaponSwapCast: isSwapSlot && spec.allowWeaponSwapCast,
      swapFramePenalty: isSwapSlot && spec.allowWeaponSwapCast ? spec.swapCastCostFrames : 0,
      eligibleToActivate,
      ineligibleReason,
      curCharges,
    });
  }

  // Sort eligible first, then by spec defaultPriority descending, then effective level
  resolved.sort((a, b) => {
    if (a.eligibleToActivate !== b.eligibleToActivate) {
      return a.eligibleToActivate ? -1 : 1;
    }
    if (b.spec.defaultPriority !== a.spec.defaultPriority) {
      return b.spec.defaultPriority - a.spec.defaultPriority;
    }
    return b.effectiveSkillLevel - a.effectiveSkillLevel;
  });

  return resolved;
}

export function selectMountedFifthSlotOskillV2(
  mounts: ResolvedOskillMountV2[],
  preferredOskillId: string | null = null
): ResolvedOskillMountV2 | null {
  return mounts.find(m => !m.passiveRescue && m.oskillId === preferredOskillId && m.eligibleToActivate) ?? null;
}

export interface FifthSlotGambitRuntimeStateV2 {
  currentTick: number;
  readyAt: Record<string, number>;
  charges: Record<string, number>;
  effects: Array<{ mount: ResolvedOskillMountV2; expiresAt: number }>;
  mana: number;
  mercHpRatio: number;
  mercRecalled: boolean;
  heroUnderDanger: boolean;
  aliveEnemyCount: number;
  hasEliteOrBoss: boolean;
}

export function createCombatStateV2(mana = 0): FifthSlotGambitRuntimeStateV2 {
  return { currentTick: 0, readyAt: {}, charges: {}, effects: [], mana,
    mercHpRatio: 1, mercRecalled: false, heroUnderDanger: false, aliveEnemyCount: 1, hasEliteOrBoss: false };
}

export function activeOskillEffectsV2(state: FifthSlotGambitRuntimeStateV2, mounts: ResolvedOskillMountV2[]) {
  return state.effects.filter(({ mount, expiresAt }) => expiresAt > state.currentTick &&
    (mount.spec.persistence === 'snapshot' || mounts.some(m => m.eligibleToActivate &&
      m.sourceItemId === mount.sourceItemId && m.oskillId === mount.oskillId)));
}

export function evaluateFifthSlotGambitTickV2(
  mount: ResolvedOskillMountV2 | null,
  state: FifthSlotGambitRuntimeStateV2,
  stats?: AggregatedStatsV2,
  manual = false
) {
  const remaining = mount ? state.charges[mount.sourceItemId] ?? mount.curCharges : null;
  function skip(reason: string) {
    return { shouldTrigger: false, reason, actionFrames: 0, swapFramesCost: 0,
      consumeOneCharge: false, nextChargesRemaining: remaining };
  }
  if (!mount?.eligibleToActivate) return skip(mount?.ineligibleReason ?? '未配置技能');
  const { spec } = mount;
  if (spec.isChargeBased && !remaining) return skip('聚气已耗尽');
  if (state.mana < (spec.manaCost ?? 0)) return skip('法力不足');
  if (state.currentTick < (state.readyAt[spec.skillId] ?? 0)) return skip('技能冷却中');
  if (state.effects.some(e => e.mount.spec.skillId === spec.skillId && e.expiresAt > state.currentTick)) {
    return skip('效果仍生效');
  }
  let trigger = false;
  switch (spec.gambitCategory) {
    case 'buff_ward':
    case 'cross_summon':
      trigger = true;
      break;
    case 'tactical_zone':
      trigger = state.hasEliteOrBoss || state.aliveEnemyCount >= 2;
      break;
    case 'blink_mobility':
      trigger = (state.mercHpRatio <= 0.32 && !state.mercRecalled) || state.heroUnderDanger;
      break;
    case 'active_combat':
      trigger = state.aliveEnemyCount > 0 && (spec.id !== 'oskill_vampire_meteor' || state.hasEliteOrBoss || state.aliveEnemyCount >= 3);
      break;
  }
  if (!trigger && !manual) return skip('等待战术触发阈值');
  const castFrames = spec.combatSkill && stats ? calcEffectiveActionFramesV2(spec.combatSkill, stats)
    : spec.combatSkill?.baseFrames ?? spec.castFrames ?? 1;
  return {
    shouldTrigger: true, reason: spec.defaultGambitRuleDesc,
    actionFrames: mount.passiveRescue?.actionFrames ?? (castFrames + mount.swapFramePenalty),
    swapFramesCost: mount.swapFramePenalty,
    consumeOneCharge: Boolean(spec.isChargeBased),
    nextChargesRemaining: spec.isChargeBased && remaining !== null ? remaining - 1 : null,
  };
}
/**
 * Adapter extracting `EquippedOskillSourceV2[]` from v96/v97 equipped item dictionaries
 * (inspecting both active gear slots and `alt_weapon` / `alt_shield` swap slots).
 */
export function extractOskillSourcesFromEquippedMapV2(
  equipped: Record<string, any>
): EquippedOskillSourceV2[] {
  if (!equipped || typeof equipped !== 'object') return [];
  const sources: EquippedOskillSourceV2[] = [];

  const slotEntries = Object.entries(equipped);
  let trangPieces = 0;

  for (const [slotKey, item] of slotEntries) {
    if (!item || slotKey.startsWith('merc_')) continue;
    const isSwap = slotKey === 'alt_weapon' || slotKey === 'alt_shield';
    const slotGroup: 'main_active' | 'weapon_swap' = isSwap ? 'weapon_swap' : 'main_active';

    if (
      !isSwap &&
      typeof item.setItemId === 'string' &&
      item.setItemId.startsWith('set_trang_')
    ) {
      trangPieces += 1;
    }

    const itemId = String(item.uid || item.uniqueId || item.activeRunewordId || slotKey);
    const itemName = String(item.displayName || item.name || slotKey);

    if (item.activeRunewordId === 'rw_chaos') {
      sources.push({
        itemId,
        itemName,
        slotGroup,
        oskillId: 'oskill_chaos_whirlwind',
        rawGrantedLevel: 3,
      });
    }
    if (
      item.activeRunewordId === 'rw_pack_pact' ||
      item.uniqueId === 'uniq_worldtree_reliquary'
    ) {
      sources.push({
        itemId,
        itemName,
        slotGroup,
        oskillId: 'oskill_ancient_grizzly',
        rawGrantedLevel: 4,
      });
    }

    const mods: Array<{ stat: string; value: number }> = Array.isArray(item.modifiers)
      ? item.modifiers
      : [];
    for (const m of mods) {
      if (!m || !(m.value > 0)) continue;
      if (m.stat === 'battle_orders_oskill') {
        sources.push({
          itemId,
          itemName,
          slotGroup,
          oskillId: 'oskill_battle_orders',
          rawGrantedLevel: m.value,
        });
      } else if (m.stat === 'teleport_oskill') {
        sources.push({
          itemId,
          itemName,
          slotGroup,
          oskillId: 'oskill_teleport',
          rawGrantedLevel: m.value,
        });
      } else if (m.stat === 'teleport_charges' || m.stat === 'teleport_charges_max') {
        sources.push({
          itemId,
          itemName,
          slotGroup,
          oskillId: 'oskill_teleport_charge',
          rawGrantedLevel: 1,
          curCharges: typeof item.curTeleCharges === 'number' ? item.curTeleCharges : m.value,
          maxCharges: m.value,
        });
      } else if (m.stat === 'inquisitor_seal_lvl') {
        sources.push({
          itemId,
          itemName,
          slotGroup,
          oskillId: 'oskill_inquisitor_seal',
          rawGrantedLevel: m.value,
        });
      } else if (typeof m.stat === 'string' && m.stat.startsWith('grant_oskill:')) {
        const oskillId = m.stat.slice('grant_oskill:'.length);
        sources.push({
          itemId,
          itemName,
          slotGroup,
          oskillId,
          rawGrantedLevel: m.value,
        });
      } else if (typeof m.stat === 'string' && oskillRegistry.has(m.stat)) {
        sources.push({
          itemId,
          itemName,
          slotGroup,
          oskillId: m.stat,
          rawGrantedLevel: m.value,
        });
      }
    }
  }

  if (trangPieces >= 4) {
    sources.push({
      itemId: 'set_trang_avatar_full',
      itemName: '塔格奥的化身套装',
      slotGroup: 'main_active',
      oskillId: 'oskill_vampire_meteor',
      rawGrantedLevel: 10,
    });
  }

  return sources;
}
