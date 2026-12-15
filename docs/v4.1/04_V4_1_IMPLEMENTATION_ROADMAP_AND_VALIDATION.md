# 04｜V4.1 分片开发路线图（`M0`～`M4`）、旧库退役清单与验收矩阵

**状态**：分 5 个轻量里程碑（`M0`～`M4`）渐进交付、单任务分片验证不跑巨型阻塞脚本、`M4` 切换 UI 后一次性物理清理旧版 `src/core-sim/items/*` 与未接线 `src/core-sim/data/*.json`、以及新增 `V4.1-M13..M20` 八项物品数学与经济黄金向量为**已确认设计**。

## 1. 分片实施路线图（`M0` ～ `M4`）

延续 V4“小步快跑、每批次独立可编译可测试、严守单文件 `≤ 600` 行门禁”的开发节奏，V4.1 划分为 **5 个串行里程碑批次**：

```mermaid
flowchart LR
  M0["M0: 4.1 契约、无损存档升迁与十槽战斗属性编译桥"] --> M1["M1: 84 三阶底材、64 族词缀池与四难度掉落管线"]
  M1 --> M2["M2: 有限孔位、24 宝石五维映射、宝珠与圣物匣破免"]
  M2 --> M3["M3: 24 符文、36 全载体符语、工坊十工艺与零套利压测"]
  M3 --> M4["M4: 72 暗金/18 三件套/18 特绿、UI 全量切流与旧库物理清理"]
```

### 里程碑 `M0`：4.1 类型契约、存档升迁与十槽实时属性传导桥
- **核心交付**：
  1. `src/core-sim/v4/contracts/itemization.ts`：冻结 10 角色槽位、3 佣兵槽位、`3×3` 圣物匣、孔位、宝石、宝珠、符文与扩展钱包静态 Schema；
  2. `src/storage-adapter/v4/` & `saveProtocol.ts`：实装 `upcastEnvelopeV40ToV41` 纯函数幂等升迁器，确保现有 `'4.0.0'` 双域存档零损耗升级为 `'4.1.0'`；
  3. `src/core-sim/v4/itemization/loadoutAggregator.ts`：实装**无环自剔除不动点穿戴校验算法**、级联失活置灰诊断，以及将十槽词缀完整注入 `CompileBuildInputV4` 与 `SimBattleWorldV4` 的 `compileLoadoutToBattleWorldV4` 编译桥（替换 `v4LiveSession.ts` 中原有的硬编码默认武器白值）。
- **准出门槛（`npm run test:v41-m0`）**：`check:v4-hygiene` 与 `tsc --noEmit` 零报错；V4.0 存档样本升迁前后 SHA-256 幂等且角色构筑 100% 保持原状；自剔除循环属性穿戴反例（A 撑 B、B 撑 A）100% 稳定收敛并精准输出 `disabled_unmet_req` 诊断。

### 里程碑 `M1`：84 种三阶底材、64 族分层词缀池与四难度掉落管线
- **核心交付**：
  1. `basesWeaponsV41.ts` 与 `basesArmorJewelryV41.ts`：完整落地 28 原型 × 3 阶 = 84 种底材（补齐头冠、手套、腰带、双戒指，以及 `8B` 灵契冠冕隐式 `C` 基础加成）；
  2. `affixesLocalAndCoreV41.ts` 与 `affixesMasteryAndConvV41.ts`：完整落地 7 大作用域共 64 类词缀家族（含软技能等级、阶段 2 多向转伤、六系穿透、魔力保留、热量/沸血/弹道/兽爪 `C`/统御/机关与装备触发器）；
  3. `lootPipelineV41.ts` & 更新 `normalAcquisition.ts`：支持按难度与区域等级 `alvl` 投出普通/扩展/精华底材与天然孔数，同时确保普通 1～5 章 36 条纯主职路线在新十槽模型下继续 `36/36` 确定性通关。
- **准出门槛（`npm run test:v41-m1`）**：84 底材与 64 词缀族静态 Schema 校验全绿；`W/S/B/K/C` 局部与全局词缀隔离回归 100% 通过；36 路线普通五章首领战 100% 通关。

### 里程碑 `M2`：有限孔位、24 种六色宝石五维映射、宝珠与圣物匣破免契石
- **核心交付**：
  1. `gemsAndJewelsV41.ts`：24 种基础宝石在 `W_weapon / S_caster / B_shield / K_boot / A_armor_jewelry` 五维上下文的查表结算器、亮金宝珠生成器及 18 颗独特刻面珠（含单角色同名刻面唯一性编译校验）；
  2. `relicSatchelAndSunderV41.ts`：`3×3` 圣物匣与 6 种元素独立破免契石（对接 `damagePipeline.ts` 第 8 步 `R_base = 95, κ = 0.20` 与自身抗性/承伤惩罚）。
- **准出门槛（`npm run test:v41-m2`）**：标准向量 `V4.1-M13..M17` 误差低于 `1e-9` 全通过；高抗免疫首领（`R_0 = 110`）在佩戴/卸下对应破免契石时的有效命中、异常触发与自身承伤惩罚完全符合公式断言。

### 里程碑 `M3`：24 号符文、36 个全载体符语与有限 FP 工坊十工艺闭环
- **核心交付**：
  1. `runesAndRunewordsV41.ts`：`R01..R24` 单嵌与合成阶梯表，以及覆盖近战、弓弩手弩、投枪飞刀飞斧、法杖法球、盾击 `B`、战靴 `K`、兽心胸甲 `C` 的 36 个 V4 原生符语；
  2. `workshopCraftsV41.ts` & 扩展 `intentRouter.ts`：完整实现 `W01..W10` 十项工坊原子意图（含灰白符语激活、无损清孔、符语洗白销毁符文、6 系手工橙装、底材跨阶升格无环重验、不可逆腐化焊死孔位）。
- **准出门槛（`npm run test:v41-m3`）**：标准向量 `V4.1-M18..M20` 全通过；`planIntentV4` 取消预演后会话哈希、钱包与 `lootAndForge` 游标 `0` 漂移；**1,000 轮随机工坊十工艺蒙特卡洛循环零负资产、零正收益套利**。

### 里程碑 `M4`：终局图鉴全量、UI 四大面板切流、旧遗留物品库清理与分片全回归
- **核心交付**：
  1. `catalogUniquesAndSetsV41.ts`（按职业分片控制单文件体积）：72 件机制暗金、18 套（54 件）紧凑三件套、18 件特绿（MI）及圣杯/圣典双向检索索引更新；
  2. `src/ui-shell/` 接驳：行囊（10 角色槽 + 3 佣兵槽 + `3×3` 圣物匣 + 符文宝石抽屉）、工坊（4 分区 10 工艺实时报价与前后对比）、角色预览（十槽来源明细、失活槽位高亮修复指引、破免与软技能标识）、圣杯圣典（按专精与 `W/S/B/K/C` 双向反查暗金/套装/符语/特绿）；
  3. **退役清理**：一次性物理删除不再被任何模块引用的旧版巨型遗留文件（`src/core-sim/items/{craftingAndCube,itemFactory,inventoryRefactorEngine,workshopRefactorEngine,mercDiffSimulator}.ts` 与旧 `src/core-sim/data/{bases,affixes,runes,runewords,jewels,uniques,sets,masteries}.json` 及旧 `formulas/`）；
  4. 执行 **4 分片轻量回归**（`C1..C4` 150 卡、`C5..C8` 150 卡、四难度成长梯度巡检、`audit:v4-release` 消融与 `≥ 150,000 FPS` 单核吞吐审计）及四大生产目标离线构建验证。

## 2. 旧版遗留文件退役与替换映射表（`M4` 执行）

| 待退役旧版路径（V2/V3 遗留） | 旧文件规模 | V4.1 替代模块（全部单文件 ≤ 600 行） |
| --- | ---: | --- |
| `src/core-sim/items/workshopRefactorEngine.ts` | 1,967 行 | `src/core-sim/v4/economy/workshopCraftsV41.ts` + UI 轻量投影器 |
| `src/core-sim/items/itemFactory.ts` | 1,913 行 | `src/core-sim/v4/economy/lootPipelineV41.ts` + `itemization/*` |
| `src/core-sim/items/craftingAndCube.ts` | 1,717 行 | `workshopCraftsV41.ts` + `relicSatchelAndSunderV41.ts` |
| `src/core-sim/items/inventoryRefactorEngine.ts` | 1,568 行 | `loadoutAggregator.ts` + `economy/inventoryFilterV41.ts` |
| `src/core-sim/data/*.json`（8 份旧 JSON 表） | ~4,800 行 | `src/core-sim/v4/itemization/*V41.ts` 强类型静态冻结分片表 |

> **工程收益**：清理完成后，全仓彻底消除最后一批超过 `1,500` 行的历史巨型文件，生产包 `core-sim` 体积进一步大幅缩减，且全项目 100% 受 `check_v4_code_hygiene.mjs` 统一守护。

## 3. V4.1 新增物品与镶嵌黄金验收向量（`V4.1-M13` ～ `V4.1-M20`）

在保留原有 `V4-M01..V4-M12` 12 条战斗数学黄金向量 100% 不变的基础上，新增 8 条物品与镶嵌核心断言：

| 向量 ID | 输入场景与前置参数 | 精确预期断言 |
| --- | --- | --- |
| `V4.1-M13` | 角色不含装备永久力量为 `86`；胸甲需力 `85` 且孔内嵌完美幽紫宝石（`+14 Str_perm`）；塔盾需力 `98` 且自身带词缀 `+10 Str_perm` | 胸甲满足 `86 >= 85` 激活，提供 `+14` 后其余槽可用力量达 `100 >= 98`，塔盾合法激活；若摘除胸甲紫宝石，塔盾立即标为 `disabled_unmet_req`（零贡献，不靠自身 `+10` 自举） |
| `V4.1-M14` | 同一颗完美翠绿宝石分别镶入：① 主手剑（`W_weapon`）、② 圣盾（`B_shield`）、③ 铁靴（`K_boot`）、④ 胸甲（`A_armor_jewelry`） | ① 仅主手局部 `+20` 毒伤与 `+10%` 局部 IAS（副手挥击不吃）；② 盾牌格挡率 `+6%` 且盾击局部 IAS `+10%`；③ 仅踢击 `K` 局部 IAS `+12%`；④ 全局 `+14 Dex_perm` 与 `+16%` 毒抗 |
| `V4.1-M15` | `8B` 常驻狼人使用 `C` 兽爪动作；手持 3 孔法杖内嵌 3 颗完美绯红宝石，头戴灵契冠（`+60% BodyScale`） | `C` 动作仅读取等级身体基础 × `1.60`，法杖即使切为 `W` 底材嵌满 3 颗红宝石（`+66` 武器局部火伤），对 `C` 动作贡献严格为 `0` |
| `V4.1-M16` | 角色 `P` 投 `25` 硬点（满）、`Q` 投 `10` 硬点、`U` 未解锁（总硬点假设在另一测试角色为 `4`）；穿戴全身 `+12` 主专精四槽软技能 | `P` 有效等级截断为 **`35`**（不超软顶）、`Q` 有效等级为 `1 + 10 + 12 = 23`、未达 `6` 硬点的 `U` 有效等级仍为 **`0`（未解锁）**，且总硬点不达 `30` 时绝不解锁专精觉醒 |
| `V4.1-M17` | 首领火焰抗性 $R_{0,\text{fire}} = 115$（免疫）；角色佩戴 `烬灭破免契石`（自身火抗 `-35%`）并拥有 `+25%` 本源火穿 | 首领基准火抗压至 `95`，穿透按 $\kappa = 0.20$ 折算为 `5%`，有效火抗 $R_{\text{eff}} = 90\%$，火伤正常造出 `10%` 有效命中并可施加点燃；角色自身面板火抗精确扣减 `35%` |
| `V4.1-M18` | 2 孔符语《朔风回锋》（配方 `R04 + R09`）：分别按序嵌进 ① 2 孔灰白回锋飞斧、② 3 孔灰白回锋飞斧（前 2 孔）、③ 2 孔蓝色魔法回锋飞斧 | ① 原子升格为 `rarity: 'runeword'` 并激活符语词缀；② 仍为未完成灰白装（不提前触发 2 孔符语）；③ 保持 `magic` 品质，仅生效 `R04` 与 `R09` 单符文属性 |
| `V4.1-M19` | 对一件含 `2` 孔（已嵌 1 红宝石 + 1 蓝宝石）且 `remainingFp = 16` 的亮金胸甲执行 `W09` 瓦尔腐化，随后依次请求 `W01` FP 添词、`W04` 打第 3 孔、`W06` 无损清孔 | 腐化后 `corrupted = true, remainingFp = 0`；后续 `W01`、`W04`、`W06` 均返回 `ITEM_CORRUPTED_LOCKED` 拒绝执行，原镶嵌宝石与状态零变动 |
| `V4.1-M20` | 将亮金扩展阶战槌（当前角色不含该槌永久力量 `110`）通过 `W08` 升格为精华阶泰坦陨铁槌（精华阶需力 `138`） | `planIntentV4` 只读预演提前返回 `UPGRADE_WILL_DISABLE_EQUIPPED_ITEM` 风险提示；若确认提交，底材成功升为精华阶，且若仍穿在主手则自动进入 `disabled_unmet_req` 直至补足 `28` 点力量 |
