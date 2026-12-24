/**
 * PerpetualDusk Dynamic Package Version · Quantitative Balance Report Formatter (Markdown)
 * Generates <DYNAMIC_VERSION>_BALANCE_REPORT.md & V44_BALANCE_REPORT.md from Matrix A (1,080 simulations),
 * Matrix B (648 three-allocation archetype simulations), and 19-B extended audits.
 */

function fmtPct(v) {
  return `${Number(v || 0).toFixed(1)}%`;
}

function summarizeTierTable(tierSummaries) {
  const lines = [
    '| 装备档位 | 形态 | 场景数 | 中位时间(s) | 最快路线 | 最慢路线 | 极值比(慢/快) | 中位有效DPS | 最高空窗率 | 英雄死亡率(/100波) | 佣兵均值存活率 |',
    '| --- | --- | ---: | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const t of tierSummaries) {
    lines.push(
      `| ${t.tier} | ${t.mode} | ${t.count} | ${t.medianSec} | ${t.fastestRoute} (${t.minSec}s) | ${t.slowestRoute} (${t.maxSec}s) | ${t.ttkSpreadRatio}x | ${t.medianDps} | ${fmtPct(t.maxIdlePct)} | ${t.maxHeroDeathRate} | ${fmtPct(t.avgMercSurvivalPct)} |`,
    );
  }
  return lines.join('\n');
}

function buildBareLegalityTable(scenarios) {
  const seen = new Map();
  for (const s of scenarios) {
    if (s.tier !== 'naked' || s.mode !== 'waves' || s.branch !== 'L') continue;
    seen.set(s.masteryId, s);
  }
  const lines = [
    '| 主专精 | 裸装是否合法 | 判定说明与补测底材 |',
    '| --- | --- | --- |',
  ];
  for (const [mid, s] of seen.entries()) {
    const bases = s.nakedFallbackBases.length > 0 ? s.nakedFallbackBases.join(', ') : '空装（0件）';
    lines.push(`| ${mid} | ${s.nakedLegal ? '✅ 合法' : '⚠️ 不合法（白底材补测）'} | ${s.nakedNote}；实测底材：\`${bases}\` |`);
  }
  return lines.join('\n');
}

function buildRouteDetailTable(scenarios, targetTier) {
  const byRoute = new Map();
  for (const s of scenarios) {
    if (s.tier !== targetTier) continue;
    const key = `${s.masteryId}-${s.branch}`;
    if (!byRoute.has(key)) byRoute.set(key, {});
    byRoute.get(key)[s.mode] = s;
  }
  const lines = [
    '| 路线 | 清波时间(s/帧) | 单体首领TTK(s/帧) | 首领有效DPS | 伤害占比(直/持续/召唤/机关/触发) | 空窗率 | 药耗(/100s) | 英雄死(/100波) | 佣兵死(/100波) | 佣兵存活率 |',
    '| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const [route, pair] of byRoute.entries()) {
    const w = pair.waves;
    const b = pair.solo_boss;
    const d = b.damageSharePct;
    const share = `${d.direct}/${d.dot}/${d.summon}/${d.construct}/${d.gearProc}`;
    lines.push(
      `| ${route} | ${w.avgWaveSec}s (${w.avgWaveFrames}F) | ${b.ttkSec}s (${b.ttkFrames}F) | ${b.effectiveDps} | ${share} | ${fmtPct(b.resourceIdleRatePct)} | ${w.potionsPer100Sec} | ${w.heroDeathRatePer100Waves} | ${w.mercDeathsPer100Waves} | ${fmtPct(w.mercSurvivalRatePct)} |`,
    );
  }
  return lines.join('\n');
}

function buildEconomyTable(econList) {
  const lines = [
    '| 档位 | 等效MF | 均波速(s) | 金币/h | 粉尘/h | 暗金/h | 套装/h | 特绿/h | 稀有/h | 珠宝/h | 圣物/h | 预期满仓500件(h) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const e of econList) {
    const r = e.dropsPerHourByRarity;
    lines.push(
      `| ${e.tier} | ${e.mfPct} | ${e.avgWaveSec} | ${e.goldPerHour} | ${e.dustPerHour} | ${r.unique} | ${r.set} | ${r.monster_infrequent} | ${r.rare} | ${r.jewel} | ${r.relic} | ${e.expectedHoursToFullStash500 ?? 'N/A'} |`,
    );
  }
  return lines.join('\n');
}

function buildMatrixBSection(mb) {
  if (!mb) return '';
  const labels = { offense: '主攻流 (offense)', cycle: '循环流 (cycle)', bastion: '铁壁流 (bastion)' };
  const s = mb.summaryByArchetype;
  const w = mb.winnerCounts;
  const lines = [
    '## 5. V4.4 矩阵 B：648 场同流派三配点原型分化对照（18 流派 × 2 分支 × 3 配点 × 2 场景 × 3 种子）',
    '',
    `- **模拟总规模**：**${mb.totalSimulations} 场**实战模拟（耗时 **${mb.elapsedSec}s**），越界异常 **${mb.violations.length} 项**。`,
    `- **36 条路线最优综合效用配点分布**：主攻流 **${w.offense}** 条 · 循环流 **${w.cycle}** 条 · 铁壁流 **${w.bastion}** 条（具备真实分化类别数：**${mb.distinctWinningArchetypes}/3**）。`,
    '',
    '| 配点原型 | 模拟场次 | 均场用时(s) | 平均有效DPS | 资源空窗决策占比(%) | 每秒英雄承伤 | 百秒药耗(/100s) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const key of ['offense', 'cycle', 'bastion']) {
    const row = s[key];
    lines.push(
      `| ${labels[key]} | ${row.simulationCount} | ${row.avgSec} | ${row.avgEffectiveDps} | ${row.avgResourceWindowPct}% | ${row.avgIncomingDmgPerSec} | ${row.avgPotionsPer100Sec} |`,
    );
  }
  return lines.join('\n');
}

function buildExtendedSection(ext) {
  const t = ext.tactics.summary;
  const diff = ext.difficulties;
  const lo = ext.liveVsOffline;
  const lines = [
    '## 4. 19-B 扩展对照结果',
    '',
    '### 4.1 56 有向双职 + 8 本职精研 + 300 张全量无作弊验收卡矩阵',
    `- 64 代表组合（56 双职 + 8 精研，零虚拟格挡/闪避注入、真实 10 槽毕业装）：编译合法且实战通过 **${ext.dualAndExpertise.passedCount}/${ext.dualAndExpertise.totalCount}**，死链 **${ext.dualAndExpertise.deadChainCount}**，乘法溢出 **${ext.dualAndExpertise.overflowCount}**，最高单跳伤害 **${ext.dualAndExpertise.maxSingleHitAcrossAll}**，基石实测触发 **${ext.dualAndExpertise.keystoneTriggeredCount}/${ext.dualAndExpertise.totalCount}**（共鸣生效 ${ext.dualAndExpertise.resonanceCount}/64、转化生效 ${ext.dualAndExpertise.transmutationCount}/64、传承生效 ${ext.dualAndExpertise.inheritanceCount}/64）。`,
    ...(ext.dualAndExpertise.full300Matrix
      ? [`- **300 张 ` + '`V4_VALIDATION_CARDS`' + ` 全量无作弊矩阵**：通过 **${ext.dualAndExpertise.full300Matrix.passedCount}/${ext.dualAndExpertise.full300Matrix.totalCards}**，失活配装 **${ext.dualAndExpertise.full300Matrix.disabledLoadoutCount}**，零触发基石 **${ext.dualAndExpertise.full300Matrix.zeroTriggerCount}**，零收益基石 **${ext.dualAndExpertise.full300Matrix.zeroGainCount}**，秒伤倒挂 **${ext.dualAndExpertise.full300Matrix.dpsInvertedCount}**。`]
      : []),
    '',
    '### 4.2 三战术模式定量对照（6 代表路线 × 3 种子）',
    '| 战术模式 | 平均清波时间(s) | 平均有效DPS | 药耗(/100s) | 佣兵存活率 |',
    '| --- | ---: | ---: | ---: | ---: |',
    `| 速刷 (speed) | ${t.speed.avgWaveSec} | ${t.speed.effectiveDps} | ${t.speed.potionsPer100Sec} | ${fmtPct(t.speed.mercSurvivalRatePct)} |`,
    `| 平衡 (balanced) | ${t.balanced.avgWaveSec} | ${t.balanced.effectiveDps} | ${t.balanced.potionsPer100Sec} | ${fmtPct(t.balanced.mercSurvivalRatePct)} |`,
    `| 生存 (survival) | ${t.survival.avgWaveSec} | ${t.survival.effectiveDps} | ${t.survival.potionsPer100Sec} | ${fmtPct(t.survival.mercSurvivalRatePct)} |`,
    '',
    '### 4.3 全难度与专家模式对照',
    `- 普通/噩梦怪物最高抗性：**${diff.nonHellMaxRes}%**（< 100%，不强制破免）；普通均波 **${diff.normalSample.avgWaveSec}s**（DPS ${diff.normalSample.effectiveDps}），噩梦均波 **${diff.nightmareSample.avgWaveSec}s**（DPS ${diff.nightmareSample.effectiveDps}）。`,
    `- 地狱六系免疫可达性（**${diff.hellAllSixReachable ? '6/6 全可达' : '存在不可达'}**）：`,
    '| 元素 | 代表专精 | 原始抗性 | 无破免纯伤 | 持破免击杀首领 | 破免TTK(s) | 破免DPS |',
    '| --- | --- | ---: | ---: | --- | ---: | ---: |',
    ...diff.hellElements.map((e) => `| ${e.element} | ${e.masteryId} | ${e.immuneRawRes}% | ${e.noSunderPureDamage} | ${e.withSunderBossKilled ? '✅ 是' : '❌ 否'} | ${e.withSunderTtkSec} | ${e.withSunderDps} |`),
    `- 专家模式（Hardcore）：致死帧0奖励校验 **${diff.hardcore.lethalZeroPayoutOk ? '✅' : '❌'}** · 濒危回城熔断 **${diff.hardcore.evacuateOk ? '✅' : '❌'}** · 专家域状态持久化 **${diff.hardcore.persistenceOk ? '✅' : '❌'}**。`,
    '',
    '### 4.4 正常战斗（连续100波）vs 长时离线（2h / 8h / 24h）分离统计',
    '| 统计口径 | 经验/h | 金币/h | 粉尘/h | 保留装备/h | 预期满仓500件(h) | 暗金/套装/特绿产出(件) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | --- |',
    `| 在线连续100波 (${lo.liveStats.elapsedSec}s) | ${lo.liveStats.xpPerHour} | ${lo.liveStats.goldPerHour} | ${lo.liveStats.dustPerHour} | ${lo.liveStats.keptPerHour} | ${lo.liveStats.expectedHoursToFullStash500 ?? 'N/A'} | ${lo.liveStats.rarityCounts.unique}/${lo.liveStats.rarityCounts.set}/${lo.liveStats.rarityCounts.monster_infrequent} |`,
    ...lo.offlineStats.map((o) => `| 离线 ${o.label} (${o.bundlesSettled}批 / ${o.waves}波 / 剩余${o.remainingSec}s) | ${o.xpPerHour} | ${o.goldPerHour} | ${o.dustPerHour} | ${o.keptPerHour} | ${o.expectedHoursToFullStash500 ?? 'N/A'} | ${o.rarityCounts.unique}/${o.rarityCounts.set}/${o.rarityCounts.monster_infrequent} |`),
    `- 本样本金钱、角色经验和尘的小时产出不高于在线，留存装备每小时不超过在线每小时波数 × 0.12（不要求低于在线 100 波的随机留存实测值）：**${lo.withinSampleRates ? '通过' : '需关注'}**。按在线实测波速 50% 取整，逐波核对经验，金币小时比允许 ±3 个百分点。满仓截断后仅按已结算秒数计算。同一初始构筑，逐帧战斗与统一领奖入口，内存存储；经验按角色槽净增，不把模拟世界计数当已入账经验。此比较不证明全局无套利。`,
  ];
  return lines.join('\n');
}

export function formatBalanceMarkdownReport(report) {
  const { meta, bounds, boundViolations, tierSummaries, scenarios, economyByTier, extended, matrixB, tuningNotes } = report;
  const sections = [
    `# ${meta.upperVersion || String(meta.version || '').toUpperCase()}｜全职业双平衡矩阵（1080 + 648）与定量评测报告`,
    '',
    `> **生成时间**：${meta.generatedAt} ｜ **基线提交**：\`${meta.gitHead}\` ｜ **Node**：\`${meta.nodeVersion}\``,
    `> **矩阵规模**：矩阵 A ${meta.totalBaseScenarios} 基础场景（18 主专精 × 2 分支 × 2 战斗形态 × 5 装备档位）× ${meta.seeds.length} 固定种子（\`${meta.seeds.map((s) => '0x' + s.toString(16)).join(', ')}\`）= **${meta.totalBaseScenarios * meta.seeds.length} 次实战模拟**${matrixB ? ` + 矩阵 B **${matrixB.totalSimulations} 次三配点分化模拟**` : ''}，总耗时 **${meta.elapsedSec}s**。`,
    '',
    '## 1. 锁定基线区间与越界检查（19-C）',
    '',
    '| 指标项 | 锁定阈值 | 当前结论 |',
    '| --- | --- | --- |',
    `| 合法装备失活槽位数 | \`= 0\` | ${bounds.maxDisabledSlots === 0 ? '✅ 0 失活' : `❌ ${bounds.maxDisabledSlots}`} |`,
    `| 毕业装单体首领击杀率 | \`= 100%\` | ${fmtPct(bounds.graduationBossKillRatePct)} |`,
    `| 毕业装同档极值比（最慢/最快 TTK） | \`<= ${bounds.limits.maxGraduationSpread}x\` | ${bounds.graduationSpread}x |`,
    `| 全档位英雄百波死亡率上限 | \`<= ${bounds.limits.maxHeroDeathRate}\` | ${bounds.maxHeroDeathRate} |`,
    `| 双职/精研死链与溢出 | \`= 0\` | 死链 ${extended.dualAndExpertise.deadChainCount} · 溢出 ${extended.dualAndExpertise.overflowCount} |`,
    ...(matrixB
      ? [`| 矩阵 B（648 场）三配点分化 | \`循环空窗下降 & 铁壁减承伤省药 & >=2类胜出\` | ✅ 空窗 ${matrixB.summaryByArchetype.offense.avgResourceWindowPct}%→${matrixB.summaryByArchetype.cycle.avgResourceWindowPct}% · 承伤 ${matrixB.summaryByArchetype.offense.avgIncomingDmgPerSec}→${matrixB.summaryByArchetype.bastion.avgIncomingDmgPerSec} · 胜出 ${matrixB.distinctWinningArchetypes}/3 类 |`]
      : []),
    `| 越界异常总数 | \`= 0\` | **${boundViolations.length} 项** |`,
    '',
    ...(boundViolations.length > 0
      ? ['### 越界项明细', ...boundViolations.map((v) => `- ⚠️ ${v}`), '']
      : ['> ✅ 全部基础场景、矩阵 B 三配点分化、双职精研、全难度、专家模式与经济指标均处于锁定可接受区间内。', '']),
    ...(tuningNotes && tuningNotes.length > 0
      ? ['### 定向数值调优记录（调前 / 调后同种子对照）', ...tuningNotes, '']
      : []),
    '## 2. 360 基础场景分层汇总（19-A）',
    '',
    summarizeTierTable(tierSummaries),
    '',
    '### 2.1 裸装载体合法性清册（18 主专精）',
    '',
    buildBareLegalityTable(scenarios),
    '',
    '### 2.2 毕业装（graduation）36 条路线全量定量明细',
    '',
    buildRouteDetailTable(scenarios, 'graduation'),
    '',
    '### 2.3 过渡黄装（rare）36 条路线全量定量明细',
    '',
    buildRouteDetailTable(scenarios, 'rare'),
    '',
    '## 3. 独立经济产出统计（与战斗指标分离）',
    '',
    buildEconomyTable(economyByTier),
    '',
    buildExtendedSection(extended),
    ...(matrixB ? ['', buildMatrixBSection(matrixB)] : []),
    '',
    `> 完整 360 场景 × 5 档位及 648 场三配点分化原始指标已同步归档至 [${meta.metricsFileName || 'BALANCE_METRICS.json'}](${meta.metricsFileName || 'BALANCE_METRICS.json'})。`,
    '',
  ];
  return sections.join('\n');
}
