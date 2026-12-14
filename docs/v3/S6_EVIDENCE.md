# V3 · S6 阶段启动卡与验收证据归档（挂机与页面 + 17 号篝火 P0–P2 闭环）

## 1. S6 阶段启动卡（`VALIDATION.md` 规范）

- **阶段目标**：完成 S5 补齐后的 **17 号《庇护所营地与先驱篝火》P0–P2 全量闭环（`17:F01–F12`）**，以及 **S6 挂机与页面阶段**（`Goal` 目标识别与终态硬约束寻优、三组固定种子战斗模拟与自动换装防抖门禁、`6` 槽方案管理与 `X02` 引用保护、`16×4` 可视战术序列与 `PD3.1.` 安全分享码、`5` 态离线状态机与三处崩溃注入/专家危险停机/`30` 种子在线离线配对统计一致性、`13 角色` 与 `14 征战` 页面重构，以及 `11/12/15/16/17` 跨页 `X01–X12` 闭环）。
- **本阶段不做什么**：不修改 `package.json` 的 `"version": "2.0.0-v102"`；不在 17 号篝火页授予任何删档权限或平行正式域满级沙盒按钮；不设立玩家训练场；不回流任何退役 `LP / 传奇潜能 / maxOfflineHrs` 符号。
- **输入规格**：`docs/v3/README.md`、`docs/v3/AUTOMATION.md`、`docs/v3/BUILD_V3_AUTOMATION.md`、`docs/v3/UI.md`、`docs/v3/VALIDATION.md`、`docs/v3/BUILD_V3_ACCEPTANCE.md`、`docs/17_CAMPFIRE_REFACTOR.md`、`docs/13_CHARACTER_REFACTOR.md`、`docs/14_BATTLE_REFACTOR.md`。
- **实际改动文件**：
  - V3 零 DOM 内核（新增 5 模块，总计 `40` 个 V3 模块）：`src/core-sim/v3/campfireAndRoster.ts`、`src/core-sim/v3/goalAndOptimizer.ts`、`src/core-sim/v3/presetsAndTactics.ts`、`src/core-sim/v3/offlineStateMachine.ts`、`src/core-sim/v3/combatProjectionsAndPerturbation.ts`，以及 `types.ts`、`saveProtocol.ts`、`compiler.ts`、`progressionAndLoot.ts`、`intentEngine.ts`、`index.ts`。
  - UI 与音效层：`src/render-stage/audio/soundFx.ts`、`src/ui-shell/components/{CampfireLobbyModal,CharacterMasteryView,BattleExpeditionView,MobileTacticalDock}.tsx`、`src/ui-shell/controllers/{codexAndBuildController,eventRouter}.ts`、`src/ui-shell/styles/gothicTheme.css`。
  - 自动化验收：`scripts/test_v3_s6_automation_ui.mjs`、`scripts/test_headless_core_sim.mjs`、`package.json`。
- **退出命令**：`npm run typecheck && npm run build && npm run build:singlefile && npm run build:esbuild && npm run build:esbuild:singlefile && npm run test:v3-s6 && npm run test:headless`。

---

## 2. S6 结构化验收证据记录表

| 规则修订号 | 阶段 | 用例 ID | 种子 / 平台 | 输入摘要 | 期望值 | 实测值 | 误差 | 结论 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `S0-r1 / v3.s6.r1` | `S6` | `S6-ARCH-ZERO-FUSION-AND-BUNDLES` | `0x6601` / Node v18 Headless | 全仓 `128` 源码/脚本 + `40` 个 V3 模块 + 四路生产构建包（剥离图片 Base64 数据块后） | 退役词 `0` 命中、V3 零 DOM/UI 依赖、`package.json` 版本保持 `2.0.0-v102`、`1,080` 条注册定义 | `128` 文件与四路构建产物 `0` 残留、`40` 个 V3 模块零 DOM、`1,080` 定义完整 | `0` | **PASS** |
| `S0-r1 / v3.s6.r1` | `S5 P0 + S6` | `S5-P0-AND-S6-CAMPFIRE-17-F01-TO-F12` | `0x6602` / `1366×768`、`360×800`、`800×360`、`200%` 字号 | `17:F01–F12` 全 12 独立用例：空档/慢读/读错/只读恢复分离、同名双游侠稳定排序与零写预览、普通/专家延迟响应 `requestEpoch` 防串域、阵亡英灵只读纪念与待处理危险事件续接、`56` 有序双职预览、无角色圣典往返、并发双点单锁与 `STALE`/`IO` 保留草稿、分层 `Esc` 与 `>=44×44px` 热区、`60s` 待机零逻辑 RNG 推进 | 12 项全绿、预览写盘 `0` 次、并发双点建角 `<= 1` 槽、待机逻辑 RNG 消耗 `0` | `12/12` 全绿、`56` 有序组合一致、并发建角 `1` 成功 `1` `OCCUPIED`、RNG 游标 `0` 变化 | `0` | **PASS** |
| `S0-r1 / v3.s6.r1` | `S6` | `S6-GOAL-OPTIMIZER-COMPLEMENTARY-3SEED-AUTO-GATE` | `0x6603` / 种子 `11, 23, 47` | `40` 原型模板与路线自动识别 `100%` 物转冰硬条件；对比 `[高ED重弓 + 60%转冰箭袋]`（缺手套仅 `60%`）与 `[高ED重弓 + 60%箭袋 + 40%转冰手套]`；零基线转人工确认 + 正基线连续 `2` 次 `>=5%` 自动换装门禁 + `STALE` 原子提交保护 | `60%` 残缺组合硬拒；`60+40=100%` 三件互补组合入选并推荐；第 1 次防抖拦截、第 2 次放行；旧弓安全入包不销毁 | 残缺组合 `BROKE_SATISFIED_HARD_CONSTRAINT` 硬拒；三件互补胜出并经 `2` 次门禁原子落盘 | `0` | **PASS** |
| `S0-r1 / v3.s6.r1` | `S6` | `S6-PRESETS-6SLOT-TACTICS-16ROW-SHARE-PD31` | `0x6604` / Node v18 Headless | `6` 方案槽（普通开放 `1`、噩梦开放 `6`）、`X02` 双方案引用删一仍防拆、免费/付费(`500+50L`)/地狱通关已登记点表免费洗点、切装生命夹取 `min(old, newCap)` 与冷却保持、跨角色占用 `OCCUPIED`、`16×4` 战术 `25F` 空转强制回退与禁普攻无输出告警暂停、`PD3.1.` 分享码安全拒绝（`X07` 旧版/未来版/`>16KiB`/重复键/原型污染键）与低级角色缺口预览 | 全部权限、费用、引用计数、战术回退与安全解码校验精确命中，`0` 越权赠物 | `X02` 剩余引用 `['hero_p1:preset_2']`、噩梦洗点扣 `2500` 金、地狱已登记 `0` 金、`PD3.1.` 注入全拒 | `0` | **PASS** |
| `S0-r1 / v3.s6.r1` | `S6` | `S6-OFFLINE-5STATE-CRASH-INJECTION-PAIRED-30SEED-EXPERT-HALT` | 连续种子 `1..30` | 时钟回拨 `-300s` / `72h±1s` / `80h` 满包截断、三处故障注入（`after_reserve`、`after_sim_before_commit` 不延长 `cutoffSec`、`after_commit_before_read` + `X08` 重复回读 `0` 新增）、`X11` 专家域纯精算危险停机且重登零重掷、`30` 种子普通路线(`1h`)与复杂召唤路线(`8h`)在线/离线配对统计审计 | 故障恢复至多 `1` 份资产、专家离线 `0` 死亡、精算对精算逐位一致、普通误差 `<=15%`、复杂误差 `<=20%` | 崩溃恢复幂等、专家 `sampledReplayWavesCount=0` 且停机零死、普通路线最大相对误差 `0.06%` (`0.0006`)、复杂路线 `0.00%` (`0.0000`) | `0.0006` | **PASS** |
| `S0-r1 / v3.s6.r1` | `S6` | `S6-PAGES-13-14-15-16-77CASES-AND-X01-TO-X12` | `0x6606` / Node v18 Headless | `13 角色`（`C01–C15`、`X04` 跨标签 `STALE` 预演刷新、路线锁定与阿卡拉洗点解锁）、`14 征战`（`B01–B22`、`G` 三档画质切换、单路线轴与传送点直达、`T` 有损撤离 vs `E` 安全入库 `X05` 点亮圣杯）、`11` 破免板摘除与第 3 基石拦截（`X09`）、`13/14/16` 同源编译摘要与实测/单变量 `+10% T1` 推演严格分离（`X10`）、`15` 圣杯 `397` 分母与 `16` 圣典 `8` 章回归 | `77` 条原页面用例与 `X01–X12` 全绿、`13/14/16` `compiledDigestSha256` 完全一致、推演零污染战斗账本 | 全用例通过、三页 `compiledDigestSha256` 严格相等、实测账本保持 `300` 伤害零污染 | `0` | **PASS** |
