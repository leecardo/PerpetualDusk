# V4.5 开发路线图：资产安全与定向重构

基线 `9eee2b6`（`4.4.0.16`）。范围、A01～A06、八条流程及缺陷定级见 [README](./README.md)。以下编号是可单独验收的工作包，不是已发布的版本号。已完成接收快照、[M01-01 测试接入和 M01-02 存档边界](#执行记录)、[M01-03 写入与依赖图](./WRITE-MAP.md)、[M01-04 基线复验](#m01-04-基线复验)、[M02-01](./ROADMAP.md#在线结算修复与矩阵复验)～[M02-05 交互与舞台](#m02-05-交互与舞台验收)（八条流程 24/24 格齐备）、[M03-01 事务与恢复](#m03-01-事务与恢复闭环)及 [M03-02 写入权与时钟](#m03-02-写入权与时钟复核)（实测 P0/P1 清零，M03-03/04 无触发条件不强制拆分）；**[M04 Web 候选验收](#m04-web-候选验收)及满仓修复已纳入封版范围，以合并提交的完整门禁为准。**

## M01 · 建立验证基线

| 编号 | 输入与动作 | 完成证据 |
| --- | --- | --- |
| M01-01 测试接入（A05） | 扩展 [门禁入口](../../scripts/v43/run_gates_v43.mjs)：拟用 `scripts/v45/test_v45_*.mjs` 放确定性测试；浏览器脚本单独注册到发布阶段，不混入 core。核对 fast 自动选择、显式分片、core、release 的实际清单及 [工程扫描范围](../../scripts/check_v4_code_hygiene.mjs)。 | 首个用例用本版新档完成保存、重开和账本比对。单跑与 core 均出现该脚本；临时使断言失败确认门禁返回非零，恢复后重跑。列出与原 88 套的差异及原因，不能只看总数。 |
| M01-02 存档边界（A01、A06） | 分类现有夹具：跨版本迁移、同版恢复、损坏拒绝、业务规则。历史兼容不作设计约束；混合用例改用本版生成的快照，保留非兼容性断言。 | 登记保留、替换、移除的具体断言及理由。无法识别的数据不当成新档写回；不批量关停旧目录测试。 |
| M01-03 写入与依赖图（A01～A04） | 从下图追到具体写点，区分类型依赖和运行时调用；为当前角色、地图、经验、金币、材料、装备 UID、随机数流和时间区间标注权威值、临时副本、写者、提交点、失效条件。 | 在本目录登记模块图、所有权表与事务时序；每个异步写点指出换角、失租、重开后的处理。无法确定的结论转 M02 用例。 |
| M01-04 基线复验（A05、A06） | 核对实际构建版本、Schema、门禁及统计入口。运行 `npm run verify:core`，对照接收快照，记录执行环境和未覆盖项。 | A01～A06 均有代码位置、结论或待验证编号；测试增减可解释，基线失败不得混入后续重构。 |

### 在线主路径（[完整写点、所有权与事务时序](./WRITE-MAP.md)）

```text
main.ts → UI 事件 / 舞台驱动 → shellLiveCombatDriverV4（内存推进）
  → dispatchOnlineWaveSettlementV42
    ├─ 常规 → commitOnlineWaveCrossStoreV42 → commitCrossStoreV42
    │          查已有回执 → 准备意图 → 暂存宿主并回读 → 发布意图
    └─ 无法安全跨库 → 拒绝分写，回退本波进度，恢复存储后重新进入
重开 → resolveHostV42 + 事务回执 → 核对宿主、角色、同域仓库
```

定位：[清波与派发](../../src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts#L229) · [队列与降级](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts) · [在线提交](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L421) · [恢复与发布](../../src/storage-adapter/v41/crossStoreV42.ts#L115)。材料事务也调用 [同一跨库提交](../../src/core-sim/v4/hostSession/materialCrossStoreTxV42.ts#L316)，修改共享路径时必须一起回归。

## M02 · 先复现，再决定改哪里

**前置**：M01 门禁接入和写点定位完成。仅使用隔离数据库、临时浏览器配置和本版生成的测试档。固定种子、输入与时钟，先记录未提交状态 S0 和正常提交一次的 S1。故障后销毁会话，从持久层连续重开两次；不能复用内存对象证明恢复成功。

### M02-01 在线结算故障矩阵（A01，流程 02、03、07）

| 用例 | 操作 | 判定 |
| --- | --- | --- |
| F1 排队 | 阻塞第一波提交，连清第二波；分别换角色、移交租约后释放队列。 | 新角色无旧账，旧任务不能使用新租约，后续合法结算可继续。 |
| F2 发布前 | 在 `applyIntent(..., false, ...)` 后、宿主暂存后分别中断；另测回读失败。 | 恢复为一致的 S0 或有有效发布证据的 S1，不能出现进度已推进而奖励丢失的混合状态。 |
| F3 发布后 | 发布成功但丢弃响应，使用原事务 ID 重试，再重开。 | 仅有一次有效入账；经验、金币、材料、装备 UID、进度及随机数流与 S1 相同。 |
| F4 满仓 | 从 499 件到 500 件，继续触发掉落，清理后再战。 | 记录本波产物去向；按规则停止或返营，无静默丢件、重复产物或队列锁死。 |
| F5 降级 | 分别模拟宿主未恢复、槽位映射不明确，恢复存储后重新进入。 | 不向未知角色写入；能解释奖励归属、恢复动作和重试结果，不能二次发奖。 |

每次保存：提交号、用例、种子、域/槽位、租约、事务 ID、注入点、回执、提交前后版本、两次读档差量。优先在测试适配器控制中断，不给生产流程添加调试开关。

### M02-02～05 八条流程补证

F1～F5 后按下表补齐 [流程矩阵](./README.md)；每条流程分别登记正常、异常、恢复三列，共 24 格。可引用同一用例，不得用一次成功覆盖三类结论。

| 工作包 | 流程 | 验证与复用入口 |
| --- | --- | --- |
| M02-02 身份与存储 | 01、03 | 用 [租约场景](../../scripts/v41/test_v41_tab_lease_preemption.mjs) 和 [Chromium 租约测试](../../scripts/v41/verify_v41_browser_tab_lease.mjs) 验证双开、接管、旧页恢复、冲突写入；同域共享、异域隔离，重开后 UID 唯一。 |
| M02-03 战斗与时钟 | 02、04、07 | 固定输入重放、首领掉线和专家归档；对照 [离线核销](../../scripts/v41/test_v41_offline_claim_safety.mjs)，覆盖暂停、后台、恢复、满仓和重复领取，核对在线帧与离线区间无重叠。 |
| M02-04 构筑与经济 | 05、06 | 换装、洗点、切专精后比较编译结果与实战；陈旧报价、缺料、跨目标确认、批量合成中断都不得部分扣款。重开核对装备和材料。 |
| M02-05 交互与舞台 | 08 | 三种舞台反复切换、战败整备返回重战、追猎取消、筛选后批量部分失败；验证单次点击仅执行一次，500 件仓库不逐件完整编译。 |

**退出**：每格有证据或明确阻塞原因。复现 P0/P1 可立即转 M03 修复，之后返回补齐；未验证项不能判通过。仅有目录耦合或文件偏大不登记为功能故障。

## M03 · 按根因修复，限制重构范围

按下列优先级选取 M02 有证据的任务。每次只处理一个根因，先保留失败用例，再提交最小修复。没有触发条件时记录不改的依据。

| 顺序 | 触发条件 | 改动范围与验收 |
| --- | --- | --- |
| M03-01 事务与恢复 | F1～F5 或离线、工坊出现丢失、重复、错槽、半提交 | 在派发、提交或恢复的实际失效点修复；跑原用例、相邻中断点和共享事务调用者，分别核对两次重开。 |
| M03-02 写入权与时钟 | 失租仍写、旧响应覆盖新角色、重复推进或重复绑定 | 根据所有权表收口写入口或停止旧驱动；回放换角、接管和前后台序列，核对账本和帧数。 |
| M03-03 计算与编排 | 纯计算依赖 DOM、真实存储或系统时间，或同一规则多处实现且结果不一致 | 仅分离受影响的计算与会话编排；固定输入在无浏览器环境复现，面板与实战同口径，不借机改数值。 |
| M03-04 控制器与门禁 | 大文件内存在重复事件、重复提交、难以隔离测试或明确性能回退 | 优先检查 `eventRouter`、`stageBridge`、行囊和圣典总控。按职责切出可独立验证的部分，比较前后事件次数、编译次数及受限文件指标。 |

**每片验证**：专项单跑 → `npm run verify:fast` → 合并前 `npm run verify:core`。浏览器相关改动另跑对应 Chromium 场景。登记复现提交、修复提交、前后结果和回退步骤。失败时撤回该片实现，保留复现证据；格式变化用隔离快照重建环境，不用旧程序覆盖新档。

## M04 · Web 封版

1. **M04-01 候选核对**：同一提交核对四处版本、根 README、变更记录、架构图及 Beta 存档提示。确认统计脚本和浏览器清单包含本版必测项。
2. **M04-02 完整发布**：运行 `npm run verify:release`，记录标准构建、单文件构建、确定性、统计与 Chromium 各阶段结果。要求退出码 0、`skipped=0`、`l4ReleaseReady=true`。`--no-browser` 只能用于排查。两个 Web 产物分别执行启动、新建、保存、重开冒烟。
3. **M04-03 浏览器专项**：真实 Chromium 同源双标签，A 持有、B 接管、A 恢复并尝试写入，重开核对只有有效持有者提交；在 360×800 和 390×844 CSS 像素下走战败补抗、镶嵌、返回重战、追猎取消及批量整理。目标可见可点、弹层可退出、取消不改进度、一次点击不重复提交。记录浏览器版本、视口、步骤与结果；门禁未覆盖的场景另附证据。
4. **M04-04 放行决定**：F1～F5 与 24 格均有结论，P0/P1 清零，高风险无未验项。P2/P3 注明原因、负责人和复查节点。分别列出手机真机、Tauri 等其他宿主未验证范围。缺必测证据则暂缓放行；变更候选提交后复跑受影响场景与完整门禁。

## 执行记录

从 M01-01 开始按下表追加结果，测试产物用相对路径引用，不记录真实存档或凭据。失败与复验分行保留；缺陷详情按 README 第 5 节登记。

| 工作包 | 提交 | 命令或步骤 | 结果与证据 | 下一步 |
| --- | --- | --- | --- | --- |
| 接收快照 | `9eee2b6` | `npm run verify:core`、`npm run check:v4-hygiene` | 88/88；410 文件 0 违规，见 README 第 1 节 | M01-01；不代表发布通过 |
| M01-01 负向验证 | `8896764` + 工作区 | 临时把新用例奥尘预期 150 改为 151，`npm run verify:fast` | 仅 V45 失败（实际 150），退出码 1 | 恢复断言 |
| M01-01 恢复 | 同上 | `node scripts/v45/test_v45_01_save_reopen.mjs`、`npm run verify:fast`、`npm run verify:fast -- --shard=01` | 单跑通过；自动 4/4、分片 5/5，均含新用例 | core |
| M01-01 core 首跑 | 同上 | `npm run verify:core`（4 workers） | 88/89；仅 V41 M4 单核吞吐 138,940 FPS < 150,000 | 单跑对照 |
| M01-01 吞吐单跑 | 同上 | `PD_NO_TRACKED_REPORT_WRITE=1 node scripts/v41/test_v41_m4_release_gate.mjs` | 243,552 FPS，通过 | 原配置复验 |
| M01-01 core 复跑 | 同上 | `npm run verify:core`（4 workers） | 88/89；仍仅 M4 失败，149,547 FPS | 隔离计时套件，不改阈值 |
| M01-01 core 验收 | `8896764` + 调度调整 | `npm run verify:core`（Node v26.14.0） | 89/89，337.73 秒，类型检查通过，受跟踪文件零变更；`npm run check:v4-hygiene` 411 文件 0 违规 | M01-02 |
| M01-02 误写复现 | `e27de9b` + 新用例 | `node scripts/v45/test_v45_02_save_boundary.mjs`；隔离双库探针 | 空串触发 1 次初始化写入；缺指针但有数据时 `expectedRev: 0` 返回 `COMMITTED` | 收紧空档判定 |
| M01-02 恢复回归 | 同上 + 首次修复 | `node scripts/v42/test_v42_13_bundle_archive.mjs` | 暂存写成 `{}` 后误报 `UNSUPPORTED_ROLLING_SCHEMA`，阻断有效副本恢复 | 区分残缺副本与显式异版 |
| M01-02 整档复验 | 同上 + 修正 | 单跑 V42-13、V43-08、V44-07、V45-02 | 全通过；发布前中断仍恢复上次提交 | 补测 IDB 外层记录 |
| M01-02 IDB 复现 | 同上 + IDB 用例 | 模拟 IDB 写入未知结构，再读滚动缓冲 | 误报 `CONFIRMED_EMPTY` | 区分键缺失和记录损坏 |
| M01-02 验收 | `e27de9b` + 工作区 | V45-02 单跑、`npm run verify:fast -- --shard=02`、`npm run verify:core` | 分片 5/5；core 90/90（原 89 套均保留），335.57 秒，类型检查通过，受跟踪文件零变更；卫生扫描 412 文件 0 违规 | M01-03；未跑真实浏览器或 release |
| M01-03 写入与依赖图 | `f31dc79` | 从时钟和 UI 追到宿主、角色、域仓及回执，核对恢复入口 | [模块图、8 类状态、事务时序与异步写点](./WRITE-MAP.md)；清波先推进、宿主延后取快照、降级分写列入 F1～F5，未判故障 | M01-04；并发与恢复实测留 M02 |
| M01-04 探针首跑 | `0b85330` + 探针 | 连清路点第 4、5 波 | 探针误把循环后的第 1 波断言为第 6 波（`1 !== 6`） | 改测同周期第 2、3 波 |
| M01-04 core 首跑 | `0b85330` | `npm run verify:core` | 90 套通过，末尾零写入断言失败；运行中新增了未跟踪的探针，[摘要](../../scripts/v43/run_gates_v43.mjs#L249)递归包含整个 scripts 目录 | 停止并行编辑，原门禁复跑 |
| M01-04 专项复验 | `0b85330` + 工作区 | `node scripts/v45/probe_online_wave_baseline.mjs` | 9 组隔离实测；连清中间点、降级拒写两方向均 `DIVERGED`；换 ID 和原 ID 重放均未见重复入账，详见下节 | WAVE-01～03 转 M02-01 |
| M01-04 基线验收 | 同上 | 双构建、`npm run verify:core` | 产物均为 `4.4.0.16`；90/90，355.70 秒，类型检查通过，摘要零变化；卫生扫描 413 文件 0 违规 | M02-01；不代表发布通过 |
| M02-01 修复复验 | `f36bfd9` → `1e3102a` | M01-04 探针、fast | 9 组通过；WAVE-01 首次发布等于 S1，WAVE-02 降级均等于 S0 | 扩展矩阵 |
| M02-01 专项首跑 | `1e3102a` + 工作区 | 矩阵、卫生 | 误判装备入包而非自动入仓，满仓提前返回无第三条回执查询；探针函数超限 | 按 UID 核仓、分离注入与夹具 |
| M02-01 专项复验 | 同上 | F1～F5、fast | 通过，新增 1 套；卫生 415 文件 0 违规 | core |
| M02-01 core 首跑 | 同上 | 核心门禁、救护单跑 | 救护 VM 缺 structuredClone，232/235；换存档复制后 233/235，百波与回购依赖旧分写；双库初次建档因 branchChoice=null 被拒 | 测试建档用合法 none，保留扣费、升级、逐波水位和唯一发布断言 |
| M02-01 验收 | `5788b84` + 矩阵 | fast、core | fast 5 套及类型检查通过；core 91/91，339.26 秒，4 workers，摘要零变化；含百波和回购 | M02-02，未跑 release 或真实 Chromium |
| M02-02 真机强杀排查 | `20a7346` + 工作区 | `test:v41-browser-lease -- --json`、独立诊断 | 确认重开获取 `ACTIVE` 后 `restartLoopTimer` 自动续领持有单飞锁，手动领取按 `in_flight` 拒绝属正常互斥；补 `verifyCrashRecoverySettlement` 校验唯一结算者与排干后幂等 | 补齐冲突写/共享仓/UID/回执测试 |
| M02-02 专项首跑 | 同上 + V45-04 | `node scripts/v45/test_v45_04_identity_and_storage.mjs` | 复现 `SWITCH-01`（切至已有角色 B 未落盘活动槽，材料跨库提交将 `cr.activeSlotId` 回写为旧角色 A）；并确认回执篡改/缺失按 `CROSS_STORE_RECOVERY_FAILED` fail-closed | 修复 `SWITCH-01` 并复验 |
| M02-02 验收 | `20a7346` + 工作区 | V45-04、双构建、`test:v41-browser-lease -- --json`、fast、core | V45-04、TL-01～14、V43-13/18/21 通过；双构建及 `Chrome/148.0.7778.0` 租约套全绿（含强杀、390px、单文件）；fast 47.80 秒通过；core 92/92，351.57 秒，4 workers，类型检查通过，摘要零变化；卫生 416 文件 0 违规 | M02-03；未跑完整 release、Firefox/WebKit 或 Tauri |
| M02-03 专项复现 | `2ff921e` + V45-05 | `node scripts/v45/test_v45_05_combat_clock_and_endgame.mjs` | 确定性重放、时钟累积器、在线/离线无重叠及普通阵亡重战均通过；复现 P0 `EXPERT-01`（专家常规战斗阵亡后宿主 `isFallenHardcore=true`，但 V4.1 `expertPermadeathFrozen` 仍为 `false`、`runtime.life>0`） | 接入 `freezeExpertPermadeath` 并对齐 `life=0` |
| M02-03 验收 | `2ff921e` + 工作区 | V45-05、离线/秘境/战报回归、fast、core | V45-05、`test_v41_offline_claim_safety`（5/5）、`test_v42_11`/`12` 及 recovery、`test_v43_16`、`test_v44_04` 全绿；fast 12.40 秒通过；core 93/93，354.17 秒，4 workers，类型检查通过，摘要零变化；卫生 417 文件 0 违规 | M02-04；未跑完整 release 或新增浏览器专项 |
| M02-04 专项复现 | `1bd66f1` + V45-06 | `node scripts/v45/test_v45_06_build_and_economy.mjs` | 核实 `#btnV4OpenTownRespecModal` UI 可达，并复现 P1 `RESPEC-01`（`V4LiveRuntimeSession.commitTownBuildUpdate` 在 `writeEnvelopeCas` 返回 `{ ok: false }` 时仍提前改写内存会话/世界并返回 `ok: true`） | 先验 CAS 成功再更新内存状态 |
| M02-04 验收 | `1bd66f1` + 工作区 | V45-06、构筑/工坊/经济回归、fast、core | V45-06、`v41-m3-workshop`、`v43-06`、`v44-01/03/10/11/12` 全绿；fast 12.70 秒通过；core 94/94，347.50 秒，4 workers，类型检查通过，摘要零变化；卫生 418 文件 0 违规 | M02-05；未跑完整 release 或浏览器专项 |
| M02-05 验收 | `090f4f1` + 工作区 | V45-07、`v44-09/16`、`v43-18`、fast、core | V45-07（3.20 秒）、`v44-09/16`、`v43-18` 全绿；fast 14.77 秒通过；core 95/95，346.13 秒，4 workers，类型检查通过，摘要零变化；卫生 419 文件 0 违规 | M03-01 事务与恢复收口 |
| M03-01 专项复现 | `8fe70d1` + V45-08 | `node scripts/v45/test_v45_08_m03_01_tx_and_recovery.mjs` | 复现 P1 `WAVE-03A`（499→500 满仓波丢发布响应后同 ID 重放被预检误拒 `STASH_CAPACITY_FULL`）与 P0 `EXPERT-02`（专家常规阵亡两步分写在 `prepare`/`host`/`publish` 切点产生宿主与 V4.1 裂脑）；补验 `WAVE-03B` 发布与回执同时失联及孤立 `pending` 回执恢复 | 延后满仓校验至查回执后、升级专家阵亡为单事务原子提交 |
| M03-01 验收 | `8fe70d1` + 工作区 | V45-08/03/04/05、探针、共享 `commitCrossStoreV42` 调用者（V42-08/11/12/13）、fast、core | 全部专项与共享调用者全绿（每个检查点两次独立冷读零差量）；fast 13.18 秒通过；core 96/96，344.05 秒，4 workers，类型检查通过，摘要零变化；卫生 421 文件 0 违规 | M03-02 写入权与时钟复核 |
| M03-02 专项复现 | `6f769d4` + V45-09 | `node scripts/v45/test_v45_09_m03_02_ownership_and_clock.mjs` | 复现 P1 `CLOCK-01`（`document.hidden=true` 时 `renderLoop` 仍推进 4 帧且后台返回泄漏 5 帧幽灵追帧、缺失 `Stage8Runtime.stopAntiThrottleClock`）、P1 `CLOCK-02`（`bindStage8Events` 重复绑定 `visibilitychange`）与 P1 `OWNER-01`（切角异步窗口期普通域满仓把专家角色逐回 `d0_camp` 且允许越槽入库/离线/离场异常） | 收口对齐会话与隐藏时钟边界 |
| M03-02 验收 | `6f769d4` + 工作区 | V45-09/04/05/07、TL-01～14、V41 离线、V43-13、fast、双构建、`test:v41-browser-lease -- --json`、core | 8 组专项全绿；fast 41.69 秒通过；双构建（8.96s / 9.97s）及 `Chrome/148.0.7778.0` 租约/离线/BFCache/强杀/390px/单文件全绿；core 97/97，345.41 秒，4 workers，类型检查通过，摘要零变化；卫生 422 文件 0 违规 | M04 Web 封版（M03 全部实测根因清零） |

### M01-01 清单核对

- [新增用例](../../scripts/v45/test_v45_01_save_reopen.mjs)复用本版生成的隔离新档（模拟 IDB、滚动缓冲，种子 4208），合成恐惧之钥后核对提交回执、宿主时间、角色修订号、钱包（奥尘 300 → 150）、材料账本（钥匙 +1）和随机流；两次新建适配器读回一致。不是浏览器或中断恢复证明。
- [门禁](../../scripts/v43/run_gates_v43.mjs)自动 fast 优先取文件名排序最后一套 V45，再按变更选测，仍限 5 套。本次还有 V43-01、V44-15/16。分片 01 为 V42 p0 baseline/storage 和 V43/44/45 各自的 01；检查 01～12 选择结果，只有 01 命中新用例，其余分片未实跑。
- 将 core 通过路径与 `9eee2b6` 静态清单及当时 V43/V44 文件逐项比较：V4/V41/V42/V43/V44 分别保留 11/19/17/25/16，无删除或替换；仅增加 V45-01。M4 按墙钟计时，现先单跑，余下 88 套并发，避免同池争用；外部负载仍可能影响读数。
- release 仅核对清单：A 双构建及图集检查，B 与 core 共用 89 套及调度，C 统计 3 套，D Chromium 10 套，E 产物校验。浏览器脚本单独登记 `BROWSER_SUITES`；在内存中临时登记新用例，确认自动、分片 01 和 core 均排除它。未执行完整 release。
- [工程扫描](../../scripts/check_v4_code_hygiene.mjs)报告逐路径确认新增 V45 脚本，无新豁免。范围是 `src/core-sim/v4`、`src/storage-adapter/{v4,v41}` 的 TS/TSX，`scripts/{v4,v41,v42,v43,v44,v45}` 的 JS/MJS 和扫描器自身，不覆盖整个 `src/`。

### M01-02 存档边界与断言取舍

按输入和断言分类，不按目录版本或 `legacy` 字样删测。应用仍为 `4.4.0.16`，宿主滚动缓冲 Schema `4`，角色 Schema `4.1.0`；不增迁移、双写或新格式。

| 分类 | 用例及处置 | 断言与理由 |
| --- | --- | --- |
| 跨版本迁移 | [V42-13](../../scripts/v42/test_v42_13_bundle_archive.mjs) 移除旧形状导入成功要求 | 不再刻意剥掉角色创建时间、波次、领域及离线字段并要求波次和遭遇仍为 `undefined`。保留本版整档三次冷读全量相等、仅领域无角色、重复导入与中断恢复。 |
| 同版恢复 | [V43-08](../../scripts/v43/test_v43_08_overflow_curves.mjs) 替换历史越界值；[V43-07](../../scripts/v43/test_v43_07_affix_catalog_94.mjs) 保留 | `0.48` 改为当前 T5 区间内的 `0.27`，核对读回比例、载荷哈希、离线指纹。V43-07 已用本版新档和当前词缀生成单码与整档，保留词缀、指纹和 RNG 抽取次数。 |
| 同版恢复及业务规则 | [V44-07](../../scripts/v44/test_v44_07_dual_balance_matrix_and_saves.mjs) 替换 `OldSave A～H` 直接注入 | 本版新档封装、JSON 读回并校验哈希后核对构筑和钱包；保留 T 点数边界、献祭、替换、召唤、软技能、转化、45 帧战斗、洗点守恒及专家阵亡禁写，不证明历史兼容。 |
| 损坏拒绝 | 保留 V4 P1A、V41 M4、V42-13；新增 [V45-02](../../scripts/v45/test_v45_02_save_boundary.mjs) | 拒绝旧前缀、篡改、错域和断链；V41 M4 宿主夹具补当前 Schema。V42-13 增加重算校验值的未知 Schema，导入失败后双库不变。V45-02 检查启动零写、真空档、坏副本回退、异版阻断、角色及仓库只读与 CAS 无写计划。 |
| 业务规则 | 保留 [V41 容量](../../scripts/v41/test_equipment_quality_and_capacity.mjs)、[V43-04](../../scripts/v43/test_v43_04_transmute_42.mjs)、[V43-15](../../scripts/v43/test_v43_15_campfire_roster_and_codex_wiki.mjs)、V44-05 | 超容不截断、非法副手不生效且可卸下、重复槽位只高亮一个、T=0 仍可献祭，均是本版构造的边界状态，不要求加载旧格式。 |

**缺陷登记**（隔离夹具，非玩家数据；证据见上表 V45-02 与 core）：

- SAVE-01｜`e27de9b`｜已关闭｜P0｜`readRollingBankV4` → `loadRollingBufferDetailed` → `tryRestoreRollingBuffersV4` → `runChronicleInitWithLeaseV4`｜未知 IDB 记录、空串或假值被判空，触发新档写入；应拒绝｜V45-02｜M01-02 执行者｜复验零写；显式异版不被另一缓冲覆盖，同版损坏仍可回退。
- SAVE-02｜`e27de9b`｜已关闭｜P0｜`evaluateDualBankLoadV4/V41`、`evaluateDomainVaultLoadV43` → CAS｜有数据无活动指针或活动库为空串，原可按新档提交；应只读｜V45-02｜M01-02 执行者｜复验 `READONLY_RECOVERY_BLOCKED`，角色与仓库均无下一条写入记录。

### M01-04 基线复验

`0b85330` + 测试工作区，Linux aarch64、Node v26.14.0、npm 11.21.3、4 workers。相对 `9eee2b6`，`src/` 仍 347 个 TS/TSX，103,853 行（+12，M01-02 的 core-sim +4、storage-adapter +8）；前五大文件未变。

| 评估项 | 复核证据与边界 |
| --- | --- |
| A01 在线结算 | 下表为派发边界实测。M02-01 仍须补齐 F1～F5，包括销毁会话、换角、失租、满仓及恢复后再战。 |
| A02 状态所有权 | [八类状态及异步写点](./WRITE-MAP.md)已定位。双写的不一致见 WAVE-02；[启动装配](../../src/main.ts#L100)的跨页与身份隔离留 M02-02。 |
| A03 模块边界 | [在线事务](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L421)运行时调用适配器，不是类型引用；不能由此断定纯计算依赖存储。M02-03 固定输入重放。 |
| A04 时钟 | [推进源切换](../../src/ui-shell/controllers/eventRouter.ts#L193)尚未做后台、恢复及离线区间对账，留 M02-03、M02-05。 |
| A05 门禁 | core 各目录 V4/V41/V42/V43/V44/V45 为 11/19/17/25/16/2；88 套全保留，新增保存重开与存档边界。实扫 410 → 413，增加上述两套及手动探针，无新增豁免。探针不是 `test_v45_*`，不把已知故障算作通过。 |
| A06 版本 | `package.json`、锁文件、[版本回退](../../src/releaseVersion.ts#L9)、Tauri 均 `4.4.0.16`。无环境覆盖；临时目录分别运行 `npm run build -- --outDir <web>`、`BUILD_TARGET=singlefile npm run build -- --outDir <single>`，两份产物的 `RAW_RELEASE_VERSION` 均为 `4.4.0.16`，Web 有大块警告。[战斗快照](../../src/core-sim/v4/runtime/battleWorld.ts#L349) `4.0.0`、[滚动宿主](../../src/core-sim/v4/hostSession/shellArchiveCodecV4.ts#L256) `4`、[角色库](../../src/storage-adapter/v41/typesV41.ts#L10) `PerpetualDuskChronicleDB_v41` / `4.1.0`；[根 README](../../README.md#L5) 仍写 `4.2.0-10`，M04-01 纠正。 |

[release C](../../scripts/v43/run_gates_v43.mjs#L82) 的 MF 经济、[双矩阵 A 1080 / B 648](../../scripts/v41/benchmark_v41_balance_matrix.mjs#L238)、M16/crash 仅核对入口。core 的 [V44-07](../../scripts/v44/test_v44_07_dual_balance_matrix_and_saves.mjs#L191) 只查既有报告并跑 B 子集。未跑完整 release、三套统计、10 套 Chromium、手机或 Tauri，未重写统计报告。

#### 三项风险复验（非放行测试）

[探针](../../scripts/v45/probe_online_wave_baseline.mjs)用模拟 IDB、种子 4208、`normal/v41_normal_slot_1`（宿主 `slot_sc_1`，创建时间 8800），地狱苦痛 3、`wp_a1_pit`。按[驱动](../../src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts#L206)的未升级分支调用经验函数、推进路点并真实派发，不跑刷怪、UI 或完整战斗帧。每个截面新建适配器连续冷读两次；事务 ID 下列前 8 位，完整值由脚本输出。初始 `savedAt=100`、经验 0、下一波 2、角色 rev 1、领取水位 0、金币 50,000。

| 注入与对照 | 冷读：经验 / 下一波 / rev / 水位 / 金币 | 回执及判读 |
| --- | --- | --- |
| 正常一波 S1 | 706 / 3 / 2 / 1 / 51,053 | `9389517d` committed，宿主 101 |
| 连清两波，第一笔发布后、返回前读取 | **1,412 / 4 / 2 / 1 / 51,053** | 仅 `8d85588d` 发布，宿主 101；钱包、背包和 RNG 等于 S1。放行第二笔 `4e5c6eaa` 后宿主 102，角色 rev 3、水位 2、金币 52,111。未模拟进程被杀。 |
| 撤销跨库适配器注册，保留角色 CAS；另测两个宿主槽映射同一角色 | 两组均 706 / 3 / 2 / 1 / 51,053 | 均无共同回执；映射不唯一仍发奖，不据此认定已串档。 |
| 同上撤销注册，分别拒绝宿主或角色 | 宿主拒写 **0 / 2 / 2 / 1 / 51,053**；角色拒写 **706 / 3 / 1 / 0 / 50,000** | 均无共同回执；角色侧钱包、背包、RNG 分别等于降级成功、初始对照。 |
| CRC 漂移；另在暂存后、发布前注入版本冲突 | 均等于 S1 | `c7bb0318` 无记录 → `2fc36eb7` committed；`8806ba71` pending → 新 ID `b0ab1b01` committed。旧 pending 仍在。 |
| 发布后丢响应，回读回执，再按原批次及序号重放 | 等于 S1，含材料、钱包、背包、RNG | 仅 `5bb20493` committed，返回 `idempotentReplay`；与换 ID 自愈不同。 |

- WAVE-01｜`0b85330`｜已确认｜P1 状态不同步｜[构建宿主快照](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L315)读取后续波次的实时槽位｜连清第一笔应为 S1，实为两波进度一波奖励｜探针 `burst`｜M01-04 执行者｜F1/F2 验证中断后是否永久少奖，若确认丢失升 P0。
- WAVE-02｜`0b85330`｜已确认｜P0 资产半提交｜[降级派发](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L77) → [角色独立写入](../../src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L507)与宿主保存｜单边拒写应同进同退，实测可只推进或只领奖｜探针 `fallback-no-*`｜M01-04 执行者｜F5 追踪恢复与归属，M03-01 修复。
- WAVE-03｜`0b85330`｜已关闭｜P2 恢复覆盖缺口｜[并发自愈](../../src/core-sim/v4/hostSession/onlineWaveDispatchV42.ts#L152) → [发布回查](../../src/storage-adapter/v41/crossStoreV42.ts#L132)｜应只入账一次，本次符合；换 ID 留 pending 不等于重复发奖｜探针 `publish-conflict`、`lost-ack` 及 M03-01 [V45-08](../../scripts/v45/test_v45_08_m03_01_tx_and_recovery.mjs)｜M01-04 / M03-01 执行者｜已由 M03-01 补齐 `WAVE-03A`（满仓重放缺陷修复）与 `WAVE-03B`（回执失联、跨会话同 ID 重试与孤立 `pending` 恢复），见下节。

### 在线结算修复与矩阵复验

基线 `f36bfd9`，修复 `1e3102a`、`5788b84`。WAVE-01 按槽排队，发布只取本波进度，独立宿主保存只取已提交进度；失败撤销未发布链。WAVE-02 移除无共同回执的分写，捕获派发时租约并核对角色和适配器。两项已复验。回退时在隔离分支逆序撤销两笔修复，使用基线探针和新建测试档，不覆盖现有档。

运行 `node scripts/v45/test_v45_03_online_wave_matrix.mjs`。沿用上节种子、角色、逻辑时钟与输入，额外预推进 lootAndForge 6 次，确保 S1 有真实装备。租约代次默认 1。每个截面两次新适配器冷读差量均为零，比较宿主时间、经验、波次、周期、材料、角色版本、领取水位、钱包、背包、域仓和 RNG。下列 ID 为前缀，完整 ID 由脚本输出。S0 → S1：宿主 100→101、经验 0→706、下一波 2→3、rev 1→2、水位 0→1、金币 50000→51053，装备自动入仓。

| 用例 | 注入、回执与恢复 |
| --- | --- |
| 对照 | `0ab07750` committed；连清首笔 `8c4066b4` 发布截面等于 S1，第二笔后水位 2。 |
| F1 | 第一笔 pending 后连清，切到 expert/v41_expert_slot_1 或租约 1→2 再放行。`e36d71ea`、`1d443103` pending，旧角 S0、新角无变化；合法重试 `f22ea6f6`、`155ea581` committed，各等于 S1。 |
| F2 | pending 后 `06525daf`、宿主暂存后 `39db6e86`、暂存回读失败 `0d893d02` 均仅 pending，恢复 S0。 |
| F3 | 丢发布响应后新角色会话按同批次、序号重放 `f49cbea8`，仅一次 committed，重放前后均 S1。 |
| F4 | 包 48、仓 499，`26509242` committed 后仓 500，原 UID 全保留；再清返营，无新回执或奖励。测试 CAS 移除 stash_0 再战，`389da4ed` committed，rev 4、水位 2、经验 1412、下一波 4、金币 52116，UID 无重复。 |
| F5 | 宿主未恢复、映射不唯一均无回执、不发奖，恢复 S0；恢复读取或还原唯一映射后重新清波 `962eb23f`、`581d43fe` committed，各等于 S1。 |

边界：派发级模拟 IDB 与租约，不等于真实强杀、多页或 UI 清仓。WAVE-03 的换 ID 自愈仍可留 pending；F3 验证的是发布响应丢失后回执可读，未覆盖发布与回执读取同时失联。

### M02-02 身份与存储验收

在 `20a7346` 基础上补齐真机强杀恢复单飞校验（[verify_v41_browser_tab_lease.mjs](../../scripts/v41/verify_v41_browser_tab_lease.mjs#L209)）与隔离确定性套（[test_v45_04_identity_and_storage.mjs](../../scripts/v45/test_v45_04_identity_and_storage.mjs)），并修复实测复现的 `SWITCH-01` 切角活动槽回退缺陷。每次故障后均销毁旧适配器连续冷读两次，且同时核对底层原始 IDB 键值与合并视图。

| 流程 | 正常 | 异常 | 恢复 |
| --- | --- | --- | --- |
| 01 启动与换角 | [TL-01/07](../../scripts/v41/test_v41_tab_lease_preemption.mjs)、[Chromium 148](../../scripts/v41/verify_v41_browser_tab_lease.mjs)（`multiTab`、`mobile390` 390×844 无横滚、`file://` 单文件 `full` 租约建角读写导入）、[V45-04](../../scripts/v45/test_v45_04_identity_and_storage.mjs) 启动建角切角两次冷读一致。 | TL-03 失租/待命拒写、TL-08 竞态去重；Chromium 次页 `STANDBY` 未初始化、BFCache 竞争驱逐回 `STANDBY` 且零时钟；V45-04 CAS `STALE_REV`、失租 `LEASE_CONTENTION` 与宿主拒写、跨库 `hostRevision`/`expectedHash` 冲突、换角旧请求延迟返回不覆盖新角、删建同槽 `createdLogicalMs` 不匹配拒写；[V43-13](../../scripts/v43/test_v43_13_playtest_toast_campfire_8a.mjs) 陈旧切角丢弃。 | Chromium 接管后原页 `SUSPENDED` 新页 `ACTIVE` 账本一致；BFCache 单人 `persisted=true` 恢复；`Page.crash` 强杀重开自动释锁，`restartLoopTimer` 自动续领单飞排干剩余 3 波（并发手动领按 `in_flight` 拒绝，最终 `claimWatermark` +3、`waves=6`、`done=1`、`remainingSec=0`、`failure=null`，二次手动领返回 `nothing_to_claim`）；V45-04 换主与切角后两次冷读仅有效持有者落盘且 `activeSlotId` 保持新角。 |
| 03 存档与仓库 | [V45-04](../../scripts/v45/test_v45_04_identity_and_storage.mjs) 普通域两角共享 `vault43:local_pioneer:normal:shared`，专家域隔离于 `vault43:local_pioneer:expert:shared`，槽位原记录仅存 `vaultSha256` 指针不内联 `stash`；甲存乙取、冷重开各自掉落并回存，原始记录与合并视图核对 6 件装备全局 UID 唯一、零重叠、`itemSequence` 单调不降；[V43-18](../../scripts/v43/test_v43_18_performance_vault_and_preempt.mjs)、[V43-21](../../scripts/v43/test_v43_21_item_conservation_regression.mjs) 通过。 | V45-04 槽位主 Bank 篡改与共享域仓主 Bank 篡改（`VAULT_ITEMS_HASH_TAMPERED`）均转 `READONLY_RECOVERY` 且 CAS `READONLY_RECOVERY_BLOCKED` 不清仓；跨库发布失败后回执篡改或缺失时 `resolveHostV42` 拒识且 `tryRestoreRollingBuffersV4` 按 `CROSS_STORE_RECOVERY_FAILED` fail-closed；同 `transactionId` 异载荷报 `事务 ID 载荷冲突`；[V45-02](../../scripts/v45/test_v45_02_save_boundary.mjs)、[V42-13](../../scripts/v42/test_v42_13_bundle_archive.mjs) 通过。 | V45-04 槽位损坏与域仓损坏经 `restoreVerifiedBackup` 分别从有效备份 Bank 恢复，两次冷读装备与 UID 一致；跨库 `pending` 暂存忽略并回退 S0，回执可读后合法提交推进至 S1 且两次冷读一致；[V42-13](../../scripts/v42/test_v42_13_bundle_archive.mjs) 整档导入中断仅 `committed` 回执可见。 |

**缺陷登记**：

- SWITCH-01｜`20a7346`｜已关闭｜P1 状态不同步｜[buildPreparedTxV42](../../src/core-sim/v4/hostSession/materialCrossStoreTxV42.ts#L207) 与 [switchOrSyncActiveHostSlotToV41](../../src/ui-shell/controllers/v41SanctuaryController.ts#L694)｜切到已有角色 B 时宿主盘面未更新 `activeSlotId`，随后 B 执行材料跨库事务复制旧盘面 `activeSlotId` 并在 `syncHostHandleFromBundleV42` 中将 `cr.activeSlotId` 回写为旧角色 A｜预期切角并提交后内存与盘面均保持角色 B，实测回退为 `slot_sc_1`｜V45-04、TL-01～14、fast、core 92/92、`Chrome/148.0.7778.0` 租约套｜M02-02 执行者｜`buildPreparedTxV42` 保留已在 `slots` 内的当前 `cr.activeSlotId`，`switchOrSyncActiveHostSlotToV41` 切角末落盘 `flushToIdb(true)`；回退可逆序撤销上述两处改动。

边界：本步覆盖隔离模拟 IDB（原始存储键与合并视图双核对）及桌面/390×844/`file://` 单文件 `Chrome/148.0.7778.0` 真机；尚未执行完整 `verify:release`，Firefox/WebKit、手机真机与 Tauri 宿主未验证。

### M02-03 战斗与时钟验收

在 `2ff921e` 基础上新增 [test_v45_05_combat_clock_and_endgame.mjs](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs)，联合既有离线核销安全、秘境恢复、满仓封口及战报复盘套补齐流程 02、04、07 三列证据，并修复复现的 P0 缺陷 `EXPERT-01`。

| 流程 | 正常 | 异常 | 恢复 |
| --- | --- | --- | --- |
| 02 战斗与掉落 | [V45-05](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs) 脱离 DOM、真实存储与系统时钟，同构筑同种子独立双跑 200 帧 `stepFrameV4` + `planSingleWaveSettlementV42` + `applyStashOrCombatIntentV41`，帧号、血蓝、敌群、四路 RNG、钱包与装备 UID 比特一致；[V45-03](../../scripts/v45/test_v45_03_online_wave_matrix.mjs) 正常清波与连清首笔等于 S1。 | [V45-03](../../scripts/v45/test_v45_03_online_wave_matrix.mjs) F1（连清中切角/移交租约）、F2（准备/暂存/回读三点中断）、F4（499→500 满仓停落返营）、F5（宿主未恢复/映射不唯一降级拒写）均零误写、零重复消耗随机数流。 | [V45-03](../../scripts/v45/test_v45_03_online_wave_matrix.mjs) F3 丢发布响应按同事务 ID 重放 `idempotentReplay` 仅入账一次；中断回退 S0 与清仓/恢复映射后合法重战两次冷读等于 S1；[V45-05](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs) 离线封口后下一在线波次衔接 `claimWatermark` 与 RNG 零重叠。 |
| 04 离线收益 | [V45-05](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs) 校验 `Stage8Runtime.stepFromVsync` 1/2/5 倍速精确步数与 200ms/5 步封顶丢弃余量，及离开冻结 `durationPending` → `offlineRuntimeBlockedV42()=true` 阻断在线帧 → 恢复封 30s（`consumedTicks<=750`、`done=1`、`unclaimed=0`、RNG 对齐）全链；[V42-12](../../scripts/v42/test_v42_12_offline.mjs)、[Chromium 148](../../scripts/v41/verify_v41_browser_tab_lease.mjs) `offlineHandoff` 通过。 | [V45-05](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs) 暂停态清零累积余量且 `beginLiveOfflineV42` 不冻结离线区间、重复恢复与重复手动领取返回 `nothing_to_claim` 零入账；[V41 离线安全](../../scripts/v41/test_v41_offline_claim_safety.mjs) 覆盖首批失败保秒、并发单飞互斥、满仓停发；[V42-12 恢复](../../scripts/v42/test_v42_12_recovery.mjs) 覆盖失租/载荷冲突/RNG 漂移/未解锁拒写；[V43-16](../../scripts/v43/test_v43_16_loot_rebalance_and_offline_stash_stop.mjs) 满仓自动封口。 | [V41 离线安全](../../scripts/v41/test_v41_offline_claim_safety.mjs) 中途失败重试与跨页移交零重放；[V42-12 恢复](../../scripts/v42/test_v42_12_recovery.mjs) 五阶段×六故障切点冷重开与清仓续领前缀等价；[Chromium 148](../../scripts/v41/verify_v41_browser_tab_lease.mjs) 强杀重开单飞排干剩余 3 波（`claimWatermark +3`、`waves=6`、`done=1`、`remainingSec=0`）。 |
| 07 地图与终局 | [V42-11](../../scripts/v42/test_v42_11_endgame_realms.mjs) 路点/秘境开场、波次推进、首领击杀与圣物/破免领奖；[V45-05](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs) 与 [V44-04](../../scripts/v44/test_v44_04_battle_telemetry_and_cross_page_loops.mjs) 验证致死强敌词缀（`fatalAffixLabelsZh`）与近 10s 其他参战词缀（`windowContributorAffixLabelsZh`）严格分离。 | [V42-11 恢复](../../scripts/v42/test_v42_11_recovery.mjs) 首领/秘境 5 阶段×6 切点断线及同 ID 异载荷拒写、满仓阻塞领奖保留击杀事实不重抽；[V45-05](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs) 专家常规战斗阵亡后双库永久冻结，V4.1 CAS 返回 `EXPERT_PERMADEATH_FROZEN`、跨库事务拒写、`stepLiveCombatTickV4` 零推进且 `allowRetrySameNode=false`。 | [V42-11 恢复](../../scripts/v42/test_v42_11_recovery.mjs) 断线冷重开重试不重复解锁或发奖、清仓后交付同一冻结奖励；[V45-05](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs) 普通阵亡返营回满且保留 `originRetryTarget` 可重战，专家阵亡两次冷读宿主与 V4.1 死亡标记一致且通过 `encodeBundleArchiveV42`/`decodeBundleArchiveV42` 整档校验。 |

**缺陷登记**：

- EXPERT-01｜`2ff921e`｜已关闭｜P0 资产状态不一致/整档损坏｜[settleDefeat](../../src/core-sim/v4/hostSession/shellRuntimeFacadeV4.ts#L434) 与 4 套 V4.1 适配器 `freezeExpertPermadeath`（[memoryAndIdbV41Adapter.ts](../../src/storage-adapter/v41/memoryAndIdbV41Adapter.ts#L153)、[tauriAndMiniGameV41Adapter.ts](../../src/storage-adapter/v41/tauriAndMiniGameV41Adapter.ts#L166)）｜专家角色在常规/路点/远征在线战斗阵亡｜预期宿主 `isFallenHardcore=true` 与 V4.1 `expertPermadeathFrozen=true`、`runtime.life=0` 同步落盘且后续 CAS 返回 `EXPERT_PERMADEATH_FROZEN`；实测仅写宿主，V4.1 仍可写且整档导出报 `两库专家死亡记录不一致`｜V45-05、V42-11/12/13、fast、core 93/93｜M02-03 执行者｜`settleDefeat` 专家分支通过 `enqueueTrackedSettlementV4` 串行调用 `adapter.freezeExpertPermadeath` 并重载会话，4 套适配器同步置 `runtime.life=0`；回退可逆序撤销三文件改动。

边界：本步覆盖零 DOM 确定性重放、时钟累积器与隔离模拟双库（及既有 Chromium 148 离线交接/强杀）；尚未覆盖 M02-05 真实浏览器三态舞台切屏计时与完整 `verify:release`。

### M02-04 构筑与经济验收

在 `1bd66f1` 基础上新增 [test_v45_06_build_and_economy.mjs](../../scripts/v45/test_v45_06_build_and_economy.mjs)，核实 `WRITE-MAP.md` 中城镇重置的 UI 可达性并修复复现的 P1 缺陷 `RESPEC-01`，联合既有编译/面板/协同/祭坛/工坊套补齐流程 05、06 三列证据。

| 流程 | 正常 | 异常 | 恢复 |
| --- | --- | --- | --- |
| 05 装备与构筑 | [V45-06](../../scripts/v45/test_v45_06_build_and_economy.mjs) 验证背包主手 + 共享仓库 `smartSwap` 直装副手双持、头盔穿脱触发缓存自动失效与 `syncWorldHeroFromV41Snapshot` 精确同口径、同职专精切换（`4A→4B→4A`）技能刷新且零残留召唤物/护盾；[V43-06](../../scripts/v43/test_v43_06_kernel_panel_parity.mjs) 面板与实战零误差；[V44-01](../../scripts/v44/test_v44_01_synergy_resonance_and_t_replace.mjs)、[V44-10](../../scripts/v44/test_v44_10_code_review_fixes.mjs) 守护 `P↔Q` 协同、`T` 槽成长、`6A-R` 集火/单雷穿透与 `replacesSlot:'T'` 零双吃。 | [V45-06](../../scripts/v45/test_v45_06_build_and_economy.mjs) `V4LiveRuntimeSession.commitTownRespecToStarterClean` 在存储 CAS 返回 `{ ok: false }` 时返回 `ok: false`（`STORAGE_CAS_REJECTED`），内存会话构筑、`rev` 与 `liveWorld` 均不被改写；非法副专精传承组合被编译拒写（`BUILD_SPEC_ILLEGAL`）。 | [V45-06](../../scripts/v45/test_v45_06_build_and_economy.mjs) 存储恢复后重试城镇重置成功推进 `rev+1` 且点数归零；双持装备与切专精两次冷读与编译快照比特一致。 |
| 06 工坊与经济 | [V45-06](../../scripts/v45/test_v45_06_build_and_economy.mjs) 覆盖祭坛静态报价（`evaluateStaticAltarQuoteV44`）零 RNG 消耗、确认后 `W06` 清孔、`batch_combine_gems_v44` 六色加权守恒（`G1+3G2+9G3+27G4` 且 `keep_2_for_runes` 留存 `G2/G3>=2`）与 `batch_combine_runes_v44`（`reserveEach=2`）单步 `rev+1` 落盘；[V41 M3](../../scripts/v41/test_v41_m3_runes_runewords_workshop.mjs)（含 1000 轮零套利审计）、[V44-03](../../scripts/v44/test_v44_03_inventory_tiers_and_altar_readiness.mjs)、[V44-12](../../scripts/v44/test_v44_12_loot_and_affix_economy.mjs) 通过。 | [V45-06](../../scripts/v45/test_v45_06_build_and_economy.mjs) 验证陈旧 `previewToken` 随 `rev` 失效、零钱包购底材拒写零扣款、`W06` 单嵌符文（半成品符语）强制 `irreversible_hazard` + `requiresCrimsonConfirm=true`、`W10` 未确认销毁镶嵌物拒写零扣款、直购即拆解严格亏本零套利、宝石/符文批量合成注入 `CRASH_ABORTED` 中断后两次冷读等于 S0 零部分扣款；[V44-10](../../scripts/v44/test_v44_10_code_review_fixes.mjs)、[V44-11](../../scripts/v44/test_v44_11_crimson_cross_page_reload.mjs) 覆盖 `W06`/`W09`/`W10` 跨目标与跨页无状态二次确认。 | [V45-06](../../scripts/v45/test_v45_06_build_and_economy.mjs) 解除故障后重跑 `batch_combine_gems_v44` 与 `batch_combine_runes_v44` 各自单步 `rev+1` 完整入账，两次独立冷重开核对宝石、符文与钱包严格一致。 |

**缺陷登记**：

- RESPEC-01｜`1bd66f1`｜已关闭｜P1 写失败状态不同步｜[commitTownBuildUpdate](../../src/core-sim/v4/hostSession/v4LiveSession.ts#L352)（由 [V4BuildTelemetryPanel.tsx](../../src/ui-shell/components/V4BuildTelemetryPanel.tsx#L28) `#btnV4OpenTownRespecModal` / `#btnConfirmV4TownRespec` → [v4UiBridgeController.ts](../../src/ui-shell/controllers/v4UiBridgeController.ts#L183) 可达）｜存储端口 `writeEnvelopeCas` 返回 `{ ok: false }` 时执行城镇构筑重置/更新｜预期返回 `{ ok: false }` 且保留原内存会话与 `liveWorld`；实测先替换内存会话与世界并忽略返回值返回 `{ ok: true }`｜V45-06、fast、core 94/94｜M02-04 执行者｜先等待并校验 `cas.ok` 再替换 `sessions[activeDomain]` 与 `liveWorld`，失败返回 `STORAGE_CAS_REJECTED`；回退可直接撤销该 5 行改动。

边界：本步覆盖隔离模拟 IDB 与核心编译/工坊/经济链路及既有 Mini DOM 回归；真实浏览器窄屏下的战败补抗、镶嵌与批量整理交互留 M02-05 与 M04-03。

### M02-05 交互与舞台验收（M02 24/24 收口 & M03 收敛依据）

在 `090f4f1` 基础上新增 [test_v45_07_interaction_and_stage.mjs](../../scripts/v45/test_v45_07_interaction_and_stage.mjs)，联合既有舞台与交互回归补齐流程 08 三列证据，未复现新增 P0/P1 缺陷。

| 流程 | 正常 | 异常 | 恢复 |
| --- | --- | --- | --- |
| 08 交互与舞台 | [V45-07](../../scripts/v45/test_v45_07_interaction_and_stage.mjs) 连续 6 次切换 `hd2d_diorama` / `fc_8bit`（`DPR=1.5` 强制整数 `2`） / `text_gothic`（左栏停靠且关闭 VSync 步进），多次调用 `startLoopOnce` 与 `restartLoopTimer` 仅存单一 RAF/定时器句柄；反复切 5 个主分页后单击 `#btnTogglePause` 仅切换 1 次；500 件满仓渲染仅触发 `2` 次聚焦 L3 `dryRunIntent`（不逐件完整编译）；[V44-09](../../scripts/v44/test_v44_09_battle_stage_and_loot_rarity.mjs)、[V44-16](../../scripts/v44/test_v44_16_wave1_wave2_ui_loops.mjs)、[V43-18](../../scripts/v43/test_v43_18_performance_vault_and_preempt.mjs) 通过。 | [V45-07](../../scripts/v45/test_v45_07_interaction_and_stage.mjs) 覆盖暂停态 0 帧推进；战败重战 `advanceToDagNode` 失败时保留复盘卡；跨难度追猎确认弹窗单击取消后不修改难度、远征连胜与当前节点；筛选后批量入库（499/500 仓选 3 件）与出库（47/48 包选 3 件）部分失败时单次点击仅执行一次，满容后拒绝余项且零丢件、零重复 UID。 | [V45-07](../../scripts/v45/test_v45_07_interaction_and_stage.mjs) 暂停恢复与重战恢复后单击 `retry_origin` 精确执行 1 次返回原节点并清除复盘卡；两次独立冷读确认部分入库（500 仓 + 3 包 = 503 唯一 UID）与部分出库（48 包 + 499 仓 = 547 唯一 UID）成功子集完整落盘、失败子集保留在原容器。 |

**M03 按证据收敛说明**：M02 全流程 24/24 格共复现并闭环 5 项 P0/P1 缺陷（`WAVE-01`、`WAVE-02`、`SWITCH-01`、`EXPERT-01`、`RESPEC-01`，另 `SAVE-01`/`SAVE-02` 已在 M01-02 关闭）。M03-03（纯计算脱离 DOM/存储/时钟确定性重放与面板同口径）及 M03-04（三态舞台、事件防重绑定、单次点击、500 件满仓按需编译）经 V45-05/06/07 与既有门禁复核均无触发缺陷，按路线图不作无证据的大文件拆分。

边界：本步交互与舞台覆盖 Mini DOM + 隔离持久存储；真实 Chromium 360×800 / 390×844 窄屏交互、同源双标签及完整 `npm run verify:release` 留 M04 封版阶段执行。

### M03-01 事务与恢复闭环

在 `8fe70d1` 基础上新增 [test_v45_08_m03_01_tx_and_recovery.mjs](../../scripts/v45/test_v45_08_m03_01_tx_and_recovery.mjs)，定向清理 M02 留存的 `WAVE-03` 恢复缺口并消除专家常规阵亡两步分写隐患（`EXPERT-02`），同时回归所有共享 `commitCrossStoreV42` 的事务调用者（[V45-03](../../scripts/v45/test_v45_03_online_wave_matrix.mjs)、[V45-04](../../scripts/v45/test_v45_04_identity_and_storage.mjs)、[V45-05](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs)、[探针](../../scripts/v45/probe_online_wave_baseline.mjs)、[V42-08 材料与支付](../../scripts/v42/test_v42_08_material_economy_and_payment.mjs)、[V42-11 秘境恢复](../../scripts/v42/test_v42_11_recovery.mjs)、[V42-12 离线恢复](../../scripts/v42/test_v42_12_recovery.mjs)、[V42-13 整档导入恢复](../../scripts/v42/test_v42_13_bundle_archive.mjs)）。每个检查点均销毁内存会话后独立冷重开两次并核对零差量。

| 场景 | 注入点与操作 | 两次独立冷读与恢复结果 |
| --- | --- | --- |
| `WAVE-03A` 满仓波丢响应重放 | 499→500 件满仓临界波发布成功，同时注入丢发布响应 + 瞬时回执读失联；销毁会话冷读见 500/500 满仓后，新会话以相同 `transactionId` 重放。 | 预查回执命中 `committed` 直接返回 `{ ok: true, idempotentReplay: true }`（不再被满仓预检误拒 `STASH_CAPACITY_FULL`）；两次冷读与 S1 完全一致，500 件唯一 UID 零丢件、零重复。 |
| `WAVE-03B` 回执失联与孤立 `pending` | ① 发布前失败叠加回执读失联后，跨会话用原 `transactionId` 重试；② 中止事务遗留孤立 `pending` 回执，随后执行新合法波次。 | ① 失联时 fail-closed 停在 S0，跨会话原 ID 重试仅入账一次至 S1；② 孤立 `pending` 回执在冷恢复时不可见且不阻塞后续合法事务推进至 S2，两次冷读零差量。 |
| `EXPERT-02` 专家阵亡四切点原子性 | 专家常规战斗调用 `settleDefeat('地狱督瑞尔')`，分别在 `prepare`（写回执前）、`host`（暂存宿主后）、`publish`（发布 V4.1 失败）、`ack`（已发布丢响应）四切点注入故障。 | `prepare`/`host`/`publish` 三切点均原子回退 S0（宿主未亡、V4.1 未冻结、可正常导出整档）；`ack` 切点双库同落为冻结态（`isFallenHardcore=true`、`expertPermadeathFrozen=true`、`runtime.life=0`）。四个切点两次冷读均满足 `Boolean(host.isFallenHardcore) === Boolean(v41.expertPermadeathFrozen)` 且通过 `encodeBundleArchiveV42`/`decodeBundleArchiveV42`。 |

**缺陷登记与回退步骤**：

- WAVE-03A｜`8fe70d1`｜已关闭｜P1 幂等重放误拒｜[commitOnlineWaveCrossStoreV42](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L446) → [executeOnlineWaveCrossStoreV42](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L368)｜499→500 满仓临界波发布成功但响应丢失，冷恢复后以原 `transactionId` 重放｜预期先查回执命中 `committed` 返回 `idempotentReplay: true`；实测在查回执前误调用 `isEquipmentStorageFullV41(beforeSess)` 提前失败为 `STASH_CAPACITY_FULL`｜V45-08、V45-03、探针、fast、core 96/96｜M03-01 执行者｜移除查回执前的提前满仓拦截，保留 `executeOnlineWaveCrossStoreV42` 查回执后的满仓校验（[L394](../../src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts#L394)）；同步更新 [基线探针](../../scripts/v45/probe_online_wave_baseline.mjs) `capacity` 预期回执序为 `['committed', 'absent', 'committed']`。回退可恢复该 3 行预检与探针期望序列。
- EXPERT-02｜`8fe70d1`｜已关闭｜P0 跨库分写裂脑｜[settleDefeat](../../src/core-sim/v4/hostSession/shellRuntimeFacadeV4.ts#L435) → [dispatchExpertPermadeathCrossStoreV45](../../src/core-sim/v4/hostSession/expertPermadeathTxV45.ts#L19) → [commitCrossStoreV42](../../src/storage-adapter/v41/crossStoreV42.ts#L132)｜专家常规战斗阵亡在宿主落盘与 V4.1 `freezeExpertPermadeath` 之间进程中断或单边拒写｜预期双库共享单事务回执，任一切点不出现半提交裂脑；原 M02-03 两步分写在单边中断时导致宿主已标记死亡而 V4.1 未冻结，整档导出拒识｜V45-08、V45-05、V42-11/12/13、fast、core 96/96｜M03-01 执行者｜新增零 DOM 模块 `expertPermadeathTxV45.ts`，经 `enqueueTrackedSettlementV4('expert_permadeath_freeze')` + `runExclusiveHostSaveV42` 在同一 `commitCrossStoreV42` 回执下原子提交宿主 `isFallenHardcore=true`/`epitaph`/离线失效与 V4.1 `expertPermadeathFrozen=true`/`runtime.life=0`（仅无配对 V4.1 跨库适配器时降级宿主保存）；同步补齐 [V45-05](../../scripts/v45/test_v45_05_combat_clock_and_endgame.mjs) 夹具宿主盘面身份字段。回退可撤销 `expertPermadeathTxV45.ts` 与 `shellRuntimeFacadeV4.ts` 对应调用并在隔离新档复验。

边界：本步覆盖隔离模拟 IDB 四切点故障与全部共享 `commitCrossStoreV42` 调用者回归；生产 Web 双构建及真实 Chromium 验收留 M04 封版阶段统一执行。

### M03-02 写入权与时钟复核

在 `6f769d4` 基础上对照 [WRITE-MAP.md](./WRITE-MAP.md) 逐项审计时钟驱动、前后台切换、事件绑定与换角/移交写权边界，新增专项回归 [test_v45_09_m03_02_ownership_and_clock.mjs](../../scripts/v45/test_v45_09_m03_02_ownership_and_clock.mjs)，复现并闭环 3 项真实 P1 缺陷（`CLOCK-01`、`CLOCK-02`、`OWNER-01`），随后通过双 Web 构建、真实 `Chrome/148.0.7778.0` 租约/离线/BFCache/强杀专项与完整 `npm run verify:core`（97/97）。

| 场景 | 操作与序列 | 核对结果（帧数、账本与两次冷读） |
| --- | --- | --- |
| `CLOCK-01` 后台 rAF 与切回追帧 | 前台 160ms（4 帧）→ `document.hidden=true` 并派发 `visibilitychange` → 隐藏态投递队列 rAF → 静止 60s 后恢复前台，分别在 `+16ms`、`+40ms` 投递 rAF；再触发 `stopAllGameClocksForLease()`。 | 隐藏态 rAF 推进 **0 帧**；60s 切回后 `+16ms` **0 幽灵追帧**，`+40ms` 精确推进 **1 帧**；`stopAllGameClocksForLease()` 实际清空 `Stage8Runtime._vsyncLastMs=0` 与 `_vsyncAccumMs=0`。 |
| `CLOCK-02` 事件防重绑定 | 连续两次调用 `Stage8Runtime.bindStage8Events()` 后触发一轮 `hidden → visible`。 | `beginOfflineInterval`、`accrueOfflineSecondsFromClockGap` 与 `catchUpCount` 各精确递增 **1 次**。 |
| `OWNER-01` 换角未对齐窗口与租约移交 | 英雄甲（普通域 500/500 满仓 + 1 件背包）经 `loadSlotIntoLiveGame` 切向专家乙（专家域空仓、位于 `d1_L0`），在 V4.1 异步绑定完成前分别触发 `stepSingleTick()`、`depositAllUnlockedToV41StashFromHostV4()`、`claimRealOfflineRewardsUnifiedV4()` 与 `beginLiveOfflineV42()` 后解绑会话；随后对齐专家乙落盘并撤销 Owner 1，由 Owner 2 连续两次冷读。 | 专家乙留守 `d1_L0` 且未触发 `_manualCampHold`、未推进错槽帧；英雄甲 `rev` 与背包零改动、专家乙经验零误记；失联离场不污染 `_lastSettlementError`；撤销后宿主 `flushToIdb` 与 V4.1 CAS 均拒写（`LEASE_CONTENTION`），Owner 2 两次独立冷读零差量。 |

**缺陷登记与回退步骤**：

- CLOCK-01｜`6f769d4`｜已关闭｜P1 后台推进与切回幽灵追帧｜[StageBridge.renderLoop](../../src/render-stage/stageBridge.ts#L1890)、[Stage8Runtime.stopAntiThrottleClock](../../src/core-sim/v4/hostSession/shellStage7And8FacadeV4.ts#L236) 与 [visibilitychange 监听](../../src/ui-shell/controllers/ceremonyAndStageUiController.ts#L1669)｜页面隐藏后仍有 rAF 回调触发，或隐藏 60s 返回前台首帧｜预期隐藏态 0 推进、切回前台不把隐藏时长折算为 200ms/5 帧在线追帧；实测隐藏态推进 4 帧、缺失 `stopAntiThrottleClock` 且切回泄漏 5 帧｜V45-09、V45-05/07、双构建、`Chrome/148.0.7778.0` 租约/BFCache/离线套、fast、core 97/97｜M03-02 执行者｜`renderLoop` 在 `document.hidden` 时清 `_lastRafMs` 并提前返回；`Stage8Runtime` 补齐 `stopAntiThrottleClock()`；`visibilitychange` 隐藏停表、切回重启单调基准。回退可逆序撤销三处改动。
- CLOCK-02｜`6f769d4`｜已关闭｜P1 重复事件绑定｜[bindStage8Events](../../src/ui-shell/controllers/ceremonyAndStageUiController.ts#L1625)｜重复调用 `Stage8Runtime.bindStage8Events()` 后切前后台｜预期单次可见性变化仅触发 1 次离线记时/核销；实测重复挂载导致双倍触发与 `catchUpCount +2`｜V45-09、V41 离线安全（5/5）、fast、core 97/97｜M03-02 执行者｜增加按 `document` 维度的 `_v45Stage8EventsBound` 幂等守卫。回退可移除该 2 行守卫。
- OWNER-01｜`6f769d4`｜已关闭｜P1 换角未对齐越权操作｜[getAlignedV41SessionV4](../../src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L56) → [stepLiveCombatTickV4](../../src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts#L475)、[depositAllUnlockedToV41StashFromHostV4](../../src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L331)、[syncProgression](../../src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L291)、[v41OfflineClaimCoordinatorV4.ts](../../src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts) 与 [offlineLiveRuntimeV42.ts](../../src/core-sim/v4/hostSession/offlineLiveRuntimeV42.ts)｜`loadSlotIntoLiveGame(B)` 已切宿主槽但 V4.1 异步尚未完成绑定 A→B 期间，执行战斗步进、一键入库、离线核销或队列化离场｜预期在 V4.1 对齐前冻结步进并拒绝跨槽写入；实测普通域满仓把专家乙驱回 `d0_camp`，入库/离线可操作旧角色，离场解绑抛空指针｜V45-09、V45-04/05、TL-01～14、V41 离线、V43-13、fast、core 97/97｜M03-02 执行者｜导出并统一收敛至 `getAlignedV41SessionV4()`，`syncProgression` 校验 `_v41SlotId`，`beginLiveOfflineV42` 在访问会话前先验 `ctx.valid()` 与非空。回退可逆序撤销四文件改动并在隔离新档复验。

**M03-03 / M03-04 不改依据**：M02 与 M03-01/02 已通过 97/97 确定性套及 Chromium 148 复核，纯战斗/掉落/编译可脱离 DOM、存储与系统时钟确定性重放且面板与实战零误差，舞台/交互无重复绑定或 500 仓性能回退；按路线图无触发条件不作无证据的大文件拆分，下一阶段进入 **M04 Web 封版**。

### M04 Web 候选验收

**首轮验收后追加 A01 修复，仅在合并候选完整复验通过后更新 `main`。** 原 M17 仅断言满仓冻结，未覆盖背包有余量和清理后的自动续领。`scripts/v42/test_v42_11_recovery.mjs` 改为双满冷重试并恰好腾出所需仓位；`scripts/v42/test_v42_15_live_integration.mjs` 覆盖 500 件返营保留 100% 事件、499 件触发、双满冻结、过早手动续领、排队期间再满、背包恰好容纳时自动交付一次及导航解锁。下列哈希和门禁结果仅适用于修复前产物。

**2026-12-24，`V4.5.1.1`，`0612e1a` + 未提交工作树**。本次产物通过 Web 技术验收；审计记录 `workingTreeDirty=true`，不是 `0612e1a` 本身的发布证明。正式放行暂缓，待固定候选提交后重跑完整门禁。未部署、未打标签。

**M04-01**：`package.json`、`package-lock.json`（含根包）、`src/releaseVersion.ts`、`src-tauri/tauri.conf.json` 均为 `4.4.0.16`。已核对根 README、CHANGELOG、[写入图](./WRITE-MAP.md)、Beta 同版本读写及不迁移旧格式的提示。未改应用版本、存档 Schema 或运行时平衡参数。

**M04-02**：Linux arm64，Node `v26.15.1`，`CHROMIUM_BIN=$HOME/.cache/ms-playwright/chromium-1223/chrome-linux/chrome npm run verify:release`，1130.63 秒，退出码 0。审计输出 `reports/4.4.0.16_V44_RELEASE_AUDIT.json`。

| 阶段 | 结果 |
| --- | --- |
| A | 卫生 424 文件、0 违规；`tsc --noEmit`、Web 构建冒烟、标准构建 8.51s、单文件构建 9.51s、图集检查通过。 |
| B | 97/97，包括 V45-01～09。 |
| C | 3/3：MF 经济、平衡双矩阵、M16/crash。 |
| D | Chromium 11/11，`skipped=0`；桌面与移动视口旅程各 9/9。 |
| E | `dist/` 前后 SHA-256 相同：`591e87731cec4de5a0741d3e46bfae53c15ac85d172a985af4603633d51d5848`，`l4ReleaseReady=true`。单文件另计验收后 SHA-256：`a9e960c6d5e0d53e99874a95cb1a7f12018b1ca52f448b76f510159fefa6180c`。 |

**复验口径**：在线 100 波经配对存储和真实跨库回执结算，离线使用相同装备。经验逐波核对，金币小时比为 0.5±0.03；随机留存装备按在线波速 × 0.12 封顶。在线实测 23.29 件/小时，离线 2/8/24h 为 28/24.13/25.76，不能据此声称离线留存低于在线。MI 中位数窗口改为 65～115 分钟、六破免为 12～24 小时，保留独立种子、未获得率为零及钥匙守卫效率优势检查。

**M04-03**：[浏览器专项](../../scripts/v45/verify_v45_m04_browser_release.mjs) 在 `Chrome/148.0.7778.0` 通过 5/5。单跑 `--json` 记录：

- 标准 HTTP、单文件 `file://` 均启动、新建、保存并重开，角色名一致，均为 rev 2、金币 1077。
- 同源 A 持有 rev 2 → B 接管提交 rev 3 → A 恢复后宿主拒写、角色写返回 `LEASE_CONTENTION` → 冷开 rev 3、金币 2034，仅保留 B 的增量。
- 360×800 和 390×844：战败补抗 → 祭坛镶嵌（单击 rev +1）→ 原节点重战 → 跨难度追猎取消（弹层关闭，难度、连胜、节点不变）→ 批量入仓各 2 件，无重复 UID、横向溢出或页面错误。
- 创建时先绑定临时会话，持久化路径待角色 CAS 成功再标记宿主槽；旧旅程补齐角色同步。离线资格用例在第 12 波战败会正确重置轮数，改为波间补血，仍核对第 14/15 波和两次独立核销。旅程由计时等待改为逐帧等结算水位，隔离首领战自动喂药冷却并断言同帧二次喂药拒绝。该脚本在本轮 B 阶段修正，单跑及随后 D 阶段均通过。

**M04-04**：F1 排队隔离、F2 发布前恢复、F3 发布后幂等、F4 满仓重放、F5 降级拒写均通过，见[矩阵复验](#在线结算修复与矩阵复验)及 M03-01。八条流程正常/异常/恢复 24/24，已复现 P0/P1 未关闭数为 0。P2 留项：标准构建仍有 >500 kB 分块警告，本轮未证实性能回退，不改分包；Web 构建维护者在下一次资源或分包变更时复测。无新增 P3。手机真机、Tauri、Capacitor 和非 Chromium 浏览器未验证，不在本次放行范围。
