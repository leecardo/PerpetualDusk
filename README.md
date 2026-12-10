# PerpetualDusk（庇护所编年史）

基于《暗黑破坏神 2（Diablo II 1.10+ / D2R）》底层数学模型、融合现代刷宝 ARPG 终局工艺与 70/30 非对称双专精肉鸽机制的 **单文件 Web 挂机角色扮演游戏**。

> 版本升级记录与历次架构演进明细已独立迁移至 [`CHANGELOG.md`](./CHANGELOG.md)。

## 目录结构

```text
PerpetualDusk/
├── README.md                                  # 项目导航、核心架构与快速启动说明
├── CHANGELOG.md                               # 独立版本演进与架构升级变更日志
├── package.json                               # TypeScript 工程配置
├── tsconfig.json                              # TypeScript 严格模式编译配置
├── docs/
│   ├── 01_CORE_MECHANICS_AND_IDLE_LOOP.md     # 暗黑2帧率档位/破免模型与挂机战斗循环设计
│   ├── 02_MODERN_ENDGAME_SYSTEMS.md           # 现代终局工艺（FP锻造/LP融合/瓦尔腐化/通货抽屉/圣杯/星盘）
│   ├── 03_CUSTOM_CLASSES_AND_BALANCE.md       # 八大异构专精、双流派路线、56蜕变基石与蒙特卡洛平衡架构
│   ├── 07_ELITE_AFFIX_AND_UBER_TRISTRAM.md    # 精英词缀组合、秘密奶牛关、红门三魔神与地表超级暗黑
│   ├── 08_WEB_WORKER_CLOCK_AND_PARALLEL_MONTE_CARLO.md # Web Worker 防休眠时钟与多角色并行离线推演
│   └── 09_PROCEDURAL_GOTHIC_AUDIO_AND_MOBILE_UX.md     # Web Audio 程序化音效、三主题换肤与移动端交互
├── src/
│   ├── core/                                  # 双专精、远征DAG、离线Worker、三主题排版与经济闭环模块
│   └── engine/                                # TC掉落、25fps战斗档位结算与现代终局锻造核心引擎
└── prototype/
    ├── d2_roguelike_idle.html                 # 零本地依赖单文件可游玩主程序（浏览器直接打开即可运行）
    └── perpetual_dusk_wiki.html               # 独立官方《赫拉迪姆攻略圣典 Wiki》与交互构筑计算器
```

## 快速启动与游玩指南

1. **直接运行**：在现代桌面或移动端浏览器中打开 `prototype/d2_roguelike_idle.html`（或通过 `python3 -m http.server` 启动静态服务），无需编译或安装本地依赖。
2. **三主题同步换肤（快捷键 `G`）**：支持在 **纯文字哥特碑刻**、**FC 8-Bit 整数像素双线框** 与 **HD-2D 羊皮纸暗角剧场** 三套视觉材质与开源商用字体间无缝切换。
3. **非对称双专精与流派路线（快捷键 `H` / `C`）**：支持 8 大主专精（各含路线 A / 路线 B 两种流派与独立非对称战斗状态机）搭配 30% 副专精跨界主动支援技，激活 56 种双专精蜕变基石。
4. **内置圣典与开发者诊断台（快捷键 `W` / `~`）**：按 `W` 可随时查阅与当前角色库存实时联动的攻略圣典；按 `~` 可呼出内置不变量看门狗、逐击伤害/命中率公式拆解流与沙盒调试台。

## 源码检查与回归测试

游戏静态页面无需安装依赖；检查 TypeScript 源码时运行：

```bash
npm ci
npm run typecheck
npm test
```

回归脚本统一使用 `tsx`，支持源码中的 TypeScript 参数属性，无需依赖 Node 的原生类型剥离功能。

## 三主题视觉材质与开源字体技术规范

游戏界面遵循零技术术语外露原则（游戏内仅显示简洁视图名，切换主题静默无弹窗），底层采用 100% 开源可商用（SIL OFL 1.1）字体与 CSS 变量矩阵：

| 视图主题 | 标题与仪式跳字字体栈 | 正文与装备词缀字体栈 | 界面材质与排版特征 |
| :--- | :--- | :--- | :--- |
| **纯文字哥特** (`text_gothic`) | `Cinzel` + `Noto Serif SC (Heavy)` | 更纱/思源等宽黑体 + `JetBrains Mono` | 黑曜岩底板、`1px` 黑描边与 `#C7B377` 暗金微光碑刻 |
| **FC 8-Bit** (`fc_8bit`) | `Press Start 2P` + `Fusion Pixel 12px` | `Fusion Pixel 12px Monospaced SC` | `12px/24px` 整数像素对齐、NES 双线白金像素框、扫描线画布 |
| **HD-2D 剧场** (`hd2d_diorama`) | `Cormorant Garamond` + `LXGW WenKai (霞鹜文楷 Bold)` | `Noto Serif SC (SemiBold)` + `JetBrains Mono` | 暖羊皮纸暗角边框、2.5D 哥特立牌透视舞台、剧情打字机卷轴 |
