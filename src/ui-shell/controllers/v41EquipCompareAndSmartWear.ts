/**
 * PerpetualDusk V4.1 · Live Equipped Stat Comparison, Smart 2H/1H/Stash Equip Orchestrator,
 * Build-Aware Auto-Equip Evaluator & Progressive Disclosure Helpers
 */

import {
  ALL_90_ITEM_BASES_V41,
  ALL_RELIC_DEFINITIONS_V41,
  BAG_CAPACITY_V41,
  compileLoadoutToBattleWorldV4,
  compareMercSlotCandidateV41,
  computeItemEffectiveReqsAndPermV41,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  HERO_SLOT_LABELS_ZH_V41,
  isValuableRunewordBaseV41,
  MERC_SLOT_LABELS_ZH_V41,
  type CompiledLoadoutSnapshotV41,
  type EquipmentInstanceV41,
  type HeroEquipSlotV41,
  type ItemBaseCategoryV41,
  type ItemBaseDefinitionV41,
  type MercEquipSlotV41,
  type RelicCatalogDefinitionV41,
  type V41LiveSession,
} from '../../core-sim';
import { showToast } from './hudAndViewsController';
import { escHtmlV41, rarityTextClassV41 } from './v41ItemFormatterZh';

const CASTER_MASTERIES = new Set(['1A', '1B', '2A', '2B', '3A', '3B', '5A', '6A', '8A']);

const PREFERRED_WEAPON_CATS_BY_MASTERY: Readonly<Record<string, readonly ItemBaseCategoryV41[]>> = {
  '1A': ['wand', 'staff', 'caster_focus'],
  '1B': ['wand', 'staff', 'caster_focus'],
  '2A': ['wand', 'staff', 'caster_focus'],
  '2B': ['wand', 'dagger', 'caster_focus'],
  '3A': ['staff', 'caster_focus'],
  '3B': ['staff', 'caster_focus'],
  '4A': ['one_hand_sword', 'one_hand_axe'],
  '4B': ['one_hand_axe', 'two_hand_sword', 'two_hand_mace'],
  '4C': ['two_hand_sword', 'two_hand_mace', 'polearm'],
  '5A': ['scepter', 'light_shield', 'tower_shield'],
  '5B': ['scepter', 'one_hand_sword', 'round_shield', 'tower_shield'],
  '6A': ['claw', 'dagger', 'caster_focus'],
  '6B': ['claw', 'iron_boot', 'light_boot'],
  '7A': ['bow', 'heavy_crossbow', 'hand_crossbow', 'quiver'],
  '7B': ['javelin', 'throwing_knife', 'throwing_axe'],
  '8A': ['staff', 'wand', 'spirit_crown'],
  '8B': ['two_hand_mace', 'polearm', 'spirit_crown'],
  '8C': ['staff', 'bow', 'spirit_crown'],
};

const ERROR_CODE_ZH: Readonly<Record<string, string>> = {
  BAG_CAPACITY_FULL: `随身背包已满 (${BAG_CAPACITY_V41}/${BAG_CAPACITY_V41})，请先点击「全部入库」或清理杂物`,
  INSUFFICIENT_WALLET: '通货或材料不足，无法执行该操作',
  INSUFFICIENT_GOLD: '金币不足',
  INSUFFICIENT_GEMS: '背包材料库中缺少对应宝石',
  INSUFFICIENT_RUNES: '背包材料库中缺少对应符文',
  SATCHEL_REQ_LEVEL_UNMET: '角色当前等级尚未达到该圣物的佩挂门槛（破免契石需 Lv.60 地狱难度）',
  SATCHEL_CAPACITY_EXCEEDED: '圣物匣剩余格数不足（首通噩梦扩容至 6 格，首通地狱满编 9 格）',
  SUNDER_RELIC_LIMIT_EXCEEDED: '最多同时佩挂 2 枚不同元素的破免契石',
  RELIC_FAMILY_CAP_EXCEEDED: '同类圣物已达携带上限，请先取下旧圣物',
  TWO_HAND_OFFHAND_CONFLICT: '双手武器与当前副手装备冲突，请先腾出背包空位以自动卸下副手',
  UNARMED_SHIELD_UNAUTHORIZED: '当前流派不支持空主手单持盾牌，请保持主手装备武器',
  DUAL_CROSSBOW_UNAUTHORIZED: '仅逐风游侠「穿云箭术」流派支持双持手弩',
  ILLEGAL_DUAL_THROWING_PAIR: '双持投掷武器须为同类型双飞刀或双飞斧',
  DUPLICATE_UNIQUE_FACET_FAMILY: '同系独特彩虹刻面宝珠全身限嵌 1 颗',
  ITEM_LOCKED: '该装备处于 🔒 锁定保护状态，请先解锁后再拆解',
  SOCKETED_ITEM_REQUIRES_CONFIRM: '该装备孔内含有宝石/符文/宝珠，请先前往祭坛无损清孔 (W06)',
  ITEM_CORRUPTED_LOCKED: '已瓦尔腐化的装备词缀与孔位已永久封死',
  RUNEWORD_SOCKETS_LOCKED: '已激活符文之语的装备需先在祭坛使用 R08 洗白清孔 (W06)',
  ALREADY_AT_MAX_SOCKETS: '该装备已达到当前品质允许的最大孔数',
  NO_EMPTY_SOCKET: '该装备没有空余镶孔，请先前往祭坛打孔 (W04) 或清孔 (W06)',
  NO_ITEMS_TO_DEPOSIT: '随身背包内没有可入库的未锁定装备',
};

export function translateV41ErrorCodeZh(code?: string): string {
  if (!code) return '操作未生效';
  return ERROR_CODE_ZH[code] ?? `操作受阻 (${code})`;
}

export function computeTrueEffectiveReqLevelV41(item: EquipmentInstanceV41): number {
  return computeItemEffectiveReqsAndPermV41(item, FORMAL_CATALOG_V41).effectiveReqLevel;
}

function isBowQuiverCompatible(mhBase?: ItemBaseDefinitionV41, ohBase?: ItemBaseDefinitionV41): boolean {
  if (!mhBase || !ohBase) return true;
  if (!mhBase.twoHanded) return true;
  return (mhBase.category === 'bow' || mhBase.category === 'heavy_crossbow') && ohBase.category === 'quiver';
}

function buildSimulatedEquippedMap(
  currentEquipped: Partial<Readonly<Record<HeroEquipSlotV41, EquipmentInstanceV41>>>,
  candidate: EquipmentInstanceV41,
  targetSlot: HeroEquipSlotV41,
): {
  readonly nextEquipped: Partial<Record<HeroEquipSlotV41, EquipmentInstanceV41>>;
  readonly displacedExtraSlot: HeroEquipSlotV41 | null;
} {
  const next: Partial<Record<HeroEquipSlotV41, EquipmentInstanceV41>> = { ...currentEquipped, [targetSlot]: candidate };
  const candBase = FORMAL_CATALOG_V41.getBaseById(candidate.baseId);
  let displacedExtraSlot: HeroEquipSlotV41 | null = null;

  if (targetSlot === 'mainHand' && candBase?.twoHanded && next.offHand) {
    const ohBase = FORMAL_CATALOG_V41.getBaseById(next.offHand.baseId);
    if (!isBowQuiverCompatible(candBase, ohBase)) {
      delete next.offHand;
      displacedExtraSlot = 'offHand';
    }
  } else if (targetSlot === 'offHand' && next.mainHand) {
    const mhBase = FORMAL_CATALOG_V41.getBaseById(next.mainHand.baseId);
    if (mhBase?.twoHanded && !isBowQuiverCompatible(mhBase, candBase)) {
      delete next.mainHand;
      displacedExtraSlot = 'mainHand';
    }
  }
  return { nextEquipped: next, displacedExtraSlot };
}

function sumVec(v: readonly number[], start = 0, end = v.length - 1): number {
  let s = 0;
  for (let i = start; i <= end; i++) s += v[i] ?? 0;
  return s;
}

function formatDeltaBadge(label: string, delta: number, unit = '', decimals = 0): string {
  if (Math.abs(delta) < (decimals > 0 ? 0.05 : 0.5)) return '';
  const up = delta > 0;
  const valTxt = decimals > 0 ? Math.abs(delta).toFixed(decimals) : String(Math.round(Math.abs(delta)));
  const sign = up ? '+' : '-';
  const cls = up
    ? 'text-emerald-300 bg-emerald-950/60 border-emerald-700/60'
    : 'text-rose-300 bg-rose-950/60 border-rose-700/60';
  return `<span class="px-1.5 py-0.5 rounded border text-[10px] mono-num ${cls}">${up ? '▲' : '▼'} ${escHtmlV41(label)} ${sign}${valTxt}${unit}</span>`;
}

function collectSnapshotDeltas(before: CompiledLoadoutSnapshotV41, after: CompiledLoadoutSnapshotV41): string[] {
  const badges: string[] = [];
  const mhBefore = (before.mainHandCarrier?.effectivePhys ?? 0) + sumVec(before.mainHandCarrier?.localFlat ?? [0, 0, 0, 0, 0, 0]);
  const mhAfter = (after.mainHandCarrier?.effectivePhys ?? 0) + sumVec(after.mainHandCarrier?.localFlat ?? [0, 0, 0, 0, 0, 0]);
  const spellBefore = sumVec(before.spellAddedFlat);
  const spellAfter = sumVec(after.spellAddedFlat);
  const incBefore = Math.max(...before.globalIncByElement) * 100;
  const incAfter = Math.max(...after.globalIncByElement) * 100;
  const resBefore = sumVec(before.uncappedResistances, 1, 4);
  const resAfter = sumVec(after.uncappedResistances, 1, 4);
  const iasBefore = before.globalIasPct + (before.mainHandCarrier?.localIasPct ?? 0);
  const iasAfter = after.globalIasPct + (after.mainHandCarrier?.localIasPct ?? 0);

  const pushIf = (b: string) => { if (b) badges.push(b); };
  pushIf(formatDeltaBadge('兵刃基伤', mhAfter - mhBefore));
  pushIf(formatDeltaBadge('法术点伤', spellAfter - spellBefore));
  pushIf(formatDeltaBadge('伤害加成', incAfter - incBefore, '%'));
  pushIf(formatDeltaBadge('主修技能', after.softSkills.allSkills - before.softSkills.allSkills, '级'));
  pushIf(formatDeltaBadge('生命', after.maxLife - before.maxLife));
  pushIf(formatDeltaBadge('法力', after.maxMana - before.maxMana));
  pushIf(formatDeltaBadge('护甲', after.liveArmor - before.liveArmor));
  pushIf(formatDeltaBadge('四抗总和', resAfter - resBefore, '%'));
  pushIf(formatDeltaBadge('攻速', iasAfter - iasBefore, '%'));
  pushIf(formatDeltaBadge('施法', after.globalFcrPct - before.globalFcrPct, '%'));
  pushIf(formatDeltaBadge('移速', after.moveSpeedPct - before.moveSpeedPct, '%'));
  pushIf(formatDeltaBadge('物减', (after.physDrPct - before.physDrPct) * 100, '%'));
  return badges;
}

export function renderEquippedComparisonHtmlV41(params: {
  readonly v41: V41LiveSession;
  readonly item: EquipmentInstanceV41;
  readonly location: 'bag' | 'stash' | 'hero' | 'merc';
  readonly actor?: 'hero' | 'merc';
  readonly compact?: boolean;
}): string {
  const { v41, item, location, compact = false } = params;
  if (location === 'hero' || location === 'merc') return '';
  const sess = v41.getSession();
  const base = FORMAL_CATALOG_V41.getBaseById(item.baseId);
  if (!base) return '';

  // Mercenary comparison block when viewing Merc tab (or if item is merc-only)
  if ((params.actor === 'merc' && (base.allowedMercSlots?.length ?? 0) > 0) || (base.allowedHeroSlots.length === 0 && (base.allowedMercSlots?.length ?? 0) > 0)) {
    const ms = base.allowedMercSlots![0];
    const curMercEq = sess.mercEquippedBySlot[ms];
    const diff = compareMercSlotCandidateV41({
      mercLevel: sess.build.level,
      mercEquippedBySlot: sess.mercEquippedBySlot,
      targetSlot: ms,
      candidate: item,
    });
    const curTitle = curMercEq ? formatEquipmentDisplayNameV41(curMercEq, FORMAL_CATALOG_V41) : '未穿戴（空槽）';
    const badges = [
      formatDeltaBadge('随从秒伤', diff.deltaDps),
      formatDeltaBadge('随从护甲', diff.deltaArmor),
      formatDeltaBadge('随从生命', diff.deltaLife),
    ].filter(Boolean);
    return `<div class="mt-2 pt-2 border-t border-stone-800 text-left space-y-1 text-[11px]">
      <div class="text-teal-200 font-semibold">对比随从【${escHtmlV41(MERC_SLOT_LABELS_ZH_V41[ms])}】：<span class="${curMercEq ? rarityTextClassV41(curMercEq.rarity) : 'text-stone-400'}">${escHtmlV41(curTitle)}</span></div>
      <div class="flex flex-wrap gap-1">${badges.length > 0 ? badges.join('') : '<span class="text-stone-500">穿戴后随从面板无明显数值变化</span>'}</div>
    </div>`;
  }

  if (base.allowedHeroSlots.length === 0) return '';
  const beforeSnap = v41.getCompiledLoadout();
  const slotsToShow = compact ? [base.allowedHeroSlots[0]] : base.allowedHeroSlots;

  const rowsHtml = slotsToShow.map((slot) => {
    const curEq = sess.equippedBySlot[slot];
    const { nextEquipped, displacedExtraSlot } = buildSimulatedEquippedMap(sess.equippedBySlot, item, slot);
    const afterSnap = compileLoadoutToBattleWorldV4({
      build: sess.build,
      equippedBySlot: nextEquipped,
      mercEquippedBySlot: sess.mercEquippedBySlot,
      relicSatchel: sess.relicSatchel,
      catalog: FORMAL_CATALOG_V41,
    });
    const slotDiag = afterSnap.heroWear.bySlot[slot];
    const isUnmet = slotDiag?.status === 'disabled_unmet_req';
    const unmetParts: string[] = [];
    if (isUnmet && slotDiag) {
      if (slotDiag.missingLevel > 0) unmetParts.push(`差等级 ${slotDiag.missingLevel} (需Lv.${slotDiag.effectiveReqLevel})`);
      if (slotDiag.missingStats.str > 0) unmetParts.push(`差力量 ${slotDiag.missingStats.str}`);
      if (slotDiag.missingStats.dex > 0) unmetParts.push(`差敏捷 ${slotDiag.missingStats.dex}`);
      if (slotDiag.missingStats.ene > 0) unmetParts.push(`差精力 ${slotDiag.missingStats.ene}`);
    }

    const extraDisplacedItem = displacedExtraSlot ? sess.equippedBySlot[displacedExtraSlot] : undefined;
    const curLabel = curEq
      ? `<span class="${rarityTextClassV41(curEq.rarity)} font-semibold">${escHtmlV41(formatEquipmentDisplayNameV41(curEq, FORMAL_CATALOG_V41))}</span>` +
        (extraDisplacedItem ? ` <span class="text-stone-400">+ 卸下${escHtmlV41(HERO_SLOT_LABELS_ZH_V41[displacedExtraSlot!])}《${escHtmlV41(formatEquipmentDisplayNameV41(extraDisplacedItem, FORMAL_CATALOG_V41))}》</span>` : '')
      : '<span class="text-stone-400">当前空槽（直接净增益）</span>';

    if (isUnmet) {
      return `<div class="p-2 rounded bg-red-950/30 border border-red-700/50 space-y-1">
        <div class="text-[11px] text-stone-300">对比在身【${escHtmlV41(HERO_SLOT_LABELS_ZH_V41[slot])}】：${curLabel}</div>
        <div class="text-[11px] text-red-300 font-semibold">⚠ 暂未达穿戴门槛：${escHtmlV41(unmetParts.join(' · '))}</div>
      </div>`;
    }

    const deltas = collectSnapshotDeltas(beforeSnap, afterSnap);
    const newlyDis = afterSnap.heroWear.disabledSlots.filter((s) => s !== slot && !beforeSnap.heroWear.disabledSlots.includes(s));
    const disWarn = newlyDis.length > 0
      ? `<div class="text-[10px] text-amber-300">⚠ 卸下旧装属性后将导致【${newlyDis.map((s) => HERO_SLOT_LABELS_ZH_V41[s]).join('、')}】属性不足失活</div>`
      : '';

    return `<div class="p-2 rounded bg-[#100d0a] border border-[#362c20] space-y-1">
      <div class="text-[11px] text-stone-300 truncate">对比在身【${escHtmlV41(HERO_SLOT_LABELS_ZH_V41[slot])}】：${curLabel}</div>
      <div class="flex flex-wrap gap-1">${deltas.length > 0 ? deltas.join('') : '<span class="text-[10px] text-stone-500">核心攻防面板持平（可留意孔位、锻造潜能或触发词条差异）</span>'}</div>
      ${disWarn}
    </div>`;
  }).join('');

  return `<div class="mt-2 pt-2 border-t border-stone-800 text-left space-y-1.5">
    <div class="text-[11px] font-bold text-amber-200/90">⚖ 与当前在身装备属性对比</div>
    ${rowsHtml}
  </div>`;
}

export async function executeSmartHeroEquipV41(
  v41: V41LiveSession,
  itemUid: string,
  targetSlot: HeroEquipSlotV41,
): Promise<boolean> {
  let sess = v41.getSession();
  const inBag = sess.inventory.find((x) => x.itemUid === itemUid);
  const inStash = !inBag ? (sess.stash ?? []).find((x) => x.itemUid === itemUid) : undefined;
  const candidate = inBag ?? inStash;
  if (!candidate) {
    showToast('未找到目标装备', 'warn');
    return false;
  }

  // Pre-validate wear requirements so beginners never accidentally equip a disabled 0-stat weapon!
  const { nextEquipped, displacedExtraSlot } = buildSimulatedEquippedMap(sess.equippedBySlot, candidate, targetSlot);
  const simSnap = compileLoadoutToBattleWorldV4({
    build: sess.build,
    equippedBySlot: nextEquipped,
    mercEquippedBySlot: sess.mercEquippedBySlot,
    relicSatchel: sess.relicSatchel,
    catalog: FORMAL_CATALOG_V41,
  });
  const candDiag = simSnap.heroWear.bySlot[targetSlot];
  if (candDiag?.status === 'disabled_unmet_req') {
    const reasons: string[] = [];
    if (candDiag.missingLevel > 0) reasons.push(`需等级 ${candDiag.effectiveReqLevel} (当前 Lv.${sess.build.level})`);
    if (candDiag.missingStats.str > 0) reasons.push(`还差力量 ${candDiag.missingStats.str}`);
    if (candDiag.missingStats.dex > 0) reasons.push(`还差敏捷 ${candDiag.missingStats.dex}`);
    if (candDiag.missingStats.ene > 0) reasons.push(`还差精力 ${candDiag.missingStats.ene}`);
    showToast(`暂未满足穿戴条件：${reasons.join('，')}`, 'warn');
    return false;
  }

  // Step 1: If equipping directly from Shared Stash, withdraw to bag first
  if (inStash) {
    if (sess.inventory.length >= BAG_CAPACITY_V41) {
      showToast(translateV41ErrorCodeZh('BAG_CAPACITY_FULL'), 'warn');
      return false;
    }
    const wd = await v41.commitIntent({ kind: 'withdraw_stash_v41', expectedRev: sess.rev, itemUid });
    if (!wd.ok) {
      showToast(translateV41ErrorCodeZh(wd.errorCode), 'warn');
      return false;
    }
    sess = v41.getSession();
  }

  // Step 2: If 2H <-> 1H+Shield conflict exists, automatically unequip the conflicting extra slot first
  if (displacedExtraSlot && sess.equippedBySlot[displacedExtraSlot]) {
    if (sess.inventory.length >= BAG_CAPACITY_V41) {
      showToast(`双手/副手切换需额外腾出 1 格背包空位（当前 ${sess.inventory.length}/${BAG_CAPACITY_V41}）`, 'warn');
      return false;
    }
    const un = await v41.commitIntent({
      kind: 'unequip_hero_slot',
      expectedRev: sess.rev,
      slot: displacedExtraSlot,
      confirmDisableRisk: true,
    });
    if (!un.ok) {
      showToast(translateV41ErrorCodeZh(un.errorCode), 'warn');
      return false;
    }
    sess = v41.getSession();
  }

  const res = await v41.commitIntent({
    kind: 'equip_hero_item',
    expectedRev: sess.rev,
    itemUid,
    targetSlot,
    confirmDisableRisk: true,
  });
  if (!res.ok) {
    showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
    return false;
  }
  return true;
}

function scoreLoadoutUtilityForBuild(v41: V41LiveSession, snap: CompiledLoadoutSnapshotV41): number {
  const sess = v41.getSession();
  const mas = sess.build.primaryMasteryId;
  const isCaster = CASTER_MASTERIES.has(mas);
  const prefCats = PREFERRED_WEAPON_CATS_BY_MASTERY[mas] ?? [];
  const mhCat = snap.mainHandCarrier?.category as ItemBaseCategoryV41 | undefined;
  const weaponFitBonus = mhCat && prefCats.includes(mhCat) ? 1.18 : 1.0;

  const mhPhys = ((snap.mainHandCarrier?.effectivePhys ?? 0) + sumVec(snap.mainHandCarrier?.localFlat ?? [0, 0, 0, 0, 0, 0])) * weaponFitBonus;
  const spellFlat = sumVec(snap.spellAddedFlat);
  const incPeak = Math.max(...snap.globalIncByElement) * 100;
  const offense = isCaster
    ? spellFlat * 3.4 + incPeak * 2.2 + snap.globalFcrPct * 1.8 + mhPhys * 0.45
    : mhPhys * 2.5 + incPeak * 2.0 + (snap.globalIasPct + (snap.mainHandCarrier?.localIasPct ?? 0)) * 1.7 + spellFlat * 0.6;
  const defense =
    snap.maxLife * 0.85 +
    snap.maxMana * (isCaster ? 0.45 : 0.2) +
    snap.liveArmor * 0.32 +
    sumVec(snap.effectiveResistances, 1, 4) * 1.6 +
    snap.physDrPct * 350;
  const skills = snap.softSkills.allSkills * 55 + Object.values(snap.activeSetCounts).reduce((a, c) => a + (c >= 3 ? 110 : c >= 2 ? 50 : 0), 0);
  return offense + defense + skills;
}

export function countV41BagAutoEquipUpgrades(v41: V41LiveSession | null): number {
  if (!v41) return 0;
  const sess = v41.getSession();
  const baseSnap = v41.getCompiledLoadout();
  if (baseSnap.heroWear.disabledSlots.length > 0) return 0;
  const baseScore = scoreLoadoutUtilityForBuild(v41, baseSnap);
  const upgradedSlots = new Set<HeroEquipSlotV41>();

  for (const it of sess.inventory) {
    if (it.locked && it.rarity === 'normal') continue;
    if (isValuableRunewordBaseV41(it)) continue;
    const b = FORMAL_CATALOG_V41.getBaseById(it.baseId);
    if (!b || b.allowedHeroSlots.length === 0) continue;
    for (const slot of b.allowedHeroSlots) {
      if (upgradedSlots.has(slot)) continue;
      const dry = v41.dryRunIntent({ kind: 'equip_hero_item', expectedRev: sess.rev, itemUid: it.itemUid, targetSlot: slot });
      if (dry.ok && dry.compiledLoadout.heroWear.disabledSlots.length === 0) {
        if (scoreLoadoutUtilityForBuild(v41, dry.compiledLoadout) > baseScore + 4) {
          upgradedSlots.add(slot);
          break;
        }
      }
    }
  }
  return upgradedSlots.size;
}

export async function autoEquipBestFromV41BagSmart(v41: V41LiveSession): Promise<number> {
  let equippedCount = 0;
  let guard = 0;
  while (guard++ < 12) {
    const sess = v41.getSession();
    const curSnap = v41.getCompiledLoadout();
    const curScore = scoreLoadoutUtilityForBuild(v41, curSnap);
    let bestPick: { uid: string; slot: HeroEquipSlotV41; gain: number } | null = null;

    for (const it of sess.inventory) {
      if (isValuableRunewordBaseV41(it)) continue;
      const b = FORMAL_CATALOG_V41.getBaseById(it.baseId);
      if (!b || b.allowedHeroSlots.length === 0) continue;
      for (const slot of b.allowedHeroSlots) {
        const dry = v41.dryRunIntent({ kind: 'equip_hero_item', expectedRev: sess.rev, itemUid: it.itemUid, targetSlot: slot });
        if (!dry.ok || dry.compiledLoadout.heroWear.disabledSlots.length > 0) continue;
        const gain = scoreLoadoutUtilityForBuild(v41, dry.compiledLoadout) - curScore;
        if (gain > 4 && (!bestPick || gain > bestPick.gain)) {
          bestPick = { uid: it.itemUid, slot, gain };
        }
      }
    }
    if (!bestPick) break;
    const res = await v41.commitIntent({
      kind: 'equip_hero_item',
      expectedRev: sess.rev,
      itemUid: bestPick.uid,
      targetSlot: bestPick.slot,
    });
    if (!res.ok) break;
    equippedCount++;
  }
  showToast(
    equippedCount > 0
      ? `⚡ 已按当前流派择优换装 ${equippedCount} 件（自动保留全部 ≥2 孔符语底材）！`
      : '当前背包内暂无比身上更优且满足穿戴条件的装备',
    equippedCount > 0 ? 'gold' : 'info',
  );
  return equippedCount;
}

export function getProgressiveVendorBasesForHeroV41(v41: V41LiveSession): {
  readonly recommended: readonly ItemBaseDefinitionV41[];
  readonly others: readonly ItemBaseDefinitionV41[];
} {
  const sess = v41.getSession();
  const lvl = sess.build.level;
  const diff = sess.difficulty;
  const prefCats = new Set<string>([
    ...(PREFERRED_WEAPON_CATS_BY_MASTERY[sess.build.primaryMasteryId] ?? []),
    'body_armor',
    'helm',
    'light_boot',
  ]);
  const maxVisibleTierRank = diff === 'normal' && lvl < 28 ? 1 : diff === 'nightmare' && lvl < 55 ? 2 : 3;
  const tierRank = (t: string) => (t === 'elite' ? 3 : t === 'exceptional' ? 2 : 1);

  const visible = ALL_90_ITEM_BASES_V41.filter(
    (b) => (b.maxSockets >= 2 || b.tier === 'normal') && tierRank(b.tier) <= maxVisibleTierRank,
  );
  const recommended = visible
    .filter((b) => b.maxSockets >= 2 && b.reqLevel <= lvl + 4 && prefCats.has(b.category))
    .sort((a, b) => Math.abs(lvl - a.reqLevel) - Math.abs(lvl - b.reqLevel));
  const recIds = new Set(recommended.map((b) => b.baseId));
  const others = visible
    .filter((b) => !recIds.has(b.baseId))
    .sort((a, b) => a.reqLevel - b.reqLevel);
  return { recommended, others };
}

export function getProgressiveRelicsForHeroV41(v41: V41LiveSession): {
  readonly wearNow: readonly RelicCatalogDefinitionV41[];
  readonly lockedFuture: readonly RelicCatalogDefinitionV41[];
} {
  const lvl = v41.getSession().build.level;
  const sorted = [...ALL_RELIC_DEFINITIONS_V41].sort((a, b) => a.reqLevel - b.reqLevel);
  return {
    wearNow: sorted.filter((r) => r.reqLevel <= lvl),
    lockedFuture: sorted.filter((r) => r.reqLevel > lvl),
  };
}
