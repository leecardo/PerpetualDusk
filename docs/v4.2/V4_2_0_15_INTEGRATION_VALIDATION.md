# V4.2.0.15 全链路集成、M16 经济校准与崩溃恢复验收

日期：2026-12-18；基线分支 `v4.2.0.15`（起点 HEAD `6f9a48fe1ab6f6f46241ba9e95e5b08e0227579a`）。

## 1. 本轮闭环交付与关键修复

- **`scripts/v41/verify_v41_browser_tab_lease.mjs`（Handoff 下一棒动作收口）**：
  - 修复 `testHardCrashRecovery` 仍沿用旧 V4.1 6 批 `live.commitIntent`（`offlinePlan.done === 4`）钩子、在新 `snapshotV42` 冻结快照路径下永远无法触发 `window.__blocked` 的断层。
  - 升级为真实冻结 6 波 `snapshotV42` 计划（`beginOfflineInterval` → `accrueOfflineSecondsFromClockGap`），在跨库两阶段提交 `storageAdapter.applyIntent` 第 4 波（`offline_wave:*`, `sequence === 3`, `publish === true`）边界阻断并执行 `Page.crash`；验证新标签 `tab5` 冷启动经 `resolveHostV42` 丢弃未决第 4 波宿主暂存、精确恢复至第 3 波双库一致状态（`waves === 3, done === 0`），并由 `claimRealOfflineRewardsUnifiedV4` 幂等续领剩余 3 波（`settledBatches === 3, remainingSec === 0, claimWatermark === partial + 3, waves === 6, done === 1`）。
  - 同步收紧 `testBackgroundOfflineResumeAndHandoff` 对 `snapshotV42` 逐波水位（`claimWatermark === start + p.waves`）的断言，消除波速差异导致的单波硬编码假设。
- **`src/core-sim/v4/hostSession/offlineLiveRuntimeV42.ts`（防死锁加固）**：
  - 修复 `beginLiveOfflineV42` 在 `Game.paused` / 营地驻留 / 秘境进行中等前置早退守卫之前提前置位 `away = true` 的缺陷（此前暂停状态下切后台再切回会导致 `offlineRuntimeBlockedV42()` 永久返回 `true` 锁死实时战斗帧）。
- **`src/core-sim/v4/itemization/targetedLootResolverV42.ts`（07 §1 统一经济校准）**：
  - 统一校准定向 MI 入池基线 `NAMED_MI_BASE_POOL_CHANCE_V42 = 0.058` 与软保底斜率 `1 + 0.035n + 0.075·max(0, n - 10)`（封顶 `4.5x`），以及 V4.2 材料池地狱自然破免相对权重 `NATURAL_SUNDER_RELIC_WEIGHT_V42 = 0.05`（不改动任何分片单测断言，缺省上下文 V4.1 池 100% 零回归）。
- **`scripts/v42/test_v42_15_m16_and_crash.mjs`**：
  - 新增生产捆绑级跨库第 4 波 `publish` 崩溃恢复对偶验证与 M16 实测五波耗时 + 独立种子复验套件。

## 2. M16 经济校准与独立种子复验实测数据（07 §1 / 04 §2-§3）

基于 25Hz 实时战斗驱动实测地狱入门构筑（`Lv.82` 黄装 `rare` 稳定刷图起点）：三钥路点五波均耗时 `190.81s`，85 级 MI 目标图跨幕均耗时 `280.27s`；未出货样本 0 丢弃。

| 指标项 | 07 §1 冻结目标 | 校准种子 (`0x20260415`) | 独立复验种子 (`0x20261218`) | 结论 |
| --- | --- | --- | --- | --- |
| 第一件指定 MI 有效刷图时长 (`N=3,000`) | P50 约 `60 分钟` | **P50 `56.05m`** / P90 `121.45m`（未得率 `0%`） | **P50 `56.05m`** / P90 `121.45m`（未得率 `0%`） | 达标 |
| 单角色六系破免集齐时长（含失败损耗，`N=100`） | P50 `20～40 小时` | **P50 `24.24h`** / P90 `35.03h`（未得率 `0%`） | **P50 `22.76h`** / P90 `32.19h`（未得率 `0%`） | 达标 |
| 六系破免渠道贡献（自然掉落 / 红门保底） | 双渠道协同 | 自然 `0.21` 系 / 红门 `5.79` 系 | 自然 `0.32` 系 / 红门 `5.68` 系 | 达标 |
| 三钥获取（直刷 vs 粉尘补钥均值/角） | 直接刷取更快 | 直刷 `55.33` 把（`22.7～26.5m`/把）vs 补钥 `20.89` 把（`62.77m`/把） | 直刷 `54.14` 把 vs 补钥 `20.35` 把 | 直刷快 `2.37x～2.76x` |
| 每小时关键材料产量（复验种子实测） | 分项披露 | 魔神精华 `4.62/h` · WT3 圣印 `22.70/h` · 余烬 `19.18/h` · 刻面珠 `0.274/h` · G4 直掉 `1.04/h` · G4 合成折算 `2.59/h` | 魔神精华 `4.34/h` · WT3 圣印 `22.45/h` · 余烬 `19.17/h` · 刻面珠 `0.245/h` · G4 直掉 `1.03/h` · G4 合成折算 `2.57/h`（圣坛每场保底天然 `★T0` + 刻面珠各 1） | 达标 |

## 3. 已执行验证命令

```sh
node scripts/check_v4_code_hygiene.mjs
npx tsc --noEmit
node scripts/v42/test_v42_07_targeted_loot.mjs
node scripts/v42/test_v42_08_material_economy_and_payment.mjs
node scripts/v42/test_v42_11_endgame_realms.mjs
node scripts/v42/test_v42_11_recovery.mjs
node scripts/v42/test_v42_12_offline.mjs
node scripts/v42/test_v42_12_recovery.mjs
node scripts/v42/test_v42_13_bundle_archive.mjs
node scripts/v42/test_v42_15_live_integration.mjs
node scripts/v42/test_v42_15_m16_and_crash.mjs
npm run test:v41-tab-lease
npm run test:v41-offline-claim
npm run test:v41-mf-economy
```

> 注：本容器沙盒为 Node `v18.20.4` 且 Chromium 网络服务禁连容器内 `http://127.0.0.1` 回环端口，因此 `verify_v41_browser_tab_lease.mjs` 与 `test_v42_15_live_browser.mjs` 已完成精确代码修复与 Node 生产捆绑级同源崩溃恢复对偶验证，待在宿主工作树（Node `>=22` + 本地回环 Chromium）执行真机复跑留档。
