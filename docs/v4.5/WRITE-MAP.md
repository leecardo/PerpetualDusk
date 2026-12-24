# M01-03 · 写入与依赖图（A01～A04）

**M04 候选核对**：下方各节保留 `f31dc79` 的取证现场；当前 Web 写入路径以此图及[矩阵复验](./ROADMAP.md#在线结算修复与矩阵复验)为准。H = 宿主，C = 角色，V = 同域仓库，R = 回执。

```text
创建 → 临时绑定 C → 角色 CAS 成功 → 标记 H 槽坐标与创建时间 → 投影
在线清波 → 按槽冻结进度 → 验角色、租约和存储 → 查 R（已发布则重放）→ 校验容量
  ├─ 无法确认归属或拒写 → 撤回未发布进度，不分写 H 与 C
  └─ 新提交 → 暂存 H → 发布 C、V 变更及 R → 按 R 恢复 H
专家常规阵亡 → expertPermadeathTxV45 → 同一跨库协议冻结 H 与 C
```

隐藏或失租时不推进在线帧；换角未对齐时阻断旧会话操作。参见 [M03-02](./ROADMAP.md#m03-02-写入权与时钟复核)。

取样 `f31dc79`，范围为浏览器正常游戏、切角、存取档及其降级分支。以下是源码可见的顺序和检查，不是并发安全证明。**清波时显示的经验和地图已经改变，角色奖励却可能还没提交。** 验收要比较同一波的宿主、角色、同域仓库和回执，不能只看 HUD 或某一库的版本号。

## 1. 模块图：谁调用谁

实线 `→` 为运行时调用（含注入的回调），虚线 `⇢` 只传类型，不产生运行时调用。H = 宿主滚动缓冲，C = V41 角色，V = 同账号同域仓库，R = 跨库回执。V4 战斗会话不是 V41 经济会话。

```text
main → 两套 guarded adapter（同一 TabLeaseWriteGate）→ 宿主、V4 端口和 V41 gateway
     → UI boot / 注册桥接 → 取得租约 → 恢复 H、绑定 C + V
舞台 RAF ──┐
定时器兜底 ┴→ Stage8.stepFromVsync → stepTick → stepSingleTick → stepLiveCombatTickV4
  ├→ shellCommittedAction → V4LiveRuntimeSession.stepLiveFrame → stepFrameV4
  └→ 清波 → 经验、地图 → dispatch → 合并调度 / tracked settlement
       ├→ 在线事务 → planIntentV41 + 材料规划 → commitCrossStoreV42 → H + (C,V,R)
       └→ 降级 → Stage7 / 当前域 → H；另排 commitIntent → C + V
UI → 背包 / 工坊 → V41LiveSession.commitIntent → gateway → 角色 CAS（含 V）
   → 材料 / 秘境 / 离线 → commitPreparedEconomyTxLockedV42 → commitCrossStoreV42
   → 单角 / 整档导入 → commitCrossStoreV42（整档替换分支）
在线事务 ⇢ IV41StorageAdapter、V41SlotCoordinate、RollingBufferBundle、V41LiveSession
派发器 ⇢ V4LiveRuntimeSession；V41 会话 ⇢ TabLeaseWriteContextV41
```

- [装配与端口](../../src/main.ts#L18)、[租约操作注册](../../src/ui-shell/controllers/v41TabLeaseUiController.ts#L493)、[切角桥](../../src/ui-shell/controllers/v41SanctuaryController.ts#L604)。[宿主门面](../../src/core-sim/v4/hostSession/shellRuntimeFacadeV4.ts#L7) 实际取存储实例；[在线事务](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L2) 实际调用封包、仓库拆分和跨库发布，不是仅引用接口。[派发器](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L6) 读全局状态、调 UI，不能当纯函数。
- [舞台](../../src/render-stage/stageBridge.ts#L1891) 与 [定时器](../../src/ui-shell/controllers/eventRouter.ts#L201) 汇入 [累积器](../../src/core-sim/v4/hostSession/shellStage7And8FacadeV4.ts#L244)，经 [绑定](../../src/core-sim/v4/hostSession/shellRuntimeFacadeV4.ts#L457)、[单步](../../src/core-sim/v4/hostSession/shellLiveActionsV4.ts#L114)、[行动](../../src/core-sim/v4/hostSession/shellCommittedActionV4.ts#L61)、[会话](../../src/core-sim/v4/hostSession/v4LiveSession.ts#L309) 进入帧模拟。另一入口是清波排空回调直接再调驱动，并不经过累积器。
- 可固定输入单测的边界：[帧推进](../../src/core-sim/v4/runtime/frameStepper.ts#L338) 修改传入世界，须固定选择回调；[掉落规划](../../src/core-sim/v4/itemization/intentPlannerV41.ts#L307) 给定会话、意图和目录；[构筑编译](../../src/core-sim/v4/compiler/buildCompiler.ts#L284) 与 [装备聚合](../../src/core-sim/v4/itemization/loadoutAggregatorV41.ts#L252) 传入数据。不要用 [外层属性缓存](../../src/core-sim/formulas/statsAndPierce.ts#L1073) 代替：它还读注册会话、Game 装备引用和战斗增益。脱离 DOM、真实存储及系统时钟的重放一致性留 M02-03/04。

## 2. 所有权：按用途区分当前值与已提交值

| 对象 | 判定依据 | 写者、临时副本与提交点 | 刷新或失效 |
| --- | --- | --- | --- |
| 当前角色 | H 的 `activeSlotId` 选择宿主槽；C 用账号、域、槽定位，再对 `_v41CreatedLogicalMs` 和 `heroMeta.createdLogicalMs` | [载入/创建](../../src/core-sim/v4/hostSession/shellRuntimeFacadeV4.ts#L252) 切内存槽、重建战斗；H flush 保存选择。注册会话是绑定，不是身份凭据 | 预览不是角色；切角、删建同槽、导入、专家陨落后重验。[在线核对](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L291) 要求唯一映射，不等于该槽仍活动 |
| 地图与波次 | H 槽的 `currentNodeId`、`battleTrackMode`、路点 ID、波号、周期、难度和折磨层 | [导航](../../src/core-sim/v4/hostSession/shellZoneXpInfoV42.ts#L100)、[清波](../../src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts#L217) 改槽；AutoCruise 节点计数、敌群是运行态。H flush 或在线宿主快照落盘 | 返营、换图、换难度重建；[发布样本](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L349) 比较地点，不同则废弃离线资格 |
| 经验、等级 | H 槽 `xp/level`；C 构筑等级供编译，不是另一份可累加经验 | [扣升级成本](../../src/core-sim/v4/hostSession/waveProgressionV4.ts#L28) 在派发前执行；升级立即推进 V4，另排 [C 进度同步](../../src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L288)。[离线](../../src/core-sim/v4/hostSession/offlineTransactionV42.ts#L105) 把冻结快照的经验差量加到目标槽并跨库提交 | 重开比 H 余量、等级和 C 构筑；不可用升级提示或冻结时等级覆盖新进度 |
| 金币 | C `wallet.gold` 为 V41 收支依据 | [掉落和分解](../../src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts#L380)、购买、赎回写候选钱包，角色 CAS 或跨库发布；[Game 抽屉](../../src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L217) 为投影 | 换角和重载后从对应会话重投；无会话的 [赎回分支](../../src/core-sim/v4/hostSession/shellLiveActionsV4.ts#L94) 可直接改抽屉，不能再加到 C |
| 材料 | 尘、碎片、余烬等在 C 钱包；钥匙、器官、精华、令牌、印记、事件进度在 H `realms[realm:season].pandemonium` | [在线](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L408) 和 [合成/支付](../../src/core-sim/v4/hostSession/materialCrossStoreTxV42.ts#L343) 生成两边候选并跨库发布；Stage7 是可写镜像 | 换域、报价版本变更、回执重放后重读两边；禁止把 Stage7 增量再发一次 |
| 装备 UID | C 持有背包、穿戴和 `itemSequence`；V 按 [账号和域](../../src/storage-adapter/v41/domainVaultV43.ts#L53) 共享，不按角色分仓 | [序号与 UID](../../src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts#L424)、[移入移出](../../src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts#L487) 经 [仓库感知 CAS](../../src/storage-adapter/v41/domainVaultV43.ts#L348) 或跨库发布。槽中 `vaultSha256` 不是物品清单 | [重载](../../src/storage-adapter/v41/domainVaultV43.ts#L305) 取域仓并过滤本角色已持 UID，损坏只读。切角后同时核对原始记录和展示，过滤不能证明无重复 |
| 随机数流 | [四流](../../src/core-sim/v4/contracts/snapshot.ts#L13)：命中暴击、触发、遭遇生成用当前世界；常规结算掉落锻造以 C `runtime.rng` 为起点 | [战斗先抽](../../src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts#L197)；[在线重算](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L392) 从会话抽、规划装备再材料，把 `nextStreams` 封入 C。降级用世界流；离线维护 `snapshotV42.nextRng` | 正常非重放且队列清空才回填世界 `lootAndForge`，不是四流整包覆盖。切角/重建世界、离线续领、重试需分别比流，不能假定战斗每帧持久化 |
| 在线帧、离线区间 | 在线看单调时钟累积和实际模拟帧、`waveTicks`；离线看 H `offlineDepartureV42` 与 C `offlinePlan` 的同一批次及 `consumedTicks` | 1/2/5 倍速步长 40/20/8 ms，单次最多计 200 ms、走 5 步，超限整步不保留。[隐藏/恢复](../../src/ui-shell/controllers/ceremonyAndStageUiController.ts#L1664) 传墙钟；[封时长](../../src/core-sim/v4/hostSession/offlineLiveRuntimeV42.ts#L120) 取整限 1～259200 秒，缺匹配离开记录取 1 秒；[按波核销](../../src/core-sim/v4/hostSession/offlineWaveSettlementV42.ts#L26) | 暂停时调用累积器会清余量，定时器另有隐藏、营火、租约和舞台活跃检查。重开依据已提交前缀；`savedAt` 是宿主逻辑版本，不能算离线秒数 |

**镜像存在回写。** [载入](../../src/core-sim/v4/hostSession/shellChronicleStateSyncV4.ts#L68) 从 H 恢复 Game、Stage7；[捕获](../../src/core-sim/v4/hostSession/shellChronicleStateSyncV4.ts#L120) 又将抽屉、Stage7 写入域并重建当前角色和共享仓的 `itemsLedger`。因此这些对象不是只读视图，但 H 中留下的物品记录也不能作为 C/V 之外的第二笔资产。

## 3. 在线事务时序与中断点

1. [清波](../../src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts#L194) → 改世界流、经验、地图 → [派发](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L201) → 未满可继续刷怪。捕获的是槽和会话引用、计划、采样 ticks、佣兵身份，**不是整份宿主快照**。
2. [合并器](../../src/core-sim/v4/hostSession/onlineWaveCoalescerV43.ts#L54) 立即或经 [微任务/隐藏排空](../../src/ui-shell/controllers/eventRouter.ts#L245) 才进入 [结算队列](../../src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4.ts#L111)。入队注册操作，执行时验 scope；工作体再捕获写许可，缺检查时派发器默认放行。结算队列、宿主互斥队列和 C 会话队列不是同一把锁。**F1** 分别阻塞合并前后和首波存储，记录各时点 owner、角色和批次。
3. [在线入口](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L439) 查满仓，生成身份、阶段和事务 ID；锁内读 H/C、查映射与死亡标记、查 R。已提交且阶段匹配可提前重载返回；否则比 H 的 CRC/缓冲方向、必要时重载 C，再查容量。候选 C 增 `rev` 和领取水位；[H 候选](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L315) 克隆**此时**的 `cr.slots/realms/itemsLedger/activeSlotId`，覆盖目标域材料并记录样本，`savedAt` 取已读版本 + 1。**F2** 要比首波发布时是否带入第二波进度，也要交错普通 flush 和升级同步。
4. [跨库提交](../../src/storage-adapter/v41/crossStoreV42.ts#L132) 先比同 ID 的载荷哈希、两缓冲版本 → `applyIntent(false)` 校验 C 的预期哈希、版本及 V，写 **pending R**，不发布资产 → 写另一 H 缓冲（带 `pendingV42`）→ 回读必须是 `EMPTY` 且 `pendingHash` 一致，复核旧 H 的版本与 CRC、写许可。此处 `EMPTY` 只指暂存不可见，不是新档授权。**F2** 在准备、暂存、回读分别断开。
5. [applyIntent(true)](../../src/storage-adapter/v41/crossStoreV42.ts#L55) 复验后在 [V41 IDB 读写事务](../../src/storage-adapter/v41/memoryAndIdbV41Adapter.ts#L422) 发布 C、变化的 V 和 **committed R**。H 与 V41 不共用一个 IDB 事务。发布抛错时仅匹配的 committed R 能挽回响应；外层再验许可、同步 H 材料和样本、重载 C、[投影](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L248)。失租返回失败不代表已落盘的写被撤销。
6. [重开 H](../../src/storage-adapter/index.ts#L116) → [resolveHostV42](../../src/storage-adapter/v41/crossStoreV42.ts#L115) 校验 R、重算意图哈希，适用时核对仓库内容。匹配的 pending 返回 null，committed 才露出新 H；缺回执或不匹配抛错，交给 [双缓冲恢复](../../src/core-sim/v4/hostSession/shellArchiveCodecV4.ts#L227) 判定。**F3** 固定原 ID 重试并冷读两次；[并发自愈](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L152) 每次尝试重新取批次号，不能代替同 ID 重放。另测提交恰好满仓后重试，入口容量检查早于回执查询。

## 4. 异步写点：换角、失租、重开

按实际写入边界归并 UI 调用方。浏览器写入受 [V4 守卫](../../src/storage-adapter/index.ts#L41) 和 [V41 守卫](../../src/storage-adapter/v41/tabLeaseWriteGuardV41.ts#L302) 约束；[移交](../../src/ui-shell/controllers/v41TabLeaseUiController.ts#L169) 等结算、会话、宿主和在途事务，再用最终保存许可写 H。守卫限制写入，不代替角色校验。下表末列均为 [M02 待测](./ROADMAP.md)，不判通过。

| 写点 | 换角时 | 失租时 | 重开比对及用例 |
| --- | --- | --- | --- |
| [普通 H flush](../../src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4.ts#L152)：导航、改名、创建、战败、最终保存 | 执行时捕获当前槽，不固定调用时的槽；写成功才翻转下次目标 | 普通操作失效返回 false；最终保存走单独许可。已经交给存储的写看实际结果 | [初始化](../../src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4.ts#L227) 只在确认空且允许时初始化。M02-02 查活动槽和缓冲；M02-03 比 [普通专家死亡](../../src/core-sim/v4/hostSession/shellRuntimeFacadeV4.ts#L440) 与秘境冻结 |
| [在线准备、暂存、发布](../../src/storage-adapter/v41/crossStoreV42.ts#L177) 及 [满仓处理](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L99) | 成功后会话不同或重放跳过外层投影；排空回调和满仓返营另比槽引用。检查晚于事务，不能证明旧任务没写 | 操作失效可跳过工作体；`finally` 释放待处理计数；发布后失租看 R | F1～F3 按第 3 节；F4 比 499→500→再掉落时的 UID、收益、返营保存及清理后续战 |
| [降级](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L77) 与 [独立掉落](../../src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L507) | 前置能力/映射不足，或异步返回 `HOST_NOT_RESTORED`、`HOST_SLOT_MAPPING_AMBIGUOUS` 时，取当时活动域和注册会话；无会话不排 C。前置降级还另记清波样本 | 同步改世界、Stage7 后分别排 C 意图与 H 保存，各自可被拒，未共用 R | F5 分别阻塞两写、切角、失租、恢复；核对原槽和新槽、域材料、钱包、流及再次进入是否重复 |
| [C 意图](../../src/core-sim/v4/itemization/sessionV41.ts#L132)：[背包批处理](../../src/ui-shell/controllers/v41MainInventoryController.ts#L1922)、[工坊](../../src/ui-shell/controllers/v41MainWorkshopController.ts#L1076)、升级、赎回 | 会话队列串行，按其坐标 CAS；切角排空。注册会话检查由各投影调用方负责 | 入队捕获令牌，CAS 前后复验；落盘后拒绝内存发布不等于回滚 | M02-02、M02-04、M02-05 读 C+V，比较版本、编译、UID；批处理逐笔重试要核对成功子集 |
| [V4 城镇重置](../../src/ui-shell/controllers/v4UiBridgeController.ts#L188) → [独立端口](../../src/core-sim/v4/hostSession/v4LiveSession.ts#L352) | 先替换活动域会话和世界，再按草稿坐标写 V4，不是 V41 意图 | [端口](../../src/main.ts#L36) 返回 CAS 结果，调用处未用返回值回滚 | M02-04 先核实 UI 可达性，再对照拒写、换角重开后 V4/C 与实战，不以返回 ok 为准 |
| [创建/切角](../../src/ui-shell/controllers/v41SanctuaryController.ts#L543)、[修复](../../src/ui-shell/controllers/v41SanctuaryController.ts#L713)、[删角/清域](../../src/ui-shell/controllers/v41SanctuaryController.ts#L857) | 切角用 epoch 和宿主槽 ID 在等待后丢弃旧结果；创建、修复、删除另有直接 CAS、deleteSlot、wipeAllSlots 和 H 保存，不共享一个事务 | 每笔受守卫约束，已完成的前序写不能据此撤回 | M02-02 仅隔离库中断，重查名册、创建时间、残留角色及同域/异域仓库 |
| [材料](../../src/core-sim/v4/hostSession/materialCrossStoreTxV42.ts#L309)、[秘境检查点/死亡](../../src/core-sim/v4/hostSession/realmEncounterTransactionV42.ts#L55) | [实时上下文](../../src/core-sim/v4/hostSession/realmLiveRuntimeV42.ts#L32) 比会话、角色、创建时间及导入代次；通用提交依赖调用方 `valid` | 提交前后验许可；成功后用候选替换宿主集合，旧槽引用可能失效 | M02-03/04 按 R 比支付、域账本、检查点、生命和冻结位；不要把旧槽引用当新值 |
| [离开、封时长](../../src/core-sim/v4/hostSession/offlineLiveRuntimeV42.ts#L87)、[逐波/批量、终止、流重同步](../../src/core-sim/v4/hostSession/offlineClaimV42.ts#L90)、[领取回写](../../src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts#L459) | 快照事务用实时上下文；领取投影前比会话、槽和导入代次。另有 [非快照角色意图](../../src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts#L180) 和 H 核销 | 领取前验权限；续快照时投影前再比捕获许可。中断按已提交前缀而非弹窗判断 | M02-03/05 对齐最后在线帧、离开、恢复、首个新帧与批次游标；覆盖暂停、切舞台、满仓、重复领取和移交 |
| [整档](../../src/ui-shell/controllers/v41SanctuaryController.ts#L1088) / [单角导入](../../src/ui-shell/controllers/singleArchiveV42.ts#L111) | 整档比操作范围和宿主快照；[单角](../../src/ui-shell/controllers/v41SanctuaryController.ts#L1601) 比活动会话。导入后旧对象不可作证 | 通过 `valid` 进入跨库协议；整档只在发布时替换角色和域仓记录 | M02-02 以 R 判可见性，重查导入前后角色集合、仓库和旧任务；区别于逐笔删除 |

所有故障样本按路线图记录 S0、S1、注入点、两次冷读差量。上述分支是取证位置，不新增缺陷等级，也不改变存档格式。
