# PerpetualDusk（庇护所编年史）｜V4.1 装备、符文、宝石与工坊体系升级规格

**状态**：基于已通过全量回归测试的 V4.0（含 `v3.1` 合并基线，引擎 `4.0.0`，应用包版本锁定 `"2.0.0-v102"`）编制的 **V4.1 物品与镶嵌深化工程规格**。

## 专题文档索引

| 文档 | 核心解决的问题 |
| --- | --- |
| `00_V4_1_OVERVIEW_AND_ARCHITECTURE.md` | 如何终结新旧物品库双轨割裂、在不新建分裂存档库的前提下将 `4.0.0` 平滑升迁至 `4.1.0`，并通过无环不动点算法将十槽位属性编译注入 `SimBattleWorldV4`？ |
| `01_BASES_AFFIXES_AND_MECHANISM_GEAR.md` | 10 穿戴槽位 × 3 难度阶梯（84 种底材）、7 大隔离作用域（64 族词缀，含兽爪 `C` 身体专项与软技能等级）、72 件机制暗金、18 套紧凑三件套与 18 件特绿如何设计？ |
| `02_SOCKETS_GEMS_AND_JEWELS_SPEC.md` | 装备有限孔位上限、24 种六色四阶基础宝石在 `W / S / B / K / A` 五维宿主孔位中的自适应收益、18 颗独特刻面珠唯一约束以及 `3×3` 圣物匣六元素破免契石如何运作？ |
| `03_RUNES_RUNEWORDS_AND_WORKSHOP_ECONOMY.md` | 24 号精炼符文如何与完美宝石联动消耗？36 个覆盖近战、弓弩手弩、投掷、法器、盾击 `B`、战靴 `K`、兽心胸甲 `C` 的合规符语及工坊十工艺如何保证零正收益套利？ |
| `04_V4_1_IMPLEMENTATION_ROADMAP_AND_VALIDATION.md` | `M0 ～ M4` 五个轻量分片如何推进、何时物理退役旧版 `items/*` 与 `data/*.json` 巨型文件，以及 `V4.1-M13 ～ V4.1-M20` 八条黄金验收向量如何断言？ |

## 工程红线速查

1. **包版本与同源库锁定**：`package.json` 保持 `"2.0.0-v102"`，IndexedDB 继续使用 `PerpetualDuskChronicleDB_v4`，`4.0.0` 存档经 `upcastEnvelopeV40ToV41` 自动幂等升级。
2. **反巨型代码块硬上限**：所有新增 `src/core-sim/v4/itemization/*` 与 `economy/*` 文件严格 **≤ 600 行（≤ 24 KB）**、单函数 **≤ 90 行**。
3. **Zero-DOM & Zero-LP**：严禁任何 DOM 依赖，严禁重新引入 LP 传奇潜能，一切锻造与掉落随机仅消耗 `lootAndForge` 独立随机流。
