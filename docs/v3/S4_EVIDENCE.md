# PerpetualDusk V3 · S4 装备阶段开工卡与验收证据归档

关联总纲：[README.md](README.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [BUILD_V3_ITEMIZATION.md](BUILD_V3_ITEMIZATION.md) · [ITEMS.md](ITEMS.md) · [CATALOG.md](CATALOG.md) · [ECONOMY.md](ECONOMY.md) · [COMBAT.md](COMBAT.md) · [ROUTES.md](ROUTES.md) · [BUILDS.md](BUILDS.md) · [UI.md](UI.md) · [VALIDATION.md](VALIDATION.md) · [S1_EVIDENCE.md](S1_EVIDENCE.md) · [S2_EVIDENCE.md](S2_EVIDENCE.md) · [S3_EVIDENCE.md](S3_EVIDENCE.md)

## 一、S4 开工卡（按 S0.10 规范）

- **阶段**：`S4 装备`
- **前置证据**：
  - `S1 基础`（`docs/v3/S1_EVIDENCE.md`，16 组证据全绿）
  - `S2 共享机制`（`docs/v3/S2_EVIDENCE.md`，12 组证据全绿）
  - `S3 职业`（`docs/v3/S3_EVIDENCE.md`，11 组证据全绿）
- **覆盖 Q 号**：`Q3, Q4, Q13–Q32, Q64–Q84, Q107–Q117, Q129–Q135`
- **规则文档小节**：
  - `README.md`：§开发顺序与退出条件（`S4 装备`：底材、词缀、暗金、套装、特绿、符文之语、宝珠、护符、掉落、过滤按目录生成并通过数据断言；移除 LP 定义与自然生成，并列出全仓下游引用待清理清册）
  - `BUILD_V3_ITEMIZATION.md`、`ITEMS.md`：`48` 底材家族 × `3` 阶 = `144` 底材（固有词条 `90%–110%` 浮动、超强 `+15%` 本地 ED/护甲、无形 `×1.5` 底值与 `50` 耐久不可修除非不朽、每 `100` 次有效使用耗 `1` 耐久、归零禁用词条）；`132` 个独立随机词缀互斥组（`a01–a22`）+ `6` 条仅蓝极限词缀（`a23.1–a23.6`，与对应普通组共享互斥键，下限为普通 `M+1`，不升 `★T0`）；天然黄/特绿在 `Hell` 且 `ilvl≥80` 时 `T1★` 词缀独立 `2%` 升 `★T0`（单件最多 `2` 条，不可锻出）；箭袋 `b36` 物理转伤 `M=60`（武器/手套 `M=40`）；依次无环属性需求求解与 `U13` 泰瑞尔免装备属性需求
  - `CATALOG.md`：`136` 普通暗金（`U01–64` 绑定 `uniques.json[0..63]` ID 与主名 + `64` 件 `16` 路线 `G/K1/K2/D` 包 + `U65–72` 补位）+ `3` 终局限定遗物；`34` 特绿 MI（`16 MF + 8 MX + 5 MB + 5 ME`）；`30` 套装（`16` 主套 × `4` + `14` 契约套 × `3` = `106` 部件 + `74` 套装加成）与 `U49` 皇家华戒（`≥2` 件真实同套部件需求 `−1`，第二枚同名暗金戒不叠唯一机制并告警）；`33` 符文 + `72` 符文之语（`N01–20` / `R01–32` 统一附全抗 `+10` / `E01–20`，仅白/超强非腐化精确孔数与顺序生效并替换单镶效果）；`40` 固定宝珠（含 `J13–18` 同系刻面 `30/12` 上限、`J29–40` `12` 颗基石珠受 `Q29` 最多 `2` 颗不同生效上限与重复预警约束）+ `36` 随机宝珠词缀组；`3` 类护符尺寸（`1×1 / 1×2 / 1×3`）+ `6` 破免板（自身同系抗性 `−40`，同元素最多 `1` 块，`10×4` 随身生效区挪出即失效并通过 `X09` 预览掉档与失破免风险）；`10` 项橙装手工配方（拒绝带孔蓝底）；`397` 固定圣杯收集键（五卷互不重叠：`64 + 250 + 34 + 9 + 40 = 397`，`396/397` 显示 `99.7%` 绝不进位 `100%`）；`374` 条旧版 V2 ID 全量去留处置表
  - `ECONOMY.md`：确定性 `Xorshift32StreamV3` 掉落与锻造生成器（无空池死循环）、`Q14/Q79` 十一项保护优先掉落过滤器（锁/方案引用/首次圣杯键/追踪目标/MI/终局限定/天然 `★T0`/独占蓝/符文 `≥23#`/无形超强或目标孔底材/`FP≥24` 未满词亮金优先于一切用户拆解规则；新手模式仅拆非保护无孔普通白装）
  - `BUILDS.md` & `VALIDATION.md`：零“只有描述没有处理器”与零纯战力分假词缀；全部 `1,080` 条 V3 S4 注册定义、`138` 条词缀、`10` 项 `replace_action_form` 完全形态替换与标志性构筑包（`#04, #05, #06, #08+U70, #10, #20, #21, #23, #25, #27, #28, #30, #34, #38, #39, #40`）均通过穿戴前后实战事件/断点/上限撤下反例验证
- **新增与修改的核心模块**：
  - `src/core-sim/v3/itemAffixPool.ts`（`144` 底材固有浮动、`7` 词缀池、`132+6` 词缀档位与行 `22` 触发法术定义）
  - `src/core-sim/v3/itemCatalog.ts`（`397` 圣杯固定目录、`10` 橙装配方、`15/16` 圣杯与圣典只读投影、`374` 旧 ID 去留表与 `buildS4FullDefinitionRegistryV3` `1,080` 定义注册表）
  - `src/core-sim/v3/itemFactoryV3.ts`（全品质确定性物品生成器、`BUILDS.md` 标准测试黄装构造器、符语成型判定、综合配装/基石珠/佣兵/护符矩阵校验器、耐久损耗/修理与 `Q14/Q79` 保护优先掉落过滤器）
  - `src/core-sim/v3/{types,definitions,masteryRoutes,combatMath,compiler,triggerEngine,unitsAndSummons,projectilesAndFields,ailmentsAndReactions,saveProtocol,intentEngine,masteryCombatRuntime,masteryCombatExecutor,combatLoop,index}.ts`（全量接入 S4 镶嵌/护符/佣兵意图事务、套装/华戒/刻面/破免/无形/超强/0耐久编译与全部战斗机制处理器）
  - `src/core-sim/data/v3_itemization_manifest.json`（单一运行时 S4 装备目录清单，`contentRev: "v3.s4.r1"`）
  - `src/core-sim/data/affixes.json`、`src/core-sim/items/{itemFactory,craftingAndCube}.ts`、`src/core-sim/combat/{combatTickEngine,monsterEcology,offlineMonteCarlo}.ts`、`src/core-sim/formulas/statsAndPierce.ts`（移除旧版 LP 定义文案与一切自然随机 LP 生成入口）
  - `scripts/test_v3_s4_itemization.mjs`（挂载 `npm run test:v3-s4` 与 `npm run test:headless`）
- **存档与兼容影响**：
  - `package.json` 版本号严格保持 `2.0.0-v102` 不变；V3 存储与 S1–S3 测试 100% 兼容；切换期前旧版 `npm run test:headless` 全量回归 100% 通过。

## 二、S4 验收证据矩阵（命令：`npm run test:v3-s4` / `npm run test:headless`）

| 用例编号 | 关联 Q / 规则 | 种子 | 输入摘要 | 期望结果 | 实测结果 | 差值 | 结论 |
|---|---|---|---|---|---|---|---|
| `S4-ARCH-01` | Q131, 删除验收, BUILD_V3_ITEMIZATION #10 | `0x44556677` | 静态扫描 `32` 个 V3 模块与 `v3_itemization_manifest.json`；对全部 `1,080` 条 S4 定义做中文批量改名重放校验；连抽 `200` 次旧版自然暗金校验 LP 移除 | `0` DOM、`0` UI 导入、`0` 废弃 LP 词条；`1,080` 定义改名前后功能摘要与 `300F` 实战摘要 SHA-256 完全一致；旧版自然暗金 `100%` 为 `0 LP` | `32` 文件与清单零违规，改名哈希逐位一致，`200/200` 自然暗金 `0 LP` | `0` | 通过 |
| `S4-DENOMINATORS-397` | CATALOG.md, VALIDATION.md §数据断言 #1 | `0` | 核对 `144` 底材、`132+6` 词缀、`136+3` 暗金、`34` 特绿、`30` 套（`106` 件）、`33` 符文、`72` 符语、`40+36` 宝珠、`3+6` 护符、`10` 橙方、`397` 圣杯键、`374` 旧 ID 去留表 | 全部分母集合精确相等无重无漏；`R01–32` 均带全抗 `+10`；`396/397` 显示 `99.7%` 且 `isAllComplete=false`；`374` 旧 ID `100%` 归档 | 全部分母与 `397` 五卷计数、`396/397=99.7%`、`374` 旧 ID 零误差对齐 | `0` | 通过 |
| `S4-GENERATOR-BOUNDS` | ITEMS.md, ECONOMY.md, VALIDATION.md #2 | `0x54a1b2c3` | `150` 次 `Lv10` 短弓生成 + `alvl 49/50`、`79/80` 边界 + `120` 种子全品质（白/超强/无形/蓝/黄/橙/特绿/随机珠/护符）生成与重放 | `Lv10` 短弓 `0` 条 `T1` 与离散数量词；箭袋转伤 `M=60`（武器/手 `40`）；`a23` 仅蓝且不与同互斥组并存；天然 `★T0` 仅限 `Hell ilvl≥80` 且单件 `≤2` 条；橙装拒有孔蓝底；同种重放逐位相等 | 全部生成边界、档位门禁、`★T0≤2` 上限与确定性重放 `100%` 命中 | `0` | 通过 |
| `S4-AFFIX-138-COUNTEREXAMPLES` | VALIDATION.md #3 (`撤下反例`) | `0` | 逐条遍历 `132` 独立词缀组 + `6` 仅蓝极限词缀 = `138` 条词缀，在合法家族底材上做穿戴该词缀前后的编译与单次攻/法结算对照 | `138/138` 词缀均真实改变面板上限、帧表速度、武器向量、转伤穿透、独立单位白名单、触发注册或实战结算伤害（零纯评分空壳词缀） | `138/138` 条词缀全部产生非零真实编译/结算差异 | `0` | 通过 |
| `S4-HOLDING-SOCKETS-RUNEWORDS-SETS` | Q18, Q19, Q29, Q32, CATALOG.md | `0` | 单穿副手/双手配盾/剑配箭袋/未授权双持拦截；`U13` 免属性需求；`Q29` 基石珠第 2 颗生效、重复告警、第 3 颗拒穿/拒镶；`Q32` 双替换与 `J40` 散射冲突；符语逐步镶嵌成型、5 类负例（倒序/空孔/蓝装/腐化/错家族）与拆孔退回；`U49` 华戒 `3+2` 双满套与 `1件+双U49=0加成`；`4` 颗同系刻面 `30/12` 封顶 | 所有非法配装/镶嵌返回精确结构化错误码且零残留变更；符语负例绝不误成型；`U49` 与同系刻面上限严格生效 | 全部正向成型与负向拦截断言 `100%` 通过 | `0` | 通过 |
| `S4-CHARMS-MERC-DURABILITY-FILTER` | Q14, Q79, X09, ECONOMY.md | `0` | `10×4` 护符越界/重叠/同系双破免拦截、破免 `−40` 己抗、`previewCharmRemovalRiskV3` 与移入仓库即时失效预警；4 幕佣兵武器家族与 `A3` 持盾校验；每 `100` 次耗 `1` 耐久、`0` 耐久失效、无形禁修与 `U38` 不朽；`11` 项强制保护规则覆盖全拆规则 | 护符在包未入区/入仓均立即零加成并输出 `CHARM_STASH_LOSE_SUNDER`；`0` 耐久关闭属性与底伤；`11/11` 保护原因全部强制保留；新手仅拆普通无孔白 | 护符、佣兵、耐久与 `11` 项掉落保护守卫 `100%` 通过 | `0` | 通过 |
| `S4-COMBAT-COUNTEREXAMPLES` | BUILDS.md #04–#40, CATALOG.md | `0x77889900` | 全部 `10` 项 `replace_action_form`（`1B-D, 2B-D, 4A-D, 4B-D, 5A-D, 6B-D, 7A-D, 8A-D, J39, J40`）穿戴前后实战轨迹对照；`7A-K2` 落点火爆、`b10.1` 快弓 vs `b12.3` 慢弩、`U71` 零暴持续、`a22.1` `10F` ICD + `U70` 单向深 2 `落雷→霜刺`、`7A` 双手弩撤副手、`U43` 魔像 `35F→25F`、`U69` 骷髅全转冰、`2B-K2` 2击造尸、`8A-K2` 火山到期爆、`8B-K2` 熊甲系数、`8B-K1` 狼全转电、`S5A+U67`、`U51+C02` 4 哨塔、`R23` 保球、`U72+C08+E03` 佣兵分担、破界戒 `+18` 最高转系穿透、`U20` 免冻 | `10/10` 全量替换与全部标志性构筑件撤下前后实战事件序列、帧数或伤害组成按规格精确反转 | 全部 `10` 项替换与构筑实战撤下反例 `100%` 验证通过 | `0` | 通过 |
| `S4-ONLINE-OFFLINE-PARITY` | Q103, ARCHITECTURE.md | `0x54f00d99` | 完整 S4 毕业配装（亮金触发弓 + `7A-K2` + `J29` 基石珠 + 冰破免板 + `U20` + `A2` 佣兵无形 `E03`）挑战 `110%` 冰免首领 + 精英，跑 `2,500F` 在线逐帧 `hd2d` vs 离线整步 `none` | 在线 `1F×2,500` 与离线 `step(2,500)` 功能摘要 SHA-256 逐位一致；破免击穿冰免首领产生正伤害；`14 战况` 三视图三维分账守恒误差 `<1e-8` | 在线/离线 SHA-256 逐位相等，三维账本守恒 `valid=true` | `0` | 通过 |

## 三、S4 核心数据分母与 374 条旧版 V2 ID 处置核对表

| 分类 | S4 规范分母 | 实测注册数 | 说明 |
|---|---|---|---|
| 底材家族 / 三阶底材 | `48 / 144` | `48 / 144` | `b01.1..b48.3`，全含固有词条 `90%–110%` 区间 |
| 独立随机词缀互斥组 / 仅蓝极限词缀 | `132 / 6` | `132 / 6` | `a01–a22`（`a03/a21` 为 7 列、`a08` 为 4 列、其余 6 列）+ `a23.1–a23.6` |
| 普通暗金 / 终局限定遗物 | `136 / 3` | `136 / 3` | `U01–64`（绑定 `uniques.json[0..63]`）+ `64` 路线包 + `U65–72` + `3` 终局遗物 |
| 怪物特绿（MI） | `34` | `34` | `16 MF + 8 MX + 5 MB（绑定五幕魔神旧 ID）+ 5 ME` |
| 套装家族 / 套装部件 / 套装阶梯定义 | `30 / 106 / 74` | `30 / 106 / 74` | `16` 主路线套 × `4`（2/3/4 件）+ `14` 契约套 × `3`（2/3 件） |
| 符文 / 符文之语 | `33 / 72` | `33 / 72` | `1#–33#` 循环单镶词条；`20 N + 32 R（全附+10全抗）+ 20 E` |
| 固定宝珠 / 随机宝珠词缀池 | `40 / 36` | `40 / 36` | `12` 属性 + `6` 刻面（同系 `30/12` 上限）+ `10` 转伤 + `12` 基石珠 |
| 护符尺寸 / 固定破免护符 | `3 / 6` | `3 / 6` | `1×1 / 1×2 / 1×3`（`10×4` 随身区）+ 六系破免板（`−40` 己抗） |
| 橙装手工配方 | `10` | `10` | `craft.blood` 至 `craft.blight`（`2000` 金 + `10` 尘 + `5` 精华） |
| 圣杯固定收集键总计 | `397` | `397` | `经典64 + 构筑250(72+106+72) + 特绿34 + 终局9(3+6) + 宝珠40 = 397` |
| 旧版 V2 ID 全量去留处置 | `374` | `374` | `109` 项 `retained_rebound`（`64+5+3` 暗金/特绿/遗物 + `33` 符文 + `4` 佣兵）+ `265` 项 `retired_replaced`（`82` 底材 + `69` 词缀 + `53` 套装 + `44` 符语 + `17` 宝珠） |

## 四、LP（传奇潜能）移除核查与 S5/S6 全仓下游待清理引用清册

1. **S4 已完成的定义与自然生成切断**：
   - `src/core-sim/v3/**`、`src/storage-adapter/v3/**` 与 `src/core-sim/data/v3_itemization_manifest.json`：**`0` 处** `LP / legendaryPotential / runLpFusion`（由 `S1–S4` 静态洁净室门禁强制阻断）。
   - 旧版配置表 `src/core-sim/data/affixes.json`：已移除 `at_tz_surge` 中的 LP 概率加成描述。
   - 旧版自然掉落与赌博管线（`itemFactory.ts`、`combatTickEngine.ts`、`monsterEcology.ts`、`offlineMonteCarlo.ts`、`craftingAndCube.ts`、`statsAndPierce.ts`）：默认自然 `createItemFromUnique`（未显式传测试 `forceLp` 时）强制产出 `legendaryPotential = 0`，`getGrailBonuses().lpMult` 归 `1`，彻底停止一切自然 LP 产出。

2. **待 S5/S6 界面与工坊切换阶段执行「LP 全链清理」的下游消费者清册（共 `24` 个旧 V2/测试文件，`214` 行）**：

| 所属层级 | 文件路径 | 剩余引用行数 | 计划清理阶段与动作 |
|---|---|---:|---|
| `v2-core-sim` | `src/core-sim/combat/chronicleKernel.ts` | `11` | `S5`：移除旧版测试样板档预置 LP 样本与词条文案 |
| `v2-core-sim` | `src/core-sim/combat/combatTickEngine.ts` | `2` | `S5`：下线旧版掉落辅助参数字段 |
| `v2-core-sim` | `src/core-sim/combat/monsterEcology.ts` | `3` | `S5`：移除旧版终局首领展示串 LP 分支 |
| `v2-core-sim` | `src/core-sim/combat/offlineMonteCarlo.ts` | `5` | `S5`：切换至 V3 确定性离线补算后整体下线旧蒙特卡洛 `lpUniques` 统计字段 |
| `v2-core-sim` | `src/core-sim/formulas/animBreakpoints.ts` | `1` | `S5`：清理旧注释 |
| `v2-core-sim` | `src/core-sim/formulas/statsAndPierce.ts` | `1` | `S5`：移除 `lpMult` 兼容保留键 |
| `v2-core-sim` | `src/core-sim/items/craftingAndCube.ts` | `11` | `S5`：随赫拉迪姆工坊切流 V3 下线 `runLpFusion` 实现 |
| `v2-core-sim` | `src/core-sim/items/inventoryRefactorEngine.ts` | `18` | `S5–S6`：移除行囊旧版 `LP 潜能` 筛选与去重评分项 |
| `v2-core-sim` | `src/core-sim/items/itemFactory.ts` | `19` | `S5`：下线 V2 `Item.legendaryPotential` / `isLegendaryFused` 字段与 `forceLp` 兼容参数 |
| `v2-core-sim` | `src/core-sim/items/workshopRefactorEngine.ts` | `20` | `S5`：下线工坊 `evaluateLpFusionPreview` 与 `lp` 子页模型 |
| `v2-core-sim` | `src/core-sim/state.ts` | `1` | `S5`：移除 `WorkshopTab` 中的 `'lp'` 枚举值 |
| `v2-core-sim` | `src/core-sim/types.ts` | `2` | `S5`：移除 V2 `Item` 接口上的旧 LP 类型字段 |
| `v2-ui-render` | `src/render-stage/stageBridge.ts` | `4` | `S6`：移除旧掉落光柱 LP 角标渲染分支 |
| `v2-ui-render` | `src/ui-shell/components/InventoryVaultView.tsx` | `1` | `S6`：移除行囊筛选下拉旧 LP 选项 |
| `v2-ui-render` | `src/ui-shell/components/WorkshopCubeView.tsx` | `3` | `S5`：按 `ECONOMY.md` 下线工坊「传奇熔合」子导航页签 |
| `v2-ui-render` | `src/ui-shell/controllers/ceremonyAndStageUiController.ts` | `3` | `S6`：移除仪式横幅旧 LP 副标题 |
| `v2-ui-render` | `src/ui-shell/controllers/codexAndBuildController.ts` | `9` | `S5`：`16 圣典` 切换至 V3 读模型后移除旧 LP 说明 |
| `v2-ui-render` | `src/ui-shell/controllers/eventRouter.ts` | `7` | `S5`：移除 `data-ws="lp"` 与熔合提交事件分支 |
| `v2-ui-render` | `src/ui-shell/controllers/hoverTooltipController.ts` | `5` | `S6`：装备悬浮卡切换至 V3 词缀阶与来源展示，移除旧 LP 行 |
| `v2-ui-render` | `src/ui-shell/controllers/hudAndViewsController.ts` | `2` | `S5–S6`：移除旧概览统计字段 |
| `v2-ui-render` | `src/ui-shell/controllers/inventoryWorkspaceController.ts` | `13` | `S6`：行囊检视台切换至 V3 改造入口，移除送熔合按钮 |
| `v2-ui-render` | `src/ui-shell/controllers/ruinsUxController.ts` | `7` | `S5–S6`：秘境提示切换至 V3 特绿/限定遗物掉落说明 |
| `v2-ui-render` | `src/ui-shell/controllers/workshopWorkspaceController.ts` | `30` | `S5`：移除旧工坊传奇熔合面板控制器 |
| `test-harness` | `scripts/test_headless_core_sim.mjs` | `36` | `S5–S7`：在 V3 工坊/行囊全面接管后归档下线旧 `v73/v101/v102` LP 专项断言，进入 S7 全仓 `rg` 清零门禁 |

## 五、全套验证与构建执行记录

- `npm run typecheck`：**PASS**（`0` TS 错误）
- `npm run test:v3-s1`：**PASS**（16 组证据全绿）
- `npm run test:v3-s2`：**PASS**（12 组证据全绿）
- `npm run test:v3-s3`：**PASS**（11 组证据全绿）
- `npm run test:v3-s4`：**PASS**（8 组证据全绿）
- `npm run test:headless`：**PASS**（`65` 个 `src/core-sim` 文件零 DOM 边界审计 + `v72–v102` + `S1–S4` 全绿）
- `npm run build` / `npm run build:singlefile` / `npm run build:esbuild` / `npm run build:esbuild:singlefile`：**PASS**（四路双目标构建全绿）
