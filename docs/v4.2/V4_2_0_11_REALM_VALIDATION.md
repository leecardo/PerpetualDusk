# V4.2.0.11 秘境与事件分片验收

日期：2026-12-18；工作树 `v4.2.0.11`。本报告是 `.11` 内核分片验收，不是 P4 全链路或发布验收。

## 范围

按 `04_V4_2_IMPLEMENTATION_ROADMAP_AND_VALIDATION.md` §1.2～1.3，本片实现四秘境、独立世界事件、跨库检查点、终态及持久权益；共享 live driver、全局入口和阶段聚合入口仍由 `.15` 接线。

- `src/core-sim/v4/hostSession/realmEncounterWavesV42.ts`：复用常规单位物化器，生成奶牛 3×8、次级红门目标首领+双护卫、混沌三首领、圣坛两波、DClone 单挑；保留来源、舞台和支付路径。奶牛王固定闪电强化，超级墨菲斯托显式携带 80 全抗剥离，圣坛提供双免轮转/自愈/百分比攻击参数计算。
- `src/core-sim/v4/hostSession/realmEncounterCoordinatorV42.ts`：开门、检查点、击杀事实、奖励交付、放弃/失败和首通自选领取；全部使用已有 `.8` 报价/扣款、`.7` 奖励计算和 `.2` 跨库回执协议。开门不发器官或增加胜利计数，无自动续票。
- `src/core-sim/v4/hostSession/realmEncounterStateV42.ts`：按角色身份持久化完整 world/combat、四随机流、返回节点、活动波次、唯一首通权益，以及最近一次胜利/放弃/失败终态。完整 JSON 检查点保留受伤、动作、状态、药水等原始字段，不按怪物配方重新生成。
- `src/core-sim/v4/hostSession/realmEncounterRewardsV42.ts`：清波先冻结具体奖励并预留 UID/领取水位，再独立交付。仓满时保留 settling、已死敌人及确定的奖励/RNG；清理仓库后继续，不重抽、不重复发奖。
- `src/core-sim/v4/hostSession/realmEncounterTransactionV42.ts`：完整读—校验—计划—提交使用已有宿主队列串行化，不嵌套入队；稳定事务身份、请求指纹及持久遭遇锁处理重复点击、竞争与冷启动恢复。
- `src/core-sim/v4/hostSession/realmEncounterStageBridgeV42.ts`：提供只读报价、确认后开门和已提交事实投影接口。`shellStage7And8FacadeV4.ts` 删除旧的开门即发奖/计数路径，未绑定驱动时返回 false，无副作用。
- F07：`src/storage-adapter/v41/tabLeaseWriteGuardV41.ts` 在 SAVING 阶段要求 CAS 显式携带有效 `writeContext`；其他异步任务的 ambient drain/final-save 不再授权裸 CAS。`src/storage-adapter/v41/typesV41.ts` 增加可选上下文字段；ACTIVE 路径不变。

没有修改包版本、锁文件、存档 schema 号、经济倍率或卫生阈值；没有新增依赖。

## 本轮已执行且通过

```sh
node scripts/v42/test_v42_11_endgame_realms.mjs
node scripts/v42/test_v42_11_recovery.mjs
node scripts/v42/test_v42_08_material_economy_and_payment.mjs
node scripts/v42/test_v42_0_6_waves_and_combat.mjs
node scripts/v42/test_v42_07_targeted_loot.mjs
node scripts/v42/test_v42_p0_baseline.mjs
node scripts/v42/test_v42_p0_storage.mjs
node scripts/v42/test_v42_p0_atlas_integrity.mjs
node scripts/v42/test_v42_p1_stage.mjs
node scripts/v42/test_v42_p2_waypoints_and_ecology.mjs
node scripts/v42/test_v42_p3_targeted_loot.mjs
npm run test:v41-tab-lease
npm run test:v41-browser-lease
npm run test:v41-offline-claim
npm run test:v41-live-loot
npm run test:v41-jewel-relic-lifecycle
npm run test:v41-mf-economy
npm run test:v41-m4
npm run typecheck
node scripts/check_v4_code_hygiene.mjs
npm run build
npm run build:singlefile
git diff --check
```

- M08：三缺口轮换锁目标，开门只扣票，提交胜利才给器官；混沌每次 +3 余烬，首通权益唯一，待领期间再次通关随机补缺，全齐领取转职业技能圣板，领取不再给余烬。
- M09：奶牛 15,000 金币/24 单位/末波奶牛王/底材 ×3；圣坛圣印路径 +5、代付净 −6，天然 T0 和暗金刻面保证；双免轮转和自愈抑制为独立参数模型断言，不冒称真实战斗验收。
- M11：入场、检查点、击杀、交付、领取五阶段分别注入 prepare/host/corrupt/lease/publish/lost-ACK 六种切断，冷恢复并重复恢复/重试；两库一致、幂等且无半扣半发。
- M12：自动和强召竞争只开一场，已激活/离线/未决结算/非安全波界拒绝，强召实际收费，胜利清零和发奖一次。
- M17/M19：完整检查点冷读和恢复相同；仓满保留击杀事实、具体奖励和随机流；放弃不退票，硬核死亡拒绝后续写入，角色身份隔离；相同输入重放 UID、四流、水位及终态一致，失败预检零随机消费。
- F07：新增断言先复现裸 CAS 被错误 COMMITTED，修复后在 ambient drain/final-save 下均 LEASE_CONTENTION；显式登记 drain、显式 final-save 成功，撤销 owner 后拒绝。
- 原门禁：M4 300/300 卡、8/8 消融、22/22 黄金向量，桌面/390px UI 和零 404；MF 360,000 掉落 +3,000 CRN；租约 14 组、离线领取 5 组、真实 Chromium 多标签/BFCache/crash/file:// 验证通过。M4 自动生成的旧版审计 JSON 已恢复，避免混入本轮计时噪声。
- M4 会覆盖 dist；其后重新执行 Web/单文件构建，并在最终 Vite 产物上运行 P1 六场景和 P3 真实五波/刷新续领（4964 ticks）。图集 public/dist 均 668 WebP / 3,456,512 B；卫生 272 文件/0 违例。
- 完整 tsc 通过；主动 LSP 错误检查未发现错误。部分较早辅助检查未确认完成且存在 any/非空断言/大类等风格告警，不声称所有静态规则全绿。Vite 保留既有大分包警告。

一次生命周期测试在尚无有效 dist 时等待初始化超时，构建后重跑通过；一次组合命令在 MF 测试处达到 180 秒预算，独立以 600 秒预算重跑通过，不记为首次已通过。

## `.14` / `.15` 接线契约与调用样例

不要在本片之外复制支付、奖励或直接写 Stage7 计数。可参考 `scripts/v42/realm_encounter_fixture.mjs` 的完整两库调用夹具：

```ts
const entry = await openRealmEncounterV42(
  { cr, adapter, coord, valid, runOrBatchId: confirmedRunId, sequence: 0 },
  { realmKind, requestedPaymentKind, expectedQuoteFingerprint,
    atSafeWaveBoundary, hasPendingSettlement, playersCount,
    checkpoint: captureRealmCheckpointV42(world, combat) },
);
// 只在提交成功后恢复/投影，不把未提交的草稿发布到运行时。
restoreRealmCheckpointV42(entry.state.encounter!, world, combat);
projectRealmStateToStage7V42(stage7, entry.state);
```

- 每次新场使用新 runId；同一操作重试必须复用 runId/phase/sequence 和请求内容。每个新检查点使用新的 sequence 与最新 expectedCheckpointNumber；冲突后重新加载，不能强行覆盖。
- 清波调用 `prepareRealmWaveClearV42` 固化死亡事实后，再以另一个 sequence 调 `commitRealmWaveClearV42`。冷启动 settling 仅续交付；active 用已存完整检查点，不重新 spawn。失租/不确定 ACK 不发布未确认的运行态，先用原跨库恢复协议恢复并重载。
- 末波交付或放弃后，`state.lastTerminal.returnLocation` 可用于回原节点；该值本片只持久化，不改共享 live driver。硬核死亡档优先，不得借检查点恢复复活。
- UI 需绑定 `bindRealmStageBridgeV42`，先报价和人工确认，余额/指纹过期重新确认；代付必须明确选择，不能推断。首通选择读取 `getRealmSunderChoicesV42` 的实时历史缺口，再调 `claimRealmSunderV42`；不要在 UI 发奖。
- F07 的合法 SAVING CAS 必须显式传 `{ expectedRev, writeContext: { scope, drainTaskId } }`，且在该已登记任务的 `runWithinDrainTask` 内执行；最终保存用 `{ scope, isFinalSave: true }` 且处于该 scope 的 final-save 生命周期。旧 gateway 当前不转发显式上下文，`.15` 接线时须一并迁移并验证 pending drain；不得为了兼容重新放开 ambient 权限。

## 未覆盖与风险

真实工坊确认/取消/恢复/首通选择由 `.14` 实现，真实秘境 tick、死神动态机制消费、软核阵亡结束、硬核终态投影、切图锁和原节点返回由 `.15` 接入。当前生产入口故意关闭，不能把本轮测试当作五个场景已经可玩。检查点测试采用合成清怪，不代表首领数值和通关时长已校准。

没有运行 P4 全链路、全部 test:v41-*、全量多种子平衡矩阵、真机或长时游玩；没有提交、推送或部署。本轮不提供全版本发布结论。
