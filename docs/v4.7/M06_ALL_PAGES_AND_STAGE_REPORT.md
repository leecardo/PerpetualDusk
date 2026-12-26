# 《永暮》(Perpetual Dusk) V4.7 · M06 全页面收口与舞台反馈接线验收报告

## 1. M06 交付范围与目标达成总览

本里程碑按 `docs/v4.7/ROADMAP.md`（§3.1、§3.6、§3.7、§4 M06、§5）与 `docs/v4.7/v47_dot_and_persistent_refactor_spec.md`（§4.6、§5、§6.1~§6.4、§7.1 T08 & T10）完成全页面信息收口、M05 定案参数单一真源接线与三画风舞台反馈（`FX01~FX04`、`UI01~UI02`、200ms 持续伤害飘字聚合、低动效模式与缺失贴图程序化回退）。

| 验收维度 | 核心模块 / 入口 | 验收结果 |
| :--- | :--- | :--- |
| 篝火创角 21 主专精一句话特点 | `allPagesAndOfflineSummaryV47.ts`、`#campfireStep1MasteryPlaystyleCard`、`#newSlotMasteryPlaystyleBox` | 21/21 主专精（`1A~8C`）在篝火向导与新建槽位弹窗实时同步展示玩法与攻防特点 |
| 存档与普通/专家边界五态说明 | `V41SanctuaryPanels.tsx`、`v47AllPagesAndStageUi.ts` | 明确普通/专家共享仓库、金币、12 材料、符文、宝石、圣杯完全隔离，区分 `import_overwrite` / `lease_readonly` / `crash_recovery` / `slot_delete` / `expert_permadeath` 五态 |
| 离线弹窗四类零收益原因与诚实核销 | `allPagesAndOfflineSummaryV47.ts`、`v41OfflineClaimCoordinatorV4.ts`、`ceremonyAndStageUiController.ts` | 区分 `unqualified`（连续 3 轮共 15 波，采样最近完整 5 波，构筑变化或战败复验 5 波；解锁路点不等同离线资格）、`frozen`、`source_non_producing`、`rng_zero_drop`；`pending_full_stash` 与 `claim_failed` 严禁伪造正常“已领取”战报或清空待领秒数 |
| M05 定案参数单一真源文案接线 | `characterStatSourceTreeV44.ts`、`v44CharacterDiagnosticsUi.ts`、`hudAndViewsController.ts`、`v43CodexCombatAndMasteryWiki.ts` | 直接读取 `V47_TRIAL_CANDIDATES`（`tau=2.40s`、`septicTau=0.75s`、`D06=false`），输出速度与跳伤解耦说明、秒制动作耗时与下档差值、`<details>` 精确帧数及敌方实时 `剩余伤害量 / 下一跳 / 预计结束`，零裸 `FCR/IAS/Q/safeFloor`、零 `2B-L`“有损毒爆”、零 `2B-R`“先铺毒” |
| 舞台新特效、状态图标与 200ms 飘字聚合 | `v47StageFeedbackAggregator.ts`、`v47StageCanvasOverlays.ts`、`stageBridge.ts` | `FX01~FX04` + `UI01~UI02` 在 HD2D / FC8 / `singlefile` 全量解码；`(rootId, targetId, visualKind)` 去重；`5F (200ms)` 窗口按 `(targetId, sourceCategory, element)` 累加未取整浮点实伤后再取整展示；低动效开关与缺失贴图程序化回退零耦合（表现开关不改变结算与 RNG） |
| 生命周期与三视口浏览器门禁 | `verify_v47_m06_browser_all_pages_and_stage.mjs` | `1280×800`、`360×800`、`390×844` 零横向溢出、实时战斗圣典双搜索框焦点稳定、双标签接管、冷重载持久化、满仓待领拦截、秘境失败后同槽新角色立即出战全绿 |

## 2. 全页面收口与单一真源参数接线细节

1. **篝火创角与专家/存档边界（§3.6）**：
   - `MASTERIES_ONE_LINE_PLAYSTYLE_V47` 覆盖全部 21 个主专精（`1A~8C`），在 `#campfireHallModal` 第一步主专精选择区与 `#newSlotModal` 下拉框切换时同步更新。
   - 存档与设置面板常驻展示普通与专家双域资产隔离边界，并将导入覆盖、双标签只读接管、中断恢复、主动删档、专家永久死亡五种状态的资产影响显式区分。
2. **离线四因拆分与满仓/失败保护（§3.4、§3.6）**：
   - `#offlineModal` 顶部固定呈现四类零产出/异常判定，明确离线资格需在同一合法来源连续通关 3 轮共 15 波（仅采样最近完整 5 波，构筑变动或战败后需复验 5 波），解锁古路点本身不自动赋予离线资格。
   - `formatOfflineClaimOutcomeBannerV47` 接管离线领取回执：当背包 60 格与共享仓库 500 格均满触发 `pending_full_stash` 或存储校验触发 `claim_failed` 时，保留全部未核销离线秒数并弹出显式告警战报，绝不输出“已完整核销/已领取”。
3. **秘境失败后同槽继任出战修复（§4 M06）**：
   - 在 `loadActiveSlotIntoLiveStateV4` 与 `setGlobalV41Session` 切换槽位时强制清空 `Stage7Runtime.activeSpecialEncounter` 并调用 `restoreLiveRealmV42()`，且新建角色统一采用单调递增的 `nextLogicalClockMsV4(Date.now())` 生成 `createdLogicalMs`，确保秘境失败删档后于同一槽位（如 `v41_normal_slot_1`）创建的新角色立即正常刷怪出战且不继承旧返回栈或残余秘境锁。

## 3. 舞台特效、状态图标、200ms 飘字聚合与层级纪律

1. **特效语义与反伪造门禁（Spec §6.1~§6.2）**：
   - `FX01 vfx_plague_seed`：施毒投射弹道，缺失贴图时自动降级为 `vfx_poison_corpse_blast` 缩比或程序化毒矢。
   - `FX02 vfx_plague_mist`：每名染毒活体目标至多 1 层地面毒雾，按催化就绪阈值呈两档透明度，催化触发后持续保留不熄灭。
   - `FX03 vfx_plague_catalysis`：仅在真实触发 `ailment_catalysis_v47` 时播放，单目标至多 1 枚催化环，溅射邻居缩比 `0.68x`，`2b_inh_toxin_extract` 反向内收；`2B-R` 维持 `vfx_poison_corpse_blast`。
   - `FX04 vfx_bleed_rend`：仅在真实触发 `bleed_rend_v47` 命中时播放，与主角自身暗红付血脉搏严格分离：付血后起手被打断仅保留付血脉搏不播 `FX04`；安全线拦截则两者均不播放；`4B→2B` 追加小型绿环而不重播裂斩主刀光。
   - `UI01 status_plague_stack` 与 `UI02 status_bleed_stack`：头顶状态芯片同时绘制双画风图标与文字等价标识 `瘟毒 ×N` / `流血 ×N`，就绪态实线描边，剩余 `< 1.4s (35F)` 切换虚线描边。
2. **200ms (`5F`) 持续伤害飘字聚合与层级保证（Spec §6.3~§6.4）**：
   - 自然持续跳伤在 `5F (200ms)` 窗口内按 `(targetId, sourceCategory, element)` 合并，内部对未取整浮点结算实伤求和后再四舍五入显示；催化、流血裂斩、治疗与付血保持独立飘字；目标死亡即刻冲刷，波次切换/切角色/退场立即清空，同屏飘字严格有界（`<= 18`）。
   - 绘制顺序严格锁定为：`地面光环与毒雾 -> 角色与单位精灵 -> 动作特效 -> 飘字 -> 头顶血条与状态芯片 -> 1.0s 火焰强化熔岩余烬预警圈`，确保危险预警、血条与可点击控件永不被特效或飘字遮挡。
   - `#btnToggleLowFx` 与 `prefers-reduced-motion` 开启低动效模式时关闭屏幕震动、强闪白与残影拖尾，完整保留角色剪影、伤害数字与 `1.0s` 危险预警；任何表现层开关、画风切换或贴图缺失均不读取或推进内核 RNG。

## 4. 全量门禁执行记录

| 门禁命令 | 覆盖指标 | 状态 |
| :--- | :--- | :--- |
| `node scripts/check_v4_code_hygiene.mjs` | 474 个 V4/V4.1/V4.7 源码与脚本文件，行数/字节/函数长度/嵌套/零 DOM 越界审计 | `GREEN`（0 违规） |
| `node scripts/v42/test_v42_p0_atlas_integrity.mjs` | `public/` 与 `dist/` 各 `680` 张无损 WebP（`3,499,976 B`）精确对齐 | `GREEN` |
| `npm run build` & `npm run build:singlefile` | 标准多文件 `dist/` 与内联单文件 `dist-singlefile/index.html` 双目标生产构建 | `GREEN` |
| `npm run verify:core` | `tsc --noEmit` + `110/110` 确定性核心套件（含 `test_v47_01` ~ `test_v47_06`） | `GREEN`（110/110） |
| `verify_v47_m01/m03/m04/m05/m06`（5 套真实 Chromium 三视口门禁） | `1280×800`、`360×800`、`390×844` 全流程 `F1~F6`、`ALT-01`、`NAV-01`、`TXT-01~03`、双标签接管、冷重载、满仓待领、秘境失败同槽继任与三画风舞台特效 | `GREEN`（5/5 全绿） |
