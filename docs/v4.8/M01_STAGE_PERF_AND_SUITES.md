# M01 舞台性能基线与门禁套件迁移台账

## 1. 同机 5x 舞台性能与 10 分钟耐久基线（§6.4）

复现脚本：`scripts/v48/collect_v48_m01_stage_perf.mjs`（配合 `scripts/v48/stagePerfBrowserProbe.mjs`），冻结产物：`docs/v4.8/M01_STAGE_PERF_BASELINE.json`（原始分段与逐分钟数据落盘于 `reports/v48/m01/stage-perf-rounds.json` 与 `reports/v48/m01/stage-perf-soak10m.json`）。

- **测试环境**：Linux x64（AMD Ryzen 7 7745HX，16 逻辑核），Node v26.15.0，`HeadlessChrome/159.0.8154.6`，视口 `1280×800`（`DPR=1`），画风 `hd2d_diorama`，标准特效（`lowFxMode=false`），倍速 `5x`，`AudioContext=running`，`performance.memory` 开启，四流种子固定（`0x20261219 / 0x20261220 / 0x20261221 / 0x48010001` 加固定段偏移）。
- **6 条高压代表路线**：`4A-L`、`6C-L`、`7A-L`、`2B-L`、`5C-L`、`2A-L+8A`（亡灵军团 10 召唤体 + 8A 有限灾变驻场混合压力）。
- **预热 30s + 3×60s 三轮中位**：
  - 全局中位：`paintP50 = 9.4 ms`、`paintP95 = 19.1 ms`、`paintP99 = 23.1 ms`（三轮 `>50ms` 长帧均为 `0`）。
  - 分路线 P50 / P95 / P99（ms）：`4A-L` `10.0 / 14.7 / 16.4`；`6C-L` `8.2 / 12.3 / 13.9`；`7A-L` `9.3 / 12.9 / 14.7`；`2B-L` `8.0 / 11.9 / 13.9`；`5C-L` `9.8 / 13.6 / 15.5`；`2A-L+8A` `18.0 / 23.5 / 26.4`。
  - 峰值并发与吞吐：并发 VFX 峰值 `18`，每秒创建 `33.75～34.31/s`、每秒驱逐 `32.29～32.86/s`，队列峰值 `75～79`（飘字峰值 `18`、待结 DoT 桶 `2`），音频活跃节点峰值 `27`。
- **连续 10 分钟耐久（`601.132s`，`23,515` 渲染帧 / `70,613` 逻辑帧）**：
  - 全程 `paintP50 = 9.6 ms`、`paintP95 = 19.0 ms`、`paintP99 = 22.9 ms`，`>50ms` 长帧 `0`（`>33.3ms` 仅 `5` 帧）。
  - 并发 VFX 峰值 `19`，累计创建 `20,767`（`34.55/s`）、驱逐 `19,807`（`32.95/s`），队列峰值 `79`。
  - 结束时活跃音频节点回落至基线 `2`（峰值 `26`，累计创建 `4,796` / 释放 `4,742`），JS Heap 结束 `60.8 MB`（起始 `37.7 MB`），页面异常 `0`。

## 2. M00 → M01 门禁套件保留、迁移与新增关系（§9.2）

逐套件映射冻结于 `docs/v4.8/M01_SUITE_MIGRATION.json`，由 `scripts/v48/test_v48_04_m01_baseline_and_suites.mjs` 逐路径核验：

| 类别 | M00 (`v4.7.0`) 基线 | 原样保留 | 断言升级迁移 | M01 新增 (`scripts/v48/`) | M01 当前合计 |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 核心确定性套件 (`Stage B`) | `115` | `113` | `2`（另含 1 项子脚本迁移） | `4` | `119` |
| 统计与经济套件 (`Stage C`) | `3` | `3` | `0` | `0` | `3` |
| 真实 Chromium 套件 (`Stage D`) | `17` | `17` | `0` | `1` | `18` |

- **2 项顶层迁移确定性套件 + 1 项图集子脚本**：`scripts/v42/test_v42_p0_atlas_integrity.mjs`、`scripts/v47/test_v47_01_m01_baseline_and_gates.mjs`、`scripts/v47/test_v47_07_m07_release_closure_and_t01_t10.mjs` —— 将硬编码 `680 / 3,499,976 B` 升级至 `scripts/v48/atlasStage.mjs` 审定阶段清单（M01 `708 / 3,589,366 B`），同时完整保留旧 680 张精灵逐键 SHA-256（`d7540613...`）回归断言。
- **共享仿真/门禁辅助模块增量扩展**：`scripts/v41/balance_sim_core.mjs`（新增可选 `traceV48` 波次与无动作归因，默认口径零变化）、`scripts/v41/balance_loadout_presets.mjs`、`scripts/v44/matrix_b_allocation_archetypes.mjs`、`scripts/v43/run_gates_v43.mjs`、`scripts/check_v4_code_hygiene.mjs`。
- **5 项 M01 新增套件**：`test_v48_01_atlas.mjs`、`test_v48_02_wave_trace.mjs`、`test_v48_03_probe_replay.mjs`、`test_v48_04_m01_baseline_and_suites.mjs` 及浏览器套件 `verify_v48_m01_browser_stage.mjs`。
