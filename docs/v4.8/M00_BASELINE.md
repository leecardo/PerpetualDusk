# M00 · V4.8 的 v4.7.0 对照组

## 重放范围

2026-12-26 UTC，在独立的 `../v48-m00-5a9543a` 工作树复建 `5a9543a7350d169c16c89d96c440dd8ad8a98a7e`（detached HEAD）。开发起点 `3cb5c6d` 与它在 `docs/` 外无差异。对照[历史回执](../v4.7/V47_RELEASE_AUDIT.json)，本次另行生成回执，未覆盖历史文档。

Linux arm64，4 个可用 CPU，Node v26.15.1，npm 11.21.3，Vite 6.4.6，Chromium 148.0.7778.0。以下命令从开发树执行，复跑时选用新的空目录。WT0 必须在本次矩阵落盘后运行，不能读取历史兜底文件。

```sh
set -eu
git worktree add --detach ../v48-m00-5a9543a 5a9543a7350d169c16c89d96c440dd8ad8a98a7e
cd ../v48-m00-5a9543a
npm ci --offline --no-audit --no-fund
mkdir -p reports
test -z "$(git status --porcelain)"
npm run verify:release >reports/m00.log 2>&1
test -s reports/4.7.0_BALANCE_METRICS.json
node scripts/v46/test_v46_07_dual_balance_and_wt0_survival.mjs --full-8400 >reports/m00-wt0.log 2>&1
test -z "$(git status --porcelain)"
sha256sum package-lock.json dist-singlefile/index.html reports/4.7.0_*.json
git ls-files -z '*.webp' | xargs -0 sha256sum | sha256sum
```

离线安装依赖本地 npm 缓存；冷环境去掉 `--offline`，仍使用同一锁。原始文件保留在上述隔离树的 `reports/`，不入 Git。报告含时间戳，下面的报告指纹只标识本次样本，重跑应比对字段而非时间。

## 结果与指纹

`verify:release` 用时 1,142.36s。卫生检查 486 文件零违规，类型检查与双构建通过；核心 115、统计 3、Chromium 17 套通过，跳过 0。`workingTreeDirty=false`，`distZeroClobberVerified=true`，`l4ReleaseReady=true`。与历史回执相比，耗时和生成时间不同，Web 摘要相同。

| 对象 | 规模 / 口径 | SHA-256 |
| --- | --- | --- |
| `package-lock.json` | npm ci | `f1ab11592481c72c69db3f2cf636ab6d0ae96c9d69c95fdda831ad28d53f5dab` |
| WebP | 680 张，3,499,976 B；按 Git 路径顺序对 sha256sum 清单再取摘要 | `93c2e0be05f1ab0db6f2550c82734c76ba993ebee0da76094653cebdff6864e4` |
| `dist/` | 文件合计 9,359,156 B，Stage E 树摘要 | `8faf217ccbf4bc2acc871d1caa17274c25bf6fcdda547d4a44ed90423b9eb5c1` |
| `dist-singlefile/index.html` | 10,715,473 B | `c8283c4ec19b06370c845038cd4cd2bce99f31ff7769027fdb7ce8d41013dafa` |
| `4.7.0_RELEASE_AUDIT.json` | 五阶段回执 | `8ed1454d310833de9a01615a1e84f64d5d6d914a5668c381a59fa2d84f82e05e` |
| `4.7.0_BALANCE_METRICS.json` | A、B、构筑及经济 | `02c5f76ff6dd13846b1b86629b957907409182e42ac070fa055ffbd824d62aaa` |
| `4.7.0_V47_STAGE_REPLAY_TELEMETRY.json` | 六世界与冷开 | `ca059108f90102e039da72bbcc3a2225ea8212145d8eb040411a1e6b16c21ec0` |
| `4.7.0_M07_WT0_SURVIVAL.json` | 全量 WT0 | `c27cdfcaea3d8e18befdd68fd5d5f9a4779c0f89a88c869efc088fc6e25f921f` |
| `m00-2b.json` | 2B-L 三组逐种子数据 | `27948278d347fea14f0805eed58f4c77c4c225c7cdd535322f99e420a9c5dd96` |

## 旧口径样本

- A/B 共用 `0x20261219 / 0x20261220 / 0x20261221`。A 为 Lv.75、噩梦怪物 Lv.55，群怪 5 波上限 3,000F，首领 1 场上限 2,500F。420 格 × 3 = 1,260 场；毕业群怪、毕业首领、裸装群怪跨度依次 3.82×、4.27×、6.98×。毕业首领击杀率 100%，最高无动作 3.63%；旧 35% 门禁只查首领。B 实计 756 场，`violations=[]`；构筑卡 405/405。旧汇总不能区分死亡重置与清波，也不作为新门禁通过依据。
- WT0：42 路 × 100 种子 × 达标/缺抗，15 波。种子 `(0x20264600 + i * 0x9e37) >>> 0`，临界扩样 `(0x20270000 + i * 0x85eb) >>> 0`，`i=0..99`。
- 全量 WT0 8,400 场通过，42/42 路达标，最低通过率 97%，最小差值 +70 个百分点，满血秒杀 0，无临界扩样。

M00 阻塞项和延期项均为 0。仅冻结旧版基线，不代表 v4.8 放行。浏览器为桌面 Chromium 仿真，未验物理手机、Tauri 安装包。

## §1.3 回归索引

以下均为本次运行的旧套件，编号为 `scripts/v47/` 前缀。新逐帧归因与跨版本比较留给 M01/M05。

| 范围 | 复核点与证据 |
| --- | --- |
| 催化、萃取 | `test_v47_02/03/05/08`：34F 拒绝、35F 可催化，易伤不重复，六排列选 115F 满毒，D06 默认关。下方独立复测 2B-L 自然蓝、禁 Q、充足蓝均值分别 2,391,167 / 989,350 / 5,289,157。 |
| 付血、驻场 | `test_v47_02/03/04/08/10`：4B 安全线等号拒绝，5A 逐锤判距与 T 移位，余一充能折算 85 而非 255。 |
| 存档、离线 | `scripts/v4/test_p1a_foundation_progression_storage.mjs`、`scripts/v41/test_v41_tab_lease_preemption.mjs`、`test_v47_09`、`verify_v47_m06`：普通/专家分域、租约恢复、离线证据冷开、满仓不重领、同槽换人和祭坛重验。单文件冷开前后 rev=2、金币 1077，贴图可用。 |
| 操作 | `test_v47_11`、`verify_v47_m03/m05/m06/m07`：1280×800、360×800、390×844，F1～F5 合计各 13 步，F6 各 2 步，角色、行囊、祭坛返回均通过。截图见 `reports/v47_m07_evidence/`。 |
| 舞台 | `test_v47_06/10`、`verify_v47_m06/m07`：同帧先结旧桶 100，四流 470771～470774，六世界各 120F 配对，关闭表现与换波排空通过，残环、毒雾均 0。 |

在基线树复核 2B-L（95% FCR、120s、460301～460310）：

```sh
node --input-type=module >reports/m00-2b.json <<'JS'
import assert from 'node:assert/strict';
import { loadV47CombatApi, runPairedDiagnosticGroupV47 } from './scripts/v47/_m01CombatBaselineHelpersV47.mjs';
const { api, cleanup } = loadV47CombatApi();
try {
  const groups = [{}, { qFilter: 'forbid_q' }, { infiniteMana: true }].map(opts =>
    runPairedDiagnosticGroupV47(api, { classId: 'c2_necromancer', masteryId: '2B', frames: 3000, fcrPct: 95, ...opts }));
  assert.deepEqual(groups.map(g => g.meanDamage), [2391167, 989350, 5289157]);
  console.log(JSON.stringify(groups));
} finally { cleanup(); }
JS
```
