import { h } from '../jsx-runtime';
import type { MercEquipComparisonResult, MercNetChip, MercSideItemSummary } from '../../core-sim/types';

function qualityCssForTag(tag: MercSideItemSummary['qualityClassTag']): string {
  if (tag === 'unique' || tag === 'runeword') return 'q-unique';
  if (tag === 'set') return 'q-set';
  if (tag === 'rare') return 'q-rare';
  if (tag === 'crafted') return 'q-crafted';
  if (tag === 'magic') return 'q-magic';
  if (tag === 'superior') return 'text-stone-200';
  return 'text-stone-300';
}

function chipToneClass(chip: MercNetChip): string {
  const base = chip.bold ? 'font-bold ' : '';
  if (chip.tone === 'up') return base + 'text-[#7fd18b]';
  if (chip.tone === 'down') return base + 'text-[#e08080]';
  if (chip.tone === 'gold') return base + 'text-amber-300';
  if (chip.tone === 'cyan') return base + 'text-[#67e8f9]';
  if (chip.tone === 'eth') return base + 'q-eth';
  return base + 'text-stone-400';
}

function renderEligibilityBadge(diff: MercEquipComparisonResult) {
  if (diff.canEquip) {
    return (
      <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-950/90 border border-emerald-600/50 text-emerald-200">
        ✓ {diff.mercShortTab}可穿
      </span>
    );
  }
  return (
    <span className="text-[10px] px-1.5 py-0.2 rounded bg-red-950/80 border border-red-600/50 text-red-300">
      {!diff.okClass ? '⚠ 职业专武限制' : `⚠ 需Lv.${diff.reqLvl}${diff.reqStr ? `/力${diff.reqStr}` : ''}`}
    </span>
  );
}

/**
 * Compact Hero-style Mercenary Gear Comparison Card (`v64` UX refinement):
 * Matches `buildHeroSingleSlotDiffCard` (~3 compact rows instead of a tall 2-column duplicate grid).
 */
export function MercEquipDiffCard({ diff }: { diff: MercEquipComparisonResult }) {
  const oldCard = diff.oldEquippedCard;

  if (!oldCard.exists) {
    return (
      <div className="mt-2 px-2.5 py-1.5 bg-[#121915] border border-emerald-800/55 text-[11px] text-[#9ec7b0] mono-num flex flex-wrap items-center justify-between gap-1 text-left">
        <span>
          ▲ {diff.headerTitle}（{diff.mercShortTab} · {diff.slotCn}）：当前空置可直接穿戴，全部词缀与光环为纯正向净增益
        </span>
        {renderEligibilityBadge(diff)}
      </div>
    );
  }

  const compactOldMods = oldCard.topModLines.slice(0, 4).join(' · ');

  return (
    <div className="mt-2 p-2.5 bg-[#121614] border border-emerald-800/55 text-[11px] mono-num space-y-1 text-left">
      <div className="flex flex-wrap items-center justify-between gap-1 pb-1 border-b border-stone-800/90">
        <span className="text-stone-400">
          ⇄ {diff.headerTitle}（{diff.mercShortTab}在穿）：
          <strong className={qualityCssForTag(oldCard.qualityClassTag)}>{oldCard.displayName}</strong>{' '}
          <span className="text-[10px] text-stone-500">(iLvl {oldCard.ilvl})</span>
        </span>
        <span className="text-stone-400 flex flex-wrap items-center gap-1">
          <span>{oldCard.primaryMetric}</span>
          {oldCard.etherealState === 'broken' ? <span className="text-red-400 font-bold">[无形破损]</span> : null}
          {oldCard.etherealState === 'intact' ? <span className="q-eth font-semibold">[无形·免损]</span> : null}
          {oldCard.socketText ? <span>· {oldCard.socketText}</span> : null}
          {renderEligibilityBadge(diff)}
        </span>
      </div>
      {compactOldMods ? (
        <div className="text-[10px] text-[#8ca6bf] leading-snug truncate" title={compactOldMods}>
          在穿词缀：{compactOldMods}
          {oldCard.extraModCount > 0 ? ` (+${oldCard.extraModCount}条)` : ''}
        </div>
      ) : null}
      <div className="pt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
        <span className="text-emerald-300/85">随从换装净变化：</span>
        {diff.netChips.length > 0 ? (
          diff.netChips.map((chip, idx) => (
            <span key={idx} className={chipToneClass(chip)}>
              {chip.text}
            </span>
          ))
        ) : (
          <span className="text-stone-400">核心攻防面板与帧率档位完全持平</span>
        )}
      </div>
    </div>
  );
}
