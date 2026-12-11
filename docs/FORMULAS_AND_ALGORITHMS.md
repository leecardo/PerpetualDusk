# 庇护所编年史（PerpetualDusk）· 核心数值公式与算法技术白皮书

本文档基于《庇护所编年史（PerpetualDusk）》引擎真实运行源码（`d2_roguelike_idle.html`）逐行提取整理，按 **10 大核心子系统** 完整列出当前全部公式、断点档位、概率分布、协同斜率与硬上限护栏，作为后续数值调优、流派平衡与机制扩展的唯一权威基准手册。

## 一、定点帧时钟、经验升级与点数池系统

### 1.1 确定性定点帧与倍速时钟（`Stage8Runtime` & `StageBridge`）

* **逻辑基准帧率**：$25\text{ fps}$（单 Tick 固定逻辑步长 $\Delta t_{\text{base}} = 40\text{ ms}$）。
* **倍速步长换算**：倍速系数 $M \in \{1, 2, 5\}$ 时，单 Tick 目标间隔为 $\Delta t = \frac{40}{M}\text{ ms}$（即 $1\times=40\text{ ms}$，$2\times=20\text{ ms}$，$5\times=8\text{ ms}$），单次脉冲追帧上限为 $15\text{ Ticks}$。
* **螺旋死亡熔断与后台蒙特卡洛切换**：当前后两拍时间差 $\Delta T > 3000\text{ ms}$ 且挂起时长 $\ge 5\text{ s}$ 时，清空累加器并自动转入 `executeParallelMonteCarlo(awaySec, true)` 离线统计推演。
* **前台 VSync 插值因子**：前台可见时由 `requestAnimationFrame` 统一推进固定步长累加器，帧间渲染插值因子 $\alpha = \operatorname{clamp}\left(\frac{\text{accumulatorMs}}{\Delta t}, 0, 0.99\right)$，切入后台标签页时自动无缝交由 Web Worker 保活推进。

### 1.2 击杀经验获取与等级惩罚（`ChronicleRuntime.grantMonsterKillXp`）

击杀等级为 $L_m$ 的怪物时（角色当前等级 $L_c \in [1, 99)$）：

1. **基础经验曲线**：
   $$\text{BaseXP}(L_m) = 24 + 2.1 \times (\max(1, L_m))^{1.52}$$
2. **怪物阶级与多人难度乘数**（设 `/players N` 人数为 $P \in \{1, 3, 5, 8\}$）：
   $$\text{RankMult} = \begin{cases} 5.2, & \text{守关魔神 (Boss)} \\ 2.8, & \text{金怪精英 (Elite)} \\ 1.0, & \text{普通怪物} \end{cases}, \qquad \text{PPMult} = 1 + 0.50 \times (P - 1)$$
3. **等级差效率与高阶衰减（`calcLevelXpEfficiency`）**：
   * 设等级差 $\Delta L = |L_c - L_m|$：$\Delta L \le 5$ 时无差额衰减（$1.0$）；$\Delta L > 5$ 时按差值阶梯递减（防止 Lv.1 越级混高图或高等级虐低级怪刷经验）。
   * $L_c \ge 75$ 起引入暗黑 2 后期冲榜渐进衰减系数（Lv.90+ 冲刺 Lv.93/Lv.99 需刷高区域等级恐怖地带）。
4. **恐怖地带（TZ）与毁灭小符（Anni）独立乘区**：
   $$\text{FinalXP} = \max\left(1, \operatorname{round}\left(\text{BaseXP} \times \text{RankMult} \times \text{PPMult} \times \eta_{\text{lvl}}\right)\right) \times \begin{cases} 1.45, & \text{处于恐怖地带 TZ} \\ 1.0, & \text{普通区域} \end{cases} \times \begin{cases} 1.10, & \text{10×4 矩阵已置入毁灭小符} \\ 1.0, & \text{未置入} \end{cases}$$

### 1.3 属性点与技能点总池守恒公式（`SanctuaryBuildAndCodex.getPointPools`）

| 点数类型 | 总获取量公式 | 消耗上限与约束 |
| :--- | :--- | :--- |
| **可用属性点总池** | $\text{TotalStat} = (L_c - 1) \times 5 + 5$（含 Lv.1 阿卡拉初始 $+5$ 赐福） | 自由分配至 `str / dex / vit / ene`，无单维硬上限 |
| **可用技能点总池** | $\text{TotalSkill} = (L_c - 1) + 1 + \text{BonusSkillPts}$（含初始 $+1$ 及三难度首通 D5 拉达曼特技能古卷） | 主专精 6 槽每槽硬上限 `20` 点；**副专精 4 槽每槽上限 `12` 点且 4 槽累计总池硬封顶 `24` 点** |
| **境界全技能里程碑** | $L_c \ge 30 / 60 / 90$ 时各自动永久获得 $+1$ 所有技能（最高 $+3$） | 直接计入 `st.all_skills` |

## 二、四维属性转化与角色全局面板聚合算法（`getHeroAggregatedStats`）

### 2.1 基础底数与四维属性收益表

角色裸装初始四维底数：**力量 `25`、敏捷 `25`、体力 `30`、精力 `25`**；裸装默认基础增益：`+20% FCR`、`+5% FHR`、`+8% 物理减伤 (DR%)`、`+80% 基础 MF`、四系抗性基准锚点 `+65%`（普通 `0%` 抗罚 / 噩梦 `-40%` 抗罚 / 地狱 `-100%` 抗罚）。

| 属性维度 | 总面板值公式 | 净超出值（$\Delta = \text{Tot} - \text{Base}$）攻防一体转化机制（`v48 方案 A`） | 里程碑断点 / 专精特权 |
| :--- | :--- | :--- | :--- |
| **力量 (Strength)** | $S_{\text{tot}} = 25 + b_{\text{str}} + S_{\text{gear}} + \lfloor \text{AllSkills} \rfloor$ | 增强伤害 $\text{ED}\% += \operatorname{round}(0.9 \times \Delta S)$；基础护甲 $\text{FlatDef} += \operatorname{round}(2.5 \times \Delta S)$ | **$S_{\text{tot}} \ge 156$ 【君主重装统御】**：永久奖励 **物理减伤 `+5% DR`、压碎打击 `+5% CB` 与四系全抗 `+12%`** |
| **敏捷 (Dexterity)** | $D_{\text{tot}} = 25 + b_{\text{dex}} + D_{\text{gear}} + \lfloor 2 \times \text{AllSkills} \rfloor$ | 全系暴击率 $\text{Crit}\% += \min(32, \lfloor 0.12 \times \Delta D \rfloor)$；压碎 $\text{CB}\% += \lfloor \Delta D / 18 \rfloor$；护甲 $\text{FlatDef} += \operatorname{round}(1.5 \times D_{\text{tot}})$；**双轨防御**：持真盾时格挡率 $\text{Block}\% = \min(75, B_0 + \lfloor 0.42 \times \Delta D \rfloor)$，**未持真盾（双爪/双斧/弓/杖/箭袋/魂匣）时转化为身法闪避率** $\text{DexDodge}\% = \min(28, \lfloor 0.14 \times \Delta D \rfloor)$（穿透法术按 $0.65\times$ 折算闪避） | **$D_{\text{tot}} \ge 136$ 【幻化剑圣】**：额外奖励 **攻速 `+15% IAS`、压碎 `+8% CB` 且暴击伤害倍率由 `1.45×` 晋升至 `1.62×`**；朔风游侠额外享 $\text{ED}\% += \operatorname{round}(1.6 \times \Delta D)$ 与穿刺率转化 |
| **体力 (Vitality)** | $V_{\text{tot}} = 30 + b_{\text{vit}} + V_{\text{gear}}$ | 基础生命池 $\text{AllocVitLife} = 4.5 \times \Delta V$；快速打击恢复 $\text{FHR}\% += \lfloor \Delta V / 10 \rfloor$ | 基础生命受副手 `CTA 战斗体制` 与 `橡木智者` 百分比二次乘算放大 |
| **精力 (Energy)** | $E_{\text{tot}} = 25 + b_{\text{ene}} + E_{\text{gear}} + \lfloor \text{AllSkills} \rfloor$ | 基础法力池 $\text{AllocEneMana} = 4.0 \times \Delta E$；回蓝 $\text{ManaRegen}\% += \operatorname{round}(1.2 \times \Delta E)$；**全系急速**：$\text{FCR}\% += \min(25, \lfloor 0.10 \times \Delta E \rfloor)$，$\text{IAS}\% += \min(15, \lfloor 0.06 \times \Delta E \rfloor)$；**双系增伤**：法系乘区 $1 + \min(0.85, 0.0032 \times \Delta E)$，**武学物理系亦享秘法附魔乘区** $1 + \min(0.38, 0.0016 \times \Delta E)$ | **$E_{\text{tot}} \ge 120$ 【赫拉迪姆冥思护盾】**：奖励 **`+10% FCR`** 并常驻激活冥思法力护盾——当法力 $> 15\%$ 上限时（保底不断蓝），受击伤害的 $R_{\text{ES}} = \min(32\%, 22\% + 2\% \times \lfloor (E_{\text{tot}} - 120)/35 \rfloor)$ 优先由法力池按 **`1 伤 : 0.8 蓝`** 高效抵消 |

### 2.2 最大生命、最大法力、副手 CTA 驻留与橡木图腾合成

1. **等级与装备基础池**（装备与护身符上的 `+X 生命 / +X 法力` 按 `2 倍` 计入基础池）：
   $$\text{BaseLife} = 240 + 8 \times L_c + 4.5 \times b_{\text{vit}} + \text{QuestLife} + 2 \times \text{GearMaxLife}$$
   $$\text{BaseMana} = 150 + 5.5 \times L_c + 4.0 \times b_{\text{ene}} + 2 \times \text{GearMaxMana}$$
2. **副手 II 栏《战争召唤 (CTA)》驻留机制**：
   * 只要主手或后台副手 II 栏穿戴含 `battle_orders_oskill` 的装备（无需手动切枪），自动激活【战斗指挥】`+1 所有技能`，并计算战斗体制等级：
     $$L_{\text{BO}} = \text{BO}_{\text{oskill}} + \text{AllSkills} + \min(2, \text{SwapShieldAllSkills}), \qquad \text{CTA}\% = \min(95, 32 + 3 \times L_{\text{BO}})$$
   * 与第五幕亚瑞特蛮卫随从【战斗体制姿态（`+25%`）】叠加时：
     $$\text{EffBO}\% = \max(\text{CTA}\%, \text{MercBO}\%) + \begin{cases} 10, & \text{两者同时存在} \\ 0, & \text{否则} \end{cases}$$
3. **荒野古祭司【橡木智者图腾】与副修苦修【先祖战旗】生命乘区**：
   * 主修荒野古祭司：$\text{BaseOak}\% = 35\%$；副修荒野古祭司：常规 $+15\%$（路线 A 满 `18` 点二阶显化升至 $+20\%$）；副修荆棘苦修者路线 A 满 `18` 点显化战旗额外 $+12\%$。
   * 最终面板最大血蓝：
     $$\text{MaxHP} = \operatorname{round}\left(\text{BaseLife} \times \left(1 + \frac{\text{EffBO}\%}{100}\right) \times \left(1 + \frac{\text{Oak}\%}{100}\right)\right)$$
     $$\text{MaxMana} = \operatorname{round}\left(\text{BaseMana} \times \left(1 + \frac{\text{EffBO}\%}{100}\right)\right)$$

### 2.3 自然回蓝与《眼光》冥思灵气公式（每 Tick = 40ms 恢复量）

取主角自身、存活随从、存活钢铁石魔三者最高的冥思灵气等级 $L_{\text{med}}$：
$$\text{MedBase} = \begin{cases} 2.5 + 0.08 \times L_{\text{med}}, & L_{\text{med}} > 0 \\ 0.8, & L_{\text{med}} = 0 \end{cases}, \qquad \Delta\text{Mana}_{\text{tick}} = \text{MedBase} \times \left(1 + \frac{\text{ManaRegen}\%}{100}\right)$$

### 2.4 总防御力、命中率（CTH）与全局防溢出硬护栏

* **主角总防御力**：
  $$\text{GlobalDef}\% = \operatorname{round}(0.25 \times \text{GearEDef}\%) + \underbrace{55}_{\text{圣堂持盾神圣护盾}} + \underbrace{35}_{\text{A3铁狼冰甲姿态}}$$
  $$\text{TotalDef} = \max\left(120, \operatorname{round}\left((110 + 9 L_c + \text{RawEquippedDef} + \text{FlatDef}) \times \left(1 + \frac{\text{GlobalDef}\%}{100}\right)\right)\right)$$
* **暗黑 2 物理攻击命中率公式（`calcMonsterHitChance`）**：
  $$\text{AR}_m = \operatorname{round}\left((130 + 36 L_m) \times \begin{cases} 1.32, & \text{Boss} \\ 1.14, & \text{Elite} \\ 1.0, & \text{Normal} \end{cases}\right), \qquad \text{CTH} = \operatorname{clamp}\left(\frac{2 \cdot \text{AR}_m}{\text{AR}_m + \text{Def}} \cdot \frac{L_m}{L_m + L_t},\ 0.12,\ 0.95\right)$$
* **全局百分比硬上限护栏（`v43+` 强制收口）**：
  * **物理伤害减免 `DR%`**：常规职业上限 `50%`；**夜帷刺客主修上限 `60%`**（自带影散被动：$\text{FadeDR} = \min(25, \lfloor \max(0, \overline{R_{\text{火冰电未封顶}}}) / 6 \rfloor)$）。
  * **四系抗性上限 `MaxResCap`**：常规职业基础 `75%`，**圣堂裁决官主修基础 `85%`**；装备 `+最大抗性上限` 最多累加 `+10%`（常规封顶 `90%`，叠加 A3 铁狼冰甲 `+5%` 极限封顶 `95%`，下限 `-100%`）。
  * **盾牌格挡率**：`≤ 75%`；**压碎性打击 `CB%`**：`≤ 95%`；**敌方抗性穿透 `Pierce`**：`≤ 95%`；**致命暴击 / 撕裂伤口 / 箭矢穿刺**：`≤ 100%`；**副职跨界技能冷却缩减 `CrossCDR%`**：`≤ 55%`。

## 三、动作帧率断点表（FCR / IAS / FHR / 飞图过渡帧）

### 3.1 法系与混合职业施法 / 攻击帧数公式（`calcMasteryActionFrames`，25fps 基准，帧数越小越快）

1. **苍穹司祭（`storm_sorcery`）& 圣骸炼金师（`necrotic_artifice`）& 司辰秘术师（`horadric_arcanist`）**：
   采用原版 1.10+ 有效施法递减公式：
   $$\text{EFCR} = \min\left(75, \left\lfloor \frac{\text{FCR} \times 120}{\text{FCR} + 120} \right\rfloor\right), \qquad \text{Step} = \left\lfloor \frac{256 \times (100 + \text{EFCR})}{100} \right\rfloor$$
   * **苍穹司祭路线 A（纯电主攻 `chain_light / light_bolt`）独立闪电帧**：
     $$F_{\text{light}} = \left\lceil \frac{256 \times 19}{\text{Step}} \right\rceil \implies \text{断点：} 0\%(19\text{f}) / 7\%(18\text{f}) / 15\%(17\text{f}) / 23\%(16\text{f}) / 35\%(15\text{f}) / 52\%(14\text{f}) / 78\%(13\text{f}) / 117\%(12\text{f}) / 194\%(11\text{f})$$
   * **标准法系帧（苍穹路线 B 冰火、圣骸、司辰及传送术）**：
     $$F_{\text{cast}} = \left\lceil \frac{256 \times 14}{\text{Step}} \right\rceil - 1 \implies \text{断点：} 0\%(13\text{f}) / 9\%(12\text{f}) / 20\%(11\text{f}) / 37\%(10\text{f}) / 63\%(9\text{f}) / 105\%(8\text{f}) / 200\%(7\text{f})$$
   * **司辰秘术师超频特权**：当奥术炉温 $\text{ArcaneHeat} \in [60, 88]$ 时，最终帧数 $F = \max(7, F - 2)$。

2. **圣堂裁决官路线 A（祝锤/天堂之拳法系）**：
   * `FCR` 断点：`<9%(15f)`、`9%(14f)`、`18%(13f)`、`30%(12f)`、`48%(11f)`、`75%(10f)`、`≥125%(9f)`。

3. **荒野古祭司路线 A（极地风火人形态）**：
   * `FCR` 断点：`<20%(13f)`、`20%(12f)`、`46%(11f)`、`68%(10f)`、`99%(9f)`、`≥163%(8f)`。

4. **朔风游侠（弓弩 / 雷标远程，`valkyrie_ranger`）**：
   * 综合弓速评分 $V_{\text{bow}} = \operatorname{round}(1.45 \times \text{IAS} + 0.25 \times \text{FCR})$：
   * 断点：`<22(11f)`、`22(10f)`、`48(9f)`、`80(8f)`、`≥120(7f 满档极速)`。

5. **武学 / 近战 / 陷阱系（荆棘苦修者、夜帷刺客 A/B、圣堂路线 B 狂热盾击、荒野路线 B 狼熊变形）**：
   * 融合速度评分（陷阱系 FCR 折算权重 `0.92`，纯近战 `0.78`）：
     $$V_{\text{eff}} = \operatorname{round}\left(\max(\text{FCR} \times w_{\text{fcr}},\ 1.38 \times \text{IAS}) + 0.35 \times \min(\text{FCR}, \text{IAS})\right)$$
   * 断点：`<18(12f)`、`18(11f)`、`35(10f)`、`58(9f)`、`86(8f)`、`≥125(7f 满档)`。

6. **冰冻与衰老诅咒帧恶化 & 出招打击判定点**：
   * 未拥有 `无法冰冻 (CBF)` 且处于冰缓态：$F \leftarrow \lceil 1.35 \times F \rceil$；中敌方【衰老】诅咒：$F \leftarrow \lceil 1.26 \times F \rceil$（无视防冰）。
   * 技能实际出手帧（前摇结束点）：$\text{ActionFrame} = \max(1, \lfloor 0.46 \times F \rfloor)$。

### 3.2 快速打击恢复（`calcSorcFhrFrames`）、佣兵戳刺（`calcMercJabFrames`）与跑图过渡帧

* **主角受击硬直帧（FHR，单次受击扣血超过最大生命阈值触发）**：
  $$\text{EFHR} = \left\lfloor \frac{\text{FHR} \times 120}{\text{FHR} + 120} \right\rfloor, \quad \text{Step} = \left\lfloor \frac{256 \times (50 + \text{EFHR})}{100} \right\rfloor, \quad F_{\text{fhr}} = \left\lceil \frac{256 \times 8}{\text{Step}} \right\rceil - 1$$
  对应原版断点：`0%(15f) / 5%(14f) / 9%(13f) / 14%(12f) / 20%(11f) / 30%(10f) / 42%(9f) / 60%(8f) / 86%(7f) / 142%(6f) / 280%(5f)`。
* **近战随从攻击帧（融合 IAS 与武器基础速度 `WSM`，如巨长斧 `WSM = -10`、幻化之刃 `WSM = -30`）**：
  $$\text{EIAS} = \operatorname{clamp}\left(\left\lfloor \frac{\text{IAS} \times 120}{\text{IAS} + 120} \right\rfloor - \text{WSM},\ -85,\ 75\right), \quad F_{\text{merc}} = \max\left(4, \left\lceil \frac{256 \times 14}{\max(38, \lfloor 256(100+\text{EIAS})/100 \rfloor)} \right\rceil - 1\right)$$
  若主角穿戴《谜团》（`teleport_oskill > 0`），随从享受传送贴脸缩帧：$F_{\text{merc}} = \max(6, F_{\text{merc}} - 1)$ 且伤害 $\times 1.28$。
* **波次间寻敌 / 飞图过渡帧（`getMobilityProfile`）**：
  * 拥有传送能力（法系专精 / 《谜团》 / 副手聚气传送杖）：自动取主副手较高的 FCR 计算标准传送帧（`7~13` 帧）。
  * 纯徒步冲锋：按高跑 `FRW%` 压缩波次寻敌真空帧（默认 `16` 帧随 `FRW` 递减至最低 `8` 帧）。

## 四、`65 : 35` 双核专精、协同斜率与二阶战场显化算法

### 4.1 主专精 6 槽技能树内部互协与跨分支继承（`calcPrimarySkillMultiplier`）

设主专精 6 个技能槽投入点数为 $[r_0, r_1, r_2, r_3, r_4, r_5]$（每槽上限 `20`），其中 $r_2, r_3$ 为路线 A 的【群攻 / 单体】主攻槽，$r_4, r_5$ 为路线 B 的【群攻 / 单体】主攻槽：

* **路线切换 `75%` 保底继承**：切至路线 B 时，有效群攻等级 $R_{\text{aoe}} = \max(r_4, \lfloor 0.75 r_2 \rfloor)$，有效单体等级 $R_{\text{sin}} = \max(r_5, \lfloor 0.75 r_3 \rfloor)$；另一分支已投点数转化为跨分支协同 $\text{CrossSyn} = (r_{\text{另一分支群}} + r_{\text{另一分支单}}) \times k_{\text{cross}}$。
* **技能树总乘数（封顶 `18.0×`）**：
  $$M_{\text{tree, AoE}} = \min\left(18.0,\ (1 + R_{\text{aoe}} \cdot k_{\text{aoe}}) \times (1 + R_{\text{sin}} \cdot k_{\text{sin}\to\text{aoe}} + \text{CrossSyn}) \times (1 + S_{\text{sec}} \cdot k_{\text{sec,aoe}}) \times M_{\text{tier2}}\right)$$
  $$M_{\text{tree, Single}} = \min\left(18.0,\ (1 + R_{\text{sin}} \cdot k_{\text{sin}}) \times (1 + R_{\text{aoe}} \cdot k_{\text{aoe}\to\text{sin}} + \text{CrossSyn}) \times (1 + S_{\text{sec}} \cdot k_{\text{sec,sin}}) \times M_{\text{tier2}}\right)$$
  其中副专精总投入点 $S_{\text{sec}} = \min(24, s_0+s_1+s_2+s_3)$，当 $S_{\text{sec}} \ge 18$ 时二阶显化额外赋予 $M_{\text{tier2}} = 1.08$。

| 主专精修会 | 路线 A 斜率 `[群/级, 单协群, 单/级, 群协单, 跨支]` | 路线 B 斜率 `[群/级, 单协群, 单/级, 群协单, 跨支]` | 流派定位差异 |
| :--- | :--- | :--- | :--- |
| **苍穹司祭** | `[3.9%, 2.2%, 4.2%, 2.1%, 0.9%]` | `[3.6%, 1.5%, 3.7%, 1.6%, 1.0%]` | A 纯电高频陡峭互协 / B 冰火双系均衡覆盖 |
| **圣骸炼金师** | `[3.0%, 1.8%, 4.4%, 2.1%, 0.8%]` | `[4.4%, 2.1%, 2.7%, 1.2%, 0.9%]` | A 白骨噬魂单点高穿 / B 剧毒尸爆广域清屏 |
| **司辰秘术师** | `[3.5%, 1.7%, 3.5%, 1.7%, 0.9%]` | `[4.1%, 1.9%, 4.5%, 2.0%, 1.0%]` | A 恒温星轨双轨平衡 / B 奇点坍缩双高爆发 |
| **荆棘苦修者** | `[3.8%, 1.6%, 3.3%, 1.4%, 0.8%]` | `[2.7%, 1.3%, 4.8%, 2.3%, 0.9%]` | A 双刃旋风多段顺劈 / B 舍身狂暴极道处决 |
| **圣堂裁决官** | `[4.3%, 2.1%, 3.1%, 1.5%, 0.8%]` | `[3.1%, 1.4%, 4.6%, 2.1%, 0.8%]` | A 螺旋祝锤力场清场 / B 必中盾击弑神特化 |
| **夜帷刺客** | `[4.2%, 2.0%, 3.0%, 1.4%, 0.8%]` | `[3.3%, 1.5%, 4.7%, 2.2%, 0.9%]` | A 五塔齐射阵地火力 / B 凤凰双爪五连终结 |
| **朔风游侠** | `[4.0%, 1.7%, 3.3%, 1.5%, 0.8%]` | `[3.9%, 1.9%, 4.7%, 2.2%, 0.9%]` | A 满穿排箭扇面覆盖 / B 裂变雷标四重雷矛 |
| **荒野古祭司** | `[3.7%, 1.8%, 3.3%, 1.5%, 0.8%]` | `[3.3%, 1.5%, 4.3%, 2.0%, 0.8%]` | A 极地风火持续席卷 / B 狼熊狂怒撕裂碎颅 |

### 4.2 副专精 `24` 点封顶、`16` 套 `A/B` 支援倾向逐点收益与 `18` 点二阶战场显化

* **点数规则**：副专精 4 槽 $[s_0, s_1, s_2, s_3]$ 单槽上限 `12` 点，4 槽合计硬上限 `24` 点；第 4 槽 $s_3$ 统一额外提供跨界主动技冷却缩减 $\text{CrossCDR}\% += \operatorname{round}(2.4 \times s_3)$（封顶 `55%`，后台脉冲周期 $T_{\text{pulse}} = \max\left(28, \operatorname{round}\left(T_{\text{base}} \times (1 - \text{CrossCDR}\%/100)\right)\right)$ Tick，严格后台独立触发、不抢占主职动作帧）。
* **跨职技能词缀 `65%` 折算（`getEffectiveHeroSkillBonus`）**：装备上的单系技能词缀（如 `+女巫技能`）在对应职业为主修时按 `100%` 计入，为副修时按 $\operatorname{round}(0.65 \times V)$ 计入。
* **一阶觉醒（$S_{\text{sec}} \ge 6$）与二阶显化（$S_{\text{sec}} \ge 18$）**：
  * $S_{\text{sec}} \ge 6$：激活 56 种双职阶位专属【圣契（Keystone）】，赋予基础独立增伤 $1.12 \times (1 + 0.008 \times S_{\text{sec}})$。
  * $S_{\text{sec}} \ge 18$：激活下方二阶常驻属性奖励，并在战场上具象化出副职协战实体或法器。

| 副专精修会 | 倾向 | 槽 0 ($s_0$) 每点收益 | 槽 1 ($s_1$) 每点收益 | 槽 2 ($s_2$) 每点收益 | 满 `18` 点二阶战场显化实体与常驻特典 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **苍穹司祭** | **A 雷云感电** | `+2.0% FCR`, `+3.5% 回蓝` | `+2.2% 电抗`, `+10 法力` | `+1.25% 穿透` | 悬浮苍穹感电雷球（额外 `+6% 穿透` + 高频落雷削抗） |
| **苍穹司祭** | **B 凛冬霜甲** | `+1.5% FCR`, `+1.5% IAS` | `+2.0% 冰/火抗`, `+0.75% 物免` | `+1.15% 穿透`, `+1.3% 暴击` | 极寒霜星棱镜（额外 `+6% 物免` + 周期冰封新星缓速） |
| **圣骸炼金师** | **A 白骨构装** | `+4.5% 召唤统御` | `+0.9% 物免`, `+2.2% 毒抗` | `+1.1% 穿透`, `+2.0% 撕裂` | 双生重装圣骸骨卫（额外 `+22% 召唤统御` + 骨卫替身协战） |
| **圣骸炼金师** | **B 瘟疫尸爆** | `+3.0% 召唤`, `+1.5% 跨界急速` | `+2.5% 毒抗`, `+8 生命` | `+1.35% 穿透`, `+2.4% 撕裂` | 秽血自动引尸魂灯（击杀自动引爆尸骸造成范围伤害，带防递归锁） |
| **司辰秘术师** | **A 时空超频** | `+1.6% FCR`, `+1.6% IAS` | `+1.6% 全抗`, `+1.0% 谐振` | `+2.0% 奥术超频` | 赫拉迪姆副星盘（额外 `+12% 跨界急速` + 周期推迟敌方读条） |
| **司辰秘术师** | **B 奇点引力** | `+1.8% FCR`, `+1.0% 暴击` | `+1.5% 全抗`, `+1.1% 谐振` | `+2.2% 超频`, `+0.9% 穿透` | 敌阵引力奇点（额外 `+5% 穿透` + 周期黑洞坍缩轰击） |
| **荆棘苦修者** | **A 战吼挖尸** | `+1.6% IAS`, `+0.5% 吸血` | `+13 生命`, `+5% 增强防御` | `+1.0% CB`, `+6% MF` | 先祖剖尸战旗（全队生命额外 `+12%`、`+25% MF` + 精英战利品追抽） |
| **荆棘苦修者** | **B 沸血狂战** | `+2.1% IAS`, `+0.55% 吸血` | `+9 生命`, `+2.0% 沸血乘区` | `+1.35% CB`, `+2.0% 撕裂` | 亚瑞特狂战先祖灵（额外 `+10% 沸血乘区` + 先祖幻影重劈） |
| **圣堂裁决官** | **A 圣盾庇护** | `+5% ED`, `+1.5% FCR` | `+2.0% 全抗`, `+0.25% 抗上限` | 持盾 `+1.6% 格挡` | 撒卡兰姆守护双祝锤（额外 `+6% 格挡`、`+5% 物免` + 环绕祝锤） |
| **圣堂裁决官** | **B 狂热审判** | `+7.5% ED`, `+1.6% IAS` | `+1.5% 全抗`, `+1.0% CB` | `+1.15% 穿透`, `+1.0% 暴击` | 狂热十字战纹阵（额外 `+45% ED`、`+14% IAS` + 天堂神雷协击） |
| **夜帷刺客** | **A 机括哨卫** | `+1.4% FCR/IAS`, `+1.5% 高跑` | `+1.0% 物免` | `+2.0% 机关协同`, `+0.9% 穿透` | 双生协战雷光哨卫塔（额外 `+18% 机关协同` + 自动雷光齐射） |
| **夜帷刺客** | **B 武学影刃** | `+2.0% IAS`, `+2.0% 高跑` | `+1.0% 物免` | `+1.45% 暴击`, `+2.2% 撕裂` | 夜帷暗影大师幻象（额外 `+8% 暴击` + 暗影分身高频背刺） |
| **朔风游侠** | **A 穿刺女武神** | `+1.8% IAS`, `+2.2% 穿刺` | `+1.2% 高跑` | `+1.4% 暴击`, `+5% ED` | 升华金翼女武神（前排独立召唤先锋高频枪击协战） |
| **朔风游侠** | **B 雷标内视** | `+1.6% IAS`, `+1.2% FCR`, `+1.8% 穿刺` | `+2% 电抗` | `+1.15% 穿透`, `+1.1% 暴击` | 风暴内视鹰阵（额外 `+6% 穿透` + 周期挂载猎人暴击印记） |
| **荒野古祭司** | **A 橡木风甲** | `+1.6% FCR`, `+3.5% 召唤` | `+13 生命` | `+2.2% 冰/火抗`, `+0.8% 物免` | 强化橡木极地飓风环（橡木生命加成由 `15%` 升至 `20%` + 冰风环绕） |
| **荒野古祭司** | **B 荒野狼群** | `+4.5% 召唤`, `+1.2% IAS` | `+11 生命` | `+1.2% CB`, `+2.0% 撕裂` | 双生荒野狂狼（额外 `+24% 召唤统御` + 2 只活体狂狼扑咬） |

## 五、主角技能伤害管线与特殊打击公式（`executeHeroSkill` & `damageEnemy`）

### 5.1 六大独立乘区总公式

主角每次施放主攻技能（槽 2 群攻 `chain_light` 或槽 3 单体 `light_bolt`）时，先计算基础伤：
$$\text{BaseDmg} = \text{SkillBaseRoll} \times \text{LvlScale}(L_c) + \begin{cases} \operatorname{round}(1.18 \times W_{\text{roll}}) + 0.62 \times \text{GriefFlat}, & \text{武学群攻} \\ \operatorname{round}(1.78 \times W_{\text{roll}}) + 0.62 \times \text{GriefFlat}, & \text{武学单体} \\ 0, & \text{纯法系} \end{cases}$$
其中等级缩放曲线为：
$$\text{LvlScale}(L_c) = 0.16 + 0.84 \times \left(\frac{\operatorname{clamp}(L_c, 1, 99)}{85}\right)^{1.15}$$

随后依次叠乘 **6 大独立乘区**（总乘数硬上限 `480×`，单次最终伤害硬上限 `2,500,000`）：

1. **装备有效技能等级乘区（`skillMult`，12 级后软递减防指数崩坏）**：
   $$M_{\text{skill}} = 1 + 0.075 \times \min(12, S_{\text{eff}}) + 0.038 \times \max(0, S_{\text{eff}} - 12)$$
2. **增强伤害 / 精力法伤乘区（`edMult`）**：
   * 武学物理/混合系（1200% ED 后软折算）：$M_{\text{ed}} = 1 + \frac{\min(1200, \text{ED}\%)}{480} + \frac{\max(0, \text{ED}\% - 1200)}{1200}$（若携带狂热灵气额外获得 `+180% ED` 与 `+35% IAS`）。
   * 纯法系：$M_{\text{ed}} = 1 + \min(0.85, 0.003 \times b_{\text{ene}})$。
3. **主副技能树协同乘区（`treeMult`）**：见第四章 $M_{\text{tree}} \in [1.0, 18.0]$。
4. **双专精圣契谐振乘区（`keystoneMult`）**：
   $$M_{\text{ks}} = \begin{cases} 1.12 \times (1 + 0.008 \cdot S_{\text{sec}}), & S_{\text{sec}} \ge 6 \\ 1.0, & S_{\text{sec}} < 6 \end{cases} \times \left(1 + \min\left(1.8,\ \frac{\text{KeystoneSynergy}\%}{140}\right)\right)$$
5. **专精统御词缀与残血狂暴乘区（`customClassMult`）**：
   * 法系 / 苍穹 / 司辰：$\times \left(1 + \min(1.6, \text{ArcaneOverclock}\% / 150)\right)$
   * 武学 / 苦修 / 狼熊德鲁伊：$\times \left(1 + \min(1.8, \text{BloodFury}\% / 140) + B_{\text{missingHp}}\right)$，其中已损生命比例 $r_{\text{miss}} = 1 - \frac{\text{HP}}{\text{MaxHP}}$，苦修路线 B 为 $0.22 + 0.65 r_{\text{miss}}$，其余武学为 $0.25 r_{\text{miss}}$。
   * 夜帷 / 圣骸 / 游侠路线 B：$\times \left(1 + \min(1.6, \text{MartialSentrySync}\% / 145)\right)$
   * 陷阱 / 圣骸 / 极地风德：$\times \left(1 + \min(1.10, \text{SummonPackPower}\% / 210)\right)$
6. **致命暴击乘区（`critMult`）**：
   * 目标挂有游侠【猎人印记】时暴击率额外 `+22%`，面板暴击判定上限 `92%`，触发暴击时 $M_{\text{crit}} = 1.45$（否则 $1.0$）。

### 5.2 特效打击：百分比削血、压碎性打击（CB）、撕裂伤口（OW）、背刺与超杀顺劈

* **苍穹司祭独有【静电立场】**：瞬间削减敌人当前生命 $(14 + 0.35 \times r_1)\%$（地狱难度最多削至最大生命的 `52%` 下限）。
* **压碎性打击（Crushing Blow）**：触发概率 `CB%`（上限 `95%`），按目标当前生命比例附加物理削血（普通/精英 `1/9`、守关魔神 `1/18`、红门超级魔神 `1/28`，单次上限为目标最大生命的 `5.5%`）。
* **撕裂伤口（Open Wounds）**：触发概率 `OW%`，施加持续 `125 Ticks (5.0s)` 的流血状态，持续跳血并**完全锁死红门魔神的高速每秒自愈**。
* **夜帷暗影潜行首击背刺**：开波针对精英/首领的第一击必定触发 `2.15×` 破甲背刺倍率。
* **近战先锋破阵顺劈（Overkill Cleave）**：仅限近战先锋流派且 `FRW ≥ 15%`、超杀溢出伤害 $\ge 25$ 时，将超杀部分的 $\min(0.85, 0.30 + 0.008 \times \text{FRW})$ 顺劈传导给下一名存活敌人（若当前波已清场则最多暂存 `22,000` 动量伤害至下一波首击）。

## 六、抗性穿透、破免机制与玩家受击减伤链

### 6.1 敌方有效抗性与破免结算链（`calcEnemyEffectiveLightRes`）

设怪物原始对应属性抗性为 $R_{\text{raw}}$（双属性混合技能自动选取怪物抗性较低的一系结算；金怪词缀叠加严格遵守暗黑 2 **最多双系免疫 $\ge 100\%$ 硬上限法则**，第三系抗性最多封顶 `95%`）：

1. **破免超大护身符（Sunder Charm）前置锁顶**：
   * 若 `10×4` 矩阵已置入破免大板且 $R_{\text{raw}} \ge 100\%$，先强制将怪物抗性锁为 $R_{\text{base}} = 95\%$（代价：元素系扣自身本系抗性 `-72%`，毒魔系扣毒抗 `-55%`，物理系扣物免 `-15%`）。
2. **光环与诅咒剥离（信念灵气 + 降低抵抗 / 衰老破甲）**：
   * 信念灵气等级 $L_{\text{conv}} = \max(\text{主角}, \text{存活随从}, \text{存活铁魔})$，元素破抗值 $P_{\text{conv}} = \min(150, 25 + 5 L_{\text{conv}})$；叠加主职第 1 槽诅咒破抗 $P_{\text{curse}}$ 得 $P_{\text{aura+curse}}$。
   * **原版 `1/5` 破免折减铁律**：当怪物原始处于免疫态（$R_{\text{raw}} \ge 100\%$，无论是否携带破免板），光环与诅咒按 **`1/5` 效率** 生效：
     $$R_{\text{mid}} = R_{\text{base}} - \left\lfloor \frac{P_{\text{aura+curse}}}{5} \right\rfloor$$
     若未带破免板且折算后 $R_{\text{mid}} \ge 100\%$，怪物保持**完全免疫**。对非免疫怪物（$R_{\text{raw}} < 100\%$），光环与诅咒 `100%` 全额扣减：$R_{\text{mid}} = R_{\text{base}} - P_{\text{aura+curse}}$。
3. **装备直接减抗词缀（彩虹刻面 / 格里风 / 新月等 `enemy_light_res_pierce`）**：
   * 仅在怪物已被破免或天生非免疫时全额生效（物理系按 `65%` 效率折算装备穿透；A3 铁狼随从穿透按 `65%` 共享给主角），最终有效抗性锁定在 $[-100\%, 99\%]$，最终伤害乘以 $(1 - R_{\text{final}} / 100)$。

### 6.2 玩家与随从受击减伤判定链（`stepSingleTick` 第 4 阶段）

怪物每次攻击读条满帧时，按以下严格先后顺序结算：

1. **随从前排仇恨分流**：基础嘲讽率 A5 蛮卫 `82%` > A2 米山 `68%` > A3 铁狼 `34%` > A1 游侠 `22%`（远程狙击怪按 `1 - snipeProb` 降低随从拦截率；电鬼/红电贯通攻击同时对随从造成 `58%` 溅射）。
2. **《谜团》相位折跃闪避**：穿戴含 `+1 传送` 装备时，`24%` 概率直接相位折跃规避本次单体打击。
3. **护甲偏斜检定（`AR vs TotalDef`）**：非必中法术（`!bypassDef`）且非红门超级魔神时，按 `calcMonsterHitChance` 检定闪避。
4. **专精专属格挡 / 闪避三连 / 武器招架**：圣堂裁决官神圣护盾满格挡、朔风游侠闪避三连、夜帷双爪武器格挡；其他持真盾职业按 `0.55 × shield_block_pct` 检定常规盾牌格挡。
5. **元素抗性 / 物理减免与诅咒剥离**：受敌方信念审判（火/冰/电 `-80%`）、降低抵抗（四系同扣）、伤害加深（物理减免 `-100%`）实时扣减后按有效抗性/物免结算。
6. **护体吸收盾分担**：苍穹司祭【雷云能量护盾】按 $\min(48\%, (24+r_0)\%)$ 由法力池分担伤害；圣骸【白骨护甲】与荒野【极地飓风甲】优先抵扣吸收护盾值。
7. **受击硬直（FHR）与无形防具磨损**：单次净掉血超过最大生命硬直阈值时进入 $F_{\text{fhr}}$ 帧受击硬直；主角穿戴的非不灭无形防具按概率扣减耐久（随从身上的无形装备 **100% 永不掉耐久**）。

## 七、物品掉率、MF 递减、符文金字塔与圣杯加成（`onMonsterKilled`）

### 7.1 15 层深渊迷雾 `NoDrop` 空掉率衰减与 `/players N` 放大

1. **15 层深渊基础空掉率（`calcDeliriumMetrics`，深度 $d \in [1, 15]$，基准人数 $B = 3 + \text{星盘群怪等级}$）**：
   $$\text{exp} = \left(1 + \left\lfloor \frac{B - 1}{2} \right\rfloor\right) + 0.32 \times (d - 1), \qquad p = \left(\frac{100}{160}\right)^{\text{exp}}, \qquad \text{BaseEmpty} = \frac{\lfloor 60p / (1-p) \rfloor}{60 + \lfloor 60p / (1-p) \rfloor}$$
   同时每深入 1 层带来深渊环境抗性压制 `6 × (d - 1)%` 与怪物强度倍率 `1 + 0.16 × (d - 1)`。
2. **怪物死亡实际空掉率（`noDropProb`）**：
   * 守关魔神固定仅 `1%` 空掉率；普通/精英怪为：
     $$P_{\text{nodrop}} = \left(\max(0.02, \text{BaseEmpty})\right)^{1 + 0.6 \times \text{AtlasPack} + 0.42 \times (P - 1) + (\text{isElite} ? 0.85 : 0)}$$
   * **荆棘苦修者【寻找物品 (挖尸)】特权**：怪物死亡生成尸骸后，苦修者按技能概率对尸骸发起**无视 `NoDrop` 的第二次完整装备/符文独立抽取**（崔凡克议会等高密精英收益翻倍）。

### 7.2 通货、宝珠、破免板与世界之石碎片独立掉落率

| 掉落类别 | 触发条件与精确概率公式 |
| :--- | :--- |
| **金币掉落** | $\text{Gold} = \max\left(18, \operatorname{round}\left((26 + 16 L_m) \times M_{\text{rank}} \times (1 + 0.0035 \cdot \text{MF}) \times (1 + 0.5(P-1))\right)\right)$，其中 $M_{\text{rank}}$ 为普通 `1.0` / 精英 `3.2` / 魔神 `8.5` |
| **守关魔神必掉** | 每次击杀守关魔神固定必掉：`永恒余烬 +1`、`异界星盘点 +1` |
| **世界之石碎片** | $P_{\text{ws}} = (\text{isElite} ? 0.16 : 0.03) + 0.22 \times \text{AtlasWorldstoneRank}$ |
| **赫拉迪姆终局宝珠** | 仅 $L_m \ge 36$ 的精英/魔神/奶牛掉落：$P_{\text{jwl}} = (\text{地狱} ? 0.11 : 0.05) \times (\text{TZ} ? 1.75 : 1.0) \times (1 + 0.12(P-1)) \times M_{\text{cow}}$（牛王 $6.5\times$，普通地狱牛 $1.85\times$） |
| **地狱破免超大板** | 仅地狱难度精英/魔神掉落：$P_{\text{sunder}} = (\text{账号未拥有破免板} ? 0.22 : 0.045) \times (\text{TZ} ? 1.8 : 1.0)$（未拥有时高爆率保底首块） |
| **红门三钥（地狱）** | 遗忘高塔女伯爵掉【恐惧之钥】、神秘避难所/崔凡克掉【憎恨之钥】、尼拉塞克神殿掉【毁灭之钥】（受 `/players N` 加成） |

### 7.3 符文金字塔掉落率与陡峭化权重表（`v49 RUNES`）

1. **第一层：是否掉落符文（常规图降频约 `72%`，回归暗黑 2 定向刷符节奏）**：
   $$P_{\text{rune}} = \min\Big(0.55,\; P_{\text{base}} \times (\text{女伯爵精英} ? 2.10 : 1.0) \times (1 + 0.15 \times \text{AtlasRuneEcho})\Big)$$
   $$P_{\text{base}} = \begin{cases} 0.220, & \text{秘密奶牛关·牛王} \\ 0.135, & \text{符文节点(高塔/避难所/崔凡克/熔炉)精英} \\ 0.065, & \text{守关魔神 Boss} \\ 0.030, & \text{秘密奶牛关·普通牛} \\ 0.024, & \text{常规精英} \\ 0.016, & \text{符文节点普通怪} \\ 0.0075, & \text{常规普通小怪} \end{cases}$$
2. **第二层：难度最高符文号数锁与陡峭金字塔加权抽取**：
   * 普通难度最高掉落至 **`12# Sol`**；噩梦难度最高掉落至 **`21# Pul`**；地狱难度解锁全部 **`33# Zod`**。
   * 在满足号数上限的池中按 `dropWeight` 加权抽取（`P(i) = weight_i / Σ weight`）：
     * 开荒低号区：`1# El (110)`、`3# Tir (105)`、`5# Eth (95)`、`6# Ith (90)`、`7# Tal (92)`、`8# Ral (88)`、`9# Ort (82)`、`10# Thul (76)`、`11# Amn (68)`、`12# Sol (60)`。
     * 中号过渡区：`13# Shael (28)`、`14# Dol (21)`、`15# Hel (18)`、`18# Ko (8.2)`、`21# Pul (3.8)`、`22# Um (2.3)`、`23# Mal (1.5)`。
     * 高号稀缺金字塔区：`24# Ist (0.95)`、`26# Vex (0.40)`、`27# Ohm (0.26)`、`28# Lo (0.18)`、`29# Sur (0.11)`、`30# Ber (0.068)`、`31# Jah (0.052)`、`32# Cham (0.030)`、`33# Zod (0.016)`。

### 7.4 两阶段部位均衡 TC、64+ 词缀池、隐式基底与品质级联（`v49`）

1. **第一阶段：难度 `qlvl` 分层与八大部位均衡抽样（彻底解决盾牌被武器淹没问题）**：
   * 难度底材上限：普通（$L_m < 36$）限 `qlvl ≤ 44`（涵盖鸢盾 `8`、白骨盾 `16`、纹章圣盾 `22`、干瘪祭祀颅 `14`、猎箭袋 `18`）；噩梦（$36 \le L_m < 68$）限 `qlvl ≤ 78`（涵盖圆型盾 `41`、冷酷之盾 `46`、统治者大盾 `72`）；地狱（$L_m \ge 68$）全开至 `TC87`。
   * **部位均衡权重桶**：`主手武器 22%` / **`真盾牌 10%` + `专属副手(箭袋·魂匣) 6%`（合计副手 `16%`）** / `胸甲 12%` / `头盔 12%` / `手套·战靴·腰带 17%` / `项链·戒指 12%` / `随从专武专甲 9%`（$L_m \ge 24$）。
   * **职业专属隐式基底词缀（`rollBaseImplicitAutomods`）**：纹章圣盾自带 `+12~26%` 全抗、撒卡兰姆圣盾自带 `+30~45%` 全抗；箭袋自带 `+8~24%` 穿刺；魂匣自带全抗或召唤统御；法球自带法力或奥术超频；兽灵狼头自带生命。
2. **暗金有效寻魔率递减公式（因子 250，`calcEffectiveUniqueMf`）**：
   $$\text{EffMF}_{\text{uniq}} = \begin{cases} \max(0, \text{MF}), & \text{MF} \le 10 \\ \left\lfloor \dfrac{\text{MF} \times 250}{\text{MF} + 250} \right\rfloor, & \text{MF} > 10 \end{cases}$$
3. **第二阶段：装备品质级联与变量随机机制**：
   * 设怪物阶级品质系数 $M_q$：守关魔神 `2.2` / 精英 `1.0` / 普通小怪 `0.35`：
   * **① 暗金（Unique）**：$P_{\text{uniq}} = 0.065 M_q (1 + \text{EffMF}_{\text{uniq}} / 100)$。所有浮动词缀独立滚 `[min, max]`，平均满变度 $\ge 95\%$ 自动铭刻 **`[★满变]`**（并支持 `5%` 无形暗金与摩西祝福之环天生 `2孔`）；无对应暗金时降级为 `5~6` 词缀高潜能亮金。
   * **② 绿色职业套装（Set）**：$P_{\text{set}} = 0.052 M_q (1 + \text{EffMF}_{\text{uniq}} / 90)$。
   * **③ 亮金（Rare）**：$P_{\text{rare}} = (\text{Boss} ? 0.42 : \text{Elite} ? 0.28 : 0.16) \times (1 + \text{MF} / 320)$。从 **64 条分档词缀库**（含单系高抗、敏/体/精/黄道全属性、盾牌偏折格挡、极昼破冰、复合进攻词缀）抽取 `3~6` 条词缀，有孔部位享 **`22%` 天然 `1~2 孔`（机械师亮金）**，并按 8 大部位专属哥特词库生成超 `1,400` 种名称。
   * **④ 程序化蓝色魔法（Magic，`roll < 0.74` 且非奶牛关）**：真实抽取 `1前缀 + 1后缀`，并低概率产出 **魔法专属突破极限极品（`4孔珠宝匠偏向/巨鲸神盾重甲`、`大宗师 +3 全技能链/冠/球`、`吉运圣杯 +36~50% MF 戒/链`）**；智能蓝装过滤器自动保护上述极品与破冰蓝装，仅拆解平庸蓝装。
   * **⑤ 普通 / 超强符文之语底材（White / Superior）**：盾牌与胸甲天然带孔率 `30%`（奶牛关 `46%`，且 `72%` 优先滚出 `≥2` 实用孔数）；超强底材随机浮动 **`+6% ~ +15% ED/EDef`**（`+15%` 铭刻满变）；白板过滤器保留 `≥2` 孔、无形、超强及 `25%` 精选高阶（`qlvl ≥ 72`）空白打孔胚。
3. **神装圣杯（Holy Grail）全局永久加成（`getGrailBonuses`）**：
   * 总池 = 全部暗金 + 全部套装 + 全部符文之语 + 全部符文，完成度 $C\%$：
   * **符文之语变量下限抬升**：$C \ge 35\%$ 变量保底 `40%`；$C \ge 65\%$ 保底 `70%`；**$C \ge 90\%$ 打造符文之语 100% 必出满变**！
   * **常驻属性累加**：每点亮 1 件暗金 `+8% MF / +2 FP / +0.15 LP倍率`；每点亮 1 件符文之语 `+10% MF / +2 FP`；每点亮 1 件绿装 `+5% MF / +1 FP / +0.06 LP倍率`；基德赌博出暗金/绿装倍率最高提升至 `1.60×`。

### 7.5 方案 B 双轨制：12 大五幕古路点定向速刷 vs 15 层深渊连斩远征公式（`v46`）

1. **按幕渐进解锁规则（`ensureSlotWaypointFields` & `onEnemySlain`）**：
   * 在当前难度 $d \in \{	ext{normal}, 	ext{nightmare}, 	ext{hell}\}$ 下，于 15 层深渊远征首次击杀第 $A \in \{1..5\}$ 幕守关魔神（对应深渊层数 $D \in \{3, 6, 9, 12, 15\}$），即永久点亮该难度第 $A$ 幕的全部古路点（存入 `sl.unlockedActsByDiff[d]`）；`Lv.88 终局沙盒速测号` 默认三难度五幕全解锁。
2. **轨道一：古路点直传无限速刷（`sl.battleTrackMode === 'waypoint'`）**：
   * **怪物基础区域等级**：$	ext{mlvl}_{	ext{wp}} = \minig(	ext{Cap}_d,\; 	ext{lvlBase}_d + D_{	ext{wp}} 	imes 	ext{lvlStep}_dig)$；若当前路点所在幕数恰为激活的 **恐怖地带（Terror Zone）**，动态追平为 $\min(	ext{Cap}_d, \max(	ext{mlvl}_{	ext{wp}}, 	ext{HeroLv} + 2))$ 并享 $	imes 1.45$ 经验。
   * **五幕 12 大标志性地标与专属掉落映射（`WAYPOINT_HUNT_ZONES`）**：

| 幕数 | 地标 ID | 名称 | 等效深度 $D_{	ext{wp}}$ | 生态类型 | 核心专属掉落与特权 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| A1 | `wp_a1_countess` | 遗忘高塔 · 女伯爵 | `2` | `rune` | 精英符文率 **$	imes 1.75$（上限 $92\%$）**；地狱产 **恐惧之钥** |
| A1 | `wp_a1_andariel` | 地下墓穴 · 安达利尔 | `3` | `boss` | 火抗 $-50\%$ 弱点；首饰暗金；地狱产 **扭曲精华** |
| A2 | `wp_a2_tunnels` | 古代通道 · 85墓穴 | `5` | `tz` | 高密度精英潮；无冰免生态；高阶多孔底材 |
| A2 | `wp_a2_arcane` | 神秘避难所 · 召唤者 | `6` | `rune` | 符文高爆回廊；地狱产 **憎恨之钥** |
| A2 | `wp_a2_duriel` | 塔·拉夏古墓 · 督瑞尔 | `6` | `boss` | 圣冰冲锋重装魔神；地狱产 **充能精华** |
| A3 | `wp_a3_travincal` | 崔凡克 · 高阶议会 | `8` | `rune` | 高号符文与海量赌博金币；荆棘苦修挖尸胜地 |
| A3 | `wp_a3_mephisto` | 憎恨囚牢 · 墨菲斯托 | `9` | `boss` | 经典日用暗金（军帽/海蛇皮/技能腰）；地狱产 **充能精华** |
| A4 | `wp_a4_river` | 火焰之河 · 地狱熔炉 | `11` | `rune` | 高号符文与世界之石碎片共鸣 |
| A4 | `wp_a4_diablo` | 混沌避难所 · 迪亚波罗 | `12` | `boss` | TC87 暗金/绿装高爆；地狱产 **燃烧精华** |
| A5 | `wp_a5_nihlathak` | 痛苦之厅 · 尼拉塞克 | `14` | `elite` | 高 `ilvl` 护身符洗点底材；地狱产 **毁灭之钥** |
| A5 | `wp_a5_worldstone` | 世界之石要塞 · 王座 | `14` | `tz` | TC87 精华底材与五小队高经验精英潮（冲 99 级） |
| A5 | `wp_a5_baal` | 世界之石大殿 · 巴尔 | `15` | `boss` | 全 TC87 终局掉落池；地狱产 **腐败精华** |

   * **零脏包风险与满包无缝自动入库**：直传模式下角色紧邻赫拉迪姆法阵，`canAccessSharedStashHere() === true` 恒成立；每波清剿结束时若 `Game.bag.length >= maxBagCap` 且公共大箱子未满（`< 160`），自动将随身战利品 `100%` 零损转入共享大箱子并继续刷新下一波；开启 **自动追随恐怖地带（`autoFollowTzWaypoint`）** 后，恐怖地带轮换至已解锁章节时清完当波自动跃迁至该幕最高阶地标。
3. **轨道二：15 层深渊连斩远征加成（`sl.battleTrackMode === 'expedition'`）**：
   * 设单轮远征不回城连续深入层数为 $S = 	ext{expeditionStreak} \in [0, 15]$（每次向更深层推进累加 $\Delta D$，回城入库、捏回城卷轴、阵亡、切换难度或重开远征归零）：
   $$	ext{MF}_{	ext{streak}} = +6\% 	imes S \quad (	ext{最高 } +90\%	ext{ MF})$$
   $$M_{	ext{XP, streak}} = M_{	ext{Gold, streak}} = 1 + 0.025 	imes S \quad (	ext{最高 } 	imes 1.375)$$
   * **高连斩终局材料暴击（$S \ge 9$）**：精英与守关魔神额外获得 **`+18%`** 世界之石碎片绝对掉落率加成；守关魔神有 **`35%`** 概率直接爆出 **双倍永恒余烬（`+2`）**。

## 八、装备底材攻防、穿戴门槛与工坊十大合成改造公式

### 8.1 词缀等级 `alvl`、无形/超强攻防计算与符文等级门槛

1. **原版 `ilvl → alvl` 词缀等级公式（`calcAlvl`）**：
   设 $E = \max(\operatorname{clamp}(\text{ilvl}, 1, 99),\ \text{qlvl})$：
   $$\text{alvl} = \begin{cases} \min(99,\ E + \text{magicLvl}), & \text{magicLvl} > 0\ (\text{如权冠 }\text{magicLvl}=18\text{ 任意等级直出 +2全技}) \\ \min\left(99,\ E - \lfloor \text{qlvl}/2 \rfloor\right), & E < 99 - \lfloor \text{qlvl}/2 \rfloor \\ \min(99,\ 2E - 99), & \text{其他高 qlvl 精华底材} \end{cases}$$
2. **防御力与武器伤害最终解算（`finalizeItemDefenseAndDamage`）**：
   * **带 `%增强防御 (EDef%)` 必取底材满防 +1 铁律**：若装备含 `EDef% > 0`，基础防御直接取 `baseDefMax + 1`（否则在 `[min, max]` 随机）；若为无形（`ethereal`），基础防御先乘 `1.5` 向下取整，再乘 `(100 + EDef%) / 100` 并加上固定防御。
   * **武器伤害**：无形武器基础最小/最大伤先乘 `1.5` 向下取整，再乘 `(100 + ED%) / 100`。
3. **符文合成与镶嵌等级门槛**：
   * **符文向上合成**：`1# ~ 20#` 为 **`3` 颗合 `1` 颗**高一阶符文；**`21# Pul` 及以上高号符文为 `2` 颗合 `1` 颗**（如 `2 × 29# Sur → 1 × 30# Ber`）。
   * **符文之语四重铁律**：必须是 `normal / superior` 白灰底材（蓝/黄/暗金/绿装无效）、总孔数与配方长度**精确相等**、底材子类型匹配、按严格先后顺序纯符文镶满（未混镶宝珠）；`15# Hel` 可无损洗空未腐化装备孔槽。
   * **开荒防卡手豁免（`calcRuneReqLevelForHost`）**：`ilvl ≤ 5` 的初始开荒底材镶嵌 `12# Sol` 及以下符文（如做《隐秘》）需求等级豁免为 **`Lv.1`**；其余底材按符文号数映射需求等级，防止穿在身上镶高符锁死装备。

### 8.2 赫拉迪姆工坊与方块配方全表

| 工艺名称 | 消耗材料 | 核心数学公式与概率分布 |
| :--- | :--- | :--- |
| **方块 `1d6` 随机打孔** | `7# Tal ×1` + `10# Thul ×1` + `8 粉尘` | **仅限普通无孔白/灰板（超强 Superior 禁用）**。投掷 $d \in \{1..6\}$，最终孔数 $= \min(d, \text{maxSoc})$（例如上限 4 孔的巨长斧投出 4/5/6 均得 4 孔，满孔率高达 `50%`！） |
| **拉苏克任务打孔** | 章节首通打孔券 或 `1 永恒余烬` | 白板与**超强底材**必定开出底材最大孔数 `maxSoc`；蓝色魔法开 `1~2` 孔；亮金/暗金/绿装/橙装固定开 `1` 孔 |
| **施法者手工橙链** | `8# Ral ×1` + `12 粉尘` | $\text{craftedIlvl} = \lfloor L_c / 2 \rfloor + \lfloor \text{blueIlvl} / 2 \rfloor$。固定基底：`5~10% FCR` + 法力 + 回蓝；`45%` 概率追加 `+10% FCR` 词缀（冲 **`20% FCR`**）；**当 $\text{craftedIlvl} \ge 90$（角色 `Lv.93` 赌蓝链必达标）时解锁 `38%` 概率出 `+2 所有技能`（毕业 `2/20` 神链）** |
| **鲜血系三件套橙装** | 手套 `9# Ort` / 戒指 `12# Sol` / 腰带 `7# Tal` + `10 粉尘` | **鲜血手套**：固定 `6~10% CB` + `2~4% 吸血` + 生命（可随出 `+20% IAS` 冲 `20/10` 屠魔手）；**鲜血戒指**：固定 `3~8% 吸血` + `10~24 力量` + `25~58 生命`；**鲜血重腰**：固定 `15~35% 撕裂伤口(断红门自愈)` + `3~6% 吸血` + `24% FHR` + 生命 |
| **同套绿装定向转换** | 闲置未锁绿装 + `10 粉尘` + `2 碎块` | `100%` 定向重铸为**同一职业套装家族**的其他部位，消除「四缺一」卡死 |
| **精华级底材升阶** | `18# Ko ×1` + `21# Pul ×1` + `5 碎块` | 将扩展/普通暗金、绿装、亮金或橙装晋升为对应精华底材（保留全部词缀与插槽；无形水晶剑升阶幻化之刃保留 `1.5×` 无形底伤且获永不磨损特权） |
| **`FP` 半定向锻造洗练** | 锁前/锁后：`10 尘 + 3 碎块`<br>神圣重 Roll：`6 尘 + 1 碎块` | 仅限未腐化亮金与手工橙装（**橙装自动保护固有橙色基底词缀不被洗掉**）。每次消耗 $\operatorname{randInt}(5, 11)\text{ FP}$，**`18%` 概率触发锻造暴击 `0 FP` 消耗**，FP 归零即封盘 |
| **`LP` 暗金传奇吞噬** | 带 `1~3 LP` 暗金 + 同部位亮金/橙装 + `1 永恒余烬` | 从祭品词缀池中等概率无放回抽取 $\min(\text{LP}, \text{祭品词缀数})$ 条词缀永久烙印至暗金宿主（冠名 `传奇·`） |
| **世界之石瓦尔腐化** | 未上锁已鉴定装备 + `1 世界之石碎片` | 不可逆并清空剩余 FP，严格四象限概率：<br>· **`28%` 觉醒神级腐化基底**（如武器 `+20%IAS / +15%CB / +1技能 / 永不磨损`，首饰 `+1技能 / +10%FCR`）<br>· **`24%` 冲开底材满孔**（已有满孔或符语则追加 `+15% 全抗`）<br>· **`24%` 随机单条核心词缀突破上限 `+25%`**<br>· **`24%` 惨遭砖化**（原有暗金/符语退化崩解为随机亮金） |
| **基德金币盲赌** | 单抽定价 $C = \operatorname{round}((C_0 + 390 L_c) \times (\text{带基德大板} ? 0.85 : 1.0))$ | 赌出物品等级 $\text{ilvl} = \operatorname{clamp}(L_c + \operatorname{randInt}(-5, +4),\ 5,\ 99)$。设圣杯欧气倍率 $G \in [1.0, 1.6]$：暗金率 **`4.8% × G`**，套装率 **`11.5% × G`**，亮金率 ~`39.7%`，魔法蓝装 ~`44%`（自动记录高 `ilvl` 蓝链供手工橙链熔铸） |
| **`10×4` 护身符背包换算** | 鉴定新符 `6 尘` / 洗 `1×3` 大板 `4 尘` / 拆符回 `+3 尘` | 总容量 `40` 格；随身携带赫拉迪姆方块占 `2×2=4` 格但提供 `+8` 折叠虚拟格，有效装备拾取上限 $\text{BagCap} = \operatorname{clamp}\left(\left\lfloor \frac{(40 - \text{已占格}) + (\text{带方块}?8:0)}{2} \right\rfloor,\ 2,\ 18\right)$ 件 |
