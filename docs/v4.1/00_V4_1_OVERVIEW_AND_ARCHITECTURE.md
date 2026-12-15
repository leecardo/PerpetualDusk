# 00｜PerpetualDusk V4.1 升级总纲：统一物品体系与全新开档协议

**状态**：V4.1 从新角色、新装备与新存档开始，**不兼容、不迁移旧装备或旧存档**。应用包版本保持 `"2.0.0-v102"`，引擎与存档 Schema 为 `'4.1.0'`。本文冻结规则与验收边界，具体目录配额、数值与文件拆分为**工程基线（候选参数）**，不表示全量目录已经实现或终局验收通过。

## 1. 升级背景与核心目标

V4.0 已具备 8 职业、18 主专精、18 副专精、8 本职精研、56 组有向契印、五类动作基础 `W / S / B / K / C`、三阶段转伤与 300 张配置卡内核验证；但物品目录、穿戴属性传导与浏览器工坊交付尚未闭环。内核验证不等于 UI 可玩或存档可用。

V4.1 保留 `65 / 35` 技能点池、职业权限与 12 步战斗数学，统一十槽装备、孔位、六色宝石、宝珠、圣物、24 号符文、36 个符语与有限 FP 工坊，打通“普通确定性成型 → 噩梦分化 → 地狱机制质变 → 苦痛天然 ★T0”的物品循环。

**范围收束**：旧装备实例、旧 ID、旧图鉴和旧存档均不导入，不建设兼容表、补偿或升迁器。旧设计仅作主题参考，新目录独立定义；不因升级自动删除本机或玩家历史数据库。

## 2. 六条全局工程红线

| 编号 | 维度 | 技术约束与阻断门禁 |
| --- | --- | --- |
| **R1 全新开档** | 版本与存储隔离 | Schema `'4.1.0'`；新命名空间 `PerpetualDuskChronicleDB_v41` / `saves/v41/` / `pd:v41:`，JSON 标识 `PD_CHRONICLE_V41`，UI 导出码前缀 `PD-CHRONICLE-V41-`（`v: 41`）；不读取、写入或清空旧库，一切旧版本 JSON 与旧前缀分享码导入明确返回 `UNSUPPORTED_SAVE_SCHEMA` |
| **R2 代码卫生** | 文件与复杂度上限 | 新增源码/数据文件 ≤ 600 行且 ≤ 24 KB，单函数 ≤ 90 行，`switch` ≤ 20 分支，嵌套 ≤ 4 层，测试脚本 ≤ 500 行；`M0` 必须扩展 `check_v4_code_hygiene.mjs` 实际扫描 `src/core-sim/v4/**`、`src/storage-adapter/v41/**` 与 `scripts/v41/**`，并在 `v41` 模块中阻断引用 `PerpetualDuskChronicleDB_v[234]`、`saves/v[234]`、`pd:v[234]:`、`PD_CHRONICLE_V4\b` 与 `PD-CHRONICLE-V[24]-` |
| **R3 Zero-DOM 与四流隔离** | 确定性 | `src/core-sim/v4/**` 禁用 DOM/Web/时钟全局；物品随机仅使用 `lootAndForge`，确定性合成和拒绝事务不消耗任何随机流；不改变其他三流 |
| **R4 Zero-LP 与零正套利** | 有限 FP 与资源守恒 | 不引入 LP 或无限融合；无外部奖励的可重复工坊闭环不得凭空获利，按 03 的全资产势能 `Ψ(S)` 与配方约束校验，不要求钱包在每步操作都下降 |
| **R5 五基础隔离** | 禁止跨载体借用 | 局部属性按当次动作与实际手读取；`C` 禁读武器局部点伤/攻速，`B/K` 禁读未参与武器的局部增强；合法全局效果另行汇总 |
| **R6 单一物品事实源** | 目录与生产调用收束 | UI、工坊、图鉴与战斗统一读取 `itemization/`；只有引用、构建与浏览器验证通过后才能删除旧模块，不把“不兼容旧存档”理解成可无审查删除共享代码 |

## 3. 数据流与模块职责

```mermaid
flowchart TD
  UI["ui-shell：行囊 / 工坊 / 预览 / 图鉴"] -->|"Intent / 只读报价"| ROUTER["economy/intentRouter"]
  ROUTER -->|"新角色装备与圣物"| AGG["itemization/loadoutAggregatorV41"]
  AGG -->|"同一不可变快照"| COMP["compiler/buildCompiler"]
  AGG -->|"属性与授权"| WORLD["runtime/battleWorld"]
  ROUTER -->|"完整信封 / CAS"| STORE["storage-adapter/v41：独立命名空间"]
```

`planIntentV41` 输出预演而不写存储、不发布运行时状态；`commitIntentV41` 先生成候选会话与待封签信封，**唯有存储层双银行 CAS 返回 `COMMITTED` 后才切换内存会话、扣费结果和编译快照**。不能把生成草稿当成已持久化成功。

| 模块 | 单一职责 |
| --- | --- |
| `contracts/itemizationV41.ts` | 十角色槽、三佣兵槽、底材、孔位、宝石、宝珠、符文、圣物、完整新信封与钱包契约 |
| `itemization/basesWeaponsV41.ts` | 表 01 的原型 01～18（含箭袋与法器），18 × 3 = 54 条底材 |
| `itemization/basesArmorJewelryV41.ts` | 原型 19～30，12 × 3 = 36 条底材；合计 30 原型、90 条 |
| `itemization/affixesLocalAndCoreV41.ts` | 局部载体与基础属性词缀 |
| `itemization/affixesMasteryAndConvV41.ts` | 软技能、转伤、循环、单位白名单与独立授权词缀 |
| `itemization/gemsAndJewelsV41.ts` | 24 宝石五维映射、随机宝珠及 18 独特刻面珠 |
| `itemization/relicSatchelAndSunderV41.ts` | 圣物容量、永久属性及六系破免授权与代价 |
| `itemization/runesAndRunewordsV41.ts` | 24 符文、合成配方与 36 符语；目录按需分片 |
| `itemization/catalogUniquesAndSetsV41.ts` | 聚合按职业分片的暗金、套装、特绿索引，不在入口堆全部数据 |
| `itemization/wearFixedPointV41.ts` | 空集起步最小不动点穿戴激活、宿主减需求封顶与失活差值诊断 |
| `itemization/loadoutAggregatorV41.ts` | 作用域隔离、套装计数、来源明细、状态守恒与战斗编译快照 |
| `economy/workshopCraftsV41.ts` | 十工艺规则与状态转换；事务路由及 CAS 不重复实现 |
| `economy/lootPipelineV41.ts` | 难度/alvl、品质、自然孔、材料、保底与天然 ★T0 |

文件拆分按职责和上限执行，不要求凑到某个最低行数，不为每种物品新增一层多余包装。`M0` 验证专用夹具置于独立 `m0FixturesV41.ts` 并标记 `isTestFixture: true`，严禁混入正式掉落池或圣杯图鉴分母。

## 4. 十槽装备与属性编译协议

### 4.1 槽位与所有权

- `HeroEquipSlotV41`：`mainHand / offHand / helm / bodyArmor / gloves / belt / boots / amulet / ringLeft / ringRight`。副手物理占位继续服从双手冲突（仅弓与重弩可配箭袋）、禁止主手盾/双盾、空主手持盾授权、双弩授权与同类成对投掷（仅允许双飞刀或双飞斧，禁双投枪与异类投掷混持）规则；**物理占位冲突属于硬事务错误，在进入属性不动点前直接拦截拒绝，不允许作为失活装备塞入槽位**。
- `MercEquipSlotV41`：`mercWeapon / mercHelm / mercArmor`。佣兵属性、穿戴资格和刻面唯一性单独计算；只允许显式 `ally_aura_authorized` 效果影响主人，不借主人四属性穿装，不共享主人本源穿透。
- `RelicSatchelV41`：物理上限 9 格，已解锁容量按 02 规定，独立于拾取背包。
- 同一 `itemUid`、圣物实例 `relicUid` 或宝珠实例 `jewelUid` 在背包、角色、佣兵与孔内只能出现一次；装备孔内的材料从钱包移出，不同时存在两处。戒指左右槽可以使用同一底材 `baseId`，不代表同一实例 `itemUid` 可装备两次。

### 4.2 无环资格：从空集激活的最小不动点

从全装备开始剔除自身贡献不能排除 A/B 互撑。V4.1 从独立属性出发向上激活，不继承上次激活集：

1. **前置校验与宿主减需求计算**：先验证槽位、物理占位与目录引用。计算 `effectiveReqLevel`（取宿主底材、显式词缀、全部已镶嵌宝石/宝珠/符文及已激活符语需求等级的最大值）。同一宿主装备上的“穿戴属性需求降低 `-X%`”词缀（含本体词缀、孔内符文与宝珠）**仅作用于宿主自身的四属性门槛 `reqStats`，绝不降低 `effectiveReqLevel`**；同一宿主内多条减需求词缀先加算并封顶于 **`50%`**（$\text{hostReqRed} = \text{clamp}(\sum r_{\text{red}}, 0, 0.50)$），再对每项基础属性需求单次执行向上取整：
   $$\text{effectiveReqStat}_k(s) = \max\bigl(0,\; \lceil \text{rawReqStat}_k(s) \times (1 - \text{hostReqRed}(s)) \rceil\bigr)$$
   从而保证结果与镶嵌顺序完全无关，且不产生零门槛漏洞；降低需求不是可供其他装备借用的属性。
2. **独立起点**：$X_0 = X_{\text{base}}(10) + X_{\text{alloc}} + X_{\text{satchelPerm}}$，$A^{(0)} = \varnothing$。圣物只依赖角色等级、进度及已解锁容量，不依赖装备撑起自身资格。
3. **单调向上扩张**：第 $m$ 轮（$m \ge 0$）使用当前激活集 $A^{(m)}$，同时并入所有满足等级及全部四属性需求的未激活已穿戴槽位：
   $$A^{(m+1)} = A^{(m)} \cup \Bigl\{s \notin A^{(m)} \;\Big|\; \text{level} \ge \text{effectiveReqLevel}(s),\; \forall k \in \{\text{str,dex,vit,ene}\}:\; \text{effectiveReqStat}_k(s) \le X_{0,k} + \sum_{j \in A^{(m)}} X_{\text{gearPerm},k}(j)\Bigr\}$$
   本体、隐式词缀和孔内物的永久四属性只有在宿主槽位于本轮激活后，才能在下一轮支持其他槽位。
4. **精确收敛上界与纯净输入域**：资格通道只接受非负、无条件永久四属性；V4.1 不投放负永久四属性装备。临时增益、套装件数奖励、条件词缀、单跳转译输出与佣兵光环均不进入此通道。因 $|S|$ 有限（角色 $|S| \le 10$，佣兵 $|S| \le 3$）且每轮若未收敛必至少新增 1 个槽位，算法在**至多 $|S|$ 轮有效扩张加 `1` 次稳定性复核**（主角最多 `10 + 1` 次扫描，佣兵最多 `3 + 1` 次扫描）内必收敛至唯一最小不动点 $A^*$，结果与槽位遍历顺序 100% 无关。
5. **失活保留与差值诊断**：换装、洗点、清孔和升阶均从 $A^{(0)} = \varnothing$ 重算。在 `equippedBySlot` 中但不在 $A^*$ 中的装备保留原槽位，不自动入包或销毁，标记 `slotStatus = 'disabled_unmet_req'`，其全部属性、防御、孔内效果、套装计数及机制授权贡献严格为 `0`（但仍占用同角色独特刻面珠家族唯一键），并按最终收敛属性 $X(A^*)$ 精确报告所缺等级与四属性差值。

**必测反例**：裸力 10，A/B 各需力 20 且各加力 10，两件均失活；裸力 20 时均可激活。合法链“裸力 86 → 需力 85 胸甲孔内紫宝石加力 14 → 需力 98 且自带加力 10 的盾”可激活，摘除胸甲紫宝石后盾立即失活（不能靠盾自身 +10 自撑）。单件自撑、三件环、十槽满链与输入重排也必须全部覆盖。

### 4.3 事务合法性与出征资格分离

- `planIntentV41` 分开返回事务硬错误（`hardErrors`）、需显式确认的风险提示（`riskWarnings`）和编译后的构筑 `readiness`。错槽、物理占位冲突、重复 UID、未知目录 ID、负资产、孔位越界、已腐化修改及同角色重复同族独特刻面珠均为**硬错误**，始终拒绝提交。
- `disabled_unmet_req` 属于可落盘的城镇待修复状态：存在失活装备时构筑 `readiness` 标记为 `illegal`（`canStartExpedition = false`，严禁出征），但**允许在城镇保存并执行买装、卸装、镶嵌宝石、加属性点等修复事务**。
- 当工坊升阶（`W08`）、清孔（`W06`）或卸下支撑装会导致当前处于激活态的已穿戴装备新变为 `disabled_unmet_req` 时，预演必须返回 `UPGRADE_WILL_DISABLE_EQUIPPED_ITEM`（或 `CHANGE_WILL_DISABLE_EQUIPPED_ITEM`）及受影响槽位列表；调用方未传 `confirmDisableRisk: true` 时拒绝提交且零状态变化，显式确认后方可提交（该确认绝不豁免任何硬错误）。
- 事务提交强制校验最新 `expectedRev`；陈旧 `rev` 返回 `STALE_REV` 冲突而不自动重放扣费。

### 4.4 编译快照与运行时状态守恒

纯函数 `compileLoadoutToBattleWorldV4(build, equippedBySlot, relicSatchel, mercEquippedBySlot)` 返回不可变 `CompiledLoadoutSnapshotV41`，由 UI 预览与战斗内核共同消费：

- **局部载体**：主手与副手各自的底材点伤、局部 `%ED`、局部六系点伤、局部 `%IAS`、局部暴率；盾牌 `B` 打击底伤、局部强化、局部盾速与格挡率；战靴 `K` 踢击底伤、局部强化与局部踢速。严格按实际挥击手与动作基础隔离。
- **全局面板**：生命/魔力上限与自然恢复、护甲、六系未截断总抗性与截断后有效抗性（含最大抗性上限）、物理减伤/物理易伤/闪避/武器招架、合并法盾与魔力保留效率；内部统一使用小数比例（如 `0.15` 表示 `15%`）与明确标注的百分点整数（抗性点数），不在调用端二次猜测换算。
- **构筑与专精参数**：软技能增量、阶段 2 转伤边、六系本源穿透、六系破免授权标志、永久统御 `Command_perm`、机关部署与容量参数、兽爪身体专项 `BodyScale / BodyFlat` 及专精循环参数，每项均附带来源归因明细 `sourceBreakdown`。
- **套装与触发器去重**：套装仅统计处于激活集 $A^*$ 内的不同 `setPieceId` 件数，重复穿戴同名部件（如双戒假设有套装戒）不重复计件；独立触发器按固定十槽拓扑序 → 来源类别 → 孔位索引 → 效果 ID 确定性排序，稳定冷却键格式为 `${ownerScope}:${itemUid}:${socketIndexOrSelf}:${effectId}`，确保**互换左右戒指、卸下重装同一 `itemUid`、重编译或切换怪物波次绝不重置未到期的 ICD 与滚动触发窗口**。

换装、圣物调整与工坊操作仅限城镇。应用新快照时，当前生命与当前魔力按**绝对值夹紧**（$\text{Life}' = \min(\text{Life}, \text{MaxLife}')$，$\text{Mana}' = \min(\text{Mana}, \text{UsableMaxMana}')$），绝不因穿上撑血撑蓝装而免费回满血蓝；召唤容量缩减时按稳定入场逆序驱逐超编单位且不触发死亡/献祭奖励；未到期的装备触发冷却持久化于 `equipmentCooldownEndFrames` 直至帧号自然到期。

## 5. V4.1 新存档完整性协议（无旧档升迁）

### 5.1 新信封与完整持久化

顶层固定为 `magic: 'PD_CHRONICLE_V41'`、`schemaVersion: '4.1.0'`，不设任何旧版包装层。除保留 `accountId / domain / slotId / rev / difficulty / inExpedition / build / runtime / expertPermadeathFrozen / claimWatermark / payloadSha256` 外，信封完整持久化以下经济与养成状态：

| 字段 | 持久化内容与新角色初值 |
| --- | --- |
| `heroMeta` | 角色名、创建时间逻辑戳、起始模式标记与一次性新手配给领取布尔位 `starterProvisionClaimed` |
| `wallet` | `gold / arcaneDust / forgeShards / worldstoneEmbers` 非负安全整数，`runes`（`R01..R24` 计数）、`gems`（24 种宝石计数）、未镶嵌 `jewels` 实例列表 |
| `inventory / equippedBySlot / mercEquippedBySlot` | 完整物品实例（含阶梯、孔数组及孔内物、累计投入 `totalGoldInvested / totalDustInvested`、天然掉落回收额 `dropSalvageGold / dropSalvageDust`、天然 T0 元数据、腐化标志），初值为空，由建角一次性配给事务原子写入 |
| `relicSatchel / progression` | `capacity: 9`、`unlockedCapacity: 3`、`equippedRelics: []`；各难度章节首通与里程碑解锁记录 |
| `grail / lootProgress` | 按 `normal / expert` 域隔离的已发现目录 ID 集合、天然 `★T0` 计数与各子池掉落保底计数器 |
| `itemSequence / equipmentCooldownEndFrames` | 单调递增物品 UID 序列号与未到期装备触发器冷却帧表，杜绝重载撞号复制或重装刷冷却 |

`computeEnvelopeHashV41` 对除 `payloadSha256` 外的全部信封字段执行键名字典序规范化 SHA-256 摘要（覆盖四流 RNG 游标及全部经济/孔位/圣物字段）。派生编译面板与激活诊断不存入信封，重载后由 `compileLoadoutToBattleWorldV4` 纯函数唯一重建。UI 侧 Base64+CRC32 导出分享码统一采用 **`PD-CHRONICLE-V41-` 前缀（内层固定 `v: 41, schemaVersion: '4.1.0'`）**，与单槽 JSON 导出共享同一套结构校验器。

### 5.2 加载、提交、导入与恢复

1. 仅访问 `v41` 独立命名空间（`PerpetualDuskChronicleDB_v41` / `saves/v41/` / `pd:v41:`）。任何 `4.0.0`、`V2/V3` 或未知未来版本的 JSON 信封及 `PD-CHRONICLE-V4-` / `PD-CHRONICLE-V2-` / `D2CHRONICLE-V2-` 字符串导入，统一返回 `UNSUPPORTED_SAVE_SCHEMA`，原目标槽位与旧数据库零字节改动，UI 明示“V4.1 为全新物品架构，请创建新先驱角色”。
2. 加载与导入执行全量结构校验：版本与坐标匹配、完整 SHA-256（及分享码 CRC32）、有限数值（禁 `NaN / Infinity`）、非负安全整数货币与计数、合法目录引用、跨容器全局 UID 唯一性（背包/角色十槽/佣兵三槽/孔内宝珠/圣物匣零重复 UID）、孔数不越界及刻面/圣物容量约束。
3. 新角色从空槽 `rev = 0` 起，首次成功落盘为 `rev = 1`；每次事务严格核对 `expectedRev === currentRev` 并令 `nextRev = currentRev + 1`；`normal` 与 `expert` 物理隔离，继承专家永久死亡冻结与 `claimWatermark` 单调不退规则。
4. 双银行 CAS（Bank `A` / `B`）：先写非活跃候选银行并回读重验哈希与结构，再原子翻转 `activeBank` 指针；指针翻转成功后内存会话才应用变更。写入异常、配额不足、断电模拟或并发 `STALE_REV` 下，钱包、物品、孔内物与四流游标保持事务前原状。
5. 活跃银行损坏时自动进入 `readonly_recovery` 只读恢复保护并提示可用备份银行版本号，绝不静默清空重置玩家数据。
