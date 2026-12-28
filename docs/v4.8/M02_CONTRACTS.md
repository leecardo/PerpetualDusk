# 《永暮》（Perpetual Dusk）V4.8 · M02 契约冻结规格书与代表性装备改造清单

- **里程碑阶段**：`M02`（契约冻结 · Contract Freeze）
- **基线与前置快照**：对照组 `M00`（`5a9543a7350d169c16c89d96c440dd8ad8a98a7e`），复现与舞台性能基线 `M01`（`2d082e1`，`M01_V48_BASELINE.json` / `M01_STAGE_PERF_BASELINE.json` / `M01_SUITE_MIGRATION.json`）
- **对应工单与门禁**：`W02`、`W03`、`W04`、`W05`、`W06`、`W09`；验收矩阵 `T01`～`T09`、`T12`～`T14`、`T17`～`T20`
- **冻结原则**：本文件锁定 M03～M06 的全部运行时契约、必填参数、边界算例、设备档性能预算及 24 项代表性装备逐 ID 改造清单。§3.2 所有必填项均无空值；未列入 §7 清单的目录装备在 M04 严禁隐式改版。

---

## 1. 双画风 732 图集、B 类 0px 足底锚点与双构建体积契约（§7 / W03 / T12）

### 1.1 图集阶段升级与完整性指纹

| 阶段 | 图集总张数 | 构成（历史 + V4.8 增量） | 图集二进制总字节 | `test_v42_p0_atlas_integrity` 全量摘要（SHA-256） | 旧 680 张回归摘要（SHA-256） |
| :--- | ---: | :--- | ---: | :--- | :--- |
| V4.7.0 (`M00`) | `680` | 历史封版 680 张 | `3,499,976 B` | `d7540613be8319817d9f80c8495b5347332a9fa5bee5714762598aa96f0817e5` | `d7540613be8319817d9f80c8495b5347332a9fa5bee5714762598aa96f0817e5` |
| V4.8 `M01` | `708` | `680 + A(8) + C(20)` | `3,589,366 B` | `5617da173e853067229377c57b0a2c895dba5573561fb38bbcec3360ae49afcd` | `d7540613be8319817d9f80c8495b5347332a9fa5bee5714762598aa96f0817e5` |
| **V4.8 `M02`（当前冻结）** | **`732`** | **`680 + A(8) + B(24) + C(20)`** | **`3,694,548 B`** | **`7b0e64f7f8977f74a32ee21168393c561c81f8e5ac81a55f02d4f50a2426e6e1`** | **`d7540613be8319817d9f80c8495b5347332a9fa5bee5714762598aa96f0817e5`** |

### 1.2 B 类 24 张出手姿态绑定、同画布与 `0px` 足底叠图契约

1. **1:1 严格基础键匹配**：12 个姿态键（`hd2d_units` 与 `fc8_units` 各 12 张，详见 `docs/v4.8/V48_ASSET_MANIFEST_AND_ANCHORS.md` §3 及 `V48_ASSET_STAGE_MANIFEST.json`）仅在单位当前解析出的实际 `baseKey` 严格等于注册表 `baseKey` 时允许在出手相位替换：
   - `storm_sorcery_cast → storm_sorcery`（1A）、`necromancer_plague_2b_cast → necromancer_plague_2b`（2B）、`necromancer_hex_2c_cast → necromancer_hex_2c`（2C）、`horadric_arcanist_cast → horadric_arcanist`（3A）；
   - `zealot_penitent_strike → zealot_penitent`（4A）、`zealot_berserker_2h_ready / zealot_berserker_2h_strike → zealot_berserker_2h`（4B，蓄势与重劈落地同锚点且与付血特效分离）、`zealot_colossus_4c_strike → zealot_colossus_4c`（4C）；
   - `crusader_zeal_sword_strike → crusader_zeal_sword`（5B）、`assassin_shadow_6c_strike → assassin_shadow_6c`（6C）、`valkyrie_ranger_shot → valkyrie_ranger`（7A 仅限猎弓造型，双弩/重弩不混用）、`druid_werewolf_strike → druid_werewolf`（8B 狼形态专用，**8B 熊形态 `druid_werebear` 严禁借用**）。
2. **零偏移与单次降级回退**：每张 B 类精灵与对应 `baseKey` 必须具备完全相同的二进制像素画布 `(w, h)` 与共享足底锚点 `(anchor.x, anchor.y)`，原尺寸与舞台缩放下姿态切换足底偏移恒为 `(dx=0, dy=0) px`。未覆盖专精（1B/2A/3B/5A/5C/6A/6B/7B/8A/8C 及 8B 熊）或贴图解码失败时，仅降级 **1 次** 保持 `baseKey` 待机图并叠加程序位移与技能 VFX，严禁循环重试或跨职业串图；`6C` 本体与 `1～2` 具 `sum_shadow_clone` 实例状态独立，撤去任一分身不影响其余实体贴图。

### 1.3 单文件三项实测体积分解（§7.3 预算上限 `≤ 280 KiB = 286,720 B`）

| 计量维度 | V4.7.0 (`680`) | V4.8 `M01` (`708`) | V4.8 `M02` (`732`) | 较 V4.7.0 净增量 | 预算判定 |
| :--- | ---: | ---: | ---: | ---: | :--- |
| 1. 精灵净二进制字节（WebP 合计） | `3,499,976 B` | `3,589,366 B` | `3,694,548 B` | **`+194,572 B`** (`+190.01 KiB`) | 计入内联源 |
| 2. 单文件 Base64 Data-URI 与元数据内联开销 | 基准 | `+35,327 B` | `+74,966 B` | **`+74,966 B`** (`+73.21 KiB`) | 约 `38.53%` 编码与键表开销 |
| 3. `dist-singlefile/index.html` 最终产物实测字节 | `10,715,473 B` | `10,840,190 B` | `10,985,011 B` | **`+269,538 B`** (**`+263.22 KiB`**) | **`PASS`（`269,538 B ≤ 286,720 B`，余量 `17,182 B`）** |

---

## 2. 换装同源、BUG-01～05 接线边界与旧档离线资格识别口径（§4 / W05 / W06 / T05 / T13 / T19）

### 2.1 BUG-01～04 阵位、归属与授权白名单契约

1. **BUG-01（6C 阵位与真实分身投影）**：`isHeroMeleeVanguard` 将 `shadow_assassin` 的 `B` 与 `C` 均判为近战先锋（`6C` 初始阵位 `x = 5.82`，`6A` 保持远程后排 `x = 2.05`）。`resolveUnitAssetKey` 按 `2C → necromancer_hex_2c`、`5C → crusader_hymn_5c`、`6C → assassin_shadow_6c` 路由；`activeStageUnits(world)` 仅按存活分身实例 ID 投影 `1～2` 具 `sum_shadow_clone`，`0` 分身时不补虚影，切波与消散按实例回收。
2. **BUG-02（装备与传承触发分账）**：注册来源以 `triggerId` 命名空间严格区分——装备域统一使用 `hero:equip:*`、`hero:satchel:*`、`hero:mercAura:*`（走 §3.1 载体 `B` 附加项、`k ∈ {0.80, 0.85, 0.90}`、`maxDepth = 1`）；传承域保持既有非 `hero:` 前缀（保留原 `0.65` 全局元素增伤缩放与合法 `maxDepth = 2`）。两者均统一经 `resolveSubEntityDamageAgainstEnemyV4` 结算破免、穿透、减抗与易伤各一次，禁止外层预乘防御项。
3. **BUG-03（圣物匣与佣兵分项授权边界 · 正式物品与人工夹具分列）**：
   - **圣物匣注册**：`collectActiveGlobalAccum` 对 `hero.level ≥ relic.reqLevel` 的已装备圣物传入 `triggerKeyPrefix = "hero:satchel:" + relicUid`；未达等级或置于行囊/钱包未装备的圣物注册数为 `0`。
     - *正式目录覆盖*：当前正式目录 28 款圣物（`ALL_28_RELIC_DEFINITIONS_V46`，含 6 破免契石、18 标准圣物、4 反持续伤小护符）均为纯被动/破免属性载荷，无自然掉落 `grantedTrigger`；
     - *人工契约夹具覆盖*：`T03` 使用合成圣物夹具 `fixture_satchel_arc_relic`（`reqLevel: 30, grantedTrigger: proc_arc_bolt`）分别在 `Lv.29`（`0` 注册）、`Lv.30` 已装备（`1` 注册，键 `hero:satchel:<uid>:p0:proc_arc_bolt`）与卸下后（`0` 注册）验证编译边界。
   - **佣兵分项授权**：
     - 同一载荷显式带 `allyAuraAuthorized: true` 时，传入 `triggerKeyPrefix = "hero:mercAura:" + slot + ":" + sourceTag`，仅放行该授权载荷对应的共享光环与明确挂在同一授权载荷上的触发项（禁止因单条词缀或底材授权放行整件装备上的局部武器词条或其他未授权载荷）。*正式目录覆盖*：《炽天圣咏权杖》(`v41_uniq_c5_seraph_scepter`)、《圣殿骑士金甲》(`v41_uniq_c5_templar_cuirass`)、《冥骨敕令权杖》(`v41_uniq_c2_ossuary_scepter`)、《血誓破阵长戟》(`v41_uniq_c4_battlebranch_halberd`)、《晨曦礼赞铠甲》(`v41_set_5A_armor`)、《冥军统御三件套》3 件 (`v41_set_2A_dread_legion`)、《特绿·墓王诏令骸骨杖》(`v41_mi_2A_cryptlord_wand`)；*人工夹具覆盖*：`fixture_merc_auth_trigger` vs `fixture_merc_unauth_trigger`。
     - 同一载荷仅带 `allyDefenseAuraAuthorized: true`（无 `allyAuraAuthorized: true`）时，**仅透传防御白名单字段**（`flatArmor`、`resistances`、`maxResBonus`、`physDrPct`、`dotMitigationPct`、`lifeRegenPerSec`），**严禁透传进攻属性或注册任何 `grantedTrigger`**。*正式目录正反例*：符语《圣誓壁垒》(`v46_rw_exile_vow`，见 §7 #22) 英雄自穿可注册 `proc_holy_pulse`，佣兵穿戴时仅向英雄透传防御光环、`proc_holy_pulse` 注册数严格为 `0`。
4. **BUG-04（招架、闪避与驻场双门禁）**：`rollHeroAvoidanceEventV4` 保持 `闪避 → 格挡 → 招架` 原检定次序；真实触发招架或闪避时统一进入 `resolveGearDefenseEventV41(w, attacker, hook, effects)`（闪避先按 §4.1 写入一次 `dodgeReadyFrame` 再排入 `on_dodge` 候选，不再提前 `return` 断链；原生 4A.T 招架反击独立结算且 `originKind = 'passive_thorns'` 不再派生二次装备命中）。驻场脉冲同时在 `enqueueHeroPulseTriggerOnceV43`（每驻场对象每次脉冲仅首个有效目标入队 1 次 `on_effective_hit`）与 `evaluateGates1To8`（仅放行白名单驻场种类，乘 `effectiveness = 0.35`，成功后个人 ICD `≥ 15F`）双门禁闭环。

### 2.2 BUG-05 编译、预览与实战同源契约

- **单源输入**：`equipmentEvaluationV41.ts`、角色战斗详情与行囊对比卡统一调用 `compileLoadoutToBattleWorldV4` 分别编译换装前（`beforeWorld`）与换装后（`afterWorld`）完整构筑快照，严禁按单件静态评分相减，且预览全程零写入角色、仓库、技能冷却或四流 RNG。
- **四类核心同源口径**：
  1. **双持交替与固定主手**：局部词条（`localEd / localFlat / localIasPct / localCritChance`）严格留在本手载体；交替双持技能（如 `4A.P`、`6C.P`）按完整两击循环 `cycleDps = 25 × (E_hit_main + E_hit_off) / (F_main + F_off)` 计算，不取两手独立 DPS 算术均值；仅主手技能（如 `6C.Q`）对无显式副手补偿的副手局部词条标明「当前主手技能不读取副手局部伤害/攻速」。
  2. **6C 暗影分身**：严格对齐 `shadowArts6C.ts`，仅复刻本体税前直伤并乘 `shadowCloneDamageInc`；当 `6C.U` 未解锁或当前激活分身数为 `0` 时 `cloneEffectiveCount = 0`；`summonDamageInc / summonIasPct / summonLifeInc / constructCapBonus` 对分身收益恒为 `0`（若同时存在亡灵/自然召唤物，按受益实体分列）。
  3. **8B 野性变形**：严格对齐 `feralShapeshift8B.ts` 的 `主手兽爪基准 → 头部灵冠 → 全身 clawBodyFlat / clawBodyScale` 单次汇总序，不吃常规武器局部平伤；显式按当前 `8B-L`（狂狼疾袭）与 `8B-R`（巨熊重装护甲转伤）分支分别求值。
  4. **跨槽、断点、可支付性与破免缺口**：双持↔双手↔剑盾、套装 `3 退 2`、属性不足引发 `disabledSlots` 连锁失活、IAS/FCR 未跨整数帧断点（帧差为 `0` 时禁止用连续 `subBpRate` 虚报增速）、触发器在 `currentMana - effManaCost < manaTacticalFloor` 下不可支付，均逐项标明原因；无目标上下文时展示税前伤害区间与触发条件，同时明确标注「正式目录英雄 10 槽词缀不含 `sunderElement`，元素破免仅由圣物匣契石提供」。
- **三层数值验收阈值**：① 编译属性与动作帧数整数精确一致（误差 `0`）；② 固定木桩防御与暴击率下解析期望与独立算例相对误差 `≤ 1e-6`（零值看绝对误差 `≤ 1e-9`）；③ 概率触发配对实战报告同种子均值、样本数与 `95%` 置信区间。

### 2.3 旧档解析、三类适用范围与离线资格升级识别口径（§4.3）

1. **旧档装备解析三类适用范围（W06 逐 ID 绑定）**：
   - `scope_A_memory_patch`（旧实例内存补行为）：存档内已持久化 `grantedTrigger.effectId` 的旧词缀、暗金、符语、棱光刻面珠，反序列化时不回写或篡改物品 JSON、UID、孔序、锁与原投骰 `damageScalar (D)`，仅在 `compileLoadoutToBattleWorldV4` 内存注册时接入 V4.8 §3.1 载体继承与伴生规则。
   - `scope_B_catalog_upgrade`（目录稳定 ID 映射）：旧版无 `grantedTrigger`、在 §7 清单中新增触发器或授权调整的目录暗金、三件套、符语、章节特绿，在编译时按稳定 `catalogId / setId / runewordId` 注入一次目录新机制；若旧实例自身词缀已带同类实例数值或同 `effectId`，以实例数值优先且单槽单载荷序号只注册一次，严禁双注册。
   - `scope_C_new_drop_only`（仅新掉落投骰）：任何涉及新增随机词缀阶梯范围的变更仅作用于新生成掉落，既有存档实例随机投骰值 `100%` 原样保留。未知目录 ID 原样保留存档字节并在检视卡提示「目录项暂不可用」，严禁静默删改。
2. **离线资格复验识别口径（M02 冻结谓词 `needsV48RuleUpgradeReverify`）**：
   - **只读零副作用**：冷开读取、行囊检视、对比预览、圣典查询、重复编译绝不调用 `invalidateOfflineQualificationV42`，不改动任何资产或离线资格状态。
   - **常规真实换装**：玩家实际提交穿脱装备、更换技能分支、更换佣兵装备或圣物匣时，沿用 `offlineBuildFingerprintV42(env, mercenary)` 指纹比对；指纹变化将已满 3 轮（`completedRounds === 3`）的航点转为 `reverify_build_changed`（需在线完成 5 波复验），未满 3 轮重置为 `locked`。
   - **V4.8 规则升级单次受影响识别**：升级后首次加载某存档槽时，若该槽存在 `status === 'unlocked'` 的航点且槽内尚未记录幂等标记 `v48RuleReverifyAppliedSchema === 'v4.8.0'`，仅当当前生效构筑满足以下任一受影响条件时，将该槽已解锁航点单次置为 `reverify_build_changed` 并写入 `v48RuleReverifyAppliedSchema = 'v4.8.0'`：
     1. 编译后英雄、满足等级的已装备圣物或带 `allyAuraAuthorized` 的佣兵装备含有至少 1 项有效 `grantedTrigger`；
     2. 当前已穿戴装备命中 §7 清单中 `scope_B_catalog_upgrade` 项（含生效中的三件套 3 件奖励）；
     3. 当前佣兵穿戴了带 `allyAuraAuthorized` 或 `allyDefenseAuraAuthorized` 的装备；
     4. 当前主专精路线为 `shadow_assassin` `6C`（先锋阵位规则升级），或编译后 `moveSpeedPct > 0` 且有效闪避率 `> 0`（闪避恢复帧公式升级）。
   - **既有待领保护与免打扰保证**：触发升级单次复验前，**升级前已累积的未领取离线时长、波次样本回执与未核销工坊事务回执 100% 原样保留可正常领取**（仅后续新增离线挂机周期需完成 5 波复验）；未命中上述 4 项条件的纯旧构筑直接写入幂等标记并保持 `status = 'unlocked'`，零无故降级。

---

## 3. TriggerV48 注册表、§5.1 必填无空项参数、来源白名单与独立算例（§5.1 / §5.2 / W04 / T02 / T03 / T14）

### 3.1 统一税前公式、实例键与九效果总表

- **稳定实例键**：`triggerId = "${sourceDomain}:${slotOrUid}:p${payloadIndex}:${effectId}"`，其中 `sourceDomain ∈ { 'hero:equip', 'hero:satchel', 'hero:mercAura' }`。同源多钩子（如 `uniq_c1_shield_frost`）共用同一 `triggerId` 与实例冷却截止帧。
- **载体底伤 `B`**：取本次动作已编译载体的未乘技能倍率、未暴击、未乘全局增伤、未扣目标防御的六系平均底伤向量 `vec6`，`B = sum_{i=0..5} max(0, vec6[i])`（单位：底伤点；不再二次叠加元素点伤）。`W` 按实际出手主/副手取局部点伤与局部 `%ED` 后值；`S` 取法术基础与 `spellAddedFlat`（禁借主手物理）；`B / K / C` 各取盾击、踢击、兽爪身体载体；驻场对象沿用部署时刻载体快照；无合格载体时在 Gate 2 直接拒绝，严禁偷用另一手。
- **每目标税前伤害公式**：
  `preMitHit = (D + addTerm) × (1 + k × max(0, I_elem)) × spatialMult`
  其中 `D` 为实例 `damageScalar`，`I_elem` 为对应元素全局增伤小数值（`+200% → 2.0`，负值截断为 `0`），`k` 为继承系数。

| `effectId` | 触发钩子 `hook` | 空间形态与目标上限 | 空间倍率 `spatialMult` | 附加项 `addTerm` | 元素与 `k` | 概率 / 个人ICD / 组ICD / 独立蓝耗 | 允许载体 `allowedBases` | 舞台 VFX 键 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `proc_arc_bolt` | `on_effective_hit` | `arc_chain` 最多 `3` 敌（首跳 `≤6.5m`，跳距 `≤4.5m`） | 第 1/2/3 敌：`1.00 / 0.80 / 0.64` | `0.35 × B` | `light` / `0.85` | `35%` / `12F` (驻场 `≥15F`) / 无组ICD / `3` 蓝 | `['W','S','B','K','C']` | `vfx_lightning_arc` |
| `proc_frost_nova` | `on_crit` | `nova_ring` 命中点半径 `≤4.5m`，最多 `4` 敌 | 全部命中敌：`1.00` | `0.40 × B` | `cold` / `0.85` | `50%` / `18F` / 无组ICD / `4` 蓝 | `['W','S','B','K','C']` | `vfx_frost_nova_ring` |
| `proc_holy_pulse` | `on_block` | `aegis_pulse` 前方扇形 `90°` (`±45°`)、距离 `≤3.8m`，最多 `3` 敌 | 全部命中敌：`1.00` | `0.25 × min(liveArmor, 50000)^0.65` | `magic` / `0.85` | `75%` / `15F` / 无组ICD / `0` 蓝 | `['W','S','B','K','C']` | `vfx_holy_pulse_wave` |
| `rw_thunder_sky_arc` | `on_effective_hit` | `arc_chain` 最多 `4` 敌（首跳 `≤7.0m`，跳距 `≤5.0m`） | 首敌 `1.25`，第 2/3/4 敌 `0.80 / 0.64 / 0.512` | `0.50 × B` | `light` / `0.90` | `45%` / `12F` / 无组ICD / `3` 蓝 | `['W']`（严格禁 `S`） | `vfx_lightning_arc`（+程序分叉） |
| `uniq_c1_shield_frost` | `on_shield_broken`、`on_block` | `nova_ring` 全场半径 `≤8.0m`，最多 `5` 敌 | 全部命中敌：`1.00` | `0.30 × max(0, maxMana)` | `cold` / `0.85` | `100%` / `125F` / `grp_shield_frost` `125F` / `0` 蓝 | `['S','W','B']` | `vfx_frost_nova_ring` |
| `proc_parry_riposte` | `on_parry` | `pierce_beam` 前方扇形 `50°` (`±25°`)、束长 `≤3.6m`，最多 `2` 敌 | 全部命中敌：`1.00` | `0.65 × mainHandOrClawPhysAvg` | `phys` / `0.85` | `60%` / `15F` / `grp_parry_riposte` `15F` / `0` 蓝 | `['W','C']` | `vfx_parry_counter_flash` |
| `proc_dodge_shadow_dart` | `on_dodge` | `arc_chain` 双镖不重复目标（首镖 `≤6.5m`，次镖距首敌 `≤5.0m`，最多 `2` 敌） | 每枚命中镖：`1.00` | `0.45 × mainHandOrClawOrKickAvg` | `poison` / `0.85` | `65%` / `20F` / `grp_dodge_shadow_dart` `20F` / `2` 蓝 | `['W','K','C']` | `vfx_splitting_knives` |
| `proc_kill_soul_feast` | `on_kill` | `ground_sigil` 死者快照坐标半径 `≤3.2m` 邻敌震波，最多 `3` 敌 | 全部命中邻敌：`1.00` | `0.04 × min(deadMaxLife, Ckill)` | `magic` / `0.80` | `50%` / `25F` / `grp_kill_soul_feast` `25F` / `0` 蓝 | `['W','S','B','K','C']` | `vfx_necrotic_curse` |
| `proc_catalysis_spore_bloom` | `on_ailment_catalysis` | `nova_ring` 主目标圆心半径 `≤3.5m`（主目标 + 至多 `2` 邻敌 = 最多 `3` 敌） | 全部命中敌：`1.00` | `0`（纯标量 `D`） | `poison` 或 `phys` 取 `I` 较高者（平局取 `poison`）/ `0.85` | `70%` / `30F` / `grp_catalysis_spore_bloom` `30F` / `3` 蓝 | `['W','S','C']` | `vfx_plague_catalysis`（+双色环） |

> **兼容刻面说明**：既有 6 颗棱光刻面珠 `facet_nova_phys|fire|cold|light|poison|magic`（`gemsAndJewelsV41.ts`）保留原 `D = 110`、`50% / 25F / 0 蓝`、单目标命中与 `k = 0.85` 装备域继承（`scope_A_memory_patch`），不混用上表九类专属伴生状态。

### 3.2 §5.1 强制必填无空项参数细则（单位、上限、零值与过界行为）

以下逐项冻结 §5.1 全部必填参数，**无任何默认猜值或空项**：

| 参数项 | 绑定效果 | 冻结数值 / 范围 | 单位 | 硬上限 / 边界条件 | 零值与空载体行为 | 过界截断规则 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1. `proc_parry_riposte` 来源与 `D` | `proc_parry_riposte` | 来源：`v41_uniq_c4_ragnarok_blade`(`D=130`)、`v41_uniq_c6_bartuc_talon`(`D=115`)、`v41_set_4A_bloodreaver` 3件(`D=90`)、`v46_rw_shadow_chaos`(`D=125`)、`v41_mi_crimson_cleaver`(`D=65`)；法定范围 `[65, 130]` | 税前伤害点 | 硬上限 `D ≤ 200`；概率 `60%`（上限 `100%`）；蓝耗 `0`；允许载体 `['W','C']`；个人与组 ICD `15F` | `D=0` 时仅计 `0.65×物理均值`；无主手武器且非变形 `C` 时无合格载体，Gate 2 拒绝（`0` 伤害） | `D > 200` 截断至 `200`；附加物理均值单次上限 `1,200` |
| 2. 反击流血基数与持续时间 | `proc_parry_riposte` | 对实扣生命 `> 0` 的目标施加 `1` 层物理流血：每层总税前流血量 `bleedTotalRaw = 0.50 × preMitHit`，持续 `100 F`（`4.0s`，按 `5F` 共 `20` 跳） | 税前总伤点 / 逻辑帧 `F` | 单层 `bleedTotalRaw ≤ 2,500`；叠层受目标流血层数上限（默认 `4` 层）约束 | 目标免疫或护盾全额吸收致生命实扣 `= 0` 时，**施加 `0` 层流血** | `bleedTotalRaw > 2,500` 按 `2,500` 封顶；满层时刷新/替换最弱在途流血层 |
| 3. 前排扇形角度与距离 | `proc_holy_pulse` / `proc_parry_riposte` | 圣光脉冲：总张角 `90°` (`±45°`)、距离 `3.8 m`、上限 `3` 敌；招架反击：总张角 `50°` (`±25°`)、束长 `3.6 m`、上限 `2` 敌 | 度 `deg` / 舞台米 `m` / 敌数 | 张角上限 `120°`，距离上限 `4.5 m`；距离边界 `distSq ≤ R^2` 与角边界 `|θ| ≤ α/2` 均包含 | 张角 `0°` 退化为同战道直线；扇形内 `0` 活敌时圣光仍执行自益回血净化，招架反击无目标拒绝 | 超出 `maxTargets` 时按 `(distSq 升序, entityId 字典序)` 截断前 `N` 名 |
| 4. `proc_dodge_shadow_dart` 来源与 `D` | `proc_dodge_shadow_dart` | 来源：`v41_uniq_c6_shadowveil_garb`(`D=85`)、`v41_uniq_c7_windrunner_boots`(`D=55`)、`v46_uni_6C_boots_shadow_dancer`(`D=110`)、`v41_uniq_c8_alpha_pelt`(`D=110`)、`v41_set_6B_phoenix_stride` 3件(`D=105`)、`v41_rw_f4_void_dancer`(`D=115`)；法定范围 `[55, 115]` | 税前伤害点 | 硬上限 `D ≤ 180`；概率 `65%`；独立蓝耗 `2` 点；允许载体 `['W','K','C']`；个人与组 ICD `20F` | 载体优先级：变形期读 `C`，否则有主手读主手 `W`，仅穿战靴无主手读 `K`，全无则 Gate 2 拒绝；`mana - effCost < floor` 在 Gate 9 拒绝 | `D > 180` 截断至 `180`；`tacticalManeuverCd` 减 `25F` 下限截断至 `0F`（已为 `0F` 时保持 `0F`，不预存负数） |
| 5. 链式首跳与跳间链距 | `proc_arc_bolt` / `rw_thunder_sky_arc` / `proc_dodge_shadow_dart` | 电弧：首跳 `6.5 m`、跳距 `4.5 m`（`3` 敌）；雷穹：首跳 `7.0 m`、跳距 `5.0 m`（`4` 敌）；毒镖：首镖 `6.5 m`、次镖距首敌 `5.0 m`（`2` 敌，不重复命中） | 舞台米 `m` / 敌数 | 首跳上限 `8.0 m`，跳距上限 `6.5 m`；单次触发已命中集合 `visitedIds` 严格去重不回跳 | 跳距内无未命中活敌时链提前终止（如场上仅 `1` 敌时毒镖只射 `1` 枚、不重复打同敌第 2 枚） | 同距候选按 `entityId` 稳定升序取唯一目标；首目标仅剩 `1 HP` 实扣截断为 `1`，不改变后续跳的税前基数 |
| 6. 寒冰盾授予、持续与覆盖规则 | `uniq_c1_shield_frost` | 授予护盾 `grant = round(0.12 × maxLife)`，持续 `125 F`（`5.0s`）；命中敌附加 `50 F` 冰缓；双钩子共享 `125 F` 实例与组 ICD，同帧至多触发 `1` 次 | 护盾点 / 逻辑帧 `F` | 单次授予上限 `0.25 × maxLife`；全场新星半径 `8.0 m`、最多 `5` 敌；`maxMana` 附加项上限按 `maxMana ≤ 20,000` 封顶 | `maxMana = 0` 时附加项为 `0`；场上无活敌破盾时仍合法授予英雄自身 `12%` 寒冰盾 | **同源刷新不叠盾**：旧寒冰盾未到期时 `shield = max(remShield, grant)` 并重置剩余时长为 `125F`；到期清零未消耗余额，统计仅记真实吸收量 |
| 7. `proc_kill_soul_feast` 来源、`D`、半径与三档 `Ckill` | `proc_kill_soul_feast` | 来源：`v41_uniq_c2_shroud_of_ash`(`D=120`)、`v46_uni_6C_claw_jade_shadow`(`D=140`)、`v41_rw_a4_blood_echo`(`D=95`)、`v46_mi_2C_oblivion_fetish`(`D=85`)；范围 `[85, 140]`；震波半径 `3.2 m`，邻敌上限 `3` 名；**分级 `Ckill`：普通 `4,000` / 精英 `10,000` / 首领 `20,000`** | 税前伤害点 / 米 `m` / 生命点 `HP` | `D ≤ 220`；半径上限 `4.5 m`；概率 `50%`；蓝耗 `0`；允许载体 `['W','S','B','K','C']`；个人与组 ICD `25F` | `deadMaxLife ≤ 0` 时附加项为 `0`；波次末击周围 `0` 活敌时震波命中 `0` 敌，但仍执行 `1` 次自益（回 `4% maxLife` + `6% usableMaxMana`），绝不跨波转移 | `deadMaxLife > Ckill_tier` 时严格按对应阶 `Ckill` 截断（普通附加项封顶 `160`、精英 `400`、首领 `800`）；治疗与回蓝按缺失上限截断 |
| 8. `proc_catalysis_spore_bloom` 来源、`D`、半径与异常延长 | `proc_catalysis_spore_bloom` | 来源：`v41_uniq_c2_plague_fang`(`D=135`)、`v41_uniq_c4_crimson_gauntlets`(`D=95`)、`v46_uni_6C_claw_crimson_artery`(`D=160`)、`v41_set_2B_venom_ossuary` 3件(`D=150`)、`v46_rw_plague_ward`(`D=175`)；范围 `[95, 175]`；孢爆半径 `3.5 m`（主目标+双邻最多 `3` 敌）；在途合格主异常延长 `+15 F` | 税前伤害点 / 米 `m` / 逻辑帧 `F` | `D ≤ 260`；半径上限 `4.5 m`；概率 `70%`；独立蓝耗 `3` 点；允许载体 `['W','S','C']`；个人与组 ICD `30F` | 附加项恒为 `0`；`I_poison == I_phys`（含均为 `0`）固定取 `poison`；空放/双邻溅射/仅付血不产生候选；已被催化耗尽（剩余帧 `≤0`）的异常层**严禁复活** | 每个在途剧毒/流血实例终生仅可标记 `sporeExtendedOnce = true` 延长 `1` 次 `+15F`，且延长后剩余帧不超过该实例初始总帧数的 `150%` |

### 3.3 来源白名单、驻场双门禁与帧内预算序（§5.2）

- **驻场允许种类白名单（5 类）**：`blessed_hammer`（5A 祝锤）、`sentry_construct`（6A 哨卫）、`cyclone_field`（8A 飓风）、`volcano_fissure`（8A 火山）、`gravity_singularity`（3B 引力奇点）。轨道星体、常驻光环、自燃脉冲、主动爆破等未登记种类一律关闭装备候选。
- **驻场折算与最小 ICD**：装备候选在驻场脉冲下固定 `effectiveness = 0.35`、`segmentWeight = 1`（如 `proc_arc_bolt` `0.35 × 0.35 = 12.25%`），成功后写入 `personalIcdEnd = frame + max(personalIcdFrames, 15)`，与该实例直击触发共享同一冷却截止帧；传承触发保持原概率与原 ICD 不打折。
- **10 门禁与预算不变式**：按 `(eventSeq, sourceSlotOrder, triggerId)` 稳定评估；装备 `maxDepth = 1`；每 `(ownerId, rootId)` 至多 `4` 次成功执行，每 `ownerId` 在左开右闭滚窗 `(F - 25, F]` 至多 `12` 次成功执行（多目标单次触发计 `1` 次）。Gate 1～9 任一拒绝均在掷 `triggerAndProc` 概率骰之前返回，**不扣法力、不写 ICD、不推进 RNG**。

### 3.4 §5.1 独立算例集（EX-01～EX-12，相对误差验收线 `≤ 1e-6`）

1. **EX-01 电弧基准与残血截断（`proc_arc_bolt`）**：`D = 100, B = 200, I_light = 2.0 (k = 0.85)`，目标 `0%` 抗性无减伤。基础税前 `(100 + 0.35 × 200) × (1 + 0.85 × 2.0) = 170 × 2.70 = 459`。三跳税前依次为 `459`、`459 × 0.80 = 367.2`、`459 × 0.64 = 293.76`（合计 `1,119.96`）。若首目标仅剩 `1 HP`，首目标生命实扣与贡献记为 `1`（且因实扣 `>0` 仍可按 `15%` 独立检定感电，若死亡则跳过异常挂载），第 2、3 跳税前基数仍为 `367.2` 与 `293.76`。
2. **EX-02 寒霜新星（`proc_frost_nova`）**：`D = 120, B = 150, I_cold = 1.0 (k = 0.85)`，`4.5m` 内 `5` 敌（按 `(distSq, entityId)` 取前 `4` 敌）。每敌税前 `(120 + 60) × (1 + 0.85) = 180 × 1.85 = 333`；对实扣 `>0` 目标各加 `+45` 冰缓进度（原进度 `60` 者达 `105 ≥ 100` 触发既有跨阈值冰封逻辑）。
3. **EX-03 圣光脉冲护甲幂次与净化排序（`proc_holy_pulse`）**：`D = 110, liveArmor = 4,096, I_magic = 0.50 (k = 0.85), heroMaxLife = 2,000 (curLife = 1,980)`。`4096^0.65 = (2^12)^0.65 = 2^7.8 = 222.860944`，每敌税前 `(110 + 0.25 × 222.860944) × (1 + 0.425) = 165.715236 × 1.425 = 236.144211`。英雄理论回血 `50`、受缺口截断有效治疗为 `20`；若身上同时挂有流血 A（剩余总伤 `180`, `id='a2'`）与中毒 B（剩余总伤 `180`, `id='a1'`），按 `(剩余有效总伤升序, instanceId 升序)` 净除 `a1`。
4. **EX-04 雷裂长空四跳与减抗非追溯（`rw_thunder_sky_arc`）**：`D = 115, B = 240, I_light = 1.50 (k = 0.90)`，4 名目标初始雷抗均为 `20%`，英雄雷穿 `0%`。未乘空间倍率基数 `base = (115 + 120) × (1 + 0.90 × 1.50) = 235 × 2.35 = 552.25`。第 1～4 敌税前分别为 `552.25 × 1.25 = 690.3125`、`552.25 × 0.80 = 441.80`、`552.25 × 0.64 = 353.44`、`552.25 × 0.512 = 282.752`。本击均按目标当前 `20%` 雷抗结算（实扣依次 `552.25 / 353.44 / 282.752 / 226.2016`），结算后才挂载 `75F` 雷抗 `-12` 点（变为 `8%`），**绝不追溯放大本击伤害**。
5. **EX-05 霜烬寒冰盾双钩子去重与覆盖（`uniq_c1_shield_frost`）**：`D = 120, maxMana = 600, maxLife = 2,500, I_cold = 2.0 (k = 0.85)`。每敌税前 `(120 + 180) × 2.70 = 810`（至多 `5` 敌）。授予寒冰盾 `round(0.12 × 2500) = 300`（持续 `125F`）。若同帧先后发生 `on_shield_broken` 与 `on_block`，首事件执行并置 `personalIcdEnd = F + 125`，次事件在 Gate 5 记 `lossByCooldown = 1` 拒绝；若 `F + 130` 再次触发且假定外部残留同源盾 `120`，新盾取 `max(120, 300) = 300` 而非 `420`。
6. **EX-06 招架反击斩与流血零实扣门禁（`proc_parry_riposte`）**：`D = 130, mainHandPhysAvg = 200, I_phys = 1.0 (k = 0.85)`。前排 `50° / 3.6m` 内 2 敌，每敌税前 `preMitHit = (130 + 0.65 × 200) × (1 + 0.85) = 260 × 1.85 = 481`。敌 A（`0` 护甲 `0%` 物抗）实扣 `481 > 0`，挂载 `1` 层总税前 `0.50 × 481 = 240.5`、`100F`（每 5F 税前 `12.025`）的流血；敌 B 处于无敌/物免未破致实扣 `= 0`，**不挂载流血**。
7. **EX-07 闪避双镖单敌禁重命与机动冷却归零（`proc_dodge_shadow_dart`）**：`D = 110`，8B 狼形态兽爪 `C` 均值 `180`（忽略背负武器局部伤），`I_poison = 1.20 (k = 0.85)`，当前 `tacticalManeuverCd = 15F`。单枚税前 `(110 + 0.45 × 180) × (1 + 0.85 × 1.20) = 191 × 2.02 = 385.82`。若场上仅 1 名首领，只发射 **1 枚**（总税前 `385.82`，不射第 2 枚）；`tacticalManeuverCd` 更新为 `max(0, 15 - 25) = 0F`（不存 `-10F`）。
8. **EX-08 击杀盛宴三档 `Ckill` 过界与末击自益（`proc_kill_soul_feast`）**：`D = 120, I_magic = 1.0 (k = 0.80)`，英雄 `maxLife = 2,000, maxMana = 500, reservedMana = 150`（`usableMaxMana = 350`）。
   - 击杀普通怪（`deadMaxLife = 9,000 > Ckill_normal 4,000`）：附加项按 `0.04 × 4,000 = 160` 截断，邻敌税前 `(120 + 160) × 1.80 = 504`；
   - 击杀精英怪（`deadMaxLife = 15,000 > Ckill_elite 10,000`）：附加项 `400`，邻敌税前 `(120 + 400) × 1.80 = 936`；
   - 击杀首领（`deadMaxLife = 80,000 > Ckill_boss 20,000`）：附加项 `800`，邻敌税前 `(120 + 800) × 1.80 = 1,656`。
   - 若该首领为本波最后 1 敌（周围 `0` 活敌）：震波伤害 `0`，英雄仍恢复一次 `0.04 × 2000 = 80 HP` 与 `0.06 × 350 = 21 Mana`，下一波刷怪不补炸。
9. **EX-09 催化孢爆元素平局取毒与单次延长（`proc_catalysis_spore_bloom`）**：`D = 150`。
   - 情况 A（平局）：`I_poison = 1.0, I_phys = 1.0` → 平局固定选 **`poison`**，税前 `150 × (1 + 0.85 × 1.0) = 277.5`；
   - 情况 B（物理更高）：`I_poison = 0.4, I_phys = 1.6` → 选 **`phys`**，税前 `150 × (1 + 0.85 × 1.6) = 150 × 2.36 = 354`。
   - 目标身上层 1 已在本次催化中耗尽（`remF = 0`）不复活；层 2 在途剩余 `40F`（初始 `100F`, `sporeExtendedOnce = false`）延长至 `min(150, 40 + 15) = 55F` 并置 `sporeExtendedOnce = true`；30F 后再次孢爆命中同一层 2 时不再二次延长。
10. **EX-10 免疫未破 vs 破免契石 + 本源穿透**：目标初始雷抗 `105%`（免疫），电弧税前 `459`，英雄自带雷穿 `15%`。
    - 无《雷殛破免契石》：免疫未破，穿透不生效，实扣 `0`，感电不检定；
    - 佩戴《雷殛破免契石》（按内核 `effectiveMonsterResistanceV4` 破免至 `95%` 后对原免疫目标按 `0.2` 效率结算穿透 `95% - 0.2 × 15% = 92%`）：有效雷抗 `92%`，实扣 `459 × (1 - 0.92) = 36.72`。
11. **EX-11 负抗下限与同距稳定去重**：目标初始冰抗 `-85%`、冰穿 `25%`，按内核抗性下限 `-100%` 封顶，霜环税前 `333` 实扣 `333 × 2.00 = 666`。当两名候选邻敌距锚点平方均为 `4.00 m^2`、实体 ID 为 `'enemy_12'` 与 `'enemy_07'` 且仅剩 1 个名额时，稳定命中 `'enemy_07'`。
12. **EX-12 预算与底线拒绝零消耗**：英雄 `mana = 10, manaTacticalFloor = 8`，`proc_catalysis_spore_bloom` 独立蓝耗 `3`（减耗 `0%`）。支付后法力 `7 < 8` 违反战术底线，在 Gate 9 记 `lossByInsufficientCost + 1`，法力保持 `10`、`personalIcdEnd` 不变、`triggerAndProc` RNG 游标步进 `0`。

---

## 4. `moveSpeedPct` 三入口软上限公式、零装备基准与断点校准（§5.3 / W05 / T04 / T19）

### 4.1 统一软上限变换与防双算不变式

1. **输入隔离与软上限**：仅取已编译装备载荷汇总的百分数 `m = max(0, compiledLoadout.moveSpeedPct)`（如 `+40%` 传入 `m = 40`，禁止与小数倍率混用），计算有效装备高跑：
   `e = min(45, m / (1 + m / 80))`
   其中 `m = 40 → e = 26.6667 (26.67)`；精确达软上限 `e = 45` 的输入阈值为 `m = 720 / 7 ≈ 102.857%`。
2. **宿主 `faster_run_walk` 防重复累加**：`v41BridgeCombatProjectionV4.ts` 已执行 `st.faster_run_walk = round(frw_non_equip + snap.moveSpeedPct)` 并单列 `st.v41_move_speed_pct = round(snap.moveSpeedPct)`。三个入口一律读取独立 `m`（以及剥离装备项后的非装备固有加成 `frw_non_equip = max(0, st.faster_run_walk - st.v41_move_speed_pct)`），**严禁把已含装备项的 `st.faster_run_walk` 再与 `e` 叠加**。
3. **零装备与纯职业样本核对**：
   - 纯裸装/白板单手盾（`1A / 2B / 3A / 5B / 7A 猎弓 / 8B 空手`）：`m = 0, st.v41_move_speed_pct = 0, frw_non_equip = 0 → baseCampF = 8F, maneuverCdF = 150F (6.00s), dodgeReadyDeltaF(dodgeRec=0) = 10F (0.40s)`；
   - 双持白板单手剑血誓战士（`4A` 触发 `statsAndPierce.ts` `isZealotDualWep` 固有 `+15`）：`m = 0, frw_non_equip = 15 → baseCampF = max(4, 8 - floor(15/20)) = 8F`（若叠加神殿/球体非装备 `+20` 使 `frw_non_equip = 35 → baseCampF = 7F`，装备 `e` 在该 `baseCampF` 之上继续单调生效）；
   - `calcTransitInfo`（`statsAndPierce.ts` 面板飞图步法徽记展示，`8B +20 / 6A·近战·7·5·2·8 +15`）保持现有非战斗面板说明语义，不侵入在线波次推进帧或离线实测波速。

### 4.2 三入口公式、断点校准总表与旧营地阶梯退档核查

- **入口 1（营地自动拔营 `liveDefenseTacticalHelpersV46.ts`）**：`baseCampF = max(4, 8 - floor(frw_non_equip / 20))`（常规 `frw_non_equip < 20` 时 `baseCampF = 8F`），`campF = ceil(baseCampF × max(0.70, 1 / (1 + e / 100)))`。仅作用于营地 `d0_camp` 自动出征，保留手动停驻 `_manualCampHold`，**不给波与波之间增加任何新等待**。
- **入口 2（主动战术机动 `shellLiveActionsV4.ts`）**：`maneuverCdF = ceil(150 × max(0.75, 1 / (1 + 0.75 × e / 100)))`（在 `e ≥ 44.444%` 即 `m ≥ 98.765%` 时触及 `0.75` 下限倍率，最低 `113F = 4.52s`）。施放时刻快照冷却，保留 `50F` 闪避率 `+35%` 与瞬回 `6% maxHp`；键盘与触屏按钮同源，战斗日志按 `(maneuverCdF / 25)` 秒动态输出（禁止写死 `6s`）。
- **入口 3（闪避恢复 `frameAilmentAndDefenseV43.ts::resolveGearDefenseEventV41`）**：`dodgeReadyDeltaF = max(1, ceil(10 / (1 + (dodgeRecoveryPct + 0.5 × e) / 100)))`。仅当角色具备有效闪避率且真实发生 `on_dodge` 时写入一次 `dodgeReadyFrame = frame + dodgeReadyDeltaF`，不重置格挡/招架，且随后正常进入 `on_dodge` 触发队列。

| 装备 `m (%)` | 软上限 `e (%)` | 营地 `campF` (`base=8F`) | 旧营地阶梯 `8-⌊m/20⌋` | 主动机动 `maneuverCdF`（秒） | 闪避恢复 `dodgeRec=0%` | 闪避恢复 `dodgeRec=20%` | 闪避恢复 `dodgeRec=24%` |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `0` | `0.00` | `8F` (`0.32s`) | `8F` (`0F`) | `150F` (`6.00s`) | `10F` (`0.40s`) | `9F` (`0.36s`) | `9F` (`0.36s`) |
| `10` | `8.89` | `8F` (`0.32s`) | `8F` (`0F`) | `141F` (`5.64s`) | `10F` (`0.40s`) | `9F` (`0.36s`) | `8F` (`0.32s`) |
| `18`（营地首断点） | `14.69` | **`7F`** (`0.28s`) | `8F` (**提前 `-1F`**) | `136F` (`5.44s`) | `10F` (`0.40s`) | `8F` (`0.32s`) | `8F` (`0.32s`) |
| `20` | `16.00` | `7F` (`0.28s`) | `7F` (`0F`) | `134F` (`5.36s`) | `10F` (`0.40s`) | `8F` (`0.32s`) | `8F` (`0.32s`) |
| `30` | `21.82` | `7F` (`0.28s`) | `7F` (`0F`) | `129F` (`5.16s`) | `10F` (`0.40s`) | `8F` (`0.32s`) | `8F` (`0.32s`) |
| `31`（裸闪避首断点） | `22.34` | `7F` (`0.28s`) | `7F` (`0F`) | `129F` (`5.16s`) | **`9F`** (`0.36s`) | `8F` (`0.32s`) | `8F` (`0.32s`) |
| `40` | `26.67` | `7F` (`0.28s`) | `6F` (`+1F` 退档) | `125F` (`5.00s`) | `9F` (`0.36s`) | `8F` (`0.32s`) | `8F` (`0.32s`) |
| `58`（营地 6F 断点） | `33.62` | **`6F`** (`0.24s`) | `6F` (`0F`) | `120F` (`4.80s`) | `9F` (`0.36s`) | `8F` (`0.32s`) | `8F` (`0.32s`) |
| `60` | `34.29` | `6F` (`0.24s`) | `5F` (`+1F` 退档) | `120F` (`4.80s`) | `9F` (`0.36s`) | `8F` (`0.32s`) | `8F` (`0.32s`) |
| `80` | `40.00` | `6F` (`0.24s`) | `4F` (`+2F` 封顶差) | `116F` (`4.64s`) | `9F` (`0.36s`) | `8F` (`0.32s`) | `7F` (`0.28s`) |
| `99`（机动封顶断点） | `44.47` | `6F` (`0.24s`) | `4F` (`+2F` 封顶差) | **`113F`** (`4.52s`) | `9F` (`0.36s`) | `8F` (`0.32s`) | `7F` (`0.28s`) |
| `103`（`e=45` 封顶） | `45.00` | `6F` (`0.24s`) | `4F` (`+2F` 封顶差) | `113F` (`4.52s`) | `9F` (`0.36s`) | `8F` (`0.32s`) | **`7F`** (`0.28s`) |
| `150`（极高过界输入） | `45.00` | `6F` (`0.24s`) | `4F` (`+2F` 封顶差) | `113F` (`4.52s`) | `9F` (`0.36s`) | `8F` (`0.32s`) | `7F` (`0.28s`) |

- **旧营地阶梯差异与经济无副作用核查**：相较旧线性阶梯 `max(4, 8 - floor(m/20))`，V4.8 软上限在 `m ∈ [18, 19]` 提前 `1F` 进入 `7F`，在 `m ∈ [40, 57]` 为 `7F`（较旧 `6F` 多 `1F = 0.04s`），在 `m ≥ 60` 下限收敛于 `6F`（较旧 `5F/4F` 多 `1～2F = 0.04～0.08s`）。该项仅在从营地首次拔营时触发一次，连刷航点波次期间 `0` 触发；同时换取主动机动（最高缩短 `37F = 1.48s`）与闪避恢复（缩短 `1～2F`）在全区间单调受益。离线挂机直接采用在线已提交的最近 5 波实测帧数 `effectiveSamples`，**禁止将 `moveSpeedPct` 二次折算进离线波速或模拟手动机动**。

---

## 5. 单向只读事件投影、视觉动作节拍器与六类飘字聚合契约（§6.1～§6.3 / W02 / W09 / T06～T08 / T17 / T20）

### 5.1 只读命中与动作事件投影契约（§6.1）

不新增任何存档持久化结构；在 `IndependentEffectsV4` 上以可选只读数组承载单向结算事实，彻底废除从 `recentDmgWindow` 总伤差分、闪白目标、技能名或立绘反推伤害：

1. **唯一事件身份键**：`eventKey = "${battleId}:${waveSeq}:${frame}:${seqToken}:${subHitIdx}"`。其中内核已有 `eventSeq` 时 `seqToken = "k" + eventSeq`；无内核事件序的路径使用每次 `stepFrame` 内单调递增的投影局部序号 `"p" + localProjSeq`，**严禁递增或污染 `world.nextEventSeq`**。`rootId` 仅用于关联同一次技能根与贡献统计，绝不合并两次真实命中。
2. **四维最小必填语义（`ProjectedCombatRecordV48`）**：
   - *身份*：`battleId`、`waveSeq`、`frame`、`seqToken`、`subHitIdx`、`rootId`；
   - *归属*：`ownerRole`（`'hero' | 'mercenary' | 'summon' | 'shadow_clone' | 'persistent_field'`）、`sourceUnitId`、`sourceCategory`（`'hero_direct' | 'inheritance_proc' | 'native_counter' | 'gear_proc' | 'ally_subentity' | 'dot_natural' | 'burst_cashout' | 'hero_vital'`）、`targetId`、可选 `triggerId / effectId / skillSlot`；
   - *结果*：`outcomeKind`（`'damage' | 'effective_heal' | 'life_pay' | 'shield_absorb'`）、`subtype`（如 `'direct' | 'inheritance' | 'native_riposte' | 'poison' | 'bleed' | 'burn' | 'frostbite' | 'catalysis' | 'bleed_rend' | 'hex_collapse' | 'sacrificial_blast' | 'heal' | 'life_pay'`）、`element`、`isCrit`、`rawMitigatedAmount`（非负浮点数，伤害按命中前目标剩余生命截断，治疗按英雄缺失生命截断，付血按真实扣血记账，护盾按真实吸收记账）、`lastKnownPos: { x, lane }`（目标死亡清理前快照）；
   - *动作事实*：`actionInstanceId`、`lifecycle`（`'start' | 'impact' | 'end' | 'cancel'`）、`baseKind`、`lane`、`targetId`、`totalActionFrames`、`isMelee`、`isAccent`（`U / T / 2B 催化 / 4B 裂斩 / 2C 崩解 / 大型装备新星`）。空放、硬控打断、Gate 9 拒付、纯位移只发动作生命周期，**严禁伪造 `damage` 记录**。
3. **单事实对账律**：催化、裂斩、崩解、有损爆破直接在对应真实扣血明细上标记 `sourceCategory = 'burst_cashout'` 与对应 `subtype`，不再额外派生重复 `secondary` 记录；自然 DoT 每 `5F` 步进只写一笔明细；关闭舞台表现或切哥特文字模式时 `effects = undefined` 或零消费，内核四流 RNG、生命/法力流水与掉落检定逐帧 `100%` 恒等（`T08`）。

### 5.2 `VisualActionCadenceGovernorV48` 纯状态机契约（§6.2 / `src/render-stage/v48VisualCadenceGovernor.ts` `≤450` 行 / T06）

- **零 DOM 纯函数输入**：单调墙钟增量 `dtMs ≥ 0`（后台恢复首帧传 `dtMs = 0` 并丢弃陈旧包络）、当前倍速 `speed ∈ {1, 2, 5}`（或任意正倍速，`actionWallMs = totalActionFrames × 40 / speed`）及只读动作/目标事实。按 `unitId` 独立维护状态（英雄与近战佣兵同构阻尼，佣兵独立 `smoothX / smoothLane`）。
- **状态转换与迟滞边界**：
  1. `Idle → Engaging`：近战路线（`4A / 4B / 4C / 5B / 6B / 6C / 8B` 或近战佣兵）首次发起近战且存在存活目标，在 `160ms` 内平滑逼近 `clamp(leadEnemyX - 0.74, stageMinX, stageMaxX)`；同战道续击保持驻留，跨战道平滑重定向，短暂换目标不退回阵型。
  2. `Discrete` vs `Flurry` 迟滞窗口：
     - 首次进入出手或当前非 `Flurry`：`actionWallMs ≥ 210ms` 进入 `Discrete`（蓄势 `35%`、释放 `45%`、收势 `20%`，躯干微动 `≤ 3px`）；`actionWallMs < 210ms`（如 `209ms`，或 `6F@5x = 48ms`、`9F@2x = 180ms`）进入 `Flurry`；
     - 已处于 `Flurry`：仅当新动作 `actionWallMs ≥ 240ms` 时才切回 `Discrete`；`210ms ≤ actionWallMs < 240ms`（如 `239ms`）保持 `Flurry` 防边界抖动；
     - `Flurry` 节拍限流：首拍立即响应真实动作，后续普通视觉拍间隔 `≥ 190ms`（普通视觉拍率恒 `≤ 5.5 拍/s`），无真实动作到达的空窗期绝不凭空发空拍；重点重音技能（`isAccent = true`）在真实事件到达当刻立即插入重音标记，不吞重音、不重置普通拍计时。
  3. `Recovering → Idle`：当前动作已结束，且等待至「预期下一动作到达时点 + `40ms` 宽限」（即自当前动作开始累计 `actionWallMs + 40ms`，或动作结束后 `expectedGapMs + 40ms`）仍无新同向近战动作时，才进入 `160ms` `Recovering` 平滑回阵型（清波无活敌、切远程技能或主动取消则立即 `Recovering`）。由此保证 `2x` 下 `9F` 连击（周期 `180ms > 140ms`，宽限截止 `180 + 40 = 220ms`）全程驻留，回退阵型次数恒为 **`0`**。单次大长帧 `dtMs`（如 `250ms`）至多推进 **1** 拍，严禁一帧连播多拍。

### 5.3 `UnifiedCombatPopAggregatorV48` 六类聚合与过载守恒契约（§6.3 / `src/render-stage/v48UnifiedPopAggregator.ts` / T07 / T20）

- **分桶键与倍速左闭右开窗**：桶键 `(battleId, waveSeq, targetId, category, subtype)`；普通桶在首笔事件到达 `startMs` 时开启 `[startMs, startMs + windowMs)`，其中 `1x → 200ms`、`2x → 240ms`、`5x → 300ms`。`nowMs ≥ deadlineMs` 时**先结算旧桶**，再将同刻新事件写入新桶。`burst_cashout` 首笔到达立即出屏，并在 `[startMs, startMs + 120ms)` 内对同目标同子类可见条目做浮点原位累加更新。
- **六大类别与优先级（1 最高 → 6 最低）**：
  1. 优先级 `1`：`burst_cashout`（`catalysis / bleed_rend / hex_collapse / sacrificial_blast`）与 `hero_vital` 中的 `life_pay`（`付血 -X`）；
  2. 优先级 `2`：含真实暴击（`critCount > 0`）的 `hero_direct`（`✦ -X ×N`，含 `direct / inheritance / native_riposte` 子类分桶）；
  3. 优先级 `3`：非暴击 `hero_direct` 与 `hero_vital` 中的 `heal`（`+X`，治疗与付血严禁互抵）；
  4. 优先级 `4`：`gear_proc`（严格按 `effectId` 分桶，同名多实例合字，不同 `effectId` 如电弧与霜环绝不互相冒名，带纯文本标签兜底）；
  5. 优先级 `5`：`ally_subentity`（召唤、分身、驻场、佣兵视觉合并显示 `友军 -X ×N`，内部 `sourceBreakdown` 保留分源浮点账）；
  6. 优先级 `6`：`dot_natural`（按 `poison / bleed / burn / frostbite` 四子类独立分桶，带符号与文字前缀）。
- **容量、保护时长与四步过载降级**：
  - 每目标 `3` 个垂直错位槽 `0 / -16 / -32 px`；全局可见上限：桌面（`viewportWidth ≥ 768`）`≤ 12` 条，窄屏（`viewportWidth < 768`）`≤ 8` 条（全局折叠摘要条目亦占 1 个全局名额）；每目标每注册子类至多 `1` 个待显桶（未知子类归入 `'generic'`）。
  - 保护项（优先级 `1～4`）：最短驻留 `560ms`，不可被容量过载驱逐；可驱逐项（优先级 `5` 普通友军与优先级 `6` 自然 DoT）：标准寿命 `560ms`，过载且已驻留 `≥ 320ms` 时允许被更高或同级新项替换。
  - 过载顺序：① 原位浮点更新同目标同类同子类在屏条目 → ② 分配空闲目标槽与全局槽 → ③ 驱逐已满 `320ms` 的最低优先（同级最老）可驱逐条目并把其已展示值保留在已展示账本 → ④ 折叠进在屏全局摘要槽（若存在或可建）；若全为未满保护期的保护项且全局已满，则将本次桶直接记入 `visuallyOmittedRaw`（附关键事件非数字强调信号），**绝不排无限等待队列**。
- **浮点守恒不变式**：对任意时刻与排空后，均满足未取整精确守恒（浮点绝对误差 `≤ 1e-6`）：
  `displayedRawTotal (含折叠摘要与被驱逐已显项) + pendingBucketsRawTotal + visuallyOmittedRawTotal == ingestedRawTotal`
  单条可见文本仅在渲染格式化时做一次 `Math.round(rawAmount)`，单条取整误差 `< 1`（`≤ 0.5`）。死亡先接收尾击再按 `lastKnownPos` 冲刷；切波先结清旧波再清引用；关画面或换角将未显桶转入 `visuallyOmittedRaw` 后清空。

---

## 6. 分设备档有限 VFX 上限、闪白/音效占空比与低动效预算表（§6.4 / T09 / T18）

锚定 `docs/v4.8/M01_STAGE_PERF_BASELINE.json` 同机 `1280×800@5x` 实测基线（3×60s 中位 `P50 = 9.4ms / P95 = 19.1ms / P99 = 23.1ms`，`>50ms` 长帧 `0`，并发 VFX 峰值 `18～19`，音频退场 `2`），冻结以下四档强约束预算（**无空项**）：

| 预算指标 | 桌面标准档（`width ≥ 768px`） | 移动/窄屏标准档（`width < 768px`） | 低动效档（`#btnToggleLowFx` 开启） | 哥特文字档（`gothic_text`） |
| :--- | :--- | :--- | :--- | :--- |
| 并发活动 VFX 对象硬上限（粒子+刀弧+冲击波+新星，不含常驻领域实体） | `≤ 36`（装备触发特效 `≤ 8`） | `≤ 22`（装备触发特效 `≤ 5`） | **装饰对象 `= 0`**；功能主标识桌面 `≤ 10` / 窄屏 `≤ 6` | **`0`**（纯文本与语义进度条） |
| 同目标同类强调环并发上限 | `≤ 1` | `≤ 1` | `≤ 1`（极简静态单环，无扩散粒子） | `0`（文字标记替代） |
| 并发可见数值飘字上限（含折叠摘要） | `≤ 12`（每目标 `≤ 3` 槽） | `≤ 8`（每目标 `≤ 3` 槽） | 桌面 `≤ 12` / 窄屏 `≤ 8` | 战报流有界环形缓冲 `≤ 40` 行 |
| 全局待显聚合桶硬上限 | `≤ 48`（每目标每子类 `≤ 1`） | `≤ 32`（每目标每子类 `≤ 1`） | 同对应视口档（`≤ 48` / `≤ 32`） | `0` |
| 单位受击闪白（高亮 / 冷却 / 周期占空比） | 高亮 `55ms` + 原色冷却 `≥ 110ms`（占空比 `≤ 1/3`，冷却期新命中不续白） | 同左（`55ms` / `≥ 110ms` / `≤ 1/3`） | **`0 ms`（完全关闭受击闪白与残影）** | `0 ms` |
| 同源音效最短间隔与并发 WebAudio 节点 | 同源间隔 `≥ 95ms`（5x 不缩短、不补播）；活跃节点 `≤ 24`，离场回落 `≤ 2` | 同源间隔 `≥ 95ms`；活跃节点 `≤ 16`，离场回落 `≤ 2` | 同源间隔 `≥ 95ms`；活跃节点 `≤ 12`，离场回落 `≤ 2` | 同源间隔 `≥ 95ms`；活跃节点 `≤ 8` |
| 危险预警（`fire_enchanted` 25F 熔火余烬、破免、控件层级） | 严格对齐内核 `25F`（1x `1.0s` / 5x `200ms`），层级高于一切 VFX 与飘字，零遮挡按钮 | 同左 + 横向溢出 `0 px` | **100% 完整保留危险圈与倒计时**（严禁随低动效裁撤） | 等价输出目标名、危险类型与剩余逻辑帧 |
| 同机渲染帧耗准出红线（较 M01 基线恶化上限 `≤ +10%`） | 3×60s 中位 `paintP95 ≤ 21.01 ms`、`paintP99 ≤ 25.41 ms` | `360×800 / 390×844` 无主线程阻塞、无页面异常 | `paintP95` 不高于同视口标准档，装饰创建数恒 `= 0` | 贴图解码请求 `= 0` |

- **离场排空与替代证据规则**：切波、退出战斗、切换角色或连续进出战斗 20 次后，活动 VFX、待显飘字桶、周期 Timer 必须归 `0`，缺图 URL 标记单次失败后不再重发请求。当标准运行环境未开启 `--enable-precise-memory-info`（无 `performance.memory`）时，以「舞台全部活动数组长度峰值与退场归零值 + 活跃 AudioNode 起止计数 + 10 分钟耐久第 10 分钟较第 1 分钟 `paintP95` 漂移 `≤ +10%`」作为强制替代证据；桌面 Chromium 窄屏视口不冒充物理手机真机，M07 发布报告单列真机与安装包未验证边界。

---

## 7. 代表性装备逐 ID 改造清单（24 项：14 暗金 + 4 三件套 + 4 符语 + 2 章节特绿，§5.4 / W06 / T13 / T20）

- **普查基数与圣杯不变式**：全目录维持 `103` 件暗金、`21` 套三件套（`63` 部件）、`21` 件章节特绿（圣杯总计仍为 `103 + 63 + 21 = 187` 件，符语 `42` 条不计入圣杯分母）。
- **本清单冻结 24 项代表性目录 ID**（每件暗金、每套三件套、每条符语、每件特绿按稳定 ID 计 1 次）。M04 严格按本表逐 ID 对账实施，未入表目录项零隐式改版；战斗详情接入 `750F`（30s）有界增量贡献统计，按警戒带（普通毕业构筑触发占比 `5%～20%`、专门触发构筑 `20%～40%`、通用单件 `>15%` 专项复核）审计。

| # | 稳定目录 ID（名称 / 类别 / 槽位） | 旧载荷摘要（V4.7 基线） | V4.8 新载荷与触发参数 | 掉落来源 | 授权与载体限制 | 旧档适用范围 | 受益路线 | 反例与失效条件 | 舞台 VFX 键 | 图鉴与圣杯入口 |
| -: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `v41_uniq_c1_frostfire_mantle`<br>《霜烬交织秘铠》· 暗金胸甲 | 火冰最大抗 `+3%`；`uniq_c1_shield_frost` 单钩子 `on_shield_broken` (`100%/50F/0蓝, D=120, ['S','W']`) | 保留原抗性上限；升级为双钩子 `['on_shield_broken','on_block']` 共享 `125F` ICD，`D=120` + `0.30×maxMana`（冰 `k=0.85`，5 敌），冰缓 `50F` + 授予 `12% maxLife` 寒冰盾 `125F`（刷新取 `max` 不叠盾） | 噩梦第4章灰烬议会与世界掉落 | 显式扩充 `allowedBases: ['S','W','B']`；英雄自穿生效 | `scope_A_memory_patch`（保留旧实例原 `D`） | `1B`、`5B` 法盾/持盾混合流 | 同帧破盾+格挡第 2 事件被 `125F` 共享 ICD 拦截；无盾不触发 `on_block` | `vfx_frost_nova_ring` | 圣杯 `187` · 元素法师暗金 · 圣典装备特效检索 |
| 2 | `v41_uniq_c1_surge_gloves`<br>《感电脉搏护手》· 暗金护手 | 全局闪电增伤 `+16%`、异常幅度 `+15%`、固定词缀含物转电与 FCR | 保留原属性；目录机制新增 `proc_arc_bolt`（`on_effective_hit, 35%/12F/3蓝, D=90, light k=0.85, +0.35B`） | 普通第4章秘法工坊首领与世界掉落 | `allowedBases: ['S','W']`；非授权佣兵槽不注册 | `scope_B_catalog_upgrade`（实例若已带电弧词缀按槽载荷序独立或去重） | `1A` 雷法开荒与电弧专精 | `mana - 3 < manaTacticalFloor` 时 Gate 9 拒付；电免未破实扣 `0` 不挂感电 | `vfx_lightning_arc` | 圣杯 `187` · 元素法师暗金 |
| 3 | `v41_uniq_c2_plague_fang`<br>《腐疫凋零骨匕》· 暗金短匕 | 2B 毒系短匕词缀与毒穿/毒伤机制载荷，无催化专属触发 | 保留原属性；新增 `proc_catalysis_spore_bloom`（`on_ailment_catalysis, 70%/30F/3蓝, D=135, ['W','S'], 半径 3.5m 3 敌`） | 噩梦第3章腐沼首领与世界掉落 | 仅英雄原生催化成功触发（每根 `1` 次）；允许 `['W','S']` | `scope_B_catalog_upgrade` | `2B-L` 剧毒催化流 | 34F 未满阈值催化拒绝或无毒空放 `0` 候选；已耗尽毒层禁复活 | `vfx_plague_catalysis` | 圣杯 `187` · 死灵法师暗金 |
| 4 | `v41_uniq_c2_shroud_of_ash`<br>《裹尸布冥铠》· 暗金胸甲 | 死灵生存与统御/冥铠机制属性，无击杀触发 | 保留原属性；新增 `proc_kill_soul_feast`（`on_kill, 50%/25F/0蓝, D=120, magic k=0.80, 半径 3.2m 3 邻敌, 回 4% 血 / 6% 可用蓝`） | 噩梦/地狱死灵暗金池 | `allowedBases: ['W','S','B','K','C']`；仅英雄直击/弹道首次击杀 | `scope_B_catalog_upgrade` | `2B`、`2C` 直击宿命崩解收割 | `2A` 骷髅/魔像击杀、自然 DoT 跳死或触发派生击杀均 `0` 候选 | `vfx_necrotic_curse` | 圣杯 `187` · 死灵法师暗金 |
| 5 | `v41_uniq_c3_nebula_band`<br>《星云坍缩指环》· 暗金戒指 | 弹速 `+18%`、驻场增伤 `+16%`、秘穿 `6%`，固定词缀带 `v41_aff_grant_onhit_arc` | 保留原属性与实例投骰 `D`；接入 §3.1 `0.35B + k=0.85` 继承及 §3.3 `3B` 引力奇点驻场脉冲白名单（`0.35` 折算 → `12.25%`，成功后 ICD `≥15F`） | 地狱与苦痛全域掉落 | `allowedBases: ['W','S','B','K','C']`；轨道星体不视作白名单奇点 | `scope_A_memory_patch` | `3B` 引力奇点、`3A` 星轨直击 | 驻场每脉冲仅首敌 1 次机会，不逐敌放大，不触发暴击霜环 | `vfx_lightning_arc` | 圣杯 `187` · 星界术士暗金 |
| 6 | `v41_uniq_c4_ragnarok_blade`<br>《血誓诸神巨剑》· 暗金双手剑 | 武器招架 `+12%`、全局物理增伤 `+26%`、局部 ED/暴击 | 保留原属性；新增 `proc_parry_riposte`（`on_parry, 60%/15F/0蓝, D=130, phys k=0.85, +0.65×主手物理均值, 50°/3.6m 2 敌 + 50% 100F 流血`） | 地狱第4章深渊竞技场首领掉落 | `allowedBases: ['W','C']`，双手占位禁盾；共享 `grp_parry_riposte` | `scope_B_catalog_upgrade` | `4A` 双手招架、`4C` 重装巨剑 | 4A.T 原生招架反击单独记 `native_counter`，不二次触发本剑其他 `on_effective_hit` | `vfx_parry_counter_flash` | 圣杯 `187` · 血誓战士暗金 |
| 7 | `v41_uniq_c4_crimson_gauntlets`<br>《沸血断筋战手》· 暗金护手 | 全局攻速 `+10%`、异常幅度 `+16%`、双异常反应 `+20%` | 保留原属性；新增 `proc_catalysis_spore_bloom`（`on_ailment_catalysis, 70%/30F/3蓝, D=95, ['W','S','C']`），物理增伤高于毒时自动走 `phys` 孢爆并延长在途流血 `+15F` | 普通第2章角斗场首领与世界掉落 | 仅英雄原生裂斩/催化成功触发；`4B` 单纯付血未结算异常不触发 | `scope_B_catalog_upgrade` | `4A`、`4B` 流血裂斩开荒至中期 | `4B` 安全线拒付或目标无流血层空劈 `0` 候选 | `vfx_plague_catalysis` | 圣杯 `187` · 血誓战士暗金 |
| 8 | `v41_uniq_c5_zakarum_herald`<br>《撒卡兰姆圣垒盾》· 暗金塔盾 | 盾击雷火局部平伤、格挡回血 `48`、最大三抗 `+2%`、固定词缀 `v41_aff_grant_onblock_pulse` | 保留原属性与投骰 `D`；接入 §3.1 `proc_holy_pulse`（`0.25×liveArmor^0.65`, `magic k=0.85`, 前方 `90°/3.8m` 3 敌 + 回 `2.5% maxLife` + 净除 1 层最弱异常） | 地狱第3章圣城议会首领与苦痛掉落 | 须穿戴于英雄有效副手 `offHand` 且满足 `104 Str`（失活槽不注册） | `scope_A_memory_patch` | `5B` 圣盾猛击与高压格挡坦克 | 盾击局部雷火点伤严格留 `B` 载体，不串入主手 `W` 挥剑 | `vfx_holy_pulse_wave` | 圣杯 `187` · 圣辉骑士暗金 |
| 9 | `v41_uniq_c6_bartuc_talon`<br>《幽影裂魂凤爪》· 暗金拳爪 | 武器招架 `+12%`、布设提速 `+22%`、物火电增伤 `+18%` | 保留原属性；新增 `proc_parry_riposte`（`on_parry, 60%/15F/0蓝, D=115, ['W','C']`） | 地狱第3章影宗密室首领与苦痛掉落 | 双持两把同款或混搭招架装时共享 `grp_parry_riposte` (`15F`)，单次招架只发 1 道反击 | `scope_B_catalog_upgrade` | `6C` 双爪先锋、`6B` 武学、`6A` 近身防卫 | 局部物理点伤与 `%ED` 不串入 `6B` 踢击 `K` 载体 | `vfx_parry_counter_flash` | 圣杯 `187` · 暮影刺客暗金 |
| 10 | `v41_uniq_c6_shadowveil_garb`<br>《夜幕无影轻铠》· 暗金胸甲 | 闪避 `+10%`、闪避恢复 `+24%`、触发减耗 `16%` | 保留原属性；新增 `proc_dodge_shadow_dart`（`on_dodge, 65%/20F/2蓝, D=85, poison k=0.85, +0.45×载体均值, 双镖禁重命 + 机动冷却 -25F`） | 噩梦第3章暗影神殿首领掉落 | `allowedBases: ['W','K','C']`；实际蓝耗经 `16%` 减耗折算后过 Gate 9 | `scope_B_catalog_upgrade` | `6B`、`6C`、`7A/7B` 高闪避机动流 | 闪避恢复期内（`frame < dodgeReadyFrame`）不会发生新闪避；单敌只中 1 镖 | `vfx_splitting_knives` | 圣杯 `187` · 暮影刺客暗金 |
| 11 | `v41_uniq_c7_windrunner_boots`<br>《踏风巡林轻靴》· 暗金轻靴 | `moveSpeedPct: 20`、`dodgeRecoveryPct: 20` | 保留原属性（同时作 §4.2 三入口标准样件：`e=16 → camp 7F, maneuver 134F, dodgeReady 8F`）；新增 `proc_dodge_shadow_dart`（`D=55, 65%/20F/2蓝, ['W','K','C']`） | 普通第1章荒野猎手首领与世界掉落 | `allowedBases: ['W','K','C']`；共享 `grp_dodge_shadow_dart` | `scope_B_catalog_upgrade` | `7A`、`7B`、`6B` 开荒与风筝构筑 | 当前机动冷却为 `0F` 时触发毒镖保持 `0F`，不预存下次减冷却 | `vfx_splitting_knives` | 圣杯 `187` · 逐风游侠暗金 |
| 12 | `v46_uni_6C_claw_crimson_artery`<br>《绯红裂脉爪》· 暗金影爪 | 局部 `65% ED`、`+48` 物理平伤、命中流血目标必补 1 层剧毒 | 保留原属性；新增 `proc_catalysis_spore_bloom`（`on_ailment_catalysis, 70%/30F/3蓝, D=160, ['W','C']`），形成「流血挂毒 → 死印催化 → 双色孢爆延毒 `+15F`」闭环 | 地狱第2章蝮蛇神殿与全域掉落 | 副手穿戴时局部 `65% ED / +48` 仅入副手 `W`（`6C.Q` 仅主手不吃副手局部伤） | `scope_B_catalog_upgrade` | `6C` 暗影双爪毒血混合流 | `sum_shadow_clone` 分身攻击与分身命中绝不生成装备触发候选 | `vfx_plague_catalysis` | 圣杯 `187` · 暮影刺客 V4.6 暗金 |
| 13 | `v46_uni_6C_claw_jade_shadow`<br>《翠影噬魂爪》· 暗金影爪 | 全元素抗 `+30%`、物理减伤 `+8%`、影散减伤上限 `+5%` | 保留原属性；新增 `proc_kill_soul_feast`（`on_kill, 50%/25F/0蓝, D=140, ['W','S','B','K','C']`），弥补重防副手爪清群收割与法力续航 | 地狱第5章毁灭王座追逐池与巴尔掉落 | 仅英雄本体直击/投射真实击杀可触发；全局物理减伤仍受 `50%` 硬顶约束 | `scope_B_catalog_upgrade` | `6C` 高压苦痛攻坚构筑 | 暗影分身击杀仍归属友军子实体，**不转授英雄 `on_kill` 钩子** | `vfx_necrotic_curse` | 圣杯 `187` · 暮影刺客 V4.6 暗金 |
| 14 | `v41_uniq_c8_alpha_pelt`<br>《荒原狼王图腾铠》· 暗金胸甲 | `clawBodyScale: 0.52`、`clawBodyFlat: [34,28,0,0,0,0]`、物火穿 `8%`、狼熊流转 `+12%` | 保留原属性；新增 `proc_dodge_shadow_dart`（`on_dodge, 65%/20F/2蓝, D=110, ['W','K','C']`），在 `8B` 狼/熊形态下直接读取兽爪身体 `C` 六系底伤均值 `×0.45` | 地狱第5章先祖雪峰首领与苦痛掉落 | 变形期严格读取编译后 `C` 载体（忽略背负武器局部平伤），人形态退回 `W` | `scope_B_catalog_upgrade` | `8B-L` 狂狼高闪避扑杀流 | `8B-R` 熊形态若使用则舞台严禁切狼爪姿态图（保持 `druid_werebear`） | `vfx_splitting_knives` | 圣杯 `187` · 荒野德鲁伊暗金 |
| 15 | `v41_set_2B_venom_ossuary`<br>《腐骨凋零三件套》· 套装 (`focus/gloves/amulet`) | 2件毒魔抗 `+24%` 回蓝 `3.2`；3件毒跳 `+22%`、毒魔穿 `8%`、毒魔增伤 `+20%`、双异常 `+18%` | 2件不变；**3 件套奖励新增** `proc_catalysis_spore_bloom`（`on_ailment_catalysis, 70%/30F/3蓝, D=150, ['W','S']`） | 地狱第3章腐沼圣殿与全域套装池 | 须 3 件全部有效激活（`3 退 2` 或任一部件因属性不足失活即刻注销触发器） | `scope_B_catalog_upgrade`（套装奖励内存动态求值，不写死单件） | `2B-L` 瘟疫催化专精构筑 | 与《腐疫凋零骨匕》同穿时共享 `grp_catalysis_spore_bloom` `30F` 组冷却，防同帧双炸 | `vfx_plague_catalysis` | 圣杯 `187`（计 3 部件）· 死灵套装 |
| 16 | `v41_set_4A_bloodreaver`<br>《赤潮断脉三件套》· 套装 (`helm/gloves/belt`) | 2件攻速 `+12%` 招架 `+8%`；3件流血幅度 `+22%`、物伤 `+20%`、物穿 `7%` | 2件不变；**3 件套奖励新增** `proc_parry_riposte`（`on_parry, 60%/15F/0蓝, D=90, ['W','C']`），与 2 件 `+8%` 招架自带闭环 | 噩梦第1-2章鲜血角斗场与全域套装池 | 须凑齐 3 件有效部件；共享 `grp_parry_riposte` `15F` | `scope_B_catalog_upgrade` | `4A` 双持流血招架构筑 | 卸下腰带 `3 退 2` 后保留 `+8%` 招架率但 `proc_parry_riposte` 注册归 `0` | `vfx_parry_counter_flash` | 圣杯 `187`（计 3 部件）· 血誓套装 |
| 17 | `v41_set_6B_phoenix_stride`<br>《涅槃武道三件套》· 套装 (`armor/gloves/belt`) | 部件含 `dodgeRecoveryPct: 18`、`moveSpeedPct: 12`；2件闪避 `+10%` 恢复 `+20%`；3件武学增幅 | 部件与 2 件不变；**3 件套奖励新增** `proc_dodge_shadow_dart`（`on_dodge, 65%/20F/2蓝, D=105, ['W','K','C']`） | 地狱第5章武道圣坛与全域套装池 | 踢击 `6B` 无主手武器时合法读取战靴 `K` 载体底伤均值 | `scope_B_catalog_upgrade` | `6B` 武学连踢闪避流 | 卸任一部件 `3 退 2` 立即移除毒镖触发器且不残留冷却脏状态 | `vfx_splitting_knives` | 圣杯 `187`（计 3 部件）· 刺客套装 |
| 18 | `v41_set_cathedral`<br>《圣垒大教堂三件套》· 套装 (`shield/gloves/belt`) | 塔盾部件 `v41_set_cathedral_shield` 固定带 `v41_aff_grant_onblock_pulse` 与格挡回血 `20` | 保留原三件套属性与塔盾实例投骰 `D`；塔盾部件 `proc_holy_pulse` 升级至 §3.1 护甲幂次附加项 + `2.5%` 回血 + 净除 1 层异常 | 普通第4章至地狱圣城卫戍首领与全域套装池 | 校验目录固定词缀与实例词缀去重（**单盾只注册 1 条 `proc_holy_pulse`**） | `scope_A_memory_patch` | `5B` 普通至噩梦剑盾开荒 | 塔盾置于副手但切换非持盾构筑或力量不足失活时 `0` 注册 | `vfx_holy_pulse_wave` | 圣杯 `187`（计 3 部件）· 骑士套装 |
| 19 | `v41_rw_c4_thunder_sky`<br>《雷裂长空》· 符语 (`R14-R18-R23` · 3孔投掷武器 `W`) | 局部 ED、`+2` 游侠主专精、`50%` 物转电、`rw_thunder_sky_arc` (`45%/12F/3蓝, D=115, ['W']`) | 保留原词条；`rw_thunder_sky_arc` 接入 §3.1 4 目标链（首敌 `×1.25`，第 2～4 敌 `×0.80 / 0.64 / 0.512`，`+0.50B`，`light k=0.90`，命中后挂 `75F` 雷抗 `-12` 点） | 3 孔标枪/飞刀/飞斧底材按序镶嵌 `R14+R18+R23` | **严格仅限 `allowedBases: ['W']`**；法术 `S` 与驻场 `S` 永不绕过触发 | `scope_A_memory_patch`（已成语底材直接生效，孔序与 ED 投骰不变） | `7B` 雷标/回旋飞斧专精 | 减抗 `-12` 不追溯放大当次触发自身实扣；电免未破实扣 `0` 不挂减抗 | `vfx_lightning_arc` | 圣典符语图鉴（不计入圣杯 `187`） |
| 20 | `v41_rw_a4_blood_echo`<br>《血誓残响》· 符语 (`R04-R10-R14` · 3孔近战武器 `W`) | 局部 `72%～95% ED` 与中期近战过渡属性，无触发特效 | 保留原词条与已投骰 ED；新增 `proc_kill_soul_feast`（`on_kill, 50%/25F/0蓝, D=95, ['W']`） | 3 孔单/双手近战武器按序镶嵌 `R04+R10+R14` | `allowedBases: ['W']`；佣兵持握无 `allyAuraAuthorized`，**严禁向英雄注册触发** | `scope_B_catalog_upgrade` | `4A / 4B / 4C / 5B / 6C` 噩梦开荒清群 | 第二幕/第五幕佣兵拿《血誓残响》击杀怪物不触发英雄噬魂盛宴 | `vfx_necrotic_curse` | 圣典符语图鉴（不计入圣杯 `187`） |
| 21 | `v41_rw_f4_void_dancer`<br>《踏虚幻影》· 符语 (`R13-R18-R23` · 3孔精华战靴 `K`) | 局部 `85%～105% ED`、闪避 `+8%`、`moveSpeedPct: 28`、全元素抗 `+15%` | 保留原词条；新增 `proc_dodge_shadow_dart`（`on_dodge, 65%/20F/2蓝, D=115, ['W','K','C']`） | 3 孔精华阶战靴按序镶嵌 `R13+R18+R23` | 仅精华阶战靴可达 3 孔；高跑 `m=28 → e=20.74%` 联动缩短机动至 `130F` | `scope_B_catalog_upgrade` | `6B` 踢击、`6C`、`7A/7B` 终局机动装 | 普通/扩展阶 2 孔靴无法成语；法力跌破战术底线时毒镖在 Gate 9 拒付 | `vfx_splitting_knives` | 圣典符语图鉴（不计入圣杯 `187`） |
| 22 | `v46_rw_exile_vow`<br>《圣誓壁垒》· 符语 (`R16-R20-R21-R22` · 4孔圆盾 `B`) | 护甲 `+220～300`、火冰最大抗 `+4%`、格挡回血 `40`、`allyDefenseAuraAuthorized: true` | 保留原词条；新增 `proc_holy_pulse`（`on_block, 75%/15F/0蓝, D=135, ['B','W']`），作为 BUG-03 防御白名单边界标杆 | 4 孔精华圆盾按序镶嵌 `R16+R20+R21+R22` | 英雄自穿正常注册 `proc_holy_pulse`；**第三幕铁狼佣兵穿戴时因仅 `allyDefenseAuraAuthorized` 只透传护甲/抗性上限，`proc_holy_pulse` 对英雄 `0` 注册** | `scope_B_catalog_upgrade` | `5B`、`5C`、`4B` 终局持盾与铁狼随从防卫 | 佣兵穿戴越权注册测试（`T03` 必测反例：英雄触发注册增量必须为 `0`） | `vfx_holy_pulse_wave` | 圣典 V4.6 符语图鉴（不计入圣杯 `187`） |
| 23 | `v41_mi_crimson_cleaver`<br>《特绿·渴血断界斧》· 章节特绿单手斧 (`W`) | 流血异常幅度 `+20%`、秒回 `+8`、固定局部 ED/IAS、初始 `28～38 FP` | 保留原定向属性与完整工坊可锻造性；定向机制新增 `proc_parry_riposte`（`on_parry, 60%/15F/0蓝, D=65, ['W']`） | 普通第2章·鲜血沙场屠戮者精英固定高权掉落 | 经工坊 `W08` 升阶扩展/精华或 `W01` 锻造词缀后，稳定 `catalogId` 机制完整保留 | `scope_B_catalog_upgrade`（旧已锻造特绿实例保留全部锻造词缀与剩余 FP） | `4A` 矩阵 C 普通至噩梦开荒 | 无招架率来源（未点招架/无双持武器格挡）时虽注册但无 `on_parry` 事件触发 | `vfx_parry_counter_flash` | 圣杯 `187` · 章节特绿图鉴 |
| 24 | `v46_mi_2C_oblivion_fetish`<br>《特绿·遗忘骑士厄咒骨颅》· 章节特绿副手咒颅 (`S`) | 毒/秘法穿透 `+8%`、厄咒强度 `+10%`、固定厄咒词缀、初始 `32～42 FP` | 保留原定向属性与 `W11` 直铸槽位；定向机制新增 `proc_kill_soul_feast`（`on_kill, 50%/25F/0蓝, D=85, ['S','W']`） | 噩梦第4章·混沌圣殿遗忘骑士督军固定高权掉落 | 英雄副手咒颅位生效（`2C` 放弃盾牌格挡换取崩解收割回血回蓝） | `scope_B_catalog_upgrade`（保留旧实例直铸词缀与孔内宝石） | `2C` 宿命崩解开荒至终局过渡 | 厄咒关联的持续异常 DoT 自然跳死敌人**不触发** `on_kill` | `vfx_necrotic_curse` | 圣杯 `187` · V4.6 章节特绿图鉴 |
