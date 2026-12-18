# V4.2.0.10 在线闭环内部稳定版验收

日期：2026-12-17。基线：`ca65a79`（集成分支父版本 `c546397`），Node `26.14.0` / npm `11.21.3`。

## 范围与修复

- 集成真实选图、五波循环、定向掉落、宿主材料与 V41 钱包跨库提交、战况展示和冷启动恢复；保留可供 `.12` 调用的逐波结算入口。
- 远征恢复接入生态前的 HP 等级/身份基线，路点仍使用模板 `hpM`。远征攻击按旧攻击周期与主角受击概率预算归一化，保留生态攻速、狙击及词缀；直击预算保留 20% 给新增词缀/DoT。普通/噩梦远征首领正抗性使用模板的 50%，负抗弱点、地狱及路点配置不变。这是本轮主线兼容校准，不是路点/终局经济的最终调校。
- 修复平衡夹具：无路点 ID 的合成节点明确使用远征；过期词缀 ID 改为正式目录 ID，未知 ID 直接报错，不再静默剥掉抗性/防御。在线经济采样逐帧等待结算，不以 XP 变化判断清波；旧离线对照使用双方同为 55 级的远征样本。
- 生命周期测试保留 M07 等级差折减，推进预算改为每难度最多 120,000 tick（80 模拟分钟）。实际新角自动推进至地狱时为 Lv.5；不将直推低等级体验视为已完成最终体验调校。
- 没有修改包版本、锁文件、存档 schema、M07 公式或卫生阈值；没有开放 `.11` 秘境/DClone 状态机或 `.12` 路点离线资格。

## 已执行且通过

```sh
npm run test:v41-m4
npm run test:v41-jewel-relic-lifecycle
npm run audit:v41-balance -- --no-write
npm run test:v41-live-loot
npm run test:v41-mf-economy
npm run test:v41-offline-claim
npm run test:v41-tab-lease
node scripts/v42/test_v42_p0_baseline.mjs
node scripts/v42/test_v42_p0_atlas_integrity.mjs
node scripts/v42/test_v42_p0_storage.mjs
node scripts/v42/test_v42_p2_waypoints_and_ecology.mjs
node scripts/v42/test_v42_p3_targeted_loot.mjs
node scripts/check_v4_code_hygiene.mjs
npx tsc --noEmit
npm run build
npm run build:singlefile
node scripts/v42/test_v42_p1_stage.mjs
node scripts/v42/test_v42_p3_targeted_loot.mjs
```

M4 会覆盖 `dist`；最后重新执行 Vite 双构建，P1/P3 又在最终 Vite 产物上通过。

- 卫生：262 文件，0 违例；图集：564 WebP / 2,977,980 B。
- M4：300/300 卡、8/8 消融、22/22 黄金向量、桌面/390px UI、0 HTTP 404。
- P2：20 图 × 三难度、六系免疫/主线保护、M07、状态固定轨迹、五波及桌面/390px 选图。新增远征 HP/攻击预算、普通/噩梦与地狱首领抗性隔离断言。
- P3：Chromium 中真实建角和选图，五次清波水位精确 +1..+5，普通波不修改冠名保底，末波有资格，金币/XP/材料实际增长；冷启动后角色标识、钱包、水位、保底、RNG、波号与轮次一致。最终 Vite 产物用例约 4,898 tick。
- 原始平衡种子 `0x20261219 / 0x20261220 / 0x20261221`：360 场景 × 3，19-B 双修/专精 64/64，战术/难度/硬核/在线离线对照通过；毕业首领极值比 4.41×，穿装英雄百波死亡率 0，所有原阈值未变。
- 额外独立种子 `42061001 / 42061002 / 42061003`：对全部 18 主专精 × 左右分支 × rare/unique/set/graduation × waves/solo_boss 的 288 场景调用 `runMultiSeedScenario`，断言原档位极值比、穿装死亡率 ≤5、无失活槽位及毕业首领击杀率 100%。最大死亡率 0；毕业清波/首领极值比 3.71× / 4.41×。
- MF：360,000 次掉落及 3,000 CRN；离线领取 5 组故障注入、租约 14 组、跨库恢复/失租/重试守恒通过。

## 边界

LSP 在本会话工作树不可用，未声称 IDE 诊断通过；已用完整 `tsc --noEmit` 检查。Vite 有既有大分包警告，单文件约 9.15 MB（gzip 约 5.22 MB）。没有做真实手机、长时游玩或 P4 全终局/离线体验验收；本报告不代表 V4.2 最终候选版。生产是否发布成功，以实际 `git push deploy main` 日志、`last-success.json`、`current` 和公网验收为准。


## 2026-12-18 fix1 · 方案 C 第一轮

以下是 `ca269b1` 基线上的追加验证，不替换上方历史验收数据。

- 在线事务序号在结算队列内使用持久领取水位 +1，并改用 `online-claim-v2` 命名空间，避免刷新归零、排队重号及旧回执碰撞。
- 跨库宿主快照在持有宿主写队列时从当前完整状态生成；成功后只发布事务拥有的材料账本，不替换槽位/地图引用，不覆盖等待期间的切图或返营。
- 在线跨库结算未完成时暂停推进下一战斗帧/自动生成下一波；仅同步已提交的掉落流，保留切图产生的遭遇流与战斗流。旧单库结算路径不受此等待影响。
- 修复紧急回城与软核返营分支的 waypoint 模式残留、22 种怪物中文名、按实际掉落等级显示冠名资格、软核原地复活的诅咒/DoT/状态投影残留；满仓按正常安全返营处理，不再记作结算失败，也不触发额外入仓事务。
- 新增回归覆盖旧命名空间回执、连续排队领取、重建会话继续领取、DAG 落盘/引用保持、写入期间返营、掉落流发布而不回退遭遇流、满仓暂停、低等级冠名资格、复活净化。Chromium 真实五波后刷新再清一波，领取水位继续 +1，并验证两种返营入口。

本轮已通过：`npm run typecheck`；变更源码主动 LSP 错误检查；卫生 263 文件/0 违例；P0 基线与存储；P2 生态/战斗/桌面及 390px 路点 UI；P3 在线跨库与刷新续玩；V41 救护 234/234；Web/单文件构建与 P1 双产物桌面/移动/故障渲染；图集 public/dist 均 668 WebP / 3,456,512 B。

**第二轮待办（本轮未实施）：** `.8` 四类经济事务的读—校验—提交统一串行化（禁止嵌套同一宿主队列）；技能波动/暴击、英雄防御、敌人选目标/佣兵格挡等全局 RNG 的完整迁移及重放验证。应在 `.11` 接入前完成。本轮不修改存档 schema、包版本或卫生阈值，不部署；没有重跑全量平衡矩阵、真实手机或长时游玩。


## 2026-12-18 fix1 · 方案 C 第二轮

第一轮已提交为 `e69b777`。以下为该提交之上的追加修复与验收；不覆盖历史记录。

- `.8` 的单钥补换、场景入场支付、材料/余烬结算、世界事件清算，统一把读取两库、校验、回执检查和提交放在同一 `runExclusiveHostSaveV42` 内。内部提交函数不再二次入队；保留外部 prepared 提交入口的排队与原有租约、CAS、幂等和故障恢复校验。
- 新增同库四操作并发对照：修复前稳定复现 1 成功 / 3 个“目标角色或版本已变化”，修复后 4/4 成功，冷读的钱包、材料、RNG 和版本与串行执行一致；另覆盖同 ID 并发只扣一次、载荷冲突及拒绝后队列继续工作。
- 桥接技能波动/暴击、英雄格挡/招架/闪避、敌人选目标和佣兵格挡不再使用模块全局随机数，全部消费对应战斗对象的 `combatHitAndCrit`。带实时世界时回写 `w.rng`；无世界的独立调用使用战斗对象自己的 `rng`。技能桥接估算默认只采样不可变会话种子，需连续抽样的调用方可显式传入 `rngState`。
- 新增活跃反击战斗的 JSON 检查点恢复和交错对局测试，以及技能波动/暴击的连续抽样、隔离与续播测试，验证另外三条随机流不被这些抽样消费。旧救护夹具显式将原 `0x20261215` 写入局部战斗流，保持原全部精确断言及 100 波耐久统计；装备测试保留连续局部随机状态，不再依赖其他调用推进全局种子。

### 第二轮验证命令与结果

- `npm run typecheck`；9 个变更源码/脚本主动 LSP 错误检查：通过，0 错误。
- `node scripts/v42/test_v42_08_material_economy_and_payment.mjs`：四操作并发、幂等/冲突、队列恢复、原有跨库故障注入与第一轮在线回归全部通过。
- `node scripts/v42/test_v42_0_6_waves_and_combat.mjs`：五波/状态/抗性及活跃反击重放通过。
- `node scripts/v41/test_v41_p0_bridge_and_whitelists.mjs`、`node scripts/v41/test_v41_phase2_affixes.mjs`、`node scripts/v41/test_v41_gear_effects.mjs`、`node scripts/v41/test_v41_live_loot.mjs`：通过，含 72 技能槽转化矩阵、战斗 RNG 隔离及 296 装配组合。
- `node scripts/v41/test_v41_live_rescue_regression.mjs`：234/234，包括 100 波连续实战与原种子救护耐久统计。
- `npm run build`、`npm run build:singlefile`；`node scripts/v42/test_v42_p1_stage.mjs`：双产物构建及桌面/移动/故障共 6 场景通过，保留既有大分包警告。
- `node scripts/v42/test_v42_p0_baseline.mjs`、`node scripts/v42/test_v42_p0_storage.mjs`、`node scripts/v42/test_v42_p0_atlas_integrity.mjs`、`node scripts/v42/test_v42_p2_waypoints_and_ecology.mjs`、`node scripts/v42/test_v42_p3_targeted_loot.mjs`：通过；Chromium 真实五波 4964 ticks，刷新后续领 +1、返营正常；桌面/390px 无横向溢出。
- `node scripts/v42/test_archery_equipment_fixes.mjs`、`node scripts/v42/test_equipment_ui_fixes.mjs`、`node scripts/v42/test_inventory_capacity_fixes.mjs`、`node scripts/v42/test_shield_swap_and_attr_alignment.mjs`：全部通过。
- `node scripts/check_v4_code_hygiene.mjs`、`git diff --check`：通过，263 文件/0 违例；图集仍为 668 WebP / 3,456,512 B。

边界：本轮迁移的是战斗抽样，不改变新角色 ID、名字或 DAG 种子生成；不增加存档 schema、完整战斗中途冷启动恢复或 M19 输入重放协议。检查点恢复测试针对完整战斗对象，不等同于刷新后逐帧战局复原。固定旧战斗结果可能改变，但概率、倍率和保护上限未改；未跑全量平衡矩阵、真实手机或长时游玩，未推送或部署。

## 2026-12-18 fix1 · 属性口径、开荒配给与逐点圣典

基线 `7b2f310`；本轮不新增旧版属性阈值奖励，不调整已保存的属性投入或存档 schema。

- 属性：V4.1 面板移除旧版 156力/136敏/260体/120精奖励及“基石已激活”的误导说明，改为真实属性收益与装备需求；保留固定加点预设但注明不是奖励门槛。圣典解释底值统一为10及旧面板虚高来源；旧非 V4.1 公式不变。
- 配给：按主修需要发放弓、投枪、爪、权杖与轻盾、双持剑斧或施法魔杖，统一附胸甲与轻靴；不是给18个流派各造一套独立装备。巨武路线仍用可在Lv.1合法穿戴的过渡剑，不降低重武器属性需求。不向已领取角色重复补发；满包拒绝且不消耗领取资格。
- 换装：允许缺少必需载体时先穿上合法且提升攻防的装备，不再要求每一步都立刻达到可出征状态；保留属性需求、已穿槽失效和攻防损失限制。双刃伤害评估计入副手。
- 圣典：角色主修页增加跳转，覆盖18主修的注册基础值、1～35级伤害成长、各路线独立技能/分支公式；18副专精和8本职精研的共鸣、转化、传承1～15点表，以及基石倍率、门槛、定向效果和限制。持续物/召唤/即时技能不冒用通用伤害成长；冷却恢复、聚气保留、领域周期转化中尚未接入战斗的输出明确标注。折叠状态在刷新后保留。

### 已通过

- `npm run typecheck`、`npm run build`（保留既有大分包警告）。
- `node scripts/v41/test_v41_starter_smart_wear.mjs`：18路线Lv.1配给/换装、载体、重复领取、满包拒绝与物品守恒。
- `node scripts/v41/test_v41_mastery_numbers.mjs`：18主修、18副专精+8精研全部选项/逐点表、成长边界、基石倍率与HTML转义。
- `node scripts/v41/test_v41_full_ui_integrity.mjs`：1280×800及390×844，跳转/折叠/数值/属性说明，无DOM/Canvas数值泄漏。
- `node scripts/v41/test_v41_starter_wiki_browser.mjs`：最终Web生产产物，真实Chromium桌面双刃、移动弓系领取后点击一键换装；属性说明、主修跳转、副修/8精研、折叠保留、无页面异常及横向溢出。
- `node scripts/v42/test_shield_swap_and_attr_alignment.mjs`、`node scripts/v42/test_equipment_ui_fixes.mjs`、`node scripts/v41/test_v41_m0_foundation.mjs`、`node scripts/check_v4_code_hygiene.mjs`：通过，卫生266文件/0违例。`git diff --check`通过。

### 未通过与边界

- `npm run test:v41-regression` 在 `verifyAll18MasteriesLiveCombatAndCharacterUi` 报 `Mastery 1B produced 0 liveHeroDps`；隔离导出的原始 `7b2f310` 同一测试同处失败，确认为基线已有失败，本轮未修复，不能宣称全回归通过。
- 主动LSP未发现新增TypeScript错误，完整tsc通过；旧控制器仍有既存 `no-inner-html` / `Record<K, any>` 静态规则告警，部分辅助检查超时，不能宣称静态检查全绿。新增数值字符串插值使用现有HTML转义并补恶意标签断言。
- 未重跑300卡平衡矩阵、浏览器长链路E2E、单文件构建或真实手机/长时游玩；上述Chromium是本轮功能专项，不等同全旅程验收。未提交、推送或部署。

## 2026-12-18 · 1B零DPS回归夹具修复

上一节属性/初装/圣典修复已提交为 `bbd903b`。追加排查表明 `Mastery 1B produced 0 liveHeroDps` 是测试时序问题，不是1B战斗伤害缺失：同步90 tick跑完1A时，清波结算仍待提交（pending=true，战斗tick=72）；紧接切到1B再同步90次调用，tick仍为72。结算保护正确暂停战斗，但夹具不给异步结算执行机会。

- `scripts/v41/test_v41_e2e_flow_mastery_ui_regression.mjs` 在每帧后等待 `waitForV41SettlementDrainV4()`，沿用已有结算等待接口；补充战斗世界帧确实推进及结算错误为空的断言，保留各专精正DPS断言。
- 不修改1B公式、伤害倍率、运行时结算保护、存档或经济事务；无须通过降低测试断言放行。
- `npm run test:v41-regression` 修复后通过，最终连续两次复跑均通过：18/18专精实战、仓库到随从四槽、换装保护、圣物/圣杯/圣典及桌面1280/移动390视口。
- `npm run typecheck`、变更脚本主动LSP错误检查、`node scripts/check_v4_code_hygiene.mjs`（266文件/0违例）、`git diff --check`、`node scripts/v42/test_v42_08_material_economy_and_payment.mjs`全部通过。上一节该回归阻塞已解除；其余未覆盖平台与全量矩阵边界不变。本次追加修复未提交、推送或部署。
