# 02｜定向掉落偏置、18 冠名特绿与四大终局秘境规格

**状态**：设计规格冻结。本文定义纯函数 `targetedLootResolverV42.ts` 的掉落偏置契约、18 冠名特绿定点池、G4 宝石与秘境门票增量闭环、4 大终局秘境实体化状态机及工坊 UI 统一裁决。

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
    readonly guaranteedUnownedSunder?: boolean;     // 混沌崔斯特瑞姆 100% 必掉未拥有破免契石（全齐转技能圣板 + 余烬×3）
    readonly guaranteedNaturalT0?: boolean;         // WT3 死神圣坛必掉 1 件天然 ★T0 超限词缀装
    readonly guaranteedUniqueFacet?: boolean;       // WT3 死神圣坛必掉 1 颗暗金刻面宝珠（未拥有优先）
    readonly bonusEmbers?: number;
  };
}
```

---

## 2. 18 件专精特绿（MI）定点掉落闭环

### 2.1 解除“非首领禁掉特绿”硬限制

现行 [lootPipelineV41.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/itemization/lootPipelineV41.ts#L284) 中 `(isBoss || c.rarity !== 'monster_infrequent')` 将全部 18 件特绿锁死在 5 个章节 Boss 池内混抽。V4.2 修改为：
1. **冠名精英波次定点抽样**：当 `lootContextV42.namedMiCatalogIds` 非空（即该路点刷出了对应冠名特绿精英并被击杀）时，先按当前 `difficulty` 与 `alvl` 过滤出合法的绑定 MI 子集（按 01 §1.2 修订后的等级表，全部 18 件 MI 在其 `minDifficulty` 对应路点均 100% 合法，无一被 `minAreaLevel` 截断）。
2. **独立定向加权**：在冠名精英路点清波时，允许非首领战掉落特绿，且命中特绿池时 **`85%` 概率锁定从当前路点 `namedMiCatalogIds`（最多 2 件）中抽选**，`15%` 回落全池；若同一路点绑定 2 件 MI，则按图鉴未点亮 `3:1` 权重倾斜。
3. **章节 Boss 兜底保留**：5 大章节 Boss 仍保留全合法 MI 池的常规掉率（不削弱既有主线体验），但定向刷宝的最高效率明确落在 20 张古路点中的 11 张冠名特绿图。
4. **单图承载均衡**：全 18 件 MI 严格分散在 5 幕共 11 张路点图，**单图最多承载 2 件**（第 4 幕原有 5 件已拆分为 `wp_a4_sanctum_cloister` [4B/5B]、`wp_a4_astral_plains` [3B]、`wp_a4_river` [1B/6B]）。

---

## 3. 增量养成材料闭环与播报补全

### 3.1 复用既有掉落，仅补 3 处真实缺口

如 `00 §1` 所述，[stashAndCombatIntentsV41.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts#L344-L355) **已实装** 24 种圣物（含 6 颗破免契石）、稀有亮金宝珠与 18 颗暗金刻面宝珠的自然掉落。V4.2 不破坏该既有管线及 [test_v41_jewel_relic_lifecycle.mjs](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/scripts/v41/test_v41_jewel_relic_lifecycle.mjs)，只做 4 项增量补全：

1. **路点偏置接入材料检定**：
   - 将 `stashAndCombatIntentsV41.ts:324-362` 的固定分段概率升级为按 `specialtyBias` 动态加权的规范化区间：
     - 女伯爵（`wp_a1_countess`）：`runeMult = 2.4` + 独立第 2 次符文抽样（范围 `R01–R18`）；
     - 剥皮腐沼（`wp_a3_flayer_mire`）：`gemMult = 2.5` + 地狱启用 `allowG4Gem`；
     - 神秘避难所（`wp_a2_arcane`）与星界断层（`wp_a4_astral_plains`）：分别放大 `jewelWeightMult = 1.8` / `facetWeightMult = 2.6`；
     - 先祖密林（`wp_a1_crypt`）、崔凡克（`wp_a3_travincal`）、影宗哨站（`wp_a3_kurast_outpost`）、尼拉塞克（`wp_a5_nihlathak`）：按 `relicWeightMult` 与 `relicFilter` 定向倾斜对应圣物子池；
     - 恐怖地带（TZ）日常挂机：地狱 TZ 保持破免契石自然野生掉率（在圣物池中受 `endgame` 开放，约 `~2.5%` 有效波次期望），红门提供 `100%` 确定性保底。
2. **补齐 G4 完美宝石自然掉落**：
   - 在 [stashAndCombatIntentsV41.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts#L358) 中，当 `difficulty ∈ { 'hell', 'torment' }` 且 `alvl >= 80`（或 `specialtyBias.allowG4Gem === true`）时，宝石品阶抽样开放 `G4`（常规地狱 80+ 图 `25%` 出 `G4` / `75%` 出 `G3`；剥皮腐沼地狱 `45%` 出 `G4`），既不冲击 3→1 合成玩法，又打通终局直掉闭环。
3. **补齐红门三钥、四色魔神精华与绝望圣印实战产出（地狱专属）**：
   - 在 `zoneEcologyAndRealmsV42.ts` 的清波回调中按确定性 RNG 结算并立即 `syncLedgerScopesAndSave()`：
     - **恐惧之钥**（`keys.terror`）：地狱 `wp_a1_countess` 击杀女伯爵 `12%`（受 `playersCount` 加成至最高 `20%`）；
     - **憎恨之钥**（`keys.hate`）：地狱 `wp_a2_arcane` 击杀召唤者 `12%`（最高 `20%`）；
     - **毁灭之钥**（`keys.destruction`）：地狱 `wp_a5_nihlathak` 击杀尼拉塞克 `14%`（最高 `22%`）；
     - **四色魔神精华**：地狱击杀安达利尔（`twisted`）、督瑞尔（`charged`）、迪亚波罗（`burning`）、巴尔（`festering`）各 `25%` 掉落；
     - **绝望圣印**（`despairSigils`）：地狱 `WT3` 誓约下击杀任意 85 级路点精英/魔神 `10% × oath.wsBonusMult`（即 `20%`）掉落；
     - **世界事件进度**（`worldEventPct`）：地狱清波每波 `+2%`（Boss `+5%`），满 `100%` 自动触发地表魔君乱入遭遇（并保留工坊强召入口）。
4. **补齐圣物与宝珠的战斗日志与舞台光柱播报**：
   - 修复 [v41SingleSourceBridgeV4.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts#L448-L462) `commitWave` 的盲区：对比事务前后 `wallet.relics` 与 `wallet.jewels` 长度差，新增圣物（尤其是破免契石、技能圣板）与暗金刻面宝珠/亮金宝珠时，同步推送 `pushLog`、触发 `StageBridge.spawnLootBeam` 与对应音效。

---

## 4. 四大终局秘境实体化与工坊 UI 统一裁决

### 4.1 统一门票、波次与奖励表（彻底解决草案与现行工坊 UI 冲突）

现行 [workshopWorkspaceController.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/ui-shell/controllers/workshopWorkspaceController.ts#L2969-L3125) 残留了 V3 时代的文案（火炬/毁灭小护符/夺魂圣匣/Lv.115/1 枚印记），与 V4.1 圣物体系及 `Stage7Runtime` 代码冲突。V4.2 冻结以下**唯一权威口径**，`Stage7Runtime`、`zoneEcologyAndRealmsV42.ts` 与 `workshopWorkspaceController.ts` 三端强制同步：

| 秘境 ID (`realmKind`) | 名称与舞台键 | 解锁条件与门票（唯一裁决） | 怪物与波次编成 | 战场核心机制 | 通关必掉保底（仅清关发放） |
| --- | --- | --- | --- | --- | --- |
| `secret_cow` | 秘密奶牛牧场 (`stage_end_secret_cow`) | 通关当前难度 D15 巴尔；**消耗 `15,000` 金币**（防无限零成本刷白装，且与现行 UI 一致）；等级 `32 / 61 / 84` | **连续 3 波**：前 2 波每波 **8 只** `mob_hell_cow`，第 3 波 7 只 `mob_hell_cow` + 首领 `boss_cow_king`（雷霆奶牛之王） | 高密度近战集群、极低元素抗（15%）、奶牛王固定附 `lightning_enchanted` 闪电强化 | 压低蓝黄染色率，**2～6 孔灰白符语底材 `×3.0`** + 符文/宝石群落连爆 |
| `mini_uber` | 次级红门三魔窟 (`stage_end_uber_tristram`) | 地狱难度；消耗 **恐惧 + 憎恨 + 毁灭三钥各 1**（保留工坊 15 粉尘凝练三钥作为防卡死兜底）；等级 `86` | **单场首领战**，按当前缺失器官轮换不重复：主母莉莉丝 (`boss_uber_lilith`) / 寒冰督瑞尔 (`boss_act2_duriel`) / 熔炉衣卒尔 (`boss_uber_izual`) + 2 护卫 | 莉莉丝高速毒爪禁疗、督瑞尔圣冰重击、衣卒尔高元素盾 | **100% 必掉 1 枚当前最缺的魔神器官**（按 `horn → eye → brain` 缺口补齐），绝不再开门空发 |
| `uber_tristram` | 混沌崔斯特瑞姆 (`stage_end_uber_tristram`) | 地狱难度；消耗 **魔神三器官各 1**；等级 `88` | **三魔神同场终极战**：超级墨菲斯托 (`boss_act3_mephisto`) + 超级巴尔 (`boss_act5_baal`) + 超级迪亚波罗 (`boss_act4_diablo`) | 超级墨菲斯托常驻 **信念审判 (`-80%` 全抗剥离)** + 三魔神元素齐射 | **100% 必掉 1 枚未拥有的【六系破免契石】**（6 枚集齐后改为必掉 1 枚职业技能圣板）+ 世界石余烬 `+3` |
| `wt3_pinnacle` | 绝望死神圣坛 (`stage_end_reaper_altar`) | 地狱 `WT3` 誓约下；**消耗 3 枚绝望圣印**（保留「无足够印记时可用 `6` 世界石余烬代付」防死锁）；等级 `92` | **连续 2 波**：第 1 波双幽冥死神护卫，第 2 波夺魂死神·玛瑟伊尔 (`boss_pinnacle_reaper`) + 双护卫 | 双元素免疫轮转 + `2.8%/s` 自愈（流血/剧毒减半）+ 高压百分比碎魂斩 | **100% 必掉 1 件天然 `★T0` 超限词缀装** + **1 颗暗金刻面宝珠（未拥有优先）** + 世界石余烬 `+5` |
| `world_dclone` *(乱入事件)* | 地表裂隙魔君 (`stage_end_reaper_altar`) | 地狱 `worldEventPct >= 100%` 自动在当前波乱入（或工坊强召）；等级 `90` | 强化恐惧魔君 (`boss_act4_diablo`) 单挑 | 红电贯通 + 高火电抗 | 100% 必掉 1 枚高阶圣物（棱彩方尖 / 技能圣板 / 未拥有破免契石）+ 世界石余烬 `+3`，清零 `worldEventPct = 0` |

### 4.2 秘境生命周期状态机（彻底修复死锁与空发 bug）

```mermaid
stateDiagram-v2
  [*] --> Idle: activeSpecialEncounter = null
  Idle --> Active: 用户点击开启 / DClone 100% 触发\n校验资格与门票 -> 扣除门票 -> 写入 {kind, waveIdx:1, totalWaves, targetBossId}\n-> spawnZoneWaveV4()
  Active --> Active: 清完非末波 -> 发放常规波次掉落 -> waveIdx++ -> spawnZoneWaveV4()
  Active --> Settling: 清完末波（击杀关底首领）
  Settling --> Idle: 原子发放保底奖励（V4.1 CAS + 器官/计数）\n-> activeSpecialEncounter = null\n-> 切回原路点/远征节点并刷新 UI
  Active --> Idle: 角色阵亡撤退 / 手动回城放弃 / 刷新重载\n-> activeSpecialEncounter = null（不退门票、不发保底）
```

**关键保护条款**：
1. **彻底移除旧空发逻辑**：删除 [shellStage7And8FacadeV4.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/hostSession/shellStage7And8FacadeV4.ts#L147) 开门即 `organs.horn += 1`、L104 开门即 `cowsCleared += 1`、L161 开门即 `ubersSlain += 1`、L169 开门即 `dcloneSlain += 1` 的错误逻辑；全部移至 `Settling` 阶段在真正击杀关底后原子执行。
2. **禁止秘境离线结算与采样污染**：当 `Stage7Runtime.activeSpecialEncounter !== null` 时，`recordClearedWaveV4` 跳过写入 `sl.waveSample`，`accrueOfflineSecondsFromClockGap` 与 `settleOfflineSecondsIntoV41DetailedV4` 强制按秘境外的 `node` 结算，杜绝卡红门离线白嫖破免契石。
3. **离线结算同步路点偏置**：在普通远征与 20 路点模式下，`sl.waveSample` 新增可选字段 `waypointId?: string` 与 `tormentTier?: number`；[v41OfflineClaimCoordinatorV4.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts#L232-L240) 构造 `pace` 时按当前路点构建同一 `lootContextV42` 与越级经验效率，使离线挂机与在线挂机的地图靶向收益完全一致。
