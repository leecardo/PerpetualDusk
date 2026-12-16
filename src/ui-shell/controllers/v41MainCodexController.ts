/**
 * PerpetualDusk V4.1 · Single-Source 8-Chapter Horadric Codex Reader (`#view-codex`)
 * Replaces legacy pre-V4.1 (33-rune / 44-runeword / 10x4 charm / 397-grail) encyclopedia text
 * with 100% truthful V4.1 catalogs, live wallet rune counts, and live 144-Grail lit statuses.
 */

import {
  ALL_18_THREE_PIECE_SETS_V41,
  ALL_18_UNIQUE_FACET_JEWELS_V41,
  ALL_24_GEMS_V41,
  ALL_24_RUNES_V41,
  ALL_36_RUNEWORDS_V41,
  ALL_RELIC_DEFINITIONS_V41,
  queryCodexEntriesV41,
  type V41LiveSession,
} from '../../core-sim';
import { escHtmlV41, formatPayloadLinesZhV41 } from './v41ItemFormatterZh';
import { getActiveV41LiveSession, V41_MASTERY_LABELS_ZH } from './v41SanctuaryDomRender';

const CHAPTER_BREADCRUMBS_ZH: Readonly<Record<string, string>> = {
  walkthrough: '新手指南 / V4.1 四阶开荒与破免路线',
  build_master_guide: '新手指南 / 八大修会 18 流派构筑总览',
  runewords: '装备与配方 / 36 条符文之语与 24 符文实时核对',
  class_sets: '装备与配方 / 18 套职业三件套 (54 件) 图谱',
  mechanics: '装备与配方 / W01..W10 赫拉迪姆十工艺与 3×3 破免圣物匣',
  masteries: '职业与机制 / 65:35 双专精架构与有向基石',
  breakpoints: '职业与机制 / 25fps 帧率断点与破免减抗公式',
  proprietary_systems: '职业与机制 / 十槽不动点穿戴、有限潜能与三阶原量转伤',
};

function renderWalkthroughHtml(heroLevel: number): string {
  const stages = [
    {
      lv: 'Lv.1 – Lv.30',
      active: heroLevel <= 30,
      title: '第一阶段：普通难度开荒 · 铁匠 2 孔底材与入门符文之语',
      body: '领取营地起始配给后踏入 D1–D15 征战。优先在行囊「通货与底材铺」或祭坛购入 2 孔灰白兵刃、法杖、轻盾、战靴与灵冠，用 R01–R08 低阶符文在赫拉迪姆祭坛（W05）激活全载体 2 孔开荒符语，击败第 5 幕守关魔神晋升噩梦。',
    },
    {
      lv: 'Lv.31 – Lv.58',
      active: heroLevel >= 31 && heroLevel <= 58,
      title: '第二阶段：噩梦难度成型 · W01 定向潜能锻造、W03 橙装与圣物匣 6 格扩容',
      body: '噩梦首通后 3×3 圣物契石匣由 3 格扩容至 6 格（承受 -40% 全抗惩罚）。利用装备自带锻造潜能（FP）在祭坛执行 W01 定向附加/升阶核心抗性与速度词缀，或用完美宝石 + R09 铸造 W03 手工橙装，收集职业三件套激活 2 件与 3 件核心机制。',
    },
    {
      lv: 'Lv.59 – Lv.82',
      active: heroLevel >= 59 && heroLevel <= 82,
      title: '第三阶段：地狱难度攻坚 · 圣物匣 9 格满编与六系破免契石抉择',
      body: '地狱首通后圣物匣满编解锁全部 9 格（承受 -100% 全抗惩罚）。面对免疫精英时，在圣物匣佩挂对应元素的【破免契石】（占 2 格，最多同时佩挂 2 枚异系破免）：将敌人免疫压至 95% 抗性上限，同时承担自身对应抗性 -70% 的真实代价，配合本源穿透与 18 颗独特彩虹刻面宝珠击穿高抗首领。',
    },
    {
      lv: 'Lv.83 – Lv.99',
      active: heroLevel >= 83,
      title: '第四阶段：折磨深渊登顶 · 天然 ★T0 太古铭刻、W09 瓦尔腐化与 144 圣杯圆满',
      body: '进入折磨深渊（-120% 全抗惩罚）追猎单件至多 1 条的天然 ★T0 太古越界词缀，使用 W08 将核心装备底材晋升至精华阶，并以世界石余烬执行 W09 终局瓦尔腐化洗礼，点亮本域全部 144 件终局圣杯典藏（72 暗金 + 54 绿套 + 18 特绿）。',
    },
  ];
  return `<div class="space-y-2.5 text-xs">
    ${stages
      .map(
        (s) => `<div class="p-3 rounded-lg border ${s.active ? 'border-amber-500/80 bg-[#1e1710]' : 'border-[#3a2f22] bg-[#14100d]'} space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-amber-200">${escHtmlV41(s.title)}</span>
            <span class="mono-num text-[11px] px-2 py-0.5 rounded ${s.active ? 'bg-amber-900/70 text-amber-100 font-bold' : 'bg-stone-900 text-[#a89880]'}">${s.lv}${s.active ? ' · 当前阶段' : ''}</span>
          </div>
          <p class="text-[#d2c3aa] leading-relaxed">${escHtmlV41(s.body)}</p>
        </div>`,
      )
      .join('')}
  </div>`;
}

function renderBuildMasterGuideHtml(v41: V41LiveSession): string {
  const foundSet = new Set(v41.getSession().grail.discoveredCatalogIds);
  const cards = ALL_18_THREE_PIECE_SETS_V41.map((s) => {
    const masZh = V41_MASTERY_LABELS_ZH[s.primaryMasteryId] ?? s.primaryMasteryId;
    const litCnt = s.pieces.filter((p) => foundSet.has(p.catalogId)).length;
    return `<div class="p-2.5 rounded-lg bg-[#15110d] border border-[#3a2f22] space-y-1 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span class="font-bold text-amber-200">${escHtmlV41(masZh)}</span>
        <span class="text-[11px] mono-num text-emerald-300">专属套已点亮 ${litCnt}/3</span>
      </div>
      <div class="text-emerald-200 font-semibold">本命三件套：【${escHtmlV41(s.setLabel)}】</div>
      <div class="text-[11px] text-[#cbb894]">2件：${escHtmlV41(s.twoPieceBonusLabel)}</div>
      <div class="text-[11px] text-amber-200/90">3件：${escHtmlV41(s.threePieceBonusLabel)}</div>
    </div>`;
  }).join('');
  return `<div class="space-y-2.5">
    <div class="text-xs text-[#cbb894]">八大修会共 18 条主专精流派（含血誓狂战与荒野德鲁伊第三路线），每条流派均配备专属三件套、4 件机制暗金与 1 件章节首领特绿：</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">${cards}</div>
  </div>`;
}

function renderRunewordsChapterHtml(v41: V41LiveSession): string {
  const runes = v41.getSession().wallet.runes;
  const rwCards = ALL_36_RUNEWORDS_V41.map((rw) => {
    const ready = rw.sequence.every((rid) => (runes[rid] ?? 0) > 0);
    const seqHtml = rw.sequence
      .map((rid) => {
        const cnt = runes[rid] ?? 0;
        return `<span class="px-1.5 py-0.5 rounded text-[10px] mono-num border ${cnt > 0 ? 'bg-amber-950/70 border-amber-500/70 text-amber-200 font-bold' : 'bg-stone-900 border-stone-700 text-stone-400'}">${rid}(×${cnt})</span>`;
      })
      .join(' → ');
    const midVal = (rw.rollableRange.min + rw.rollableRange.max) / 2;
    const stats = formatPayloadLinesZhV41(rw.buildPayload(midVal)).join(' · ');
    return `<div class="p-2.5 rounded-lg border ${ready ? 'border-amber-500/80 bg-[#1e1710]' : 'border-[#382e22] bg-[#14100d]'} space-y-1 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span class="font-bold text-amber-300">【${escHtmlV41(rw.label)}】(${rw.sequence.length}孔 · 需Lv.${rw.reqLevel})</span>
        <span class="text-[10px] px-1.5 py-0.5 rounded ${ready ? 'bg-emerald-950/80 text-emerald-200 border border-emerald-600/60' : 'bg-stone-900 text-stone-400'}">${ready ? '✓ 符文齐备' : '待收集'}</span>
      </div>
      <div class="flex flex-wrap items-center gap-1">${seqHtml}</div>
      <div class="text-[11px] text-[#d5c3a3]">${escHtmlV41(stats)}</div>
    </div>`;
  }).join('');

  const runeStrip = ALL_24_RUNES_V41.map((r) => {
    const cnt = runes[r.runeId] ?? 0;
    return `<div class="p-2 rounded bg-[#14100d] border border-[#342a1f] text-[11px] flex items-center justify-between">
      <span class="text-amber-200 font-semibold">${escHtmlV41(r.label)} (Lv.${r.reqLevel})</span>
      <span class="mono-num ${cnt > 0 ? 'text-emerald-300 font-bold' : 'text-stone-500'}">库存 ×${cnt}</span>
    </div>`;
  }).join('');

  return `<div class="space-y-3">
    <div class="text-xs font-bold text-amber-200">36 条全载体符文之语（严格对齐底材孔位上限 · 实时核对当前钱包符文库存）</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">${rwCards}</div>
    <div class="pt-2 border-t border-stone-800 text-xs font-bold text-amber-200">R01..R24 二十四枚五维宿主符文名录</div>
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">${runeStrip}</div>
  </div>`;
}

function renderClassSetsChapterHtml(v41: V41LiveSession): string {
  const found = new Set(v41.getSession().grail.discoveredCatalogIds);
  const cards = ALL_18_THREE_PIECE_SETS_V41.map((s) => {
    const masZh = V41_MASTERY_LABELS_ZH[s.primaryMasteryId] ?? s.primaryMasteryId;
    const piecesHtml = s.pieces
      .map((p) => {
        const hit = found.has(p.catalogId);
        return `<span class="px-2 py-0.5 rounded text-[11px] border ${hit ? 'bg-emerald-950/70 border-emerald-500/70 text-emerald-200 font-semibold' : 'bg-stone-900 border-stone-700 text-stone-400'}">${hit ? '★ ' : '◇ '}${escHtmlV41(p.label)}</span>`;
      })
      .join('');
    return `<div class="p-3 rounded-lg bg-[#15110d] border border-[#3a2f22] space-y-1.5 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-bold text-emerald-300 text-sm">【${escHtmlV41(s.setLabel)}】</span>
        <span class="text-[11px] text-amber-200">${escHtmlV41(masZh)} · 出处：${escHtmlV41(s.acquisitionSource)}</span>
      </div>
      <div class="flex flex-wrap gap-1.5">${piecesHtml}</div>
      <div class="text-[11px] text-emerald-200">(2件套) ${escHtmlV41(s.twoPieceBonusLabel)}</div>
      <div class="text-[11px] text-amber-200 font-semibold">(3件套) ${escHtmlV41(s.threePieceBonusLabel)}</div>
    </div>`;
  }).join('');
  return `<div class="space-y-2.5">${cards}</div>`;
}

function renderMechanicsAndWorkshopHtml(): string {
  const crafts = [
    ['W01 定向潜能词缀', '消耗 FP + 金币 + 奥术粉尘 + 1 铁匠碎块，定向附加或升阶与底材兼容的合法词缀（最高 T1；★T0 仅折磨自然掉落）'],
    ['W02 神圣数值重随', '消耗 FP + 80 金币 + 6 奥术粉尘，在词缀当前阶位区间内重随数值'],
    ['W03 赫拉迪姆橙装', '消耗 120 金币 + 25 奥术粉尘 + 完美宝石 + R09，重铸为最高 22 FP 的手工机制橙装'],
    ['W04 铁匠定向打孔', '消耗 100 金币 + 2 铁匠碎块，确定性开启指定镶孔数（白材上限 4 孔、黄橙 3 孔、暗金绿套 2 孔）'],
    ['W05 符文宝石宝珠镶嵌', '填入空孔；灰白底材最后一枚符文填满且匹配 36 符语序列时原子激活符文之语'],
    ['W06 清孔退还 / R08 洗白', '非符语耗 40 金币无损退回全部宝石与宝珠；符语耗 120 金币 + 1 枚 R08 销毁符文还原空白底材'],
    ['W07 零随机材料升阶', '同色同阶宝石 3 合 1（碎裂0.35→标准0.60→无瑕0.80→完美1.00）；R01..R24 分段零随机符文合阶'],
    ['W08 底材阶梯晋升', '普通→扩展（250G + R09 + 完美宝石）；扩展→精华（600G + R17 + 完美宝石），含属性失活风险预演保护'],
    ['W09 世界石瓦尔腐化', '消耗 150 金币 + 1 世界石余烬：潜能永久归零封死，随机获得瓦尔异变增益、孔位强化或词缀重铸'],
    ['W10 装备拆解回收', '按掉落价值与历史投入折算回收金币与奥术粉尘；有镶嵌物时强制二次确认防止零金币死锁'],
  ];
  const sunderList = ALL_RELIC_DEFINITIONS_V41.filter((r) => r.isSunderRelic)
    .map((r) => `<div class="p-2 rounded bg-[#181110] border border-rose-800/60 text-[11px] text-rose-200"><strong>${escHtmlV41(r.label)}</strong> (占${r.size}格 · Lv.${r.reqLevel})：${escHtmlV41(formatPayloadLinesZhV41(r.payload).join(' · '))}</div>`)
    .join('');

  return `<div class="space-y-3 text-xs">
    <div class="font-bold text-amber-200">赫拉迪姆祭坛 W01..W10 十工艺速查表（全资产正权重零套利守恒）</div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
      ${crafts.map(([t, d]) => `<div class="p-2.5 rounded bg-[#14100d] border border-[#3a2f22]"><div class="font-bold text-amber-200">${escHtmlV41(t)}</div><div class="text-[11px] text-[#cbb894] mt-0.5">${escHtmlV41(d)}</div></div>`).join('')}
    </div>
    <div class="pt-2 border-t border-stone-800 font-bold text-rose-200">3×3 圣物匣（3 → 6 → 9 格）与六系破免契石（最多同时佩挂 2 枚异系破免）</div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">${sunderList}</div>
    <div class="text-[11px] text-[#b8a78c]">镶嵌生态总览：共 ${ALL_24_GEMS_V41.length} 种五宿主静态宝石与 ${ALL_18_UNIQUE_FACET_JEWELS_V41.length} 颗独特彩虹刻面宝珠（同穿戴者同系唯一，主角与随从独立计算）。</div>
  </div>`;
}

function renderCoreTheoryChapterHtml(tab: string): string {
  if (tab === 'masteries') {
    return `<div class="space-y-2.5 text-xs text-[#d6c5a9] leading-relaxed">
      <div class="p-3 rounded bg-[#15110d] border border-[#3a2f22]"><strong>65% 主专精 + 35% 副专精双修架构：</strong>主专精提供主攻一、主攻二、战术技与终极技四槽及二选一进阶分支；副专精通过共鸣（r）、显式第 3 阶元素转译（t）、传承技能（inh）与 56 枚有向双职契印基石（k）赋能主攻循环，硬技能点与装备软技能等级严格隔离。</div>
      <div class="p-3 rounded bg-[#15110d] border border-[#3a2f22]"><strong>第三流派专精：</strong>血誓狂战（碎岳重锤）与荒野德鲁伊（万兽古契）额外开放第三专精路线，圣堂盾击支持无主手纯盾战技，朔风苍穹支持双持手弩。</div>
    </div>`;
  }
  if (tab === 'breakpoints') {
    return `<div class="space-y-2.5 text-xs text-[#d6c5a9] leading-relaxed">
      <div class="p-3 rounded bg-[#15110d] border border-[#3a2f22]"><strong>25fps 整数帧动作步进：</strong>所有兵刃、法术、盾击、踢击与兽爪均以 25 帧/秒整数帧结算冷却、前摇与命中；全局攻速（IAS）与施法速度（FCR）经软上限曲线折算真实帧长缩短。</div>
      <div class="p-3 rounded bg-[#15110d] border border-[#3a2f22]"><strong>破免与抗性穿透三铁律：</strong>（1）未佩挂对应破免契石时，≥100% 免疫怪物无法被普通减抗破除；（2）佩挂对应破免契石后怪物抗性先封顶压至 95%，随后本源穿透按 1/5 破免后效率生效；（3）穿戴者自身承受对应元素 -70% 真实抗性代价。</div>
    </div>`;
  }
  return `<div class="space-y-2.5 text-xs text-[#d6c5a9] leading-relaxed">
    <div class="p-3 rounded bg-[#15110d] border border-[#3a2f22]"><strong>十槽空集起步最小不动点穿戴（零自举死锁）：</strong>从裸装基础四维与圣物匣独立属性出发迭代求解激活槽位，严禁左右戒指或双装备互相提供力量/敏捷自举穿戴；属性不足的槽位自动标记失活（零属性贡献），城镇允许随时保存并在补足属性后自动恢复激活。</div>
    <div class="p-3 rounded bg-[#15110d] border border-[#3a2f22]"><strong>三阶段原量元素转伤（零多跳膨胀）：</strong>严格按「技能内建 1 阶 → 装备词缀 2 阶 → 副专精显式转译 3 阶」单向无环结算，每阶段仅按原始未转余量抽取比例，总转出超过 100% 时按权重等比归一化。</div>
    <div class="p-3 rounded bg-[#15110d] border border-[#3a2f22]"><strong>独立 V4.1 双域持久化协议：</strong>所有角色、共享仓库、通货与 144 圣杯均采用 SHA-256 校验与 CAS 版本号原子落盘于独立 v41 存储域，普通模式与专家模式严格物理隔离。</div>
  </div>`;
}

export function renderV41MainCodexChapter(tab: string, rawQuery: string): boolean {
  const v41 = getActiveV41LiveSession();
  if (!v41 || typeof document === 'undefined') return false;
  const box = document.getElementById('codexContentContainer');
  if (!box) return false;

  const bc = document.getElementById('codexActiveBreadcrumbLabel');
  const q = rawQuery.trim();
  if (q.length > 0) {
    if (bc) bc.textContent = `全局圣典检索 / 关键词「${q}」`;
    const matches = queryCodexEntriesV41({ section: 'all', actionBaseKind: 'all', keyword: q });
    const live = document.getElementById('codexSearchStatusLive');
    if (live) live.textContent = `匹配 ${matches.length} 条`;
    box.innerHTML =
      matches.length === 0
        ? `<div class="p-6 text-center text-xs text-[#9c8d78]">未找到包含「${escHtmlV41(q)}」的装备、符语或词条。</div>`
        : `<div class="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            ${matches
              .slice(0, 48)
              .map(
                (m) => `<div class="p-2.5 rounded bg-[#15110d] border border-[#3a2f22] space-y-1">
                  <div class="font-bold text-amber-200">${escHtmlV41(m.title)}</div>
                  <div class="text-[11px] text-[#cbb894]">${escHtmlV41(m.summaryText)}</div>
                </div>`,
              )
              .join('')}
          </div>`;
    return true;
  }

  if (bc) bc.textContent = CHAPTER_BREADCRUMBS_ZH[tab] ?? CHAPTER_BREADCRUMBS_ZH.walkthrough;
  const live = document.getElementById('codexSearchStatusLive');
  if (live) live.textContent = '';

  const lvl = v41.getSession().build.level;
  if (tab === 'walkthrough') box.innerHTML = renderWalkthroughHtml(lvl);
  else if (tab === 'build_master_guide') box.innerHTML = renderBuildMasterGuideHtml(v41);
  else if (tab === 'runewords') box.innerHTML = renderRunewordsChapterHtml(v41);
  else if (tab === 'class_sets') box.innerHTML = renderClassSetsChapterHtml(v41);
  else if (tab === 'mechanics') box.innerHTML = renderMechanicsAndWorkshopHtml();
  else box.innerHTML = renderCoreTheoryChapterHtml(tab);

  return true;
}
