# PerpetualDusk V4 (`庇护所编年史`) · 终局发布证据报告 (`RELEASE_EVIDENCE.md`)

- **引擎架构版本**：`4.0.0`（应用包版本 `2.0.0-v102`，已完整合并 `v3.1` 全部 4 项基线修复与特性）
- **发布总门禁结论**：**`ALL GREEN`（`blockersCount = 0`）**
- **机器可复核证据归档**：`docs/v4/P4_MATRIX_SUMMARY.json`（300 卡全量实测矩阵）、`docs/v4/P5_RELEASE_AUDIT.json`（终局消融、吞吐、并发浸泡、构建隔离与洁净度审计）

## 1. 全阶段（`P0`–`P5` / `Batch 0`–`Batch 9`）准出验收总览

| 阶段 | 核心交付范围 | 自动化门禁脚本 | 实测结果 |
| --- | --- | --- | --- |
| **P0** | 反巨型代码块门禁、零 DOM 契约、8 职业分片注册表（18 主 / 18 副 / 8 精研 / 56 有向对 / 300 卡索引） | `npm run test:v4-p0` | `PASSED` |
| **P1** | 4 流独立 RNG、10 时间域、`65/35` 前置给点、四端 CAS 双槽存储、三态编译器、`V4-M01..V4-M12` 黄金向量 | `npm run test:v4-p1a` / `test:v4-p1b` | `PASSED`（误差 `< 1e-9`） |
| **P2** | 8 阶段 `25 FPS` 帧推进器、10 道触发门控、7 类契印状态机、4 垂直原型（`1A/8B/2A/8A`）与 `15,000F` 切片同核一致性 | `npm run test:v4-p2a` / `test:v4-p2b` | `PASSED`（哈希 100% 比特一致） |
| **P3** | 18 主专精 × 36 条 `L/R` 分支 × 18 觉醒、V4 五基础底材表、有限 FP 工坊（零 LP）、36 纯主职普通五章确定通关 | `npm run test:v4-p3a` / `test:v4-p3b` | `PASSED`（`36/36` 通关，零刷材料套利） |
| **P4** | 18 副专精、8 本职精研、56 有向契印（含 `7+8` 单狼特例）、6 组高风险对向对照及 **300 张配置卡全量实测** | `npm run test:v4-p4a` / `test:v4-p4b` | `PASSED`（**`300/300` `passed`**） |
| **P5** | `ui-shell` 预览与遥测面板、`render-stage` 15 项新动作视觉音效、`main.ts` 一次性切换与旧核物理清理、八职业消融实验与吞吐浸泡审计 | `npm run audit:v4-release` | `PASSED`（`blockersCount = 0`） |

## 2. 八大职业反事实移除实验（Counterfactual Ablation）

| 用例编号 | 职业与基准构筑 | 单一移除／切换机制 | 观测指标 | 基准值 | 移除后值 | 结论 |
| --- | --- | --- | --- | ---: | ---: | --- |
| `ABL-C1-TRANSMUTE` | `c1_elementalist` (`1A+3A`) | 移除副系单跳转译通道 `t -> 0` | `transmutedOrbitQuality` | `1.950` | `0.000` | `PASS` |
| `ABL-C2-SUMMON-FRONTLINE` | `c2_necromancer` (`2A+4C`) | 移除前排亡灵卫士编队容量 | `heroRemainingLifeUnderBossPressure` | `660.0` | `1.0` | `PASS` |
| `ABL-C3-KEYSTONE` | `c3_astromancer` (`3A+1A`) | 单变量消融有向契印 `k: 4 -> 0` | `totalBossDamage900F` | `26,256.9` | `25,667.9` | `PASS` |
| `ABL-C4-SELFBURN-HYSTERESIS` | `c4_bloodsworn` (`4B+5A`) | 关闭沸血双阈值自燃牺牲机制 | `totalBossAndPackDamage750F` | `44,606.6` | `42,775.4` | `PASS` |
| `ABL-C5-MANA-AURA` | `c5_paladin` (`5A+3B`) | 移除回蓝光环续航补给 (`24/s -> 5/s`) | `manaSupplyToDemandRatio` | `0.768` | `0.410` | `PASS` |
| `ABL-C6-KICK-BASE-K` | `c6_assassin` (`6B+2B`) | 削减铁靴 `K` 基数 (`145 -> 15`，武器不变) | `totalFinisherDamage750F` | `20,187.1` | `7,150.9` | `PASS` |
| `ABL-C7-WOLF-VS-EXPERTISE` | `c7_ranger` (`7B+8C` vs 精研) | 同 16 点副系预算切回纯职游侠精研 | `entityWolfCompanionCount` | `1` | `0` | `PASS` |
| `ABL-C8-PAID-TRIGGER` | `c8_druid` (`8B+1A`) | 移除狼人多段狂袭挂载的付费电弧触发器 | `paidTriggerFiredAndDamage` | `26,368.0` | `23,680.0` | `PASS` |

## 3. 性能吞吐与极端并发对象浸泡审计

- **Node 单核纯仿真吞吐**：8 小时离线 `720,000F` 同核结算耗时 **`1.229 秒`**（`< 5.0s`），单核吞吐 **`585,634 FPS`**（`>= 150,000 FPS`）。
- **极端同屏对象压力浸泡（`2,500F`）**：峰值 `12` 召唤物 + `12` 机关 + `46` 飞行分裂弹体 + `8` 持续场，**`0` 次 `OOB/NaN`**，资源账本环形缓冲严格 `<= 64`。

## 4. `v3.1` 四项基线修复与特性合并记录

1. **`fix(campfire): frame stage with dark border, shrink intro panel, and fix corner actor selection`**：
   - 合入 `CampfireLobbyModal.tsx`（深黑留白框 `#campfireStageFrame` + 内暗角 `.campfire-stage-vignette` + 紧凑不遮挡底部向导面板）、`gothicTheme.css`（`.campfire-actor-hotspot` 叠加热区与悬停微光）及 `codexAndBuildController.ts`（`getCampfireArcOrder`、`getCampfireActorAnchor` 同源坐标锚点、角落先驱扩宽命中盒 `sx ± 44` 与鼠标/键盘焦点悬停反馈，同时底层数据继续对接 `campfireProfilesV4`）。
2. **`build: isolate release auditor and untrack generated prototype`**：
   - 适配至 V4 架构：从 `src/core-sim/v4/index.ts` 与 `v4LiveSession.ts` 中解耦移除 `validation/` 导出，使生产构建包（`dist/` 与 `dist-singlefile/`）彻底剥离 300 卡矩阵与反事实消融测试器；`.gitignore` 忽略 `/prototype/d2_roguelike_idle.html` 并从源码包剔除生成产物目录 `prototype/`。
3. **`docs: add v3.1 deployment guide and i18n roadmap`**：
   - 合入 `docs/v3.1/MANUAL_DEPLOYMENT.md`、`docs/v3.1/perpetualdusk_v3.1_deployandi18n.md` 与 `docs/FONTS.md`。
4. **`feat: self-host theme fonts with local subsets`**：
   - 合入 7 套本地子集化 WOFF2 字体（`src/ui-shell/assets/fonts/*.woff2` + `manifest.json`）、9 份上游开源字体授权文件（`public/licenses/fonts/**`）、`src/ui-shell/styles/fonts.css`、`postcss.config.cjs`、`tailwind.config.cjs`、`scripts/prepare_fonts.py` 与 `scripts/test_fonts.mjs`；移除 `index.html` 与 `scripts/build_targets.mjs` 中全部外网 Tailwind CDN 及 Google Fonts 链接，实现 Web 多文件与单文件 HTML 100% 离线自托管样式与字体。
