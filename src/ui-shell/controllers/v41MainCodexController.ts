import { CLASS_LABELS_ZH_V41 } from './v41ItemFormatterZh';
import { replaceHtmlPreservingDetails } from './detailsState';
import { renderSafeHtml } from './renderSafeHtml';
import { secondaryGuide, skillGuide, skillRoles } from './skillGuide';
import { channelText, pairEffect } from './masteryCopy';
import { primaryNumbersHtml, secondaryNumbersHtml, keystoneNumbersHtml } from './masteryNumbers';
import { V4_POINT_BUDGET as points } from '../../core-sim/v4/contracts/ids';
import { clearSocketsWarning, corruptionWarning } from './workshopCopy';
import {
  ALL_18_THREE_PIECE_SETS_V41,
  ALL_18_UNIQUE_FACET_JEWELS_V41,
  ALL_24_GEMS_V41,
  ALL_24_RUNES_V41,
  ALL_36_RUNEWORDS_V41,
  ALL_RELIC_DEFINITIONS_V41,
  resolveSearchAliasTermsV47,
  sanitizeRouteCodesForPlayerZh,
  V4_STATIC_REGISTRY_BUNDLE,
  getMasteryDualBranchSpecsV4,
  type V41LiveSession,
} from '../../core-sim';
import {
  getV41EquipmentIconUri,
  getV41RelicIconUri,
  getV41RuneIconUri,
  renderV41IconBoxHtml,
  renderV41InlineMiniIconHtml,
} from './v41IconRenderer';
import { RealStageBridge } from '../../render-stage/stageBridge';
import { escHtmlV41, formatPayloadLinesZhV41 } from './v41ItemFormatterZh';
import { dropText, playerCatalog, searchText } from './playerCatalog';
import { getActiveV41LiveSession, renderV41GrailAndCodexDom, V41_MASTERY_LABELS_ZH } from './v41SanctuaryDomRender';
import { getWaypointUiStateV42, renderCodexMiSourceButtonHtmlV42 } from './waypointAndCodexUiV42';
import {
  buildCodexCombatAndMasterySearchEntriesV43,
  MASTERY_COMBAT_QUICK_REF_V43,
  renderCombatAttributesWikiChapterHtmlV43,
  renderMasteryHeaderTagsHtmlV43,
  renderSecondaryFeatureBadgesHtmlV43,
  renderSecondaryFourPillarsAndConversionGuideHtmlV43,
} from './v43CodexCombatAndMasteryWiki';

const sunderCost = '元素与秘法破免契石使自身对应抗性降低 35%（秘法另降 8% 最大法力），物理破免契石使受到的物理伤害增加 12%。';

const CHAPTER_BREADCRUMBS_ZH: Readonly<Record<string, string>> = {
  walkthrough: '新手指南 / 新手入门',
  build_master_guide: '新手指南 / 职业与流派',
  runewords: '装备与配方 / 符文之语',
  class_sets: '装备与配方 / 职业套装',
  mechanics: '装备与配方 / 装备打造与圣物',
  catalog_search: '装备与配方 / 装备与材料图鉴',
  masteries: '职业与机制 / 副专精与职业搭配',
  breakpoints: '职业与机制 / 战斗属性',
  proprietary_systems: '职业与机制 / 常见问题',
};

function renderWalkthroughHtml(heroLevel: number): string {
  const stages = [
    {
      lv: 'Lv.1 – Lv.30',
      active: heroLevel <= 30,
      title: '普通 · 先学会使用主攻技能',
      body: '在角色页选择主专精，先给起手技能加点，再解锁主攻。想做第一件符文之语？在祭坛选一件有两个空孔的灰白装备，查看适用配方，按顺序镶入符文。打败第 5 幕首领后回营。',
    },
    {
      lv: 'Lv.31 – Lv.58',
      active: heroLevel >= 31 && heroLevel <= 58,
      title: '噩梦 · 先补抗性，再追求伤害',
      body: '全抗性降低 40%。如果经常阵亡，先到角色页的战斗详情查看哪一项抗性最低，再到祭坛为装备添加或强化对应词缀。收集同一套装的两件或三件，可以获得额外加成。',
    },
    {
      lv: 'Lv.59 – Lv.82',
      active: heroLevel >= 59 && heroLevel <= 82,
      title: '地狱 · 遇到免疫怎么办？',
      body: '全抗性降低 100%。如果敌人免疫你的主攻伤害，尝试副专精阶段 3 转伤（物转元素、跨元素互转或法系转物理），或在圣物匣放入对应的破免契石。每枚占 2 格。' + sunderCost,
    },
    {
      lv: 'Lv.83 – Lv.99',
      active: heroLevel >= 83,
      title: '折磨深渊 · 寻找更强的装备',
      body: '全抗性降低 120%。留意带有太古词缀（★T0）的装备。先完成常规打造，再考虑腐化：腐化可能没有提升，而且会耗尽全部锻造潜能。',
    },
  ];
  return `<div class="space-y-2.5 text-xs">
    ${stages
      .map(
        (s) => `<div class="p-3 rounded-lg border ${s.active ? 'border-amber-500/80 bg-[#1e1710]' : 'border-[#3a2f22] bg-[#14100d]'} space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-amber-200">${escHtmlV41(s.title)}</span>
            <span class="mono-num text-[11px] px-2 py-0.5 rounded ${s.active ? 'bg-amber-900/70 text-amber-100 font-bold' : 'bg-stone-900 text-[#a89880]'}">${s.lv}${s.active ? ' · 按等级推荐' : ''}</span>
          </div>
          <p class="text-[#d2c3aa] leading-relaxed">${escHtmlV41(s.body)}</p>
        </div>`,
      )
      .join('')}
  </div>`;
}

const routes = V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.map(m => {
  const guide = skillGuide[m.masteryId];
  const branches = getMasteryDualBranchSpecsV4(m.masteryId);
  const qRef = MASTERY_COMBAT_QUICK_REF_V43[m.masteryId];
  const skills = Object.values(m.slots).map(s => `${s.label}（${skillRoles[m.masteryId][s.slot]}）：${guide[s.slot]}`);
  const choices = [branches.L, branches.R].map(b =>
    `${b.titleZh}：${guide[b.branch]}（${Object.values(b.skillNames).join('、')}）`);
  const refLine = qRef ? `主属性：${qRef.attrZh} · 攻击方式：${qRef.carrierZh} · 速度：${qRef.speedZh} · ${qRef.noteZh}` : '';
  return { id: m.masteryId, title: V41_MASTERY_LABELS_ZH[m.masteryId], style: guide.style, refLine, lines: [...skills, ...choices] };
});

function pairEffects(p: typeof V4_STATIC_REGISTRY_BUNDLE.dualPairs[number]) {
  return p.variants.map(v => `${V41_MASTERY_LABELS_ZH[v.secondaryMasteryId]}：${pairEffect(p.primaryClassId, v.secondaryMasteryId, v.template)}`).join('；');
}

function renderBuildMasterGuideHtml(v41: V41LiveSession | null): string {
  const foundSet = new Set(v41?.getSession().grail.discoveredCatalogIds ?? []);
  const cards = ALL_18_THREE_PIECE_SETS_V41.map((s) => {
    const masZh = V41_MASTERY_LABELS_ZH[s.primaryMasteryId] ?? s.primaryMasteryId;
    const route = routes.find(r => r.id === s.primaryMasteryId)!;
    const litCnt = s.pieces.filter((p) => foundSet.has(p.catalogId)).length;
    const qRef = MASTERY_COMBAT_QUICK_REF_V43[s.primaryMasteryId];
    return `<div class="p-2.5 rounded-lg bg-[#15110d] border border-[#3a2f22] space-y-1 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span class="font-bold text-amber-200">${escHtmlV41(masZh)}</span>
        <span class="text-[11px] mono-num text-emerald-300">专属套已点亮 ${litCnt}/3</span>
      </div>
      ${renderMasteryHeaderTagsHtmlV43(s.primaryMasteryId)}
      <p>${escHtmlV41(route.style)}</p>
      ${qRef ? `<p class="text-[11px] text-[#cbb894]">${escHtmlV41(qRef.noteZh)}</p>` : ''}
      <details data-detail-key="mastery:${s.primaryMasteryId}"><summary class="cursor-pointer text-sky-200">查看技能和分支</summary>${route.lines.map(line => `<p class="mt-1">${escHtmlV41(line)}</p>`).join('')}${primaryNumbersHtml(V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(m => m.masteryId === s.primaryMasteryId)!)}</details>
      <div class="text-emerald-200 font-semibold">本命三件套：【${escHtmlV41(s.setLabel)}】</div>
      <div class="text-[11px] text-[#cbb894]">2件：${escHtmlV41(formatPayloadLinesZhV41(s.twoPieceBonus).join(' · '))}</div>
      <div class="text-[11px] text-amber-200/90">3件：${escHtmlV41(formatPayloadLinesZhV41(s.threePieceBonus).join(' · '))}</div>
    </div>`;
  }).join('');
  return `<div class="space-y-2.5">
    <div class="text-xs text-[#cbb894]">每张流派卡顶部直接标明「主加属性 · 攻击方式 · 出手速度」。点亮代表曾经收集过，只有穿上套装才能获得套装加成。</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">${cards}</div>
  </div>`;
}

function renderRunewordsChapterHtml(v41: V41LiveSession | null): string {
  const runes: Readonly<Record<string, number>> = v41?.getSession().wallet.runes ?? {};
  const rwCards = ALL_36_RUNEWORDS_V41.map((rw) => {
    const ready = rw.sequence.every((rid, i) => (runes[rid] ?? 0) >= rw.sequence.slice(0, i + 1).filter(id => id === rid).length);
    const seqHtml = rw.sequence
      .map((rid) => {
        const cnt = runes[rid] ?? 0;
        return `<span class="px-1.5 py-0.5 rounded text-[10px] mono-num border inline-flex items-center gap-1 ${cnt > 0 ? 'bg-amber-950/70 border-amber-500/70 text-amber-200 font-bold' : 'bg-stone-900 border-stone-700 text-stone-400'}">${renderV41InlineMiniIconHtml(getV41RuneIconUri(rid), 'w-3.5 h-3.5')}${rid}(×${cnt})</span>`;
      })
      .join(' → ');
    const midVal = (rw.rollableRange.min + rw.rollableRange.max) / 2;
    const stats = formatPayloadLinesZhV41(rw.buildPayload(midVal)).join(' · ');
    return `<div class="p-2.5 rounded-lg border ${ready ? 'border-amber-500/80 bg-[#1e1710]' : 'border-[#382e22] bg-[#14100d]'} space-y-1 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span class="font-bold text-amber-300">【${escHtmlV41(rw.label)}】(${rw.sequence.length}孔 · 需Lv.${rw.reqLevel})${(rw.allowedCategories.some((c) => c === 'wand' || c === 'staff' || c === 'caster_focus') && rw.allowedCategories.some((c) => c === 'claw' || c === 'one_hand_sword' || c === 'scepter' || c === 'dagger')) ? ' <span data-v46-codex-rw-cross-host="1" class="px-1 py-0.5 rounded bg-teal-950/80 border border-teal-500/70 text-teal-200 text-[10px]">法器/兵刃双宿主</span>' : ''}</span>
        <span class="text-[10px] px-1.5 py-0.5 rounded ${ready ? 'bg-emerald-950/80 text-emerald-200 border border-emerald-600/60' : 'bg-stone-900 text-stone-400'}">${ready ? '✓ 符文齐备' : '待收集'}</span>
      </div>
      <div class="flex flex-wrap items-center gap-1">${seqHtml}</div>
      <div class="text-[11px] text-[#d5c3a3]">${escHtmlV41(stats)}</div>
    </div>`;
  }).join('');

  const runeStrip = ALL_24_RUNES_V41.map((r) => {
    const cnt = runes[r.runeId] ?? 0;
    const rBdr = r.tierBand === 'high' ? 'border-amber-500/80' : r.tierBand === 'mid' ? 'border-sky-500/70' : 'border-stone-700';
    return `<div class="p-2 rounded bg-[#14100d] border border-[#342a1f] text-[11px] flex items-center justify-between gap-1.5">
      <span class="text-amber-200 font-semibold flex items-center gap-1.5 min-w-0">${renderV41IconBoxHtml(getV41RuneIconUri(r.runeId), 'w-7 h-7', 'w-5 h-5', rBdr)}<span class="truncate">${escHtmlV41(r.label)} (Lv.${r.reqLevel})</span></span>
      <span class="mono-num shrink-0 ${cnt > 0 ? 'text-emerald-300 font-bold' : 'text-stone-500'}">库存 ×${cnt}</span>
    </div>`;
  }).join('');

  return `<div class="space-y-3">
    <div class="text-xs font-bold text-amber-200">共 ${ALL_36_RUNEWORDS_V41.length} 道符文之语：选择适用的灰白装备，孔数须与配方相同。按从左到右的顺序镶嵌，括号内是你的库存。属性为示例值。</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">${rwCards}</div>
    <div class="pt-2 border-t border-stone-800 text-xs font-bold text-amber-200">符文库存与使用等级</div>
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">${runeStrip}</div>
  </div>`;
}

function renderClassSetsChapterHtml(v41: V41LiveSession | null): string {
  const found = new Set(v41?.getSession().grail.discoveredCatalogIds ?? []);
  const cards = ALL_18_THREE_PIECE_SETS_V41.map((s) => {
    const masZh = V41_MASTERY_LABELS_ZH[s.primaryMasteryId] ?? s.primaryMasteryId;
    const piecesHtml = s.pieces
      .map((p) => {
        const hit = found.has(p.catalogId);
        return `<span class="px-2 py-0.5 rounded text-[11px] border inline-flex items-center gap-1 ${hit ? 'bg-emerald-950/70 border-emerald-500/70 text-emerald-200 font-semibold' : 'bg-stone-900 border-stone-700 text-stone-400'}">${renderV41InlineMiniIconHtml(getV41EquipmentIconUri(p.baseId, 'set'), 'w-4 h-4')}${hit ? '★ ' : '◇ '}${escHtmlV41(p.label)} · ${escHtmlV41(p.acquisitionSource)}</span>`;
      })
      .join('');
    return `<div class="p-3 rounded-lg bg-[#15110d] border border-[#3a2f22] space-y-1.5 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-bold text-emerald-300 text-sm">【${escHtmlV41(s.setLabel)}】</span>
        <span class="text-[11px] text-amber-200">${escHtmlV41(masZh)} · 出处：${escHtmlV41(dropText(s.acquisitionSource))}</span>
      </div>
      <div class="flex flex-wrap gap-1.5">${piecesHtml}</div>
      <div class="text-[11px] text-emerald-200">(2件套) ${escHtmlV41(formatPayloadLinesZhV41(s.twoPieceBonus).join(' · '))}</div>
      <div class="text-[11px] text-amber-200 font-semibold">(3件套) ${escHtmlV41(formatPayloadLinesZhV41(s.threePieceBonus).join(' · '))}</div>
    </div>`;
  }).join('');
  return `<div class="space-y-2.5">${cards}</div>`;
}

function renderMechanicsAndWorkshopHtml(): string {
  const crafts = [
    ['添加或强化词缀', '消耗锻造潜能、金币、奥术粉尘和 1 个铁匠碎块。最高可升至 T1，太古词缀只在折磨难度掉落。'],
    ['重置词缀数值', '消耗锻造潜能、80 金币和 6 份奥术粉尘。词缀等级不变，数值可能变低。'],
    ['制作橙装', '用 120 金币、25 份奥术粉尘、完美宝石和 索尔(R09)～法尔(R14) 重铸装备。'],
    ['打孔', '花费 100 金币和 2 个铁匠碎块。可打孔数取决于装备类型和品质。'],
    ['镶嵌', '将符文、宝石或宝珠放入空孔。制作符文之语前先核对装备类型、孔数和符文顺序。'],
    ['清空镶孔', clearSocketsWarning],
    ['合成材料', '3 颗同色同级宝石合成 1 颗更高级的宝石。符文合成所需数量请在祭坛查看。'],
    ['提升底材等级', '普通升扩展需要 250 金币和 索尔(R09)，扩展升精华需要 600 金币和 乌姆(R17)。每次还需一颗完美宝石，先确认升级后仍能穿戴。'],
    ['瓦尔腐化', corruptionWarning],
    ['拆解', '装备会消失，换回金币和奥术粉尘。先检查镶孔，取回需要保留的宝石和宝珠。'],
    ['咒印直铸（防御池 / 专精池）', '消耗 10 点锻造潜能、双倍金币粉尘、2 枚碎块及渊瘴凝粹或冥河咒印，在蓝/黄/橙/特绿空词位直接按 55/35/10 权重抽取合法的 T3～T1 词缀（55% T3 / 35% T2 / 10% T1，允许锁定保护中直接施工）。'],
  ];
  const sunderList = ALL_RELIC_DEFINITIONS_V41.filter((r) => r.isSunderRelic)
    .map((r) => `<div class="p-2 rounded bg-[#181110] border border-rose-800/60 text-[11px] text-rose-200 flex items-center gap-2">${renderV41IconBoxHtml(getV41RelicIconUri(r.relicDefId, true, r.size), 'w-8 h-8', 'w-6 h-6', 'border-rose-500/75')}<div><strong>${escHtmlV41(r.label)}</strong> (占${r.size}格 · Lv.${r.reqLevel})：${escHtmlV41(formatPayloadLinesZhV41(r.payload).join(' · '))}</div></div>`)
    .join('');

  return `<div class="space-y-3 text-xs">
    <div class="font-bold text-amber-200">赫拉迪姆祭坛 · 选择打造方式</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
      ${crafts.map(([t, d]) => `<div class="p-2.5 rounded bg-[#14100d] border border-[#3a2f22]"><div class="font-bold text-amber-200">${escHtmlV41(t)}</div><div class="text-[11px] text-[#cbb894] mt-0.5">${escHtmlV41(d)}</div></div>`).join('')}
    </div>
    <div class="pt-2 border-t border-stone-800 font-bold text-rose-200">3×3 圣物匣（3 → 6 → 9 格）与六系破免契石（最多同时佩挂 2 枚异系破免）</div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">${sunderList}</div>
    <div class="text-[11px] text-[#b8a78c]">${ALL_24_GEMS_V41.length} 种宝石的效果随镶嵌部位而变。${ALL_18_UNIQUE_FACET_JEWELS_V41.length} 种彩虹刻面宝珠中，同一系列每人只能使用一颗；另有 4 种辟邪小护符（解毒/止血/镇火/抗寒，每类最多佩挂 2 枚）用于针对跨波叠层异常。英雄与随从分开计算。</div>
  </div>`;
}

const CLASS_LABELS_WIKI_ZH: Readonly<Record<string, string>> = CLASS_LABELS_ZH_V41;

function renderDualMasteryWikiHtml(): string {
  const secCards = V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries
    .map((sm) => {
      const clsZh = CLASS_LABELS_WIKI_ZH[sm.classId] ?? sm.classId;
      const cleanTitle = sanitizeRouteCodesForPlayerZh(sm.label.replace(/^副专精·/, ''));
      const resText = sanitizeRouteCodesForPlayerZh(sm.resonanceChoices.map((r) => r.label).join(' / '));
      const convText = sm.transmutationChannels.map((c) => channelText(c)).join('、');
      const inhText = sm.inheritanceChoices
        .map((inh) => `${inh.label}${inh.replacesSlot === 'T' ? '[可替战术键]' : ''}${inh.grantsSecondResource ? '[借用资源]' : ''}`)
        .join(' / ');
      return `<div class="p-2.5 rounded-lg bg-[#14100d] border border-[#3a2f22] space-y-1 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-amber-200">${escHtmlV41(clsZh)} · ${escHtmlV41(cleanTitle)}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-teal-950/70 border border-teal-700/60 text-teal-200">副专精百科</span>
        </div>
        ${renderSecondaryFeatureBadgesHtmlV43(sm)}
        <p>${escHtmlV41(secondaryGuide[sm.masteryId])}</p>
        <div class="text-[11px] text-[#d5c3a3]"><strong>专精共鸣：</strong>${escHtmlV41(resText)}</div>
        <div class="text-[11px] text-teal-200/95"><strong>转化方向：</strong>${escHtmlV41(convText)}</div>
        <div class="text-[11px] text-amber-200/90"><strong>传承秘技：</strong>${escHtmlV41(inhText)}</div>
        ${secondaryNumbersHtml(sm)}
      </div>`;
    })
    .join('');

  const pairCards = V4_STATIC_REGISTRY_BUNDLE.classes
    .map((cls) => {
      const clsZh = CLASS_LABELS_WIKI_ZH[cls.classId] ?? cls.label;
      const pairs = V4_STATIC_REGISTRY_BUNDLE.dualPairs.filter((p) => p.primaryClassId === cls.classId);
      const listHtml = pairs
        .map((p) => {
          const secZh = CLASS_LABELS_WIKI_ZH[p.secondaryClassId] ?? p.secondaryClassId;
          const drivers = pairEffects(p);
          return `<div class="text-[11px] text-[#cbb894]"><strong>${escHtmlV41(secZh)} · ${escHtmlV41(p.title)}</strong><br>${escHtmlV41(drivers)}</div>`;
        })
        .join('');
      return `<div class="p-2.5 rounded-lg bg-[#15110d] border border-[#3a2f22] space-y-1">
        <div class="font-bold text-amber-300 text-xs">主修【${escHtmlV41(clsZh)}】的搭配</div>
        ${listHtml}
      </div>`;
    })
    .join('');

  return `<div class="space-y-3 text-xs text-[#d6c5a9] leading-relaxed">
    <div class="p-3 rounded-lg bg-[#15110d] border border-amber-700/60 space-y-1.5">
      <div class="font-bold text-amber-200 text-sm">技能点怎么分？</div>
      <div><strong>主专精最多 ${points.maxPrimaryHardPoints} 点。</strong>按解锁顺序，起手、主攻、战术、终极技能分别最多投入 ${points.slotCaps.P}、${points.slotCaps.Q}、${points.slotCaps.T}、${points.slotCaps.U} 点。主专精累计投入 ${points.branchUnlockHardPoints} 点后可选分支，满 30 点解锁专精觉醒。更换已锁定的路线需要洗点。</div>
      <div><strong>${points.secondaryUnlockLevel} 级开放副专精，最多 ${points.maxSecondaryHardPoints} 点。</strong>可以兼修其他职业，也可以选择本职精研。共鸣、转化、传承、基石每栏最多 ${points.secondaryColumnCap} 点。装备增加的技能等级不计入解锁条件。</div>
      <div><strong>共鸣</strong>选一种常驻加成。<strong>转化</strong>可以改变阶段 3 伤害类型（物理转法系、跨元素互转或法系转物理），或让永久属性提供额外收益。投入 ${points.dualTransmuteUnlockPoints} 点后，支持两种转化的路线可分配点数给第二种效果。</div>
      <div><strong>传承</strong>在该栏投入 1、5、10、15 点时解锁各阶段效果（支持自适应法术附魔、低耗飞弹、借用副职资源与主动替换战术键）。<strong>基石</strong>需要主专精累计 ${points.keystoneMinPrimaryPoints} 点、副专精累计 ${points.keystoneMinSecondaryPoints} 点，其中基石至少 ${points.keystoneMinColumnPoints} 点。</div>
    </div>
    ${renderSecondaryFourPillarsAndConversionGuideHtmlV43()}
    <div class="font-bold text-amber-200">副专精可选能力（每项按路线选择，并非同时获得）</div>
    ${keystoneNumbersHtml()}
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">${secCards}</div>
    <div class="font-bold text-amber-200">本职精研（8职业）逐点说明</div>
    ${V4_STATIC_REGISTRY_BUNDLE.classExpertises.map(exp => `<details data-detail-key="expertise:${exp.expertiseId}" class="p-2 border border-stone-800"><summary class="cursor-pointer text-amber-200">${escHtmlV41(CLASS_LABELS_WIKI_ZH[exp.classId])} · 本职精研</summary>${secondaryNumbersHtml(exp)}</details>`).join('')}
    <div class="pt-2 border-t border-stone-800 font-bold text-amber-200">职业搭配与基石触发条件（先找你的主职业）</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">${pairCards}</div>
  </div>`;
}

const commonQuestions = [
  { title: '装备穿上了，为什么没生效、不能出征？', summaryText: '看装备栏里还差多少等级或属性。比如你只有 90 点力量，需要 100 点力量的铠甲就算自带 20 点力量也帮不上忙。两件装备也不能互相凑够要求。先加属性点，或换上能生效的装备。' },
  { title: '旧档属性怎么少了15～20点？156力还会觉醒吗？', summaryText: '本版永久四维统一为底值10 + 已投入 + 生效装备/圣物。旧面板沿用25/25/30/25底值并混入软技能奖励；纠正显示没有扣除存档投入。156力、136敏、260体、120精没有额外阈值奖励；旧版觉醒不适用于V4.1。力量强化近战/震地，敏捷强化远程/武学，精力强化法术，每有效点进入加法增伤池+0.4%，每100点边际效率依次100%/80%/60%/40%/25%；体力每点+5基础生命，精力每点+3基础法力。装备要求按永久属性判定，自带属性不能帮助自己穿戴。固定数值配点只是可选预设，请优先按装备与循环需要加点。' },
  { title: '技能等级够了，为什么分支还没解锁？', summaryText: `分支只算亲自投入的技能点，不算装备加的等级。先在主专精累计投入 ${points.branchUnlockHardPoints} 点。` },
  { title: '副专精的基石怎么激活？', summaryText: `主专精至少投入 ${points.keystoneMinPrimaryPoints} 点，副专精至少投入 ${points.keystoneMinSecondaryPoints} 点，其中基石至少 ${points.keystoneMinColumnPoints} 点。激活后还要满足触发条件，去「副专精与职业搭配」查你的组合。` },
  { title: '伤害转化会增加总伤害吗？', summaryText: '转化只改变伤害类型。比如把 100 点物理伤害的 40% 转为火焰，就剩 60 点物理和 40 点火焰，再分别计算加成和抗性。技能、装备、副专精依次转化，已转化的部分不会再转一次；法系转物理路线还会额外附带巨武碎甲或燃血沸血汲取。' },
  { title: '符文之语没生效，怎么检查？', summaryText: '对照配方核对底材（用来镶嵌的装备）、孔数和符文顺序。不要急着清孔：清孔会毁掉已经镶入的符文。' },
  { title: '换角色后为什么找不到仓库里的装备？', summaryText: '普通模式和专家模式各有独立的共享仓库和圣杯进度，钱包通货归角色个人所有。先确认两个角色是否在同一模式。' },
  { title: '换设备前怎么备份存档？', summaryText: '在选人厅导出完整存档备份码（PD-CHRONICLE-V41-BUNDLE-），包含全部角色进度、地图、装备、通货、仓库、圣杯与待领权益。新设备可完整恢复；本地已有不同记录时拒绝覆盖，避免回滚死亡或重复领取。确认备份可用前，不要清除原设备的数据。' },
];

function renderCoreTheoryChapterHtml(tab: string): string {
  if (tab === 'masteries') return renderDualMasteryWikiHtml();
  if (tab === 'breakpoints') return renderCombatAttributesWikiChapterHtmlV43(sunderCost);
  return `<div class="space-y-2.5 text-xs text-[#d6c5a9] leading-relaxed">${commonQuestions.map(q =>
    `<p><strong>${escHtmlV41(q.title)}</strong><br>${escHtmlV41(q.summaryText)}</p>`).join('')}</div>`;
}

const renderedChapters = new WeakMap<HTMLElement, { key: string; first: Element }>();

export function renderV41MainCodexChapter(tab: string, rawQuery: string, forceRedraw = false): boolean {
  const v41 = getActiveV41LiveSession();
  if (typeof document === 'undefined') return false;
  const box = document.getElementById('codexContentContainer');
  if (!box) return false;

  const bc = document.getElementById('codexActiveBreadcrumbLabel');
  const catalogPane = document.getElementById('codexCatalogSearchPane');
  const q = rawQuery.trim();
  const breadcrumb = q ? `全局圣典检索 / 关键词「${q}」` : (CHAPTER_BREADCRUMBS_ZH[tab] ?? CHAPTER_BREADCRUMBS_ZH.walkthrough);
  if (bc && bc.textContent !== breadcrumb) bc.textContent = breadcrumb;
  const session = v41?.getSession() ?? null;
  const heroLevel = session?.build.level ?? 1;
  const returnedMi = q ? getWaypointUiStateV42().lastReturnedMiId : null;
  const key = JSON.stringify(q ? [RealStageBridge.tier, 'search', q, returnedMi] : [RealStageBridge.tier, tab,
    tab === 'walkthrough' ? heroLevel :
    tab === 'runewords' ? (session?.wallet.runes ?? null) :
    tab === 'class_sets' || tab === 'build_master_guide' ? (session?.grail.discoveredCatalogIds ?? null) : null]);
  const last = renderedChapters.get(box);
  if (!forceRedraw && last?.key === key && last.first === box.firstElementChild) return true;
  renderedChapters.delete(box);
  const remember = () => {
    if (box.firstElementChild) renderedChapters.set(box, { key, first: box.firstElementChild });
  };
  if (q.length > 0) {
    box.classList.remove('hidden');
    if (catalogPane) catalogPane.classList.add('hidden');
    const combatGuides = buildCodexCombatAndMasterySearchEntriesV43(sunderCost);
    const terms = resolveSearchAliasTermsV47(q).map(searchText).filter(Boolean);
    const guides = [
      ...combatGuides,
      ...commonQuestions,
      ...routes.map(r => ({ title: r.title, summaryText: [r.style, r.refLine, ...r.lines].filter(Boolean).join(' · ') })),
      ...V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.map(sm => ({
        title: `副专精 · ${CLASS_LABELS_WIKI_ZH[sm.classId] ?? sm.classId} · ${sanitizeRouteCodesForPlayerZh(sm.label.replace(/^副专精·/, ''))}`,
        summaryText: `${secondaryGuide[sm.masteryId]} · 共鸣：${sanitizeRouteCodesForPlayerZh(sm.resonanceChoices.map(r => r.label).join('/'))} · 转化：${sm.transmutationChannels.map(c => channelText(c)).join('、')} · 传承：${sm.inheritanceChoices.map(i => i.label).join('/')}`,
      })),
      ...V4_STATIC_REGISTRY_BUNDLE.classExpertises.map(exp => ({
        title: `${CLASS_LABELS_WIKI_ZH[exp.classId] ?? exp.classId} · 本职精研`,
        summaryText: `本职精研单通道深化 · 共鸣：${sanitizeRouteCodesForPlayerZh(exp.resonanceChoices.map(r => r.label).join('/'))} · 转化：${exp.transmutationChannels.map(c => channelText(c)).join('、')} · 传承：${exp.inheritanceChoices.map(i => i.label).join('/')}`,
      })),
      ...V4_STATIC_REGISTRY_BUNDLE.dualPairs.map(p => ({
        title: `跨职双修 · ${p.title}（主修${CLASS_LABELS_WIKI_ZH[p.primaryClassId]}，副修${CLASS_LABELS_WIKI_ZH[p.secondaryClassId]}）`,
        summaryText: `基石效果：${pairEffects(p)}`,
      })),
    ].filter(g => {
      const hay = searchText(`${g.title} ${g.summaryText}`);
      return terms.some(kw => hay.includes(kw));
    });
    const matches = [...guides, ...playerCatalog({ keyword: q })];
    const live = document.getElementById('codexSearchStatusLive');
    if (live) live.textContent = `匹配 ${matches.length} 条${matches.length > 48 ? '，显示前 48 条，请缩小搜索范围' : ''}`;
    renderSafeHtml(box,
      matches.length === 0
        ? `<div class="p-6 text-center text-xs text-[#9c8d78]">未找到包含「${escHtmlV41(q)}」的条目。试试更短的词，如「敏捷」「部署」「熊德」「法系转物理」「基石」。</div>`
        : `<div class="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            ${matches
              .slice(0, 48)
              .map((m) => {
                const entryId = 'entryId' in m ? String(m.entryId) : '';
                const isMi = 'section' in m && m.section === 'monster_infrequent';
                const isReturned = entryId && returnedMi === entryId;
                return `<div ${entryId ? `data-codex-entry-id="${escHtmlV41(entryId)}"` : ''} class="p-2.5 rounded bg-[#15110d] border ${isReturned ? 'border-amber-400 ring-1 ring-amber-400/70' : 'border-[#3a2f22]'} space-y-1">
                  <div class="font-bold text-amber-200">${escHtmlV41(m.title)}</div>
                  <div class="text-[11px] text-[#cbb894]">${escHtmlV41(m.summaryText)}</div>
                  ${isMi ? renderCodexMiSourceButtonHtmlV42(entryId) : ''}
                </div>`;
              })
              .join('')}
          </div>`);
    remember();
    return true;
  }

  const live = document.getElementById('codexSearchStatusLive');
  if (live) live.textContent = '';

  const showCatalogSearch = tab === 'catalog_search';
  box.classList.toggle('hidden', showCatalogSearch);
  if (catalogPane) catalogPane.classList.toggle('hidden', !showCatalogSearch);
  if (showCatalogSearch) {
    renderV41GrailAndCodexDom();
    return true;
  }

  if (tab === 'walkthrough') renderSafeHtml(box, renderWalkthroughHtml(heroLevel));
  else if (tab === 'build_master_guide') replaceHtmlPreservingDetails(box, renderBuildMasterGuideHtml(v41));
  else if (tab === 'runewords') renderSafeHtml(box, renderRunewordsChapterHtml(v41));
  else if (tab === 'class_sets') renderSafeHtml(box, renderClassSetsChapterHtml(v41));
  else if (tab === 'mechanics') renderSafeHtml(box, renderMechanicsAndWorkshopHtml());
  else replaceHtmlPreservingDetails(box, renderCoreTheoryChapterHtml(tab));
  remember();

  return true;
}
