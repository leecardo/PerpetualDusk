# 01｜五幕 20 古路点、22 种六系生态怪与战斗机制规格

**已冻结**：地图绑定、循环与场景保护。**待校准**：随机编成权重、双免概率、词缀伤害和持续效果参数。表中机制数值为初始测试输入，不是平衡结论。

---

## 1. 主线与 20 古路点单一数据源规格

### 1.1 主线不变与路点重构原则

- **15 层主线深渊远征（`D1–D15`）保持不变**：普通 `alvl 5→34`、噩梦 `alvl 35→59`、地狱 `alvl 60→85`，继续承担开荒与难度解锁职责。
- **20 张古路点（每幕 4 张）采用显式三难度等级表**：废除 [shellDagAndSlotsV4.ts](../../src/core-sim/v4/hostSession/shellDagAndSlotsV4.ts#L455) 的线性公式 `diffSpec.lvlBase + wp.depth * diffSpec.lvlStep` 及 [ceremonyAndStageUiController.ts](../../src/ui-shell/controllers/ceremonyAndStageUiController.ts#L621) 的前端硬编码 `hellAlvl85IdsUi`。
- **统一单一源**：由 `src/core-sim/v4/hostSession/waypointAndRealmCatalogV42.ts` 导出 `WAYPOINT_HUNT_ZONES_V42`，`buildVirtualWaypointNodeV4`、`resolveEffectiveZoneAndDropLevelsV4`、`ceremonyAndStageUiController` 与 `stageBridge` 全部读取同一记录。
- **`alvl` 上限对齐 `99`**：将 [lootPipelineV41.ts](../../src/core-sim/v4/itemization/lootPipelineV41.ts#L268) 与 [stashAndCombatIntentsV41.ts](../../src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts#L328) 中的 `Math.min(96, ...)` 提升为 `Math.min(99, ...)`，与 `HELL_TORMENT_OATHS_V4` 的恐怖地带上限 `tzCap: 96 / 97 / 98 / 99` 严格对齐。

### 1.2 修订后的 20 张古路点完整矩阵

相对早期草案，本表已完成以下 **5 处数值纠偏**：
1. `wp_a1_crypt` 普通等级 `8 → 9`（满足 `2A` `v41_mi_2A_cryptlord_wand` 的 `minAreaLevel = 9`）；
2. `wp_a2_sun_arena` 普通等级 `14 → 15`（满足 `4A` `v41_mi_crimson_cleaver` 的 `minAreaLevel = 15`）；
3. `wp_a3_flayer_mire` 普通等级 `18 → 21`（满足 `8A` `v41_mi_8A_stormroot_club` 的 `minAreaLevel = 21`）；
4. `wp_a2_duriel` 地狱等级 `78 → 80`（消除魔神等级低于同幕常规路点 `79` 的倒挂）；
5. `wp_a3_mephisto` 地狱等级 `83 → 84`（与同幕 `wp_a3_flayer_mire` 持平，不再倒挂）。

| 幕 | 路点 ID | 地图名称与类型 | 显式等级 `(普/噩/地)` | 绑定舞台键 (`stageKey`) | 地狱禁免疫窗口 (`noImmuneElements`) | 驻场生态怪与关底/冠名精英 | 定向特绿 (`MI`) 与核心特产 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **A1** | `wp_a1_pit` *(新增)* | 泰摩高地·地穴 (`tz`) | `7 / 36 / 85` | `'1'` | `light, poison, phys` | `a1_fallen_imp`, `a1_goatman_brute`；冠名「鹰眼猎首」 | `7A` `v41_mi_7A_hawkwind_bow`；多孔灰白底材 `×1.8` |
| **A1** | `wp_a1_crypt` *(新增)* | 先祖密林·王室墓穴 (`elite`) | `9 / 37 / 68` | `stage_a1_catacombs` | `fire, magic` | `a1_plague_ghoul`, `a1_abbey_hexer`；双冠名精英 | `2A` `v41_mi_2A_cryptlord_wand`、`8C` `v41_mi_8C_totem_amulet`；1 格小圣物 `×2.0` |
| **A1** | `wp_a1_countess` | 遗忘高塔·女伯爵 (`rune`) | `7 / 37 / 72` | `stage_a1_catacombs` | `phys, light, magic` | `a1_abbey_hexer`, `a1_corrupt_archer`；首领 `boss_mini_countess` | 独立符文双抽 `×2.4`（中低高门槛 `R01–R18`）；地狱产 **恐惧之钥** |
| **A1** | `wp_a1_andariel` | 地下墓穴·安达利尔 (`boss`) | `10 / 38 / 75` | `stage_a1_catacombs` | `fire`（本体火抗 `-50%`） | `a1_plague_ghoul`, `a1_spear_rogue`；魔神 `boss_act1_andariel` | 戒/链暗金与套装 `×2.2`；地狱产 **扭曲精华** |
| **A2** | `wp_a2_tunnels` | 遗失古城·古代通道 (`tz`) | `13 / 42 / 85` | `stage_a2_arcane_tomb` | `cold, phys` | `a2_unraveler_mage`, `a2_scarab_vanguard`；冠名「雷鸣执政官」 | `1A` `v41_mi_1A_stormspire_wand`；TC87 精华底材 `×1.85` |
| **A2** | `wp_a2_sun_arena` *(新增)* | 血月沙场·蝮蛇神殿 (`elite`) | `15 / 43 / 79` | `'2'` | `fire, poison` | `a2_claw_viper`, `a2_slinger_cat`；双冠名精英 | `4A` `v41_mi_crimson_cleaver`、`8B` `v41_mi_8B_werewolf_crest`；铁匠碎块 `×1.8` |
| **A2** | `wp_a2_arcane` | 神秘避难所·星轨回廊 (`rune`) | `15 / 44 / 79` | `stage_a2_arcane_tomb` | `fire, cold, light` | `a2_unraveler_mage`, `a2_slinger_cat`；首领 `boss_mini_summoner` | `3A` `v41_mi_3A_helios_staff`；粉尘 `×2.2`、宝珠 `×1.8`；地狱产 **憎恨之钥** |
| **A2** | `wp_a2_duriel` | 塔·拉夏古墓·督瑞尔 (`boss`) | `16 / 44 / 80` | `stage_a2_arcane_tomb` | `fire, light` | `a2_scarab_vanguard`, `a2_unraveler_mage`；魔神 `boss_act2_duriel` | 重甲/盾/靴暗金与宝珠 `×1.9`；地狱产 **充能精华** |
| **A3** | `wp_a3_flayer_mire` *(新增)* | 剥皮腐沼·古树神庙 (`elite`) | `21 / 46 / 84` | `stage_a3_durance_temple` | `fire, cold` | `a3_blowgun_fetish`, `a3_zakarum_hierophant`（每波 6 只）；双冠名精英 | `2B` `v41_mi_2B_mirefang_dagger`、`8A` `v41_mi_8A_stormroot_club`；宝石 `×2.5`（地狱掉 G4）与小护符 |
| **A3** | `wp_a3_kurast_outpost` *(新增)* | 库拉斯特·影宗哨站 (`tz`) | `19 / 47 / 85` | `'3'` | `phys, poison, cold` | `a3_stygian_mauler`, `a3_blowgun_fetish`；冠名「影宗机关师」 | `6A` `v41_mi_6A_nightblade_claw`；爪/弓弩/飞刀暗金与机关/狂猎圣板 |
| **A3** | `wp_a3_travincal` | 崔凡克·高阶议会 (`rune`) | `20 / 48 / 83` | `stage_a3_durance_temple` | `cold, phys` | `a3_council_zealot`, `a3_zakarum_hierophant`；首领「高阶大主教」 | `5A` `v41_mi_5A_cantor_scepter`；金币 `×3.2`、高符 `×1.9`、圣物板 `×1.8` |
| **A3** | `wp_a3_mephisto` | 憎恨囚牢·墨菲斯托 (`boss`) | `22 / 49 / 84` | `stage_a3_durance_temple` | `fire, phys` | `a3_council_zealot`, `a3_stygian_mauler`；魔神 `boss_act3_mephisto` | 日用暗金与 18 套职业绿装 `×2.1` |
| **A4** | `wp_a4_sanctum_cloister` *(新增)* | 灰烬修道院·圣城回廊 (`tz`) | `24 / 51 / 85` | `stage_a4_hellforge_sanctum` | `magic, poison, light` | `a4_doom_knight`, `a4_oblivion_knight`；双冠名精英 | `4B` `v41_mi_4B_penitent_targe`、`5B` `v41_mi_5B_aegis_bulwark`；盾/重盔/胸甲暗金 `×1.85` |
| **A4** | `wp_a4_astral_plains` *(新增)* | 绝望平原·星界断层 (`tz`) | `25 / 52 / 85` | `'4'` | `fire, cold, phys` | `a4_burning_soul`, `a4_oblivion_knight`；冠名「司辰先知」 | `3B` `v41_mi_3B_orrery_crown`；**18 颗暗金刻面宝珠 `×2.6`** |
| **A4** | `wp_a4_river` | 火焰之河·地狱熔炉 (`rune`) | `26 / 53 / 85` | `stage_a4_hellforge_sanctum` | `cold` | `a4_venom_pitlord`, `a4_doom_knight`；双熔炉督军 | `1B` `v41_mi_1B_rimefire_orb`、`6B` `v41_mi_phoenix_greaves`；碎块 `×2.5`、高符 `×1.6`、余烬 |
| **A4** | `wp_a4_diablo` | 混沌圣殿·恐惧魔君 (`boss`) | `28 / 54 / 85` | `stage_a4_hellforge_sanctum` | `cold, magic` | `a4_oblivion_knight`, `a4_venom_pitlord`；魔神 `boss_act4_diablo` | TC87 武器/胸甲暗金 `×2.0`；地狱产 **燃烧精华** |
| **A5** | `wp_a5_ancients_cavern` *(新增)* | 凛风冰河·远古冰窟 (`tz`) | `30 / 56 / 85` | `stage_a5_glacial_worldstone` | `fire, light` | `a5_frenzy_minotaur`, `a5_bone_javazon`；双冠名精英 | `4C` `v41_mi_4C_colossus_maul`、`7B` `v41_mi_7B_cyclone_hatchet`；精华双手重兵与投掷专武 `×2.0` |
| **A5** | `wp_a5_nihlathak` | 痛苦之厅·尼拉塞克 (`elite`) | `32 / 57 / 85` | `stage_a5_glacial_worldstone` | `fire, light` | `a5_succubus_siren`, `a5_bone_javazon`；首领 `boss_mini_nihlathak` | **三大职业技能圣板 `×2.5`**；地狱产 **毁灭之钥** |
| **A5** | `wp_a5_worldstone` | 世界之石·毁灭王座 (`tz`) | `33 / 58 / 85` | `'5'` | `magic` | `a5_frenzy_minotaur`, `a5_succubus_siren`, `a5_hellfire_imp` | **基础经验 `×1.55`**（冲 99 级圣地）；全 90 底材与高符无偏置全开 |
| **A5** | `wp_a5_baal` | 世界之石大殿·巴尔 (`boss`) | `34 / 59 / 85` | `stage_a5_glacial_worldstone` | `phys, light` | `a5_hellfire_imp`, `a5_frenzy_minotaur`；魔神 `boss_act5_baal` | 高阶圣杯暗金 `×1.6`、必掉世界石余烬 `+1`；地狱产 **腐败精华** |

> **解锁规则保持一致**：各幕 4 张路点仍沿用现有机制，在对应难度击败该幕守关魔神（`D3/D6/D9/D12/D15`）后一次性解锁整幕 4 张古路点；通关当前难度 `D15` 巴尔后解锁恐怖地带（TZ）轮换，被轮换幕全部 4 张路点动态抬升至 `min(tzCap, max(wpBaseLvl, heroLevel + 2))`。

### 1.3 五波循环（仅古路点）

选图后自动战斗、挑战关底并重开。前四波从本图生态池按确定性战斗流生成，禁止抽走固定关底；主线保留 D1～D15 推进，特殊遭遇按 02 §4 独立编成。

| 波 | 固定职责 | WT3 精英总数 |
| --- | --- | --- |
| 1 | 常规生态 | 1 |
| 2 | 随机生态组合 | 1 |
| 3 | 高密度怪群 | 1 |
| 4 | 强化精英 | 2 |
| 5 | 全部绑定冠名、专属首领或本图专属编成 | 只用专属编成，不加人 |

双冠名同场，各一份掉落资格。召唤者兼任 3A、高阶大主教兼任 5A；双熔炉督军分别绑定 1B、6B。资格不覆盖首领抗性或立绘。无绑定目标的世界之石王座以本图生态组合收尾，不虚构 MI 检定。WT0～2 精英密度、每波总量与权重待校准；固定数量优先，精英占编成名额而非无限追加。整轮清算后再计一次稳定通关，规则见 [07 §2](07_ECONOMY_OFFLINE_AND_TRANSACTION_SPEC.md)。

---

## 2. 22 种分幕六系生态怪表（补齐 `poison` 与 A1 新怪）

[monsters.json](../../src/core-sim/data/monsters.json) 现有 20 种怪物（每幕 4 种）缺失 `poison` 抗性字段，且第 1 幕缺少素材包新增的 2 种标志性荒野怪。V4.2 将其扩充为 **22 种完整六系生态怪**（A1 6 种 + A2~A5 各 4 种），所有条目必须提供完整的 6 系抗性偏移 `{ phys, fire, cold, light, poison, magic }`（与 `V4_ELEMENTS` 索引 `0..5` 一一对应）及确定性 `spriteKey`：

### 2.1 第 1 幕新增 2 种生态怪与旧 4 怪映射

| 怪物 ID | 中文名称 | 职责 (`role`) | `spriteKey` | 攻击属性与机制 | `resDelta (物/火/冰/电/毒/秘)` |
| --- | --- | --- | --- | --- | --- |
| `a1_fallen_imp` *(新增)* | 沉沦魔斥候 | `melee_bruiser` | `mob_a1_fallen_imp` | `fire`；高速冲锋 + 灼烧 (`burn`, 32%) | `-5 / +45 / -10 / 0 / 0 / 0` |
| `a1_goatman_brute` *(新增)* | 羊头人狂徒 | `melee_bruiser` | `mob_a1_goatman_brute` | `phys`；重斧顺劈 + 撕裂流血 (`bleed`, 40%) | `+18 / +35 / 0 / -10 / -5 / 0` |
| `a1_spear_rogue` | 堕落罗格长矛手 | `melee_bruiser` | `mob_melee_bruiser` *(复用)* | `phys`；穿甲突刺 + `bleed` (36%) | `+10 / -5 / +15 / 0 / +10 / 0` |
| `a1_corrupt_archer` | 腐化罗格神射手 | `ranged_archer` | `mob_ranged_archer` *(复用)* | `cold`；霜火排箭 + 狙击后排 | `-10 / +20 / +35 / +5 / +10 / 0` |
| `a1_plague_ghoul` | 腐尸剧毒食尸鬼 | `dot_inflictor` | `mob_dot_inflictor` *(复用)* | `poison`；尸毒腐爪 (`poison`, 65%) | `+5 / -20 / +25 / 0 / +48 / +15` |
| `a1_abbey_hexer` | 修道院暗影巫师 | `hexer_curser` | `mob_hexer_curser` *(复用)* | `fire`；暗影火弹 + `amplify` 诅咒 (45%) | `-5 / +25 / +10 / +20 / +35 / +35` |

### 2.2 第 2～5 幕 16 种生态怪补齐 `poison` 偏移与 `spriteKey`

全部 16 种怪物按 `spriteKey = "mob_" + id` 与 ZIP 内 16 组 `mob_a2_*..mob_a5_*` 精确 1:1 对应；以下为既有 `monsters.json` 补全的 `poison` 偏移（其余五系保留原表）：

| 怪物 ID | `spriteKey` | 补全 `poison` 偏移 | 最高主抗方向 | 核心特色机制 |
| --- | --- | --- | --- | --- |
| `a2_scarab_vanguard` | `mob_a2_scarab_vanguard` | `+25` | 电 `+45` / 毒 `+25` | `electricThorns`（受击闪电反伤） |
| `a2_slinger_cat` | `mob_a2_slinger_cat` | `+35` | 毒 `+35` / 火 `+15` | 淬毒飞矛 + 狙击后排 (`poison`, 55%) |
| `a2_unraveler_mage` | `mob_a2_unraveler_mage` | `+40` | 秘 `+55` / 毒 `+40` | `decrepify` 衰老诅咒 (50%) |
| `a2_claw_viper` | `mob_a2_claw_viper` | `+10` | 冰 `+40` | 极寒突进 + 毒牙 (`poison`, 52%) |
| `a3_blowgun_fetish` | `mob_a3_blowgun_fetish` | `+45` | 毒 `+45` | 12 帧极速毒吹箭 (`poison`, 58%) |
| `a3_council_zealot` | `mob_a3_council_zealot` | `+20` | 火 `+42` / 电 `+30` | 海德拉灼烧 (`burn`, 62%) |
| `a3_zakarum_hierophant` | `mob_a3_zakarum_hierophant` | `+20` | 电 `+35` / 冰 `+25` | `lower_resist` 降低抵抗诅咒 (52%) |
| `a3_stygian_mauler` | `mob_a3_stygian_mauler` | `+5` | 物 `+28` | 重锤流血 (`bleed`, 44%) |
| `a4_burning_soul` | `mob_a4_burning_soul` | `+30` | 电 `+55` / 物 `+30` | `pierceAllies` 穿排电束 + `manaBurnPct: 0.14` |
| `a4_oblivion_knight` | `mob_a4_oblivion_knight` | `+20` | 冰 `+42` / 秘 `+30` | 三咒轮转 (`decrepify / lower_resist / amplify`, 62%) |
| `a4_venom_pitlord` | `mob_a4_venom_pitlord` | `+42` | 火 `+45` / 毒 `+42` | 地狱火息 (`burn` + `poison`, 68%) |
| `a4_doom_knight` | `mob_a4_doom_knight` | `+15` | 火 `+35` / 物 `+25` | 双手重斩 (`bleed`, 48%) |
| `a5_frenzy_minotaur` | `mob_a5_frenzy_minotaur` | `+15` | 物 `+32` / 冰 `+20` | 11 帧双斧狂乱 (`bleed`, 62%) |
| `a5_succubus_siren` | `mob_a5_succubus_siren` | `+30` | 秘 `+40` / 冰 `+35` | `blood_mana / amplify` 双咒 (56%) |
| `a5_bone_javazon` | `mob_a5_bone_javazon` | `+20` | 冰 `+48` | 破甲冰骨标枪 (`bleed`, 48%) |
| `a5_hellfire_imp` | `mob_a5_hellfire_imp` | `+10` | 火 `+50` | 折跃熔火流星 (`burn`, 60%) |

---

## 3. 地狱六系抗性、免疫策略与精英词缀规格

### 3.1 地狱抗性与免疫裁决（兼容现有 V4.1 门禁）

先按难度计算基础抗性（普通 8、噩梦 22、地狱 40），再按场景与身份确定免疫资格。所有词缀、强化、动态增益生效后重新执行上限和禁免窗口，最后才进入玩家破免与减抗计算。

1. **普通与噩梦（零免疫）**：
   - `res[e] = clamp(baseDiff + resDelta[e] + (isElite ? 10 : 0), -50, difficulty === 'normal' ? 70 : 88)`，严格保证 `< 100`。
2. **地狱常规小怪（高抗分化、不强制全免）**：
   - `res[e] = clamp(40 + resDelta[e], -50, 90)`。例：燃烧电鬼电抗 `90%`、炎魔火抗 `85%`、冰河投矛魔冰抗 `88%`——不配减抗/转伤效率极低，但不会对无破免开荒角色直接清零，同时严格满足 `test_v41_live_loot.mjs:93`（`'hell normal mob stays below 100'`）。
3. **地狱精英**：WT0 主线所有精英和强制护卫不分配免疫，按非免疫公式封顶 95%；以下免疫选择仅适用于地狱古路点及 WT1～3 的非秘境精英。
   - 从该怪 `resDelta` 最高且**不在当前路点 `noImmuneElements` 内**的系别中选定主免疫系 `imm1`（若该怪所有正偏移系别都被无免窗口排除，则从非禁免系中按模板确定性选取），将 `res[imm1]` 抬升至 `105～115`（触发 [defenseMitigation.ts](../../src/core-sim/v4/math/defenseMitigation.ts#L51-L54) 破免结算 `95 - 0.2 * reduction`）；其他系按 `clamp(45 + resDelta[e] + affixRes[e], -50, 95)` 计算。
   - WT0 路点和 WT1 单免；WT2 概率双免，WT3 双免为主（概率待校准）。同分按六系索引顺序；第二系排除主免及禁免系，无合法候选则保留单免。动态增益不得产生额外免疫。所有路点单位的禁免系最终均 `<100%`，包括首领、护卫和 TZ 轮换。
4. **首领**：WT0 主线魔神固定高抗且最高 85%，路点 WT0 首领固定高抗，WT1 强化高抗，WT2～3 用专属模板；三名钥匙官本体始终无强制免疫。特殊遭遇独立配置，不继承路点随机词缀与波次。

**待验收**：六系各用记录了等级、装备、技能的合理成型纯单系样本，在无破免、无副系及佣兵补伤时打通地狱 WT0 全主线。禁止百分比自愈、永久盾或回复抵消全部伤害造成死锁。保留常规怪 `<100` 断言；六系免疫覆盖在允许免疫的路点样本中验证。

`test_v41_live_loot.mjs:86-99` 的逐只精英断言和六系汇总断言须一起改造，不能只换汇总样本。破免前逐只检查：普通、噩梦全员 `<100%`；地狱 WT0 主线按身份验证 90/95/85% 上限；地狱路点 WT0、WT1 精英恰好单免，WT2～3 精英一至两免。所有路点另验禁免系，不能要求被禁的亲和系免疫。

### 3.2 12 种精英词缀与怪物机制实装修正

沿用 [shellStage7And8FacadeV4.ts](../../src/core-sim/v4/hostSession/shellStage7And8FacadeV4.ts#L47-L60) 的 `Stage7Runtime.AFFIX_DEFS`，并修正 2 处历史缺陷：
1. **`poison_enchanted` 抗性键修正**：将 `res: { magic: 35 }` 改为 `res: { poison: 75 }`（并在命中时施加 `poison` DoT）。
2. **`MonsterEcologyRuntime.ROLE_META` 对齐**：由旧 `vanguard/caster/boss` 同步为 `monsters.json` 的 5 类正式键（`melee_bruiser / ranged_archer / ranged_caster / hexer_curser / dot_inflictor`），使战斗界面与 `stageBridge.ts:1917` 的站位偏移 `stageXOffset` 真实生效。

敌方战斗机制统一由 `enemyAffixAndCurseRuntimeV42.ts` 在 `stepEnemyCounterAndPotionsV4` 链路中按确定性 RNG 结算：
- **四大诅咒**（持续 `125` 帧 = `5s`，同源刷新不无限叠加，且可被 `g_anti_affix` 策略触发净化 + 5 秒奥术减伤护体）：
  - `amplify`（伤害加深）：主角临时物理易伤 `+0.35`（非原版 `-100%` 防一击暴毙，兼容 V4 防御公式）；
  - `decrepify`（衰老）：主角行动帧耗时 `+20%`、物理易伤 `+0.18`；
  - `lower_resist`（降低抵抗）：主角五系元素抗性临时 `-25`（受 `anti_affix_ward` 净化）；
  - `blood_mana`（血魔诅咒）：按本次实际扣蓝量的 `15%` 扣血（不致死，最低保留 `1 HP`）。
- **三类 DoT**：`poison`（每秒扣血并使治疗效能 `-35%`）、`bleed`（物理流血每秒扣血）、`burn`（火焰灼烧每秒扣血），单跳伤害按敌方 `atkDmg × 0.18` 并经过对应抗性减免。
- **特殊生态被动**：`electricThorns`（被近战命中释放 1 次 `atkDmg × 0.25` 闪电反伤，内置 `12` 帧 ICD）、`manaBurnPct`（电鬼/法燃精英命中额外扣除目标当前法力的 `12%～22%`，严格尊重主角 `manaTacticalFloor` 战术保底，避免锁死法盾流派）。
- **精英光环与词缀数**：普通精英 1 词缀、噩梦精英 2 词缀、地狱 WT0/WT1 精英 3 词缀、WT2/WT3 精英 4 词缀（直接读取 `HELL_TORMENT_OATHS_V4[tier].affixCount`）。`conviction_aura`（信念灵气）通过 `Stage7Runtime.getActiveEnemyConvictionStrip()` 真实返回在场存活信念怪的 `-50`（常规精英）或 `-80`（红门超级墨菲斯托）抗性剥离值，供 `incomingDamage` 扣除。

**待校准的结算细则**：初始方案按实际扣蓝量的 15% 计算血魔扣血；同类 DoT 刷新不叠层、不延后下一跳，首次施加满 25 帧首跳；不同类型独立，毒与流血同时存在时自愈只减半一次。反伤 ICD 按反伤怪独立计。净化移除诅咒，不移除存活怪光环；同类光环取最强。以固定帧轨迹验证易伤叠加、降抗与光环的符号和下限、净化与跳伤同帧优先级、换波清理及检查点恢复；持续帧数、叠加上限和最终顺序须在 P2-B 跑分后记录。

---

## 4. 越级经验折减与苦痛誓约（WT0～WT3）实时接入

1. **越级经验效率接入**：
   - 在 `waveProgressionV4.ts` 新增 `calcEffectiveWaveXpV4({ mlvl, isBoss, heroLevel, waypointXpMult, tormentXpMult, playersCount })`：
   - 令 `e = calcLevelXpEfficiencyV4(heroLevel, mlvl)`，含既有高等级衰减。`xp = e <= 0 ? 0 : max(1, round(waveXpV4(mlvl, isBoss) × e × waypointXpMult × tormentXpMult × (1 + (playersCount - 1) × 0.15)))`，每波只舍入一次。
   - 当 `calcLevelXpEfficiencyV4 === 0`（角色高于怪物 `≥ 13` 级）时，实得经验严格为 `0`（不给保底 `1`），彻底堵死低级图无衰减刷满级漏洞；在 `wp_a5_worldstone` 毁灭王座固定赋予 `waypointXpMult = 1.55`。
   - 同步接入 `v41OfflineClaimCoordinatorV4.ts` 的 `pace.xp`，保证在线与离线经验曲线完全一致。
2. **苦痛誓约（WT0～WT3）接入波次刷怪与掉落**：
   - 仅当 `sl.difficulty === 'hell'` 时读取 `oath = chronicle.getActiveHellTormentSpec(sl)`（[shellDagAndSlotsV4.ts](../../src/core-sim/v4/hostSession/shellDagAndSlotsV4.ts#L46-L75)）：
     - 怪物生命 `× oath.hpMult`（`1.0 / 1.45 / 2.05 / 2.85`）；
     - 怪物攻击 `× oath.dmgMult`（`1.0 / 1.15 / 1.30 / 1.48`）；
     - 怪物攻击帧 `Math.max(8, Math.round(baseF / oath.speedBonus))`；
     - 怪物每秒自愈 `oath.regenPctPerSec`（`0 / 1.2% / 2.0% / 2.8%`，中流血或剧毒时减半）；
     - 主角吸血系数乘 `oath.leechMult`（`0.45 / 0.38 / 0.32 / 0.26`）；
     - `doubleElite` 按 §1.3 选取编成，不能在生成后统一追加精英；
     - `xpBonusMult`（1 / 1.2 / 1.4 / 1.65）仅作为 `tormentXpMult`；`miBonusMult`（1 / 1.25 / 1.5 / 1.85）映射到 `miDropMult`；`wsBonusMult`（1 / 1.25 / 1.5 / 2）用于随机余烬与圣印检定，按 02 §1 各应用一次，不放大固定奖励。
