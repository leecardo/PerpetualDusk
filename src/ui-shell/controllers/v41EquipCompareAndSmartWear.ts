/**
 * PerpetualDusk V4.1 / V4.3 · Live Equipped Stat Comparison, Cap/Overflow Badges,
 * Smart 2H/1H/Stash Equip Orchestrator, Marginal Effective Auto-Equip Evaluator & Progressive Disclosure Helpers
 */

import {
  ALL_90_ITEM_BASES_V41,
  BAG_CAPACITY_V41,
  canClassEquipBaseInHeroSlotV43,
  compareMercSlotCandidateV41,
  computeItemEffectiveReqsAndPermV41,
  createEquipmentEvaluatorV41,
  evaluateEffectiveClawBodyPhysV43,
  evaluateLoadoutCapWarningsV43,
  filterComparisonCapWarningsV43,
  FORMAL_CATALOG_V41,
  formatEquipmentDisplayNameV41,
  HERO_EQUIP_SLOTS_V41,
  HERO_SLOT_LABELS_ZH_V41,
  isValuableRunewordBaseV41,
  MERC_SLOT_LABELS_ZH_V41,
  UNIFIED_CRIT_CHANCE_CAP_V43,
  type CapOverflowWarningV43,
  type ClassIdV4,
  type CompiledLoadoutSnapshotV41,
  type EquipmentInstanceV41,
  type HeroEquipSlotV41,
  type ItemBaseCategoryV41,
  type ItemBaseDefinitionV41,
  type V41LiveSession,
} from '../../core-sim';
import { hasPendingV41SettlementsV4, waitForV41SettlementDrainV4 } from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { showToast } from './hudAndViewsController';
import { escHtmlV41, rarityTextClassV41 } from './v41ItemFormatterZh';
import { renderHonestL3ComparisonSectionHtmlV44 } from './v44InventoryDecisionUi';
import { renderComparisonTriggerDeltaHtmlV48 } from './v48TriggerInspectAndContribUi';

const PREFERRED_WEAPON_CATS_BY_MASTERY: Readonly<Record<string, readonly ItemBaseCategoryV41[]>> = {
  '1A': ['wand', 'staff', 'caster_focus'],
  '1B': ['wand', 'staff', 'caster_focus'],
  '2A': ['wand', 'staff', 'caster_focus'],
  '2B': ['wand', 'dagger', 'caster_focus'],
  '2C': ['wand', 'staff', 'caster_focus'],
  '3A': ['staff', 'caster_focus'],
  '3B': ['staff', 'caster_focus'],
  '4A': ['one_hand_sword', 'one_hand_axe'],
  '4B': ['one_hand_axe', 'two_hand_sword', 'two_hand_mace'],
  '4C': ['two_hand_sword', 'two_hand_mace', 'polearm'],
  '5A': ['scepter', 'light_shield', 'tower_shield'],
  '5B': ['scepter', 'one_hand_sword', 'round_shield', 'tower_shield'],
  '5C': ['scepter', 'wand', 'round_shield', 'light_shield'],
  '6A': ['claw', 'dagger', 'caster_focus'],
  '6B': ['claw', 'iron_boot', 'light_boot'],
  '6C': ['claw', 'dagger'],
  '7A': ['bow', 'heavy_crossbow', 'hand_crossbow', 'quiver'],
  '7B': ['javelin', 'throwing_knife', 'throwing_axe'],
  '8A': ['staff', 'wand', 'spirit_crown'],
  '8B': ['two_hand_mace', 'polearm', 'spirit_crown'],
  '8C': ['staff', 'bow', 'spirit_crown'],
};

const ERROR_CODE_ZH: Readonly<Record<string, string>> = {
  ITEM_NOT_FOUND: '找不到所选装备，请刷新列表后重试',
  REV_CONFLICT: '存档发生冲突，请重新载入后重试',
  STALE_REV: '装备状态已更新，请重新确认',
  EXPECTED_REV_MISMATCH: '装备状态已更新，请重新确认',
  BAG_CAPACITY_FULL: `本次操作需要额外背包空位（容量 ${BAG_CAPACITY_V41} 件），请先点击「全部入库」或清理杂物`,
  STASH_CAPACITY_FULL: '共享仓库已达500件，请先清理仓库后继续；已有装备不会自动删除',
  INSUFFICIENT_WALLET: '通货或材料不足，无法执行该操作',
  INSUFFICIENT_GOLD: '金币不足',
  INSUFFICIENT_GEMS: '背包材料库中缺少对应宝石',
  INSUFFICIENT_RUNES: '背包材料库中缺少对应符文',
  SATCHEL_REQ_LEVEL_UNMET: '角色当前等级尚未达到该圣物的佩挂门槛（破免契石需 Lv.60 地狱难度）',
  SATCHEL_CAPACITY_EXCEEDED: '圣物匣剩余格数不足（首通噩梦扩容至 6 格，首通地狱满编 9 格）',
  SUNDER_RELIC_LIMIT_EXCEEDED: '最多同时佩挂 2 枚不同元素的破免契石',
  RELIC_FAMILY_CAP_EXCEEDED: '同类圣物已达携带上限，请先取下旧圣物',
  RELIC_NOT_OWNED: '未持有该圣物，请先在征战中取得',
  TWO_HAND_OFFHAND_CONFLICT: '双手武器与副手装备冲突，请先换单手武器或腾出背包空位',
  UNARMED_SHIELD_UNAUTHORIZED: '当前流派不支持空主手单持盾牌，请先在主手装备单手武器',
  DUAL_CROSSBOW_UNAUTHORIZED: '仅逐风游侠「穿云箭术」流派支持双持手弩',
  ILLEGAL_DUAL_THROWING_PAIR: '双持投掷武器须为同类型双飞刀或双飞斧',
  OFFHAND_WEAPON_CLASS_FORBIDDEN: '当前职业不支持副手双持该类兵刃，副手请穿戴法器、盾牌或箭袋',
  OFFHAND_DUAL_PAIR_MISMATCH: '副手双持兵刃需主手同时装备同体系单手武器（不可空主手或配法杖双持）',
  WRONG_EQUIP_SLOT: '该装备不可穿戴于目标槽位',
  BUILD_SPEC_ILLEGAL: '当前专精或技能构筑配置不合法',
  DUPLICATE_UNIQUE_FACET_FAMILY: '同系独特彩虹刻面宝珠全身限嵌 1 颗',
  ITEM_LOCKED: '该装备处于 🔒 锁定保护状态，请先解锁后再拆解',
  SOCKETED_ITEM_REQUIRES_CONFIRM: '该装备孔内含有宝石/符文/宝珠，请先前往祭坛「清空镶孔」',
  SOCKETED_ITEM_REQUIRES_UNSOCKET_OR_CONFIRM: '装备内仍有镶嵌物，请先清空镶孔或确认销毁',
  ITEM_NOT_IN_STASH: '该装备已不在仓库中，请重新选择',
  ITEM_NOT_IN_INVENTORY: '该装备已不在背包中，请重新选择',
  DUPLICATE_SALVAGE_UID: '拆解列表中存在重复装备，请重新选择',
  EQUIPPED_ITEM_CANNOT_SALVAGE: '请先卸下装备再拆解',
  RARITY_NOT_FORGEABLE: '当前装备品质不支持此项锻造',
  NO_REROLLABLE_VALUE: '当前装备没有可重置的属性',
  W03_REQUIRES_MAGIC_BASE: '该工艺需要魔法品质底材',
  NATURAL_T0_INGREDIENT_FORBIDDEN: '天然 T0 装备不能用作该工艺的材料',
  W03_SOCKETS_MUST_BE_EMPTY: '请先清空底材的镶孔',
  SOCKETS_ALREADY_EMPTY: '装备镶孔已空，无需清理',
  INVALID_TARGET_SOCKETS: '目标孔数须高于现有孔数且不超过上限',
  UNKNOWN_BASE_ID: '底材不存在，请重新选择',
  UNKNOWN_GEM_ID: '宝石不存在，请重新选择',
  UNKNOWN_RUNE_ID: '符文不存在，请重新选择',
  JEWEL_NOT_IN_WALLET: '材料库中没有所选宝珠',
  NO_JEWELS_SELECTED: '未选择任何宝珠',
  JEWEL_LOCKED: '所选宝珠已锁定，请先解锁后再执行回收或重铸',
  REFORGE_REQUIRES_RARE_JEWEL: '仅支持重铸亮金宝珠，独特刻面不可重铸',
  JEWEL_FUSE_REQUIRES_3_RARE: '三合一重铸需提供 3 枚未锁定的亮金宝珠',
  RARITY_CANNOT_UPGRADE_TIER: '当前装备品质不支持底材升阶',
  ALREADY_MAX_TIER: '底材已达最高阶',
  ITEM_CORRUPTED_LOCKED: '已瓦尔腐化的装备词缀与孔位已永久封死',
  RUNEWORD_SOCKETS_LOCKED: '已激活符文之语的装备需先在祭坛使用奥特(R08)「清空镶孔」',
  ALREADY_AT_MAX_SOCKETS: '该装备已达到当前品质允许的最大孔数',
  NO_EMPTY_SOCKET: '该装备没有空余镶孔，请先前往祭坛「铁匠打孔」或「清空镶孔」',
  NO_ITEMS_TO_DEPOSIT: '随身背包内没有可入库的未锁定装备',
  QUIVER_REQUIRES_BOW_OR_XBOW: '箭袋仅可搭配猎弓或重弩穿戴',
  GEM_ALREADY_MAX_GRADE: '该宝石已达完美最高阶，无需继续合成',
  INSUFFICIENT_FP: '该装备剩余锻造潜能不足以完成本次精铸',
  AFFIX_ALREADY_MAX_TIER: '该词缀已达最高阶（T1 或天然 ★T0）',
  MAX_AFFIX_SLOTS_REACHED: '该装备词缀条数已达上限（4条）',
  AFFIX_MUTEX_CONFLICT: '与装备现有同互斥组词缀冲突',
  PREFIX_OR_SUFFIX_SLOTS_FULL: '该装备前缀或后缀槽位已满（最多 2 前缀 + 2 后缀）',
  ITEM_LEVEL_TOO_LOW_FOR_TIER: '该装备物品等级不足以解锁目标词缀阶位',
  NO_COMBINABLE_GEMS: '当前各色宝石超出预留余量的部分暂不足 3 颗，无需合并',
  NO_COMBINABLE_RUNES: '当前各阶符文扣除 2 枚保底余量后暂无可继续合阶项（中高阶符文需对应无瑕/完美宝石与粉尘）',
  STALE_PREVIEW_TOKEN: '祭坛报价已更新，请核对最新报价后再执行',
  CRIMSON_CONFIRM_REQUIRED: '不可逆高危工艺需先勾选红色二次确认框',
  RARITY_NOT_ELIGIBLE_FOR_W11: '仅魔法/亮金/手工橙装/特绿装备支持咒印直铸',
  AFFIX_NOT_IN_W11_POOL: '所选词缀不在当前咒印直铸池候选内',
  AFFIX_INCOMPATIBLE_WITH_BASE: '所选词缀不适配当前装备载体类型',
  AFFIX_ALREADY_PRESENT_USE_W01: '装备已拥有该词缀，咒印直铸只填空位不升旧词，请改用「附加/升阶词缀」',
  ITEM_LEVEL_TOO_LOW_FOR_W11_USE_W01: '装备物品等级不足该词缀 T3 准入门槛，请改用「附加/升阶词缀」从 T5 起铸',
};

export function renderCapOverflowBadgesHtmlV43(warnings: readonly CapOverflowWarningV43[]): string {
  if (!warnings || warnings.length === 0) return '';
  return warnings
    .map(
      (w) =>
        `<span data-v43-overflow-badge="${escHtmlV41(w.domain)}" class="inline-flex items-center px-1.5 py-0.5 rounded border border-amber-500/75 bg-amber-950/65 text-amber-300 text-[10px] mono-num font-semibold">⚠ ${escHtmlV41(w.badgeTextZh)}</span>`,
    )
    .join('');
}

export function renderActiveSessionCapBadgesCardHtmlV43(v41Override?: V41LiveSession | null): string {
  const g = globalThis as { PerpetualDuskV41?: { session?: V41LiveSession } };
  const v41 = v41Override ?? g.PerpetualDuskV41?.session;
  if (!v41) return '';
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const warnings = evaluateLoadoutCapWarningsV43(snap, sess.build);
  if (warnings.length === 0) return '';
  return `<div id="charOverflowCapBadgesStrip" class="col-span-2 p-2.5 rounded-lg bg-[#19130c] border border-amber-500/65 space-y-1.5">
    <div class="text-[11px] font-bold text-amber-200">⚠ 词缀上限与帧底线溢出预警（智能穿戴仅对未溢出有效边际增量计分）</div>
    <div class="flex flex-wrap gap-1.5">${renderCapOverflowBadgesHtmlV43(warnings)}</div>
  </div>`;
}

export function translateV41ErrorCodeZh(code?: string): string {
  if (!code) return '操作未生效';
  return Object.hasOwn(ERROR_CODE_ZH, code) ? ERROR_CODE_ZH[code] : '操作受阻，请刷新后重试';
}

export function computeTrueEffectiveReqLevelV41(item: EquipmentInstanceV41): number {
  return computeItemEffectiveReqsAndPermV41(item, FORMAL_CATALOG_V41).effectiveReqLevel;
}

export function describeHeroEquipBlockReasonZhV41(
  v41: V41LiveSession,
  item: EquipmentInstanceV41,
  targetSlot: HeroEquipSlotV41,
  existingPlan?: ReturnType<V41LiveSession['dryRunIntent']>,
): { readonly message: string; readonly badge: string } | null {
  const sess = v41.getSession();
  const plan = existingPlan ?? v41.dryRunIntent({
    kind: 'equip_hero_item', smartSwap: true, expectedRev: sess.rev, itemUid: item.itemUid, targetSlot,
  });
  if (!plan.candidateSession) {
    if (plan.errorCode === 'TWO_HAND_OFFHAND_CONFLICT' && targetSlot === 'offHand' && sess.equippedBySlot.mainHand) {
      const mhName = formatEquipmentDisplayNameV41(sess.equippedBySlot.mainHand, FORMAL_CATALOG_V41);
      return {
        message: `主手当前装备双手武器【${mhName}】，无法同时穿戴副手，请先在主手换上单手武器`,
        badge: '不可穿戴：主手为双手武器，需先换单手武器',
      };
    }
    if (plan.errorCode === 'UNARMED_SHIELD_UNAUTHORIZED') {
      return {
        message: '当前流派不支持空主手单持盾牌，请先在主手装备单手武器',
        badge: '不可穿戴：空主手不可持盾，需先装单手武器',
      };
    }
    const msg = translateV41ErrorCodeZh(plan.errorCode);
    return { message: msg, badge: `不可穿戴：${msg}` };
  }
  const candDiag = plan.compiledLoadout.heroWear.bySlot[targetSlot];
  if (candDiag?.status === 'disabled_unmet_req') {
    if (candDiag.customReasonZh) {
      const clean = candDiag.customReasonZh.replace(/^未生效：/, '');
      return { message: clean, badge: `不可穿戴：${clean}` };
    }
    const reasons: string[] = [];
    const shortParts: string[] = [];
    if (candDiag.missingLevel > 0) {
      reasons.push(`需等级 ${candDiag.effectiveReqLevel} (当前 Lv.${sess.build.level})`);
      shortParts.push(`需Lv.${candDiag.effectiveReqLevel}`);
    }
    for (const [k, label] of [['str', '力量'], ['dex', '敏捷'], ['vit', '体力'], ['ene', '精力']] as const) {
      if (candDiag.missingStats[k] > 0) {
        reasons.push(`还差${label} ${candDiag.missingStats[k]}`);
        shortParts.push(`差${label}${candDiag.missingStats[k]}`);
      }
    }
    const gap = shortParts.length > 0 ? `（${shortParts.join(' · ')}）` : '';
    return { message: `暂未满足穿戴条件：${reasons.join('，')}`, badge: `未达属性要求${gap}` };
  }
  const disabled = plan.newlyDisabledSlots ?? [];
  if (disabled.length > 0) {
    const slotsZh = disabled.map((s) => HERO_SLOT_LABELS_ZH_V41[s]).join('、');
    return {
      message: `换装后【${slotsZh}】将因属性不足而失效`,
      badge: `不可穿戴：换装会导致${slotsZh}失效`,
    };
  }
  return null;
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

function collectSnapshotDeltas(
  before: CompiledLoadoutSnapshotV41,
  after: CompiledLoadoutSnapshotV41,
  primaryClassId: ClassIdV4,
  heroLevel: number,
): string[] {
  const badges: string[] = [];
  const mhBefore = (before.mainHandCarrier?.actionBaseKind === 'W' ? before.mainHandCarrier.effectivePhys : 0) +
    sumVec(before.mainHandCarrier?.localFlat ?? [0, 0, 0, 0, 0, 0], 1);
  const mhAfter = (after.mainHandCarrier?.actionBaseKind === 'W' ? after.mainHandCarrier.effectivePhys : 0) +
    sumVec(after.mainHandCarrier?.localFlat ?? [0, 0, 0, 0, 0, 0], 1);
  const shBefore = (before.offHandCarrier?.actionBaseKind === 'B' ? before.offHandCarrier.effectivePhys : 0) +
    (before.offHandCarrier?.actionBaseKind === 'B' ? sumVec(before.offHandCarrier.localFlat, 1) : 0);
  const shAfter = (after.offHandCarrier?.actionBaseKind === 'B' ? after.offHandCarrier.effectivePhys : 0) +
    (after.offHandCarrier?.actionBaseKind === 'B' ? sumVec(after.offHandCarrier.localFlat, 1) : 0);
  const btBefore = (before.bootCarrier?.effectiveKickPhys ?? 0) + sumVec(before.bootCarrier?.localBootFlat ?? [0, 0, 0, 0, 0, 0], 1);
  const btAfter = (after.bootCarrier?.effectiveKickPhys ?? 0) + sumVec(after.bootCarrier?.localBootFlat ?? [0, 0, 0, 0, 0, 0], 1);
  const clawBefore = evaluateEffectiveClawBodyPhysV43(heroLevel, before.clawBodyScale, 0) + sumVec(before.clawBodyFlat);
  const clawAfter = evaluateEffectiveClawBodyPhysV43(heroLevel, after.clawBodyScale, 0) + sumVec(after.clawBodyFlat);

  const spellBefore = sumVec(before.spellAddedFlat);
  const spellAfter = sumVec(after.spellAddedFlat);
  const incBefore = Math.max(...before.globalIncByElement) * 100;
  const incAfter = Math.max(...after.globalIncByElement) * 100;
  const resBefore = sumVec(before.uncappedResistances, 1, 4);
  const resAfter = sumVec(after.uncappedResistances, 1, 4);
  const iasBefore = before.globalIasPct + (before.mainHandCarrier?.localIasPct ?? 0) + (before.bootCarrier?.localBootIasPct ?? 0);
  const iasAfter = after.globalIasPct + (after.mainHandCarrier?.localIasPct ?? 0) + (after.bootCarrier?.localBootIasPct ?? 0);
  const critCapPct = UNIFIED_CRIT_CHANCE_CAP_V43 * 100;
  const critBefore = Math.min(critCapPct, (0.05 + before.globalCritChance + (before.mainHandCarrier?.actionBaseKind === 'W' ? before.mainHandCarrier.localCritChance : 0)) * 100);
  const critAfter = Math.min(critCapPct, (0.05 + after.globalCritChance + (after.mainHandCarrier?.actionBaseKind === 'W' ? after.mainHandCarrier.localCritChance : 0)) * 100);

  const priSkBefore = (before.softSkills.allSkills ?? 0) + (before.softSkills.classSkills?.[primaryClassId] ?? 0);
  const priSkAfter = (after.softSkills.allSkills ?? 0) + (after.softSkills.classSkills?.[primaryClassId] ?? 0);
  const slotSkSum = (s: CompiledLoadoutSnapshotV41) =>
    (s.softSkills.primarySlotSoft?.T ?? 0) + (s.softSkills.primarySlotSoft?.P ?? 0) +
    (s.softSkills.primarySlotSoft?.Q ?? 0) + (s.softSkills.primarySlotSoft?.U ?? 0);
  const penBefore = sumVec(before.sourcePenetration);
  const penAfter = sumVec(after.sourcePenetration);
  const blkBefore = (before.offHandCarrier?.actionBaseKind === 'B' ? before.offHandCarrier.blockChance : 0) * 100;
  const blkAfter = (after.offHandCarrier?.actionBaseKind === 'B' ? after.offHandCarrier.blockChance : 0) * 100;

  const pushIf = (b: string) => { if (b) badges.push(b); };
  pushIf(formatDeltaBadge('兵刃基伤', mhAfter - mhBefore));
  pushIf(formatDeltaBadge('圣盾猛击', shAfter - shBefore));
  pushIf(formatDeltaBadge('战靴踢伤', btAfter - btBefore));
  pushIf(formatDeltaBadge('兽爪基伤', clawAfter - clawBefore));
  pushIf(formatDeltaBadge('法术点伤', spellAfter - spellBefore));
  pushIf(formatDeltaBadge('伤害加成', incAfter - incBefore, '%'));
  pushIf(formatDeltaBadge('暴击率', critAfter - critBefore, '%', 1));
  pushIf(formatDeltaBadge('暴击伤害', (after.globalCritMultiBonus - before.globalCritMultiBonus) * 100, '%'));
  pushIf(formatDeltaBadge('主修技能', priSkAfter - priSkBefore, '级'));
  pushIf(formatDeltaBadge('专精槽位', slotSkSum(after) - slotSkSum(before), '级'));
  pushIf(formatDeltaBadge('传承技艺', (after.softSkills.inheritanceSpecificSoft ?? 0) - (before.softSkills.inheritanceSpecificSoft ?? 0), '级'));
  pushIf(formatDeltaBadge('本源穿透', penAfter - penBefore, '%'));
  pushIf(formatDeltaBadge('生命', after.maxLife - before.maxLife));
  pushIf(formatDeltaBadge('法力', after.maxMana - before.maxMana));
  pushIf(formatDeltaBadge('击回', after.lifeOnHit - before.lifeOnHit));
  pushIf(formatDeltaBadge('吸血', after.lifeLeechPct - before.lifeLeechPct, '%', 1));
  pushIf(formatDeltaBadge('吸蓝', after.manaLeechPct - before.manaLeechPct, '%', 1));
  pushIf(formatDeltaBadge('护甲', after.liveArmor - before.liveArmor));
  pushIf(formatDeltaBadge('四抗总和', resAfter - resBefore, '%'));
  pushIf(formatDeltaBadge('格挡', blkAfter - blkBefore, '%'));
  pushIf(formatDeltaBadge('招架', (after.weaponParryChance - before.weaponParryChance) * 100, '%'));
  pushIf(formatDeltaBadge('法盾', (after.manaShieldRatio - before.manaShieldRatio) * 100, '%'));
  pushIf(formatDeltaBadge('攻速', iasAfter - iasBefore, '%'));
  pushIf(formatDeltaBadge('施法', after.globalFcrPct - before.globalFcrPct, '%'));
  pushIf(formatDeltaBadge('打击恢复', after.globalFhrPct - before.globalFhrPct, '%'));
  pushIf(formatDeltaBadge('召唤增伤', (after.summonDamageInc - before.summonDamageInc) * 100, '%'));
  pushIf(formatDeltaBadge('布设速度', after.deploySpeedPct - before.deploySpeedPct, '%'));
  pushIf(formatDeltaBadge('统御', after.commandPerm - before.commandPerm));
  pushIf(formatDeltaBadge('机关容量', after.constructCap - before.constructCap));
  pushIf(formatDeltaBadge('移速', after.moveSpeedPct - before.moveSpeedPct, '%'));
  pushIf(formatDeltaBadge('物减', (after.physDrPct - before.physDrPct) * 100, '%'));
  pushIf(formatDeltaBadge('寻宝', after.magicFindPct - before.magicFindPct, '%'));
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
    const mercTrigCmp = renderComparisonTriggerDeltaHtmlV48({ v41, candidate: item, targetSlot: ms, actor: 'merc' });
    return `<div class="mt-2 pt-2 border-t border-stone-800 text-left space-y-1 text-[11px]">
      <div class="text-teal-200 font-semibold">对比随从【${escHtmlV41(MERC_SLOT_LABELS_ZH_V41[ms])}】：<span class="${curMercEq ? rarityTextClassV41(curMercEq.rarity) : 'text-stone-400'}">${escHtmlV41(curTitle)}</span></div>
      <div class="flex flex-wrap gap-1">${badges.length > 0 ? badges.join('') : '<span class="text-stone-500">穿戴后随从面板无明显数值变化</span>'}</div>
      ${mercTrigCmp}
    </div>`;
  }

  if (base.allowedHeroSlots.length === 0) return '';
  const beforeSnap = v41.getCompiledLoadout();
  const classLegalSlots = base.allowedHeroSlots.filter((s) => canClassEquipBaseInHeroSlotV43(base, s, sess.build));
  const candidateSlots = classLegalSlots.length > 0 ? classLegalSlots : [base.allowedHeroSlots[0]];
  const slotsToShow = compact ? [candidateSlots[0]] : candidateSlots;
  const evalSlot = slotsToShow.length > 1 ? getEquipmentEvaluatorForSessionV41(v41)(item).bestSlot : null;
  const primarySlot = evalSlot && slotsToShow.includes(evalSlot) ? evalSlot : slotsToShow[0];

  let firstBlockReason: string | null = null;
  const topCapWarningByDomain = new Map<string, CapOverflowWarningV43>();
  const rowsHtml = slotsToShow.map((slot) => {
    const curEq = sess.equippedBySlot[slot];
    const plan = v41.dryRunIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: sess.rev, itemUid: item.itemUid, targetSlot: slot });
    if (!plan.candidateSession) {
      const reason = describeHeroEquipBlockReasonZhV41(v41, item, slot, plan)?.message ?? translateV41ErrorCodeZh(plan.errorCode);
      if (!firstBlockReason) firstBlockReason = reason;
      return `<div class="text-amber-300">${escHtmlV41(reason)}</div>`;
    }
    const afterSnap = plan.compiledLoadout;
    const next = plan.candidateSession.equippedBySlot;
    const displacedExtraSlot = (['mainHand', 'offHand'] as const).find((s) => sess.equippedBySlot[s] && !next[s]);
    const slotDiag = afterSnap.heroWear.bySlot[slot];
    const isUnmet = slotDiag?.status === 'disabled_unmet_req';
    const unmetParts: string[] = [];
    if (isUnmet && slotDiag) {
      if (slotDiag.customReasonZh) {
        unmetParts.push(slotDiag.customReasonZh.replace(/^未生效：/, ''));
      } else {
        if (slotDiag.missingLevel > 0) unmetParts.push(`差等级 ${slotDiag.missingLevel} (需Lv.${slotDiag.effectiveReqLevel})`);
        if (slotDiag.missingStats.str > 0) unmetParts.push(`差力量 ${slotDiag.missingStats.str}`);
        if (slotDiag.missingStats.dex > 0) unmetParts.push(`差敏捷 ${slotDiag.missingStats.dex}`);
        if (slotDiag.missingStats.vit > 0) unmetParts.push(`差体力 ${slotDiag.missingStats.vit}`);
        if (slotDiag.missingStats.ene > 0) unmetParts.push(`差精力 ${slotDiag.missingStats.ene}`);
      }
    }

    const extraDisplacedItem = displacedExtraSlot ? sess.equippedBySlot[displacedExtraSlot] : undefined;
    const current = curEq
      ? `<span class="${rarityTextClassV41(curEq.rarity)} font-semibold">${escHtmlV41(formatEquipmentDisplayNameV41(curEq, FORMAL_CATALOG_V41))}</span>`
      : '<span class="text-stone-400">当前空槽</span>';
    const curLabel = extraDisplacedItem && displacedExtraSlot
      ? `${current} · 同时卸下${escHtmlV41(HERO_SLOT_LABELS_ZH_V41[displacedExtraSlot])}《${escHtmlV41(formatEquipmentDisplayNameV41(extraDisplacedItem, FORMAL_CATALOG_V41))}》`
      : current;

    if (isUnmet) {
      if (!firstBlockReason) firstBlockReason = `暂未达穿戴门槛：${unmetParts.join(' · ')}`;
      return `<div class="p-2 rounded bg-red-950/30 border border-red-700/50 space-y-1">
        <div class="text-[11px] text-stone-300">对比在身【${escHtmlV41(HERO_SLOT_LABELS_ZH_V41[slot])}】：${curLabel}</div>
        <div class="text-[11px] text-red-300 font-semibold">⚠ 暂未达穿戴门槛：${escHtmlV41(unmetParts.join(' · '))}</div>
      </div>`;
    }

    const deltas = collectSnapshotDeltas(beforeSnap, afterSnap, sess.build.primaryClassId, sess.build.level);
    const slotCapWarnings = filterComparisonCapWarningsV43({
      beforeSnap, afterSnap, item, build: sess.build, catalog: FORMAL_CATALOG_V41,
    });
    if (slot === primarySlot) {
      for (const w of slotCapWarnings) {
        if (!topCapWarningByDomain.has(w.domain)) topCapWarningByDomain.set(w.domain, w);
      }
    }
    const slotCapHtml = slotCapWarnings.length > 0
      ? `<div class="flex flex-wrap gap-1 pt-0.5">${renderCapOverflowBadgesHtmlV43(slotCapWarnings)}</div>`
      : '';
    const newlyDis = afterSnap.heroWear.disabledSlots.filter((s) => s !== slot && !beforeSnap.heroWear.disabledSlots.includes(s));
    if (newlyDis.length > 0 && !firstBlockReason) {
      firstBlockReason = `卸下旧装属性后将导致【${newlyDis.map((s) => HERO_SLOT_LABELS_ZH_V41[s]).join('、')}】属性不足失活`;
    }
    const disWarn = newlyDis.length > 0
      ? `<div class="text-[10px] text-amber-300">⚠ 卸下旧装属性后将导致【${newlyDis.map((s) => HERO_SLOT_LABELS_ZH_V41[s]).join('、')}】属性不足失活</div>`
      : '';

    return `<div class="p-2 rounded bg-[#100d0a] border border-[#362c20] space-y-1">
      <div class="text-[11px] text-stone-300 truncate">对比在身【${escHtmlV41(HERO_SLOT_LABELS_ZH_V41[slot])}】：${curLabel}</div>
      <div class="flex flex-wrap gap-1">${deltas.length > 0 ? deltas.join('') : '<span class="text-[10px] text-stone-500">核心攻防面板持平（可留意孔位、锻造潜能或触发词条差异）</span>'}</div>
      ${slotCapHtml}
      ${disWarn}
    </div>`;
  }).join('');

  const topCapWarnings = [...topCapWarningByDomain.values()];
  const topCapBanner = topCapWarnings.length > 0
    ? `<div class="flex flex-wrap gap-1">${renderCapOverflowBadgesHtmlV43(topCapWarnings)}</div>`
    : '';
  const topTrigCmp = renderComparisonTriggerDeltaHtmlV48({ v41, candidate: item, targetSlot: primarySlot, actor: 'hero' });
  return renderHonestL3ComparisonSectionHtmlV44({
    v41,
    item,
    capBadgesHtml: `${topCapBanner}${topTrigCmp}`,
    detailRowsHtml: rowsHtml,
  });
}

export async function executeSmartHeroEquipV41(
  v41: V41LiveSession,
  itemUid: string,
  targetSlot: HeroEquipSlotV41,
): Promise<boolean> {
  if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
  const sess = v41.getSession();
  const intent = { kind: 'equip_hero_item', smartSwap: true, expectedRev: sess.rev, itemUid, targetSlot } as const;
  const plan = v41.dryRunIntent(intent);
  const item = sess.inventory.find((x) => x.itemUid === itemUid) ?? (sess.stash ?? []).find((x) => x.itemUid === itemUid);
  if (!plan.candidateSession) {
    const reason = item
      ? describeHeroEquipBlockReasonZhV41(v41, item, targetSlot, plan)?.message
      : undefined;
    showToast(reason ?? translateV41ErrorCodeZh(plan.errorCode), 'warn');
    return false;
  }
  const candDiag = plan.compiledLoadout.heroWear.bySlot[targetSlot];
  if (candDiag?.status === 'disabled_unmet_req') {
    const reason = item ? describeHeroEquipBlockReasonZhV41(v41, item, targetSlot, plan)?.message : undefined;
    showToast(reason ?? '暂未满足穿戴条件', 'warn');
    return false;
  }

  const disabled = plan.newlyDisabledSlots ?? [];
  if (disabled.length && !window.confirm(`换装后，${disabled.map((s) => HERO_SLOT_LABELS_ZH_V41[s]).join('、')}将因属性不足而失效。仍要穿戴吗？`)) return false;
  const res = await v41.commitIntent({ ...intent, confirmDisableRisk: disabled.length > 0 });
  if (!res.ok) {
    showToast(translateV41ErrorCodeZh(res.errorCode), 'warn');
    return false;
  }
  return true;
}

export interface OwnedEquipmentLookupEntryV43 {
  readonly item: EquipmentInstanceV41;
  readonly location: 'bag' | 'stash' | 'hero' | 'merc';
  readonly heroSlot?: HeroEquipSlotV41;
  readonly mercSlot?: import('../../core-sim').MercEquipSlotV41;
}

const sessionItemIndexCacheV43 = new WeakMap<object, Map<string, OwnedEquipmentLookupEntryV43>>();

export function findOwnedEquipmentFastV43(
  v41: V41LiveSession,
  uid: string,
): OwnedEquipmentLookupEntryV43 | null {
  if (!uid) return null;
  const sess = v41.getSession();
  let idx = sessionItemIndexCacheV43.get(sess);
  if (!idx) {
    idx = new Map<string, OwnedEquipmentLookupEntryV43>();
    for (const s of HERO_EQUIP_SLOTS_V41) {
      const it = sess.equippedBySlot[s];
      if (it) idx.set(it.itemUid, { item: it, location: 'hero', heroSlot: s });
    }
    for (const ms of ['mercWeapon', 'mercOffHand', 'mercHelm', 'mercArmor'] as const) {
      const it = sess.mercEquippedBySlot[ms];
      if (it) idx.set(it.itemUid, { item: it, location: 'merc', mercSlot: ms });
    }
    for (const it of sess.inventory) {
      if (!idx.has(it.itemUid)) idx.set(it.itemUid, { item: it, location: 'bag' });
    }
    for (const it of sess.stash ?? []) {
      if (!idx.has(it.itemUid)) idx.set(it.itemUid, { item: it, location: 'stash' });
    }
    sessionItemIndexCacheV43.set(sess, idx);
  }
  return idx.get(uid) ?? null;
}

const evaluationCache = new WeakMap<V41LiveSession, {
  compilationKey: string;
  evaluate: ReturnType<typeof createEquipmentEvaluatorV41>;
}>();

export function getEquipmentEvaluatorForSessionV41(v41: V41LiveSession) {
  const s = v41.getSession();
  const compKey = typeof v41.getCompilationKeyV43 === 'function'
    ? v41.getCompilationKeyV43()
    : JSON.stringify([s.difficulty, s.build, s.equippedBySlot, s.mercEquippedBySlot, s.relicSatchel]);
  let cached = evaluationCache.get(v41);
  if (!cached || cached.compilationKey !== compKey) {
    cached = { compilationKey: compKey, evaluate: createEquipmentEvaluatorV41(s, v41.getCatalog()) };
    evaluationCache.set(v41, cached);
  }
  return cached.evaluate;
}

export function countV41BagAutoEquipUpgrades(v41: V41LiveSession | null): number {
  if (!v41) return 0;
  const evaluate = getEquipmentEvaluatorForSessionV41(v41);
  const slots = new Set<HeroEquipSlotV41>();
  for (const item of v41.getSession().inventory) {
    if (isValuableRunewordBaseV41(item) || item.locked) continue;
    const result = evaluate(item);
    if (result.upgrade && result.bestSlot) slots.add(result.bestSlot);
  }
  return slots.size;
}

export async function autoEquipBestFromV41BagSmart(v41: V41LiveSession): Promise<number> {
  if (hasPendingV41SettlementsV4()) await waitForV41SettlementDrainV4();
  let equippedCount = 0;
  for (let guard = 0; guard < 12; guard++) {
    const evaluate = getEquipmentEvaluatorForSessionV41(v41);
    let bestPick: { uid: string; slot: HeroEquipSlotV41; gain: number } | null = null;
    for (const item of v41.getSession().inventory) {
      if (isValuableRunewordBaseV41(item) || item.locked) continue;
      const result = evaluate(item);
      if (result.upgrade && result.bestSlot && (!bestPick || result.gain > bestPick.gain)) {
        bestPick = { uid: item.itemUid, slot: result.bestSlot, gain: result.gain };
      }
    }
    if (!bestPick) break;
    if (!await executeSmartHeroEquipV41(v41, bestPick.uid, bestPick.slot)) return equippedCount;
    equippedCount++;
  }
  showToast(equippedCount > 0 ? `⚡ 已按当前构筑有效边际收益换装 ${equippedCount} 件（保留锁定装备及符语底材）！`
    : '当前背包暂无兼顾攻防且满足属性需求的有效提升装备', equippedCount > 0 ? 'gold' : 'info');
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

export function renderOwnedRelicOptionsV41(v41: V41LiveSession, selectedUid = ''): string {
  const { wallet, build } = v41.getSession();
  return [...(wallet.relics ?? [])].sort((a, b) => a.reqLevel - b.reqLevel).map(r =>
    `<option value="${escHtmlV41(r.relicUid)}" ${selectedUid === r.relicUid ? 'selected' : ''} ${r.reqLevel > build.level ? 'disabled' : ''}>${escHtmlV41(r.label)} (占${r.size}格 · 需Lv.${r.reqLevel})</option>`
  ).join('') || '<option value="">征战获取圣物 · 地狱 Lv.60 区域可掉落破免契石</option>';
}
