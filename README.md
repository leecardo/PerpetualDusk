# PerpetualDusk（庇护所编年史）

基于《暗黑破坏神2（Diablo II 1.10+）》底层数学模型、融合现代刷宝 ARPG 终局工艺与非对称双专精肉鸽机制的 **Web 文字挂机游戏**。

## 目录结构

```text
PerpetualDusk/
├── README.md                                  # 项目导航与架构总览
├── package.json                               # TypeScript 工程配置
├── tsconfig.json                              # TypeScript 严格模式编译配置
├── docs/
│   ├── 01_CORE_MECHANICS_AND_IDLE_LOOP.md     # 原版暗黑2核心机制还原与纯文字挂机趣味性设计
│   ├── 02_MODERN_ENDGAME_SYSTEMS.md           # 现代化终局进化系统（FP锻造/LP融合/世界之石腐化/通货抽屉/圣杯/星盘）
│   └── 03_CUSTOM_CLASSES_AND_BALANCE.md       # 自定义职业拓展、70/30非对称双专精、异构资源与蒙特卡洛平衡架构
├── src/
│   └── engine/
│       ├── index.ts                           # 引擎模块统一导出
│       ├── d2_loot_engine.ts                  # TC财宝阶层递归掉落、MF非线性递减、ilvl/alvl词缀抽取与符文之语四重校验
│       ├── d2_combat_gambit_engine.ts         # 25fps (40ms) AnimData.d2 定点数档位结算与 Gambit 战术触发链引擎
│       └── d2_modern_endgame_engine.ts        # 现代终局扩展（FP半定向工艺、LP暗金吞噬、瓦尔腐化、破免板、异界星盘与幻影码）
└── prototype/
    └── d2_roguelike_idle.html                 # 零依赖单文件可交互 Web 游戏原型（浏览器直接打开即可游玩）
```

## 快速体验原型

可直接在浏览器中打开 `prototype/d2_roguelike_idle.html`（或通过任意静态文件服务如 `python3 -m http.server` 访问），开箱内置：
- **25fps（40ms/Tick）实时帧级战斗**、前摇受击硬直（FHR）打断与破免实时抗性折算；
- **赫拉迪姆现代工坊**：支持“精神/谜团/无限/眼光”符文按序镶嵌与 15# 海尔洗孔、亮金锻造潜能（FP）锁词缀洗练、带传奇潜能（LP）暗金吞噬亮金词条、以及世界之石不可逆腐化博弈；
- **Gambit 自动战斗触发链实时编程**、**庇护所异界星盘（Atlas Tree）**、**圣杯图鉴（Holy Grail）**、**2小时蒙特卡洛离线结算**与**异步奈非天幻影构建码（Build Code）挑战**。

## v24 Full Core & Crafting Seal (P0 + P1 + P2)
- **P0**: Hero martial/bow/claw `weaponDamage` real scaling; `10x4` Charm 4-element & overcapped resist fix; `g_mana` Super Mana Potion Gambit.
- **P1**: Cold Chill (`+35%` frames) vs `cannot_be_frozen` (`Raven Frost`, `Rhyme`, `32# Cham`); `33# Zod` + 20 Runewords (`Breath of the Dying`, `Plague`, `Treachery`); Hero Ethereal Durability wear/break vs Mercenary zero-wear; Blood Ring & Blood Belt crafting; Same-Family Green Set Converter.
- **P2**: Reserve Charm `1x3` Grand Charm 4-Dust reroll & `+3` Dust salvage; Gambit Move-Down & Reset-Default; Full-Dimension Equip Diff (`武器均伤`, 4-res, `FRW`, `防冰冻`, `永不磨损`).

## v25 10-Slot Gloves/Boots Armory & [~] Horadric Dev Inspector Seal (P0 + P1 + P2)
- **P0**: Crafted Orange items unlocked in FP Crafting (innate `crafted_fixed` mods locked) & `★LP` Legendary Fusion; authentic `Lv.1` starter bases (`hunter_bow` / `quilted_armor`) with zero re-equip friction; Offline Monte Carlo full-mastery martial weapon & 4-element bottleneck resistance parity.
- **P1**: `gloves` & `boots` equipment slots (`38` Uniques including Magefist, Laying of Hands, Dracul's Grasp, Gore Rider, War Traveler, Sandstorm Trek) + Blood CB Gloves (`9# Ort`); slot-smart Worldstone Vaal Corruption implicits & Gheed Gloves/Boots/Armor stocks; In-Game Codex `[W]` full search across Green Sets, Jewels, Crafted recipes, and Boss Essences.
- **P2**: In-Game `[~]` (`HoradricDevInspector`) featuring 100-tick 7-point Invariant Watchdog, live outgoing/incoming Combat Formula & CtH Breakdown Logger, and 1-click Playtest Sandbox Console.

## v26 5-Act Boss Essence Closure, Elite Base Upgrade & Anti-Leak Seal (P0 + P1 + P2)
- **P0**: 5-Act Bosses aligned at `D3/D6/D9/D12/D15` with Waypoints at `D2/D5/D8/D11/D14` so all 4 Hell Essences drop naturally; Primary Skill Tree Ranks 0 & 1 (`curse_lr` & `static_field`) dynamically scale pierce/duration/%-cut; all 7 Uber/DClone bosses have 5-channel `resProfile` + elemental `atkElem` and Hellfire Torch covers all 8 Masteries (`+3` main / `+2` secondary); mid-abyss equip anti-stash-smuggling guard + immediate HP/Mana cap clamping + monotonic collision-free `uid()`.
- **P1**: Side-by-side Dual-Ring (`ring` & `ring_2`) Equip Diff; `🧹 杂物秒拆` preserves 2-socket & Superior bases; Horadric Cube Elite Base Upgrade (`18# Ko + 21# Pul + 5 Shards`) upgrades Magefist, Vipermagi (~1155 Def!), War Traveler, Oculus, Razortail, Crystal Sword, Hunter's Bow, etc. in-place.
- **P2**: Non-destructive `migrateLegacySaveToV26()` + `perpetual_dusk_wiki.html` 8-Mastery 10-slot BiS & Elite Upgrade guide sync.


## v27 Update
- Dynamic Hero & Mercenary Naming across `#bottomTacticalDock`, belt feed button, HUD breakpoints, and Gambits (zero hardcoded `女巫` / `米山`).
- `FC 8-Bit` & `HD-2D` Canvas Overhead Status Plates (`Lv.X` + Red HP bar + Blue MP/Energy bar) for Hero, Mercenary, Iron Golem, and all alive Monsters.
- Long-term idle pacing recalibration: level-scaled Hero/Merc/Summon damage vs depth-scaled Monster HP (`5~16s` regular wave TTK, `12~25s` Act Boss TTK), smooth monotonic `Lv.1~99` D2 XP curve with `clvl vs mlvl` decay, and exponential D2 Rune pyramid (`110` down to `0.04`) unified across live drops and offline Monte Carlo.


## v28 Update
- Global Delete Character buttons on top roster pills (`×`), Character Sheet `[C]` (`🗑 归隐删除角色`), Campfire Hall, and Archive Modal, supporting safe deletion even when only 1 character exists.
- Dynamic friendly battle panel header (`#friendlyPanelHeaderTitle`) reflecting active hero name and contracted mercenary title.
- Dual-Doctrine (`路线A / 路线B`) 6-node Primary Skill Trees across all 8 Masteries + Heterogeneous 4-node Secondary Mastery Trees featuring live active Cross-Class Tactical Skills (`★跨界技`) + 56 pairwise Keystone stat/proc matrix, synced dynamically across in-game `[W]` Codex and standalone Wiki (`112` distinct `Pri × Doctrine × Sec` BiS & Gambit profiles).
- Sanctuary Original Class Armory Expansion: 4 new custom class stats (`arcane_overclock_pct`, `blood_fury_mult_pct`, `martial_sentry_sync_pct`, `cross_skill_cdr_pct`), 6 custom class bases, 10 original class-defining Uniques (`48` total), and 4 original Runewords (`24` total).
