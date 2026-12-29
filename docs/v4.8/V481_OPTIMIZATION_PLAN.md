# 《永暮》v4.8.1 候选优化计划｜第七至十五轮

**接手起点：`v4.8.0-opt`，第六轮代码基线 `05484541cbc5c1c7321906ae02dd7737249185e8`。** 当前版本仍是 `4.8.0`。先做 R07 的 4A 旋风斩多段命中核对，不要从头实施旧版工单。本文列的是待验证任务，不是已确认缺陷，也不是发布授权。

玩家最初反馈：滑动不跟手、物品多选只能点小框、技能触发与受击怪物不符、菜单和攻略晦涩过时、强刷后素材要切画风才恢复、不同专精掉落与收集进度失衡。当前问题已跨多个版本累积，表现为战斗内核、界面显示、技能说明、自动战术与装备经济之间的系统性不一致，须按模块逐轮排查，暂缓新玩法。**核心原则：不追求单纯增加代码量，也不为了平衡直接削弱职业；优先保证游戏规则正确、技能真实有效、操作流畅、装备成长合理、说明可信。** 以下内容可独立交给另一开发平台，不依赖原对话。

## 1. 现场与接手步骤

1. 确认上一位写者已停笔。以下命令均从仓库根目录运行。核对分支、工作区和基线祖先；看到陌生修改或分支不符先核实，保留现场。文档提交可能晚于代码基线。

   ```sh
   git status --short --branch
   git log -8 --oneline
   git merge-base --is-ancestor 05484541cbc5c1c7321906ae02dd7737249185e8 HEAD
   ```

2. 新检出且依赖未安装时按锁文件执行 `npm ci --prefer-offline --no-audit --no-fund`。记录 Node、npm、系统和浏览器版本。浏览器脚本需要 Chromium，环境识别见 [CDP 助手](../../scripts/v41/cdp_browser_helper.mjs)。
3. **第一项验证**：执行 `node scripts/v48/test_v48_spend_and_hymn.mjs`。应退出 0，保留 4A 常规 4 怒、减耗期 3 怒等已有边界。此脚本通过不代表多段目标已验证。接着按 R07-A 补最小用例，先记录实际命中再决定是否修改内核。
4. 每轮按“核对设计与调用方 → 固定种子复现 → 补能识别错误的测试 → 修复共享判定 → 同步界面与文案 → 回归和构建 → 记录结果”推进。无异常就留验证证据，不为完成清单改数值。每轮独立审查差异、按授权提交和推送后再继续；未获授权不合并、不部署、不改版本号。

### 前六轮已完成的代码基线

| 轮次 | 提交 | 已落地，后续需保护 |
|---|---|---|
| 01 | `144cb18` | 滚动期间延后被动刷新，多选点整卡；共享图片加载任务与并发限制；按实际命中归属反应及特效；专精底材和未收集装备倾向。 |
| 02 | `dcc4743` | 投射物回收、死亡目标定位、切波和换角清理、技能预览、连续装备抽取模拟。 |
| 03 | `676b671` | 3A 热锁与传承技能、法力及冷却预览、背包不变时跳过重绘、隐藏页减负。 |
| 04 | `44a19a1` | 传承动作时序与法力预留、尸体和献祭资格、实际目标和战斗技能栏。 |
| 05 | `bec724e` | 备用决策资源门槛、5C 音节按动作隔离、群攻不因中途击杀获得单体加成、增量日志。 |
| 06 | `0548454` | 6A 可引爆条件、最后脉冲与手动打断，6B 聚气门槛，6C 分身和影散；战术统计、速度、角色详情与圣典。 |

第六轮曾通过 `npm run verify:fast`、双构建、针对性脚本及 Chromium 1280/360/390 三视口回归。**不等于本候选全量验收通过**。未验证真实低端机、生产弱网、完整按小时收集曲线及长时真机挂机。仍有大分包警告和旧界面动态 HTML 静态告警，须逐处定性。

### 边界与资料

- 设计有冲突时先对照 [V4.8 技术规格](v48_roadmap_and_technical_spec.md)、[机制契约](M02_CONTRACTS.md)、当前注册表和可复现结果，记录分歧。旧 [实机工单](V48_PLAYTEST_ISSUES_AND_REMEDIATION_PLAN.md) 与 [封版报告](V48_RELEASE_AND_BALANCE_REPORT.md) 是历史资料，不要照抄旧参数、复用旧回执或覆盖冻结基线。
- `src/core-sim/v4/` 负责确定性结算，不引入 DOM、系统时间或非种子随机；`hostSession/` 接入在线决策与投影，`uiProjection/` 和 `src/ui-shell/` 解释状态，`src/render-stage/` 展示事件。界面、遥测和画风不得反写战斗结果或消耗随机流。
- 保护 V4.5～V4.8 旧档、Normal / Expert 双域、装备 UID 与随机词条、共享仓库、圣杯及离线领取回执。只用合成档和隔离浏览器目录测试；不读写真玩家数据，不提交密钥、个人档案或无关生成物。
- 战斗按 25 帧/秒；`[5]=T` 战术、`[6]=P` 起手、`[7]=Q` 主攻、`[8]=U` 终极。区分技能可施放、AI 愿意施放、动作已提交、实际造成伤害四种状态。传承替换 T 后按替换技能判断。

## 2. 工作看板

| 状态 | 轮次 | 范围 | 优先级 | 工作量 | 交付证据 |
|---|---|---|---|---|---|
| 已验收 | R07 | 战士、圣骑士 | P0 | 大 | 6 专精 × 2 分支的资源及逐段命中矩阵（`test_v48_r07_warrior_paladin_matrix.mjs`） |
| 已验收 | R08 | 元素法师、死灵法师、星界术士 | P0 | 大 | 7 专精 × 2 分支的元素、持续场与召唤矩阵（`test_v48_r08_caster_summon_matrix.mjs`） |
| 已验收 | R09 | 游侠、德鲁伊、刺客复查及全职业受击 | P0 | 大 | 5 个新增专精及 3 个复查专精，汇总 42 条路线（`test_v48_r09_ranger_druid_hits_matrix.mjs`） |
| 模型验证 | R10 | 装备、收集曲线与经济 | P0 | 很大 | 预设波速与 MF（`simulate_v48_r10_hourly_collection.mjs` / `test_v48_r10_loot_economy.mjs`） |
| 分项验证 | R11 | 性能、内存、挂机、图片 | P0 | 很大 | `test_v48_r11_kernel_endurance.mjs`、`verify_v48_r11_browser_perf_and_sprites.mjs` |
| 分项验证 | R12 | 移动端与全页面操作 | P1 | 大 | `verify_v48_r12_browser_mobile_and_pages_ux.mjs` |
| 分项验证 | R13 | 文本与引导 | P1 | 大 | 术语与资源类别，非数值缺口（`test_v48_r13_copy_and_jargon_audit.mjs`） |
| 分项验证 | R14 | 存档与版本更新 | P1 | 大 | 转义与分块，未对比启动耗时（`verify_v48_r14_browser_save_security_and_chunks.mjs`） |
| 待重新冻结 | R15 | 统一候选回归与发布验收 | P0 | 很大 | `d864120` 仅为历史记录 |

工作量粗估：R07～09 共 30%，R10 20%，R11 15%，R12、R13、R14 各 10%，R15 5%。不是完成率或工期承诺。若发现丢档、重复结算或新的重大内核问题，单列阻塞项优先处理，必要时追加专项轮次。先确认战斗正确，再用击杀速度评估经济；性能与操作对比固定设备、数据和构筑。

## 3. R07～R09 共用验证方法

每条路线覆盖 P/Q/T/U、被动、觉醒、传承替换与装备联动。分支未解锁、刚解锁、里程碑前后和觉醒前后分别留样。交叉测试手动抢占、在线自动战术、内核默认及备用决策；单怪、群怪、精英和单首领至少各有代表例。复用 `scripts/v41/balance_loadout_presets.mjs` 与 `scripts/v43/_auditHelpersV43.mjs`。先检查旧测试实际枚举的专精，历史 18 专精套件不能代替 21 专精覆盖。

1. 固定种子、等级、配点、装备、怪物 ID、坐标、抗性与生命。记录起始和结束帧；同一场景再交换怪物数组顺序，区分有意的优先级与错误的数组下标依赖。
2. 追踪 `rootId → 技能/来源 → 段号与帧 → targetId → 实扣生命/护盾 → 触发、死亡、转火 → 血条/飘字/日志/贡献`。单列未命中、免疫、格挡、过杀、治疗与付血。按技能契约判断允许重复命中和转火的段，不能简单按目标去重所有伤害。
3. 每个资源门槛测 0、差 1、恰好满足、超额、减耗到期帧。拒绝时不误扣费、占尸、进冷却、消耗触发随机数或打断合法动作；成功时每次施放只收一次启动成本，按段付费的技能按契约另计。
4. 对照 `runtime/frameStepper.ts`、`runtime/actionTimingRouterV43.ts`、`runtime/tacticsEngine.ts`、`runtime/frameCombatResolution.ts`、`hostSession/shellCommittedActionV4.ts`、`hostSession/shellLiveCombatDriverV4.ts`、`uiProjection/tacticsDecisionTelemetryV44.ts`（均相对 `src/core-sim/v4/`）。同一输入开启/关闭遥测、变化画风，逐帧对比事件、资源、HP/MP 与随机流；发现差异保存首个分歧帧。

### R07｜战士与圣骑士

- [x] **R07-A · 4A 双刃旋风，第一项。** 在 `masteries/c4_bloodsworn/twinAndBlood4A4B.ts` 对照动作与逐段结算。设置不同主副手底伤和局部攻速，固定 A/B/C 三怪，对比 A 存活和首段击杀 A 两组；记录每段用手、动作帧、目标、怒气和触发次数。检查双持交替、局部攻速隔离、旋风斩转火、怒气获取/消耗/减耗/保留、武器格挡、反击与无敌帧。按实际技能契约断言，不预设必然转火。
- [x] **R07-B · 4B 沸血狂战。** 覆盖最低生命附近支付、低血增伤与吸血、护盾顺序；流血叠加/刷新/提取不重复，死亡目标剩余流血不无故继承；核对突进、处决阈值和返还时机。
- [x] **R07-C · 4C 破军巨武。** 查 `masteries/c4_bloodsworn/sunderingColossus4C.ts`。逐阶段核对蓄力、怒气、动作帧与倍率，蓄力中被打断、目标死亡或切换；区分重击、横扫、余震范围，双手底伤与附加伤害；比较精英/首领收益和 Q 等级 12→13 是否倒挂。
- [x] **R07-D · 5A 祝锤。** 查 `masteries/c5_paladin/paladinHandlers5A5B.ts`。核对锤轨迹、覆盖半径、锤数上限、首次与后续脉冲、重复命中、移位及单首领加成，区分清场中途只剩一怪与开场单怪。
- [x] **R07-E · 5B 盾击。** 无盾、装备不同盾、换盾后对照盾牌底伤与局部属性；格挡、护甲、反伤、裁决、光环叠加和同帧触发顺序，避免主手属性串入盾击或递归反弹。
- [x] **R07-F · 5C 圣歌。** 查 `masteries/c5_paladin/hymnAura5C.ts` 和 `runtime/triMasteryCombatHelpersV46.ts`。核对最大抗性、净化、治疗、护盾、音节 0～4 枚的获取消耗和挂机循环。跨配装复查两场交错、群攻首杀、真单体加成及光环周期。

**完成条件**：12 条路线均有实测记录，实际支付、动作、命中与玩家可见解释一致。每个确认缺陷有修复前失败、修复后通过的断言；无异常项记录对照结果。

```sh
node scripts/v48/test_v48_spend_and_hymn.mjs
node scripts/v44/test_v44_06_t_slot_martial_ranged_and_druid.mjs
node scripts/v48/test_v48_07_m03_triggers_and_defense.mjs
node scripts/v48/test_v48_14_m03_cleanse_and_riposte.mjs
node scripts/v48/test_v48_11_m05_balance_and_economy.mjs
```

### R08｜法术、元素、尸体与持续伤害

- [x] **1A / 1B 元素法师**：连锁闪电跳数、弹射路径、重复命中与无合法下一目标；冰火选择是否依据生效抗性；追踪元素转换、法术附加点伤、破免、减抗、穿透及抗性下限；核对法力护盾、施法档位与冷却，避免二次折算。
- [x] **2A 死灵军团**：骷髅战士、法师、魔像的攻击与生命、容量占用及在场数；献祭、复活、重铸与属性继承。死亡、复活和换装同帧不重复占位，献祭锁定真实目标。
- [x] **2B / 2C**：尸体生成、抢占、消耗、过期与同帧竞争；尸爆、毒爆、瘟疫传播、持续伤害和催化，区分消耗与非消耗；诅咒覆盖、传播与首领折减。复测 2B 左分支无需尸体、右分支不得消耗过期或被锁尸体。
- [x] **3A / 3B 星界术士**：产热、泄热、恒温、过热锁定及解除帧；原生 T 与传承 T 的热锁例外分开，覆盖第三轮修复。核对星轨持续场、多目标覆盖、引力聚怪后实际坐标、高热爆发、法力和冷却。

入口：`masteries/c1_elementalist/`、`masteries/c2_necromancer/`、`masteries/c3_astromancer/`、`runtime/unitsAndCorpses.ts`、`runtime/dotTacticsAndCatalysisV47.ts`、`runtime/frameAilmentAndDefenseV43.ts`。**完成条件**：14 条路线均有账本；确保面板数值、技能说明与实际伤害相符并可按同一公式对账，持续物到期、锁资源失败及无效目标有反例，正常伤害不被误拦。

```sh
node scripts/v48/test_v48_thermal_lock.mjs
node scripts/v48/test_v48_skill_commit.mjs
node scripts/v44/test_v44_05_t_slot_casters_and_summoners.mjs
node scripts/v43/test_v43_23_combat_loops_summons_conversions.mjs
node scripts/v47/test_v47_04_m04_audit_txt_and_d04_persistent.mjs
```

### R09｜游侠、德鲁伊、刺客复查及全职业目标归属

- [x] **7A / 7B 游侠**：穿透先后、弹射、平行多箭、单首领集火上限、猎物印记死亡跳转、回旋投掷往返。投射物飞行中目标死亡、越界、换波时，逐个核对落点与合法转火规则。
- [x] **8A 自然灾变**：龙卷风、火山范围重叠、周期与元素；同一目标处于风火交集、离开、死亡后不重算脉冲。
- [x] **8B 变形**：狼熊切换、形态属性继承、独立兽爪底伤与攻击帧；区分允许部分资源释放与真正不足，切形态不残留旧加成。
- [x] **8C 群兽**：狼、熊、藤蔓各自选择目标，核对死亡、复活、治疗、伤害分摊；群兽奔袭按技能生效时的合法存活单位结算。对照 2A 召唤物与 6C 分身，避免错误套用同一继承规则。
- [x] **6A / 6B / 6C**：复测地雷末次脉冲和首领死亡转火、哨卫无机关直伤、聚气 1/2/6 门槛及实际耗珠、分身存续与影散、双持追击、切角色清理。
- [x] **统一受击审查**：普通、范围、穿透、弹射、多段、延迟、召唤物、持续伤害、装备触发、死亡爆炸、反伤与反击。构造命中 A/C 不命中 B、最后一击后 A 消失、无目标、同帧并发、跨波复用槽位。核对触发来源、父子事件、死亡次数、血条、飘字、特效、日志与 750 帧贡献，禁止按数组头部猜目标。

入口：`masteries/c7_ranger/`、`masteries/c8_druid/`、`masteries/c6_assassin/`、`runtime/projectiles.ts`、`runtime/persistentObjects.ts`、`runtime/summonSyncV43.ts`、`runtime/triggerEngine.ts`、`src/render-stage/stageBridge.ts`。**完成条件**：本轮 10 条新增路线和 6 条刺客复查路线，合计 R07～09 覆盖 21 专精、42 分支；按 T08/T20 检查逐帧一致性及未取整账本误差 ≤ 1e-6，保留负向探针。

```sh
node scripts/v43/test_v43_03_summons_fields_8a.mjs
node scripts/v47/test_v47_08_combat_correctness.mjs
node scripts/v48/test_v48_mine_detonation.mjs
node scripts/v48/test_v48_17_wo1_telemetry_and_6c_instant.mjs
node scripts/v48/test_v48_12_m06_stage_projection_and_t08_t20.mjs
```

## 4. R10｜装备掉落、收集时间与经济平衡

**问题：按实际清怪节奏，玩家何时拿到核心装备，何时集齐套装？** [现有套装模拟](../../scripts/v48/simulate_v48_set_collection.mjs) 的单位是连续装备抽取次数，不是击杀数或小时。已有专精底材 1.5 倍权重和四难度未收集倾向 10/15/20/25% 是池内倾向，不是暗金绝对掉率；保留原有资格、保底及非本职掉落空间。

- [x] **先测基线**：8 职业、21 专精、42 分支，普通/噩梦/地狱/折磨，开荒/过渡/成型/毕业，普通怪/精英/首领/远征/终局。以自然推进和固定区域对照分组，标注不可达组合。记录 1、4、8、24、72、168 小时检查点。
- [x] **接入时间模型**：按真实波耗时、击杀、死亡重试、整备、拾取和满仓停刷累计时间。携带随机流、角色进度、装备、保底和圣杯状态跨区域推进；记录 MF、难度、区域等级、换装和清理策略。在线与离线分别报告，不假定相同倍率，不让离线取得受限终局材料。
- [x] **统计收集体验**：每小时装备/暗金/套装数量、本职适配率、首件核心时间、套装 2 件/3 件/完整套时间、重复暗金与套装比例、有效升级频率、各路线成型差距。先定义每个专精的核心清单和成型判据；每档给出种子、样本数、分母、P50/P90、截止未达成比例。未集齐样本不能丢弃或当作已集齐。
- [x] **审核装备池**：核对暗金与职业定位、套装件数/掉落来源和需求等级、专属特绿、武器/护甲底材/饰品分布、符文与符文之语、珠宝/宝石/护符及特殊材料；定位不可达装备、无效词缀和高阶反而无收益的原因，区分掉落问题和评分误判，避免不同专精成型难度悬殊（部分专精极易毕业、另一些几乎无法成型）。
- [x] **经济联动**：金币收入和消耗、分解材料、洗练/重铸/打造成本、腐化收益与失败代价；仓库容量、清理压力、自动拾取/分解、评分和误删保护。按来源和去向核对数量、货币、材料及库存。

> R10 实测与修复结论：补齐 V4.6 三专精（`2C`/`5C`/`6C`）在 18 件通用职业暗金中的 `targetMasteries` 归属（普通可达暗金 `0→1/2/2`、噩梦 `1→5/6/5`、24h 同种子本职暗金占比 `2C 14.9%→18.9%`、`5C 16.7%→29.0%`、`6C 15.8%→25.0%`，其余 18 专精 `0%` 漂移），并修复 `WEAPON_RULE_BY_MASTERY` 中 `3A`/`3B`/`8C` 缺失 `wand` 底材亲和。42 符语、28 圣物、21 珠宝、21 特绿、258 配方无套利与 21 专精精华阶单调评分全绿；离线远征首领与恐怖区 `miasmaEssence`/`stygianSigil` 严格为 `0`。待用户确认项：`1B`/`4B`（地狱 alvl 75）与 `4C`/`6B`（地狱 alvl 80）三件套解锁晚于噩梦解锁专精（自然推进 168h 实测 `4C` 约 `31.7h` 集齐 vs 噩梦套 `10.9~19.9h`），本轮保持原掉率与解锁等级不变，供后续决定是否统一套装解锁档位。

| 难度 | 期望成长体验 | 重点排查 |
|---|---|---|
| 普通 | 学习职业，基础装备、低阶暗金、初级符文 | 是否过早毕业，关键底材能否取得 |
| 噩梦 | 确定构筑，核心装与初级套装联动 | 是否长期拿不到专精核心 |
| 地狱 | 高阶暗金、完整套装、关键符文之语 | 低价值重复掉落是否挤占进度 |
| 折磨 | 高变量、极品词缀、腐化与终局追求 | 难度提升是否只有怪物血量变化而无相应收益 |

入口：`src/core-sim/v4/itemization/` 下 `lootPipelineV41.ts`、`catalogUniquesAndSetsV41.ts`、`masteryEquipmentV4.ts`、`equipmentEvaluationV41.ts`；[经济基准](M05_W08_BALANCE_AND_ECONOMY.md)。**完成条件**：先给出异常路线与原因，再小步单变量调参，用相同种子和策略复测，比较收益和副作用；没有经确认的目标时长时先提交分布与建议，不擅定保底或全面提高掉率，不重掷存量装备。

```sh
node scripts/v48/test_v48_loot_progression.mjs
node scripts/v48/simulate_v48_set_collection.mjs 5
node scripts/v44/test_v44_12_loot_and_affix_economy.mjs
node scripts/v48/test_v48_18_wo2_affix_parity_and_wolf_helm.mjs
node scripts/v43/test_v43_21_item_conservation_regression.mjs
```

## 5. R11｜性能、内存、长挂机和资源加载

- [x] **页面**：给 `renderAll()` 的调用来源和各页面耗时分组。对照战斗前台、后台战斗打开行囊、长列表连续滚动、500 件装备、筛选与属性变化。检查隐藏页刷新、重复属性编译/装备评分、整段 HTML 替换、布局回流与长任务。只跳过未变化内容；新物品、锁定、货币和切页必须及时生效。
- [x] **战斗**：采样目标搜索、范围查询、装备触发链、战斗链路重复属性编译、场/投射物/召唤物生命周期、死亡对象清理、无效事件、伤害统计、日志和历史缓存。对照优化前后固定种子的输出，不能以漏算、减慢战斗或隐藏必要反馈换取帧率。
- [x] **耐久**：30 分钟和 2 小时真实运行，8 小时与 24 小时等效模拟。反复换角、切换三种画风、进出战斗、暂停/恢复、前后台切换与离线结算。记录预热后同场景的堆内存、DOM 节点、监听器、定时器、活跃对象、队列与离场残留；区分缓存平台期与持续增长。加速模拟不能代替真机内存或热节流测试。
- [x] **资源**：全新环境、普通重载、强制刷新、跨版本旧缓存、慢响应、单图失败、断网/恢复网络。优先当前场景和画风，共享在途请求，区分未就绪与失败；验证有限重试、重复解码、缓存版本、高清就绪前占位/降级、切换后旧任务和资源释放。Web 与离线单文件均须无需手动切换画风恢复，永久缺失时无请求风暴。

> R11 实测与修复结论：修复 `ceremonyAndStageUiController.ts` 在非征战页重复构建隐藏远征/路点/随身包 DOM，并将槽位切换条与随身包摘要改为 `patchInteractiveHtmlV43` 增量防抖 + 名称转义；修复 `stageBridge.ts` 加载优先级（当前场景背景 → 当前画风单位/特效 → 其余背景 → 非当前画风）、为网络素材增加上限 2 次有界重试与 `online` 恢复自动补拉（永久 404 封顶 3 次无风暴）、就绪后增量重绘及离场清理打字机定时器。实测（Linux Headless Chromium 1280px Web + 单文件）：500 件仓库被动 `renderAll` P50 `3.8ms` / P95 `15.2ms` / >50ms 长帧 `0`；5 轮三画风切换 `domDelta=0`、`timerLeaked=false`；历史 72,000 帧（25 FPS 下仅 48 分钟）内核压测 `204ms`，`resourceLedger<=64`、`projectileBatches=0`、`persistentObjects=0`。**未验项**：真实移动设备 30m/2h 热节流与物理弱网环境，已在 R15 发布清单单列。

入口：`src/ui-shell/controllers/hudAndViewsController.ts`、`eventRouter.ts`、`v41MainInventoryController.ts`，`src/render-stage/stageBridge.ts`、`v48StageRuntimeController.ts`；[性能基线](M01_STAGE_PERF_AND_SUITES.md)、[舞台验收](M06_W09_STAGE_CLOSURE.md)、[素材清单](V48_ASSET_MANIFEST_AND_ANCHORS.md)。

**验收建议，不是实测承诺**：常规滑动争取稳定 60 FPS，中低端避免持续低于 30 FPS，点击到首次可见反馈目标 ≤100ms。报告机型、浏览器、视口、刷新率、画风、倍率、样本数、帧耗时 P50/P95/P99、超过 50ms 的长帧数与内存趋势。滚动时无非必要整页替换；换角无旧事件残留；长时运行无无界增长和结算漂移。无法真机实测时明确列为未验。

```sh
node scripts/v43/test_v43_18_performance_vault_and_preempt.mjs
node scripts/v48/verify_v48_inventory_browser_scroll.mjs
node scripts/v48/verify_v48_slow_browser_sprites.mjs
node scripts/v42/test_v42_p1_stage.mjs
node scripts/v48/verify_v48_m06_browser_stage_closure.mjs
```

## 6. R12｜移动端操作与全页面交互

- [x] **行囊/仓库**：点击整卡切换选中，复选框不双触发，详情、锁定等独立按钮不误选；单选模式仍能看详情。明确全选/反选/取消与筛选、分页范围。批量分解、存入、取出、锁定后保持合理的排序、筛选、滚动和焦点。覆盖快速穿戴、装备比较、仅看选中时取消最后一件、上百件装备和满仓情况；锁定或重要装备不得误售误拆。
- [x] **角色/技能**：检查加点触控区、连续和批量加点、技能切换、传承选择、洗点前后差异、不可用原因、属性来源折叠；操作失败保留输入并说明下一步。
- [x] **工坊**：显示缺少的材料和数量，合成前展示产物与效果；减少低风险重复确认和跳转，保持选择与位置；腐化等不可逆操作说明损失并确认，防止连点重复扣费。
- [x] **战斗/远征**：手动技能按下与拒绝反馈、自动战术切换、暂停/撤退/回营、点怪查看状态、日志跟随与手动阅读、战斗结束/死亡/复活。阅读历史时不强制拉回底部。
- [x] **全局**：弹窗层级、遮罩、手机返回键及 Esc、关闭后焦点回原位，长按与滑动区分、横竖屏、安全区和底栏遮挡；触屏与键盘均能获取原悬停信息。检查 360px 文字和按钮溢出、390px 与 430px 布局及桌面行为。

> R12 实测与修复结论：补齐行囊多选栏「反选本页」（`#btnV41MultiInvertPage`）、行囊批量操作后保留列表 `scrollTop`、行囊/工坊批量提交防连点锁、战报历史翻阅位置保持（新条目顶插时不拉回），以及全局浮层/弹窗/抽屉逐层 `Escape` 关闭与焦点归位。`360/390/430/1280px` 四视口 6 主页均为 `0px` 横向溢出；真机物理返回键与实体触控长按滑动区分列为 R15 真机未验项。

入口：`src/ui-shell/controllers/` 的 `v41MainInventoryController.ts`、`v41MainWorkshopController.ts`、`v44MasteryCardsUi.ts`、`battleInteractiveDomGuardV43.ts`、`eventRouter.ts`。**完成条件**：对每条任务记录起点、步骤、预期结果、返回状态和前后点击数；主路径无横向溢出、误触、重复提交、焦点丢失或无出口弹窗。自动化缺少的 430px、真机返回键等另测。

```sh
node scripts/v48/verify_v48_inventory_browser_scroll.mjs
node scripts/v48/verify_v48_m04_browser_w07_ui.mjs
node scripts/v44/test_v44_04_battle_telemetry_and_cross_page_loops.mjs
node scripts/v47/verify_v47_m06_browser_all_pages_and_stage.mjs
```

## 7. R13｜菜单、圣典、全量文本与新手引导

- [x] **逐页清点**：选人/营地、战斗/远征、角色、行囊/仓库、工坊、圣杯、圣典、设置、弹窗、空状态、错误提示、离线结算和更新说明。清除历史版本宣传、失效入口、过时数字与不再支持的操作。菜单信息统一为三层：第一层说明功能用途（有什么用），第二层说明当前操作（现在怎么做），第三层展开详细数值、来源和计算公式。
- [x] **核对机制**：21 条主专精、42 分支、84 个主技能槽及觉醒；副专精共鸣、转化、传承、双职基石与本职精研；装备技能、触发、暗金、套装、符文之语；伤害、抗性、格挡、速度、难度、掉落来源和解锁条件。可变数值尽量复用内核与配置；校验等级、单位、取整、上限、替换前后和零投入预览。
- [x] **引导**：告诉玩家当前目标、下一解锁、卡关原因、装备缺口、推荐掉落地点、技能为何没放、装备为何穿不上；区分未解锁、缺资源、缺目标、冷却、策略预留和高优先级抢占，不给不存在的跳转。

> R13 实测与修复结论：全量清零 `src/ui-shell/` 与 `src/core-sim/v4/uiProjection/` 共 85 份玩家可见文件中的 13 项研发术语（决策点/副资源未达条件/落盘/快照/硬点/软点/ICD 等 0 残留，仅保留 `terminologyAndRulesV47.ts` 内部对照表）；在 `tacticsDecisionTelemetryV44.ts` 新增 `getSecondaryResourceShortageLabelZhV48` 使自动战术面板按当前专精显示「怒气不足/聚气珠不足/音节/圣环不足/热量条件受限/缺尸骸」等具体原因；同步更新 `test_v44_04` 语义断言并新增 `test_v48_r13_copy_and_jargon_audit.mjs` 永久守卫。

| 原表达 | 玩家首屏表达 |
|---|---|
| 决策点、结算管线 | 技能选择时机、伤害计算过程 |
| 副资源未达条件 | 怒气不足／聚气珠不足／音节不足；显示实际缺口 |
| 触发载体、Proc、ICD | 触发来源、触发效果、触发冷却 |
| 空掉率、NoDrop | 未掉落概率 |
| 落盘、快照、失败回退 | 保存、记录或当前状态、使用备用方案 |
| 硬点、软点 | 实际投入点数、装备与其他技能加成 |

示例：“先布置地雷，再集中引爆。地雷剩余的攻击次数越多，引爆伤害越高。”下一行按当前角色动态显示“当前地雷：3/5”，详情展开伤害公式与部署速度。示例数字不能直接写死。

入口：`src/ui-shell/controllers/` 下 `skillGuide.ts`、`masteryNumbers.ts`、`skillPointBreakdownV43.ts`、`v43CodexCombatAndMasteryWiki.ts`、`v44MasteryCardsUi.ts` 和 `src/core-sim/v4/uiProjection/`。**完成条件**：每条数值说明可追溯至配置或实测；对应测试断言机制含义而非仅匹配旧措辞。无裸露内部 ID、未定义值、错误热键或前后矛盾；专业公式仍能查到。

```sh
node scripts/v43/test_v43_15_campfire_roster_and_codex_wiki.mjs
node scripts/v44/test_v44_02_mastery_cards_and_char_diagnostics.mjs
node scripts/v48/test_v48_10_m04_contrib_and_copy.mjs
node scripts/v48/test_v48_20_wo4_secondary_plain_copy_and_zero_pt.mjs
```

## 8. R14｜存档、版本更新与技术债

- [x] **存档**：自动/手动保存、刷新/关闭、双标签争写与只读降级、备份导入导出校验、旧档迁移及重复迁移、坏数据恢复和配额不足提示。模拟写入中断、重复领取、满仓停刷与续领；核对角色隔离、共享仓库、圣杯、装备 UID、词条、数量、货币、材料与回执。失败时保留最后可恢复副本，不能提示假成功。
- [x] **更新**：旧页面读新数据、新版本开旧档、旧缓存加载新资源、强刷与离线重开。核对更新前备份保护、角色恢复、白屏与缺图降级、资源版本一致性、页内版本和更新说明。Web 与单文件分别测试。
- [x] **技术债**：按调用证据清理失效旧逻辑、无用配置、重复属性和技能计算。逐项追踪旧 `innerHTML` 写入（尤其 `src/ui-shell/controllers/ceremonyAndStageUiController.ts`），区分常量模板与外部输入，优先纯文本或安全 DOM；检查吞错、存储异常和错误可见性。用含标记字符的合成名称回归，不能靠禁用检查过关。
- [x] **包体**：按启动成本分析超过 1 MB、2 MB 的 JS 分块，比较原始体积、压缩体积、下载、解析和首屏时间。只拆有收益的模块、延迟非首屏数据，保持断网单文件可启动；不以提高警告阈值冒充优化。

> R14 实测与修复结论：全量通过双标签租约（14 组）、离线故障注入（5 组）、双库存储（M11/M18）、冷重开与旧档兼容回归；修补 `ceremonyAndStageUiController.ts`（`slotSwitcherPills`/`archiveSlotsTable`/`hallOfFallenList`/`offlineModalBody`）与 `codexAndBuildController.ts`（`campfireRosterDrawer`）中未转义 `heroName`/`epitaph`/`sourceName` 写入，并修复空瘦仓库打开存档弹窗时的 `v41SessArch.stash.length` 崩溃；确认 `storage-adapter/` 与 `hostSession/` 零空 `catch` 吞错；Web 构建无环拆出 `ui-codex-reference`（`224.5 kB` / `79.6 kB` gzip），`index` 由 `1,506 kB`（`448 kB` gzip）降至 `1,288 kB`（`373 kB` gzip），单文件构建保持离线零错启动；`core-sim-data`（`2,132 kB` / `614 kB` gzip）因首屏存档恢复与战斗内核强耦合，静拆会产生环依赖故暂维持整块，留作后续异步动态导入专项优化。

入口：`src/storage-adapter/`、`src/core-sim/v4/runtime/offlineRunner.ts`、`src/core-sim/v4/hostSession/`、`src/releaseVersion.ts`、[构建指南](../BUILD_SYSTEM_GUIDE.md)。**完成条件**：双域旧档冷重开及导入导出守恒，离线收益不重不漏；异常可见且可恢复，资源不混版，安全告警逐项记录处理或剩余风险。

```sh
npm run test:v41-tab-lease
npm run test:v41-offline-claim
node scripts/v42/test_v42_p0_storage.mjs
node scripts/v45/test_v45_01_save_reopen.mjs
node scripts/v47/test_v47_09_offline_safety.mjs
node scripts/v48/test_v48_09_m04_catalog_and_legacy.mjs
```

## 9. R15｜最终回归与发布验收

冻结候选，不加玩法。先核对 `scripts/v43/run_gates_v43.mjs` 的实际收录范围，尤其新增的非编号专项脚本；未被总入口覆盖的必须单独执行并附结果。历史报告中的通过数不是新候选的覆盖证明。

- [x] **战斗**：21 主专精、42 分支、56 跨职业组合、8 本职精研、300 组基石、传承与装备触发；四难度，开荒/过渡/成型/毕业，普通怪/精英/首领/群怪。核对所有异常路线复验、负向用例、账本及战斗统计。
- [x] **界面**：桌面和 360/390/430px，纯文字、8-bit、HD-2D，Web 与单文件；冷开、强刷、弱网恢复、海量装备、长挂机。区分桌面模拟、真实移动设备与尚未覆盖的平台。
- [x] **数据**：旧档迁移、装备属性、金币与材料守恒、双域和换角隔离、离线收益按规则对账、伤害与战斗统计一致性、掉落经济前后分布、无重复结算或越级掉落。
- [x] **发布材料**：五源版本同步至 `4.8.1`，套装解锁策略已确认。
- [ ] **放行前统一回归**：经授权后在干净新提交上复跑全量核心、正式发布审计及制品校验。

### 审查修复复验（基于 b63f122 的工作区，未封版）

- R07～09：42 条路线逐帧比较；补测 4A 未开招架、实际施放与换装、5B 卸盾后共鸣格挡。
- R10（已确认）：21 套均能在噩梦收集，地狱才可集齐。原地狱起步的 10 套提前开放 1 件，另 11 套保留 2 件早期部件；4C 碎岳磐石腰带使用扩展底材。固定种子验证区域等级 55 噩梦池 32 件、85 地狱池 63 件。历史收集用时不适用于新规则，也不能推断 42 分支真实在线和离线毕业时长。
- R11：10,800 × 200 = 2,160,000 帧，累计模拟 24 小时，不是同一场战斗或真机连续运行。五项浏览器测试按命名自动归入浏览器阶段。
- R12：战报满 40 行后检查非零滚位和可见行位置；拆解、清仓分别验证重复提交只有一次生效。
- 无 `dist` / `dist-singlefile` 的独立源码副本：首次与构建重叠时吞吐 135,143 FPS，未过 150,000 门槛；构建结束后原阈值复跑 `npm run verify:core` 148/148（461.32s），卫生 553 文件零违规。
- Web 和单文件构建通过。V48 九套及 V47 M06 浏览器共十套最终通过，其中 M04 首跑误把全队伤害占比 0.0% 当作触发率，改为分别核对触发率、条件命中率的无样本提示后三视口复测通过。非正式发布全量审计。

### 历史记录（以下结果与哈希不可用作新候选凭据）
> **R15 候选验收记录（代码冻结 SHA：`d86412044cd6194c9de16b1b24b5df933cee9602`，分支 `v4.8.0-opt`，Node `v26.15.1` / npm `11.21.3` / `Linux 7.0.0-1013-oracle aarch64`）**
> - **R15 前置修复（`d864120`）**：修复非征战页切换本职精研时 `#dagKeystoneBadge` / `#currentZoneMod` 未同步问题（将跳过守卫收敛至 `hudAndViewsController.ts` 的 `renderRoguelikeMap` 被动刷波）；同步 4 处旧夹具断言以匹配 Round 06 / R07 / R08 权威内核规则（`test_v44_08` 中性 `spirit_crown` 普通底材、`3B` 左分支 T 安全上限 `98→68`、`4A/4C` 怒气前置、`6A` C03 权威哨塔实体）。
> - **`run_gates_v43.mjs` 收录核对**：`verify:core` 自动收录全部 8 项新增 `test_v48_r07`～`test_v48_r14` 套件（总计 150 项）；`verify_v48_inventory_scroll.mjs` 与 `verify_v48_slow_sprites.mjs` 未匹配 `verify_v48_*_browser_*.mjs`，已在下方单独串行执行并纳入 7/7 浏览器闭环。
> - **同一提交全量回归结果（`d864120`，零跳过、0 跟踪文件漂移）**：
>   - `npm run build` + `npm run build:singlefile`：PASS（399 modules，0 循环分块告警，`dist-singlefile/index.html` `11,208.34 kB` / gzip `6,256.49 kB`）。
>   - `npm run verify:core`：**150/150 PASS**（`387.52s`，含 `tsc --noEmit` 与 `check:v4-hygiene` 552/552 文件 0 违规，含 `test_v48_r07`～`test_v48_r14`、405 卡双职矩阵、T01～T20 确定性闭环与 4h 4,800 波离线排空）。
>   - 7/7 浏览器闭环套件全部 PASS（`310s`）：`verify_v48_inventory_scroll.mjs`、`verify_v48_slow_sprites.mjs`、`verify_v48_m01_browser_stage.mjs`（732 WebP 双端解码）、`verify_v48_m02_browser_atlas_anchors.mjs`（732/732 0px 锚点与三视口 0px 溢出）、`verify_v48_m04_browser_w07_ui.mjs`、`verify_v48_m06_browser_stage_closure.mjs`（T01+T06..T09+T17/18+T20+三画风/单文件）、`verify_v47_m06_browser_all_pages_and_stage.mjs`（双标签接管/满仓挂起/多页闭环）。
> - **双制品 SHA-256（`d864120`）**：
>   - `dist/index.html`: `5aaca9c87e2cdc007638baaeb0b8007fc2dbe1a4dcf32a07b312f53b802ac372`
>   - `dist/assets/index-BPYACltt.js` (`1,288.13 kB` / gzip `372.89 kB`): `91b2bc1aa399217936f30ac6ddc8653777dd9e8702c56503231b2ad4578359b6`
>   - `dist/assets/ui-codex-reference-BoOEREA_.js` (`224.48 kB` / gzip `79.56 kB`): `ef742131222e7d65386bb15ee81f4462b0236fde719428187aba636c84e9c485`
>   - `dist/assets/core-sim-data-CKikE4g0.js` (`2,131.77 kB` / gzip `614.42 kB`): `b4ec1d8bd118449f51a322d4bffa9941bca00879cf86956d839dbc93d9a74672`
>   - `dist/assets/core-sim-engine-9J3eIryD.js` (`146.57 kB` / gzip `53.54 kB`): `e8ad5112c433e035585fe7fe743f7ae0c3f0c507ab93e4124276a562637b120e`
>   - `dist/assets/render-stage-eiHUOflX.js` (`354.45 kB` / gzip `97.08 kB`): `97c78262471f7cdc04f4424f0d7c2e8461f5a0bc9568c8257736d259c89cfd61`
>   - `dist/assets/storage-adapter-CByHNwEo.js` (`286.31 kB` / gzip `69.75 kB`): `3e620891ddd7ba5f6ea7318a45d6173f8bc379daa5d818b4e5fe741170d15f4d`
>   - `dist-singlefile/index.html` (`11,208.34 kB` / gzip `6,256.49 kB`): `c64099d917c9d36292a18a8db039152b4e2ddb2c8c99065be5b1de14036920ab`
> - **明确未验项与待决事项**：
>   1. 真实中低端移动设备 30 分钟～2 小时连续挂机的热节流/内存实测、实体触控长按滑动区分与系统物理返回键（本次在 Linux Headless Chromium 360/390/430/1280px 模拟验证）。
>   2. 生产公网真实弱网与 CDN 跨版本缓存切替（本次通过本地代理延迟、404 与离线/恢复事件模拟验证）。
>   3. 待产品确认：R10 实测 `1B/4B`（地狱 alvl 75）与 `4C/6B`（地狱 alvl 80）三件套解锁晚于噩梦专精（`4C` 约 `31.7h` 集齐 vs 噩梦套 `10.9~19.9h`），当前保留原配置；`core-sim-data` 整块（gzip `614 kB`）留待后续异步动态导入专项拆分。
> - **回退方案**：全部分阶段按轮次独立本地提交于 `v4.8.0-opt`（`e6a81a4` → `d864120`，共 10 笔提交，零数据结构破坏性变更、100% 兼容 V4.5～V4.8 存档）。若需整体回退至第六轮基线，执行 `git reset --hard 05484541cbc5c1c7321906ae02dd7737249185e8`；若需单轮回退，可直接 `git revert <round-sha>`，不影响玩家存量存档。

### 每轮通用命令与顺序

按当轮清单运行针对性测试。涉及浏览器先构建两个目标，再串行运行浏览器脚本；避免把缺少 `dist-singlefile/index.html` 导致的启动超时误判为舞台故障。`verify:fast` 只覆盖快速子集，`git diff --check` 仅检查补丁格式。

```sh
npm run verify:fast
npm run build
npm run build:singlefile
# 在这里执行该轮浏览器脚本
 git diff --check
 git status --short --branch
```

最终候选另跑 `npm run verify:core`、`npm run verify:release -- --write-reports`。后者为正式审计，会生成报告；只在预备好的独立候选工作树运行，先核对输出路径，保留历史证据，不把它当作日常快速验证。对照 [旧版验收矩阵 T01～T20](V48_RELEASE_AND_BALANCE_REPORT.md) 核实覆盖，不跳过浏览器或放宽阈值。

### 每轮交接记录模板

```text
轮次 / 状态（待开始、进行中、阻塞、已验收）：
基线与候选 SHA / 分支 / 运行环境：
覆盖范围（已测分子、总分母、未覆盖组合）：
复现（种子、构筑、敌人、帧号或设备、操作步骤）：
期望 / 实际 / 根因 / 修复前后数值：
改动入口 / 回归用例 / 完整命令、退出码及证据路径：
存档兼容性、未验项、失败原因及风险：
提交与推送状态 / 下一项唯一可执行动作：
```
