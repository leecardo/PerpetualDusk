# V4.2.0.12 离线结算分片验收

日期：2026-12-18；工作树 `v4.2.0.12`，基于 `.11` 的 `0e3ed42`。本报告是 `.12` 内核分片验收，不是 P4-B 全链路或发布验收。

## 范围与实现

按 `04_V4_2_IMPLEMENTATION_ROADMAP_AND_VALIDATION.md` §1.2～1.3，实现离线资格、冻结计划、逐波常规收益与两库原子提交；共享 live driver、全局入口和真实离开/恢复事件由 `.15` 接线。

- `src/core-sim/v4/hostSession/offlineQualificationV42.ts`：按角色宿主槽中的路点/难度/WT 隔离资格，只计不同已提交水位的在线 1→5 完整轮；三轮解锁。装备、主要技能、专精、佣兵、圣物等战斗指纹变化或阵亡后保留解锁记录，停用旧样本并复验一轮；正常升级和背包拾取不重置。切图、跳波、撤退及水位断档打断验证进度。
- `src/core-sim/v4/contracts/offlineV42.ts`：持久化角色/批次身份、历史来源、五种波型耗时、下一波、等级/TZ/修正、有效装备、MF、过滤器和四随机流起点/前缀；存档校验拒绝非法游标或身份。不改变存档 schema 号，旧档缺省无新增资格。
- `src/core-sim/v4/hostSession/offlinePlanV42.ts`：合法起点冻结后不在领取时重建。可在离开时以 `seconds: 0` 冻结，回归后封存真实离线秒数；未封存计划不能发奖。主线可使用原有远征实测样本，不伪造路点资格。
- `src/core-sim/v4/hostSession/offlineWaveSettlementV42.ts`：每波调用 `.10` 的 `planSingleWaveSettlementV42`、`buildSingleWaveLootIntentV42`、原物品管线和宿主材料规则，不另定义掉落池或倍率。冻结起点为第 4 波时按 4→5→1→2→3 推进，按各波耗时而非单个 boss 标记结算；每波经验推进后重算下一波等级效率。
- `src/core-sim/v4/hostSession/offlineTransactionV42.ts`：资格采样、失效、冻结、封存时长、逐波收益各有稳定事务身份及请求指纹；沿用 `.2` 跨库协议和宿主串行队列，将钱包、MI 计数、物品、材料、XP、离线秒数及下一波一起提交。已完成离线波也不能反过来作为在线样本。
- `src/core-sim/v4/hostSession/offlineClaimV42.ts`：单次领取最多 128 波，持久前缀支持下次点击/冷启动继续；仓满、失租、存储错误停止，失败波不消费 RNG、物品或时间。
- `src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts`：有冻结快照时走上述路径，跳过旧宿主二次补 XP/扣时长；路点缺计划时拒绝临时按当前选图生成。保留旧主线领取兼容分支；物品层禁止 V42 计划绕过跨库路径直接提交。

没有修改包版本、依赖、锁文件、经济倍率、卫生阈值或共享 live driver；没有推送或部署。

## 本轮已执行且通过

以下命令均在 `v4.2.0.12` 工作树执行：

```sh
node scripts/v42/test_v42_12_offline.mjs
node scripts/v42/test_v42_12_recovery.mjs
node scripts/v42/test_v42_11_endgame_realms.mjs
node scripts/v42/test_v42_11_recovery.mjs
node scripts/v42/test_v42_08_material_economy_and_payment.mjs
node scripts/v42/test_v42_p0_baseline.mjs
node scripts/v42/test_v42_p0_storage.mjs
node scripts/v42/test_v42_p0_atlas_integrity.mjs
node scripts/v42/test_v42_p1_stage.mjs
node scripts/v42/test_v42_p2_waypoints_and_ecology.mjs
node scripts/v42/test_v42_p3_targeted_loot.mjs
npm run test:v41-offline-claim
npm run test:v41-tab-lease
npm run test:v41-live-loot
npm run typecheck
npm run check:v4-hygiene
npm run build
npm run build:singlefile
git diff --check
```

- M10：14/15 波、重复水位、离线/秘境零采样、正常升级不重置、换构筑后 4/5 波复验、阵亡与撤退；20 个路点来源走相同规则。
- M15：逐波对照在线内核的钱包、物品、MI/软保底、UID、水位、宿主材料和四流；实测五波 375 ticks/15 秒，冻结后变更当前地图、WT、难度和构筑不改历史奖励。128 波分段后冷启动续领与逐波一次跑完一致。
- 等级/难度向量：普通、噩梦、地狱 WT0～3，等级上下文 20/44/45/79/80/84/85/90/99；核对在线 XP 结果及升级后下一波效率，远征不借用冠名目标或产出圣印。离开冻结→回归封存时长不抽随机数；短至 1 秒的冻结计划可由协调器领取。
- M11/M17/M19：冻结、时长封存、波结算、采样、失效五阶段分别注入 prepare/host/corrupt/lease/publish/lost-ACK 六种切断；冷读、重复恢复和原请求重试一致。500 件满仓前缀不动，清仓后续领与基线一致；竞争、载荷冲突、坏游标、错角色、失租和 RNG 前缀漂移均拒绝。
- M12：既有普通计划与已付费秘境独立恢复，不推进特殊检查点、不自动扣票或发保底；事件进度最多 100%，不触发离线事件战斗。
- 旧门禁：离线领取 5 组、租约 14 组、P0 两库故障恢复、P1 双目标桌面/手机/故障六场景、P2 桌面与 390px、P3 真实在线五波与冷续领（4964 ticks）通过。
- 完整 TypeScript 检查通过；卫生 278 文件、0 违例。主动 LSP 探测因本会话根目录仍为相邻 `.11`、目标位于 `.12` 工作树而未执行，不能称为 LSP 确认干净。Web/单文件构建通过，Web 保留既有大分包警告。

## `.15` 接线契约与调用样例

参考 `scripts/v42/offline_fixture.mjs` 和两份 `.12` 测试；新增 API 不加入全局导出，集成时从各模块导入。

```ts
// 仅在线常规波的钱包提交成功后，采集本波真实耗时、真实击杀输入和该提交水位。
await commitOfflineQualificationSampleV42(sampleCtx, { ticks, input }, committedWatermark, mercenary);
// 离开时传入下一波输入，不是刚结束的波；sampleCtx/departureCtx 的批次身份分别稳定。
await commitOfflinePlanV42(departureCtx, nextWaveInput, { seconds: 0, mercenary, lootFilter });
// 回归：先恢复两库并重载，再以真实且经宿主核验的 1..259200 秒封存同一批次。
await sealOfflineDurationV42(departureCtx, verifiedElapsedSeconds);
// 此后统一领取入口消费持久计划；超过 128 波时下次点击继续。
await claimRealOfflineRewardsUnifiedV4({ chronicle: cr, stage8, source: 'button' });
```

- 每次新离线批次使用新 `runOrBatchId`，同一事务重试复用批次/phase/sequence 和原请求；波事务的 sequence 等于当前已提交 `plan.waves`。冲突或 ACK 不确定先恢复、重读，不重新冻结或盲目覆盖。
- 旧 `recordClearedWaveV4` 仍在共享 driver 中于异步结算前调用，不能把它当 V42 合法样本事实；`.15` 须接到提交成功点，避免重复计时，并在切图/切难度/WT、构筑变化、撤退与阵亡时调用持久失效入口。
- 离开冻结必须在活动遭遇、未决在线结算、死亡等检查之后，且由当前租约持有者执行；真实离线时长由宿主核验而不是用户输入。未封存计划不能直接领取。
- 完成后消费宿主槽的 `waypointOfflineCursorV42` 恢复常规下一波；XP 已写入宿主槽，`.15` 再投影到实时等级/编译态，不能再次发放。清理仓库不能改 RNG；其他会消耗同一 RNG 的操作应先完成冻结计划，否则前缀检查会拒绝继续。
- 旧主线分支保留兼容，不代表已经迁移到新 100% 逐波计划；`.15` 接入离开事件后新计划走 V42。既有普通计划可与特殊遭遇分别恢复，但新计划在特殊遭遇中禁止创建。

## 未覆盖与风险

真实浏览器离开/恢复事件、共享 driver 成功采样与失效钩子、实时 XP/下一波投影及离线提示由 `.14/.15` 完成；当前不能把内核测试视为玩家端离线功能已全链路开放。

掉落管线沿用在线规则，未在本片另改自然破免等既有资格判定，也未校准波速估计或跨 TZ 轮换分段；如在线规则需修正，应在公共入口统一修正并重跑等效测试。不提供逐件掉落概率与最终经济平衡的独立统计结论。

没有运行 P4 全链路、全部 `test:v41-*`、全量平衡矩阵、真机长时游玩或发布审计；没有提交、推送或部署。本轮不提供全版本发布结论。
