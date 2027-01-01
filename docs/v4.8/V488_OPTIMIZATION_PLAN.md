# 《永暮》v4.8.8 优化与缺陷修复计划

**基线版本：** `v4.8.7`（`main` 分支，基线提交 `be7fa421004c19005fd3371d3ba51edcf5d3539d`）

**文档用途：** 汇总全仓四层代码深度审查确认的 24 项具体缺陷（18 项主问题 + 6 项次要问题），按风险与模块依赖拆分为 5 个独立实施批次（B1～B5），可独立交付给任意开发/验收会话推进，不依赖原对话上下文。

**核心原则：**
- 不新增无关玩法，不做无收益重构，优先消灭数据丢失、硬核规则绕过、实战数值错乱与并发竞态。
- 严格遵守 V4 工程门禁：`src/core-sim/v4/` 禁止 DOM / 系统时间 / 非确定性随机；单文件体积（≤24 KB）与单函数长度（≤90 行）须持续通过 `npm run check:v4-hygiene`。
- 保护普通域 / 专家域双域隔离、历史存档兼容性、物品守恒及离线领取回执幂等性；每项缺陷先补失败反例测试再修复。

---

## 1. 实施看板

| 状态 | 批次 | 主题范围 | 优先级 | 包含条目 | 核心目标 |
|---|---|---|---|---|---|
| 已完成 | B1 | 战斗数值、配装同步与硬核死亡规则 | P0 | `#1`, `#2`, `#3`, `#7`, `#9`, `#16` | 修正 100× 单位错配、属性无限叠加、专家永死绕过、软核同归于尽误清波、共鸣/传承丢失与护盾/蓝量守恒 |
| 已完成 | B2 | 存储持久化、共享仓安全与跨标签页抢锁 | P0 | `#4`, `#5`, `#11`, `#17`, `#20` | 封堵共享仓误清空、Tauri 指针损坏静默回滚旧档、跨页接管丢波、专家安全预检绕过与 IDB 毒化 |
| 已完成 | B3 | 难度切换、导航、秘境锁、祭坛与离线同步 | P0 | `#6`, `#8`, `#10`, `#12`, `#13`, `#21` | 修复切难度残余折磨层、W02 必败、波次覆盖新导航、删角锁死域秘境、离线升级不同步与秘境退出残留 |
| 已完成 | B4 | WebGL 容错、建角并发与键盘弹窗交互 | P1 | `#14`, `#15`, `#18`, `#19` | 修复 WebGL 丢失黑屏、建角双点/孤儿槽、Esc/Space 冒泡与弹窗热键穿透、统计缓存同步陈旧 |
| 已完成 | B5 | 音频预算与边缘渲染定时器清理 | P2 | `#22`, `#23`, `#24` | 修复减动态篝火漏绘、挂起 AudioContext 占满预算与跨页挂起残留定时器 |

---

## 2. 分批优化明细

### B1｜战斗数值、配装同步与硬核死亡规则（P0）

#### #1 · 实战 DoT 减免与抗诅咒 100× 单位错配（1% 即锁满 65% 上限）
- **位置：**
  - `src/core-sim/v4/hostSession/enemyThreatLiveRuntimeV46.ts:177-181`
  - `src/core-sim/v4/masteries/secondaryAndKeystone/secondaryRuntimeBridge.ts:202-205`
  - `src/core-sim/v4/masteries/secondaryAndKeystone/triMasterySecondaryV46.ts:130`
  - `src/core-sim/v4/hostSession/enemyStackedDotsAndAffixesV46.ts:190-198`
- **现象与根因：** `world.hero.masteryDotMitigationPct` 与 `curseResistPct` 存的是 `0..100` 百分点（如 `6`、`18`），而 `enemyThreatLiveRuntimeV46.ts` 回退读取后直接传给期望 `0..0.65` / `0..0.70` 小数比例的解算器（且 `v46_mastery_dot_mitigation` 从未被写入，始终走回退分支）。任意角色带 ≥1% 专精 DoT 减免（`1.0 >= 0.65`）即立刻钳制到满额 65% 全局 DoT 减伤；抗诅咒同理，且 `st?.v46_curse_resist ?? hAny.curseResistPct` 在装备抗诅咒为 `0` 时会吞掉专精抗诅咒。
- **修复方案：** 在 `enemyThreatLiveRuntimeV46.ts` 读取 `hAny.masteryDotMitigationPct` 与 `hAny.curseResistPct` 时统一除以 `100`，并与装备对应字段做加法合并后再由下游统一封顶。

#### #2 · 每次存档提交 / 配装同步无限叠加 3 项共鸣防御属性
- **位置：**
  - `src/core-sim/v4/itemization/loadoutConservationV41.ts:104-160`
  - `src/core-sim/v4/masteries/secondaryAndKeystone/secondaryRuntimeBridge.ts:202-207, 263-277`
  - `src/core-sim/v4/hostSession/v4WorldHeroSyncV43.ts:165-211`
- **现象与根因：** `applyCompiledLoadoutWithConservationV41` 与 `syncWorldHeroFromV41Snapshot` 调用 `applyResonancePassivesToWorldHeroV44(world, true)` 前未重置 `h.masteryDotMitigationPct`、`h.curseResistPct`、`h.debuffedEnemyDmgRedRatioV46`；而 `resetBaselineFromCurrent === true` 跳过了旧增量回退，导致初始化即叠 2×，之后每次 `commitIntent`（清波、锁装、排序、锻造）再叠 +1× 直至撞上限。
- **修复方案：** 在调用 `applyResonancePassivesToWorldHeroV44(world, true)` 前显式归零上述 3 个字段（或在 `resetBaselineFromCurrent` 分支扣减 `prevDeltas` 对应增量）。

#### #3 · 专家模式永久死亡绕过：5B 圣骑（`DefenseReaction` 基石）在 0 HP 致命受击后 40% 概率复活
- **位置：**
  - `src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4.ts:247-250`
  - `src/core-sim/v4/runtime/frameAilmentAndDefenseV43.ts:294-308`
- **现象与根因：** 未格挡致命击将 `c.hero.hp` 扣至 `0` 后，`applyEnemyHitToHeroV42` 未检查 `c.hero.hp > 0` 即按 40% 概率调用 `applyLiveReaction(..., 'on_block')`；`resolveDefenseReactionV4` 中 `5B` 的反击回血也不检查 `w.hero.life > 0`，直接回血并写回 `c.hero.hp > 0`，跳过本帧 `if (c.hero.hp <= 0)` 死亡结算。
- **修复方案：** `applyEnemyHitToHeroV42` 触发 `applyLiveReaction` 前校验 `c.hero.hp > 0`；`resolveDefenseReactionV4` 中 `w.hero.life += heal` 前校验 `w.hero.life > 0`。

#### #7 · 普通域角色死于熔火爆炸或与最后一只怪同归于尽时，仍结算清波奖励
- **位置：**
  - `src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4.ts:368-380`
  - `src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts:475-491`
- **现象与根因：** 软核角色在最后一只怪死亡同帧或熔火余烬 25F 爆炸中阵亡时，`stepEnemyCounterAndPotionsV4` 触发圣光庇护清空死后事件并回满血，但末尾返回 `false`（未中止本帧），执行穿透到 `handleWaveClearedAndCruise`，在同一帧发放经验、掉落并推进节点/解锁难度。
- **修复方案：** 软核阵亡分支末尾改为 `return true;`，由下一帧重新生成波次。

#### #9 · 共鸣/转化 `combatEffects` 被覆写清零；三专精被动传承配装刷新后失效或错算
- **位置：**
  - `src/core-sim/v4/itemization/loadoutConservationV41.ts:34-37, 158-167`
  - `src/core-sim/v4/hostSession/v4WorldHeroSyncV43.ts:211-216`
  - `src/core-sim/v4/masteries/secondaryAndKeystone/triMasterySecondaryV46.ts:70-136`
- **现象与根因：**
  1. `applyResonancePassivesToWorldHeroV44` 先将共鸣/转化的 `ailmentMagnitudePct`、`projectileSpeedPct`、`dualAilmentReactionPct` 写入 `h.combatEffects`，随后 `syncEquipmentEffectsV41` 直接 `h.combatEffects = snapshot.combatEffects` 将其覆盖清除。
  2. `refreshInheritanceGearBonusesV4` 调用 `attachTriMasteryInheritanceOnInitV46(w, pools, true)` 未把 `refreshGear` 透传给幂等辅助函数：装备快照覆盖基础属性后差值算得 `0`，导致 `5c_inh_wrath_aura` 电点伤与 `6c_inh_fade_ward` 四抗被抹为 `0`，`5c_inh_cleansing_aura` 生命回复被重复扣除。
- **修复方案：** 先执行 `syncEquipmentEffectsV41`（或在共鸣前赋 `h.combatEffects = snapshot.combatEffects`）再调用 `applyResonancePassivesToWorldHeroV44`；将 `refreshGear` 透传给两个幂等函数，刷新时对已被 `snapshot` 重置字段将 `prev` 视为 `0`。

#### #16 · 非光环构筑卸下蓝量装后 `mana > maxMana`；`5C` 圣歌护盾受击不扣减导致到期倒扣其他护盾
- **位置：**
  - `src/core-sim/v4/itemization/loadoutConservationV41.ts:117-166`
  - `src/core-sim/v4/masteries/triMasteryStatusHelpersV46.ts:273-279`
  - `src/core-sim/v4/runtime/frameAilmentAndDefenseV43.ts:386-399`
  - `src/core-sim/v4/masteries/c5_paladin/hymnAura5C.ts:119-125, 201-210`
- **现象与根因：** `applyCompiledLoadoutWithConservationV41` 钳制了 `h.life` 与 `h.reservedMana`，但未对 `!managedResv`（及 `rTotal <= 0` 早退分支）钳制 `h.mana`，导致 `world`/`session` 出现 `mana > maxMana` 与 CAS 快照分叉。另 `stepEnemyPressureAttacksV4` 扣减护盾时未同步扣减 `w.hero.hymnHeroShieldBonusV46`，导致到期或续盾时把原满额数值从冰霜/战术等其他护盾中倒扣。
- **修复方案：** 在 `loadoutConservationV41.ts:166` 及 `recomputeHeroManaReservationV46` 补加 `h.mana = Math.min(h.mana, Math.max(0, h.maxMana - (h.reservedMana ?? 0)))`；在 `frameAilmentAndDefenseV43.ts:386-399` 按吸收量扣减 `hymnHeroShieldBonusV46`。

---

### B2｜存储持久化、共享仓安全与跨标签页抢锁（P0）

#### #4 · 预瘦身共享仓指针 CAS 提交哈希不匹配时静默清空整域共享仓库
- **位置：** `src/storage-adapter/v41/domainVaultV43.ts:371-394`
- **现象与根因：** 当 `isPreSlimmedVaultPointerDraftV43(effectiveDraft)` 为真且当前共享仓 `itemsSha256 !== effectiveDraft.vaultSha256` 时，`preSlimStashOverride` 仍为 `undefined`，`stripInlineStashToSlimDraftV43` 回退为空数组 `[]` 并返回 `COMMITTED`，直接覆盖清空整域共享仓。
- **修复方案：** 在该分支检查 `curV.status === 'READONLY_RECOVERY'` 返回恢复拦截；若 `curV.status !== 'OK' || !curV.vault || curV.vault.itemsSha256 !== effectiveDraft.vaultSha256`，立即拒绝提交并返回 `INVALID_ENVELOPE` / `VAULT_POINTER_MISMATCH`。

#### #5 · Tauri FS 适配器指针损坏静默回滚旧档；Tauri/小游戏共享仓无锁且先翻共享仓后写槽位
- **位置：**
  - `src/storage-adapter/v41/tauriAndMiniGameV41Adapter.ts:88-164, 245-266`
  - `src/storage-adapter/v4/tauriFsV4Adapter.ts:78-92`
- **现象与根因：**
  1. `pointer.json` 损坏抛解析错时 `catch` 硬编码 `activeBank = 'A'`，当最新档位于 `bank_B` 时直接加载旧 `bank_A` 并在下次写入覆盖销毁 `bank_B`。
  2. `commitSlotCas` 仅锁槽位目录未锁共享仓目录（`restoreVerifiedBackup` 无锁），且先翻共享仓指针再写槽位；槽位写入失败时共享仓已变更，破坏物品守恒。
- **修复方案：** 解析失败保持 `activeBank = null` 进入 `READONLY_RECOVERY`；按固定顺序（先共享仓后槽位）加锁；先落数据页再翻指针，槽位落盘异常时回滚共享仓指针。

#### #11 · 跨标签页接管丢弃待刷合并波次；专家模式古路点/秘境波次间隙绕过接管预检
- **位置：**
  - `src/storage-adapter/v41/tabLeaseCoordinatorV41.ts:449-455`
  - `src/ui-shell/controllers/v41TabLeaseUiController.ts:140-189`
  - `src/storage-adapter/v41/tabLeaseWriteGuardV41.ts:114-118`
- **现象与根因：**
  1. `onWireRequest` 先设 `owner.setPhase('SAVING')` 再执行排空，导致待刷合并波次调用 `registerOperation` 时因处于 `SAVING` 返回 `null` 并静默 `abortWave()`，丢失掉落与经验。
  2. `evaluateTakeoverPrecheckV41` 将 `sl.currentNodeId === 'd0_camp'` 直接视为安全营地，但切到古路点或终局秘境后 `currentNodeId` 仍保持 `'d0_camp'`，波次间隙 `liveEnemies === 0` 时放行专家模式接管。
- **修复方案：** 在切 `SAVING` 前先 flush 合并波次（或在清波入队时预注册句柄）；`inCamp` 显式排除 `sl.battleTrackMode === 'waypoint'` 及 `hasLiveRealmV42()` / `Stage7Runtime.activeSpecialEncounter`。

#### #17 · IndexedDB 异常后永久毒化 `dbPromise`；`readArchiveSnapshotV42` 指针损坏时静默导出旧 `bankB`
- **位置：**
  - `src/storage-adapter/v41/memoryAndIdbV41Adapter.ts:226-239`
  - `src/storage-adapter/v4/indexedDbV4Adapter.ts:41-99`
  - `src/storage-adapter/v41/archiveSnapshotV42.ts:24-43`
- **现象与根因：** `openDb()` 缓存的 `this.dbPromise` 在 `onerror`/`onblocked`/`onclose`/`onversionchange` 时从不重置，导致单次异常或移动端后台回收后重试按钮永久失败（V4 后端 `runRead`/`runReadWrite` 回调同步抛错还会导致 Promise 永久挂起）；`readArchiveSnapshotV42` 使用 `activeBank === 'A' ? bankA : bankB`，指针为 `null`/非法值时静默读出旧 `bankB`。
- **修复方案：** 在错误/关闭回调重置 `this.dbPromise = null`，为 V4 `runRead`/`runReadWrite` 补 `try/catch`；`readArchiveSnapshotV42` 显式校验 `activeBank === 'A' || activeBank === 'B'`，非法直接报错。

#### #20 · `applyIntent` / `saveRollingBuffer` 在 `SAVING` 阶段未校验显式写上下文
- **位置：**
  - `src/storage-adapter/v41/tabLeaseWriteGuardV41.ts:87-112, 287-293`
  - `src/storage-adapter/index.ts:177-196`
- **现象与根因：** `applyIntent` 与 `saveRollingBuffer` 调 `assertWriteAllowed`/`trackWrite` 未传 `capturedCtx` 也未走 `canCommitCas`，在 `SAVING` 阶段有其他任务处于 `finalSaveDepth > 0 || activeDrainContextIds.size > 0` 时可借用其环境写权限。
- **修复方案：** 透传 `TabLeaseWriteContextV41`，在 `SAVING` 阶段统一执行与 `commitSlotCas` 一致的 `canCommitCas(ctx)` 严格校验。

---

### B3｜难度切换、导航、秘境锁、祭坛与离线同步（P0）

#### #6 · 从地狱 WT1–3 切回普通/噩梦未清零 `hellTormentTier`，导致 V4.1 被同步成 `'torment'`
- **位置：**
  - `src/core-sim/v4/hostSession/shellZoneXpInfoV42.ts:164-194`
  - `src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts:314-322`
- **现象与根因：** 切离地狱难度时未清零 `sl.hellTormentTier`，而 `v41SingleSourceBridgeV4.ts` 优先检查 `(sl.hellTormentTier || 0) >= 1` 映射成 `'torment'`，使普通/噩梦吃满 `-120%` 抗性惩罚，且 `freezeOfflinePlanV42` 因难度不匹配抛出 `INVALID_OFFLINE_SOURCE`。
- **修复方案：** 映射 `'torment'` 必须以 `sl.difficulty === 'hell'` 为前提；`executeSwitchSlotDifficultyV43` 切离地狱时重置 `sl.hellTormentTier = 0`。

#### #8 · W02「重洗数值」在所有 W03 手工橙装上必报 `NO_REROLLABLE_VALUE`
- **位置：** `src/core-sim/v4/itemization/workshopForgeAndSocketsV41.ts:206-214`
- **现象与根因：** W03 手工橙装 `affixes[0]` 是非标准固定词缀 `v41_w03_fixed_<gemColor>`。祭坛报价跳过非标准词缀显示 `ok: true`，但执行 W02 未传 `targetAffixId` 时 `findIndex` 漏判 `Boolean(getAffixFamilyByIdV41(a.affixId))`，固定命中 `affixes[0]` 后失败。
- **修复方案：** 将默认查找条件改为 `a.affixId !== item.naturalT0AffixId && Boolean(getAffixFamilyByIdV41(a.affixId))`。

#### #10 · 在途在线波次结算覆盖后续回城、切路点或切难度导航与新难度 DAG
- **位置：**
  - `src/core-sim/v4/hostSession/onlineWaveProgressV45.ts:2-51`
  - `src/core-sim/v4/hostSession/onlineWaveSettlementV42.ts:214-240`
  - `src/core-sim/v4/hostSession/shellZoneXpInfoV42.ts:24-27`
  - `src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4.ts:192`
- **现象与根因：** `prepareHostNavigationTurnV43` 仅触发 flush 而不等异步波次落盘；导航修改位置/重建新难度 DAG 后，滞后落盘的 `wave.after(clonedSlot)`（或中止时的 `chain.before(sl)`）会将旧位置与旧 `dagNodes[i].cleared` 写回磁盘/内存。
- **修复方案：** 给槽位维护单调递增的导航版本号（`navEpoch`），在 `captureWaveProgressV45` 记录捕获时版本号；若落盘或回滚时版本号已变，跳过位置与 `dagNodes` 投影/回滚（或在导航入口阻塞/等待在途波次排空）。

#### #12 · 删除处于秘境中的角色后，域级 `activeEncounterTxV42` 锁永不释放
- **位置：**
  - `src/core-sim/v4/hostSession/realmEncounterTransactionV42.ts:41-47`
  - `src/core-sim/v4/hostSession/realmLiveRuntimeV42.ts:84, 154-168, 202`
  - `src/core-sim/v4/hostSession/shellChronicleStateSyncV4.ts:302-345`
- **现象与根因：** 删除处于秘境中的角色 A 不清理域级 `activeEncounterTxV42`，同域角色 B 永远被 `ACTIVE_ENCOUNTER_IN_PROGRESS` / `OFFLINE_SOURCE_UNAVAILABLE` 锁死；且 `liveRealmQuoteV42` 未检查域级锁，切换角色后世界事件 100% 自动触发地表暗黑直接抛错进入 `blockedScopes` 冻住战斗。
- **修复方案：** 删角时清理匹配该角色的 `activeEncounterTxV42` 与 `realmCharactersV42[id]`；`liveRealmQuoteV42` 将 `Boolean(cr?.getActiveRealmObj?.()?.activeEncounterTxV42)` 纳入阻塞判断。

#### #13 · V4.2 离线升级后未同步 `v41.build.level`
- **位置：**
  - `src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts:373-411`
  - `src/core-sim/v4/hostSession/offlineWaveSettlementV42.ts:61-65`
- **现象与根因：** V4.2 离线领取更新了宿主 `slot.level` 和 `liveWorld`，漏调 `syncV41HeroProgressionFromHostSlotV4(slot)`，导致 `v41.getSession().build.level` 停在旧等级，无法穿戴离线期间掉落的新等级装备且随从属性滞后。
- **修复方案：** 在 `applySettledReceiptToHostV41` 的 V4.2 分支检测 `sl && v41.getSession().build.level !== sl.level` 时调用 `syncV41HeroProgressionFromHostSlotV4(sl)`。

#### #21 · 秘境退出或重载后放弃/结算未清理残留波次与异常状态
- **位置：**
  - `src/core-sim/v4/hostSession/realmLiveRuntimeV42.ts:130-144`
  - `src/core-sim/v4/hostSession/liveDefenseTacticalHelpersV46.ts:75-118`
- **现象与根因：** 秘境退出返回营地只清空 `enemies = []`，残留 `activeWaveV42`（`sourceKind: 'realm'`）、`activeDisplayV42`、`activeSpawnedWaveV42` 与 `enemyStatusV42`；且重载后 `restoredScope` 为空时直接从祭坛放弃/结算会跳过终态清理。
- **修复方案：** `publishRealmV42` 在遭遇从激活转为 `null` 或当前为 `sourceKind === 'realm'` 时强制执行清理，返营时一并重置上述波次与异常状态字段及软核满血。

---

### B4｜WebGL 容错、建角并发与键盘弹窗交互（P1）

#### #14 · WebGL 上下文丢失后 HD-2D 舞台永久黑屏
- **位置：** `src/render-stage/stageBridge.ts:3721-3795, 4340-4398`
- **现象与根因：** 未监听离屏 WebGL 画布的 `webglcontextlost`/`webglcontextrestored`，合成时未检查 `gl.isContextLost()`，上下文丢失后永久贴出黑屏缓冲而不回退 2D 合成。
- **修复方案：** 监听上下文丢失/恢复并置空 `this._glState = null`；`compositeHd2dToScreen` 增加 `&& !glSt.gl.isContextLost()` 判断。

#### #15 · `#btnV41CreateFreshHero` 缺互斥锁与 CAS 失败回滚
- **位置：** `src/ui-shell/controllers/v41SanctuaryController.ts:1505-1575`
- **现象与根因：** 未守卫 `isV41SanctuaryMutationInFlight()`、未增减 `_uninterruptibleMutationDepth`，且先改宿主槽位列表再提交 CAS，双击会建重复角色槽、允许跨页接管打断、CAS 失败后残留孤儿槽位。
- **修复方案：** 补齐互斥锁与 `try/finally` 深度计数；CAS 失败时回滚已创建的宿主槽位（或先提交 CAS 再挂宿主槽位）。

#### #18 · `Escape` / `Space` 事件冒泡与多弹窗未屏蔽全局战斗热键
- **位置：**
  - `src/ui-shell/controllers/eventRouter.ts:967-979, 1346-1357, 1519-1595`
  - `src/ui-shell/controllers/ceremonyAndStageUiController.ts:1199-1203, 1944-2185`
  - `src/ui-shell/controllers/hoverTooltipController.ts:1044-1047`
- **现象与根因：**
  1. 多处 `Escape` 监听消费后未调 `e.stopPropagation()`，导致篝火向导退步变关窗、双层弹窗连环关闭、搜索框失焦连带退页。
  2. 圣杯卡片聚焦按 `Space` 未阻断冒泡，同时触发全局战斗暂停。
  3. `#v4TownRespecConfirmModal`、`#v44ActionModalRoot`、`#v44SecSwitchDiffModal`、`#wipeAllChronicleModal`、`#campfireArchiveManageModal`、`#mobileTouchTooltipModal` 打开时未拦截 `window` 战斗热键。
- **修复方案：** 消费 `Escape`/`Space` 的局部监听补 `e.stopPropagation()`；全局热键统一检查 `[role="dialog"][aria-modal="true"]:not(.hidden)` 及上述弹窗 ID，并对 `BUTTON`/`A`/`[role="button"]` 聚焦时的 `Space` 跳过暂停。

#### #19 · `getHeroAggregatedStats()` / `getMercAggregatedStats()` 缓存键漏掉同步加点与战中状态
- **位置：**
  - `src/core-sim/formulas/statsAndPierce.ts:1069-1109, 1565-1580, 1709`
  - `src/core-sim/formulas/buildSynergyEngine.ts:1197, 1247, 1387, 1455`
- **现象与根因：** V4.1 缓存键漏掉 `sl.charBuild` 就地加点、`sl.questRewards`、`sl.ironGolem`、`Game.grail`、`Stage6Runtime.placedCharms` 与 `mercChillingArmorTicks`，`buildSynergyEngine` 同步修改配点后立刻查询统计会命中旧缓存。
- **修复方案：** 在 `computeStatsCombatBuffKeyV43()` 纳入上述字段（或单调递增加点版本号）并提供显式失效函数在就地变更后调用。

---

### B5｜音频预算与边缘渲染定时器清理（P2）

#### #22 · 篝火大厅减动态静态签名漏计 `primal_druid` Canvas 立绘与第 1 幕背景图
- **位置：**
  - `src/ui-shell/controllers/codexAndBuildController.ts:1494-1507`
  - `src/render-stage/stageBridge.ts:547-562`
- **现象与根因：** `primal_druid` 水平翻转后变为 `HTMLCanvasElement`（无 `.complete`/`.naturalWidth`），且静态签名未包含第 1 幕背景图，慢网下 `campfireReducedMotion` 开启后可能跳过重绘导致缺立绘或纯黑底。
- **修复方案：** `readyUnits` 同时识别 Canvas 立绘，并将对应 `stageBank['1']` 就绪态纳入 `staticSig`。

#### #23 · `AudioContext` 处于 `suspended` 时占满 24 节点瞬态预算并在恢复时集中炸响
- **位置：** `src/render-stage/audio/soundFx.ts:133-199`
- **现象与根因：** `playTone` / `playNoiseBurst` 未检查 `this.ctx.state === 'running'`，挂起期间仍创建节点并计入 `activeTransientNodeCountV48`，`ended` 不触发导致占满上限，首次交互 `resume()` 时同时爆音；`playTone` 清理时亦漏 `flt.disconnect()`。
- **修复方案：** `this.ctx.state !== 'running'` 时直接早退；补齐滤波/增益节点 `disconnect()`。

#### #24 · 跨标签页接管挂起旧页时残留 `campfireRaf` 与立绘重试定时器
- **位置：**
  - `src/ui-shell/controllers/v41TabLeaseUiController.ts:79-96`
  - `src/ui-shell/controllers/codexAndBuildController.ts:1471-1481`
  - `src/render-stage/stageBridge.ts:2352-2361`
- **现象与根因：** 接管挂起时未取消 `SanctuaryBuildAndCodex.campfireRaf`（且 `tickDraw` 未判 `isTabLeaseActiveForClocks()`），`stopLoopForTabLease()` 亦未调用 `_cancelSpriteRetry()`。
- **修复方案：** 在 `stopLoopForTabLease()` 调用 `_cancelSpriteRetry()`，在 `stopAllGameClocksForLease()` 取消 `campfireRaf` 并在 `tickDraw` 加租约守卫。

---

## 3. 回归验证矩阵

每完成一个批次，须先执行基础门禁与构建，再跑对应专项验证脚本：

```sh
# 通用必跑门禁
npm run check:v4-hygiene
npm run typecheck
npm run build
npm run build:singlefile

# B1（战斗数值、共鸣/传承、硬核死亡与护盾蓝量）
node scripts/v42/test_v42_0_6_waves_and_combat.mjs
node scripts/v41/test_v41_live_rescue_regression.mjs
node scripts/v48/test_v48_07_m03_triggers_and_defense.mjs
node scripts/v48/test_v48_14_m03_cleanse_and_riposte.mjs
node scripts/v48/test_v48_spend_and_hymn.mjs

# B2（存储持久化、共享仓、跨标签页抢锁与专家预检）
npm run test:v41-tab-lease
npm run test:v41-browser-lease
node scripts/v43/test_v43_18_performance_vault_and_preempt.mjs
node scripts/v43/test_v43_21_item_conservation_regression.mjs

# B3（难度、导航、祭坛 W02、秘境与离线升级）
npm run test:v41-offline-claim
npm run test:v42-p4
node scripts/v47/verify_v47_m05_browser_f2_f6_loops.mjs
node scripts/v42/test_v42_15_live_integration.mjs
node scripts/v42/test_v42_16_hardcore.mjs

# B4 & B5（舞台渲染、WebGL、建角、弹窗键盘、篝火与压测）
node scripts/v48/verify_v48_battle_hud_soak.mjs 15
node scripts/v47/verify_v47_m06_browser_all_pages_and_stage.mjs
node scripts/v48/verify_v48_r12_browser_mobile_and_pages_ux.mjs
```

---

## 4. 审计边界说明

本次审查完整覆盖了 `src/core-sim/`、`src/storage-adapter/`、`src/render-stage/`、`src/ui-shell/` 的运行时主链路，以下静态与壳层目录未逐行审计：
- 静态数据文案与数值配表（`catalog*.ts`、`affixes*.ts` 具体词条数值）
- 历史原型目录 `prototype/`
- Tauri 原生 Rust 壳 `src-tauri/`
- 全量历史回归脚本 `scripts/`
