# PerpetualDusk V3 · S5 成长与经济阶段开工卡与验收证据归档

关联总纲：[README.md](README.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [BUILD_V3_PROGRESSION.md](BUILD_V3_PROGRESSION.md) · [ECONOMY.md](ECONOMY.md) · [CATALOG.md](CATALOG.md) · [UI.md](UI.md) · [VALIDATION.md](VALIDATION.md) · [S1_EVIDENCE.md](S1_EVIDENCE.md) · [S2_EVIDENCE.md](S2_EVIDENCE.md) · [S3_EVIDENCE.md](S3_EVIDENCE.md) · [S4_EVIDENCE.md](S4_EVIDENCE.md)

## 审查后的验证边界

- 本文矩阵中的“通过”指 `scripts/test_v3_s5_progression_economy.mjs` 的内核、纯读模型及导航栈断言，不代表浏览器端 `G01–G18` / `C01–C22` 全部人工或端到端验收完成。当前生产 UI 仍使用旧版 `Game` 路径，不能据此认定已完整接入 V3 圣杯与事务模型。
- `computeFullEconomyReachabilityGraphV3` 验证静态前置图，不证明真实角色能战胜对应怪物；游侠三阶演算使用构造装备，并非从零实战掉落获取。
- `simulate30SeedProgressionMilestonesV3` 使用按小时推进的独立概率与战力阈值模型，不调用真实逐帧战斗与掉落事务。下方分位数仅验证该模型可重复和截断统计正确，**不能作为真实开荒耗时或平衡达标证据**。
- 本轮验证：`npm run test:headless`、`npm run typecheck` 及 Vite / Esbuild 的 Web / Singlefile 四路构建。未执行浏览器交互、移动端及真实长时挂机验收；生产包大分块警告仍存在。

## 一、S5 开工卡（按 S0.10 规范）

- **阶段**：`S5 成长与经济`
- **前置证据**：
  - `S1 基础`（`docs/v3/S1_EVIDENCE.md`，16 组证据全绿）
  - `S2 共享机制`（`docs/v3/S2_EVIDENCE.md`，12 组证据全绿）
  - `S3 职业`（`docs/v3/S3_EVIDENCE.md`，11 组证据全绿）
  - `S4 装备`（`docs/v3/S4_EVIDENCE.md`，8 组证据全绿）
- **覆盖 Q 号**：`Q59–Q84, Q99–Q128, Q129–Q135`
- **规则文档小节**：
  - `README.md`：§开发顺序与退出条件（`S5 成长与经济`：十三材料、十工艺、圣杯分卷、追踪、赌博、拆解、三大终局挑战接入；完成全仓 LP 下游清理并通过零遗留检查；游侠开荒到成型模拟通过）
  - `BUILD_V3_PROGRESSION.md` & `ECONOMY.md`：
    - 进度与产区：`D0` 营地 + `D1–D15` 五幕十五节点、`Normal → Nightmare → Hell(WT0) → WT1 → WT2 → WT3` 首次通关 `D15` 且安全入库晋阶；累计经验阈值 `100×(L−1)^3`（`L99` 封顶、单杀溢出连续升级）、越级每 `5` 级折半（`10%` 保底）；校准怪模板、`WT0–3` 倍率、地狱每第 `5` 只精英主抗 `110`、`WT2+` 首领单系免疫（其余五系 `≤65`、严禁全免）、断疗阻断精英/首领自愈、玩家噩梦/地狱 `-20/-40` 全抗惩罚；`MF1–16` 本地种群 `60%` 份额、`D2` 女伯爵额外符文、地狱 `D13–15` 材料与白灰底权 `×2`、每有效小时轮替恐怖区（`+5` 怪级封顶 `99`、经验 `×1.5`）、精英区（每 `5` 只一精英、珠与 `★T0` 机会 `×1.5`）；三大终局挑战（`uber_diablo` `250F +5%` 血盾 / `red_portal` 三连战不回营 / `pinnacle_reaper` `WT2` 解锁且 `≤50%` 血禁回）开战原子扣票、断线恢复原战不重扣、失败不退票且不自动重开。
    - 掉落、追踪与暂存：入场冻结地图/难度/寻魔/主副意图/追踪与规则版本（击杀帧换装不影响当局）；`200` 抽未中普通暗金软保底（`+0.05/次` 至上限 `3`，不跨限定池）；同一合资格子池追踪权重 `×1.35` 重归一（`2:8 → 2.7:8 = 25.23%`，不改品质率与单候选 MI）；`10` 件高价值暂存满额冻结掉落队列与推进（禁止自动入库）；仅营地安全入库或营地制作点亮 `domain+固定ID`（`X05`，套内转换只登记实际所得）。
    - 十三键经济与工坊十工艺+十橙方：`gold` + `12` 材料键（`dust, shard, worldstone, essence_martial, essence_elemental, essence_guardian, essence_soul, essence_arcane, essence_ingenuity, star_core, corrupt_seal, key`）；`10` 项营地工坊事务（锁 `1/2` 条 `+2/+5 FP` 且粉尘 `×2/×3`、严格 `FP` 上界预检与预览取消零扣款零推流 `X03`、`T2→T1` 单件一次、`★T0` 单条重随一次需显式确认、瓦尔腐化 `30/20/30/20` 后锁锻造并向编译器注入 `+8` 全抗 / `-5%` 生命上限）；`10` 项噩梦手工橙装配方；符文三合一（`≤33#`，升级符文禁拆）；仅天然物拆解返材 + 批量拆解排除清单报告（`X02`）；赌博（`500+50L`、`70/29/1`、拆售零返还）；修理（`5` 金/耐久，无形禁修）；佣兵复活（`100+20L`）；圣杯分卷 `50%/100%` 原子领奖（`+20 粉尘` / `+10 碎块`，查阅零写入 `X12`）；噩梦首幕 `J19–22` 与地狱首幕 `6` 破免板域内单次自选。
  - `UI.md`、`docs/15_GRAIL_REFACTOR.md`（`G01–G18`）与 `docs/16_CODEX_REFACTOR.md`（`C01–C22`）：
    - `Location{page,section,entryKind,entryId,anchor,filter,scroll,focusKey}` `8` 层跨页导航栈（同页定位替换当前层、切换域/角色清空、失效 ID 降级章节并提示、`X06` 临时展示 `"来自定位"` 返回不改原筛选、`X01` `13→16→12` 转伤缺口预选手工配方零扣材零改追踪并双次原路返回）。
    - `15 圣杯` 单一 `397` 真相源（整数判齐 `396/397 → 99%` 禁四舍五入 `100%`、等比例 `35/65/90/100` 刻度轴、历史点亮 vs 当前持有 vs 暂存未入库三态分离、特绿重刷追踪、无离线上限加成、严格白名单 `X07` 幻影构筑码校验拒绝旧版代码）。
    - `16 圣典` 三组八章完整读模型（无重叠 `1–35 / 36–70 / 71–92 / 93–99` 四阶时间线、空角色静态安全零伪造 `Lv.85` `C04`、同名双符文重复度计数校验 `C09`、实际穿戴 vs 圣杯点亮严格分离 `C14`、纯文本转义全局搜索按 `精确ID → 名称 → 标签，同级按ID` 排序 `C16`）。
- **新增与修改的核心模块**：
  - 新增 V3 纯零 DOM 模块：`src/core-sim/v3/progressionAndLoot.ts`、`src/core-sim/v3/workshopAndEconomy.ts`、`src/core-sim/v3/grailAndCodexProjections.ts`（汇总为 `35` 个 V3 模块文件）
  - 更新 V3 内核模块：`src/core-sim/v3/{types,saveProtocol,compiler,intentEngine,index}.ts`（`contentRev: "v3.s5.r1"`，接入 `13` 类 S5 原子意图与腐化词条编译）
  - 全仓 24 文件 LP 与 `maxOfflineHrs` 清零及 12/15/16 视图对齐：`src/core-sim/combat/{chronicleKernel,combatTickEngine,monsterEcology,offlineMonteCarlo}.ts`、`src/core-sim/formulas/statsAndPierce.ts`、`src/core-sim/items/{craftingAndCube,inventoryRefactorEngine,itemFactory,workshopRefactorEngine}.ts`、`src/core-sim/{index,store}.ts`、`src/render-stage/stageBridge.ts`、`src/ui-shell/components/{BattleExpeditionView,HeaderHud,HolyGrailSanctuaryView,HoradricAltarView,HoradricCodexView}.tsx`、`src/ui-shell/controllers/{campAndModalsController,codexAndBuildController,eventRouter,hudAndViewsController,inventoryBenchController,ruinsUxController,workshopBenchController}.ts`、`src/ui-shell/styles/gothicTheme.css`
  - 测试套件：`scripts/test_v3_s5_progression_economy.mjs`（挂载 `npm run test:v3-s5` 与 `npm run test:headless`），并按 `UI.md` 将 `scripts/test_headless_core_sim.mjs` 旧 LP 回归原位升级为 V3 机制断言（保留 `v72 / v73 / F01 / F04 / B03 / N01 / N02 / N04 / R01` 编号对照）
- **存档与兼容影响**：
  - `package.json` 版本号严格保持 `2.0.0-v102` 不变；V3 存储与 `S1–S4` 全套测试 100% 兼容；全套 `npm run test:headless` 与四路生产构建（Vite Web / Vite Singlefile / Esbuild Web / Esbuild Singlefile）全部通过且生产构建包零废弃 LP / `maxOfflineHrs` 令牌。

## 二、S5 验收证据矩阵（命令：`npm run test:v3-s5` / `npm run test:headless`）

| 用例编号 | 关联 Q / 规则 | 种子 | 输入摘要 | 期望结果 | 实测结果 | 差值 | 结论 |
|---|---|---|---|---|---|---|---|
| `S5-ARCH-ZERO-FUSION` | Q66, Q131, 删除验收, UI.md | `0x5501` | 静态扫描全仓 `122` 个 `src/**` 与 `scripts/**` 文件（仅排除 S1 历史冻结基线 JSON）及 `35` 个 V3 模块；校验四路生产构建产物与 `package.json` 版本 | 全仓与四路构建产物 `0` 处废弃 LP / `runLpFusion` / `legendaryPotential` / `maxOfflineHrs` 令牌；V3 层 `0` DOM / `0` UI 导入；版本保持 `2.0.0-v102` | `122` 源码脚本与四路构建包 `0` 违规，`35` V3 文件零 DOM | `0` | 通过 |
| `S5-PROGRESSION-MONSTERS-ZONES` | Q59–Q65, ECONOMY.md §进度、压力与产区 | `0x5502` | `D0–D15` 节点、`100×(L−1)^3` 经验溢出与 `L99` 封顶、越级折半 `10%` 地板、`MF1–16` `60%` 本地分布、校准怪与地狱第 5 精英 `110` 主抗、`WT2+` 首领单免（余抗 `≤65`）、断疗禁回、每有效小时恐怖区与三大终局挑战原子扣票/断线恢复 | 未安全入库 `D15` 不提前解锁下一难度/WT；每节点本地种群概率精确 `0.60`（总和 `1.00`）；终局挑战开战扣票一次、重连恢复 `0` 二次扣票、战败不退票不自动重开、`250F +5%` 盾与 `≤50%` 禁回精确生效 | 全部进度梯级、怪物抗性/断疗、产区概率与终局挑战事务 `100%` 命中 | `0` | 通过 |
| `S5-LOOT-TRACKING-STAGING-X05` | Q79–Q82, X05, ECONOMY.md §掉落顺序 | `0x5503` | 入场冻结后击杀帧偷换 `+500 MF` 装备；`200` 抽未中普通暗金软保底；`2:8` 同子池追踪与单候选 MI 追踪；`10` 件暂存满额冻结；`X05` 野外掉落暂存撤退丢失 vs 安全入库点亮圣杯 | 击杀帧换装与不换装掉落序列逐位相同；`201` 抽起基础暗金权 `+0.05/抽` 至 `3.0` 且命中归零；`2:8` 追踪概率精确 `25.2336%`（`2.7/10.7`）；`10` 件暂存立即冻结队列且 `0` 自动入库；`X05` 未入库撤退圣杯保持 `0` 点亮 | 冻结重放一致、追踪 `25.2336%`、暂存冻结与 `X05` 零误差通过 | `0` | 通过 |
| `S5-WORKSHOP-10-CRAFTS-10-ORANGES-X03` | Q67–Q78, X03, ECONOMY.md §工坊事务表 | `0x5504` | 遍历全部 `10` 项工坊动作、锁 `1/2` 条附加费（`+2/+5 FP`、粉尘 `×2/×3`）、`X03` `FP=4` 填空（上界 `5`）拦截与 `FP=5` 预览取消、`T2→T1` 单件单次、`★T0` 二次确认单次重随、符语二次确认拆底毁符、套内转换新 UID 只亮所得、瓦尔腐化编译生效及 `10` 条噩梦橙方 | `FP=4 < 5` 返回 `COST` 拒绝；预览取消 `0` 扣金/`0` 扣尘/`0` 推进 `workshop` 游标；全部 `10` 工艺与 `10` 橙方正向事务、负向拦截及腐化编译（`+8` 全抗 / `-5%` 血）精确生效 | `10` 工艺、`10` 橙方、锁词附加费与 `X03` 全断言通过 | `0` | 通过 |
| `S5-REACHABILITY-397-ZERO-ARBITRAGE-X02` | Q83, X02, VALIDATION.md §数据断言 #2 | `0x5505` | 从普通 `D1` 初始状态运行不动点可达图求解器；运行 `14` 条非战斗可逆交易闭环（赌博拆解、`10` 橙方拆解、天然黄加工升阶拆解、套内转换拆解、三合一升级符文禁拆）；运行 `X02` 批量拆解排除报告 | `7` 步收敛至 `661` 可达节点：`397/397` 圣杯键、`144/144` 底材、`13/13` 资源、`10/10` 工艺、`10/10` 橙方、`72/72` 符语 `100%` 可达且 `0` 环形前置；`14` 条交易环每项资源净增 `≤0`；`X02` 精确列出锁定/方案引用/非天然零返还排除原因 | `397/397` 可达（`0` 不可达、`0` 环），`14` 环 `maxGain=0`，`X02` 通过 | `0` | 通过 |
| `S5-RANGER-WALKTHROUGH-30-SEED-QUANTILES` | Q59, BUILD_V3_PROGRESSION.md, VALIDATION.md §矩阵与统计口径 | `1..30` | 游侠冰弓 `N → M → H` 无稀有暗金/无越级材料注入开荒成型演算；`30` 独立种子（`1100` 有效小时上限）五里程碑 `P10 / P50 / P90` 与未完成率统计，并专门注入 `45h` 截断上限测未完成种子保留与原因归档 | 游侠仅凭天然 2 孔 `b10.2` 符语 `rw.N04`（`#1+#5` 符文 `60%` 转冰）+ 噩梦元素手工手套（`40%` 转冰）达成 `100%` 物转冰，并凭地狱首幕自选破冰板 + `J15` 寒冰刻面珠击穿 `110` 冰免精英（`31.90` 实伤）；`30` 种子分位全落目标窗且截断测试保留未达标种子为 `∞ / 未达标` | 游侠三阶闭环 `0` 暗金/`0` 噩梦世界石注入；`30` 种子五里程碑分位与未完成保留校验全部命中 | `0` | 通过 |
| `S5-PAGE15-PAGE16-LOCATION-X01-X06-X07-X12` | UI.md, G01–G18, C01–C22, X01/X06/X07/X12 | `0x5507` | `15 圣杯` `396/397 → 99%` 禁虚标、三态分离、特绿重追、`X12` 查阅零写与 `50%/100%` 原子领奖、`X07` 拒绝旧版/未知字段/非法专精构筑码；`16 圣典` 空角色零伪造 `Lv.85`（`C04`）、双同号符文缺一拒标齐全（`C09`）、实际穿戴 vs 圣杯点亮严格分离（`C14`）、XSS 搜索转义（`C16`）；`Location` `8` 层栈、`X01` 与 `X06` | `396/397` 顶部与分卷统一 `99%`；`X12` 重复领奖返回 `ILLEGAL`/`OCCUPIED` 不双发；`X07` 精确返回 `LEGACY_SHARE_CODE_REJECTED`；`X01` 恢复 `13` 页 `40%` 转伤缺口与原焦点且零扣材；`X06` 同页替换不涨栈深、跨 `8` 层封顶、切域清空 | `G01–G18`、`C01–C22`、`8` 层导航栈与 `X01/X06/X07/X12` 全部通过 | `0` | 通过 |
| `S5-REVIEW-REGRESSIONS` | CATALOG.md, ECONOMY.md, UI.md | `5808` | 全 16 路线真实掉落（含 `any_legal` 施法路线）、普通难度禁掉 `MB1–5`、`ME1–5` 与 `RELIC01–03` 精确来源、超级暗黑保底稀有材、野外入包撤退自动没收、批量拆解去重防双发与离营原子拒拆、拆符语零套利、佣兵腐化编译、`intentEngine` 材料成本、圣典华戒与编译器一致、全局搜索符文/工坊与橙方精准标签、`45h` 短时截断 | `0` 崩溃、`0` 复制套利、`ME1–5`/`RELIC01–03` 与 `CATALOG.md` 100% 对齐、圣典与 `compiler.ts` 华戒口径一致 | 全部 6 组 review 回归守卫全绿 | `0` | 通过 |

## 三、全量可达图、零套利闭环、游侠冰弓三阶成型表与 30 种子里程碑分位实测数据

### 1. 全经济不动点可达图（`computeFullEconomyReachabilityGraphV3`）
- **收敛步数 / 可达总节点**：`7` 步收敛，共 `661` 个有向无环可达节点（`hasAnyCircularPredecessor = false`）。
- **全分母覆盖率**：圣杯收集键 **`397 / 397`**（`unreachableGrailKeys = []`）、三阶底材 **`144 / 144`**、经济资源键 **`13 / 13`**、工坊核心动作 **`10 / 10`**、噩梦橙装配方 **`10 / 10`**、符文之语 **`72 / 72`**（每一条均至少存在一个合法底材 `maxSockets ≥ requiredSockets` 且全部所需符文可达）。

### 2. 非战斗可逆交易闭环零套利核验（`verifyZeroArbitrageTransactionCyclesV3`）

| 闭环编号 | 闭环操作路径 | 净资源变化（相对不加工基准） | 单项最大净增 | 结论 |
|---|---|---|---|---|
| `gamble_then_salvage_20x` | 连续 20 次金币赌博（蓝/黄/普通暗金）后全部拆解 | `gold: -90,000`，其余 12 项材料均为 `0` | `0` | 零套利通过 |
| `orange_craft_salvage_*`（共 10 条） | 全部 10 条噩梦手工橙装配方消耗天然蓝底制作后拆解 vs 直接拆天然蓝底 | 每条均净损 `gold: -2,000, dust: -12` 及对应精华 `-5 ~ -6` | `0` | 零套利通过 |
| `natural_rare_craft_upgrade_salvage` | 天然黄装升词缀档 + 升底材阶后拆解 vs 原件直接拆解（加工不增原天然回收上限） | `gold: -3,600, shard: -10, essence_martial: -4` | `0` | 零套利通过 |
| `set_convert_then_salvage` | 天然套装部件执行同套转换后拆解 vs 原件直接拆解（转换产物拆解零返还） | `gold: -2,500, dust: -6, shard: -9` | `0` | 零套利通过 |
| `rune_3to1_upgrade_unsalvageable` | 3 枚 `1#` 符文三合一升 `2#` 后请求拆解（被 `ILLEGAL` 拒绝，零材料产出） | 全部 13 项资源变化 `0` | `0` | 零套利通过 |

### 3. 游侠冰弓 `Normal → Nightmare → Hell` 无稀有暗金注入成型演算（`runRangerIceBowProgressionWalkthroughV3`）

| 阶段 / 地图 | 角色等级 | 主手底材 / 孔数 | 核心可达装备与确定性来源（`usedAnyRareUniqueInjection = false`） | 工坊投入 | 冰转比例 | 目标冰抗（破免前） | 单次有效冰伤 / 总有效实伤 |
|---|---|---|---|---|---|---|---|
| `Normal · D15` | `Lv.20` | `b10.1`（`0` 孔） | 普通 `D15` 蓝底猎弓 `b10.1` + 蓝箭袋 `b36.1`（开荒物理直伤 + 副系 `6` 点非递归转译） | `0` | `0%` | `20%` | `0 / 36.00` |
| `Nightmare · D15` | `Lv.52` | `b10.2`（`2` 孔） | 噩梦天然 `2` 孔灰底扩展弓镶 `1#+5#`（普通 `D2` 女伯爵可达）成符语 **`rw.N04 初誓·冰裂`（`60%` 物转冰 + 分裂 `+1`）** + 噩梦手工**元素手套 `b43.2`（`40%` 物转冰 + `15` IAS）** + 黄箭袋 `b36.2` | `2,000 金 + 10 粉尘 + 5 元素精华` | `100%` | `35%` | `117.15 / 117.15` |
| `Hell · D15`（迎战第 5 只 `110` 冰免精英） | `Lv.82` | `b10.3`（`2` 孔） | 菁英弓 `b10.3` 符语 **`rw.N04 初誓·冰裂`** + 元素手工手套 + **地狱首幕入库自选破冰护符**（置 `110` 冰免为 `95`）+ **`J15` 寒冰刻面珠**（真实编译冰穿） | `3,000 金 + 3 碎块 + 10 粉尘 + 5 元素精华` | `100%` | `110%`（冰免） | `31.90 / 31.90` |

### 4. `30` 独立种子零起步五里程碑分位数报告（`simulate30SeedProgressionMilestonesV3`，`horizon = 1100h`）

| 里程碑 ID | 总纲参考窗口 | `P10`（有效小时） | `P50`（有效小时） | `P90`（有效小时） | 完成种子数 | 未完成比例 |
|---|---|---|---|---|---|---|
| `first_node_loop`（普通通关首轮闭环） | `10–20h` | `11h` | `12h` | `13h` | `30 / 30` | `0.0%` |
| `enter_hell`（噩梦 `D15` 入库晋入地狱） | `30–60h` | `37h` | `39h` | `40h` | `30 / 30` | `0.0%` |
| `stable_wt1`（稳定刷通地狱 `WT1`） | `100–200h` | `118h` | `121h` | `123h` | `30 / 30` | `0.0%` |
| `wt3_first_win`（击败 `WT3` 终局巅峰） | `300–600+h` | `363h` | `367h` | `372h` | `30 / 30` | `0.0%` |
| `full_grail_397`（`397/397` 全圣杯点亮） | `600–1000+h` | `595h` | `693h` | `825h` | `30 / 30` | `0.0%` |

> 注：套件同时验证了短时截断（`horizon = 45h`）保护断言——未达标种子严格保留在分母中输出 `markedNotReached: true`、`p50Hours: null` 与明确原因计数（如 `horizon_reached_at_wt0_grail_*`），绝不剔除未完成种子伪造低耗时中位数。

## 四、S4 遗留 24 文件 LP 与 `maxOfflineHrs` 全仓清零核查表

- **全仓清零结果**：S4 归档排期的 `24` 个文件（外加 `BattleExpeditionView.tsx` 提示文案与 `test_headless_core_sim.mjs` 历史断言）已完成 **100% 清零**。
- **门禁回归固化**：`scripts/test_v3_s5_progression_economy.mjs` 第一步 `S5-ARCH-ZERO-FUSION` 对全仓 `src/**` 与 `scripts/**`（仅排除 S1 历史快照样本 `src/core-sim/v3/fixtures/legacyV2BaselineFreeze.json`）执行不区分大小写正则静态阻断，且四路生产构建包（Vite 多文件 / Vite 单文件 / Esbuild 多文件 / Esbuild 单文件）均已通过零遗留扫描。


---

## S5 后续补齐：17 号《庇护所营地与先驱篝火》P0 基础重构证据

- **对应规格**：`docs/17_CAMPFIRE_REFACTOR.md` §13 P0（场景骨架、单屏三态状态机、移除删档与教学墙、八大先驱共源数据、主副双职预览）与 `docs/v3/README.md` S5 补充范围。
- **核心落点**：`src/core-sim/v3/campfireAndRoster.ts`、`src/ui-shell/components/CampfireLobbyModal.tsx`、`src/ui-shell/styles/gothicTheme.css`。
- **验证证据**：由 `npm run test:v3-s6`（并已挂入 `npm run test:headless`）中 `S5-P0-AND-S6-CAMPFIRE-17-F01-TO-F12` 全量覆盖通过（`F01–F07` 基础态、八修 `56` 有序双职预览、1 级预选双职契印并在 10 级激活副池、零预写副作用、零删档入口、零正式域平行满级沙盒按钮）。
