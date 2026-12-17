# 00｜PerpetualDusk V4.2 升级总纲：地图生态、终局秘境与图集架构

**状态**：架构边界已冻结，基线 `v4.1.0.22 @ c4a28f6`。本组规格取代早期草案；各专题的待校准参数与待验收项不代表实测结果。

---

## 1. 升级定位与现状基线纠偏

V4.1 已完成 8 职业、18 主专精、90 底材、86 词缀族、160 圣杯条目（88 暗金 + 54 套装件 + 18 特绿）、24 圣物（含 6 破免契石）、18 颗暗金刻面宝珠、24 符文、36 符语、十工艺与单活标签页持久化闭环。但刷图体验侧仍存在 **目标感弱、生态表未接、终局秘境未闭环、立绘与场景复用过高** 四大短板。

在正式进入 V4.2 研发前，必须先对早期草案中**与当前 `v4.1.0.22` 代码事实不符的 5 项前提**做书面纠偏，避免重复开发或破坏既有门禁：

| 主题 | 早期草案描述 | `v4.1.0.22` 代码实测事实 | V4.2 正确基线动作 |
| --- | --- | --- | --- |
| **圣物与宝珠掉落** | 称 24 圣物、18 暗金刻面珠/稀有黄珠未进 `settle_wave_loot_v41`，圣物仅能工坊快捷挂载 | `stashAndCombatIntentsV41.ts:344-355` **已实装**全部 24 圣物、稀有黄珠、18 刻面珠自然掉落；`v41MainWorkshopController.ts:195-200` 已改为只能佩挂已持有 UID | **复用现有掉落并叠加路点偏置**；只增量补齐 **G4 完美宝石自然掉落**、**三钥/四精华/绝望圣印产出**、以及 `commitWave` 的**圣物/宝珠日志与光柱播报** |
| 怪物抗性 | 全怪零免疫 | 旧地狱精英已可单免，常规怪门禁 `<100%` | 按 01 §3 分场景：WT0 主线保护纯单系，古路点精英可免疫；保留常规怪断言，并将六系免疫覆盖放在合法路点场景 |
| **暗金刻面珠属性** | 称 WT3 死神必掉「满变暗金刻面宝珠」 | `gemsAndJewelsV41.ts:215-327` 中 18 颗暗金刻面珠均为**固定常量数值，无随机浮动区间** | 取消“满变”口径，修订为「必掉 1 颗未拥有优先（已齐则随机）的暗金刻面宝珠」 |
| 包体与模块 | 估增 880 KB | 64 张 WebP 增 1,182,760 B，合计 2.84 MiB；装备目录已拆分 | P0 复核另外两个临界文件、换行归一化及双构建 |
| `.21` 回归 | 草案未涉及 | 版本来源已对齐；旧破免检索 `5 !== 6` 待复测 | 依 [05](05_V4_1_0_21_AUDIT_AND_PRE_V42_FIX_SPEC.md) 逐项复核，不把历史失败当成当前结果 |

---

## 2. 六条全局工程红线

| 编号 | 维度 | 硬性约束与门禁 |
| --- | --- | --- |
| **R1 卫生与前置归零** | 体积、复杂度与回归 | 按 04 P0、05 执行前置止血，遵守 README 体积与复杂度上限；`check:v4-hygiene`、`test:v41-m4` 必须通过 |
| **R2 单一数据源** | 路点、生态与 UI 同步 | 20 张路点（三难度等级、特产标签、舞台键、特绿归属）、22 种分幕生态怪（含 `poison` 抗性）与 4 大终局秘境配置各只保留**一份**规范数据源；`buildVirtualWaypointNodeV4`、`ceremonyAndStageUiController`、`workshopWorkspaceController` 与 `stageBridge` 全部读取同一配置，彻底消除 UI 硬编码 `hellAlvl85IdsUi` 与文案打架 |
| **R3 确定性与四流隔离** | Zero-DOM / RNG | `src/core-sim/v4/**` 严禁 DOM/时钟/`Math.random`；所有掉落偏置、冠名特绿抽样、精英词缀与怪物生态抽样必须走确定性 RNG 流（掉落仅消费 `lootAndForge`），确保同种子可重放且不污染其他随机流 |
| **R4 V4.1 存档兼容** | 命名空间与双轨收敛 | 沿用 `PD_CHRONICLE_V41` / `PerpetualDuskChronicleDB_v41`；新增波次/路点字段保持向后可选兼容；**禁止**在 `src/core-sim/v4/itemization/**` 内引用任何 V4.0/legacy 命名空间或 `Stage7Runtime` 全局对象（保持 `enforceV41Isolation` 零违例） |
| **R5 离线公平与反套利** | 在线/离线一致性 | `waveSample` 与 `offlinePlan` 携带 `waypointId` 与誓约上下文，使离线结算同步路点特产与经验折减；**终局秘境（`activeSpecialEncounter !== null`）严禁进入离线采样或离线自动刷取** |
| **R6 资产纯净与双端可用** | Web + SingleFile | 64 张 WebP 落盘至 `public/assets/sprites/<bank>/<key>.webp`；双 JSON 与磁盘文件 1:1 校验通过；两张 `preview_*.png` 不得入 `public/`；`npm run build` 与 `npm run build:singlefile` 均须零缺图通过 |

---

## 3. 总体数据流与零超限模块拆分

```mermaid
flowchart TD
  DATA["单一配置源：20 路点 / 22 生态怪 / 4 秘境"] --> ECO["hostSession/zoneEcologyAndRealmsV42.ts"]
  ECO -->|"波次编成 / 6系抗性 / 词缀 / 经验与苦痛倍率"| DRIVER["hostSession/shellLiveCombatDriverV4.ts"]
  ECO -->|"路点与秘境上下文"| BRIDGE["hostSession/v41SingleSourceBridgeV4.ts"]
  BRIDGE -->|"settle_wave_loot_v41 (含 targeting)"| LOOT["itemization/targetedLootResolverV42.ts"]
  LOOT -->|"定向特绿 / 特产偏置 / G4 宝石 / 保底"| STASH["itemization/stashAndCombatIntentsV41.ts"]
  DRIVER -->|"uiEnemies (含 spriteKey / stageKey / affixes)"| RENDER["render-stage/stageBridge.ts"]
  ECO -->|"秘境开关 / 清关发奖 / 清空态"| S7["hostSession/shellStage7And8FacadeV4.ts"]
  S7 -->|"统一门票与奖励文案"| UI["ui-shell/controllers/{ceremonyAndStageUi,workshopWorkspace}Controller.ts"]
```

### 3.1 模块职责与字节预算

考虑到 `shellRuntimeFacadeV4.ts`（`22,708 B`）、`shellLiveCombatDriverV4.ts`（`22,450 B`）与 `stashAndCombatIntentsV41.ts`（`22,550 B`）均已接近 `24,576 B` 红线，V4.2 强制采用**新建独立轻量模块 + 既有文件最小委托**策略：

| 文件路径 | 所属层级 | 预估体积 | 单一职责与隔离边界 |
| --- | --- | --- | --- |
| `src/core-sim/v4/itemization/catalogParityAuditV41.ts`（已合并） | V4.1 隔离域 | 12,334 B 实测 | 复用已拆出的审计逻辑；`catalogUniquesAndSetsV41.ts` 现为 13,832 B，不再重复拆分 |
| `src/core-sim/v4/hostSession/waypointAndRealmCatalogV42.ts` *(新增)* | 宿主会话域 | `~14 KB` | 冻结 20 张古路点定义（三难度等级、特产标签、舞台键、冠名特绿 ID、特产偏置键）与 4 大秘境 + DClone 静态规格，取代 `affixes.json#WAYPOINT_HUNT_ZONES` 的过时副本 |
| `src/core-sim/v4/hostSession/zoneEcologyAndRealmsV42.ts` *(新增)* | 宿主会话域 | `~16 KB` | 读取 22 怪六系生态表、生成普通/路点/秘境波次（含 `spriteKey / stageKey / eliteAffixes`）、计算苦痛誓约倍率、越级经验效率与秘境清关状态机 |
| `src/core-sim/v4/hostSession/enemyAffixAndCurseRuntimeV42.ts` *(新增)* | 宿主会话域 | `~10 KB` | 结算敌方诅咒（伤害加深/衰老/降低抵抗/血魔）、DoT（毒/流血/灼烧）、电鬼燃蓝、圣甲虫电反伤、精英光环与 `anti_affix_ward` 策略净化 |
| `src/core-sim/v4/itemization/targetedLootResolverV42.ts` *(新增)* | V4.1 隔离域 | `~12 KB` | 纯函数实现路点/秘境掉落偏置（金币/符文/底材/宝石含 G4/宝珠/圣物/18 冠名特绿定向池、红门破免契石保底、WT3 必掉 `★T0` 与暗金刻面珠），零宿主依赖 |
| `src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts` *(轻量委托)* | 宿主会话域 | `≤ 23 KB` | 委托 `zoneEcologyAndRealmsV42` 刷怪/算经验/结算秘境清关，委托 `enemyAffixAndCurseRuntimeV42` 处理敌方机制 |
| `src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts` *(轻量委托)* | V4.1 隔离域 | `≤ 23.5 KB` | `settle_wave_loot_v41` 接受可选 `lootContextV42` 字段，委托 `targetedLootResolverV42` 执行偏置与保底 |
| `src/render-stage/stageBridge.ts` *(渲染适配)* | 渲染层 | — | 优先读取 `u.spriteKey` 与语义化 `stageKey`，修复 5 大魔神映射与 6~10 怪三战道交错纵深站位 |

> **关键隔离说明**：`targetedLootResolverV42.ts` 位于 `src/core-sim/v4/itemization/`，因此**严禁导入** `Stage7Runtime`、`ChronicleRuntime` 或 `shellDagAndSlotsV4.ts`。宿主层 `v41SingleSourceBridgeV4.ts` 仅将纯数据结构 `WaveLootContextV42`（纯标量/字符串 ID）传入 `settle_wave_loot_v41` 意图，从而 100% 满足 `check_v4_code_hygiene.mjs` 的 `enforceV41Isolation` 与无环依赖约束。

---

## 4. V4 / V4.1 持久化边界说明

现行工程中，角色装备/金币/粉尘/碎块/余烬/符文/宝石/宝珠/圣物位于 V4.1 存档（`V41SessionState`），而红门三钥、三器官、四精华、绝望圣印、世界事件进度及秘境击杀计数位于 V4 宿主存档（`realmObj.pandemonium` → `Stage7Runtime`，见 `shellChronicleStateSyncV4.ts:87-94, 145-152`）。

V4.2 采用**低风险增量兼容方案**（不改动 `PD_CHRONICLE_V41` 顶层版本号 `schemaVersion: '4.1.0'`）：
1. **经济与装备产出（V4.1 CAS 单一权威）**：金币、粉尘、碎块、余烬、符文、G1~G4 宝石、稀有/暗金宝珠、24 种圣物（含 6 破免契石）、18 冠名特绿与 `★T0` 装备，全部通过 `settle_wave_loot_v41` 走 V4.1 双银行 CAS 原子落盘。
2. **秘境门票与阶段计数（宿主 `realmObj.pandemonium` 闭环）**：三钥（`terror / hate / destruction`）、三器官（`horn / eye / brain`）、四精华（`twisted / charged / burning / festering`）、绝望圣印（`despairSigils`）、世界事件共鸣（`worldEventPct`）及秘境进度，继续沿用既有 `realmObj.pandemonium` 字段持久化，并在清波/清关后通过 `chronicle.syncLedgerScopesAndSave()` 立即刷盘，同时支持在战斗中真实掉落与扣减。
3. **持久化检查点**：`activeSpecialEncounter` 是已提交遭遇的运行时投影。重载按 [07 §3～4](07_ECONOMY_OFFLINE_AND_TRANSACTION_SPEC.md) 恢复检查点或续办结算，不依据内存空值判定放弃。宿主写盘与 V4.1 CAS 各自只保证本库提交，跨库扣票、兑换、清波、发奖、离线及整档导入均须可恢复；两次顺序写不能充当原子提交。
