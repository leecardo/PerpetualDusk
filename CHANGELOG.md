## [v4.9.2] - 2027-01-02

- 亮金宝珠掉落与重铸可获得最大生命、护甲或每秒生命恢复，支持生存筛选和关键词搜索。
- FC8 与 HD2D 增加英雄和佣兵的护盾生成、持续、吸收与消失反馈，省电模式保留静态标识。
- 手套、靴子、重盔、普通盾牌和灵冠可获得更多职业组的技能前缀；分别保留自然掉落和工坊橙铸的原有组总权重，不重随机旧装备。

## [v4.9.1] - 2027-01-02

- 药水库存持久化与清波固定补给：单角色腰带库存与清波进度随存档及跨仓回执持久化，切角色、切地图或刷新页面不再免费补满；普通每 3 波、噩梦每 4 波、地狱及各折磨阶每 5 波固定补充红药 1 瓶、蓝药 1 瓶，取消精英波额外补给、首领波补满、自动补紫与升级补满（升级仍回满生命与法力，仅回营整备补满至 4/4/4）；战斗栏同步显示「再清 X 波：红+1 蓝+1」倒计时。
- 随从共享用药节流：随从自动喝药禁止消耗大紫药、始终为主角保留最后 1 瓶红药，并增加 3.0 秒自动用药冷却（跨波延续、回营整备清空），手动喂药不受影响。
- 远征章节魔神重做、驻留衰减与地狱终章流转：重做第一至五幕远征守关魔神属性模板、伤害预算与噩梦/地狱精英护卫；前四幕同一轮远征首杀享 100% 完整奖励，驻留重复挑战掉装抽取率按 50% 衰减且不重复发放保底余烬（线上与离线同档核销）；地狱远征 D15 结算后统一返回营地整备（自动巡航从 D1 开启新一轮路线，手动模式回营待命并提示前往「古路点 · 毁灭王座」刷巴尔），不再允许地狱远征 D15 原地循环或新建离线冻结。
- 古路点分级离线认证：按「首次认证 / 已认证后换装 / 战败或濒危撤离」分级认证——普通与噩梦为 15 / 5 / 15 波，地狱及各折磨阶为 45 / 15 / 45 波；战败或首次认证途中换装保持较长认证要求，历史地狱旧资格在结清既有待领离线批次后一次性转为 45 波标准重验。
- 地狱零阶圣杯与掉落校准：仅针对地狱 WT0 远征与古路点中度收紧暗金/套装基础品质率、路点首领掉装率（38%）、憎恨囚牢区域倍率（×1.6）、具名特绿独立池基础率与跨职业未收集权重，保留普通、噩梦、折磨 WT1–3、终局秘境、本专精成型定向与材料分解经济；详见[实测报告与已知限制](docs/v4.9/V491_BALANCE_REPORT.md)。

## [v4.9.0] - 2027-01-01

- 省电挂机与低频刷新：顶栏直接提供「正常 / 省电挂机」切换；开启省电挂机后，图形战斗舞台停止逐帧重绘并显示状态提示，状态栏与战斗面板合并为每秒低频刷新，关键事件与主动操作立即响应，完整保留多倍速战斗计算与确定性掉落。
- 材料分类与宝珠匣分页：行囊材料拆分为「符文 / 宝石 / 宝珠 / 通货」四个独立子页并移除钱包「60 槽」误标；宝珠按实际属性分组并采用每页 30 组与组内分页，补充会话级缓存、属性双小数精度、全伤害与三速合并展示、常用简称检索及多种排序。
- 防误触与祭坛选珠统一：宝珠批量操作统一收归「批量管理」与两步确认弹窗，三合一重铸改为按显式点选顺序预览且不再自动补选，批量回收禁止清空刻面家族；祭坛宝珠镶嵌与单洗同步使用分页卡片面板并支持精确跳转。
- 界面文案与窄屏无障碍：清理角色概览、6 组来源树（含第 5 组「持续技能与机关」四态展示与完整永久属性输入）、征战计时、战败复盘、装备比较、圣典百科、终局秘境、离线战报与多窗口保护中的开发术语，修复窄屏与 200% 缩放可达性及键盘焦点闭环。

## [v4.8.9] - 2027-01-01

- 地狱 WT0 精英波改为与普通波相同的 1 红、2 蓝，不再额外补紫；Boss 仍补满。普通、噩梦和 WT1–3 不变。
- 同步战斗 HUD 补给提示，新增真实五波循环与 WT3 对照门禁。崔凡克 42 分支各 100 个配对种子，WT0 缺抗组通关从 372 降至 103 场，达标组从 4,125 降至 4,123 场（每组 4,200 场）。
- [实测报告与已知限制](docs/v4.8/V489_BELT_MATRIX.md)：6A-R 原有超时仍在，远征样本不等同于崔凡克。

## [v4.8.8] - 2027-01-01

- 战斗与配装：修正持续伤害减免、抗诅咒、共鸣与传承的计算，保留已开启的魔法盾，修复护盾与法力守恒、专家永死和同归于尽清波判定。
- 存档与接管：防止共享仓指针冲突清空物品、建角覆盖旧档和跨页接管丢失奖励；修复写入失败回滚、损坏指针恢复与 IndexedDB 重连。
- 冒险与离线：修复切换难度、在途波次覆盖导航、秘境退出与删角残留、离线升级同步和手工橙装重洗。
- 界面与性能：修复 WebGL 上下文丢失、篝火首屏与减动态绘制、弹窗热键穿透、属性缓存和后台音效及定时器清理。

## [v4.8.7] - 2026-12-31

- 新增「省电挂机」模式，可在顶部设置中开启。减少暂停、守营和高倍速挂机时的重复绘制与界面刷新。
- 清波自动补药：普通波补红药 1 瓶、蓝药 2 瓶；精英波补红药 2 瓶、蓝药 2 瓶、大紫药 1 瓶。击败首领、回营或升级时补满。征战页显示库存和清波补给量。
- 修复挂机结算导致祭坛反复要求确认相同报价的问题。装备、费用或风险变化时仍需核对，保留防重复扣费保护。
- 修复导入含共享仓库的角色存档后，当前会话与刷新后仓库信息不一致的问题。

## [v4.8.6] - 2026-12-31

- 统一咒印直铸工作台、铸成横幅、工艺矩阵、报错提示与圣典百科中的词缀阶位显示方向（T5 入门 → T1 常规最高 → ★T0 太古）。
- 同步古路点 21 颗暗金刻面宝珠数量与 21 专精中文简称角标，统一全图鉴掉落来源「折磨」难度、四主动技能槽「起手/主攻/战术/终极强化」、「秘法」元素与「法力」术语。
- 修复契约佣兵换装对比卡与离线结算来源横幅裸露内部词缀 ID 和英文枚举的问题，清理角色方案面板、神装光效与行囊搜索框中过时的 V3/PD3.1/皇家华戒/无形/33号符文文案。
- 优化圣典技能指南、倍率说明与机动面板的自然中文可读性（帧数换算秒、消除 1.42K 千倍歧义与高跑/DoT/代数缩写黑话）。

## [v4.8.5] - 2026-12-31

- 修复蓝装单条技能 +1 早退掩盖有效载体与补抗词缀的问题，保留双技能词条蓝装并统一黄装槽位与传承技能分解保护。
- 修复仓库临界满仓时符语底材自动入库与首领额外掉落触发整波失败的问题，支持底材回退入包、额外掉落优先入库及离线批次断点保留。
- 修复未建角时营地打开圣典回退旧版百科及图鉴章节无响应的问题，补齐工坊、圣杯与圣典切换画风时的图标刷新。
- 补齐装备点伤向量专精对等审计与遥测/分拣面板安全渲染，并将重型生存基准移出快速门禁。

## [v4.8.4] - 2026-12-31

- 降低普通、噩梦、地狱和苦痛难度随机技能词缀的出现频率，不改变已有装备和固定词缀。
- 统一蓝装自动分解与战后整理：单条职业、技能槽或传承 +1 不再单独保护。全主专精加成、单条技能 +2 及以上、技能 +1 搭配另一条 T1/T2 词缀继续保留。锁定、镶嵌及四孔以上保护不变。

## [v4.8.3] - 2026-12-31

- 修复一键换装数量未随背包刷新的问题，恢复筛选页码并统一跨页多选与批量入库逻辑。
- 补齐双画风装备图标和七组战斗姿态，分别显示灼烧与冻伤层数。
- 网页版按需加载衬线字体，单文件版保留完整字体；修复专家模式归档后无法返回篝火大厅的问题。
- 启用核心与存储层严格类型检查，完善图鉴类型契约并限制测试并发。

## [v4.8.2] - 2026-12-30

- 修复发布后强刷时贴图失败需切换画风才能恢复的问题；按图片内容更新缓存，已有角色优先加载本画风单位与特效。
- 修复仅看已选时移走最后一件装备后列表变空、同名去重重复写档和珍品锁定范围过期的问题。
- 优化批量存取、分解、仓库与工坊刷新，减少战斗面板重复绘制和结算积压。
- 加强角色名、地图、藏品与存档相关界面的文本安全处理，补充批量操作中文提示。

## [v4.8.1] - 2026-12-29

- 修复技能资源、实际受击目标、招架与卸盾格挡判定，同步技能说明和属性预览。
- 全部 21 个专精在噩梦均可收集本职套装，地狱逐步开放完整三件套；圣典显示各部件门槛。
- 优化移动端滚动、整卡多选、战报位置保持与批量操作防连点，改善刷新后的素材加载和失败恢复。
- 加强存档界面文本转义、逐帧战斗回归及浏览器发布验证。

## [v4.8.0] - 2026-12-28

### Added & Changed (V4.8 战斗组合触发扩展 · 代表性装备重塑 · 四组开关平衡与三画风高速舞台收口封版：M00～M07)

- **隔离基线冻结、五大反例复现、首批 52 张新精灵入库与运行时契约锁定（`V4.8-M00` ~ `V4.8-M02` · `W01`~`W03`）**：
  - 在隔离工作树锚定 `v4.7.0` 封版基线 `5a9543a`（探针冻结 `2d082e1`），补齐波次清波/死亡重置/超时分账与选技无动作拒绝归因（`M01_V48_BASELINE.json`）、同机 `5x` 舞台帧耗与 10 分钟耐久基线（`M01_STAGE_PERF_BASELINE.json`）及 `115 / 3 / 17` 门禁迁移台账（`M01_SUITE_MIGRATION.json`）。
  - 分两阶段入库 A+C 类 `28` 张（`680 → 708`）与 B 类 `24` 张双画风攻击姿态精灵，全图集锁定 **`732` 张无损透明 WebP（`3,694,548 B`）**，B 类姿态足底锚点叠图偏移恒为 `0px`；冻结 `M02_CONTRACTS.md`（9 类 `TriggerV48` 必填参数表、单向只读事件投影、`VisualActionCadenceGovernorV48`、`UnifiedCombatPopAggregatorV48`、四档设备预算与 24 项代表性目录装备清单）。
- **9 类触发内核、BUG-01~05 根治、机动三入口与 24 项装备/750F 贡献闭环（`V4.8-M03` ~ `V4.8-M04` · `W04`~`W07`）**：
  - 根治 `BUG-01..05`（`6C` 阵位与独立影分身、英雄装备触发 `incMult` 与穿透/破免单次税、圣物/佣兵/驻场白名单双门禁且成功后 `ICD >= 15F`、同源评估与编译/预览/实战零分叉），实装 `proc_arc_bolt / proc_frost_nova / proc_holy_pulse / rw_thunder_sky_arc / uniq_c1_shield_frost / proc_parry_riposte / proc_dodge_shadow_dart / proc_kill_soul_feast / proc_catalysis_spore_bloom` 九类有界触发及营地起跑、战场机动、闪避微调三处 `moveSpeedPct` 入口。
  - 按 `scope_A` / `scope_B` 完成 24 项代表性暗金、三件套、符文之语与特绿升级（维持圣杯 `187` 件与符语 `42` 条基数不变，单次离线资格换装复验零误清档），接入 `750F (30s)` 滚动触发贡献面板与六处 UI 统一机制文案（零样本不显示 `0%`，切角自动清空）。
- **四组开关分组调优、全矩阵平衡经济复验与三画风高速舞台收口封版（`V4.8-M05` ~ `V4.8-M07` · `W08`~`W10`）**：
  - 实装 `v48BalanceSwitches.ts`（`control / gear_only / skill_only / both` 四组配对归因与撤回假设留痕）：全开候选下毕业群怪跨度 `2.319x <= 2.80x`（42/42 落入 `[1.13s, 2.62s]`）、`3A-R` 空窗率 `38.59% → 15.72% <= 16%`、毕业首领跨度 `2.600x <= 2.90x`（42/42 落入 `[0.80s, 2.08s]`）、裸装群怪跨度 `4.149x <= 4.20x`、裸装百波最大死亡 `21 → 5 <= 5`（`4C-R` `19 → 0`）、矩阵 B `756` 场零越界、矩阵 C `567` 场零死锁、`405/405` 构筑卡与地狱 WT0 `8,400` 场全部达标。
  - 实装 `v48StageRuntimeController.ts` 与 `v48StageVfxAndOverlays.ts`：彻底移除 `recentDmgWindow` 总伤差分路径，三画风接入 `160ms` 近战驻留、`210/240ms` 迟滞节拍、12 姿态与 6C 双分身独立槽、六类飘字 `1e-6` 未取整守恒（桌面 `<=12` / 窄屏 `<=8`）、`55/110ms` 闪白占空比 `<=1/3`、`>=95ms` 同源音效节流、哥特文字 `0` 解码及 `25F` 顶层危险预警；确定性内核与真实 Chromium 双端 `1,500F × 7` 变体逐帧 `100%` 零分歧，完整通过无跳过 `npm run verify:release`（`T01~T20` 全量可追溯，`l4ReleaseReady: true`）。

## [v4.7.0] - 2026-12-25

### Added & Changed (V4.7 界面与文本优化 · 持续伤害与驻场重构 · 三画风高速舞台反馈封版：M01～M07)

- **基线采样、首批 12 张双画风素材入库与玩家术语/数学契约冻结（`V4.7-M01` ~ `V4.7-M02`）**：
  - 留存封版 `V4.6.0` 的 `F1~F6` 三视口步数与技能卡字符基线（`M01_UI_AUDIT_AND_F1_F6_BASELINE.json`）及持续伤害/驻场战斗反例基线（`M01_COMBAT_BASELINE.json`）；正式入库 12 张透明无损 WebP 素材（`FX01 vfx_plague_seed`、`FX02 vfx_plague_mist`、`FX03 vfx_plague_catalysis`、`FX04 vfx_bleed_rend`、`UI01 status_plague_stack`、`UI02 status_bleed_stack`，HD2D 与 FC8 各一套，总图集精确锁定 **`680` 张 / `3,499,976 B`**）。
  - 冻结 `terminologyAndRulesV47.ts`（注册表单一技能名源、「厄运爆发→宿命崩解 / 三重圣歌→三重圣环 / 幻影突袭→幽影绝杀」双向旧称检索别名、本职精研单通道资格、`W11` 精确缺项诊断）与 `dotAndPersistentContractsV47.ts`（命中帧剩余时长预测、`373.24` 标准秒持续伤害 `D`、非消耗催化、严格 `>` 付血安全线、`D03` 剩余原量选层及 `D04` 驻场脉冲只读估值）。
- **角色与专精样板（`UI-01` / `SK-01` / `SK-02`）及 `D01` ~ `D04` 持续伤害与驻场重构（`V4.7-M03` ~ `V4.7-M04`）**：
  - 主专精技能卡折叠态可见非空白字符由 **`1,138` 降至 `658`（`-42.2%`）**，统一页头与卡片下一目标预告、双洗点入口预览及 `2C / 5C / 6C` 卡面边界（`5C` 标称算伤/实际锁蓝、`2C` 巫域外单印与充能上限、`6C` 分身仅复刻本体税前直伤）；按 §3.4 完成六大域一致性审计与 `TXT-01/02/03` 修复，玩家可见界面清零裸内部代号与错误码。
  - 实装 `D01` `2B-L` 持续瘟毒非消耗催化（`τ = 2.40s`、主毒 `4` 层/邻毒 `3` 层、`55%` 有界双邻溅射，120s 正常回蓝 `2,443,616 >= 2,390,892` 封版基线且高于同版禁主攻 `+147.0%`，充足法力 `5,698,663` 消除旧版满蓝 `-32.5%` 反降）、`D02` `4B / 4B→2B` 命中帧流血预测与严格 `>` 安全线（13 档 IAS 可预测空付血恒为 **`0`**）、`D03` `2b_inh_toxin_extract` 6 全排列不变性萃取及 `D04` 驻场脉冲精确折算（T05 `85 vs 255`、`1A/3B→6A` 固定爆破零双计、`5A` 精研续期与单跳 `1.18x` 补偿、`2C-R` 零残留、`8C` `<=101F` 有界协同）。
- **`F1~F6` 高频操作闭环（`ALT-01` / `NAV-01`）、速度断点扫描与 `D06` 取舍定案（`V4.7-M05`）**：
  - 实装 `defeatAndAltarPathfindingV47.ts`（战败首选整备 `swap_gear > socket_gem > direct_forge > none` 排序、`W11` 单一可见切池控件、只读材料寻路与 `AFFIX_MUTEX_CONFLICT` 冲突词缀点名、`STALE_PREVIEW_TOKEN` 零扣费拦截与双击锁）及 `NAV-01` 逐层 `Esc` 返回栈（含 `createdLogicalMs` 同槽换角清理与失效装备安全退回列表）。
  - 三视口可比总步数（`F1~F5`）桌面端 **`19 → 13` 步（`-31.58%`）**、移动端 `360×800` 与 `390×844` **`20 → 13` 步（`-35.00%`）**，`F6 Esc` 由不可完成转为 **`2` 步完成**；经 20 种子 3 连波配对试验（`249.00F` OFF vs `249.00F` ON）正式定案 **`V47_2BL_DEATH_CONTAGION_DEFAULT_ENABLED = false`**。
- **全页面收口、三画风舞台反馈与封版发布门禁（`V4.7-M06` ~ `V4.7-M07`）**：
  - 补齐篝火与新建槽位 21 主专精一句话特点、普通/专家资产隔离五态说明、离线四因拆分与 `pending_full_stash / claim_failed` 诚实核销、M05 定案参数单一真源文案及秘境失败后同槽新角色立即出战修复。
  - 实装 `v47StageFeedbackAggregator.ts` 与 `v47StageCanvasOverlays.ts`：`FX01~FX04` + `UI01~UI02` 三画风/单文件全接入、`5F (200ms)` 窗口未取整浮点持续伤害聚合、缺失贴图程序化回退、`#btnToggleLowFx` 低动效模式、顶层 `1.0s` 熔火余烬预警锁死及表现开关与结算/RNG 零耦合；通过完整 `npm run verify:release`（`111` 确定性核心套件 + `3` 统计经济套件 + `17` 真实 Chromium 套件，`l4ReleaseReady: true`）。

## [v4.6.0] - 2026-12-24

### Added & Changed (V4.6 威胁升级 · 三大新专精 · 405 跨职矩阵 · 终局装备与 W11 咒印直铸封版：M01～M07)

- **威胁模型升级、四类叠层跨波 DoT 与四精英词缀重制（`V4.6-M01`）**：
  - 受击回避检定顺序统一调整为 **`闪避 (on_dodge) → 盾牌格挡 (on_block) → 武器招架 (on_parry)`**；前排拦截产生 `20%` 税前余波直伤（异常挂载率 `×0.50`），格挡/招架擦伤异常挂载率 `×0.25` 且持续时间减半。
  - 噩梦及以上启用四类有界叠层跨波 DoT（`poison` 5 层降疗、`bleed` 4 层穿甲与动作增幅、`burn` 5 层熔甲与 `1.25x` 破盾、`frostbite` 3 层动作减速与降回蓝；同类最强层 `100%` + 其余层 `55%`，全局 DoT 减伤封顶 `65%`，切波先净化最强 1 层再对剩余帧 `×0.50` 半衰、`<15F` 移除）与四项重制精英词缀（`lightning_enchanted`、`fire_enchanted` `25F` 延迟熔火余烬环清波门控、`cold_enchanted`、`teleportation` 绕前排奇袭）；升级 `g_anti_affix` 严格 `< 72%` 血线与同类 3 层 DoT 净化护体反制，并接入按槽跨库进度冻结与专家阵亡四切点原子回执。
- **底材（`90 → 99`）、词缀池（`98 → 109`）、双专项材料与祭坛 `W11` 咒印直铸（`V4.6-M02`）**：
  - 新增 `base_31` 咒颅、`base_32` 圣纹圆盾（4 孔精华承接【流亡誓约】）、`base_33` 影牙腕刃三条三阶底材线（同 `category` 按 `prototypeId` 均分权重），新增 `99..104` 六项抗 DoT/高危防御词缀（含 `103` `incompatibleMutexGroups` 双向跨组互斥与 `104` 溢抗归元 `+36/s` 硬封顶）及 `105..109` 五项新三专精机制词缀（全载体稀释率 `≤8.5%`）。
  - `EconomyWalletV41` 新增 `miasmaEssence`（渊瘴凝粹）与 `stygianSigil`（冥河咒印），严格隔离在线/路点离线与禁止离线来源；赫拉迪姆祭坛新增 `W11` 咒印直铸（防御池 `2×渊瘴凝粹` / 专精池 `1×冥河咒印`，空位直铸 `T3..T5` 权重 `55/35/10`，固定 `10 FP` 与双倍金/粉/碎，兼容防误拆锁 `item.locked` 并拒绝腐化装备，全链路绑定写租约、CAS 与幂等重放）。
- **三大新增主/副专精与 `405` 构筑卡跨职矩阵（`V4.6-M03` ~ `V4.6-M04`）**：
  - 正式开放死灵 `2C` 厄咒巫仪（三印独立计时充能与宿命崩解）、圣骑 `5C` 圣歌光环（三重圣环标称算伤/实际锁蓝、`60%` 保留效率封顶与 R 分支 `75%` 友军坚毅共享）、刺客 `6C` 暗影诡道（双持交替死印催发、分身仅复刻本体税前直伤与影散减伤转化），主专精扩展至 **`21` 系**（`87` 差异化共鸣、`9` 项新转译、`9` 项新传承及 `exp_2_2C / exp_5_5C / exp_6_6C` 本职精研基石）。
  - 跨职验证卡扩展至 **`405` 张**（`384` 有向跨职 + `21` 本职精研），实装 9 大主题 12 个标杆跨职闭环（含 `7A/7B → 2C` 独立投射计数、`5B → 6C` 格挡擦伤 `1/3` 折减与 `5C → 2A/8C` `n ≥ 1` 有界统帅梯度），跨职相对本职同场景速度增益峰值 `+15.70% ≤ 22.00%`。
- **终局传奇目录扩充、智能评分与 UI/舞台遥测投影（`V4.6-M05` ~ `V4.6-M06`）**：
  - 新增 `+3` 套职业三件套（`21` 套 `63` 件）、`+15` 暗金（`103` 件）、`+3` 章节特绿（`21` 件，圣杯总计 **`187` 件**）、`+6` 符文之语（`42` 项，含【净疫】跨 `S_caster/W_weapon` 宿主检索与 `125F` 受击自动净化）、`+3` 刻面宝珠（`21` 枚）、`+4` 辟邪小护符（`28` 件），同步升级 `equipmentEvaluationV41` 智能评分。
  - 新增路点威胁预警徽标、HUD 四色叠层 DoT 角标、双渲染管线舞台 `25F` 熔火余烬预警环、战败复盘 DoT 致死占比与一键直达 `W11` 防御池，以及圣杯/圣典全量条目投影；修复 `v4WorldHeroSyncV43` 逐帧累加分支吸血率滚雪球缺陷。
- **`21` 专精双平衡矩阵、地狱 WT0 `8,400` 次成对准入分化复验与封版门禁（`V4.6-M07`）**：
  - 矩阵 A（`1,260` 场）三大新专精 `30/30` 单元格全部严格位于 21 专精中位数 `±15%` 内，矩阵 B（`756` 场）零越界，`405/405` 构筑卡全绿，地狱 WT0 `8,400` 次连续 15 波成对试验全 `42/42` 分支达标组首次准入率 `≥95%` 且高出缺抗组 `≥25` 个百分点（零满血单击秒杀），交付 `docs/v4.6/V46_BALANCE_REPORT.md` 与 `test_v46_07_dual_balance_and_wt0_survival.mjs`。

## [4.5.0] - 2026-12-24

### Added & Fixed (V4.5 资产安全与定向重构验收封版：M01～M04)

- **满仓秘境恢复**：共享仓库满时保留世界事件进度，暂缓开启秘境。已击败的秘境奖励优先放入随身背包；总空间不足时提示所需格数，腾出空间后随战斗循环自动续领。空背包入库不再误报结算失败。
- **存档边界与空档保护（`SAVE-01` / `SAVE-02`，M01-02）**：收紧 `readRollingBankV4`、`tryRestoreRollingBuffersV4` 与双库加载评估，未知/损坏 IDB 记录与无活动指针的非空槽位/域仓一律转 `READONLY_RECOVERY` / 拒绝覆写，绝不静默当成新档初始化。
- **在线结算与跨库原子事务（`WAVE-01` / `WAVE-02` / `WAVE-03A` / `EXPERT-02`，M02-01 & M03-01）**：
  - 在线清波按槽冻结并排队提交本波进度，彻底移除无共同回执的降级分写，失败自动撤销未发布进度链；
  - 将满仓检查延后至跨库回执查询之后，修复 499→500 临界波丢发布响应后同 `transactionId` 幂等重放被误拒为 `STASH_CAPACITY_FULL`；
  - 新增 `expertPermadeathTxV45.ts`，将专家常规战斗阵亡升级为单回执 `commitCrossStoreV42` 原子提交（同步冻结宿主 `isFallenHardcore` 与 V4.1 `expertPermadeathFrozen` / `runtime.life = 0`，覆盖 `prepare`/`host`/`publish`/`ack` 四切点零裂脑）。
- **身份切换、城镇重置与写入权/时钟收口（`SWITCH-01` / `EXPERT-01` / `RESPEC-01` / `CLOCK-01` / `CLOCK-02` / `OWNER-01`，M02-02～M03-02）**：
  - 修复切至已有角色后 `buildPreparedTxV42` 回退活动槽、城镇重置忽略 `writeEnvelopeCas` 拒写提前改内存、`StageBridge.renderLoop` 隐藏态仍推进帧与切回泄漏 5 帧幽灵追帧、`bindStage8Events` 重复绑定 `visibilitychange`，以及换角未对齐窗口下跨槽满仓返营/入库/离线越权操作。
- **V4.5 自动化与真实浏览器封版门禁**：新增 9 套确定性套件（`scripts/v45/test_v45_01..09`，共 97 套确定性 core 门禁）及真实 Chromium 封版专项 `scripts/v45/verify_v45_m04_browser_release.mjs`（纳入 `verify:release` Stage D，覆盖标准/单文件双产物冒烟、同源双标签接管与失效页拒写、360×800 与 390×844 窄屏战败补抗/镶嵌/返回重战/追猎取消/批量整理）。

## [4.4.0.16] - 2026-12-24

### Changed & Fixed (V4.4 UI Review Wave 1 Bug Closure & Wave 2 Cross-Page Loop Upgrades)
- **Wave 1 核心交互逻辑修复（UI-01 ~ UI-09 & UI-11）**：
  - **UI-01 战败抗性整备模式**：新增零 DOM 评估器 `defeatPrepEvaluationV44.ts`，同时扫描随身背包与共享仓库并严格计入难度抗性惩罚（`-40/-100/-120`）与上限，按实际换装净抗性收益排序并在行囊展示 `#v44InvDefeatPrepBanner`，彻底替代单字关键词搜索并修复 `#inpInventorySearch` DOM ID 不一致。
  - **UI-02 战败宝石镶嵌精准引导**：点击「去祭坛镶嵌宝石」改为正确切入 `runeword` / `W05_GEM`，自动预选最优空孔在身装备与对应宝石并展示 `#v44AltarDefeatGemBanner` 预计抗性收益；仅在无空孔时才引导打孔。
  - **UI-03 圣杯追猎防静默切难度与错路点**：优先推荐当前难度有效猎场，操作拆分为「查看掉落 / 设为追猎目标 / 立即前往」，涉及切换难度与远征重置必弹 `#v44GrailDiffConfirmDialog` 确认，直传失败绝不回退至通用路点刷错图。
  - **UI-04 战败复盘折叠保留与重战校验**：「收起」改为折叠保留内存战败报告并支持展开复盘，跨页顶部常驻 `#v44CrossPageDefeatRetryBar`，点击重战先校验导航成功返回值再清除报告。
  - **UI-05 统一圣典跨页返回栈**：将 `eventRouter`、`codexAndBuildController`、`v4UiBridgeController` 全部收口至 `v44GrailAndCodexLoopUi` 单一返回栈，保留完整行囊高级筛选/多选、祭坛目标工艺/符语配方与副专精页状态。
  - **UI-06 & UI-09 行囊多选锁定分离与批量反馈**：拆分为 `[全部锁定]` / `[全部解锁]` 避免混合勾选反转；拆分 `[选择本页]` / `[选择全部结果]` 并提示筛选外隐藏勾选数；批量取回/入库部分失败时仅移除成功项，失败项保留勾选并提示原因。
  - **UI-07 & UI-11 符文之语连续制作引导与文案去技术化**：新增 `#v44AltarRunewordModeBanner` 逐枚进度条、自动选下一枚符文、错序告警与半成品底材自动恢复进度；清理祭坛面向玩家的 `W01..W10`、`RNG`、`令牌` 等内部编号。
  - **UI-08 移动端跨页定位状态统一**：跨页跳转圣物匣、随从破甲、战败整备与物品检视时统一同步 `mobileShowEquip`、`mobileInspectorOpen`、`data-mob-equip-mode` 并滚动高亮目标区。
- **Wave 2 闭环体感升级（UI-10、UI-14 ~ UI-17）**：
  - **UI-10 本次收获连续整理流**：升级收获整理条并新增 `#v44HarvestTriageDialog` 逐件连续对比弹窗，支持 `[穿戴] / [锁定保留] / [存入仓库] / [标记拆解] / [下一件]` 自动推进及末尾一键批量拆解确认。
  - **UI-14 构筑诊断直达方案 & UI-15 免疫诊断精确定位**：角色短板诊断全项补齐直达操作按钮（含新增 `resource` 续航词缀寻猎）；首领免疫诊断携带精确免疫元素直达圣物匣破免引导、随从破甲提示及副系/本职精研跨元素转化盲区提示。
  - **UI-16 跨系统 3 目标追踪组件 & UI-17 移动端触控优化**：新增 `goalTrackerV44.ts` / `v44GoalTrackerUi.ts` 与征战右侧可折叠 `#v44PinnedGoalsWidget`（上限 3 目标，串联圣杯/符语/补抗，达成即时通知）；移动端规范主操作 `44–46px`、次级 `>=40px`、高频标签 `>=36px` 并以 `.pd-danger-zone-sep` 分隔高危按钮；新增 `test_v44_16_wave1_wave2_ui_loops.mjs` 端到端门禁。

## [4.4.0.15] - 2026-12-23

### Changed & Fixed (Phase 3 Secondary Cross-Class Loops, Full Carrier Gear Derivations & Set/Unique Playstyle Deepening)
- **第二批 6 组有向跨职玩法闭环（严格坚守 18 主专精边界与本职精研单转译通道，预留 `6C`/`2C`/`5C`）**：
  - `4B → 2B`（败血狂徒 · `keystone_4b_2b_septic_frenzy`）：`P` 在流血外同步播撒败血毒素，流血+毒素双异常并存激活 `+22%` DoT 跳伤增幅；付费 `Q`（`life_paid_ok`）在撕裂流血同时瞬爆结算 `55%` 剩余毒池。
  - `2A → 4C`（冥军统帅 · `keystone_2a_4c_legion_commander`）：`T`（非献祭重铸）为未满编亡灵军团免费补招 1 名先锋骷髅战士并蓄势 `1.28x` 军团冲锋，`Q` 消耗冲锋倍率驱动全军重锤齐击并施加 `sunderedArmor` 破甲。
  - `5A → 8A`（天灾巡礼者 · `keystone_5a_8a_tempest_pilgrim`）：`P` 锻锤维持严格单实例伴生风暴环（`maxGroupInstances: 1`，严禁随锤数倍增），`T` 圣域位移同步迁移风暴环并严格守恒 `endFrame` 与 `nextTickFrame` 脉冲相位。
  - `6B → 1B`（霜火武僧 · `keystone_6b_1b_frostfire_monk`）：`P` 交替切换冰/火真气极性（叠冻伤或短灼烧），`Q`（实耗气球 `>= 1`）按实耗球数触发碎冰冷爆、灼炎热震与 `75F` `-10%` 元素减抗。
  - `8B → 4B`（嗜血兽王 · `keystone_8b_4b_bloodclaw_alpha`）：`Q` 按生命比例双态切换——生命 `>= 45%` 时非致死支付 `6%` 当前生命换取 `+22%` 爪威与重度撕裂流血；`< 45%` 时零生命消耗、瞬回 `10%` 最大生命并获得 `12%` 最大生命血皮护盾。
  - `1B → 3B`（极寒黑洞 · `keystone_1b_3b_cryo_singularity`）：群体战牵引 `6.5m` 内非首领敌人并碎冰爆破；面对免牵引精英/首领或单目标时将牵引预算折算为高密极寒坍缩（冰/魔双段爆发 + `65F` 秘法易伤 + `+35` 冻伤累积）。
- **全载体装备派生、难度抗性对齐与双持评分/溢出补完**：补齐 `4C` 余震、`4B` 流血与 `4A` 招架反击对主手局部 `localEd` / `localFlat[0]` 的继承，补齐 `5B` 格挡反伤与 `5B-R` 主动荆棘对盾牌局部 `localEd` / `shieldFlat[0]` / `%inc` / `thorns_base` 的继承；为 `6A` 机关补齐 `"martial"` 标签与敏捷/精力属性收益，为 `8B` `T` 补齐 `"melee"` 力量加成标签；实装 `6B` 双爪主副手 `P` 交替挥击与 `Q` 副手协同加成；补齐 `1A-R` 放电、`1B` 碎冰/热震、`5A` 圣锤/圣环/召回与 `8A-R` 熔岩引爆的元素 `%inc` 及 `fieldAndConstructInc` 吃词条链路；`compileLoadoutToBattleWorldV4` 按难度（`0 / -40 / -100 / -120`）精确结算有效抗性且保留 `uncappedResistances` 原值防双重扣抗，自燃光环敌方灼烧随等级、火系 `%inc` 与异常幅度成长；双持评分与攻速溢出告警扩展覆盖 `['4A', '6B', '7A', '7B']`，并消除 `v41_inheritance_soft` 副职技能虚高与 V2 残留吸血叠加。
- **18 套三件套与核心暗金流派机制深化及双平衡矩阵复验**：新增 `manaPoolToSpellFlatPct`（奥能燃点转化，接入雷织三件套与魔网腰带，构建魔力上限 vs 合并法盾真实博弈）、`shapeshiftStanceCyclePct`（狼熊流转增幅，接入血月三件套与荒原狼王铠，`P` 叠动量、`T/Q` 兑现增伤与 `50F` 过渡减伤）及非全局装备门控 `dualAilmentReactionPct`（双异常催化反应，`25F` 独立 ICD，接入双极星轨杖、枯萎护手、沸血战手与腐骨三件套），同步抬升 `5A` 晨曦三件套与 `6A` 夜梭三件套领域/机关收益；通过 `1,080 + 648` 双平衡矩阵复验与新增 `test_v44_15_phase3_pairs_gear_and_sets.mjs`（`87/87` 确定性门禁通过）。

## [4.4.0.14] - 2026-12-23

### Changed & Fixed (Phase 2 Class Expertise De-Homogenization, 6 Priority Cross-Class Loops & Secondary Cleanup)
- **本职精研（`class_expertise`）去同质化与架构边界锁定**：严格保持 8 职业精研单转译通道（`transmutationChannels.length === 1`）并预留暗影刺客（`6C`）、诅咒死灵（`2C`）、光环骑士（`5C`）独立主专精空间；清理 `exp4_inh_oath` / `exp5_inh_bastion` / `exp6_inh_shadow` 3 处未注册幽灵 ID，为全部 **24 项精研传承**与 **18 项精研基石**实装专精专属机制（含 `6B` 武学气球消耗计入 `ActualPaid` 账单并回馈护体气球、`2B` `exp2_inh_corpse` 首领人工造尸，以及非召唤主修 `2B`/`8A`/`8B` 单通道 `perm_command` 精力/力量协同折算）。
- **首批 6 组高优有向跨职玩法闭环**：
  - `4A → 1A`（雷霆剑圣）：双持 `W` 有效命中积蓄雷刃层数（满 4 层释放有界 3 目标闪电链并叠感电，`20F` 独立 ICD、严禁递归）。
  - `2B → 6A`（尸爆工程师）：`keystone_2b_6a_corpse_engineer` 遵循 `corpseContentionOrder`（英雄优先毒爆 / 机关优先火爆并为哨卫补弹），单首领无尸时自动补人工尸并保底哨卫火击。
  - `7A → 8C`（荒野猎人）：修复 `7+8` 独狼（`keystone_single_wolf_78`）等级成长（Lv.80 由 `456 HP / 72 Atk` 成长至 `>= 900 HP / >= 140 Atk`），野兽撕咬猎印目标施加 `100F` 弱点易伤并向游侠回馈 `+1` 瞄准层数。
  - `5B → 1A`（雷盾圣卫）与 `1A/7A/4A → 5B`（`DefenseReaction` 闭环）：`5B -> 1A` 格挡充能 `+2`（盾击主动慢充 `+1`）满 3 层释放雷盾新星；法系主职副修 `5B` 防御反击改为按法术元素 `%inc` 与 `spellAddedFlat` 自适应结算，并在实机无盾受击时补充 `40%` 防御反击触发闭环。
  - `3A → 6A`（星械主宰）：稳态温区（`< 75`）为在场哨卫/诡雷充能并强化接续脉冲，高热温区（`>= 75`）释放超频聚变爆破并安全泄热 `8` 点。
  - `8C → 1A`（雷狼领主）：按在场存活野兽数量（`1..4`）动态扩展雷狼协同放电倍率与有界多目标雷弧弹射（`1..3` 目标）。
- **副系转译输出路由、传承零双吃与跨载体补完**：打通 `unit_ias_quality`（`summonSyncV43` 补传 `commandPerm` 加速召唤物帧间隔）、`pack_assist_quality`、`thorns_base` 与 `post_pay_shield_quality`（耗蓝实付结盾），校准 `5a_t_aura_magic`、`7a_t_pierce_chain` 与无武器 `5B`/`8B` 的 `4c_t_mass_wave` 输入；将 `5a_inh_sanctum`、`6a_inh_blade_trap` 等 10+ 项专属传承与 7 项第二资源传承纳入 `isAlreadyHandled` 彻底消除通用 `inh_*` 双吃；将 `1a_inh_enchant`/`1b_inh_enchant` 扩展至盾（`B`）/靴（`K`）/爪（`C`）并平衡冰火双元均分系数；恢复替换 `T` 技能的 `B/K/C/W` 载体就绪校验、补齐 `7b_inh_throw_skill` 双分裂投射物、对齐 `Cooldown`/`Transform` 模板 `50F` ICD、同步实机佣兵生死与等级成长并补齐无同伴 `Unit` 基石 `MISSING_COMPANION_OR_MERCENARY` 编译诊断；新增 `test_v44_14_expertise_priority_pairs_and_sec_cleanup.mjs`（`86/86` 确定性门禁通过）。

## [4.4.0.13] - 2026-12-23

### Fixed (Phase 1 P0 Dual-Class & Gear Audit Closure)
- **实机/内核属性与护盾权威同步**：消除 `shellLiveCombatDriverV4` / `shellCommittedActionV4` 用裸装 `heroSt` 反向覆盖 `w.hero`（共鸣/传承生命、护甲、物免、回复、偷取/击回与波次入场被动护盾），保留跨职 `1a_inh_mana_shield` 与转化触发率加成，清理 `-32%`/`-24%` 旧版减抗残留并将 `1b_inh_bipolar`/`2b_inh_toxin_extract` 规范为 `125F` 限时减抗，消除 `loadoutConservationV41` 局部 `localEd` 二次乘算并在城镇洗点时驱逐旧主系召唤物与构装体。
- **专精战斗帧率与乘区修复**：修复 `3B` `T`（`3b_gravity_well`）实机零直伤、`7A-L`/`7B-R` 散射聚焦 `0.25` 覆盖 `damageMultiplier`、`7A-L` `Q` 消耗瞄准层数无倍率、`4C-L`/`8B-L`/`4A-R` `Q` 攻速帧率锁定，以及单武器 `4A` 空副手挥击。
- **Upkeep 基石饥饿修复与法系+4C 乘区收敛**：打通第 6 阶段 `stepDirectedKeystoneUpkeepPulseV43` 有向收益结算（含 `2B+5A` 圣域护盾与精研 `Upkeep`），并将非亡灵法系 `+4A/4C` 基石净收益从 `+48.4%` 收敛至 `~+10%~16%` 常规区间。
- **箭袋与武器载体校验**：在 `wearFixedPointV41` 与 `equipmentEligibility` 强制执行 `QUIVER_REQUIRES_BOW_OR_XBOW`、`MISSING_WEAPON_FOR_W`（拦截法杖/长杖触发 `W` 武技）与 `MISSING_TWO_HAND_WEAPON`，新增 `test_v44_13_p0_sync_combat_and_wear_fixes.mjs`（`85/85` 确定性门禁通过）。

## [v4.4.0.12] - 2026-12-23（装备掉率与词缀经济精调版：特绿独立通道收紧与已解锁重复衰减、苦痛 WT1～WT3 黄装/特绿专属太古梯度、18 套职业绿装轻度定向、P/Q/T/U 技能词缀对称化与终局基础属性降权、普通速刷经济收敛与地狱/苦痛专属 800 暗金保底、巴尔高阶暗金优待）

- **特绿（MI）独立掉落通道深度收紧与已解锁重复衰减（保留特绿默认防分解保护）**：
  - `targetedLootResolverV42.ts` 将具名精英特绿独立池基础概率 `NAMED_MI_BASE_POOL_CHANCE_V42` 由 `5.8%` 下调至 **`1.5%`**，未解锁圣杯软保底上限 `MI_SOFT_PITY_MAX_MULT_V42` 由 `4.5×` 收敛至 **`2.8×`**（保留 `85%` 目标锁定分支），且一旦当前圣杯已解锁目标特绿则立即停用软保底并乘以 **`0.65×`** 重复衰减系数（`MI_DISCOVERED_REPEAT_DAMPENER_V42`）。
  - 单目标特绿首件期望获取时间收敛至约 `10~15` 分钟，地狱稳态重复同款特绿由 `10.9~11.1` 件/小时降至 **`1.2~1.3` 件/小时**，苦痛 `WT3` 稳态重复单款特绿降至 **`~2.4` 件/小时**（双目标地图总特绿由 `39.95` 件/小时压降至 `5.43` 件/小时），在完整保留特绿防自动分解保护的前提下彻底消除特绿爆仓。
- **天然 `★T0` 太古词缀稀缺度重塑（仅限黄装与特绿，彻底取消蓝装天然 `★T0`）**：
  - 新增 `lootBalancePolicyV44.ts` 并在 `onlineWaveSettlementV42.ts`、`waypointAndRealmCatalogV42.ts`、`zoneEcologyAndRealmsV42.ts` 全链路透传 `tormentTier`：将天然 `★T0` 判定由全苦痛固定 `12%`（含蓝装）重塑为 **`WT1 1% / WT2 2% / WT3 3%`** 梯度，且**严格仅限 `rare` 黄装与 `monster_infrequent` 特绿**（魔法蓝装 `0%`），彻底消除无法 `W03` 富贵化的蓝装太古占仓与惊喜稀释（`WT3` 天然 `★T0` 产量由 `13.9~16.2` 件/小时收敛至 **`0.49（WT1） / 0.89（WT2） / 1.31~1.39（WT3）` 件/小时**）。
- **18 套三件套职业绿装轻度职业定向（零改全局套装总掉率）**：
  - `lootBalancePolicyV44.ts`（`computeCatalogSelectionBaseWeightV44`）与 `stashAndCombatIntentsV41.ts` 在结算装备掉落时注入当前角色 `primaryClassId` 与 `primaryMasteryId`：当前主专精对应三件套权重 **`×3.0`**、同职业其他专精套装 **`×1.5`**、异职业套装 **`×1.0`**（叠加圣杯未解锁 `×3.0` 后单件权重封顶 **`7.5`**），使地狱墨菲斯托 `MF 200%`（全局绿装维持 `1.61` 件/小时不变）凑齐目标三件套的平均耗时由 `37.3` 小时降至 **`17.4` 小时**（第 1 / 2 / 3 件分别为 `3.6h / 8.2h / 17.4h`）。
- **`P / Q / T / U` 技能槽词缀对称化与地狱/苦痛基础属性权重 `-15%`**：
  - `affixesMasteryAndConvV41.ts` 与 `affixesPhysicalAndAilmentV43.ts` 将 `Q` 槽「兑现专精」合法部位扩展至手套、项链、法器、戒指、箭袋与三类盾牌（补齐非施法流派副手与饰品入口且不稀释武器局部 `%ED` 前缀池），同步校准随机权重为 `P: 64 / Q: 32 / T: 30 / U: 50`，并在地狱与苦痛难度对力/敏/体/能四维与固定法力 5 项基础词缀施加 **`0.85×`（`-15%`）** 随机权重衰减，使地狱黄装出现率精准对齐目标带（实测地狱墨菲斯托：**`P 2.26% / Q 1.86% / T 2.27% / U 1.89%`**）。
- **普通难度速刷经济收敛与暗金 `800` 软保底仅限地狱/苦痛累计触发**：
  - `lootPipelineV41.ts` 限制 `normalUniqueMissCount` `800` 次暗金软保底**仅在 `hell` 与 `torment` 累计并触发**（零存档字段变更，彻底封堵普通难度 `1.1s` 速刷垫满 `799` 次后切苦痛必掉暗金的漏洞）；`waveRewardsV41.ts` 与 `stashAndCombatIntentsV41.ts` 同步收敛深渊单波守关魔神重复驻刷收益（`22%` 装备率、`50%` 1 粉尘、`20%` 1 碎块）、低难度非图鉴 `dropSalvageDust <= 1` 及 `itemLevel >= 45` 方可获黄装自动分解 `+1` 铁匠碎块（普通 `D15` 总装备由 `1,372` 件/小时压降至 `721.5` 件/小时，暗金降至 `0.80` 件/小时）。
- **第五幕巴尔高阶追逐暗金优待与具名精英高阶词缀偏重**：
  - `waypointCatalogDataV42.ts` 为 `wp_a5_baal` 启用 `preferChaseUniques: true`，将高阶追逐暗金池选择权重由 `0.45` 提升至 **`0.90`**（地狱巴尔追逐暗金占比由墨菲斯托的 `14.65%` 跃升至 **`23.75%`**）；含具名精英（`namedMiCatalogIds`）的路点终波与终局秘境同步启用首领级高阶词缀金字塔 `isBossTierBias`；新增专项回归套件 `scripts/v44/test_v44_12_loot_and_affix_economy.mjs`。

## [v4.4.0.11] - 2026-12-23（祭坛不可逆高危确认无状态化修复：彻底移除 `_interactiveCrimsonGateArmed`，消除 W06/W09 清空目标后从行囊跨页重新载入绕过绯红确认风险）

- **P0 赫拉迪姆祭坛不可逆风险确认无状态化（彻底移除 `_interactiveCrimsonGateArmed` 历史交互标志）**：
  - `v41MainWorkshopController.ts` 完全删除 `_interactiveCrimsonGateArmed` 状态变量；预览按钮禁用条件（`crimsonGateBlocked = showCrimson && !p.confirmCrimsonHazard`）与 `#btnV41WsCommitCraft` 提交前硬拦截统一仅以实时内核报价 `evaluateStaticAltarQuoteV44().requiresCrimsonConfirm` 为唯一准绳。
  - 修复在 `W06`（含 `R17` 半成品符语/单嵌符文清孔）或 `W09`（瓦尔腐化）下点击「清空目标」再从行囊通过 `[data-v41-focus-ws]` 重新送入装备时，未勾选绯红二次确认即可直接提交并销毁符文的跨页绕过漏洞。
  - 同步更新历史 V4.1 UI 端到端断言 `scripts/v41/m4_ui_and_e2e_assertions.mjs` 显式遵循 V4.4 绯红二次确认，新增跨页重载回归套件 `scripts/v44/test_v44_11_crimson_cross_page_reload.mjs`（覆盖 `W06` 与 `W09` 清空目标 → 行囊重新送入全链路），并将 `docs/v4.5/README.md` 接收基线同步至 `v4.4.0.11`。

## [v4.4.0.10] - 2026-12-23（V4.4 代码审查资产安全与战斗正确性修复版：半成品符语清孔绯红保护、W10 拆解确认隔离、6A 集火与单雷独立穿透、施法前遥测采样、死亡复盘致死归因分离及 V4.5 基线文档更新）

- **P0 赫拉迪姆祭坛 `W06` 半成品符语/单嵌符文清孔资产安全与共享风险策略**：
  - `altarCraftMatrixAndQuoteV44.ts` 抽取共享镶孔内容与 `W06` 风险判定（`inspectItemSocketContentsV44` / `evaluateW06CleanSocketsPolicyV44`），不再仅凭 `item.rarity === 'runeword'` 判断销毁风险：任何孔内含单嵌或半成品符文的非符语底材执行 `W06` 均统一标为 `irreversible_hazard`（「不可逆高危」）。
  - `altarStaticQuoteV44.ts` 与 `v41MainWorkshopController.ts` 对含符文底材强制启用 `requiresCrimsonConfirm = true`，在绯红警告面板中逐枚列明将被永久销毁的符文编号（如 `【R17】`），未勾选二次确认前禁用提交并零扣费拦截。
- **P1 赫拉迪姆祭坛 `W10` 强制拆解确认状态跨装备/跨工艺隔离**：
  - `v41MainWorkshopController.ts` 新增 `resetAllWorkshopRiskConfirmationsDom()`，在切换目标装备（下拉切换、行囊「送往祭坛锻造」`focusedWorkshopItemUid` 跳转、铁匠铺直购载入）、切换工艺页签/子模式及每次工艺提交成功后，统一清空 `#chkV44WsConfirmIrreversibleRisk`、`#chkV41WsConfirmDestroySocketed` 与 `#chkV41WsConfirmDisableRisk`，杜绝旧装备确认状态跨装备继承误毁镶嵌物。
- **P1 暮影刺客 `6A 机关诡术` 右系 `T` 10 点首领集火生效与诡雷引爆穿透边界收敛**：
  - `assassinHandlers6A6B.ts` 新增 `resolve6APreferredTargetV44`，使 `Q` 诡雷同步引爆、`P` 机关布设与左系过载射击统一遵循 `T` 10 点锁定的 `retargeted6ATargetId`（小怪排前、首领排后时精准引爆首领，锁定目标死亡后自动清除锁定并回退常规选敌）。
  - 修复 `T` 校准直接改写 `sourcePenetration` 导致常规周期脉冲误享引爆穿透、以及 `Q` 取全场 `maxPenBonus` 令后部署新雷蹭旧雷穿透的两处越界：穿透仅写入已校准诡雷的 `bonusDetonatePenetrationPct`，`Q` 引爆时按每枚诡雷自身穿透加成逐枚独立结算，并重跑 `1,080 + 648` 双平衡矩阵复验通过。
- **P2 自动战术遥测施法前快照采样与战败复盘致死来源/词缀精确分离**：
  - `tacticsDecisionTelemetryV44.ts`（`capturePreDecisionWorldSnapshotV44`）与 `shellCommittedActionV4.ts` 改为在 Phase 7 扣除魔力与写入冷却之前采样技能就绪态与资源池，消除刚施放技能因进入冷却被漏计、以及同帧其余就绪技能因施法后余蓝下降被误判为「魔力/生命不足」的问题。
  - `shellLiveDefenseAndPotionsV4.ts`、`shellRuntimeFacadeV4.ts`、`liveSessionTelemetryHostV44.ts`、`battleSessionTelemetryV44.ts` 与 `v44BattleTelemetryAndDefeatUi.ts` 精确捕获实际致死一击来源（取代 `alive[0]` 误归因），并将复盘报告拆分为「致死敌人词缀 `fatalAffixLabelsZh`」与「近 10s 其他参战词缀 `windowContributorAffixLabelsZh`」；新增六项端到端回归套件 `scripts/v44/test_v44_10_code_review_fixes.mjs` 并同步更新 `docs/v4.5/README.md` 接收基线。

## [v4.4.0.9] - 2026-12-23（V4.4 战斗舞台与掉率热修：纯文字模式消除左侧空白、FC 8-Bit 恢复原版锐利像素背景与整数 DPR 采样、暗金/绿装套装/特绿整体掉率再收紧与单波守关魔神驻刷衰减）

- **纯文字哥特模式（`text_gothic`）征战页消除左侧大片空白**：
  - `BattleExpeditionView.tsx` 与 `stageBridge.ts` 在切换至纯文字哥特模式时，自动将 `#battleDetailsDrawer`（主角与随从状态三维分账、当前敌群抗性血条、实时战斗日志）内嵌挂载至左侧 `8/12` 主舞台列 `#v44BattleLeftStageCol` 紧接近期战利品下方，与右侧 `4/12`「当前远征态势卡 / 调整远征抽屉」左右并排对齐，彻底消除展开远征面板时左侧出现的巨幅黑底空洞；切回 `HD-2D` 或 `FC 8-Bit` 时自动归位至底部全宽 12 栏。
- **FC 8-Bit 红白机模式恢复锐利手绘像素背景与整数倍像素采样**：
  - 修复 `stageKey` 同步后 8-Bit 模式在第一至五幕优先命中粗块有损压缩图 `stage_a1~a5.webp` 的问题：实机 `fc_8bit` 模式在常规五幕深渊与古路点统一恢复采用高精度手绘像素主场景 `fc8_stages/1~5.webp`（终局奶牛关、红门三魔与死神圣坛保留专属场景），同时对 `fc_8bit` 启用整数 `DPR` 取整（消除 Windows `125% / 150%` 分数缩放亚像素插值模糊）、`canvas { image-rendering: pixelated }` 及桌面端原生 `272px` 纵向 `1:1` 像素高度。
- **暗金（Unique）、绿色套装（Set）与特绿（MI）高阶装备掉率深度收紧**：
  - `lootPipelineV41.ts` 将暗金软保底 `UNIQUE_SOFT_PITY_CAP_V41` 由 `400` 拉长至 **`800`**，全四难度基础暗金率再下调约 **`55%`**（`0.0016 / 0.0025 / 0.0038 / 0.0055`），绿色套装与特绿基础区间同步大幅下调约 **`68%`**（`0.0015 / 0.0028 / 0.0042 / 0.0055`，首领倍率收敛至 `1.70×` 并接入独立边际递减 `sSample` MF 曲线）。
  - 针对深渊远征 `D3 / D6 / D9 / D12 / D15` 单波守关魔神（`1/1` 波每秒连刷）增设 `0.36×` 单波驻刷衰减系数，消除驻留 `D15` 每小时产出 `30+` 件暗金/绿装的捷径（普通 `D15` `1.1s` 速刷由约 `35` 件/小时压降至约 `4~5` 件/小时；地狱墨菲斯托 5 波古路点 `MF=200%` 稳定在约 **`30~35` 分钟 1 件暗金、`25~30` 分钟 1 件绿装**）。

## [v4.4.0.8] - 2026-12-23（V4.4 实机体验反馈热修：八职业 +技能词缀掉率均等化、24 符文单次原子级联合阶与缺宝石提示、逐风游侠 7A/7B 转化定位说明、双持武器背包/仓库列表直装副手）

- **全 8 职业「单职业全技能 +1~3」装备词缀随机掉率均等化（修复战士/骑士/刺客掉率偏高 `2.65×` 问题）**：
  - `affixesMasteryAndConvV41.ts` 基于 `BASE_CATEGORY_SLOT_WEIGHT_V43` 30 类底材部位总权重（武战三职覆盖手套/战靴/盾牌合占 `50.125%` vs 法召三职 `17.525%`、游侠德鲁伊二职 `28.90%`），在不改动任何 `allowedCategories` 与 `W01` 定向工艺白名单的前提下，将三组词缀随机生成权重 `spawnWeight` 按各底材槽位概率与前缀池总权重联合校准为法召 `120` / 武战 `22` / 游德 `42`，使全 8 职业单角色 `+1~3` 职业技能装备期望掉率收敛至均等水平。
- **24 符文一键保留 2 枚向上级联合阶原子事务化与材料门禁透明提示（`batch_combine_runes_v44`）**：
  - 新增 `runeBatchCombineV44.ts` 并接入 `intentPlannerV41.ts`，将原本逐次异步 `commitIntent` 循环（在线 25 FPS 挂机波次并发结算易触发 `STALE_REV` 中途断链且受 `guard < 64` 截断）升级为单次 `rev + 1` CAS 原子级联事务，内建 `R01` 等价当量 `100%` 守恒强校验（`computeRuneR01EquivalenceV44`）。
  - 行囊材料符文页与赫拉迪姆祭坛空置总览（State B `W07` 工作卡）同步展示实时可合步数、合成后新增高阶符文 `▲ +N` 绿色高亮徽章与明细提示，并在单卡升级按钮与顶部提示条直观标出 `R08→R16` 所需无瑕宝石（`G3`）与 `R16→R24` 所需完美宝石（`G4`）及持有数量。
- **双持武器（及双戒指）随身背包 / 共享仓库列表卡片直装主副手按钮与智能空副手识别**：
  - `inventoryTiersV44.ts`（`resolveSmartPreferredHeroSlotV44`）与 `v41MainInventoryController.ts` 识别当前角色双持合法单手武器（如血誓战士、暮影刺客、穿云游侠手弩等），在随身背包与共享仓库列表卡片上直接并列渲染 `穿戴(主手)` + `穿戴(副手)`（仓库为 `装主手` + `装副手`，戒指同理提供左右戒直装），且当主手已装备兼容单手武器而副手为空时自动高亮副手按钮；检视器同步将武器副手文案修正为 `穿戴(副手兵刃)`。
- **逐风游侠副专精 `7A 穿云箭术` 纯冰转化定位与 `7B 裂变投掷` 转物理区分说明**：
  - `masteryCopy.ts` 与 `skillGuide.ts` 在保持 `7a_t_all_to_cold`（「凛风霜矢」全伤最高 `60%` 转冰冷，致敬暗黑2寒冰弓马并联动冰穿与冻伤减速）机制不变的前提下，补充纯冰弓定位及同职业 `7B 裂变投掷`（「破甲猎矢」全元素转物理）选型指引；新增回归门禁 `scripts/v44/test_v44_08_playtest_fixes.mjs`。

## [v4.4.0] - 2026-12-22（V4.4 正式封版：全 18 流派 T [5] 连续成长与 ◆5/◆10/◆15 三阶质变、P ↔ Q 跨槽协同、78 项差异化共鸣、专精/行囊/角色/祭坛/征战全链路体验重构与 1080+648 双平衡矩阵校准版）

- **全 18 流派战术槽 `T [5]` 连续成长 + `◆5 / ◆10 / ◆15` 硬点里程碑与 `8C-P` 协同闭环（`V4.4-M05 ～ V4.4-M06` / `v4.4.0.5 ～ v4.4.0.6`）**：
  - `skillPools.ts`、`tacticalSlotMilestonesV44.ts` 与 `tacticalSlotMartialRangedV44.ts` 建立统一战术里程碑契约（`tacticalMilestoneTier: 0 | 5 | 10 | 15`，严格仅认手动硬点，软点仅放大 `effLv = 1..40` 连续项且全系 `Lv.1` 零削弱）。
  - 完整实装元素法师（`1A / 1B`）、死灵法师（`2A / 2B` 4s 单次消费「疫源催化」）、星界术士（`3A` 含 15 点强解过载与 `3B` 98 安全热封顶）、血誓战士（`4A` 超 16 级每级 `+1.2%` 反击直伤转化、`4B`、`4C`）、圣辉骑士（`5A` 无锤防空放与单次合一圣环脉冲、`5B`）、暮影刺客（`6A`、`6B` 必耗 1 球防永动）、逐风游侠（`7A` 6s `-8%～-20%` 不破免且首领折半降抗印记与 10 点 6m 阵亡跳传、`7B`）及荒野德鲁伊（`8A`、`8B`、`8C` 四级复苏/治疗/狂热 AI 与 `8C-P` `18%～30%` 猎手印记连续成长）共 18 系 `T [5]` 成长，并全量同步角色技能预览与先驱圣典数值表。
- **内核跨槽协同、`78` 项共鸣差异化与 7 项副系 `T` 替换双源零双吃底账（`V4.4-M01` / `v4.4.0.1`）**：
  - 接通主专精 `P ↔ Q` `5 / 10 / 15` 硬点 `+3% / +6% / +9%` 双向协同至直击、投射物、持续场/机关、祝锤召回、异常引爆与召唤统御全载体；差异化绑定 18 异职 + 8 本职共 `78` 项共鸣并实时赋能持续场脉冲；落地 7 项 `replacesSlot: 'T'` 副系传承技「双源分工 · 零软点双吃」（主系 `hard.T` 提供 `+2%/点` 独立乘区与 `-8%/-15%/-20%` 冷却缩减，底线 `40F`）。
- **专精双页签四合一能力卡、行囊 `L1/L2/L3` 与六色宝石一键原子合并、双态祭坛与征战 70% 主舞台遥测（`V4.4-M02 ～ V4.4-M04` / `v4.4.0.2 ～ v4.4.0.4`）**：
  - 专精页重构为主/副双页签，上线五态结构化成长分类器（`T08`）、三维正交状态徽章、64 组异职/本职深造四合一能力卡、基石联合缺口公式（`S05`）与切换得失对比弹窗；角色页上线生效构筑卡、7 项静态短板 + 第 8 项实战资源断档诊断与 6 组属性来源树。
  - 行囊上线 `500` 件 `L1/L2([值得比较])/L3` 零全量编译列表、诚实三类对比卡及**六色宝石一键原子向上合并**（`batch_combine_gems_v44`，默认每色预留 2 颗 `G2/G3` 护航符文合成，行囊与祭坛双入口共用单次 `rev + 1` 事务）；祭坛上线双态工作台、36 符语同源 `evaluateRunewordReadinessV44` 就绪度与零 RNG `previewToken` 报价防护。
  - 征战页升级为桌面 `~70%` 主舞台（无损保留 `5～8/9/F` 全槽位）与 `[调整远征]` 抽屉，实装 `buildFingerprint` 在线 25 FPS 挂机效率对比、首领高抗/免疫联动破免契石诊断、就绪决策点未释放四因统计、普通模式重战 vs 专家模式只读「英灵陨落复盘卡」、圣杯差 1 件路点追踪与圣典原位返回。
- **双平衡矩阵（`1,080 + 648` 场）重校准、`T01～T12` / `S01～S12` / `OldSave A～H` 终验封版（`V4.4-M07` / `v4.4.0.7 → v4.4.0`）**：
  - 隔离 `DefenseReaction` 代理骰流至 `triggerAndProc` 并打通实机宿主与内核战术减伤/护甲/闪避/降攻同步；重跑生成 `docs/v4.4/V44_BALANCE_REPORT.md`（矩阵 A `1,080` 场五档装备 0 失活、毕业首领击杀率 `100%`、极值比稳定落于 `[3.0x, 4.3x]`、穿装百波死亡 `0`、`300/300` 无作弊卡全绿；矩阵 B `648` 场同流派主攻/循环/铁壁三配点分化全绿）；通过 `OldSave A～H` 八类存量档零垫片加载、资产守恒与城镇洗点门禁 `scripts/v44/test_v44_07_dual_balance_matrix_and_saves.mjs`，四源版本号正式封版 **`4.4.0`**。

## [v4.3.0.17] - 2026-12-22（V4.3 RC 深度机制重构分片 .17：全职业副专精多源合一与 1B/8A 双系合流转化、同向 Stage2+Stage3 相加 100% 满转、98 词缀族跨系闭环与物理法术双吸、词缀 T5→T1→★T0 阶级统一版）

- **全 8 职业副专精「多源合一转化」与 `1B 冰火 / 8A 风火` 单通道双系合流（无历史包袱重构）**：
  - `elements.ts`、`schemaValidator.ts`、`buildCompiler.ts` 与 `secondaryResonanceAndTransmute.ts` 将 `stage3_conversion` 全面升级为多源/多目标契约（`fromElements` + `toElements`，`expandStage3ChannelEdgesV43`），移除早期单元素碎片通道，补齐八职业全系副专精多源归流转化（如 `2B 万疫归毒`、`4A/4B/4C/5B/7B/8B` 全元素归物理、`5A 圣耀洗礼`、`6A 烈焰/雷暴诡雷`、`6B 影毒淬刃`、`7A 凛风霜矢`）。
  - `1B 冰火织法`（`双极织法`）与 `8A 自然灾变`（`灾变合流`）采用单通道双系合流（异系底伤 `30%+30%` 均分双转，原生属其中一系时 `60%` 互补全转）；`conversionStages.ts` 将同源阶段 2 装备转伤与阶段 3 副专精转伤升级为按阶段 1 后基数直觉相加封顶 `100%`（严格保持总和守恒与边序置换不变性）。
  - 修复 `iceFireEvocation1B.ts` 温差爆裂/碎冰爆破未走转化管线、以及 `casterSecondaryEnhancementsV43.ts`（`resolveConvertedPersistentPulseDamageV43`）地面持续脉冲漏读阶段 2 装备转伤的两处漏转问题。
- **「法转物」与「物转法」装备词缀双向闭环（`94 → 98` 词缀族 + 符文/符语镜像 + 物理法术续航）**：
  - `affixesPhysicalAndAilmentV43.ts` 新增 4 个高密度跨系词缀家族（正式词缀池扩充至 **`98` 族**）：`#95 归元凝铁`（法杖/法器/手套/项链阶段 2 全元素转物理 `10%~28%`）、`#96 陨铁塑能`（施法载体附加物理法术点伤 `9~70`）、`#97 裂界塑法`（法杖/法器/灵冠全局物理增伤 `+12%~56%` 与物理穿透 `+2%~12%`）、`#98 魔武破障`（14 类物理兵刃/箭袋/重盔全元素与毒秘增伤 `+12%~56%` 及穿透 `+2%~12%`）；`loadoutCapsAndCarriersV43.ts` 按源元素分组计算阶段 2 转伤溢出，消除多源转伤误报。
  - `runesV41.ts` 为 `R11`（施法载体 `+18` 物理法术点伤）与 `R16`（施法载体 `+20%` 阶段 2 全元素转物理）补齐镜像支持，`runewordsV41.ts` 增强 `v41_rw_d5_verdant_choir` 物理法术与转伤支持；`damagePipeline.ts` 与 `frameCombatResolution.ts` 打通物理法术实伤按 `0.55` 折算系数触发装备吸血、吸蓝与击中回复。
- **词缀阶级统一为 `T5（最低）→ T1（顶阶）→ ★T0太古` 与圣典 Wiki 同步**：
  - `v41ItemFormatterZh.ts`（`formatAffixTierLabelZhV43`）、`v41MainInventoryController.ts`、`v41MercDiffBridge.ts`、`playerCatalog.ts`、`V41SanctuaryPanels.tsx`（`98族`）与 `v43CodexCombatAndMasteryWiki.ts` 全面对齐暗黑直觉 `T5 → T1 → ★T0太古` 展示，同时修复工坊 `v41MainWorkshopController.ts` 对 `v43_aff_*` 词缀的 `W01` 锻造参数选择识别；新增门禁 `scripts/v43/test_v43_17_multisource_transmute_and_cross_affixes.mjs`。

## [v4.3.0.16] - 2026-12-22（V4.3 RC 实机反馈补丁分片 .16：4词缀黄装减量与极品免拆、武器/防具/首饰 38/44/18 部位重平衡、暗金硬核稀有度 -70% & 400 软保底与离线满 500 件自动封口防循环刷满版）

- **4 词缀亮金黄装减量与高阶极品免拆保护收紧**：
  - `lootPipelineV41.ts` 将非图鉴黄装基础切分线由 `0.32 / 0.18` 下调至 `0.22 / 0.14`，并将黄装 4 词缀比例由固定 `50%` 改为按难度阶梯开放（普通 `16%`、噩梦 `20%`、地狱 `24%`、苦痛 `28%`）。
  - `stashAndCombatIntentsV41.ts`（`isSalvageProtectedV41`）与 `SystemModalsAndBanners.tsx` 收紧自动分解保护：开启黄装分解后，普通 4 词缀黄装自动拆解为粉尘与铁匠碎块，仅自动保护高阶 4 词极品（`≥3` 条 `T1`，或 `≥2` 条 `T1` 且全词 `T2+`）、`+技能` 词缀与 `★T0` 装备。
- **非图鉴底材部位权重重平衡（手部 `38%` / 五槽防具 `44%` / 三槽首饰 `18%`）**：
  - `lootPipelineV41.ts`（`BASE_CATEGORY_SLOT_WEIGHT_V43`）对 30 类底材引入装备槽位归一化权重：16 类武器合占 `26.0%`、盾牌与法器/箭袋合占 `12.0%`（手部合计 `38.0%`），头/胸/手/腰/鞋五槽防具合占 `44.0%`（每槽均约 `8.8%`），双戒指 `12.0%` + 项链 `6.0%`（首饰合计 `18.0%`），同时完整保留特定区域 `preferCategories` 定向倾斜。
- **硬核暗金稀有度方案（整体产出下调约 `70%`、软保底拉长至 `400`、高阶追梦分层）**：
  - `UNIQUE_SOFT_PITY_CAP_V41` 由 `200` 拉长至 `400`；引入独立边际递减暗金有效 MF 曲线 `uSample` 并收敛四难度基础暗金率，修复路点小怪波（第 1～4 波）全额继承首领 `uniqueSetMult` 的漏洞（小怪波仅保留 `15%` 暗金区域加成，首领第 5 波全额生效），并为高阶追梦暗金（`minAreaLevel >= 72` / 底材 `reqLevel >= 64` / 苦痛专属）增设 `0.45x` 稀有权重（地狱首领小站 `MF=200%` 挂机稳定在约 `12~15` 分钟 1 件暗金）。
- **离线挂机仓库满 500 件自动封口终止（彻底根治清理仓库后后台反复刷满）**：
  - `offlineClaimV42.ts`（`maybeSealTerminalOfflineStopV43`）、`v41OfflineClaimCoordinatorV4.ts` 与 `offlineLiveRuntimeV42.ts` 在离线挂机因 `STASH_CAPACITY_FULL`（共享仓库达 `500/500`）停止时，立即通过跨库事务执行 `commitOfflineAbortSealV43` 将本次离线计划封口完成（`done = batches`、`unclaimedOfflineSeconds = 0`），彻底杜绝玩家分解清理 400 件装备后被 `kickPendingOfflineIfIdleV43` 后台静默续跑再次刷满仓库；新增门禁 `scripts/v43/test_v43_16_loot_rebalance_and_offline_stash_stop.mjs`。

## [v4.3.0.15] - 2026-12-22（V4.3 RC 实机反馈补丁分片 .15：篝火先驱名册跨重载 slotId 撞车根治与老档无损自愈、圣典 Wiki 全章节深度重构与公式校准版）

- **篝火页「先驱名册」多选/连带误删根因修复与存量撞车存档无损自愈**：
  - 修复 `shellRuntimeFacadeV4.ts` 刷新重载后 `_slotSeq` 重置导致新建角色生成重复 `slotId` 的根因，新增 `slotIdentityRepairV43.ts` 在读档与挂载时自动检测并无损拆分重复 `slotId` / `_v41SlotId`，篝火名册预览与删除交互改为严格按唯一行下标单选锁定。
- **游戏内「圣典（Wiki）」深度重构与全专精公式校准**：
  - 新增 `v43CodexCombatAndMasteryWiki.ts` 全面重写四大核心机制章节（四维属性按武器/施法载体真实收益表、FCR/IAS/Deploy 三轨帧率速查、护甲/抗性/格挡/闪避/双盾五层防御与熊德 vs 圣骑对比、副专精共鸣/转化/传承/基石及 `Lv.40` 预览），同步校准 `masteryNumbers.ts`、`masteryCopy.ts`、`skillPointBreakdownV43.ts` 并接入全文检索；新增门禁 `scripts/v43/test_v43_15_campfire_roster_and_codex_wiki.mjs`。

## [v4.3.0.14] - 2026-12-22（V4.3 RC 实机反馈补丁分片 .14：法系跨职副专精机制增强与法系转物理双路线实装版）

- **法系主修跨职副专精专属机制增强与「法系转物理」构筑路线**：
  - 新增 `casterSecondaryEnhancementsV43.ts` 实装法系跨选物理/异职副系的共鸣、传承与基石协同增强，并开通法系主修转物理直击/物理投射与召唤协同路线，通过 1080 场全职业无作弊平衡矩阵与 300 卡门禁验证；新增门禁 `scripts/v43/test_v43_14_caster_secondary_and_to_phys.mjs`。

## [v4.3.0.13] - 2026-12-21（V4.3 RC 实机反馈补丁分片 .13：档位突破高水位单次提醒防刷屏、篝火建角原子切换零回退旧档与 8A 元素德物理风+地火重构版）

- **右下角档位突破弹窗高水位去重与战时临时 Buff 剥离（修复重复刷屏提醒）**：
  - `codexAndBuildController.ts`（`evaluateAndCelebrateBreakpoints` / `resetSlotBreakpointBaseline`）改为仅基于剥离战时短效增益（`shadowFadeTicks`、`feralRageTicks`、`gravityWardTicks`、`battleCryBuffTicks`、`inquisitorSealTicks` 等）后的永久配装/构筑属性评测档位，并按角色持久化记录各维度历史最高档位高水位（`sl._bpHighWaterV43`）；同步在 `statsAndPierce.ts` 对齐 V4.3 闪避硬上限 `60%`（消除旧 `22%` 阈值跳变）。
  - 建角/读档首次观测静默建立基线（`0` 弹窗），此后仅在永久属性首次向上突破更高档位时提醒一次（洗点或切路线时重置基线），彻底消除战斗临时 Buff 生效/波次过期循环与界面重绘导致的重复刷屏。
- **篝火页新建角色进入游戏原子同步与后台战斗隔离（修复偶发加载旧角色）**：
  - `codexAndBuildController.ts`（`#btnStartPureZeroLegacyLv1`、`#btnCampfireQuickStartLv1`、`#btnCampfireRosterConfirmEnter`、`[data-camp-enter-slot]`）与 `ceremonyAndStageUiController.ts`（`#btnConfirmCreateSlot`）全部改为在关闭篝火进入战场前 `await` 完成 V41 角色会话落盘与切换，并同步更新 `campfirePreviewSlotId`。
  - `v41SanctuaryController.ts`（`syncV41SessionFromHostHero` / `switchOrSyncActiveHostSlotToV41`）引入单调递增切换代次令牌 `_v41SlotTransitionEpoch`（拦截旧角色慢速异步 IDB 回调覆写新角色）、同步预绑定全新内存会话与 `_v41SlotId`、补齐 `STALE_REV` CAS 自动重试并收敛同名模糊匹配；`v41SingleSourceBridgeV4.ts` 与 `shellChronicleStateSyncV4.ts` 新增宿主/V41 槽坐标对齐守卫，`eventRouter.ts` 与 `stageBridge.ts` 在篝火大厅开启期间冻结后台自动战斗步进，杜绝旧角色装备/等级/会话串档回退。
- **`8A 自然灾变` 元素德鲁伊切换为「物理风 + 地火」双系闭环**：
  - `c8_druid/index.ts` 与 `naturalCataclysm8A.ts` 将 `8a_tornado`（`P` 龙卷风径）与 `8a_storm_eye`（`T` 风眼迁移）切换为物理风系（`'phys'`，元素下标 `0`），与 `8a_volcano`（`Q` 火山地裂）及 `8a_cataclysm_keep`（`U` 灾变维持，`'fire'` 下标 `1`）组成物理狂风 + 熔岩地火双系；`frameStepper.ts` 同步更新风火重叠 `1.18x` 脉冲判定，`secondaryInheritanceRuntime.ts`（`8a_inh_*`）与 `directedKeystoneRuntime.ts`（`7+8A`）对齐为物理风伤。
  - `setsC5ToC8V41.ts`（`v41_set_8A_tempest_grove`《苍林雷暴三件套》）、`uniquesC5ToC8V41.ts`（`v41_uniq_c8_worldtree_staff`《世界树风雷长杖》）与 `catalogParityAuditV41.ts`（`160/160` 零废词条门禁）全量对齐为物理+火焰增伤、法术点伤与物理/火焰双穿透；新增回归门禁 `scripts/v43/test_v43_13_playtest_toast_campfire_8a.mjs`。

## [v4.3.0.12] - 2026-12-21（V4.3 Phase 5 终局候选发布版 RC：四源元数据同步、共享静态服务 Stage D 接线、跨版本 CDP 回环兼容与五阶段零踩踏发布门禁归档版）

- **四处版本源与候选发布元数据同步（`V4.3-M13` RC）**：
  - `package.json`、`package-lock.json`、`src/releaseVersion.ts`、`src-tauri/tauri.conf.json` 四处版本源统一同步至候选分片版号 **`4.3.0.12`**（待宿主机跑通真机 Chromium Stage D 10 项套件后可一键切换正式版 `4.3.0`）；新增终局候选门禁 `scripts/v43/test_v43_12_release_candidate.mjs`（校验四源一致性、八职业标准译名与排序、全仓零禁用旧称呼及零 `404` 静态资源响应）。
- **L3 `verify:release` 五阶段防踩踏流水线与共享只读静态服务闭环（`V4.3-M12`）**：
  - `cdp_browser_harness.mjs`（`startStaticDistServer`）与 `cdp_browser_helper.mjs`（`startVitePreviewServer`）正式消费 `STATIC_DIST_ORIGIN` 共享只读 `dist/` 服务（同时严格保留非 `dist/` 临时夹具目录独立建服隔离）；`test_v42_p2_waypoints_and_ecology.mjs` 与 `test_v42_p3_targeted_loot.mjs` 支持 `--browser-only` 消除与 Stage B 内核单测的重复执行。
  - 新增零依赖本地回环 RFC-6455 客户端 `scripts/v41/cdp_minimal_ws.mjs` 并更新 `test_v42_p1_stage.mjs` 通过 `esbuild` 加载 `fixturesV42.ts`，兼容无外部 `ws` 或不同 Node 运行时环境。
  - 严格执行诚实降级契约：受限容器以 `--no-browser` 执行 `verify:release` 时将 10 项真浏览器套件显式记入 `docs/v4.3/V43_RELEASE_AUDIT.json` 的 `skippedRequiresHostChromium` 并保持 `l4ReleaseReady: false`；宿主机执行 `npm run verify:release -- --write-reports` 实跑 Stage A～E 全绿且 `0` 跳过后自动置 `l4ReleaseReady: true`。

## [v4.3.0.11] - 2026-12-21（V4.3 Phase 4 集成分片 .11：1080 场无作弊全职业平衡校准、300 卡零虚拟注入复核、六系 105% 真实破免与 M16 经济节律对齐版）

- **剥离虚拟格挡/闪避兜底与 300 张验收卡全量无作弊接线（`V4.3-M11`）**：
  - `scripts/v41/balance_extended_audits.mjs` 彻底移除 `0.35` 虚拟格挡与 `0.25` 虚拟闪避注入，全量接入真实 10 槽 `CompiledLoadoutSnapshotV41` 属性（`wireRealCompiledLoadoutToWorldV43`）与 **300 张 `V4_VALIDATION_CARDS` 无作弊矩阵**（基石触发 > 0 达 `300/300`、有效增益 > 0 达 `300/300`、秒伤倒挂 `0`、64 代表双职/精研 `64/64` 零死链零溢出）。
  - `scripts/v41/balance_loadout_presets.mjs` 将 `3A 星轨运转` 预设主元素对齐为 `magic` 并为 `6A 机关诡术` 黄装手套对口 `v41_aff_con_deploy_speed`（全 18 专精 × 5 档位合法装备失活槽位 `= 0`）；地狱六系 `105%` 原始免疫首领（`4A/phys`、`1B/fire`、`8A/cold`、`1A/light`、`2B/poison`、`5A/magic`）无破免纯伤严格为 `0`、佩戴对应破免圣物 `6/6` 全击杀。
- **1080 场（360 场景 × 3 种子）平衡倍率校准与 `docs/v4.3/V43_BALANCE_REPORT.md` 归档**：
  - `paladinHandlers5A5B.ts` 调整 `5A` 祝锤脉冲周期 `15F -> 12F` 与基础标量，`assassinHandlers6A6B.ts` 微调 `6A` 哨卫/地雷标量，`shellClassCombatLoopsV4.ts` 收敛 `6A/5A` 满阵维持间隔并区分 `5A-L/R` 锤阵目标；`undeadCommand2A.ts` 与 `summonSyncV43.ts` 补齐 `2A` 军团双员补编、骷髅基础标量及未解锁 `Q` 前的制骨基础骷髅召出；`feralShapeshift8B.ts` 微调 `8B-R` 巨熊重掌与余震系数。
  - 校准后毕业装清波极值比收敛至 **`3.16x`**、毕业装单首领极值比收敛至 **`4.07x`**（双双稳定落入 `3.0x ~ 4.3x` 目标带且 `<= 4.5x`），最高空窗率降至 `30.4% <= 35%`，毕业首领击杀率 `= 100%`，穿装全档位英雄百波死亡率严格 `= 0`（`benchmark_v41_balance_matrix.mjs` 阈值由 `<= 5.0` 收紧至 `= 0`）。
- **地狱路点血量与 M16 经济节律对齐（`zoneEcologyAndRealmsV42.ts`）**：
  - 针对 V4.3 接通直击 `finalPermStats`（`f_soft`）与 `Lv.40` 技能成长带来的地狱伤害跃升，对齐地狱路点生态生命倍率 `1.56x`（保持战役远征与普通/噩梦零变化、既有掉落概率常数零篡改），实测首件定向 MI `P50 = 59.54m`（双种子均命中 `~60m`）、含世界事件六系破免 `P50 = 22.91h / 22.38h`、不含世界事件六系破免 `P50 = 26.57h`（均稳定位于 `[20, 40]h`）；新增 `scripts/v43/test_v43_11_balance_and_m16.mjs`。

## [v4.3.0.10] - 2026-12-21（V4.3 Phase 3 批次 B 分片 .10：UI 词缀有效上限/溢出截断琥珀色徽标与智能穿戴真实边际增益计分版）

- **全流派五维有效上限与帧底线溢出预警引擎（`overflowCapWarningsV43.ts`）**：
  - 新增零 DOM 纯函数模块 `src/core-sim/v4/itemization/overflowCapWarningsV43.ts`（同步扩展 `loadoutCapsAndCarriersV43.ts` 盾牌格挡与最大抗性上限溢出计量），统一输出标准化中文文案 `已达上限 (有效 X / 溢出 +Y)`，完整覆盖：① 阶段 2 物理转元素总和超 `100%`；② `FCR / IAS（按载体隔离）/ Deploy` 触及技能帧底线（`4F` / `5F`）或最高断点（`280% / 180% / 195%`）；③ 主专精四槽与副系传承技能达 `Lv.40` 上限；④ 物理减伤（`50%`）、闪避（`60%`）、招架（`50%`）、格挡（`75%`）、合并法盾（`75%`）、保留效率（`60%`）、最大抗性上限（`95%`）硬上限；⑤ 统一暴击率上限（`80%`）。
- **角色详情面板、高阶遥测抽屉与装备悬浮对比卡琥珀色徽标联动**：
  - `V4BuildTelemetryPanel.tsx` 与 `v4UiBridgeController.ts` 新增 `#v43OverflowWarningsBox` / `#v43OverflowWarningsList` 实时监控条；`codexAndBuildController.ts` 在角色「战斗详情」顶栏 `#charOverflowCapBadgesStrip` 及「专精技能」达 `Lv.40` 技能卡同步渲染琥珀色上限/溢出徽标。
  - `v41EquipCompareAndSmartWear.ts`（`renderEquippedComparisonHtmlV41`）按候选装备实际触及或推高的上限域精准过滤并展示琥珀色 `已达上限 (有效 X% / 溢出 +Y%)` 徽标，无关普通装备保持零噪音。
- **智能穿戴（Smart Wear）真实有效边际增益计分（`equipmentEvaluationV41.ts`）**：
  - `measureLoadoutBenefitV41` 接入分载体攻速帧数与每槽帧底线有效速度截断（`slotFcrCapBySlot / slotIasCapBySlot / slotDeployCapBySlot`），消除触及帧底线或硬上限后虚增评分的问题，使一键智能穿戴与推荐箭头严格仅对未溢出的真实有效边际增量计分；新增 `scripts/v43/test_v43_10_ui_overflow_and_marginal.mjs`。

## [v4.3.0.9] - 2026-12-21（V4.3 Phase 3 批次 B 分片 .9：8A 苍林套/世界树长杖冰火双修对齐、3B 星轨套/特绿/暗金零废机关词条重构与 160 件毕业图鉴全专精审计版）

- **`8A 自然灾变` 专属套装与双手长杖冰+火双系对齐及 `105%` 冰免/破免闭环（`V4.3-M05` / `II-01`）**：
  - `setsC5ToC8V41.ts`（`v41_set_8A_tempest_grove`《苍林雷暴三件套》）将护符与 2/3 件套中的无效闪电穿透与闪电增伤对齐为火+冰双系：`v41_set_8A_amulet` 赋予火焰穿透 `+6%`（与固定词缀 `v41_aff_pen_cold` 组成冰火双穿）及冻伤累积 `+16%`，2 件套补入 `+16%` 冻伤累积，3 件套对齐为 `{ fieldAndConstructInc: 0.24, globalIncByElement: [0, 0.22, 0.22, 0, 0, 0], spellAddedFlat: [0, 16, 16, 0, 0, 0], allPrimarySkills: 1 }`。
  - `uniquesC5ToC8V41.ts`（`v41_uniq_c8_worldtree_staff`《世界树风雷长杖》）同步切换为 `{ fieldAndConstructInc: 0.26, globalIncByElement: [0, 0.22, 0.22, 0, 0, 0], spellAddedFlat: [0, 22, 22, 0, 0, 0], sourcePenetration: [0, 8, 0, 0, 0, 0], chillBuildUpPct: 22 }`，使 `8A` `P(cold)` 风场与 `Q(fire)` 火山场完整吃满增伤、点伤、双穿透与 `accumulateChill` 冰缓。
- **`3B 引力坍缩` 套装、特绿（MI）与暗金零无效机关词条重构（`V-01`）**：
  - `sets18ThreePieceV41.ts`（`v41_set_3B_astrolabe`《星轨阵列三件套》）彻底移除 3B 无法消费的 `deploySpeedPct / constructCapBonus / fieldAndConstructInc`，将 3 件套奖励对齐为 `{ spellAddedFlat: [0, 0, 0, 0, 0, 32], globalIncByElement: [0, 0, 0, 0, 0, 0.24], sourcePenetration: [0, 0, 0, 0, 0, 8] }`，2 件套切换为施法速度 `+14%` 与合并法盾 `+12%`，三部件对齐为热量生成、秘法增伤/点伤与主槽 `Q` 奇点专精。
  - 同步清理 `v41_mi_3B_orrery_crown`（`monsterInfrequents18V41.ts`）、`v41_uniq_c3_pulsar_wand`、`v41_uniq_c3_constellation_gloves`、`v41_uniq_c3_nebula_band`（`uniquesC1ToC4V41.ts`）与 `v41_uniq_c3_starlance_javelin`（`uniquesWeaponLadder16V41.ts`）上的无效机关词条。
- **全量 160 件（18 套 × 88 暗金 × 18 件 V4.2 定向 MI）零废词条自动化门禁**：
  - 同步修正 `3A 星轨运转`（纯秘法热量/星体轨道）单专精装备上的无效火穿/火平伤词条（`v41_set_3A_solstice`、`v41_mi_3A_helios_staff`、`v41_uniq_c3_solar_orrery`、`v41_uniq_c3_corona_astrolabe` 等）以及 `7A 穿云箭术` `v41_uniq_c7_gemini_handxbow` 上的无效机关词条，所有图鉴 ID、底材与槽位保持 100% 向后兼容。
  - `catalogParityAuditV41.ts` 新增 18 专精机制画像与 160 件图鉴零废词条审计，并新增 `scripts/v43/test_v43_09_set_unique_alignment.mjs`。

## [v4.3.0.8] - 2026-12-21（V4.3 Phase 3 批次 B 分片 .8：阶段 2 物转词缀 [10%..28%] 收敛、Lv.40 三段斜率与副系传承解锁、FCR/Deploy 终局高阶断点及全量溢出遥测版）

- **阶段 2 物理转元素随机词缀区间收敛与存量存档零篡改（`V4.3-M10` / `V-02`）**：
  - `affixesMasteryAndConvV41.ts` 与 `affixesProgressionAndChaseV41.ts` 将全部 5 条 `v41_aff_conv_s2_phys_*`（火/冰/电/毒/秘法）随机词缀 T1～T5 区间由 `[15%..50%]` 下调为 **`[10%..28%]`**（`[10%~13%] / [14%~17%] / [18%~21%] / [22%~25%] / [26%~28%]`，瓦尔腐化最高 `32.2%`），保持 `conversionStages.ts` 总和守恒不变；已持久化的历史装备实例完整保留原 `payload`、信封 `payloadSha256` 与 `offlineBuildFingerprintV42`。
- **有效技能等级上限 `35 -> 40` 三段斜率与副系传承 `Lv.40` 解锁（`V4.3-M10` / `V-03`）**：
  - `contracts/ids.ts` 将 `V4_POINT_BUDGET.maxEffectiveSkillLevel` 上调至 **`40`**，`skillPools.ts`（`skillLevelGrowthMultiplierV4`）实装三段成长曲线：`Lv.1~26` 每级 `+5.5%`（`237.5%`），`Lv.27~35` 每级 `+3.0%`（`264.5%`），`Lv.36~40` 每级 **`+1.8%`**（`273.5%`）；同步更新 `buildPreviewAndMarginal.ts`、`masteryNumbers.ts` 与 `skillPointBreakdownV43.ts`。
  - `secondaryInheritanceRuntime.ts`（`inheritanceContinuousFactorV4`）与 `summonSyncV43.ts`（`2a_inh_undead`）统一将 `Math.min(20, effectiveInhLevel - 1)` 拓宽至 **`Math.min(39, effectiveInhLevel - 1)`**，彻底解除副系传承在 `Lv.21` 提前锁死。
- **高阶施法/部署追逐断点、统御 `>120` 软曲线长尾验证与溢出遥测快照（`V4.3-M10` / `V-04`, `V-05`）**：
  - `breakpoints.ts` 将 `CAST_FCR_BREAKPOINTS_V4` 扩展为 `[0, 10, 20, 35, 55, 80, 115, 160, 215, 280]`（受 `4F` 硬底线保护），将 `DEPLOY_SPEED_BREAKPOINTS_V4` 扩展为 `[0, 15, 35, 60, 95, 140, 195]`（受 `5F` 硬底线保护）。
  - `loadoutCapsAndCarriersV43.ts` 与 `loadoutAggregatorV41.ts` 在 `CompiledLoadoutSnapshotV41.overflowTelemetry` 统一输出阶段 2 转伤、四槽/传承技能等级、FCR/部署速度、防御硬上限及统御软曲线（`computeSoftCommandPointsV4`）溢出遥测，并新增 `scripts/v43/test_v43_08_overflow_curves.mjs` 全链路验证。

## [v4.3.0.7] - 2026-12-21（V4.3 Phase 3 批次 B 分片 .7：随机词缀池 86 -> 94 族扩容、中文图鉴/锻造/评估器联动及旧存档/指纹/随机流兼容版）

- **正式随机词缀池由 `86` 族扩容至 `94` 族（`V4.3-M10` Part 1 / `V-01`）**：
  - 在 `affixesPhysicalAndAilmentV43.ts` 正式实装 8 个新随机词缀家族并注册入 `ALL_AFFIX_FAMILIES_V43`（同步导出 `EXPECTED_AFFIX_FAMILY_COUNT = EXPECTED_AFFIX_FAMILY_COUNT_V43 = 94`，并保留 `ALL_86_AFFIX_FAMILIES_V41`、`ALL_AFFIX_FAMILIES_V41` 与 `ALL_64_AFFIX_FAMILIES_V41` 向后兼容别名）：
    1. `v43_aff_phys_global_inc`（`破军之` · 全局物理增伤% · 前缀 · `mtx_caster_inc` · `12%~18%` → `46%~58%` · 全部 `W` 兵刃/盾牌/战靴/重盔/项链 · 支持苦痛 `★T0`）；
    2. `v43_aff_pen_phys`（`裂甲之` · 本源物理穿透 · 前缀 · `mtx_pen_phys` · `3~4` → `13~15` · 全部 `W` 兵刃/战靴/重盔/手套/项链 · 支持苦痛 `★T0`）；
    3. `v43_aff_ailment_mag`（`蚀骨之` · 持续异常强度% · 后缀 · `mtx_ailment_mag` · `8%~12%` → `28%~36%` · 法器 `S`/匕首/爪/战斧/手套/腰带/项链 · 支持苦痛 `★T0`）；
    4. `v43_aff_dot_faster_tick`（`催命之` · 毒素跳伤加速% · 后缀 · `mtx_poison_tick` · `6%~9%` → `22%~28%` · 法器 `S`/匕首/爪/手套/戒指/项链 · 支持苦痛 `★T0`）；
    5. `v43_aff_max_magic_res`（`秘穹圣护` · 秘法最大抗性上限 · 后缀 · `mtx_max_res_magic` · `+1%` → `+5%` · 胸甲/盾牌/灵冠/腰带/项链）；
    6. `v43_aff_loop_slot_t_focus`（`奇谋专精` · 主槽 `T` 技能软加成 · 前缀 · `mtx_slot_t` · `+1` → `+2` · 战靴/腰带/盾牌/戒指）；
    7. `v43_aff_loop_slot_u_focus`（`奥义专精` · 主槽 `U` 技能软加成 · 前缀 · `mtx_slot_u` · `+1` → `+2` · 胸甲/重盔/灵冠/项链）；
    8. `v43_aff_ranged_ballistic`（`贯星之` · 投射物速度% · 后缀 · `mtx_proj_speed` · `8%~12%` → `25%~32%` · 弓/重弩/手弩/箭袋/投掷兵刃/手套 · 支持苦痛 `★T0`）。
- **圣典图鉴、装备悬浮窗、秘法过量抗性投影与智能穿戴评估器全链路对齐**：
  - `playerCatalog.ts`、`combatEffectsV41.ts` 与 `V41SanctuaryPanels.tsx`（`装备词缀词条 (94族)`）补齐 94 族 T1～T5 区间效果预览、自然同义词检索（`持续异常强度`、`跳伤加速`、`飞行速度` 等）与浮点显示精度规整。
  - `v41CarrierAndSoftCurveProjectionV43.ts` 与 `shellLiveDefenseAndPotionsV4.ts` 补齐 `uncapped_magic_resist` 过量抗性缓冲投影，与四系元素最大抗性上限在降抗诅咒/审判光环下保持 100% 对称。
  - `equipmentEvaluationV41.ts`（`measureLoadoutBenefitV41`）接入投射物速度、持续异常强度、毒素跳速及秘法承伤权重，对口流派智能推荐与提升箭头准确识别新词缀收益，非对口流派保持 `0` 虚高膨胀。
- **旧存档、整档码、`offlineBuildFingerprintV42` 与缺省掉落随机流抽取次数 100% 不变性门禁 + 远端部署 `audit:v4-release` 修复**：
  - 新增 `scripts/v43/test_v43_07_affix_catalog_94.mjs`，并同步对齐 4 处历史词缀计数回归套件断言至 `94`。
  - 修复 `v4.3.0.6` 中 `v4LiveSession.ts`（`createDefaultStarterBuild`）默认起始构建被误改为 `Lv.36 / normalMilestonesCleared=2`（副系可用上限 `14 < 已投 16`）触发 `SECONDARY_EXCEEDS_CURRENT_LEVEL_BUDGET` 导致远端部署钩子 `npm run audit:v4-release`（`audit_v4_p5_release.mjs:132`）报错 `illegal !== runnable` 的问题（恢复为 `Lv.33 / normalMilestonesCleared=5 / primaryPoints={14,14,4,4}`），并将 `audit_v4_p5_release.mjs` 及 7 项独立 V4.1/V4.2 纯 Node 确定性门禁全部并入 `run_gates_v43.mjs`（`verify:core` 现覆盖全量 55 项纯 Node 套件）。

## [v4.3.0.6] - 2026-12-21（V4.3 Phase 2 集成分片 .6：内核单源四维属性/攻击双吸合龙、8B 兽爪双曲压缩与 80% 暴击面板 1:1 零误差对齐及 V4.2 秘境检查点向后兼容版）

- **装备与圣物四维属性（`finalPermStats` / `permGear`）进攻增伤与副系转化全链路贯通（`V4.3-M09` / `I-05`）**：
  - `battleWorld.ts` 在 `SimBattleWorldV4.hero` 缓存可选 `finalPermStats`，由 `v4LiveSession.ts`、`loadoutConservationV41.ts` 与 `_auditHelpersV43.mjs` 统一同步 10 槽装备与圣物匣最小不动点结算属性。
  - `frameCombatResolution.ts`（`buildDirectHitModsForWorldV4`）将 `w.hero.finalPermStats` 传入 12 步直击与投射物管线 `computeGenericAttributeIncV4`（`f_soft`），使装备上的力量、敏捷、能量真实放大实战直击/弹道伤害。
  - `secondaryRuntimeBridge.ts`（`evaluateWorldSecondaryPassivesV43` / `extractPermGearFromFinalStatsV43`）、`buildCompiler.ts`、`intentPlannerV41.ts`、`equipmentEvaluationV41.ts` 与 `v41BridgeCombatProjectionV4.ts` 统一将激活装备与圣物的 `permGear`、`liveArmor` 及速度项注入 `buildPermStatSnapshotV43`，编译预览与战斗内核副系转化输出 `1:1` 零误差。
- **攻击载体（`W / B / K / C`，严格排除法术载体 `S`）双吸与击回内核单源闭环（`V4.3-M09` / `I-06`）**：
  - `frameCombatResolution.ts`（`applyKernelAttackHitSustainV43`）在直击与投射物命中结算中统一按载体类型过滤（`baseKind !== 'S'` 且非 `spell`），单源结算含难度/苦痛誓约折算的 `attackLeechRate`、`lifeOnHitFlat` 与 `manaLeechRate`。
  - `shellCommittedActionV4.ts` 与 `shellLiveCombatDriverV4.ts`（`projectHeroHits` / `applyHeroHitSustainV4`）与内核 `kernelSustainApplied` 标记无缝衔接，消除重复回血、阻断法术 `S` 偷取攻击双吸/击回，并确保在线战斗与离线同核分片模拟（`runOfflineSlicedSameKernelV4`）SHA-256 状态哈希完全一致且不改动 `offlineBuildFingerprintV42` 键集。
- **`8B` 兽爪双曲压缩与统一 `80%` 暴击率上限面板 <-> 内核 `0` 误差对齐及 V4.2 秘境恢复兼容（`V4.3-M09` / `V-06`）**：
  - `loadoutCapsAndCarriersV43.ts`（`UNIFIED_CRIT_CHANCE_CAP_V43 = 0.80`）、`loadoutAggregatorV41.ts`、`damagePipeline.ts`、`equipmentEvaluationV41.ts` 与 `v41BridgeCombatProjectionV4.ts` 全链路统一暴击率上限为 **`80%`**（消除旧版面板 `95%` / 聚合器 `85%` / 内核 `75%` 三重分裂）。
  - `v41BridgeCombatProjectionV4.ts`、`v41CarrierAndSoftCurveProjectionV43.ts`、`v4LiveSession.ts`、`loadoutConservationV41.ts` 与 `equipmentEvaluationV41.ts` 全部统一调用 `evaluateEffectiveClawBodyPhysV43` 与 `compressClawBodyScaleV43` 双曲压缩函数，面板兽爪底伤与内核 `resolveIsolatedActionBaseV4('C', ...)` 误差恒为 `0`。
  - `realmEncounterStateV42.ts`（`restoreRealmCheckpointV42`）加固旧版 V4.2 秘境战斗检查点容器与缺省可选字段兜底，老存档秘境断点无损恢复推进。

## [v4.3.0.5] - 2026-12-21（V4.3 Phase 1 批次 B 分片 .5：300 张有向基石卡与 77 项副专精/本职精研传承断链全面清零版）

- **全 300 张有向基石卡（`V4_VALIDATION_CARDS`）零失活、零空转、零负收益闭环（`V4.3-M07` / `IV-01..04`）**：
  - **执行顺序、态势判定与 `Upkeep` 独立周期脉冲（`IV-01`）**：`actionTimingRouterV43.ts` 与 `frameStepper.ts` 将有向基石结算调整至主专精 `customizeActionCreate` 之后（先完成投射物标记、生命/聚气球实付入账与载体帧对齐，再执行基石放大）；`directedKeystoneRuntime.ts` 扩展 `isPrimaryCombatZoneActiveV43` 识别技能静态标签（`projectile / persistent_field / hammer_orbit / construct / aoe`）及英雄持续战斗态势，并在 `stepSecondaryFrameHooksV4` 接入 `Upkeep` 独立 `25F` 周期脉冲。
  - **基石模板校准与前排挡刀/重甲承伤 `DefenseReaction` 折算（`IV-01`）**：校准 `c4_pairs.ts`（`4x+5A -> Upkeep`）、`c5_pairs.ts`（`5x+2A -> Upkeep`、`5x+2B -> Cooldown`）与 `c8_pairs.ts`（`8x+2B -> Cooldown`）；`frameAilmentAndDefenseV43.ts` 在前排召唤物挡刀（`35%`）或双手重甲英雄直接减免承伤（`40%`）时通过独立 `triggerAndProc` 随机流折算触发 `DefenseReaction` 基石（受 `25F` ICD 约束，零触碰 `lootAndForge` 与 `combatHitAndCrit` 暴击流）。
  - **`+7B` 无位移折返飞刃、纯法系 `+4A/4C` 前摇补偿与实付资源账本（`IV-02..03`）**：`NON_PROJECTILE + 7B` 在无驻场物或驻场物原地零位移时追加折返裂变飞刃伤害（清零 9 张 `+7B` `0` 收益卡）；无亡灵在场的纯法系 `+4A/4C` 蓄势前摇由 `+5F` 收敛至 `+2F`、倍率提升至 `1.42 * kScale` 并附带本系蓄势震波（清零 10 张法系 `+4A/4C` 秒伤倒挂卡）；`twinAndBlood4A4B.ts`（`4B` `Q` 实付生命）与 `assassinHandlers6A6B.ts`（`6B` `Q` 实耗聚气球）统一计入 `committedStartupPaid` 驱动 `ActualPaid` 基石。
  - **全系基石死常数升级与元素 `%inc` 接线（`IV-04`）**：新增 `computeScaledKeystoneRawDamageV43` 统一按等级、技能等级与对应元素 `1 + globalIncByElement` 缩放全部 `Unit`、`+8C`、`8x+1A/1B`、`7x+8A` 及通用基石伤害，`4x+2A` 骨盾升级为 `(45 + level * 2.2 + maxLife * 0.04) * kScale` 并附骨片反击；真实 10 槽无作弊毕业装 300 卡实测达成 **`300/300` 触发、`300/300` 正收益、`0` 秒伤倒挂**。
- **全 77 项副专精与本职精研传承六大断链清零（`V4.3-M08` / `IV-05..06`）**：
  - **精研传承 ID 修正与 `1a/1b_inh_enchant` 幂等兵刃点伤接线（`IV-05`）**：修正 `secondaryInheritanceRuntime.ts` 中 `exp4_inh_bloodline`、`exp5_inh_vow`、`exp6_inh_evade` 三处拼写 ID；重写 `1a_inh_enchant` / `1b_inh_enchant` 为基于 `WeakMap` 差分的幂等 `Vec6` 点伤克隆（`1b` 同步作用于主手兼容双手兵刃，彻底消除 `weaponMainLocalFlat ??` 非空数组短路与重复刷新膨胀）。
  - **驻场脉冲触发传承、7 项副资源回复、`T` 槽替换防双嫖与 `0.65` 元素增伤折算（`IV-06`）**：`triggerEngine.ts` 与 `frameStepper.ts` 新增每帧限 1 次的 `persistent_pulse` 传承触发通路（激活 `6A` 机关流与驻场流上的 42 项通用传承，且严格跳过 `hero:*` 装备触发器零污染遥测）；实装全部 7 项 `grantsSecondResource` 每 `35F` 回复副资源（无原生副资源宿主转为下一次 `Q` 槽 `+8% * factor` 增幅）；将 `5b/6b/7a/7b` 替换 `T` 槽补入 `isAlreadyHandled` 并为法器主手补齐技能等级基础点伤保底；全系传承驻场物、荆棘、协同、尸爆与触发器统一接入 `1 + globalIncByElement * 0.65` 缩放与穿透继承。

## [v4.3.0.4] - 2026-12-21（V4.3 Phase 1 批次 B 分片 .4：42 条副专精质变通道全域归一化与功能接线、副手双持职业/武器组限制及持盾预览高阶单手兵刃诊断修复版）

- **全 42 条副专精与本职精研质变通道数值归一化与编译/运行时同源对齐（`V4.3-M06` / `III-01..02`）**：
  - `secondaryResonanceAndTransmute.ts`（`buildPermStatSnapshotV43`）与 `buildCompiler.ts`（`compileBuildV4`）统一 `perm_*` 永久属性快照口径：`perm_command` 校准为 `40 + primaryPoints.U * 3 + commandPerm`（彻底消除 `2B`、`8A`、`8B` 等非纯召唤流派 `0%` 输入饥饿），`perm_deploy_speed` 升级为 `max(deployPerm + iasPerm, round(fcrPerm * 0.6))` 双源折算（彻底消除施法系混搭 `6A` 机关流派 `0%` 饥饿），编译器预览与战斗帧循环 `1:1` 严格一致。
  - 归一化 `c1_elementalist/index.ts` 至 `c8_druid/index.ts` 全部 **42 条质变通道**（18 副专精 + 8 本职精研）的 `inputRange` 与 `slopePerPoint`：保持 `7a_t_pierce_chain` 斜率 `0.08`（`+2` 额外弹射），将 `7b_t_pierce_split` 斜率由 `0.09` 校准至 `1.7`，按千量级池缩比 `perm_max_mana` / `perm_max_life` / `perm_armor` 并提升四维属性、光环投入、武器质量、极速与统御通道斜率，确保 `Lv.99` 常规与重投档下 **0 条 `0%` 饥饿通道**、**0 条前 10 点提前撞顶 `+45%` 废点通道**（第 11～15 点全程有效递增）。
- **3 条功能型质变通道帧循环真实接线与战中重召单位生命存续加成同步（`V4.3-M06` / `III-03`）**：
  - `3a_t_fcr_cdr`（`transmutedCooldownRecovery`，上限 `20%` 冷却恢复）：接入 `actionTimingRouterV43.ts`（`resolveSkillCooldownFramesV43`）与 `frameStepper.ts`，真实缩短技能冷却写入帧数。
  - `6b_t_ias_retain`（`chargeRetainBonus`，上限 `+15%` 充能保留，总保留硬顶 `<= 85%` 且单次至少消耗 `>= 1` 层充能）：同时接入 `assassinHandlers6A6B.ts`（`6B` 凤凰踢击）与跨职业离散充能消耗结算 `settleDefaultSecondaryResourceSpendV43`（未点出时零随机流推进，100% 保持既有确定性回放）。
  - `8a_t_cmd_period`（`fieldPeriodSpeedBonus`，上限 `25%` 周期加速，下限 `8F`）：同时接入 `naturalCataclysm8A.ts`（`8A` 主专精冰风/地火驻场 `15F -> 11F`）与 `secondaryInheritanceRuntime.ts`（跨职业 `8a_inh_cataclysm` / `8a_inh_carrier_field` 自然灾变副职驻场 `20F -> 15F`）。
  - `2a_t_life_unit` / `8c_t_life_survive`（`unitLifeSurvivalBonus`，上限 `+35%`）：在开场 `bootstrapSecondaryAndKeystoneWorldV4` 与战中每次重召骷髅/魔像/猎狼（`buildHeroSummonUnitV43`）全链路实时生效。
- **实机试玩两项装备与双持规则修复**：
  - **副手武器（`W`）双持职业授权、主副手武器组配对与旧存档无损兜底**：新增 `handOccupancyRulesV43.ts`，打通 `equipmentEligibility.ts`、`wearFixedPointV41.ts`、`loadoutCapsAndCarriersV43.ts`、`loadoutAggregatorV41.ts`、`equipmentEvaluationV41.ts`、`intentPlannerV41.ts`、`v41EquipCompareAndSmartWear.ts` 与 `v41MainInventoryController.ts`；严格限定仅 `血誓战士`（单手剑/斧/锤/匕首配单手近战主手）、`暮影刺客`（拳爪/匕首互配或双飞刀）与 `逐风游侠`（`7A` 双手弩、双飞刀或双飞斧）可在 `副手盾匣` 穿戴 `W` 兵刃；`元素法师`、`死灵法师`、`星界术士`、`圣辉骑士` 与 `荒野德鲁伊` 副手仅允许法器、盾牌或箭袋（拦截手动穿戴、「⚡ 一键换装」推荐及详情面板多余副手按钮）；对旧存档已穿戴非法副手兵刃的角色保持存档 SHA-256 哈希零破坏，自动将该副手标记为未生效（`offHandCarrier = null`，纸娃娃恢复单手态并提示原因）且不阻塞任何穿戴防具、卸下或入库操作。
  - **持盾状态下预览未达等级/属性单手兵刃误报 `操作受阻 (BUILD_SPEC_ILLEGAL)` 修复**：修复 `intentPlannerV41.ts` 在干跑预演未达标单手剑/权杖（`mainHand` 进入 `disabledSlots`）且副手已装备生效盾牌/配对副手时，被下游编译器派生的 `UNARMED_SHIELD_UNAUTHORIZED` / `OFFHAND_DUAL_PAIR_MISMATCH` / `QUIVER_REQUIRES_BOW_OR_XBOW` 抢先拦截为 `BUILD_SPEC_ILLEGAL` 的问题，现统一准确显示 `× 未达属性要求（需Lv.XX / 差力量XX）`。

## [v4.3.0.3] - 2026-12-21（V4.3 Phase 1 批次 A 分片 .3：召唤四维与在场比例刷新、驻场物与 8A 风火双元素闭环、持续异常缩放及全局 UI 焦点守卫/圣杯圣典单双手统一收口版）

- **召唤体系四维词缀、Domain-4 攻速断点、穿透继承与战中按比例实时刷新（`V4.3-M04` / `I-01`）**：
  - 新增 `summonSyncV43.ts` 并在 `battleWorld.ts`、`unitsAndCorpses.ts`、`undeadCommand2A.ts`、`beastMastery8C.ts`、`directedKeystoneRuntime.ts`、`secondaryInheritanceRuntime.ts`、`secondaryRuntimeBridge.ts`、`loadoutConservationV41.ts` 与 `v4LiveSession.ts` 全链路打通 `commandPerm`（`deriveCommandModelV4`）、`summonDamageInc`、`summonIasPct`（`computeSummonActionFramesV4`）、`summonLifeInc` 与主人 `sourcePenetration` 继承（覆盖 `2A` 亡灵军团/独行魔像、`8C` 同种狼群/多物种共生、`7+8` 基石猎狼与 `2a_inh_undead` 副职亡灵小队）。
  - 实现 `syncActiveCompanionStatsOnLoadoutChangeV43(world)`：战斗中换装或升级时，在场召唤物按当前生命比例（`life / maxLife`）平滑更新生命上限、攻击标量、动作间隔帧与抗性穿透，并在 `summonCap` 扩容时自动补齐 `8C` 兽群编制，零血条重置或假死。
- **驻场物 `routeMultiplier` 乘区、`8A` 自然灾变冰风+地火双元素闭环与 `3A` 星轨词缀打通（`V4.3-M05` / `II-01..03`）**：
  - `5A` 祝福之锤（`paladinHandlers5A5B.ts`）与 `6A` 机关哨塔/地雷（`assassinHandlers6A6B.ts`）脉冲标量与引爆结算接入副职谐振/质变/基石 `routeMultiplier` 归一化乘区与元素穿透继承。
  - `8A` 自然灾变（`c8_druid/index.ts`、`naturalCataclysm8A.ts`、`frameStepper.ts`）：`龙卷风径`（`P`）与 `风眼迁移`（`T`）原生元素由 `'phys'` 切换为冰冷 `'cold'`，与 `火山地裂`（`Q` `'fire'`）构成冰火双元素驻场；分支 `L` 自动维持冰风与火山双场并存，接入冰/火 `%inc`、`spellAddedFlat`、`sourcePenetration`、冰场脉冲 `accumulateChill` 冰缓累积与风火重叠区 `1.18x` 稳定增幅。
  - `3A` 星轨运转（`astralHandlers3A3B.ts`、`frameStepper.ts`）：星轨脉冲接入秘法 `%inc`、`spellAddedFlat`、`sourcePenetration` 并纳入 `fieldAndConstructInc` 驻场增伤池。
- **持续异常（流血/中毒/点燃）元素增伤与点伤缩放（`II-04`）**：
  - `frameAilmentAndDefenseV43.ts`（`stepEnemyAilmentsV4`）为所有持续异常每跳结算接入同元素 `globalIncByElement * 0.60` 缩放与穿透继承（严格遵守 `V4-M10` 有损消耗守恒律）；`4B` 流血接入主手武器物理伤害加成，`2B` 中毒与 `1B-R` 点燃接入对应元素 `spellAddedFlat` 加成。
- **全局交互控件双层焦点守卫 + 剩余 3 处下拉/输入框保护 + 圣杯/圣典单双手显式标注统一收口**：
  - **第一层全局被动刷新焦点守卫**：升级 `selectDomPreserverV43.ts`、`hudAndViewsController.ts`（`renderAll`）与 `src/ui-shell/index.ts`（`bindUiShellToPorts`）；后台 25Hz/清波被动刷新自动裁剪未激活隐藏页签重绘，且当当前激活视图内存在处于焦点/展开态的 `<select>`、文本/数值 `<input>` 或 `<textarea>` 时自动延后该视图 DOM 重建，待 `change` 或 `focusout` 后无损补刷（顶部生命/法力/经验/波次/战斗日志全程实时跳动）。
  - **第二层全量交互控件原地 DOM 保留**：一次性补齐圣杯流派筛选 `#selV41MainGrailMastery`（`v41MainGrailController.ts`）、战术阈值输入框 `input[data-gambit-th]`（`hudAndViewsController.ts`）与离线派遣路线下拉 `select[data-slot-route]`（`ceremonyAndStageUiController.ts`）的原地 DOM 节点与焦点值保留。
  - **圣杯与赫拉迪姆圣典单双手显式标注**：`v41MainGrailController.ts` 在圣杯卡片与详情面板补齐 `formatBaseHandednessTagZhV43` 单双手标注；`catalogUniquesAndSetsV41.ts` 将全部 21 类主手/副手装备分类（如 `双手长杖·占用副手`、`单手法杖`、`双手巨剑·占用副手`、`双手弓·可配箭袋`、`单手权杖`、`单手轻盾`、`副手法器`、`远程箭袋`）同步至圣典底材、暗金、套装与首领特绿条目副标题。

## [v4.3.0.2] - 2026-12-20（V4.3 Phase 1 批次 A 分片 .2：五载体局部攻速隔离、机关布设速度与容量解锁、光环保留效率、FHR 硬控缩减及三项实机 UI 修复版）

- **五载体局部攻速严格隔离与双持主副手交替算帧（`V4.3-M02`）**：
  - `v4LiveSession.ts` 与 `actionTimingRouterV43.ts` 停止将主手 `W` 武器局部攻速混入 `hero.globalIasPct`，改为按动作载体严格分流：`W` 载体按 `activeHand` 分别读取 `mainHandLocalIasPct` / `offHandLocalIasPct`（`4A` 双刃狂舞、`7A` 双持手弩、`7B` 双持投掷严格交替主副手算帧与伤害；`4C` 破军蓄力读取主手 `W` 总攻速），`B` 圣盾载体仅读取 `globalIasPct + shieldLocalIasPct`（阻断高攻速主手剑污染 `5B` 盾击帧率），`K` 战靴载体仅读取 `globalIasPct + bootLocalIasPct`（靴部攻速真实加速 `6B` 凤凰踢击），`C` 变形兽躯仅读取 `globalIasPct`（封堵 `8B` 持双手长柄偷取武器局部攻速漏洞）。
- **刺客 `6A` 机关布设速度、机关容量扩容与圣辉骑士 `5A/5B` 光环法力保留效率（`V4.3-M03`）**：
  - `actionTimingRouterV43.ts` 将 `construct_deploy` 时域独立绑定至 `hero.deploySpeedPct`（不再误吃武器/全局 IAS）；`assassinHandlers6A6B.ts` 解锁 `constructCapBonus`（哨塔容量 `3 + bonus`、地雷容量 `5 + bonus`，硬顶 `9` 台）并同步 AI 部署阈值。
  - `paladinHandlers5A5B.ts`、`secondaryInheritanceRuntime.ts` 与 `v4LiveSession.ts` 完整接入 `manaReservationEfficiency`（钳制 `[0, 60%]`），按比例真实降低 `5A/5B` 主光环（`20%`）与副职传承 `5a_inh_blessing`（`15%`）锁蓝量。
- **非覆盖防御增益合池与 `globalFhrPct` 硬控恢复帧缩减（`V-05` & `I-06`）**：
  - `thunderArcana1A.ts`（`1A` `U` 能量护盾）与 `twinAndBlood4A4B.ts`（`4A` `T` 刀刃招架）改为与装备词缀基线非覆盖折半合池（上限分别为 `75%` 与 `50%`），并修复穿戴护盾/招架装备时 AI 因 `ratio > 0` 跳过开盾/招架技能的问题。
  - `frameAilmentAndDefenseV43.ts` 与 `frameStepperHelpers.ts` 接入 `globalFhrPct` 硬控帧缩减公式 `max(3, ceil(rawFrames / (1 + globalFhrPct / 100)))`。
- **实机试玩三项 UI/UX 问题修复**：
  - **营地铁匠铺灰白底材直购下拉防自动收起**：新增 `selectDomPreserverV43.ts` 并重构 `v41MainInventoryController.ts` 与 `v41MainWorkshopController.ts` 局部原地刷新逻辑；后台战斗清波触发 `renderAll()` 时仅原地更新金币/粉尘/碎块/余烬数值，保持 `#selV41VendorBase` 等原生 `<select>` 节点及 `<option>` 子树零销毁重建，同时消除行囊与祭坛工坊双视图同 ID 冲突。
  - **施法长杖/法杖/法器单双手显式标注**：修复 `v41ItemFormatterZh.ts` 此前仅对 `W` 物理兵刃输出单双手标签导致 `S` 施法载体缺失标签的问题；`亮金·星穹长杖` 等双手长杖现于副标题、基础属性行及铁匠直购列表完整显示 `双手长杖（占用副手）`，单手法杖与副手法器分别显示 `单手法杖`、`副手法器`。
  - **篝火大厅八大先驱展示顺序调整**：`campfireProfilesV4.ts`、`codexAndBuildController.ts` 与 `buildSynergyEngine.ts` 统一按 `死灵法师 → 逐风游侠 → 血誓战士 → 星界术士 → 荒野德鲁伊 → 圣辉骑士 → 元素法师 → 暮影刺客` 排列篝火舞台弧线热区、双画质立绘、键盘左右切换及副专精推荐药丸。

## [v4.3.0.1] - 2026-12-20（V4.3 Phase 0：临界模块无损预拆、三级并发防踩踏门禁基建、无作弊审计基准与在线波次事务载荷冲突自愈版）

- **在线波次跨库结算「事务 ID 载荷冲突」根因修复与自愈（实机反馈一并收口）**：
  - **根因定位**：旧版 `onlineWaveDispatchV42.ts` 使用静态固定批次号 `online-claim-v2:<slotId>` + `claimWatermark + 1` 生成 `transactionId`，而 `crossStoreV42.ts` 在校验宿主双缓冲版本（`hostRevision`）之前即提前向 `V41` 库写入 `status: 'pending'` 预提交回执；一旦中途遭遇后台自动存盘、切页或刷新中断，该未提交的孤儿 `pending` 回执将永久占据 `claimWatermark + 1` 槽位，导致后续每波（如 `D1 精英裂隙 · 冰冷之原 第 76/2、77/2 波`）因新 `hostBundle` 哈希变化反复抛出 `结算未完成：事务 ID 载荷冲突`。
  - **三层闭合修复**：① `crossStoreV42.ts` 将已提交幂等回执核对与宿主双缓冲 `savedAt === hostRevision` 校验前移至写入 `pending` 回执之前，宿主版本漂移零孤儿回执残留；② `onlineWaveDispatchV42.ts` 升级为单次派发单调隔离批次号 `online-wave-v43:<slotId>:<logicalMs>:<ordinal>`（旧存档已残留孤儿回执无需清档即自动跨过自愈），并对单标签瞬时 `HOST_VERSION_MISMATCH / TX_PAYLOAD_CONFLICT` 自动对齐双缓冲指针重试一次；③ `offlineLiveRuntimeV42.ts` 为看门狗重入 `sealOfflineDurationV42` 递增尝试序号，杜绝跨秒重试哈希冲突。
- **V4.3 Phase 0 六大临界核心模块无损预拆分（全部压至 `<= 21.5 KB`，纯重构零数值改动，`V4.3-M01`）**：
  - 拆出 `v41CarrierAndSoftCurveProjectionV43.ts`（`v41BridgeCombatProjectionV4.ts` `24.0 KB -> 18.0 KB`）、`shellSecondaryFormatV43.ts`（`shellMasteryProjectionV4.ts` `23.9 KB -> 15.5 KB`）、`affixesPhysicalAndAilmentV43.ts`（`affixesMasteryAndConvV41.ts` `22.8 KB -> 19.8 KB`，预留 `.7` 词缀扩容容器）、`loadoutCapsAndCarriersV43.ts`（`loadoutAggregatorV41.ts` `23.0 KB -> 16.5 KB`）、`frameAilmentAndDefenseV43.ts`（`frameCombatResolution.ts` `22.9 KB -> 12.3 KB`）与 `actionTimingRouterV43.ts`（`frameStepper.ts` `22.2 KB -> 19.4 KB`）。
- **代码卫生全代覆盖与三级并发防踩踏门禁总控（`V4.3-M01` & `V4.3-M12`）**：
  - `scripts/check_v4_code_hygiene.mjs` 扩展覆盖 `scripts/v42/` 与 `scripts/v43/`（全仓 333 个受控文件 0 违例）；`scripts/build_targets.mjs` 支持 `--out-dir=<tmpDir>` 彻底隔离测试冒烟构建，禁止任何单测或审计覆写主 `dist/` 或跟踪文档。
  - 新增 `scripts/v43/_auditHelpersV43.mjs`（剥离虚拟闪避/格挡注入的真实 10 槽毕业装无作弊基线工具）、`scripts/v43/run_gates_v43.mjs` 与 `package.json` 标准门禁 `verify:fast`（`<= 15s`）、`verify:core`（多核进程池零写盘）与 `verify:release`（五阶段防踩踏总控）。

## [v4.3.0.0] - 2026-12-20（离线长挂防阻塞与只读战报、在线掉落随机流死循环修复、双画质清波零空台刷怪、本职精研全职业称号修正与逐点数值重构版）

- **P0 离线长挂回归不卡帧 & 只读离线战报输出**：
  - `memoryAndIdbV41Adapter.ts` 将浏览器 `IndexedDbV41StorageAdapter` 升级为 `O(1)` 单键 `get` 与仅写脏键 `mutateKeys`（彻底消除随在线波数增长的全库 `txn42:` 回执游标扫描与全表重写延迟）；`offlineClaimV42.ts`、`offlineTransactionV42.ts`、`offlineLiveRuntimeV42.ts` 与 `v41OfflineClaimCoordinatorV4.ts` 对 `>60s` 离线区间立即启用每批 256 波原子批结算，并加入并发 CAS 冲突重试、`OFFLINE_RNG_PREFIX_CONFLICT` 自动对齐、`unclaimedOfflineSeconds=0` 兜底续领与 F5 冷启动自愈（同步刷新 Preact 顶栏职业/属性），彻底根治切页返回结算半途停滞及强制刷新后卡 `0 DPS / Tick #0` 的问题。
  - 新增 `offlineReportLogV43.ts`，在离线结算完成时向 `战斗日志与只读离线战报（72h 上限 · 已结算只读）` 写入离线时长、清剿波数、经验/金币/秘法粉尘/余烬及保留战利品汇总日志。
- **在线波次掉落 `lootAndForge` 随机流回写死循环修复（解决刷到 15 级仅掉 1 件蓝装）**：
  - 修复 `onlineWaveSettlementV42.ts`、`onlineWaveDispatchV42.ts` 与 `shellLiveCombatDriverV4.ts` 中跨库在线波次结算未将每波初始 `rollByte` 掷骰推进写入 `V41` 存档信封 `runtime.rng.lootAndForge` 的缺陷（避免未掉落波次将 `world.rng.lootAndForge` 反向重置回旧种子导致后续波次永远零装备掉落），与离线逐波结算保持 100% 四随机流同构。
- **新手默认配给一键换装武器全流派命中**：
  - `equipmentEvaluationV41.ts` 修复空装备槽合法填充与未跨整数帧断点时的施法速度（FCR）、攻击速度（IAS）、机关布设速度及法力保留效率连续吞吐评分，解决 18 流派新角色领取新手开荒配给后点击「⚡ 一键换装」部分法杖/权杖/单手剑无法自动穿戴的问题。
- **8bit / HD2D 清波零空台帧无缝刷怪与无鼠标帧率守护**：
  - `shellLiveCombatDriverV4.ts` 改为在清波当帧（仓库未满时）同步立即刷出下一波怪物（零空台帧），将上一波跨库 IndexedDB 落盘解耦至后台 FIFO 队列并行提交，不再阻塞新波次动画与战斗帧推进。
  - `stageBridge.ts`、`eventRouter.ts` 与 `shellStage7And8FacadeV4.ts` 统一 `performance.now()` 单调时钟共享累加器（消除后台定时器清零 `_vsyncAccumMs` 引发的降频饥饿，无鼠标移动仍稳定推进逻辑帧与画布重绘）；`casProtocolV41.ts` 与 `cryptoSha256.ts` 增加已验签 JSON 缓存消除单波重复全量哈希阻塞。
- **圣盾裁决（5B 盾击骑士）与全 18 流派 54 分支变体 4 技能自动循环修复**：
  - `shellClassCombatLoopsV4.ts` 与 `shellLiveCombatDriverV4.ts` 修复全职业 4 技能自动施放循环与机关计数投影，确保 18 流派 × 3 分支态全部自动循环施放 `[5]`、`[6]`、`[7]`、`[8]`。
- **全 8 职业「本职精研」职业称号、远征契印与副专精标题修复**：
  - `src/core-sim/data/index.ts`、`codexAndBuildController.ts`、`ceremonyAndStageUiController.ts`、`buildSynergyEngine.ts`、`statsAndPierce.ts` 与 `craftingAndCube.ts` 统一识别 `secMode === 'class_expertise'`：消除全部 8 职业在本职精研下因残留 `secondaryMastery` 被误显示为双职称号（如圣辉骑士误显示「塑能骑士」及雷霆秘术/冰火塑能有向契印）以及副专精标题重复拼接两遍 `<职业>·本职精研` 的问题。
- **角色界面文案清理与全 18 流派 72 技能 `+1点 / +2点` 逐点数值对比**：
  - 移除 `codexAndBuildController.ts` 中已废弃的「旧版属性觉醒奖励不适用于本版。」描述；新增 `skillPointBreakdownV43.ts` 并升级 `skillGuide.ts`、`masteryNumbers.ts` 与圣典技能页，实时展示 `当前 / +1点 / +2点` 具体数值、关键等级阈值与推荐加点顺序。

## [v4.2.0.18] - 2026-12-18（离线快照边界加固、历史门禁收口与发布工程化升级版）

- **离线 `snapshotV42` 历史完成态边界加固**：
  - `src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts` 引入 `pendingSnapshotV42(plan)`（`Boolean(plan?.snapshotV42 && plan.done < plan.batches)`），确保历史已结算完的 `snapshotV42`（`done === 1`）绝不阻塞后续普通主线远征离线结算，也不会在未解锁路点上绕过 `FROZEN_OFFLINE_PLAN_REQUIRED` 误发旧快照收益；待结算 `snapshotV42` 缺失双库句柄时严格按 `OFFLINE_CROSS_STORE_REQUIRED` 失败关闭。
  - `scripts/v42/test_v42_12_offline.mjs` 新增“已完成历史 `snapshotV42` 不阻塞下一次主线远征且不向未达标路点发奖”专项回归断言。
- **按路点可选 `namedMiBaseChance` 覆盖钩子**：`waypointV42.ts` 与 `targetedLootResolverV42.ts` 在 `WaveLootContextV42['specialtyBias']` 支持可选 `namedMiBaseChance` 覆盖（缺省维持 `NAMED_MI_BASE_POOL_CHANCE_V42 = 0.058`，零全局爆率与怪物伤害改动）。
- **历史遗留门禁与运行态报告隔离闭环**：
  - `scripts/v41/m4_ui_and_e2e_assertions.mjs` 在静态零 404 扫描中过滤内联 `data:` URI 并在关停前调用 `server.closeAllConnections?.()`；`scripts/v41/test_v41_m4_release_gate.mjs` 切换动态版本元数据、将运行态审计输出至 `reports/` 并在通过后干净退出，消除 `setInterval` 句柄驻留挂起。
  - `scripts/v4/test_v4_browser_acceptance.mjs` 对齐 `V4.2-F02` 退役 `V2` 存档正向导入断言，改为验证 `PD-CHRONICLE-V2-` 与 `D2CHRONICLE-V2-` 双前缀确定性拒绝且零状态污染。
  - `.gitignore` 与 `scripts/v41/release_version_meta.mjs` 隔离运行态 `/reports/` 输出，保持测试后 Git 工作树零脏文件；`scripts/v41/audit_v41_release.mjs` 将 `npm run build` 前置于静态 `dist/` 检查之前。
- **CDP `DevToolsActivePort` 双通道启动与宿主机终局套件扩容**：
  - `cdp_browser_harness.mjs` 与 `cdp_browser_helper.mjs` 共享 `startChromiumProcess`（`stderr` + `DevToolsActivePort` 双通道发现）与 `removeBrowserProfile`（容忍 `ENOTEMPTY`/`EBUSY`），在保留 `.17` `ws` 128MB 帧上限与 `close`/`error` 即时拒绝保护的同时彻底消除无 `stderr` 环境启动超时。
  - `test_v42_15_live_browser.mjs` 增补工坊 `150` 粉尘补钥、秘境传送门、死神圣坛、强制召唤与放弃秘境真实物理坐标命中及 `Escape` 焦点回退验收；新增 `test_v42_15_offline_browser.mjs`（纳入 `test_v42_p4_endgame_realms.mjs --with-browser`）、`test_v42_16_hardcore.mjs`（不可变临时 `dist` 副本 5 分钟硬核挂机零 HTTP>=400/零异常门禁）与 `audit_v42_release.mjs`（`npm run audit:v42-release` 一键宿主机发布总控）。

## [v4.2.0.17] - 2026-12-18（V4.2 回归审计闭环候选版）

- **浏览器回归失败清零**：
  - `scripts/v41/test_v41_browser_e2e_journey.mjs` 第 7 步拆分为“路点未达标裸注入拒绝（`FROZEN_OFFLINE_PLAN_REQUIRED`）”与“连续 15 波解锁后冻结 1h `snapshotV42` 单次结算 + 二次拒绝”双断言。
  - `scripts/v41/verify_v41_browser_tab_lease.mjs` 为 `Page.crash` 跨库第 4 波发布阻断恢复启用独立隔离档案（`pd-v41-crash-`），并对 Chromium `< 148`（如 Chrome 145）内核原生 `WebLocks` 禁入 BFCache 行为做精确原因校验，Chrome `>= 148`（如 Chrome 148/159）继续强制 `persisted === true`。
- **圣物偶发抽样抖动消除**：`scripts/v41/test_v41_e2e_flow_mastery_ui_regression.mjs` 将自然材料圣物掉落概率校验与圣物袋 UI 指定双圣物穿戴校验解耦，消除 3,000 抽偶发未命中抖动。
- **硬核挂机零 404 与 Node 22 长连接加固**：
  - 新增 `public/favicon.ico` 并在 `index.html` 与双构建模板内联哥特余烬图标，彻底消除 `/favicon.ico` 404。
  - `cdp_browser_helper.mjs` 与 `cdp_browser_harness.mjs` 支持优先加载 `ws`（128MB 帧上限）、WebSocket `close`/`error` 立即拒绝挂起请求、双环境变量（`CHROME_BIN`/`CHROMIUM_BIN`）及 macOS Chrome 路径自动探测；`test_v42_p1_stage.mjs` 改为按需逐张拉取截图，根除 Node 22.22.3 内置 `undici` 大帧 `1006` 断连挂起。
- **M16 世界事件破免权重校准**：`realmRewardsV42.ts` 将地表裂隙魔君（`world_dclone`，每轮 `+13%` 触发）的“历史未收集破免契石”桶概率校准为 `2.5%`（余下由棱彩方尖与职业技能圣板均分，集齐后自动排除），使计入与不计入世界事件的单角色 6 系破免收集 `P50` 均稳定落在 `20–40h` 目标带内。

## v4.2.0-rc (V4.2 Waypoint Ecology, 18 Targeted MIs, Four Endgame Realms, 100% Per-Wave Offline & Dual-Store Atomic Archive)
- **20 路点狩猎矩阵、22 专属怪物生态与双画质 668 图集闭环（`.1`～`.6`, `.9`）**：落地五幕 20 张直达狩猎路点 × 三难度 × WT0～WT3 苦痛誓约与恐怖地带（最高 `Lv.99`），补全 22 类生态怪物抗性/禁免保护、诅咒/持续伤害/反伤 ICD/燃蓝战术底线与五波固定循环，扩充双风格图集至 `668` 条目并校准双画质高密度三战道纵深站位。
- **12 图 18 件专精特绿（MI）独立软保底、路点特产偏置与 G4 完美宝石直掉（`.7`）**：解除非首领特绿封锁，按每件 MI 独立连续未得计数软保底与 `85%` 定向锁定分支结算；实装女伯爵独立双抽（附加抽 `<= R18`）、剥皮腐沼地狱 `G4` 直掉、星界断层刻面珠归一化加权与圣物子池倾斜，且缺省上下文保持 V4.1 零回归。
- **跨库两阶段原子提交回执、三钥/精华/绝望圣印经济与单钥粉尘补缺（`.2`, `.8`）**：建立 `commitCrossStoreV42` + `txn42:*` 幂等回执与 `resolveHostV42` 冷启动恢复协议，打通红门三钥、四色魔神精华、WT3 `alvl >= 85` 绝望圣印、世界事件进度封顶与工坊指定单把补钥，杜绝失租或崩溃下的半扣、半发与混档。
- **四大终局秘境、地表裂隙魔君事件与逐帧检查点/持久破免权益（`.11`, `.14`, `.15`）**：实装秘密奶牛牧场（`15,000` 金币 3 波 24 单位）、次级红门三魔窟（缺失器官轮换必掉）、混沌崔斯特瑞姆（首通自选未收集破免、后续随机补缺、全齐转本职技能圣板 +3 余烬）、WT3 绝望死神圣坛（3 圣印返 5 余烬或 6 余烬代付，双路径必掉天然 `★T0` + 未拥有优先暗金刻面珠）与在线安全边界世界事件，支持波内帧级检查点恢复与仓满权益保留。
- **冻结历史快照逐波 100% 等效离线结算、双库一致整档码与发布工程化收口（`.10`, `.12`, `.13`, `.15`, `.16`）**：路点首次连续 3 轮（15 波）解锁离线、换装 1 轮（5 波）复验，离场冻结 `snapshotV42` 逐波调用在线同源结算且特殊遭遇严格隔离；支持 `PD-CHRONICLE-V41-BUNDLE-` 跨场景整档导出导入；收口 `F-01`～`F-10`（统一 8 职业正式译名、动态版本源、无 `.git` 容错与 CDP 测试加固）并完成 M16 独立种子经济分位数复验。

## v4.1.0.21 (Single-Active-Tab Lease Lock, Offline Single-Claim Safety, 360-Scene Balance Matrix & Release Closure)
- **单活标签页租约锁与 BFCache / 崩溃恢复（`v4.1.0.16`～`v4.1.0.18`）**：引入 `Web Locks + BroadcastChannel + IndexedDB CAS` 三层单活写守卫（`tabLeaseWriteGuardV41.ts`），拦截后台失租标签页与 `SAVING` 阶段无令牌旁路写，覆盖真实多标签接管、BFCache 往返驱逐与渲染进程崩溃自动解锁续领。
- **装备词条实战机制、MF 经济统计与 24 圣物/18 刻面珠生命周期（`v4.1.0.12`～`v4.1.0.15`）**：打通随从救援与硬核防暴死回归、全暗金/套装/符语实战触发与词条对偶生效、6 档 MF 单调性与在线/离线收益一致性、以及地狱自然破免契石与彩虹刻面珠镶嵌/冷重载闭环。
- **全职业 360 场景平衡矩阵收敛与双视口浏览器全旅程验收（`v4.1.0.19`～`v4.1.0.21`）**：收敛 `8B` 野性变形超模曲线并补齐 `5A`/`6A` 装备缩放，使毕业装单首领极值比收敛至 `4.41x <= 4.5x`；交付零外部依赖 CDP 桌面端 `1280×800` 与移动端 `390×844` 端到端验收门禁及单文件 `file://` 离线字体许可证打包。

## v4.1.0.11 (Nano Banana Full V4/V4.1 Sprite Expansion: +91 Logical Assets / +182 Dual-Tier WebP Sprites & Full UI/Stage Wiring)
- **补齐新增专精与召唤/机关战场立绘（+6 组 `hd2d_units` + `fc8_units`）**：新增血誓战士第三专精《破军巨武》重甲战戟立绘（`zealot_colossus_4c`）、荒野德鲁伊第三专精《野兽统御》鹿角猎主立绘（`druid_beastmaster_8c`）、暮影刺客《凤凰武学》火凤双爪武道立绘（`assassin_martial_6b`），以及 V4 新增召唤物《荒野渡鸦》（`sum_raven`）、《荆棘毒藤》（`sum_poison_vine`）与机关《烈焰捕兽阱/聚能诡雷》（`sum_clockwork_trap`），完整接入实时战斗舞台、纸娃娃神龛与 `v4ActionVisualAndAudioMap.ts`。
- **补齐五大动作载体与 18 主/副专精技能特效徽章（+9 组 `hd2d_vfx` + `fc8_vfx`）**：新增 `B` 载体圣盾猛击（`vfx_shield_bash`）、`K` 载体流火飞踢（`vfx_dragon_kick`）、`C` 载体野性兽爪撕裂（`vfx_feral_claw_rend`）、星轨环绕（`vfx_astral_orbit`）、巨武崩山裂地（`vfx_colossus_slam`）、灭世火山熔岩（`vfx_volcano_fissure`）、回锋旋刃飞斧（`vfx_boomerang_axe`）、沸血新星（`vfx_blood_nova`）与狼王猎印战嚎（`vfx_pack_howl`），同步修复 `4C`/`8C` 主副专精技能树图标索引与 `C` 路线副修徽章回退问题。
- **补齐 V4.1 全 30 类装备底材空白、六色四阶 24 宝石、11 专属圣板/六系破免契石、四大通货与 R01..R24 独立雕刻符文（+76 组 `hd2d_icons` + `fc8_icons`）**：新增单手战斧/断界狂斧、圣堂权杖、毒骨短匕/虚空裂喉匕、双手泰坦战槌、破城审判重弩、疾影飞刀、回锋飞斧、星穹双手长杖、星魂秘典、赫拉迪姆棱镜、疾风武道轻靴 13 款缺失底材图标；新增六色四阶（绯红/苍蓝/煌黄/翠绿/幽紫/骸骨石 × 碎裂/标准/无瑕/完美）共 24 款演进宝石图标；新增物理/火/冰/电/毒/秘六系破免契石与三大职业技能圣板、群灵狂猎板、巧匠机关板共 11 款圣物图标；新增金币/奥术粉尘/铁匠碎块/世界石余烬 4 款通货图标；新增 `R01`~`R24` 共 24 枚独立赫拉迪姆石刻符文图标；全量接入行囊、随从四槽、检视台、悬停对比浮窗、3×3 圣物匣、160 圣杯图鉴、工坊祭坛与八章圣典（总图集由 318 张扩充至 500 张双风格 WebP）。

## v4.1.0.10 (Full Flow, 18-Mastery & Dual-Viewport UI Regression Audit & Boundary Fixes)
- **全链路端到端回归门禁（`npm run test:v41-regression`）**：新增 `test_v41_e2e_flow_mastery_ui_regression.mjs`，在真实启动的四层浏览器宿主上覆盖 **18 条主专精（1A~8C）× 五大载体（W/S/B/K/C）实战循环与秒伤校验**（含 5B 空手持盾、6B 拳爪+重铁靴踢击、7A 双持手弩、6A/7B 同类双投掷、8B 长柄变形狼熊）、**营地全流程闭环**（开荒补给→铁匠铺→工坊精铸→共享仓库→随从四槽直穿→3→6→9 格圣物匣扩容与职业技能板/寻宝小符装配→存档导出导入）以及 **桌面端 `1280×800` 与移动端 `390×844` 双视口零泄漏巡检**（160 圣杯图鉴、88 暗金 / 86 词缀 / 24 圣物双向法典、悬停属性差值对比与零 DOM/Canvas 异常文本）。
- **修复随从与英雄主副手切换边界冲突（箭袋 / 双投掷自动退槽）**：修复随从穿戴「弓/重弩 + 箭袋」后换穿单手短杖/权杖/单手剑时箭袋残留于副手槽的问题（`simulateMercEquipmentSwapV41` 自动退回箭袋，并在 `wearFixedPointV41.ts` 补齐随从槽 `QUIVER_REQUIRES_BOW_OR_XBOW` 与 `SOCKET_BOUNDS_EXCEEDED` 硬约束）；同步修复英雄双持飞刀/飞斧（6A/7B）一键换穿单手近战或异类投掷武器时触发 `ILLEGAL_DUAL_THROWING_PAIR` 阻断的边界，现已自动退回冲突副手兵刃。
- **打通共享仓库直穿随从四槽与实战盾牌格挡/物减结算**：由于有价值多孔符语长柄/法杖/轻盾掉落时会自动入库共享仓库，新增仓库卡片与检视台「随从」直穿支持（旧装原路退回原容器并受 48/500 容量保护）；同时将随从副手盾牌格挡率（`<= 75%`）与物理减伤正式接入实时战斗受击结算（`v41SingleSourceBridgeV4.ts` + `shellLiveCombatDriverV4.ts`）。
- **补齐随从穿戴门槛拦截、圣物匣九宫格实时词条与全中文提示**：随从穿戴新增未达等级/属性门槛前端拦截提示与槽位失活徽标，随从摘要栏实时展示 `格挡 X%`；修复 3×3 圣物匣格子固定显示泛化占位语的问题，改为实时渲染每枚圣物/职业大板/小护符的具体中文属性，并在角色面板第 4 区补齐击回、双吸与召唤增伤展示，同时为 `hudBreakpoints` 增加重挂载空指针保护及补全宝石/符文合成错误码中文化。

## v4.1.0.9-phase3 (88-Unique Weapon Tier Ladder, 24-Relic Satchel Depth & 4-Slot Mercenary Base Unlock)
- **补齐长柄战戟暗金空白与全主力兵刃暗金成长阶梯（72 → 88 件暗金，160 圣杯图鉴）**：新增 `uniquesWeaponLadder16V41.ts`（8 职业严格对称各新增 2 件标志性兵刃/重靴，每职业 11 件暗金）。为长柄战戟（`polearm`）补齐普通开荒《血誓破阵长戟》至地狱毕业《荒古盗墓苍穹戟》双阶梯；同时补全单手剑、单手斧、双手剑、双手重槌、权杖、拳爪、猎弓、重弩、手弩、箭袋、投枪、飞刀、飞斧、重铁靴全部 14 类单暗金兵刃的「普通/噩梦开荒过渡 → 地狱终局毕业」成长阶梯，全部 20 类武器/副手/战靴底材现均拥有 `>= 2` 件跨难度暗金。
- **扩充 3×3 圣物匣护身符构筑深度（14 → 24 种圣物）**：在保留 6 枚地狱破免契石与 8 种基础圣物的基础上，新增中期可刷的三系职业技能大板（`奥术秘传` / `圣武战魂` / `荒野巡猎` 占 2 格，`+1` 本职主专精技能，同族限佩 2 枚最多 `+2` 级）、召唤狂猎与巧匠机关大板，以及寻宝率（`+14% MF`）、三元/毒秘点伤与增伤、攻速/施法/打击恢复双速、击回与暴击小护符。
- **解锁随从独立四槽（新增 `mercOffHand`）与铁狼/游侠全底材穿戴投影**：扩展 `MERC_EQUIP_SLOTS_V41` 支持主副手/头/甲四槽并内置双手兵刃与副手盾球智能腾位换装（保留弓/重弩+箭袋合法组合）；全面放开第三幕铁狼对短杖、长杖、权杖及副手轻盾/圆盾/法球的穿戴与法术施法帧秒伤投影，以及第一幕游侠随从对重弩、投枪与箭袋的穿戴支持。

## v4.1.0.8-phase2 (Stratified 86-Affix Pool, Progressive alvl Gating, Caster/Chase/Sustain & Full Mastery Symmetry)
- **蓝黄与精铸词缀池由 64 组扩充至 86 组（按 `alvl` 双层渐进解锁）**：遵循「易于上手、难于精通」曲线，普通前期（`Lv.1~18`）仅解锁直觉手感词缀（战靴 `%FRW` 移速、武器/手套/戒指击中回血 `LoH`、战靴物理踢击点伤、防具/盾牌 `%FHR` 打击恢复），确保低级词缀池干净不稀释；噩梦起（`Lv.24+`）渐进解锁高阶构筑与暗黑追逐词缀。
- **补齐法系蓝黄武器词缀与经典手感/续航追逐词缀**：为短杖、长杖、法球及施法部位新增火/冰/电与秘法/毒素两系 `%伤害提高` 及 `法术附加点伤`；补齐手套/箭袋/项链全局攻速 `%IAS`、攻击生命偷取与法力偷取（双吸）、全局暴击率+暴击伤害、以及 `%MF` 魔法寻宝率，并完整接入实时战斗命中回血/回蓝（`applyHeroHitSustainV4`）与流派收益评估器。
- **补全专精机制对称词缀与非套利工坊精铸闭环**：新增冰冷/闪电/毒素三系野性变形兽爪点伤（凑齐五系兽爪）、战靴火焰+闪电踢击点伤、`%召唤物伤害/攻速/生命坚韧` 复合词缀、二阶 `物理→秘法` 转伤，以及最大冰抗/电抗/毒抗上限（`+1%~+5%`）；全部 86 组词缀均通过 W01 定向精铸耗散非套利证明（`Psi(S)`）、装备中文词条渲染与悬停属性对比差值验收。

## v4.1.0.7-phase1 (P0 Five-Carrier Combat Bridge, Soft-Skill Domains, 6-Element Pierce & Class Skill Whitelists)
- **五大隔离动作载体（W/S/B/K/C）实战与面板全链路打通**：新增零 DOM 桥接模块 `v41BridgeCombatProjectionV4.ts`，彻底解决此前实时战斗仅读取 `mainHandCarrier.effectivePhys` 的断层。圣盾裁决（`offHandCarrier` 盾击底伤+护甲协同+格挡）、凤凰武学（爪击攒球+`bootCarrier` 战靴踢伤释放与靴速）、野性变形（`clawBodyScale` 兽爪倍率与 `clawBodyFlat` 物理/元素点伤）、七大法系专精（纯法术等级基准 + `spellAddedFlat` 法术平伤，消除拿高底伤物理剑法伤反超短杖的问题）以及双持副手武器与兵刃元素平伤（`localFlat`）现已 1:1 计入实战秒伤、角色面板与装备悬停对比徽标。
- **三系职业技能、槽位专精与传承软等级全面生效**：`classSkills`（+1~3 本职技能）、`primarySlotSoft`（建势 P / 主攻 Q 等槽位软等级）与 `inheritanceSpecificSoft`（副系传承技艺软等级）现已完整映射至角色技能树 `实战 Lv.X`、副专精跨界技等级与实时战斗技能成长乘区。
- **六系独立本源穿透、地狱溢出抗性与召唤/机关/防御机制闭环**：修复此前六系穿透被 `Math.max` 压成单一闪电穿透及地狱抗性先封顶 75% 再扣难度惩罚导致无法堆满的缺陷；物理与秘法等六系穿透、四系独立最大抗性上限（`maxResCaps`）、移速（`%FRW`）、盾牌格挡/武器招架/闪避/棱镜法盾抵伤、永久统御与召唤上限（`commandPerm` / `summonCap`）、机关总容量与布设速度（`constructCap` / `deploySpeedPct`）均已在面板与实战攻防循环中生效。
- **职业技能词缀底材白名单补齐**：`圣武战魂` 补入单/双手剑、单手斧、双手重槌、长柄战戟、匕首、手弩与轻/重战靴；`荒野巡猎` 补入重弩、手弩、飞刀、飞斧、双手重槌、长柄战戟与短杖；`奥术秘传` 补入死灵毒骨常用的匕首底材。

## v4.1.0.5 (Live Tactical Gambit AI Wiring & Progressive Altar / Tactics UX)
- **战术 AI（Gambit）与三大姿态真实驱动战斗内核**：修复 V4/V4.1 实时战斗技能循环此前未读取 `gambitPreset` 与 `Game.gambits` 的断层；`⚡速刷清场 / ⚖均衡推进 / 🛡稳健保命` 三大姿态与高级规则（技能启停、紧急饮药血线%）现已 1:1 实时改变全 8 职业的攒能释放阈值、护盾提前续杯时机与自动饮药比例。
- **三层渐进式战术定制界面 + 战场一键切姿态**：在【征战】面板顶部新增一键切换 `⚡速刷 / ⚖均衡 / 🛡稳健` 的战术胶囊；在【角色→自动战术】按「1. 零门槛三姿态说明卡 → 2. 按需展开的高级优先级规则抽屉 → 3. 默认折叠收纳的多套方案槽与流派分享码（去除 PD3.1/V3 开发术语）」分层呈现，新手零负担、老手可深度调优。
- **赫拉迪姆祭坛渐进分组与上下文动态减负**：将工艺按「★ 开荒常用 → ◆ 进阶精铸 → 🔥 终局秘仪」渐进排序并去除选项上的 `W01..W10` 开发编号；根据当前所选工艺动态隐藏无关的参数下拉框（如打孔/拆解自动收起宝石词缀与符文宝珠选择器，镶嵌符文仅展示符文选择器）。

## v4.1.0.4 (Loot Leveling Curve, Hover Tooltip & Equipped Diff, Stash-Workshop & Onboarding UX)
- **掉落等级与底材/词缀阶梯算法重构**：普通/噩梦推图期按 `min(地图等级, 角色等级+2)` 平滑对齐可穿戴门槛，恐怖地带自动对齐 `effZoneLvl`；将底材抽取改为难度阶梯与等级邻近度加权（消除噩梦/地狱狂掉 Lv.1 普通白材），词缀阶位向当前地图高阶倾斜，并为暗金/套装固定词缀与掉落符文补齐等级上限校验；统一卡片与副标题的真实 `effectiveReqLevel` 显示。
- **恢复鼠标悬停浮窗 + 新增与在身装备的实时属性对比**：打通 `HoradricHoverTooltip` 对 `[data-v41-select-uid]` 与 V4.1 符文的悬停识别；鼠标悬停与左键点击装备卡片后，悬浮框和左侧检视台均实时计算并展示与当前在身装备（含双戒指槽与双手/主副手替换）的攻防差值（兵刃基伤、法术点伤、伤害加成、技能等级、生命/法力、护甲/物减、四抗总和、攻速/施法/移速）与未达门槛预警。
- **背包/仓库/穿戴/分解结构性闭环**：赫拉迪姆祭坛原生支持直接读写 `[共享仓库]` 装备（解决有价值底材自动入库后在祭坛列表找不到的问题）；支持从共享仓库一键穿戴、双手武器与单手+盾自动腾位换装、未达等级/属性门槛防误穿失活拦截、双戒指槽择优的流派智能「⚡一键换装」（同步修复战斗页快捷换装失效）；左侧检视台补齐单件「♻ 分解 (+金币/+粉尘)」按钮与高价值装备二次确认保护。
- **易于上手、难于精通的渐进式引导**：圣物匣与营地铁匠铺按当前角色等级与专精流派分层置顶「当前可立即佩挂/适配开荒底材」，将地狱破免契石与越阶底材归入进阶分组，全链路错误码统一为直观中文指引。

## v4.1.0.3 (Round-3 Playtest & Architecture Purification)
- **背包 48 格容量统一与实时计数同步**：统一全栈随身背包硬上限 `BAG_CAPACITY_V41 = 48`，打通 `V41LiveSession.inventory` 与顶部 HUD、战斗远征面板、行囊页的实时计数同步（修复一直显示 `0/48` 及无限塞入几百件装备问题，超额掉落与历史超上限存档自动无损转入共享仓库）。
- **有价值符语底材自动入库 & 0~1 孔白材自动分解**：新增 `isValuableRunewordBaseV41` 精确匹配 36 条 2~4 孔符文之语合法载体，掉落时直接自动存入同域共享仓库；`0~1` 孔及非符语灰白底材进包即自动分解为金币与奥术粉尘，并修复 `🧹秒拆` 快捷开关误关白材分解的问题。
- **特绿 / 暗金 / 套装章节等级门槛与掉率校准**：为 144 件终局目录装备补齐章节最低区域等级 `minAreaLevel` 与底材等级门槛，严格限定特绿仅首领波次可掉落，初始低级地图（`alvl < 9`）零暗金/绿套/特绿掉落，彻底杜绝第二/三幕装备（如《特绿·渴血断界斧》《白骨君王短杖》《脉冲星辉短杖》）在初始与第一幕越章刷屏。
- **全界面开发路线标号（1A..8C）隐藏 & 副专精开发术语净化**：移除面向玩家界面的 `1A`..`8C`、`路线 A/B/C` 标号以及 `焦点`、`联动转译/显式转译`、`24.5BP`、`桶3乘区`、`Strike×Tempest` 等开发术语；在游戏内【圣典】（Wiki）`双专精百科` 章节完整收录 18 条副专精流派与 56 种双职契印机制，并在角色副专精面板提供一键跳转按钮。
- **彻底剥离并物理删除 5 个遗留装备 JSON**：移除 Stage-7 `InvariantAuditorCore`、`devInspectorController`、`shellDagAndSlotsV4` 与 `data/index.ts` 对 `uniques.json`、`sets.json`、`runes.json`、`runewords.json`、`jewels.json` 的静态依赖（统一派生自 V4.1 单一数据源），物理删除上述 5 个文件并写入 M4 发布门禁永久防回退。

# 永暮（PerpetualDusk）· 版本演进与架构升级变更日志

## [2.0.0-v102] - V3 · S7 终局与发布验收阶段 (v3.s7.r1)

### S7 终局平衡、40 专项对照、多窗口离线统计与四端发布验收 (`docs/v3/BUILD_V3_ACCEPTANCE.md`, `VALIDATION.md`, `Q113–Q136`)
- **四端统一 V3 运行时桥接与官方审计入口 (`src/main.ts`, `src/core-sim/v3/s7ReleaseAuditor.ts`, `scripts/audit_v3_release_matrix.mjs`)**：在 `src/main.ts` 接入隔离 `PerpetualDuskV3` 桥接与 `createPlatformV3StorageAdapter`（保持 `package.json` `"version": "2.0.0-v102"` 不变，旧库 `PerpetualDuskChronicleDB_v2` 零改动），并提供 `npm run audit:v3-release` 与 `npm run test:v3-s7` 严格退出码门禁。
- **`BUILDS.md` 40 项（`01–40`）正反撤除对照与零资产可达实证**：全量跑通 `01–40` 共 40 组构筑在 `0/0/0` 隔离副点下的正反机制断言与 `15/10/10` 满副点双职基石兼容性，完成专项 `03` 冰弓新档 `N -> M -> H` 零资产推进与 `[黄ED弓 + 60%黄箭袋 + 40%元素橙手]` 非暗金 100% 转冰替代毕业验证。
- **16 主路线同投入 `4:3:3` 分桶平衡与 `Q127` 属性分化审计**：完成 16 条主路线双副职独立推进（覆盖全部 `8/8` 副专精、`WT1` 30 分钟连续零停机）、八大主专精同职 `A/B` 前五核心属性差异 `>=3`、同路线子流派差异 `>=2` 以及召唤不吃本体法装 / 持续不吃暴伤 / 散件不绑华戒三项实测证明。
- **多窗口（`1h / 8h / 72h`）30 种子在线/离线配对审计与 `Q132` 性能浸泡基准**：普通与复杂路线 `6 × 30 = 180` 组在线离线配对最大相对误差 `0.00%–0.01%`（远低于 `15% / 20%` 上限），稀有掉落与遭遇死亡通过 95% Wilson 置信区间检验；常规/极端 10 分钟帧耗 `P95 <= 0.24ms`、三档画质摘要逐位一致、`100` 次对比/寻优与 `10` 次 `8h/72h` 离线耗时全部达标，`8h`（48 采样点）浸泡零时钟漂移、`100` 次切页零监听泄漏、17 号篝火多端静置 `60s` 零逻辑 RNG 消耗。
- **发布证据与核对签字单归档**：新增 `docs/v3/S7_EVIDENCE.md` 与 `docs/v3/RELEASE_CHECKLIST_Q1_Q136.md`（含剩余风险与零破坏回退协议）。


## [2.0.0-v102] - V3 · S5 篝火选人补齐 & S6 挂机与页面阶段 (v3.s6.r1)

### S5 补齐 + S6 17 号《庇护所营地与先驱篝火》重构 (`docs/17_CAMPFIRE_REFACTOR.md`, `17:F01–F12`)
- **全屏圣域营地与三态互斥大厅**：落地 `#080B10/#1A232B/#24282A/#FFD18A/#B65322/#D8CEB6/#C6A46A` 庇护所夜色篝火视觉体系与 `75/15/7/3` 构图预算，严格分离启动异常态（`loading`、`load_error`、`readonly_recovery`）与就绪三态（`归来`、`名册`、`初见` 四步建角），移除首页教学墙、机制数字墙、删档按钮与正式域平行满级沙盒入口。
- **八修先驱共源热区与交互防护**：绑定 `MasteryIdV3` 八大先驱与 `56` 组有序主副双职预览（支持 1 级预选双职契印并在 10 级解锁副池投入），内置 `>=44×44px` 触控热区、名册点击纯预览零写盘、普通/专家切域 `requestEpoch` 防晚到串域、专家阵亡只读英灵纪念与待处理危险事件原态续接、无角色静态圣典往返、单飞幂等建角与分层 `Esc` 回退，以及受控 Web Audio 篝火环境音。

### S6 自动化、方案、战术与离线状态机内核 (`docs/v3/AUTOMATION.md`, `BUILD_V3_AUTOMATION.md`)
- **挂机目标与多件互补候选寻优 (`goalAndOptimizer.ts`)**：实现手动优先/自动识别 `Goal`、`16` 路线默认与 `40` 流派意图模板、终态硬约束校验（如 `[高ED弓 + 60%转冰箭袋 + 40%转冰手套]` 达 `100%` 放行，缺手套剩 `60%` 硬拒）、标准 `Top-8` / 深搜 `128 -> 32` 可取消束搜索、固定三组种子（`11, 23, 47`）`60s` 清场 + `120s` 首领有限战斗模拟，以及连续 `2` 次 `>=5%` 增益且 `>=300s` 冷却的安全自动换装防抖门禁。
- **6 槽方案、16 行可视战术与 `PD3.1.` 分享码 (`presetsAndTactics.ts`)**：支持普通开放 `1` 槽/噩梦全开 `6` 槽、`X02` 多方案引用保护、免费/付费(`500+50L`)/地狱通关已登记点表免费切换、实时生命蓝量上限夹取与冷却保持、`<=16` 行 `× <=4` 条件白名单战术序列（含紧急药水优先、`25F` 连续空转强制回退、禁普攻无输出告警暂停）及拒绝重复键/原型键/超深超长载荷的 `PD3.1.` 分享码编解码。
- **5 态离线状态机与单变量推演分离 (`offlineStateMachine.ts`, `combatProjectionsAndPerturbation.ts`)**：落地 `idle -> reserved -> simulating -> committed -> read` 幂等事务结算、`72h` 上限与时钟回拨防刷、三处崩溃故障注入恢复、普通域 `20` 波精算预热后最多连续 `10` 波同构分层抽样回放（`30` 种子在线/离线配对最大相对误差普通 `0.06% <= 15%`、复杂 `0.00% <= 20%`）、专家域纯精算危险停机（`X11`），以及 `13 角色`、`14 征战` 页面重构与实测账本 / `+10% T1` 单变量推演严格分离（`X10`）。


本文档专门记录《永暮（PerpetualDusk）》各里程碑版本的功能演进、数值校准、引擎修复与装备/专精扩充明细（项目架构与快速启动指南请参阅 `README.md`）。

## V3-S5 — Build 构筑与装备生态升级 S5 成长与经济阶段：D0–D15 与 WT0–3 产区及三大终局挑战、入场冻结五步掉落+追踪+10格暂存、13键材料×10工艺×10橙方零套利工坊与397全可达图、游侠三阶成型与30种子分位验证、15圣杯/16圣典/8层Location跨页联动及全仓24文件LP与离线时长上限清零 (2026-12-14)

> 注：按 `docs/v3/README.md` 总纲约束，V3 为构筑体系代号，应用版本号严格保持 `2.0.0-v102` 不变；S5 开工卡、7 组自动化验收证据、零套利闭环表、游侠冰弓 `N → M → H` 成型表与 30 种子里程碑分位数报告详见 `docs/v3/S5_EVIDENCE.md`。

### 1. `[进度压力 & 三大终局挑战 & 入场冻结五步掉落管线]` 地图阶梯、校准怪、子池追踪与安全入库点亮闭环（`src/core-sim/v3/progressionAndLoot.ts`）
- **`D0–D15` 节点阶梯、经验曲线与校准怪模板**：完整落地 `D0` 营地 + 五幕 `D1–D15` 节点、`Normal → Nightmare → Hell(WT0) → WT1 → WT2 → WT3` 首次通关 `D15` 且安全入库后解锁规则；实现累计经验阈值 `100×(L−1)^3`（`L99` 封顶、单杀经验溢出连续升级）与越级每 `5` 级经验折半（`10%` 地板）；实装校准怪模板、`WT0–3` 血伤与掉落机会倍率、地狱每第 `5` 只精英主抗 `110`、`WT2+` 首领单系免疫（其余五系 `≤65`、严禁全免）、断疗阻断精英/首领自然回复及玩家噩梦/地狱 `-20/-40` 全抗惩罚。
- **特色产区轮替与三大终局挑战原子事务**：落地 `MF1–16` 本地种群 `60%` 份额分布、`D2` 女伯爵额外符文抽检、地狱 `D13–15` 材料与白灰底权 `×2`、按有效游玩帧每小时轮替的恐怖区（`+5` 怪级封顶 `99`、经验 `×1.5`，暂停/冻结不推进）及精英区（`1/5` 精英、珠与 `★T0` 机会 `×1.5`）；实现超级暗黑（耗 `1` 世界石、每 `250F` 叠 `+5%` 最大生命护盾）、红门三魔神（五幕地狱首领首杀必掉 + 复刷 `10%` 掉钥，耗 `3` 钥三连战不回营）与巅峰死神（`WT2` 通关解锁、耗 `3` 世界石、半血后禁自然回复）开战原子扣票、断线恢复原战不重扣、战败不退票且不自动重开。
- **入场冻结五步掉落、`×1.35` 同子池追踪与 `10` 格高价值暂存**：进图冻结地图、难度、寻魔 `MF`、主副构筑意图、追踪目标与规则版本（击杀帧换装不影响当局掉落）；实现域内连续 `200` 次有候选未出普通暗金的软保底（`+0.05/次` 封顶 `3.0`，命中清零且不跨限定池）、进入同一合资格子池时 `×1.35` 重归一追踪（`2:8 → 2.7:8 = 25.23%`，不改品质率且单候选 MI 只给推荐产区）、`10` 件高价值暂存满额冻结推进（禁止自动入库），以及严格仅在安全入库或营地制作时点亮 `domain+固定ID` 圣杯键（`X05`）。

### 2. `[13键材料经济 & 工坊10工艺+10橙方 & 可达图/零套利/30种子模拟]` 原子工坊事务与成型曲线（`src/core-sim/v3/workshopAndEconomy.ts` / `intentEngine.ts` / `compiler.ts`）
- **`13` 键材料账本、`10` 项工坊工艺与 `10` 项噩梦手工橙方**：统一 `gold` + `12` 项材料键（`dust, shard, worldstone, essence_martial, essence_elemental, essence_guardian, essence_soul, essence_arcane, essence_ingenuity, star_core, corrupt_seal, key`）；实装填空、重随（`★T0` 每条限一次且须显式确认）、替换、保前/保后、升一有效档（`T2→T1` 限地狱且每物一次，耗世界石 `1` + 星核 `1`）、底材进阶（保孔/词/固有百分位并重验穿戴需求）、打孔（白灰随机或 `+1` 世界石定向，蓝黄橙单次 `1` 孔）、卸嵌（符语二次确认返空白底毁符文）、套内转换（新 UID 零继承且只点亮实际所得）与瓦尔腐化（`30%` 全抗 `+8` / `20%` `+1` 合法孔 / `30%` 不变 / `20%` 血上限 `-5%`，同步接入 `compileCharacterSnapshotV3` 并锁定后续锻造）；支持锁 `1/2` 条词缀附加费（`+2/+5 FP` 且粉尘 `×2/×3`）、严格 `FP` 上界预检及预览取消零扣款零推进随机流（`X03`）。
- **零套利回收、批量排除报告、阶段自选与里程碑领奖**：实装符文三合一（`≤33#`，升级符文禁拆）、仅天然掉落物返材拆解（赌博/制作/转换物拆售零返还，天然物加工不增原回收上限）与 `X02` 批量拆解排除清单报告、赌博（`500+50L` 金、`70/29/1`）、修理（`5` 金/耐久，无形禁修）、佣兵复活（`100+20L`）、圣杯五卷 `50%/100%` 原子领奖（`+20 粉尘` / `+10 碎块`，查阅零写入 `X12`），以及噩梦首幕 `J19–22` / 地狱首幕 `6` 破免板域内单次自选。
- **全分母无环可达图、`14` 环零套利证明、游侠三阶成型与 `30` 种子分位数**：不动点可达图求解器 `7` 步收敛至 `661` 个无环节点，证明全部 `397` 圣杯键、`144` 底材、`13` 资源、`10` 工艺、`10` 橙方与 `72` 符语从普通 `D1` 零注入 `100%` 可达；`14` 条非战斗可逆交易闭环每项资源净增均 `≤0`；游侠冰弓 `N → M → H` 仅凭普通女伯爵 `#1+#5` 符语 `rw.N04`（`60%` 转冰）+ 噩梦元素手工手套（`40%` 转冰）+ 地狱首幕自选破冰板即达成 `100%` 物转冰并击穿 `110` 冰免精英；`30` 独立种子零起步模拟完整输出五里程碑 `P10/P50/P90`（`12h / 39h / 120h / 367h / 596h`）并严格保留截断未完成种子分母。

### 3. `[15圣杯 & 16圣典 & 8层Location跨页栈 & 全仓LP清零]` 界面读模型重构与四路构建零遗留门禁（`src/core-sim/v3/grailAndCodexProjections.ts` / `src/ui-shell/**` / `scripts/test_v3_s5_progression_economy.mjs`）
- **`15 圣杯`（`G01–G18`）、`16 圣典`（`C01–C22`）与 `8` 层 `Location` 导航栈（`X01/X06/X07/X12`）**：实现同页替换、跨页封顶 `8` 层、切域清空、失效 ID 降级章节及 `"来自定位"` 临时展示不污染原筛选的导航栈（`X06`）；打通 `13 → 16 → 12` 转伤缺口查手工配方并预选工坊（零扣材零改追踪）双次返回原焦点的 `X01` 闭环；重构 `15 圣杯`（单一 `397` 真相源、`396/397 → 99%` 整数截断、等比例 `35/65/90/100` 刻度轴、点亮/持有/暂存三态、特绿重刷追踪、白名单校验拒绝旧构筑码 `X07`）与 `16 圣典`（三组八章、无重叠 `1–35 / 36–70 / 71–92 / 93–99` 路线轴、空角色零伪造 `Lv.85` `C04`、双同号符文重复度计数 `C09`、穿戴与圣杯点亮分离 `C14`、XSS 纯文本转义确定性搜索 `C16`）。
- **全仓 24+ 文件 LP 与 `maxOfflineHrs` 彻底清零**：移除工坊 `传奇熔合` 页签（保留 `4` 大类 `9` 页签）、`runLpFusion`、`evaluateLpFusionPreview`、`legendaryPotential`、`isLegendaryFused` 与圣杯离线时长上限奖励（统一固定 `72h` 离线封顶），将 `test_headless_core_sim.mjs` 中 `v72/v73/F01/F04/B03/N01/N02/N04/R01` 旧断言原位升级为 V3 机制断言；通过 `npm run test:v3-s5`、`npm run test:headless`、`npm run typecheck` 及 Vite/Esbuild 四路生产构建零遗留扫描。

## V3-S4 — Build 构筑与装备生态升级 S4 装备阶段：144 三阶底材与 132+6 随机词缀池、397 圣杯固定目录与单一运行时清单、全品质确定性物品工厂、镶嵌/符语/套装华戒/10×4 护符/四幕佣兵/十一重保护过滤器、全量实战撤下反例闭环及旧版自然 LP 生成下线 (2026-12-14)

> 注：按 `docs/v3/README.md` 总纲约束，V3 为构筑体系代号，应用版本号严格保持 `2.0.0-v102` 不变；S4 开工卡、8 组自动化验收证据与 24 文件 LP 下游待清理清册详见 `docs/v3/S4_EVIDENCE.md`。

### 1. `[144 底材 & 132+6 随机词缀池 & 397 圣杯固定目录]` 精确分母建模、374 旧 ID 处置与单一运行时清单（`src/core-sim/v3/itemAffixPool.ts` / `itemCatalog.ts` / `src/core-sim/data/v3_itemization_manifest.json`）
- **48 家族 × 3 阶 = `144` 标准底材与固有/形态修饰**：完整落地 `b01.1..b48.3` 共 144 项底材定义、固有词条 `90%–110%` 整数浮动区间、超强（武器本地 ED 或防具护甲 `+15%`）、无形（底伤/底甲 `×1.5`、耐久上限 `50` 且不可修理除非带不朽词条）、每 `100` 次有效使用耗 `1` 点耐久及 `0` 耐久自动禁用词条与底值规则。
- **`132` 独立随机词缀互斥组 + `6` 仅蓝极限词缀 + 行 22 触发法术**：建立 `a01–a22` 共 132 个独立互斥组（`a03` 与 `a21` 为 7 列、`a08` 为 4 列、其余 6 列；离散数量词 `a21` 锁定 `T3–T1 / alvl≥50`；箭袋 `b36` 物理转伤上限 `M=60` 而武器/手套 `M=40`）以及 `a23.1–a23.6` 六条仅魔法蓝装可出的极限词缀（共享对应普通互斥键、数值下限为普通 `M+1`、不升 `★T0`）；注册行 22 六项命中/格挡/实付/召唤/闪避触发法术及 `U06` 伤害加深诅咒动作定义。
- **`397` 固定圣杯收集键与 `374` 旧版 V2 ID 全量去留表**：
  - 完整注册 `136` 普通暗金（`U01–64` 一一绑定 `uniques.json[0..63]` ID 与主名 + `64` 件 `16` 路线 `G/K1/K2/D` 路线包 + `U65–72` 构筑补位）、`3` 终局限定遗物、`34` 怪物特绿 MI（`16 MF + 8 MX + 5 MB + 5 ME`）、`30` 套装（`16` 主套 × `4` + `14` 契约套 × `3` = `106` 部件 + `74` 阶梯加成）、`33` 符文、`72` 符文之语（`N01–20`、`R01–32` 统一带全抗 `+10`、`E01–20`）、`40` 固定宝珠（`12` 属性 + `6` 彩虹刻面 + `10` 转伤 + `12` 基石珠）+ `36` 随机宝珠词缀组、`3` 尺寸护符 + `6` 固定破免板（自身同系抗性 `−40`）及 `10` 条橙装手工配方，汇总为 `1,080` 条强校验 `DefinitionV3` 与单一运行时清单 `src/core-sim/data/v3_itemization_manifest.json`（`contentRev: "v3.s4.r1"`）。
  - 五卷圣杯收集键严格互不重叠（`经典 64 + 构筑 250 + 特绿 34 + 终局 9 + 宝珠 40 = 397`），`projectGrailCatalogSummaryV3` 在 `396/397` 时精确输出 `99.7%`（绝不四舍五入虚标 `100%`）；对旧版 `374` 条 V2 ID 建立 `109` 保留重绑 + `265` 退役替换的零遗漏去留表。

### 2. `[确定性物品工厂 & 镶嵌/符语/护符/佣兵/过滤闭环]` 原子意图扩展与十一重保护优先掉落过滤（`src/core-sim/v3/itemFactoryV3.ts` / `intentEngine.ts` / `saveProtocol.ts`）
- **全品质确定性生成与 `BUILDS.md` 标准黄装构造器**：基于 `Xorshift32StreamV3` 实现白/超强/无形、魔法 `1+1`、亮金 `3–6`（前后缀各 `≤3`，`Hell` 且 `ilvl≥80` 自然掉落 `T1★` 独立 `2%` 升 `★T0`、单件最多 `2` 条）、橙装手工（强制无孔蓝底、锁定固定词缀并占互斥组、`FP 12–18`）、特绿 MI（`MF/MX 2–4` 随机词、`MB/ME 2` 随机词、`FP 10–16`）、随机宝珠与三尺寸护符生成器，无合法池时显式报错零死循环；提供 `buildCanonicalYellowTestItemV3` 确定性测试黄装展开器。
- **镶嵌、符语成型、基石珠/替换门禁、佣兵与 `10×4` 护符随身区**：
  - 扩展 `socket_item`、`unsocket_item`、`place_charm`、`unplace_charm`、`set_mercenary` 原子意图与存档白名单校验；符语仅在普通/超强非腐化底材、孔数精确匹配、符文顺序精确匹配且家族合法时成型并替换单镶效果（保留底材固有与超强加成，拆孔即退回原底材）。
  - 统一强制校验 `Q18/Q19` 持握与 `U13` 免属性需求、`Q29` 最多 `2` 颗不同生效基石珠（重复镶嵌告警不双计、第 `3` 颗不同基石珠拒穿/拒镶）、`Q32` 单一完全形态替换与 `J40` 禁散射冲突、同名暗金双戒唯一机制去重告警、四幕佣兵武器家族与 `A3` 铁狼持盾白名单，以及 `10×4` 护符矩阵边界/防重叠/同系单破免与 `X09` `previewCharmRemovalRiskV3` 挪出/入仓即时失效风险预览。
- **`Q14/Q79` 十一重保护优先掉落过滤器**：在执行任何用户规则前强制优先保留已锁定、配装方案引用、首次未点亮圣杯键、追踪目标、特绿 MI、终局限定、天然 `★T0`、仅蓝极限词缀、`≥23#` 高号符文、无形/超强/目标孔数底材及 `FP≥24` 且有空词位的亮金装备；新手模式仅自动拆解非保护普通无孔白装。

### 3. `[零“只有描述没有处理器” & LP 自然生成下线]` 全部 1,080 定义实战接入与 `npm run test:v3-s4` 验收（`compiler.ts` / `combatLoop.ts` / `masteryCombatExecutor.ts` / `scripts/test_v3_s4_itemization.mjs`）
- **编译器与战斗内核全量处理器落地**：完整实装 `U49` 皇家华戒（`≥2` 件真实套装部件需求 `−1`、双满套并存且单件不白嫖）、`J13–18` 同系彩虹刻面 `30%` 增伤 / `12%` 穿透硬封顶、`U48` 副色穿透与 `uniq_wt3_nephalem_ring` 最高转换基础系 `+18` 穿透、全部 `10` 项 `replace_action_form` 完全动作替换、`61` 项路线机制特化（如 `7A-K2` 齐射火爆、`2B-K2` 2 击剥尸、`8A-K2` 火山到期爆、`8B-K1/U69` 召唤物独立转系、`U43` 魔像攻速、`S5A` 召回返蓝、`U51+C02` 4 哨塔、`R23` 保球、`C08` 佣兵 `15%` 分担伤害）及 `U70` 裂镜单向深 2 `落雷 → 霜刺` 触发链、`U20` 免冻、`U08` 战术位移、`U41/MB2` 护盾转化与 `uniq_wt3_reaper_blade` 击杀回血。
- **LP 定义与自然生成切断及下游清理排期**：保持 V3 全模块 `0` LP 词条，移除旧版 `affixes.json` `at_tz_surge` LP 文案并关闭旧版全部自然掉落/赌博随机 LP 生成（连抽 200 次自然暗金 100% 为 `0 LP`），同时输出全仓 `24` 个旧文件（`214` 行）下游消费者清理排期表供 S5/S6 切换清零。
- **新增 `npm run test:v3-s4` 自动化验收套件**：覆盖 `S4-ARCH-01`、`S4-DENOMINATORS-397`、`S4-GENERATOR-BOUNDS`、`S4-AFFIX-138-COUNTEREXAMPLES`（`138/138` 词缀逐条反例）、`S4-HOLDING-SOCKETS-RUNEWORDS-SETS`、`S4-CHARMS-MERC-DURABILITY-FILTER`、`S4-COMBAT-COUNTEREXAMPLES` 与 `S4-ONLINE-OFFLINE-PARITY`（`2,500F` 在线/离线逐位 SHA-256 一致与三维账本守恒）。

## V3-S3 — Build 构筑与装备生态升级 S3 职业阶段：8 专精 16 路线×32 二元互斥节点默认状态机、35 点副池 16 项非递归转译、56 有序双职基石矩阵、13/16 纯读模型及 80/224 全组合 15,000F 在线/离线同摘要闭环 (2026-12-14)

> 注：S3 详细开工卡与 11 组验收证据详见 `docs/v3/S3_EVIDENCE.md`。

- **16 路线（64 技能）× 32 二元互斥节点与持握/节点硬点门禁**：在 `src/core-sim/v3/{masteryRoutes,masteryCombatRuntime,masteryCombatExecutor}.ts` 完整实现 `救命 → U未覆盖 → 满足T条件 → 表述Q条件 → P → 普攻` 默认优先级循环、全部专精独立资源与节点分叉（如 `3A` `55` 热稳态减帧与 `100` 热过载、`2A/2AR` 零骨号令与单魔像、`2B/2BL` 无杂兵首领剥尸闭环、`7A` 单路线五套开放构筑配装、`8AL/8BR` 移场与熊甲转化），强制硬点解锁与切路自动清理旧节点及专用资源。
- **35 点副池非递归转译、56 有序双职基石与 13/16 纯读投影**：在 `pairKeystones.ts` 与 `masteryProjections.ts` 完整保留 `masteries.json` 全部 56 键/称号并按 `PAIRS.md` 重生机制说明，实装深 0 三根里程碑计数、`25F` 组 ICD、切图保 CD 清层、无敌不花层与预算保留 `2` 层规则；通过 `80` 格成长矩阵、`56×4` 基石矩阵与 `224` 双职组合 `15,000F` 在线/离线 SHA-256 逐位一致验证（`npm run test:v3-s3`）。

## V3-S2 — Build 构筑与装备生态升级 S2 共享机制阶段：六异常快照与三元素反应、投射物 64 碰撞预算与持续场半开区间、触发 ICD/深度/双预算守卫、召唤/哨塔/四幕佣兵白名单及 14 战况三维守恒账本 (2026-12-14)

> 注：S2 详细开工卡与 12 组验收证据详见 `docs/v3/S2_EVIDENCE.md`。

- **异常/反应、空间投射物/持续场、触发预算与独立单位白名单**：新增 `src/core-sim/v3/{ailmentsAndReactions,projectilesAndFields,triggerEngine,unitsAndSummons,battleLedger,combatLoop}.ts`，完整落地 DoT 快照独立与 `12F` 净化截尾、首领控制折算与双控保护、冰碎/超导/爆燃三反应、投射物穿透→链弹→分裂与 `64` 碰撞上限、持续场 `[t0, t1)` 半开区间、触发固定 ICD 与 `4/根` + `12/25F` 预算、召唤编队/双时钟哨塔/四幕佣兵严格白名单隔离，以及 `14 战况` 三视图（当前遭遇/近60秒/本局）三维分账守恒、`5s` 死亡回放与在线/离线/渲染档位逐位同摘要（`npm run test:v3-s2`）。

## V3-S1 — Build 构筑与装备生态升级 S1 基础阶段：Q129/Q130 四端隔离域存档协议与断电/篡改恢复、强校验定义与属性来源编译器、七步六维一次转伤守恒引擎及软硬点/离散帧表/上限单测闭环 (2026-12-13)

> 注：按 `docs/v3/README.md` 总纲约束，V3 为构筑体系代号，不直接变更应用版本号（保持 `2.0.0-v102`）；S1 开工卡与 15 组验收证据详见 `docs/v3/S1_EVIDENCE.md`。

### 1. `[前置冻结 & Q129/Q130 存档隔离协议]` 旧库零字节改动、SHA-256 域快照、双槽断电恢复与专家死亡遗产冻结（`src/core-sim/v3/cryptoSha256.ts` / `saveProtocol.ts` / `intentEngine.ts` / `src/storage-adapter/v3/*`）
- **旧版 V2 基线样本指纹与五条事件轨迹冻结（`src/core-sim/v3/fixtures/legacyV2BaselineFreeze.json`）**：在隔离内存中采集并固化旧版存档规范化 JSON SHA-256 指纹及 `unarmed`（无装备）、`one_hand`（单手）、`dual_wield`（双持）、`conversion`（转伤）、`death`（专家阵亡）五条确定性旧轨迹，仅用于差异定位，不以旧伤害作金标准。
- **四端 V3 独立命名空间与旧库零改动保护**：
  - `IndexedDbV3StorageAdapter` 独立打开 `PerpetualDuskChronicleDB_v3`，在同一 `readwrite` 事务内校验 `expectedRev` 并同时写入当前快照与上一有效备份；提供显式只读导出 `exportLegacyV2ReadOnly`（当旧库不存在时在 `oldVersion === 0` 立即 `abort` 事务，绝不创建、升级或改写 `PerpetualDuskChronicleDB_v2` 任何字节）。
  - `TauriFsV3StorageAdapter`（隔离目录 `v3/<account>/<normal|expert>/`，无可靠互斥时第二实例自动切换只读）、`MiniGameV3StorageAdapter`（`pd:v3:<account>:<normal|expert>:` 前缀，与 `pd_v2_` 物理隔离）均采用 `.tmp` 写 → 回读 SHA-256 校验 → 备槽替换 → `pointer` 原子切换；`MemoryV3StorageAdapter` 显式标记 `persistent = false` 并返回非持久化提示文案。
- **域级不变量、乐观并发锁、故障恢复与专家遗产冻结**：
  - 实现纯零 DOM 规范化 JSON（对象键按码点排序、数组保序、排除 `checksum`、拒绝非有限数）与 FIPS 180-4 `sha256HexV3`（与 `node:crypto` 逐位一致），以及 `xorshift32`（非零种子、移位 `13/17/5`、`combat / loot / workshop` 三流隔离与同帧 `(phase, unitId, creationOrder)` 确定性排序）。
  - 启用严格白名单校验：含废弃旧字段、未来 `schema`、重复 UID、容器位置失配、环形镶嵌（`A -> B -> A`）、负资产或越界点数的输入一律返回结构化错误并拒绝；回读校验失败进入 `readonly_recovery` 暴露上一有效备份恢复入口（绝不自动清空回空档）。
  - `Intent -> Plan -> Commit` 预览仅在隔离副本求值（零消耗随机流游标、零递增版本）；专家域在线死亡冻结角色及穿戴/携包/暂存/地面/镶嵌子件遗产，保留域共享仓库，且禁止跨槽方案引用抽回冻结遗产；整档导入仅限隔离预览确认替换并保持 `claim` 领取水位单调不倒退。

### 2. `[定义强校验 & compile 属性来源账]` 有界条件树、单次百分数折算、依次无环穿戴校验与中文名重放哈希不变（`src/core-sim/v3/definitions.ts` / `compiler.ts`）
- **`Definition` & `Effect` 载入强校验**：严格限制 `op`（`flat|inc|more|convert|grant|replace|trigger|cap`）、`unit`（`point|pct_point|ratio|frame|ms|count`，`pct_point` 入核仅除 `100` 一次）与有界枚举条件 AST（禁止脚本/函数）；未知字段、`NaN`、负底值/负冷却/负转伤、缺失 `sourceId`、无处理器键、无机制组 `more`、悬空 `refId` 与循环引用（`A -> B -> A`）均精确指出路径并拒绝载入。
- **本地化显示名解耦、无环需求求解与缺失定义隔离**：功能摘要与 `compileCharacterSnapshotV3` 排除本地化 `displayName`/`description`（改中文名重放哈希完全不变）；实现不读自身词条的依次满足装备属性需求求解器（拒绝自撑/循环撑属性）；定义缺失时先隔离角色并阻止结算，绝不吞没账本物品；装备预览与实战命中共用同一求值入口。

### 3. `[战斗结算核心 & S1 全量单测闭环]` 七步单次命中、六维一次转伤守恒、软硬点门控、离散帧表与可见上限溢出账（`src/core-sim/v3/combatMath.ts` / `pointsAndPools.ts` / `breakpoints.ts` / `scripts/test_v3_s1_foundation.mjs`）
- **单次伤害 7 步 Float64 管线与结构化 `CombatEventV3`**：本手武器物理底伤与本地 ED 严格手位隔离，点伤按攻击/法术/召唤/机关路径隔离乘技能效用且不乘 `G`；6 源 `[物, 火, 冰, 电, 毒, 魔]` 一次非递归转伤（装备超 `1` 等比归一，副系 `alpha(h)` 仅转主角直接攻法余量，规范化来源序保证交换装备顺序逐位相等）；同 `effectId` 跨多标签只计一次，显式 `more` 取组内最大后跨组相乘；抗性 `R>=100` 无对应破免为 `0`（非有效命中），破免置 `95` 后敌降（同名光环取强/异名相加、诅咒后施覆盖）与本源专属穿透按 `20%` 效率折算并封底 `-100%`；异常基数锁定第 3 步 `converted`，受创/护盾/法盾不触发 `resource_paid` 事件，转伤不改攻击吸血归属。
- **65/35 软硬点池、离散帧表断点与可见上限**：Lv1–99 有限点池，`P/Q/T/U` 硬点解锁门槛 `0/2/4/6`、互斥节点 `10` 硬点、觉醒 `30` 硬点与 `5` 硬点互协均严格免疫软点越权；实装 `PAIRS.md` 8×2 副系非递归转译表、离散 IAS / 普通 FCR `14F` / 电弧 FCR `16F` / 部署 `14F` / FHR `9F` / FBR `7F` / 负速惩罚 / `4F` 动作下限 / 冷却 `>=1F` 防零间隔，以及抗性 `75%->95%`、物减 `50%`、护甲 `70%`、闪避 `60%`、持盾格挡 `75%`、暴率 `75%->100%`（零暴优先）、穿刺 `100%`、保球 `85%`、减耗 `75%`、分担 `30%` 截断与 `overflowLedger` 溢出账。
- **新增 `npm run test:v3-s1` 自动化验证套件**：全量覆盖 `D01–D05`、`D07`、`D08`、`D11`、10,000 组随机六维转伤守恒与装备逆序逐位相等、全速度档位与上限 `±1` 边界，以及旧库零改动、`rev7` 双槽竞写、两阶段断电中断恢复、校验篡改只读恢复与专家遗产冻结故障注入。

## v102 — 赫拉迪姆祭坛（工坊）全量重构（前置 + P0-A + P0-B + P1 + P2）：四分类单树响应式导航、十页工艺预览与不可逆确认重校验闭环、行囊造物往返隔离及 TS2345 根因修复 (2026-12-13)

### 1. `[前置·类型根因修复 & 指引文案对齐]` 消除行囊容器 TS2345 阻塞并清理脆弱页号文案（`craftingAndCube.ts` / `inventoryWorkspaceController.ts` / `monsterEcology.ts` / `codexAndBuildController.ts`）
- **`findItemAnywhere` 判别联合类型收敛（§1）**：新增 `OwnedItemContainerLoc = 'equipped' | 'bag' | 'stash'` 与 `FoundItemAnywhereResult` 判别联合返回类型，根治 `inventoryWorkspaceController.ts` 符语就绪评估调用点（原第 1201、1237、1285、1846 行）`string` 传入严格容器字面量联合的 TS2345 类型错误，全程零类型断言掩盖。
- **动态工坊标题指引（§2.1）**：将历史提示中的「工坊第6页」「工坊第7页」「【1.符文镶嵌】」统一替换为稳定的「祭坛 · 手工铸造」「祭坛 · 终局秘境」「【符文镶嵌】」，避免渐进折叠或分类重排后序号失真。

### 2. `[P0-A·四分类单树响应式骨架 & 路由安全]` 锻造 / 秘仪 / 交易 / 终局四组十页导航与主题无障碍升级（`WorkshopCubeView.tsx` / `gothicTheme.css` / `eventRouter.ts` / `hudAndViewsController.ts`）
- **四分类十页信息架构与里程碑独立可见性（§2–§3）**：
  - 保持 `Game.workshopTab` 全部 10 个路由值不变（`runeword` / `cube_socket` / `fp` / `caster_craft` / `relic_creation` / `lp` / `corrupt` / `gamble` / `pandemonium` / `atlas_embed`），移除 `#workshopSubNav` 内重复圣杯跳转按钮（保留顶栏与底栏独立圣杯入口）。
  - 复用 `mid`（Lv.24+ / 星盘点 / 已点星盘）与 `late`（Lv.40+ / 噩梦+ / 世界之石碎片 / LP 装备 / 钥匙）两组独立计算规则，自动隐藏空分类、支持单页分类免重复子排、保留外部直达活动页可见例外（离开后恢复渐进折叠）以及未知路由安全回退至 `runeword`（绝不落入腐化分支）。
- **四档响应式断点与祭坛作用域主题（§3–§4, §6）**：
  - 移除 `#workshopSubNav` 旧版窄屏强制不换行、横向滚动与 `35px` 触控规则（保持 `#compactBattleHudStrip` 与 `#tacticalActiveSkillStrip` 不受影响）；采用单一 DOM 导航树实现 `>=1280px` 左侧 `164px` 导航 + `36%/64%` 主工作区、`1024–1279px` `144px` 导航（列表不足 `260px` 切换抽屉选装）、`768–1023px` 顶部分类与页面切换、`<768px` 顶部分类均分 + `3+2` 网格换行及短横屏（`max-height: 560px`）操作栏静态回退。
  - 新增 `#workshopPickerModal`、`#workshopConfirmModal`（`role="dialog"`、`aria-modal="true"`、`Esc` 关闭回焦）与 `#workshopLiveStatusRegion`（`aria-live="polite"`），支持 `prefers-reduced-motion: reduce` 与存档文本全量 HTML 转义。

### 3. `[P0-B + P1 + P2·十页工艺流程重构、零 DOM 预览引擎与提交重校验]` 完整覆盖锻造五页、秘仪两页、黑市、终局秘境与异界星盘（`workshopRefactorEngine.ts` / `workshopWorkspaceController.ts`）
- **Layer 1 零 DOM 规则预览与目标指纹重校验（`src/core-sim/items/workshopRefactorEngine.ts`）**：
  - 统一通过 `evaluateHostSocketSlots`、`evaluateRunewordDiagnosticsForHost`、`evaluateCubeSocketPreview`、`evaluateBaseUpgradePreview`、`evaluateFpCraftPreview`、`evaluateOrangeCraftPreview`、`evaluateSetConvertPreview`、`evaluateLpFusionPreview`、`evaluateWorldstoneCorruptPreview`、`evaluateGambleWorkshopQuote`、`evaluatePandemoniumWorkshopModel` 与 `evaluateAtlasWorkshopModel` 输出纯只读预览与逐项材料核对（`需要 / 持有 / 缺口`）。
  - 提交前基于 `computeWorkshopTargetFingerprint` 与 `verifyWorkshopActionPreconditions` 复核实时角色/共享域、目标 UID、容器位置、锁定/腐化/孔位/词缀签名及实时库存；确认弹窗期间任何状态变动立即安全中止且零消耗，配合 `runWithSubmitGuard` 互斥守卫杜绝双击/连按重复扣费；失效目标 UID 严禁静默顶替为首件候选。
- **锻造五页（§5.1–§5.5）**：
  - `符文镶嵌`：统一计入已镶符文与宝珠孔位，明确普通/超强白灰底材方可成语而魔法/亮金/暗金/套装及混插宝珠仍支持普通镶嵌，补齐 P2 配方反查/前缀匹配/缺口解释与「设为参考配方（仅高亮建议下一枚符文，绝不自动镶嵌）」以及 `15# 海尔` 洗孔不可逆确认与前后词缀差异摘要。
  - `打孔升阶`：子模式切换仅在目标同样合法时保留 UID；打孔并列对比方块 `1d6` 截断概率（如上限 4 孔时 4 孔为 `50.0%`）与拉苏克任务/余烬代付结果；升阶完整展示 `普通 → 扩展 → 精华` 三段路径、新基底预计防御/伤害区间及穿戴属性不足预警（已穿戴未达标自动防卡手拦截）。
  - `潜能洗练`：锁前缀、锁后缀、神圣洗数值改为纯选择模式卡片（点击切换零扣费），逐条标注橙装固有词缀（天然锁定）、锁定保留项与重掷项，显式说明 `18%` 免耗暴击与 `0 FP` 封盘态。
  - `手工铸造`：拆分橙装锻造（施法/鲜血/安全三系与部位切换实时刷新报价及固定词缀范围）与套装同系转化（严格区分圣杯历史点亮与当前实际持有件数，消耗源部件走不可逆确认）。
  - `圣物造物`：四分段（灌注护符 / 洗练 `1×3` 大板 / 雕琢宝珠 / 凝练基石宝珠）与行囊直达无缝衔接；无目标分段绝不继承旧大板 UID，`#workshopReturnContextBanner` 独立置于导航外不被切页覆盖，角色/软硬核共享域切换自动销毁返回上下文零跨域泄漏。
- **秘仪两页、黑市、终局秘境与异界星盘（§5.6–§5.10）**：
  - `传奇熔合` & `世界腐化`：双槽宿主/祭品联动校验（换宿主自动清除失配祭品，锁定祭品禁选，指定祭品销毁绝不波及同仓近邻）；腐化显式列出四分支真实概率（`28.0%` 基底神恩 / `24.0%` 满孔或 `+15%` 全抗 / `24.0%` 词缀 `+25%` 超载 / `24.0%` 砖化退化为 0 孔亮金），诚实说明圣物锁仅拦截误操作而不免除 `24%` 砖化风险。
  - `基德黑市`：实时计算基德财运大板 `85%` 折扣单抽/五连总价，区分入库保留卡片与自动拆解折算汇总（绝不将已自动拆解物品渲染为可穿戴卡），独立陈列 `6,500` 金币卓格南传送聚气长杖直购。
  - `终局秘境` & `异界星盘`：四类终局事件（红门讨伐 / 地表魔君 / WT3 夺魂马萨伊尔 / 秘密奶牛关）查看详情零消耗，红门分阶段呈现钥匙→器官→三魔神且进行中禁止重复开启，四精华合成赦免徽章独立成区；星盘移除重复外框并与 `#workshopContentArea` 严格互斥，节点分组零遗漏零重复，加点与洗点实时同步页头及导航余点徽标。
- **新增 `[v102]` 全矩阵自动化回归套件**（`scripts/test_headless_core_sim.mjs`）：完整覆盖 `N01–N04`、`I01–I02`、`F01–F05`、`R01–R02`、`B01`、`E01`、`A01`、`S01`、`V01–V03` 全部 20 组验收用例。

## v101 — 行囊与共享仓库三阶段全量重构（P0+P1+P2）：桌面 40/60 双栏与四态容器、统一三层筛选与底材/符语就绪判定、候选快照批量安全复核、多选/合法选位与四类造物迁至赫拉迪姆祭坛闭环 (2026-12-13)

### 1. `[P0·统一筛选引擎 & 批量安全契约 & 首屏降噪]` 工具栏收敛至 ≤3 行、默认固定控件压降至 24/20、移除三处硬编码限高（`src/core-sim/items/inventoryRefactorEngine.ts` / `InventoryVaultView.tsx` / `gothicTheme.css`）
- **统一三层筛选与底材语义契约（§3.1–§3.2）**：
  - 随身背包与共享仓库共用「部位（全部 / 武器 / 盾与副手 / 防具 / 首饰）+ 品质/快捷用途下拉（暗金 / 套装 / 符文之语 / 橙装手工 / 亮金 / 魔法 / 普通与超强 + 符语底材 / 待打孔底材）+ 寻猎弹层 + IME 安全搜索框」；彻底移除旧版仓库 6 分卷（`vaultPage`）隐式二次过滤与重复条件。
  - 统一规范化底材与潜能判定：`LP 潜能` 严格仅匹配 `legendaryPotential > 0`（与孔数、已融合完全解耦）；`符语底材` 仅匹配普通/超强、未腐化、非成品符语、零已镶嵌且当前孔数命中 `RUNEWORDS` 配方；`待打孔底材` 仅匹配 `0` 孔且 `maxSoc` 可命中某条符语；`当前可做符语` 按重复符文总需求（如《无限》需 `2×30# 贝`）与当前容器/仓库底材精准判定。
  - 部位计数按「其余筛选已应用、唯独忽略当前部位」实时统计；词缀寻猎严格区分 `仅命中`（改变列表成员）与 `仅高亮`（不改变成员、批量预览显式告警未高亮项数量）。
- **批量操作只读预览、整容器去重求交与提交重校验防线（§6.1–§6.3）**：
  - 快速分解过渡装、清理次级同款、锁定珍贵装备及 P2 多选批量操作统一先基于候选 UID 快照生成只读预览（展示当前共享域、容器、生效筛选、执行件数、按原因归类的跳过明细及金币/粉尘/铁匠碎块/太古余烬预计收益）。
  - 同款暗金/套装去重始终先对**当前完整容器**执行 `analyzeDuplicateRelics` 决出唯一最佳件，再与当前候选范围求交；最佳件若位于筛选范围外，保持保留且**绝不越界改写其锁定状态**（预览明示 `outOfScopeBestKeptCount`）。
  - 确认提交时复核域、角色、容器、候选 UID 归属、锁定/保险匣状态、目标容量与同款最佳件指纹；打开预览后若状态变化则自动中止并刷新预览，配合提交互斥锁根除过期误删与双击重复结算；`清空共享仓库` 独立收敛至仓库深层管理菜单并保留域隔离与二次确认。
- **首屏控件预算与视口自适应滚动高度（§1.3）**：
  - `#view-inventory` 默认背包态可见固定交互控件由 **PC 61 个（仓库 67 个）/ 移动端 53 个** 压降至 **PC 24 个 / 移动端 20 个**；移除 `InventoryVaultView.tsx`、`hudAndViewsController.ts` 的 `max-h-[430px]` 及 `gothicTheme.css` 横屏 `#inventoryItemsGrid { max-height: 210px !important; }`，切换为 `.pd-inv-scroll-list` 剩余视口自适应高度（`1440×900` 下约 `642px`）。

### 2. `[P1·双栏工作台 & 四态容器 & 移动/平板断点统一]` 40/60 双栏联动、护符/材料一等页签与 `<1024px` 底部弹层（`inventoryWorkspaceController.ts` / `SystemModalsAndBanners.tsx`）
- **桌面 `>=1024px` 左右 40/60 双栏与右侧四页签（§2.1–§2.2, §5）**：
  - 左栏整合「主角 / 随从」配装切换（切至随从默认高亮适用装备而不隐藏非适用项，提供一键 `[仅显示可用装备]` 同步寻猎，切换契约实时重算，隐藏主角专属切手/一键换装）、只读护符与破免生效摘要（明确区分 `破免开关开启但未摆入矩阵 -> 未生效` 与 `实际生效`）以及独立纵向滚动的统一详情检视台（原地 `装备改造 ▾` 默认折叠，动作行收敛为 `1 主操作 + ≤2 辅助 + 更多 ⋯`，完整保留副手 II 套、保险匣、赐予随从、送工坊、死灵钢铁石魔与乔丹之石献祭）。
  - 右栏升级为 `背包 n/上限`、`仓库 n`、`护符 占格/40`、`材料（符文[默认仅显示已拥有] / 宝珠 n/60 / 通货与信物）` 四态切换；`Game.inventoryTab` 严格保持 `'bag' | 'stash'`，选中护符/符文/宝珠走独立 `selectedSpecial` 检视态，零污染存档 schema。
- **统一 `1024px` 单双栏断点与触屏防误触（§2.3）**：
  - 消除 `768px..1023px` 平板竖屏中间态入口盲区；`<1024px` 统一提供独立 `🛡 角色/随从 ›` 穿戴子视图、同屏唯一 `⚡ 一键换装`、底部固定操作栏弹层、关闭焦点与 `scrollTop` 恢复、`Esc` 逐层关闭（绝不触发分解/提交）、输入框 `X` 键防误切武器套及 `10×4` 护符矩阵横向滑动防误卸守卫。

### 3. `[P2·多选批量 & 戒指/双持合法选位 & 符语就绪提示 & 四类造物迁至祭坛]` 精细管理闭环（`WorkshopCubeView.tsx` / `eventRouter.ts` / `scripts/test_headless_core_sim.mjs`）
- **多选模式（§6.1）**：支持按钮与触屏 `460ms` 长按进入多选；`0` 勾选严格禁用提交（绝不回退整仓），`全选当前结果` 仅选中当前筛选命中项，重排/切视图按 UID 保留勾选，筛选/容器/角色/域变更自动退出清空，目标容量不足整体拦截零部分转移。
- **戒指与双持合法穿戴选位 & 可制符语提示（§4.1）**：双戒与刺客双爪/苦修双持/游侠双弩点击 `穿戴 ▾` 仅枚举当前合法槽位与被替换装备（仅 1 个合法槽位时直接执行）；合法空底材按重复符文库存实时提示单配方直达或 `配方列表 (n)`，查看零扣料，确认二次校验材料与底材状态。
- **四类造物迁至赫拉迪姆祭坛专页与原路返回（§4.2）**：将粉尘灌注护符、洗练 `1×3` 超大型护符、雕琢随机宝珠、凝练基石宝珠迁至祭坛新增 `护符/宝珠造物` 子页（`data-ws="relic_creation"`）；转场仅传操作类型、目标 UID 与返回坐标（零装备对象拷贝），支持预选目标 `1×3` 护符、目标消失防顶替保护及一键返回恢复原容器、子页、配装对象、筛选、`scrollTop` 与有效选中项。
- **新增 `[v101]` 全矩阵自动化回归套件**（`scripts/test_headless_core_sim.mjs`）：完整覆盖 `F01–F05`、`B01–B06`、`U01–U05`、`M01–M04`、SSR 首屏固定控件计数断言与 `PD-CHRONICLE-V2-` 存档导出重载账本一致性校验。

## 未发布 — v100 复查修复

- CTA 完成后才给英雄和佣兵加成，转场不暂停；第五槽混伤不重复触发命中，卸空装备后仍能清除失效挂载。
- 修复混伤显化、跨界技、低血近战与 96–99 抗性计算；实战主攻转系后按分量应用超载。
- 修正分阶段配点和 BP 估价，新增压力 EHP 门槛，零抗改比最高值。开荒冰法 B 的跨系优势约 0.89%，未改职业数值。详见 [验收口径](docs/CORE_SIM_V2.md)。

## v100 — Core-Sim v2 跨层一致性回归修复：第5槽闪现防自晕死锁、聚气充能状态同步、铁壁吼实战挫志、CTA 120s 施放快照、C+ 路线协同闭环与一键置空交互 (2026-12-13)

### 1. `[P0·实战状态机]` 根除《谜团》低血无限自晕死锁与《娜吉秘杖》营地充能后聚气失效
- **第 5 槽机动闪现（`blink_mobility`）危机事件锁存与解围退条**（`src/core-sim/combat/chronicleKernel.ts`）：
  - 修复 `oskill_teleport`（0 冷却、9 帧施法）在主角生命 `≤35%` 时每 9 帧重复抢占 `c.hero.elapsed` 导致本命主攻永久无法出手的死锁漏洞：自动闪现触发后消费当前危机锁存（开启 5.0s 防连跳保护窗，生命回升后自动解除；手动 `[9] / [F5]` 瞬发不受影响），同时推迟场上敌群攻击读条实现“解除围堵 / 召回濒危随从且不直接加 DPS”的 `CORE_SIM_V2.md` 契约。
- **传送聚气双层状态单一事实源同步**（`src/core-sim/formulas/statsAndPierce.ts` / `chronicleKernel.ts`）：
  - 修复 `rechargeTeleportItemsAtCamp()` 与飞图扣减只更新装备 `curTeleCharges` 而未同步 `Game.combat.oskillStateV2.charges[itemId]` 导致充能后仍被判定为 `0` 发的故障；全槽位聚气充能与实时帧评估现严格对齐装备实时剩余发数。

### 2. `[P1·机制对齐]` 苦修副修 A【铁壁吼】实战挫志接入、CTA 战斗体制 120s 施放快照与第 5 槽攻施速/三系混伤对齐
- **声明式接入 `SecondaryCrossSkillSpecV2.weaken` 实战与离线减伤**（`src/core-sim/combat/chronicleKernel.ts` / `combatTickEngine.ts` / `offlineMonteCarlo.ts`）：
  - 副修跨界技释放时自动读取 `crossSkill.weaken` 对在场敌人施加持续 `50` 帧的 `15%` 挫志削弱（首领/超级首领 `0.5×` 折算，与常驻 `enemy_dmg_weaken_pct` 同类取最大并严格封顶 `25%`），离线蒙特卡洛生存分同步计入覆盖率权重。
- **《战争召唤 CTA》血蓝乘区严格改为施放后 120s 快照生效**（`src/core-sim/formulas/statsAndPierce.ts` / `chronicleKernel.ts`）：
  - 移除未挂载、未施放时仅把 CTA 放进副手就常驻白嫖血蓝乘区的旧逻辑（保留战斗指挥 `+1` 全技能）；施放完成后按当次实战等级（仅已学 `pen_battle_orders_cry` 硬点受 `+3` 软顶约束）快照保留 120s 生命/法力上限加成，卸下装备或切空第 5 槽后快照仍在持续期内保留，到期自动回落。
- **第 5 槽主动输出技接入 FCR/IAS 帧率加速与《混沌》三系权重**（`src/core-sim/combat/chronicleKernel.ts`）：
  - 向 `evaluateFifthSlotGambitTickV2` 传入实时 FCR/IAS 聚合属性，使《塔格奥陨石》与《混沌魔影旋风》享受真实档位提速，并补齐《混沌》旋风 `55% 物理 + 25% 纯魔 + 20% 冰冷` 三系分立结算与主手武器底伤缩放。

### 3. `[P2·UI 交互 & 开放拓扑]` Gambit 第 5 槽一键卸下置空、失效挂载消歧、动态 `C+` 路线协同接入与圣典数值校准
- **新增第 5 槽 `[✕ 卸下置空]` 与脱装状态消歧**（`src/ui-shell/controllers/hudAndViewsController.ts` / `eventRouter.ts`）：
  - 支持再次点击 `★已挂载` 胶囊或点击右侧 `✕ 卸下置空` 按钮将 `mountedOskillId` 重置为 `null`（回归纯本命循环）；当原挂载装备被卸下时明确展示 `原指定装备未激活(空槽)`，消除“右上显示手动指定挂载、下方提示尚未挂载”的自相矛盾文案，并对战斗卡负动作帧进度做 `≥0` 安全夹取。
- **动态 `C+` 路线与第 9+ 专精实战主攻协同闭环 + 圣典第 8 页对齐**（`src/core-sim/formulas/buildSynergyEngine.ts` / `statsAndPierce.ts` / `codexAndBuildController.ts`）：
  - `calcPrimarySkillMultiplier`、`calcUtilityCoreSynergyMultiplier` 与 `getActiveMasteryKit` 全面支持读取 `charBuildV2.priRanks` 与动态专精插件技能组；圣典第 8 页及全局检索文案全面对齐 Core-Sim v2 元素超载 `×1.32` 与桶 2 精力加法平权。
- **新增 `[v100]` 7 项跨层闭环无头回归测试套件**（`scripts/test_headless_core_sim.mjs`）。

## v99 — 阶段三 UI 视图层全面升级：动态多路线（A/B/C...）与第9+职业即插即用渲染、战斗HUD第5主动槽 oskill 与 Gambit 切换舱、六系独立穿抗仪表盘与圣典 4×4 基石全景矩阵 (2026-12-13)

### 1. `[UI 架构·动态拓扑]` 主/副多流派路线（`A / B / C ...`）与第 9+ 专精插件全自动渲染与加点支持
- **解除前端写死 `['A', 'B']` 与固定 8 职业枚举限制**（`src/ui-shell/controllers/codexAndBuildController.ts` / `src/core-sim/formulas/buildSynergyEngine.ts`）：
  - 角色页主专精路线栏（`#priDoctrineSwitchBar`）与副专精倾向栏（`#secDoctrineSwitchBar`）全面改由 `getMasteryPluginV2(id).doctrines / secDoctrines` 动态生成；当专精拥有 3 条及以上路线（如扩充 `C` 路线）时自动切换为三列自适应栅格，并在 `#primarySkillTreeGrid` 自动渲染 `C+` 路线专属群体/单体技能卡、四桶协同拆解与 `+1/+5` 加点（`allocateSkillV2ById`）、路线定契锁与阿卡拉洗点退点闭环。
  - 荒野篝火创角大厅（`renderCampfireSelectorUI`）与角色名册全面改由 `listMasteryPluginsV2()` 驱动：未来注册任何第 9+ 新专精插件，无需改动一行 UI 控制器代码即可自动出现在主/副职业选择卡、路线预览与 6 点基石剧透中。

### 2. `[战斗 HUD & Gambit]` 第 5 主动技能槽（`oskill` 装备赋予跨职技能）实时操控条与 Gambit 挂载切换舱
- **主战场瞬发条新增 `[9] / [F5]` 第 5 主动槽**（`src/ui-shell/controllers/hudAndViewsController.ts` / `eventRouter.ts` / `ceremonyAndStageUiController.ts`）：
  - 在 `[5]~[8]` 本命四槽旁新增第 5 主动槽按钮（`[data-manual-oskill]`），采用零 DOM 抖动原位刷新机制实时显示当前挂载 `oskill` 名称、有效实战等级、战斗体制/净罪圣印倒计时、`🐻驻场` 状态、聚气剩余发数、`切4F` 副手标识或 `🔒(受限)` 切手防火墙拦截提示；支持鼠标点击或按快捷键 `9 / F5` 提交手动施放请求，由实时调度器统一执行蓝耗、冷却、聚气与动作预算检查（`triggerFifthSlotOskillManual`）。
- **Gambit 面板新增第 5 槽装备检测与一键换挂舱**（`CharacterMasteryView.tsx` `#gambitFifthSlotCard` / `renderFifthSlotOskillGambitHtml`）：
  - 自动列出主副手及全身防具检出的全部 `oskill`，清晰标注 `主手激活栏`、`副手切手(4F)`、`本职+3顶` 与 `🔒副手防火墙拦截`，支持多 `oskill` 并存时一键指定优先挂载技能并持久化至 `charBuildV2.mountedOskillId`。

### 3. `[角色面板 & 攻略圣典]` 六系独立个人穿抗矩阵、四桶乘区仪表盘与圣典 `4×4` 跨标签基石全景图鉴
- **角色页新增 Core-Sim v2 六系独立穿抗与四桶防火墙总览卡**（`renderCharacterDerivedV2SummaryHtml`）：
  - 独立分列展示 `⚔物穿 / 🔥火穿 / ❄冰穿 / ⚡电穿 / ✦魔穿 / ☣毒穿`（自动合算稀有三元素穿抗并标注 `-75% / 1.75×` 负抗硬下限），直观呈现桶 2 加法增伤池（武学 ED% vs 法系精力+全伤%）、桶 3 唯一副修乘区（`≤1.300×`，与基石谐振%严格隔离）、元素超载（`×1.32` 锁 0% 暴击）、6 点 `25%→30%` 原生转系比例以及副修 24 点可达配点估值区间。
- **赫拉迪姆圣典第 8 页（专有机制）同步 v2 法则并新增第五章全景矩阵**（`renderCodexProprietarySystemsHtml`）：
  - 全面对齐 Core-Sim v2 同系纯度共鸣 vs 异系 6 点原生转系、136 敏暴伤 `1.65×` 与精力桶 2 加法平权说明；新增 **`4×4 = 16` 跨标签形态蜕变基石全景矩阵表**（自动高亮当前角色命中的 `[投射标签] × [赋能标签]` 单元格与专属风味名）及 **首批 7 大第 5 槽 `oskill` 技能与切手防火墙图鉴**。
- **新增 `[v99]` UI 视图层无头回归测试套件**（`scripts/test_headless_core_sim.mjs`）：在 Node VM 中直接打包实测动态 `C` 路线渲染/加点/洗点、第 9 专精篝火渲染、六系独立穿抗卡片、多 `oskill` 切换与 `[9]` 手动触发及圣典 `4×4` 矩阵渲染。

## v98 — 阶段二实时运行时全面切流：25fps 战斗循环、六系独立穿抗、0点零白嫖、第5槽 oskill 调度与 Schema v2 存档迁移 (2026-12-13)

### 1. `[运行时切流·属性与协同]` 角色属性聚合（`statsAndPierce.ts`）与流派协同引擎（`buildSynergyEngine.ts`）全面接入 Core-Sim v2
- **废除手写副职双层分支与隐藏圣契私货，切换为 `MasteryPluginV2` 单一事实源**（`src/core-sim/formulas/statsAndPierce.ts` / `src/core-sim/formulas/buildSynergyEngine.ts` / `src/core-sim/v2/masteryRegistry.ts`）：
  - 删除 `statsAndPierce.ts` 中 130+ 行手写副职 `if/else` 数值分支及 `chronicleKernel.ts` 中未在面板公示的影子副职加成表，统一由 `accumulateSecondaryNodeStatsV2` 实时聚合 48 个副修节点与 16 个 18 点显化词缀；`formatSecondaryPassiveLiveLine` 与圣盾 75% 满格挡敏捷反推求解器同步切流至同一份 `NodeStatModifierV2` 数据源。
  - **四维属性桶 2 加法平权**：移除旧版精力 `1.85x` 独立法伤总乘区后门（`energy_spell_mult` 归一为 `1.0`），将法系精力（`+1.0%/点` `v2_caster_ene_inc_pct`）与武学力量、远程敏捷统一纳入桶 2 加法增伤池。
  - **六系独立穿抗向量与 `[-75%, 95%]` 抗性硬边界**：新增 `classifyEquippedElemPierceAndIncV2` 将全身装备单系穿抗/增伤与稀有三元素 `pierce_all_elem` 严格拆分为 `pierce_by_elem` / `inc_dmg_by_elem` 六维向量，彻底根除「单系电穿穿透异系转伤」的串系漏洞，并将有效敌抗下限收敛至 `-75%`（最高 `1.75x` 负抗放大）。
  - **苦修副修 A 纯战力闭环**：配点蓝图与运行时属性彻底移除副修 `MF` 经济分流与 18 点战旗副修剖尸（`0%` 经济沉没），全额兑现物理穿抗、压碎打击与跨界技【亚瑞特铁壁吼】`15%` 挫志削敌（50帧持续、首领减半、同类取最大上限 `25%`）。

### 2. `[运行时切流·25fps 战斗循环]` 四桶防火墙、6 点 `25%→30%` 原生转系、零白嫖防线与主×副硬编码彻底解耦
- **清零全部 0 点副职免费攻防与主×副职业名私货**（`src/core-sim/combat/chronicleKernel.ts` / `src/core-sim/combat/monsterEcology.ts`）：
  - 副修游侠 `0~17` 点不再免费召唤女武神、不再白送 `18%` 侧闪与 `25%` 穿刺；副修德鲁伊 `0~17` 点不再免费召唤狼群、不再白送 `18%` 护主拦截与 `15%` 橡木生命；副修刺客移除未公示的 `0.65x` 负面状态时长隐形折减；所有副职后台协战统一归口至 18 点 `SecondaryDoctrineSpecV2.manifestation` 声明式管线。
  - 圣堂祝锤环绕上限/碰撞周期、刺客双龙爪踢击次数/哨卫齐射周期与亡者尸爆倍率全面解除对副职 ID 的硬编码判断，改为消费标准化机制词缀（`orbit_capacity_bonus`、`construct_tick_haste_pct`、`finisher_extra_strikes`、`corpse_blast_amp_pct`）。
- **`executeHeroSkill` 落地四桶防火墙与原生转系结算**（`src/core-sim/combat/combatTickEngine.ts`）：
  - 取消旧版 `cross_elem_strike_ratio`（1 点白送 `14.85%`、满点额外附伤 `34.4%` + 双速/物免/谐振补贴），改为满 6 点基石开启主攻 `25.0% → 30.0%` 原生副修元素转系（`computeV2ConvertedMitigatedDamage` 分系独立结算增伤与抗性，零双吃）并按 `procCoeff` 实时触发 `4×4` 跨标签基石（`triggerV2KeystoneOnHit`）。
  - 主技能桶 3 唯一副修乘区严格锁定在 `subMasteryMore ≤ 1.30x`，`keystone_synergy_pct` 与主攻直伤 100% 物理隔离；元素超载统一收敛至 `1.32x`；压碎打击（CB）实装 `procCoeff` 折算与单次 `6.0x` 直伤上限双锁。

### 3. `[第5主动槽 & 存档迁移]` 25fps 第 5 槽 `oskill` 自动调度、副手切手防火墙与 `schemaVersion: 2` 全链路无损迁移
- **第 5 槽 `oskill` 实时参战**（`src/core-sim/combat/chronicleKernel.ts` / `src/core-sim/v2/oskillEngine.ts`）：
  - 25fps 帧循环实时驱动第 5 槽 Gambit 评估器（`evaluateFifthSlotGambitTickV2`）：支持副手《战争召唤》花费 `4帧` 切手自动续杯战斗体制与护盾（严格执行本职 `+3` 软顶）、主手驻场召唤《古树巨熊》（切至副手瞬间自动消散，严防副手白嫖常驻召唤）、副手《娜吉秘杖》濒危救援随从并精准扣减聚气次数。
- **全生命周期 `CharBuildV2`（`schemaVersion: 2`）双向无损同步**：
  - 在建号、切槽、IndexedDB 滚动双缓冲读写（`tryRestoreFromIdb` / `flushToIdb`）与 Base64 存档码导入全入口挂载 `syncSlotCharBuildV2`，老存档读入自动无损升级为 `schemaVersion: 2`，同时保持现有 UI 视图层 100% 零报错兼容。
- **新增 `[v98]` 25fps 实时运行时回归测试套件**（`scripts/test_headless_core_sim.mjs`）：全量覆盖 0 点零白嫖、主副解耦、1 点防跳变、6 点原生转系破百抗免疫、六系穿抗隔离、`keystone_synergy_pct` 防火墙、第 5 槽切手战吼/驻场熊消散/聚气扣减与老存档自动升级。

## v97 — Core-Sim v2 插件化专精底座、100BP 静态预算造币审计器、四桶六系转系防火墙、4×4 标签基石矩阵与第 5 主动槽 oskill 引擎 (2026-12-13)

### 1. `[架构重构·阶段一]` 零历史包袱 Core-Sim v2 领域模型与动态可扩展专精插件注册中心
- **多路线开放拓扑 + 键值化存档契约 + 单一数据事实源**（`src/core-sim/v2/types.ts` / `src/core-sim/v2/masteryRegistry.ts` / `src/core-sim/v2/plugins/eightMasteriesV2.ts`）：
  - 彻底摆脱早期单职业原型遗留的固定 4 伪槽别名（`curse_lr / static_field / chain_light / light_bolt`）、位置数组 `priSkills[6] / secSkills[4]` 与单桶 `enemy_light_res_pierce` 命名债务；建立支持任意数量流派路线（`doctrines: Record<DoctrineIdV2, PrimaryDoctrineSpecV2>`，原生支持未来零侵入扩充 `C` 路线及第 9+ 新专精插件）的 `MasteryPluginV2` 注册表与 `CharBuildV2` 存档迁移器（`migrateLegacySlotToCharBuildV2`）。
  - 首批 8 专精（16 主路线 + 16 副修倾向）全量插件化落地：将原先硬编码在战斗循环中的主×副成对特权统一收编为标准化能力词缀（`orbit_capacity_bonus`、`construct_tick_haste_pct`、`finisher_extra_strikes`、`corpse_blast_amp_pct`），由同一份 `NodeStatModifierV2` 同时驱动面板属性聚合、UI 实时文案渲染（`formatSecondaryNodeLiveTextV2`）与静态预算审计。

### 2. `[平衡基础设施]` 100 BP 统一属性汇率造币厂与 0/6/18 零白嫖静态预算审计器
- **严格锁定 0 点零战力、消除 1 点陡峭跳变、取消苦修 A 寻宝置换**（`src/core-sim/v2/budgetAuditor.ts`）：
  - 建立 `V2_STAT_MINT_TABLE` 统一属性单价表与 `auditAllMasteryBudgetsV2()`：强制校验全部 16 个副修倾向在 `0` 点投入时严格为 `0.0 BP`（零免费女武神/兽群、零免费 18% 侧闪/护主、零免费 15% 橡木血量），第 1 点最大收益 `≤ 2.85 BP`，全部 48 个常驻被动节点满 12 级均对齐 `24.5 ± 0.35 BP`，满 24 点总预算（21 点被动 `~43 BP` + 3 点跨界技 `12 BP` + 6 点基石 `20 BP` + 18 点显化 `25 BP`）严格落在 `100 ± 3 BP`。
  - 取消荆棘苦修者副修 A（铁律战吼）的 `MF` 经济预算分流（全 16 副修 `economicBpTotal === 0`），全额回归物理穿抗（`-7%`）、压碎（`+12%`）、硬减伤与先祖战旗挫志减伤。

### 3. `[核心数学]` 四桶乘区防火墙、6 点解锁 `25%→30%` 原生转系与六系独立穿抗矩阵
- **根除异系无代价超模与副修多层叠乘爆炸**（`src/core-sim/v2/damageEngine.ts` / `src/core-sim/v2/keystoneMatrix.ts`）：
  - 取消人工异系双速/减伤/谐振补贴，改为 6 点基石觉醒开启主攻 `25.0% → 30.0%` 原生副系元素转系（6 系转系分布 `4物 / 3电 / 3魔 / 2冰 / 2火 / 2毒`），配合 6 系独立个人穿抗（`pierce_phys/fire/cold/light/magic/poison` + 稀有三元素 `pierce_all_elem`，负抗下限收敛至 `-75%` 即 `1.75x`）与按最终元素权重加权结算（100% 杜绝转系双吃）。
  - 锁死唯一副修深度乘区槽 $M_{\text{subMastery}}(p) \in [1.00\text{x}, 1.30\text{x}]$，将 `keystone_synergy_pct` 隔离为专供「6 点 `4×4 = 16` 跨标签基石触发 + 第 4 槽跨界技 + 18 点显化实体」的协同乘区；压碎打击（CB）引入 `skill.procCoeff` 与单次 `6.0x` 非暴直伤上限双重保护。

### 4. `[玩法扩展与巡检]` 第 5 主动槽（`oskill`）跨职技能引擎与三档配装×四靶场 224 组合平衡巡检矩阵
- **首批 7 大 `oskill` 一等公民化与副手切手防火墙**（`src/core-sim/v2/oskillEngine.ts`）：
  - 基于现有装备库落地《战争召唤》战斗体制、《谜团》相位传送、《娜吉秘杖》聚气传送、《净罪圣印》地面法阵、《混沌》魔影旋风、《百兽盟约/古树魂匣》古树巨熊与《塔格奥化身》冥河陨石；严格执行暗黑正统同职 `+3` 软顶与副手 `4帧` 切手白嫖防火墙（驻场召唤/圣印/主动输出类禁止挂副手生效）。
- **新增无头平衡矩阵巡检器与全套确定性回归测试**（`scripts/audit_v2_balance_matrix.mjs` / `scripts/test_headless_core_sim.mjs`）：
  - 在开荒（Lv.32）、中期（Lv.72）、毕业（Lv.90）三档标准配装 × 四大靶场下自动巡检全部 224 组合：毕业单体极比从旧版 `2.07x` 收敛至 `1.41x`、五目标极比从 `3.08x` 收敛至 `1.63x`，纯单系主攻路线在 0 抗首领上 `6/6` 由同系夺冠，异系对 `110%` 百抗单免精英 `70/70` 无破免板稳定破壁；同时实测动态注入第 9 专精（斯科沃斯炼金师）与死灵 `C` 路线零改内核即插即用。

## v96 — 圣堂/刺客空手辅助回归测试拆解奉献圣地与徒手攻击伤害源、消除同帧叠加假红波动 (2026-12-13)

### 1. `[P2]` 移除整帧总伤害固定阈值断言，改为按奉献圣地跳伤与徒手拳击逐源精确核验
- **逐帧逐源解耦校验 + 全 8 相位同帧重合回归**（`scripts/test_headless_core_sim.mjs`）：
  - 移除原先 `[v94 #1B]` 中将整帧总扣血 `dummyLoss` 与固定经验常数比较的脆弱断言，保留逐帧 `smiteCounter === 2` 严格不变量断言。
  - 在每一帧精确计算【奉献圣地】当帧预期地面跳伤 `expectedConsecLoss`（仅在 `c.tick % 8 === 0` 且圣地激活时大于 `0`）并从 `dummyLoss` 中剥离，验证剩余动作伤害在 `unarmed_strike` 出手帧严格落入经当前抗性折算后的徒手区间 `[fLo, fHi]`、在 `curse_lr / static_field` 及非出手帧严格等于 `0`。
  - 遍历起始帧相位 `phase = 0..7` 显式覆盖「奉献圣地跳伤与徒手拳击同帧结算（整帧合法伤害 `37~38` 点）」场景，确保任意随机种子与任意起始相位下回归测试 100% 稳定常绿。

## v95 — 符语等级与可制作状态解析排除已腐化未完成底材、保留已完成腐化符语真实穿戴等级判定 (2026-12-13)

### 1. `[P2]` 修复 `resolveRunewordEquipStatus()` 将已腐化未完成底材误判为可镶嵌/可穿戴宿主的问题
- **未完成底材分支跳过 `it.corrupted`、已完成成装分支正常保留**（`src/core-sim/formulas/statsAndPierce.ts`）：
  - 在 `resolveRunewordEquipStatus()` 扫描未完成底材分支新增 `if (!rw || it.activeRunewordId || it.corrupted) continue;`，与实际镶嵌入口 `socketRuneIntoItem()` 禁止修改已腐化装备（`if (host.corrupted) return false;`）严格对齐；已完成的腐化符文之语（`it.activeRunewordId === rw.id`）仍走成装分支正常计算真实穿戴等级。
  - 彻底消除腐化 `ilvl=1` 两孔普通布甲在圣典中被误标为「`★ 齐备 · 去镶嵌`」及误收录进「当前 Lv.1 可穿戴」筛选、以及同时持有「腐化新手底材 + 正常 Lv.17 底材」时误选腐化底材宣称 `Lv.1` 可用的问题。
- **新增真实世界之石腐化链路回归测试**（`scripts/test_headless_core_sim.mjs`）：覆盖单持腐化新手两孔布甲、「腐化新手底材 + 正常 `ilvl=20`（需 `Lv.17`）两孔布甲」并存择优，以及先制成《隐秘》再腐化的成装等级保留三组场景。

## v94 — 后台武技直检当前流派路线本命武器、彻底阻断空手/错武施放辅助技能时绕过触发神圣盾击与双龙爪 (2026-12-13)

### 1. `[P2]` 后台专武触发校验改为直接核验当前路线武器（`isMasteryRouteWeaponSatisfied`），消除辅助技能放行绕过
- **解耦「辅助技能允许空手释放」与「后台依赖武器的武技触发」**（`src/core-sim/data/index.ts` / `src/core-sim/combat/chronicleKernel.ts`）：
  - 新增 `isMasteryRouteWeaponSatisfied(primaryMastery, doctrineCode, mainWeaponItem)` 直接校验主手武器是否满足当前流派路线的本命专武要求（`rule.enforced ? Boolean(rule.matches(mainWeaponItem)) : true`），并在 `stepHeterogeneousResources` 中替换原先借用 `checkMasteryWeaponRequirement(..., curHeroActSkill, ...)` 的间接判断。
  - 空手或持非本命武器时，`curse_lr`（圣堂【神圣之盾】、刺客【影散】等）与圣堂 `static_field`（【奉献圣地】）等辅助技能仍照常释放并完整生效护盾、光环、净化、群疗与积球效果，但**不再在辅助技能动作帧推进 `smiteCounter` 触发【神圣盾击 CB】或触发 3 球后台【双龙爪】**。
- **补齐保留辅助 Gambit 的 900 帧真实 `stepSingleTick()` 回归测试**（`scripts/test_headless_core_sim.mjs`）：
  - 覆盖空手圣堂 B 开启 `curse_lr` 连续推进 900 帧（跨过第 820 帧第 3 次施法）、空手圣堂 B 预置 `smiteCounter = 2` 同时开启 `curse_lr + static_field`，以及空手/持剑刺客 B 仅开启影散 `curse_lr`（关闭显式终结技）连续推进 900 帧自积满 3 球（跨过第 772 帧第 3 次影散）三大真实绕过路径，严格验证「辅助效果全部正常生效、后台盾击与双龙爪零触发」。

## v93 — 符文之语文字配方与底材说明同源生成、专属限定底材展示补齐、新手免门槛符语可穿戴筛选与常规需求徽章修正及品级重复显示清理 (2026-12-13)

### 1. `[P2]` 《双生破界》等符文之语文字配方从 `seq` 同源生成并与底材规则严格对齐
- **消除文字配方与实际 `seq` / `allowedSubTypes` 的双源偏差**（`src/core-sim/data/runewords.json` / `src/core-sim/data/index.ts`）：
  - 修正《双生破界》说明为 `3孔头盔/头环：13# Shael + 21# Pul + 26# Vex`（对齐真实序列 `13# + 21# + 26#` 与 `helm / circlet`），移除《构装神机》说明中未支持的盾牌及《星界超频》说明中未支持的头环，并横向校准《百兽盟约》《暮光裁决》《血誓狂歌》《瘟疫》等全部 44 款符文之语的孔数、底材与符文顺序文本。
  - 新增 `formatRunewordSeqFormula` 与 `syncRunewordDescWithSeq`，在加载 `RUNEWORDS` 时统一从 `rw.seq` 动态生成说明中的符文顺序文本，彻底杜绝两份配方不一致。

### 2. `[P2]` 「限定底材」显示补齐 `allowedBaseIds` 与 `strictBaseIdsOnly` 专属底材规则
- **与 `matchesRunewordBase()` 判定逻辑 100% 同源**（`src/core-sim/data/index.ts` / `src/ui-shell/controllers/hoverTooltipController.ts` / `src/ui-shell/controllers/hudAndViewsController.ts`）：
  - 升级 `formatRunewordAllowedBasesLabel()`（及 `formatRunewordBaseIdGroupLabel()`）：当 `strictBaseIdsOnly === true` 时（如《马赛克》《混沌》）明确显示 `仅限刺客拳爪（腕刃/巨鹰爪/符文爪/凤凰裂空战爪）`（子集限定时显示对应指定底材）；非严格限定时（如《瘟疫》）合并 `allowedSubTypes` 与额外允许的专属底材为 `刀剑 / 法球/魔杖 / 刺客拳爪（腕刃/巨鹰爪/符文爪/凤凰裂空战爪）`，并同步接入圣典卡片与圣杯悬停浮窗。

### 3. `[P2]` 「当前等级可穿戴」筛选与等级徽章接入新手免门槛底材/成装判定
- **有实体按真实需求判定、无实体标注「常规需求等级」**（`src/core-sim/formulas/statsAndPierce.ts` / `src/ui-shell/controllers/codexAndBuildController.ts` / `src/ui-shell/controllers/hoverTooltipController.ts`）：
  - 新增 `resolveRunewordEquipStatus(rw, clvl, ownedItems)`：当角色持有已制成的该符文之语成装或匹配的对应孔数非魔法底材时，直接调用 `getItemEquipRequirements()` 计算真实穿戴门槛（`Lv.1` 角色持 `ilvl≤5` 2 孔布甲或已制作《隐秘》时实际需求 `Lv.1`，「当前 Lv.1 可穿戴」筛选正常收录并显示绿色 `✓ 当前成装需 Lv.1 (新手免门槛·常规Lv.17)`）。
  - 当角色尚未持有对应孔数具体底材或成装时，徽章与浮窗统一显示中性 `常规需求 Lv.XX`（`1~13#` 符语附注 `(ilvl≤5新手底材Lv.1)`），不再以红色锁头断言当前角色不可穿戴。

### 4. `[P3]` 清理悬停浮窗与行囊检视面板中重复渲染的符语随机变量品级行
- **删除两处重复模板行**（`src/ui-shell/controllers/hoverTooltipController.ts` / `src/ui-shell/controllers/hudAndViewsController.ts`）：移除连续重复的 `rwRollQualityPct` 品级显示模板各 1 行，浮窗与检视面板均恢复单行清晰展示。

## v92 — 圣典百科实时零投入渲染回归、徒手回退阻断后台盾击/终结技泄漏、德鲁伊B近战变形专武严格校验与 TypeScript 类型收窄修复 (2026-12-13)

### 1. `[P1]` 特有构建百科 `getDualMasteryResonanceProfile` 对接与零投入实时状态校准
- **方法签名与实时零点状态修复**（`src/ui-shell/controllers/codexAndBuildController.ts`）：复用 `this.getDualMasteryResonanceProfile(pri, sec, doc, secDoc, secSpent)` 传入角色真实已投副修点数 `secSpent`（移除 `Math.max(6, secSpent || 24)` 虚高兜底，0 投入角色实时准确显示「双职共鸣待激活 · 副修 0/24 点」），并在 `scripts/test_headless_core_sim.mjs` 新增 UI 控制器编译渲染测试，覆盖 0 点与 18 点双场景 HTML 正常产出。

### 2. `[P2]` 徒手搏击回退（`unarmed_strike`）严格阻断圣堂 B 后台盾击与武学后台终结技伤害泄漏
- **后台动作帧触发器接入专武与徒手校验**（`src/core-sim/combat/chronicleKernel.ts`）：在 `stepHeterogeneousResources` 内保持所有冷却与既有 Buff 正常步进的同时，对主角出手帧绑定的后台进攻触发（圣堂裁决官 B 路线每 3 击【神圣盾击 CB】、A 路线祝福之锤生成、夜帷刺客 B 路线自动【双龙爪】终结及司辰蓄热）统一校验 `skillKind !== 'unarmed_strike'` 与 `checkMasteryWeaponRequirement(...).ok`。卸空武器的 Lv.1 圣堂 B 现仅造成 `≤5` 点微弱拳击，不再泄漏 `76` 点后台盾击伤害。

### 3. `[P2]` 荒野古祭司 B 路线（狼熊变形）严格排除法系图腾杖/法球（`orb`）
- **明确近战与变形兵刃底材判定**（`src/core-sim/data/index.ts`）：新增 `isItemDruidFeralMeleeWeapon`（仅放行 `isItemMeleeWeapon` 的剑/锤/长柄/长矛类含 `elder_feral_staff` 及 `staff` 双手杖，严格拦截 `oaken_wand` 等 `subType === 'orb'` 法器）。Lv.1 德鲁伊从默认 A 路线切换至 B 路线时，现自动卸下 `焦木图腾杖` 并换装 `荒野学徒的铁木兽杖`（`elder_feral_staff`），强制持法球时狼熊武技严格禁放并回退徒手。

### 4. `[P2]` 修复 `ensureRouteDefaultWeaponEquipped` 两处 `TS2367` 类型收窄错误
- **纯返回值重构消除闭包字面量收窄报错**（`src/core-sim/combat/chronicleKernel.ts`）：将 `tryPickFromPool` 改为直接返回 `{ item, index, source: 'bag' | 'stash' } | null` 对象，不再在闭包内改写外层初始化为 `'starter'` 的联合字面量变量，彻底消除 `npm run typecheck` 中的两处 `error TS2367`（无需类型断言压制）。

## v91 — 圣典符文之语穿戴等级限制与全44款符语随机变量重构、特有构建百科零门槛重写与切页修复及圣地冰缓回归测试加固 (2026-12-13)

### 1. 圣典/浮窗符文之语等级限制精准显示 & 全 44 款（33经典 + 11原创）符文之语随机变量体系重构
- **统一符文之语需求等级计算（Single Source of Truth）**：新增 `calcRuneEquipLevelByOrder` 与 `calcRunewordEquipLevelInfo`（`src/core-sim/data/index.ts`），将圣典第 2 页、圣杯图鉴列表、工坊速查表及全局悬停浮窗（修正原 `9 + order*2` 估算偏差）与底层穿戴校验 `getItemEquipRequirements` 100% 同源对齐；每张符文之语卡片现清晰标注 **需求等级 `需 Lv.XX`（按当前角色等级绿/红高亮达标状态）**、**`经典` / `★原创` 分类标签**、**限定孔数与底材类型** 及 **快速筛选栏（全部 / 当前等级可穿戴 / 符文已齐 / 经典原版 / 庇护所原创）**。
- **全 44 款符文之语（含全部原创符语）真随机变量掷骰与区间可视化**：
  - 扩充《原初雷怒》《净罪圣印》《荆棘壁垒》《雷霆圣约》《执念》《百兽盟约》《暮光裁决》《星界超频》《血誓狂歌》《构装神机》《双生破界》及《橡树之心》《新月》《流亡》《瘟疫》《变形》《狮心》《弑君者》《古代人的契约》等 19 款此前仅有单条变量的符文之语，现全部 44 款符文之语均具备 **2~4 项独立随机变量区间 `[最低~最高]`**。
  - 新增 `applyRandomRunewordToHost` 与 `mintRandomRunewordItem`（`src/core-sim/items/itemFactory.ts`），彻底移除沙盒与预置角色（`mkSpiritSword`、`mkSpiritMonarch`、`mkHotoFlail`、`mkGriefPhaseBlade`、副手 `CTA` 等）的固定满变量硬编码，所有符文之语均统一走随机掷骰并记录每条随机词缀的 `[min~max]` 区间与 `符文之语随机变量品级 XX%`，在行囊检视面板与悬停浮窗中逐条直观展示（满值词条标注 `★满`）。

### 2. 圣典第 8 页【特有构建百科（共鸣/解锁/谐振/升华）】切页无法切回 Bug 修复 & 零门槛大白话重写
- **修复圣典标签页切走后切不回第 8 页及顶栏圣典按钮冒泡问题**：
  - 修复 `renderCodexProprietarySystemsHtml` 误调不存在的方法名 `this.calcDualMasteryResonance(...)` 抛出 `TypeError` 导致切往其他页签后再点第 8 页内容卡死无法切回的缺陷，统一对接内核 `this.getDualMasteryResonanceProfile(pri, sec, doc, secDoc, secTotal)`；新增 `syncCodexTabButtonsUI()` 保证 1~8 页签任何顺序自由往返切换与高亮同步。
  - 修复顶栏 `#btnTopOpenCodex`（`📖 圣典`）点击事件向父容器 `#mainTabNav` 冒泡触发二次 `switchMainTab('codex')` 导致再次点击无法切回征战页的问题。
- **零门槛大白话重写第 8 页特有构建百科**：新增顶部 **「10 秒人话速懂四宫格」**（把共鸣、解锁、谐振、升华翻译成直白大白话）、**当前出战角色实时体检与下一步最简操作提示**、**章节分卷筛选按钮**，并以「大白话原理 → 去哪个页面怎么点 → 完整数值规则表格 → 触发前 vs 触发后真实伤害算账举例」结构完整重写四大章节。

### 3. 第三方代码审查 `[P2/测试]` 闭环：奉献圣地寒冷命中回归测试加固
- **确保怪物真实跨过攻击帧门槛并增补关闭圣地正向对照**（`scripts/test_headless_core_sim.mjs`）：将寒冷精英攻击进度置于 `totalF - 0.1` 并开启地狱穿透命中（消除减速导致单帧推进仅 `9.76 < 10` 未实际出手的假阳性，且冻结主角当帧施法排除血魔诅咒干扰），同时断言**攻击读条回绕归零 + 主角真实受击扣血 + 圣地存续期 `heroChillTicks === 0`**，并紧接在完全相同条件下将 `consecrationTicks` 置 `0` 执行**正向对照测试**，验证同一记寒冷攻击立即施加 `100` 帧冰缓。

## v90 — 圣典 Wiki「共鸣/解锁/谐振/升华」特有构建百科、流派本命专武限制与切路线默认配武、以及三项 `[P2]` 审计收口修复

1. **圣典 Wiki 新增第 8 卷「★特有构建百科（共鸣 / 解锁 / 谐振 / 升华）」并接入全局检索（`HoradricCodexView.tsx` / `codexAndBuildController.ts`）**
   * 在游戏内【赫拉迪姆攻略圣典】新增独立标签页 `8. ★特有构建百科 (共鸣/解锁/谐振/升华)`（并在开荒路线首页提供一键跳转入口，同时将全部条目纳入圣典顶栏关键词检索），结合当前出战角色实时面板完整阐明四大特有构建维度：
     * **共鸣（Resonance）**：65/35 主副双职【同系极化共鸣】（最高 `-12%` 穿抗 + `28%` 独立增伤，支持跨系转伤动态匹配）与【异系破壁共鸣】（急速补偿 + `10%` 减伤 + 主系免疫时自动触发副系【异系破免追击】）、星盘高塔符文共鸣（`+35%/级`）与永恒圣杯冠冕里程碑共鸣（`35% / 65% / 90%`）。
     * **解锁（Unlocks）**：主修 A/B 路线定契、副修 `6` 点【双职基石觉醒】与 `18` 点【二阶战场显化】、流派本命专武限制与默认配武规则，以及三难度与工坊宝珠雕琢（`Lv.36` 刻面池 / `Lv.60` 世界石定向凝练 / `Lv.75` 惊喜基石 / `Lv.93` 手工 `2/20` 橙链 / 恐怖地带与苦痛誓约 `WT0~WT3`）完整解锁阶梯。
     * **谐振（Harmonic Synergy）**：基础技能硬点（`1~20`）互协谐振、司辰 `[58°..88°]` 恒温减 `2` 帧与武学《马赛克》/【★无相聚气】`85%` 保球谐振、`2 件双职契约套 + (N-1) 件主套 + 皇家华戒` 双满套谐振，以及基石神珠 `100%` 跨系转伤与【★元素超载 `×1.38`】谐振。
     * **升华（Ascension）**：`156力 / 136敏 / 120精` 四维觉醒突破与 `25fps` 帧率断点晋升圣环，以及圣物「底材二段升阶 → FP 潜能精铸 → `★1~3 LP` 传奇吞噬融合 → 世界之石瓦尔腐化」四重终局升华流水线。

2. **实装专有流派与技能的本命武器类型限制，并在建号/切换流派路线时自动配发默认初始化武器（`data/index.ts` / `statsAndPierce.ts` / `itemFactory.ts` / `buildSynergyEngine.ts` / `chronicleKernel.ts` / `combatTickEngine.ts`）**
   * **本命专武穿戴与施法全链路硬约束**：新增 `getMasteryRouteWeaponRule`、`checkMasteryRouteWeaponEquipAllowed` 与 `checkMasteryWeaponRequirement`：
     * **朔风游侠**：路线 A（物理风之力弓马）主手仅限装备并持握**【弓或弩】**方可施放多重箭/霜火箭雨/引导箭；路线 B（泰坦雷霆标枪马）主手仅限装备并持握**【标枪/战矛】**方可施放闪电之怒/雷云风暴标/充能一击。
     * **夜帷刺客**：路线 B（凤凰武学影刃）主手仅限持握**【刺客武学拳爪】**方可施展凤凰风暴爪/五连龙爪/双龙爪。
     * **荆棘苦修者（A/B）、圣堂裁决官（路线 B 狂热盾击）、荒野古祭司（路线 B 狼熊变形）**：主手必须持握对应**【近战兵刃 / 铁木变形兵刃】**（禁止空手或持远程弓弩施放近战专精战技）。
     * 同步接入手动穿戴校验 `checkCanEquipToTarget`、智能一键换装 `isCandidateSlotCompatible`、手动瞬发校验 `validateHeroSkillCastEligibility`、Gambit 自动选技 `pickHeroSkillFromGambit`（缺武器时回退至微弱物理【徒手搏击】并给出提示）与底层技能执行入口 `executeHeroSkill`（未持本命武器时彻底阻断技能输出）。
   * **选定/切换路线自动配发默认初始化武器**：新增 `ChronicleRuntime.createRouteStarterWeapon` 与 `ensureRouteDefaultWeaponEquipped`（同时修正 `Lv.1` 死灵/古祭司初始武器为本职合法的枯木骨杖/焦木图腾杖）。当玩家切换主修 A/B 路线（或在已选路线上误拆武器后再次点击该路线卡片）时，系统优先从背包/可访问仓库自动换上已拥有的契合武器，若无库存则免费配发零门槛流派默认初始武器（如游侠路线 B 自动配发【见习游侠的粗铁猎标】、路线 A 配发【见习游侠的粗制猎弓 + 粗皮箭袋】、古祭司路线 B 配发【荒野学徒的铁木兽杖】），并将冲突旧主手/副手安全退回仓库或行囊，且复用已有初始武器绝不重复刷屏占包。

3. **修复《眼球》受击触发「奥术相位闪现」遗漏护盾不缩水保护的 `[P2]` 问题（`combatTickEngine.ts`）**
   * 将 `ItemProcRuntime.onUnitStruck` 中《眼球》受击触发护盾的旧 `Math.min` 公式统一接入 `grantCappedAbsorbShield(Game.combat.hero, blinkShield, 0.55)`；全工程 `absorbShield` 赋值点已 100% 收口，`20,000` 最大生命下持有 `13,000` 战术位移护盾时触发《眼球》受击闪现严格保持 `13,000` 不倒扣。

4. **修复速刷序列迁移每次读档覆盖玩家自定义排序、且嵌套在旧版 `else` 分支导致早期软核存档首次载入漏迁移的两项 `[P2]` 问题（`chronicleKernel.ts` / `statsAndPierce.ts` / `eventRouter.ts`）**
   * 将 `self_mana` / `merc_leash` 补齐与 `v88` 速刷重排 + `static_field` 阈值归一化彻底移出 `!sl._v78SoftcoreEvacFixed` 的 `else` 分支，使未设置 `_v78SoftcoreEvacFixed` 的早期软核旧存档在**首次载入**时即完整执行回城关闭、速刷起手重排与阈值归一化。
   * 引入持久化角色槽一次性迁移标记 `sl._v90GambitMigrated = true`（并在玩家手动上移/下移/开关/改阈值时同步落盘），确保旧存档仅迁移一次，玩家在 `speed` 预设下自定义调整的 `static_field → chain_light → curse_lr → light_bolt` 等任意顺序在切号与刷新重登后 100% 原样保留。

## v89 — 圣堂「奉献圣地」存续期冰缓与衰老动作帧免疫补齐、DoT 到期末跳伤害结算顺序修正

1. **补齐圣堂裁决官「奉献圣地」存续期间的 100% 冰缓免疫与衰老攻速迟缓免疫（`combatTickEngine.ts` / `statsAndPierce.ts`）**
   * 修复 `v87` 中仅刺客【影散】接入了冰冻迟缓与衰老动作帧豁免、导致圣堂【奉献圣地】在初始 `4.0s（100帧）` 净咒护体结束后的剩余存续期内被寒冷攻击挂上 `100` 帧冰缓、或被穿过 `75%` 偏斜的衰老诅咒将动作帧从 `9F` 恶化为 `12F` 的不一致问题。
   * 现已在寒冷命中冰缓判定、每帧冰缓清零逻辑与 `calcMasteryActionFrames` 冰缓/衰老动作帧惩罚豁免中完整并入 `(c.consecrationTicks || 0) > 0`，与【影散】及变更日志承诺严格一致。

2. **修正持续伤害（DoT）自然到期帧的伤害快照结算顺序，消除末跳退化为固定 `3` 点的边界缺陷（`monsterEcology.ts` / `chronicleKernel.ts`）**
   * 修复 `stepAlliedCursesAndDots` 在递减 `dots[tKey]` 归零时先清零 `dots[dKey] = 0`、随后在同一帧 `c.tick % 5 === 0` 结算中命中 `dots[dKey] || 3` 导致最后一跳由真实快照（如 `120`）退化为固定 `3` 点的问题。
   * 现调整为：当帧若处于 `c.tick % 5 === 0` 跳伤点且有效快照 `snapDmg > 0`，先按真实快照完成末跳扣血/护盾抵扣，再递减剩余帧数并在 `dots[tKey] <= 0` 时清零 `dots[dKey] = 0`（敌方剧毒/流血 DoT 同步对齐该顺序），既完整保留末跳真实伤害，又彻底杜绝历史快照跨次残留。

## v88 — 离线账本/沙盒纯度/工坊门禁/护盾上限五项收口修复与八专精战术序列（Gambit）/手动瞬发八项深度审计修复

1. **真实离线累计与派遣弹窗漏导入修复 + 全工程静态导入一致性收口（`chronicleKernel.ts` / `ceremonyAndStageUiController.ts` / `itemFactory.ts` / `eventRouter.ts`）**
   * 补齐 `chronicleKernel.ts` 与 `ceremonyAndStageUiController.ts` 对 `getGrailBonuses` 的显式导入，彻底消除后台挂起超过 5 秒累计离线时长或打开离线派遣弹窗时的 `ReferenceError: getGrailBonuses is not defined`；同步清理 `itemFactory.ts` 重复同名自导入与 `eventRouter.ts` 对 `getUsedSocketCount` 的漏导入。
   * 新增推进假时钟 `+60s` 调用 `accrueOfflineSecondsFromClockGap` 的端到端累计测试。

2. **统一前台心跳时间更新入口，杜绝在线待命时间被误记为离线时间（`combatTickEngine.ts` / `offlineMonteCarlo.ts`）**
   * 将 `ChronicleRuntime.lastLiveHeartbeatAtMs = Date.now()` 移至 `stepSingleTick()` 统一帧入口与 `Stage8Runtime._advanceFixedAccumulator` 正常脉冲入口，不再依赖「当帧存在存活敌人并进入 `stepHeterogeneousResources()`」；角色停留在已通关 D15 首领待择路、波次飞图过渡、自动寻路或安全营地前台运行时，在线待命时长严格记为 `0` 秒离线时间。

3. **隔离 HC 专家模式 12h 沙盒压测对正式地图古路点的副作用写入（`chronicleKernel.ts` / `offlineMonteCarlo.ts`）**
   * 为 `resolveSameActSafeRetreatNodeId(sl, curr, stepBackFromBoss, mutateUnlock)` 增加 `mutateUnlock` 纯查询开关，沙盒压测（`isDryRun === true`）传入 `!isDryRun`（`false`），不再在只读压测中将未解锁的同幕古路点标记为 `cleared = true`。

4. **封堵噩梦低等级角色绕过 `Lv.60` 世界石基石凝练门槛（`itemFactory.ts`）**
   * 将 `carveKeystoneJewelWithShard()` 的拦截条件由 `(level < 60 && difficulty === 'normal')` 修正为 `(level < 60 || difficulty === 'normal')`，确保噩梦难度下未满 `Lv.60`（如 `Lv.36`）同样严格受阻，与按钮提示完全一致。

5. **修正全职业吸收护盾叠加公式，杜绝高额护盾被低上限护盾技能反向截断（`combatTickEngine.ts`）**
   * 新增 `grantCappedAbsorbShield(hero, addAmt, capRatio)` 并统一替换全文件 11 处 `absorbShield` 赋值，采用 `Math.max(existing, Math.min(cap, existing + added))`：当角色已持有 `65%` 上限护盾（如 `13,000`）时，再施放 `60%` 上限的【极地飓风甲】（上限 `12,000`）严格保持 `13,000` 不缩水。

6. **重构「激进速刷（Speed）」战术序列顺序与孤立首领单点融王让位（`statsAndPierce.ts` / `chronicleKernel.ts`）**
   * 将速刷预设及旧存档速刷序列中的 `curse_lr`（槽位 0 起手破抗/护盾/布塔）移至 `static_field` 与 `chain_light`（`敌数≥1`）之前，并在迎战精英/首领、免疫怪、受诅咒需解咒或陷阱刺客起塔/续影散时正常触发，仅在普通低危小怪波跳过冗余起手。
   * 速刷模式下（`chain_light.threshold <= 1`）非双范围流派面对孤立单首领/红门魔神（`aliveEnemies.length === 1`）且已启用 `light_bolt` 时自动让位给高倍率单点融王主攻技（电离闪电束、破界射线、骨矛、天堂之拳/盾击、引导箭/充能一击等）。

7. **修复凤凰武学刺客后台自动踢击抢空 3 球导致 Gambit「三球终结·五连龙爪」0 释放（`chronicleKernel.ts`）**
   * 当战术序列中启用了 `static_field`（【三球终结·五连龙爪】）时，`stepHeterogeneousResources` 不再在满 3 球的同一帧后台偷清 `martialCharges`（仅在玩家禁用 `static_field` 规则时作为兜底泄球），使武学刺客在常规循环中稳定打出高爆发五连龙爪终结技。

8. **收口手动瞬发施法（`[5]~[8]` / 点击技能栏）对技能独立冷却、异构资源与 8 帧防连点间隔的绕过漏洞（`statsAndPierce.ts` / `combatTickEngine.ts`）**
   * 新增共享校验函数 `validateHeroSkillCastEligibility`，统一核验法力/血魔法、双范围战术冷却 `dualAoeTacticalCd`、静电/毒瘴/泄压/奉献/箭雨/万兽/布塔冷却，以及苦修怒气 `penitentRage`、刺客武学聚气球 `martialCharges` / 哨卫超载层数 `trapOverloadCharges`、司辰奥术炉温 `arcaneHeat`。
   * 移除 `queueManualHeroSkill` 中 `c.hero.fired || sinceLastManual >= 8` 的同帧击发绕过条件，严格以 `lastManualCastTick` 执行 `>= 8` 帧（`0.32s`）瞬发公共防宏间隔，彻底封堵 25 帧连砸 25 发九天陨石或 0 球/0 怒无消耗刷终结技。

9. **补齐护盾耗尽与陷阱刺客满 5 塔后影散到期的自动续杯（`statsAndPierce.ts`）**
   * 陷阱刺客路线 A 在满 5 塔后若 `shadowFadeTicks` 到期归零，自动重新触发槽位 0 续上暗影斗篷/影散减伤；德鲁伊、司祭、司辰、苦修、刺客在 `absorbShield` 被提前打穿归零且距上次起手满 `4.0s（100帧）` 时自动补盾（内置 100 帧防连读保护）。

10. **修复双范围流派禁用 `chain_light` 后冷却期仍越权施放、奥术护体重复吞药及各职业 `static_field` 阈值名实合一（`statsAndPierce.ts` / `combatTickEngine.ts` / `monsterEcology.ts` / `hudAndViewsController.ts` / `eventRouter.ts`）**
    * 双范围流派在 `light_bolt` 冷却期间回退至 `chain_light` 前严格检查 `chain_light` 规则是否处于启用状态，禁用时干净回退至基础普攻。
    * 解耦 `Stage7Runtime.activateArcaneWard` 的强制喝药副作用（药水统一归 `self_heal` 血线规则独立管理），且在 `arcaneWardTicks > 20` 且角色未中诅咒/DoT 期间不再重复刷新奥术护体。
    * 新增 `getGambitThresholdMeta`：对无数值阈值的死灵/游侠/德鲁伊隐藏冗余输入框，对司祭（`敌HP≥%` `35..95`）、司辰（`炉温≥` `50..96`）、苦修（`怒气≥` `28..100`）、圣堂（`群疗HP≤%` `30..95`）、刺客（`聚气≥球 / 超载≥层` `1..3`）显示精准单位与合法范围，并在实战决策与怒气扣除中 100% 接入生效。

## v87 — 篝火选人页去性别符号与高对比度铭牌重塑、敌方诅咒互斥与净咒护体机制重构、全职业驱散/异常状态排查及噩梦双免锁死修复

1. **篝火选人页去除职业性别符号并大幅提升职业文字对比度（`CampfireLobbyModal.tsx` / `codexAndBuildController.ts`）**
   * 移除篝火选人页全部职业名称后的性别符号与性别标签（含顶部 HD-2D / 8-Bit 篝火立牌画布铭牌、主专精八职业选择卡片、双职圣契预览与右侧已存先驱档案卡片）。
   * 为篝火画布上的八位先驱绘制半透明深色高对比度铭牌底衬与描边（选中态亮暖金 `#ffe699` + 金框、未选中态高对比暖象牙白 `#f4ebd9`），并同步提亮下方主专精卡片文字对比度，彻底解决职业名与石板地面颜色接近难以辨认的问题。

2. **根治伤害加深等诅咒无限重挂叠加、影散等驱散技能形同虚设与实战 DPS 断崖暴跌（`monsterEcology.ts` / `combatTickEngine.ts` / `statsAndPierce.ts`）**
   * **单诅咒互斥与统一管道**：将 `Stage7Runtime.modifyEnemyOutgoingHit` 的【特别诅咒（伤害加深）】统一并入 `MonsterEcologyRuntime.inflictCurse`，严格遵循经典单诅咒互斥法则（新诅咒覆盖旧诅咒，绝不出现伤害加深+衰老+降低抵抗+血魔四咒同屏叠加），并内置 `3.2s（80帧）` 防连环无缝续咒间隔。
   * **攻击命中后置检定与仇恨目标隔离**：将咒术怪 `cursePool` 判定移至闪避/格挡/偏斜成功命中之后；攻击前排随从时诅咒仅作用于随从（不再跨排 55% 概率偷挂后排主角），被闪避或格挡的攻击不再挂上诅咒与流血。
   * **4.0 秒净咒护体窗口（`cleanseWardTicks`）与影散/圣地持续偏斜**：释放刺客【影散·速度爆发 / 暗影斗篷】、圣堂【奉献圣地】或触发【奥术护体】时，除 100% 清空全部诅咒/流血/毒/火/冰缓/硬直外，立即赋予 **`4.0s（100帧）` 100% 净咒免疫护体**；护体结束后在影散/奉献持续期内仍享有 **75% 敌方诅咒与 DoT 偏斜率**、**100% 免疫冰缓与衰老帧率迟缓**（移除原先影散下衰老仍 `Math.ceil(frames * 1.08)` 掉档的隐患），且 Gambit 在中诅咒时支持自动触发影散/奉献解咒（含 `3.0s` 防连刷保护）。
   * **噩梦难度单免疫上限与凤凰武学双爪物理破免兜底**：修正难度免疫上限为 **普通 0 免疫（`≤75%`）、噩梦至多单系免疫（次系 `≤85%`）、地狱至多双系免疫（三系 `≤95%`）**，根除 `Lv.33` 噩梦在无破免板阶段刷出 `电193% + 火113%` 炎雷双免精英导致 `主夜帷(炎雷)+辅司祭(电)` 全技能免疫零伤害、DPS 从 `4k+` 跌至随从单戳 `224` 的锁死问题；同时为刺客路线 B【双龙爪·虎击 / 三球五连龙爪】补齐面对炎雷双免时的 `82%` 实体双爪物理伤害与吸血结算兜底。

3. **全游戏异常状态（Debuff）与净化驱散技能横向排查修复（`monsterEcology.ts` / `combatTickEngine.ts`）**
   * **修复大紫药水 `[1]` 净化不彻底**：此前 `cleanseTarget('hero', 'rejuv')` 仅将诅咒乘以 `0.30` 导致残留诅咒继续扣满物免/攻速，现修正为 **100% 清零全部诅咒、DoT 与冰缓**并赋予 `2.6s（65帧）` 净咒护体；超红药水 `[2]` 彻底清除流血与剧毒。
   * **修复 DoT 历史伤害单调棘轮累加漏洞**：此前流血/剧毒/灼烧结束或被驱散时未清零 `bleedDmg / poisonDmg / burnDmg`，导致后续每次新 DoT 通过 `Math.max` 永久沿用历史最高跳伤（如伤害加深期间快照的高额流血）；现已在 DoT 归零或净化时严格同步清零伤害快照。
   * **补齐战术位移 `[F]`、苦修战吼、狼熊战躯与《治愈/瘟疫》净化联动**：`[F] 破阵突袭 / 幻影滑步`、苦修【亚瑞特战吼】与德鲁伊 B【野性狼熊战躯】释放时同步挣脱冰缓、流血、硬直与衰老攻速迟缓（含 `1.4s` 护体）；《瘟疫 / 治愈》净化灵气同时缩短新受诅咒/DoT 持续时间并在每 `10` 帧脉冲时主动削减全队诅咒与 DoT 剩余帧数。

## v86 — 离线结算与掉落随机性七项三方审计修复、防黑脸平滑与星盘对齐及八职业全技能深度审计修复

1. **彻底隔离「离线沙盒推演/压测」与「真实离线收益核销」，封堵无限刷奖与压测污染存档漏洞（`offlineMonteCarlo.ts` / `chronicleKernel.ts` / `ceremonyAndStageUiController.ts`）**
   * 在 `ChronicleRuntime` 引入单调累积的 `unclaimedOfflineSeconds` 真实离线时长账本（基于读档 `savedAt` 间隔与切后台/锁屏心跳间隙单调累计，单次封顶 `12h`，且存放于外层 `bundle` 保持双缓冲 CRC32 100% 前向/后向兼容）。
   * 「🧪 沙盒预演 2 小时 / 8 小时 / 12h 越级压测」及顶栏入口统一运行在纯只读 `dryRun` 沙盒模式（**零金币/粉尘/符文/装备/经验/HC 回城节点写入**）；仅新增的「🎁 领取真实离线收益」与真实后台切回追帧通过 `consumeUnclaimedOfflineSeconds` **单次原子核销**未结算时长，杜绝反复点击刷宝与 `visibilitychange` + 螺旋熔断双重发奖。

2. **重构离线掉落聚合为分段不变的精确二项分布采样 `sampleBinomialCount`，终结 300 桶截断失真（`animBreakpoints.ts` / `offlineMonteCarlo.ts`）**
   * 移除将波次压缩进 `<= 300` 桶后把「至少发生一次的概率 `1 - (1 - p)^scale`」当成「只掉 1 件」的失真公式，同时移除单次领取硬锁 `6` 件暗金/绿装的人为截断与波次向下取整偏差，改为 `stochasticRound(exactWaves)` 无偏随机取整 + 严格分段不变的精确二项分布采样 `sampleBinomialCount(waves, p)`，使 **一次领取 12 小时** 与 **分 12 次 × 1 小时 / 144 次 × 5 分钟** 的期望收益分布完全一致。

3. **补齐离线符文池、暗金/绿装池、世界石与红门钥匙的当前难度硬上限与驻留地图等级约束（`offlineMonteCarlo.ts`）**
   * 离线结算不再仅看角色等级 `sl.level`，而是同时遵守当前难度硬上限（普通最高 `12#`、噩梦最高 `21#`、地狱最高 `33#`，普通难度禁出世界石碎片、终局宝珠与红门三钥）与角色实际驻留地图怪物等级 `effZoneMlvl` + 允许底材 `qlvl <= effZoneMlvl + 6`，彻底杜绝 `Lv.85` 角色挂普通难度离线产出 `30# 贝` 或越级精英底材暗金。

4. **全工程替换有偏 `.sort(() => Math.random() - 0.5)` 为无偏 Fisher–Yates 均匀洗牌 `shuffleArrayUniform`（`animBreakpoints.ts` / `data/index.ts` / `itemFactory.ts` / `craftingAndCube.ts`）**
   * 将亮金宝珠词缀抽取、亮金装备词缀抽取、橙装前缀/后缀池与 FP 工艺重铸共 **5** 处有偏排序洗牌全部替换为标准 Fisher–Yates `shuffleArrayUniform`，使 14 选 4 亮金宝珠各词缀命中率回归严格均匀的 `~28.57%`（消除原先首尾词缀 `41.2%` vs `22.4%` 的位置偏置）。

5. **收口同部位桶暗金/套装越级绕过底材等级池的漏洞（`combatTickEngine.ts`）**
   * 在线掉落按部位桶筛选暗金与套装候选时强制校验 `allowedBaseSet.has(u.baseId)` / `allowedBaseSet.has(si.baseId)`，杜绝 `Lv.54` 首领（`maxQlvlHere = 60`）跨阶越级产出 `oaken_wand(70)` 娜吉的解谜秘杖、`demonhead_merc(78)` 吉永之脸或 `myrmidon_greaves(78)` 蚀肉骑士。

6. **升级确定性多随机种子掉落回归基准、补齐均值守恒防黑脸平滑并对齐星盘「高塔符文共鸣」倍率（`combatTickEngine.ts` / `test_headless_core_sim.mjs`）**
   * 修复回归测试在设种子前混入未设种圣杯状态且仅用 ~18 件小样本断言分布比例导致的偶发抖动：现隔离前置圣杯状态并采用多独立确定性种子聚合大样本统计检验 + 确定性防连发/底材门禁断言。
   * 在 `LootEntropyRuntime` 增加均值守恒的暗金空窗平滑保护 `uniqueDroughtProgress`（低于 `1.6×` 期望间隔轻微收束 `0.94×` 保全长线均值，超过 `1.6×` 期望间隔平滑抬升概率斩断万杀不出货极端长尾），并将星盘 `at_rune_echo` 在线/离线符文加成由 `* 0.12` 修正为与词缀文案一致的 `* 0.35`（`+35%/级`）。

7. **补齐工坊「15 粉尘雕琢宝珠」与「世界石凝练」难度/等级进度门禁（`itemFactory.ts` / `InventoryVaultView.tsx`）**
   * 封堵 `Lv.1` 普通难度仅凭 15 粉尘即可按 `9%` 概率无门槛刷出终局基石神珠的捷径：普通难度/`< Lv.36` 仅雕琢 `2~3` 词缀过渡黄珠；噩梦且 `Lv.36+` 解锁 `12%` 暗金彩虹刻面/40-15 宝珠池；仅解锁地狱且 `Lv.75+` 开放 `1.2%` 惊喜基石神珠（`Lv.60+` 定向获取统一走 `45 粉尘 + 1 世界之石碎片` 凝练），并同步更新工坊按钮提示。

8. **八大主修专精（16 流派）全代码深度横向审计与七项跨职业同类隐患修复（`chronicleKernel.ts` / `combatTickEngine.ts` / `statsAndPierce.ts`）**
   * **切换角色/切图跨职业残留清理**：修复 `scrubTransientCombatAndStageState` 清理旧字段名而漏清 `shadowFadeTicks`、`battleCryBuffTicks`、`holyShieldBuffTicks`、`feralRageTicks`、`heroChillTicks`、`Stage7Runtime.heroAmplifyTicks` 与主随从 `fhrLeft` 导致的跨角色减伤/抗性/诅咒串档漏洞。
   * **四职业槽位 0 持续力场跨波次断档修复**：圣堂 `神圣信念盾`、苦修 `亚瑞特战吼`、司辰 `时空棱镜/引力护盾` 与德鲁伊路线 B `野性狼熊战躯` 在 Buff 存续期间每 `10` 帧持续向新刷新波次辐射破抗/破甲标记，解决杀完首波后后续十余秒新怪吃不到槽位 0 减抗的断档问题。
   * **圣堂骑士格挡反震圣光新星兑现**：补齐 `tryMasteryBlockOrParry` 中主修圣堂成功盾牌格挡时的 `8` 帧内置冷却纯魔【圣光新星】反震伤害结算。
   * **夜帷刺客路线 A「火焰爆震·全塔超载」名实对齐**：簇弹改按 `'fire'` 火抗结算，并同步触发场上全部存活哨卫塔立即发射一轮超载雷射齐射伤害。
   * **女武神游侠「内视狩猎/雷霆印记」成长修复**：将写死 `+18%` 暴击与偏低减抗修正为与技能文案一致的受暴击率 `+(20 + rk)%`、目标抗性 `-(28 + rk)%`。
   * **荒古德鲁伊与圣骸死灵护盾向下覆盖修复**：`飓风甲 / 狼熊战躯 / 骨甲` 释放时改为在现有 `absorbShield` 基础上叠加至上限，不再把已有的更高护盾反向改小。
   * **物理随从偷取生命诅咒字段大小写修复**：将 A1/A2/A5 随从攻击吸血读取的 `lifetapTicks` 统一修正为真实写入字段 `lifeTapTicks`。

## v85 — 审计续查六项伤害/抗性/格挡一致性修复、Gambit 跨会话喂药锁死修复及夜帷刺客「影散·速度爆发」驱咒/硬直/档位误报修复

1. **修复近战高跑顺劈仅判断后排免疫而漏算后排抗性减伤（`combatTickEngine.ts`）**
   * 顺劈（Momentum Cleave）触发时，先将前排溢出伤害还原为未减伤基准值，再严格按后排目标自身的有效抗性 `(1 - riClv.res / 100)` 与免疫状态独立结算（如前排 `0%` 物抗、后排 `75%` 物抗时后排受到 `25%` 顺劈伤害，`150%` 物免时为 `0`）。

2. **修复物理与元素佣兵攻击错误继承主角个人装备穿抗（`statsAndPierce.ts` / `combatTickEngine.ts`）**
   * 在 `calcEnemyEffectiveLightRes` 与 `calcSkillMitigatedDamage` 新增 `attackerWho: 'hero' | 'merc'` 攻击者身份隔离：共享光环/目标诅咒（信念、衰老、降低抵抗、内视/战嚎）继续全队共享，但主角个人戒指/宝珠/副职上的 `enemy_light_res_pierce` 与主角个人破免板不再泄漏给契约随从攻击；随从攻击仅结算随从自身穿戴装备穿抗（如新月剑），且第三幕铁狼法师按其当前姿态对应元素独立结算。

3. **解耦「元素超载（×1.38）」与随机暴击，补齐槽位 1 机制及持续/跨界元素纯魔乘区（`combatTickEngine.ts` / `chronicleKernel.ts` / `buildSynergyEngine.ts`）**
   * 将 `ks_elem_overload` 的固定 `×1.38` 独立增伤由 `critMult` 中拆出为 `getElemOverloadMultFor`，在不赋予持续伤害随机暴击的前提下，补齐圣骸 `剧毒瘴气`、圣堂 `奉献圣地`、司辰 `星轨折射炮 / 超新星熔毁`、苦修 `先祖断头纯魔斩`、影武 `火焰爆震（同步补齐 edMult/keystoneMult）` 与转伤龙爪、游侠元素 `箭雨/电网`、德鲁伊/司辰持续元素脉冲及非物理副职跨界技的元素超载乘区。

4. **补齐双范围法系流派地面持续伤害的精力独立法伤乘区（`combatTickEngine.ts`）**
   * 修复 `dualAoeZoneDmg`（`九天陨石焦土火海 / 秽血骨牢瘴气 / 星辰坍缩重力阵 / 毁天灭地火山裂`）计算 `avgTacBase` 时漏乘 `edMult`（承载纯法系最高 `1.85×` 精力法伤倍率）与元素超载 `×1.38` 的问题，使落地直伤与后续地面跳伤对精力成长保持严格一致。

5. **修复「神圣满格挡」智能配点写死 136 敏捷导致持君主盾未达 75% 满格挡（`animBreakpoints.ts` / `buildSynergyEngine.ts`）**
   * 新增 `calcRequiredDexForTargetBlock` 反解器，并在 `smartAllocateCurrentCombo` 中调整为 **先分配主/副专精技能点（使副修圣堂格挡被动与 18 点显化先行生效）、再按当前真实佩戴盾牌基底、角色等级与格挡词缀动态反算 75% 满格挡所需敏捷**（例如 `Lv.88` 苍穹司祭+副修圣堂 A 持普通君主盾一键配点自动配至 `271` 敏捷达成真实 **75% 满格挡**，持暴风盾仅需 `176` 敏捷，未佩戴格挡盾时则回退至 `136/25` 敏基石绝不虚报满挡或浪费点数）。

6. **修正信念（审判）光环错误降低怪物毒系抗性（`statsAndPierce.ts`）**
   * 在 `calcEnemyEffectiveLightRes` 中将 `'poison'` 从火/冰/电分支独立出来：毒抗仅受【降低抵抗】诅咒与死穴弱点削减，不再吃信念光环减抗，与经典暗黑抗性规则严格一致。

7. **修复 Gambit「残血自动喂随从药水」跨会话锁死与多怪同帧集火漏喂（`chronicleKernel.ts` / `combatTickEngine.ts` / `eventRouter.ts`）**
   * 根治 `sl.gambits` 存档序列化带入上一会话高帧号 `g.lastTick`（重进游戏 `c.tick` 从 `0` 计起导致 `c.tick - g.lastTick < 0` 长时间无法触发任何自动喝药/喂随从规则）的缺陷：存读档统一重置 `lastTick: -99` 并在运行时自愈任何 `lastTick > c.tick` 异常；同时在怪物攻击循环内随从掉血后即时补检 `tryRunGambitMercHeal()`，并为 Gambit 阈值输入框补齐 `input` 实时生效监听与空药水提示。

8. **修复夜帷刺客「影散·速度爆发」未真正驱散诅咒/冰缓、伤害加深连环硬直打断致 DPS 跌至 1/4 及档位突破误报（`monsterEcology.ts` / `combatTickEngine.ts` / `statsAndPierce.ts`）**
   * 在 `MonsterEcologyRuntime.cleanseTarget` 补齐缺失的 `'shadow_fade'` 分支：释放【影散·速度爆发】（及路线 A 暗影斗篷）立即清空 `Stage7Runtime.heroAmplifyTicks`（特别诅咒伤害加深）、全部死灵四咒、持续 DoT、冰冻迟缓 `heroChillTicks` 与当前硬直 `fhrLeft`，且在影散持续期内免疫冰冻迟缓并 `3×` 加速诅咒消退。
   * 为主角受击 FHR 硬直增加 `25` 帧（`1.0s`）防连环锁死保护窗与影散高霸体阈值，杜绝中伤害加深后被多怪连续打断出招前摇导致实战 DPS 暴跌不恢复；同时为 `computeHeroBreakpointLadder` 传入 `ignoreTempCombatDebuffs = true`，消除冰缓/衰老消退（如 `14F → 10F`）时误报「IAS 攻击极速档晋升」日志的问题。

## v84 — 暗金与底材掉落熵增反垄断校准、佣兵阵亡全场景一键金币买活及噩梦第二幕枪兵元素抗性/团队属性承伤修复

1. **终结特定过渡暗金（娜吉杖/摩西盾/新月小盾/法师之拳等）爆率畸高与物品集中连掉（`data/index.ts` / `combatTickEngine.ts`）**
   * **修复单底材硬绑定瓶颈与共享底材权重垄断**：原先暗金仅按单一抽中底材 `u.baseId === baseId` 过滤，导致 `51/82` 个无暗金底材轮空、而 `鸢盾(bQlvl 4)→新月小盾`、`圆盾(bQlvl 41)→摩西祝福之环`、`轻型铁手套(bQlvl 6)→法师之拳` 垄断各自部位中低级暗金，且 `焦木图腾杖(oaken_wand)` 上 `T3` 的 `娜吉的解谜秘杖` 以 `1.0` 有效权重挤占同底材 `95.1%` 暗金产出。现重构为 **同部位桶级（Slot-Bucket）候选池 + 命中原底材 `1.42×` 亲和加权**，将 `娜吉的解谜秘杖 / 海蛇皮甲 / 吉永之脸` 等高价值战术暗金升入 `T2`（`weight 0.38, gate 0.62`），并将 `T3` 常规暗金由无门槛 `weight 1.0, gate 1.0` 收束至 `weight 0.44, gate 0.52`（配合普通/噩梦 `hellGrailUniqScale` 下调与小候选池饱和阻尼）。
   * **等级钟形衰减与 `LootEntropyRuntime` 环形防连发熵增引擎**：修复低阶底材（`bQlvl < 43`）在噩梦/地狱长期保持 `tcTierW = 1.0` 霸榜的问题，新增超等级段（`mLvl - qlvl > 18`）平滑衰减曲线；同时引入零 DOM 环形防连发缓冲（最近 `4` 次部位桶、最近 `10` 件底材、最近 `12` 件暗金 `0.08×~0.18×`、最近 `10` 件套装 `0.14×~0.32×`）与已持有同款软衰减（持有 1 件 `×0.42`、持有 `≥2` 件 `×0.18`），彻底消除特定物品扎堆连掉，平滑圣杯未收集条目产出。

2. **补齐佣兵阵亡后主界面、行囊页与移动底栏的常驻「🪙 金币买活」按钮（`combatTickEngine.ts` / `BattleExpeditionView.tsx` / `hudAndViewsController.ts` / `ceremonyAndStageUiController.ts` / `eventRouter.ts`）**
   * **内核统一买活接口与防空喂药保护**：在 `core-sim` 新增 `getMercBuybackCost()` 与 `reviveMercenaryWithGold()`，修正随从阵亡（`hp <= 0`）期间误点喂药会白扣腰带大紫药水的问题，并按难度分级重整时长（普通 `6s` / 噩梦 `8s` / 地狱 `10s`）。
   * **全场景免翻找一键买活**：解决此前买活按钮深藏在默认折叠的 `#compactMercQuickDrawer` 与 `#mercBattleCard` 抽屉内导致阵亡后看不见按钮的问题——现随从阵亡时：① 战斗顶栏随从血条胶囊右侧自动弹出醒目琥珀金 **`🪙 买活(XXX金)`** 按钮；② 腰带 **`喂随从[4]`** 按钮、底部拇指战术栏 **`随从`** 按钮及键盘快捷键 **`[4]`** 自动智能切换为 **`🪙 买活[4]`**；③ `[I]` 行囊页契约随从栏同步显示 **`🪙 立即买活`** 按钮，点击即刻扣金满血复活、清空诅咒/DoT 并恢复光环。

3. **修复噩梦难度第二幕枪兵（米山）元素抗性漏算暴毙并补全佣兵属性成长（`combatTickEngine.ts` / `statsAndPierce.ts` / `monsterEcology.ts` / `mercenaries.json`）**
   * **修复佣兵受击与贯通光束完全无视四系元素抗性的致命缺陷**：此前佣兵受击（含噩梦/地狱 `100%` 必中的法系投射物、火/电/冰强化金怪与电鬼/魔神贯通束）仅读取物理减伤 `damage_reduced_pct` 而未结算任何元素抗性，且中物理诅咒（伤害加深/衰老）使 `mercDr` 跌至负数时反而让纯元素法术对米山打出 `1.35×` 暴增伤害。现新增 `calcMercMitigatedIncomingHit`，独立结算佣兵 **火/电/冰/毒四系真实抗性**（兼容降低抵抗诅咒与信念光环减抗，物理诅咒不再错误放大元素分量）。
   * **完善佣兵四系独立抗性、等级护甲、`%增强防御`/力体词缀、常驻自愈与主角团队增益共享**：重构 `getMercAggregatedStats()`，修复旧版仅追踪混算 `fire_resist` 的问题，完整展示并结算佣兵四系抗性、随等级成长的基础防御 + 装备 `+%增强防御 / +力量 / +体力 / +%最大生命`，赋予全随从战地常驻体魄自愈与前排米山 `12%` 基础物免 + `3.5%` 基础枪术吸血（兼容偷取生命诅咒直回），并使主角的 **副手/主手《战争召唤 CTA》战斗体制**、**太古德鲁伊橡木智者** 与 **亚瑞特战吼** 百分比生命/防御增益真实辐射至契约随从。

## v83 — 三方代码审计六项核心结算缺陷全量修复与确定性断言回归覆盖（盾牌格挡去硬编码、全跨界技/DoT/召唤抗性免疫接入、剧毒新星毒抗对齐、穿刺/溅射独立抗性、箭雨ED乘区补齐及全技能属性转换前置）

1. **修复圣堂格挡率写死绕过真实持盾、敏捷与副修格挡节点（`chronicleKernel.ts` / `combatTickEngine.ts`）**
   * 移除 `tryMasteryBlockOrParry` 中写死的 `主修圣堂 75% / 刺客+副圣堂 55% / 其他+副圣堂 35%` 固定格挡判定，并合并 `combatTickEngine.ts` 中排除圣堂的二次盾牌检定——现全职业实战盾牌格挡统一读取 `getHeroAggregatedStats()` 已按真实持盾状态、盾牌基底、敏捷、角色等级与副修圣堂被动聚合的 **`shield_block_pct`**（卸盾或零面板格挡时严格为 `0%`，成功格挡后完整保留圣堂环绕祝锤、吞尸回血、撕裂反制及受击触发钩子）。

2. **修复 16 项副职跨界技、二阶显化、持续 DoT 与部分召唤/尸爆直接绕过抗性与免疫（`statsAndPierce.ts` / `chronicleKernel.ts` / `combatTickEngine.ts`）**
   * 新增零 DOM 抗性结算辅助函数 `calcSkillMitigatedDamage`（避免在 `damageEnemy` 内重复乘算主攻抗性），将此前直接扣血的全部 **16 项副职跨界主动技**、**8 专精 18 点二阶战场显化脉冲**、**持续伤害（圣骸剧毒蚀骨瘴气按毒抗、奉献圣地按纯魔/火抗、撕裂流血按物抗）**、**自主实体/过载（钢铁石魔、女武神、狼熊兽群、神圣盾击、自动双龙爪、司辰过载泄流/超新星、亡者/圣骸尸爆物火混伤）** 及 **槽位 1 机制直伤與物理佣兵攻击** 全部按各自真实伤害元素接入 `calcEnemyEffectiveLightRes` 抗性与免疫判定（关闭破免且未被光环/诅咒撬开时，对免疫目标严格造成 `0` 伤害）。

3. **修复圣骸炼金师路线 B「剧毒新星」未读取毒抗及双职共鸣系别错位（`statsAndPierce.ts` / `combatTickEngine.ts`）**
   * 将圣骸路线 B 主伤害配置由 `{ elem: 'magic', altElem: 'fire' }` 修正为正统毒系 `{ elem: 'poison', altElem: null }`，使 `剧毒新星·漫延` 严格按目标 **毒抗（`poison`）** 结算（与技能描述及双职共鸣表 `poison` 系别完全一致），同时保持主动尸爆按 `['phys', 'fire']`、秽血骨牢阵直伤按 `'magic'` 与地面瘴气按 `'poison'` 独立分流结算，并补全 `破魔毒板` 等复合破免大板的元素覆盖映射。

4. **修复朔风游侠贯穿后排与圣堂天堂之拳溅射错误沿用主目标抗性（`combatTickEngine.ts`）**
   * 修正游侠单体贯穿后排复用前排 `ri.res` 的缺陷：现对后排目标独立调用 `calcEnemyEffectiveLightRes(aliveEnemies[1], ...)` 检定其自身抗性与免疫状态（物免后排不再借低抗前排被射穿，高抗前排亦不再错误压低对低抗后排的穿刺伤害）；同步修正圣堂路线 A `天堂之拳` 周围纯魔圣光弹溅射、第二幕枪卫三连刺贯穿溅射及近战高跑溢出顺劈的独立目标抗性/免疫检定。

5. **补齐朔风游侠「霜火箭雨 / 雷云电网」及槽位 1 技能缺失的装备 `ED%`、双职基石与职业乘区（`combatTickEngine.ts`）**
   * 修复 `arrowRainDmg` 漏乘 `edMult`（装备/力敏 `+%增强伤害` 与秘法附武乘区）、`keystoneMult`（65/35 双职基石）与 `customClassMult` 导致穿戴 `+500% ED` 护甲零增伤的问题，并同步补齐其余专精槽位 1 技能对 `edMult / keystoneMult` 的乘区挂载与基础系数校准。

6. **前置副手 CTA 战斗指挥与等级里程碑的 `+全技能` 汇总时机（`statsAndPierce.ts`）**
   * 将第 II 套副手武器栏《战争召唤 CTA》驻留的 `+1 所有技能` 与 `Lv.30 / 60 / 90` 等级里程碑全技能移至四维属性（`+1力 / +2敏 / +1精`）折算、属性基石判定及 `effective_skill_bonus` 缓存计算之前统一汇总，消除相同全技能总数因来源不同（如戒指 `+1` vs 副手 CTA `+1`）导致面板力/敏/精不一致的问题，并在 `test_headless_core_sim.mjs` 新增上述全部 6 项问题的确定性随机数/抗性断言回归套件。

## v82 — 赫拉迪姆圣典 56 双职专属四维/技能加点蓝图、一键按双职组合智能配点与角色页基石数值文案同步

1. **圣典第 3 页新增「56 双职 × 主副 A/B 路线（224 种构筑）专属四维属性 & 65/35 技能加点蓝图」（`buildSynergyEngine.ts` / `codexAndBuildController.ts`）**
   * **组合级四维属性精准定制**：在零 DOM 内核新增 `buildDualMasteryAllocationPlan(pri, sec, doc, secDoc, liveSlot)`，根据 65% 主修流派骨架（纯法系 vs 武学武器系、持盾 vs 无盾/双持、游侠敏捷转 `+1.6%` 远程 ED 与 `183` 敏满 `100%` 穿刺、古祭司橡木 `+15%~35%` 与苦修战旗 `+12%` 独立放大体力、纯法系精力 `+0.32%/点` 最高 `1.85×` 独立乘区）以及 35% 副修支援特性（圣教 A 满格挡与 12 级整除 `+3%` 最大抗上限、影武 B/游侠高暴击协同 vs 实装【★元素超载】锁 0 暴击时严格 0 敏捷投入），实时生成四维目标阈值与收益拆解卡片。
   * **65/35 主副技能 104 点精确硬点配比与升级路线**：针对全部 16 种副修倾向定制严格求和为 `24/24`（单槽 `≤12`）的四槽黄金配点比例，并完整列出 `Lv.1→99` 四阶段投点优先级（`四主技开1级 + 副修凑6点觉醒双职基石` → `主修双主攻20+20` → `副修18点二阶显化至24点满池` → `主修双机制槽20+20吃满+38%硬点互协`），同时接入圣典全局搜索索引。

2. **圣典第 3 页与角色面板双向联动「★ 一键按双职组合智能配点」（`buildSynergyEngine.ts` / `CharacterMasteryView.tsx` / `codexAndBuildController.ts`）**
   * **圣典内直接套用 & 跨组合检视回跳**：在圣典第 3 页检视当前角色所属双职时，实时显示未分配属性/技能点并提供 **`★ 一键套用加点 (属性+技能)`** 与 **`仅配四维`** 按钮（若角色处于洗点后 0 技能点未定契状态，还会自动采纳圣典当前选中的主/副 A/B 路线）；检视其他双职组合时提供一键定位回当前出战角色按钮。
   * **角色加点页新增 `★ 双职推荐配点` 主按钮**：在保留原有三档手动属性快捷按钮（156力/136敏/120精）基础上，新增按当前双职与实装状态（含专家 HC 保命血线、开荒期安全体力兜底及纯法系 291 精力封顶防溢出）自动分配属性+技能的一键智能配点按钮，并在跨越任意属性/副修档位时即时触发金翠晋升圣环庆典。

3. **同步修正角色页属性基石突破提示与圣典旧版文案偏差（`CharacterMasteryView.tsx` / `codexAndBuildController.ts`）**
   * 将角色页三枚快捷配点按钮悬停提示与档位突破横幅中的旧版数值统一校准为引擎真实结算值：**156 力量【重装君主统御】**（`+4%物免 / +8%全抗 / +5%压碎打击`）、**136 敏捷【幻化剑圣极意】**（`+10%攻速 / +6%压碎 / 1.62×暴伤`）与 **120 精力【赫拉迪姆冥思护盾】**（`+6%FCR 与 22%~32% 法力抵伤结界`），清理敏捷基石文案中残留的 `D2` 字样，并将圣典第 7 页萌新总纲中的旧版“辅修 16 点化境”同步修正为 **`18 点召唤二阶战场显化（总池 24 点封顶）`**。

## v81 — 零 PC 干扰的移动端响应式触屏适配（触屏底部详情抽屉、单手拇指双层底栏、分段免滚子视图与移动端省电生命周期）

1. **双端物理隔离架构：PC 键鼠端（`≥ 768px`）100% 零改动（`gothicTheme.css` / `hoverTooltipController.ts` / `stageBridge.ts`）**
   * 所有移动端布局重构、热区放大与触控交互均严格限定在 `@media (max-width: 767px)` 与 `@media (hover: none) and (pointer: coarse)` / `pointerType === 'touch'` 条件下生效；PC 桌面端的 `46px` 单排顶栏、左右双栏同屏视野、鼠标悬停秒出浮窗、键盘快捷键提示、三档 PC 护眼字号及 `2.5x` 高分屏渲染保持 100% 原样不变。

2. **触屏「底部详情抽屉（Bottom Sheet）」全面接管无悬停交互（`InventoryVaultView.tsx` / `SystemModalsAndBanners.tsx` / `hoverTooltipController.ts` / `hudAndViewsController.ts` / `ceremonyAndStageUiController.ts`）**
   * **行囊圣物检视与操作抽屉**：手机端（`< 768px`）未点选物品时自动收起检视框不占高度；轻点任意背包、仓库或已穿戴装备立即从屏幕底部升起半屏详情操作抽屉（完整保留新旧对比与大尺寸 `[穿戴/卸下]`、`[转授随从]`、`[🔒锁定]`、`[拆解]`、`[送往祭坛]` 按钮，穿戴完成或点遮罩即刻平滑收起）。
   * **图鉴/符文/宝珠轻点详单与 `10×4` 护符长按/点检防误卸**：纯触屏下彻底屏蔽鼠标模拟悬停残留，轻点圣杯图鉴、符文、宝珠、掉落光柱胶囊即弹出底部词缀详单抽屉；`10×4` 护身符矩阵支持横向滑动放大（单格 `≥42px` 防串格），并支持 **长按 360ms** 或开启移动端专属 **`🔍 点检:开`** 模式单指检视护符完整词缀而不误卸。

3. **单手拇指双层导航、安全区（Safe Area & `100dvh`）与免滚动分段子页签（`index.html` / `build_targets.mjs` / `MobileTacticalDock.tsx` / `BattleExpeditionView.tsx` / `CharacterMasteryView.tsx` / `eventRouter.ts`）**
   * **顶底双导航去重与刘海屏安全区**：补齐 `viewport-fit=cover`、`100dvh` 与 `env(safe-area-inset-top/bottom)`；`< 768px` 窄屏下自动收起顶栏重复的六大页签与全部 `[1]`/`[E]`/`[T]`/`[5~8]` 键盘热键角标，底部改造为上排「血量+瞬饮/入库/回城」、下排「6 等分 `38px` 大热区主导航」的单手拇指栏。
   * **行囊/角色/征战详单分段免滚切换与防自动缩放**：移动端在「行囊」页提供 `🎒背包与仓库 / 🛡穿戴与随从 / 🧿10×4护符匣` 三段切换，在「角色」页提供 `🌳双专精技能 / ◈属性与面板 / 🤖Gambit战术` 三段切换，在「征战详单」提供 `🛡先驱&随从 / 👹敌群抗性 / 📜掉落日志` 三段切换；输入框统一锁死 `16px` 字号彻底消除 iOS Safari 点击输入框强制放大页面的问题。

4. **移动端舞台 DPR 省电限流、息屏跳帧与前后台原子护档（`stageBridge.ts` / `soundFx.ts` / `ceremonyAndStageUiController.ts`）**
   * 移动端自动将 Canvas 物理渲染 DPR 上限钳制在 `1.75`（PC 维持 `2.5`），修正窄屏/横屏紧凑画布高度比例防纵向压扁，并在切后台/锁屏（`document.hidden` / `pagehide`）时暂停 GPU 渲染循环、立即触发 `flushToIdb` 原子落盘，切回前台或轻触屏幕时自动唤醒挂起的 `Web AudioContext` 并追算离线挂机收益。

## v80 — 全流程结构性缺陷审查修复与全八职业十六流派全期伤害/生存深度均衡校准

1. **七项核心流程与系统结构性 Bug 修复（`chronicleKernel.ts` / `itemFactory.ts` / `bases.json` / `statsAndPierce.ts` / `buildSynergyEngine.ts` / `offlineMonteCarlo.ts` / `combatTickEngine.ts`）**
   * **修复五幕传送越层折跃校验错位**：将内核 `advanceToDagNode` 中残留的旧三幕（`D5/D10`）越层限制统一为实时五幕首领层（`D3/D6/D9/D12/D15`）动态校验，与前端按钮完全一致——修复在 `D4→D6`、`D9→D11` 点击越层折跃报错失效，同时彻底封堵越过守关魔神漏点亮古路点与首杀奖励的漏洞。
   * **修复赫拉迪姆底材晋升链掉孔与跨职业锁死陷阱**：将扩展级 `圆型盾 (round_shield)` 最大孔数由 `2` 修正为 `3`（杜绝 3 孔鸢盾升阶掉孔）；将通用单手 `铁皮鞭 (knout)` 二阶晋升目标由德鲁伊限定双手杖修正为通用单手 `幻化之刃 (phase_blade)`，移除已属精华级的死灵/德鲁伊专属 `焦木死灵图腾杖` 与 `古树骸骨魂匣` 向异职业法球/副手的错误跨职晋升，并在 `getBaseUpgradeRecipeSpec` 增加孔数不降、单双手不突变与职业限制不收窄三重硬校验。
   * **修复四大专精护体状态未接入实时减伤与抗性面板**：在 `getHeroAggregatedStats` 中补齐战斗态 `影散 (shadowFadeTicks: +24%物免 / +48%全抗)`、`狼熊战躯 (feralRageTicks: +18%物免 / +20%全抗)`、`亚瑞特战吼 (battleCryBuffTicks: +14%物免 / +30%防御 / +22%全抗)` 与 `神圣之盾 (holyShieldBuffTicks: +40%防御)` 的真实属性结算，并为双手重兵形态的荆棘苦修者补齐 `26%` 亚瑞特铁骨招架。
   * **补齐五幕首杀永久任务赐福链与专家离线同幕撤退**：补齐第一幕 `D3` 首通赐福（修道院净罪礼赞：永久 `+5 全属性`）与第四幕 `D12` 首通赐福（绝望平原救赎：永久 `+1 专精技能点` 与 `+25 奥术粉尘`），与 `D6 / D9 / D15` 构成完整五幕赐福闭环；修复专家模式离线高压熔断回城仍硬编码跳回 `d0_camp` 的残留问题，统一退回同幕安全节点。
   * **修复 `Lv.88` 终局速测号游侠敏捷不足与路线 B 备用专武缺失**：修正 `ensureBuild` 自动配点遗漏朔风游侠导致初始敏捷（`58`）穿不上本职绿装（需 `78` 敏）的问题，并在创建 `Lv.88` 速测号时向公共箱预置路线 B 核心替换兵刃（泰坦雷标+精神盾、凤凰炎雷爪、悔恨幻化之刃、太古碎骨铁木杖）。
   * **修复静电立场绕过 `damageEnemy` 钩子与高人数单发伤害超限**：将 `静电立场` 纳入 `damageEnemy` 统一管道触发首领机制钩子与受击反馈，并增设单次电磁削血上限（魔神 `115 万` / 红门魔神 `75 万`），消除 `8PP WT3` 下单发 `353 万` 超出引擎 `250 万` 上限的异常尖刺。
   * **补齐双范围持续领域与常驻召唤/机关实体的技能树协同乘区**：修复 `dualAoeZoneDmg`（火山裂/陨石火海/秽血骨牢/坍缩阵）、剧毒瘴气、奉献圣地、火焰爆震、霜火箭雨、万兽奔袭以及环绕祝锤、五座雷光哨卫、狼熊兽群、钢铁石魔遗漏 `treeMult` 或高技能等级成长导致终局断崖刮痧的结构缺陷。

2. **全八职业 × A/B 双路线（16 流派）开荒、地狱起步与 `8PP WT3` 毕业伤害/生存全面校准（`combatTickEngine.ts` / `chronicleKernel.ts` / `masteries.json` / `sets.json` / `statsAndPierce.ts`）**
   * **收敛朔风游侠（A/B）多重独立乘区叠乘溢出**：将游侠 `内视印记` 拆分为独立的 `-16%~-30%` 弱点破甲/感电（不再冒用死灵满额 `-75%` 降低抵抗诅咒），收敛在暴击乘区之上二次叠乘的 `48%×1.75` 双倍暴击与路线 B 首领额外 `1.38×` 倍率，并对 `>330` 超高白字弓弩施加平滑软顶；`8PP WT3` 毕业首领秒伤由溢出的 `232.8 万` 平滑收敛至 `68.1 万 ~ 119.7 万` 健康区间。
   * **补强纯法系与混合流派全期成长（苍穹司祭 / 荒野古祭司 / 圣堂裁决官 / 夜帷刺客）**：修正苍穹司祭 `雷云能量护盾` 吸伤断蓝被迫降级普攻的问题（降低主攻蓝耗并赋予雷云每 10 帧回蓝、12F 闪电帧率电弧折射倍率、闪电束首领电离叠层及塔·拉夏套装完整 FCR/超频词缀）；提升双范围流派（冰火司祭/元素德）对孤立魔神的核心聚焦倍率；为圣堂路线 B 引入盾牌防御转神圣盾击平伤与技能共鸣；修复圣骸路线 B 单次施法双吃两具尸体的异常并强化终结技吸血续航。
   * **实测 16 流派差距比由 `14.7×` 压缩至 `1.82×`**：经 `25fps` 无头实战基准验证，普通 `Lv.22` 开荒全流派秒伤处于 `2.15k ~ 5.03k`（0 阵亡），地狱 `Lv.88` 起步装 `D14` 精英群秒伤由 `20k~227k (11.3×)` 收敛至 `82.7k ~ 186.6k (2.25×)` 且 **16 流派全部 0 阵亡**，地狱 `Lv.96` 满套毕业 `8PP WT3` 魔神秒伤由 `15.9 万 ~ 232.8 万 (14.7×，6 流派超时刮痧)` 收敛至 **`65.7 万 ~ 119.7 万 (1.82×，击杀耗时 4.9s ~ 18.8s，0 超限溢出)`**。

## v79 — 地图等级差经验衰减自动寻路系统（全模式自动跨层/跨古路点/跨难度晋升与魔神防死循环整备冷却）

1. **纯区域等级碾压经验衰减独立监测（`chronicleKernel.ts`）**
   * 新增 `getZoneOverlevelXpInfo()` 与 `OVERLEVEL_ADVANCE_GAP_THRESHOLD = 7`，将**区域怪物等级差惩罚**与 **`Lv.75+` 全局天梯升级曲线**严格解耦（避免地狱终局高等级角色在 `85+` 地图被误判为低级图衰减）。当角色未满 `Lv.99` 且高出当前地图有效怪物等级 **≥ 7 级**（区域经验保留率跌至 **≤ 62%**，继续滞留将悬崖式跌至 `43% → 24% → 5% → 0%`）时判定为经验扣减严重并激活自动寻路。

2. **全挂机模式无缝自动进入下一张高等级地图（`monsterEcology.ts` / `combatTickEngine.ts`）**
   * **15 层深渊远征模式全破阻推进**：开启自动寻路后，无论当前处于 `手动驻留刷宝`、`岔路抉择驻停`、`古路点携包驻停`、`魔神殿门前驻停` 还是 `已杀王节点待命`，只要当前图经验扣减至 `≤ 62%`，清完当前波次即自动择优踏入下一层更高等级地图；若当前位于安全古路点或已通关魔神殿，还会自动将随身行囊战利品顺带零损存入公共大箱子。
   * **守关魔神战败防死循环整备冷却**：若自动寻路踏入魔神殿讨伐受挫退回本幕古路点，自动记录 `90 秒（2250 帧）` 整备冷却窗口（角色每升 `+1 级` 亦可立即解除冷却重挑战），既杜绝卡在低经验图空刷，又防止装备未成型时反复秒冲魔神死循环。
   * **古路点直传跃迁与跨难度自动晋升**：在 `✦ 古路点直传` 模式下因等级过高导致经验严重衰减时，自动跃迁至等级匹配的更高幕已解锁古路点；若更高章节尚未解锁则自动切回深渊主线开拓新章节；若当前难度 `D15` 终章已通关且终章经验严重衰减，则自动满载入库并晋升下一难度（普通 → 噩梦 → 地狱）。

3. **征战栏独立寻路开关与实时衰减状态徽章（`BattleExpeditionView.tsx` / `ruinsUxController.ts`）**
   * 在征战顶栏巡航按钮旁新增按角色存档持久化的 **`🧭 寻路:开 / 关`** 快捷开关（默认开启；需高等级号定点速刷女伯爵或低级首领时可随时关闭），并在远征与古路点进度导航条实时显示区域经验保留率与本波后自动寻路提示。

## v78 — 普通第三幕库拉斯特跳回第一幕营地修复、软核行囊零丢包与符文之语六重防误触保护及弓箭/前期底材掉率均衡校准

1. **修复普通难度第三幕库拉斯特刷怪自动跳回第一幕营地（`combatTickEngine.ts` / `chronicleKernel.ts` / `statsAndPierce.ts`）**
   * **修复腰带药水补给被装备 `NoDrop` 误截断**：将怪物死亡药水补给移至装备 `84%~87.5%` 空掉率早退判定之前独立结算，修复实际掉药率被误砍 `5/6`（每波仅回 `0.46` 瓶）导致连续刷图 `1~2` 分钟即断药的问题，并平滑下调普通难度第三幕必中法术怪（议会祭司/血祭大巫医）与绕排吹箭鬼娃的命中、绕排及咒毒触发率。
   * **同幕安全锚点重整（彻底告别跨幕踢回 `d0_camp`）**：软核模式默认关闭自动捏回城 Gambit（读档自动迁移修正旧软核存档）；新增 `resolveSameActSafeRetreatNodeId` 与 `depositBagToSharedStash`，使古路点入库、紧急回城与软核力竭重整全部留在**当前幕安全节点**（仅魔神战受挫退回同幕古路点整备），不再跨幕跳回第一幕罗格营地。

2. **软核行囊零丢包保证与符文之语六重防误触保护（`chronicleKernel.ts` / `itemFactory.ts` / `eventRouter.ts` / `ruinsUxController.ts` / `hudAndViewsController.ts` / `ceremonyAndStageUiController.ts` / `SystemModalsAndBanners.tsx`）**
   * **软核零丢包铁律**：软核模式下无论力竭重整还是捏回城卷轴，**100% 原地保留随身行囊内全部装备**（不再清空 `Game.bag` 或随机损毁保险匣装备，力竭仅微扣 `8%` 金币与少量当前级经验进度，绝不降级）；专家模式下保险匣优先级评分同步置顶 `🔒已上锁` 与 `符文之语`。
   * **符文之语成装自动上锁**：`socketRuneIntoItem` 唤醒任意符文之语时自动赋予 `locked = true`（`🔒圣物锁`）。
   * **行囊/仓库操作隔离与二次确认防呆**：全局快捷键 `E` / `T` 严格限制仅在「征战」主界面生效；「全部转入永久箱」改为纯入库不改地图节点，且行囊为空而永久箱有藏品时显示永久箱件数（含符文之语数量）与一键跳转查看按钮；随身包页签自动隐藏「🗑 一键清空仓库」，且清空仓库弹窗默认强制保护未上锁的符文之语、暗金、套装、手工橙装与已镶嵌装备；单件拆解或钢铁石魔献祭未上锁珍品新增 `4.5 秒` 二次点击防误触确认。

3. **弓箭与开荒各部位底材掉率深度均衡（`bases.json` / `combatTickEngine.ts`）**
   * **消除普通首幕猎人之弓独占武器池**：将开荒近战、法系与防具底材起始 `qlvl` 平滑下调（`水晶剑 3`、`腕刃 4`、`鸢盾 4`、`贾里德之石 5`、`扣带 5`、`连枷 6`、`轻型铁手套 6`），解决此前 `猎人之弓 (qlvl 4)` 在第一幕前中期独占 `100%` 武器掉落的问题。
   * **武器子类型密度归一化与弓弩需求加权**：针对全 25 把主手中弓弩占 8 把外加独立箭袋桶的结构，引入子类型条目密度归一化（`1 / count^0.45`）与流派需求权重（朔风游侠 `1.25×`、携带第一幕罗格随从 `0.65×`、其余非弓系职业压至 `0.36×`、非游侠箭袋压至 `0.22×`），实测非弓系角色「弓+箭袋」总掉率占比由前期 `25%` / 中后期 `9.6%` 降至 **`3.1%~5.6%`**，朔风游侠保持 **`11%~12.6%`**。

## v77 — 全 82 种装备基底与护符/符文/宝珠独立美术图标体系、全八职业双路线施法决策重构及符文之语真实随机变量修复

1. **96 套 HD-2D & 8-Bit 独立物品基础图片模型（`public/assets/sprites/*_icons` / `spriteAtlasMeta.json` / `stageBridge.ts`）**
   * 新增 64 组（共 96 组 × 双画风 = 192 张 `.webp`）高精暗黑哥特冷铁与像素艺术图标，实现 `bases.json` 全部 **82 种装备底材 100% 一对一独立专属造型**（零底材撞图），并进一步细分 6 类护身符（小符/大符/超大板/破免裂隙板/火炬/灵魂石）、3 阶符文（低/中/高号）与 3 类宝珠（亮金珠/彩虹刻面/基石星核），同步接入装备栏、行囊、大箱子、符文抽屉、宝珠匣、圣杯图鉴卡片与悬浮详情提示框。

2. **全八职业 × A/B 双路线（16 流派）施法顺序与次数智能重构（`statsAndPierce.ts` / `combatTickEngine.ts`）**
   * **苍穹司祭（A/B）**：彻底修复 B 路线（凛冬陨火）一波怪连读多次静电立场的顽疾——B 路线面对普通怪与常规精英 **0 次静电立场**（直接九天陨石 + 冰封球爆发灌伤），仅对关底魔神/红门首领起手最多施放 1 次；A 路线普通怪 0 次、精英最多起手 1 次、魔神最多 2 次且严格校验高于难度静电削血底线 +14% 与 2.6s 冷却，彻底杜绝低于底线空放。
   * **其余七大专精全面校准**：修复圣骸炼金师骨甲归零（`0<=0`）时无限连读剧毒瘴气的问题；修复夜帷刺客陷阱路线开局连续 3 回合只放哨卫塔零伤害的问题（起手 2 塔后穿插飞镖/电阱输出）；修复朔风游侠与圣堂裁决官、荒野古祭司在普通杂兵波连续读 2 个起手增益不打主攻的问题（游侠箭雨追加落地首波直伤）；优化荆棘苦修者在 ≥3 怪群优先旋风横扫不乱断单体处决，以及司辰秘术师 A 路线恒温泄热冷却衔接。

3. **符文之语真实随机变量与严苛 100% 满变判定修复（`runewords.json` / `statsAndPierce.ts` / `itemFactory.ts`）**
   * 修复此前圣杯收集度达 90% 时 `rwRollFloorRatio = 1.0` 强制所有符语 100% 必出满变、以及 7 件常用符语（隐秘/知识/韵律/背信/信心/群星箭匣/财富）无变量区间导致必出 `[★满变]` 的两大问题：现全部 **44 种符文之语**均拥有真实 `[min, max]` 随机浮动区间（如信心 `Lv.12~15` 狂热 / `+1~2` 技能），圣杯加成下调为温和防极低垫底（`+6% / +12% / +20%`），且仅当**每一条浮动词缀全部掷出最高上限（100%）**时才授予 `[★满变]`，彻底恢复 `15# Hel` 洗孔追求极品变量的乐趣。

## v76 — 战场亡骸骷髅堆按需受光渲染与敌方地面摆动黄光条/半空黄色小方块彻底清理

1. **亡骸骷髅堆（`corpsesOnStage`）按职业机制智能显隐与跨波清理（`monsterEcology.ts` / `stageBridge.ts`）**
   * 刷新新一波怪物时自动归零上一波遗留的 `corpsesOnStage`，不再跨波永久堆积；移除顶层无光照的 5~6 个固定骷髅贴纸，改为**仅在当前角色主/副专精拥有消耗尸体机制**（圣骸炼金师尸爆、夜帷刺客陷阱路线亡者守卫、荆棘苦修者挖尸寻宝）时于受光石板层克制显示最多 2 处低透明残骸，其余流派地面保持 100% 干净。

2. **彻底清除敌方区域地面摆动的黄色光条、压扁圆盘与空中的黄色小方块（`stageBridge.ts`）**
   * 移除持续领域（`sorc_pyre` / `druid_fissure` / `necro_miasma`）在敌方三战道绘制的左右摆动黄色/橙色线条光条与地面椭圆底盘（仅保留柔和地面动态点光源）；移除半空常驻生成的 `#e2c792` 黄色散景粒子、怪物 DoT 悬浮小方块、建筑前景漂浮小方块及光柱底座椭圆圈与螺旋小方块。

## v75 — 全站原创世界观去侵权文案重构、四幕佣兵三连招牌技与突进演出、Gambit 三姿态真实战术分化、瞬发技能修复、舞台去彩圈净画及低级词缀/带孔底材掉率校准

1. **全界面与数据层去侵权原创哥特世界观重构（全库 HTML / TSX / TS / JSON）**
   * 全面清理并替换所有涉及外部 IP 的“暗黑 / 暗黑2 / 暗黑破坏神 / 迪亚波罗 / Diablo Clone / D2R / D2CHRONICLE”界面文案、首领名号、器官精华描述、画风提示与分享码前缀，统一收束为《永暮》原创深渊圣殿设定（同时在底层解析器中无缝兼容旧版 `PD-CHRONICLE-V2- / D2CHRONICLE-V2-` 与 `PD-BUILD- / D2R-IDLE-` 历史存档/构建码导入）。

2. **四幕契约佣兵攻击动作与每 3 击招牌主动技能全面进化（`combatTickEngine.ts` / `stageBridge.ts`）**
   * **四大佣兵三击招牌技循环**：第一幕修女游侠每 3 击释放 **【★内视破甲箭雨 / ★极寒霜爆箭雨】**（3 目标齐射 + 削减敌方物抗与行动条）；第二幕沙漠枪卫每 3 击释放 **【★破阵穿云三连刺】**（1.55× 高倍率穿刺前排并 65% 溅射次目标）；第三幕铁狼秘法师修复极寒姿态匹配并每 3 击轰出 **【★极寒冰封球 / ★炽炎陨星爆 / ★雷暴连锁新星】** 全场轰击；第五幕亚瑞特狂卫每 3 击释放 **【★战吼震慑顺劈】**（双目标重斩并附加 4 秒战吼减攻破甲）。
   * **动态前踏突进与全四幕技能光效**：为近战枪卫/狂卫补齐出招时的真实向前突进刺击与收招回位物理曲线，并在 HD-2D 与 FC 8-Bit 双画风下完整补齐四幕佣兵专属枪芒彗尾、血色顺劈弧与多目标齐射特效。

3. **Gambit 自动战术 AI 三种模式真实战斗机制分化（`statsAndPierce.ts` / `combatTickEngine.ts` / `CharacterMasteryView.tsx`）**
   * 新增持久化 `gambitPreset` 与实时姿态面板（`#gambitActivePostureReadout`）：
     - **⚡ 速刷清场**：伤害输出 **+10%**（承伤 +6%），单怪亦全程倾泻群攻清场技，对普通怪跳过防御护盾起手省帧，45% 蓝线提前喝蓝，迎战精英自动触发破阵突袭。
     - **⚖ 均衡推进**：标准攻防倍率，维持增益/减益起手，≥2 怪群攻清场、单怪自动切高倍率单点攻坚。
     - **🛡 稳健保命**：角色承伤 **-14%**（输出 -6%），护盾/战吼/减伤提前 2.4 秒无缝续杯，自动开启高危词缀 5 秒奥术护体，68% 高血线提前饮药并在残血自动滑步护盾。

4. **修复主战场瞬发技能按钮点击无响应（`hudAndViewsController.ts` / `eventRouter.ts` / `combatTickEngine.ts`）**
   * 根除 `#tacticalActiveSkillStrip` 在 25fps 下每 40ms 重写 `innerHTML` 销毁按钮节点导致鼠标 `mousedown → mouseup` 无法合成 `click` 事件的顽疾，改为节点驻留原位属性更新 + `pointerdown` 零延迟监听，并支持在任意蓄力前摇或后摇阶段立即抢断瞬发。

5. **取消战斗画面人物脚下与技能落点的彩色定位圆圈（`stageBridge.ts`）**
   * 移除主角、佣兵、怪物及技能区域的几何彩色椭圆圈与法阵线框，仅保留自然深色接触阴影、湿石微倒影、动态点光源与真实粒子/精灵特效，画面更加干净写实。

6. **普通难度免除满抗突破提醒 & 低级物品超纲词缀彻底校准（`codexAndBuildController.ts` / `itemFactory.ts` / `bases.json` / `affixes.json`）**
   * 普通难度（0% 抗性惩罚）不再弹出“四系元素抗性全满达标”突破提醒。
   * 修复 `isItemIndestructible` 将所有 `canEth: false` 低级部位（猎弓、头环、狼头、箭袋、戒指、项链）误判为“永不磨损”的漏洞（现仅精华级幻化之刃天生不灭）；将通用戒指与项链基底 `qlvl` 从 `80/85` 修正为 `1`（修复 5 级首饰刷出 `alvl 61~71` 地狱词缀问题），收束怪物底材掉落 `maxQlvlHere` 随 `mLvl` 平滑递进，并下调初期 `alvl 1` 词缀数值区间与离线/腐化词缀等级门槛。

7. **显著下调带孔物品与白板底材泛滥掉率（`combatTickEngine.ts` / `itemFactory.ts`）**
   * 常规怪物白装带孔概率由 `盾牌 62% / 胸甲 16% / 武器 11%` 下调至 **`8.5% / 6.5% / 5.0%`**（保留秘密奶牛关 `22%` 刷底材定位），亮金与蓝装天然带孔率由 `22% / 14%` 下调至 **`7% / 5%`**；开启【无孔白板】过滤时自动拆解 `0~1` 孔超强与低阶无形白板，仅保留 `≥2` 孔真实符语底材与地狱高阶打孔胚。

## v74 — 顶部菜单栏单排合一紧凑重构 & 流派感知全身实时战力模拟「智能一键换装」引擎

1. **顶部两排菜单栏单排合一紧凑重构（`HeaderHudBar.tsx` / `BattleExpeditionView.tsx` / `gothicTheme.css`）**
   * **全字号档位锁定单排顶栏（`.pd-topbar-shell` / `.pd-topbar-row`）**：彻底消除此前在 `舒适`（17.5px）与 `超大`（19px）护眼字号下，顶栏因 `rem` 膨胀折成两排、把 **暂停、倍速、视图（`HD-2D`）、字体（`Aa`）、圣典、设置、开发台** 挤落到第二排的问题。现将 `📖 圣典` 归入中央六大主导航，右侧控制组通过竖线分隔内嵌于第一排最右侧，单排高度精简至 `46px`。
   * **主战场顶框一体化收束**：将舞台上方的立绘/冷铁色调/光柱状态条无缝嵌入画布顶边框内（`#graphicalStageCanvasBlock`），消除粘性顶栏下方的“双层悬浮工具条”割裂感。

2. **流派感知全身实时战力模拟「智能一键换装」算法（`itemFactory.ts` / `InventoryVaultView.tsx` / `BattleExpeditionView.tsx`）**
   * **废除“仅看 `iLvl > 当前装备`”的死板规则，接入真实 25fps 专精战斗内核**：新增零 DOM 全身战力评估器 `evaluateHeroLoadoutCombatPower()` 与 `autoEquipBestGearFromBag()`，对背包每件候选装备进行原位试穿模拟：
     - **专精与教义精准分流**：法系/召唤/圣锤/哨卫围绕 **有效技能等级、FCR/埋雷真实动作帧断点、元素穿透与专属乘区（召唤统御/奥术超频）** 解算，绝不会用高 `iLvl` 近战高白字废武顶掉低 `iLvl` 的《精神》剑或眼球；武学/游侠/狂战围绕 **主副手合击白字、平伤（悔恨）、ED%、EIAS 攻击帧断点、暴击/压碎(CB)、穿刺箭与双吸** 解算。
     - **抗性缺口加权有效生命 (EHP) 与专家级生存倾斜**：未满 `75%`（尤其噩梦/地狱负抗）时补齐短板抗性的装备享有极高生存权重，满抗后溢出仅计微量审判缓冲；专家级（HC）自动提高生存指数权重（`0.52` vs 软核 `0.42`）。
     - **套装共鸣、唯一机制特性与防呆保护**：实时计入 2/3/满套绿装激活属性及 **无法冰冻、谜团传送、战斗体制** 等首件质变特性（重复堆叠零虚胖）；支持 **双手武器 vs 单手+盾牌** 整体战力公允对比，并**自动保护背包内未镶嵌的空白多孔符语底材**（绝不误拿 4 孔白统盾或 3 孔执政官顶掉身上的暗金/亮金/符语装）。

## v73 — 圣杯图鉴与行囊全局暗黑悬浮详情卡、同类型破免板全局唯一与圣物护符拆解去重、工坊/宝珠细节防坑修复及三难度 2h/5h/10h 经验升级曲线重校准

1. **圣杯图鉴与行囊全物品鼠标悬停暗黑详情浮窗（`hoverTooltipController.ts` / `SystemModalsAndBanners.tsx` / `hudAndViewsController.ts` / `ceremonyAndStageUiController.ts`）**
   * **圣杯图鉴六大分卷悬停全量属性预览（`[Alt+5]` `#grailCollectionGrid`）**：鼠标悬停任意 **传世暗金、魔神特绿 (MI)、绝望深渊 III 巅峰圣物、13 套绿装部件、赫拉迪姆符文之语、33 号古符文**（无论已点亮还是待收集），即刻弹出视口自适应防越界的暗黑2详情卡，完整展示装备图标、底材白字防伤与最大孔数、精确 `[变量 min~max]` 词缀范围、套装单件绿字与全家福共鸣进度、符文之语底材限制与当前抽屉符文齐备度（`✓×N / ✗缺`）、古符文三部位镶嵌效果与合成公式，以及当前账本实际持有件数与最高 `★LP`。
   * **行囊、护身符、宝珠、符文与工坊全覆盖悬停检视（`[I]` & `[G]`）**：在穿戴栏、随身行囊、公共大箱子（详列卡与博物架双视图）、`10×4` 护身符矩阵与备用护符匣、60 槽变量宝珠匣、符文抽屉及工坊宿主/祭品列表悬停任意条目，实时浮现完整词缀、孔位镶嵌徽记、穿戴门槛红绿校验以及与当前在身同部位装备的直观差值对比，并自动屏蔽浏览器原生黄色 `title` 叠层干扰。

2. **同类型破免板全局唯一 & 备用唯一圣物护符解锁拆解与一键去重（`craftingAndCube.ts` / `ceremonyAndStageUiController.ts` / `InventoryVaultView.tsx`）**
   * **同类型破免板严格唯一（`phys` 碎骨 / `magic` 破魔 / `elem` 破空）**：新增 `resolveSunderCharmType` 与 `ownsSunderCharmOfType` 跨矩阵/备用匣/同域存档检测；破免板掉落优先补齐当前主专精所需破免类型，已拥有时自动轮转补齐其余未收集破免类型，三系破免集齐后再次触发破免掉落将直接凝练折算为 `+12 奥术粉尘 + 2 铁匠碎块`（零重复废板入包）。
   * **历史存档重复破免板无损自动清理**：角色读档与切槽时自动运行 `sanitizeAndDedupeSunderCharms`，对旧档已积压的同类型重复破免板自动保留第 1 枚并按每枚 `+12 粉尘 + 2 碎块` 全额退还材料。
   * **解锁拆解与【♻ 去重圣物符】**：解除备用护符匣对 `uniqueGroup`（火炬/毁灭/死神低语/基德/破免板）的拆解死锁——所有备用护符均可切换 `🔒/🔓` 并在解锁后单件拆解（火炬/毁灭/死神返还 `+18 粉尘 + 1 永恒余烬`，破免/基德返还 `+12 粉尘 + 3 碎块`），同时新增 `♻ 去重圣物符` 按钮一键锁定同组最高属性第 1 名并清理多余未锁次级圣物符。

3. **关联交互死角与防误毁细节全面排查优化（`itemFactory.ts` / `craftingAndCube.ts` / `hudAndViewsController.ts` / `ruinsUxController.ts` / `eventRouter.ts`）**
   * **修复「🧹 拆未锁黄珠」误拆暗金彩虹刻面与基石神珠**：在 `salvageUnlockedCustomJewels` 中补齐 `cj.tier === 'unique' || cj.tier === 'keystone'` 保护跳过逻辑，并为每颗变量宝珠新增单颗独立 `拆` 按钮（`salvageSingleCustomJewel`，严格受 `🔒` 锁保护）。
   * **传奇潜能 (LP) 吞噬融合新增 `🔒` 圣物锁防误吞保护**：工坊 LP 祭品列表自动过滤已开启 `🔒` 圣物锁的亮金/手工橙装，且底层 `runLpFusion` 强制拦截已上锁祭品。
   * **单件入库自动整理与文案一致性校准**：修复单件点击 `路点存公共箱` 未触发 `入库自动理` 的遗漏，统一全库 `4格赫拉迪姆保险匣` 文案，并将 HUD 噩梦恐怖地带等级上限显示与内核 `74` 级对齐。

4. **前中后期升级经验节奏重校准与噩梦→地狱等级桥接平滑（`chronicleKernel.ts` / `monsterEcology.ts` / `offlineMonteCarlo.ts` / `affixes.json`）**
   * **连续锚点严格单调经验曲线 + 分段经验流速系数 `calcXpPaceForLevel`**：彻底修复旧版全局 `0.44×` 惩罚导致普通第一幕就需要挂机 2 小时的问题；重校准后 **第一幕 `Lv.1→18` 约 `19` 分钟**、**二三幕 `Lv.18→25` 约 `30` 分钟**、**普通通关 `~2 小时` 达 `Lv.35`**；**噩梦不卡关 `4~5 小时` 通关达 `Lv.55~58`**；**地狱不卡关 `8.7~9.9 小时` 通关达 `Lv.76~78`**，并在 `Lv.80 → 93 → 99` 保留陡峭耐刷的暗黑2天梯长尾追梦。
   * **平滑地狱首幕怪物等级跨度（`mLvl 60 → 85`）**：将地狱第一章起始怪物等级从 `68` 平滑下调至 `60`（第五幕巴尔与 6 大 85 级高危圣殿路点维持 `mLvl 85`、`TZ 96~99` 不变），使 `Lv.55~60` 噩梦毕业角色初入地狱第一幕不再遭受跨级命中率与经验衰减断崖。

## v72 — 本地 TypeScript 基线采纳与加固、五维分类智能整理与同款圣物一键去重、终局抗性/格挡/双曲线极速帧重平衡及三端实时经验进度条

1. **本地修复基线全面审计、采纳与防御性加固（`PerpetualDusk-bak` 全仓）**
   * 完整保留并固化本地 TypeScript 模块化修复（`monsterEcology.ts` 显式导入、`stageBridge.ts` 经 `getUiHooks().triggerT0DropCeremony` 端口解耦、`combatTickEngine.ts` `sunderApplied` 追踪字段与 `damageEnemy` 命名空间、`buildSynergyEngine.ts` `cbProcPct`、严格泛型标注及 `docs/DEPLOYMENT_AND_RELEASE.md` 部署指南）。
   * 修复 `chronicleKernel.ts` 旧档迁移中 `(it.realmKey || it.realm) === scRealm` 字段兼容判定，防止重复补发演示绿装/暗金；为全仓 `document.querySelector<T>(...)` 与 `.closest(...)` 补齐空安全可选链保护，并同步 `package.json` / `README.md` 版本号至 `v72`。

2. **背包与赫拉迪姆永久大箱子分类自动整理增强（`itemFactory.ts` / `chronicleKernel.ts` / `InventoryVaultView.tsx` / `hudAndViewsController.ts` / `ruinsUxController.ts`）**
   * **五维智能排序引擎与持久化顺序**：新增 `#selInventorySortMode`（**部位分类聚合** / **品质与★LP潜能优先** / **当前流派契合度** / **符语底材&孔数优先** / **物品等级iLvl降序**），并将 `_sortOrder` 与整理偏好写入存档域，切号或刷新页面不乱序。
   * **分区标题栏与入库自动整理**：新增 `▤ 分区:开/关`（在列表与博物架中按主手兵刃/副手护具/防具/首饰清晰分组）与 `入库自动理` 开关（回城撤离或一键转入永久箱时自动归类排序）。
   * **部位实时计数、同款优劣比对与【♻ 一键去重次级】**：筛选按钮实时显示当前分卷命中件数，新增 `♻ 重复收藏` 筛选器；自动为重复暗金/绿装标注 `★同款最佳(1/N)` 与 `同款次级`，支持一键自动上锁最佳件并安全拆解未锁、未镶嵌、未融合的次级重复收藏。

3. **终局核心挡位、盾牌格挡与抗性深度重平衡（`animBreakpoints.ts` / `statsAndPierce.ts` / `chronicleKernel.ts` / `affixes.json` / `codexAndBuildController.ts`）**
   * **移除裸装幻影抗性与免费急速/物免**：取消地狱裸奔白送的 `+65%` 抗性锚点与裸装免费 `20% FCR / 5% FHR / 8% 物免`，回归正统三难度抗性曲线（普通裸装 `+35%`、噩梦 `-15%`、地狱 **`-65%`**），大幅激活抗性护符、安雅卷轴、马拉、闪烁宝珠与深渊溢出抗性储备价值。
   * **还原暗黑2等级与敏捷双挂钩盾牌格挡**：实装 `floor((ShieldBase + HolyShield + Bonus) * (Dex - 15) / (2 * cLvl))`（修复套装 `+格挡率` 被覆盖问题），高等级角色需真实投入敏捷或高格挡圣盾方可维持 `75%` 满格挡。
   * **双曲线 `EIAS` 边际递减与神域巅峰追梦帧（`6F / 7F / 8F / 10F`）**：以双曲线 `EIAS = floor(150v/(v+150))` 取代旧线性乘算，并开放 **游侠/武技 `6F`**（需信心狂热+满速宝珠/瓦尔腐化）、**德鲁伊 `225% FCR 7F`**、**圣教军 `185% FCR 8F`**、**电法 `260% FCR 10F`** 巅峰上限，`8/8` 职业 Lv.88 起步装均不再出现“出场即满档满抗”。

4. **三界面实时人物经验条与升级进度面板（`chronicleKernel.ts` / `HeaderHudBar.tsx` / `BattleExpeditionView.tsx` / `CharacterMasteryView.tsx`）**
   * 新增零 DOM 快照 `getHeroXpProgressSnapshot`，在 **顶栏先驱铭牌（`#hudHeroLevelBadge` + 迷你金辉经验条）**、**主战场底栏（`#battleHeroXpStrip`）与帧详情卡（`#heroBattleCard`）**、**`[C]` 角色页专属经验里程碑卡（`#charSheetXpProgressCard`）** 实时显示当前经验/升级经验、百分比、还差多少经验升级、预估还需波次、低级图 `0%` 经验衰减告警以及下一等级境界（`Lv.30/60/90/93/99`）。

## v71 — 96×120 原生高精 8-Bit 英雄神龛与【战姿演武】升级、黄蓝装与高级底材掉率降噪、48 格扩容次元行囊（4格保险匣+满护符保底34格）及噩梦→地狱流程/UI断层修复

1. **深度升级角色 8-Bit 全身像与动态纸娃娃视觉表现（`stageBridge.ts` / `CharacterMasteryView.tsx` / `InventoryVaultView.tsx` / `codexAndBuildController.ts`）**

   * **升级 `96×120` 原生高精整数像素神龛**：角色页（`192×240` `2×` 点对点无损整数放大）与行囊页（`160×200`）全面升级至 `96×120` 精细像素画布，嵌入当前所在章节真实 `fc8_stages` 8-Bit 圣殿远景、双柱壁挂跳动火炬、契约随从及死灵钢铁石魔后景护卫剪影。
   * **逐像素轮廓战甲流光着色 + 真实 `fc8_icons` 兵刃圣徽框**：废除旧版悬空粗糙方块叠加，改用离屏像素缓冲 `source-in` 沿角色真实像素边缘生成 **`1px` 战甲色盘流光描边与套装釉彩**（并映射全身 `★LP` 紫金辉光与腐化绯红星火）；左右下角悬浮双层像素纹章框，直接渲染当前穿戴主副手的真实 `fc8_icons` 8-Bit 像素装备图标（双手武器自动点亮副手 `2H` 金色独占锁印）。
   * **3D 前后立体环绕轨道与 12 帧【🗡 战姿演武】交互预览**：RATA 荆棘圣盾与刺客三球武学升级为前后双通道立体椭圆环绕；点击【🗡 战姿演武】按钮或直接点击任一 8-Bit 全身像画布，即可触发 12 帧前踏突进残影与本命 `fc8_vfx` 8-Bit 技能特效爆发预览。

2. **大幅调低黄蓝装与高级底材掉率，根除频繁清包痛点（`combatTickEngine.ts` / `itemFactory.ts` / `offlineMonteCarlo.ts`）**

   * **补齐中后期全等级 NoDrop 空掉率护栏**：修复 `mLvl ≥ 52` 后普通小怪空掉率下限归零导致的每波爆装刷屏，为普通侍从设立 `84% → 86% → 87.5%` 全等级平滑空掉率下限，精英头目设立 `46%` 空掉率下限。
   * **全面压缩黄装、蓝装与高阶底材出率**：亮金与魔法基础出率整体下调 `~35%~45%`；收紧 `createProceduralMagicItem` 非君主盾/项链的 `isMagicKeeper` 免拆穿透率；将 `TC72~TC87` 顶级底材权重下调逾 `55%`，非盾牌有孔/无形/超强/空白菁英底材入包率下调 `50%~80%`，地狱过渡黄装过滤器同步升级为自动拆解非技能 `<5` 词缀黄装——实测开启秒拆后地狱 `2,000` 只小怪（约 `50` 分钟战斗）仅入包 `~35~55` 件精选战利品，单次满包挂机时长拉长至 **25 分钟以上**。

3. **随身背包扩容至 48 格（4 格保底保险匣 + 44 格脏包）并与护身符矩阵解耦防挤压（`craftingAndCube.ts` / `chronicleKernel.ts` / `BattleExpeditionView.tsx` / `InventoryVaultView.tsx`）**

   * **容量翻近 3 倍且满护符永不饿死背包**：随身战利品总容量由 `18` 格扩容至 **`48` 格**（最大 `52` 格），其中赫拉迪姆保底保险匣由 `2` 格翻倍至 **`4` 格**；重构护身符空间折算公式，即使 `10×4` 护身符矩阵 **100% 塞满 `40/40` 格**，角色仍独立保底拥有 **`34` 格**战利品容量（彻底解决后期满护符只剩 2~4 格背包的痛点！）。

4. **全流程与 UI 断层 Bug 审计与修复（`affixes.json` / `chronicleKernel.ts` / `ceremonyAndStageUiController.ts` / `ruinsUxController.ts` / `hudAndViewsController.ts`）**

   * **修复「噩梦 D15 (`mLvl 66`) → 地狱 D1 (`原 mLvl 85`)」19 级跨度导致的 `5%` 经验死锁断层**：将地狱 `D1→D15` 怪物等级平滑重构为 **`Lv.68 → Lv.86`**（噩梦 TZ 上限同步升至 `Lv.74`，并保留 `古代通道·85墓穴`、`火焰之河`、`混沌避难所`、`尼拉塞克`、`世界之石要塞/大殿` 为地狱 `alvl ≥ 85` TC87 圣地），不仅令 `Lv.64~68` 晋升地狱首幕即享 `100%` 满经验效率，也让地狱前中期亮金宝珠（`mLvl 68~77`）→ 后期暗金刻面（`mLvl ≥ 78`）→ 85+ 基石神珠与世界事件共鸣按五幕顺序自然解锁。
   * **修复古路点直传模式未杀巴尔前虚假显示 `⚡TZ` 等级与 `+45%` 经验徽记的 UI/引擎断层**：统一 `buildVirtualWaypointNode`、`#waypointDirectPanel` 与 `#expeditionAutoGuideStrip` 的 `isTerrorZoneUnlockedForSlot` 门禁及地狱 85 圣地等级计算，实现 UI 显示等级与实战刷怪等级 100% 一致。
   * **修复 SSR 首屏 `#chkFilterMagic` 勾选状态与内存 `salvageMagic: false` 不一致及全局背包上限标签跨页不同步问题**。

## v70 — 角色+行囊双端同步 8-Bit 全身纸娃娃与核心神装像素异象（方案 B）、PC Web 护眼三档字号优化、8～10 倍升级减速与三难度过渡装价值重标定

1. **实装布局方案 B：角色属性神龛 + `[I]` 行囊穿戴栏双处同步 8-Bit 动态全身纸娃娃（`stageBridge.ts` / `CharacterMasteryView.tsx` / `InventoryVaultView.tsx` / `codexAndBuildController.ts` / `hudAndViewsController.ts` / `eventRouter.ts`）**

   * **三层 8-Bit 整数像素纸娃娃渲染引擎**：在 `[C]` 角色页左侧神龛（`192×240`）与 `[I]` 行囊装备穿戴栏左侧（`160×200`）同步驱动 `64×80` 逻辑网格、`6.25 fps` 四帧待机呼吸 8-Bit 立绘，支持八大修会及狼人/巨熊/标枪女武神/双手狂战/热诚圣剑形态实时切换。
   * **12 类主副手真实握持剪影与套装色盘映射**：实时识别双持暗影爪、双持净罪手弩、神弓+背负箭袋、连发重弩+箭袋、双手太古战戟、双手巨剑/长杖、左右双持刀剑、死灵骨杖+魂匣盾、元素法球+符文盾、雷霆标枪+盾、单手兵刃+撒卡兰姆圣盾及赤手状态，并映射塔·拉夏紫金、不朽黑金、泰瑞尔圣蓝、塔格奥赤骨等胸甲头冠色盘。
   * **8 大核心构建神装专属像素异象与聚光预览**：穿戴核心装备自动分层点亮 **★泰瑞尔圣光羽翼**、**💀死神夺魂冥翼**、**👑2+3华戒双满套皇冠圣环**、**⚡格利风雷冕·信念破免方环**、**❄/☣/🔥/⚡/✦专武元素刀锋流光**、**🔮谜团相位折跃残像**、**🛡RATA荆棘浮游盾 / ☯三球武学星环** 与 **🔥毁灭·火炬双圣火坛**；鼠标悬停或点击任意异象芯片即可在画布上单独聚光高亮该特效，支持一键开关动效。

2. **PC Web 端护眼排版与顶栏 `Aa` 三档动态字号体系（`gothicTheme.css` / `HeaderHudBar.tsx` / `ceremonyAndStageUiController.ts`）**

   * **无衬线高清晰正文栈与高对比色阶**：将正文与装备密集词缀由易发虚的细宋体切换为 `Inter / Noto Sans SC / PingFang SC / Microsoft YaHei UI` 无衬线黑体栈（古典衬线仅保留于 `.gothic-title` 标题），并将暗色次级说明文字对比度抬升至 WCAG AA+ 暖羊皮纸色阶。
   * **顶栏一键三档字号切换（记忆持久化）**：新增 `#btnCycleFontScale`（**`Aa 舒适` [PC 默认 112.5%，词缀 `14.5px`、微字下限 `≥13px`、宽屏容器 `1440px`] → `Aa 超大` [2K/4K 高分屏推荐 122%，词缀 `15.75px`、容器 `1580px`] → `Aa 紧凑` [原版高密度]**）。

3. **8～10 倍升级减速与三难度章节纵深/幕首领强度重标定（`affixes.json` / `monsterEcology.ts` / `chronicleKernel.ts` / `offlineMonteCarlo.ts`）**

   * **拉长升级周期，拒绝秒跳级**：引入全局在线/离线统一经验步速因子 `XP_PACE_GLOBAL_MULT = 0.44` 并分段陡峭化 `Lv.1~99` 升级所需经验（`Lv.15 / 40 / 70 / 85 / 93` 门槛提升 `3.5× ~ 5.3×`），整体升级节奏放缓约 **8～10 倍**。
   * **抬升三难度攻防与章节纵深门槛**：普通难度血量/伤害倍率提升至 `0.092 / 0.35`（`Act 2+` 锁定章节强度底线防白板裸奔速通），噩梦难度提升至 `0.38 / 0.76` 且全抗惩罚提高至 **`-50%`**，地狱基准提升至 `1.35 / 1.22`，新增章节伤害纵深梯度 `depthDmgScale (0.80× → 1.34×)` 与五幕守关魔神装备检验乘区（`1.22×` 血量 / `1.14×` 伤害），全面激活低中号符文之语、过渡亮金与手工橙装的实战生命力。

## v69 — 地表暗黑零挂机乱入与毁灭小符防泛滥、600 小时（≥2 个月长线）圣杯与核心装备 1% 稀有度金字塔、高对比四区角色属性面板与关键档位突破圣环反馈

1. **彻底根除挂机自动刷出地表超级暗黑与毁灭小护身符泛滥（`monsterEcology.ts` / `chronicleKernel.ts` / `ceremonyAndStageUiController.ts` / `eventRouter.ts`）**

   * **零挂机自动乱入**：初始世界事件进度清零（`0%`），仅在地狱 `mLvl ≥ 85` 精英/首领击杀时按 `+0.006%` / `+0.045%` 极低速积累（约 `16` 小时地狱刷怪蓄满一轮，已击败或持有毁灭小符时再乘 `0.25×`）；**共鸣达 `100%` 时严禁在挂机途中自动刷出地表暗黑**，实测连续 `18,000` 次地狱精英击杀 `0` 乱入、`0` 被动毁灭掉落。
   * **主动献祭仪式与复刷掉率收敛**：满 `100%` 共鸣后需在【工坊 → 终局红门】主动献祭 `5` 枚世界石碎片（未满时需 `16` 世界石 + `3` 永恒余烬，或向商人售出 1 枚稀有 `T1` 暗金【乔丹之石】）开启挑战；首次讨伐或献祭乔丹之石 `100%` 必掉毁灭小符，常规碎片/共鸣复刷校准为 `28%` 稀有掉率。

2. **地狱圣杯与核心构建装备掉率下调至 `1%`：600 小时（60+ 天 × 10h/天）长线稀有度金字塔（`data/index.ts` / `combatTickEngine.ts` / `offlineMonteCarlo.ts` / `craftingAndCube.ts` / `runes.json`）**

   * **在线与离线统一 `1%` 地狱基准 + 四阶稀有度闸门**：将地狱暗金与绿装基础出率缩放至 `v68` 的 **`1.0%`（`0.010×`）**，并对全部常规暗金与套装实装四阶权重与存活闸门：`T3 常规过渡 (1.00w / 1.00g)` → `T2 高阶菁英 (0.45w / 0.72g)` → **`◆T1 流派核心引擎`（皇家华戒/乔丹/军帽/马拉/蜘蛛网/饰金盾/泰坦/跨系转伤与原初双弩RATA核心暗金，`0.14w / 0.30g`，核心套装漆甲/神圣甲/权杖/契约主武 `0.18w / 0.32g`）** → **`★T0 太古圣杯神物`（泰瑞尔的力量/格利风/死亡深度/死亡之网/风之力/年纪之冠/青色忿怒/末日重弩，`0.065w / 0.15g`）**，按加权赠券收集者模型实测全圣杯大圆满期望时长达 **`680 ~ 850` 小时（每日挂机 10 小时需 `68 ~ 85` 天）**。
   * **全面封堵基德赌博与转换后门**：基德黑市赌博暗金/套装率下调 `100` 倍至正统暗黑 2 级 **`0.045%` / `0.095%`** 且受 `T1/T0` 闸门约束；同套绿装重铸接入 `T1` 核心件稀有权重；五幕魔神特绿 MI 同步校准至噩梦 `0.12%` / 地狱 `0.22%~0.41%`，`24#~33#` 终局大符文权重同步陡峭化，圣杯大殿卡片实时标注 `★T0太古圣杯神物` / `◆T1流派核心引擎` 阶位标签。

3. **高对比四区角色个人属性面板与【关键档位突破】金翠圣环反馈（`CharacterMasteryView.tsx` / `codexAndBuildController.ts` / `statsAndPierce.ts` / `stageBridge.ts`）**

   * **四区高可读性战术面板重塑**：顶部新增战力评级勋章与 **【⚡ 最新档位突破】** 战报横幅；四维属性卡升级大字高亮、基底/加点/装备拆解与 **`156力` / `136敏` / `260体` / `120精` 可视化基石进度条**；右侧衍生面板重构为「核心生存与暴击CB四宫格 + 四系净抗性与深渊溢出储备进度条 + **FCR/IAS 主攻帧档、FHR 硬直帧档、MF 寻宝黄金档距离下一档精确差值推进条** + 跨系构建与双专精共鸣卡」。
   * **十维关键档位突破实时特效反馈**：实时追踪主攻动作帧晋升、FHR 硬直帧晋升、四抗满上限、50% 满物免、满格挡/招架、三大属性基石觉醒、MF 黄金阶突破与副专精 6/18 点觉醒；每当换装、镶嵌、摆护身符或加点跨越任意档位，舞台主角脚下立即绽放 **金翠双圣环与冲天晋升光柱 + 16 颗星火粒子**，奏响锻造觉醒和弦并在面板对应卡片点亮动态 **`★刚突破!`** 徽章。

## v68 — 地狱绝望深渊 III 巅峰死神马萨伊尔与四件限定圣物、流派技能特效与零后摇瞬发操作手感、地狱高阶掉落防泛滥校准及 Canvas2D 负半径报错根治

1. **地狱【绝望深渊 III (WT3)】专属巅峰首领【堕天死神·马萨伊尔 (Lv.115)】与四件限定圣物（`monsterEcology.ts` / `uniques.json` / `BattleExpeditionView.tsx` / `ceremonyAndStageUiController.ts` / `hudAndViewsController.ts`）**

   * **绝望 III 专属信物与双入口圣殿**：在 `WT3` 誓约下讨伐 D15 巴尔 `100%` 必掉 **【绝望死神印记】**（WT3 其他幕首领 `42%`、四词缀双精英 `3.2%` 掉落；无印记时可代付 `3` 世界石 + `1` 永恒余烬）。玩家可直接点击征战石碑顶栏 **【💀 巅峰死神】** 或【工坊 → 第 7 页：终局红门】开启混沌要塞王座，迎战 Lv.115 马萨伊尔与左右双翼夺魂冥卫（常驻 `-145%` 夺魂剥离与 `3.2%/s` 灵魂虹吸，50% 血量触发 **死神二阶段·终焉夺魂黑雾** 凝聚 `16%` 灵魂障壁并提速至 `10F` 极速镰斩）。
   * **100% 必掉双限定巅峰圣物（严格隔离常规掉落与赌博，入驻【🏆 圣杯 → 💀 绝望III圣物】专卷）**：每次击败必掉唯一 `1×1` 巅峰圣物护身符 **【马萨伊尔的夺魂圣匣】**（`+1~2 全技能 / +14~20% 全抗 / +20~35% ED / +32~50 生命 / +18~30% MF`，支持 `10×4` 原位以旧换新），并从 3 件保底 **`★2~3 LP`** 的限定巅峰暗金中优先掉落未收集项——**【马萨伊尔的夺魂冥镰】**（幻化之刃）、**【塔格奥的星骸创世冕】**（2 孔权冠）、**【奈非天原罪破界戒】**（黑曜圣印）。

2. **特定职业流派技能特效升级与「零后摇瞬发 + 战术突袭/滑步」操作手感调优（`stageBridge.ts` / `combatTickEngine.ts` / `statsAndPierce.ts`）**

   * **主动战术瞬发操控条（`#tacticalActiveSkillStrip`）**：主舞台底栏新增 4 枚实时路线技能瞬发键（支持点击或 `5/6/7/8`、`F1~F4` 热键），处于攻击出手后收招阶段时**立即取消剩余后摇**并在下一 Tick 零延迟插队施放；新增 **【`[F]` ⚡破阵突袭 / 💨幻影滑步】**（`5s` 冷却，挣脱冰缓并将首领置顶集火，近战获 `2.2s` `+25%` 致命暴击突袭，远程与法系获 `+35%` 闪避与 `+14%` 护盾滑步及舞台残影），配合重击微震屏（`≤3.4px`）与怪物受击闪白后仰反馈。
   * **六大代表流派专属 HDR 特效升级**：① 苦修者旋风斩动态自适应 `100%` 冰冷/剧毒/烈焰转伤涡流色与双反向旋转刀轮；② 双手原初雷戟（`proc_primal_strike_pct`）劈落天降原初雷柱与跨敌连锁电弧；③ 游侠区分「双持手弩红金+雷青双发连射 & WPS 爆裂弹环」与「长弓+箭袋弓弦音爆穿云箭幕」；④ 圣教 RATA 荆棘盾击绽放撒卡兰姆十字盾印与 6 向荆棘金刺；⑤ 刺客武学流实时渲染环身冰火雷三色聚气球与满球十字双龙爪爆；⑥ 古祭司雷狼头撕咬迸发苍雷爪链，司辰秘术师破界射线随 `1~5` 层聚焦动态增粗并叠加双折射棱镜环。

3. **深度压降地狱高阶物品泛滥掉率，回归正统暗黑 2 稀有度金字塔（`combatTickEngine.ts` / `monsterEcology.ts` / `runes.json` / `offlineMonteCarlo.ts`）**

   * **毁灭小护身符（地表超级暗黑）**：修复旧版每杀 12 只金怪（约 22 秒）即满 100% 刷屏乱入地表暗黑的问题——改为仅 `mLvl ≥ 80` 按精英 `+0.45%` / 首领 `+2.2%` 慢速累积（已持有毁灭小符时再乘 `0.35×` 并改为满 100% 静默待命、可在工坊免碎片随时召唤）。
   * **破免超大板**：首块破免板校准为地狱精英 `1.6%` / 首领 `5.5%`（恐怖地带 `×2.0`）；**已持有破免板后重复掉率削减逾 96%**（常规精英 `0.06%` / TZ 精英 `0.22%` / 首领 `0.55%`），彻底告别破免板刷屏。
   * **暗金/基石宝珠、高级符文与 TC87 暗金**：宝珠总触发率下调至地狱后期精英 `0.55%~0.95%`、首领 `1.6%~2.6%`，且品质占比收紧为 **`84%` 亮金珠 / `12.5%` 变量刻面暗金珠 / `3.5%` ★基石神珠**（暗金与基石珠出率下调约 `80%`）；重标定 `19#~33#` 高符权重使 `22#+` 占比降至 `0.202%`（`26#+` 终局大符文仅 `0.030%`，T0 仪式门槛升至 `26# 伐克斯`）；引入 `qlvl` TC 财宝阶梯底材权重（TC84/TC87 底材权重 `0.14~0.22`）并收束暗金/绿装基础率与红门钥匙散刷率（精英 `1.8%`，钥匙守卫路点享 `×2.8` 定点加成）。

4. **根治 `TICK #552` 负半径 `CanvasRenderingContext2D.arc` 运行时异常（`stageBridge.ts`）**

   * **精确定位并修复 `-8.28571` 根因**：地表超级暗黑与红门开启时将 `StageBridge.breakFlashFrames` 设为 `24` / `26`，而旧版 `drawHd2dDiorama` 硬编码除以 `14`，导致首帧 `rB = 16 + (1 - 24/14) × 34 = -58/7 = -8.28571` 触发 `IndexSizeError`。现已改为动态追踪峰值帧数 `_breakFlashPeak` 归一化 `progB ∈ [0, 1]` 且钳制 `rB ≥ 2`，同时对全部 HDR 法阵/斩击/粒子半径做正值下限约束，并在启动时挂载 `installSafeCanvasGeometryGuard()` 对 `arc / ellipse / createRadialGradient` 执行幂等正定半径保护。

## v67 — 地狱后期全变量宝珠与 60 槽智能秘匣、11×7 护身符词缀矩阵、独立顶栏【🏆 圣杯】大殿、魔神特绿 MI 与全域掉率深度校准及双手/弓袋正交握持铁律

1. **地狱后期宝珠渐进掉落曲线、全阶浮动变量掷骰与 60 槽「零占包」智能宝珠秘匣（`data/index.ts` / `combatTickEngine.ts` / `offlineMonteCarlo.ts` / `InventoryStashView.tsx`）**

   * **宝珠后置至地狱中后期掉落**：普通与噩梦难度（`mLvl < 68`）严格 `0%` 掉落；地狱前期（`mLvl 68~77`）仅极低概率掉落亮金宝珠（精英 `0.55%` / 首领 `1.5%`）；地狱后期（`mLvl ≥ 78`）逐步开放暗金与彩虹刻面（精英 `1.5%→2.6%`、首领 `3.6%→5.5%`、地狱牛王 `16%`，恐怖地带 `×1.45`），`mLvl ≥ 84` 方可掉落 ★基石神珠。
   * **全宝珠浮动变量掷骰（`rollVariableHoradricJewel`）**：告别全员满变量，彩虹刻面双轴独立掷骰 `3~5 / 3~5`（电刻面 `3~6`），红白珠掷骰 `26~40% ED / 10~15% IAS`，其余暗金与 ★基石宝珠数值词缀按模板上限的 `62%~100%` 独立掷骰（100% 转伤等布尔核心机制保持恒定），实时计算品质百分比 `rollQualityPct` 并标记 `★满变`。
   * **60 槽分类智能宝珠秘匣**：统一收纳全部变量暗金/基石珠（`vjwl_*`）与亮金珠（`rjwl_*`），占用 `0` 随身背包格；抽到 `★满变` 或 `★基石` 自动加锁，支持 `全部 / ★基石·刻面 / 亮金珠 / ★满变` 分类筛选、单颗加锁解锁与 **【♻ 拆解未锁非满变】**（按阶位返还 `+8 / +12 / +18` 奥术粉尘），满 60 槽时自动淘汰未上锁的最低品质残次珠。

2. **11×7 全变量护身符灌注词缀池与技能生命大板稀有度校准（`craftingAndCube.ts` / `hudAndViewsController.ts`）**

   * **重构 `generateProceduralCharm` 全变量生成引擎**：粉尘灌注按 `45%` 小符（`1×1`）/ `25%` 大符（`1×2`）/ `30%` 超大符（`1×3`）及单前缀/单后缀/双词缀拓扑掷骰，实装 **11 类前缀**（电/火/冰/毒四单抗、闪烁全抗、巨蛇法力、尖锐平伤ED、坚固防御、元素电弧、狂猛ED、以及严格限定 `1×3` 且 `ilvl ≥ 42` 的 `+1 专精技能`）× **7 类后缀**（分段生命、`ilvl ≥ 88` 解锁 `41~45` 巨神生命、FHR 打击恢复、FRW 高跑、MF 寻宝、力量、敏捷、GF 金币获取）并完整接入英雄属性与金币结算面板。
   * **大幅压降技能生命大板泛滥率**：随机灌注出 `+1 专精技能大板` 概率由旧版 `25%` 下调至 **`~3.0%`**（技能+生命双词缀极品大板约 **`~0.36%`**）；工坊赫拉迪姆方块定向投入 `1×3` 超大板重洗出技能板概率由 `62%` 校准至 **`~15.0%`**，赋予终局刷尘洗大板真正的追猎惊喜感，同时在备选池新增 `🔒` 锁定与 **【🧹 拆普通符(+3尘)】**。

3. **圣杯图鉴升格为顶栏与底栏一级独立菜单【🏆 圣杯】（`HolyGrailSanctuaryView.tsx` / `HeaderHudBar.tsx` / `MobileTacticalDock.tsx` / `AppShell.tsx`）**

   * 顶栏主导航（快捷键 `Alt+5`）与移动端底部战术栏新增独立一级菜单 **【🏆 圣杯】**（实时动态显示全账号圣杯点亮百分比徽章，工坊祭坛保留一键跳转入口）。
   * 打造全屏独立 **【赫拉迪姆不朽圣杯大殿】**：统合全游戏 **194 件可收集圣物**（`59` 常规暗金 + `5` 五幕魔神特绿 MI + `53` 套装部件 + `44` 符文之语 + `33` 古符文），提供全局总进度条、4 阶账号永久圣杯赐福（`35% / 65% / 90% / 100%`）、五卷分项完成度仪表盘、6 大分类标签、`全部 / ★已点亮 / 🔒未收集` 状态切换、关键词即时搜索及未点亮圣物的精确首领/`mLvl`/符语配方追猎提示。

4. **修复噩梦安达利尔连爆 3 把特绿 MI 异常及全域掉落表地毯式审计校准（`combatTickEngine.ts` / `chronicleKernel.ts` / `monsterEcology.ts`）**

   * **根治首领关多波次连刷与特绿 MI 爆率过高双重问题**：① 将战役首领节点通关波次由 `3` 波修正为 **`1` 波即通关**（`curr.type === 'boss' ? 1 : ...`），并在已通关首领房等待玩家选择分支时停止原地无限重生守关魔神；② 将五幕魔神特绿 MI 掉率由 `20%/30%/40%` 校准为 **普通 `0%`（`mLvl < 42` 不掉）、噩梦 `4.8%`、地狱标准 `11.0%`（`WT1~WT3` 苦痛誓约下 `13.8%~20.4%`）**，且已持有同款特绿时触发 **`0.35×`** 重复掉落抑制。
   * **顺藤摸瓜修复另外 3 处掉率异常**：① **苦修者【寻找物品（挖尸）】高号符文越级漏洞**：修复原代码硬编码在普通难度小怪身上高概率挖出 `23#马尔 / 24#伊司特 / 30#贝` 的严重异常，改为严格受当前难度符文上限（普通 `≤12#` / 噩梦 `≤21#` / 地狱 `≤33#`）与 `rollWeightedRuneFromPool` 权重约束，触发率收束为精英/首领 `10%`、普通怪 `2.2%`；② **复刷路点首领必掉余烬与舆图点异常**：保留章节首通 `100%` 必掉奖励，将重复刷首领校准为按三难度 `6%/16%/35%` 掉永恒余烬、`0%/5%/15%` 掉舆图天赋点；③ **地狱红门钥匙泛滥校准**：由首领 `65%` / 精英 `26%` 收束至首领 `22%` / 精英 `6.5%`（三大钥匙守卫路点享 `×1.65` 定点加成）。

5. **严格实装双手武器独占双槽与朔风游侠「弓/重弩 ⇄ 箭袋」双向专属配对规则（`data/index.ts` / `chronicleKernel.ts` / `eventRouter.ts` / `hudAndViewsController.ts`）**

   * **游侠主手弓/重弩禁配盾牌，仅限挂载箭袋**：实装 `checkWeaponOffhandPairCompat` 双向校验，主手装备猎弓、剃刀之弓、九头蛇弓、大院长之弓或连发重弩时，副手槽严格限制 **只能装备箭袋**（粗皮/锋刃/裂隙箭袋，彻底禁止弓配盾牌、魂匣或副手武器；Lv.1 拓荒游侠出生默认配齐猎弓+粗皮猎人箭袋）；反之，箭袋也无法在主手持标枪或刀剑时违规挂载。
   * **双手武器严格禁止携带任何副手**：太古雷霆战戟（双手长戟）、太古铁木兽神杖（双手德鲁伊长杖）、娜吉的解谜杖与卓格南的传送聚气长杖（双手飞图长杖），以及 **非荆棘苦修者（野蛮人）职业装备【巨神之刃】** 时，全部严格判定为双手占用武器（`isItemTwoHandedNoOffhand`），装备时自动将冲突副手安全卸回大箱子/背包，副手槽显示 **【双手武器占用副手】** 锁定提示，手动换装、一键换装与读档自愈全链路一致生效（野蛮人仍完整保留暗黑 2 正统单手/双持巨神之刃特权）。

## v66 — 全 8 职业「2+3+皇家华戒」双满套毕业混搭与萌新 Build 总纲、前中后期数值精算校准、地狱深渊苦痛誓约 (WT0~WT3) 及暗黑 2 正统等级差 0 经验压制

1. **全 8 职业 10 流派「2件双职契约套 + (N-1)件职业主套 + 皇家华戒」零冲突毕业体系与萌新 Build 总纲（`sets.json` / `bases.json` / `HoradricCodexView.tsx` / `BUILD_SYSTEM_GUIDE.md`）**

   * **扩充至 13 套绿装家族（共 53 件）打通全职业零冲突双满套**：新增第 5 套跨系双职契约套 **【铁壁战领之契（3选2 · RATA 护甲格挡转主攻）】**（`战领的荆棘铁腕` / `战领的誓约重带` / `战领的铁誓君主盾`），为【荒野万兽古契】补齐第 6 件弹性部位 `万兽古契的荒野图腾带`，为【夜刃渗透者之契】补齐免占双爪手部 `渗透者的霜影护手`，并为古祭司解锁【鲜血秘仪师之契】穿戴权限。全部 8 大职业均可零部位冲突同时点亮 **双满套金光圣环**，并预留核心武器/盾牌/胸甲槽镶嵌转伤基石宝珠、暗金符语或五幕魔神特绿（MI）。
   * **多端同步嵌入《新玩家零迷茫 Build 构建五步总纲 & 2+3+华戒毕业速查表》**：游戏内【赫拉迪姆圣典】新增第 7 专页（自动高亮当前角色推荐毕业方案），同步更新官方百科 `perpetual_dusk_wiki.html`（支持按 8 职业一键筛选）并生成独立手册 `BUILD_SYSTEM_GUIDE.md`。

2. **前中后期全流派 25fps 实测数值审计与四大平衡护栏校准（`statsAndPierce.ts` / `combatTickEngine.ts` / `bases.json`）**

   * **RATA 护甲转攻平方根边际软上限（`≤ +460`）**：将原线性护甲折算重标定为 `sqrt(总护甲) × 4.1 + 格挡率 × 2.15` 边际递减曲线并设 `+460` 毕业上限，与五孔《悔恨》（`+400`）精准处于同一 T0 梯队，杜绝高护甲线性膨胀。
   * **双持手弩底材、WPS 爆裂弹与审判官封印阵防无敌校准**：平滑单手轻弩基础伤害曲线，将双弩 WPS【爆裂火雷弹】叠加上限收束至 `62%`（`10` 帧内置冷却），并将【审判官封印阵】定额吸收限制为单次受击伤害的 `≤ 45%`（阵内增伤校准为 `+14%`），既克制高频多段弹幕又杜绝「1 滴血无敌站桩」。
   * **三难度吸血/法吸效能阶梯与转伤近战群攻吸血补齐**：还原暗黑 2 难度吸血衰减（普通 `100%` / 噩梦 `70%` / 标准地狱 `45%`），补齐 `100%` 元素转伤后近战范围技能（如冰冷双持旋风斩）的攻击生命偷取判定，并为高技能等级纯法系增加平滑后期成长补偿。

3. **地狱终局深度进阶：四阶【地狱深渊苦痛誓约（WT0 ~ WT3）】（`chronicleKernel.ts` / `monsterEcology.ts` / `BattleExpeditionView.tsx`）**

   * 进入地狱难度后，征战石碑顶部解锁 **【🔥 誓约：标准地狱 / 苦痛I / 苦痛II / 绝望III】** 实时切换器：拒绝上百倍无脑血量膨胀（`WT0→WT3` 血量仅 `1.00×→2.85×`），通过 **额外 `-15%~-45%` 全抗剥离（检验抗性溢出储备）、四词缀双精英同屏、怪物攻速加快与 `1.2%~2.8%/s` 自愈（赋予撕裂伤口与剧毒词缀核心断疗价值）** 提升战术博弈深度，换取最高 **`74%` 魔神特绿（MI）爆率、`×2.10` 倍 `2~3LP` 传奇潜能率、翻倍世界石与最高 `Lv.99` 恐怖地带等级上限**。

4. **修复低级地图挂机快速升级漏洞：暗黑 2 正统等级差悬崖衰减与巴尔恐怖地带门禁（`chronicleKernel.ts` / `monsterEcology.ts` / `offlineMonteCarlo.ts` / `hudAndViewsController.ts`）**

   * **修复未通关巴尔时第 1 幕误触发恐怖地带追级**：新增 `isTerrorZoneUnlockedForSlot` 门禁，角色必须先击败当前难度 D15【毁灭之王·巴尔】方可激活该难度的恐怖地带 `Lv+2` 动态追级与 `×1.45` 经验加成；未通关前普通第 1 幕严格维持原始低等级（`Lv.6~13`）。
   * **实装暗黑 2（1.10+）等级差经验悬崖与在线/离线双端 0 经验压制**：`±5` 级内享 `100%` 满额经验；高出怪物 `6~12` 级按 `81%→62%→43%→24%→5%→2%→1%` 陡降；**高出 `≥13` 级时在线击杀与离线蒙特卡洛模拟均严格获得 `0` 经验**（仍可刷低级符文与底材，但无法靠挂低级图升级），顶栏状态徽章实时显示 `经验100%` / `⚠越级` / `⛔碾压·经验0%` 引导玩家向深层推进。

## v65 — 借鉴《恐怖黎明》补齐五大跨专精配装构建体系（100% 跨系转伤 / 双手原初雷霆重武 / 双弩审判封印与 WPS / RATA 荆棘护甲转攻 / 法术吸血与五幕魔神专属特绿 MI + 4 套双职 2 件契约套）

1. **体系一：100% 跨系伤害类型转化配装（打通冰冷双持夜刃 / 蚀骨毒爪 / 炎誓旋风）**

   * **新增 3 颗转伤基石宝珠与 3 件转伤暗金专武**：宝珠【★凛冬夜刃】（`100%` 物理/武学转冰冷）、【★蚀骨毒舞】（`100%` 转剧毒酸蚀）、【★炎誓裁决】（`100%` 转神圣烈焰）；暗金幻化剑【霜裂夜刃·渗透者寒星剑】、刺客爪【曼陀罗·毒影双生刺爪】、重剑【炎誓审判·守誓者炽焰重剑】。
   * **全链路自适应联动**：穿戴后自动将主伤害属性、破免大板匹配、`65/35` 双专精【★同系元素共鸣】判定与【★基石·元素超载（`×1.38`）】实时切换至目标元素（如 `苦修双持旋风 + 凛冬冰火女巫` 穿戴霜裂夜刃后直接激活同系冰冷共鸣并无视物理免疫，刀光特效同步变为凛冬冰蓝/蚀骨毒绿/炽焰金红）。

2. **体系二：双手原初打击元素重武（复刻萨满+士兵「雷霆守望者」）**

   * 新增双手重武底材【太古雷霆战戟（`primal_thunder_halberd`）】、4 孔符文之语 **《原初雷怒（Primal Tempest）》**（`13# + 22# + 28# + 9#`）与暗金【乌尔托斯的风暴图腾战戟】：双手无盾握持近战命中 `100%` 引爆全屏【原初雷霆打击】连锁闪电，威力同时受 **双手武器白字 `+%ED`** 与 **法系技能/超频乘区** 双重放大。

3. **体系三：双持机括手弩 + 脚下审判官封印阵 + WPS 爆裂弹（复刻爆破+审判「双枪净化者」）**

   * 新增单手轻弩底材【审判官机括手弩】与精华级【净罪连发手弩】（支持方块升阶），为 **朔风游侠** 开放副手双弩双持特权（`[🏹 装备副手双弩]`，激活 **+22% 连发攻速、+18% 穿刺、26%–40% 双弩滑步侧闪** 及主副双弩自动级联换装）。
   * 新增 3 孔符语 **《净罪圣印（Purifier's Seal）》** 与暗金【达加隆的净罪烈焰手弩】：战斗中在主角脚下展开 `12s` 金色双环 **【审判官封印阵】**（提供 `65 + 2.4×等级` **定额伤害吸收**、`+15%` 全抗与 `+22%` 阵内增伤），攻击按概率触发可双弩叠加的 **WPS 武器池【爆裂火雷弹】** 三目标溅射。

4. **体系四：荆棘护甲转主攻伤害（RATA — 复刻守誓+士兵「铁壁反伤战领」）**

   * 升级基石宝珠【★铁壁反震】（新增 `+18%` RATA）并新增 3 孔盾/甲符语 **《荆棘壁垒（Bastion of Thorns）》**（`12# + 22# + 18#`）与暗金圣盾【马尔科夫的荆棘铁壁圣盾】：将角色 **总防御力与盾牌格挡率** 按比例直接折算为附加至热诚/盾击/祝锤/旋风的固定点伤（`rata_flat_damage`），并将受击/格挡反震新星内置冷却压缩至 `2` 帧且附带护甲加成。

5. **体系五：法术伤害吸血（ADCtH）+ 五幕守关魔神专属特绿（MI）+ 4 套跨专精双职 2 件契约套**

   * **法术伤害吸血站桩**：升级【★血肉祭礼】（`+12%` 法吸）并新增副手暗金【鲜血盛宴·虚空虹吸秘典】（`+18%~22%` 法吸），法系与转伤流派造成的法术/领域伤害可直接按比例虹吸回复生命。
   * **五幕魔神定点掉落专属【特绿 MI】**（翠绿高亮标识，不混入普通小怪池，支持 LP 传奇融合）：第 1 幕安达利尔【蚀骨毒牙链刃】（每 3 击爆剧毒新星）、第 2 幕督瑞尔【极寒虫壳壁垒】（常驻 `-28%` 攻速神圣冰冻 + 碎冰压碎）、第 3 幕墨菲斯托【憎恨雷霆兽冠】（德鲁伊狼熊扑杀与龙卷风 `100%` 迸发憎恨雷链）、第 4 幕迪亚波罗【红电狱火手弩】（排箭/哨卫附加红电吐息贯通）、第 5 幕巴尔【世界之石虚空球】（法术召唤虚空触须推条 `18%` 并回蓝）。
   * **4 套跨专精双职 2 件式契约绿装**：新增【夜刃渗透者之契】、【原初守望者之契】、【净罪审判官之契】、【鲜血秘仪师之契】（共 `8` 件，穿齐 `2` 件即享满套跨系核心机制，且支持工坊同套绿装定向转换祭坛）。

## v64 — 近战双持武器体系（刺客双爪武器格挡 + 狂战士双持单手/巨神剑）、司辰秘术师 A/B 双分支正交重塑 & 英雄同款紧凑版随从换装对比

1. **近战双持武器完整机制落地（`statsAndPierce.ts` / `combatTickEngine.ts` / `chronicleKernel.ts` / `itemFactory.ts`）**

   * **夜帷刺客双爪体系强化（`dual_claw`）**：主副手同时装备 `CLAW_BASE_IDS`（腕刃 / 巨鹰爪 / 符文爪 / 凤凰裂空战爪）时，除支持双马赛克无相保球叠加外，正式实装暗黑 2 正统 **44%~60%【十字双爪武器格挡（Weapon Block）】**（无需盾牌即可格挡近战与远程元素投射物）、**+16% 双爪攻速**、**+18% 武学构装共鸣**，以及实战挥砍 **副爪 55% 白字叠加 + `1.12×` 双持合击乘区**。
   * **荆棘苦修者（战士/蛮族）开放副手双持（`warrior_twin`）**：补齐路线 A【亚瑞特双刃旋风 / 狂乱双刃连斩】真正的双持装备能力！新增 `WARRIOR_DUAL_WIELD_BASE_IDS`，允许荆棘苦修者在副手槽（`[⚔ 装备副手双持]`）穿戴全部单手剑/链刃/连枷，并还原暗黑 2 野蛮人招牌特权——**单手握持双手重剑【巨神之刃】组成双持死亡呼吸/双悔恨**（同时严格拦截弓弩/法球/刺客爪/德鲁伊兽杖及非双持职业混穿）。双持激活时获得 **+20% 狂乱双持攻速、+15% 高跑机动、28%~42%【亚瑞特双刃招架】（成功招架立回 +8 苦修怒气）** 及 **副手 55% 白字 + `1.12×` 合击乘区**（双悔恨平伤做 `400 + 55%` 软上限平滑防膨胀）。
   * **主副双持一键级联换装与副手对比预览**：`autoEquipHigherIlvlFromBag` 新增主副手智能级联（与双戒指一致：当包内更高 `iLvl` 武器替换主手时，换下的高阶旧主手若优于当前副手双持槽，自动流转至副手槽完成双持配装）；检视双持武器时同步渲染紧凑的 `副手双持槽在穿` / `副手双爪槽在穿` 对比卡。

2. **司辰秘术师（`horadric_arcanist`）A/B 双分支机制、元素与视觉彻底差异化（`masteries.json` / `combatTickEngine.ts` / `stageBridge.ts`）**

   * **路线 A【星轨棱镜超频】（`✦❄️ 纯魔法 + 星霜棱镜射线` · 恒温极速融王流）**：
     - `[0] 时间膨胀棱镜界`：缓速全场恶魔 `-32%` 攻速，并将炉温一键校准锁入 `68°` 黄金恒温超频区；
     - `[1] 星轨稳态折射炮`：炉温 `≥82°` 触发时**仅微泄 `20` 点热量**，精准退回 `[58..88]` 恒温超频带（**常驻直减 `2` 帧至最低 `7` 帧、永不断档**），轰出必暴半无视正抗性的星霜贯通激光并回蓝 `24%`；
     - `[2] 秘法星轨奔流` + `[3] 赫拉迪姆破界射线`：青蓝星霜双螺旋高频压制；单体破界射线对同一首领连续照射逐层叠乘 `+14%` 聚焦穿透（最高 `5` 层 **`+70%` 融王激光**），配冷冽星蓝-白核棱镜激光特效。
   * **路线 B【奇点熔炉核爆】（`🔥⚔ 熔炉烈焰 + 引力物理碾压` · 聚怪蓄热超新星流）**：
     - 独立覆写前两槽技能：`[0] 引力折跃坍缩盾`（凝结视界吸收盾 + `+15%` 引力物免，强行拖拽聚怪推条 `-28%`、剥离火/物抗并猛灌 `+22` 炉温）与 `[1] 超新星奇点熔毁`（炉温冲上 `≥80°` 沸点触发：一次性倾泻全部炉温引爆全屏火+物取低抗超新星，附带最高 `6.5%` 生命压碎重创与 `18%` 最大生命熔火护盾）；
     - `[4] 视界引力黑洞`（`+18` 急充炉温）+ `[5] 星辰坍缩裂变阵`（`3.4s` 周期日冕重力场，升级为 `fire_phys_low` 烈焰+引力物理双穿并灌注 `+16` 炉温，无破免板亦可凭引力物理碾压火免首领），且 `65/35` 双专精下可与物理副修（苦修/荒野/影刃）激活同系物理共鸣，配深渊黑核+赤金日冕超新星爆炸特效。

3. **授予随从换装对比精简为英雄同款紧凑布局（`src/ui-shell/components/MercEquipDiffCard.tsx`）**

   * 移除原双栏并排重复罗列候选新装词缀的大体积网格，重构为与主角换装对比一致的 **紧凑三行结构**（空槽位仅 1 行纯净增益提示；已穿戴时第 1 行显示 `⇄ 授予随从(A2米山在穿)：【旧装名】(iLvl) · 基础防/伤 · [无形·免损] · 可穿状态`，第 2 行单行截断展示 `在穿词缀`，第 3 行横向紧凑陈列 **25fps 攻击帧档位变化、实战秒伤、生命/防御/全抗/吸血及 7 大光环得失**），大幅降低装备详情面板纵向占用。

## v63 — 四层模块化 TypeScript / Preact TSX 架构全面重构 + 10 张纯 JSON 配表与 190 枚二进制 WebP 解包 + Vite 单文件/多端双目标构建

1. **确立「模块化 TS 源码开发 + Vite 单文件 / 多端双目标构建」标准工程体系（`vite.config.ts` & `scripts/build_targets.mjs`）**

   * **开发态与多端分包构建（`npm run dev` / `npm run build`）**：将全部 `190` 枚内嵌双模式贴图还原为 `public/assets/sprites/<8大分类>/*.webp` 原生二进制图像（总计 `1.11 MB`）并生成 `atlas-manifest.json`；多端标准构建输出的 `dist/assets/app.js` **零 Base64 图像驻留**，直接适配正式 Web/PWA、Steam 桌面端（附 `src-tauri/tauri.conf.json`）与 iOS/Android 移动端（附 `capacitor.config.ts`）。
   * **单文件离线试玩与 Canvas 构建（`npm run build:singlefile`）**：通过 `vite-plugin-singlefile` 与自定义虚拟模块 `virtual:perpetual-dusk-inline-sprites`（同时内置零 Vite 依赖的 `scripts/build_targets.mjs` `esbuild` 双目标编译器），从同一套四层 TS/TSX 源码一键编译生成单个离线 `d2_roguelike_idle.html`（本次交付的 `d2_roguelike_idle.html` 即由该编译管线直接从四层 TS/TSX 源码编译产出）。

2. **按「四层单向依赖边界」彻底拆分源码（100% 保留全部核心机制并通过 `19/19` 全量 E2E 回归套件）**

   * **`src/core-sim/`（纯 TS 无 DOM 仿真内核）**：将 `79` 底材、`33` 符文、`41` 符语、`57` 暗金、`40` 套装件、`14` 神珠、`69` 词缀、`8` 专精 `56` 圣契、`4` 随从与 `20` 五幕恶魔抽离为 `10` 张纯 `.json` 策划配表；25fps 帧状态机、Gambit、破免与 CtC 算子、一键高 `iLvl` 换装、佣兵换装秒伤推演与离线蒙特卡洛 **零 `window` / `document` 依赖**，经 `npm run test:headless` 在纯 Node 无头环境实测可直接复用至服务端与微信/抖音小游戏 JS 运行时。
   * **`src/storage-adapter/`（跨平台异步存档接口层 `IStorageAdapter`）**：抽象 `loadSlot` / `saveSlot` / `loadRollingBuffer` / `saveRollingBuffer` / `wipeAll` 异步接口，内置 Web `IndexedDbStorageAdapter`（A/B 双缓冲 CRC32）、Steam 桌面端 `TauriFsCloudStorageAdapter`（`.tmp -> rename` 原子写入 + Steam Cloud 同步）、小游戏 `MiniGameStorageAdapter`（`wx.setStorage` / `tt.setStorage`）与 Node `MemoryStorageAdapter`。
   * **`src/render-stage/`（独立舞台渲染与声学包）**：独立拆分 WebGL GLSL 移轴散景景深/ACES/HDR 着色器（`hd2dShaders.ts`）、双模式贴图加载器（`assetProvider.ts`）、三态舞台合成器（`stageBridge.ts`）与 Web Audio 程序化哥特声学（`soundFx.ts`）。
   * **`src/ui-shell/`（Preact TSX 组件化界面层）**：拆分为 `AppShell.tsx`、`HeaderHudBar.tsx`、`CampfireLobbyModal.tsx`、`BattleExpeditionView.tsx`、`InventoryVaultView.tsx`、`MercEquipDiffCard.tsx`、`WorkshopCubeView.tsx`、`CharacterMasteryView.tsx`、`HoradricCodexView.tsx`、`DevInspectorModal.tsx` 等 **12 个独立 `.tsx` 组件** 与职责分离的视图协调器，通过 `useSimSnapshot` 单向订阅 `coreSimStore` 只读快照。

## v62 — 全八大职业技能特效清晰度与降闪重平衡 + 随身背包一键高 iLvl 智能换装 + 契约佣兵换装新旧双栏属性与档位对比

1. **全八大职业（16 条 A/B 流派）技能动画辨识度强化与过曝降闪重平衡（`StageBridge` & `ChronicleRuntime`）**

   * **受控 HDR 辉光回声管线（`drawMasterySkillFx` 支持 `eCtx`）**：修复此前大量中低亮度法术与挥砍贴图仅绘制于主场景 `sCtx`、经过 WebGL ACES 暗角与冷铁调色后被压暗约 `45%` 融入石板背景的问题；按贴图原始亮度逐一标定 `eCtx` 辉光回声系数，对暗色系贴图补足高辨识度发光轮廓，对高亮度电弧与天拳贴图严格抑制过曝。
   * **德鲁伊与多职业弱特效全面升级**：
     * **德鲁伊 `极地龙卷风群`**：升级为固定横扫三战道的 **3 道高耸双层立体龙卷风柱**（`84px` 底层旋风 + `64px` 反相漏斗风冠，即使单 BOSS 战亦呈三风柱扇面推进），并在 HD-2D 叠加 **5 层由窄至宽的 3D 透视旋转风环、双色上升螺旋风带、`96px` 冷翡翠动态点光与冰风碎屑**；**`极地飓风甲`** 持续期间新增围绕主角公转的双层寒风冰刃旋涡环。
     * **德鲁伊 `毁天灭地·火山裂` & 四系双范围持续地面领域**：施放瞬间同步呈现**高空斜坠的 4 颗赤金重型火山陨石拖尾 + 地面火山口裂开喷发的 `66px` 岩浆火柱 + 三战道连环熔岩爆裂 + `114px` 熔岩动态照明**；且在 `3.8s` 持续领域（`dualAoeZoneTicks`）期间，敌阵三战道持续喷涌活跃火山岩浆火舌与交替坠落的天火流星（法师 `九天陨石焦土火海`、死灵 `秽血骨牢尖刺阵`、秘术师 `星辰坍缩奇点阵` 同步升级立体持续地面视觉）。
     * **其余职业辨识度补强**：朔风游侠路线 A `多重箭` 升级为 **5 支扇面黄金穿刺箭齐发**；圣骸炼金师 `白骨之矛` 增配 3 道破空骨环与动态冷光、`剧毒新星` 扩展为 **12 齿高饱和翠绿毒环震波**；司辰秘术师 `星轨奔流` 升级多目标双螺旋星流、`视界引力黑洞` 新增 **4 旋臂向内坍缩吸积流线**；荆棘苦修者新增双层 3D 钢铁旋风环与狂暴纯魔光柱；圣堂裁决官 `祝福之锤` 升级双锤对称螺旋公转、`热诚五连斩` 升级三道交错圣金扇形剑弧。
   * **夜帷刺客路线 A（雷光哨卫 / 电能守卫）过曝刺眼白闪修复**：收敛全局 `drawHdrPlasmaBolt` 的 `eCtx` 外圈泛光宽度（`11px@0.46 -> 6.8px@0.24`）；移除英雄每次出手时 3 座哨卫塔 `60%` 帧占空比的全屏电浆刷屏；将 WebGL Tone-mapping 之后直接画在顶层画布上的 `5 × 125px@0.92` 哨卫强光闪电缩减为**每帧最多 2 座轮值哨卫点射纤细青蓝电束（`<=64px, alpha=0.34`）**，保留凌厉机关节奏且彻底告别闪屏刺眼感。

2. **新增随身背包【⚡ 一键换装】高 `iLvl` 智能替换功能（`autoEquipHigherIlvlFromBag`）**

   * 在 `#view-inventory` 穿戴栏顶栏、随身战利品工具栏及 `#view-battle` 战场快捷行囊栏同步新增 **【⚡ 一键换装】** 按钮（行囊内存在可升级装备时自动高亮显示实时可替换部位数 `⚡ 一键换装 (N)`）。
   * 点击后自动对候选未鉴定装备执行凯恩免费辨识，按 **`iLvl` 降序 → 品质阶位 → 词缀数量** 扫描主角 10 个主战穿戴槽（支持左右双戒指槽优先替换较低 `iLvl` 槽位，以及夜帷刺客副手自动替换高 `iLvl` 双持腕爪），严格遵守角色等级、力敏门槛与 `v60` 职业专武限制（最多 3 轮迭代解锁属性联动，并在脱下旧装损失力敏导致自锁时自动原子回滚），换下的旧装备自动安全存入公共大箱子（营地/路点）或退回随身行囊（裂隙内零丢装）。

3. **契约佣兵换装新增【当前候选新装备 vs 佣兵在穿旧装备】双栏属性与实战档位对比（`buildMercEquipDiffHtml`）**

   * 检视随从专用装备（`merc_weapon / merc_helm / merc_armor`）、可授予当前随从的通用武器/头盔/胸甲，或主角身上可「转授随从穿戴」的已装备物品时，检视台均实时渲染翠绿边框 **【🛡 契约随从换装对比】** 卡片。
   * 左右双栏并排列出 **【当前装备 · 候选新装】** 与 **【旧装备 · 随从在穿】** 的名称、`iLvl`、基底攻防、`[无形·随从免损]` 标识、孔数及核心词缀明细；底部通过零副作用沙盒重算随从真实面板，直观展示换装后的 **25fps 攻击/施法帧率档位升降（如 `11帧→9帧 ★升档▲`）、实战秒伤（DPS）、总生命、总防御、有效全抗、物理减伤 DR%、吸血 LL%、压碎 CB%、撕裂 OW%、无法冰冻** 以及 **7 大团队光环（信念 / 冥思 / 狂热 / 救赎 / 神圣冲击 / 庇护所 / 祈祷净化）的激活与失去对比**。

## v61 — 全八大职业 A/B 流派专属技能严格互斥加点锁 + 历史误投点自动无损退回解绑

1. **修复全八大职业选定 A（或 B）路线后仍可向另一路线专属技能投点的设计遗留漏洞（`allocateSkill` & `primarySkillTreeGrid`）**

   * **底层与界面双重互斥封锁**：此前全部 8 个职业为兼容早期「满级余点跨线感悟」保留了非激活路线的 `+1 / +5` 按钮可点击状态，导致玩家在预选或定契【路线 A】（如司辰秘术师 `星轨超频派`）时误点【路线 B】技能（如 `视界引力黑洞`）不但浪费技能点，还会把角色反向锁死在路线 A。现已在 `allocateSkill('pri', idx)` 底层与界面按钮实施严格互斥锁：**选路线 A 时仅允许投点公共机制槽 `[0, 1]` 与路线 A 主攻槽 `[2, 3]`（路线 B 槽 `[4, 5]` 按钮置灰禁用并标示 `🔒 路线B专属预览 · 当前不参战`）；选路线 B 时严格对称封锁 `[2, 3]`**（Lv.99 满级总技能点 `102` 点，本线 `4×20=80` + 副修 `24` = `104` 点容量充裕，无需任何跨线废点槽）。

2. **旧存档误投跨线点 `100%` 自动无损退回与定契自动解绑（`ensureBuild`）**

   * 加载存档时，`ensureBuild` 自动检测当前路线对应的非激活分支槽（路线 A 下的 `[4, 5]` 或路线 B 下的 `[2, 3]`）：若存在此前误点的技能等级，**立即将其清零并 100% 无损退回至 `可用技能点` 池**；若退回后主专精总已投点归零，误触发的 `🔒已定契` 路线锁也会同步自动解除，无需消耗洗点次数即可重新自由选线加点。

## v60 — 拓荒爆率节流与蓝黄金字塔重校准 + 完整 1#~33# 符文与经典符语补齐 + 27 底材职业限穿铁律 + 本系 4 技硬点互协与主副同系共鸣/异系破免平衡体系

1. **装备掉落节奏与蓝/黄品质金字塔重校准（`onMonsterKilled` & `Game.filter`）**

   * **修正新档默认自动秒拆蓝装问题与前期爆装过快曲线**：将 `Game.filter.salvageMagic` 默认值由 `true` 修正为 `false`（让开荒与过渡期蓝色魔法装正常落入行囊，玩家可随时手动开启 `🧹秒拆`）；为 $L_m < 52$ 的普通非精英小怪引入拓荒 `NoDrop` 渐进节流下界（`Lv.1~10` 普通小怪掉装率由 `~62%` 收束至 `~19%`，随等级平滑释放至终局密度）。

   * **修复套装/暗金落空穿透至亮金池的隐性黄装膨胀并重建蓝黄金字塔**：实装暗黑 2 三档有效 MF 递减（暗金 `250` / 套装 `500` / 亮金 `600`），将常规亮金基础率下调至小怪 `4.0%~7.6%` / 精英 `8.8%~14.3%` / 首领 `15%~21%`，并规定套装底材未命中及大部分前期暗金未命中时按暗黑 2 原版降级为**蓝色魔法装**而非穿透进亮金池，使实战蓝:黄掉落比恢复至健康的 **`4.5 : 1 ~ 9 : 1`**。

2. **补齐完整 `1# El ~ 33# Zod` 共 `33` 枚暗黑 2 符文序列与 `4` 款经典符文之语（总计 `41` 款）**

   * **补全此前精简跳号的 `7` 枚符文**：完整加入 **`2# 艾德 (Eld)`**、**`4# 那夫 (Nef)`**、**`16# 艾欧 (Io)`**、**`17# 卢姆 (Lum)`**、**`19# 法尔 (Fal)`**、**`20# 兰姆 (Lem)`** 与 **`25# 古尔 (Gul)`**，行囊通货抽屉 `1#~33#` 零缺号连续排列，赫拉迪姆批量合阶（`1#~20#` 三合一、`21#~32#` 二合一）无缝贯通。

   * **新增 `4` 款使用补齐符文的经典符文之语**：3 孔头盔 **《光辉 Radiance》（`4#+12#+6#`）**、3 孔胸甲 **《狮心 Lionheart》（`15#+17#+19#`）**、3 孔打宝胸甲 **《财富 Wealth》（`20#+18#+3#`）** 与 4 孔红门攻坚兵刃 **《弑君者 Kingslayer》（`23#+22#+25#+19#`）**。

3. **实装 `27` 种职业专属底材穿戴限制、特殊暗金/套装覆写与刺客副手双爪穿戴（`BASE_CLASS_RESTRICTIONS` & `checkCanEquipToTarget`）**

   * **按主专精严格校验职业专属装备**：德鲁伊狼头三阶与铁木兽神杖限【荒野古祭司】，干瘪祭祀颅三阶限【圣骸炼金师】，腕爪四阶限【夜帷刺客】，全抗圣盾三阶限【圣堂裁决官】，大院长弓/雷霆标枪/箭袋三阶限【朔风游侠】（A1 修女游侠随从符合 D2R 规则可持大院长弓），血誓链刃限【荆棘苦修者】，单手法球三阶与星盘限【苍穹司祭 / 司辰秘术师】，图腾骨杖与古树魂匣限【圣骸炼金师 / 荒野古祭司】（其中聚气传送神杖【娜吉的解谜秘杖】全职业豁免可挂副手 TP，【娜塔亚的雷火机括匣】专属夜帷刺客）。

   * **夜帷刺客【🗡 装备副手双爪】与智能掉落加权**：刺客检视任意腕爪时可直接点击装备至副手槽组成双持双爪；背包/仓库格子与详情面板实时高亮 `(仅限 XXX)` 徽章，且掉落池按 `本命专属 1.35× : 通用 1.0× : 他职专属 0.35×` 智能加权。

4. **补完本分支 4 技能硬点双向协同网 + 主副专精「★同系专精共鸣 vs ❖异系破壁互补」对称平衡与全透明面板拆解**

   * **本系 4 技能硬点互协（严格仅计基础投入点，不含 `+技能` 装备）**：起手技（槽 0，`+0.8%/级`）与核心机制技（槽 1，`+1.1%/级`）的基础点同步放大本线双主攻，双主攻基础点亦反向放大核心机制技（`+1.2%/级`，满级 `+64%`）；每张主专精技能卡底部均新增 **`🔗 协同输出 / 双向协同 / 获协拆解`** 实时数值条。

   * **主副同系共鸣 vs 异系破壁互补平衡机制**：当主专精路线与副专精倾向共享伤害系别时激活 **【★同系专精共鸣】**（满 `24` 点享 **`+18%` 同系独立倍率 + `-12%` 本系穿透 / `+12% CB & +72% ED`**）；当两者无重叠系别时激活 **【❖异系破壁互补】**（满 `24` 点享 **`+13.2%` 跨系倍率 + `+19%` 攻施双速 + `+8%` 物理减伤**，且主攻每次命中附带 **`14.9%~34.4%` 副修异系破壁伤害**，面对主系未破免怪物自动获 `×1.45` 破壁加成直接击穿单系免疫），并在 `[C]` 角色面板、`[G]` 圣典矩阵与独立百科模拟器同步可视化展示。

## v59 — 近期流程/装备重构深度审计修复 + 施法/受击/远程动作物理校准 + 896 编队零重叠站位解算

1. **近期流程变更与装备体系 2.0 深度审计修复（`pickHeroSkillFromGambit` / `executeHeroSkill` / `executeAkaraRespec` / `renderCodexView`）**

   * **修复【★血肉祭礼】基石宝珠在 0 蓝量被吸干时的选技阻塞**：`pickHeroSkillFromGambit` 新增 `canPayMana` 判定，穿戴【★血肉祭礼】（`ks_blood_magic`）即使遭遇吸蓝精英将法力抽至 `0` 仍可正常驱动全套主动技能。

   * **修复空蓝回退基础普攻误触发双范围战术大招的漏洞**：为 `0` 蓝兜底普攻标记 `isBasicFallback: true`，当双范围流派法力耗尽时仅发射单点微光普攻（`0.52×` 基准），严禁绕过 `3.4s~3.8s` 冷却免费倾泻全屏火山裂或九天陨石。

   * **修正圣典绿装页件数统计范围与阿卡拉洗点状态清理**：圣典绿装页不再将后台第 II 套副手栏（`alt_weapon/alt_shield`）与随从装备误标为「★穿戴中」；执行阿卡拉/赦免徽章洗点时同步清空在场机关哨卫、聚气球与双范围残留地面领域。

2. **施法动画、受击硬直与远程/近战出招动作校准（`StageBridge` & `ChronicleRuntime.drawStageOverlays`）**

   * **消除受击硬直（FHR `hit_stun`）与波次过图（`waveTransit`）期间的半空悬停死弹道**：波次清空进入跑图/传送过渡时立即将英雄复位至 `idle`；`HD-2D` 与 `FC 8-Bit` 技能特效严格校验 `phase ∈ {windup, active}`（随从同步补齐 `hit_stun` 相位门控），挨重击硬直时不再出现闪电/飞箭定格悬停半空的现象。

   * **隔离远程施法姿态与近战挥砍刀芒（`isUnitMeleeActor`）**：修复后排法系与弓标角色在 `active` 出招帧像刀剑近战一样向前猛冲 `8~9px` 并画出金属挥砍刀弧的违和动作；远程角色现保持稳健重心（`2px` 释放微后坐）并在法杖/武器尖点亮凝聚法印星芒。

   * **补齐标枪游侠路线 B 持续 9 秒覆盖层与副修倾向 B 的雷标特效**：修复 `drawStageOverlays` 在 9 秒持续弹幕期及副修游侠倾向 B（18 点显化）仍落羽箭的遗漏，全链路统一落下黄金雷霆标枪与电弧，并让弹幕跳伤接入元素有效抗性结算、同步战斗浮字与状态栏文案。

3. **人物、随从与满编召唤物三战道站位零重叠解算（`896` 种组合同道重叠由 `312` 项清零至 `0` 项）**

   * **近战先锋平滑切道与近战随从动态侧翼避让**：当首怪阵亡、近战主角切换目标战道时加入平滑插值过渡（消除瞬移闪现），且 A2 米山 / A5 蛮卫动态选取 `(targetHeroLane === 0 ? 1 : 0)` 相邻空战道侧翼协同，彻底避免主角切至上战道时与随从叠人。

   * **确定性友军编队防重叠排布器（`reserveAllySlot`）与同道纵深 Z 排序**：对钢铁石魔、双骨卫、女武神、灰熊双狂狼、5 座哨卫塔、暗影大师与双手巨剑先祖灵统一执行同战道 $\Delta x \ge 0.46$ 防碰撞错位排布，并按 `(lane, x)` 确定性深度排序，经 `896` 种满配组合穷举校验实现 **`0` 同道重叠**。

## v58 — 全职业 A/B 流派武器立绘与技能特效一致性重铸 + 圣典 65/35 矩阵排版对齐 + 大白话 25fps 帧率断点与破免实时诊断台

1. **全量排查并修复八大专精 A/B 流派武器立绘错位与技能动画串用（新增 `8` 枚 HD-2D / FC 8-Bit 双模式专属精灵，内嵌资产扩充至 `190` 枚）**

   * **朔风游侠 · 路线 B（泰坦雷霆标枪马）彻底告别弓箭立绘与羽箭特效**：新增持电弧黄金标枪与圣盾的专属立牌 `valkyrie_javazon` 及飞行雷霆标枪特效 `vfx_lightning_javelin`；路线 B 第 1/2 辅助技同步覆写为 **【内视雷霆印记·诱饵】** 与 **【雷云风暴标·天罚电网】**，使天降雷暴、闪电之怒裂变投掷与充能一击四重雷矛全程 100% 呈现黄金雷标与裂变电弧。

   * **荆棘苦修者 · 路线 B & 圣堂裁决官 · 路线 B 武器剪影精准对齐**：苦修者路线 B（沸血舍身重击）由双持短刃切换为双手血纹巨剑立牌 `zealot_berserker_2h`；圣堂裁决官路线 B（狂热圣剑盾击）由施法连枷切换为幻化圣光阔剑配撒卡兰姆重盾立牌 `crusader_zeal_sword`。

   * **四大「双范围战术轮转」法系特效升级为真实全场多目标范围演出**：同步升级凛冬陨火女巫 B（纯冰封球弹幕 + 全场多颗九天陨石火海分离演出）、极地风火元素德 A（全场多目标熔岩火山地裂喷发）、瘟疫尸爆死灵 B（全场秽血白骨囚牢阵）与奇点秘术师 B（全场星辰坍缩奇点阵），并在敌阵地面新增持续领域光环视觉反馈。

2. **修复《赫拉迪姆攻略圣典》与独立 Wiki 的比例错误、行列颠倒与表格排版参差问题**

   * **修正 `70% / 30%` 历史残留与 `8×8` 双职矩阵行列方向标注**：将圣典专精页与基石回退文案统一校准为 **`65% 主专精 / 35% 副专精`**，将原颠倒的矩阵说明修正为 **「横行 = 65% 主专精修会 · 纵列 = 35% 副专精修会」**（表头统一为 `主修 65% ＼ 辅修 35%`），采用 `table-fixed` + `<colgroup>` 严格等宽列网格与居中双行排版，补齐圣典内 **副修支援倾向（A/B）切换预览** 与技能伤害系别徽章，并将绿装件数同步更新为 **8 套 40 件弹性绿装**。

3. **重构「25fps 帧率断点与破免数学」章节：零门槛大白话实战教程 + 当前角色实时提速与破免穿透诊断台**

   * **一分钟看懂帧率卡档位与全 8 职业 6 套速度断点表**：用直观算例讲清 `1 秒 = 25 帧（1帧 = 40ms）` 整数帧机制与「卡准档位线即停手、未跨线溢出 0 收益」的配装秘诀；补齐游侠弓标投射表与人形态元素德施法表（完整覆盖全部 8 职业 16 流派），自动高亮当前角色适用表，并实时算出距下一档差多少 `%`、跨档立得 `+X.X%` 独立总输出提升、具体凑档装备清单及「无法冰冻 / FHR 硬直」防掉档诊断。

   * **一分钟看懂三步破免增伤链与三类怪物实时伤害倍率表**：拆解「① 破免大板锁 `95%` 或光环诅咒 `1/5` 硬撬破百 → ② 光环诅咒削抗 → ③ 装备 `-% 敌方抗性` `100%` 全额扣除把 `5%` 刮痧翻 `5~12` 倍」的核心逻辑，并实时演算当前角色对 **普通恶魔（25%抗）**、**地狱魔神（75%抗）** 与 **地狱免疫金怪（110%抗）** 的结算后抗性与实际伤害倍率。

## v57 — 全界面流派/技能伤害系别（物理·元素·纯魔·混伤）与配装吃词缀标注 + 四大远程范围法系「双范围战术轮转」机制

1. **在角色加点界面与篝火选人大厅全量标明路线及技能的「物理 / 元素 / 纯魔法 / 混伤」属性与吃词缀指南（`ROUTE_DAMAGE_GUIDE` & `getPrimarySkillDamageBadge`）**

   * **一眼看清流派伤害构成与配装方向**：在角色页派生面板顶部新增 **【流派伤害构成 & 配装吃词缀指南】** 专卡，并在 **主专精 A/B 切换卡**、**全部 6 个主专精技能槽**、**副专精 A/B 倾向卡**、**副专精跨界技槽** 以及 **篝火建号双职预览卡** 上逐一标注精确伤害属性徽章（如 `⚔ 纯物理近战(吃武器ED)`、`✦ 纯魔法破物免`、`❄️🔥 冰+火双系元素`、`☣🔥 剧毒+尸爆物火混伤`、`🔥⚔ 熔岩火+物理取低抗`）与核心收益属性（明确区分吃 `武器白字 / +%ED / IAS / 压碎吸血` 还是吃 `+技能 / FCR施法档 / -%敌抗 / ★元素超载×1.38`）。

2. **打破全员「群攻 + 单体」僵化模板：四大远程范围施法路线升级为「双范围战术轮转（Dual-AoE）」并严格控稳 DPS 预算（`pickHeroSkillFromGambit` & `executeHeroSkill`）**

   * **四大双范围互补轮转流派**：
     * **荒野古祭司 · 路线 A（极地风暴元素德）**：**【极地龙卷风群】**（零冷却高频寒风范围贯穿 + 寒流推条）搭配 **【毁天灭地·火山裂】**（`3.6s` 冷却周期范围火/物取低抗地裂爆发 + `4.0s` 熔岩地裂灼烧易伤带）；
     * **苍穹司祭 · 路线 B（凛冬陨火使）**：**【冰封球·凛冬弹幕】**（高频极寒范围控场）搭配 **【九天陨石·焦土火海】**（`3.4s` 冷却全场烈焰重轰 + `3.6s` 焦土火海）；
     * **圣骸炼金师 · 路线 B（瘟疫尸爆王）**：**【剧毒新星·漫延】**（360°高频毒环 + 主动引尸）搭配 **【秽血骨牢·瘟疫阵】**（`3.8s` 冷却全场毒魔禁疗 + 凭空凝结 `+1` 具新鲜尸骸供首领战引爆）；
     * **司辰秘术师 · 路线 B（奇点熔炉派）**：**【视界引力黑洞】**（高频奥火范围拉条攒热）搭配 **【星辰坍缩裂变阵】**（`3.4s` 冷却全场纯魔破界震波 + 注入 `+12` 奥术炉温）。

   * **严谨的冷却与非叠加预算约束（杜绝数值超标）**：周期范围技受 `3.4s~3.8s` 硬冷却与非叠加地面脉冲约束，单目标直伤基准下调至主范围技的 `~78%`，并为处于领域内的目标赋予 `+12%` 主范围技联动易伤（单首领战享 `1.24×` 中心汇聚修正）；经 250 帧（`10.0s`）确定性仿真审计，双范围完整轮转对比单技能净增幅严格稳定在 **`+12.1%`**，兼顾范围铺场操作感与跨流派数值平衡。

## v56 — 副专精双倾向动态图标表（64节点全独立映射）、主/副专精加点后独立定契锁定与「☠ 彻底清空全部存档」出厂归零机制

1. **修复副专精跨界技与被动节点切换 `倾向 A / 倾向 B` 时图标不随之更新的问题（`StageBridge.SEC_SKILL_EMBLEM_MAP` & `_resolveEmblemTokenUri`）**

   * **根因修复与 `64` 节点独立图标表**：修复此前 `SKILL_EMBLEM_MAP` 仅配置 `7` 槽（`0..6`）导致 `倾向 A (idx=6)` 与 `倾向 B (idx=7)` 被 `Math.min` 截断至同一图标（如辅修圣骸炼金师选 `倾向A·白骨构装辅` 的【白骨齐射魂刺】仍误显绿毒咒印图标）的问题；扩展 `_resolveEmblemTokenUri` 支持 `vfx_ / unit: / icon:` 三大双模态贴图库，并为全部 `8` 大修会 × `A/B` 双倾向 × `4` 节点建立独立 `SEC_SKILL_EMBLEM_MAP`（如圣骸倾向 A 跨界技精准显示象牙【白骨魂矛】、倾向 B 显示翠绿【蚀骨毒爆】；司祭倾向 A 显示【连锁雷弧】、倾向 B 显示【极寒冰封球】；刺客倾向 A 显示【火焰诡雷】、倾向 B 显示【凤凰双龙爪】）。

2. **实装主专精与副专精加点后独立定契锁定机制，洗点后同步解锁（`switchDoctrine` & `switchSecDoctrine` & `executeAkaraRespec`）**

   * **零点自由预选 · 加点独立定契**：主专精（`priSpent === 0`）与副专精（`secSpent === 0`）在未投入技能点时均可零成本自由切换 `A / B` 路线以预览技能数值、图标与 18 点战场显化（即使主专精已加点锁定，只要副专精尚处于 `0` 点，副专精依然可自由切换预选）；一旦对应技能树投入 `≥1` 点即刻显示 **`🔒 已定契（洗点后可改选）`** 并拦截中途白嫖换流派。使用右上角 **【✦ 洗点】**（每角色 3 次阿卡拉免费洗点 + 地狱四精华合成【赦免徽章】）退回技能点后，两棵树的 A/B 路线锁立即同步解除。

3. **新增带双重确认与全账本统计预览的「☠ 彻底清空全部存档」出厂重置功能（`#wipeAllChronicleModal` & `ChronicleRuntime.wipeAllChronicleData`）**

   * **四处便捷入口与一键彻底归零**：针对「一键清空仓库」仅清理装备并折算材料的设计边界，在 **顶栏 `⚙` 设置抽屉**、**存档库弹窗**、**篝火选人大厅名册栏** 以及 **一键清空仓库弹窗底部引导条** 四处同步增设「☠ 清空全部存档」入口；勾选不可撤销确认框执行后，原子清空 IndexedDB 全部 `5` 张对象表（含 `A/B` 双滚动缓冲槽，刷新绝不残留）及内存中的全部角色、公共仓库（含上锁装备）、`1#~33#` 符文、暗金/基石/随机亮金宝珠、奥术粉尘、铁匠碎块、世界之石碎片、金币、护身符/火炬/毁灭、钥匙/器官/精华、圣杯图鉴与星盘进度，干净回到 `0` 角色篝火大厅。

## v55 — 装备体系 2.0 全链路审查与八大核心机制修复（独立系别 CtC 破免、基石边界、双通道保球、圣盾格挡反震、底层湿石光环与仪式闭环）

1. **修复装备 CtC 触发法术与脉冲灵气误继承主角主攻元素属性，以及【★基石·元素超载】纯物理偷乘漏洞（`calcEnemyEffectiveLightRes` & `ItemProcRuntime` & `executeHeroSkill`）**

   * **按 CtC 法术自身真实系别独立结算抗性**：修复此前物理系英雄/随从攻击物理免疫（`physRes ≥ 100%`）怪物时，《裂隙》冰封球、《梦境》神圣冲击、《地狱火炬/凤凰》火风暴、《白色》白骨矛、《青色忿怒》庇护星环等跨系法术因复用主角物理系别而被误判免疫 `0` 伤害的问题；《马赛克》凤凰三系混沌波现自动选取目标冰/火/电最低抗性结算，随从镶嵌冰/火彩虹刻面亦同步支持 `on_cast` 法术触发。

   * **校准【★基石·元素超载】非物理门控**：修复纯物理构筑镶嵌★元素超载可白嫖 `×1.38` 物理总增的算法漏洞；现严格锁定暴击率为 `0%`，且仅对元素/纯魔法技能与非物理 CtC 法术赋予 `×1.38` 总增（纯物理技能保持 `1.0×` 并在徽章栏明确提示）。

2. **修复单体物理免疫早退吞没衰老破免 CtC、终结技漏触发 CtC，以及刺客/秘术师异构资源漏算【★无相聚气 / 马赛克】（`executeHeroSkill` & `stepHeterogeneousResources`）**

   * **物理免疫目标照常触发击中诅咒破免**：修复单点技能（`light_bolt`）命中免疫首领时提前 `return` 导致《死神的丧钟》与《不朽之王 B》永远无法触发【衰老诅咒】（`-50%` 物抗破除物免）的死锁，并补齐刺客五连龙爪/火焰爆震、苦修断头处决、秘术以太泄压、游侠箭雨、德鲁伊万兽奔袭等槽位 1 终结技的 `onHeroActionHit` CtC 触发。

   * **打通刺客双通道保球与秘术超频余温保留**：修复刺客路线 B 在 `stepHeterogeneousResources` 自动三球双龙爪时无条件清零聚气球导致《马赛克》与★无相聚气失效的问题；同步令秘术师【以太泄压】与 `≥94` 炉温过载支持★无相聚气（触发后稳态保留 `64` 点超频炉温）。

3. **修复圣堂圣盾格挡漏触发 `onUnitStruck`、T0 微顿帧 `hitStopFrames` 空转与跨角色特效残留（`Stage8Runtime` & `ChronicleRuntime`）**

   * **圣盾/双爪格挡接入受击反击链路**：圣骑士 `75%` 神圣之盾与刺客双爪招架成功格挡时现完整触发 `ItemProcRuntime.onUnitStruck`，令 **【★基石·铁壁反震】**、`《刚毅》寒冰装甲`、`《雷神之力》天堂之拳` 与 `《野兽荆棘》剧毒新星` 在高格挡构筑下真实生效；实装 `StageBridge.hitStopFrames` `4` 帧微顿帧冻结推演（保留光柱粒子辉光渲染），并修复切人清场时 `StageBridge.burstFx` 属性名拼写错误及瓦尔砖化时 `socketedJewelMetas` 清理。

4. **重构战场地面光环底层 Z 轴渲染顺序（湿石倒影 + HDR Bloom）、补齐随从独立圣物光环与仪式/宝珠边界闭环（`StageBridge` & `HoradricCeremonyUI` & `socketJewelIntoItem`）**

   * **地面法阵移至角色靴底石板层**：新增 `StageBridge.drawGroundRelicAurasLayer`，在 `HD-2D`（同步写入 `sCtx` 与 `eCtx` 发光缓冲参与湿石反射与 WebGL HDR 辉光）与 `FC 8-Bit` 模式下严格先于角色精灵绘制满套金环、《无限》信念环、《梦境》电环、《凤凰》火环、《青色忿怒》星环与《治愈》翠环；补齐随从穿戴 3 孔《梦境》头、4 孔《凤凰》长柄与《刚毅》甲的独立光环，并修正瓦尔觉醒亮金神兵的红电微芒判定。

   * **补齐火炬/毁灭/瓦尔全正向分支/基德盲赌 T0 仪式与随从基石防呆**：红门【地狱火炬】、地表【毁灭小符】及基德盲赌出 T0 圣杯现完整触发 **T0 圣杯降临异象** 与金色双螺旋光柱；瓦尔腐化满孔/`+15%`全抗与`+25%`词缀超载分支全部接入 **铭刻仪式横幅**；拦截主角专属基石宝珠误镶随从装备（不扣宝珠并友好提示），开放【★授印同心】主角或随从任意一方镶嵌双向生效，并自动为旧存档 `0` 孔绿装无损补齐原生宝珠孔与圣典图鉴 `+1👑` 华戒满套高亮。

## v54 — 八大绿装 N+1 双专武弹性成套（3~5件异构满套 + 皇家华戒 + 原生宝珠孔）、世界石掉率校准、二次确认清空仓库与 32 类双模态真装备图标

1. **八大职业绿装全面升级为 `N+1 / N+2` 双专武弹性分支池（`3~5` 件差异化满套 · 共 `40` 件 + 原生宝珠孔 + 皇家华戒）**

   * **差异化满套件数（`4选3 / 5选3 / 5选4 / 6选5`）与双专武分支**：新增 **【暮光猎神的裂变雷标】**、**【万兽古契的碎颅铁木槌】**、**【塔·拉夏的星陨秘典】**、**【娜塔亚的雷火机括匣】**、**【塔格奥的毒牙之爪】**、**【格瑞斯华尔德的天堂圣杖】** 与 **【不朽之王的踏云重靴】** `7` 件分支圣物；刺客/游侠/秘术师仅需 `3` 件即可满套，彻底消除标枪马被迫拿弓、狼熊德被迫拿魔杖的槽位冲突，可自由腾出主手或胸甲混搭《马赛克》《谜团》《凤凰》《死亡之网》及十部位手工橙装。

   * **全套原生宝珠镶孔、皇家华戒减件与 A/B 流派自适应满套神恩**：所有可打孔绿装出厂自带 `1~3` 孔（《格瑞斯华尔德》全套高达 `9~10` 孔）直接适配随机亮金珠与★基石神珠；新增暗金戒指 **【赫拉迪姆皇家圣印（华戒）】**（已穿 `≥2` 件绿装需求件数 `-1`）；满套自动按当前激活的 **路线 A / B** 动态赋予专属流派加成与 CtC 特效。

2. **大幅下调并校准【世界之石碎片】掉率曲线（`onMonsterKilled` & `ChronicleRuntime`）**

   * **修复普通小怪固定叠加星盘 `+22%/级` 导致碎片泛滥的问题**：普通难度现仅守关魔神有 `4.5%` 初见掉率（小怪与普通金怪 `0%`）；地狱普通小怪基准掉率由 `3%` 下调逾 `90%` 至 `0.24%`，并将星盘 `at_worldstone` 改为乘法比例放大（`+22%/级` 相对增幅），使世界之石碎片回归恐怖地带精英（`~5%~8%`）与章节魔神产出的稀缺终局通货定位。

3. **新增带页内二次确认与🔒圣物锁保护的「🗑 一键清空仓库」功能（`#btnOpenClearStashModal` & `#clearStashConfirmModal`）**

   * **安全防误删二次确认弹窗**：在仓库工具栏新增「🗑 一键清空仓库」按钮，点击唤起独立确认模态框（支持 `Esc` 与背景点击取消），实时预览仓库总数、🔒已锁定件数及预计折算回收的金币/奥术粉尘/铁匠碎块；默认自动保留全部 **🔒已上锁圣物**，同时提供显式复选框支持连同锁定物品一并彻底清空。

4. **重制并扩充全部 `32` 类双模态（`HD-2D 暗黑写实 + FC 8-Bit 复古像素` 共 `64` 枚）真实类型装备图标（`StageBridge.resolveRelicIconKey`）**

   * **彻底消除跨类型素材复用与图文不符**：新绘并无白边镂空嵌入 **连枷钉锤、闪电标枪、机括重弩、双手巨剑、死灵骨杖、狼熊铁木重槌、精钢战枪、羽箭皮箭袋、祭祀骨颅图腾、星盘构装核心、尖刺骸骨统盾、德鲁伊鹿角狼头、恶魔铁面盔、哥特皇冠、海蛇鳞轻袍与棱光宝珠** `16×2` 枚专属 WebP 图标，实现全游戏 `79` 种底材与宝珠 `100%` 精准对号入座。

## v53 — 宝珠体系 2.0（随机亮金珠 · 四系刻面 · 六大基石珠）、12 款特色符文之语扩充、装备 CtC 战斗触发引擎与 T0 圣杯出货/铭刻仪式

1. **赫拉迪姆宝珠体系 2.0：程序化随机亮金宝珠、四系特效彩虹刻面与六大★基石机制神珠（`HORADRIC_JEWELS` & `rollProceduralRareJewel`）**

   * **新增程序化 `3~4` 词缀随机亮金宝珠匣（`Game.drawer.customJewels`）**：从 14 组正交词缀池随机抽取 `3~4` 条属性（涵盖 `40ED / 15IAS / 12FCR / 10FHR / +20平伤 / 15全抗 / -5%敌抗 / 10CB / 14暴击` 等），高饱满度 4 词缀自动授勋 **`[★满变神珠]`** 并上锁防拆；支持跨同盟角色持久化、一键锁定与一键拆解未锁闲置黄珠（回收 `+8 粉尘/颗`）。

   * **扩充四系专精彩虹刻面与六大流派质变【★基石机制宝珠】**：静态神珠池由 `4` 颗扩充至 `14` 颗——新增附带真实 CtC 法术触发的 **雷/冰/火/毒四系 5/5 彩虹刻面**，以及 **★元素超载**（禁暴击换独立 `×1.38` 总增）、**★心灵昇华**（法力 `1:1.6` 优先抵伤）、**★无相聚气**（`50%` 概率终结技不耗聚气球/超载层）、**★血肉祭礼**（技能 `0` 蓝耗改燃微血）、**★授印同心**（随从伤害 `×1.65` 且共享主角撕裂与诅咒）、**★铁壁反震**（受击/格挡 `45%` 神圣新星）；同步新增 `45 粉尘 + 1 世界石碎片` 定向凝练基石/刻面神珠通道。

2. **扩充 12 款特色机制型符文之语（总计 `37` 款）与专武/随从头精确底材匹配（`RUNEWORDS` & `matchesRunewordBase`）**

   * **新增 `12` 款打破同质化的特色符文之语**：实装刺客爪专属 **《马赛克 Mosaic》**（`50%` 不耗聚气球 + 凤凰混沌爆）与 **《混沌 Chaos》**（高平伤 + 击中冰封球）、高频弹幕 **《裂隙 Rift》**（`32%` 击中漫天冰封球）、可头盾叠加 `Lv.30` 电环的 **《梦境 Dream》**、击杀吞魂回血蓝的 **《凤凰 Phoenix》**、3 孔随从头神装 **《治愈 Cure》** 与 **《壁垒 Bulwark》**、白骨专武 **《白色 White》**、狼熊兽王冠 **《变形 Metamorphosis》**、裂变电标 **《雷霆圣约》**、法盾不灭杖 **《执念 Obsession》** 及毒反重甲 **《野兽荆棘 Bramble》**。

   * **修复专武底材边界与随从头盔孔数**：随从头盔开放 `2~3` 孔上限；引入 `matchesRunewordBase` 修复《瘟疫》在刺客爪上的制作支持，并确保《马赛克》《混沌》严格限定刺客爪底材。

3. **装备 CtC 战斗触发与脉冲灵气引擎，找回经典暗金灵魂机制（`ItemProcRuntime`）**

   * **四大时机（击中 / 施法 / 受击格挡 / 击杀）与脉冲灵气全链路实装**：带单层防套娃锁与内置微冷却，为《死神的丧钟》补回 **`33%` 击中衰老诅咒（直削 `-50%` 物理抗性并减速降伤）**、《卓古拉之握》补回 **偷取生命血咒**、《雷神之力》补回 **受击天堂之拳**、《眼球》补回 **受击奥术相位闪现盾**、《风之力》补回 **破阵飓风推条**、《死亡呼吸 / 死亡之网》补回 **击杀剧毒新星**、《青色忿怒》补回 **庇护所星辰光环**、《刚毅》补回 **寒冰装甲**、红门 **【地狱火炬】** 补回 **`25%` 地狱火风暴**；仓库筛选栏同步新增 `⚡特效/基石` 一键高亮标签。

4. **T0 圣杯出货异象、赫拉迪姆符语铭刻仪式与穿戴上身战场光环（`HoradricCeremonyUI` & `StageBridge`）**

   * **纯文字 / 8-Bit / HD-2D 三态全覆盖的高光仪式感**：爆出 `TC82+` 圣杯暗金、`≥2LP` 潜能装、`[★满变]` 神品、`24#+` 高符或 `★基石宝珠` 时，触发微顿帧、全界面边缘脉冲流光框、顶部圣杯降临碑刻横幅（点击直达检视）、多声部大教堂管风琴圣钟和弦与舞台双螺旋六芒星屑神柱；镶成符文之语（自动评定变量品级 `%`）、LP 传奇吞噬与瓦尔神恩觉醒时弹出符文星轨逐颗点亮的 **铭刻仪式横幅**。

   * **穿戴实战可视威能**：在 `8-Bit / HD-2D` 舞台实时绘制《无限》翠绿信念矩阵环、《梦境》神圣冲击电弧、《凤凰》救赎火环、《谜团》虚空相位残影、《刚毅》寒冰晶环与瓦尔神兵红电微芒；在 **纯文字哥特模式** 的英雄与随从战斗卡上实时点亮【圣物威能 / ★基石】徽章与累计触发计数。

## v52 — 全 12 槽位 79 种三阶底材闭环、普通→扩展→精华两段连续升阶、十部位手工橙装熔炉、静谧余烬篝火与纯文字战场自动展开

1. **补全全部 12 穿戴槽位「普通 → 扩展 → 精华」三阶 `79` 种底材、两段连续升阶链与十部位手工橙装熔炉（`BASES` & `BASE_TIER_UPGRADE_CHAIN` & `Stage6Runtime`）**

   * **消除普通/噩梦难度底材断层（`53 → 79` 种基础底材）**：新增普通与扩展级头盔/头环/德鲁伊兽盔（`骷髅帽 / 狼头 / 头环 / 阿尔法兽盔 / 三重冠`）、战靴（`重靴`）、腰带（`扣带`）、手套（`鲨皮手套`）、3 孔胸甲（`胸甲 / 法师铠甲`）、随从三件套（`4孔钩镰枪 / 4孔战戟 / 6孔长枪 / 全罩铁盔 / 死亡面具 / 锁子重甲 / 圣堂战袍`，普通 `mLvl ≥ 10` 起即可掉落做《眼光》）及各系过渡兵刃副手（`腕刃 / 巨鹰爪 / 贾里德之石 / 次元之刃 / 铁皮鞭 / 剃刀弓 / 锐翎箭筒 / 咏唱印记 / 皇家圣盾`），普通一周目全部 12 个主角与随从部位实现 `100%` 完整掉落覆盖。

   * **修复单次升阶锁死，统一为「普通 → 扩展 → 精华」两段连续升阶链**：移除旧版 `baseUpgraded = true` 一段锁死限制；**一阶（普通 → 扩展）** 消耗 `8# 拉尔 + 10# 书尔 + 3 铁匠碎块`，**二阶（扩展 → 精华）** 消耗 `18# 科 + 21# 普尔 + 5 铁匠碎块`，任何低阶暗金/亮金/绿装/手工橙装均可一路连续晋升至终局精华底材（含无形水晶剑 → 次元之刃 → 永不磨损幻化之刃）。

   * **手工橙装熔炉由 `4` 项扩展至 `10` 项全英雄部位覆盖**：在原有橙链、鲜血手套/戒指/腰带基础上，新增 **施法者法冠（头环）**、**施法者秘甲（轻甲）**、**施法者法球（主手法器）**、**鲜血狂战刃（主手兵刃）**、**鲜血疾风靴（战靴）** 与 **圣护偏折盾（物免高格挡副手盾）**，自动按角色等级匹配可穿戴底材阶位并支持一键穿戴。

2. **重塑篝火选人大厅静谧余烬氛围动画（`SanctuaryBuildAndCodex.drawCampfireScene`）**

   * **安静、若隐若现的余烬呼吸与零星火花**：固定石圈与焦木底座彻底消除上下弹跳感；将原先高频闪烁的强光与 14 颗密集喷射火星，重塑为约 `5` 秒一息的低幅双谐波柔光呼吸（透明度在 `0.64~0.86` 间若隐若现缓慢明灭），配合 `5` 缕长周期留白的零星微弱火花缓缓飘升并自然隐没。

3. **纯文字哥特模式进入征战界面自动原位展开英雄、佣兵、怪物与日志面板（`StageBridge.applyThemeToDom`）**

   * **按渲染模态智能切换战场主视窗**：将动画画布区（`#graphicalStageCanvasBlock`）与底栏紧凑腰带/随从快切条解耦；处于 `8-Bit / HD-2D` 模式时因自带实时战斗动画，详单抽屉默认保持清爽收起；切至 **`纯文字哥特`（`text_gothic`）** 模式进入征战界面时，自动隐藏画布并原位展开 **先驱帧状态卡、契约随从卡、怪物词缀抗性列表与战斗掉落日志**，同时保留顶部单行药水腰带与随从一键快切胶囊。

## v51 — 简化 UI 后全量 36 项功能菜单唤醒深度复核与 6 处交互闭环修复

1. **修复顶栏独立 `📖 圣典` 按钮点击失灵与零角色攻略往返死胡同（`#btnTopOpenCodex` & `switchMainTab`）**

   * **补齐顶栏 `📖 圣典` 事件绑定**：修复 `v46` 将 `#btnTopOpenCodex` 移出 `<nav id="mainTabNav">` 后漏绑点击事件导致只能靠底栏或快捷键 `W` 打开圣典的 Bug；现支持顶栏一键打开/再次点击切回战场，且在篝火选人厅开启时也能直接穿透查阅圣典。

   * **零角色首屏查阅圣典自动回篝火防呆**：修复 `0` 角色首屏从篝火大厅点击 `📖 先看开荒攻略圣典` 后，点击 `← 返回征战` 或主导航会落入无角色空待机战场的断链问题；无角色状态下返回按钮自动切换为 **`← 返回篝火创建先驱`** 并重新唤醒篝火选人厅。

2. **补齐祭坛 `打孔升阶` 独立底材升阶工作台与行囊智能送修路由（`Stage6Runtime` & `send_ws`）**

   * **新增【赫拉迪姆精华底材升阶台】**：在 `⚒ 祭坛 → 打孔升阶` 子页内完整补齐普通/扩展级暗金、亮金、绿装、手工橙装一键晋升精华级底材工作台（`18# 科 + 21# 普尔 + 5 铁匠碎块`），与页签合并后的标题完全对齐；同时修正行囊检视框 `送工坊锻造/镶嵌` 对 `0` 孔白板/超强底材及待升阶装备直达 `打孔升阶` 子页（不再误跳腐化祭坛）。

3. **完善渐进极简导航高亮、顶栏折叠抽屉自动收起与全弹窗 Z 栈热键/遮罩防呆（`ProgressiveUiRuntime` & `Stage9Runtime`）**

   * **渐进模式下快捷键/跨页唤醒高亮同步**：`Lv.1` 渐进极简模式下通过 `Alt+3 / Alt+4 / Alt+5`、金币赌博跳转或装备送修主动唤醒祭坛时，顶栏与底栏 `⚒ 祭坛` 标签同步点亮高亮，切换页签时无损保持渐进显隐状态。

   * **顶栏双抽屉联动收起与全模态 `Esc` / 黑底遮罩逐层关闭**：从顶栏 `先驱名册 ▾` 或 `⚙` 抽屉唤醒新建角色、多槽派遣、存档库、离线模拟、底部战术调音抽屉或切页时自动收起顶栏抽屉；统一 `Esc` 按 Z 轴顺序逐层关闭重命名、看门狗、新建槽位、存档库、离线派遣、篝火大厅、底部战术抽屉、顶栏抽屉与战场随从抽屉，补齐模态框点击黑底遮罩关闭与全屏弹窗期间的后台战斗热键防穿透保护。

## v50 — 副专精跨界主动技 16 流派全功能单调成长重构（根除 0点=Lv.8 倒挂 Bug）与实时下级成长预览面板

1. **根除副专精跨界技 `0 点白嫖 Lv.8 > 投 1~7 点反降级` 的等级倒挂 Bug（`calcSecondaryCrossSkillProfile`）**

   * **重构严格单调实战等级公式**：废除旧版 `secRank || Math.floor(secSumActive / 3)` 导致 `0` 点投入在 `24` 点副修总池下白拿 `Lv.8`、而实际投入 `1~7` 点却因真值短路跌落回 `Lv.1~7` 的倒挂陷阱；全新单调公式为 `effRank = s3 + (secTotal >= 6 ? 1 : 0) + (secTotal >= 18 ? 2 : 0)`（实战 `Lv.1 ~ Lv.15`），满 `6` 点一阶觉醒赠 `+1` 级、满 `18` 点二阶显化再赠 `+2` 级，此后每投入 `1` 点真技能点（`1~12`）均严格提升 `+1` 完整实战等级。

   * **跨界技每点新增主攻圣契谐振收益**：第 4 槽 `s3` 每投入 `1` 点，除提供 `+2.5%` 跨界冷却急速（基础周期 `3.04s` 随急速平滑压缩至最快 `1.12s`）外，额外赋予 **`+1.2%` 双专精圣契谐振（`keystone_synergy_pct`）**，直接放大主专精核心技能的圣契独立乘区。

2. **实装全部 8 大修会 × A/B 双倾向（共 16 套跨界技）全功能数值随等级动态成长（`ChronicleRuntime.stepSingleTick`）**

   * **告别写死常量，治疗 / 回蓝 / 推条 / 降抗 / 禁疗 / 目标数全面随等级成长**：例如圣骸炼金师 B **《蚀骨瘟疫魂爆》** 由原先写死的 `6%` 回血与 `5.2s` 降抗，升级为随实战等级成长至 **`4.9%~10.8%` 最大生命回复** 与 **`4.4s~9.4s` 全场降低抵抗咒印**；夜帷刺客 A **《暗影诡雷连爆》** 轰炸目标数由固定 `2` 名扩展至 **`2~5` 名强敌**；朔风游侠 A **《女武神穿云齐射》** 在实战达 `Lv.8+` 时解锁 **`×1.22` 二段折返穿刺追击**；其余 13 套跨界技的推迟读条比例、主佣双回血、法力回复、破界降抗时长与龙爪碎骨率亦全部接入单调成长曲线，并在战场飘字实时显示当前实战等级（如 `‡蚀骨魂爆 Lv.15!`）。

3. **副专精 4 节点面板新增实时生效数值与 `下一级(+1) →` 动态成长预览（`#secondarySkillTreeGrid` & `perpetual_dusk_wiki.html`）**

   * **所见即所得加点反馈**：角色页副专精 3 个常驻被动槽（`s0~s2`）与第 4 槽跨界主动技（`s3`）全部新增暗金底实时数值框，精确展示当前投入+觉醒显化合并后的实战等级、触发周期（秒）、圣契谐振加成、`当前生效` 完整伤害/治疗/控制读数，以及绿字 **`下一级(+1) →`** 逐点增量预览，同步更新游戏内与独立圣典 Wiki 的全部 16 条跨界技词条描述。

## v49 — 全梯度盾牌掉落闭环、物品栏正交分类、符文掉率金字塔校准与 64+ 词缀随机度大扩充

1. **根治盾牌零掉落断层并实装两阶段部位均衡 TC（`BASES` & `onMonsterKilled`）**

   * **补齐普通→噩梦→地狱全梯度盾牌与副手阶梯**：新增 `鸢盾 (qlvl 8, 3孔)`、`白骨盾 (qlvl 16, 2孔)`、`纹章圣盾 (qlvl 22, 4孔自带全抗基底)`、`干瘪祭祀颅`、`游骑兵猎箭袋`、`圆型盾 (qlvl 41)`、`冷酷之盾 (qlvl 46)` 等 7 件开荒与过渡底材（全部接入祭坛精华升阶表），同步新增 3 孔经典盾牌符文之语 **《古代人的契约 (8#+9#+7#)》** 及 3 件经典暗金盾（**《新月小盾》**、天生 2 孔的 **《摩西祝福之环》**、法系施法盾 **《利德之墙》**）。

   * **两阶段部位均衡掉落桶与实用孔数保护**：废除原先所有底材混在一起扁平抽取（导致盾牌被海量武器淹没）的做法，改为先按八大部位权重桶抽样（**真盾牌恒占 `10%` + 箭袋/魂匣占 `6%`，副手合计稳定 `16%`**），并提高盾牌滚出 `2~4` 实用孔数及高阶空白打孔胚子的保留率，从 `Lv.1` 普通第一幕起即可稳定刷出有孔/亮金/暗金盾牌。

2. **消除行囊筛选栏重复分类（`#inventoryFilterBar`）**

   * **主手与副手严格正交切分**：移除原先重叠包含盾牌的 `武器/盾` 标签，规范划分为完全互斥的 **`主手武器`**（仅剑/锤/弓弩/法球/图腾杖/刃爪）、**`副手(盾/箭袋/魂匣)`**、**`防具`**、**`首饰`**、**`随从装`**、**`符语底材`** 与 **`暗金/绿/符语`**。

3. **下调过高符文爆率并大幅扩充词缀库与装备变量随机性（`RUNES` & `AFFIX_POOL`）**

   * **符文掉率降频 `~72%` 与高符金字塔陡峭化**：常规小怪符文率由 `3.2%` 降至 **`0.75%`**，常规精英由 `8.5%` 降至 **`2.4%`**，守关魔神降至 **`6.5%`**（女伯爵保留约 `28%` 定向刷符特色而不再满屏泛滥），同时压低 `13#~33#` 中高符 `dropWeight` 权重比，让中高号符文重回暗黑 2 稀缺惊喜感。

   * **扩充至 `64` 条分档词缀、天然基底词缀与真随机蓝/黄/暗金变量**：新增单系高抗（火/电/冰/毒 `28~44%`）、敏捷/精力/体力/黄道全属性、盾牌专属偏折格挡、极昼无法冰冻及多组复合词缀；新增圣骑士盾/魂匣/箭袋/法球/狼头 **天然隐式基底词缀**；重做程序化蓝色魔法装备（支持爆出 **`+3 全技能大宗师`、`4孔珠宝匠偏向/巨鲸盾甲`、`+36~50% MF 吉运圣杯戒`** 且智能过滤器自动防拆保留）；亮金装备升级为 `1,400+` 种按部位定制的哥特名号并享 `22%` 天然 `1~2` 孔；超强底材改为 `+6%~+15%` 随机浮动，暗金全面放开变量区间并支持 **`[★满变]`** 极品鉴定铭刻。

## v48 — 方案 A 暗黑味四维属性全有效化（156力/136敏/120精三大里程碑）与主战场/行囊佣兵总控快切抽屉

1. **实装方案 A 暗黑味四维属性全有效化与三流派一键配点（`getHeroAggregatedStats` & `SanctuaryBuildAndCodex`）**

   * **力量（Strength · 重装与破城）**：每点净力量提升 `+0.9% ED` 与 `+2.5` 基础护甲；总力量达 `156` 激活 **【君主重装统御】**（永久 `+5% 物理减伤 DR`、`+12% 四系全抗`、`+5% 压碎打击 CB`，将施法速度归还精力，解放非重装流派）。

   * **敏捷（Dexterity · 全系暴击与持盾格挡/无盾身法闪避双轨）**：每点净敏捷提供 `+0.12%` 全系致命暴击率（上限 `+32%`）与每 `18` 点 `+1% CB`；防御端自动识别副手——持真盾牌时转化为盾牌格挡率（最高 `75%`），**双持/双手弓杖/挂箭袋或魂匣时自动转化为最高 `28%` 的身法闪避率**；总敏捷达 `136` 激活 **【幻化剑圣】**（`+15% IAS 攻速`、`+8% CB` 且暴击伤害倍率由 `1.45×` 提升至 `1.62×`）。

   * **体力（Vitality）与精力（Energy · 全系急速、魔武附魔与冥思法力护盾）**：体力除 `+4.5` 基础生命（吃 CTA 与橡木乘算）外每 `10` 点提供 `+1% FHR` 硬直恢复；精力新增全系急速（最高 `+25% FCR / +15% IAS`）及武学物理系 **秘法附魔独立增伤（最高 `+38%`）**，总精力达 `120` 常驻激活 **【赫拉迪姆冥思护盾】**（额外 `+10% FCR`，且在法力高于 `15%` 保底施法线时以 `1 伤 : 0.8 蓝` 高效抵消 `22%~32%` 受击伤害）；角色面板同步提供 **`⚡ 够156力余灌体` / `🗡 够136敏余灌体` / `🔮 够120精余灌体`** 三大流派一键配点。

2. **实装主战场舞台底栏佣兵一键总控抽屉、行囊随从快切与换装满箱防丢保护（`#compactMercQuickDrawer` & `switchMercenaryContract`）**

   * **主战场免翻日志直控佣兵**：将舞台下方状态条的随从胶囊升级为实时显示姿态与符语光环的交互按钮（如 `🛡 A2米山[神圣冰冻·无限] 100% ▾`），点击即地展开四幕佣兵改签、三姿态切换、阵亡买活与三件套装备点检条，并在 `❖ 行囊` 穿戴栏底部同步增设四幕随从快切条。

   * **佣兵换装无缝继承与满箱兜底**：切换佣兵时，四幕通用的 **头盔与胸甲 `100%` 原位保留继承**；武器若与新佣兵兼容（如 `A3铁狼 ↔ A5蛮卫` 单手剑）同样原位保留，若不兼容则自动安全退回同域公共大箱子（大箱子满 `160` 格时自动兜底退回随身行囊，零吞装风险）。

## v47 — 全场景先驱角色碑刻重命名、手动顺位调序与多维度一键排序

1. **实装零原生弹窗的碑刻角色重命名系统（`#renameHeroModal` & `ChronicleRuntime.renameCharacterSlot`）**

   * **四处角色入口全覆盖**：在篝火选人大厅右侧档案卡、顶栏先驱名册胶囊、角色面板标题旁（`✎ 改名`）以及存档库弹窗均新增重命名入口；支持在不打断当前出战角色战斗的前提下直接修改后台角色名号。

   * **快捷职能前缀与随机修会名**：内置 `🎲 随机修会名` 以及 `+[开荒]`、`+[速刷]`、`+[红门]`、`去前缀` 一键铭文标签（上限 `18` 字符，支持 `Enter` 保存 / `Esc` 取消与空字符防呆保护），并同步刷新已陨落专家级角色的英灵墓志铭前缀与 IndexedDB 双缓冲存档。

2. **实装角色手动顺位调整与多维度一键排序（`moveCharacterSlot` & `sortCharacterSlots`）**

   * **无损手动调序与置顶**：支持在篝火名册（`▲ / ▼ / ⤒置顶`）、顶栏名册胶囊（`◀ / ▶`）及存档库弹窗随时微调角色顺位，保持当前激活出战槽位零中断。

   * **三维度智能一键排序**：在顶栏名册、篝火大厅与存档库提供 **按等级降序（`等级↓`）**、**按赛季域与软硬核分组（`按域`：纯净开荒 SC/HC → 终局沙盒 SC/HC）** 以及 **按八大主修会归类（`修会`）** 一键排序，已陨落封存的专家级英灵档案自动归置末尾并即时持久化落盘。

## v46 — 方案 B 双轨制（12大五幕古路点直传速刷 + 15层深渊连斩）与四大极简 UI 减法重构

1. **实装方案 B 双轨制：12 大五幕标志性古路点定向速刷 + 15 层深渊连斩远征（`WAYPOINT_HUNT_ZONES` & `ChronicleRuntime`）**

   * **按幕击败魔神永久点亮古路点**：在任意难度击败深渊远征第 1~5 幕守关魔神（`D3` 安达利尔 / `D6` 督瑞尔 / `D9` 墨菲斯托 / `D12` 迪亚波罗 / `D15` 巴尔），自动永久点亮该难度对应幕数的全部古路点（`Lv.88 终局沙盒速测号` 默认三难度五幕全开）。

   * **12 大五幕核心刷宝地标无限直传**：涵盖 `遗忘高塔·女伯爵`（精英符文爆率 `×1.75` + 恐惧钥）、`地下墓穴·安达利尔`、`古代通道·85墓穴`、`神秘避难所·召唤者`（憎恨钥）、`塔·拉夏古墓·督瑞尔`、`崔凡克·高阶议会`、`憎恨囚牢·墨菲斯托`、`火焰之河·地狱熔炉`、`混沌避难所·迪亚波罗`、`痛苦之厅·尼拉塞克`（毁灭钥）、`世界之石要塞·王座`、`世界之石大殿·巴尔`；直传模式下享 `100%` 安全随时入库、**满包自动零损转存共享大箱子无缝续刷**，以及 **一键自动追随恐怖地带（TZ）动态跃迁**。

   * **15 层深渊远征专属连斩红利**：连续深入不回城每层累积 `+6% MF`（最高 `+90% MF`）与 `+2.5%` 经验/金币乘区（最高 `+37.5%`）；连斩达 `9` 层以上时，精英与魔神额外提升 `+18%` 世界之石碎片掉率，守关魔神享 `35%` 概率双倍掉落永恒余烬。

2. **实装四大 UI 极简减法重构（零功能删减 · 100% 保留全部交互节点）**

   * **减法 ① 里程碑驱动渐进解锁（`ProgressiveUiRuntime`）**：`Lv.1` 纯净开荒起步仅呈现 **3 个清爽核心主标签（`⚔ 征战` / `✦ 角色` / `❖ 行囊`）**，首次拾取符文/粉尘/高阶装备或升至 `Lv.6` 时自动点亮 `⚒ 祭坛`；多人难度 `PP`、恐怖地带 `TZ`、多难度切换与破免开关按等级/周目进度平滑浮现，并在右上 `⚙` 抽屉提供 `界面: 渐进极简 / 专家全显` 一键切换。

   * **减法 ② 主战场单行顶栏 + 舞台底栏紧凑 HUD + 默认收起详单抽屉**：全局顶栏收敛为单行紧凑布局；HD-2D / 8-Bit 舞台下方新增单行状态腰带条（血蓝迷你条、随从状态、实时 DPS、当前首领波次与 4 格药水/秒拆开关），将双栏帧进度卡片、怪物抗性词缀列表与战斗日志收纳入默认折叠的 `详单与日志 ▾` 抽屉。

   * **减法 ③ `7 → 4` 高内聚页签合并**：顶栏与底栏主导航由 `7` 项精简为 **`⚔ 征战`、`✦ 角色`、`❖ 行囊`、`⚒ 祭坛`** 四大页签（`📖 圣典` 独立置于顶栏右侧并带 `← 返回征战`）；`Gambit 自动战术 AI` 整合入 `角色` 页底部并提供 **`⚡ 速刷清场 / ⚖ 均衡推进 / 🛡 稳健保命`** 三档一键预设；`异界星盘` 与 `圣杯图鉴 / 幻影码` 整合为 `祭坛` 内嵌子页（完全兼容 `Alt+1~5 / C / W` 快捷键）。

   * **减法 ④ 剔除表面说明长文**：全面精简顶栏、行囊穿戴槽位、护身符矩阵、自动分解过滤器与祭坛子页的括号教程长句，统一转化为 2~5 字利落短标签与悬停 `title` 提示；`v46 + v44` 全部 12 组全生命周期 E2E 测试套件与看门狗审计 `100%` 零异常通过。

## v45 — 动画横向防撕裂重构、VSync 60fps 稳帧管线与全量公式算法技术白皮书

1. **根除角色/魔神立绘横向断层撕裂（`drawSlicedPuppetSprite` & `drawFc8Bit`）**

   * **脚底锚定连续仿射骨骼形变取代水平切条错位**：废除原先将单张立绘在 `36% / 72%`（及 8-Bit `64%` 腰线）横向硬切成 `2~3` 条矩形切片并做不同步整数像素平移与局部拉伸的做法，改用 **以脚底 `(0, 0)` 为锚点的单次连续仿射矩阵（`ctx.transform(scaleX, 0, shearX, scaleY, 0, 0)`）** 呈现蓄力后仰、出招前倾突刺、受击后挫与连续呼吸弹性，斜向长杖、弓弦、刀剑与披风保持 `100%` 完整无撕裂，同时将单角色绘制调用次数压缩 `3` 倍。

2. **消除 GPU `ReadPixels` 阻塞、双时钟拍频抖动与高频 DOM 重排掉帧（`StageBridge` & `Stage8Runtime`）**

   * **剥离逐帧 `Canvas2D ctx.filter` 软件滤镜与 `1.5×` 超采样带宽收敛**：移除全屏背景与角色受击时的 `Canvas2D ctx.filter`（冷铁饱和度/对比度统一由 WebGL GLSL `uGrimMode` 在 GPU 端零开销完成，受击高亮改为硬件加速 `source-atop` 暖白叠层），并将角色阴影与边缘受光离屏画布改为紧凑脏矩形清理（减少约 `75%` 空像素填充）；WebGL 38-Tap 景深/辉光离屏缓冲上限收敛至 `1.5×` 超采样（Retina/4K 屏立省 `64%` 纹理上传带宽，而头顶铭牌与伤害跳字仍以原生 `2.5×` 满物理分辨率锐利叠绘）；篝火大厅全屏开启时自动暂停底层战场重绘。

   * **前台 VSync 锁相固定步长插值 + 后台 Worker 无缝接管 + 战斗 DOM `10Hz` 节流**：前台可见时由单一 `requestAnimationFrame` 主循环统一推进固定步长累加器并输出单调插值因子 $\alpha$（消除 Worker `setInterval` 与显示器刷新率异步抢拍造成的周期性顿挫，并对位移阻尼按真实帧间隔 `dt` 归一化）；切入后台标签页时自动交回 Web Worker 保活；将战斗卡片与顶栏 DOM 的 `innerHTML` 重建节流至 `~10Hz (96ms)`，大幅消除主线程重排与 GC 卡顿。

3. **新增全系统分类公式与算法技术白皮书（`FORMULAS_AND_ALGORITHMS.md`）**

   * 按定点帧与经验升级、四维属性与全局面板聚合、全职业动作帧率断点表、`65:35` 主副专精协同与 `18` 点二阶显化、六大伤害乘区与特效打击、破免 `1/5` 折算与受击减伤链、掉落率/MF 递减/符文权重表及工坊十大合成改造公式等分类建立独立技术基准文档，同步纳入工程源码仓库 `docs/FORMULAS_AND_ALGORITHMS.md`。

## v44 — 纯净双路径建号重构（移除默认高等级演示号）与角色全生命周期闭环加固

1. **移除全部预设高等级演示角色，统一收束为两条物理隔离的建号路径（`ChronicleRuntime` & `SanctuaryBuildAndCodex`）**

   * **零预设角色纯净首屏与历史缓存一次性净化**：移除首次启动自动注入的 `7` 个 `Lv.87~91` 演示角色及每次刷新强制补回缺失职业的 `ensureNewMasteryDemoSlots()` 复活逻辑；针对已有浏览器本地 IndexedDB 缓存增加 `v44CleanRosterMigrated` 一次性无损迁移（自动清理 `7` 个内置演示槽位 ID 并完整保留玩家自建角色）；在 `0` 角色待命态下自动暂停后台 `25fps` 帧循环、隐藏「继续征途」按钮并拦截 `Esc` 误关大厅，确保首屏零报错引导建号。

   * **双入口统一双路径（`Lv.1 纯净零遗产开荒` vs `Lv.88 终局沙盒速测号`）**：篝火选人大厅与顶栏「新建存档槽」弹窗统一收口为两条纯净路径——路径一 **「Lv.1 纯净零遗产开荒 (`pioneer_s1`)」** 以 `0` 金币、`0` 符文、独立空箱与零门槛本命粗制主武 + `2` 孔隐秘皮甲底材从普通难度罗格营地起步（同软/硬核下的多个纯净开荒号彼此共享纯净公共大箱子与备用护身符匣）；路径二 **「Lv.88 终局沙盒速测号 (`standard`)」** 修复此前新建沙盒号未配发主手武器的空手缺陷，按八大修会精准配发满套本命武器 + 副手/圣盾 + 头甲手靴腰带，并按需在沙盒公共箱初始化全套 `33` 件职业绿装、核心暗金与符语打孔底材，与纯净开荒域严格物理隔离。

2. **「创建角色 → 开刷 → 合成 → 存取公共仓库 → 切换角色 → 删除角色」全生命周期断点修复**

   * **公共大箱子双向自由存取与工坊/鉴定/拆解 `100%` 原子落盘**：装备检视面板对公共大箱子内物品新增 **`[取出至随身行囊]`（`data-act="to_bag"`）** 按钮，补齐安全区「随身包 ↔ 公共大箱子」双向流转闭环；修复「凯恩一键全鉴定」、单件卷轴鉴定及离线结算回退分支未即时调用 `syncLedgerScopesAndSave()` 的漏存问题，并修正单件拆解先落盘后加金币/粉尘/铁匠碎块导致切号丢失材料的时序缺陷。

   * **切号瞬态残留彻底隔离与删号全遗产（含 `10×4` 护身符）无损归还**：切换角色（`loadSlotIntoLiveGame`）时自动清空上一角色的护体法盾、奥术炉温、苦修怒气、诅咒/持续伤害、舞台飞行投射物/跳字/光柱、工坊选中宿主指针及巡航驻停横幅；修复篝火大厅内名册卡片 `[删槽]` 按钮回调方法名拼写错误（`renderCampfireSelectorUI`），升级删号逻辑使被删角色穿戴装备、保险匣、安全区高价值随身战利品自动退回同域公共大箱子，且将其 **`10×4` 矩阵中已置入的全部护身符（破免板/火炬/毁灭/基德/技能大板）无损归还同域共享备用护身符匣**；删空最后一位角色或重置纯净赛季无剩余角色时不再强制塞入默认角色，干净退回 `0` 角色篝火大厅。

## v43 — 65:35 双核联动重构：副专精 24 点总池封顶、A/B 支援倾向二选一与 18 点二阶战场显化

1. **主副权重升级为 `65 : 35` 双核联动与无损点数守恒护栏（`SanctuaryBuildAndCodex`）**

   * **副专精总池 `24` 点硬封顶（单槽上限 `Lv.12`）**：4 槽总容量 `48` 点、累计限投 `24` 点，在保留主专精 `100%` 站位、动作帧率与专属资源控制权的前提下，形成「双满核心槽 vs 均衡激活跨界技」的深度加点博弈；旧存档超额副修点数自动无损退回可用技能点池，`+单职技能` 词缀对副专精的折算系数由 `50%` 提升至 `65%`。

   * **全链路防溢出与边界硬护栏（`HoradricDevInspector` 第 8 项实时审计）**：统一收口物理减伤（`≤50%/60%`）、圣盾格挡（`≤75%`）、四系抗性上限（`≤90%`）、压碎打击（`≤95%`）、暴击/穿刺/撕裂（`≤100%`）、跨界急速（`≤55%`，最小脉冲周期 `≥28 Tick` 杜绝零除）及主攻协同乘区上限，内置看门狗实时检定点数守恒与有限数值边界。

2. **全 8 副专精 `A / B` 支援倾向二选一与 `6 点一阶觉醒 → 18 点二阶战场显化`（`SECONDARY_DOCTRINES`）**

   * **16 套正交副修支援倾向（`secDoctrine: 'A' | 'B'`）**：每个副专精均可在角色面板与独立攻略圣典模拟器中一键切换 `A / B` 两种跨界支援倾向，同步改变被动词缀侧重与第 4 槽跨界主动支援技形态（如副修夜帷 `A` 机括哨卫辅 vs `B` 武学影刃辅；副修圣堂 `A` 圣盾庇护辅 vs `B` 狂热审判辅；副修圣骸 `A` 白骨构装辅 vs `B` 瘟疫尸爆辅；副修荒野 `A` 橡木飓风辅 vs `B` 荒野狼群辅）。

   * **`18` 点二阶战场显化（`HD-2D` 与 `FC 8-Bit` 双模式具象化参战）**：副专精累计投入 `≥ 6` 点激活一阶圣契谐振；累计投入 `≥ 18` 点正式在战场上具象化出副职标志性协战实体或法器（包括 **双生协战雷光哨卫塔、夜帷暗影大师幻象、亚瑞特狂战先祖灵、先祖剖尸战旗、双生重装圣骸骨卫、秽血自动引尸魂灯、撒卡兰姆守护双祝锤、狂热十字战纹阵、悬浮苍穹感电雷球、极寒霜星棱镜、赫拉迪姆副星盘、敌阵引力奇点、升华金翼女武神、风暴内视鹰阵、强化橡木极地飓风环与双生荒野狂狼**），全程后台独立结算不抢占主职动作帧，并对击杀自动尸爆等机制加装单 Tick 防递归重入锁。

## v42 — 古典石刻衬线与复古点阵字体重塑、剥离彩色 Emoji 符印与低饱和风化矿物暗黑调色

1. **摒弃现代代码体与无衬线黑体，全面切换古典石刻碑文衬线与纯正街机点阵字体**

   * **`HD-2D` 古典罗马碑刻 + 刻本宋体栈（`drawFloatingPops` / `drawOverheadStatusPlate` / `drawGroundLootBeams` / 篝火铭牌 / 词缀面板）**：彻底移除 `JetBrains Mono`、`PingFang SC`、`Microsoft YaHei`、`Noto Sans SC` 等现代代码/界面黑体，统一升级为 **`Cinzel` / `EB Garamond` / `Cormorant Garamond`（拉丁与罗马石刻数字，支持 `tabular-nums` 等宽对齐）+ `Noto Serif SC` / `Source Han Serif SC` / `Songti SC`（古典刀锋刻本宋体）**，字重由粗黑 `800` 收敛为隽永冷峻的 `600/700` 石刻比例。

   * **`FC 8-Bit` 街机像素数字与纯点阵宋体回退**：纯数字跳字与头顶 `Lv.X` 采用 **`8px / 10px Press Start 2P`** 经典红白机暗黑恶魔城式像素字库；汉字跳字严格锁定 **`12px` 常规字重 `Fusion Pixel 12px Proportional SC`** 并以 `SimSun / Songti SC` 点阵衬线兜底，杜绝任何现代黑体回退。

2. **低饱和风化矿物/古金属调色器与纵向凿刻渐变（`temperCultTextColor`）**

   * **大幅压降荧光饱和度与刺眼亮度**：新增 HSL 暗黑矿物淬炼管线，将原先 `75%~98%` 饱和度、`70%~88%` 明度的荧光黄/亮绿/洋红/亮青色自动淬炼为 **`15%~34%` 低饱和、`43%~67%` 克制明度** 的风化古黄铜（`#b89f6d`）、骸骨灰（`#aba192`）、凝血铁锈（`#ab6f52`）、冷钢灰蓝（`#7e929e`）、古铜绿（`#7a8f6f`）与暗紫晶（`#947b9c`）；`HD-2D` 跳字采用 **上浅下暗双色阶纵向金属碑刻渐变 + 暖黑曜石细描边 + `0.86~0.93` 融入式透明度**，并将跳字基准高度上提以避开头顶等级条，头顶血蓝条同步收敛为凝血暗红（`#8f2929`）与幽邃青金（`#31577d`）。

   * **现代彩色立体 Emoji 净化为全字库通用单色哥特符印（`formatCultBattleText`）**：自动拦截并转换所有会绕过画布调色强制渲染高饱和彩色贴纸的系统 Emoji（如 `💢`、`💣`、`🧪`、`🛡`、`🔥`、`⚡`），统一替换为全古典衬线与点阵字库 100% 原生支持的单色哥特/纹章符印（`†`、`‡`、`❖`、`◆`、`◇`）。

   * **篝火大厅高分屏 DPR 选人点击热区校准**：修复 `campfireHallCanvas` 接入高分屏物理分辨率后，点击坐标重复乘算 `devicePixelRatio` 导致右侧与下沿先驱立牌无法点选的问题，并将点击热区扩展覆盖至完整 7 头身立绘与脚下阶位铭牌。

## v41 — 双区地平线实体地面修复、根除 HD-2D 全屏晃眼闪光、高分屏 DPR 原生锐利跳字与全 64 项技能解剖锚点重构

1. **双区地平线锚定舞台背景与全三战道实体地面踏地修复（`HD-2D` & `FC 8-Bit` 双模式）**

   * **修复宽屏裁切丢失石板地面问题（`drawStageBackdropImage`）**：此前宽屏容器（宽高比 `~4.2:1`）对 `21:9` 背景图做居中纵向裁切时将下半幅石板地面整块裁掉，导致角色悬在背景墙面半空。现重构为 **双区地平线保真投射**：原画上半哥特拱廊/浑天星盘/黑日蚀立面保持自然比例映射至画布 `0..53%`，原画下半透视裂隙石板/砂岩/冻土铁格完整映射至画布 `53%..100%`（占据 `47%` 画幅纵深的完整实体战斗地面），并在墙基折角叠加自然接触暗影。

   * **全统一三战道踏地投影（`projectStagePoint`）**：统一 `HD-2D`、`FC 8-Bit`、跳字、尸骸堆、传送门与地面法阵的唯一坐标投影函数，将 `lane 0 / 1 / 2` 战道脚底严格锚定在石板地面区间（`0.65h / 0.775h / 0.90h`），彻底杜绝任何单位飘在墙面或半空。

2. **彻底清除 `HD-2D` 战斗中的多余全屏闪光与镜头缩放眩晕**

   * **移除五大晃眼频闪源**：删除破免（`BREAK!`）时的全屏 HDR 白紫矩形填充与全屏震动（改为仅在破免怪物胸前绽放局部紫晶碎裂环）；移除高频施法时的 `camZoomPunch` 全画面呼吸抽动缩放与全屏径向扭曲波；将 WebGL GLSL 穹顶丁达尔光束与 `uEmissive` 特效缓冲严格物理隔离（施放闪电或火球绝不再点亮整片天空）；将红门特殊遭遇的全屏红雾遮罩改为克制的四周细暗框。

3. **原生高分屏 `devicePixelRatio` 物理像素渲染与刀锋级锐利跳字（`drawFloatingPops` & `drawOverheadStatusPlate`）**

   * **根治高分屏位图拉伸与小字号无描边发虚**：`stageRenderCanvas`、离屏缓冲与 `campfireHallCanvas` 全面接入 `window.devicePixelRatio`（最高 `2.5×` 物理像素点对点渲染）；`FC 8-Bit` 跳字与头顶 `Lv.X` 严格对齐 `Fusion Pixel 12px` 原生 `12px/14px` 整数像素网格并加四向 `1px` 纯黑硬像素边；`HD-2D` 升级为 `13px/15px` 高字重中西文屏显字体栈配 `3.4px~4.0px` 圆角深黑外廓描边，并支持同帧多段跳字自动垂直防重叠堆叠与真实存活目标坐标吸附。

4. **全 8 修会 × A/B 双路线 × 4 技能槽（64 项技能）解剖级发射/受击坐标与专属特效一一对齐**

   * **真实解剖锚点（`getUnitAnchors`）与远程敌群突进修正**：按每个单位实际渲染身高动态计算法杖/弓弦发射口（`muzzleX/Y`）、胸膛受击中心（`chestY`）、头顶咒印位（`headTopY`）与脚底地面位（`footY`），彻底修复高挑立绘与巨型魔神下「火球从膝盖射出、刀光砍在脚踝」的旧偏移；同步将远程弓手/咒术怪后撤偏移纳入近战突进追踪，杜绝近战先锋在远程怪身前劈空气。

   * **逐技能特效语义校准**：修正苦修【亚瑞特战吼】、夜帷路线B【影散】与荒野路线B【狼熊战躯】此前误落入死灵骷髅诅咒或人形态龙卷风分支的问题；细化苍穹司祭路线B【静电立场 / 极寒冰尖柱·炎爆 / 冰封球·九天陨石】、圣骸【白骨之矛直线贯穿 vs 噬魂弧线追猎 vs 剧毒新星 vs 秽血地面尸爆】、司辰【以太满载超载激光洪流 vs 双螺旋星轨 vs 视界引力黑洞 vs 三束棱镜坍缩】、圣堂【奉献圣地贴地燃烧 vs 热诚五连圣剑 vs 神圣盾击震晕环 vs 天堂之拳垂直天雷】、夜帷【5塔实时青色电弧齐射 + 爆震簇弹 + 飞镖 + 脚底聚能电网】、朔风【5箭扇面多重箭 vs 裂变雷标放射电弧 vs 四重充能雷矛】与荒野【贴地龙卷风 vs 脚底裂地火山喷发 vs 狼神四爪撕裂 vs 熊神裂地重拍】。

## v40 — 原生 WebGL GLSL 光学移轴景深着色器、动态点光源受光/斜切长影接地与 HDR 体积法术粒子引擎

1. **原生 WebGL GLSL 后处理光学箱庭管线（彻底终结 2D 扁平页游质感）**

   * **双离屏帧缓冲（`Scene + HDR Emissive`）与 GPU GLSL 片元着色器**：将 `HD-2D` 战场与篝火选人大厅升级为真 GPU 后处理管线，由 GLSL 逐像素实时计算 **12-Tap 泊松圆盘光学移轴散景景深（`Tilt-Shift Optical Bokeh`，远景哥特拱顶与近景石沿奶油虚化、中景战场锐利聚焦）**、**体积斜射丁达尔冷光束（`Crepuscular God-Rays`）**、**线性光照空间多尺度 HDR 辉光溢出（`Multi-Radius HDR Bloom`）**、**重击屏幕空间径向折射冲击波与微色散（`Screen-Space Shockwave Refraction`）** 以及 **ACES Filmic 冷铁电影级高反差色调映射与银盐胶片颗粒**；头顶等级血蓝条与伤害跳字置于着色器之后独立叠层，保持 100% 锐利可读。

   * **宽银幕高画幅视口与双立绘材质一键切换（`#btnToggleHd2dSpriteStyle`）**：将舞台视口拔高至 `288px` 宽银幕景深比例，加入微呼吸动态推拉镜头与重击 `Zoom Punch`；舞台顶栏新增 **「⚔ 立绘: 暗黑冷铁写实 / 八方高精像素」** 一键切换，既可呈现雕塑级受光写实暗黑立绘，也可一键切换为《八方旅人》原汁原味的「锐利暗黑像素小人立于次世代 WebGL 3D 光学景深与 HDR 辉光箱庭」质感。

2. **告别「纸片人互戳」：动态点光源边缘受光（`Rim-Light`）、真实轮廓斜切长影与潮湿石板倒影**

   * **实时动态点光源系统与盔甲金属边缘光**：每帧汇总章节火盆/晶簇、飞行法术、近战刀弧、爆装光柱与魔神法阵的实时点光源坐标与色温；离屏对角色施加 **冷峻明暗法（Chiaroscuro）背光面体积压暗与靴底接触遮蔽（`Contact AO`）**，并在角色朝向最近火光或法术的一侧实时镀上 **2px 高反差彩色金属边缘光（`Dynamic Rim-Lighting`）**。

   * **真实轮廓透视斜切长影与湿石平面倒影**：废除原先脚底黑色圆圈贴图，将每个英雄、随从、召唤物与巨型魔神的真实立绘剪影按主光源方向做 **透视斜切投射长影（`Skewed Silhouette Cast Shadow`）** 铺展于石板之上，同时在潮湿石板地面投下角色微倒影与法术彩色高光反射池。

3. **多层次 HDR 体积法术与 400 粒子物理碰撞特效引擎**

   * **分叉电浆闪电链、3D 旋转奥术法阵与收尖新月刀弧丝带**：重构八大修会 `HD-2D` 技能演出——电系与天堂之拳迸发 **递归分叉白炽 HDR 电浆闪电链**；施法蓄力脚下展开 **《八方旅人》式 3D 透视双层旋转几何星环与冲天光丝**；近战流派挥出 **白炽刃沿渐变收尖新月刀弧丝带**，重击瞬间触发屏幕空间折射冲击波并迸射带重力与地面弹跳的 **物理金属火花与余烬粒子池**；远程火球、陨石、冰封球、骨矛与穿刺排箭全程拖曳体积 HDR 彗星光尾并实时照亮沿途潮湿石板。

## v39 — 攻略圣典 56 种双职阶位 8×8 全景速查矩阵与五幕战场冷峻邪典建筑视差重铸

1. **攻略 Wiki 与内置圣典 56 种双职阶位完整速查矩阵（`A+B ≠ B+A`）**

   * **8×8 全景交叉矩阵与 56 阶位圣契详表双视图（`perpetual_dusk_wiki.html`）**：在独立攻略圣典第二章新增完整的 **「56 种主副非对称双职晋升阶位速查矩阵」**，纵列对应 70% 主修阶位（直显固定性别 `♂男 / ♀女`），横列对应 30% 辅修阶位；支持在 **「▦ 8×8 全景交叉矩阵（直观对比正反向主副异构阶位）」** 与 **「☰ 56 阶位圣契完整详表（展开全部 56 枚圣契机制全文）」** 之间一键切换。

   * **点击即载入模拟器、多维筛选与圣典同步**：支持按 `♂ 男性主修 (28)`、`♀ 女性主修 (28)`、八大主修修会或关键词（如 `星渊破法者`、`苍白审讯官`、`压碎`、`尸爆`）即时过滤并接入顶部全局检索；点击矩阵或详表中的任意一格即可直接将该主副组合载入 70/30 构筑模拟器。游戏内置圣典 `[K]` 第 3 页亦同步嵌入可点击切换的 **8×8 双职阶位全景速查表**。

2. **五幕战场背景冷峻邪典建筑重铸与动态前景视差细节（`StageBridge`）**

   * **全五幕 `21:9` 双模式冷峻邪典建筑全景重绘**：重铸 `HD-2D`（`864×344`）与 `FC 8-Bit`（`672×268`）共 10 幅五幕战场建筑底图——第一幕 **鲜血修道院残垣**（尖拱飞扶壁、悬链铁审讯吊笼、滴蜡骸骨壁龛与殉道石像）、第二幕 **鲁·高因异端星象骸骨古墓**（万骨壁龛回廊、悬垂蚀刻青铜浑天仪与血槽砂岩）、第三幕 **库拉斯特腐化血祭大圣堂**（枯藤缠绕黑石神庙、泣血炽天使金浮雕与骸骨图腾挂饰）、第四幕 **混沌硫磺骸骨大教堂**（肋骨巨柱、黑铁荆棘尖拱、悬链火香炉与玄武岩法阵）、第五幕 **亚瑞特日蚀冻土与世界之石要塞**（日蚀黑太阳、铁链束缚先祖巨像与暗红世界之石晶簇穿刺城垛）。

   * **五幕专属程序化建筑前景视差与环境微动态（`drawCultArchitecturalOverlay`）**：在 `HD-2D` 与 `FC 8-Bit` 双模式下逐幕叠加动态前景建筑细节——修道院微摆铁吊笼剪影与斜向冷雨、古墓青铜星环铅锤摆动与苍白骨灰浮尘、血祭堂垂藤图腾与贴地腐沼冷雾、骸骨大教堂黑铁荆棘拱角与法阵暗火余烬、日蚀冻土暴雪灰烬与世界之石暗红晶簇折射脉动。

## v38 — 冷峻教会与异端双职阶位命名重构、4女4男固定宿命阵容、六尊守关魔神邪典重铸与大箱子词缀一键高亮

1. **冷峻教会与异端阶位命名体系重构（8 大基础修会 + 56 种主副异构双职阶位）**

   * **八大修会基础阶位正名**：告别此前直白的技能机制拼接名，全面重铸为暗黑教会与异端隐修阶位——**【苍穹司祭】**（原雷暴元素）、**【圣骸炼金师】**（原死灵构装）、**【司辰秘术师】**（原秘术学者）、**【荆棘苦修者】**（原苦修狂战）、**【圣堂裁决官】**（原圣盾祝锤）、**【夜帷刺客】**（原影武陷阱）、**【朔风游侠】**（原游侠猎手）与 **【荒野古祭司】**（原荒野德鲁伊）。

   * **56 种主副非对称（`A+B ≠ B+A`）专属双职阶位与圣契正名**：新增 `DUAL_CLASS_TITLES` 完整映射表，令每一种 `70%主修 + 30%辅修` 组合晋升为唯一双职阶位名（如司祭+司辰晋升 **【星渊破法者】**、司辰+司祭晋升 **【天体坍缩使】**、圣堂+圣骸晋升 **【苍白审讯官】**、圣堂+夜帷晋升 **【灰烬猎巫人】**、夜帷+圣骸晋升 **【尸骸织影者】** 等 56 项不重名阶位），同步肃清全部 56 枚双专精基石圣契中的口语化括号俗称，并在篝火大厅、顶部名册、角色碑刻 `[C]`、内置圣典 `[K]` 与独立攻略 Wiki 全面贯通。

2. **固定 4 女 / 4 男宿命角色阵容与双模式立绘校准**

   * **4 女 4 男阵容锁定与徽标直显**：严格固定 **【司辰秘术师（♀女）】【圣堂裁决官（♀女）】【夜帷刺客（♀女）】【朔风游侠（♀女）】** 为四位冷峻女性先驱，固定 **【苍穹司祭（♂男）】【圣骸炼金师（♂男）】【荆棘苦修者（♂男）】【荒野古祭司（♂男）】** 为四位冷峻男性先驱；重新生成苍穹司祭（男）、司辰秘术师（女）、圣堂裁决官（女）与夜帷刺客（女）的 `HD-2D` 与 `FC 8-Bit` 双模式 7 头身邪典写实立绘，并校准全部预设先驱名号与篝火选人默认名号。

3. **六尊守关魔神冷峻邪典巨型压迫立绘重铸与大箱子核心词缀一键高亮筛选栏**

   * **安达利尔至巴尔 + 堕天衣卒尔全量邪典巨兽化**：全面淘汰旧版 Q 版魔神形象，重铸 **痛楚女王·安达利尔、痛苦领主·督瑞尔、憎恨枢机·墨菲斯托、恐惧魔神·迪亚波罗、毁灭之主·巴尔、堕天炽天使·衣卒尔**（以及秘密母牛关邪典铁戟牛魔、荒野枯木怨灵图腾）的双模式高精细无底座立绘；舞台渲染层将守关魔神拔升至 `1.6×` 巨型压迫身高，并在脚下叠加 **深渊暗血蚀刻压迫法阵与黑雾地影**。

   * **大箱子核心词缀一键高亮与多词缀复合寻猎栏（`#vaultAffixHighlightBar`）**：在仓库/行囊检索栏下方新增 **「⚡施法FCR / ⚔攻速IAS / 👑技能等级 / 🔨压碎CB / 🩸暴击撕裂 / 🛡全抗单抗 / 🌩破抗光环 / 🍀寻宝MF / ★LP多孔」** 九大核心词缀一键点选胶囊（支持多词缀同时点选求交集，如 `FCR + 技能` 寻猎 2/20 法系神装、`IAS + 压碎CB` 寻猎红门弑神装），支持 **「✨ 高亮浮现（命中装备金框发光并置顶高亮对应词缀数值、未命中暗化）」** 与 **「🎯 仅显命中」** 双模式一键切换。

## v37 — 全息自动推图进度导航、六页分卷大箱子宝库与冷峻邪典写实立绘及骨骼切片动画

1. **全息远征推进指引与自动推图实时进度仪表盘（`#expeditionAutoGuideStrip`）**

   * **双轨实时推进进度条（25fps 逐帧驱动）**：在远征石碑顶部新增「五幕总远征进度（`D0→D15` 巴尔）」与「本层自动跳层清剿进度（已完成波次 + 当前波怪物实时损血百分比）」双进度条，并实时预告距离下一个安全古路点（`D2/D5/D8/D11/D14`）与本幕守关魔神（`D3/D6/D9/D12/D15`）的剩余层数。

   * **巡航状态机可视化与一键破阻操作**：明确区分并高亮显示 `▶ 智能自动推图中`、`★ 全自动推图中`、`✦ 斩首速推中`、`⏸ 岔路抉择驻停`、`⏸ 魔神殿门前驻停`、`⏸ 古路点入库决策`、`⏸ 满包保护驻停` 与 `○ 手动驻留刷宝` 八种实时状态，并内嵌 **「▶ 自动择优突破此岔路」「⚔ 立即踏入讨伐魔神」「🏛 100%完美入库回营」「▶ 一键开启全自动推图」** 快捷按钮，零迷茫推进。

2. **赫拉迪姆六页分类大箱子宝库与沉浸式战利品赏玩系统（`Stash Vault 2.0`）**

   * **六页分类共享大箱子页签与藏品总览**：永久箱新增 **「🏛 全部宝库 / 🏆 传世暗金 / 🌿 职业绿装套 / 📜 符语&底材 / 🔶 手工橙&亮金 / 🔒 镇库&★LP」** 六大分卷页签与实时藏品统计横幅（直显暗金数、绿装集齐套数、符语数、★LP 潜能数与 `✨新战利品` 标记），支持 **「🔒 一键锁暗金/绿/符语」** 批量保护珍品。

   * **博物架大图标网格 / 词缀详列卡双视图与同部位并排对比**：支持一键切换 **「▦ 战利品博物架（4列品质光晕大图标+孔位圆点+核心词条）」** 与 **「☰ 词缀详列卡（免点开直接预览前 3 条核心词缀 + 单卡快捷锁 🔒）」**；详情检视器新增 **「◀ 上一件 / 下一件 ▶」** 连续翻阅条，以及 **「⇄ 同部位已穿戴装备词缀与净属性/帧率并排对比卡」**。

3. **冷峻写实邪典（Grimdark Cult）双模式美术重铸与程序化骨骼切片/动态配饰动画（`StageBridge`）**

   * **告别可爱 Q 版，全面重铸 48 项冷峻写实邪典立绘**：全 8 专精英雄、4 幕契约随从、狼人/巨熊真身变形、钢铁石魔、女武神、骷髅卫士、狂狼/灰熊及五大主力恶魔兵种，在 `HD-2D` 模式下重铸为 **7 头身《暗黑 1/2》+《渎神 Blasphemous》+ John Blanche 冷铁高反差写实邪典插画风**，在 `FC 8-Bit` 模式下同步重铸为 **《恶魔城 3》硬派高对比暗黑像素风**（总资产维持 150 项高压缩无底座 WebP）。

   * **Nano Banana 底图 + Canvas/SVG 级三段骨骼切片与动态配饰复合动画**：`HD-2D` 模式对单张立绘实时执行 **头肩/胸武/下摆三段式网格切片相位呼吸、蓄力后仰与挥砍前突剪切**，叠加程序化矢量 **《八方旅人》双层旋转几何 Boost 星环、随风飘动的残破圣带披风、金属挥砍寒芒弧、受击 Break 碎晶** 以及可一键切换的 **「🎨 冷峻邪典 Cult 移轴暗角胶片滤镜」**；`FC 8-Bit` 模式严格采用 **整数像素上下半身 8fps 抽帧错位呼吸与像素块刀芒残影**，零亚像素模糊。

## v36 — 全局技能树与伤害管线审计修复、16 流派毕业暗金补完、八大职业专属套装实装与赫拉迪姆方块公式校准

1. **专精技能树协同算法与装备伤害结算管线全局审计修复（10 项核心校准）**

   * **路线 B 伤害属性与破免板自适应对齐（`getHeroAggregatedStats`）**：修复原先角色聚合面板读取主专精默认系别而非 `getActiveDamageProfile()` 的问题；现在游侠路线 B（泰坦雷标→闪电/`破电免板`）、德鲁伊路线 B（狼熊变形→物理/`破物免板`）、女巫路线 B（凛冬陨火→冰火双系取低抗/`破冰火板`）与圣骑路线 B（热诚盾击→物理神圣/`破物免板`）的面板主属性、破免负向代价与实战抗性结算 100% 对齐。

   * **职业技能词缀隔离与护身符技能解耦（`getEffectiveHeroSkillBonus`）**：将背包技能大板/本命地狱火炬提供的 `charm_skills` 与法师专属装备上的 `+法师技能等级（sorceress_skills）` 解耦，杜绝非奥术/元素专精穿戴眼球、脾气棒或塔·拉夏部件异常吃满法师专属技能加成的跨职业串味问题。

   * **双专精基石协同倍率面板与实战 1:1 统一**：补齐实战 `executeHeroSkill` 中二阶基石觉醒后的 `1 + secTotal × 0.008` 副系投入点乘区，与角色页 `[C]` 协同倍率读数完全一致；同时令 `+所有技能` 按比例真实放大槽位 0/1 战术技能（护盾厚度、诅咒穿透/时长、静电削血与剧毒/奉献基础等级）。

   * **主角光环装备生效、机关/构装统御联动与真盾格挡校验**：修复主角自身穿戴赋予【信念灵气】（如荒野万兽 4 件套）或【冥思灵气】（如万兽古树魂匣）此前仅检索随从/铁魔而未检索主角本体的遗漏；赋予机关哨卫刺客（路线 A）、死灵构装与极地元素德主攻技能对 `召唤构装与兽群统御` 词缀的正向协同收益；修正副手穿戴箭袋/图腾魂匣或空手时误获盾牌格挡率的问题（现严格限定 `subType === 'shield'` 真盾生效），并加入高精力/高增强伤害平滑递减与伤害有限值安全钳制。

2. **全 8 专精 × A/B 16 构筑专属毕业暗金与精华底材补完**

   * 新增新底材 **【太古铁木兽神杖】**（`elder_feral_staff`，狼熊变形重武）及五大流派定向毕业暗金：**【死亡之网·破毒白骨魔杖】**（死灵瘟疫毒爆/白骨专武，`-24~30% 敌抗`）、**【碧玉雷光机括爪】**（影武路线 A 机关亡者哨卫专武，`+3 全技 / +35% IAS / +55~75% 哨卫统御 / -15~20% 敌电抗`）、**【太古碎骨者·狂狼巨熊神杖】**（德鲁伊路线 B 狼熊变形专武，`+50% IAS / +45~50% 压碎 CB / +30~40% 沸血狂怒`）、**【青色忿怒·圣堂星辰神剑】**（圣骑路线 B 热诚盾击/狂战神剑）与 **【夜翼面纱·极寒陨火冠】**（女巫路线 B 凛冬冰火/极地风德神冠）。

3. **八大职业专属绿色套装全量实装（8 套 33 件 · 1 专精 1 本命套装 · A/B 双路线兼容）**

   * 在原有三套基础上新增死灵 **【塔格奥的化身】**、秘术 **【佐敦·库勒的星界秘典】**、苦修 **【不朽之王的苦修意志】**、圣骑 **【格瑞斯华尔德的圣光救赎】** 与影武 **【娜塔亚的暗影非难】** 五大 4 件套，并同步升级女巫 **【塔·拉夏的外袍（5件）】**、游侠 **【暮光猎神之羽（4件）】** 与德鲁伊 **【荒野万兽古契（4件）】** 的双流派兼容词条。

   * 全部 8 套 33 件绿装完整接入野外/离线 TC 掉落池、基德盲赌池、工坊第 6 页 **「同套绿装定向转换祭坛」**、满套 **「舞台赫拉迪姆金光圣环」**、多套 `2+2` 混搭状态并列显示，并在内置圣典 `[K]` 与独立攻略 Wiki 同步上线 **「八大职业专属绿装套（33件）」** 实时图鉴。

4. **赫拉迪姆方块、工坊与原地铁匠台全合成公式边界审计修复**

   * **打孔边界防呆（`maxSoc=0` 与已腐化拦截）**：在方块 `1d6` 随机打孔与拉苏克任务打孔入口增加无孔部位（项链/戒指/腰带/手套/战靴 `maxSoc=0`）及已腐化装备前置拦截，杜绝误扣永恒余烬、打孔券或符文粉尘。

   * **在穿装备一键镶嵌符文之语原子预检（`executeAutoFillRuneword`）**：修复低等级角色对身上已穿戴多孔装备点「一键镶嵌高阶符文之语」时，前置低号符文静默镶入后再因末颗高号符文等级不足中断、导致底材半废与符文白扣的隐患，改为镶嵌前一次性预检整串符文最高穿戴等级。

   * **手工施法橙链赌博蓝链 `ilvl` 同步、快捷穿戴门槛校验与底材升阶扩充**：修复 `executeCraftCasterAmulet` 未读取基德赌博蓝链 `lastBlueAmuletIlvl` 及漏初始化 `socketedJewels` 的问题；为工坊手工橙装「一键穿戴」补齐 `checkCanEquipToTarget` 等级/属性校验；扩充方块精华底材升阶配方覆盖连枷→太古兽神杖、天空之灵→太古鹿角兽灵冠、符文爪→凤凰裂空战爪、古树魂匣→拉斯玛构装魂炉与大院长弓→九头蛇弓；优化 FP 锁前/锁后词缀 1:1 保真与工坊凝练三钥/护身符鉴定即时持久化。

## v35 — 全八专精×双流派（16 构筑）远程/近战站位、狼熊变形立绘、四维机动赛道与技能机制正交校准

1. **16 流派战场阵型几何重构、平滑位移插值与三战道防重叠分流（`StageBridge`）**

   * **近战职业远程流派归位**：影武陷阱路线 A（**机关亡者哨卫**）固定于 5 座哨卫塔后方的安全后排阵位（`x=2.05`），全程零近战突进；圣盾祝锤路线 A（**撒卡兰姆祝锤**）镇守中场神圣螺旋阵位（`x=3.68`），祝福之锤严格围绕圣骑士实时透视坐标公转横扫敌阵，单体点杀替换为远程天雷【天堂之拳·圣光裁决】，不再误冲前排肉搏。

   * **远程/召唤职业近战流派真身变形与侧翼合围**：荒野德鲁伊路线 B（**太古狼熊变形王**）冲入前排先锋阵位（`x≈5.90~6.72`），并新增 Nano Banana 双模式（`HD-2D` + `FC 8-Bit`）无底座 **狂怒双足狼人（`druid_werewolf`）** 与 **披甲巨熊战神（`druid_werebear`）** 真身变形精灵（群攻化狼撕裂、单点与号令化熊碎颅）；当主角处于前排主战道（`lane 1`）时，近战随从（米山/科力克）与召唤灰熊、狂狼自动分列至上下侧翼战道（`lane 0 / lane 2`），橡木智者灵体跟进中场（`x=4.38`），彻底消除同道叠罗汉。

   * **平滑位移与实时锚点同步**：引入 `smoothHeroX` 帧间阻尼插值（标枪亚马逊路线 B 平时中排 `x=2.90` 投掷裂变雷标，单体【充能一击】平滑突刺首领后自然回撤），且护体雷盾、飓风冰甲、野性嗜血环、影散迷雾、武学聚气球与敌方远程弹道全部实时锚定主角当前透视坐标。

2. **四维正交机动赛道校准（`getMobilityProfile` 告别专精硬编码串味）**

   * 修复原先按主专精名称硬编码机动赛道导致「机关亡者哨卫误挂 `🗡暗影切后排`」以及「狼熊变形德鲁伊 / 狂热盾击圣骑误入远程风筝推条赛道」的问题，改为严格按 **当前激活流派（16 种 A/B 构筑）+ 穿戴装备** 动态判定四维赛道：

     * **空间折跃赛道（`✦法系传送 / 谜团折跃 / 聚气TP`）**：雷暴/冰火女巫、星轨/奇点秘术天生拥有，其余流派穿戴《谜团》或副手聚气杖激活。

     * **远程阵地风筝赛道（`⚙机关疾风风筝 / 🛡圣阵行军风筝 / 🏹高跑穿刺风筝 / ⚡雷标游猎风筝 / 🌪风暴高跑风筝 / ☠骨灵游走风筝`）**：严格限定于远程/陷阱/召唤/中场法阵流派，开波拉开初始交战距离令近战敌人附加负向追击空帧。

     * **近战先锋破阵赛道（`⚔狂战破阵顺劈 / 🐾狂兽破阵扑杀 / 🛡圣剑破阵冲锋`）**：严格限定于苦修狂战 A/B、狂热圣剑盾击圣骑 B 与太古狼熊变形德鲁伊 B，击杀溢出伤害按高跑比例顺劈余敌并跨波蓄势（穿高跑鞋的远程法师绝不再误触发近战顺劈）。

     * **武学暗影突袭赛道（`🗡暗影切后排`）**：严格限定于凤凰武学影刃刺客（路线 B）或穿戴暗影突袭装备的近战先锋流派，越过侍从直锁首领打出 `2.15×` 破甲背刺。

3. **全八专精 A/B 流派技能组、攻速/施法档位与战斗卡资源条彻底解耦**

   * **影武刺客 A/B 纯化**：路线 A（机关亡者哨卫）4 技能全远程化（`布设雷光亡者哨卫` + 新增远程簇炸特效 `vfx_fire_blast_trap` 的 `火焰爆震·全塔超载` + `魔影飞镖·刃之怒` + `电能守卫·聚能电阱`），采用暗黑 2 正统 IAS 机关布设帧率，战斗卡显示 `[影武·机关哨卫]` 与 `⚙ 雷光亡者哨卫 / 爆震超载充能`；路线 B（凤凰武学影刃）切换为 `影散·速度爆发` + `三球终结·双龙爪爆` + `凤凰炎雷风暴爪` + `双龙爪·虎击双吸爪`，场上零哨卫塔，战斗卡显示 `[影武·凤凰武学]` 与 `🗡 武学聚气球 / 影散疾风护体`。

   * **圣骑、女巫与德鲁伊 A/B 解耦**：圣骑路线 A 单点改为远程神圣天雷【天堂之拳·圣光裁决】（新增双模式特效 `vfx_fist_of_heavens`），路线 B 近战移除环绕祝锤并保留每 3 击必中【神圣盾击 CB】；女巫路线 B（凛冬陨火使）由闪电 `117%/194%` 档位修正为标准冰火 `63%/105%/200% FCR` 档位；德鲁伊路线 B 起手技切换为【野性狂暴·狼熊战躯】（野性厚皮护盾 + 额外嗜血偷命，不再在狼人身上套人形态飓风冰甲）。

   * **角色面板 `[C]` 与攻略圣典 Wiki 同步**：切换 A/B 流派时即时清理跨流派残留状态并重算动作帧，角色页技能树与独立 Wiki 70/30 模拟器新增流派战场站位、专属机动赛道、帧率驱动轴及全部 150 项双模式美术图标预览。

## v34 — 第三批双模式召唤物/构装体无底座形象与八专精法术/技能特效全量实装

1. **八类召唤物、自然图腾、机关哨卫、骸骨尸堆与赫拉迪姆传送门双模式（`HD-2D` + `FC 8-Bit`）无底座精灵（16 组）**

   * 新增并精修 **金甲女武神先锋**（`sum_valkyrie`）、**荒野巨型灰熊**（`sum_grizzly`）、**荒野狂狼灵兽**（`sum_dire_wolf`）、**橡木智者悬浮自然灵体**（`sum_oak_sage`）、**雷光与亡者机关哨卫塔**（`sum_sentry_turret`）、**冥骨骷髅构装卫士**（`sum_bone_warrior`）、**深渊骸骨尸骸堆**（`sum_corpse_pile`）与 **赫拉迪姆/红门时空传送门**（`sum_mystic_portal`）的 `HD-2D 暗黑彩绘` 与 `FC 8-Bit 整数像素` 无底座透明精灵。

   * 全面纳入双画布纵深编队渲染（`buildSnapshot`）：主/副修死灵、游侠、德鲁伊与影武时，召唤物与 5 座机关哨卫塔按三战道纵深自动排布并同步出招突进，悬浮橡木灵体具备正弦呼吸漂浮演出，且默认隐藏次级召唤物头顶血蓝牌以避免遮挡主战视野。

2. **十六类法术、元素弹道、常驻领域、环绕祝锤与近战刀弧双模式技能特效图集（32 枚）**

   * 基于纯黑底色光晕解混与双底色质检管线，实装覆盖全部 8 专精 × A/B 双流派、8 项副专精跨界支援技、A1/A3 随从弹道以及敌方远程/诅咒弹道的透明发光 VFX：**苍蓝连锁闪电弧、凛冬冰封球、九天陨火流星、雷云静电护盾环、惨白噬魂骨矛、剧毒新星与秽血尸爆、深渊死灵诅咒魔印、赫拉迪姆视界引力黑洞、狂战沸血新月刀弧、亚瑞特旋风刃环、撒卡兰姆螺旋祝福之锤、奉献圣地天罚十字阵、凤凰双龙爪聚气爆、魔影飞镖手里剑、黄金穿刺排箭与裂变雷标、极地龙卷风涡流**。

   * 淘汰原有的简易线条、方块哨卫与矩形祝锤：圣骑 `1~7` 柄祝福之锤沿椭圆螺旋真实自旋公转，游侠高空箭雨、圣骑奉献圣火、秘术时空缓速阵、女巫雷云护盾、德鲁伊飓风冰甲及头顶死灵诅咒均切换为动态透明特效贴图；同时接入角色页 `[C]` 主副专精技能卡、战术链 `[A]` Gambit 规则行与独立攻略 Wiki 构筑模拟器，随 `[G]` 实时切换彩绘/像素图标。

3. **全库 142 项双模式美术资产高倍率轻量化封装**

   * 第三批新增 48 项召唤物与发光特效经视网膜尺寸校准与 WebP 压缩后，内嵌体积增量仅约 `249 KB`（包含全部 **142 项**双模式场景、角色、随从、怪物、魔神、召唤物、装备图标与法术特效的单文件主游戏 HTML 约 `2.21 MB`，完整 `.zip` 源码与三批独立 `.webp` 美术工程包约 `3.06 MB`）。

## v33 — 第二批双模式怪物/五幕魔神 Q 版无底座形象与全部位圣物装备图标实装

1. **五大战术兵种怪物、秘密奶牛与五幕/红门守关魔神双模式（`HD-2D` + `FC 8-Bit`）形象全覆盖**

   * 使用 Nano Banana 生成并精修 **24 组无脚垫八方旅人风暗黑 Q 版恶魔与魔神透明精灵**：涵盖 **重装狂暴牛头怪**（`melee_bruiser`）、**腐化骸骨神射手**（`ranged_archer`）、**幽冥穿透电鬼**（`ranged_caster`）、**混沌遗忘咒术骑士**（`hexer_curser`）、**深渊剧毒疫魔**（`dot_inflictor`）、**地狱长戟狂牛/牛魔王**（`isCow`），以及 **安达利尔、督瑞尔、墨菲斯托、迪亚波罗、巴尔** 与 **红门堕落天使衣卒尔**，在双画布中按敌方阵营自动朝左对阵并按普通/精英/首领阶梯比例渲染。

2. **16 类细分装备部位、暗金符语、地狱火炬与高号符文双模式圣物图标（32 枚）**

   * 实装覆盖 **符文幻化剑、神弓雷标、次元法球、无形巨长斧、谐角军帽、执政官谜团甲、撒卡兰姆圣盾、法师护手、战神重靴、蛛网腰带、马拉项链、乔丹指环、刺客双爪、格里风权冠、地狱火炬、高号符文石** 的 `HD-2D 暗黑彩绘` 与 `FC 8-Bit 像素` 双风格透明图标。

   * 全面接入行囊页 **13 装备槽位**（空槽呈现半透明暗纹底标，穿戴后点亮品质边框）、**随身包与公共箱装备卡片**、**暗黑对称物品检视器大图标展示位**、**20#+ 高号符文抽屉** 以及 **独立攻略 Wiki 军械库图鉴**，按 `[G]` 切换主题时所有装备图标同步实时切换像素/彩绘形态。

3. **全套 94 项双模式美术资产轻量化控制**

   * 第二批新增 56 项透明精灵与图标经高倍率 WebP 压缩后内嵌增量仅约 `201 KB`（单文件游戏 HTML 总大小控制在约 `1.88 MB`，完整 `.zip` 源码与双批美术工程包控制在约 `1.9 MB`）。

## v32 — 八方旅人风年轻 Q 版无底座角色重绘、核心篝火双模式模型与源码包高倍压缩

1. **八方旅人风（2.5\~3 头身 Q 版）年轻男女角色重绘与去脚垫精修**

   * 重新生成全部 **8 大主专精先驱、4 幕契约随从与钢铁石魔** 的 `HD-2D` 与 `FC 8-Bit` 双模式角色形象：彻底移除脚下厚重石座脚垫（改为自然脚底接地软影），全面切换为参考《八方旅人》的 **2.5\~3 头身年轻男女 Q 版暗黑奇幻造型**，并针对发光武器（祝福战锤、星轨法球、翡翠图腾杖）实装半透明光晕解混去白边。

2. **篝火选人大厅中央核心篝火双模式模型替换**

   * 淘汰篝火选人大厅中央原有的简易线条矢量火堆，新增 Nano Banana 生成的 **`HD-2D` 哥特石圈焦木篝火** 与 **`FC 8-Bit` 像素石圈篝火** 透明模型，配合呼吸火光缩放与上升火星粒子实时渲染。

3. **美术图集高倍率 WebP 压缩（源码包体积缩减 95%+）**

   * 清理 TypeScript 源码仓库 `assets/` 中原先未压缩的 `33 MB` 大尺寸原始 PNG，统一采用按实际视网膜渲染分辨率校准的高效率透明 WebP 封装：游戏内嵌 38 项双模式美术总负载压降至约 `421 KB`（单文件 HTML 由 `2.10 MB` 降至约 `1.59 MB`），完整 `.zip` 源码工程包由 **`33.57 MB` 大幅压降至约 `1.4 MB`**。

## v31 — 八专精双流派非对称协同倍率矩阵与第一批 Nano Banana 双模式场景/英雄/随从美术实装

1. **8 主专精 × A/B 双流派 × 8 副专精「非对称群体 / 单体协同倍率矩阵」**

   * 废除全职业共用的固定 `0.032 / 0.036 / 0.016` 协同常数，按暗黑流派定位实装 **16 套主专精流派协同曲线 + 8 套副专精跨界被动增幅斜率**，并在游戏内角色加点页 `[C]` 衍生面板、技能节点描述与独立攻略 Wiki 模拟器中 1:1 实时同步。

   * 不同专精与路线呈现鲜明分化：如雷暴路线 A 拥有高斜率电系双向互协、死灵路线 B（剧毒尸爆）与圣骑路线 A（螺旋祝锤）侧重广域群体倍率、苦修路线 B（舍身狂暴）与圣骑路线 B（必中盾击）及影武路线 B（双爪五连踢）则拥有极高的单体弑神处决斜率。

2. **第一批 Nano Banana 双模式（`FC 8-Bit` + `HD-2D`）核心舞台场景与英雄 / 随从美术实装**

   * **五幕深渊宽幅战场底图（10 幅）**：按第 1 幕修女院墓园荒原、第 2 幕鲁高因荒漠古墓、第 3 幕库拉斯特雨林神庙、第 4 幕混沌避难所熔岩圣堂（含终局红门）、第 5 幕亚瑞特雪山世界之石大殿，实装 `HD-2D 暗黑剧场` 与 `FC 8-Bit 复古像素` 双风格宽幅场景并随远征幕数自动切换。

   * **全英雄、四幕随从与钢铁石魔透明精灵立牌（26 组）**：为 8 大主专精先驱、4 幕契约随从（罗格游侠、沙漠枪兵、铁狼剑盾法师、亚瑞特巨剑重卫）与持久化钢铁石魔实装 `HD-2D` 微缩石座立牌与 `FC 8-Bit` 整数像素精灵，同步覆盖主战场画布与篝火选人大厅（含近战贴脸突进残影、朝向镜像与受击高亮）。

## v30 — 视图界面纯净度打磨与五幕多维怪物生态（远程齐射 / 穿透法系 / 四系诅咒 / 三系 DoT）

1. **游戏内视图标识净化与无干扰静默切肤**

   * 移除战场顶栏与游戏内界面中的 `IRenderAdapter:` 前缀及具体字体栈名称罗列，统一精简为纯粹的视图标识（`视图: 纯文字哥特 / FC 8-Bit / HD-2D 剧场`），将开源商用字体与材质技术规范归档至 `README.md` 开发文档与独立攻略 Wiki 中。

   * 移除按 `[G]` 或点击顶栏切换主题时弹出的 `视觉重铸 · 已同步切换全局字体与界面材质...` 叙事横幅与浮动提示，实现零打断静默换肤。

2. **五幕 18 类多维怪物生态与异构五系抗性剖面**

   * 告别固定“死神领主 + 侍从 A/B”木桩波次，按第一幕至第五幕风貌实装 **18 种经典暗黑战术魔物**，划分为 **🛡重装前锋、🏹远程齐射、⚡穿透法系、🔮死灵咒术、☣疫毒灼烧** 五大互补职责同屏混编，并在怪物卡直观展示兵种标签、招牌攻击手段与 `物 / 电 / 火 / 冰 / 魔` 五系原始抗性剖面。

   * 新增精英词缀 `冰冷强化` 与 `剧毒强化`，补全五幕守关魔神专属攻击特效（安达利尔剧毒新星 DoT、督瑞尔冰缓流血冲撞、墨菲斯托颅骨电球+降抗咒、迪亚波罗穿排红电+地狱火灼烧、巴尔燃蓝霜浪+衰老/血魔双咒）。

3. **敌方远程绕后、穿透法术、四系死灵诅咒、三系持续 DoT 与正统净化反制**

   * **远程与法系差异化命中**：后排弓弩/吹箭/投矛手具备绕过随从直接狙击主角的概率（受护甲偏斜与盾牌格挡克制）；穿透元素法系无视物理防御直检元素抗性与吸收护盾，第四幕电鬼幽冥电束可同时贯通随从与主角并燃蓝。

   * **四系敌方死灵诅咒与三系帧跳字 DoT**：实装针对主角与随从的 `伤害加深`（削减物免）、`衰老迟缓`（动作总帧数恶化 +26% 并削物免）、`降低抵抗`（实时扣减火/冰/电/毒四系面板抗性）、`血魔诅咒`（施法耗蓝同步燃血），以及每 5 帧真实跳血的 `剧毒瘴气`（最低扣至 1 血）、`撕裂流血`（施法冲刺中加剧）与 `地狱灼烧`。

   * **净化反制与双画布演出**：英雄卡实时显示诅咒/DoT 倒计时胶囊；饮用大紫瓶 `[1]`、圣骑施放 `奉献圣地`、穿戴 `《瘟疫》` 净化灵气、刺客 `影散` 或触发 Gambit `高危词缀与诅咒反制` 均可净化驱散；`FC 8-Bit` 与 `HD-2D` 画布新增后排弓手/巫师剪影、敌方飞行箭矢/毒针/贯通电束/火球弹道、头顶诅咒光环与持续 DoT 粒子。

## v29 — 双画布真近战突进演出、八专精非对称战斗循环重构与文档解耦

1. **8-Bit 与 HD-2D 双画布真近战突进与贴身打击演出**

   * 新增动作级近战判定 `StageBridge.isHeroMeleeAction`，区分前排近战流派（苦修狂战双路线、圣盾祝锤路线 B 与神圣盾击、影武陷阱路线 B 与武学爪踢终结、荒野德鲁伊路线 B 狼熊变形、游侠猎手路线 B 贴身充能雷矛）与后排远程/法系流派。

   * 近战状态下角色常驻前排接敌位，出招周期内沿目标所在行平滑冲刺贴脸并绘制残影轨迹与贴身刀弧、盾击金波、拳爪爆闪及矛尖雷球；影武路线 A 机关流则于中场布置地面哨卫塔发射电弧激光。

2. **打破八专精「破免 / 削血 / 群攻 / 单点」同质化模板，实装八套非对称战斗状态机与专属 Gambit 条件**

   * **雷暴元素（护体雷盾 + 唯一百分比静电削血）**：`雷云风暴护盾`（法力分担 25% 受击伤害并周期自动落雷感电）+ 全职业唯一保留的 `静电立场` 百分比削血 + 电弧/冰火双修主攻。

   * **死灵构装（深渊双咒 + 持续毒蚀 DoT 骨甲 + 产尸百分比尸爆）**：`衰老与降抗双咒`（深幅减抗迟缓）+ `剧毒蚀骨瘴气`（挂载持续跳字剧毒 DoT 并生成白骨吸收护盾）+ 骸骨连环尸爆与铁魔集火。

   * **秘术学者（时空缓速阵 + 攒热控温 → 高热泄压终结）**：`时间膨胀结界`（令全场恶魔行动读条减缓 32%）+ 主攻积攒奥术热量，炉温达 `≥ 72` 时触发 `以太满载泄压炮`（消耗炉温必定暴击、无视一半正抗性并回蓝 28%）。

   * **苦修狂战（0 蓝战吼叠血 + 攒怒 → 纯魔流血断头处决）**：`亚瑞特战斗体制战吼`（临时提升最大生命与防御并标记挖尸率）+ 挥砍积攒苦修怒气，怒气达 `≥ 55` 时消耗怒气施展 `先祖断头处决`（纯魔狂暴无视物免 + 必出压碎 CB + 撕裂大流血 DoT）。

   * **圣盾祝锤（常驻光环格挡反震 + 奉献圣地灼烧群疗）**：`神圣之盾·信念光环`（满格挡反震圣光并辐射破抗光环）+ `奉献圣地·圣光涌流`（铺设地面圣火持续灼烧全体敌人并立即治疗主角与随从）。

   * **影武陷阱（自动布设哨卫阵地 + 三球满豆五连终结）**：场上哨卫 `< 5` 座时优先触发 `布设雷光与亡者哨卫` 建立零反伤火力网；普攻积攒武学聚气球，攒满 `3` 颗时触发 `三球终结·双龙爪混沌爆` 倾泻五连踢与元素爆破。

   * **游侠猎手（弱点暴击标记 + 持续高空箭雨弹幕区）**：`内视狩猎印记`（赋予目标暴击易伤并刷新女武神嘲讽）+ `霜火箭雨弹幕`（铺设 9 秒高空箭雨持续覆盖打击与霜冻迟缓）+ 穿刺排箭/裂变雷标。

   * **荒野德鲁伊（飓风吸收护盾 + 万兽奔袭统帅齐扑令）**：`极地飓风甲·橡木图腾`（生成抵消伤害的吸收护盾并冻伤近敌）+ `万兽奔袭统帅令`（号令狼熊立即发动双倍伤害齐扑、眩晕推条与撕裂流血）。

3. **文档结构解耦**

   * 将历史修改日志从 `README.md` 中完整剥离，建立独立 `CHANGELOG.md` 升级档案。

## v28 — 全局便捷删号、动态随从标题、双流派 6+4 异构双专精与原创专精军械库

1. **全局便捷删号与单角色安全重置**：在顶栏角色切换条（`×`）、角色加点页 `[C]`（`🗑 归隐删除角色`）、篝火大厅与档案库全面开放两步确认删号；删除唯一角色时自动退还装备至同域公共大箱子并引导新建先驱。

2. **友方面板标题动态化**：修复左侧战斗卡片标题写死文案，随当前出战角色名与签约随从（第一幕修女游侠 / 第二幕沙漠枪兵 / 第三幕铁狼法师 / 第五幕亚瑞特重卫）实时联动。

3. **8 主专精双流派分支（路线 A / 路线 B）与副专精跨界主动技**：主专精扩充为 6 节点双流派切换；副专精重写为 8 套独立被动词缀并新增第 4 槽跨界主动支援技自动参战；游戏内 `[W]` 圣典与独立 Wiki 支持 `112` 种组合动态重算配装与战术链。

4. **庇护所原创专精军械库（48 暗金 · 24 符文之语）**：新增 `奥术超频增幅`、`沸血狂怒增幅`、`武学构装共鸣`、`副专精跨界急速` 四大属性、6 种新职业底材、10 件原创暗金圣物与 4 组原创符文之语（`星界超频`、`血誓狂歌`、`构装神机`、`双生破界`）。

## v27 — 动态角色随从命名、双模式头顶等级红蓝条与长线挂机数值重校准

1. **全局动态角色与随从命名**：清除底部战术底栏、腰带喂药键、顶部档位胶囊与 Gambit 规则中的固定职业与随从称谓。

2. **FC 8-Bit 与 HD-2D 画布头顶状态牌**：为场上主角、随从、钢铁石魔与所有存活怪物绘制防裁切头顶 `Lv.X` 等级标识、红色生命条与蓝色法力/行动能量条。

3. **长线挂机数值重校准**：引入角色等级基础伤害缩放、压降乘区膨胀并按 `D1~D15` 纵深拉升怪物与红门魔神生命阶梯；重塑 `Lv.1~99` 单调连续经验曲线与跨级经验衰减；将符文爆率与权重调整为暗黑 2 指数金字塔模型，并统一在线掉落与离线蒙特卡洛加权抽样。

## v26 — 五幕首领精华闭环、双戒并排对比与赫拉迪姆底材升阶

1. **五幕首领拓扑与四色精华全通**：对齐 `D3 安达利尔 / D6 督瑞尔 / D9 墨菲斯托 / D12 迪亚波罗 / D15 巴尔` 与各幕古路点，打通四色地狱魔王精华与赦免徽章熔铸闭环。

2. **红门五系抗性与八专精火炬匹配**：为 7 大红门/地表魔神补全五系独立抗性与元素攻击属性，地狱火炬支持全部 8 大主副专精匹配。

3. **双戒对比与方块精华底材升阶**：新增左右双戒指并排换装对比、`≥2` 孔与超强底材防误拆保护，以及 `18# Ko + 21# Pul + 5 碎块` 暗金/亮金/橙装精华级底材升阶公式。

## v25 — 十槽手靴军械时代、按部位瓦尔腐化与内置开发者看门狗

1. **新增手套与战靴装备槽**：主角扩充至 10 装备槽（含副手 II 套切换），实装法师之拳、安置手、卓古拉之握、蚀肉骑士、战争旅者、沙暴之旅及鲜血压碎橙手。

2. **游戏内 `[~]` 开发者自检与公式拆解台**：内置每百帧 7 大引擎不变量看门狗、实时出招/受击伤害与 CtH 命中率逐击算式流，以及 1,000 帧无头快进压测器。

## v24 及早期基础里程碑（v10 \~ v24）

* **三主题全 UI 换肤与开源商用字体矩阵（`[G]`）**：实装纯文字哥特碑刻、FC 8-Bit 整数像素双线框、HD-2D 羊皮纸暗角剧场三套全界面材质与叙事横幅打字机演出。

* **核心暗黑 2 + 现代终局底座**：25fps（40ms/Tick）无 UI 确定性战斗内核、软硬核与 `Lv.1 纯净零遗产开荒` 物理隔离存档域、三系战术机动赛道（谜团/聚气传送、高跑风筝/顺劈、暗影背刺）、无形耐久与 `33# Zod` 不灭机制、赫拉迪姆方块 `1d6` 打孔、FP 半定向锻造、`★LP` 传奇潜能吞噬、世界之石瓦尔腐化、秘密奶牛关、红门三魔神与 Web Worker 多角色并行离线推演。