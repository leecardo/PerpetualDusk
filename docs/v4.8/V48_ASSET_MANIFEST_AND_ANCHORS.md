# 《永暮》（Perpetual Dusk）V4.8 双画风图形素材入库清单与锚点校准台账

> 依据 `v48_roadmap_and_technical_spec.md` §7.1～§7.3、§8（M01 `708` 张 / M02 `732` 张）与 §9.1 `T12` 生成并完成尺寸、透明安全边、足底 `0px` 叠图锚点与单文件内联预算校验。

## 1. 两阶段容量、哈希与单文件增量预算汇总

| 阶段里程碑 | 图集总张数 | 较 V4.7.0 新增张数 | 新增精灵净字节 | 图集总字节 | `test_v42_p0_atlas_integrity` SHA-256 | 预估 `dist-singlefile` 内联增量（上限 `286,720 B`） |
| :--- | ---: | ---: | ---: | ---: | :--- | ---: |
| V4.7.0 基线 | `680` | `0` | `0 B` | `3,499,976 B` | `d7540613be8319817d9f80c8495b5347332a9fa5bee5714762598aa96f0817e5` | `0 B` |
| **V4.8 M01（A+C 批）** | **`708`** | **`+28`** | **`+89,390 B`** | **`3,589,366 B`** | `5617da173e853067229377c57b0a2c895dba5573561fb38bbcec3360ae49afcd` | `~120,684 B` |
| **V4.8 M02（A+B+C 全量）** | **`732`** | **`+52`** | **`+194,572 B`** (`+190.01 KiB`) | **`3,694,548 B`** | `7b0e64f7f8977f74a32ee21168393c561c81f8e5ac81a55f02d4f50a2426e6e1` | **`~262,294 B` (`+256.15 KiB <= 280 KiB`)** |

## 2. A 类：4 个角色/分身实体键 × 2 画风 = 8 张（M01 阶段）

| 资源键 | 图集库 | 尺寸 (`w×h`) | 字节数 | 四边透明留白 `(L,T,R,B)` | 足底锚点 `(x,y)` | 绑定条件与缺图回退 | SHA-256 |
| :--- | :--- | :---: | ---: | :---: | :---: | :--- | :--- |
| `necromancer_hex_2c` | `hd2d_units` | `128×132` | `8,544 B` | `(11,2,11,2)` | `(56,129)` | necrotic_artifice C (2C 咒印死灵) → 回退 `necrotic_artifice` | `2900f32a3de92fce52659c743e1024d2ae7c42390fdc1297a29cf05e72765cd4` |
| `necromancer_hex_2c` | `fc8_units` | `78×80` | `1,420 B` | `(7,2,7,1)` | `(34,78)` | necrotic_artifice C (2C 咒印死灵) → 回退 `necrotic_artifice` | `5c9dcacc1e79ce28819db0fac4a750ca0f0f982d6dfedf510103679b7c8d32f7` |
| `crusader_hymn_5c` | `hd2d_units` | `128×132` | `5,778 B` | `(26,2,26,2)` | `(58,129)` | holy_crusader C (5C 圣咏骑士) → 回退 `holy_crusader` | `1201dda79dad92da1fcde3c42a5c43da9ba6a3b6de58537b7b99fe577a60ded0` |
| `crusader_hymn_5c` | `fc8_units` | `78×80` | `1,044 B` | `(16,3,16,1)` | `(35,78)` | holy_crusader C (5C 圣咏骑士) → 回退 `holy_crusader` | `22a10b84b13e36a069a8491644c53adaa99e897023408381250798b4785c7cfb` |
| `assassin_shadow_6c` | `hd2d_units` | `128×132` | `7,596 B` | `(2,13,2,2)` | `(56,129)` | shadow_assassin C (6C 暗影刺客) → 回退 `assassin_martial_6b` | `f7c533465348f82d8ac1923fc2c41faddc31a2abe692a6dc988d162c596ffc66` |
| `assassin_shadow_6c` | `fc8_units` | `78×80` | `1,436 B` | `(2,9,2,1)` | `(34,78)` | shadow_assassin C (6C 暗影刺客) → 回退 `assassin_martial_6b` | `f8fef60ad99ba52d7e426bf5ad452933fd3a55fd4603b384837f5ace1322fb02` |
| `sum_shadow_clone` | `hd2d_units` | `120×128` | `8,114 B` | `(2,11,2,2)` | `(56,125)` | 6C 独立暗影分身实例 (1~2 具) → 回退 `assassin_shadow_6c (降透明) -> assassin_martial_6b` | `cf22f712e9433ac3161642b2e9d3f68b314b98dfeb39018dfb265b1797c33aba` |
| `sum_shadow_clone` | `fc8_units` | `72×76` | `1,304 B` | `(2,8,2,1)` | `(33,74)` | 6C 独立暗影分身实例 (1~2 具) → 回退 `assassin_shadow_6c (降透明) -> assassin_martial_6b` | `ca5af401d6893bb4688f20539dc677f2b6801a84b62dc57a770fb3f0af11b901` |

## 3. B 类：12 个出手姿态键 × 2 画风 = 24 张（M02 阶段 · 同画布同足底 `0px` 偏移）

| 姿态键 | 基础键 | 图集库 | 同画布尺寸 | 字节数 | 共享足底锚点 `(x,y)` | 叠图足底偏移 | 路线与关键帧说明 | SHA-256 |
| :--- | :--- | :--- | :---: | ---: | :---: | :---: | :--- | :--- |
| `storm_sorcery_cast` | `storm_sorcery` | `hd2d_units` | `92×132` | `6,730 B` | `(33,131)` | `(0, 0) px` | 1A (storm_sorcery 动作关键帧)：举杖前指、雷光聚能 | `a25ee54415c3b1ff1b977e284cae7bd92b10c8a517680e6b1a1a7e981a9b1dfe` |
| `storm_sorcery_cast` | `storm_sorcery` | `fc8_units` | `47×80` | `986 B` | `(28,79)` | `(0, 0) px` | 1A (storm_sorcery 动作关键帧)：举杖前指、雷光聚能 | `9f70c7da465e639a901e5f13f1bac90692eb594734813926d24f2e4ad8e4501f` |
| `necromancer_plague_2b_cast` | `necromancer_plague_2b` | `hd2d_units` | `129×132` | `8,630 B` | `(68,130)` | `(0, 0) px` | 2B (necromancer_plague_2b 动作关键帧)：前倾挥杖播毒 | `15aca7ce87ce3c0e06cb76d8af4bb410713ffcc86b562f108338e98429bad432` |
| `necromancer_plague_2b_cast` | `necromancer_plague_2b` | `fc8_units` | `78×80` | `1,450 B` | `(41,78)` | `(0, 0) px` | 2B (necromancer_plague_2b 动作关键帧)：前倾挥杖播毒 | `7c96f1966e50bf5b8159927e99afa5a85677341854854e07be71433fdd49a6ee` |
| `necromancer_hex_2c_cast` | `necromancer_hex_2c` | `hd2d_units` | `128×132` | `9,146 B` | `(56,129)` | `(0, 0) px` | 2C (necromancer_hex_2c 动作关键帧)：法典展开、虚握引爆 | `d7c06e79ab059ca9ba733266b251bedb13e171bfee98f725cace1e233f9ed0de` |
| `necromancer_hex_2c_cast` | `necromancer_hex_2c` | `fc8_units` | `78×80` | `1,564 B` | `(34,78)` | `(0, 0) px` | 2C (necromancer_hex_2c 动作关键帧)：法典展开、虚握引爆 | `875346cb7898bad4b40304f61e94fbeaa35fbd5e4cfbe4738bd41324c41afa8a` |
| `horadric_arcanist_cast` | `horadric_arcanist` | `hd2d_units` | `90×132` | `5,364 B` | `(42,131)` | `(0, 0) px` | 3A (horadric_arcanist 动作关键帧)：张手控制星轨 | `401ba12dc9b2f98844dcc1527794192978a059b142b51aa6854647d8edfe59de` |
| `horadric_arcanist_cast` | `horadric_arcanist` | `fc8_units` | `57×80` | `972 B` | `(25,79)` | `(0, 0) px` | 3A (horadric_arcanist 动作关键帧)：张手控制星轨 | `2b35eb5bb1914ce60aab18c21651a3725515b8055f28c275e0d493b9d38139f7` |
| `zealot_penitent_strike` | `zealot_penitent` | `hd2d_units` | `115×132` | `5,960 B` | `(47,131)` | `(0, 0) px` | 4A (zealot_penitent 动作关键帧)：双刃交叉低伏前斩 | `86a3dfd8a9f5d8ec3b9eea5008b1786d6501ff4618569abf24b02c7691a57967` |
| `zealot_penitent_strike` | `zealot_penitent` | `fc8_units` | `83×80` | `1,460 B` | `(40,79)` | `(0, 0) px` | 4A (zealot_penitent 动作关键帧)：双刃交叉低伏前斩 | `a2b295ef2862dfadac89afb2873c765ebb80f2cb22fcecd646ec8103d82a396f` |
| `zealot_berserker_2h_ready` | `zealot_berserker_2h` | `hd2d_units` | `127×132` | `6,478 B` | `(50,131)` | `(0, 0) px` | 4B (zealot_berserker_2h 动作关键帧)：双手重武后拉蓄势 | `88b66df87ac6b2e53a646984af7946385a27482a56ce557ee7a05a21f78f95d2` |
| `zealot_berserker_2h_ready` | `zealot_berserker_2h` | `fc8_units` | `72×80` | `1,198 B` | `(26,79)` | `(0, 0) px` | 4B (zealot_berserker_2h 动作关键帧)：双手重武后拉蓄势 | `be2d853b6c788ea483a6fcceb6f008d82f7f6dde68fa7db27bfeb3c3c0ad3147` |
| `zealot_berserker_2h_strike` | `zealot_berserker_2h` | `hd2d_units` | `127×132` | `7,864 B` | `(50,131)` | `(0, 0) px` | 4B (zealot_berserker_2h 动作关键帧)：重劈落地、与付血分开 | `baced817f9049ddb52e5fa7c9fbf641f9abcbbd3e0beb585b57c076748dcec08` |
| `zealot_berserker_2h_strike` | `zealot_berserker_2h` | `fc8_units` | `72×80` | `1,244 B` | `(26,79)` | `(0, 0) px` | 4B (zealot_berserker_2h 动作关键帧)：重劈落地、与付血分开 | `9a5654f06381701f36b58cb91513b1ba58fddb1332b5ac751ec55beed16c6d06` |
| `zealot_colossus_4c_strike` | `zealot_colossus_4c` | `hd2d_units` | `130×132` | `9,682 B` | `(50,131)` | `(0, 0) px` | 4C (zealot_colossus_4c 动作关键帧)：重装巨武震地 | `8a1b64a7b19887e66d7b8f5d33af7e69e26bd9541f268faca225c51c5e3687c9` |
| `zealot_colossus_4c_strike` | `zealot_colossus_4c` | `fc8_units` | `79×80` | `1,714 B` | `(30,79)` | `(0, 0) px` | 4C (zealot_colossus_4c 动作关键帧)：重装巨武震地 | `73703cd79e74ec38476d77f7708a2b8294e63ef1be505e181e9690f0338c0b34` |
| `crusader_zeal_sword_strike` | `crusader_zeal_sword` | `hd2d_units` | `89×132` | `8,088 B` | `(49,131)` | `(0, 0) px` | 5B (crusader_zeal_sword 动作关键帧)：圣盾前顶、阔剑斜劈 | `fc70b743c035c1f6a07dc2986db47d8135e3c7b0587a61e90b417bdfa8b7b497` |
| `crusader_zeal_sword_strike` | `crusader_zeal_sword` | `fc8_units` | `55×80` | `1,408 B` | `(30,79)` | `(0, 0) px` | 5B (crusader_zeal_sword 动作关键帧)：圣盾前顶、阔剑斜劈 | `938d27ecb9694559e63bc9001490e906608f64fa2ed7384daeb3199d9ac2dae5` |
| `assassin_shadow_6c_strike` | `assassin_shadow_6c` | `hd2d_units` | `128×132` | `7,824 B` | `(56,129)` | `(0, 0) px` | 6C (assassin_shadow_6c 动作关键帧)：双腕刃十字突进 | `d83c45a1432c46fa74fa8057df9a8c625f321cd7fcad662f4de22c0143b8d809` |
| `assassin_shadow_6c_strike` | `assassin_shadow_6c` | `fc8_units` | `78×80` | `1,462 B` | `(34,78)` | `(0, 0) px` | 6C (assassin_shadow_6c 动作关键帧)：双腕刃十字突进 | `8d6ad6c5b4fb709d2c98c0abf01970bc4aa6254c60b1c75b2b3cad491af2754f` |
| `valkyrie_ranger_shot` | `valkyrie_ranger` | `hd2d_units` | `117×132` | `7,516 B` | `(51,131)` | `(0, 0) px` | 7A (valkyrie_ranger 动作关键帧)：满弓释放，仅限弓造型 | `fd77561f424a772f522ca12194f810accb4d4f3f5ff650b1bcd8757523456a32` |
| `valkyrie_ranger_shot` | `valkyrie_ranger` | `fc8_units` | `69×80` | `1,290 B` | `(28,79)` | `(0, 0) px` | 7A (valkyrie_ranger 动作关键帧)：满弓释放，仅限弓造型 | `1ca6a8cd9d08f098d48bd36f6d10370034a25a22b4ca621514d645907c8d4394` |
| `druid_werewolf_strike` | `druid_werewolf` | `hd2d_units` | `109×132` | `5,918 B` | `(47,130)` | `(0, 0) px` | 8B 狼 (druid_werewolf 动作关键帧)：前扑双爪撕裂，熊形态禁用 | `f108f4ec3a761867f5ee279c4b2b5f1b54061abd555a5795fbae2774053d7cd3` |
| `druid_werewolf_strike` | `druid_werewolf` | `fc8_units` | `70×80` | `1,234 B` | `(31,79)` | `(0, 0) px` | 8B 狼 (druid_werewolf 动作关键帧)：前扑双爪撕裂，熊形态禁用 | `b28732dde658ab9534a630e82b3ffcf2594cf1063fbdbcd5c76f8683e74947cf` |

## 4. C 类：10 个技能与触发特效键 × 2 画风 = 20 张（M01 阶段 · 四边 `>=5%` 透明安全边）

| 特效键 | 图集库 | 尺寸 (`w×h`) | 字节数 | 四边透明边 `(L,T,R,B)` | 中心锚点 | 服务对象与程序回退 | SHA-256 |
| :--- | :--- | :---: | ---: | :---: | :---: | :--- | :--- |
| `vfx_hex_doom_collapse` | `hd2d_vfx` | `104×104` | `6,162 B` | `(7,8,7,9)` | `(52,52)` | 2C.Q 宿命崩解（紫黑三咒印向心坍缩；回退双层收缩环） | `a738f761777efd01118bdc77e196ccf77206b6ea590284f2978bbefda88ad7ca` |
| `vfx_hex_doom_collapse` | `fc8_vfx` | `72×72` | `728 B` | `(6,8,7,7)` | `(36,36)` | 2C.Q 宿命崩解（紫黑三咒印向心坍缩；回退双层收缩环） | `83ed3b3f5369690e6fa224d791f66147786815035e898ba54368d868862842b3` |
| `vfx_holy_bolt_lance` | `hd2d_vfx` | `104×104` | `2,710 B` | `(8,30,7,30)` | `(52,52)` | 5C.P 神圣冲击（暖金羽翼光矢；回退金白光梭） | `1483d229cfaa9af9cebb6fdd04880a2c3fce1a0881474475a6a7f8018b23d519` |
| `vfx_holy_bolt_lance` | `fc8_vfx` | `72×72` | `454 B` | `(9,20,5,21)` | `(36,36)` | 5C.P 神圣冲击（暖金羽翼光矢；回退金白光梭） | `3cba4eed28b7b036ff1c83294d3c6bcc9fcf69a76ead14e255e74d7ac785634f` |
| `vfx_holy_hymn_rings` | `hd2d_vfx` | `104×104` | `6,438 B` | `(7,8,7,8)` | `(52,52)` | 5C.U 三重圣环（圣金同心符文；回退按有效环数绘椭圆） | `0abb2b1a52e628472c10427584b5d54d1e853e9bf47dfae51b8aacb89900965f` |
| `vfx_holy_hymn_rings` | `fc8_vfx` | `72×72` | `1,168 B` | `(5,5,7,6)` | `(36,36)` | 5C.U 三重圣环（圣金同心符文；回退按有效环数绘椭圆） | `2399a9061842987d7a9d4202bb832bd9e88407990e6f5624acabc66cc37a3a88` |
| `vfx_shadow_deathmark_slash` | `hd2d_vfx` | `104×104` | `3,884 B` | `(7,7,7,7)` | `(52,52)` | 6C.P/Q 死印斩（墨紫冷青交叉爪痕；回退双斜线与死印） | `dd5d84953634698049731df7719c88f0145576412a57f8c4ec1a9c06ea925a9e` |
| `vfx_shadow_deathmark_slash` | `fc8_vfx` | `72×72` | `572 B` | `(7,7,7,7)` | `(36,36)` | 6C.P/Q 死印斩（墨紫冷青交叉爪痕；回退双斜线与死印） | `a37d902dee7aa0793459d56310bcb81c6d63978c719f9e89f795c65c6165cbb7` |
| `vfx_sentry_overload_beam` | `hd2d_vfx` | `104×104` | `2,854 B` | `(7,32,7,32)` | `(52,52)` | 6A.P/Q 哨卫集火（橙金导引、蓝白束；回退双层射线） | `6bc895abb16d3a5a5bf850e60a9094997c40893e4050514ddd92e612ef99d402` |
| `vfx_sentry_overload_beam` | `fc8_vfx` | `72×72` | `332 B` | `(6,24,6,24)` | `(36,36)` | 6A.P/Q 哨卫集火（橙金导引、蓝白束；回退双层射线） | `8000a3ff9bb612cefe0c65b4e7d3bb4e89572eaea5d9aa09b8382b1f63f2cd77` |
| `vfx_ranger_wind_crest` | `hd2d_vfx` | `104×104` | `6,498 B` | `(15,7,15,7)` | `(52,52)` | 7A.U/7B.U 自身强化（翠金鹰羽上升；回退双旋风纹） | `7919e9a314f82d12cba7d2e03dab7fa6f19cc627a9633fe0a9cf2e07a846f637` |
| `vfx_ranger_wind_crest` | `fc8_vfx` | `72×72` | `1,036 B` | `(10,7,11,8)` | `(36,36)` | 7A.U/7B.U 自身强化（翠金鹰羽上升；回退双旋风纹） | `e43b8ae3247a21ff295533d32cedc281afe1c1c420612fa46d02730cd77023a0` |
| `vfx_twin_blade_flurry` | `hd2d_vfx` | `104×104` | `3,922 B` | `(7,12,7,13)` | `(52,52)` | 4A.P 双刃连携（赤铜银白不对称刀弧；回退双色月牙轮换） | `81fa503959fac12bdff7d5afd68d46258df28c06c5a2255a8592a86fb7a4baba` |
| `vfx_twin_blade_flurry` | `fc8_vfx` | `72×72` | `580 B` | `(5,9,7,10)` | `(36,36)` | 4A.P 双刃连携（赤铜银白不对称刀弧；回退双色月牙轮换） | `6e6a572be41a2f23ed42f842d5b5d42f8fe4958444a6f3b76013fd9e400f754e` |
| `vfx_frost_nova_ring` | `hd2d_vfx` | `104×104` | `4,916 B` | `(7,7,8,7)` | `(52,52)` | 霜环/霜盾 (proc_frost_nova)（冰蓝八角晶簇；回退锯齿扩散环） | `6ff87f6d867678b59e8490f3b93ee023bc388a25da192bfeeca1791354168699` |
| `vfx_frost_nova_ring` | `fc8_vfx` | `72×72` | `892 B` | `(6,5,7,5)` | `(36,36)` | 霜环/霜盾 (proc_frost_nova)（冰蓝八角晶簇；回退锯齿扩散环） | `b8a506a655be7b7cbdd8713d25874067ce0dd24570425b2add8c78186068907c` |
| `vfx_holy_pulse_wave` | `hd2d_vfx` | `104×104` | `5,726 B` | `(7,7,8,7)` | `(52,52)` | 圣光脉冲 (proc_holy_pulse)（圣金扇面十字；回退弧线及碎光） | `1ee95e505c29ee788f9ef5d45643b35f9cd3917c28268abad4cba1e9c18d06cb` |
| `vfx_holy_pulse_wave` | `fc8_vfx` | `72×72` | `850 B` | `(12,7,8,8)` | `(36,36)` | 圣光脉冲 (proc_holy_pulse)（圣金扇面十字；回退弧线及碎光） | `5fddce457de37c966c8846acc71ccf247cbc9687b2955812a4d933ba4c3d4bf2` |
| `vfx_parry_counter_flash` | `hd2d_vfx` | `104×104` | `3,852 B` | `(7,7,7,7)` | `(52,52)` | 招架反击/4A.T (proc_parry_riposte)（冷白交格与赤红刃芒；回退十字星和斜线） | `a403bb9684b05ade90508dcc77f349551f10422f99172e73b3ba42844aebd4e0` |
| `vfx_parry_counter_flash` | `fc8_vfx` | `72×72` | `580 B` | `(7,7,7,7)` | `(36,36)` | 招架反击/4A.T (proc_parry_riposte)（冷白交格与赤红刃芒；回退十字星和斜线） | `88c4900d0ec887cbc28a209677fd57681ccaeb5ce2e76da00135c73384aac5f2` |
