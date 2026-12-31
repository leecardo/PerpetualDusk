import {
  computeJewelBatchSalvageYieldV48,
  JEWEL_REFORGE_COST_V48,
  selectExcessDuplicateUniqueJewelUidsV48,
  type EconomyWalletV41,
  type EquipmentInstanceV41,
  type JewelInstanceV41,
} from '../../core-sim';
import { getV41JewelIconUri, renderV41IconBoxHtml } from './v41IconRenderer';
import { escHtmlV41, formatPayloadLinesZhV41 } from './v41ItemFormatterZh';

export type JewelRarityFilterV48 = 'all' | 'unique' | 'rare';
export type JewelStatTagV48 = 'all' | 'offense' | 'defense' | 'resist' | 'speed' | 'skill';
export type JewelBatchSalvageScopeV48 = 'filtered_rare' | 'duplicate_unique';

export interface JewelFilterStateV48 {
  readonly rarity: JewelRarityFilterV48;
  readonly statTag: JewelStatTagV48;
  readonly keyword: string;
  readonly stacked: boolean;
}

export interface JewelGroupV48 {
  readonly groupKey: string;
  readonly representative: JewelInstanceV41;
  readonly jewels: readonly JewelInstanceV41[];
  readonly jewelUids: readonly string[];
  readonly unlockedUids: readonly string[];
  readonly lockedCount: number;
  readonly count: number;
  readonly rarity: 'unique' | 'rare';
  readonly label: string;
  readonly reqLevel: number;
  readonly uniqueJewelFamilyId?: string;
  readonly statLines: readonly string[];
  readonly statSummary: string;
  readonly statTags: readonly Exclude<JewelStatTagV48, 'all'>[];
  readonly searchText: string;
}

export interface JewelProjectionResultV48 {
  readonly allGroups: readonly JewelGroupV48[];
  readonly filteredGroups: readonly JewelGroupV48[];
  readonly totalJewels: number;
  readonly totalGroups: number;
  readonly uniqueCount: number;
  readonly rareCount: number;
  readonly matchedJewels: number;
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) out[k] = canonicalizeValue(v);
    }
    return out;
  }
  return value;
}

export function canonicalJewelAttributeKeyV48(j: JewelInstanceV41): string {
  return JSON.stringify([
    j.rarity,
    j.label,
    j.reqLevel,
    j.uniqueJewelFamilyId ?? '',
    canonicalizeValue(j.payload),
  ]);
}

export function classifyJewelStatTagsV48(j: JewelInstanceV41): readonly Exclude<JewelStatTagV48, 'all'>[] {
  const p = j.payload;
  const tags: Exclude<JewelStatTagV48, 'all'>[] = [];
  const hasPosVec = (v?: readonly number[]) => Array.isArray(v) && v.some((n) => n > 0);
  if (
    (p.localEd ?? 0) > 0 || hasPosVec(p.localFlat) || hasPosVec(p.spellAddedFlat) ||
    hasPosVec(p.globalIncByElement) || hasPosVec(p.sourcePenetration) ||
    (p.localCritChance ?? 0) > 0 || (p.globalCritChance ?? 0) > 0 || (p.globalCritMultiBonus ?? 0) > 0 ||
    (p.ailmentMagnitudePct ?? 0) > 0 || (p.summonDamageInc ?? 0) > 0 || (p.fieldAndConstructInc ?? 0) > 0 ||
    (p.clawBodyScale ?? 0) > 0 || hasPosVec(p.clawBodyFlat) ||
    (p.stage2Conversions?.length ?? 0) > 0 || Boolean(p.grantedTrigger)
  ) {
    tags.push('offense');
  }
  if (
    (p.flatMaxLife ?? 0) > 0 || (p.flatArmor ?? 0) > 0 || (p.incMaxManaPct ?? 0) > 0 ||
    (p.physDrPct ?? 0) > 0 || (p.dodgeChance ?? 0) > 0 || (p.weaponParryChance ?? 0) > 0 ||
    (p.localBlockBonus ?? 0) > 0 || (p.lifeRegenPerSec ?? 0) > 0 || (p.lifeOnHit ?? 0) > 0 ||
    (p.lifeLeechPct ?? 0) > 0 || (p.manaLeechPct ?? 0) > 0 || (p.flatMaxMana ?? 0) > 0 ||
    (p.manaRegenPerSec ?? 0) > 0 || (p.manaShieldRatio ?? 0) > 0 || (p.dotMitigationPct ?? 0) > 0 ||
    (p.curseResistPct ?? 0) > 0
  ) {
    tags.push('defense');
  }
  if (hasPosVec(p.resistances) || hasPosVec(p.maxResBonus)) {
    tags.push('resist');
  }
  if (
    (p.localIasPct ?? 0) > 0 || (p.globalIasPct ?? 0) > 0 || (p.globalFcrPct ?? 0) > 0 ||
    (p.moveSpeedPct ?? 0) > 0 || (p.globalFhrPct ?? 0) > 0 || (p.deploySpeedPct ?? 0) > 0 ||
    (p.poisonFasterTickPct ?? 0) > 0 || (p.projectileSpeedPct ?? 0) > 0
  ) {
    tags.push('speed');
  }
  if (
    (p.allPrimarySkills ?? 0) > 0 || Boolean(p.classPrimarySkills) || Boolean(p.primarySlotSkills) ||
    (p.inheritanceSkillBonus ?? 0) > 0 || (p.commandPerm ?? 0) > 0 || (p.constructCapBonus ?? 0) > 0 ||
    (p.magicFindPct ?? 0) > 0 || Boolean(p.permStats)
  ) {
    tags.push('skill');
  }
  return tags;
}

export function groupJewelsByExactAttributesV48(jewels: readonly JewelInstanceV41[]): readonly JewelGroupV48[] {
  const byKey = new Map<string, JewelInstanceV41[]>();
  for (const j of jewels) {
    const key = canonicalJewelAttributeKeyV48(j);
    const list = byKey.get(key);
    if (list) list.push(j);
    else byKey.set(key, [j]);
  }
  const groups: JewelGroupV48[] = [];
  for (const [groupKey, list] of byKey.entries()) {
    const rep = list[0];
    const statLines = formatPayloadLinesZhV41(rep.payload);
    const statSummary = statLines.join(' · ');
    const statTags = classifyJewelStatTagsV48(rep);
    const rarityZh = rep.rarity === 'unique' ? '独特 刻面 彩虹刻面 unique' : '亮金 稀有 rare';
    const searchText = [
      rep.label,
      `lv.${rep.reqLevel}`,
      rarityZh,
      statSummary,
      rep.uniqueJewelFamilyId ?? '',
      ...list.map((x) => x.jewelUid),
    ].join(' ').toLowerCase();
    const unlockedUids = list.filter((x) => !x.locked).map((x) => x.jewelUid);
    const lockedCount = list.length - unlockedUids.length;
    groups.push({
      groupKey,
      representative: rep,
      jewels: list,
      jewelUids: list.map((x) => x.jewelUid),
      unlockedUids,
      lockedCount,
      count: list.length,
      rarity: rep.rarity,
      label: rep.label,
      reqLevel: rep.reqLevel,
      uniqueJewelFamilyId: rep.uniqueJewelFamilyId,
      statLines,
      statSummary,
      statTags,
      searchText,
    });
  }
  groups.sort((a, b) => {
    if (a.rarity !== b.rarity) return a.rarity === 'unique' ? -1 : 1;
    if (a.reqLevel !== b.reqLevel) return b.reqLevel - a.reqLevel;
    if (a.count !== b.count) return b.count - a.count;
    return a.label.localeCompare(b.label, 'zh-CN');
  });
  return groups;
}

export function projectJewelDrawerV48(
  jewels: readonly JewelInstanceV41[],
  filter: Pick<JewelFilterStateV48, 'rarity' | 'statTag' | 'keyword'>,
): JewelProjectionResultV48 {
  const allGroups = groupJewelsByExactAttributesV48(jewels);
  let uniqueCount = 0;
  let rareCount = 0;
  for (const j of jewels) {
    if (j.rarity === 'unique') uniqueCount += 1;
    else rareCount += 1;
  }
  const kw = filter.keyword.trim().toLowerCase();
  const tokens = kw ? kw.split(/\s+/).filter(Boolean) : [];
  const filteredGroups = allGroups.filter((g) => {
    if (filter.rarity !== 'all' && g.rarity !== filter.rarity) return false;
    if (filter.statTag !== 'all' && !g.statTags.includes(filter.statTag)) return false;
    if (tokens.length > 0 && !tokens.every((t) => g.searchText.includes(t))) return false;
    return true;
  });
  const matchedJewels = filteredGroups.reduce((sum, g) => sum + g.count, 0);
  return {
    allGroups,
    filteredGroups,
    totalJewels: jewels.length,
    totalGroups: allGroups.length,
    uniqueCount,
    rareCount,
    matchedJewels,
  };
}

export function formatWorkshopJewelOptionLabelV48(group: JewelGroupV48, maxAttrsLen = 68): string {
  const tag = group.rarity === 'unique' ? '[刻面]' : '[亮金]';
  const countPart = group.count > 1 ? ` ×${group.count}` : '';
  const attrs = group.statSummary || '无词缀属性';
  const clipped = attrs.length > maxAttrsLen ? `${attrs.slice(0, maxAttrsLen - 1)}…` : attrs;
  return `${tag} ${group.label} (Lv.${group.reqLevel}${countPart}) — ${clipped}`;
}

export function buildWorkshopJewelSelectOptionsHtmlV48(
  jewels: readonly JewelInstanceV41[],
  preferredSelectVal: string,
): { readonly html: string; readonly resolvedValue: string; readonly groups: readonly JewelGroupV48[] } {
  const groups = groupJewelsByExactAttributesV48(jewels);
  if (groups.length === 0) {
    return {
      html: '<option value="">当前尚未持有可镶嵌宝珠</option>',
      resolvedValue: '',
      groups,
    };
  }
  const preferredUid = preferredSelectVal.startsWith('jewel:') ? preferredSelectVal.slice(6) : '';
  let resolvedValue = '';
  const opts = groups.map((g) => {
    const pickedUid = preferredUid && g.jewelUids.includes(preferredUid) ? preferredUid : g.representative.jewelUid;
    const val = `jewel:${pickedUid}`;
    if (preferredUid && g.jewelUids.includes(preferredUid)) resolvedValue = val;
    return `<option value="${escHtmlV41(val)}">${escHtmlV41(formatWorkshopJewelOptionLabelV48(g))}</option>`;
  });
  if (!resolvedValue) resolvedValue = `jewel:${groups[0].representative.jewelUid}`;
  return { html: opts.join(''), resolvedValue, groups };
}

export function pickFuse3RareJewelUidsV48(proj: JewelProjectionResultV48): readonly string[] {
  const candidates = proj.filteredGroups
    .filter((g) => g.rarity === 'rare')
    .flatMap((g) => g.jewels.filter((j) => !j.locked))
    .sort((a, b) => a.reqLevel - b.reqLevel || a.jewelUid.localeCompare(b.jewelUid));
  return candidates.slice(0, 3).map((j) => j.jewelUid);
}

export function pickFilteredUnlockedRareJewelUidsV48(proj: JewelProjectionResultV48): readonly string[] {
  return proj.filteredGroups
    .filter((g) => g.rarity === 'rare')
    .flatMap((g) => g.unlockedUids);
}

export function renderJewelBatchActionBarHtmlV48(params: {
  readonly wallet: Pick<EconomyWalletV41, 'gold' | 'arcaneDust' | 'jewels'>;
  readonly proj: JewelProjectionResultV48;
  readonly armedScope: '' | JewelBatchSalvageScopeV48;
}): string {
  const { wallet, proj, armedScope } = params;
  const rareUids = pickFilteredUnlockedRareJewelUidsV48(proj);
  const rareVictims = proj.filteredGroups.filter((g) => g.rarity === 'rare').flatMap((g) => g.jewels.filter((j) => !j.locked));
  const rareYield = computeJewelBatchSalvageYieldV48(rareVictims);
  const dupUids = selectExcessDuplicateUniqueJewelUidsV48(wallet.jewels);
  const dupYield = computeJewelBatchSalvageYieldV48(dupUids.map(() => ({ rarity: 'unique' as const })));
  const fuseUids = pickFuse3RareJewelUidsV48(proj);
  const fuseCost = JEWEL_REFORGE_COST_V48.fuse_3_rare;
  const canFuse = fuseUids.length === 3 && wallet.gold >= fuseCost.gold && wallet.arcaneDust >= fuseCost.arcaneDust;
  const rareArmed = armedScope === 'filtered_rare' && rareUids.length > 0;
  const dupArmed = armedScope === 'duplicate_unique' && dupUids.length > 0;
  const rareLbl = rareArmed
    ? `⚠ 确认回收 ${rareYield.count} 枚未锁亮金（+${rareYield.gold}金 +${rareYield.arcaneDust}尘）`
    : `♻ 批量回收未锁亮金 (${rareYield.count}枚${rareYield.count > 0 ? ` → +${rareYield.gold}金 +${rareYield.arcaneDust}尘` : ''})`;
  const dupLbl = dupArmed
    ? `⚠ 确认回收 ${dupYield.count} 枚多余刻面（+${dupYield.gold}金 +${dupYield.arcaneDust}尘 +${dupYield.forgeShards}碎块）`
    : `♻ 回收多余未锁刻面 (${dupYield.count}枚${dupYield.count > 0 ? ` → +${dupYield.gold}金 +${dupYield.arcaneDust}尘 +${dupYield.forgeShards}碎块` : ''})`;
  const fuseLbl = `🎲 三合一重铸亮金 (3→1 保底3词 · ${fuseCost.gold}金+${fuseCost.arcaneDust}尘 · 可选${Math.min(3, fuseUids.length)}/3)`;
  return `<div class="p-2 rounded bg-[#14100c] border border-[#3a2f22] flex flex-wrap items-center gap-1.5 text-[11px]">
    <button type="button" data-v48-batch-salvage-jewels="filtered_rare" ${rareUids.length === 0 ? 'disabled' : ''} class="px-2 py-1 ${rareArmed ? 'bg-rose-800 border border-rose-300 text-white font-bold rounded' : 'ruin-btn'} disabled:opacity-35">${escHtmlV41(rareLbl)}</button>
    <button type="button" data-v48-batch-salvage-jewels="duplicate_unique" ${dupUids.length === 0 ? 'disabled' : ''} class="px-2 py-1 ${dupArmed ? 'bg-rose-800 border border-rose-300 text-white font-bold rounded' : 'ruin-btn'} disabled:opacity-35">${escHtmlV41(dupLbl)}</button>
    <button type="button" data-v48-fuse-3-rare-jewels="1" ${canFuse ? '' : 'disabled'} class="px-2 py-1 ruin-btn-ember font-semibold disabled:opacity-35">${escHtmlV41(fuseLbl)}</button>
    <span class="text-[10px] text-[#9c8d78]">已锁定宝珠自动豁免批量回收与重铸；多余刻面每系至少保留 1 枚。</span>
  </div>`;
}

function renderSingleJewelExpandedCardHtml(j: JewelInstanceV41, statSummary: string): string {
  const locked = Boolean(j.locked);
  const rerollCost = JEWEL_REFORGE_COST_V48.reroll_rare;
  const lockBadge = locked ? '<span data-v48-jewel-locked-badge="1" class="px-1 py-0.5 rounded bg-amber-950 border border-amber-500/75 text-amber-300 text-[10px]">🔒已锁</span>' : '';
  const lockBtn = `<button type="button" data-v48-toggle-jewel-lock-uids="${escHtmlV41(j.jewelUid)}" data-v48-lock-target="${locked ? '0' : '1'}" class="px-1.5 py-0.5 ruin-btn text-[10px]">${locked ? '🔓解锁' : '🔒锁定'}</button>`;
  const reforgeBtn = j.rarity === 'rare' && !locked
    ? `<button type="button" data-v48-reforge-jewel-uid="${escHtmlV41(j.jewelUid)}" title="消耗 ${rerollCost.gold} 金币 + ${rerollCost.arcaneDust} 奥术粉尘重铸词缀" class="px-1.5 py-0.5 ruin-btn text-[10px]">🎲重铸</button>`
    : '';
  const salvageBtn = !locked
    ? `<button type="button" data-v48-salvage-jewel-uid="${escHtmlV41(j.jewelUid)}" class="px-1.5 py-0.5 ruin-btn text-[10px] text-rose-200">♻回收</button>`
    : '';
  return `<div data-v48-jewel-uid="${escHtmlV41(j.jewelUid)}" class="p-2 rounded bg-[#191310] border ${j.rarity === 'unique' ? 'border-amber-600/65' : 'border-fuchsia-700/50'} text-xs space-y-1">
    <div class="flex items-start justify-between gap-2">
      <div class="flex items-start gap-2 min-w-0">
        ${renderV41IconBoxHtml(getV41JewelIconUri(j.rarity, j.label), 'w-8 h-8', 'w-6 h-6', j.rarity === 'unique' ? 'border-amber-500/80' : 'border-yellow-500/70')}
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1"><span class="font-bold ${j.rarity === 'unique' ? 'text-amber-300' : 'text-yellow-200'}">${escHtmlV41(j.label)}</span><span class="text-[10px] text-[#b5a388]">(需Lv.${j.reqLevel})</span>${lockBadge}</div>
          <div class="text-[11px] text-[#d5c3a3]">${escHtmlV41(statSummary)}</div>
          <div class="text-[10px] text-[#8d7d66] mono-num truncate">UID: ${escHtmlV41(j.jewelUid)}</div>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-1 shrink-0">${lockBtn}${reforgeBtn}${salvageBtn}<button type="button" data-v48-socket-jewel-uid="${escHtmlV41(j.jewelUid)}" class="px-2 py-0.5 ruin-btn text-[10px]">镶嵌 →</button></div>
    </div>
  </div>`;
}

function renderGroupedJewelCardHtml(g: JewelGroupV48): string {
  const rep = g.representative;
  const allLocked = g.lockedCount === g.count;
  const rerollCost = JEWEL_REFORGE_COST_V48.reroll_rare;
  const borderCls = g.rarity === 'unique' ? 'border-amber-600/65' : 'border-fuchsia-700/50';
  const countBadge = g.count > 1
    ? `<span data-v48-jewel-stack-count="${g.count}" class="px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-500/75 text-amber-200 text-[10px] font-bold mono-num">×${g.count}</span>`
    : '';
  const lockBadge = g.lockedCount > 0
    ? `<span data-v48-jewel-locked-badge="${g.lockedCount}" class="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500/75 text-amber-300 text-[10px] mono-num">🔒${g.count > 1 ? `${g.lockedCount}/${g.count}` : '已锁'}</span>`
    : '';
  const groupLockBtn = `<button type="button" data-v48-toggle-jewel-lock-uids="${escHtmlV41(g.jewelUids.join(','))}" data-v48-lock-target="${allLocked ? '0' : '1'}" class="px-1.5 py-0.5 ruin-btn text-[10px]">${allLocked ? '🔓解锁' : '🔒锁定'}</button>`;
  const firstUnlocked = g.unlockedUids[0] ?? '';
  const reforgeBtn = g.rarity === 'rare' && firstUnlocked
    ? `<button type="button" data-v48-reforge-jewel-uid="${escHtmlV41(firstUnlocked)}" title="消耗 ${rerollCost.gold} 金币 + ${rerollCost.arcaneDust} 奥术粉尘重铸 1 枚未锁亮金宝珠" class="px-1.5 py-0.5 ruin-btn text-[10px]">🎲重铸</button>`
    : '';
  const salvageBtn = g.count === 1 && firstUnlocked
    ? `<button type="button" data-v48-salvage-jewel-uid="${escHtmlV41(firstUnlocked)}" class="px-1.5 py-0.5 ruin-btn text-[10px] text-rose-200">♻回收</button>`
    : '';
  const socketTargetUid = firstUnlocked || rep.jewelUid;
  const uidDetails = g.count > 1
    ? `<details class="mt-1 text-[10px] text-[#a9987e]">
        <summary class="cursor-pointer text-amber-300/90">展开 ${g.count} 枚独立 UID 明细</summary>
        <div class="mt-1 space-y-1 pl-1 border-l border-[#3a2f22]">
          ${g.jewels.map((j, idx) => `<div class="flex items-center justify-between gap-1.5">
            <span class="mono-num truncate">#${idx + 1} · ${escHtmlV41(j.jewelUid)}${j.locked ? ' 🔒' : ''}</span>
            <span class="inline-flex items-center gap-1 shrink-0">
              <button type="button" data-v48-toggle-jewel-lock-uids="${escHtmlV41(j.jewelUid)}" data-v48-lock-target="${j.locked ? '0' : '1'}" class="px-1 py-0.5 ruin-btn text-[10px]">${j.locked ? '解锁' : '锁定'}</button>
              ${!j.locked ? `<button type="button" data-v48-salvage-jewel-uid="${escHtmlV41(j.jewelUid)}" class="px-1 py-0.5 ruin-btn text-[10px] text-rose-200">回收</button>` : ''}
              <button type="button" data-v48-socket-jewel-uid="${escHtmlV41(j.jewelUid)}" class="px-1.5 py-0.5 ruin-btn text-[10px]">嵌此枚</button>
            </span>
          </div>`).join('')}
        </div>
      </details>`
    : `<div class="text-[10px] text-[#8d7d66] mono-num truncate">UID: ${escHtmlV41(rep.jewelUid)}</div>`;
  return `<div data-v48-jewel-group-count="${g.count}" class="p-2 rounded bg-[#191310] border ${borderCls} text-xs space-y-1">
    <div class="flex items-start justify-between gap-2">
      <div class="flex items-start gap-2 min-w-0">
        ${renderV41IconBoxHtml(getV41JewelIconUri(g.rarity, g.label), 'w-8 h-8', 'w-6 h-6', g.rarity === 'unique' ? 'border-amber-500/80' : 'border-yellow-500/70')}
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-bold ${g.rarity === 'unique' ? 'text-amber-300' : 'text-yellow-200'}">${escHtmlV41(g.label)}</span>
            <span class="text-[10px] text-[#b5a388]">(需Lv.${g.reqLevel})</span>
            ${countBadge}${lockBadge}
          </div>
          <div class="text-[11px] text-[#d5c3a3]">${escHtmlV41(g.statSummary)}</div>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-1 shrink-0">${groupLockBtn}${reforgeBtn}${salvageBtn}<button type="button" data-v48-socket-jewel-uid="${escHtmlV41(socketTargetUid)}" class="px-2 py-0.5 ruin-btn text-[10px]">镶嵌 →</button></div>
    </div>
    ${uidDetails}
  </div>`;
}

export function renderJewelDrawerCardsHtmlV48(
  proj: JewelProjectionResultV48,
  stacked: boolean,
): string {
  if (proj.totalJewels === 0) {
    return '<div class="col-span-full text-xs text-[#8e806a]">当前尚无待镶嵌的亮金宝珠或独特刻面宝珠。</div>';
  }
  if (proj.filteredGroups.length === 0) {
    return '<div class="col-span-full text-xs text-[#8e806a]">当前筛选条件下无匹配宝珠，可清空搜索词或切换品质/属性筛选。</div>';
  }
  if (!stacked) {
    return proj.filteredGroups
      .flatMap((g) => g.jewels.map((j) => renderSingleJewelExpandedCardHtml(j, g.statSummary)))
      .join('');
  }
  return proj.filteredGroups.map(renderGroupedJewelCardHtml).join('');
}

export function facetFamiliesForTargetV48(
  target: EquipmentInstanceV41 | null,
  hero: readonly (EquipmentInstanceV41 | null | undefined)[],
  merc: readonly (EquipmentInstanceV41 | null | undefined)[],
): ReadonlySet<string> {
  const families = new Set<string>();
  if (!target) return families;
  // 未穿戴的目标只检查自身，不能预设将由谁穿戴。
  const gear = [hero, merc].find(items => items.some(item => item?.itemUid === target.itemUid)) ?? [target];
  for (const item of gear) {
    for (const socket of item?.sockets ?? []) {
      if (socket.kind === 'jewel' && socket.jewel.uniqueJewelFamilyId) families.add(socket.jewel.uniqueJewelFamilyId);
    }
  }
  return families;
}

export function renderWorkshopJewelPickerHtmlV48(params: {
  readonly jewels: readonly JewelInstanceV41[];
  readonly selectedJewelUid: string;
  readonly rarityFilter: JewelRarityFilterV48;
  readonly equippedFacetFamilies: ReadonlySet<string>;
}): string {
  const proj = projectJewelDrawerV48(params.jewels, {
    rarity: params.rarityFilter,
    statTag: 'all',
    keyword: '',
  });
  const selectedJewel = params.jewels.find((j) => j.jewelUid === params.selectedJewelUid) ?? proj.filteredGroups[0]?.representative ?? null;
  const selLines = selectedJewel ? formatPayloadLinesZhV41(selectedJewel.payload) : [];
  const selFacetConflict = Boolean(
    selectedJewel?.uniqueJewelFamilyId && params.equippedFacetFamilies.has(selectedJewel.uniqueJewelFamilyId),
  );
  const rerollCost = JEWEL_REFORGE_COST_V48.reroll_rare;
  const selActions = selectedJewel
    ? `<span class="inline-flex items-center gap-1 shrink-0">
        <button type="button" data-v48-ws-toggle-jewel-lock="${escHtmlV41(selectedJewel.jewelUid)}" data-v48-lock-target="${selectedJewel.locked ? '0' : '1'}" class="px-1.5 py-0.5 ruin-btn text-[10px]">${selectedJewel.locked ? '🔓解锁' : '🔒锁定'}</button>
        ${selectedJewel.rarity === 'rare' && !selectedJewel.locked ? `<button type="button" data-v48-ws-reforge-jewel="${escHtmlV41(selectedJewel.jewelUid)}" class="px-1.5 py-0.5 ruin-btn-ember text-[10px]">🎲重铸(${rerollCost.gold}金+${rerollCost.arcaneDust}尘)</button>` : ''}
      </span>`
    : '';
  const selectedPreview = selectedJewel
    ? `<div data-v48-ws-selected-jewel="${escHtmlV41(selectedJewel.jewelUid)}" class="p-2.5 rounded bg-[#18130e] border border-amber-500/65 text-xs space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="font-bold ${selectedJewel.rarity === 'unique' ? 'text-amber-300' : 'text-yellow-200'}">当前选中宝珠：${escHtmlV41(selectedJewel.label)}（需Lv.${selectedJewel.reqLevel}）${selectedJewel.locked ? ' 🔒已锁' : ''}</span>
          ${selActions}
        </div>
        <div class="text-[11px] text-[#e6d6b8]">${escHtmlV41(selLines.join(' · '))}</div>
        <div class="text-[10px] text-[#9b8c74] mono-num">UID: ${escHtmlV41(selectedJewel.jewelUid)}</div>
        ${selFacetConflict ? '<div class="text-[11px] text-rose-300 font-semibold">⚠ 已穿戴同元素系独特刻面，同一穿戴者不可重复镶嵌同系刻面。</div>' : ''}
      </div>`
    : '<div class="p-2 rounded bg-[#14100d] border border-[#3a2f22] text-xs text-stone-400">当前尚无可用宝珠（地狱及以上可掉落独特彩虹刻面，Lv.24+ 可掉落亮金宝珠）。</div>';

  const rarityChip = (key: JewelRarityFilterV48, label: string) =>
    `<button type="button" data-v48-ws-jewel-rarity="${key}" class="px-2 py-0.5 text-[11px] ${params.rarityFilter === key ? 'ruin-btn-ember font-semibold' : 'ruin-btn'}">${escHtmlV41(label)}</button>`;

  const cards = proj.filteredGroups.length === 0
    ? '<div class="col-span-full text-xs text-stone-400">当前筛选下无可镶嵌宝珠。</div>'
    : proj.filteredGroups.map((g) => {
        const isPicked = Boolean(params.selectedJewelUid && g.jewelUids.includes(params.selectedJewelUid));
        const pickUid = isPicked ? params.selectedJewelUid : g.representative.jewelUid;
        const conflict = Boolean(g.uniqueJewelFamilyId && params.equippedFacetFamilies.has(g.uniqueJewelFamilyId));
        return `<button type="button" data-v48-ws-pick-jewel="${escHtmlV41(pickUid)}" class="p-2 rounded border text-left text-xs space-y-1 transition ${isPicked ? 'bg-[#221910] border-amber-400' : 'bg-[#14100d] border-[#3a2f22] hover:border-amber-500/70'}">
          <div class="flex items-center justify-between gap-1.5">
            <span class="font-bold ${g.rarity === 'unique' ? 'text-amber-300' : 'text-yellow-200'} truncate">${isPicked ? '▶ ' : ''}${escHtmlV41(g.label)}${g.lockedCount > 0 ? ' 🔒' : ''}</span>
            <span class="shrink-0 text-[10px] mono-num text-[#cbb894]">Lv.${g.reqLevel}${g.count > 1 ? ` · ×${g.count}` : ''}</span>
          </div>
          <div class="text-[11px] text-[#d5c3a3] line-clamp-2">${escHtmlV41(g.statSummary)}</div>
          ${conflict ? '<div class="text-[10px] text-rose-300">同系刻面已穿戴</div>' : ''}
        </button>`;
      }).join('');

  return `<div class="space-y-2">
    ${selectedPreview}
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <div class="text-xs font-bold text-fuchsia-200">◆ 可镶嵌宝珠速览（共 ${proj.totalJewels} 枚 · 归并 ${proj.totalGroups} 组完整属性）</div>
      <div class="inline-flex items-center gap-1">
        ${rarityChip('all', `全部(${proj.totalJewels})`)}
        ${rarityChip('unique', `刻面(${proj.uniqueCount})`)}
        ${rarityChip('rare', `亮金(${proj.rareCount})`)}
      </div>
    </div>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">${cards}</div>
  </div>`;
}
