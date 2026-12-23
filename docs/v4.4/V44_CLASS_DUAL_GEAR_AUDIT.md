# PerpetualDusk V4.4.0.11｜职业专精、副职业双职组合与装备加成复核报告

> **复核日期**：2026-12-23 ｜ **代码基线**：`main` (`f21c5ef`, `package.json` `4.4.0.11`)
> **复核范围**：8 职业 / 18 主专精 / P·Q·T·U 技能与战术槽里程碑 / 56 有向双职 + 8 本职精研 / 78 项差异化共鸣 / 10 槽装备与 5 载体（W/S/B/K/C）战斗全管线
> **验证方式**：源码全链路静态审计 + 既有门禁复跑（`scripts/v44/test_v44_07_dual_balance_matrix_and_saves.mjs` 全绿） + 定向数值仿真探针实测

---

## 0. 总体结论

- **已确认稳健的底座**：
  - 静态注册表完整且零孤立项：8 职业、18 主/副专精、8 本职精研、56 有向双职（126 变体）、78 差异化共鸣、7 项替换 `T` 槽传承、7 项第二资源传承、300 张验收卡均 1:1 贯通。
  - 核心数学底层严谨：硬点/软点分离（有效等级上限 40、三段斜率 `G(slvl)`）、三阶段转伤守恒与防递归、单跳转译 DAG 环路拦截、五载体（W/S/B/K/C）基础伤害隔离、+技能软点聚合以及 12 项 `combatEffectsV41` 均无底层公式错漏。
- **本次复核发现的核心风险**：
  1. **实机宿主同步（`hostSession`）大面积覆盖/绕过副系共鸣、传承与防线属性**，并存在旧版减抗（`-32%` / `-24%`）不对称泄漏。
  2. **部分主专精存在明确数值/帧数缺陷**：`3B` `T` 实机 0 直伤、`7A-L`/`7B-R` 聚焦额外命中硬编码 `0.25`、`7A-L` `Q` 浪费 Aim 层数、`4C-L`/`8B-L` `Q` 完全无视 IAS、`6A-R`/`8A-R` 引爆二次叠乘、`4A-R` 段间隔锁死攻速收益等。
  3. **双职业基石与本职精研失衡严重**：`Upkeep` 模板被 Phase 6 饥饿导致 20 个双职变体 + 3 个精研专属效果永久失效；`c1/c2/c3 + 4A/4C` 契印收益达常规基石 5.3 倍；`7+8` 独狼缺少等级成长；8 种本职精研在转译通道、传承分化、专属契印上全面缺位。
  4. **装备加成主链路正常但存在局部漏洞**：`V41LiveSession.world` 路径（`loadoutConservationV41.ts`）双算 `localEd`/`localFlat[0]` 且丢失暴击与共鸣；多处物理派生/反击漏吃 `localEd`/`localFlat[0]`；英雄端漏检法杖配箭袋、物理 `W` 穿法杖等穿戴资格。

---

## 一、各职业专精数值与技能组合漏洞 / 失衡点

### 1.1 P0 级（机制失效或严重数值错误）

| 编号 | 影响范围 | 问题与源码定位 | 实际影响 / 实测结果 |
| :--- | :--- | :--- | :--- |
| **M-P0-1** | `3B` 战术槽 `T` | `3b_gravity_well` 含 `"support"` 标签（`src/core-sim/v4/masteries/c3_astromancer/index.ts:44`），处理器返回完整直伤动作（`astralHandlers3A3B.ts:154-200`）；但实机传入 `hostMultiplier` 时，`actionTimingRouterV43.ts:280-294` 判定 `chosenSlot === 'U' \|\| tags.includes('support')` 直接强转 `createInstantRecoveryActionV4`。 | 离线仿真有伤害，**实机战斗 `3B` `T` 直伤被静默吞为 0**。 |
| **M-P0-2** | `7A-L` / `7B-R` 聚焦散射 | `src/core-sim/v4/runtime/projectiles.ts:304-310` 对同目标额外命中硬编码 `mult = 0.25`，而非 `p.damageMultiplier * 0.25`。 | 丢弃 `routeMultiplier`、`P↔Q` 协同、`uBoost`、动量/接斧、副系被动与 `hostMultiplier`；满配额外聚焦命中仅剩 ~4%–8% 伤害。 |
| **M-P0-3** | `7A-L` 箭雨 `Q` | `src/core-sim/v4/masteries/c7_ranger/rangerHandlers7A7B.ts:82-110` 战术 AI 等 `aim >= 2` 才放 `Q` 并清空 `secondaryResource`，但仅 `R` 分支消费了 `aim`（`1.35 + aim * 0.25`），`L` 分支全程未使用 `aim`。 | `7A-L` 白耗全部瞄准层数；探针实测单体 DPS 比 `7A-R` 低 ~20%（`577 vs 715`）。 |
| **M-P0-4** | `4C-L` `Q` / `8B-L` 狼 `Q` | `sunderingColossus4C.ts:88-94` 写死 `windupFrames: 5, totalActionFrames: 11`；`feralShapeshift8B.ts:99-102` 写死 `totalActionFrames: 15, windupFrames: 3`；因总帧与 `baseDraft` 不同，`alignCustomizedActionFramesV43`（`actionTimingRouterV43.ts:168-176`）跳过重算。 | **装备攻速与技能攻速（含 `8B` 自身 `T ◆10` +14% 爪速）对两技能 0 生效**。探针实测（0%→150% IAS）：`8B-R` 收益 **1.92x**（`3828→7347`），`8B-L` 仅 **1.36x**（`2910→3955`，高攻速下比熊弱 46%）；`4C-L` 仅 **1.26x**（`865→1088`）。 |
| **M-P0-5** | 实机全职业 `T` 槽 | `shellLiveCombatDriverV4.ts:357-359` + `shellCommittedActionV4.ts:24` 仅对产出 `source: 'action'` 命中的 `T` 挂 `lowerResistTicks`（`-32%` 全抗）；`shellClassCombatLoopsV4.ts:365` 对游侠（`7A/7B`）放 `T` 额外挂 `huntersMarkTicks`（`-24%` 全抗）。 | ① 仅 `4B/4C/8B` 及 7 项继承 `T` 享受 `-32%` 全抗，其余 14 专精为 0；② 击穿 `7A` 首领降抗上限（`-10%` 变 `-34%` 物元 / `-24%` 魔），且白送 `7B` `-24%` 全抗。 |

### 1.2 P1 级（二次叠乘 / 循环缺陷 / 回城漏洞）

1. **`6A-R` 地雷引爆与 `8A-R` 火山口引爆存在二次叠乘（Double-Dip）**
   - `naturalCataclysm8A.ts:154-167`：火山口 `basePulseScalar` 已含 `uBoost * routeScale`，引爆瞬间再次乘以 `uBoost * routeScale`（单次引爆峰值变成 `uBoost² * routeScale²`）。
   - `assassinHandlers6A6B.ts:67-195`：地雷 `basePulseScalar` 已含 `routeScaleP`，`Q` 引爆时再乘 `qScale * routeScaleQ`（副系被动乘区双吃）。
2. **回城洗点切专精/分支未遣散旧 `primary_summon` / `construct` 单位**
   - `src/core-sim/v4/progression/slotReplacement.ts:158-183` 未检查 `prevBuild.primaryMasteryId !== nextBuild.primaryMasteryId` 或分支变化，回城从 `2A→2B` 或 `8C→8A/8B` 可保留旧召唤军团跨流派作战。
3. **`'handled_instant'` 伤害技能忽略 `hostMultiplier` 且丢弃定向基石动作改写**
   - `actionTimingRouterV43.ts:281-294` 仅对非 `handled_instant` 应用 `hostMultiplier`（决策倍率 × 战术姿态 × 分支手感倍率），并丢弃第 291 行 `applyDirectedKeystoneToActionDraftV43` 返回值。
   - 受影响路线：`1A` T、`2A` T、`3A` U、`5A` P/T/Q 召回、`5B` T-R、`6A` P/Q-R、`8A` P/Q、`8C` Q。在官方毕业装报告（`docs/v4.4/V44_BALANCE_REPORT.md` 表 2.2）中，`5A-L/R`（`1958 DPS`）与 `6A-L/R`（`2163 DPS`）垫底且左右分支指标完全一致（与 `8B-R` `7831.9 DPS` 差距达 4.0x）。
4. **14/18 专精 `U` 槽缺少运行时拦截，导致离线与实机分裂**
   - 仅 `1A/3A/5A/5B` 将 `slot === 'U'` 处理为 `'handled_instant'`；其余 14 个专精在离线兜底循环会拿 `U` 当直击技能释放（`1B` 污染双极元素、`7A/7B` 白加资源+打普攻）；实机则专门放 `U` 触发旧版 `shellClassCombatLoopsV4.ts:337-379` 赠送 `24%–30% maxHp` 吸收盾。
5. **具体专精数值与边界缺陷**
   - **`4A-R` `Q` 固定 `segmentIntervalFrames: 3`**（`twinAndBlood4A4B.ts:77-79`）：高攻速下 4 段锁死 11F（`4A-L` 仅 5F）；探针实测 150% IAS 下 `4A-R` 比 `4A-L` 低 46%（`925 vs 1704`）。
   - **`8A` 觉醒单怪重叠门控错误**：`frameStepperHelpers.ts:139` 判断 `w.build.level >= 30` 而非 `pools.awakeningUnlocked`（违反 30 硬点门控）。
   - **`7B-R` `T ◆10` 单次施放给 +3 动量**：`rangerHandlers7A7B.ts:149-174` `◆5` 给 +1、`◆10` 立即给 +1、`pending7BCaughtAxeBonus += 1` 下次攻击再给 +1。
   - **`1A-R` 感电放电 & `1B` 碎冰/热震漏乘 `globalIncByElement`**：`thunderArcana1A.ts:153`（同时漏 `spellAddedFlat[3]`）、`iceFireEvocation1B.ts:169-184`，后期相对主技能掉队。
   - **`6B` `Q` 0 球边界下溢**：`assassinHandlers6A6B.ts:253-255` 在 `heldOrbs === 0` 时可将 `secondaryResource` 置为 `-1`（应加 `heldOrbs > 0` 保护）。
   - **`5B` `U` 重复手按可原地累加格挡至 75%**：`paladinHandlers5A5B.ts:179` 直接基于当前 `shieldBlockChance` 累加，未读 `gearBlockChance` 基线。
   - **`8C` `Q` 误除以 `1.35` 而非实际 `1.45`**：`beastMastery8C.ts:132-133` 固定引入 `+7.4%` 膨胀。
   - **`6A-R` `T ◆5` 免费地雷漏乘副系被动**：`assassinHandlers6A6B.ts:146` 传了 `pools.pqCrossSynergyMult.P` 而非 `draft.routeMultiplier`。
   - **投射物命中管线漏透传动作修饰**：`frameCombatResolution.ts:302` 未传 `bonusElementPenetration` 与 `executeUnder35Mult`。
   - **实机战术 AI 细节偏差**（`shellMasteryTacticsV43.ts`）：`6A-R` 地雷引爆阈值上限写死 `3`（忽略 `constructCap > 6` 扩容）且先放 `Q` 后检查 `T` 穿甲；`5B-L` 刷新 `T` 误绑 180F 的 `consecrationReady` 而非 75F 的 `bastion5BArmorEndFrame`；`shellMasteryProjectionV4.ts` 保留 V2/V3 过时标签（`'minion'/'pack'/'field'`）、旧协同系数与 `maxRank: 12`（应为 15）。

---

## 二、副职业与双职业组合（56 有向对 + 8 本职精研）漏洞与缺失

### 2.1 P0 级（实机大面积失效 / 模板饥饿 / 极端数值畸变）

1. **实机战斗（`hostSession`）每帧抹除或绕过 8 类副系共鸣与传承属性**
   - **`1a_inh_mana_shield`（副修 1A 有限法盾）在实机被清零，却保留 10 法力底线惩罚**：`v4WorldHeroSyncV43.ts:93-96` 仅在主专精 `=== '1A'` 时保留技能法盾，所有 7 个跨职副修 `1A` 的组合同步即归零。
   - **最大生命%共鸣**（`4b_r_bulk`, `exp4_r_sustain`, `8b_r_body`, `exp8_r_feral`）、**吸血/击回共鸣**（`4a_r_sustain`, `4a_r_onhit`, `4b_r_regen`, `8b_r_regen` 等）：每帧被 `shellCommittedActionV4.ts:28-37` 用纯装备 `heroSt` 覆写。
   - **生命/法力回复共鸣**（11 项回蓝 + 17 项回血）：实机跳过内核回复（`frameStepperHelpers.ts:62-65`），而 `shellLiveCombatDriverV4.ts:339-342` 仅读装备快照 `heroSt`。
   - **护甲%共鸣（6 项）与物理减伤（`pressureMitigationBonus`）**：实机承伤（`shellLiveDefenseAndPotionsV4.ts:193-204, 291-310`）只读 `heroSt.totalDefense` / `v41PhysDr`，不读 `w.hero`。
   - **初始护盾共鸣（13 项）与 7 项仅初始化给盾传承**（`2a_inh_bone_ward`, `3b_inh_entropy_shield`, `5b_inh_bastion`, `8b_inh_stout_hide`, `4b_inh_last_stand`, `exp4_inh_bloodline`, `exp5_inh_vow`）：第 1 帧被 `c.hero.absorbShield = 0` 覆盖归零且无刷新机制。
   - **`transmutedProcChanceBonus`（触发率转译/共鸣）**：装备同步时 `loadoutConservationV41.ts:21` 直接替换 `world.triggers`，未叠加转译触发率加成。
2. **`Upkeep` 基石模板阶段饥饿：20 个双职变体 + 3 个本职精研专属效果永久失效**
   - Phase 6（`stepDirectedKeystoneUpkeepPulseV43`，`directedKeystoneRuntime.ts:100-124`）早于 Phase 7（`applyDirectedKeystoneOnActionV4`，`directedKeystoneRuntime.ts:242-254`）消费共享的 `nextUpkeepPulseFrame`，全部落入通用 `0.85` 核爆；Phase 7 的护盾加成与 `keystone_caster_5_sanctum_aegis`（`casterSecondaryEnhancementsV43.ts:327-338`）成为死代码。
   - **探针实测（`2B + 5A`, `r=5, k=15`, 500 帧）**：通用 Upkeep 触发 **20 次**，圣殿庇护触发 **0 次**，`heroShieldEnd = 0`。
3. **极端数值畸变：`c1/c2/c3 + 4A/4C` 契印碾压全部其他双职组合**
   - `directedKeystoneRuntime.ts:126-150` 对无亡灵的 `1A/1B/2B/3A/3B + 4A/4C` 每 25 帧对 `Q` 附加 `1.15 * kScale` 直伤 **+ `1.42 * kScale`（`k=15` 为 +95.25% MORE！）** 的独立乘区，仅加 2 帧前摇。
   - **探针实测（`1A-L`, 仅投 `k=15`）**：
     - 无副系：`3033 DPS`
     - `1A + 3A` / `1A + 本职精研`：`3312 DPS`（**+9.2%**）
     - **`1A + 4C`：`4500 DPS`（+48.4%，净收益达常规基石的 5.3 倍）**
4. **`DefenseReaction` 基石（`pair_1_5`, `pair_7_5`, `pair_4_5:5B`）实机饥饿且对法系属性错配**
   - 离线仿真（`frameAilmentAndDefenseV43.ts:325-327`）含 40% 受击代理触发骰，但实机（`shellLiveDefenseAndPotionsV4.ts:357-395`）缺失该代理骰且 72% 攻击由佣兵吸收；即使触发也强制打 `liveArmor + physInc` 物理反击（对 `c1` 元素使无效）。

### 2.2 P1 级（转译错配 / 传承双吃 / 数值失衡）

1. **转译输出目标错配（19 项被统一压扁为通用 `routeMultiplier`）**
   - `secondaryResonanceAndTransmute.ts:154-160` 将所有 `flat_*`、`*_quality`、`thorns_base` 求和后按 `min(0.45, flatSum / 250)` 加到主角通用 `routeMultiplier`：
     - `unit_ias_quality`（`2a_t_cmd_ias`, `8c_t_cmd_quality`, `exp2_t_cmd_toxin`）与 `pack_assist_quality`（`8b_t_cmd_pack_hit`, `exp8_t_cmd_wild`）**从不加成召唤物攻速/伤害**；
     - `thorns_base`（`5b_t_armor_thorns`）不加荆棘；`post_pay_shield_quality`（`3b_t_ene_shield`）不给护盾。
   - **不可达转译上限**：`5a_t_aura_magic`（`xMax=150`）读 `U*5`，但 `U` 硬点上限仅 `15`（最大 `75`，永久半血）；`7a_t_pierce_chain` 在 `P < 10` 时投 1–12 点全为 0；`4c_t_mass_wave` 对空手盾 `5B` 和变形 `8B` 传 `weaponMass = 0` 永久输出 0。
2. **10+ 项副系传承存在“专属机制 + 通用 on-hit 直伤”双吃**
   - `secondaryInheritanceRuntime.ts:122-137` 的 `isAlreadyHandled` 遗漏 `5a_inh_sanctum`, `6a_inh_blade_trap`, `6a_inh_ambush_mine`, `2b_inh_venom`, `5b_inh_thorns_active`, `4b_inh_combat_leech`, `2a_inh_bone_salvage`, `7a_inh_prey_mark`, `exp7_inh_mark`, `8b_inh_feral_chase`, `exp6_inh_evade` 及全部 7 个第二资源传承。导致 `6a_inh_blade_trap` 严格上位替代 `6a_inh_sentry`，`5a_inh_sanctum` 严格上位替代 `5a_inh_hammers`。
3. **跨职传承与模板边界缺陷**
   - **`7+8` 独狼（`keystone_single_wolf_78`）完全无等级成长**（`directedKeystoneRuntime.ts:72-73` 写死 `240 HP / 38 Atk`）。**探针实测 Lv.80**：独狼仅 `456 HP / 72 Atk`，而同期 1 只 `8C` 原生狼为 `1112 HP / 194 Atk`（仅 41% 血量 / 37% 攻击，且占 2 统御）。
   - **`1a_inh_enchant` / `1b_inh_enchant`** 仅加武器与法术点伤，`5B`(盾)/`6B`(靴)/`8B`(爪) 主载体 0 收益；且 `1b_inh_enchant` 系数约为 `1a_inh_enchant` 的 1.6–2 倍。
   - **`1b_inh_bipolar` / `2b_inh_toxin_extract` 减抗**：离线无过期帧（永久叠加），实机次帧即被 `shellCommittedActionV4.ts:24` 清空。
   - **`7b_inh_throw_skill`**（继承 `T`）不发射投射物（`actionTimingRouterV43.ts:234-252`），且编译预览 `segmentWeight: 0.5` vs 运行时 `0.55`；全部 7 项继承 `T` 在运行时跳过载体就绪校验（无盾放盾击/无靴放踢击打 0 伤）。
   - **共鸣乘区未接入副系传承**：`resonanceCorpseBlastMult` 未接入 `2b_inh_corpse_explosion`/`6A` 尸爆，`resonanceThornsMult` 未接入 `5b_inh_thorns_active`，`resonanceDetonateMult` 未接入 `2b_inh_toxin_extract`/`keystone_caster_6a_mine`。
   - **`Unit` 模板幽灵佣兵**：`secondaryInheritanceRuntime.ts:192-198` 注入写死 `320 HP / 30 Atk` 的 `merc#1`，与实机佣兵血量/生死脱钩；无佣兵时 `8A/8B + 2A` 未触发编译器 `MISSING_COMPANION_OR_MERCENARY` 告警。
   - **`ActualPaid` 忽略生命消耗（`4B`）与武学球（`6B`）**；`Transform`/`Cooldown` 硬编码 `groupIcdFrames: 25`（覆盖模板默认 50F），高频严格碾压 `Count`/`ActualPaid`。
   - **`applyCasterToPhysOnSpellEffectiveHitV43`** 对多条 `elem->phys` 二阶段词条用 `Math.max` 而非求和，且 `8A` 原生真物理龙卷风装任意转物词条即可免费触发所有法转物特效。

### 2.3 本职精研（`class_expertise`）相对跨职双修的结构性缺位

| 维度 | 跨职双修（18 副专精） | 本职精研（8 职业） | 缺口说明 |
| :--- | :--- | :--- | :--- |
| **转译通道** | 每系 2–3 条；17/18 含三阶段转伤 | **仅 1 条通道；0/8 三阶段转伤** | `t >= 10` 双转译解锁（`skillPools.ts:214`）**100% 废置**；`exp2`/`exp8` 强绑 `perm_command`，对 `2B/8A/8B` 错配。 |
| **传承技能** | 7 替换 `T` + 7 第二资源 + 附魔/召唤/阵地/光环 | **20/24 坍缩为相同通用 on-hit 核爆** | 仅 4 项有专属代码；另存在 3 个幽灵 ID（`exp4_inh_oath`, `exp5_inh_bastion`, `exp6_inh_shadow`）。 |
| **契印基石** | ~8 类专属有向机制 | **0/18 专属行为** | 全部落回通用兜底，且 `exp_3_3A`/`exp_5_5A`/`exp_8_8A` 遇 `Upkeep` 饥饿、`exp_4_4B` 需 6 次 `Q`。 |
| **差异化共鸣** | 54 项 | 24 项 | 静态设计齐平（但同样受实机同步覆盖影响）。 |
| **主附魔槽** | — | — | `compiler/enchantmentSlots.ts` 全项目无运行时调用方（未实装）。 |

---

## 三、各职业受装备加成复核（全载体体检矩阵）

### 3.1 逐职业 / 载体装备加成状态

| 职业 / 载体 | 主链路状态 | 正常项 | 异常 / 漏吃项 |
| :--- | :---: | :--- | :--- |
| **法系** (`1A, 1B, 2B, 3A, 3B, 5A, 8A`) | 🟢 正常（局部缺漏） | 武器物伤严格不串入 `S`；法术点伤、元素%、FCR、双暴、穿透、破免、+技能、蓝盾、热量/冰缓全贯通 | ① `3B` `T` 实机 0 直伤；② `1A-R` 放电 / `1B` 热震碎冰漏吃 `globalIncByElement`；③ `8A-R` 火山口引爆漏吃 `fieldAndConstructInc`；④ `5A` 祝锤排除在 `fieldAndConstructInc` 外；⑤ 自燃对敌光环写死 `18/step`，不吃等级/火伤%/异常强度。 |
| **召唤** (`2A, 8C`) | 🟢 正常 | `commandPerm`、召唤上限、召伤/召速/召血、穿透、破免、+技能、佣兵 `allyAura` 全贯通；主角武器不误串 | ① `V41LiveSession.world` 因丢共鸣导致 `summonIasPct` 与共鸣取 `max` 丢小项；② 统御类副系转译未流向召唤物。 |
| **近战 / 双持 / 双手** (`4A, 4B, 4C`) | 🟡 主击正常，派生/攻速异常 | 主手 `W` 局部 ED/点伤/暴击/IAS、力量增伤、吸血/击回主链路正常 | ① `4C-L` `Q` 无视全部 IAS；② `4C` 余震（`sunderingColossus4C.ts:139`）漏吃 `localEd` 和 `localFlat[0]`；③ `4B` 流血 & `4A` 招架反击漏吃 `localFlat[0]`；④ `4A` 未双持时仍盲切副手（`twinAndBlood4A4B.ts:69-70`），单手+盾或双手每两刀打裸手/0 伤；⑤ `V41LiveSession.world` 双算 `localEd`（见 3.2）。 |
| **盾击 / 荆棘** (`5B`) | 🟡 主击正常，反击漏吃 | 盾牌载体 `B`、局部 ED/格挡/点伤/攻速、`onBlockHealFlat` 正常 | ① 格挡反击（`frameAilmentAndDefenseV43.ts:227`）漏吃盾牌 `localEd` 与 `shieldFlat[0]`；② `5B-R` 主动荆棘漏吃 `shieldFlat[0]`；③ `resolvePassiveThornsDamageV4` 为死代码。 |
| **机关 / 踢击双爪** (`6A, 6B`) | 🟡 载体正常，属性/副手缺漏 | `K` 战靴载体、部署速度、机关上限、`fieldAndConstructInc` 正常 | ① **`6A` 全技能缺 `spell/melee/ranged/martial` 标签**，力/敏/精属性增伤恒为 **0%**；② **`6B` 副手爪局部属性战斗中完全不用**（面板算了双爪攻速，但 `assassinHandlers6A6B.ts:296` 从不切副手）。 |
| **远程 / 投掷** (`7A, 7B`) | 🟢 战斗正常，评估/告警缺漏 | 双持判定、敏捷增伤、箭袋全局词条、投射物速度、穿透/连锁/分裂/回旋正常 | ① `equipmentEvaluationV41.ts:163` 仅对 `4A` 评估副手，**装备评分忽略 `7A` 双手弩与 `7B` 双投掷副手 DPS**；② `overflowCapWarningsV43.ts:96` 漏检 `7B` 双投掷攻速溢出。 |
| **野性变形** (`8B`) | 🟡 爪体隔离正常，攻速/标签缺漏 | 爪体 `C` 严格隔离武器局部词条，吃 `clawBodyScale` 曲线、`clawBodyFlat`、全局 IAS/双暴/元素%/力量 | ① `8B-L` 狼 `Q` 无视全部 IAS；② `8B` `T`（扑击）缺 `"melee"` 标签，吃不到力量增伤。 |

### 3.2 跨职业装备系统级漏洞

1. **`applyCompiledLoadoutWithConservationV41` 双算 `localEd` / `localFlat[0]` 并丢暴击与共鸣**
   - `loadoutConservationV41.ts:77-92` 将已算过 `(1 + localEd) + localFlat[0]` 的 `effectivePhys` 写入 `weaponMainPhys`/`weaponOffPhys`/`equippedShieldPhys`/`equippedBootPhys`，同时写入 `localEd`/`localFlat`，导致 `actionBases.ts:88-134` 二次叠乘（80% ED 武器伤害虚高 1.8 倍）。该函数还漏写双暴、`dualWieldWeapons`，且未重跑 `applyResonancePassivesToWorldHeroV44`。
   - （注：实机 `v4WorldHeroSyncV43.ts:47-61` 传原始 `basePhys`，无此双算，但 `V41LiveSession.world` 受影响。）
2. **装备穿戴资格漏洞**
   - **法杖 + 箭袋合法穿戴（已实测复现）**：`wearFixedPointV41.ts:171-199` 英雄端缺失 `QUIVER_REQUIRES_BOW_OR_XBOW`（佣兵端第 246 行有检查）。探针实测 `c1_elementalist` 穿 `v41_base_16_wand_norm + v41_base_12_quiver_norm` 返回 `hardErrors: []`。
   - **物理 `W` 穿法杖/长杖零报错**：`loadoutCapsAndCarriersV43.ts:261` 将所有主手标为 `slotKind: 'weapon'`，`equipmentEligibility.ts:186-199` 未校验 `actionBaseKind === 'W'`，且漏检 `two_handed`（`4C` 可单手+盾）与 `dual_wield`（`4A` 可无副手）。
3. **无效 / 半失效词条与口径偏差**
   - **`base.baseFrames`**：仅佣兵读取，英雄全按技能固定 `sk.baseFrames`（匕首与重锤同技能同基础帧）。
   - **`moveSpeedPct`**：未进战斗内核，仅缩短营地自动出征 0–4 帧（≤0.16s）。
   - **`globalFhrPct`**：实机敌人攻击（`shellLiveDefenseAndPotionsV4.ts`）从不施加硬控/眩晕，实机 FHR 收益为 0。
   - **难度抗性惩罚（-40/-100/-120）未写入 `SimBattleWorldV4.hero.effectiveResistances`**（`loadoutAggregatorV41.ts:285`）：离线承伤与**全模式自燃掉血**均无视难度抗性惩罚。
   - **副职 `+classSkills` 面板与内核口径不一致**：`v41BridgeCombatProjectionV4.ts:60-78` 面板把 `floor(副职业+技能 * 0.65)` 计入 `v41_inheritance_soft`，但 `skillPools.ts:169` 仅读取 `inheritanceSpecificSoft`；另 `v41BridgeCombatProjectionV4.ts` 将 V4.1 词条叠加在旧 `statsAndPierce.ts` V2 底值上，轻微虚高面板与实机 `life_leech_pct`。
   - **实机佣兵攻击永远按 `'phys'` 结算**（`shellLiveCombatDriverV4.ts:384`），法系武器佣兵不按元素结算。

---

## 四、实测探针数据留档

| 实测项 | 探针结果 | 对应结论 |
| :--- | :--- | :--- |
| IAS 收益（0% → 150% IAS, Lv.80, 500F） | `4A-L`: `932→1704 (1.83x)`；`4A-R`: `610→925 (1.52x)`；`4C-L`: `865→1088 (1.26x)`；`8B-L`: `2910→3955 (1.36x)`；`8B-R`: `3828→7347 (1.92x)`；`7A-L`: `577→1012` vs `7A-R`: `715→1243` | 验证 `4C-L`/`8B-L` 无视 IAS、`4A-R` 锁段间隔、`7A-L` 弱于 `7A-R` |
| 基石增益对照（`1A-L`, `k=15`, 500F） | 无副系 `3033`；`1A+3A` `3312 (+9.2%)`；`1A+精研` `3312 (+9.2%)`；**`1A+4C` `4500 (+48.4%)`** | 验证 `c1/c2/c3 + 4A/4C` 净增益为常规基石 **5.3 倍** |
| `Upkeep` 饥饿（`2B + 5A`, `r=5, k=15`, 500F） | 通用 Upkeep 触发 **20 次**；`sanctumAegis` 触发 **0 次**；`heroShieldEnd = 0` | 验证 Phase 6 100% 饥饿 Phase 7 |
| 穿戴校验（`c1` 法杖 + 箭袋） | `validateLoadoutHardConstraintsV41(...)` 返回 `[]`（0 报错） | 验证英雄端缺失 `QUIVER_REQUIRES_BOW_OR_XBOW` |
| Lv.80 独狼 vs 原生狼 | `7+8` 独狼 `456 HP / 72 Atk`；`8C` 原生狼 `1112 HP / 194 Atk` | 验证 `7+8` 独狼无等级成长（后期仅剩约 4 成面板） |

---

## 五、分级修复与调整路线图

### 第一批（P0：立即修复，消除实机失真与核心漏洞）
1. **统一实机与内核状态同步**：将副系共鸣/传承的 `maxLife`、回血/回蓝、吸血/击回、护甲%/物免、`1a_inh_mana_shield`、`transmutedProcChanceBonus` 纳入实机同步，停止 `shellCommittedActionV4` 用纯装备快照覆盖 `w.hero`；修复 `loadoutConservationV41.ts` 改传原始 `basePhys`/`baseKickPhys` 并补齐双暴、双持与共鸣重算。
2. **修复明确战斗 Bug**：
   - 取消 `3b_gravity_well` 的 `"support"` 抑伤判定；
   - 修复 `projectiles.ts:309` 为 `mult = p.damageMultiplier * 0.25`，并为 `7A-L` `Q` 接回 `aim` 层数收益；
   - 让 `4C-L` `Q`、`8B-L` `Q`、`4A-R` `Q` 按 IAS 正确缩放动作帧与段间隔；
   - 拆除实机 `lowerResistTicks`(-32%) / `huntersMarkTicks`(-24%) 旧减抗泄漏；
   - 解决 `Upkeep` Phase 6/7 抢占饥饿，下调 `c1/c2/c3 + 4A/4C` 的 `1.42 * kScale` 畸变乘区；
   - 补齐英雄端 `QUIVER_REQUIRES_BOW_OR_XBOW`、`actionBaseKind === 'W'` 校验与回城切专精/分支时的旧召唤物遣散。

### 第二批（P1：机制补齐与装备派生统一）
3. **补齐漏吃装备与派生链路**：补全 `4C` 余震/`4B` 流血/`4A` 反击/`5B` 格挡反击的 `localEd` 与 `localFlat[0]`；修复 `4A` 非双持盲切副手与 `6B` 副手爪利用；为 `6A` 补属性标签、`8B` `T` 补 `"melee"`；修正 `6A-R`/`8A-R` 引爆二次叠乘；为 `1A-R`/`1B` 触发补 `globalIncByElement`；让自燃敌伤与难度抗性惩罚挂钩；给 `7+8` 独狼补齐等级成长。
4. **理顺副系转译与传承**：将 `unit_ias_quality`/`pack_assist_quality`/`thorns_base`/`post_pay_shield_quality` 路由至真实目标而非揉入通用 `routeMultiplier`；修正 `isAlreadyHandled` 消除 10+ 传承双吃并清理 3 个幽灵 ID；为实机 `DefenseReaction` 补齐代理触发与法系元素反击；让装备评分与溢出告警覆盖 `7A`/`7B` 双持副手。

### 第三批（P2：本职精研补强与全流派再平衡）
5. **补强本职精研（`class_expertise`）**：为 8 个本职精研补齐第 2 条转译通道（激活 `t >= 10` 双转译）、分化 20 个同质化通用 on-hit 传承，并赋予 8 个本职契印差异化特色。
6. **重跑双平衡矩阵（1080 + 648）校准**：重点拉升 `5A`/`6A` 垫底曲线，拉开 `5A`/`6A`/`4B`/`8A` 左右分支手感与定位差异；明确是否正式启用武器 `base.baseFrames`、实机硬控（激活 FHR）以及 `enchantmentSlots.ts` 主附魔。
