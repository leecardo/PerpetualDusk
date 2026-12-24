# 《永暮》V4.5 架构评估与整改方案

**范围已确认，M01-01 测试接入、M01-02 存档边界、[M01-03 写入与依赖图](./WRITE-MAP.md)已完成；尚未完成故障验证或封版。** 起点 `main@9eee2b6`（`4.4.0.16`）。执行顺序、交付物、退出条件见 [详细开发路线图](./ROADMAP.md)。

## 1. 版本边界与项目结构

- **目标**：先验证进度与资产安全，再按证据治理状态所有权、时钟和模块耦合。保留四层架构，不重写引擎，不以文件行数为重构目标。
- **Beta 存档**：不要求历史版本读档或 `OldSave A～H` 兼容，不新增历史迁移或双写垫片。按本版需求设计格式，不为版本号而升级 Schema。若格式变化，说明新档起点并提示不兼容，不静默覆盖数据。**同版本**读写、中断恢复、重试、角色和普通/专家域隔离必须通过。
- **延期**：[UI 审查](../v4.4/v4.4ui-review.md) 的 UI-12 祭坛目标分类、UI-13 加点收益预览、UI-18 临时试配。不新增玩法、不改平衡，既有交互仍做回归。
- **封版**：Web 标准与单文件构建、完整 `npm run verify:release`、真实 Chromium 多标签与窄屏交互。手机真机、Tauri 等其他宿主非阻断，明示未验证范围。

### 1.1 接收快照（2026-12-24）

`package.json`、`package-lock.json`、`src/releaseVersion.ts`、`src-tauri/tauri.conf.json` 同为 `4.4.0.16`。存储标识 `PerpetualDuskChronicleDB_v41`，Schema `4.1.0`。按 Git 跟踪的 `src/` 下 `.ts`、`.tsx`（含声明、注释和空行，`wc -l`）统计：

| 范围 | 文件 | 行 | 职责与复核入口 |
| --- | ---: | ---: | --- |
| [core-sim](../../src/core-sim/) | 247 | 60,777 | 编译、战斗、掉落与 UI 投影；`v4/hostSession` 还编排在线、离线和材料事务。 |
| [storage-adapter](../../src/storage-adapter/) | 26 | 5,069 | 滚动缓冲、角色、同域仓库、事务回执与租约写保护。 |
| [ui-shell](../../src/ui-shell/) | 63 | 32,111 | 视图、事件路由与跨页刷新；关注 `.16` 批量整理、战败整备和重战。 |
| [render-stage](../../src/render-stage/) | 8 | 5,705 | 舞台与帧驱动；查切换、暂停和恢复后的推进源。 |
| [入口](../../src/main.ts)及版本、声明 | 3 | 179 | 启动、全局对象装配与版本注入。 |
| **合计** | **347** | **103,841** | 规模快照，不代表门禁覆盖率。 |

**已验证**：`npm run verify:core` 通过 88/88（含 V4.4 16/16，类型检查通过，292.41 秒，受跟踪文件零变更）；`npm run check:v4-hygiene` 实扫 410 个文件，0 违规。**未验证**：`.16` 完整发布、双构建、统计复跑、真实浏览器及故障矩阵。`.15` 的 [双平衡矩阵](../v4.4/V44_BALANCE_REPORT.md) 仅作对照；[.16 交互回归](../../scripts/v44/test_v44_16_wave1_wave2_ui_loops.mjs) 使用 Mini DOM，不代替 Chromium。

### 1.2 继承的回归项

`.10～.15` 已修复项只做守护，参见 [代码审查回归](../../scripts/v44/test_v44_10_code_review_fixes.mjs)、[跨页确认回归](../../scripts/v44/test_v44_11_crimson_cross_page_reload.mjs) 和 [经济回归](../../scripts/v44/test_v44_12_loot_and_affix_economy.mjs)。

  1. **祭坛 `W06` 半成品符语/单嵌符文资产安全与共享风险规则**：在 [`altarCraftMatrixAndQuoteV44.ts`](../../src/core-sim/v4/itemization/altarCraftMatrixAndQuoteV44.ts) 抽取共享镶孔内容与 `W06` 符文销毁策略（`inspectItemSocketContentsV44` / `evaluateW06CleanSocketsPolicyV44`），只要孔内含任意符文（含未激活完整符语的普通灰白底材或混嵌底材）即统一判定为 `irreversible_hazard`（「不可逆高危」），在 [`altarStaticQuoteV44.ts`](../../src/core-sim/v4/itemization/altarStaticQuoteV44.ts) 强制 `requiresCrimsonConfirm = true` 并列明将被永久销毁的具体符文编号；同时在 `v4.4.0.11` 彻底移除祭坛 UI 的 `_interactiveCrimsonGateArmed` 历史状态变量，令 `W06` 与 `W09` 在清空目标后跨页重载等任意入口下均无状态强制要求绯红二次确认。
  2. **祭坛 `W10` 强制拆解确认隔离**：[`v41MainWorkshopController.ts`](../../src/ui-shell/controllers/v41MainWorkshopController.ts) 在切换目标装备（含下拉框切换、行囊跳转 `focusedWorkshopItemUid`、直购底材载入）、切换工艺及提交成功时统一清空 `#chkV44WsConfirmIrreversibleRisk`、`#chkV41WsConfirmDestroySocketed` 与 `#chkV41WsConfirmDisableRisk` 三项高危确认状态。
  3. **暮影刺客 `6A-R` 集火与诡雷引爆穿透边界**：[`assassinHandlers6A6B.ts`](../../src/core-sim/v4/masteries/c6_assassin/assassinHandlers6A6B.ts) 令 `Q` 引爆与 `P` 布设严格遵循 `T` 10 点锁定的 `retargeted6ATargetId`（首领阵亡后自动回退常规选敌），且 `bonusDetonatePenetrationPct` 仅在引爆时按单枚已校准诡雷独立结算，不再污染常规周期脉冲穿透或后续新布未校准诡雷。
  4. **战术遥测施法前快照采样与战败致死归因分离**：[`shellCommittedActionV4.ts`](../../src/core-sim/v4/hostSession/shellCommittedActionV4.ts) 在 Phase 7 扣蓝与写入冷却前捕获 `capturePreDecisionWorldSnapshotV44`；[`shellLiveDefenseAndPotionsV4.ts`](../../src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4.ts) 与 [`battleSessionTelemetryV44.ts`](../../src/core-sim/v4/uiProjection/battleSessionTelemetryV44.ts) 精确记录实际致死一击来源，将「致死敌人词缀 `fatalAffixLabelsZh`」与「近 10s 其他参战词缀 `windowContributorAffixLabelsZh`」独立分离。
  5. **装备掉率与词缀经济平衡精调（`v4.4.0.15`）**：新增 [`lootBalancePolicyV44.ts`](../../src/core-sim/v4/itemization/lootBalancePolicyV44.ts)，收紧特绿独立通道（`1.5%` 基础率、`2.8×` 未解锁软保底、已解锁 `0.65×` 重复衰减且保留防分解保护），将苦痛天然 `★T0` 重塑为 `WT1 1% / WT2 2% / WT3 3%` 且严格仅限黄装与特绿（彻底取消蓝装 `★T0`），实装 18 套职业绿装轻度定向（主专精 `×3.0` / 同职 `×1.5` / 异职 `×1.0`，单件封顶 `7.5`）、`P/Q/T/U` 词缀对称化与终局基础属性 `-15%` 降权、地狱/苦痛专属 `800` 暗金软保底与普通速刷收益收敛，以及巴尔高阶追逐暗金优待（`0.90` vs `0.45`）。

沿用 [V4.4 规格](../v4.4/v4_4优化路线图.md) 的构筑、UI 数据口径、性能和工程约束；历史存档兼容以本页 Beta 政策为准。

## 2. 初评问题清单（`9eee2b6`）

下表按复核顺序排列。**观察到的代码结构并不等于已发生的故障**；优先验证最可能影响玩家资产的路径，复现后再按第 5 节定级。

| 编号 | 当前基线（`v4.4.0.16`）证据与风险 | V4.5 处理及关闭条件 |
| --- | --- | --- |
| A01 在线结算 | [战斗驱动](../../src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts#L223) 更新进度并派发异步结算，条件允许时继续刷怪；[派发器](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L221) 还存在 `settleOnlineWaveFallbackV42` 降级路径。待确认中断后进度与奖励能否对齐。 | 执行第 4 节故障矩阵，分别验证正常、重试和降级路径。任何已确认的重复发奖、资产丢失或串档均须修复并补回归。 |
| A02 状态所有权 | [启动入口](../../src/main.ts#L100) 将内核和 UI 导出到全局；`Game`、`ChronicleRuntime`、V4/V41 会话及舞台对象同时参与运行。尚未证明存在多写冲突。 | 对等级、地图、装备、金币、材料、随机数流和当前角色逐项标注权威来源、写入口、只读副本、刷新时机及失效条件。追踪换角和读档后旧任务，消除已证实的越权写入。 |
| A03 模块边界 | [在线结算](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L3) 等 `hostSession` 模块直接引用 `storage-adapter` 实现。目录名不足以判断是否破坏纯模拟。 | 分开记录类型引用和运行时依赖，区分纯计算与会话编排。纯战斗、掉落规划和属性计算须能脱离 DOM、实际存储和系统时钟确定性运行。仅对越界路径调整依赖。 |
| A04 时钟与渲染 | [定时器](../../src/ui-shell/controllers/eventRouter.ts#L193) 在舞台驱动与定时推进之间切换，同时受可见性、暂停和租约控制。 | 对照固定输入的模拟帧与离线时间区间；切舞台、切页、恢复前台和移交租约后不重复计时，旧时钟停止推进。 |
| A05 大文件与门禁 | `stageBridge.ts` 4,890 行、`codexAndBuildController.ts` 4,328 行、`statsAndPierce.ts` 2,493 行、`v41MainInventoryController.ts` 2,318 行、`ceremonyAndStageUiController.ts` 2,131 行。[门禁动态发现](../../scripts/v43/run_gates_v43.mjs#L125) 仅含 V43/V44。 | 接入 V45 测试，核对实扫与豁免；仅拆分影响验证或导致重复写入的职责，不放宽阈值。 |
| A06 文档与版本 | [根 README](../../README.md) 的版本与启动说明需对照 [package.json](../../package.json) 核验。 | 封版时核对启动、验证命令与架构图；分开标注应用、引擎和存档 Schema 版本。 |

## 3. 八条核心流程的验收矩阵

每条流程从玩家操作追到重新读档后的结果，记录入口、决策函数、写入者、提交点、失败处理和对应测试。正常、异常、恢复三类证据分别登记；未验证不得填通过。

| 流程 | 正常路径 | 异常与恢复断言 |
| --- | --- | --- |
| 01 启动与换角 | 启动 → 获取租约 → 读档 → 初始化 → 进入地图 | 双标签竞争、换角时旧请求返回：只有有效持有者可写，旧角色结果不覆盖新角色。 |
| 02 战斗与掉落 | 固定构筑、输入、种子 → 25fps 推进 → 清波 → 奖励 | 相同输入可重放；连清多波、重试和重载后，每个有效结算仅入账一次，随机数流不被重复消费。 |
| 03 存档与仓库 | 宿主、角色、同域共享仓库提交 → 重开 | 写失败、版本冲突、回执异常时可恢复一致状态；装备 UID 不重复，普通与专家资产不互通。 |
| 04 离线收益 | 离线时间累计 → 模拟 → 自动入账 → 战报 | 重复恢复、满仓、中断重开不重复领取；核对时间区间、封口位置和账本，不用战报显示代替落盘验证。 |
| 05 装备与构筑 | 穿脱（含背包/仓库双持直装副手）、洗点、切专精 → 编译 → 面板 → 实战 | 检查旧缓存、召唤物及护盾残留；精确项与实战同口径，估算与统计另标。守护 V4.4 的 `P ↔ Q` 协同、`T` 槽 `5/10/15` 成长、`6A-R` 集火/单雷穿透及 `replacesSlot: 'T'` 零双吃。 |
| 06 工坊与经济 | 报价 → 风险分级与二次确认校验 → 消耗 → 产物入库 | 预览不推进随机数；陈旧 `previewToken`、材料不足或未勾选高危确认（含 `W06` 半成品符语/单嵌符文清孔与 `W10` 跨装备切换）绝不扣费。宝石/符文原子批量合成（`batch_combine_gems_v44` / `batch_combine_runes_v44`）中断无部分扣款，合成与拆解不能循环增殖资产。 |
| 07 地图与终局 | 路点 → 波次 → 首领 → 解锁或返营 | 首领结算时断线不重复解锁或发奖；普通阵亡可按原节点规则重战，专家归档后只读不可重战，且复盘卡准确区分致死强敌词缀与近 10s 其他参战词缀。 |
| 08 交互与舞台 | 操作 → 状态变化 → HUD 与三态舞台刷新 | `HD-2D` / `FC 8-Bit`（整数 DPR 锐利像素背景） / `纯文字哥特`（左栏内嵌战况面板）三态切换、暂停恢复及反复进出页面不重复绑定事件或推进时间；`500` 件满仓列表保持 `L1/L2/L3` 按需编译，不逐件同步编译整套构筑。 |

## 4. 首轮专项：在线结算中断与恢复（A01）

使用隔离测试存档，不操作玩家真实数据。以同一份初始快照和随机种子各跑一次正常提交与故障提交。重点追踪 `dispatchOnlineWaveSettlementV42` → `commitOnlineWaveCrossStoreV42` → [commitCrossStoreV42](../../src/storage-adapter/v41/crossStoreV42.ts#L132)；降级路径单独跟踪 `settleOnlineWaveFallbackV42`。

| 注入点 | 操作 | 重载后核对 |
| --- | --- | --- |
| 排队未提交 | 连清两波，切角色或移交标签页租约 | 新角色账本不变；旧任务不能借用新租约写入，队列可继续运行。 |
| 预提交后、发布前 | 分别在回执准备后、宿主暂存后中断并重开 | 读取上一个一致版本或完成可验证的恢复，不能混用新旧角色、仓库和宿主状态。 |
| 已发布、调用方未收到结果 | 模拟响应丢失，用相同事务重试，再重开两次 | 回执、进度、经验、金币、材料、装备 UID 和随机数流与正常提交一次相符。 |
| 容量边界 | 仓库从 499 到 500 件，下一波再掉装备 | 满仓按规则返营或停止，不静默丢件、不死锁；清理后可继续。 |
| 宿主未恢复或槽位映射不明确 | 触发降级分支，随后恢复正常存储并读档 | 明确奖励归属；不能安全确定角色时不得写错槽，恢复后不能重复发奖。 |

每次保留故障点、槽位与域、事务 ID、提交前后版本、回执状态及账本差量。先区分内存预览与已提交进度，再判断是否违反一致性；不能只检查 UI 提示或 Promise 返回值。

## 5. V4.5 执行与封版

| 阶段 | 工作与交付 | 完成条件 |
| --- | --- | --- |
| M01 基线复核 | 固定 `.16` 快照，接入 V45 门禁，绘制依赖、状态所有权和事务数据流图。 | A01～A06 各有证据或验证任务，证明新测试被执行。 |
| M02 专项验证 | 先跑第 4 节五类故障，再补齐八条流程。 | 每项有正常、异常、恢复结果；结构风险与已复现缺陷分开。 |
| M03 修复与回归 | 资产和进度优先，随后按证据治理计算、时钟与模块职责。 | 每个根因有复现、前后结果、提交和回退方法；无证据不强制改造。 |
| M04 封版 | 对齐版本文档，完整发布门禁与真实 Chromium 验收。 | P0/P1 清零，高风险恢复无未验证项；跳过浏览器不算通过。P2/P3 留项注明原因、负责人和复查节点。 |

**定级依据**：P0 为存档损坏、丢失或复制资产、串档、核心流程阻断；P1 为可复现的计算错误、状态不同步或严重性能回退；P2 为职责耦合、重复实现或测试缺口；P3 为命名与文档细节。文件大小本身不决定等级。

**登记格式**：`编号｜基线提交｜状态｜严重度｜代码位置与调用链｜触发条件｜预期/实际｜回归证据｜负责人｜处置与复验结论`。状态使用「待验证 / 已确认 / 已修复待复验 / 已关闭 / 延期」。未复现不等于已排除；关闭时须写明证据。V4.5 实施期间在本目录维护评估结果和整改记录，不把计划当成验收结果。
