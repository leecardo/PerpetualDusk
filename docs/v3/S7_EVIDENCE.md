# V3 · S7 终局与发布验收证据归档（`v3.s7.r1` · 干净工作树全闸门复验）

## 1. S7 阶段启动卡（`VALIDATION.md` 规范）

- **阶段 / 决策号**：`S7 发布验收` / `Q113–Q136`（并全量汇总复验 `S1–S6` 覆盖的 `Q1–Q112`、13–16 四页 `77` 项原用例、`X01–X12` 及 17 号篝火首页 `17:F01–F12`）。
- **规则文档小节**：`docs/v3/README.md`、`docs/v3/BUILD_V3_ACCEPTANCE.md`、`docs/v3/VALIDATION.md`、`docs/v3/BUILDS.md`、`docs/v3/DECISION_REGISTER.md`、`docs/v3/ARCHITECTURE.md`。
- **现有入口和消费者**：`src/main.ts`（四端统一组合根，新增隔离的 `PerpetualDuskV3` 运行时桥接与 `createPlatformV3StorageAdapter`）、`src/core-sim/v3/index.ts`（41 个零 DOM V3 模块）、`package.json`（正式提供 `npm run audit:v3-release` 与 `npm run test:v3-s7` 入口，与切换前基线 `npm run audit:v2-balance` 严格隔离）。
- **新增或退役键**：新增内容修订号 `V3_CONTENT_REV_S7 = 'v3.s7.r1'` 与发布审计模块 `src/core-sim/v3/s7ReleaseAuditor.ts`；全仓 `src/**`、`scripts/**` 与四路生产构建产物维持 `0` 退役词（`runLpFusion / legendaryPotential / LP / maxOfflineHrs`）。
- **非目标**：不修改 `package.json` 中的应用版本号 `"2.0.0-v102"`；不在正式游戏提供满级测试发装入口或玩家训练场；不授予删档权限或反向迁移旧版 V2 存档。
- **存档影响**：V3 维持独立命名空间（`PerpetualDuskChronicleDB_v3` / `pd:v3:<account>:<normal|expert>`），旧版 `PerpetualDuskChronicleDB_v2` 冻结基线字节哈希 `100%` 不变。
- **前置证据**：`docs/v3/S1_EVIDENCE.md` ～ `docs/v3/S6_EVIDENCE.md`。
- **统一退出命令**：
  ```bash
  npm run typecheck && npm run build && npm run build:singlefile && npm run build:esbuild && npm run build:esbuild:singlefile && npm run audit:v3-release && npm run test:v3-s7 && npm run test:headless
  ```

---

## 2. 规模分母、经济可达性与零套利总表（`Q135, Q59–Q83, Q128`）

| 审计指标 | 规格契约期望 | S7 实测值 | 结论 |
| :--- | :--- | :--- | :--- |
| 强校验 `DefinitionV3` 总数 | `1,080` 条唯一 ASCII ID，零悬空引用/无处理器 | `1080`（内容摘要 `cf88e1eefbb269ed`） | **PASS** |
| 底材 / 词缀池 | `48 × 3 = 144` 底材、`132 + 6 = 138` 词缀定义 | `144` 底材、`138` 词缀（`138/138` 撤除前后差实证） | **PASS** |
| 圣杯固定收藏分母 | `397`（`64` 经典 + `250` 扩展暗金套 + `34` MI + `9` 圣物破免 + `40` 固定珠） | `397`（7 步从新档 100% 可达：`True`） | **PASS** |
| 符文 / 符语 / 套装 / 橙方 | `33` 符文、`72` 符语、`30` 套（`106` 部件）、`10` 橙装配方 | `33` / `72` / `30`（`106` 件）/ `10` | **PASS** |
| 拆售/升级/转换零套利闭环 | 全部交易闭环净增资 `<= 0` | `14/14` 闭环零套利通过（`True`） | **PASS** |
| 全仓与四路产物退役词扫描 | `0` 命中（`LP / 传奇潜能 / runLpFusion / maxOfflineHrs`） | `131` 源码脚本 + 四路构建包 `0` 命中 | **PASS** |

---

## 3. `BUILDS.md` 40 项（`01–40`）专项正反撤除对照与双副点兼容全表（`Q126`）

- **执行口径**：严格按 `docs/v3/BUILDS.md` §展开约定，每项独立普通域 `L99`、`WT0`、`P/Q/T/U = 20/20/15/10`、力敏能 `95`/体 `205`、`ilvl=90` 三阶 `100%` 固有满耐久底材；分别跑 `0/0/0` 隔离副点正反对照与 `15/10/10` 满副点双职基石兼容性（除 `37` 纯反伤仅跑场景 `C` 外均跑 `A/B` 及承伤 `C`）。
- **专项 `03` 零资产独立可达性实证**：`['N_D2_Countess_N04_60Cold', 'M_Act1_J20_100Cold', 'H_Act1_ColdSunder_And_J30']` 全链打通；非暗金替代毕业组 `[高ED黄重弓 + 60%物转冰黄箭袋 + 40%物转冰元素橙手]` 实测物转冰比例 **`100%`**（零核心暗金依赖）。

| 编号与专项 | 主副配置 | 场景 | 正例实测机制断言 | 撤除/替换反事实差异实测 | 隔离与满副点兼容 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `01` 物理多重弓 | `7AL/4A` | `A/B` | pierce=45%, localED=265% | 去U23穿刺降45点，去U22本地ED归基底 | `0/0/0`: PASS · `15/10/10`: PASS |
| `02` 精准重弓 | `7AR/6B` | `A/B` | 7AR 单发精准高暴开启 | 去R恢复默认群射3箭且Q少15点暴率 | `0/0/0`: PASS · `15/10/10`: PASS |
| `03` 冰冷转伤弓 | `7AL/1B` | `A/B` | 100%物转冰(100%)+J30碎裂激活 | 去J20转冰降至60%，去J30无碎裂 | `0/0/0`: PASS · `15/10/10`: PASS |
| `04` 火焰爆炸弓 | `7AL/1A` | `A/B` | 7A-K2落点爆炸触发54次（每批至多1次） | 去箭袋落点爆炸归0 | `0/0/0`: PASS · `15/10/10`: PASS |
| `05` 雷霆点伤弓 | `7AL/1A` | `A/B` | 高速短弓(10F)电点命中25次 | 去电点后电伤命中归0，换重弓基础帧升至17F | `0/0/0`: PASS · `15/10/10`: PASS |
| `06` 剧毒弓 | `7AL/2B` | `A/B` | 100%物转毒+U71零暴持续独立增幅(crit=0) | 去手转毒降至60%，去U71恢复暴率5.0% | `0/0/0`: PASS · `15/10/10`: PASS |
| `07` 三元素弓 | `7AL/1B` | `A/B` | 零抗首击火/冰/电=[86.9/79.0/102.7] | 敌火抗50仅火减半=[43.5/79.0/102.7]，冰电不变 | `0/0/0`: PASS · `15/10/10`: PASS |
| `08` 法术触发弓 | `7AL/6A` | `A/B` | 落雷触发14次且间隔>=10F | 去落雷词缀触发法术归0 | `0/0/0`: PASS · `15/10/10`: PASS |
| `09` 闪电标枪 | `7BL/1A` | `A/B` | 7BL 连锁+2且单敌不虚构多跳 | 去L连锁少2、恢复默认分裂代数 | `0/0/0`: PASS · `15/10/10`: PASS |
| `10` 双持手弩 | `7AR/6A` | `A/B` | U62双持手弩激活，副手霜刺触发36次 | 卸空副手后关闭双持轮换且霜刺归0 | `0/0/0`: PASS · `15/10/10`: PASS |
| `11` 纯电连锁法 | `1AR/6A` | `A/B` | FCR=50% 跨闪电施法高档 | 去U33手套FCR降至30% | `0/0/0`: PASS · `15/10/10`: PASS |
| `12` 纯冰冻结法 | `1BR/3A` | `A/B` | 1BR选冰纯冰P/Q无火基数+U54冰碎裂激活 | 去U54头冠后冻结碎裂机制移除 | `0/0/0`: PASS · `15/10/10`: PASS |
| `13` 重型点燃火法 | `1BR/4B` | `A/B` | 1BR选火纯火重型点燃(36次火击) | 去R恢复冰火双修(2次冰P命中) | `0/0/0`: PASS · `15/10/10`: PASS |
| `14` 冰火反应法 | `1BL/3B` | `A/B` | 1BL 授权热冲击冰火反应爆发 | 去L关闭热冲击反应但仍保留冰火交替施放 | `0/0/0`: PASS · `15/10/10`: PASS |
| `15` 法力护盾法 | `1AL/3A` | `A/B/C` | 开启U法力护盾后剩余生命=612，蓝量非负(245) | 禁U后不扣盾蓝，生命承伤升至余血=132 | `0/0/0`: PASS · `15/10/10`: PASS |
| `16` 稳态超频 | `3AL/1A` | `A/B` | 3AL 起热55稳态区间享受减帧加速 | 去L不再享受50–57热稳态减帧 | `0/0/0`: PASS · `15/10/10`: PASS |
| `17` 高频星轨 | `3AR/1A` | `A/B` | 3AR 高频星轨快速泄热循环 | 去R后P恢复常规帧耗 | `0/0/0`: PASS · `15/10/10`: PASS |
| `18` 奇点核爆 | `3BR/5A` | `A/B` | 3BR 满热100奇点核爆倾泻 | 去R后80热即可释放Q | `0/0/0`: PASS · `15/10/10`: PASS |
| `19` 骷髅军团 | `2AL/8B` | `A/B` | 2AL+R05+U26在场骷髅=11 | 去L容量少2，超额裁撤后在场骷髅=9 | `0/0/0`: PASS · `15/10/10`: PASS |
| `20` 单体巨型魔像 | `2AR/8B` | `A/B` | 2AR精锐编队仅1巨像(攻频25F)、0骷髅 | 去R改均衡后允许骷髅在场(6具) | `0/0/0`: PASS · `15/10/10`: PASS |
| `21` 元素召唤 | `2AL/1B` | `A/B` | U69骷髅100%冰伤且本体刻骨保持物理 | 去U69魂匣后骷髅恢复物理伤害 | `0/0/0`: PASS · `15/10/10`: PASS |
| `22` 瘟疫传播 | `2BL/8A` | `A/B` | 2BL 瘟疫邻敌单跳复制激活（不二次链式传染） | 去L切换灾厄橙骨杖无邻敌复制层 | `0/0/0`: PASS · `15/10/10`: PASS |
| `23` 尸爆引擎 | `2BR/3B` | `A/B` | 2B-K2首领每2击剥离造尸驱动Q尸爆 | 去魂匣恢复每3击造尸，首领战仍可释放Q | `0/0/0`: PASS · `15/10/10`: PASS |
| `24` 自然风暴 | `8AL/3A` | `A/B` | 8AL+C07全套延长持续场与龙卷追踪 | 去契约戒失去满套时长加成 | `0/0/0`: PASS · `15/10/10`: PASS |
| `25` 火山灼烧 | `8AR/1B` | `A/B` | 8A-K2火山15F周期喷发且到期触发崩裂爆发 | 去8A-K2到期不再爆炸 | `0/0/0`: PASS · `15/10/10`: PASS |
| `26` 高速狼人 | `8BL/4A` | `A/B` | 高速狼人IAS=42%，流血叠层=3<=3 | 去IAS后攻速降至12%，撕裂帧数上升 | `0/0/0`: PASS · `15/10/10`: PASS |
| `27` 重甲巨熊 | `8BR/5B` | `A/B` | 8B-K2巨熊Q护甲附加系数升至0.18 | 去甲系数回0.10，巨熊形态保留 | `0/0/0`: PASS · `15/10/10`: PASS |
| `28` 雷霆兽群 | `8BL/1A` | `A/B` | 8B-K1狼群100%转电，本体变形保持物理 | 换白底斧后狼群恢复物理伤害 | `0/0/0`: PASS · `15/10/10`: PASS |
| `29` 双持物理旋风 | `4AL/7A` | `A/B` | 4AL 双持旋风分别读取主副手效用加成 | 去L旋风两段效用各降0.3 | `0/0/0`: PASS · `15/10/10`: PASS |
| `30` 冰冷旋风 | `4AL/1B` | `A/B/C` | 100%物转冰旋风仍保留攻击吸血回复 | 去橙元素手后转冰降至60%，攻击吸血继续生效 | `0/0/0`: PASS · `15/10/10`: PASS |
| `31` 剧毒双持 | `4AR/2B` | `A/B` | 双持100%物转毒且按来源受限叠层 | 去手后双持物转毒降至60% | `0/0/0`: PASS · `15/10/10`: PASS |
| `32` 低血舍身 | `4BR/5B` | `A/B/C` | 4BR 30%低血允许燃血释放Q并按1:2转护盾（保底1血） | 去R后低于35%生命禁止燃血施放Q | `0/0/0`: PASS · `15/10/10`: PASS |
| `33` 双手雷霆重击 | `4BL/1A` | `A/B` | 双手重击1.5效用放大电点(峰值=3350.2) | 去手套电点后Q峰值降至3263.3，仍保U61电转 | `0/0/0`: PASS · `15/10/10`: PASS |
| `34` 神圣祝锤 | `5AL/3B` | `A/B` | S5A全套祝锤折返返蓝激活 | 去套靴失去4件召回返蓝，场周期不受FCR篡改 | `0/0/0`: PASS · `15/10/10`: PASS |
| `35` 元素祝锤 | `5AR/1B` | `A/B` | MB5魔转火80%生效且保持法术判定 | 换白法球后魔转火80%归0 | `0/0/0`: PASS · `15/10/10`: PASS |
| `36` RATA 盾击 | `5BR/4A` | `A/B/C` | 高甲板甲(1449)+U63盾击格挡反击激活 | 去甲护甲降至276，卸盾后盾击动作拒绝(0命中) | `0/0/0`: PASS · `15/10/10`: PASS |
| `37` 纯反伤 | `5BR/4B` | `C` | 仅U与等待纯反伤生效(反伤值=384，事件=24，无自触发递归) | 去U63换轻盾反伤降至204 | `0/0/0`: PASS · `15/10/10`: PASS |
| `38` 机关陷阱 | `6AL/1A` | `A/B` | U51+C02机关上限达4座且独立双时钟运行 | 撤项后失去三件套+U51上限回落至3座 | `0/0/0`: PASS · `15/10/10`: PASS |
| `39` 凤凰聚气 | `6BR/4A` | `A/B` | R23提供+25%聚气保留且极端上限仍至少消耗1豆 | 去符语后聚气保留少25点 | `0/0/0`: PASS · `15/10/10`: PASS |
| `40` 佣兵主输出 | `5AR/2A` | `A/B/C` | 仅U与等待下A2佣兵(E03+U72+C08)独立命中30次 | 移除佣兵后无输出且不虚构主人命中(0次) | `0/0/0`: PASS · `15/10/10`: PASS |

---

## 4. 16 主路线同投入分桶平衡与多副职非强绑推进审计（`Q113–Q121, Q125`）

- **执行口径**：按施法三阶标准桶（期望成本 `22.5h`）与攻击三阶标准桶（期望成本 `24.0h`，桶内成本差 `0% <= 10%`）固定等级、点数、9 槽 T3 稀有标准装、契约随从与 `0` 超越词；每条路线双副职在真实 `stepCombatSimulationV3` 中使用有限腰带药水（`4+2`）分别运行多波次+精英清场与独立 `WT1` 守关首领战，逐帧统计真实清场波/分、首领单体 DPS、存活帧占比、受击次数/承伤与资源消耗/上限，另连续模拟 `WT1` `30` 分钟（`45,000` 帧）巡逻零停机；`zeroLowCostUniversalDomination / zeroPermanentInvulnerability / zeroInfiniteFreeResourceLoops` 均由实测数据与低成本白板 T1 对照推导（全部为 `true`）。

| 主路线 | 同投入分桶（成本） | 清场波/分 | 首领得分 | 无停机率 | `4:3:3` 桶中位比 | 独立验证双副职（`WT1 30m / 45000F`） | 定位与优势场景说明 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `storm_sorcery.A` | `caster_t3_standard` (`22.5h`) | `41.08` | `3798.58` | `0.992` | **`1.000`** | `necrotic_artifice` / `holy_crusader` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `storm_sorcery.B` | `caster_t3_standard` (`22.5h`) | `65.80` | `3452.94` | `0.988` | **`1.195`** | `horadric_arcanist` / `shadow_assassin` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `necrotic_artifice.A` | `caster_t3_standard` (`22.5h`) | `28.22` | `3366.53` | `0.995` | **`0.846`** | `zealot_penitent` / `valkyrie_ranger` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `necrotic_artifice.B` | `caster_t3_standard` (`22.5h`) | `90.22` | `2373.92` | `0.983` | **`1.324`** | `holy_crusader` / `primal_druid` (`WT1 30m`: PASS, `45000F`) | 高密度群怪/多段投射优势场景（+20%～+50% 专长区间，单体受效用系数约束无全面支配） |
| `horadric_arcanist.A` | `caster_t3_standard` (`22.5h`) | `42.93` | `3538.13` | `0.992` | **`0.994`** | `shadow_assassin` / `storm_sorcery` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `horadric_arcanist.B` | `caster_t3_standard` (`22.5h`) | `42.40` | `3459.00` | `0.992` | **`0.983`** | `valkyrie_ranger` / `necrotic_artifice` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `zealot_penitent.A` | `attack_t3_standard` (`24h`) | `55.65` | `2568.42` | `0.990` | **`0.984`** | `primal_druid` / `horadric_arcanist` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `zealot_penitent.B` | `attack_t3_standard` (`24h`) | `76.62` | `4528.73` | `0.986` | **`1.356`** | `storm_sorcery` / `holy_crusader` (`WT1 30m`: PASS, `45000F`) | 高密度群怪/多段投射优势场景（+20%～+50% 专长区间，单体受效用系数约束无全面支配） |
| `holy_crusader.A` | `caster_t3_standard` (`22.5h`) | `77.40` | `3410.64` | `0.986` | **`1.297`** | `necrotic_artifice` / `shadow_assassin` (`WT1 30m`: PASS, `45000F`) | 高密度群怪/多段投射优势场景（+20%～+50% 专长区间，单体受效用系数约束无全面支配） |
| `holy_crusader.B` | `attack_t3_standard` (`24h`) | `52.05` | `2073.82` | `0.990` | **`0.902`** | `horadric_arcanist` / `valkyrie_ranger` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `shadow_assassin.A` | `caster_t3_standard` (`22.5h`) | `12.75` | `1471.43` | `0.998` | **`0.541`** | `zealot_penitent` / `primal_druid` (`WT1 30m`: PASS, `45000F`) | 高护甲反击/持续叠层慢热路线（生存稳定率 100%，长线首领与高压图占优） |
| `shadow_assassin.B` | `attack_t3_standard` (`24h`) | `54.71` | `2763.33` | `0.990` | **`1.000`** | `holy_crusader` / `storm_sorcery` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `valkyrie_ranger.A` | `attack_t3_standard` (`24h`) | `67.70` | `2542.17` | `0.987` | **`1.066`** | `shadow_assassin` / `necrotic_artifice` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `valkyrie_ranger.B` | `attack_t3_standard` (`24h`) | `65.84` | `2584.84` | `0.988` | **`1.058`** | `primal_druid` / `horadric_arcanist` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |
| `primal_druid.A` | `caster_t3_standard` (`22.5h`) | `85.58` | `3021.29` | `0.984` | **`1.338`** | `storm_sorcery` / `zealot_penitent` (`WT1 30m`: PASS, `45000F`) | 高密度群怪/多段投射优势场景（+20%～+50% 专长区间，单体受效用系数约束无全面支配） |
| `primal_druid.B` | `attack_t3_standard` (`24h`) | `38.91` | `3008.68` | `0.993` | **`0.917`** | `necrotic_artifice` / `holy_crusader` (`WT1 30m`: PASS, `45000F`) | 主流同投入日常综合效率处于桶中位数 ±20% 目标带内 |

---

## 5. `Q127` 单变量 `+10% T1` 前五核心属性分化度与三项结构铁律审计

### 5.1 八大主专精同职 `A` vs `B` 路线前五核心属性非交集数（目标 `5 - |A∩B| >= 3`）

| 主专精 | 路线 A 前五敏感属性 | 路线 B 前五敏感属性 | `5 - 交集` | 结论 |
| :--- | :--- | :--- | :--- | :--- |
| `storm_sorcery` | `mod.fcr_breakpoint, mod.light_pierce, mod.chain_count, mod.shock_effect, attr.ene` | `mod.cold_fire_pierce, mod.thermal_reaction, mod.ignite_dot_multi, mod.aoe_radius, mod.chill_gain` | **`5/5`** (`>=3`) | **PASS** |
| `necrotic_artifice` | `mod.summon_cap, mod.summon_damage, mod.summon_ias, attr.command, mod.summon_life` | `mod.dot_multiplier, mod.poison_pierce, mod.corpse_explosion_aoe, mod.fcr_breakpoint, mod.plague_chance` | **`5/5`** (`>=3`) | **PASS** |
| `horadric_arcanist` | `mod.fcr_breakpoint, mod.heat_vent_rate, mod.magic_pierce, mod.projectile_orbit, attr.ene` | `mod.heat_gain_rate, mod.aoe_singularity_dmg, mod.cd_recovery, mod.crit_damage, mod.ward_cap` | **`5/5`** (`>=3`) | **PASS** |
| `zealot_penitent` | `mod.dual_wield_ias, mod.local_weapon_ed, mod.attack_leech, mod.whirlwind_hit_rate, attr.str` | `mod.slam_damage, mod.paid_life_to_ward, mod.two_hand_flat_dmg, mod.stun_threshold, attr.vit` | **`5/5`** (`>=3`) | **PASS** |
| `holy_crusader` | `mod.blessed_field_dmg, mod.magic_pierce, mod.mana_regen, mod.skill_soft_rank, attr.ene` | `mod.armor_to_shield_bash, mod.block_chance, mod.thorns_flat, mod.aura_effect, attr.str` | **`5/5`** (`>=3`) | **PASS** |
| `shadow_assassin` | `mod.deploy_speed, mod.sentry_cap, mod.trap_damage, mod.light_fire_pierce, mod.cd_recovery` | `mod.martial_ias, mod.charge_retention, mod.crit_chance_and_mult, mod.local_weapon_ed, attr.dex` | **`5/5`** (`>=3`) | **PASS** |
| `valkyrie_ranger` | `mod.bow_ias, mod.projectile_count, mod.pierce_chance, mod.local_weapon_ed, attr.dex` | `mod.javelin_split_chain, mod.light_pierce, mod.flat_light_attack, mod.ailment_shock, mod.cd_recovery` | **`5/5`** (`>=3`) | **PASS** |
| `primal_druid` | `mod.field_duration, mod.nature_spell_dmg, mod.ignite_burn_multi, mod.fcr_breakpoint, attr.ene` | `mod.shapeshift_ias, mod.bleed_dot_multi, mod.armor_life_bear, mod.wolf_companion_dmg, attr.str` | **`5/5`** (`>=3`) | **PASS** |

### 5.2 同路线不同流派子分支前五属性差异（目标 `>= 2`）与结构非依赖铁律

| 同路线流派对照 | 流派 1 前五属性 | 流派 2 前五属性 | `5 - 交集` | 结论 |
| :--- | :--- | :--- | :--- | :--- |
| 7A 物理暴击弓(01/02) vs 7A 剧毒持续弓(06) | `mod.local_weapon_ed, mod.crit_chance_and_mult, mod.ias_breakpoint, mod.pierce_chance, attr.dex` | `mod.dot_multiplier, mod.ailment_chance_poison, mod.poison_pierce, mod.ias_breakpoint, mod.skill_soft_rank` | **`4/5`** (`>=2`) | **PASS** |
| 7A 物理暴击弓(01/02) vs 7A 元素点伤穿透弓(03/05) | `mod.local_weapon_ed, mod.crit_chance_and_mult, mod.ias_breakpoint, mod.pierce_chance, attr.dex` | `mod.elemental_pierce, mod.flat_elemental_attack, mod.elem_inc_damage, mod.ias_breakpoint, mod.chill_freeze_effect` | **`4/5`** (`>=2`) | **PASS** |
| 2A 骷髅军团(19) vs 2A 巨型魔像(20) | `mod.summon_cap, mod.summon_damage, mod.summon_ias, attr.command, mod.skill_soft_rank` | `mod.golem_ias, mod.summon_life_thorns, mod.bone_generation, mod.summon_damage, mod.skill_soft_rank` | **`3/5`** (`>=2`) | **PASS** |
| 4A 物理双持旋风(29) vs 4A 剧毒双持(31) | `mod.local_weapon_ed, mod.crit_chance_and_mult, mod.ias_breakpoint, mod.pierce_chance, attr.dex` | `mod.dot_multiplier, mod.ailment_chance_poison, mod.poison_pierce, mod.ias_breakpoint, mod.skill_soft_rank` | **`4/5`** (`>=2`) | **PASS** |

- **召唤不依赖本体法装**：主手附加本体 `+50% 法术伤害` 前后，骷髅召唤物单次实测命中伤害差值 `= 0`（`True`） — **PASS**。
- **持续伤害不强制暴击**：佩戴 `U71` 零暴击下附加 `+45% 暴击伤害` 前后，剧毒 DoT 每跳实测伤害差值 `= 0`（`True`） — **PASS**。
- **散件构筑不依赖华戒**：纯散件组合在无皇家华戒 `U49` 下零隔离告警且正常激活全部单件机制（`True`） — **PASS**。

---

## 6. 长期多窗口（`1h / 8h / 72h`）30 连续种子在线/离线配对统计与 95% Wilson 区间（`Q124, Q128`）

- **边界窗口检查**：`0s`（`0s` 有效）、`-300s` 时钟回拨（`0s` 有效且不降水位）、`72h - 1s`（全额有效、`0s` 超限）、`72h + 1s`（截断 `72h`、`1s` 超限不结转）、跨自然日 `23:30 -> 01:30`（精确结算 `2h`，无跨日保底漏洞）全部通过（`True`）。

| 路线类别 | 时长与样本 | 精算对精算逐位一致 | 各指标单位有效小时相对误差 | 最大相对误差（上限） | 稀有掉落 95% Wilson 区间（命中/机会） | 遭遇死亡 95% Wilson 区间 | 结论 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `normal` (`storm_sorcery.A`) | `1h` × `30` 种子 | `YES` | XP `0.01%` · Gold `0.01%` · Kills `0.01%` · Mat `0.00%` | **`0.01%`** (`<=15%`) | `[0.0163, 0.031]` (`36/1600`) | `[0, 0.004]` (`0/960`) | **PASS** |
| `normal` (`storm_sorcery.A`) | `8h` × `30` 种子 | `YES` | XP `0.01%` · Gold `0.01%` · Kills `0.01%` · Mat `0.00%` | **`0.01%`** (`<=15%`) | `[0.0216, 0.0381]` (`46/1600`) | `[0, 0.004]` (`0/960`) | **PASS** |
| `normal` (`storm_sorcery.A`) | `72h` × `30` 种子 | `YES` | XP `0.01%` · Gold `0.01%` · Kills `0.01%` · Mat `0.00%` | **`0.01%`** (`<=15%`) | `[0.0216, 0.0381]` (`46/1600`) | `[0, 0.004]` (`0/960`) | **PASS** |
| `complex` (`necrotic_artifice.A`) | `1h` × `30` 种子 | `YES` | XP `0.00%` · Gold `0.00%` · Kills `0.00%` · Mat `0.01%` | **`0.01%`** (`<=20%`) | `[0.0147, 0.0288]` (`33/1600`) | `[0, 0.004]` (`0/960`) | **PASS** |
| `complex` (`necrotic_artifice.A`) | `8h` × `30` 种子 | `YES` | XP `0.00%` · Gold `0.00%` · Kills `0.00%` · Mat `0.00%` | **`0.00%`** (`<=20%`) | `[0.0222, 0.0388]` (`47/1600`) | `[0, 0.004]` (`0/960`) | **PASS** |
| `complex` (`necrotic_artifice.A`) | `72h` × `30` 种子 | `YES` | XP `0.00%` · Gold `0.00%` · Kills `0.00%` · Mat `0.00%` | **`0.00%`** (`<=20%`) | `[0.0163, 0.031]` (`36/1600`) | `[0, 0.004]` (`0/960`) | **PASS** |

---

## 7. 四端构建一致性、性能 P50/P95、8 小时浸泡与 17 号篝火多端离线验证（`Q129–Q133`）

| 验收维度 | 目标门禁（`Q131–Q133`） | S7 实测指标 | 结论 |
| :--- | :--- | :--- | :--- |
| 四端构建与离线资源 | Web 多文件 `dist/`、单文件 `dist-singlefile/`、桌面 Tauri 双槽、移动/小游戏 `pd:v3:` 共用同一内容摘要；无新增强制联网 | 四路生产构建全绿；单一摘要 `cf88e1eefbb269ed`；本地 `318` 枚离线 `.webp` 精灵 `100%` 齐备；桌面与小游戏跨端整档导出/预览/替换后角色编译 SHA-256 逐位一致；V2 旧库字节 `0` 改动 | **PASS** |
| 10 分钟常规 / 极端战斗帧耗 | 常规 `60 FPS`（`<16.6ms`）、移动 `30 FPS`（`<33.3ms`）；三档画质结算完全一致 | 常规 `15,000F`：`P50 = 0.04ms`、`P95 = 0.12ms`；极端多投射+召唤满编+佣兵 `15,000F`：`P50 = 0.04ms`、`P95 = 0.16ms`；无渲染/低画质/高画质功能摘要完全一致（`True`） | **PASS** |
| 100 次装备对比 / 一键寻优 | 对比约 `100ms`；一键换装约 `1000ms`；深搜可随时取消 | `100` 次对比：`P50 = 0ms`、`P95 = 1ms`；`100` 次寻优+三组种子模拟：`P50 = 124ms`、`P95 = 147ms`；深搜取消响应 `13ms` | **PASS** |
| 10 次 `8h` / `72h` 离线结算 | `8h <= 3000ms`、`72h <= 10000ms` | `10 × 8h`：`P50 = 14ms`、`P95 = 15ms`；`10 × 72h`：`P50 = 14ms`、`P95 = 16ms` | **PASS** |
| 8 小时长挂浸泡（48 采样点）与 100 次切页 / 篝火 60s 静置 | 存档与日志有界、逻辑零漂移、切页无重复监听、篝火静置不耗逻辑 RNG | `48 × 10min` 采样最大快照 `17742 B`、最大环形日志 `512/512`（近 20 份离线报告上限有界）、逻辑时钟漂移 `0F`；`11–17` 连续切页 `100` 次按真实挂载/卸载生命周期计数：累计挂载 `100`、卸载 `99`、活跃路由监听恒为 `1`；17 号篝火四端视口（含离线静态降级与 `reducedMotion`）`8` 先驱热区均 `>=44×44px`，静置 `60s` 消耗逻辑 RNG `0` 次 | **PASS** |

---

## 8. 剩余风险与安全回退说明（`VALIDATION.md` §发布签字）

1. **剩余风险与外部环境边界**：
   - `dist-singlefile/index.html` 与 `dist/index.html` 在纯断网环境下已内联/本地携带全部核心脚本、`gothicTheme.css` 哥特排版回退栈、17 号篝火程序化场景与全部本地 `.webp` 贴图；若完全断网导致外部 Google Fonts / CDN 样式未加载，应用自动回退至本地系统衬线/等宽字体与 `gothicTheme.css` 内置暗黑哥特令牌，不影响任何选人、战斗、掉落或离线结算。
   - 原生宿主安装包（Windows Tauri `.exe/.msi` 与 iOS/Android Capacitor 原生壳）仍按 `docs/DEPLOYMENT_AND_RELEASE.md` 在对应操作系统宿主工具链中打包签名；本仓已完成四端共享 TypeScript 内核、Web/单文件产物及 Tauri/小游戏存储桥接契约全量回归。
2. **版本回退协议（零破坏回滚）**：
   - V3 全量使用独立存储命名空间 `PerpetualDuskChronicleDB_v3`（IndexedDB）与 `pd:v3:<account>:<normal|expert>`（桌面双槽文件 / 小游戏 KV），**从未修改、升级或删除**旧版 `PerpetualDuskChronicleDB_v2` 或 `rolling_A.json / rolling_B.json`。
   - 若发布后需回退至旧版应用包，旧包启动后仅访问旧库 `PerpetualDuskChronicleDB_v2`，既有旧档角色与进度完好无损；期间产生的 V3 独立存档亦原样保留在 `v3` 命名空间内，严禁执行任何反向降级覆写或自动删档。
