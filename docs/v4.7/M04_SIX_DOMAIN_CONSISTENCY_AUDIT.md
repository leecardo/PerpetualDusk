# 《永暮》V4.7 M04 六大域内容与机制一致性审计及 D04 驻场跨职核查报告

> **里程碑**：`V4.7 M04`（对应 `docs/v4.7/ROADMAP.md` §2 `TXT-01/02/03`、§3.3、§3.4 与 `docs/v4.7/v47_dot_and_persistent_refactor_spec.md` §4.4、§4.5、`T04/T05/T07/T08`）
> **回归门禁**：`scripts/v47/test_v47_04_m04_audit_txt_and_d04_persistent.mjs`（确定性内核/目录/报价门禁）+ `scripts/v47/verify_v47_m04_browser_txt_and_codex.mjs`（`1280×800` / `360×800` / `390×844` 真实 Chromium 可见 `innerText` 正反例门禁）

## 1. 六大域内容与实际机制一致性审计总表（§3.4）

按路线图 §3.4 统一列头逐项对照运行时或提交结果，拒绝显示与测试共用同一句模板自证：

| 稳定规则 ID | 入口与状态 | 玩家看到的内容（修复后可见文本） | 权威判定函数 / 目录 | 实测值与正反例 | 类型与优先级 | 修复与回归用例 |
| --- | --- | --- | --- | --- | --- | --- |
| `DOM1-REG-21` | 角色专精卡、圣典「职业与流派」、升级预览加点横幅 | 21 项专精共 84 个原生槽位全部使用单一注册表技能名（如 `2C`：`厄咒编织 / 宿命崩解 / 灾厄转嫁 / 深渊巫域`；`5C`：`圣律导引 / 圣歌齐奏 / 净世誓言 / 三重圣环`；`6C`：`影毒裂刃 / 幽影绝杀 / 影散震爆 / 暮影分身`；`4B`：`渴血猛攻 / 舍身裂斩 / 血誓终结 / 血誓契约`），`skillRoles` 仅写槽位用途 | `V4_STATIC_REGISTRY_BUNDLE`、`resolveCanonicalMasterySlotNameV47`、`skillGuide.ts`、`skillPointBreakdownV43.ts` | `21` 主专精、`405` 构筑验证卡（`384` 有向跨职 + `21` 本职精研）全绿；`13` 个旧称/第二套名称在导读与加点建议中实测出现 `0` 次 | `TXT-02 / TXT-03` · P0 | 已修 `skillGuide.ts`、`skillPointBreakdownV43.ts`；见 `test_v47_04` & `verify_v47_m04` |
| `DOM1-ALIAS-SEARCH` | 圣典全局检索 `#inpInGameCodexSearch` 与「装备与材料图鉴」检索 | 输入旧称或别名（`厄运爆发`、`三重圣歌`、`幻影突袭`、`单职宗师深化`、`双职兼修`、`W11`、`符语`）均可命中规范条目；新手引导统一写「在角色页」而非「在英雄页」 | `resolveSearchAliasTermsV47`、`renderV41MainCodexChapter`、`playerCatalog` | 6 组历史旧称在三视口真实浏览器检索均命中规范条目；`playerCatalog({ keyword: '符语' })` 精确返回 `42` 条符文之语 | `TXT-02 / TXT-03` · P0 | 已修 `terminologyAndRulesV47.ts`、`v41MainCodexController.ts`、`playerCatalog.ts`、`codexAndBuildController.ts` |
| `DOM1-DOT-COPY` | `2B-L`、`2B-R`、`4B`、`5C`、`6C` 卡面、升级预览与圣典公式 | `2B-L` 统一为「非消耗催化已有瘟毒层且不缩短持续时间」（消除「引爆余毒 / 有损毒爆」）；`2B-R` 写「不依赖前置毒层」；`4B` 写清命中帧流血预判与付血后安全线；`5C` 写清 `18%` 为留给施法的**可用法力下限**（绝非最低锁蓝）；本职精研注明固定单通道 | `c2_necromancer/index.ts`、`v44MasteryCardsUi.ts`、`skillPointBreakdownV43.ts`、`masteryNumbers.ts`、`v43CodexCombatAndMasteryWiki.ts` | `5C` 四张折叠技能卡去空白字符数保持 `658`（较 M01 `1,138` 下降 `-42.2%`，位于 `-30%..-50%` 区间）；`2B-L` 预览实测输出 `催化瘟毒×...（不消耗毒层）` | `TXT-02 / D01 / D02` · P0 | 已修上述 5 文件；`verify_v47_m03` 与 `verify_v47_m04` 双门禁通过 |
| `DOM2-WARD-72` | 战斗自动反制护盾与异常净化判定 | 启用且冷却就绪时，仅在当前生命比例**严格低于**阈值（默认 `< 72%`）且存在敌方诅咒、**同类至少 3 层**持续伤害或危险光环/首领时触发 | `stepEnemyStatusFrameV42` (`tryTriggerAntiAffixWardV42`) | `72%` 生命 + 3 层同类毒：`wardActivated = false`；`71%` 生命 + 异类 `2 毒 + 1 流血`：`false`；`71%` 生命 + 3 层同类毒：`true`；受击规避顺序保持 `闪避 → 格挡 → 招架` | 防御与战败 · P0 | 机制与说明一致；已固化至 `test_v47_04` Domain 2 边界断言 |
| `DOM3-THREAT-1S` | 征战路点威胁徽标、详情预警条、战斗 HUD 熔火余烬与战败复盘 | 路点预警与战斗 HUD 面向玩家显示 `1秒熔火余烬` / `熔火余烬 1.0 秒`，展开详情保留 `延迟 1 秒（25 帧）引爆熔火余烬`；底层计时属性保留精确 `25` 帧 | `evaluateWaypointThreatWarningV46`、`projectLiveCombatThreatHudV46`、`v46ThreatAndAltarUi.ts`、`drawMoltenEmberWarningRingsV46` | 底层 `delayFrames === 25`、`data-v46-ember-frames="25"`、舞台预警环 `25 → 10 → 0` 帧清波等待；噩梦起四类异常叠层、持续伤害减免上限 `65%`、跨波先净 1 层再半衰、冰免不免霜噬均复核一致 | 威胁提示 · P0 | 已拆分 `threatAndDefeatTelemetryV46.ts`、`v46ThreatAndAltarUi.ts` 与 `test_v46_06` / `verify_v47_m04` |
| `DOM4-LOOT-187` | 行囊「拾取过滤与自动整理规则」弹窗、圣杯殿堂、装备评价 | 过滤弹窗按实际保护函数逐条列出分解与保护边界（白材保护 `≥2` 孔合法符文之语底材；蓝装保护技能、`★T0` 与 `≥4` 孔；黄装保护 `≥2 条 T1` 或 `≥1 条 T1 且 ≥3 条 T2+`、技能与 `★T0`；均保护已锁定或含镶嵌物装备），消除旧「V4.1 全部 36 条」与旧黄装阈值 | `isValuableRunewordBaseV41`、`isSalvageProtectedV41`、`ALL_36_RUNEWORDS_V41` (`42` 条)、`computeGrailProgressSummaryV41` (`187` 件) | 圣杯 `187 = 103 暗金 + 21 套(63 件) + 21 特绿`；符文之语 `42` 条（含法器/兵刃双宿主）、底材 `99` 种、词缀 `109` 族、刻面 `21` 颗、圣物 `28` 件；`1` 孔白材 `false`、`2` 孔合法底材 `true`、`4` 孔蓝装 `true`；净疫宿主 `125F` (`5 秒`) 触发冷却一致 | `TXT-01` · P0 | 已修 `SystemModalsAndBanners.tsx`；见 `test_v47_04` & `verify_v47_m04` |
| `DOM5-ALTAR-W11` | 祭坛 11 项工艺、咒印直铸工作台、报价框、行囊通货说明与战败直达按钮 | 标题、按钮、通货说明与错误提示全面移除裸工艺号（`W01..W11`）与裸错误码（`INSUFFICIENT_WALLET`）；直铸按 `diagnoseDirectForgeWalletDeficitV47` 精确指出实际缺项（缺金币报金币，缺凝粹报凝粹及出处），且缺料时仍保留合格阶位概率展示 | `quoteW11DirectForgeV46`、`evaluateStaticAltarQuoteV44`、`diagnoseDirectForgeWalletDeficitV47`、`v46ThreatAndAltarUi.ts`、`v44AltarWorkbenchUi.ts` | 锁定未腐化蓝装 `ilvl 58`（仅 T3 合格）在仅缺金币（现持 `20` / 需 `180`、`渊瘴凝粹 = 4`）时：可见概率保持 `T3 100.00%`，可见提示精确输出 `咒印直铸·防御池材料不足：还差 160 金币`，不误报缺凝粹，可见 `innerText` 裸编号/错误码为 `0` | 祭坛与报价 · P0 | 已修 `workshopDirectForgeW11V46.ts`、`altarStaticQuoteV44.ts` 及 5 个祭坛/行囊/战败 UI 控制器 |
| `DOM6-OFFLINE-15` | 征战路点离线准入、材料掉落来源与离线结算 | 合格幕尾首领路点在线及取得离线资格后均可产出专项材料；远征尾王、高危精英与恐怖地带额外掉落仅在线，三魔神秘境按通关奖励；解锁路点不等同离线资格 | `recordCommittedWaypointWaveV42`、`getOfflineQualificationV42`、`affixesThreatAndTriMasteryV46.ts`、`offlineWaveSettlementV42.ts` | 连续 `2×5 = 10` 波状态为 `verifying`（未解锁离线）；完成 `3×5 = 15` 波升为 `unlocked` 且 `effectiveSamples` 仅取最近完整 `5` 波；构筑指纹变化后降为 `reverify_build_changed`，复验 `1×5 = 5` 波恢复 `unlocked` | 材料与离线 · P0 | 机制核验一致；已固化至 `test_v47_04` Domain 6 回归用例 |

## 2. D04 驻场脉冲有损折算、祝锤续期与 2C-R / 8C 跨职核查结论

### 2.1 `detonatePersistentObjectLossyV4` 排程只读折算与 `1A/3B → 6A` 互斥爆破（`T05`）
- **根因修复**：`src/core-sim/v4/runtime/persistentObjects.ts` 原实现以 `Math.floor((endFrame - frame) / periodFrames)` 估算剩余脉冲，忽略了 `nextTickFrame`、`fastPeriodPulsesRemaining` 与 `remainingCharges`。现已在改写 `terminationReason` 与 `endFrame` **之前**调用只读排程估值 `estimateRemainingScheduledPulsesV47(obj, frame)`。
- **反例实测**：
  - `frame = 35, nextTickFrame = 45, endFrame = 90, periodFrames = 15, remainingCharges = 1, basePulseScalar = 100, lossyEfficiency = 0.85`：修复前 `255`，修复后精确为 **`85`**；目标不在半径内（`hasTargetInRadius = false`）时折算伤害为 **`0`**。
  - 快速脉冲窗口（`frame = 10, nextTickFrame = 18, endFrame = 44, periodFrames = 12, fastPeriodPulsesRemaining = 2, fastPeriodFrames = 10`）：按真实排程 `18, 28, 38 < 44` 精确计为 **`3` 次脉冲（`300`）**。
- **`1A → 6A` 与 `3B → 6A` 共鸣地雷互斥结算**：`casterSecondaryEnhancementsV43.ts` 在 `Q` 触发旧雷（`90F`、周期 `15F`、`3` 次充能）替换爆破时，改为调用 `terminatePersistentObjectFixedDetonateV47`（记录 `active_lossy_detonate` 且 `lossyDetonationDamage = 0`），仅结算单份固定爆破预算 `1.25 × resonanceDetonateMult`，消除固定爆破与有损脉冲折算双计；主专精 `2B → 6A` 负向对照确认不进入通用法系地雷分支。

### 2.2 `5A` 神圣祝锤召回脉冲门槛对照与精研续期统一（`T04`）
- **召回脉冲门槛实测对照（`Lv.65`，`500F`，固定种子 `470410`）**：
  - **单首领场景**：`5A-L` 默认三锤满编即召回（`0` 额外脉冲锁）：总伤 **`169,308`**（`24` 次召回），高于加设 `≥1` / `≥2` 次脉冲等待门槛的 **`163,637`**，且在单首领定点爆发上领先 `5A-R` 长期布阵（**`158,566`**，`0` 次召回，`+6.77%`）。
  - **多敌波次场景（3 目标）**：`5A-L` 默认快速召回总伤 **`260,195`**（高于 `≥1` / `≥2` 脉冲门槛的 `257,501`）；`5A-R` 五锤 `200F` 持久封锁阵总伤 **`464,661`**（较 `5A-L` 高 `+78.58%`）。
  - **结论**：三锤铸造耗时（`≥24F`）已天然使前序祝锤完成 `1~2` 次脉冲，无需套用 `8A` 的 `40F` 规则或额外脉冲锁，完整保留左系对单快速召回、右系大范围持久布阵的流派分野。
- **本职精研续期统一**：`expertiseRuntimeV44.ts` 中 `exp5_inh_array`（`+18F`）与 `exp_5_5A`（`+12F`）已与原生 `T`（`◆5 +30F`）统一接入 `extendPersistentObjectLifetimeOnceV44`（单锤限延寿 `1` 次且不超初始寿命上限）；当同一在场祝锤 `extendedOnce === true` 时，后续精研触发转为补偿最多 **`1` 次不叠乘的强化脉冲**（`boostedPulsesRemaining = 1, boostedPulseMult = 1.18`），脉冲触发后自动清零，召回后新铸祝锤重新享有独立单次延寿。

### 2.3 `2C-R` 碎魂榨取、`8C` 野兽统御与对照路线核查（`T07`、`T08`）
- **`2C-R` 碎魂榨取（`curseHex2C.ts`）**：核验按 `65%` 抽取比例 × `0.88` 有损效率结算直伤与 `60%` 邻敌传染，保留 `35%` 残余毒量并续挂 `100F` 基础巫毒波；新增零值/过期异常实例前置与残余双清理，确保结算后 `target.ailments` 不残留 `remainingFrames <= 0` 或 `unamplifiedBasePerSec <= 0` 的空壳层，同时保持烙印充能保留上限 `0.25`（左/无分支 `0.55`）不变。
- **`8C` 野兽统御（`beastMastery8C.ts` & `shellMasteryTacticsV43.ts`）**：
  - `Q` 群兽奔袭保持 `Math.min(b.nextActionFrame, world.frame + 3)`：`frame = 100, nextActionFrame = 101` 实测保持 **`101`**（绝不推迟即将出手的普攻），`115` 帧普攻加速至 **`103`**。
  - `P` 猎手印记保持常驻无 `150F` 过期计时，低蓝重施仍保留完整直伤。
  - **高冷却缩减下 `T` 空放抑制**：复现 `◆15` + `28%` 冷却缩减（有效冷却 `72F` 接近 `63F` 攻速狂热窗口）及在线快速清波场景下，无倒地兽、无 `< 60%` 伤兽且 `frenzyIasEndFrame > world.frame` 仍在生效时重复施放 `T` 的问题。现已在内核 `BEAST_MASTERY_8C_HANDLER.decideTacticsOverride` 与在线 `captureLiveMasteryTacticalSnapV43` / `decideMasteryAccurateHeroSkillV43` 同步增加 `needsPackFrenzy` / `beastFrenzyActive8C` 守卫（`500F` 首领战实测仅在狂热到期后精准补放 `5` 次 `T`、释放 `31` 次 `Q`），战术位被跨职传承接管（`hasInheritedT = true`）的负向对照不受抑制。
- **对照路线抽检**：`1B-R` 独立点燃、`6C` 双异常催化且暗影分身仅复刻直伤不复制持续伤害、`8A` 满场与单核引爆、`6A` 哨卫重装维护与地雷有损爆破、`repositionPersistentObjectV4` 位移计时器守恒及 `2C→8C`、`4B→6C`、`5A→8A` 联动均通过回归校验。
