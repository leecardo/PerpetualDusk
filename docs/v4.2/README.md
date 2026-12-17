# PerpetualDusk（庇护所编年史）｜V4.2 地图生态、终局秘境与美术图集升级规格

**状态：详细设计规格（基于 `v4.1.0.22` HEAD `b0869856` 代码基线与 `PerpetualDusk-v4.2-NanoBanana-MonstersAndStages-32x2.zip` 实测审查修订，尚未进入源码实现）。**

V4.2 在 **保持 5 幕 × 3 难度主线骨架与 V4.1 装备/工坊/单活存档体系不变** 的前提下，横向升级全进程刷图体验：将古路点扩充为 **20 张定向刷宝图**、将 4 大终局秘境实体化为可完整通关与领奖的独立遭遇战、将 22 种分幕怪物生态与精英词缀/苦痛誓约/越级经验折减接入实时战斗，并安全接入 **24 组怪物与首领立绘 + 8 张地下城/秘境横版背景**（全图集由 `500` 张升至 `564` 张）。

---

## 专题索引

| 文档 | 核心内容 |
| --- | --- |
| [00 总纲与架构](00_V4_2_OVERVIEW_AND_ARCHITECTURE.md) | 现行 `v4.1.0.22` 基线纠偏、六条工程红线（含既有 `24 KB` 卫生违例前置清零）、双轨存档边界与零超限模块拆分 |
| [01 路点、生态与战斗规格](01_WAYPOINTS_ECOLOGY_AND_COMBAT_SPEC.md) | 20 张定向古路点单一数据源（显式三难度等级表与 `2A/4A/8A` 门槛修正）、22 种分幕六系生态怪、12 种精英词缀、地狱免疫门禁裁决、苦痛誓约与越级经验接入 |
| [02 定向掉落与四大终局秘境](02_TARGETED_LOOT_AND_ENDGAME_REALMS_SPEC.md) | 路点特产偏置与 18 冠名特绿定点池、增量材料闭环（复用已实装圣物/宝珠掉落，补齐 G4 宝石/三钥/四精华/绝望圣印与播报）、4 大终局秘境状态机与工坊 UI 统一裁决、离线结算对齐 |
| [03 图集资产与舞台渲染规格](03_SPRITE_ATLAS_AND_STAGE_RENDERING_SPEC.md) | ZIP 64 张 WebP 实测核算（`+1,155.0 KB` / 总 `2.84 MiB`）、安全入库路径规则、24 组单位键与 8 张语义舞台键映射、`stageBridge.ts` 渲染修复与高密度波次防叠模 |
| [04 分阶段路线图与验收矩阵](04_V4_2_IMPLEMENTATION_ROADMAP_AND_VALIDATION.md) | `V4.2-P0`～`P4` 分阶段推进与准出条件、`V4.2-M01`～`M10` 与 `F01`～`F10` 验证向量、现存 V4.1 门禁兼容性矩阵、双端构建与浏览器实机验收清单 |
| [05 .21 审查复核与前置止血规格](05_V4_1_0_21_AUDIT_AND_PRE_V42_FIX_SPEC.md) | 复核 `v4.1.0.21-review.md` 全部 10 项 P0/P1/P2 缺陷及 3 处事实纠偏，细化 `F-01`～`F-10` 修复契约（破免检索回归、双库备份与 V2 前缀清理、LF/CRLF 卫生清零、破免文案、离线真波数、租约守卫与脚本加固）并并入 `P0/P1/P4` |

---

## 工程红线速查

1. **前置止血与卫生清零（硬前置）**：`v4.1.0.22` 当前存在 2 项既有发布门禁失败——`src/core-sim/v4/itemization/catalogUniquesAndSetsV41.ts` 为 `24,639 B`（超 `24,576 B` 红线 `63 B`）及 `test:v41-m4` 破免检索回归（`5 !== 6`），另有双库存档备份割裂与离线战报假波数问题（详见 [05](05_V4_1_0_21_AUDIT_AND_PRE_V42_FIX_SPEC.md)）。`V4.2-P0` 必须先完成 `F-01/F-02(止血)/F-03/F-05/F-06` 使 `check:v4-hygiene` 与 `test:v41-m4` 归零全绿，严禁带红灯叠加 V4.2 新功能。
2. **代码体积与复杂度红线**：`src/core-sim/v4/**` 与 `src/storage-adapter/v41/**` 保持单文件 `≤ 600` 行且 `≤ 24,576 B`、单函数 `≤ 90` 行、`switch ≤ 20` 分支、控制流嵌套 `≤ 4` 层；测试脚本 `≤ 500` 行；`src/core-sim/v4/**` 严格 Zero-DOM、禁用 `Math.random / Date.now / performance.now`。
3. **V4.1 存档与四流兼容**：V4.2 **不破坏** V4.1 的 `PD_CHRONICLE_V41` / `PerpetualDuskChronicleDB_v41` 存档契约，新增可选字段均向后兼容并走同一双银行 CAS 协议；所有掉落与词缀随机严格走 `lootAndForge` / 确定性流，确定性合成与失败事务零 RNG 消费。
4. **资产入库纯净**：素材包中的 64 张 `.webp` 仅允许写入 `public/assets/sprites/<bank>/<key>.webp`，双 JSON 分别覆盖 `public/assets/atlas-manifest.json` 与 `src/render-stage/assets/spriteAtlasMeta.json`；**严禁**将包内 `preview_stages_8x2_dark_verify.png`（1.45 MB）与 `preview_units_24x2_dark_verify.png`（0.81 MB）带入 `public/` 或构建产物。
5. **不重复造轮子与口径唯一**：24 种圣物、稀有亮金宝珠与 18 颗暗金刻面宝珠的自然掉落已在 `stashAndCombatIntentsV41.ts` 实装且受 `test:v41-jewel-relic-lifecycle` 保护；V4.2 只做定向权重、G4 完美宝石、秘境门票/器官、播报与 UI 统一，不另建平行掉落管线。
