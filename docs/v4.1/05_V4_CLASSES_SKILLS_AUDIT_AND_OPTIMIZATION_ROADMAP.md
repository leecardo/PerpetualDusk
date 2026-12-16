# 05｜V4 职业、专精与技能体系现状审查与优化路线图

> **审查基线**：分支 `v4.1.0.6-mod`（基线提交 `94108c2`，`tsc --noEmit` 通过）  
> **优化北极星**：打造一款**兼容多端（桌面 / 移动 / Web）的暗黑 like 挂机游戏**——操作简单、挂机省心，同时具备极高的构筑可玩性与深度；新玩家无需背诵公式即可顺畅通关**普通 → 噩梦后期**，老玩家则能通过**配装、Build 与自动战术自定义**玩出鲜明的个性化流派；坚持**渐进披露**，不把所有系统一股脑塞给玩家，真正实现**「易于上手、难于精通」**。

---

## 一、总体诊断结论

V4 重构已经搭建出非常扎实的**静态设计骨架与注册表**（8 职业、18 主专精、36 条 L/R 分支、18 副专精、8 本职精研、56 对有向双职矩阵全部登记完备，且核心数据层保持 Zero-DOM 洁净）。

但从“玩家实际玩到的体验”和“底层内核真实结算”两个维度审查，当前存在**两层核心断层**：

1. **实战挂机层（`hostSession`）与 V4 战斗内核（`core-sim/v4`）严重脑裂**：
   - 浏览器/客户端实际运行的挂机战斗并未使用 V4 战斗内核的输出，而是运行了一套独立的极简旧式循环（`shellLiveCombatDriverV4.ts` + `shellClassCombatLoopsV4.ts`），并**每帧覆写丢弃** `stepFrameV4` 的结算结果。
   - 结果：玩家投入的主技能点不直接增加实战伤害、大部分专精在实战中退化为同质循环、副专精/契印/精研几乎纯属文案展示、自动战术高级规则绝大部分不生效。
2. **V4 无头仿真内核（`core-sim/v4`）自身存在多处高危结构性 Bug 与大面积空壳实现**：
   - 多条核心机制在运行期被引擎调度顺序破坏（`_spend` 提前清零毁掉 4 条专精、`handled_instant` 导致 25 次/秒施法、投射物写死 `52` 伤害、暴击吞掉命中触发、2B 尸爆不消耗尸体）；
   - 大量技能槽与副系条目属于静默空操作（14/18 专精的 `U` 槽零收益、圣骑士光环纯扣 20% 蓝上限无增益、35/53 副职传承与 24/24 本职精研传承未接线、~100+ 双职契印退化为固定扣除 `28 * kScale` 真实生命）。
3. **渐进披露曲线倒挂**：
   - 当前在 **Lv.1–10（普通第一幕）** 一次性倾倒 L/R 分支、19 选 1 副职/精研、副系 4 栏与大量暗黑 2 终局黑话，而 **Lv.33–99（后 66 级）** 几乎没有新的构筑机制层解锁。

### 四层完整度总览表

| 系统模块 | 静态注册表 | V4 无头内核（`core-sim/v4`） | 实战挂机（`hostSession`） | UI / 音画 / 多端 |
| --- | --- | --- | --- | --- |
| **8 职业 / 18 主专精** | 18/18 完备 | 18/18 注册；约 8 条机制鲜明，**4 条被 Bug 破坏**，**6 条偏数值壳** | **仅 3B/4C/5B/6B 有路线分化**；1A/1B、2A/2B、4A/4B、7A/7B、8A/8B/8C 循环完全一致 | `4C`/`8C` 在智能配点、图标、战术阈值、`v4LiveSession` 多处掉回 `A` |
| **10 点 L/R 分支（36 条）** | 36/36 完备 | 多数具备机制差异，部分缺口（1B 无纯冰、8B 熊缺护甲/余震） | 仅 5 项固定标量叠加（帧差/伤倍/多目标/减伤/吸血），无机制分化 | 演化名已接通，除 8B 狼熊外舞台/纸娃娃区分有限 |
| **P / Q / T / U 四槽技能** | 72/72 完备 | **14/18 专精 `U` 槽零收益**；大量 `T` 槽从未施放；瞬发/召唤/场地不读等级 | **主技能点对实战伤害零直接加成**（只用来凑 10 点开分支） | 混用旧 6 格数组 `priSkills[0..5]` 与 `charBuildV2.priRanks` |
| **职业共享机制** | 设计已定 | 圣骑 12 光环 / 刺客暗影技艺 / 游侠猎手之道 / 德鲁伊城镇契约 **0 实装** | 未实装 | 无对应配置入口 |
| **18 副专精（r/t/inh/k）** | 18/18 完备 | 传承仅接通 **18/53**；转译 **13/42 丢弃**；共鸣坍缩为 3 类通用公式 | 18 条副专精数值完全一致（+3%/级全伤 +1.2% more），无传承/转译/显化触发 | 仍显示 V3 `0/24` 上限；**无法选择共鸣方向与转译通道** |
| **56 有向双职契印** | 56/56（126 变体） | 仅 ~5 种特判 + `7+8` 独狼；其余 ~100+ 变体退化为固定扣 `28*kScale` 血；**9 个防御反制契印永不触发** | **100% 仅文案展示** | 仅卡片/圣典展示标题，无实战触发反馈 |
| **8 本职精研** | 8/8 完备 | 传承 **0/24** 接通；18 个精研契印全部退化为固定扣 `28*kScale` 血 | `statsAndPierce` **错读异职副专精** | 卡片实时数值行错显异职副专精数值 |
| **自动战术（Gambit）** | 设计完整 | 丢弃 `basic_fallback`、不读法盾蓝线、目标模式仅实装 2/4 | 仅技能启停与三姿态循环生效；**血药/蓝药/救随从/回城/优先级/阈值/增减伤全失效** | UI 暴露大量旋钮但调节无效 |
| **音画与多端交互** | 15 条 V4 Cue | — | 升级调用不存在的 `SoundFx.levelUpFanfare()` 浏览器端必抛错 | V4 音频 Cue 为死代码；3 处精灵键名拼错；大量移动端不可见的 `title` 悬停 |

---

## 二、结构性 Bug 全量清单

> 严重度分级：**P0（阻断/核心机制失效）** / **P1（明显失真/体验断层）** / **P2（边界漏洞/校验缺陷）**

### 2.1 实战挂机层（`hostSession`）与 UI 桥接 Bug

| 编号 | 级别 | 位置 | 问题根因与实际影响 |
| --- | --- | --- | --- |
| **H-01** | **P0** | `src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts:148-161, 268-269, 429-444` | **实时战斗架空并覆写 V4 内核**：`stepLiveCombatTickV4` 先运行 `sess.stepLiveFrame(true)`，随后用 10 行旧公式 `computeHeroSkillHitDamage` 重算攻防，最后把 `c.hero.hp` 与 `c.enemies[i].hp` 强行覆写回 `w.hero.life` / `w.enemies[i].life`。导致实战完全忽略主技能点（`priSkills`/`priRanks`）、6 元素与抗性、破免、转伤、召唤物、暴伤、压碎与副职机制；全职业共享 `v41WeaponPhys` 与 `enemy_light_res_pierce`；且蓝不够时仍免费施法（`if (mana >= manaCost) mana -= manaCost`）。 |
| **H-02** | **P0** | `src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts:195` vs `src/render-stage/audio/soundFx.ts:283` | **浏览器升级即崩溃**：升级时调用 `SoundFx.levelUpFanfare()`，但 `RealSoundFx` 中真实方法名为 `levelUpChime()`（Node 端因 `ports.ts:76` 有 noop 占位未暴露）。浏览器实玩每次升级都会抛 `TypeError`，直接中断当波掉落结算、自动推图与存档。 |
| **H-03** | **P0** | `src/core-sim/v4/hostSession/v4LiveSession.ts:73-151`, `src/ui-shell/controllers/codexAndBuildController.ts:3817-3880`, `src/ui-shell/controllers/v4UiBridgeController.ts:60-167` | **三套构建状态脑裂 & 伪造 V4 构筑**：`ChronicleRuntime`、`V4LiveRuntimeSession`、`V41LiveSession` 三者不同步。`buildSpecFromShellSlot` 将路线 `C` 强降为 `A`、强写 `dual_class`、对 Lv.3+ 硬编码 `{P:12,Q:10,T:4,U:4}` 与 `branchChoice:'L'` 及假蓝装；UI 加点/切分支从未调用 `v4Session.syncFromShellSlot`；`V4BuildTelemetryPanel` 展示的是假构筑，且其“城镇构筑重置”按钮不改动真实角色；`renderV4BuildTelemetryDom()` 未接入 `renderAll()` 或切页事件，默认空白/陈旧。 |
| **H-04** | **P0** | `src/core-sim/v4/hostSession/shellClassCombatLoopsV4.ts:19-37, 201-300`, `shellLiveCombatDriverV4.ts:323-340`, `shellRuntimeFacadeV4.ts:118-124` | **护盾永不承伤导致 `[8] U` 锁死 & 状态污染**：`c.hero.absorbShield` 由战士/死灵/德鲁伊/6B `[8] U` 赋予，但敌方攻击逻辑从不扣护盾、`decayClassBuffTimersV4` 也不衰减，导致首轮施放后永久 `> 35`，战士/死灵/德鲁伊终极技永久锁死不再触发。`poisonDotTicks`、`bleedDotTicks`、`huntersMarkTicks`、`lowerResistTicks`、`stormShieldTicks`、`timeDilationTicks`、`arrowRainTicks` 全部只写不读。`ChronicleRuntime` 上的 `arcaneHeat`/`martialCharges`/`orbitingHammers`/`activeSentries` 等为单例字段，切角色时不重置造成串号。 |
| **H-05** | **P0** | `shellLiveCombatDriverV4.ts:342` vs `src/core-sim/formulas/statsAndPierce.ts:40-72, 153-181`; `shellClassCombatLoopsV4.ts:46-58`; `shellLiveActionsV4.ts:94-109`; `shellMasteryProjectionV4.ts:508-515` | **自动战术 Gambit 与快捷技能大面积失效**：默认血药规则为 `kind: 'self_heal'`，但战斗驱动查找 `kind === 'potion_hp'`，玩家改血线/开关完全无效；`enforceGambitSkillFiltersV4` 仅看技能 `enabled`，完全无视优先级排序、敌数/炉温/怒气/聚气球阈值、`self_mana`/`merc_heal`/`merc_leash`/`evacuate`/`anti_affix_ward` 以及三姿态的 `dmgDealtMult`/`dmgTakenMult`；`[F]` 战术机动无冷却且每次点击直接回 8% 血并推进 1 tick（可连点无限回血/加速）；`[9]` 第 5 槽 oskill 全是空 stub。 |
| **H-06** | **P0** | `src/core-sim/formulas/statsAndPierce.ts:1345-1361, 1481`, `buildSynergyEngine.ts:167-168, 622-661, 1358-1459, 1569`, `shellDagAndSlotsV4.ts:242`, `codexAndBuildController.ts:587-588, 693-785`, `hudAndViewsController.ts:928-933`, `stageBridge.ts:1036-1091` | **`4C`/`8C` 与 `class_expertise` 全链路断层**：`statsAndPierce` 计算 `class_expertise` 时未分支，错读 `sl.secondaryMastery`；技能树卡片在精研模式下仍调用异职的 `formatSecondaryPassiveLiveLine` 和 `calcSecondaryCrossSkillProfile`；智能配点、开局武器生成、战术图标、副专精显化仅认 `A/B` 导致 `4C`/`8C` 掉回 `A`；`allocateSkill` 仍沿用旧上限（`priSkills` 20/15、`secSkills` 12/总 24），与 V4 的 `65/35`（单栏 15）冲突；`v41BuildSyncHelperV4.ts:99-159` 强行把 4 格旧 `secSkills` 揉成 `{r,t,inh,k}` 并写死共鸣 `[0]` 与转译通道 `[0]`。 |
| **H-07** | **P1** | `shellLiveCombatDriverV4.ts:172-174, 180-181`, `v41BuildSyncHelperV4.ts:169`, `v41SingleSourceBridgeV4.ts:135-221`, `shellLiveActionsV4.ts:56-88, 151-165`, `shellStage7And8FacadeV4.ts:220, 246-273` | **进度、属性覆写与存读档缺陷**：① 普通首领解锁写 `sl.unlockedWaypointActs`（未初始化）而实际用 `unlockedActsByDiff`，导致 `normalMilestonesCleared` 永远卡在 `0`；② `overlayV41StatsOntoHeroAggregatedV4` 暴力覆写属性，抹掉 156/136/120 属性里程碑、佣兵光环、战斗 Buff、破免与地狱折磨词缀，且 `totalDefense` 与 `total_defense` 键名不统一、未做抗性上下限钳位；③ `projectContainerV41` WeakMap 缓存数组引用被 `extractBagToStash` 原地篡改，且带 `modifiers: []` 的代理对象反写污染 `itemsLedger`；④ 副手武器切换在下一波被 `projectV41LoadoutToHostGameV4` 还原；⑤ 离线 2 小时结算与蒙特卡洛不给 `sl.xp`，佣兵复活不扣金币，Live DPS 在营地不清零且分母带 `+0.48s` 偏移。 |
| **H-08** | **P1** | `src/render-stage/v4ActionVisualAndAudioMap.ts:54, 74, 82, 90, 112-180`, `src/ui-shell/components/CharacterMasteryView.tsx:191, 235, 291-310`, `BattleExpeditionView.tsx:55, 116, 121`, `ceremonyAndStageUiController.ts:1649, 1941-1973` | **音画与多端 UI 缺陷**：`RealSoundFx.playV4ActionCue` 全库零调用；`v4ActionVisualAndAudioMap` 仅画 `3px` 纯色圆点不画精灵，且 `sum_grizzly_bear` / `vfx_poison_nova` / `vfx_fire_meteor` 与图集键名（`sum_grizzly` / `vfx_poison_corpse_blast` / `vfx_meteor_fireball`）不匹配；`Alt+4` 错跳工坊地图而非自动战术；`md:h-68` 非默认 Tailwind 类；`syncDockActiveTab` 覆写 `className` 删掉移动端触摸高度 `min-h-[38px]`；大量机制说明写在触屏不可见的 `title="..."` 属性中。 |

---

### 2.2 V4 无头战斗内核（`core-sim/v4`）结构性 Bug

| 编号 | 级别 | 位置 | 问题根因与实际影响 |
| --- | --- | --- | --- |
| **K-01** | **P0** | `src/core-sim/v4/runtime/frameStepper.ts:154-156, 353-354` vs `370-372` | **`_spend` 提前清零 & `_gen` 双倍攒能**：`commitHeroChosenSlotAction` 在调用 `handler.customizeActionCreate` **之前**将带 `*_spend` 标签的 `secondaryResource` 清零，直接摧毁 **3B（耗热=0、熵盾=0）**、**6B（聚气球恒为 1、保留率恒为 0）**、**7A（瞄准=0）**、**7B（势=0）** 四条专精。同时 `executeSingleHitAgainstEnemy` 对 `*_gen` 自动 `+1`，与 handler 叠加造成 **6B 每击 +2 球**、**3A/3B 多 +1 热**。 |
| **K-02** | **P0** | `src/core-sim/v4/runtime/frameStepper.ts:373-375`; `beastMastery8C.ts:117`; `assassinHandlers6A6B.ts:65, 87`; `paladinHandlers5A5B.ts:89`; `naturalCataclysm8A.ts:116`; `undeadCommand2A.ts:103, 131` | **0 冷却技能返回 `'handled_instant'` = 每帧施放（25 次/秒）**：返回 `'handled_instant'` 跳过创建 `activeAction`（0 帧前摇/后摇）。导致 **8C Q** 25 次/秒（Lv.1 ~3400 DPS、400 蓝/秒瞬间空蓝）、**6A R** 4 帧布 3 雷齐爆（250 蓝/秒）、**5A P / 8A P&Q / 2A Q** 在 1–5 帧内瞬间铺满全图。 |
| **K-03** | **P0** | `src/core-sim/v4/runtime/frameStepper.ts:282-298` | **投射物命中写死 `52` 伤害且绕过管线**：影响 **1A Q、7A P/Q、7B P/Q**。命中伤害硬编码 `52 * ph.damageMultiplier * ...`，无视武器 `W`/法术 `S` 基伤、角色等级、技能等级、暴击与抗性/破免；且向 `onEffectiveSegmentHit` 传入伪造法术对象 `{ skillId:'proj_q', baseKind:'S', nativeElement:'light' }`（即使游侠射的是物理箭），且**不推入 `triggerQueue`**（投射物永不触发 on-hit/on-crit）。 |
| **K-04** | **P0** | `src/core-sim/v4/runtime/frameStepper.ts:398-403`; `c2_necromancer/plagueRemains2B.ts:44-46` | **2B R 尸爆永不消耗尸体**：走 `decideTacticsOverride` 分支时 `commitHeroChosenSlotAction` 固定传 `targetCorpseUid = null`，导致 2B Branch R 检定有尸后施放 Q，但从未锁尸也从未消费尸体——**1 具尸体在过期前可无限尸爆**。 |
| **K-05** | **P0** | `src/core-sim/v4/runtime/frameStepper.ts:163` vs `runtime/triggerEngine.ts:101` | **暴击吞掉 `on_effective_hit` 触发**：暴击时只发 `hook: 'on_crit'` 而不发 `'on_effective_hit'`，`triggerEngine` 严格判断 `trig.hook !== ev.hook`，导致**暴击率越高，所有命中触发器（含 1A/1B 副职法术触发）反而触发越少**；此外触发器伤害 `tgt.life -= damageScalar`（`frameStepper.ts:314`）绕过抗性且不递归入队（`maxDepth: 2` 死代码）。 |
| **K-06** | **P0** | `paladinHandlers5A5B.ts:21-32, 68, 129`; `secondaryInheritanceRuntime.ts:76-81`; 全 18 个 handler | **圣骑光环纯负面 & 14/18 专精 `U` 槽零收益 & 召唤/机关/场地不成长**：① `activeAuraId` 全库无人读取，5A/5B/副 5A 开光环只扣 20%/15% 蓝上限却给 0 增益；② 14/18 专精从未施放 `U` 也从未读取 `effectiveSlotLevels.U`，另 4 条（1A/3A/5A/5B）也无视 `U` 等级；③ 2A 亡灵、8C 兽群、6A 哨卫/地雷、8A 灾变场数值为写死常量，不随等级/技能点/属性成长（普通前期超模，噩梦断崖）。 |
| **K-07** | **P0** | `frameStepper.ts:171-213, 256-258`; `keystoneTemplates.ts:131-137`; `directedKeystoneRuntime.ts:206-217` | **无 AoE、无防御检定、9 个防御反制契印死亡**：① 直接动作（非投射物/非持久场）只打 1 个目标，所有 `'aoe'` 技能（1B/2B/3B/4A/5A/6A Q 等）实为单体；② 敌方攻击不检定闪避/格挡/武器招架（4A 招架、5B 格挡、6B 闪避失效）；③ `directedKeystoneRuntime` 从未传入 `defenseEvent`，导致 8 个双职变体 + `exp_5_5B` 的 `DefenseReaction` 契印触发率恒为 **0%**；`Upkeep` 契印硬编码 `secondaryZoneActive: true` 跳过副区校验。 |
| **K-08** | **P1** | `frameStepper.ts:117-143, 360, 405-417`; `tacticsEngine.ts:67-123`; `secondaryRuntimeBridge.ts:30-69`; `attributesAndCommand.ts:65` | **属性/攻速/三阶转伤/战术断链 & 法师开荒卡蓝**：① `resolveDirectHit12StepsV4` 未传入四维属性、`inc/more`、`localEd`、三阶转伤 `stage3ConversionEdges`；动作帧写死 `sk.baseFrames` 无视 IAS/FCR 断点；② `tacticsEngine` 返回的 `'basic_fallback'` 被 `frameStepper:415` 静默丢弃；`earliestCd` 对已冷却技能算 `Math.max(1, 0-frame) = 1` 破坏唤醒计算；未传 `manaTacticalFloor`；`dense_cluster`/`marked_prey` 未实装；③ 9 条法系/混合专精 P 蓝耗 `7.7–14.3/s`，远超 Lv.1 基础回蓝 `4.85/s`，开荒频繁罚站。 |
| **K-09** | **P2** | `contracts/schemaValidator.ts:274-331`; `compiler/buildCompiler.ts:189-222, 258-266`; `progression/slotReplacement.ts:82`; `skillPools.ts:44-47`; `secondaryInheritanceRuntime.ts:60-70, 146` | **编译器与规则校验漏洞**：① `schemaValidator` 允许负数属性点与小数技能点，未拦截 Lv.<10 的副系分配；② `buildCompiler` 仅检验 P 槽武器底材（6B 缺靴 `K` 基础仍判 `runnable`）、漏检三阶转伤溢出、`permRecord` 缺 8 项永久转译属性导致预览为 0、未做主副手互斥属性不动点检查；③ `slotReplacement` 丢弃软点且未接入 `frameStepper`；④ `computeLimitedPQCrossSynergyIncV4` 从未被调用；⑤ `2a_inh_undead` 绕过共享召唤上限；⑥ `secondaryInheritanceRuntime:146` 缓存单具尸体导致双尸体同帧仍错误竞争第 1 具。 |

---

## 三、8 职业 / 18 主专精完整度逐条档案

> 参照设计基线：`docs/v4/04_CLASSES_AND_MASTERIES.md` 与 `docs/v4/05_SKILL_PROGRESSION.md`

### 1. 元素法师（`c1_elementalist`）
- **1A 雷霆秘术**（`thunderArcana1A.ts`）：感电叠层/R 消费放电 + 单体折射骨架已建，但 `T`（导雷）无实现、`U`（法盾）写死 45% 不读等级；L 分支无提速或跳数优势（`L70` 永真式）；Q 投射物受 **K-03** 影响写死 `52` 伤害；R 放电绕过雷抗。
- **1B 冰火塑能**（`iceFireEvocation1B.ts`）：L 冰火交替回 25% 蓝 + 热冲击有效；但 `T`/`U` 均空置，**R 极化完全缺失纯冰碎裂路径**（硬编码纯火），且 30 点觉醒仅写在 L 分支内，R 分支无觉醒；Q 为单体。

### 2. 死灵法师（`c2_necromancer`）
- **2A 亡灵统御**（`undeadCommand2A.ts`）：零骨零兵 P 重启、Q 补员/满员转号令、L 军团 vs R 独尊魔像（超容转质量）、T 主动献祭替换均已建模；但召唤物血攻为固定常量（不随等级/技能点/统御成长）、骨法未设元素默认物伤、**缺白骨/铁壁/血肉三魔像分化**、Q 0 帧瞬召（**K-02**）、默认 `T` 修复从不施放、`U` 空置。
- **2B 瘟疫遗骸**（`plagueRemains2B.ts`）：L 纯毒+有损毒爆 vs R 造尸+定基尸爆（不吃怪最大生命）方向准确；但受 **K-04** 影响 R 尸爆永不消耗尸体；毒伤/尸爆不读技能等级、缺毒素传播、Q 非 AoE、`U` 空置。

### 3. 星界术士（`c3_astromancer`）
- **3A 星轨运转**（`astralHandlers3A3B.ts`）：0–100 热量、U 轨道星体、T 校温不刷首跳、L 稳相 `[35..75]` vs R 过载 2.35x + 35F 真实停机完成度较高；缺陷在于 R 路线从不放 `T` 导致 **30 点觉醒在 R 不可达**、星体不读 `U` 等级、稳相仅减 2 帧前摇未减总帧、P 双倍+1 热（**K-01**）、缺近/远轨模式。
- **3B 引力坍缩**（`astralHandlers3A3B.ts`）：设计清晰，但因 **K-01**（`heat_spend` 提前清零）运行期实耗热量恒为 0，L 分段/R 满热与熵盾全部失灵；`U` 空置（盾错写在 Q 里）、`T` 无牵引控制、缺持续黑洞/延迟星陨形态、觉醒错判 `enemies[0]`。

### 4. 血誓战士（`c4_bloodsworn`）
- **4A 双刃狂舞**（`twinAndBlood4A4B.ts`）：主副手 W 隔离交替与 L 直击 / R 4 段触发旋风骨架在；但旋风 Q 全程只挥单手且非 AoE/非引导、`T` 武器招架值无处读取（**K-07**）、`U` 战吼空置。
- **4B 沸血狂战**（`twinAndBlood4A4B.ts`）：真实非致死付血（`cannotPayToDeath`）、P 回血挂流血、Q 有损流血撕裂与 R 低血护盾成立；但 `T`/`U` 空置、技能定义漏填 `lifeCost` 导致战术安全线失效、残血（≤10 HP）时 Q 仍可白嫖满额流血撕裂。
- **4C 破军巨武**（`sunderingColossus4C.ts`）：L 顺劈 vs R 三阶独立蓄势计时（`computeHeavyChargeTimingV4`）+ 单次余震已落地；但 `sunderedArmor` 只写不读、`activeHandIasPct` 写死 0、余震写死固定值绕过物抗且不读武器/Q 等级、`U` 空置、`T` 无位移/战吼替换。

### 5. 圣辉骑士（`c5_paladin`）
- **职业共享机制缺失**：`docs/v4/04` 规划的 **12 项城镇可选光环**与独立脉冲伤害光环全未实装。
- **5A 神圣祝锤**（`paladinHandlers5A5B.ts`）：离散祝锤（不受 FCR 缩周期）、T 迁移保计时、L 3 锤疾召 vs R 5 锤巡礼已建；但**全库唯一完全未写 30 点觉醒代码**、`U` 光环纯锁 20% 蓝零收益（**K-06**）、P 0 帧铺锤（**K-02**）、锤伤不读 P 等级、召回 Q 非 AoE。
- **5B 圣盾裁决**（`paladinHandlers5A5B.ts`）：严格隔离盾基 `B` + 战中护甲有界转伤 + R 主动荆棘出口已建；但 L 分支无 `T` 且**无 30 点觉醒**、`U` 纯锁 20% 蓝零收益、敌人攻击不检定格挡导致被动反伤与格挡积裁决全部空转。

### 6. 暮影刺客（`c6_assassin`）
- **职业共享机制缺失**：3 选 1 **暗影技艺（疾影 / 影遁 / 杀意）**与闪避体系未实装。
- **6A 机关诡术**（`assassinHandlers6A6B.ts`）：L 哨卫原位维护 + T 装填 vs R 地雷同步齐爆骨架在；但 P/Q 返回 `handled_instant` 导致 4 帧齐爆瞬间空蓝（**K-02**）、L 分支 Q 无超载逻辑、哨卫/地雷伤害不随等级/技能点成长、`remainingCharges` 不扣减、`constructCap` 未校验、`U` 空置、缺冰毒阱与飞刃。
- **6B 凤凰武学**（`assassinHandlers6A6B.ts`）：`W` 爪攒球 → `K` 靴踢释放 + 逐球保留（≤85% 且至少实耗 1 球）设计优秀，但被 **K-01** 彻底破坏（`heldOrbs` 恒为 1、保留率恒为 0、P 双倍产球）；`T`/`U` 空置；缺三象配比（`2+2+2`）与轻靴连踢/铁靴重踢分化。

### 7. 逐风游侠（`c7_ranger`）
- **职业共享机制缺失**：3 选 1 **猎手之道（神射 / 游击 / 追猎）**未实装。
- **7A 穿云箭术**（`rangerHandlers7A7B.ts`）：L 5 箭散羽（带猎印多发集中）vs R 贯星狙杀 + T 猎印骨架在；但受 **K-03**（投射物写死 52 伤）和 **K-01**（`aim_spend` 清零）双重摧毁；`U` 空置；`awakeningId` 含拼写空格 `'7a_awk_ gale_deadeye'`；缺弓/重弩/双弩分化、箭雨与元素箭。
- **7B 裂变投掷**（`rangerHandlers7A7B.ts`）：L 连锁分裂 vs R 禁连回旋斧骨架在；但受 **K-03** 和 **K-01** 双重摧毁；接斧计数 `caughtReturningAxes` 无人读取；`T`/`U` 空置；缺投枪/飞刀/飞斧三武器分化。

### 8. 荒野德鲁伊（`c8_druid`）
- **职业共享机制缺失**：8A/8B **城镇自然契约（独行 / 单伙伴）**未实装。
- **8A 自然灾变**（`naturalCataclysm8A.ts`）：L 多风场（3）vs R 单火山高质量（1，2.25x）+ 提前有损引爆 + T 风眼迁移保计时骨架完整；但 P/Q 0 帧铺场（**K-02**）、场地伤害常量不成长、`U` 空置、T 迁移错发 `object_terminated` 事件、引爆绕火抗且仅单体。
- **8B 野性变形**（`feralShapeshift8B.ts`）：常驻兽形隔离 `C` 基、0 蓝 P 积野性、L 4 段可中断狂袭已落地；但 R 撼地巨熊过于单薄（仅 Q 乘 1.85x，缺破甲/震地余震/护甲转伤）、L 狼缺狂犬病/追猎细节、L67 `allowMidSequenceRetarget: pools.awakeningUnlocked` 反而把 30 点前的狼 Q 倒退成杀怪中断、`U` 兽心 15 点零收益。
- **8C 野兽统御**（`beastMastery8C.ts`）：L 同种群猎 vs R 多物种共生（狼/熊/鸦/藤）+ 倒地占位复活骨架已建；但 Q 0 冷却瞬发 = 25 次/秒（**K-02**）、1 级 0 点直接送满 3 狼、四物种血攻写死常量不成长、`U` 空置、`markedPrey` 无效、缺双熊路径。

---

## 四、副专精 / 双职矩阵 / 本职精研深度审计

### 4.1 副专精传承与本职精研传承接线现状
- **副专精传承（共 53 项）**：仅 **18 项**在 `secondaryInheritanceRuntime.ts` 生效，**35 项（66%）为静默空操作**——包括：
  - 血誓 `4A/4B/4C` 全部 9 项、游侠 `7A/7B` 全部 6 项、刺客 `6B` 全部 3 项；
  - 元素附魔（`1a_inh_enchant`, `1b_inh_enchant`, `1b_inh_bipolar`）、骨材回收/瘟毒/萃取（`2a_inh_bone_salvage`, `2b_inh_venom`, `2b_inh_toxin_extract`）、星律/热循/引力/倾泻（`3a_inh_cadence`, `3a_inh_thermal_loop`, `3b_inh_gravity`, `3b_inh_heat_dump`）、圣域/主动荆棘（`5a_inh_sanctum`, `5b_inh_thorns_active`）、伏设/飞刃（`6a_inh_ambush_mine`, `6a_inh_blade_trap`）、追猎/野性（`8b_inh_feral_chase`, `8b_inh_ferocity`）；
  - 全部 4 项 `replacesSlot: 'T'` 替换传承（`5b_inh_shield_art`, `6b_inh_boot_art`, `7a_inh_skirmish_step`, `7b_inh_throw_skill`）。
- **本职精研传承（共 24 项）**：**0 / 24 接通**。

### 4.2 转译（`t`）与共鸣（`r`）失真现状
- **13 / 42 条转译通道零效果**：
  - 6 条在 `secondaryResonanceAndTransmute.ts:106-111` 被过滤丢弃：`unit_life_survive`（2A/8C）、`pressure_mitigation`（4B）、`charge_retain_rate`（6B）、`limited_chain_bonus`（7A）、`field_period_speed`（8A）；
  - 3 条算完无人读取：`transmutedProcChanceBonus`（1A/6A）、`transmutedCooldownRecovery`（3A）；
  - 4 条三阶元素转伤从未传给伤害管线：`1a_t_phys_to_light`、`1b_t_phys_to_cold`、`1b_t_phys_to_fire`、`2b_t_phys_to_poison`。
- **转译输入伪造**：`secondaryResonanceAndTransmute.ts:38-39` 将 `perm_fcr`/`perm_ias`/`perm_deploy_speed`/`perm_pierce_count`/`perm_aura_invest`/`perm_weapon_mass`/`perm_regen_invest` 硬编码为固定常量；且 `secondaryRuntimeBridge.ts:30, 63` 错把战斗实时 `liveArmor` 当作永久 `armorPerm` 传入（违背 `X_perm` 原则）。
- **其余 29 条转译**被混加进同一个 `transmutedFlatDamageScalar`，再被 `secondaryRuntimeBridge.ts:66` 统一折算为英雄通用技能倍率（甚至反伤/召唤物攻速转译也错加成到英雄法术伤害上）。
- **78 项共鸣选项**坍缩为 3 个 Tag 判定（防御/单位/通用增伤），绝大多数攻击/异常/节奏共鸣数值完全一致。

### 4.3 56 对双职契印 & 300 卡验证器盲区
- `directedKeystoneRuntime.ts` 仅对 5 种方向组合 + `7+8` 独狼做了特判，其余 **~100+ 双职变体及全部 18 个精研契印**全部走 `target.life -= Math.round(28 * kScale)` 固定扣血（在 Lv.90 地狱数万血怪物面前完全无存在感），且全部 126 个变体使用相同模板参数（`countThreshold: 3, groupIcdFrames: 25, paidPoolThreshold: 24, upkeepPeriodFrames: 25`）。
- **验证器盲区**：`validation/cardMatrixValidator.ts:94-160` 仅测每个副专精首个非替换传承，且 ROI 达标只靠通用共鸣增伤通过，**从未断言所选传承或契印实际执行**，掩盖了上述所有空转陷阱。

---

## 五、渐进披露与「易于上手、难于精通」体验诊断

| 体验维度 | 当前问题 | 对目标的伤害 |
| --- | --- | --- |
| **解锁节奏倒挂** | **Lv.10（普通第一幕）一次性倾倒** L/R 分支 + 19 选 1 副职/精研 + 副系 4 栏（且 Lv.10 副系总预算仅 4 点，点进 `k` 直接因不满 6 点归零成为新手陷阱）；而 **Lv.33–99 后 66 级零新机制解锁**。 | 新手刚上手就被海量概念淹没，老手在噩梦后期到地狱缺少“渐入佳境”的新构建维度。 |
| **新手页面过载** | Lv.1 打开角色页即见“力量 156 / 敏捷 136 / 体力 260 / 精力 120”“CTA 与橡木乘算”“6 点一阶 / 18 点显化 / 24 点上限”“空 `[9]` 第 5 槽（列满终局符语名）”、6 系穿抗表与 8 列三阶转伤表。 | 破坏普通–噩梦期的低门槛体验，且 V3 文案与 V4 规则互相打架。 |
| **决策信息放错位置** | `+1 边际收益` 与 `构筑就绪/缺口诊断` 藏在 Tab 3（战斗详情）最底部的折叠面板，而非放在玩家正在加点的 Tab 2（专精技能）；同一视图存在两套互相矛盾的洗点入口。 | 玩家加点时不知道点哪个好，看完数据还得切页回去操作。 |
| **深度定制名不副实** | 自动战术看似提供完整 IF/THEN 优先级与阈值编辑，实则几乎全无效；副专精 UI 无法选共鸣方向与转译通道。 | 进阶玩家无法通过战术与构筑微调做出个性化套路。 |
| **多端触屏体验不足** | 断点、蓝耗、推荐理由、传承说明依赖 PC 悬停 `title="..."`，手机/平板完全看不到；顶部下拉菜单缺点击外部关闭与窄屏防溢出保护。 | 违背多端兼容目标。 |

---

## 六、分阶段优化路线图（Phase 1 → Phase 4）

建议按**「先修地基与单一真相源 → 再做实技能与战术手感 → 重塑渐进披露节奏 → 最后做厚副职/双职真深度」**的顺序推进，避免在分裂架构上继续堆补丁。

### Phase 1：止血修复与「单一战斗真相源」收口（最高优先级）

**目标**：消灭浏览器崩溃、资源清零、瞬发 25 次/秒等 P0 结构性 Bug；彻底终结实战层与 V4 内核的脑裂。

1. **P0 紧急止血（独立可先合入）**：
   - 修复 `shellLiveCombatDriverV4.ts:195`：`SoundFx.levelUpFanfare()` → `SoundFx.levelUpChime()`（并在 `ports.ts` 统一方法签名）。
   - 修复 `frameStepper.ts` 五大调度 Bug：
     - 把 `*_spend` 清零挪到 `handler.customizeActionCreate` **之后**（或交由 handler 统一扣除），修复 **3B / 6B / 7A / 7B**；
     - 移除 `*_gen` 与 handler 的重复 `+1` 叠加，统一归口；
     - 禁止 0 冷却 `P/Q` 用 `'handled_instant'` 跳过动作帧——瞬时效果改为正常进入 `activeAction` 走 `windup + recovery`（或至少绑定合法行动帧窗口），修复 **8C / 6A / 5A / 8A / 2A**；
     - `decideAndCommitPhase7Hero` 的 `override` 路径支持返回 `targetCorpseUid` 并走 `lockTable` 消费尸体，修复 **2B R 无限尸爆**；
     - 暴击命中时**同时**评估 `'on_crit'` 与 `'on_effective_hit'` 触发器，修复暴击吞命中触发。
   - 修复 `shellLiveCombatDriverV4.ts` 近期直伤/保命阻断：统一 `self_heal` 血药规则键名、`[F]` 战术机动补真实冷却与 Buff、护盾参与承伤并衰减（解除 `[8] U` 锁死）、切角色重置 `ChronicleRuntime` 单例资源、修复 `unlockedWaypointActs` 导致普通里程碑卡 0 的问题。
2. **架构收口（消除三套状态脑裂）**：
   - **单一 Build 状态源**：废弃 `v4LiveSession.ts` 中硬编码假点数/假装备的 `buildSpecFromShellSlot`，全站统一由 `V41LiveSession` 持有唯一真实的 `CharacterBuildSpecV4`（完整支持 `4C`/`8C`、`class_expertise`、真实 `65/35` 点池、真实 V4.1 装备）。
   - **单一战斗内核收口**：将 `stepFrameV4` 补齐为实时挂机唯一战斗结算器（`shellLiveCombatDriverV4` 退化为纯粹的“波次生成 + 难度/折磨词缀注入 + 经验掉落结算 + StageBridge 表现驱动”）：
     - 为 `stepFrameV4` 接入真实 `V41LoadoutSnapshot`（四维属性、局部/全局增伤、暴击/暴伤、IAS/FCR 断点帧率、三阶元素转伤、吸血/击回、格挡/招架/闪避/四抗）；
     - 投射物命中接入 `resolveDirectHit12StepsV4` 并推入 `triggerQueue`（消灭写死 `52` 伤害）；
     - 为 `'aoe'` 标签接入多目标上限结算（含单目标首领保底）；
     - 承接 `tacticsEngine` 的 `'basic_fallback'` 并校准法系基础 P 蓝耗与回蓝，杜绝开荒罚站。
3. **Phase 1 验收门禁**：
   - 浏览器升级无报错且正常发掉落/存盘；
   - 自动化验证：3B 实耗热 > 0、6B 6 球释放消耗 ≥1 且保留率正常、7A/7B 投射物随武器/技能等级线性成长、2B 尸爆严格消耗尸体、8C/6A/5A/8A 不出现 25 次/秒、暴击不降低 `on_effective_hit` 触发率、加主技能点可实测提升实战 DPS。

---

### Phase 2：补齐 18 主专精核心闭环与真实自动战术 AI

**目标**：让 8 职业 18 条专精的每一个技能槽（P/Q/T/U）、30 点觉醒和自动战术都**真实可用、各有手感、普通–噩梦后期平滑成长**。

1. **消灭空投技能点与数值断崖**：
   - 为全部 14 条被动/维持型 `U` 槽补齐读取 `effectiveSlotLevels.U` 的被动乘区或机制增益（如 8B 兽心加血甲/攻速、4A 战吼加攻速/压碎、2A/8C 强化单位生存与统御效率、1B 强化双极/极化系数），且控制强度上限避免全流派无脑必满。
   - 召唤物（2A 亡灵、8C 兽群）、机关（6A 哨卫/地雷）、持久场（3A 星体、5A 祝锤、8A 火山/龙卷）全部接入 `角色等级 + 对应槽位技能等级 + 永久属性/统御` 缩放曲线，彻底解决普通超模、噩梦刮痧的问题。
   - 补齐缺失的专精闭环：
     - **1B R** 补纯冰碎裂路径与 R 觉醒；
     - **3A R** 允许觉醒在过载窗口生效；
     - **4A** 旋风交替双持且招架接入真实敌攻检定；**4B** 补 `lifeCost` 与安全线保护；**4C** 让 `sunderedArmor` 提供真实破甲、余震吃武器基伤；
     - **5A/5B** 实装核心光环效果（优先落地 6 个高辨识度光环：专注/狂热/冥思/庇护/荆棘/神圣火焰，让 `activeAuraId` 真正提供对应增益），补 **5A 30 点觉醒** 与 **5B L 觉醒 + 格挡反制**；
     - **6A** 补 L 分支 Q 哨卫超载与 `remainingCharges` 消耗；
     - **8B R（巨熊）** 补震地余震、破甲与护甲有界转伤；修正狼 Q 觉醒前的中途换目标退化；**8C** 1 级起步单狼随投入扩编（不直接 0 点送 3 狼）。
2. **让自动战术（Gambit）真正成为“简单上手 + 深度定制”的杠杆**：
   - **默认层（零门槛）**：三大姿态（`⚡速刷 / ⚖均衡 / 🛡稳健`）在统一内核中真实生效（对应清晰的循环阈值、护盾续杯提前量、药水线与姿态攻防修正），确保新玩家全程只切三姿态即可顺畅挂机普通–噩梦后期。
   - **进阶层（真定制）**：将 `Game.gambits` 的**优先级排序**、**血药/蓝药/随从药水/相位救随从/专家濒危回城**以及**职业专属阈值（敌数≥、炉温≥、怒气≥、聚气球≥）**全部接入 `tacticsEngine` 决策上下文，做到“改一项、战斗日志与节奏立变”。
   - 明确 **[9] 第 5 槽 oskill** 去留：遵循 V4 设计边界（不设第五主动常驻槽），建议在未实装前先从界面移除空占位按钮，待终局机制暗金需要时再按需显露。
3. **Phase 2 验收门禁**：
   - 全 18 主专精的 P/Q/T/U 任一槽位从 Lv.1 升至 Lv.10，均能在同场景仿真中产生可观测的 DPS、生存或节奏正向变化（零“死槽”）；
   - 全 18 主专精的 L vs R 分支在 900 帧仿真中呈现可测量的机制/节奏差异；
   - Gambit 规则开关、优先级调序、血蓝药线与技能阈值修改均有端到端回归测试覆盖。

---

### Phase 3：重塑「易于上手、难于精通」的渐进披露与多端 UI

**目标**：把复杂度按玩家成长阶段自然摊开；普通前期清爽易懂，噩梦–地狱逐步展开构筑深度；桌面与触屏体验一致。

1. **重构四阶段渐进解锁节奏**（调整 `V4_POINT_BUDGET` 解锁曲线与 `ProgressiveUiRuntime`）：

| 阶段 | 建议等级 / 进度 | 面向玩家开放的系统 | 默认隐藏 / 延后暴露 |
| --- | --- | --- | --- |
| **启程开荒期（零门槛）** | **Lv.1–9**（普通 A1–A2） | 主职业 P/Q/T/U 逐个解锁（2/4/6 点）+ 战场三姿态一键胶囊 + 大白话属性推荐（按当前职业动态提示，去掉“156/136/CTA”黑话） | 隐藏副专精页签、隐藏高阶转伤账本、隐藏高级 Gambit 抽屉、隐藏 6 系穿抗矩阵 |
| **流派初成期（首次分叉）** | **Lv.10–24**（普通 A2–A4） | **Lv.10 解锁 10 点 L/R 风格分支**（二选一立改手感与视觉）；**Lv.18（或通关 A2）解锁副系身份选择**（先在「本职精研 / 异职副修」中二选一，初期展示精简的“共鸣 + 传承技”） | `k` 有向契印与双通道转译（`t`）未达门槛前收纳为简明进度条，禁止新手把点误投进未激活的 `k` |
| **构筑成型期（个性化）** | **Lv.25–55**（普通终章 → 噩梦） | **30 点主专精觉醒** + **有向契印（k）** + **属性/元素转译（t）** + 自动战术高级规则抽屉 + 技能卡片内嵌 `+1 边际收益` 预览 | 双通道转译拆分（`t≥10`）、终局破免与专家调优折叠收纳 |
| **终局精通期（硬核深度）** | **Lv.55–99**（噩梦后期 → 地狱/折磨） | 双通道转译、破免契石、机制暗金/三件套/符语深度配装、6 套战术方案与构筑分享码、完整 3 阶段转伤与触发损耗遥测账本 | 全部解锁，按需展开 |

2. **UI 架构净化与多端触屏修复**：
   - 彻底清理 `CharacterMasteryView` 中的 V3 遗留（`0/24` 上限、6/18/24 显化文案），改为真实 V4 `65 / 35` 预算，开放副专精**共鸣方向（3 选 1）**与**转译通道选择**（达到 `t≥10` 可分配双通道）。
   - 合并两套洗点入口（保留单一城镇安全洗点弹窗，带清晰返还预览），去除战斗页重复 DPS 显示；把 `+1 边际收益` 与 `构筑缺口提示` 直接嵌入「专精技能」页签。
   - 修复全部 `4C`/`8C` 与 `class_expertise` 的 UI 图标、智能配点、实时数值行、快捷键（`Alt+4` 指向角色→自动战术）及移动端触屏高度。
   - 将关键 `title="..."` 悬停说明改为**点击可展开的轻浮层/行内说明**，确保手机/平板玩家无障碍阅读；修复 `v4ActionVisualAndAudioMap.ts` 的 3 个错误精灵键名，接入真实精灵绘制与 `RealSoundFx.playV4ActionCue` 音效。

---

### Phase 4：副专精、双职矩阵与本职精研的「真深度」收敛

**目标**：宁缺毋滥，消灭“目录很大、内容很空”的伪深度，让双职兼修与本职精研真正各有不可替代的玩法价值。

1. **按机制原语补齐副专精与本职精研传承**：
   - 将 53 项副专精传承 + 24 项本职精研传承归并为 ~12 个可复用的引擎机制原语（如：元素附魔/独立触发、有限召唤/骨盾、热量/熵盾循环、连战/付血/蓄势改造、光环/主动荆棘、机关/有限聚气、猎印/弹道改造、依附灾变/兽群协同），先保证**18 副专精每条至少 2–3 项可选传承 + 8 本职精研传承 100% 真实运行**，并把 `slotReplacement`（T 槽替换）正式接入 `frameStepper`。
   - 为全部 42 条转译通道补齐真实 `X_perm` 永久输入（消除硬编码常量与 `liveArmor` 泄漏），把 4 条三阶元素转伤与 9 条被丢弃的专属转译（单位生存、保留率、额外连锁、场地周期、触发率、冷却恢复）接入对应结算点。
2. **重做 56 对双职契印与 18 个精研契印的结算质量**：
   - 彻底淘汰 `target.life -= Math.round(28 * kScale)` 的固定扣血兜底：所有契印伤害/护盾/增益统一改为**按当前技能基伤、实付资源或单位攻击的百分比系数结算，并走标准 12 步伤害与抗性管线**。
   - 接通敌方攻击防御事件（格挡/招架/闪避/破盾），复活全部 9 个 `DefenseReaction` 契印；修正 `Upkeep` 契印的副区校验与 `ActualPaid` 溢出累计 Bug。
   - 按 8 个职业的共享特色，在后续迭代中分批补齐最具辨识度的职业面板（优先顺序：**圣骑核心光环 → 德鲁伊城镇自然契约 → 刺客暗影技艺 / 游侠猎手之道**）。
3. **升级验证门禁（防止“伪通过”回退）**：
   - 升级 `cardMatrixValidator.ts` 与 `test_p4b_full_300_card_matrix.mjs`：不再只测第 1 个传承，改为遍历全部传承选项并**硬断言所选传承事件与契印事件均实际触发 > 0 次**，同时新增 `test_v4_live_browser_parity` 门禁，验证浏览器端与核心仿真引擎使用同一战斗真相源。

---

## 七、建议的近期施工顺序（v4.1.0.6-mod 迭代切片）

为降低重构风险并保持每次提交都可独立验证，建议拆为 **4 个可交付 PR/切片**：

1. **切片 1（P0 紧急止血包）**：修 `levelUpChime` 升级崩溃 + 内核 5 大 P0 Bug（`_spend`/`_gen`/`handled_instant`/2B 扣尸/暴击触发）+ 血药键名/`[F]` 冷却/护盾承伤/普通里程碑计数。
2. **切片 2（单一战斗真相源收口）**：把 `V41LiveSession` + `stepFrameV4` 收口为唯一实战战斗引擎，接入属性/技能等级/6 元素/AoE/投射物 12 步管线/防御检定，并废弃 `v4LiveSession` 假数据。
3. **切片 3（专精技能闭环 + 真实 Gambit + 渐进 UI）**：补齐 18 条主专精 `U` 槽与成长曲线、实装三姿态与高级 Gambit 决策、上线四阶段渐进披露与多端触屏/音画修复、统一 `4C`/`8C` 与 `class_expertise`。
4. **切片 4（副专精/双职矩阵/本职精研真深度）**：接通剩余传承与转译通道、升级 56 对双职与 18 个精研契印结算管线、补强 300 卡验证器硬断言。
