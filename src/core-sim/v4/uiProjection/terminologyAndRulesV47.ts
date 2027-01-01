/**
 * PerpetualDusk V4.7 · M02/M03 Frozen Player Terminology, Single-Source Skill Registry & Eligibility Rules
 * (`src/core-sim/v4/uiProjection/terminologyAndRulesV47.ts`)
 * Pure zero-DOM source of truth for V4.7 terminology, legacy search aliases, frame-to-second conversion,
 * single-channel expertise invariant, 5C nominal/actual reservation preview, and direct-forge wallet deficit reporting.
 */

import type { CharacterBuildSpecV4, MasteryIdV4, PrimarySlotIdV4 } from '../contracts/index.js';
import { LOGIC_FPS_V4 } from '../foundation/breakpoints.js';
import { V4_STATIC_REGISTRY_BUNDLE } from '../masteries/registry.js';

export const V47_FROZEN_PLAYER_TERMS = Object.freeze({
  secondaryMode: Object.freeze({
    none: '未选副专精',
    class_expertise: '本职精研',
    dual_class: '跨职双修',
  }),
  skillLevelTerms: Object.freeze({
    hardPoints: '已投入',
    softPoints: '额外等级',
    effectiveLevel: '当前等级',
  }),
  primarySlotRoleZh: Object.freeze({
    P: '起手',
    Q: '主攻',
    T: '战术',
    U: '终极强化',
  }),
  combatTerms: Object.freeze({
    gambit: '自动战术',
    icd: '触发冷却',
    dot: '持续伤害',
    w11Defense: '咒印直铸·防御池',
    w11Mastery: '咒印直铸·专精池',
    navHeroTab: '角色',
  }),
});

export interface LegacyTermAliasEntryV47 {
  readonly legacyTerm: string;
  readonly canonicalTerm: string;
  readonly domain: 'skill_name' | 'secondary_mode' | 'craft' | 'mechanic';
  readonly targetMasteryId?: MasteryIdV4;
  readonly targetSlot?: PrimarySlotIdV4;
}

export const V47_LEGACY_SEARCH_ALIASES: readonly LegacyTermAliasEntryV47[] = Object.freeze([
  { legacyTerm: '厄运爆发', canonicalTerm: '宿命崩解', domain: 'skill_name', targetMasteryId: '2C', targetSlot: 'Q' },
  { legacyTerm: '三重圣歌', canonicalTerm: '三重圣环', domain: 'skill_name', targetMasteryId: '5C', targetSlot: 'U' },
  { legacyTerm: '幻影突袭', canonicalTerm: '幽影绝杀', domain: 'skill_name', targetMasteryId: '6C', targetSlot: 'Q' },
  { legacyTerm: '编织厄咒', canonicalTerm: '厄咒编织', domain: 'skill_name', targetMasteryId: '2C', targetSlot: 'P' },
  { legacyTerm: '巫咒编织', canonicalTerm: '厄咒编织', domain: 'skill_name', targetMasteryId: '2C', targetSlot: 'P' },
  { legacyTerm: '深渊咒域', canonicalTerm: '深渊巫域', domain: 'skill_name', targetMasteryId: '2C', targetSlot: 'U' },
  { legacyTerm: '圣耀攒音', canonicalTerm: '圣律导引', domain: 'skill_name', targetMasteryId: '5C', targetSlot: 'P' },
  { legacyTerm: '圣耀打击', canonicalTerm: '圣律导引', domain: 'skill_name', targetMasteryId: '5C', targetSlot: 'P' },
  { legacyTerm: '圣歌轰鸣', canonicalTerm: '圣歌齐奏', domain: 'skill_name', targetMasteryId: '5C', targetSlot: 'Q' },
  { legacyTerm: '圣洁净化', canonicalTerm: '净世誓言', domain: 'skill_name', targetMasteryId: '5C', targetSlot: 'T' },
  { legacyTerm: '圣洁誓言', canonicalTerm: '净世誓言', domain: 'skill_name', targetMasteryId: '5C', targetSlot: 'T' },
  { legacyTerm: '淬毒割裂', canonicalTerm: '影毒裂刃', domain: 'skill_name', targetMasteryId: '6C', targetSlot: 'P' },
  { legacyTerm: '迷雾消解', canonicalTerm: '影散震爆', domain: 'skill_name', targetMasteryId: '6C', targetSlot: 'T' },
  { legacyTerm: '心智迷雾步', canonicalTerm: '影散震爆', domain: 'skill_name', targetMasteryId: '6C', targetSlot: 'T' },
  { legacyTerm: '暗影分身', canonicalTerm: '暮影分身', domain: 'skill_name', targetMasteryId: '6C', targetSlot: 'U' },
  { legacyTerm: '暗影大师', canonicalTerm: '暮影分身', domain: 'skill_name', targetMasteryId: '6C', targetSlot: 'U' },
  { legacyTerm: '嗜血猛击', canonicalTerm: '渴血猛攻', domain: 'skill_name', targetMasteryId: '4B', targetSlot: 'P' },
  { legacyTerm: '舍身重斩', canonicalTerm: '舍身裂斩', domain: 'skill_name', targetMasteryId: '4B', targetSlot: 'Q' },
  { legacyTerm: '血誓壁垒', canonicalTerm: '血誓契约', domain: 'skill_name', targetMasteryId: '4B', targetSlot: 'U' },
  { legacyTerm: '单职宗师深化', canonicalTerm: '本职精研', domain: 'secondary_mode' },
  { legacyTerm: '本职专精深造', canonicalTerm: '本职精研', domain: 'secondary_mode' },
  { legacyTerm: '异职双专精', canonicalTerm: '跨职双修', domain: 'secondary_mode' },
  { legacyTerm: '双职兼修', canonicalTerm: '跨职双修', domain: 'secondary_mode' },
  { legacyTerm: 'W11', canonicalTerm: '咒印直铸', domain: 'craft' },
  { legacyTerm: '电弧', canonicalTerm: '跳跃电弧', domain: 'mechanic' },
  { legacyTerm: '闪电新星', canonicalTerm: '跳跃电弧', domain: 'mechanic' },
  { legacyTerm: '霜环', canonicalTerm: '寒霜新星', domain: 'mechanic' },
  { legacyTerm: '冰霜新星', canonicalTerm: '寒霜新星', domain: 'mechanic' },
  { legacyTerm: '圣光新星', canonicalTerm: '圣光脉冲', domain: 'mechanic' },
  { legacyTerm: '雷穹', canonicalTerm: '雷穹裂弧', domain: 'mechanic' },
  { legacyTerm: '霜盾', canonicalTerm: '凛霜护盾新星', domain: 'mechanic' },
  { legacyTerm: '反击斩', canonicalTerm: '招架反击斩', domain: 'mechanic' },
  { legacyTerm: '影毒镖', canonicalTerm: '影遁双毒镖', domain: 'mechanic' },
  { legacyTerm: '毒镖', canonicalTerm: '影遁双毒镖', domain: 'mechanic' },
  { legacyTerm: '噬魂', canonicalTerm: '噬魂盛宴', domain: 'mechanic' },
  { legacyTerm: '孢爆', canonicalTerm: '双色催化孢爆', domain: 'mechanic' },
  { legacyTerm: 'ICD', canonicalTerm: '触发冷却', domain: 'mechanic' },
  { legacyTerm: '内置冷却', canonicalTerm: '触发冷却', domain: 'mechanic' },
  { legacyTerm: '装备触发', canonicalTerm: '装备特效', domain: 'mechanic' },
  { legacyTerm: '伤害载体', canonicalTerm: '攻击方式', domain: 'mechanic' },
  { legacyTerm: '五大动作', canonicalTerm: '五种攻击方式的伤害来源', domain: 'mechanic' },
  { legacyTerm: 'FCR', canonicalTerm: '施法速度', domain: 'mechanic' },
  { legacyTerm: 'IAS', canonicalTerm: '攻击速度', domain: 'mechanic' },
  { legacyTerm: '物免', canonicalTerm: '物理减伤', domain: 'mechanic' },
  { legacyTerm: '双库整档', canonicalTerm: '完整存档备份', domain: 'mechanic' },
]);

/**
 * Resolves the single authoritative Chinese skill name from `V4_STATIC_REGISTRY_BUNDLE` (Roadmap §2 TXT-03).
 */
export function resolveCanonicalMasterySlotNameV47(
  masteryId: MasteryIdV4,
  slot: PrimarySlotIdV4,
): string {
  const pm = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === masteryId);
  if (!pm) return '';
  return pm.slots[slot]?.label ?? '';
}

/**
 * Normalizes a player search query by expanding any V4.1–V4.6 legacy alias into its frozen V4.7 canonical term
 * so both old and new names match in Codex and catalog search (Roadmap §3.3).
 */
export function resolveSearchAliasTermsV47(rawQuery: string): readonly string[] {
  const q = String(rawQuery ?? '').trim();
  if (!q) return [];
  const out = new Set<string>([q]);
  const lower = q.toLowerCase();
  for (const row of V47_LEGACY_SEARCH_ALIASES) {
    if (row.legacyTerm.toLowerCase().includes(lower) || lower.includes(row.legacyTerm.toLowerCase())) {
      out.add(row.canonicalTerm);
    }
  }
  return [...out];
}

/**
 * Converts logical frames (`25F = 1s`) into player-readable seconds while optionally preserving exact frame
 * counts for expanded technical details (Roadmap §3.3).
 */
export function formatFramesToPlayerSecondsV47(
  frames: number,
  options: { readonly includeExactFramesInParens?: boolean } = {},
): string {
  const safeFrames = Math.max(0, Math.round(frames));
  const sec = safeFrames / LOGIC_FPS_V4;
  const secText = Number.isInteger(sec) ? `${sec} 秒` : `${Number(sec.toFixed(2))} 秒`;
  return options.includeExactFramesInParens ? `${secText}（${safeFrames} 帧）` : secText;
}

/**
 * Authoritative Secondary Mode display label (`本职精研` / `跨职双修` / `未选副专精`).
 */
export function formatSecondaryModeLabelV47(
  build: Pick<CharacterBuildSpecV4, 'secondary'>,
  dualTitleZh?: string,
): string {
  if (build.secondary.kind === 'class_expertise') return V47_FROZEN_PLAYER_TERMS.secondaryMode.class_expertise;
  if (build.secondary.kind === 'dual_class') {
    const base = V47_FROZEN_PLAYER_TERMS.secondaryMode.dual_class;
    return dualTitleZh ? `${base} · ${dualTitleZh}` : base;
  }
  return V47_FROZEN_PLAYER_TERMS.secondaryMode.none;
}

/**
 * Authoritative check for whether a build's current secondary route can EVER unlock or preview a 2nd
 * transmutation channel (Roadmap §2 SK-01 & §3.2):
 * - `class_expertise` is permanently 1 channel (`false`), never showing `9 -> 10` dual-channel preview.
 * - `dual_class` requires `legalCandidateCount >= 2`.
 */
export function canRouteHaveSecondTransmuteChannelV47(
  build: Pick<CharacterBuildSpecV4, 'secondary'>,
  legalCandidateCount: number,
): boolean {
  return build.secondary.kind === 'dual_class' && legalCandidateCount >= 2;
}

/**
 * Pure UI preview of `5C` (`三重圣环`) nominal vs actual reserved/usable mana matching `recomputeHeroManaReservationV46`:
 * - Reservation efficiency caps at `60%`, saving actual mana while aura damage reads `nominalReserveRatio`.
 * - Minimum unreserved pool preserves `max(ceil(maxMana * max(0.18, tacticalFloorRatio)), maxUnlockedSlotManaCost)`.
 */
export function preview5CAuraReservationV47(params: {
  readonly maxMana: number;
  readonly nominalReserveRatio: number;
  readonly reservationEfficiency: number;
  readonly maxSlotManaCost?: number;
  readonly tacticalFloorRatio?: number;
}): {
  readonly nominalReserveRatio: number;
  readonly effectiveEfficiency: number;
  readonly reservedMana: number;
  readonly usableMana: number;
} {
  const maxMana = Math.max(0, Math.round(params.maxMana));
  const nominal = Math.max(0, params.nominalReserveRatio);
  const eff = Math.max(0, Math.min(0.60, params.reservationEfficiency));
  if (maxMana <= 0 || nominal <= 0) {
    return { nominalReserveRatio: nominal, effectiveEfficiency: eff, reservedMana: 0, usableMana: maxMana };
  }
  const floorRate = Math.max(0, Math.min(1, Math.max(0.18, params.tacticalFloorRatio ?? 0.18)));
  const keep = Math.max(Math.ceil(maxMana * floorRate), Math.max(0, params.maxSlotManaCost ?? 30));
  const reservedMana = Math.min(Math.max(0, maxMana - keep), Math.floor(maxMana * nominal * (1 - eff)));
  return {
    nominalReserveRatio: nominal,
    effectiveEfficiency: eff,
    reservedMana,
    usableMana: Math.max(0, maxMana - reservedMana),
  };
}

export interface DirectForgeWalletNeedV47 {
  readonly pool: 'defense' | 'mastery';
  readonly goldCost: number;
  readonly dustCost: number;
  readonly shardCost: number;
  readonly specialCost: number;
}

export interface DirectForgeWalletHaveV47 {
  readonly gold: number;
  readonly dust: number;
  readonly forgeShards: number;
  readonly miasmaEssence: number;
  readonly stygianSigil: number;
}

export interface WalletDeficitItemV47 {
  readonly key: 'miasmaEssence' | 'stygianSigil' | 'forgeShards' | 'dust' | 'gold';
  readonly labelZh: string;
  readonly have: number;
  readonly need: number;
  readonly missing: number;
}

/**
 * Itemizes exact wallet deficits for Direct Forge (`咒印直铸`) so UI never misattributes gold/dust/shard
 * shortages to `渊瘴凝粹` or `冥河咒印` (Roadmap §3.3).
 */
export function diagnoseDirectForgeWalletDeficitV47(
  need: DirectForgeWalletNeedV47,
  have: DirectForgeWalletHaveV47,
): { readonly affordable: boolean; readonly deficits: readonly WalletDeficitItemV47[]; readonly summaryZh: string } {
  const deficits: WalletDeficitItemV47[] = [];
  if (need.pool === 'defense') {
    const miss = Math.max(0, need.specialCost - (have.miasmaEssence ?? 0));
    if (miss > 0) deficits.push({ key: 'miasmaEssence', labelZh: '渊瘴凝粹', have: have.miasmaEssence ?? 0, need: need.specialCost, missing: miss });
  } else {
    const miss = Math.max(0, need.specialCost - (have.stygianSigil ?? 0));
    if (miss > 0) deficits.push({ key: 'stygianSigil', labelZh: '冥河咒印', have: have.stygianSigil ?? 0, need: need.specialCost, missing: miss });
  }
  if (have.forgeShards < need.shardCost) {
    deficits.push({ key: 'forgeShards', labelZh: '锻造碎块', have: have.forgeShards, need: need.shardCost, missing: need.shardCost - have.forgeShards });
  }
  if (have.dust < need.dustCost) {
    deficits.push({ key: 'dust', labelZh: '奥术粉尘', have: have.dust, need: need.dustCost, missing: need.dustCost - have.dust });
  }
  if (have.gold < need.goldCost) {
    deficits.push({ key: 'gold', labelZh: '金币', have: have.gold, need: need.goldCost, missing: need.goldCost - have.gold });
  }
  if (deficits.length === 0) return { affordable: true, deficits: [], summaryZh: '材料齐全，可执行咒印直铸。' };
  const parts = deficits.map((d) => `${d.missing} ${d.key === 'gold' || d.key === 'dust' ? '' : '枚'}${d.labelZh}`.replace('  ', ' '));
  return {
    affordable: false,
    deficits,
    summaryZh: `还差 ${parts.join('、')}。`,
  };
}
