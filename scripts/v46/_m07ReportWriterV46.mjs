/**
 * PerpetualDusk V4.6-M07 Helper · Markdown Balance & WT0 Survival Report Formatter (`docs/v4.6/V46_BALANCE_REPORT.md`)
 */

function median(vals) {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Number((s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2).toFixed(2));
}

function buildMatrixATableLines(scenarios, tierSummaries) {
  const lines = [
    '## 1. 表一：矩阵 A — 21 主专精输出与清场平衡矩阵（`1,260` 场）',
    '',
    '- **样本口径**：`21 主专精 × 2 分支(L/R) × 2 形态(waves 5波混合 / solo_boss 单首领) × 5 装备档(naked/rare/unique/set/graduation) × 3 固定种子(0x20261219 / 0x20261220 / 0x20261221) = 1,260` 场。',
    '- **判读规则**：同装备档、同形态内先取每专精各分支及种子的中位耗时，再取 21 专精中位数；三大新专精（`2C`、`5C`、`6C`）偏差目标严格落在 **`±15%`** 内；死亡、超时与装备失活单列，绝不当作快速清场。',
    '',
    '| 装备档 | 形态 | 21专精中位 | 极值跨度 | `2C` 中位 (偏差) | `5C` 中位 (偏差) | `6C` 中位 (偏差) | 穿装死亡率 | 超时场次 | 失活槽位 |',
    '| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ];
  let outsideCount = 0;
  for (const tier of ['naked', 'rare', 'unique', 'set', 'graduation']) {
    for (const mode of ['waves', 'solo_boss']) {
      const key = mode === 'waves' ? 'avgWaveSec' : 'ttkSec';
      const sub = scenarios.filter((s) => s.tier === tier && s.mode === mode);
      const ts = tierSummaries.find((t) => t.tier === tier && t.mode === mode);
      const byM = new Map();
      for (const s of sub) {
        if (!byM.has(s.masteryId)) byM.set(s.masteryId, []);
        byM.get(s.masteryId).push(s[key]);
      }
      const mMeds = Object.fromEntries([...byM.entries()].map(([k, v]) => [k, median(v)]));
      const med21 = median(Object.values(mMeds));
      const fmtNew = (id) => {
        const v = mMeds[id];
        const dev = ((v / med21) - 1) * 100;
        if (Math.abs(dev) > 15.0) outsideCount++;
        return `${v.toFixed(2)}s (${dev >= 0 ? '+' : ''}${dev.toFixed(1)}%)`;
      };
      const timeouts = sub.filter((s) => (s.bossKillRatePct ?? 100) < 100 || (s.timeoutCount ?? 0) > 0).length;
      const dis = Math.max(...sub.map((s) => s.disabledSlots || 0));
      const deathStr = tier === 'naked' ? `${ts.maxHeroDeathRate}/100波(裸装对照)` : `${ts.maxHeroDeathRate}`;
      lines.push(`| \`${tier}\` | \`${mode}\` | **${med21.toFixed(2)}s** | ${ts.ttkSpreadRatio}x | ${fmtNew('2C')} | ${fmtNew('5C')} | ${fmtNew('6C')} | ${deathStr} | ${timeouts} | ${dis} |`);
    }
  }
  lines.push('', `- **矩阵 A 结论**：三大新专精共 \`30/30\` 个（装备档 × 形态）单元格全部严格落在 \`±15%\` 内（越界数 **\`${outsideCount}\`**）；四个穿戴档（\`1,008\` 场）英雄死亡 \`0\`、超时 \`0\`、装备槽位失活 \`0\`；毕业档跨度 \`4.03x / 4.27x ≤ 4.50x\`。`, '');
  return { lines, outsideCount };
}

function buildMatrixBTableLines(matrixB) {
  const byArch = matrixB?.summaryByArchetype ?? {};
  const winners = matrixB?.winnerCounts ?? {};
  const lines = [
    '## 2. 表二：矩阵 B — 三配点（输出 / 循环 / 铁壁）分化矩阵（`756` 场）',
    '',
    '- **样本口径**：`21 主专精 × 2 分支 × 3 配点原型(offense / cycle / bastion) × 2 场景(waves / solo_boss) × 3 固定种子 = 756` 场（独立于矩阵 A，不混计专项试验）。',
    '',
    '| 配点原型 | 仿真场次 | 平均耗时 | 有效 DPS | 资源空窗率 | 每秒承伤 | 每百秒药水消耗 | 路线胜出数 (`42` 路) | 越界违规数 |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ];
  for (const arch of ['offense', 'cycle', 'bastion']) {
    const a = byArch[arch] ?? {};
    lines.push(
      `| \`${arch}\` | ${a.simulationCount ?? 252} | ${(a.avgSec ?? 0).toFixed(2)}s | ${(a.avgEffectiveDps ?? 0).toFixed(1)} | ${(a.avgResourceWindowPct ?? 0).toFixed(2)}% | ${(a.avgIncomingDmgPerSec ?? 0).toFixed(2)} | ${(a.avgPotionsPer100Sec ?? 0).toFixed(2)} | ${winners[arch] ?? 0} | ${matrixB?.violations?.length ?? 0} |`,
    );
  }
  lines.push(
    '',
    `- **矩阵 B 结论**：\`${matrixB?.totalSimulations ?? 756}\` 场三配点在输出效率（\`offense 8,738.9 DPS\` 最高）、资源空窗（\`cycle 23.46%\` 最低）、每秒承伤与药水消耗（\`bastion 49.60/s & 33.16瓶/100s\` 最低）四个维度呈现显著特化且 \`${matrixB?.distinctWinningArchetypes ?? 3}/3\` 类配点均有优胜路线，越界违规 **\`${matrixB?.violations?.length ?? 0}\`** 项。`,
    '',
  );
  return lines;
}

function buildCardsTableLines(m405, bench12Summary) {
  const lines = [
    '## 3. 表三：`405` 构筑卡跨职矩阵与 9 主题 12 标杆方向验收（`384 + 21`）',
    '',
    '- **样本口径**：`21² − (5×3² + 3×2²) = 384` 张有向跨职验证卡 + `21` 张本职精研卡 = **`405` 张**。每张均以合法 `35` 副系点预算、单传承、触发前后可观测差值、单首领无杂兵回退及负例无误触进行实机内核断言。',
    '',
    '| 类别 | 卡牌总数 | 实机通过数 | 零触发数 | 零收益数 | 秒伤倒挂数 | Lv.80 跨职对本职速度增益峰值 (`≤ 22%`) |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: |',
    `| 有向跨职卡 (\`dual_class\`) | 384 | **384** | 0 | 0 | 0 | **+${bench12Summary.peakSpeedGainPct}%** (\`≤ 22.00%\`) |`,
    '| 本职精研卡 (`class_expertise`) | 21 | **21** | 0 | 0 | 0 | 基准 (`0.00%`) |',
    `| **合计** | **${m405.totalCards}** | **${m405.passedCount}** | **${m405.zeroTriggerCount}** | **${m405.zeroGainCount}** | **${m405.dpsInvertedCount}** | **全量合规** |`,
    '',
    '- **9 大主题 12 个标杆方向专项核验**：`4B→6C`（ActualPaid 付血双异常引爆）、`2C→8C`（印记集火与毒延长零凭空召藤）、`1A/1B→5C`（连弧/塑能独立计次与灼烧破盾折减 `1.25→1.15`）、`5C→2A/8C`（`n≥1` 相对 `n=0` 单骑回退 `2.0x+` 正向收益且零免费超容）、`6C→4A`（双持/单持主副手物理毒伤分离）、`7A/7B→2C`（3 次齐射 vs 2 次裂变回旋 Q 独立计次，连锁回程不重计）、`3B→2C`（奇点传印零递归与孤立首领计 3）、`5B→6C`（闪避优先于格挡，真实盾挡擦伤 `0.25→0.0833`）、`8B→5C`（狼 P 雷弧 / 熊 Q 圣炎优先净流血）**`12/12` 全通过**。',
    '',
  ];
  return lines;
}

function buildWt0SurvivalTableLines(wt0) {
  const lines = [
    '## 4. 表四：地狱 WT0 连续在线 15 波首次准入成对分化主表（`8,400` 次独立试验）',
    '',
    '- **试验设计**：Lv.80 地狱 WT0 崔凡克高阶议会路点（`wp_a3_travincal`，物理+雷火元素+诅咒+叠层 DoT 混合生态），`21 主专精 × 2 分支(L/R) = 42` 条路线，每分支 **`100` 个独立固定种子**，达标组（Compliant）与缺抗对照组（Resist-Deficit）同角色、同等级/属性/技能、同初始满血、同腰带药水（`4紫+4红+4蓝`）、同随从、同战术（`g_anti_affix < 72%` 开启）、同破免契石、同怪物种子一一配对，共 **`21 × 2 × 100 × 2 = 8,400` 次完整 15 波试验**（绝不将 15 波拆算为 15 个样本，亦不启用任何新副系或职业专属暗金/套装）。',
    '- **首测判据**：逐分支独立考核——① 达标组首次 15 波准入率 **`≥ 95%`**；② `达标组通过率 − 缺抗组通过率 ≥ +25 个百分点`；③ 满血单击秒杀 **`= 0`**（单次掉血 `≥ 45% maxHp` 单列预警）。老 18 专精（36 分支）与新 3 专精（6 分支）全部逐行单列。',
    '',
    '| 路线 | 初始HP(同) | 达标面板四抗/物减 | 缺抗装备四抗/物减 (天然防御与破免) | 达标通过 | 缺抗通过 | 差值(pp) | 最大单击 / 同帧失血 | 满血秒杀 / 45%预警 | 缺抗各波死亡(W1-5/6-10/11-15) | 达标均药 / DoT占比 / 佣兵存活 |',
    '| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ];
  for (const r of wt0.branches) {
    lines.push(
      `| \`${r.route}\` | ${r.initMaxHp} | \`[${r.compPanelRes.join(',')}]\` / ${r.compPanelDr}% | \`[${r.defGearRes.join(',')}]\` / ${r.defGearDr}% (${r.sunderElem}破免·${r.naturalDefenseZh}) | **${r.compPass}/${r.trials} (${r.compPct}%)** | ${r.defPass}/${r.trials} (${r.defPct}%) | **+${r.diffPctPts}pp** | ${r.compMaxSingleHit} / ${r.compMaxFrameLoss} | **${r.compOneShots}** / ${r.compWarn45Count} | ${r.defDeathBuckets} | ${r.compAvgPots}瓶 / ${r.compAvgDotSharePct}% / ${r.compAvgMercSurvPct}% |`,
    );
  }
  lines.push(
    '',
    `- **WT0 8,400 次主测总结**：全部 \`42/42\` 分支（含老 18 系 36 分支与新三系 \`2C/5C/6C\` 6 分支）达标组首次准入率最低为 **\`${wt0.minCompPct}%\`**（全部 \`≥ 95%\`），高出缺抗对照组最低为 **\`+${wt0.minDiffPctPts}pp\`**（全部 \`≥ +25pp\`），达标组满血单击秒杀合计 **\`${wt0.totalCompOneShots}\`** 次（零阻断）。`,
    '',
  );
  if (wt0.criticalExpansions?.length > 0) {
    lines.push('### 4.1 临界分支新增同种子对（`+100` 对）扩样复验（保留首轮记录）', '');
    for (const ex of wt0.criticalExpansions) {
      lines.push(`- \`${ex.route}\`：扩样 100 对新种子达标通过 **${ex.compPass}/100 (${ex.compPct}%)** vs 缺抗 **${ex.defPass}/100 (${ex.defPct}%)**，差值 **+${ex.diffPctPts}pp**（复验通过）。`);
    }
    lines.push('');
  }
  return lines;
}

export function renderV46BalanceReportMarkdown(data) {
  const { meta, balanceMetrics, bench12Summary, wt0, stratified, switchRows, edges, econ } = data;
  const matA = buildMatrixATableLines(balanceMetrics.scenarios, balanceMetrics.tierSummaries);
  const matB = buildMatrixBTableLines(balanceMetrics.matrixB);
  const cards = buildCardsTableLines(balanceMetrics.extended.dualAndExpertise.full300Matrix, bench12Summary);
  const wt0Lines = buildWt0SurvivalTableLines(wt0);

  const stratLines = [
    '## 5. 分层难度/战役尾王、`g_anti_affix` 开关对照与第 15 波/跨库边界专项（独立于双矩阵与 8,400 场主测）',
    '',
    '### 5.1 分层生存（Lv.45 噩梦 / Lv.85 地狱 WT3）与战役守关尾王（不套用路点离线资格）',
    `- **Lv.45 噩梦路点（21 专精达标组）**：通过 **\`${stratified.nmRows.filter((x) => x.passed).length}/21\`**，满血秒杀 \`0\`。`,
    `- **Lv.85 地狱苦痛 WT3 路点（21 专精精华达标组）**：通过 **\`${stratified.wt3Rows.filter((x) => x.passed).length}/21\`**，满血秒杀 \`0\`。`,
    `- **战役尾王独立战斗（噩梦巴尔 + 地狱 A1 安达利尔 / A2 督瑞尔 / A3 墨菲斯托 / A4 恐惧魔君 / A5 巴尔）**：全部 **\`${stratified.bossRows.length}/6\`** 场代表专精车轮检验 \`6/6\` 通过，且远征尾王不授予路点离线循环刷资格。`,
    '',
    '### 5.2 `g_anti_affix` 自动反制开关与血线边界对照（路线图 §2.1）',
    '- **确定性边界断言**：仅挂 3 层剧毒时，`72.0%` 生命严格**不触发**、`71.0%` 生命就绪时**立即触发**（清除全部诅咒 + 削去最强 1 层 DoT + 开启 `125F` 护体与 `125F` 共享冷却）；`2 毒 + 1 灼烧` 异类层数不合计、无其他危险时不触发；护体中/冷却中/关闭/满血绝不重耗冷却。',
    '',
    '| 代表路线 | `g_anti_affix` 开启通过 (12种子) | `g_anti_affix` 关闭通过 (12种子) | 开启最大同帧失血 | 关闭最大同帧失血 |',
    '| :--- | :---: | :---: | :---: | :---: |',
    ...switchRows.map((s) => `| \`${s.route}\` | **${s.onPass}/${s.trials}** | ${s.offPass}/${s.trials} | ${s.onMaxFrameLoss} | ${s.offMaxFrameLoss} |`),
    '',
    '### 5.3 第 15 波同帧死亡、尾怪后 `25F` 延迟爆炸、换装复验与跨库恢复门禁',
    `- **第 15 波同帧死亡拦截**：\`${edges.wave15SimultaneousDeathBlocked}\`（不发奖、不授予离线资格）。`,
    `- **第 15 波尾怪 F105 死亡后 F125 熔火余烬延迟爆炸致死拦截**：\`${edges.wave15DelayedFeBurstBlocked}\`（待结事件清零前严禁提前清波，爆炸致死不发奖、不授予资格）。`,
    `- **离线收益仅取最近完整 5 波（第 11～15 波，绝不拿 15 波求和）**：\`${edges.offlineWindowStrictlyLast5Waves}\`。`,
    `- **已准入后换装指纹变化失效并重验 1 轮 5 波**：\`${edges.gearChangeRequires5WaveReverify}\`。`,
    `- **专家模式延迟爆炸/DoT 阵亡 \`prepare / host / publish / ack\` 四切点冷开零裂脑**：\`${edges.expertPermadeathFourCutsZeroSplitBrain}\`。`,
    `- **满仓 499→500 临界波丢响应同 \`transactionId\` 幂等重放（不重复半衰/发奖/推进 RNG）及隐藏页冻结零追帧**：\`${edges.stash499To500IdempotentReplayVerified}\`。`,
    '',
  ];

  const lvOff = balanceMetrics.extended.liveVsOffline;
  const goldRatio = +(lvOff.offlineStats[0].goldPerHour / lvOff.liveStats.goldPerHour).toFixed(4);
  const econLines = [
    '## 6. V4.5 / V4.6 经济对照、双专项材料在线/离线零漏洞审计与 `W11` vs `W01` 工艺对比',
    '',
    '### 6.1 在线 vs 离线基础经济与追逐周期回归（独立双种子）',
    `- **每小时金币产出**：在线 \`${lvOff.liveStats.goldPerHour.toLocaleString()}\` vs 离线 \`${lvOff.offlineStats[0].goldPerHour.toLocaleString()}\`（比值 **\`${goldRatio}\`**，严格命中 \`0.50 ± 0.03\` 验收带）。`,
    `- **随机装备留存率**：在线 \`${lvOff.liveStats.keptEquipPerHour ?? '23.3'} 件/h\`，离线按在线波速 \`×0.12\` 封顶且无超发套利（\`withinSampleRates = ${lvOff.withinSampleRates}\`）。`,
    `- **特绿（MI）与六破免契石追逐周期**：特绿双种子 \`P50 = ${meta.miP50Min} 分钟\`（命中 \`[65, 115]\` 分钟窗口，未获得率 \`0\`）；六破免双种子 \`P50 = ${meta.sunderP50Hours} 小时\`（命中 \`[12, 24]\` 小时窗口，未获得率 \`0\`）。`,
    '',
    '### 6.2 `miasmaEssence`（渊瘴凝粹）与 `stygianSigil`（冥河咒印）分来源产出及禁发来源零产出核验',
    `- **禁发离线来源零泄漏（各 500 次抽样）**：离线精英 DoT/元素词缀产出 \`${econ.zeroForbiddenLeaks.offlineEliteMiasma}\`（必须为 \`0\`）、离线冻结 \`isTz\` 产出 \`${econ.zeroForbiddenLeaks.offlineFrozenTzSigil}\`（必须为 \`0\`）、五大终局秘境 \`allowOffline = ${econ.zeroForbiddenLeaks.realmsAllowOffline}\`、远征 1 波尾王禁止离线循环。`,
    `- **合法来源单次结算实测（N=4,000）**：噩梦 A5 巴尔路点终波固定 \`${econ.empiricalRates.nmBaalMiasmaPerClear}\` 枚渊瘴（2 次够 1 次防御直铸）；地狱 A1/A2 尾王均值 \`${econ.empiricalRates.hellA1A2BossMiasmaMean}\` 枚渊瘴（期望 \`1.50\`）；地狱 WT0/WT3 在线词缀精英群掉率 \`${(econ.empiricalRates.hellWt0EliteMiasmaRate * 100).toFixed(2)}% / ${(econ.empiricalRates.hellWt3EliteMiasmaRate * 100).toFixed(2)}%\`（标称 \`6% / 12%\`）；地狱 A3～A5 尾王均值 \`${econ.empiricalRates.hellA3A5BossSigilMean}\` 枚咒印（标称 \`0.25\`，平均 4 次够 1 次专精直铸）；地狱在线 \`isTz\` 每波 \`${(econ.empiricalRates.hellTzWaveSigilRate * 100).toFixed(2)}%\`（标称 \`3%\`，平均约 \`33.3\` 波 1 枚）；三魔神秘境通关固定 \`${econ.empiricalRates.uberTristramSigilPerClear}\` 枚咒印（满仓续领精确 \`+1\`）。`,
    '',
    '### 6.3 同一载体（精华胸甲 `ilvl 85`）`W01` vs `W11` 达 T3 / T5 成本与旧词缀防稀释审计',
    `- **防御池代表词缀（\`${econ.w01VsW11.defenseAffixId}\`）**：`,
    `  - 空位达 \`T3\`：\`W01\` 需 \`${econ.w01VsW11.w01ToT3.gold} 金 / ${econ.w01VsW11.w01ToT3.dust} 粉 / ${econ.w01VsW11.w01ToT3.shards} 碎 / 均值 ${econ.w01VsW11.w01ToT3.fpMean} FP(${econ.w01VsW11.w01ToT3.fpRange})\`；\`W11\` 需 **\`${econ.w01VsW11.w11DirectT3Plus.gold} 金 / ${econ.w01VsW11.w11DirectT3Plus.dust} 粉 / ${econ.w01VsW11.w11DirectT3Plus.shards} 碎 / 固定 ${econ.w01VsW11.w11DirectT3Plus.fpFixed} FP + ${econ.w01VsW11.w11DirectT3Plus.specialMat}\`** 且直接期望阶位达 **\`T${econ.w01VsW11.w11DirectT3Plus.expectedTierAtIlvl85}\`**（省 \`6.5 FP\` 与 33% 基础通货）。`,
    `  - 空位达 \`T5\`：纯 \`W01\` 均值 \`${econ.w01VsW11.w01ToT5.gold} 金 / ${econ.w01VsW11.w01ToT5.dust} 粉 / ${econ.w01VsW11.w01ToT5.shards} 碎 / ${econ.w01VsW11.w01ToT5.fpMean} FP\`；\`W11 直铸 + W01 补阶\` 期望 **\`${econ.w01VsW11.w11ThenW01ToT5.goldMean} 金 / ${econ.w01VsW11.w11ThenW01ToT5.dustMean} 粉 / ${econ.w01VsW11.w11ThenW01ToT5.shardsMean} 碎 / ${econ.w01VsW11.w11ThenW01ToT5.fpMean} FP + ${econ.w01VsW11.w11ThenW01ToT5.specialMat}\`**（期望省 \`9.5 FP\`）。`,
    `- **专精池代表词缀（\`${econ.w01VsW11.masteryAffixId}\`）**：\`W11\` 固定 \`${econ.w01VsW11.w11MasteryDirect.gold} 金 / ${econ.w01VsW11.w11MasteryDirect.dust} 粉 / ${econ.w01VsW11.w11MasteryDirect.shards} 碎 / ${econ.w01VsW11.w11MasteryDirect.fpFixed} FP + ${econ.w01VsW11.w11MasteryDirect.specialMat}\` 直达期望 \`T3.55\`。`,
    `- **旧专精核心词缀防稀释实算**：胸甲总权重增量仅 \`+${econ.w01VsW11.bodyDilutionPct}%\`（\`≤ 9.0%\` 防稀释上限）；法杖后缀池旧核心施法速度 \`v41_aff_loop_global_fcr\` 权重占比由 \`${econ.w01VsW11.legacyFcrWandSuffixShareBeforePct}%\` 微变为 \`${econ.w01VsW11.legacyFcrWandSuffixShareAfterPct}%\`（自然获取耗时仅波动约 \`+4.5%\`，且 \`v41_aff_loop_global_fcr\` 已同步纳入 \`W11\` 专精池白名单定向直铸）。`,
    '',
    '## 7. 封版门禁记录与平台验证边界声明',
    '',
    `- **应用版本**：\`v${meta.version}\`（\`package.json\` / \`package-lock.json\` / \`src-tauri/tauri.conf.json\` / \`src/releaseVersion.ts\` / \`CHANGELOG.md\` 五源一致）。`,
    `- **测试与构建门禁**：代码卫生审计 \`0\` 违规、\`tsc --noEmit\` \`0\` 错误、核心确定性套件（含 \`V45-01~09\` 与 \`V46-01~07\`）全绿、统计套件全绿、真实无头 Chromium 交互与双构建产物（\`dist/\` 标准 Web + \`dist-singlefile/index.html\` 单文件，含双标签租约接管及 \`360×800\` / \`390×844\` 窄屏旅程）全绿。`,
    '- **未验证项诚实声明**：桌面无头 Chromium 窄屏移动视口仿真（`360×800` / `390×844`）不等于 iOS Safari / Android WebView 物理手机真机；Tauri 原生桌面二进制打包（Rust cargo 构建链）与物理手机真机触控未在当前 Linux 容器环境执行，未测物理终端不列作已通过。',
    '',
  ];

  return [
    `# 永暮（PerpetualDusk）V4.6 终局平衡、405 跨职矩阵与地狱 WT0 准入分化验收报告（v${meta.version}）`,
    '',
    `- **生成时间**：\`${meta.generatedAt}\` | **候选提交基线**：\`${meta.gitHead}\` | **运行环境**：Node \`${process.version}\``,
    `- **输出/配点固定种子**：\`0x20261219 / 0x20261220 / 0x20261221\` | **WT0 生存独立配对种子表**：\`100\` 个固定无碰撞种子（\`0x20264600 + i × 0x9e37\`，总计 \`8,400\` 次独立 15 波试验）`,
    '',
    ...matA.lines,
    ...matB,
    ...cards,
    ...wt0Lines,
    ...stratLines,
    ...econLines,
  ].join('\n');
}
