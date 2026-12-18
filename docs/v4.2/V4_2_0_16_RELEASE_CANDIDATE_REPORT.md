# V4.2.0.16 候选版（RC）收口与全量复核报告

日期：2026-12-18；基线：包含 `.1`～`.15` 全部分片合流的 `4.2.0-10`（严格遵守 `04 §1.2`「只在发布授权后统一升版」，未擅改 `package.json#version` 为正式发布号，同时将三端版本源统一对齐至 `4.2.0-10`）。

## 1. P4-C（`F-08` ～ `F-10`）工程化收口清单

- **`V4.2-F08`（统一版本事实源与无 `.git` 容错）**：
  - 新增 `scripts/v41/release_version_meta.mjs`，统一从 `package.json#version` 动态派生版本号与报告输出路径（`V4_2_0_10_RELEASE_AUDIT.json`、`V4_2_0_10_BALANCE_METRICS.json`、`V4_2_0_10_BALANCE_REPORT.md`、`V4_2_0_10_BROWSER_E2E_REPORT.md`）。
  - 改造 `audit_v41_release.mjs`、`benchmark_v41_balance_matrix.mjs`、`balance_report_writer.mjs`、`test_v41_browser_e2e_journey.mjs` 移除全部 `v4.1.0.20` / `V41_020_*` 硬编码；无 `.git` 环境下 `gitHead` 安全回退 `'unknown'`、`workingTreeDirty` 安全返回 `null` 不崩溃（已在无 `.git` 沙盒实跑 `benchmark_v41_balance_matrix.mjs` 验证写盘通过）。
- **`V4.2-F09`（多端元数据、变更日志、动态图集计数与 8 职业译名唯一源）**：
  - `src-tauri/tauri.conf.json#version` 由旧 `2.0.0` 同步对齐至 `package.json#version`（`4.2.0-10`），与 `src/releaseVersion.ts` 三端严格同源。
  - `scripts/build_targets.mjs` 移除硬编码 `190 binary .webp files`，改为动态汇总 `src/render-stage/assets/spriteAtlasMeta.json` 实际条目数（实测输出 `668 binary .webp files`）。
  - `src/ui-shell/controllers/v41ItemFormatterZh.ts` 导出冻结唯一常量 `CLASS_LABELS_ZH_V41`（`元素法师 / 死灵法师 / 星界术士 / 血誓战士 / 圣辉骑士 / 暮影刺客 / 逐风游侠 / 荒野德鲁伊`），`v41MainCodexController.ts` 直接复用该常量，彻底消除 `死灵术士 / 圣殿骑士 / 暗影刺客` 等旧异名混用。
  - `CHANGELOG.md` 补齐 `v4.1.0.12`～`v4.1.0.21` 与 `v4.2.0-rc` 核心里程碑记录。
- **`V4.2-F10`（自动化测试脚本环境兼容性加固）**：
  - `package.json` 声明 `"engines": { "node": ">=22.0.0" }`。
  - `scripts/v41/cdp_browser_harness.mjs` 与 `scripts/v41/cdp_browser_helper.mjs` 启动参数均补入 `'--no-proxy-server'`；`userDataDir` 清理升级为 `{ recursive: true, force: true, maxRetries: 5, retryDelay: 120 }` 并包裹 `try/catch` 防句柄延迟释放抛 `ENOTEMPTY`。
  - `scripts/test_fonts.mjs` 前置校验 `PLAYWRIGHT_MODULE` 并尝试回退 `import('playwright')`，不可用时打印清晰用法提示并以退出码 `1` 退出，消除 `ERR_INVALID_ARG_TYPE`。
- **阶段聚合总入口与发布审计**：
  - 新增 `scripts/v42/test_v42_16_release_candidate.mjs`（F-08～F-10 精确断言）与阶段总入口 `scripts/v42/test_v42_p4_endgame_realms.mjs`（支持 `--with-browser` 串联 CDP 真机套件），并输出 `docs/v4.2/V42_RELEASE_AUDIT.json`。

## 2. 全量门禁实测结果与产物指标

- **通用构建与代码卫生门禁（全部实测通过）**：
  - `node scripts/check_v4_code_hygiene.mjs`：扫描 `286` 个 V4/V4.1/V4.2 核心与存储模块，LF 与模拟 CRLF 下均 **`0 violations`**（`catalogUniquesAndSetsV41.ts` `13,823 B`、`sets18ThreePieceV41.ts` `11,460 B`、`frameStepper.ts` `22,166 B`）。
  - `npx tsc --noEmit`：**`0 errors`**。
  - `npm run build`（Vite Web 多文件）：`296 modules`，`dist/assets/index-*.js` `1,384.90 kB`（gzip `393.93 kB`），`core-sim-engine` `820.96 kB`，`core-sim-data` `659.29 kB`，`render-stage` `258.79 kB`，`storage-adapter` `242.92 kB`，`668` 张 WebP（`3,456,512 B`），`0` 预览 PNG 混入。
  - `npm run build:singlefile`：`dist-singlefile/index.html` **`9,877.04 kB`**（gzip `5,738.59 kB`）。
- **V4.2 阶段与分片门禁（Node 全链路实测通过）**：
  - `test_v42_p0_atlas_integrity.mjs`（M01）、`test_v42_p0_baseline.mjs`（F01/F03/F05/F08 基线与四流快照）、`test_v42_p0_storage.mjs`（F02 单角与 M11/M18）、`test_v42_04_waypoint_catalog.mjs`（M03）、`test_v42_0_5_monsters_and_status.mjs`（M04/M13）、`test_v42_0_6_waves_and_combat.mjs`（M04/M07/M13/M14）、`test_v42_07_targeted_loot.mjs`（M05/M06/M08/M09）、`test_v42_08_material_economy_and_payment.mjs`（M11/M12/M16）、`test_v42_11_endgame_realms.mjs` & `test_v42_11_recovery.mjs`（M08/M09/M11/M12/M17/M19/F07）、`test_v42_12_offline.mjs` & `test_v42_12_recovery.mjs`（M10/M11/M15/M17/M19）、`test_v42_13_bundle_archive.mjs`（F02 整包/M11/M18）、`test_v42_15_live_integration.mjs` & `test_v42_15_m16_and_crash.mjs`（P4-A/B 全链路、跨库第 4 波崩溃恢复与 M16 独立种子复验）、`test_v42_16_release_candidate.mjs`（F08～F10）、以及总入口 `test_v42_p4_endgame_realms.mjs` **全部通过**。
- **既有 V4 / V4.1 回归与 360 场景平衡矩阵（全部实测通过）**：
  - `test:v4-p0`、`p1a`、`p1b`、`p2a`、`p2b`、`p3a`、`p3b`、`p4a`、`roadmap05`（`9/9 PASS`）；
  - `test:v41-m0`、`m1`、`m2`、`m3`、`m4`、`ui-integrity`、`p0-bridge`、`p2-affixes`、`p3-uniques-relics-merc`、`regression`、`live-loot`、`gear-effects`、`live-rescue`、`tab-lease`、`offline-claim`、`mf-economy`（`16/16 PASS`）；
  - `benchmark_v41_balance_matrix.mjs`：360 场景 × 3 种子 + 64 双职精研全绿（毕业装单首领极值比 `4.41x <= 4.5x`，0 失活槽位，0 死链溢出）。

## 3. 未运行项与发布前宿主补跑清单（按 04 §3 如实披露，未运行不计通过）

当前执行沙盒为受限 Linux 容器（Node `v18.20.4`，且 Chromium 网络进程隔离了容器内 `127.0.0.1` HTTP 回环访问），以下依赖 **Node `>= 22.0.0`（全局 `WebSocket` / 原生 `.ts` 加载）+ 本地回环 Headless Chromium** 或真机长时挂机的验收项在本容器未运行，须在宿主 `/home/ubuntu/projects/PerpetualDusk-worktrees/`（Node `>= 22`）执行放行复验：

1. `npm run test:v41-browser-lease`（`node scripts/v41/verify_v41_browser_tab_lease.mjs`，验证本轮已修复的 frozen snapshot 第 4 波 `publish` 真机 `Page.crash` 自动解锁续领）；
2. `node scripts/v42/test_v42_p4_endgame_realms.mjs --with-browser`（串联 `test_v42_13_bundle_browser.mjs`、`test_v42_14_endgame_ui.mjs`、`test_v42_15_live_browser.mjs` 双视口 `1280×800` / `390×844`）；
3. `node scripts/v42/test_v42_p1_stage.mjs`、`node scripts/v42/test_v42_p2_waypoints_and_ecology.mjs`、`node scripts/v42/test_v42_p3_targeted_loot.mjs`、`npm run test:v41-jewel-relic-lifecycle`、`npm run test:v41-browser-e2e`；
4. 5 分钟硬核模式真机挂机观察与发布授权后的正式版本号统一升版。
