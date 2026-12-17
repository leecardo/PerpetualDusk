# PerpetualDusk（庇护所编年史）｜V4.1 装备与工坊体系规格

**状态：设计规格，分阶段实现与验收（已完成 `M0`、`M1`、`M2`、`M3`、`M4` 全量终局里程碑并通过生产发布门禁）。V4.1 从新角色、新装备、新存档开始，不兼容或迁移任何旧装备、旧图鉴与旧存档。** 继续使用 V4 职业/战斗规则作为数学基线，但内核矩阵通过不等于浏览器与持久化闭环通过。

## 专题索引

| 文档 | 核心内容 |
| --- | --- |
| [00 总纲与架构](00_V4_1_OVERVIEW_AND_ARCHITECTURE.md) | 独立新档命名空间与 `PD-CHRONICLE-V41-` 存档码、完整保存、空集最小不动点、十槽编译、事务与出征资格分离、换装状态守恒 |
| [01 底材与装备](01_BASES_AFFIXES_AND_MECHANISM_GEAR.md) | 30原型×3阶=90唯一确定性底材、86词缀族、88暗金（原72基线+16阶梯武器）/18三件套(54件)/18特绿（共160圣杯条目）、机制与强度预算 |
| [02 孔位与宝石](02_SOCKETS_GEMS_AND_JEWELS_SPEC.md) | 24宝石×5宿主语义、宝珠全身唯一、圣物3/6/9容量、六系破免及真实防御/魔力上限结算公式 |
| [03 符文与经济](03_RUNES_RUNEWORDS_AND_WORKSHOP_ECONOMY.md) | 24符文、36符语阶梯孔顶对齐、十工艺状态表（含零金币无死锁拆解与腐化重分配）、全资产不套利 |
| [04 路线与验收](04_V4_1_IMPLEMENTATION_ROADMAP_AND_VALIDATION.md) | M0～M4分阶段推进、先纵向闭环后扩量、M13～M22精确黄金向量、状态/存储/浏览器门禁、安全退役旧代码 |
| [05 职业与技能历史审查](05_V4_CLASSES_SKILLS_AUDIT_AND_OPTIMIZATION_ROADMAP.md) | 基线 `94108c2` 的专精、技能与成长曲线审查 |
| [06 实战审查与升级路线图](06_V4_1_LIVE_COMBAT_AUDIT_AND_UPGRADE_ROADMAP.md) | 基线 `b2d3cda`；v4.1.0.12～v4.1.0.16 佣兵救护、战斗结算、专精构筑、装备、掉落与分版验收 |
| [07 单活标签页与安全接管](07_single_active_tab_lease_lock_design.md) | A-Lite 单活排他锁、待机与协商移交、存档失败保护与平台降级（L3 Chromium 已验证，真机及原生壳未验；`.20` 暂停 L4 放行，见 08 §6.5） |
| [08 发布收口与优化路线图](08_V4_1_RELEASE_CLOSURE_AND_OPTIMIZATION_ROADMAP.md) | `.17～.20` 资产安全、单活锁与职业矩阵；[.20 工作树审计](V41_020_RELEASE_AUDIT.json) 自动化 27/27，离线按实测波速 50% 结算，样本见 §6.5，未放行 |

## 工程红线速查

1. 包版本保持 `"2.0.0-v102"`；引擎/新档 Schema 为 `'4.1.0'`、JSON 信封标识 `PD_CHRONICLE_V41`、UI 导出存档码前缀 `PD-CHRONICLE-V41-`（`v: 41`）。四平台新命名空间为 `PerpetualDuskChronicleDB_v41` / `saves/v41/` / `pd:v41:`；任何旧档（含 `PD_CHRONICLE_V4`、`PD-CHRONICLE-V4-`、`PD-CHRONICLE-V2-`、`D2CHRONICLE-V2-`）导入一律返回 `UNSUPPORTED_SAVE_SCHEMA` 拒绝，不自动清空历史数据。
2. 不建设 `upcastEnvelopeV40ToV41`、旧 ID 映射或旧装备补偿。新档必须完整保存钱包、物品（含 `dropSalvageGold / dropSalvageDust`）及孔内物、角色/佣兵/圣物、图鉴、保底、来源、冷却和四流状态；CAS 成功后才发布会话。
3. 新增源码/数据文件 ≤ 600 行且 ≤ 24 KB，单函数 ≤ 90 行；按职责拆分，不强行凑行数。`M0` 起同步扩展 `scripts/check_v4_code_hygiene.mjs` 扫描 `src/core-sim/v4/**`、`src/storage-adapter/v41/**` 与 `scripts/v41/**`，并在 `v41` 模块中阻断对旧命名空间及旧前缀的访问。
4. Zero-DOM、Zero-LP、五基础隔离；随机工艺仅消费 `lootAndForge`，确定性合成与失败事务不抽 RNG。
5. 目录数量与数值为候选基线；缺配方、获取预算、真实接线或浏览器证据时不得标为完成。发布不包含“仅矩阵通过即可接受”的默认豁免。
