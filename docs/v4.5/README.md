# 《永暮》V4.5 架构评估与整改方案

**状态：已纳入 V4.5 计划，基于 `v4.4.0.14` 基线待开展 M01～M04 复核与实施。** 本文记录初评证据、V4.4 封版移交基线、验证方法和验收条件，不是已完成的 V4.5 审计报告。V4.5 优先解决玩家进度与资产一致性问题，再处理影响后续开发的模块耦合。保留现有四层架构，不以重写引擎、升级存档格式或单纯减少文件行数为目标。

## 1. 基线与版本边界

- **历史初评快照**：`c744dae`，包版本 `4.3.0.23`（`src/` 下 `314` 个 TS/TSX 文件共 `89,373` 行；初评仅执行 `npm run verify:fast`）。
- **V4.5 实际接收基线（当前最新）**：包版本 **`4.4.0.14`**（`package.json`、`package-lock.json`、`src/releaseVersion.ts`、`src-tauri/tauri.conf.json` 四源同步），引擎与存档 Schema 为 `PerpetualDuskChronicleDB_v41`（Schema `4.1.0`，零历史迁移垫片）。
  - `src/` 下共 **`340` 个 TS/TSX 文件、`100,143` 行**（含注释和空行，不含测试脚本、JSON、CSS 和资源）：其中 `core-sim` `58,800` 行、`ui-shell` `30,390` 行、`render-stage` `5,705` 行、`storage-adapter` `5,069` 行、入口及其他 `179` 行。
  - 接收基线已执行并通过 `npm run verify:core`（`check:v4-hygiene` 受检 `405` 个 V4/V4.1 源码与脚本 `0` 违规、`tsc --noEmit` 通过、**`86/86` 套确定性回归套件**（含 V4.4 专项 `14/14`）全绿）及 `1,080 + 648` 双平衡矩阵（[`docs/v4.4/V44_BALANCE_REPORT.md`](../v4.4/V44_BALANCE_REPORT.md)），双目标构建 `npm run build` 与 `npm run build:singlefile` 通过；但**浏览器多标签竞争与第 4 节跨库中断故障注入尚未执行，不能以当前确定性套件通过代替 V4.5 故障恢复验收**。
- **V4.4 代码审查先行闭环项（已在 `v4.4.0.10 ～ v4.4.0.14` 修复并固化回归 [`scripts/v44/test_v44_10_code_review_fixes.mjs`](../../scripts/v44/test_v44_10_code_review_fixes.mjs)、[`scripts/v44/test_v44_11_crimson_cross_page_reload.mjs`](../../scripts/v44/test_v44_11_crimson_cross_page_reload.mjs) 与 [`scripts/v44/test_v44_12_loot_and_affix_economy.mjs`](../../scripts/v44/test_v44_12_loot_and_affix_economy.mjs)，V4.5 不重复返工，仅纳入流程回归守护）**：
  1. **祭坛 `W06` 半成品符语/单嵌符文资产安全与共享风险规则**：在 [`altarCraftMatrixAndQuoteV44.ts`](../../src/core-sim/v4/itemization/altarCraftMatrixAndQuoteV44.ts) 抽取共享镶孔内容与 `W06` 符文销毁策略（`inspectItemSocketContentsV44` / `evaluateW06CleanSocketsPolicyV44`），只要孔内含任意符文（含未激活完整符语的普通灰白底材或混嵌底材）即统一判定为 `irreversible_hazard`（「不可逆高危」），在 [`altarStaticQuoteV44.ts`](../../src/core-sim/v4/itemization/altarStaticQuoteV44.ts) 强制 `requiresCrimsonConfirm = true` 并列明将被永久销毁的具体符文编号；同时在 `v4.4.0.11` 彻底移除祭坛 UI 的 `_interactiveCrimsonGateArmed` 历史状态变量，令 `W06` 与 `W09` 在清空目标后跨页重载等任意入口下均无状态强制要求绯红二次确认。
  2. **祭坛 `W10` 强制拆解确认隔离**：[`v41MainWorkshopController.ts`](../../src/ui-shell/controllers/v41MainWorkshopController.ts) 在切换目标装备（含下拉框切换、行囊跳转 `focusedWorkshopItemUid`、直购底材载入）、切换工艺及提交成功时统一清空 `#chkV44WsConfirmIrreversibleRisk`、`#chkV41WsConfirmDestroySocketed` 与 `#chkV41WsConfirmDisableRisk` 三项高危确认状态。
  3. **暮影刺客 `6A-R` 集火与诡雷引爆穿透边界**：[`assassinHandlers6A6B.ts`](../../src/core-sim/v4/masteries/c6_assassin/assassinHandlers6A6B.ts) 令 `Q` 引爆与 `P` 布设严格遵循 `T` 10 点锁定的 `retargeted6ATargetId`（首领阵亡后自动回退常规选敌），且 `bonusDetonatePenetrationPct` 仅在引爆时按单枚已校准诡雷独立结算，不再污染常规周期脉冲穿透或后续新布未校准诡雷。
  4. **战术遥测施法前快照采样与战败致死归因分离**：[`shellCommittedActionV4.ts`](../../src/core-sim/v4/hostSession/shellCommittedActionV4.ts) 在 Phase 7 扣蓝与写入冷却前捕获 `capturePreDecisionWorldSnapshotV44`；[`shellLiveDefenseAndPotionsV4.ts`](../../src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4.ts) 与 [`battleSessionTelemetryV44.ts`](../../src/core-sim/v4/uiProjection/battleSessionTelemetryV44.ts) 精确记录实际致死一击来源，将「致死敌人词缀 `fatalAffixLabelsZh`」与「近 10s 其他参战词缀 `windowContributorAffixLabelsZh`」独立分离。
  5. **装备掉率与词缀经济平衡精调（`v4.4.0.14`）**：新增 [`lootBalancePolicyV44.ts`](../../src/core-sim/v4/itemization/lootBalancePolicyV44.ts)，收紧特绿独立通道（`1.5%` 基础率、`2.8×` 未解锁软保底、已解锁 `0.65×` 重复衰减且保留防分解保护），将苦痛天然 `★T0` 重塑为 `WT1 1% / WT2 2% / WT3 3%` 且严格仅限黄装与特绿（彻底取消蓝装 `★T0`），实装 18 套职业绿装轻度定向（主专精 `×3.0` / 同职 `×1.5` / 异职 `×1.0`，单件封顶 `7.5`）、`P/Q/T/U` 词缀对称化与终局基础属性 `-15%` 降权、地狱/苦痛专属 `800` 暗金软保底与普通速刷收益收敛，以及巴尔高阶追逐暗金优待（`0.90` vs `0.45`）。
- **V4.5 继承边界**：对照 [V4.4 优化路线图与定稿规格](../v4.4/v4_4优化路线图.md)，继承 V4.4 全部构筑规则、UI 数据口径、性能及文件规模约束、普通/专家域隔离和 `OldSave A～H` 回归要求。规格与实现不符时单独记录差异，不在架构调整中顺带改变数值或玩法。

## 2. 初评问题清单（对齐 `v4.4.0.14` 代码锚点）

下表按复核顺序排列。**观察到的代码结构并不等于已发生的故障**；优先验证最可能影响玩家资产的路径，复现后再按第 5 节定级。

| 编号 | 当前基线（`v4.4.0.14`）证据与风险 | V4.5 处理及关闭条件 |
| --- | --- | --- |
| A01 在线结算 | [战斗驱动](../../src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts#L223) 更新进度并派发异步结算，条件允许时继续刷怪；[派发器](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L221) 还存在 `settleOnlineWaveFallbackV42` 降级路径。待确认中断后进度与奖励能否对齐。 | 执行第 4 节故障矩阵，分别验证正常、重试和降级路径。任何已确认的重复发奖、资产丢失或串档均须修复并补回归。 |
| A02 状态所有权 | [启动入口](../../src/main.ts#L100) 将内核和 UI 导出到全局；`Game`、`ChronicleRuntime`、V4/V41 会话及舞台对象同时参与运行。尚未证明存在多写冲突。 | 对等级、地图、装备、金币、材料、随机数流和当前角色逐项标注权威来源、写入口、只读副本、刷新时机及失效条件。追踪换角和读档后旧任务，消除已证实的越权写入。 |
| A03 模块边界 | [在线结算](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L3) 等 `hostSession` 模块直接引用 `storage-adapter` 实现。目录名不足以判断是否破坏纯模拟。 | 分开记录类型引用和运行时依赖，区分纯计算与会话编排。纯战斗、掉落规划和属性计算须能脱离 DOM、实际存储和系统时钟确定性运行。仅对越界路径调整依赖。 |
| A04 时钟与渲染 | [定时器](../../src/ui-shell/controllers/eventRouter.ts#L193) 在舞台驱动与定时推进之间切换，同时受可见性、暂停和租约控制。 | 对照固定输入的模拟帧与离线时间区间；切舞台、切页、恢复前台和移交租约后不重复计时，旧时钟停止推进。 |
| A05 大文件与门禁 | `v4.4.0.14` 基线中 V4/V4.1 范围外仍有历史遗留大文件：`stageBridge.ts` `4,890` 行、`codexAndBuildController.ts` `4,309` 行、`statsAndPierce.ts` `2,493` 行、`ceremonyAndStageUiController.ts` `2,131` 行、`v41MainInventoryController.ts` `1,830` 行。`check:v4-hygiene` 通过仅覆盖受控 V4/V4.1 目录（`405` 个文件），不代表上述桥接与总控文件已在扫描范围。 | 核对 V4.4 约束与实际扫描范围、豁免项。按战斗计算、事件绑定、渲染等职责拆出需要独立验证的部分；对受限文件验收行数、字节数和函数长度，不靠放宽门禁过关。 |
| A06 文档与版本 | [仓库根 README](../../README.md) 顶部仍标注旧包版本 `4.2.0-10` 与“V4.2 演进中”，与 [package.json](../../package.json)（`4.4.0.14`）及已完成 V4.3/V4.4 现状不一致。 | 封版时核对启动说明、验证命令、实际版本与架构图；分别注明应用版本、引擎基线和存档 Schema 版本（`4.1.0`），不强行混淆三类版本号。 |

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
| M01 基线复核 | 基于 `v4.4.0.14` 基线运行 `npm run verify:core`，绘制模块依赖、状态所有权和跨库事务数据流图。 | 记录既有未覆盖项；`A01～A06` 各有基于 `v4.4.0.14` 的复核结论或明确待验证场景。 |
| M02 专项验证 | 先执行第 4 节 `A01` 五类故障注入，再补齐八条流程的正常、异常、恢复证据。 | 每项关联自动化测试脚本或可重复的手工步骤；结构风险与已复现缺陷分开登记。 |
| M03 修复与回归 | 先处理资产和进度，再处理计算、时钟与边界问题。每次只改一个根因，先补复现测试，再验证修复。 | 每项附修复提交、修复前后结果及回退方法；局部运行 `npm run verify:fast` 和对应专项，合并前运行 `npm run verify:core`。 |
| M04 封版 | 更新根 `README.md`、架构说明与版本文档，执行 `npm run verify:release`，核对浏览器、旧档、双目标构建与统计结果。 | 已确认 P0/P1 清零，高风险恢复场景无未验证项；跳过浏览器套件不算完整通过。P2/P3 留项须注明原因、负责人和复查节点。 |

**定级依据**：P0 为存档损坏、丢失或复制资产、串档、核心流程阻断；P1 为可复现的计算错误、状态不同步或严重性能回退；P2 为职责耦合、重复实现或测试缺口；P3 为命名与文档细节。文件大小本身不决定等级。

**登记格式**：`编号｜基线提交｜状态｜严重度｜代码位置与调用链｜触发条件｜预期/实际｜回归证据｜负责人｜处置与复验结论`。状态使用「待验证 / 已确认 / 已修复待复验 / 已关闭 / 延期」。未复现不等于已排除；关闭时须写明证据。V4.5 实施期间在本目录维护评估结果和整改记录，不把计划当成验收结果。
