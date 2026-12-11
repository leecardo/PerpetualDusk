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

function GearSideBox({ card }: { card: MercSideItemSummary }) {
  if (!card.exists) {
    return (
      <div className="p-2 rounded bg-[#0f1512] border border-emerald-800/40 space-y-1">
        <div className="flex items-center justify-between text-[10px] text-emerald-300/90">
          <span>{card.roleBadge}</span>
          <span>空槽位</span>
        </div>
        <div className="text-xs font-semibold text-stone-400">{card.displayName}</div>
        <div className="text-[10px] text-emerald-300/80 leading-snug">
          穿戴后新装备全部基础属性、词缀与光环均为 100% 纯净增益
        </div>
      </div>
    );
  }

  return (
    <div
      className={`p-2 rounded ${
        card.isCandidate ? 'bg-[#101915] border border-emerald-500/45' : 'bg-[#141210] border border-stone-700/80'
      } space-y-1`}
    >
      <div className="flex items-center justify-between gap-1 text-[10px]">
        <span className={card.isCandidate ? 'text-emerald-300 font-semibold' : 'text-stone-400'}>{card.roleBadge}</span>
        <span className="text-stone-400">iLvl {card.ilvl}</span>
      </div>
      <div className={`text-[11px] font-bold truncate ${qualityCssForTag(card.qualityClassTag)}`} title={card.displayName}>
        {card.displayName}
      </div>
      <div className="text-[10px] text-stone-300 flex flex-wrap items-center gap-1">
        <span>{card.primaryMetric}</span>
        {card.etherealState === 'broken' ? <span className="text-red-400 font-bold">[无形破损]</span> : null}
        {card.etherealState === 'intact' ? <span className="q-eth font-semibold">[无形·随从免损]</span> : null}
        {card.socketText ? <span className="text-stone-300">{card.socketText}</span> : null}
      </div>
      <div
        className={`text-[10px] ${
          card.isCandidate ? 'text-[#9ec7b0]' : 'text-[#8ca6bf]'
        } leading-snug space-y-0.5 pt-0.5 border-t border-stone-800/80`}
      >
        {card.topModLines.length > 0 ? (
          card.topModLines.map((line, i) => (
            <div key={i} className="truncate" title={line}>
              · {line}
            </div>
          ))
        ) : (
          <div className="text-stone-500">· 无额外魔法词缀</div>
        )}
        {card.extraModCount > 0 ? <div className="text-stone-500">…其余 {card.extraModCount} 条词缀</div> : null}
      </div>
    </div>
  );
}

export function MercEquipDiffCard({ diff }: { diff: MercEquipComparisonResult }) {
  return (
    <div className="mt-2 p-2.5 rounded-lg bg-[#0f1412] border border-emerald-700/55 text-[11px] mono-num space-y-2 text-left">
      <div className="flex flex-wrap items-center justify-between gap-1 pb-1 border-b border-emerald-900/70">
        <span className="text-emerald-200 font-semibold">
          🛡 {diff.headerTitle}（{diff.mercShortTab} · {diff.slotCn} · 当前{diff.curFrames}帧）
        </span>
        {diff.canEquip ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-600/50 text-emerald-200">
            ✓ {diff.mercShortTab}可穿戴
          </span>
        ) : (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-950/80 border border-red-600/50 text-red-300">
            {!diff.okClass ? '⚠ 职业专武限制' : `⚠ 需Lv.${diff.reqLvl}${diff.reqStr ? `/力${diff.reqStr}` : ''}`}
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <GearSideBox card={diff.candidateCard} />
        <GearSideBox card={diff.oldEquippedCard} />
      </div>
      <div className="pt-1 border-t border-emerald-900/60 space-y-0.5">
        <div className="text-[10px] text-emerald-300/85">⇄ 换装后【{diff.mercShortTab}】实战属性与档位净变化：</div>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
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
    </div>
  );
}
