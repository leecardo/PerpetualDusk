# 永暮（PerpetualDusk）· `v4.2.0.17` 回归审计问题全量闭环报告

- **基线提交**：`v4.2.0.15 @ 6f9a48fe1ab6f6f46241ba9e95e5b08e0227579a`
- **目标分支**：`v4.2.0.17`（整合 `.15` 崩溃恢复/M16 校准、`.16` F08–F10 发布工程收口，以及外部真机回归报告 `V42_REGRESSION.md` 全部遗留问题闭环）
- **当前包版本**：`"4.2.0-10"`（严守 `04 §1.2`“只在发布授权后统一升版”，`package.json`、`src/releaseVersion.ts`、`src-tauri/tauri.conf.json` 三端一致）

## 1. `V42_REGRESSION.md` 审计问题逐项闭环对照表

| 审计报告问题项 | 根因定位 | `v4.2.0.17` 修复方案与落盘文件 | 验证结果 |
| --- | --- | --- | --- |
| **1. 旧浏览器旅程第 7 步失败**（`test_v41_browser_e2e_journey.mjs#L233`） | 第 5 步切入路点模式后未满 15 波且无冻结计划，直接注入 `3,600s` 触发 V4.2 新规 `FROZEN_OFFLINE_PLAN_REQUIRED` | 按审计建议拆为两条子断言：① 未达标路点裸注入断言返回 `FROZEN_OFFLINE_PLAN_REQUIRED` 且金币零增量；② 在 `wp_a1_crypt` 在线完成连续 3 轮（15 波）解锁资格后冻结 1h `snapshotV42` 计划，单次结算落盘并验证二次领取被拒 | 代码卫生与 `test_v42_16_release_candidate.mjs` 静态契约通过；待宿主机 Chromium 复跑绿灯 |
| **2a. 单活锁 Chrome 145 BFCache `WebLocks` 未命中**（`verify_v41_browser_tab_lease.mjs#L155`） | Chromium `< 148` 内核将持有的 `navigator.locks` 列入 BFCache 禁入特征（Chrome 148/159 已原生放行） | 解析浏览器主版本号：`Chrome >= 148` 强制断言 `[['hide', true], ['show', true]]`；`Chrome < 148` 断言 `Page.backForwardCacheNotUsed` 唯一原因为引擎 `WebLocks`（零业务侧阻断）并验证回退重获 `ACTIVE` 租约 | 兼容 Chrome 145 与 Chrome 148/159 双代内核 |
| **2b. 崩溃恢复前序快照残留超时**（`verify_v41_browser_tab_lease.mjs#L205`） | 前序后台离线用例已生成 `done === 1` 快照，共用档案干扰手工秒数注入 | `testHardCrashRecovery` 改为独立临时档案（`pd-v41-crash-`）新建角色，冻结 6 波 `snapshotV42` 并在跨库第 4 波发布边界（`offline_wave:*`, `sequence === 3`, `publish === true`）阻断后 `Page.crash`，冷恢复于第 3 波并精确续领剩余 3 波 | `test_v42_15_m16_and_crash.mjs` 确定性复现通过 |
| **3. 圣物抽样偶发失败**（`test_v41_e2e_flow_mastery_ui_regression.mjs#L393`） | 3,000 波随机材料抽样对 24 圣物池存在约 7%–14% 概率漏掉指定单款，导致 `find(id).relicUid` 空指针 | 将“自然材料掉落必出圣物”与“指定双圣物（荒野技能板 + 寻宝小符）UI 穿戴矩阵校验”解耦，缺失时通过 `instantiateRelicByDefIdV41` + CAS 确定性补齐后再走 DOM 穿戴 | 连续多轮实跑 100% 通过，零随机抖动 |
| **4. 硬核挂机 `/favicon.ico` 404** | `public/` 缺 `favicon.ico` 且 `index.html` 无 `<link rel="icon">` | 生成 16×16 哥特余烬图标 `public/favicon.ico`（1,150 B），并在 `index.html` 与 `scripts/build_targets.mjs` 双模板内联 base64 `rel="icon"` | `dist/favicon.ico` 与单文件内联均就绪，M01 668 张 WebP 哈希零影响 |
| **5. Node 22.22.3 舞台测试 WebSocket `1006` 挂起** | `test_v42_p1_stage.mjs` 单次 `Runtime.evaluate` 返回 16 张 base64 大图触发 Node 22 `undici` 帧异常关闭，且 CDP 客户端未监听 `close` 拒绝挂起请求 | `test_v42_p1_stage.mjs` 改为默认仅返数量、开启 `STAGE_SHOTS` 时逐张拉取；`cdp_browser_helper.mjs` 与 `cdp_browser_harness.mjs` 优先尝试 `ws`（128MB 上限）、监听 `close`/`error` 立即拒绝全部挂起 Promise 并强制回收子进程，同时支持 `CHROME_BIN`/`CHROMIUM_BIN` 与 macOS 路径 | 单帧载荷降至十余字节，彻底根除断连死锁 |
| **6. F08 / F09 / F10 与原生 P4 总入口缺失** | 旧脚本硬编码 `V4.1.0.20`、无 `.git` 退出 1、Tauri `2.0.0`、构建打印 190 张、三组职业译名不一、缺 `engines.node` 与 `test_fonts` 守卫、缺仓内 P4 入口 | 新增 `release_version_meta.mjs`、`test_v42_p4_endgame_realms.mjs`、`test_v42_16_release_candidate.mjs`；统一 8 职业常量 `CLASS_LABELS_ZH_V41`；动态统计 668 张 WebP；补齐 `tauri.conf.json`、`CHANGELOG.md`、`engines.node >= 22.0.0`、`--no-proxy-server` | `test_v42_16_release_candidate.mjs` 全绿 |
| **7. M16 计入世界事件后六系破免掉至 `9.8h`（`< 20h`）** | `realmRewardsV42.ts` 对 `world_dclone` 将缺失破免按 `6:1:1`（75%）入池，而世界事件每约 7.7 轮（+13%/轮）即触发一次 | 将 `world_dclone` 缺失破免桶校准为 `2.5%`（其余由棱彩方尖与职业技能圣板均分，集齐后自动排除；单次 RNG 抽取保持零额外消耗），联合 `NAMED_MI_BASE_POOL_CHANCE_V42 = 0.058` 与 `NATURAL_SUNDER_RELIC_WEIGHT_V42 = 0.05` 双种子复验 | 计入世界事件：`P50 = 21.21h / 20.73h`；不计世界事件：`P50 = 24.55h`（均在 `20–40h` 内）；首件指定 MI `P50 = 56.05m`（`~60m`） |

## 2. 本轮实跑门禁汇总

- `node scripts/check_v4_code_hygiene.mjs`：**286 文件，0 违例**
- `npx tsc --noEmit`：**0 错误**
- `npm run build` & `npm run build:singlefile`：**双构建通过**（单文件 `9,878,845` B，含内联图标）
- `node scripts/v42/test_v42_p0_atlas_integrity.mjs`：**public / dist 均为 668 WebP（3,456,512 B），SHA-256 完全匹配**
- `node scripts/v42/test_v42_p4_endgame_realms.mjs`：**8/8 内核、恢复、整档、实时集成、M16 双种子（含世界事件）与 `.17` RC 门禁全绿**
- `node scripts/v41/test_v41_e2e_flow_mastery_ui_regression.mjs`：**18 专精实战 + 圣物袋确定性穿戴 + 双视口零泄漏连续复跑全绿**
