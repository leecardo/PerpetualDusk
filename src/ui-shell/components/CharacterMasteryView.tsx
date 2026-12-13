import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';

export interface CharacterMasteryViewProps {
  snapshot?: SimSnapshot;
}

export function CharacterMasteryView(_props: CharacterMasteryViewProps) {
  return (
    <Fragment>
  {/* ==================== TAB: 角色（四维属性 + 65/35 双专精技能树 + Gambit 战术预设与微调抽屉） ==================== */}
  <section id="view-character" className="hidden space-y-3.5">
    <div className="d2-card p-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="charSheetTitle" className="gothic-title text-base font-bold text-[#eadac0]" title="每升 1 级获 +5 属性点与 +1 技能点；亲手投入的基础技能点触发基础技能协同乘区增伤">角色属性与双专精</h2>
        <button id="btnRenameActiveHero" type="button" className="ruin-btn px-2 py-0.5 text-[11px] text-[#e3c678]" title="重命名当前先驱角色">✎ 改名</button>
        <span id="charSheetSeasonTag" className="px-2 py-0.5 text-[11px] mono-num bg-[#1e1913] border border-[#57452d] text-[#d8be8c]">标准域</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs mono-num">
        <span id="charUnspentSummaryBadge" className="px-2.5 py-1 bg-[#241a0f] border border-[#7c5b2b] text-[#f0d58c] font-semibold">未分配: 0 属性 / 0 技能</span>
        <button id="btnSmartAllocComboAll" type="button" className="ruin-btn-ember px-2.5 py-1.5 font-bold text-[#fef08a]" title="按当前主副双专精组合与A/B路线，一键智能分配全部未分配的四维属性点与65/35主副技能点">
          ★ 双职推荐配点
        </button>
        <button id="btnSmartAlloc156Vit" type="button" className="ruin-btn px-2.5 py-1.5 font-semibold text-[#fcd34d]" title="重装壁垒流：力量补足至 156（激活君主统御 +4%物免/+8%全抗/+5%压碎），其余全灌体力">
          ⚡ 够156力余灌体
        </button>
        <button id="btnSmartAlloc136DexVit" type="button" className="ruin-btn px-2.5 py-1.5 font-semibold text-[#a5f3fc]" title="幻化剑圣流：敏捷补足至 136（激活 +10%攻速/+6%压碎/暴伤1.65× 及盾格挡或身法闪避），其余全灌体力">
          🗡 够136敏余灌体
        </button>
        <button id="btnSmartAlloc120EneVit" type="button" className="ruin-btn px-2.5 py-1.5 font-semibold text-[#d8b4fe]" title="秘法护盾流：精力补足至 120（激活赫拉迪姆冥思护盾 22%~32%法力抵伤 + 6%FCR 及桶2法伤加法池 +1%/点），其余全灌体力">
          🔮 够120精余灌体
        </button>
        <button id="btnAkaraRespec" type="button" className="ruin-btn px-2.5 py-1.5 text-[#d4a373]" title="退回全部已分配属性点与主副专精技能点">
          ✦ 洗点 (<span id="respecCountLabel">3</span>)
        </button>
        <button id="btnDeleteActiveHero" type="button" className="ruin-btn px-2.5 py-1.5 text-[#e5989b] border-[#6b2d2c]" title="两步防误删确认，已穿戴装备与护身符自动退回同域公共大箱子">
          🗑 归隐角色
        </button>
      </div>
    </div>

    {/* v81 移动端专属角色页分段切换条（PC >=768px 完全隐藏） */}
    <div id="mobCharSubTabBar" className="grid grid-cols-3 gap-1.5 md:hidden">
      <button type="button" data-mob-char-tab="skills" className="ruin-btn-ember py-2 text-xs font-semibold">🌳 双专精技能</button>
      <button type="button" data-mob-char-tab="stats" className="ruin-btn py-2 text-xs font-semibold">◈ 属性与面板</button>
      <button type="button" data-mob-char-tab="gambit" className="ruin-btn py-2 text-xs font-semibold">🤖 Gambit 战术</button>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* 左：升级经验进度卡 + 战力档位晋升横幅 + 8-Bit 英雄全身神龛 + 四维属性基石 + 实时断点阶梯仪表盘 */}
      <div data-mob-char-pane="stats" className="mob-pane-hidden lg:col-span-5 space-y-3">
        <div id="charSheetXpProgressCard" className="d2-card p-3.5 border border-amber-600/55 bg-gradient-to-r from-[#1a140c] via-[#13100c] to-[#17130d] text-xs mono-num space-y-2"></div>
        <div id="charBreakpointAscensionBanner" className="d2-card p-3 border border-amber-500/50 bg-gradient-to-r from-[#1c150c] via-[#15120e] to-[#101815] text-xs mono-num"></div>

        <div id="charHero8BitShrineCard" className="d2-card p-3.5 space-y-2.5 border border-[#5a462c]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#29221b] pb-1.5">
            <span className="gothic-title text-sm font-bold text-[#f3dfb9]">🕹 8-Bit 先驱全身神龛 &amp; 核心神装异象</span>
            <div className="flex items-center gap-1.5">
              <button id="btnTrigger8BitPosePreview" type="button" className="ruin-btn-ember px-2 py-0.5 text-[11px] mono-num font-semibold" title="点击演练当前专精 8-Bit 挥击突进与本命技能特效（也可直接点击左侧角色画像触发）">
                🗡 战姿演武
              </button>
              <button id="btnToggle8BitPaperDollAnim" type="button" className="ruin-btn px-2 py-0.5 text-[11px] mono-num text-amber-200" title="开启或暂停 8-Bit 呼吸待机与核心神装流光帧动画">
                ✨ 动效: 开
              </button>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-center sm:items-stretch gap-3">
            <div className="shrink-0 p-1.5 rounded bg-[#070605] border border-[#4a3b28] shadow-inner flex flex-col items-center justify-center">
              <canvas id="charHero8BitShrineCanvas" width={192} height={240} className="w-[156px] h-[195px] sm:w-[176px] sm:h-[220px] pixel-art-canvas block cursor-pointer" title="点击先驱全身像演练 8-Bit 本命战姿与技能迸发"></canvas>
            </div>
            <div className="flex-1 min-w-0 flex flex-col justify-between space-y-2 w-full">
              <div id="charHero8BitMetaBox" className="space-y-1 text-xs mono-num"></div>
              <div className="space-y-1">
                <div className="text-[11px] text-[#b8a78e] font-semibold">已激活神装像素异象（悬停芯片可单独聚光预览）：</div>
                <div id="charHero8BitFxChips" className="flex flex-wrap gap-1.5"></div>
              </div>
            </div>
          </div>
        </div>

        <div className="d2-card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#29221b] pb-1.5">
            <span className="gothic-title text-sm font-bold text-[#f3dfb9]">◈ 四维核心属性与基石阈值</span>
            <span id="statPtsRemainBadge" className="text-xs mono-num px-2 py-0.5 rounded bg-amber-950/80 border border-amber-600/60 text-[#fde68a] font-bold">可用: 0</span>
          </div>
          <div id="charAttributesList" className="space-y-2"></div>
        </div>

        <div className="d2-card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#29221b] pb-1.5">
            <span className="gothic-title text-sm font-bold text-[#f3dfb9]">⚡ 实时攻防面板 · 四抗溢出 &amp; 关键档位阶梯</span>
            <span className="text-[10px] mono-num text-[#9e8e74]">突破任意档位触发晋升圣环</span>
          </div>
          <div id="charDerivedMetricsGrid" className="grid grid-cols-2 gap-2 text-xs mono-num"></div>
        </div>
      </div>

      {/* 右：主专精树 + 副专精支援树 */}
      <div data-mob-char-pane="skills" className="lg:col-span-7 space-y-3">
        <div className="d2-card p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#29221b] pb-1.5">
            <span id="priTreeHeaderTitle" className="gothic-title text-sm font-bold text-[#e6d3ad]" title="装备 +所有技能 可突破 Lv.20；仅亲手投入的基础点数触发协同增伤">主专精技能树 (上限 Lv.20)</span>
            <span id="skillPtsRemainBadge" className="text-xs mono-num text-[#e3c678] font-bold">可用: 0</span>
          </div>
          <div id="priDoctrineSwitchBar" className="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
          <div id="primarySkillTreeGrid" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
        </div>

        <div className="d2-card p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#29221b] pb-1.5">
            <div>
              <span id="secTreeHeaderTitle" className="gothic-title text-sm font-bold text-[#c7b597]" title="总池 24 点封顶，单技能 Lv.12；≥6 点激活一阶觉醒，≥18 点激活二阶战场显化">副专精支援树 (24点封顶)</span>
              <p id="secKeystoneAwakenHint" className="hidden text-[11px] text-[#968a79]">≥6点一阶觉醒 · ≥18点二阶显化</p>
            </div>
            <span id="secInvestedCountBadge" className="text-xs mono-num text-[#b8a586]">0 / 24 点</span>
          </div>
          <div id="secDoctrineSwitchBar" className="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
          <div id="secManifestStatusCard" className="p-2 bg-[#110f0c] border border-[#33291e] text-[11px] text-[#b8a892]"></div>
          <div id="secondarySkillTreeGrid" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
        </div>
      </div>
    </div>

    {/* 角色底部：Gambit 自动战斗 AI 预设条 + 按需展开规则微调抽屉 */}
    <div data-mob-char-pane="gambit" className="mob-pane-hidden d2-card p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="gothic-title text-sm font-bold text-amber-200" title="按从上至下优先级每帧(40ms)自动判定喝药、牵引随从、诅咒削血与主攻施放">Gambit 自动战术 AI</span>
          <div id="gambitPresetBtnGroup" className="inline-flex flex-wrap items-center gap-1 text-xs">
            <button type="button" data-gambit-preset="speed" className="ruin-btn px-2 py-0.5 text-[11px]" title="激进速刷：压低喝药与保命阈值，最大化群攻清场频率">⚡ 速刷清场</button>
            <button type="button" data-gambit-preset="balanced" className="ruin-btn-ember px-2 py-0.5 text-[11px]" title="均衡推进：兼顾药水续航、降抗破免与主力输出">⚖ 均衡推进</button>
            <button type="button" data-gambit-preset="survival" className="ruin-btn px-2 py-0.5 text-[11px]" title="专家保命：高血线提前饮紫药、积极TP牵引随从与紧急回城">🛡 稳健保命</button>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button id="btnResetGambitsDefault" type="button" className="text-[11px] px-2 py-1 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 text-amber-200 transition">↺ 专精默认</button>
          <button id="btnToggleCharGambitDrawer" type="button" className="ruin-btn px-2.5 py-1 text-xs text-[#d6be96]">
            自定义规则链 ▾
          </button>
        </div>
      </div>
      <p id="gambitActivePostureReadout" className="text-[11px] text-[#c7b79c] mono-num bg-[#120f0c] border border-[#2d241c] rounded px-2.5 py-1.5">当前战术姿态：维持专精增益/减益起手，≥2 怪使用群攻清场、单怪自动切高倍率单点主攻</p>
      <div id="gambitFifthSlotCard" className="p-2.5 rounded-lg bg-[#14110d] border border-[#4a3b26] text-xs space-y-1.5"></div>
      <div id="charGambitRulesDrawer" className="hidden pt-2 border-t border-stone-800">
        <div id="gambitRulesList" className="space-y-1.5"></div>
      </div>
    </div>
  </section>

    </Fragment>
  );
}
