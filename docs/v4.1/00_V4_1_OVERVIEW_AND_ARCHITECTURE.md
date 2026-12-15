# 00｜PerpetualDusk V4.1 升级总纲：双轨物品收束架构与无损演进协议

**状态**：应用包版本号锁定 `"2.0.0-v102"`、引擎协议由 `'4.0.0'` 平滑升迁至 `'4.1.0'`、沿用 `PerpetualDuskChronicleDB_v4` 同源存储无损升级、废除旧版未接线静态物品表、十槽位装备编译注入实时战斗核以及反巨型代码块硬门禁为**已确认设计**；具体分片文件名、缓存结构与图鉴目标数量为**工程基线（候选参数）**。

## 1. 升级背景与核心目标

V4.0（`4.0.0-p5-release`）已完成 **8 职业、18 主专精、18 副专精、8 本职精研、56 组有向契印、五类独立动作基础（`W / S / B / K / C`）、十类时间速度域、三阶段原量转伤与 300 张配置卡实时仿真**的全链路重构。然而在物品与养成侧，当前工程仍处于过渡态：

1. **新旧物品体系双轨割裂**：`src/core-sim/data/*` 与 `src/core-sim/items/*` 中约 `7,100` 行遗留代码及 JSON 表仍绑定在 V2/V3 的旧 8 专精 ID 与旧 D2 词缀键上，未接入 `SimBattleWorldV4`；而 `src/core-sim/v4/economy/*` 仅包含服务于普通难度通关验证的 `24` 种单阶底材、`12` 条词缀与 `8` 件样本装备。
2. **穿戴部位与实时战斗传导未闭环**：V4 原生底材缺少头盔、手套、腰带、双戒指 4 类槽位，且 `V4LiveRuntimeSession` 初始化实时战斗世界时未将 `equippedBySlot` 的随机词缀、软技能等级、局部攻速与装备触发器完整汇总进 `SimBattleWorldV4`。
3. **打孔镶嵌、符文之语与成长型宝石缺位**：`EquipmentInstanceV4` 尚无孔位模型，符语仅以静态整件掉落模拟，基础分阶六色宝石完全空白，无法支撑开荒期无环 `X_perm` 门槛调优、抗性补齐与中后期刷宝深度。

**V4.1 的核心目标**：在不改动 V4 已验收的 `65 / 35` 技能点池、18 专精动作逻辑与 12 步战斗数学内核的前提下，**彻底重写并统一装备、孔位、六色宝石、赫拉迪姆宝珠、圣物匣破免契石、24 号符文、36 个全载体符语及有限 FP 工坊十项工艺**，打通“普通确定性成型 → 噩梦流派分化 → 地狱机制质变 → 苦痛 ★T0 终局追求”的完整 ARPG 物品循环。

## 2. 六条不可突破的全局工程红线

| 红线编号 | 约束维度 | 硬性技术指标与阻断门禁 |
| --- | --- | --- |
| **R1 版本与同源存档** | 包版本锁定与存档无损升迁 | `package.json` 版本保持 `"2.0.0-v102"`；引擎 Schema 升为 `'4.1.0'`，继续读写 `PerpetualDuskChronicleDB_v4` / `saves/v4/` / `pd:v4:`，通过纯函数 `upcastEnvelopeV40ToV41` 零丢档兼容 V4.0 存档 |
| **R2 反巨型代码块** | 模块行数、体积与分支上限 | `check_v4_code_hygiene.mjs` 强制扫描：单源码/数据文件 **≤ 600 行（且 ≤ 24 KB）**、单函数 **≤ 90 行**、`switch` **≤ 20 分支**、嵌套 **≤ 4 层**、测试脚本 **≤ 500 行** |
| **R3 Zero-DOM 与四流隔离** | 纯仿真确定性与随机流边界 | `src/core-sim/v4/**` 严禁任何 DOM/Web/时钟全局调用；掉落、打孔、符文宝石合成、手工橙与腐化严格只消费 `lootAndForge` 流，零侵扰 `combatHit` 流 |
| **R4 Zero-LP 与零正套利** | 有限锻造潜能与经济守恒 | 全仓及构建产物严禁重新引入 LP 传奇潜能或无限融合；任何“购买/制作 → 升阶/镶嵌/洗练 → 拆解”闭环的净金币、奥术尘、碎片与宝石符文产出严格低于投入成本 |
| **R5 五基础严格隔离** | 严禁跨手或跨载体偷属性 | `W / S / B / K / C` 严格按当次执行动作读取合法局部属性与五维孔位收益；`C` 兽爪禁读武器局部点伤与攻速，`B` 盾击与 `K` 靴踢禁读主手武器局部增强 |
| **R6 单一物品事实源** | 退役旧版巨型遗留物品模块 | UI 行囊、工坊、圣杯、圣典与实时战斗统一由 `src/core-sim/v4/itemization/` 驱动；切换完成后物理删除未接线的旧版 `src/core-sim/items/*` 与旧 `data/*.json` |

## 3. 四层数据流与 `core-sim/v4/itemization` 模块拓扑

V4.1 在 `src/core-sim/v4/` 内将原轻量 `economy/` 演进为高内聚、细粒度的 `itemization/` 与 `economy/` 双子包协同结构，确保所有单文件严格控制在 `180～420` 行区间：

```mermaid
flowchart TD
  UI["src/ui-shell (行囊 / 工坊十工艺 / 角色预览 / 圣杯圣典)"] -->|"派发 IntentV4_1 / Dry-Run 零副作用预演"| ROUTER["v4/economy/intentRouter (CAS 原子事务网关)"]
  ROUTER -->|"读取十槽装备 + 镶嵌物 + 圣物匣"| AGG["v4/itemization/loadoutAggregator (无环 X_perm 与五基础属性汇总器)"]
  AGG -->|"注入 LoadoutCompiledStatsV4"| COMP["v4/compiler/buildCompiler (三态就绪校验与三阶转伤预览)"]
  AGG -->|"注入英雄面板 / 局部帧率 / 装备触发器"| WORLD["v4/runtime/battleWorld (25FPS 实时与离线同核仿真)"]
  ROUTER -->|"单调 rev + SHA-256 落盘"| STORE["src/storage-adapter/v4 (4.0.0 自动升迁 4.1.0)"]
```

### 细粒度子模块职责切分清单

| 子包与模块路径 | 预估行数 | 单一职责与边界 |
| --- | ---: | --- |
| `contracts/itemization.ts` | ~220 行 | 十穿戴槽位、三阶底材、孔位、六色宝石、宝珠、24 号符文、符语、圣物匣及扩展钱包纯类型契约 |
| `itemization/basesWeaponsV41.ts` | ~340 行 | 近战单双手、弓弩箭袋、投枪/飞刀/飞斧（`W`）与法杖/长杖/法球（`S`）三阶底材表（`15 × 3 = 45` 种） |
| `itemization/basesArmorJewelryV41.ts` | ~310 行 | 独立打击盾（`B`）、独立踢击靴（`K`）、头冠（含职业倾向冠）、胸甲、手套、腰带、项链、戒指三阶底材表（`13 × 3 = 39` 种） |
| `itemization/affixesLocalAndCoreV41.ts` | ~280 行 | `local_weapon / local_shield / local_boot` 局部词缀、基础生命/魔力/回蓝、全属性与六系抗性词缀池 |
| `itemization/affixesMasteryAndConvV41.ts` | ~320 行 | 软技能等级、阶段 2 转伤、抗性穿透、魔力保留、热量/沸血/弹道/兽爪 `C`、统御与机关白名单词缀池 |
| `itemization/gemsAndJewelsV41.ts` | ~300 行 | `6 色 × 4 阶 = 24` 种基础宝石五维孔位映射表、亮金随机宝珠生成器与 `18` 颗赫拉迪姆独特刻面珠定义 |
| `itemization/relicSatchelAndSunderV41.ts` | ~240 行 | `3×3` 圣物匣战术护符与六元素独立破免契石（含自身抗性/承伤代价与第 8 步 `κ = 0.20` 授权标记） |
| `itemization/runesAndRunewordsV41.ts` | ~380 行 | `R01..R24` 符文五维单嵌效果、合成阶梯表，以及覆盖 `W / S / B / K / 胸甲 / 头冠` 的 `36` 个 V4 合规符语定义 |
| `itemization/catalogUniquesAndSetsV41.ts` | ~420 行 | 按 `c1..c8` 分片聚合的 `72` 件机制暗金、`18` 套（`54` 件）紧凑三件套与 `18` 件章节首领特绿（MI）索引 |
| `itemization/loadoutAggregator.ts` | ~340 行 | 自剔除无环 `X_perm` 校验、级联失活置灰判定、五基础局部属性隔离提取、套装件数统计与 `SimBattleWorldV4` 编译桥 |
| `economy/workshopCraftsV41.ts` | ~380 行 | 有限 FP 锻造、定向/随机打孔、符文宝石镶嵌、无损洗孔、6 系手工橙装、底材升阶、不可逆腐化与零套利拆解引擎 |
| `economy/lootPipelineV41.ts` | ~320 行 | 四难度区域等级（`alvl`）五步掉落管线（底材阶梯权重、自然孔数、符文宝石独立掉落、暗金软保底与苦痛天然 `★T0`） |

## 4. 十穿戴槽位与无环 `X_perm` 属性传导协议

### 1. 标准穿戴槽位拓扑

角色装备栏由 V4.0 的 5 个简化槽位正式扩展为完整的 **10 个角色穿戴槽位 ＋ 3 个佣兵协同槽位 ＋ 1 个 `3×3` 圣物匣**：

- **角色十槽位（`HeroEquipSlotV41`）**：`mainHand`（主手）、`offHand`（副手：异质近战/成对投掷/副手手弩/箭袋/法器/盾牌 `B`）、`helm`（头冠/兽首冠/骨冠）、`bodyArmor`（胸甲）、`gloves`（手套）、`belt`（腰带）、`boots`（战靴 `K`）、`amulet`（护符项链）、`ringLeft`（左戒）、`ringRight`（右戒）。
- **佣兵三槽位（`MercEquipSlotV41`）**：`mercWeapon`、`mercHelm`、`mercArmor`。佣兵穿戴装备仅作用于佣兵自身属性与显式标注 `ally_aura_authorized` 的白名单效果，绝不混入主角局部 `W/B/K` 基础或主角本源抗性穿透。
- **圣物匣（`RelicSatchelV41`）**：独立 `3×3`（共 `9` 格）战术圣物槽，与行囊拾取空间物理分离（彻底消除传统背包塞满护身符导致无格捡装备的体验痛点），专门承载战术圣物与至多 `2` 枚异系破免契石。

### 2. 无环自剔除穿戴校验与级联失活算法（不动点收敛）

当装备本身及其镶嵌的翠绿宝石（`+Dex_perm`）、幽紫宝石（`+Str_perm`）或符文提供永久属性时，为彻底杜绝“靠装备自身加的力量穿上自己”的循环依赖，聚合器执行**确定性不动点收敛剔除算法**：

1. 初始化激活槽位集合 $E^{(0)}$ 为当前所有已穿戴且满足角色等级 `level >= effectiveReqLevel`（取底材、词缀、最高号镶嵌符文需求等级之最大值）的槽位。
2. 在第 $m$ 轮迭代中，对每个槽位 $s \in E^{(m)}$，计算**剔除槽位 $s$ 自身贡献（含 $s$ 本体词缀及 $s$ 孔内所有宝石/符文/符语属性）后的其余永久属性总和**：
   $$X_{\text{perm}, \setminus s}^{(m)} = X_{\text{base}}(10) + X_{\text{alloc}} + X_{\text{satchelPerm}} + \sum_{s' \in E^{(m)}, s' \ne s} X_{\text{gearPerm}}(s')$$
3. 若存在任一槽位 $s \in E^{(m)}$ 不满足装备需求 $\text{Req}_X(s) > X_{\text{perm}, \setminus s}^{(m)}$，则将所有不满足需求的槽位从有效集合移出，得到 $E^{(m+1)}$ 并继续下一轮重算；直到 $E^{(m+1)} = E^{(m)}$ 收敛（最多 10 轮必收敛，且结果与装备加载顺序 100% 无关）。
4. 所有处于 `equippedBySlot` 但不在最终收敛集 $E^*$ 中的装备：
   - **不自动丢入背包或销毁**（防止背包满额丢装）；
   - 标记为 `slotStatus = 'disabled_unmet_req'`，其所有词缀、护甲、格挡、孔内符文宝石与机制授权在战斗与面板中按 **`0` 贡献**结算；
   - `compileBuildV4` 将构筑状态置为 `illegal`，精确输出失活槽位与所缺永久属性差值（例如：`副手圣垒塔盾需要不含自身的永久力量 95，当前为 84，请补足 11 点力量或在其余部位镶嵌幽紫宝石`）。

### 3. 实时战斗世界注入契约（`compileLoadoutToBattleWorldV4`）

每次城镇换装、锻造镶嵌、洗点提交或新建远征波次时，内核统一调用纯函数 `compileLoadoutToBattleWorldV4(build, equippedBySlot, relicSatchel)` 生成不可变的 `CompiledLoadoutSnapshotV4`，一次性覆盖注入 `SimBattleWorldV4`：

- **局部动作载体**：精确填充 `weaponMainPhys / LocalED / LocalFlatVec6 / LocalIasPct / LocalCrit`、`weaponOff*`、`equippedShieldPhys / BlockChance / LocalShieldIas`、`equippedBootPhys / LocalBootIas`；
- **角色全局资源与防御**：注入 `maxLife`、`maxMana`、`manaRegenPerSec`、`lifeRegenPerSec`、`liveArmor`、六系抗性上限与当前抗性、物理减伤 `physDrPct`、闪避率 `dodgeChance`、武器招架率 `weaponParryChance`、合并法盾参数与魔力保留效率；
- **构筑与专精放大器**：注入软技能增量 `softSkills`、阶段 2 转伤边 `stage2Conversions`、六系本源穿透与破免契石标志 `sunderElements`、永久统御 `commandPerm`、机关容量与部署速度、兽爪身体专项 `clawBodyScale / clawBodyFlat`、星界升温散热系数；
- **装备独立触发器与自燃状态**：将所有激活槽位上的 `granted_mechanism` 词缀、独特刻面珠与暗金/符语特效按固定槽位拓扑序（`mainHand → offHand → helm → bodyArmor → gloves → belt → boots → amulet → ringLeft → ringRight`）注册为 `RegisteredTriggerV4` 实例，确保同帧触发顺序 100% 确定可重放。

## 5. V4.0 → V4.1 存档信封平滑升迁协议

为保障玩家在 V4.0 已创建的 `normal` 与 `expert` 双域存档、圣杯进度与 CAS `rev` 序列零损耗延续，存储适配器在读取 `ChronicleSaveEnvelopeV4` 时执行幂等升迁：

| 字段路径 | V4.0 (`schemaVersion: '4.0.0'`) 旧值 | V4.1 (`schemaVersion: '4.1.0'`) 升迁映射规则 |
| --- | --- | --- |
| `payload.schemaVersion` | `'4.0.0'` | 升迁为 `'4.1.0'`，仅在下一次合法用户事务 `commitIntentV4` 时落盘递增 `rev` |
| `EquipmentInstanceV4` | 无孔位与阶梯字段 | 自动补齐 `tier: 'normal'`、`maxSockets: base.defaultMaxSockets`、`sockets: []`、`activeRunewordId: null` |
| `EconomyWalletV4` | `{ gold, arcaneDust, forgeShards }` | 原值保留，自动补齐空的 `runes: {}`（`R01..R24` 计数表）与 `gems: {}`（`24` 键计数表）及 `jewels: []` |
| `RelicSatchelV41` | 未定义 | 初始化为 `capacity: 9`、`equippedRelics: []` |
| `GrailDomainLedgerV4` | `discoveredCatalogIds`（8 样本 ID） | 保留全部已点亮 `catalogRefId` 与 `discoveredNaturalT0Count`，分母无缝扩展至 V4.1 全量图鉴 |
