/**
 * Core-Sim v2 5th-Slot Oskill Engine & Gambit Scheduler (`src/core-sim/v2/oskillEngine.ts`)
 * Implements:
 *  - All 7 approved initial OskillSpecV2 definitions grounded in existing PerpetualDusk items
 *  - Authentic D2 +3 same-class soft cap vs full cross-class level + all_skills
 *  - Offhand Weapon-Swap Firewall (only `allowWeaponSwapCast: true` buffs/charges can swap-cast at 4-frame cost;
 *    persistent summons, seals, and active attacks strictly require active main equipment slots!)
 *  - Adaptive 5th-Slot Gambit trigger evaluator
 */

import {
  EquippedOskillSourceV2,
  MasteryPluginId,
  OskillSpecV2,
  ResolvedOskillMountV2,
} from './types';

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
    nativeMasteries: ['zealot_penitent'],
    allowWeaponSwapCast: true,
    swapCastCostFrames: 4,
    durationTicks: 120 * 25,
    activeBuffEffects: (effLv: number) => ({
      life_more_aura_pct: Math.min(72, 26 + effLv * 3),
      flat_shield_ward: 80 + effLv * 18,
    }),
    defaultGambitRuleDesc: '战斗体制 Buff 剩余帧归零时，花费 4 帧瞬切副手施放并自动切回主手',
  },
  {
    id: 'oskill_teleport',
    name: '相位秘法传送 (Enigma)',
    gambitCategory: 'blink_mobility',
    defaultPriority: 70,
    nativeMasteries: ['storm_sorcery', 'horadric_arcanist'],
    allowWeaponSwapCast: false,
    swapCastCostFrames: 0,
    activeBuffEffects: () => ({
      frw_pct: 25,
      dodge_pct: 6,
    }),
    defaultGambitRuleDesc: '随从濒危牵引、主角遭围堵瞬闪脱困，并压缩跨波次寻敌推进帧',
  },
  {
    id: 'oskill_teleport_charge',
    name: '聚气解谜传送 (Naj)',
    gambitCategory: 'blink_mobility',
    defaultPriority: 60,
    nativeMasteries: [],
    allowWeaponSwapCast: true,
    swapCastCostFrames: 4,
    isChargeBased: true,
    defaultMaxCharges: 69,
    defaultGambitRuleDesc: '仅在随从濒危或高危读条时花费 4 帧切副手消耗 1 发聚气闪现，耗尽休眠、回营自动补满',
  },
  {
    id: 'oskill_inquisitor_seal',
    name: '审判官净罪圣印',
    gambitCategory: 'tactical_zone',
    defaultPriority: 85,
    nativeMasteries: [],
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
    nativeMasteries: ['zealot_penitent'],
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
    defaultGambitRuleDesc: '主手佩戴拳爪且存活敌人数达阈值时穿插混沌旋风顺劈',
  },
  {
    id: 'oskill_ancient_grizzly',
    name: '古树巨熊统御令',
    gambitCategory: 'cross_summon',
    defaultPriority: 82,
    nativeMasteries: ['primal_druid'],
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
    nativeMasteries: ['storm_sorcery'],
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
    defaultGambitRuleDesc: '遭遇高血量精英/首领或主系高抗目标时按冷却自动砸落冥河陨石',
  },
].forEach((s) => registerOskillSpecV2(s as OskillSpecV2));

/**
 * Resolves all equipped oskill sources against D2 +3 same-class soft cap,
 * weapon requirement rules, charge counts, and the offhand weapon-swap firewall.
 */
export function resolveAvailableOskillMountsV2(params: {
  primaryMastery: MasteryPluginId;
  allSkillsBonus: number;
  sources: EquippedOskillSourceV2[];
  activeMainWeaponTag?: string | null;
}): ResolvedOskillMountV2[] {
  const { primaryMastery, allSkillsBonus, sources, activeMainWeaponTag = null } = params;
  const resolved: ResolvedOskillMountV2[] = [];

  for (const src of sources) {
    const spec = oskillRegistry.get(src.oskillId);
    if (!spec) continue;

    // 1. Authentic D2 +3 same-class soft cap
    const isSameClassNative = spec.nativeMasteries.includes(primaryMastery);
    const sameClassCappedBaseLevel = isSameClassNative
      ? Math.min(3, Math.max(1, src.rawGrantedLevel))
      : Math.max(1, src.rawGrantedLevel);
    const effectiveSkillLevel = sameClassCappedBaseLevel + Math.max(0, allSkillsBonus);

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
    const curCharges = spec.isChargeBased
      ? Math.max(0, src.curCharges ?? spec.defaultMaxCharges ?? 0)
      : null;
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
  if (preferredOskillId) {
    const manual = mounts.find((m) => m.oskillId === preferredOskillId && m.eligibleToActivate);
    if (manual) return manual;
  }
  return mounts.find((m) => m.eligibleToActivate) || null;
}

export interface FifthSlotGambitRuntimeStateV2 {
  currentTick: number;
  lastOskillCastTick: number;
  activeBuffRemainingTicks: number;
  activeZoneRemainingTicks: number;
  crossSummonAlive: boolean;
  mercHpRatio: number;
  heroUnderDanger: boolean;
  aliveEnemyCount: number;
  hasEliteOrBoss: boolean;
}

export interface FifthSlotGambitDecisionV2 {
  shouldTrigger: boolean;
  swapFramesCost: number;
  consumeOneCharge: boolean;
  nextChargesRemaining: number | null;
  reason: string;
}

export function evaluateFifthSlotGambitTickV2(
  mount: ResolvedOskillMountV2 | null,
  state: FifthSlotGambitRuntimeStateV2
): FifthSlotGambitDecisionV2 {
  if (!mount || !mount.eligibleToActivate) {
    return {
      shouldTrigger: false,
      swapFramesCost: 0,
      consumeOneCharge: false,
      nextChargesRemaining: mount?.curCharges ?? null,
      reason: mount?.ineligibleReason || '未挂载可用第5槽 oskill',
    };
  }

  const { spec } = mount;
  if (spec.isChargeBased && (mount.curCharges ?? 0) <= 0) {
    return {
      shouldTrigger: false,
      swapFramesCost: 0,
      consumeOneCharge: false,
      nextChargesRemaining: 0,
      reason: '聚气已耗尽',
    };
  }

  const cdTicks = spec.combatSkill?.cooldownTicks || 25;
  if (state.currentTick - state.lastOskillCastTick < cdTicks) {
    return {
      shouldTrigger: false,
      swapFramesCost: 0,
      consumeOneCharge: false,
      nextChargesRemaining: mount.curCharges,
      reason: '第5槽技能冷却中',
    };
  }

  let trigger = false;
  let reason = '';

  switch (spec.gambitCategory) {
    case 'buff_ward':
      if (state.activeBuffRemainingTicks <= 0) {
        trigger = true;
        reason = '增益结界断档自动续杯';
      }
      break;
    case 'tactical_zone':
      if (
        state.activeZoneRemainingTicks <= 0 &&
        (state.hasEliteOrBoss || state.aliveEnemyCount >= 2)
      ) {
        trigger = true;
        reason = '迎战精英/多目标铺设战术圣印';
      }
      break;
    case 'cross_summon':
      if (!state.crossSummonAlive) {
        trigger = true;
        reason = '跨职统御召唤物缺员自动补招';
      }
      break;
    case 'blink_mobility':
      if (state.mercHpRatio <= 0.32 || state.heroUnderDanger) {
        trigger = true;
        reason = '濒危相位牵引/闪现脱困';
      }
      break;
    case 'active_combat':
      if (
        (spec.id === 'oskill_chaos_whirlwind' && state.aliveEnemyCount >= 1) ||
        (spec.id === 'oskill_vampire_meteor' && (state.hasEliteOrBoss || state.aliveEnemyCount >= 3))
      ) {
        trigger = true;
        reason = '跨职主攻满足战术条件切入输出循环';
      }
      break;
  }

  if (!trigger) {
    return {
      shouldTrigger: false,
      swapFramesCost: 0,
      consumeOneCharge: false,
      nextChargesRemaining: mount.curCharges,
      reason: '等待战术触发阈值',
    };
  }

  const consumeOneCharge = Boolean(spec.isChargeBased);
  const nextChargesRemaining =
    consumeOneCharge && mount.curCharges !== null ? Math.max(0, mount.curCharges - 1) : mount.curCharges;

  return {
    shouldTrigger: true,
    swapFramesCost: mount.swapFramePenalty,
    consumeOneCharge,
    nextChargesRemaining,
    reason,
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
