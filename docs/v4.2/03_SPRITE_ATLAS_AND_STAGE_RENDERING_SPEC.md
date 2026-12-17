# 03｜v4.2 图集资产入库与舞台渲染改造规格

**状态**：设计规格冻结。本文基于对 `PerpetualDusk-v4.2-NanoBanana-MonstersAndStages-32x2.zip`（68 文件）和 [stageBridge.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/render-stage/stageBridge.ts) 的实测审计编写，冻结资产入库流程、完整键名映射与渲染层改造规范。

---

## 1. ZIP 素材包实测审计与包体预算

对未跟踪输入包 `PerpetualDusk-v4.2-NanoBanana-MonstersAndStages-32x2.zip` 逐文件解析结果如下：

| 资产银行 | 现有条目数 | V4.2 新增 | 合并后总数 | 新增实测尺寸 | 新增实测字节 | 完整性校验 |
| --- | --- | --- | --- | --- | --- | --- |
| `hd2d_units` | 45 | +24 | 69 | 小怪 `h=132`，首领 `h=164`（`w=101..166`） | `278,342 B` | 全部含 Alpha 透明通道，与 JSON 0 差异 |
| `fc8_units` | 45 | +24 | 69 | 小怪 `h=80`，首领 `h=96`（`w=61..97`） | `53,632 B` | 全部含 Alpha 透明通道，与 JSON 0 差异 |
| `hd2d_stages` | 5 | +8 | 13 | 全部 `960 × 272` | `441,308 B` | 与 JSON 0 差异 |
| `fc8_stages` | 5 | +8 | 13 | 全部 `960 × 272` | `409,478 B` | 与 JSON 0 差异 |
| `icons` + `vfx` (双轨) | 400 | +0 | 400 | 不变 | `0 B` | 原有 500 条目 0 破坏性变更 |
| **合计（正式 WebP）** | **500** | **+64** | **564** | — | **`1,182,760 B`（`1,155.0 KB` / `1.13 MiB`）** | **`totalBinaryBytes: 1,795,220 → 2,977,980 B`（`2.84 MiB`）** |

> **包体影响说明**：实际二进制增重为 **`1,155.0 KB`**（高于早期草案估算的 `880 KB` 约 34%）：
> - **Web 多文件构建（`npm run build`）**：零 Base64 进 JS，仅按需异步加载当前场景/怪物 `.webp`，首屏无压力。
> - **SingleFile 离线单文件（`npm run build:singlefile`）**：64 张 WebP 经 Base64 内联会增加约 `1.58 MB` HTML 文本，预计单文件体积上升约 `1.6 MB`，属可接受范围但必须在 `P1` 完成后实测记录产物大小。

---

## 2. 安全入库路径映射与校验规范

ZIP 根目录结构与仓库磁盘布局**不直接等同**，严禁 `unzip` 到仓库根目录或 `public/assets/sprites/`。必须通过脚本执行以下精确映射：

| ZIP 内路径 | 仓库目标路径 | 处理动作 |
| --- | --- | --- |
| `hd2d_units/*.webp` (24) | `public/assets/sprites/hd2d_units/*.webp` | 复制落盘 |
| `fc8_units/*.webp` (24) | `public/assets/sprites/fc8_units/*.webp` | 复制落盘 |
| `hd2d_stages/*.webp` (8) | `public/assets/sprites/hd2d_stages/*.webp` | 复制落盘 |
| `fc8_stages/*.webp` (8) | `public/assets/sprites/fc8_stages/*.webp` | 复制落盘 |
| `atlas-manifest.json` | `public/assets/atlas-manifest.json` | 覆盖（`engineVersion: "v4.2.0-assets"`, `totalSprites: 564`） |
| `spriteAtlasMeta.json` | `src/render-stage/assets/spriteAtlasMeta.json` | 覆盖（与 `atlas-manifest.json#banks` 完全一致） |
| `preview_stages_8x2_dark_verify.png` (1.45 MB) | **不入库** | 跳过，严禁放入 `public/` 或提交至 Git |
| `preview_units_24x2_dark_verify.png` (0.81 MB) | **不入库** | 跳过，严禁放入 `public/` 或提交至 Git |

**入库后强制静态门禁校验**：
- 遍历 `src/render-stage/assets/spriteAtlasMeta.json` 全部 8 个 bank 共 564 条记录：
  1. `path.join(ROOT, 'public', info.relPath)` 文件必须存在；
  2. 磁盘实际 `stat.size === info.bytes`；
  3. 与 `public/assets/atlas-manifest.json` 的 `banks` 键集和数值 100% 相等；
  4. `public/` 下不允许存在任何 `preview_*.png`。

---

## 3. 24 组单位键与 8 张舞台键完整映射规格

### 3.1 单位立绘键映射（18 分幕小怪 + 6 钥匙官/秘境首领 + 既有 5 魔神/奶牛/衣卒尔）

1. **18 组新增分幕小怪**：
   - A1：`mob_a1_fallen_imp`、`mob_a1_goatman_brute`（其余 4 种罗格/亡灵怪复用既有 `mob_melee_bruiser / mob_ranged_archer / mob_dot_inflictor / mob_hexer_curser`）；
   - A2：`mob_a2_scarab_vanguard`、`mob_a2_slinger_cat`、`mob_a2_unraveler_mage`、`mob_a2_claw_viper`；
   - A3：`mob_a3_blowgun_fetish`、`mob_a3_council_zealot`、`mob_a3_zakarum_hierophant`、`mob_a3_stygian_mauler`；
   - A4：`mob_a4_burning_soul`、`mob_a4_oblivion_knight`、`mob_a4_venom_pitlord`、`mob_a4_doom_knight`；
   - A5：`mob_a5_frenzy_minotaur`、`mob_a5_succubus_siren`、`mob_a5_bone_javazon`、`mob_a5_hellfire_imp`。
2. **6 组新增钥匙官与秘境首领**：
   - `boss_mini_countess`（遗忘高塔·血腥女伯爵）
   - `boss_mini_summoner`（神秘避难所·赫拉森召唤者）
   - `boss_mini_nihlathak`（痛苦之厅·尼拉塞克）
   - `boss_cow_king`（秘密奶牛牧场·雷霆奶牛之王）
   - `boss_uber_lilith`（次级红门·痛楚母神莉莉丝）
   - `boss_pinnacle_reaper`（WT3 绝望死神圣坛·夺魂死神玛瑟伊尔）
3. **既有闲置单位激活**：
   - 5 大章节魔神：`boss_act1_andariel`、`boss_act2_duriel`、`boss_act3_mephisto`、`boss_act4_diablo`、`boss_act5_baal`；
   - 秘境既有单位：`mob_hell_cow`（地狱奶牛）、`boss_uber_izual`（次级红门·熔炉衣卒尔）、`mob_dot_inflictor`（A1 食尸鬼）。
4. **18 位冠名特绿精英表现**：复用所属生态怪 `spriteKey`，由战斗对象标记 `isNamedMiElite: true` 在舞台叠绘紫金精英光环与冠名血条，不新增贴图包体。

### 3.2 8 张语义化舞台背景键映射

| `stageKey` | 场景主题 | 绑定路点 / 秘境范围 | 地平线比例建议 (`actHorMap`) | 架构装饰回退幕 (`decorAct`) |
| --- | --- | --- | --- | --- |
| `'1'..'5'` *(既有)* | 五幕野外主线与表层路点 | 15 层主线野外、`wp_a1_pit`、`wp_a2_sun_arena`、`wp_a3_kurast_outpost`、`wp_a4_astral_plains`、`wp_a5_worldstone` | `0.685 / 0.690 / 0.690 / 0.755 / 0.760` | `1..5` |
| `stage_a1_catacombs` | 修道院高塔与地下墓穴 | `wp_a1_crypt`、`wp_a1_countess`、`wp_a1_andariel` | `0.700` *(实机微调)* | `1` |
| `stage_a2_arcane_tomb` | 虚空星轨与塔拉夏古墓 | `wp_a2_tunnels`、`wp_a2_arcane`、`wp_a2_duriel` | `0.700` *(实机微调)* | `2` |
| `stage_a3_durance_temple` | 撒卡兰姆血祭神殿 | `wp_a3_flayer_mire`、`wp_a3_travincal`、`wp_a3_mephisto` | `0.700` *(实机微调)* | `3` |
| `stage_a4_hellforge_sanctum` | 火焰之河地狱熔炉 | `wp_a4_sanctum_cloister`、`wp_a4_river`、`wp_a4_diablo` | `0.730` *(实机微调)* | `4` |
| `stage_a5_glacial_worldstone` | 远古冰窟与世界之石 | `wp_a5_ancients_cavern`、`wp_a5_nihlathak`、`wp_a5_baal` | `0.740` *(实机微调)* | `5` |
| `stage_end_secret_cow` | 秘密奶牛荒原牧场 | `realmKind === 'secret_cow'` | `0.690` *(实机微调)* | `1` |
| `stage_end_uber_tristram` | 混沌崔斯特瑞姆废墟 | `realmKind === 'mini_uber'` / `'uber_tristram'` | `0.710` *(实机微调)* | `4` |
| `stage_end_reaper_altar` | 绝望死神夺魂圣坛 | `realmKind === 'wt3_pinnacle'` / `'world_dclone'` | `0.720` *(实机微调)* | `5` |

> **实机校准要求**：`P1` 阶段须在浏览器中加载 `960×272` 的 8 张新背景并核对每张图的墙地交界线，按实际画面微调 `stageHorMap` 数值，防止角色脚底悬空或踩进背景墙。

---

## 4. `src/render-stage/stageBridge.ts` 精确改造规范

1. **单位渲染字段透传（[stageBridge.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/render-stage/stageBridge.ts#L1926)）**：
   - 将 `e.spriteKey` 与 `e.isNamedMiElite` 透传到 `units.push({ ..., spriteKey: e.spriteKey || null, isNamedMiElite: Boolean(e.isNamedMiElite) })`。
2. **`resolveUnitAssetKey(u)` 改造（[stageBridge.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/render-stage/stageBridge.ts#L864-L878)）**：
   - 优先级顺序冻结为：
     1. 若 `u.spriteKey` 非空且在 `nanoBananaRaw.hd2d_units` 中存在，**直接返回 `u.spriteKey`**；
     2. 精确首领键匹配：`boss_cow_king → 'boss_cow_king'`、`matrons_den / boss_uber_lilith → 'boss_uber_lilith'`、`wt3_pinnacle_malthael / boss_pinnacle_reaper → 'boss_pinnacle_reaper'`、`furnace_of_pain → 'boss_uber_izual'`、`boss_mini_countess / boss_mini_summoner / boss_mini_nihlathak` 同名直出；
     3. 兼容数字与字符串 `actBossId`（`1 | 'act_1_andariel'` → `'boss_act1_andariel'`，至 `5 | 'act_5_baal'` → `'boss_act5_baal'`）；
     4. 奶牛兜底（`u.isCow → 'mob_hell_cow'`）与 5 类职责兜底（`ranged_archer / ranged_caster / hexer_curser / dot_inflictor / melee_bruiser`）。
3. **语义化舞台键解析与背景绘制（[stageBridge.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/render-stage/stageBridge.ts#L416-L426,L1345-L1359)）**：
   - 新增 `getActiveStageKey(forceAct = null): string`：
     - 若传入 `forceAct`，返回 `String(forceAct)`；
     - 若 `Stage7Runtime.activeSpecialEncounter?.stageKey` 存在且在图集中，返回该 `stageKey`；
     - 否则若当前节点 `curr?.stageKey` 存在且在图集中，返回 `curr.stageKey`；
     - 否则回退 `String(this.getActiveSceneActNum())`。
   - `drawStageBackdropImage` 先查 `imgCache[grp][stageKey]`，未加载或不存在时优雅回退 `imgCache[grp][actNum]`；`drawCultArchitecturalOverlay` 与纸娃娃远景窗通过 `stageDecorActMap[stageKey] ?? actNum` 决定环境雨雪/火光氛围。
4. **高密度波次（6～10 怪）双列防叠模站位（[stageBridge.ts](file:///home/ubuntu/projects/PerpetualDusk-worktrees/v4.1.0.22/src/render-stage/stageBridge.ts#L1913-L1920)）**：
   - 当 `c.enemies.length <= 5` 时维持现有单纵深排布；
   - 当 `c.enemies.length >= 6`（如剥皮腐沼 6 只鬼娃海、奶牛关 8 只奶牛集群）时，按 `row = Math.floor(idx / 3)` 与 `col = idx % 3`（三战道 `lane = [1, 0, 2][col]`）交错排布：`baseX = 7.25 + row * 1.15 + (col === 1 ? 0.28 : col === 2 ? 0.52 : 0)`，并上限约束在 `11.10`，彻底消除 `idx >= 7` 叠在 `x=11.18` 的重叠问题。
   - 同步核对 `v4Enemies` 逻辑坐标：高密度波次按 `x = 3.2 + Math.floor(i / 3) * 0.55 + (i % 3) * 0.12` 分布，确保全部近战/范围技能都在有效命中射程内。
