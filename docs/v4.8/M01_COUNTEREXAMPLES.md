# M01 反例索引

在 M01 提交上运行 `node scripts/v48/collect_v48_m01_bugs.mjs`（含 `scripts/v48/bug05Probes.mjs`）。断言描述修复前行为，不加入后续候选的常绿门禁。除非分项注明专精与配装档位，战斗对照默认采用 `rare`、`waves`、`seed 1`，每组独立重建世界，不复用触发冷却。

| 编号 | 输入与观察 | 后续验收 |
| --- | --- | --- |
| BUG-01 | 两种画质下，未显式指定 spriteKey 的 2C、5C、6C 均返回基础职业键；6B 先锋为真，6C 为假。素材入库不自动修复选图。 | T01 |
| BUG-02 | 1A-L 首敌，电伤 D=100，英雄装备全局增伤 0 和 +200% 均扣 43；只改传承前缀后 +200% 高于 43。差异在继承倍率，不是跳过防御。 | T02、T20 |
| BUG-03 | 1A-L 同一合成载荷分别挂圣物、佣兵护甲授权光环、英雄主手，寻宝均增加 17，注册数增量分别为 0、0、1。只证明编译边界，不证明目录可自然掉落。 | T03、T13 |
| BUG-04 | 1A-L 直接输入已发生的防御事件，100% 触发、零独立耗蓝，格挡扣血，招架与闪避均未扣血。未测试回避掷骰；驻场开放装备属于新规则。 | T03、T14 |
| BUG-05a（双持） | ① 4A-L（双白板单手剑/战斧，waves，seed 1）仅给副手附 `v41_aff_local_wep_crit`（T5）：编译仅加副手暴击，实战在 `98F` 出现首个暴击分歧，但 `measureLoadoutBenefitV41` 因 `resolveIsolatedActionBaseV4` 未传 `activeHand` 报 DPS 增量 `0`（预览只读无副作用）；副手附 `v41_aff_local_wep_ias`（T1 `+12%`）时 4A.P 真实两击循环为 `6F+5F=11F`，预览按双持均值 `6%` 计为 `2×6F=12F`。② 6C-L（rare 双爪，seed 1）副手附 `v41_aff_local_wep_ed`（T5）：实战 `6C.Q` 固定主手不吃副手 ED，仅 `6C.P` 交替副手在 `14F` 分歧，预览对所有 W 槽均按主副手均值加乘 `dualSynergyMult`。 | §4.2，T05 |
| BUG-05b（6C 分身） | ① 6C-L（rare，waves，seed 1，护符附 `v41_aff_sum_command_perm` T5）左戒由白板换为 `v41_aff_sum_minion_ferocity`（T5）：实战分身按本体税前直伤复刻、不吃召唤加成，`300F` 全程 `0` 分歧，但评估器因 `commandPerm > 0` 启用 `summonOffMult` 虚报 `+27.41%` DPS。② 6C（Lv.16，`P:2/Q:1`，U 未解锁）护手附 `v46_aff_shadow_clone_inc`（T1）：实战无分身，预览仍按 `cloneScale=0.22` 虚报 `+2.86%` DPS。 | §4.2，T05 |
| BUG-05c（8B 变形） | 8B（naked，waves，seed 1）按无载体 → 单 C（《碎骨震地战槌》）→ 双 C（加《血月狼首灵冠》）→《血月狂爪三件套》→ 卸腰带 `3 件退 2 件`（火点伤 `-28`、全局攻速 `-12%`、物/火穿 `-6%`）核验，`clawBodyScale / clawBodyFlat` 每源只吸收一次且不吃武器局部词条。同装切换 `8B-L`（狼）与 `8B-R`（熊）实战在 `5F` 分歧，但评估器未区分 L/R 分支报 DPS 差 `0`；`8B-R` 增配 `v41_aff_core_flat_armor`（T5）重甲实战在 `6F` 因熊形态护甲加成提高伤害，评估器报 DPS 增量 `0`。 | §4.2，T05 |
| BUG-05d（跨槽与断点） | ① 4A-L 双持换双手槌自动卸副手；《庇护所圣徽》换《誓约护符》（`-6` 力量）触发重甲连锁失活 `disabledSlots=['bodyArmor']`，评估器判 `wearable=false`。② 4A-L（rare，seed 1）护符 `+1% globalIasPct` 未跨 `6F/10F` 断点，实战 `300F` 全程 `0` 分歧，评估器因连续 `subBpRate` 报 `+0.186%` 虚增。③ 主手附 `v41_aff_grant_onhit_arc`（独立耗蓝 `3`）在 `mana=10, manaFloor=8` 时被 Gate 9 记 `lossByInsufficientCost=1` 拒绝，评估器未计入触发器与可支付性（DPS 差 `0`）。④ 1A-L（rare，seed 1）对 `100%` 电免怪卸下《雷殛破免契石》实战在 `5F` 分歧，评估器固定目标抗性 `22%` 报 DPS 差 `0`；正式目录 10 槽英雄词缀无 `sunderElement`（`heroAffixHasSunder=false`，破免仅在圣物匣，标注为 10 槽换装契约缺口）。 | §4.2，T05 |
