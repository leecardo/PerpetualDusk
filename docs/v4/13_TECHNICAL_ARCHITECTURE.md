# 13｜技术架构、模块职责与数据流

[目录](README.md) · [设计原则](01_DESIGN_PRINCIPLES.md) · [战斗规则](03_COMBAT_RULES.md) · [实施路线](17_IMPLEMENTATION_ROADMAP.md)

**状态**：四层六边形隔离、新建 `v4` 独立目录并行演进、一次性切换清理旧核、反巨型代码块门禁及外围框架复用边界为**已确认设计**；具体文件名、缓存键结构与性能吞吐指标为**候选参数（工程基线）**。本文定义 V4 目标架构，不描述当前客户端已上线行为。

## 架构策略与演进边界

V4 沿用仓库既有的四层六边形（Ports & Adapters）工程拓扑，确保核心仿真在 Node.js 无头审计、Web Worker 离线线程、标准浏览器、单文件离线 HTML、Tauri 桌面端与小游戏容器中以同一套确定性代码运行：

1. **并行隔离开发，一次性切换退役旧核**：在 `src/core-sim/v4/` 与 `src/storage-adapter/v4/` 下独立构建 V4 纯内核与存储协议，开发阶段零侵入现有运行链路。待 V4 全链路通过验收并完成 `ui-shell` 与 `render-stage` 接驳后，一次性切换组合根 `src/main.ts`，同步删除 `src/core-sim/v2/`、`src/core-sim/v3/`、旧版 `src/core-sim/combat/` 及 `src/storage-adapter/v3/` 过渡桥接代码。客户端不保留双版本切换开关。
2. **存储命名空间完全独立，不做历史存档迁移**：V4 使用独立持久化域（IndexedDB 库名 `PerpetualDuskChronicleDB_v4`、Tauri 路径 `saves/v4/`、小游戏键前缀 `pd:v4:<account>:<normal|expert>`）。历史 V2/V3 本地数据保留原状且零打开、零写入，不提供旧存档跨代转换或旧分享码导入。
3. **Zero-DOM 纯仿真铁律**：`src/core-sim/v4/` 下任何模块严禁访问 `window`、`document`、`localStorage`、`navigator`、`AudioContext`、`WebGLRenderingContext`、`Date.now()`、`performance.now()` 或 `Math.random()`。一切时间推进与随机抽样必须经由显式注入的逻辑帧时钟与确定性随机流完成。
4. **外围养成骨架复用与构筑数据重写**：保留普通／噩梦／地狱／苦痛四阶关卡循环、有限锻造潜能（FP 工坊，彻底禁绝 LP 传奇潜能与融合祭坛）、符语／特绿（MI）／套装／暗金／腐化／天然超越（★T0）、圣杯与圣典双向检索、营火多角色编队及普通／专家（`normal` / `expert`）双域底座；按 V4 八职业十八专精与五类动作基础（`W/S/B/K/C`）完整重写底材表、词缀池、机制装备及普通难度确定性获取节点。

## 反巨型代码块与模块粒度硬约束

针对历史版本出现单文件逾 150KB～200KB、巨型 `switch` 分支难以审计与局部重测的问题，V4 将代码体积与函数粒度纳入编译与 CI 阻断门禁（由静态审计脚本 `scripts/check_v4_code_hygiene.mjs` 强制校验）：

| 约束维度 | 目标区间 | 硬上限（超出即阻断门禁） | 拆分与组织准则 |
| --- | ---: | ---: | --- |
| 单个 `.ts` / `.tsx` 逻辑源码文件 | 150～350 行 | **≤ 600 行**（且 ≤ 24 KB） | 按子域或单职业拆分子目录，严禁单文件塞入 18 专精执行逻辑 |
| 单个数据定义模块 / 静态表文件 | 100～400 行 | **≤ 600 行** | 按职业（`c1`..`c8`）、装备部位或章节里程碑分片导出，禁止单表统包全库 |
| 单个函数 / 方法体（剔除纯类型声明） | 15～50 行 | **≤ 90 行** | 复杂流水线按阶段拆为纯子函数，每阶段单一职责、输入输出显式类型化 |
| 单函数分支复杂度（`switch` / `if` 嵌套） | `switch ≤ 12` 分支，嵌套 `≤ 3` 层 | **`switch ≤ 20` 分支，嵌套 `≤ 4` 层** | 专精、传承与契印行为通过类型化注册表（Handler Registry）查表派发 |
| 单个测试或发布审计脚本（`.mjs`） | 150～350 行 | **≤ 500 行** | 按验收层与职业分片执行，由轻量汇总器聚合成绩，严禁单脚本堆砌数千行 |

任何新增机制必须注册为独立的数据描述符加小型纯处理器，严禁在 `combatLoop`、`buildCompiler` 或 `tacticsEngine` 主干内硬编码特定专精 ID 的特判分支。

## 四层职责与 `core-sim/v4` 目录拓扑

```mermaid
flowchart TD
  UI["src/ui-shell (Preact TSX 视图与意图派发)"] -->|"派发 IntentV4 / Dry-Run 预览"| GATE["core-sim/v4/intent (事务网关与配置编译器)"]
  GATE -->|"原子状态演进 / 只读投影"| KERNEL["core-sim/v4/runtime (25FPS 确定性战斗与离线同核)"]
  KERNEL -->|"有序事件流 EventStreamV4"| STAGE["src/render-stage (Canvas2D / WebGL2 / 程序化音效)"]
  KERNEL -->|"只读 HUD / 账本 / 遥测快照"| UI
  GATE -->|"单调前向 CAS 域快照读写"| STORE["src/storage-adapter/v4 (IDB / Tauri FS / MiniGame KV / Memory)"]
```

`src/core-sim/v4/` 按高内聚细粒度原则划分为 8 个子包，确保每个文件保持在 200～450 行区间：

| 子包路径 | 包含的细粒度模块（单文件均 ≤ 600 行） | 核心职责与禁止越界项 |
| --- | --- | --- |
| `contracts/` | `ids.ts`、`elements.ts`、`actions.ts`、`build.ts`、`events.ts`、`snapshot.ts`、`schemaValidator.ts` | 定义稳定 ASCII 标识符、不设每职业两专精上限的注册结构、五基础与六元素向量类型；构建期静态拒绝悬空引用、循环转译、负冷却与 `NaN` |
| `foundation/` | `rng.ts`、`cryptoSha256.ts`、`breakpoints.ts`、`softCurves.ts` | 提供隔离 `xorshift32` 随机流、规范化 JSON 哈希、10 类独立速度帧档计算及属性分段软递减纯函数 |
| `progression/` | `pointSchedule.ts`、`attributesAndCommand.ts`、`skillPools.ts`、`slotReplacement.ts` | 管理 Lv 1–99 与普通里程碑 65/35 给点、四属性与统御派生、硬点／软点／有效等级分离、同槽唯一动作替换与重配防刷校验 |
| `compiler/` | `transmutationDag.ts`、`conversionStages.ts`、`equipmentEligibility.ts`、`enchantmentSlots.ts`、`buildCompiler.ts` | 将角色配置静态编译为不可变 `CompiledBuildPlanV4`；输出非法／规划未完成／可运行三态诊断、具体冲突槽位与可行修复建议 |
| `math/` | `actionBases.ts`、`damagePipeline.ts`、`defenseMitigation.ts`、`resourceLedger.ts`、`ailments.ts`、`selfBurnAndReflect.ts` | 执行 `W/S/B/K/C` 五基础隔离取值、三阶段原量转伤、12 步直接命中结算、8 字段资源变更账单、法盾合并吸收、异常有损消费与自燃迟滞状态机 |
| `runtime/` | `actionLifecycle.ts`、`triggerEngine.ts`、`keystoneTemplates.ts`、`projectiles.ts`、`persistentObjects.ts`、`unitsAndCorpses.ts`、`contentionLock.ts`、`tacticsEngine.ts`、`frameStepper.ts`、`offlineRunner.ts` | 驱动 40ms 单帧 8 阶段调度、四计数器触发损失遥测、7 类契印模板、弹道与持续对象预算、四类实体生死恢复、同帧争用锁、参数化四步战术及在线／离线同核推进 |
| `masteries/` | `registry.ts`、`c1_elementalist/`..`c8_druid/`（每职业拆分为主专精文件、副专精传承文件与精研文件）、`dualMatrix/`（按主职业拆为 8 个契印适配文件） | 以声明式配置加小型钩子注册 8 职业 18 主专精、18 副专精、8 本职精研与 56 组有向契印（展开覆盖 282 跨职搭配），绝不汇入单一巨型执行器 |
| `economy/` | `itemBasesV4.ts`、`affixPoolsV4.ts`、`normalAcquisition.ts`、`lootResolver.ts`、`fpWorkshop.ts`、`grailAndCodex.ts`、`intentRouter.ts`、`saveProtocol.ts` | 管理 V4 底材与词缀合法池、普通难度确定性获取节点、掉落与有限 FP 锻造、圣杯圣典反查，以及 `Intent -> Plan -> Commit` 域事务网关 |

## 核心数据契约

以下契约仅展示跨模块边界的最小结构签名，所有配置 ID 均采用稳定 ASCII 键，显示文案独立映射，改名不影响存档与重放哈希：

```ts
export type BaseKindV4 = 'W' | 'S' | 'B' | 'K' | 'C';
export type ElementV4 = 'phys' | 'fire' | 'cold' | 'light' | 'poison' | 'magic';
export type Vec6 = readonly [number, number, number, number, number, number];
export type BuildReadinessV4 = 'illegal' | 'incomplete' | 'runnable';

export interface SecondaryIdentitySpecV4 {
  readonly kind: 'none' | 'dual_class' | 'class_expertise';
  readonly secondaryClassId?: string;      // dual_class 时必须 !== primaryClassId
  readonly secondaryMasteryId?: string;    // 指向 18 正式专精之一
  readonly resonanceChoiceId?: string;     // r: 方向三选一
  readonly transmutationChannels: readonly { channelId: string; points: number }[]; // t: <=2 路共享上限 15
  readonly inheritanceChoiceId?: string;   // inh: 主要能力三选一
  readonly keystoneAdaptationId?: string;  // k: 有向职业对或精研联动路径
}
```

动作与资源账单契约确保“谁支付、谁执行、读取何种基础、因何损失触发”在全链路可追溯：

```ts
export interface ResourceDeltaRecordV4 {
  readonly frame: number;
  readonly eventSeq: number;
  readonly resource: string;
  readonly sourceId: string;
  readonly kind: 'active_pay' | 'reserve_lock' | 'reserve_release' | 'damage_loss' | 'self_burn' | 'regen_or_leech' | 'refund' | 'system_clamp';
  readonly before: number;
  readonly required: number;
  readonly actualPaid: number; // 仅真实主动支出计入消费奖励；免费施放、法盾扣蓝、保留切换恒为 0
  readonly reserved: number;
  readonly refunded: number;
  readonly overflow: number;
  readonly after: number;
}
```

## 三条核心单向数据流

### 1. 配置编译、预览与原子提交流（`Intent -> Plan -> Commit`）

1. **只读预演（`planIntentV4`）**：`ui-shell` 提交加点、换装、切换分支、选择传承或城镇重配意图（携带 `domain`、`slot`、`expectedRev`）。内核在克隆快照上执行 `compileBuildV4`，**零 RNG 消耗、零持久化写入**，返回 `PlanV4`：
   - 配置就绪态（`illegal` 拒绝保存并标出冲突项与修复步骤；`incomplete` 允许城镇保存但禁止出征，列出缺失单位／底材及普通难度获取途径；`runnable` 允许出征并标出无效投资与战术回退）；
   - 差分预览（下一点边际收益、下一硬点门槛、三阶段转伤前后分量与溢出浪费额度、召唤／机关容量变化）。
2. **原子提交（`commitIntentV4`）**：二次复验前置条件与版本 `expectedRev`；重配提交强制执行**防刷不变量**（当前血蓝按新可用上限截断不回填、在途技能与复苏冷却原样保留、超容实体按无死亡收益遣散），生成 `nextRev = expectedRev + 1` 的新快照送入存储适配器。

### 2. 战斗帧步进与三路只读投影流

1. 运行时每逻辑帧（`F = 40ms`，`25 FPS`）调用纯函数 `stepFrameV4(simState, rngStreams)`，严格按固定阶段序推进状态并产出单调递增的有序事件数组 `CombatEventV4[]`。
2. 帧结算完毕后向外部输出三路只读投影，任何投影消费者均无权反向修改内核状态：
   - **表现投影（`StageProjectionV4` -> `render-stage`）**：驱动 HD-2D 精灵动作、弹道轨迹、受击跳字与哥特音效；关闭渲染或无头运行时零副作用跳过，逻辑 RNG 游标比特级不变。
   - **账本与瓶颈遥测投影（`TelemetryProjectionV4` -> 战斗记录面板）**：输出实际伤害来源构成、魔力供需比、首次缺蓝时间、触发器四计数器（理论机会／合格／实发／冷却或预算或高费损失）及同帧资源争用胜负日志。
   - **界面状态投影（`HudProjectionV4` -> `ui-shell`）**：驱动角色面板、多资源条、光环保留分段条、在场编队状态与背包圣典视图。

### 3. 跨端 CAS 持久化与同核离线恢复流

1. **四端统一 CAS 契约**：`IndexedDbV4Adapter`（单 `readwrite` 事务双槽保存）、`TauriFsV4Adapter`（租约单写锁 + 临时文件 SHA-256 校验后原子替换）、`MiniGameV4Adapter`（双槽指针切换）与 `MemoryV4Adapter` 统一校验 `nextSnapshot.rev >= expectedRev + 1` 与规范化 JSON SHA-256。写盘失败或校验损坏时进入 `readonly_recovery` 提示恢复上一有效槽位，绝不静默初始化为空档覆盖玩家数据。
2. **在线与离线同核推进**：角色重登或切回前台时，计算有效离线时长并换算为逻辑帧数，交由 Web Worker 后台分片调用**同一个 `stepFrameV4` 内核与默认战术引擎**推进，并在单一 CAS 事务内同时提交离线帧终态、耐久损耗、战利品入库与离线领取水位，从根源上杜绝“离线跳过扣蓝、跳过伙伴复苏或产出在线不可能出现的收益”。

## 外围模块复用、重写与废弃对照表

| 模块域 | V4 处置方式 | 具体边界约束 |
| --- | --- | --- |
| 四层端口、双目标构建（Web + 单文件 HTML）、Tauri／小游戏壳、WebGL2 舞台与音效 | **直接复用架构** | 保持 `esbuild.minifyIdentifiers: false` 与零 DOM 泄露检查；适配新增动作表现键（盾击、靴踢、狼熊形态、星体与机关） |
| 四难度循环、有限 FP 工坊、符语／特绿／套装／暗金／腐化／★T0、圣杯圣典、普通／专家双域 | **复用机制框架，重写内容表** | 彻底保持零 LP（无传奇潜能、无融合祭坛）；重写全部底材（补齐 `W/B/K` 动作属性、双弩、投枪／飞刀／飞斧）、词缀池与普通难度确定性投放表 |
| 职业、专精、成长点池、属性曲线、五基础数学、三阶段转伤、触发／契印、单位争用与默认战术 | **在 `core-sim/v4/` 全新实现** | 支持 8 职业 18 专精（不锁死两专精上限）、主 65／副 35（四栏 `r/t/inh/k`）、56 双职 + 8 本职精研，严禁回调 V1–V3 公式 |
| `core-sim/v2/`、`core-sim/v3/`、旧 `combat/`、`PerpetualDuskChronicleDB_v2/v3` 运行时桥接 | **切换节点一次性清理退役** | 切换 `main.ts` 后从源码与打包产物中彻底移除旧内核代码，旧本地数据库保持静默不触碰 |
