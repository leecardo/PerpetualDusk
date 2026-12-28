# 《永暮》(Perpetual Dusk) V4.8 实机体验六大问题诊断与修改建议报告

- **排查基准版本**：`v4.8.0`（封版候选 `7e8e869` / 归档分支 `v4.8.0-dev-gemini`）
- **存档与架构红线**：全部建议改动均严格遵守 V4.5～V4.8 存档结构零破坏、`Normal / Expert` 双域隔离、`core-sim` 零 DOM / 零随机时间源，以及单文件行数/字节上限卫生门禁。

## 1. 六大实机问题总览与排期矩阵

| 编号与实机现象 | 优先级 | 核心源码定位 | 真实根因摘要 | 建议修复动作与工单归属 |
| :--- | :---: | :--- | :--- | :--- |
| **#1 法系 `+1` 技能装备泛滥，狼头罕见加德鲁伊技能** | `P1` 掉落体验 | `src/core-sim/v4/itemization/affixesMasteryAndConvV41.ts:66-107`<br>`src/core-sim/v4/itemization/basesArmorJewelryV41.ts` | 法系三职技能词缀权重 `120` 是游侠/德鲁伊（`42`）的 `2.86×`、武学三职（`22`）的 `5.45×`；且狼头归入通用 `spirit_crown`，`74.1%` 概率歪出法系技能。 | **工单 2**：拉平三组主专精技能词缀基础权重（`55 / 55 / 55`），为狼头隔离法系技能词缀并注入荒野/兽爪亲和加成。 |
| **#2 暗影刺客（`6C`）的 `8` 号技能总是没看到释放** | `P1` 战斗反馈 | `src/core-sim/v4/masteries/c6_assassin/shadowArts6C.ts:175, 191-200`<br>`src/core-sim/v4/hostSession/shellCommittedActionV4.ts:88-98`<br>`src/ui-shell/controllers/hudAndViewsController.ts:306` | `[8]`（`U` 槽）返回 `'handled_instant'` 零帧瞬发，不创建 `w.activeAction`，导致按钮零高亮、无施法名、无战报；且分身存活 `10s` 内 AI 禁重放，未满 24 硬点未解锁。 | **工单 1**：为瞬发技能写入 `10F (400ms)` 快捷栏高亮脉冲、补发召唤战报与舞台烟幕特效，未满 24 点在按钮展示解锁提示。 |
| **#3 自动战术「就绪决策点」未释放统计没有数据** | `P0` 遥测缺陷 | `src/core-sim/v4/hostSession/shellCommittedActionV4.ts:53, 77-81`<br>`src/core-sim/v4/runtime/frameStepper.ts:364, 392`<br>`src/core-sim/v4/uiProjection/battleSessionTelemetryV44.ts:77` | 帧首旧动作尚未在 Phase 3 收尾，`wasIdleDecisionPoint=!previous` 恒假，丢弃同帧 Phase 7 的 `>95%` 决策样本；每升 1 级还会因指纹变化清零；且 `[6]/[8]` 标签颠倒。 | **工单 1**：改为以 Phase 7 回调生成 `preDecisionWorldSnap` 为唯一入账准绳，回填瞬发技槽位，指纹剔除 `level`，修正 `[6]=P / [8]=U`。 |
| **#4 刺客总被推荐副手盾，双持爪限制与伤害计算疑问** | `P1` 装备评估 | `src/core-sim/v4/itemization/equipmentEvaluationV41.ts:163, 318`<br>`src/core-sim/v4/itemization/equipmentEvalParityV48.ts:332-361`<br>`src/core-sim/v4/masteries/c6_assassin/shadowArts6C.ts:270` | 刺客合法允许单爪配盾；评分取攻防等权几何平均，盾牌格挡令 `EHP` 放大 `1.5×~2.2×`，而 `6C` 未毕业双持 `P` 受 `0.80×` 压制（单手享 `1.26×` 补偿），盾分全面反超副手爪。 | **工单 3**：为 `6B / 6C` 引入偏攻评估权重（`DPS^0.68 × EHP^0.32`），回调 `6C` 开荒双持 `0.80×` 压制与单手超额补偿，对比卡明示双持帧率/段数收益。 |
| **#5 V4.7 的 UI 优化后感觉界面没有变化** | `P2` 部署与感知 | `docs/v4.7/V47_RELEASE_AND_BALANCE_REPORT.md`<br>主仓 `main` vs `v4.8.0-dev-gemini` | 主仓与 V4.8 工作树分离（若打开旧静态目录则仍为旧包）；且 V4.7 主改「技能卡折叠减字 `42.2%` + `F1~F6` 减步 `35%`」，保留了原版五大页签与暗金外框。 | **工单 4**：将最新分支同步构建至实际访问入口，顶栏显式标注版本徽标，并提升新版折叠卡与快捷跳转按钮的视觉区分度。 |
| **#6 副专精「传承」「基石」依然看不懂什么意思** | `P1` 信息架构 | `src/core-sim/v4/uiProjection/secondaryFourCardsV44.ts:255-276`<br>`src/ui-shell/controllers/v44MasteryCardsUi.ts:537-603` | 传承 `0` 点时隐藏全部效果说明；界面裸露「硬点/软点/接管 T 槽/联合缺口/K=1+0.025k」黑话；未直白区分「替换 `[5]` 键 / 攻击附带 / 常驻光环」。 | **工单 4**：`0` 点默认直显 1 级完整实效与冷却，以醒目徽标「主动·替换 `[5]` 号技能」取代「接管 T 槽」，全卡片去黑话改写。 |

## 2. 逐项源码根因剖析与量化证据

### 2.1 问题 #1：职业技能词缀权重失衡与狼头底材串池

1. **全局词缀刷新权重相差 `2.86× ~ 5.45×`**：
   在 `src/core-sim/v4/itemization/affixesMasteryAndConvV41.ts`（第 66–107 行）中，三条职业组 `+1~3 主专精技能` 前缀共享互斥组 `mtx_soft_class_pri`，但 `spawnWeight` 严重失衡：
   - `v41_aff_soft_caster_triad`（元素 / 死灵 / 星界主专精技能）：**`spawnWeight = 120`**
   - `v41_aff_soft_wild_duad`（游侠 / 德鲁伊主专精技能）：**`spawnWeight = 42`**（仅为法系三职的 `35.0%`）
   - `v41_aff_soft_martial_triad`（血誓 / 圣骑 / 刺客主专精技能）：**`spawnWeight = 22`**（仅为法系三职的 `18.3%`）
2. **狼头与法系灵契冠共用 `spirit_crown` 类别，未隔离法系技能前缀**：
   V4.1+ 正式底材库把德鲁伊狼头/鹿角兽首统一归入通用头饰类 `'spirit_crown'`，而权重 `120` 的 `v41_aff_soft_caster_triad` 在 `allowedCategories` 中直接列入了 `'spirit_crown'`。因此当一顶狼头命中职业技能互斥组时：
   - 歪出「+元素/死灵/星界技能」概率：`120 / (120 + 42) = 74.1%`
   - 命中「+游侠/德鲁伊技能」概率：`42 / (120 + 42) = 25.9%`
   同时，V4.1 正式掉落器未保留旧版 V3 `itemFactory.ts:90` 赋予狼头底材 `70%` 概率自带德鲁伊基底技能的隐式偏置。

### 2.2 问题 #2：暗影刺客（`6C 暗影诡道`）的 `[8]` 号技能为何“隐形”

战斗底栏快捷键顺序为 `[5]=T`、`[6]=P`、`[7]=Q`、**`[8]=U`（暮影双生 / 暗影分身）**，看不到释放由三层原因叠加：

1. **`'handled_instant'` 零帧瞬发跳过了 UI 施法投影与战报**（核心原因）：
   - `src/core-sim/v4/masteries/c6_assassin/shadowArts6C.ts`（第 191–200 行）处理 `slot === 'U'`（以及 `[5]` `slot === 'T'`）时直接更新 `world.hero.shadowClonesV46`（生成 `1~2` 具分身，持续 `250F = 10 秒`）并返回 `'handled_instant'`，**不创建 `w.activeAction`**。
   - 但 `shellCommittedActionV4.ts`（第 88–98 行）与 `hudAndViewsController.ts`（第 306 行）判断按钮琥珀色高亮（`c.hero.state === 'casting' && c.hero.skillKind === k`）、角色当前动作名与宿主战报日志均依赖 `w.activeAction !== null`。因此即使接敌第 1 帧已在后台瞬发召出分身，`[8]` 按钮也不会点亮，动作条只显示后续衔接的 `P/Q` 或 `等待`。
2. **分身存活 `10 秒` 期间自动战术禁止重复施放**：
   `shellTriMasteryTacticsV46.ts`（第 72、127 行）仅在 `!s.clonesActive6C` 时选择 `U`。常规刷图单波耗时仅 `2~5 秒`，全程处于开场隐形召唤的 `10 秒` 持续期内。
3. **24 硬点解锁门槛缺乏界面置灰提示**：
   主专精未投满 `24` 点手动技能点前 `slotUnlocked.U === false`，但底栏 `[8]` 按钮未显示锁定态与解锁缺口。

### 2.3 问题 #3：自动战术「就绪决策点」未释放统计无数据的三重缺陷

1. **单帧内 Phase 3 收尾与 Phase 7 选技无缝衔接，使帧首 `!previous` 守卫漏记 `>95%` 样本**：
   - 在 `src/core-sim/v4/runtime/frameStepper.ts`（第 364、392 行）中，单帧先在 **Phase 3** 结算完结上一个动作（将 `w.activeAction` 置 `null`），随后在**同一帧的 Phase 7** 立即调用战术回调拍下 `preDecisionWorldSnap` 并提交下一招。
   - 但 `src/core-sim/v4/hostSession/shellCommittedActionV4.ts`（第 53、77 行）在进入 `stepLiveFrame` **之前**用帧首状态计算了 `const previous = w.activeAction; const wasIdleDecisionPoint = !previous && ...`。连续无缝战斗中，技能交替帧的帧首 `previous` 恒为刚要结束的旧动作（非空），导致 `wasIdleDecisionPoint` 恒为 `false`，帧尾直接跳过 `recordOnlineDecisionPointHostV44`，整波怪至多录到进场第 0 帧那 1 次。
2. **角色每升 1 级或换装即触发构筑指纹重置清零**：
   `computeBuildFingerprintV44`（`battleSessionTelemetryV44.ts` 第 77–88 行）将包含 `level` 的完整 `session.build` 纳入哈希；战斗中每升 1 级即触发 `TacticsDecisionTelemetryTrackerV44.ensureFingerprint -> reset()` 清空累计计数。
3. **瞬发技漏记为未施放 + `[6]`/`[8]` 键位与技能名颠倒**：
   - `handled_instant` 瞬发技提交后 `w.activeAction` 为 `null`，第 78 行将 `chosenSlot` 误判为 `null`（计入未施放）；
   - `tacticsDecisionTelemetryV44.ts`（第 64–68 行）与 `v44BattleTelemetryAndDefeatUi.ts`（第 359–363 行）将 `U` 标为 `[6]`（取 `static_field` 名）、`P` 标为 `[8]`（取 `light_bolt` 名），与战斗底栏真实的 `[6]=P`、`[8]=U` 颠倒。

### 2.4 问题 #4：刺客副手盾推荐偏置与双持爪结算机制详解

1. **穿戴合法性规则（`handOccupancyRulesV43.ts`）**：
   刺客既支持双持同体系单手近战（双爪 `claw + claw` 或双匕首 `dagger + dagger`），也合法允许「主手单爪/单匕首 + 副手盾牌/法器」，硬规则未强制锁死双持。
2. **三系刺客双持双爪 vs 单爪配盾的真实结算差异**：
   - **`6A 机关诡术`（哨卫 / 地雷）**：技能属法术构装载体（`S`），**完全不读取副手兵刃白字、局部物理增强（ED）与局部攻速**，仅继承副手全局词缀；穿盾或法器白拿高额格挡与抗性且不损失陷阱伤害，推荐盾牌在机制上合理。
   - **`6B 凤凰武学`（攒球连击 + 踢击）**：双持时攒球 `P`（载体 `W`）主副手**交替出击**（各算该手白字、局部 ED、暴击与攻速），终结踢 `Q`（读靴子底伤 `K`）享受最高 **`+18%` 双持独立乘区**（`dualClawKickMult`）；换盾会丢失副手交替与踢击双持乘区。
   - **`6C 暗影诡道`（毒血双异常 + 分身）**：
     - 双爪/双匕首奖励：`P` 动作帧 **`-1F`**（最快 `4F`）并主副手交替叠毒/流血；`Q` 变为 **2 段打击（主手 `100%` + 副手 `65%`，按主手攻速计帧）**，暗影分身同步复刻双段税前直伤。
     - 现行代码反常压制（`shadowArts6C.ts:270`、`equipmentEvaluationV41.ts:163`）：非双持（穿盾）时 `P` 直伤享受 **`1.26×` 单手补偿**与 `5.5m` 双邻溅射；而在毕业装成型前（主手底伤 `<180` 或未激活流血免疫词条），双持单目标 `P` 被乘了 **`0.80×` 压制系数**。
3. **智能推荐为何偏向盾牌（攻防等权几何平均放大格挡）**：
   `createEquipmentEvaluatorV41`（`equipmentEvaluationV41.ts:318`）使用等权几何平均 `rawGain = (sqrt((DPS_after / DPS_before) * (EHP_after / EHP_before)) - 1) * 100%`。在 `measureLoadoutEffectiveLifeV48`（`equipmentEvalParityV48.ts:350-361`）中，承伤分母乘 `(1 - block)` 使一面 `35%~55%` 格挡盾直接将 `EHP` 放大 **`1.5× ~ 2.2×`**（`+60% ~ +120%`），而开荒副手爪受 `0.80×` 压制后账面 `DPS` 仅涨 `+5% ~ +18%`，几何平均后盾牌综合分大幅碾压副手爪。

### 2.5 问题 #5：V4.7 UI 优化感知不明显的两层原因

1. **部署分支与静态目录隔离**：
   主仓库 `/home/ubuntu/projects/PerpetualDusk`（`main` 分支）及本地发布远端 `deploy`（`/srv/perpetual-dusk/repo.git`）若尚未合入 `v4.8.0-dev-gemini` 并重新构建静态产物，或浏览器打开了缓存的旧 `dist-singlefile/index.html`，实际渲染的仍是旧版前端。
2. **V4.7 / V4.8 改造聚焦“交互减负”而非主视觉换皮**：
   V4.7 保留了五大顶栏页签与暗金废墟边框，重点将主专精四卡首屏折叠态字数削减 **`42.2%`**（`1,138 → 658` 字）、打通 `F1~F6` 六条跨页快捷路径（操作步数下降 `31.6% ~ 35.0%`，新增圣典 `Esc` 原位恢复），V4.8 新增检视卡触发词条、`750F` 触发贡献滑窗与六类合并飘字。由于外框配色未变，首屏静态观感变化较内敛。

### 2.6 问题 #6：副专精「传承」「基石」晦涩难懂的四大文案痛点

| 副专精模块 | 玩家视角真实作用（人话定义） | 现行界面痛点（`v44MasteryCardsUi.ts` / `secondaryFourCardsV44.ts`） | 建议改版直白表达与交互 |
| :--- | :--- | :--- | :--- |
| **① 共鸣** | **常驻面板被动**（3 选 1 加增伤、回蓝、回血、护盾或同伴倍率） | 仅写「仅计手动投入（不吃装备 +技能）」，0 点无收益预览 | 副标题改为「常驻属性加成（3 选 1）」，0 点直接灰字显示「投 1 点即获：+X% 伤害 / +Y 回蓝」 |
| **② 转化** | **伤害转元素 / 属性折算**（主技能转伤破免，或护甲/统御折算穿透减冷） | 裸露「无源交集」「二三阶段合计超 100% 按比例压缩」 | 副标题改为「伤害转元素与属性折算」；主技能不含源元素时直接提示「当前主技能无物理伤害，选此项不生效」 |
| **③ 传承** | **向副职业借一招招牌能力**（① 替换 `[5]` 号键；② 攻击自动附带；③ 常驻光环） | **`0` 点时隐藏全部效果**（仅显示「需至少投入 1 点手动点激活」）；写「接管战术槽 T」「1/5/10/15 硬点阶梯」 | **`0` 点直接展示 1 级完整效果与冷却秒数**；用醒目彩色标签标明**「主动·替换 [5] 号技能」「被动·攻击自动触发」「常驻·自动维持」** |
| **④ 基石** | **主副组合终极被动**（主≥10、副合计≥6、基石≥1 激活的联动大天赋） | 裸露「有向契印」「联合缺口」「`k=基石硬点，K=1+0.025k`」 | 副标题改为「主副职业联动终极被动」；顶栏选择时并列提示「本职精研 = 强化自身循环」vs「跨职双修 = 解锁双职业联动特效」 |

## 3. 分阶段修改建议与四工单执行蓝图（`Gemini + pi` 闭环）

1. **工单 1（`WO-1` · 优先级 `P0/P1`）：战术遥测漏记修复与暗影刺客瞬发反馈（对应问题 #3、#2）**
   - **修改文件**：`src/core-sim/v4/hostSession/shellCommittedActionV4.ts`、`src/core-sim/v4/uiProjection/battleSessionTelemetryV44.ts`、`src/core-sim/v4/uiProjection/tacticsDecisionTelemetryV44.ts`、`src/ui-shell/controllers/v44BattleTelemetryAndDefeatUi.ts`、`src/ui-shell/controllers/hudAndViewsController.ts`、`src/core-sim/v4/masteries/c6_assassin/shadowArts6C.ts`。
   - **具体方案**：移除帧首 `!previous` 误拦截，改为只要本帧 Phase 7 回调拍下 `preDecisionWorldSnap` 即记录决策点；当 `handled_instant` 瞬发技能成功提交时回填 `chosenSlot` 并写入 `10F (400ms)` 快捷栏高亮脉冲、召唤战报与舞台烟幕提示；从构筑指纹中剔除 `build.level` 防止升级清零；修正表格键位与技能名为 `[5]=T, [6]=P, [7]=Q, [8]=U`；未满 24 硬点时在 `[8]` 按钮展示解锁提示。
   - **验收门禁**：新增连续多波无缝战斗 + 升级不丢统计 + `6C` 瞬发 `[8]` 计入已施放与按钮高亮回归单测，跑通 `test_v44_04` 与 `tsc --noEmit`。

2. **工单 2（`WO-2` · 优先级 `P1`）：三系职业技能词缀平权与狼头专属隔离（对应问题 #1）**
   - **修改文件**：`src/core-sim/v4/itemization/affixesMasteryAndConvV41.ts`、`src/core-sim/v4/itemization/lootGeneratorV41.ts`（及必要底材亲和元数据）。
   - **具体方案**：将 `v41_aff_soft_caster_triad`、`v41_aff_soft_martial_triad`、`v41_aff_soft_wild_duad` 基础刷新权重拉平至对称区间（如 `55 / 55 / 55`）；在词缀抽取层对德鲁伊狼头/兽首底材拦截法系三职技能前缀，并赋予 `2.2×` 荒野双职技能与兽爪词缀亲和权重（已存盘旧装备词条保持 `100%` 兼容）。
   - **验收门禁**：新增 `10,000` 次掉落蒙特卡洛分布单测（验证公共首饰三系技能词缀均衡、狼头法系技能词缀出率 `= 0%`），跑通 `test_v43_07`、`test_v43_20` 与 `test_v44_12`。

3. **工单 3（`WO-3` · 优先级 `P1`）：刺客双爪评估权重与 `6C` 开荒双持手感校准（对应问题 #4）**
   - **修改文件**：`src/core-sim/v4/itemization/equipmentEvaluationV41.ts`、`src/core-sim/v4/itemization/equipmentEvalParityV48.ts`、`src/core-sim/v4/masteries/c6_assassin/shadowArts6C.ts`、`src/ui-shell/controllers/v44InventoryDecisionUi.ts`。
   - **具体方案**：在装备自动评估器中按专精定位引入差异化攻防指数（`6B / 6C / 4A / 7A / 7B` 等双持/输出专精采用偏攻权重 `DPS^0.68 × EHP^0.32`，`6A` 保持法器/盾兼容）；回调 `6C` 未毕业双持 `0.80×` 压制至 `0.95×~1.00×` 并收敛单手盾 `1.26×` 超额补偿；在检视对比卡中显式列出双爪 `-1F` 帧率与 `Q` 二段 `65%` 副手收益。
   - **验收门禁**：验证同阶稀有副手爪评分高于普通白/蓝盾，跑通 `test_v48_08`、`test_v48_11` 与 384 跨职配对审计（峰值保持 `≤ 22%`）。

4. **工单 4（`WO-4` · 优先级 `P1/P2`）：副专精四卡人话重排、0 点直显与部署同步（对应问题 #6、#5）**
   - **修改文件**：`src/core-sim/v4/uiProjection/secondaryFourCardsV44.ts`、`src/core-sim/v4/uiProjection/secondarySwitchDiffsV44.ts`、`src/ui-shell/controllers/v44MasteryCardsUi.ts`、`src/ui-shell/controllers/v43CodexCombatAndMasteryWiki.ts`。
   - **具体方案**：解除传承 `0` 点效果隐藏限制，未投点时直接展示 1 级完整效果、冷却秒数及四阶里程碑清单；将“接管战术槽 T / 硬点 / 软点 / 有向契印 / 联合缺口”全面替换为玩家直白术语与彩色形态徽标（「主动·替换 `[5]` 号技能」等）；补充本职精研 vs 跨职双修顶栏一句话指引，并在验收后合入主仓/发布远端重新构建双制品。
   - **验收门禁**：跑通 `test_v44_02`、`verify_v47_m03`、`verify_v47_m04` 浏览器验收套件与 `npm run verify:fast`。
