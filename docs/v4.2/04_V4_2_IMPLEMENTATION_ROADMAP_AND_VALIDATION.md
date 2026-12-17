# 04｜V4.2 分阶段实施路线图、验证向量与发布门禁

**状态**：实施规格冻结。V4.2 按 `P0`～`P4` 五个里程碑顺序落地，每阶段必须满足独立自动化与构建准出条件，**绝不允许带卫生红灯、旧门禁失败或仅静态检查通过就标为完成**。

---

## 1. 五阶段实施路线图

```mermaid
flowchart LR
  P0["P0 卫生归零与 64 图集纯净入库"] --> P1["P1 渲染桥接：5魔神+24单位+8舞台+防叠模"]
  P1 --> P2["P2 20路点单一源 + 22生态怪 + 词缀/诅咒/苦痛/经验"]
  P2 --> P3["P3 定向特产 + 18冠名特绿 + G4/钥匙/播报"]
  P3 --> P4["P4 四大秘境状态机 + 工坊UI统一 + 离线对齐 + 全量验收"]
```

### V4.2-P0：`.21` 前置止血、卫生归零与素材包纯净入库

- **任务清单**：
  1. **卫生红灯归零（`F-03`）**：拆分 [catalogUniquesAndSetsV41.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/itemization/catalogUniquesAndSetsV41.ts)（`24,639 B → < 20 KB`），并同步瘦身 `frameStepper.ts`（`24,521 B → < 22 KB`）与 `sets18ThreePieceV41.ts`（`24,433 B → < 22 KB`）；在 `check_v4_code_hygiene.mjs:297` 按 `\r\n → \n` 归一化字节体积并增补 `.gitattributes`。
  2. **`.21` 高危回归止血（`F-01 / F-02(止血) / F-05 / F-06 / F-08(版本基线)`）**：详见 [05_V4_1_0_21_AUDIT_AND_PRE_V42_FIX_SPEC.md](05_V4_1_0_21_AUDIT_AND_PRE_V42_FIX_SPEC.md)——恢复《破界奥术契石》“破免”检索并补全 `playerCatalog.ts` 属性展开；关闭 `shellArchiveCodecV4.ts` 旧 V2 前缀、修正备份 FAQ 并解除 `v41SanctuaryController.ts` 跨模式/次槽导入硬卡死；修正圣典破免自损 `-70% → -35%`；离线战报改用 `reconcileOfflinePlan` 真实 `wavesSettled`；对齐 `package.json#version` 与 `src/releaseVersion.ts`。
  3. **64 图集纯净入库**：编写资产同步校验脚本，按 `03 §2` 将 ZIP 中 64 张 `.webp` 写入 `public/assets/sprites/<bank>/`，覆盖 `public/assets/atlas-manifest.json` 与 `src/render-stage/assets/spriteAtlasMeta.json`，严格跳过两张 `preview_*.png`，新增 `scripts/v42/test_v42_p0_atlas_integrity.mjs`。
- **准出门禁**：
  - `node scripts/check_v4_code_hygiene.mjs`（LF 与模拟 CRLF）输出 `0 violations`；
  - `npx tsc --noEmit`、`npm run test:v41-m4`、`npm run test:v41-offline-claim` 与 `V4.2-M01 / F01 / F02(止血) / F03 / F05 / F06` 全绿；
  - `npm run build` 与 `npm run build:singlefile` 零缺图通过，并记录 SingleFile 实测体积。

### V4.2-P1：舞台渲染桥接与全图集激活

- **任务清单**：
  1. 改造 [stageBridge.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/render-stage/stageBridge.ts)：`resolveUnitAssetKey` 优先读 `u.spriteKey`，兼容数字/字符串 `actBossId` 修复 5 大魔神立绘，解除 `boss_cow_king` / `matrons_den` / `wt3_pinnacle_malthael` 旧硬编码。
  2. 实现 `getActiveStageKey` 与语义化舞台背景绘制 + `stageHorMap` + `stageDecorActMap`；修复 6～10 怪双列防叠模站位；对齐 `MonsterEcologyRuntime.ROLE_META` 为 5 类职责。
  3. 浏览器实机目视核对 8 张新背景地平线比例与 24 组新单位抠图边缘。
- **准出门禁**：
  - 5 大魔神、24 组新单位键、8 张语义化舞台键在 HD-2D 与 FC 8-Bit 双画质下均可精确解析且无控制台 404/异常；
  - `npm run test:v41-m4` 及既有 UI 完整性测试全绿。

### V4.2-P2：20 张古路点单一源 + 22 怪六系生态 + 苦痛与越级经验

- **任务清单**：
  1. 新建 `waypointAndRealmCatalogV42.ts`，按 `01 §1.2` 冻结 20 张古路点（含修正后的三难度显式等级、`noImmuneElements`、`stageKey`、`namedMiCatalogIds`）与 4 秘境定义；令 `buildVirtualWaypointNodeV4` 与 `ceremonyAndStageUiController` 共读同一源，移除 `hellAlvl85IdsUi` 硬编码。
  2. 扩展 [monsters.json](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/data/monsters.json) 为 22 怪全 6 系（补齐 `poison` + 新增 `a1_fallen_imp` / `a1_goatman_brute`）；修正 `AFFIX_DEFS.poison_enchanted` 为 `{ poison: 75 }`。
  3. 新建 `zoneEcologyAndRealmsV42.ts` 与 `enemyAffixAndCurseRuntimeV42.ts`，接入 `spawnZoneWaveV4` 与 `stepEnemyCounterAndPotionsV4`：六系生态抗性（常规怪地狱 `≤ 90%`、精英单免、WT2~3 双免且严格遵守无免窗口）、四大诅咒、三类 DoT、电反伤、电鬼燃蓝、`anti_affix_ward` 净化、苦痛誓约倍率与 `calcLevelXpEfficiencyV4` 越级折减。
  4. 将 `lootPipelineV41.ts:268` 与 `stashAndCombatIntentsV41.ts:328` 的 `alvl` 钳制从 `96` 升至 `99`。
- **准出门禁**：
  - `scripts/v42/test_v42_p2_waypoints_and_ecology.mjs` 全绿（覆盖 `V4.2-M01`～`M04`）；
  - 既有 `test:v41-live-loot`、`test:v41-m4` 与 `benchmark_v41_balance_matrix.mjs` 全绿（确保新机制未造成地狱开荒断崖崩盘）。

### V4.2-P3：定向掉落偏置、18 冠名特绿、G4 宝石与播报闭环

- **任务清单**：
  1. 新建 `src/core-sim/v4/itemization/targetedLootResolverV42.ts`（严守 V4.1 跨代隔离），在 `stashAndCombatIntentsV41.ts` 与 `lootPipelineV41.ts` 中接入可选 `lootContextV42`：冠名精英非首领 MI 掉落权（85% 定向当前路点 MI）、20 张路点特产偏置、G4 完美宝石地狱 80+/腐沼直掉。
  2. 在 `zoneEcologyAndRealmsV42.ts` 接入地狱三钥、四精华、WT3 绝望圣印与世界事件进度实战掉落。
  3. 在 [v41SingleSourceBridgeV4.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L448-L462) `commitWave` 补齐圣物与宝珠的战斗日志和舞台光柱播报。
- **准出门禁**：
  - `scripts/v42/test_v42_p3_targeted_loot.mjs` 全绿（覆盖 `V4.2-M05`～`M07`，含全部 18 件 MI 在各自 `minDifficulty` 路点的实测可掉落证明）；
  - 既有 `test:v41-jewel-relic-lifecycle` 与 `test:v41-mf-economy` 全绿（证明未破坏既有掉落分布与资产守恒）。

### V4.2-P4：四大终局秘境状态机、工坊 UI 统一、双库整档与工程收口

- **任务清单**：
  1. 重写 [shellStage7And8FacadeV4.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/hostSession/shellStage7And8FacadeV4.ts#L99-L174) 秘境入口与 `zoneEcologyAndRealmsV42.ts` 清关状态机（按 `02 §4`：开门只扣票、按波次刷奶牛/三魔窟/三魔神/玛瑟伊尔、清关后才发器官/破免契石/`★T0`/刻面珠并清空 `activeSpecialEncounter`、撤退/重载自动清态）。
  2. 同步更新 [workshopWorkspaceController.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/ui-shell/controllers/workshopWorkspaceController.ts#L2969-L3125) 全部秘境门票、波数、等级与奖励文案，消除与内核的每一处冲突。
  3. 对齐 [waveProgressionV4.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/hostSession/waveProgressionV4.ts) 与 [v41OfflineClaimCoordinatorV4.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts)：常规路点离线携带 `waypointId` 偏置与经验折减，秘境状态严格禁入离线采样。
  4. **收口 [05](05_V4_1_0_21_AUDIT_AND_PRE_V42_FIX_SPEC.md) 剩余 P0/P1/P2 工程项（`F-02(整档码) / F-07 / F-08 / F-09 / F-10`）**：上线 `PD-CHRONICLE-V41-BUNDLE-` 双库整档备份/导入；加固 `tabLeaseWriteGuardV41.ts` 的 `SAVING` 阶段上下文隔离；4 个发布/平衡脚本动态取版本号并给 `git status` 补 `try/catch`；统一 `tauri.conf.json`、`CHANGELOG.md`、`build_targets.mjs` 动态图集数与 8 职业译名；补齐 `engines.node >= 22`、`--no-proxy-server`、`retryDelay` 与 `test_fonts.mjs` 缺参提示。
  5. 完整运行全量回归矩阵、Chromium 桌面 + `390px` 移动端实机验证与双端构建，输出 `V42_RELEASE_AUDIT.json`。
- **准出门禁**：
  - `scripts/v42/test_v42_p4_endgame_realms.mjs` 全绿（覆盖 `V4.2-M08`～`M10` 与 `V4.2-F02 / F07 / F08 / F09 / F10`）；
  - 既有 `test:v41-tab-lease`、`test:v41-offline-claim`、`test:v41-browser-lease`、全量 `test:v41-*` 与 `check:v4-hygiene` 全绿；
  - 浏览器实机验证无控制台错误、无 404、双端构建后记得按发布规范执行干净的 `rm -rf dist && npm run build`。

---

## 2. V4.2 精确验收向量（`V4.2-M01` ～ `V4.2-M10`）

| 向量 ID | 验证场景 | 精确断言 |
| --- | --- | --- |
| `V4.2-M01` | 564 图集一致性与纯净度 | `spriteAtlasMeta.json` 与 `atlas-manifest.json` 564 条目 1:1 相等，全部磁盘 `.webp` 字节精确匹配，`public/` 无 `preview_*.png` |
| `V4.2-M02` | 渲染键映射与 5 魔神修复 | `act_1_andariel..act_5_baal`（字符串与数字）均命中 `boss_act1..5`；24 组新单位键与 8 张 `stage_*` 键在 HD-2D/FC8 均命中；8 怪站位无 `x` 坐标完全重合 |
| `V4.2-M03` | 20 路点等级单一源与 UI 一致 | `buildVirtualWaypointNodeV4` 与 UI 渲染出的 20 路点三难度等级 100% 相等；地狱 85 级图实算 `zoneLvl === 85`；TZ WT3 满级角色 `alvl` 可达 `99` |
| `V4.2-M04` | 22 怪六系抗性与无免窗口 | 全 22 怪含完整 6 系 `resDelta`；地狱常规怪全抗 `≤ 90`；古代通道地狱精英/WT3 双免均**永不出现** `cold` 或 `phys` 免疫；泰摩地穴永不出现 `light/poison/phys` 免疫 |
| `V4.2-M05` | 18 冠名特绿全员可掉落 | 全部 18 件 MI 在各自 `minDifficulty` 绑定路点（重点验证普通难度 `2A@wp_a1_crypt Lv.9`、`4A@wp_a2_sun_arena Lv.15`、`8A@wp_a3_flayer_mire Lv.21`）固定种子可真实掉出，且定向命中率 `≈ 85%` |
| `V4.2-M06` | 路点特产偏置与 G4 宝石 | 固定种子 1,000 波统计：女伯爵符文产率显著高于荒野基线且含双抽；剥皮腐沼地狱可产出 `gem_*_g4`；星界断层暗金刻面珠掉率约为基线 `~2.6×`；掉落圣物/宝珠均产生日志与光柱 |
| `V4.2-M07` | 越级经验折减与苦痛誓约 | `Lv.40` 刷普通 `Lv.9` 路点经验严格为 `0`；`wp_a5_worldstone` 同级经验为标准图的 `1.55×`；WT3 誓约下怪物血量 `2.85×`、攻速 `1.2×`、每波刷 2 名精英 |
| `V4.2-M08` | 次级红门与混沌崔斯特瑞姆闭环 | 开次级红门仅扣三钥、不发器官；击杀关底莉莉丝/督瑞尔/衣卒尔后按缺口轮换必掉 `horn / eye / brain` 并清空 `activeSpecialEncounter`；通关混沌崔斯特瑞姆必掉未拥有破免契石（6 枚集齐后转技能圣板 + 余烬×3）且不卡死重入锁 |
| `V4.2-M09` | 秘密奶牛关与 WT3 死神圣坛闭环 | 奶牛关扣 `15,000` 金币、3 波共出现 `mob_hell_cow` 与关底 `boss_cow_king`、灰白多孔底材比例显著抬升；WT3 死神扣 3 枚绝望圣印、2 波击杀 `boss_pinnacle_reaper` 后必掉天然 `★T0` + 暗金刻面宝珠 + 余烬×5 并清态 |
| `V4.2-M10` | 离线公平性与秘境隔离 | 路点离线结算保留 `waypointId` 偏置与经验折减；处于 `activeSpecialEncounter` 时触发离线结算与采样均跳过秘境、零发放秘境保底奖励 |

---

## 3. 与既有 V4.1 回归门禁的兼容性矩阵

| 既有门禁脚本 | 潜在受影响点 | V4.2 兼容保障策略 |
| --- | --- | --- |
| `scripts/check_v4_code_hygiene.mjs` | `catalogUniquesAndSetsV41.ts` 已超标；新增文件字节与 V4.1 隔离 | `P0` 优先拆清既有超标；`targetedLootResolverV42.ts` 纯数据零宿主引用 |
| `scripts/v41/test_v41_live_loot.mjs` | L93 断言地狱常规怪 `< 100`，L99 断言覆盖全 6 系免疫 | 冻结「常规怪地狱 `≤ 90`、精英单免覆盖全 6 系」规则，100% 兼容 |
| `scripts/v41/test_v41_jewel_relic_lifecycle.mjs` | 依赖 `settle_wave_loot_v41` 无 `lootContextV42` 时的原掉落池与边界 | `lootContextV42` 缺省时严格走既有 V4.1 原逻辑，0 破坏 |
| `scripts/v41/test_v41_mf_economy_stats.mjs` | 固定种子 36 万次抽样统计 MF 收益区间 | 仅在传入 `lootContextV42` 时应用路点偏置，无上下文基线抽样零漂移 |
| `scripts/v41/test_v41_offline_claim_safety.mjs` | CAS 批次提交、仓满保留与续跑一致性 | `offlinePlan` 新增字段保持可选兼容，不改动水位/回滚不变量 |
| `scripts/v41/benchmark_v41_balance_matrix.mjs` | 18 职业地狱/终局跑分与生存指标 | `P2` 接入诅咒/DoT/精英词缀后必须重跑基线对比，发现暴毙立即调优系数 |

---

## 4. 尚未在设计阶段验证的风险项（实施期必查）

1. **8 张新背景的实际地平线位置**：`03 §3.2` 给出的 `0.690～0.740` 为初估值，必须在 `P1` 浏览器实机渲染中逐张目视校准，避免角色站位悬浮或遮挡建筑。
2. **24 组新单位立绘抠图边缘与朝向**：本设计阶段仅校验了 WebP 尺寸、字节与 Alpha 通道存在性，未目视检查 `preview_units_24x2_dark_verify.png` 与 48 张单位图的实际朝向（敌方应统一面朝左，若存在面朝右素材需在渲染层按 key 翻转）及深色背景白边残留。
3. **敌方机制全开后的实战数值冲击**：诅咒、DoT、电鬼燃蓝、12 精英词缀与 WT1~3 自愈同时启用后，须以 `benchmark_v41_balance_matrix.mjs` 与真实浏览器 5 分钟挂机压测验证硬核模式（Hardcore）不会因单帧连击不可控暴毙。
