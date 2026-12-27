import { V4_ELEMENTS, type CharacterBuildSpecV4 } from '../contracts/index.js';
import { previewCarrierActionV48, unpaidEquipmentTriggersV48 } from '../itemization/carrierPreviewV48.js';
import { getThreePieceSetByIdV41 } from '../itemization/catalogUniquesAndSetsV41.js';
import type { CompiledLoadoutSnapshotV41 } from '../itemization/loadoutAggregatorV41.js';
import { ELEM_ZH_V44 } from './masteryGrowthAndStatusV44.js';

type Cycle = NonNullable<ReturnType<typeof previewCarrierActionV48>>;

function actionSummary(cycle: Cycle): string {
  const parts = cycle.actions.map(a => {
    const segments = a.segments.map(s => {
      const hand = s.hand === 'off' ? '副手' : '主手';
      const carrier = cycle.kind === 'W' ? hand : cycle.kind;
      return `${carrier} ${s.normal.toFixed(1)}–${s.crit.toFixed(1)}（暴击 ${(100 * s.critChance).toFixed(1)}%）`;
    });
    return `${segments.join(' + ')} / ${a.frames}F`;
  });
  if (cycle.actions.length > 1) parts.push(`交替周期 ${cycle.frames}F`);
  const first = cycle.actions[0];
  if (cycle.kind === 'W' && !cycle.actions.some(a => a.segments.some(s => s.hand === 'off'))) {
    parts.push('仅主手，副手局部词条无效');
  }
  if (first.kickBonus) parts.push(`副手踢击补偿 +${(first.kickBonus * 100).toFixed(2)}%（仅局部攻速、ED）`);
  if (first.cloneScale) parts.push(`U 生效时分身另复刻税前 ×${first.cloneScale.toFixed(4)}，召唤与机关词条无效`);
  return parts.join(' · ');
}

export function carrierPreviewRowsV48(build: CharacterBuildSpecV4, snap: CompiledLoadoutSnapshotV41, before?: CompiledLoadoutSnapshotV41) {
  const rows = [];
  for (const slot of ['P', 'Q'] as const) {
    const cycle = previewCarrierActionV48(build, snap, slot);
    const prev = before && previewCarrierActionV48(build, before, slot);
    if (!cycle && !prev) continue;
    const notes = ['单个普通目标、无印记或异常'];
    if (slot === 'Q') notes.push(build.primaryMasteryId === '6B' ? '消耗一珠' : '满副资源');
    if (cycle?.kind === 'C') notes.push(`兽身点伤 ${snap.clawBodyFlat.join('/')}，原始缩放 ${(100 * snap.clawBodyScale).toFixed(1)}%`);
    const current = cycle ? actionSummary(cycle) : '载体或资源不足';
    let valueZh = current;
    if (before) {
      const previous = prev ? actionSummary(prev) : '不可用';
      if (current !== previous) valueZh = `${previous} → ${current}`;
      let missed = false;
      for (const a of cycle?.actions ?? []) {
        const old = prev?.actions.find(p => p.hand === a.hand);
        if (old && a.ias !== old.ias && a.frames === old.frames) {
          missed = true;
          const hand = a.hand === 'off' ? '副手' : '主手';
          notes.push(`${cycle.kind === 'W' ? hand : cycle.kind}攻速未跨断点`);
        }
      }
      if (valueZh === current && !missed) continue;
    }
    rows.push({ labelZh: `${slot} 直击税前范围`, valueZh, sourceZh: notes.join(' · ') });
  }
  return rows;
}

function handMode(snap: CompiledLoadoutSnapshotV41): string {
  if (snap.mainHandCarrier?.twoHanded) return '双手武器';
  if (snap.offHandCarrier?.actionBaseKind === 'B') return '武器盾牌';
  if (snap.offHandCarrier?.actionBaseKind === 'W' && snap.mainHandCarrier?.actionBaseKind === 'W') return '双持';
  return snap.mainHandCarrier ? '单持' : '无主手';
}

export function compareCarrierLoadoutsV48(build: CharacterBuildSpecV4, before: CompiledLoadoutSnapshotV41, after: CompiledLoadoutSnapshotV41): string[] {
  const reasons: string[] = [];
  const off = after.offHandCarrier;
  const old = before.offHandCarrier;
  if (off?.actionBaseKind === 'W' && (old?.localEd !== off.localEd || old.localIasPct !== off.localIasPct
    || old.localCritChance !== off.localCritChance || off.localFlat.some((n, i) => n !== old.localFlat[i]))) {
    const q = previewCarrierActionV48(build, after, 'Q');
    if (q?.kind === 'W' && !q.actions.some(a => a.segments.some(s => s.hand === 'off'))) {
      reasons.push('Q 仅主手，副手局部词条无效');
    }
  }
  if (build.primaryMasteryId === '6C' && (before.summonDamageInc !== after.summonDamageInc || before.summonIasPct !== after.summonIasPct
    || before.summonLifeInc !== after.summonLifeInc || before.constructCap !== after.constructCap)) {
    reasons.push('召唤词条仅作用于召唤物，机关容量仅作用于机关，均不影响分身');
  }
  if (handMode(before) !== handMode(after)) reasons.push(`${handMode(before)} → ${handMode(after)}`);
  for (const [id, count] of Object.entries(before.activeSetCounts)) {
    const next = after.activeSetCounts[id] ?? 0;
    if (count >= 2 && next < count) reasons.push(`${getThreePieceSetByIdV41(id)?.setLabel ?? id} ${count}→${next} 件，失去 ${count} 件效果`);
  }
  V4_ELEMENTS.forEach((element, i) => {
    if (before.sunderAuthorizedMask[i] && !after.sunderAuthorizedMask[i]) reasons.push(`失去${ELEM_ZH_V44[element]}破免`);
    if (before.maxResCaps[i] > after.maxResCaps[i]) reasons.push(`${ELEM_ZH_V44[element]}抗上限 ${before.maxResCaps[i]}%→${after.maxResCaps[i]}%`);
  });
  for (const id of unpaidEquipmentTriggersV48(build, after)) reasons.push(`满蓝扣除保留与战术底线后，触发不可支付：${id}`);
  for (const row of carrierPreviewRowsV48(build, after, before)) reasons.push(`${row.labelZh}：${row.valueZh}（${row.sourceZh}）`);
  return reasons;
}
