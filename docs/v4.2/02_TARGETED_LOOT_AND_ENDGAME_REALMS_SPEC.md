# 02｜定向掉落偏置、18 冠名特绿与四大终局秘境规格

**已冻结**：定向分支、支付方式、保底与恢复语义。**待校准**：§3 概率、特产权重及材料价格按 [07 §1](07_ECONOMY_OFFLINE_AND_TRANSACTION_SPEC.md) 验证，不得把初值当实测产率。

---

## 1. 定向掉落上下文契约（`WaveLootContextV42`）

为严格遵守 `src/core-sim/v4/itemization/` 的跨代隔离红线，宿主层仅通过 `settle_wave_loot_v41` 意图附加可选纯数据对象 `lootContextV42`（缺省时 100% 退回既有 V4.1 行为，保证所有旧单测零回归）：

```ts
export interface WaveLootContextV42 {
  readonly sourceKind: 'expedition' | 'waypoint' | 'realm';
  readonly waypointId?: string;
  readonly realmKind?: 'secret_cow' | 'mini_uber' | 'uber_tristram' | 'wt3_pinnacle' | 'world_dclone';
  readonly namedMiCatalogIds?: readonly string[];   // 当前波次击杀的冠名精英绑定 MI ID（0..2）
  readonly miDropMult?: number;                     // 来自苦痛誓约 oath.miBonusMult（1.0..1.85）
  readonly wsBonusMult?: number;                    // 仅随机余烬；圣印由宿主使用同源倍率
  readonly paymentKind?: 'gold' | 'keys' | 'organs' | 'sigils' | 'embers';
  readonly specialtyBias?: {
    readonly goldMult?: number;
    readonly dustMult?: number;
    readonly shardMult?: number;
    readonly runeMult?: number;
    readonly runeMaxOrd?: number;                   // 如女伯爵独立双抽封顶 R18
    readonly extraRuneRoll?: boolean;               // 女伯爵独立符文双抽
    readonly gemMult?: number;
    readonly allowG4Gem?: boolean;                  // 地狱 alvl >= 80 或剥皮腐沼地狱开启 G4 完美宝石
    readonly baseSocketedWeightMult?: number;       // 灰白多孔底材权重加成（地穴 / 古代通道 / 奶牛关）
    readonly suppressMagicRareToBase?: boolean;     // 奶牛关压低蓝黄染色率，放大 2~6 孔灰白符语底材
    readonly preferCategories?: readonly string[];  // 优先底材/暗金类别（如首饰/盾甲/爪弓/双手重兵）
    readonly uniqueSetMult?: number;
    readonly relicWeightMult?: number;
    readonly relicFilter?: 'small_only' | 'skiller_only' | 'summon_construct_only' | 'all';
    readonly jewelWeightMult?: number;
    readonly facetWeightMult?: number;              // 星界断层平原 18 刻面珠 ×2.6
  };
  readonly guaranteedRealmReward?: {
    readonly sunderMode?: 'choose_missing' | 'random_missing' | 'skiller';
    readonly guaranteedNaturalT0?: boolean;         // WT3 死神圣坛必掉 1 件天然 ★T0 超限词缀装
    readonly guaranteedUniqueFacet?: boolean;       // WT3 死神圣坛必掉 1 颗暗金刻面宝珠（未拥有优先）
    readonly bonusEmbers?: number;
  };
}
```

---

## 2. 18 件专精特绿（MI）定点掉落闭环

### 2.1 解除“非首领禁掉特绿”硬限制

[lootPipelineV41.ts](../../src/core-sim/v4/itemization/lootPipelineV41.ts) 保留章节魔神的完整合法 MI 池。仅对当前波已击杀、且绑定物满足 `minDifficulty` 与 `minAreaLevel` 的目标，开放独立定向检定；无合法目标时不新增检定、不累积保底。`namedMiCatalogIds` 是本波已核实的资格，不是进图时整表复制。

1. 按 01 §1.2，五幕各有 2/3/3/3/1 张绑定图、3/4/4/5/2 件 MI，合计 **12 张、18 件**，每图最多两件。第 5 波每个目标只检定一次，按稳定绑定顺序结算。双冠名不再共用一次抽选或按 3:1 抢同一名额。
2. 每次先按基础概率、`miDropMult` 和该件软保底判定是否进 MI 池。命中后 `u < 0.85` 锁定该目标绑定款，否则从全部合法 MI 抽取（含绑定款）。85% 是条件分支概率，不是每波出货率或最终同款占比。全池抽回同款也算获得。
3. 计数与获得记录随掉落一起提交，详见 07 §1。宿主只传纯数据，不能由 UI 注入命中、支付或保底结果。随机余烬由掉落侧乘 `wsBonusMult`，圣印由宿主乘同源倍率，各一次；固定奖励不乘 MF、人数或 WT。

---

## 3. 增量养成材料闭环与播报补全

### 3.1 复用既有掉落，补齐四项能力

保留 `stashAndCombatIntentsV41.ts` 的 24 种圣物、稀有亮金宝珠与 18 颗暗金刻面珠自然掉落及 `test:v41-jewel-relic-lifecycle`。

1. **路点偏置接入材料检定**：
   - 将 `stashAndCombatIntentsV41.ts:324-362` 的固定分段概率升级为按 `specialtyBias` 动态加权的规范化区间：
     - 女伯爵（`wp_a1_countess`）：`runeMult = 2.4` + 独立第 2 次符文抽样（范围 `R01–R18`）；
     - 剥皮腐沼（`wp_a3_flayer_mire`）：`gemMult = 2.5` + 地狱启用 `allowG4Gem`；
     - 神秘避难所（`wp_a2_arcane`）与星界断层（`wp_a4_astral_plains`）：分别放大 `jewelWeightMult = 1.8` / `facetWeightMult = 2.6`；
     - 先祖密林（`wp_a1_crypt`）、崔凡克（`wp_a3_travincal`）、影宗哨站（`wp_a3_kurast_outpost`）、尼拉塞克（`wp_a5_nihlathak`）：按 `relicWeightMult` 与 `relicFilter` 定向倾斜对应圣物子池；
     - 地狱 TZ 自然破免沿用 `endgame` 圣物池。按波型分别计算材料命中率 × 材料命中后进入圣物池的概率 × 合法池中破免权重占比，计入地图偏置后按实际波次汇总。不得把池内概率当作波次掉率；与红门保底一起按 07 §1 六系集齐 P50 校准。
2. **补齐 G4 完美宝石自然掉落**：
   - 在 [stashAndCombatIntentsV41.ts](../../src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts#L358) 中，当 `difficulty ∈ { 'hell', 'torment' }` 且 `alvl >= 80`（或 `specialtyBias.allowG4Gem === true`）时，宝石品阶抽样开放 `G4`（常规地狱 80+ 图 `25%` 出 `G4` / `75%` 出 `G3`；剥皮腐沼地狱 `45%` 出 `G4`），既不冲击 3→1 合成玩法，又打通终局直掉闭环。
3. **补齐红门三钥、四色魔神精华与绝望圣印实战产出（地狱专属）**：
   - 在 `zoneEcologyAndRealmsV42.ts` 的清波回调中按确定性 RNG 结算并立即 `syncLedgerScopesAndSave()`：
     - **恐惧之钥**（`keys.terror`）：地狱 `wp_a1_countess` 击杀女伯爵 `12%`（受 `playersCount` 加成至最高 `20%`）；
     - **憎恨之钥**（`keys.hate`）：地狱 `wp_a2_arcane` 击杀召唤者 `12%`（最高 `20%`）；
     - **毁灭之钥**（`keys.destruction`）：地狱 `wp_a5_nihlathak` 击杀尼拉塞克 `14%`（最高 `22%`）；
     - **四色魔神精华**：地狱击杀安达利尔（`twisted`）、督瑞尔（`charged`）、迪亚波罗（`burning`）、巴尔（`festering`）各 `25%` 掉落；
     - **绝望圣印**（`despairSigils`）：仅地狱 WT3 常规路点，按击杀时含 TZ 抬升的有效地图等级 `effectiveAlvl >= 85` 判定。每只符合条件的精英或首领检定一次 `10% × oath.wsBonusMult`（即 `20%`）；主线、秘境及世界事件不产出；
     - **世界事件进度**（`worldEventPct`）：地狱常规清波 +2 点，首领波改为 +5 点，不叠加，封顶 100；触发时序见 §4.3。
     - **工坊补钥**：粉尘兑换指定单把钥匙，撤销整套配方。价格须使直接刷取更快；扣粉尘与加钥匙按 07 §3 同一事务处理。
4. **补齐圣物与宝珠的战斗日志与舞台光柱播报**：
   - 修复 [v41SingleSourceBridgeV4.ts](../../src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L448-L462) `commitWave` 的盲区：对比事务前后 `wallet.relics` 与 `wallet.jewels` 长度差，新增圣物（尤其是破免契石、技能圣板）与暗金刻面宝珠/亮金宝珠时，同步推送 `pushLog`、触发 `StageBridge.spawnLootBeam` 与对应音效。

---

## 4. 四大终局秘境实体化与工坊 UI 统一裁决

### 4.1 统一门票、波次与奖励表（彻底解决草案与现行工坊 UI 冲突）

现行 [workshopWorkspaceController.ts](../../src/ui-shell/controllers/workshopWorkspaceController.ts#L2969-L3125) 残留了 V3 时代的文案（火炬/毁灭小护符/夺魂圣匣/Lv.115/1 枚印记），与 V4.1 圣物体系及 `Stage7Runtime` 代码冲突。V4.2 冻结以下**唯一权威口径**，`Stage7Runtime`、`zoneEcologyAndRealmsV42.ts` 与 `workshopWorkspaceController.ts` 三端强制同步：

| 秘境 ID (`realmKind`) | 名称与舞台键 | 解锁条件与门票（唯一裁决） | 怪物与波次编成 | 战场核心机制 | 通关必掉保底（仅清关发放） |
| --- | --- | --- | --- | --- | --- |
| `secret_cow` | 秘密奶牛牧场 (`stage_end_secret_cow`) | 通关当前难度 D15 巴尔；**消耗 `15,000` 金币**（防无限零成本刷白装，且与现行 UI 一致）；等级 `32 / 61 / 84` | **连续 3 波**：前 2 波每波 **8 只** `mob_hell_cow`，第 3 波 7 只 `mob_hell_cow` + 首领 `boss_cow_king`（雷霆奶牛之王） | 高密度近战集群、极低元素抗（15%）、奶牛王固定附 `lightning_enchanted` 闪电强化 | 压低蓝黄染色率，**2～6 孔灰白符语底材 `×3.0`** + 符文/宝石群落连爆 |
| `mini_uber` | 次级红门三魔窟 (`stage_end_uber_tristram`) | 地狱难度；消耗 **恐惧 + 憎恨 + 毁灭三钥各 1**（可用粉尘指定补钥）；等级 `86` | **单场首领战**，按当前缺失器官轮换不重复：主母莉莉丝 (`boss_uber_lilith`) / 寒冰督瑞尔 (`boss_act2_duriel`) / 熔炉衣卒尔 (`boss_uber_izual`) + 2 护卫 | 莉莉丝高速毒爪禁疗、督瑞尔圣冰重击、衣卒尔高元素盾 | **100% 必掉 1 枚当前最缺的魔神器官**（按 `horn → eye → brain` 缺口补齐），绝不再开门空发 |
| `uber_tristram` | 混沌崔斯特瑞姆 (`stage_end_uber_tristram`) | 地狱难度；消耗 **魔神三器官各 1**；等级 `88` | **三魔神同场终极战**：超级墨菲斯托 (`boss_act3_mephisto`) + 超级巴尔 (`boss_act5_baal`) + 超级迪亚波罗 (`boss_act4_diablo`) | 超级墨菲斯托常驻 **信念审判 (`-80%` 全抗剥离)** + 三魔神元素齐射 | **首通自选 1 枚未收集契石，其后随机补缺 1 枚**（6 枚集齐后改为必掉 1 枚职业技能圣板）+ 世界石余烬 `+3` |
| `wt3_pinnacle` | 绝望死神圣坛 (`stage_end_reaper_altar`) | 地狱 `WT3` 誓约下；**消耗 3 枚绝望圣印**（保留「无足够印记时可用 `6` 世界石余烬代付」防死锁）；等级 `92` | **连续 2 波**：第 1 波双幽冥死神护卫，第 2 波夺魂死神·玛瑟伊尔 (`boss_pinnacle_reaper`) + 双护卫 | 双元素免疫轮转 + `2.8%/s` 自愈（流血/剧毒减半）+ 高压百分比碎魂斩 | **100% 必掉 1 件天然 `★T0` 超限词缀装** + **1 颗暗金刻面宝珠（未拥有优先）**；仅圣印入场另返 5 余烬，代付全程不产余烬 |
| `world_dclone` *(乱入事件)* | 地表裂隙魔君 (`stage_end_reaper_altar`) | 地狱 `worldEventPct >= 100%` 在线安全波界触发（或工坊强召）；等级 `90` | 强化恐惧魔君 (`boss_act4_diablo`) 单挑 | 红电贯通 + 高火电抗 | 100% 必掉 1 枚高阶圣物（棱彩方尖 / 技能圣板 / 历史未收集的破免契石，全齐排除此项）+ 世界石余烬 `+3`，清零 `worldEventPct = 0` |

### 4.2 特殊遭遇生命周期

| 状态 | 正常推进 | 刷新、重试或失败 |
| --- | --- | --- |
| Idle → Opening | 每场手动确认资格、门票和支付路径；再次校验余额、租约与无在途遭遇 | 未提交不扣票，重复点击不新建第二场 |
| Opening → Active | 扣票与首个检查点一起生效，保存目标、支付方式、波次、随机状态与返回节点 | 已提交只恢复原场，绝不再次扣票 |
| Active → Active | 非末波以波次为键提交普通掉落及下一波检查点 | 从有效检查点继续，不重抽、不回血、不重发 |
| Active → Settling | 末波清完，固化击杀事实、奖励或自选权及计数变更 | 续办结算，不重打首领；仓满或关闭选择框不丢权益 |
| Settling → Committed → Idle | 提交奖励权益及进度后清除活动态，回原节点；无自动续票 | 已提交只恢复展示或未兑付权益 |
| Active → Idle | 主动放弃或阵亡终止，不退票、不发通关保底 | 终止记录优先，硬核死亡不可回滚 |

移除 `shellStage7And8FacadeV4.ts` 开门即发器官或增加 `cowsCleared / ubersSlain / dcloneSlain` 的逻辑。次级红门按器官数量最少优先，同值按 horn → eye → brain，入场锁定目标与对应器官。混沌崔斯特瑞姆按角色历史收集判缺，自然掉落计入，售出、分解不撤销。首通尚缺时生成一次持久自选权，后续随机补缺；全齐改给职业技能圣板，三种情况均另给 3 余烬。死神圣坛圣印不足时才能手选代付，不混付。检查点与领取协议见 [07 §3～4](07_ECONOMY_OFFLINE_AND_TRANSACTION_SPEC.md)。

### 4.3 地表裂隙魔君（独立世界事件）

满进度后在在线普通波结算完、下一波生成前检查；离线只积累，返回后在首个安全边界处理。遇到已激活秘境、未决结算或角色死亡时不覆盖战场。工坊强召与自动入口复用同一遭遇锁，同一触发只能开一场。事件自身不推进进度；胜利提交时发奖、计数并清零一次。失败后的进度保留比例与强召成本待校准，不得默认无限免费强召。

所有特殊遭遇禁止写普通 `waveSample`、离线挑战或离线发放保底。常规离线资格和材料范围以 07 §2 为准。
