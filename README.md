# 庇护所编年史（PerpetualDusk）· 四层模块化 TypeScript + Vite 双目标工程 (`v102` · `V3 S1–S7` 全阶段验收就绪)

基于 **经典硬核哥特 ARPG 底材词缀/25fps动作帧率/破免穿透数学** + **现代 ARPG 终局工艺（FP/瓦尔腐化/65-35 非对称双专精）** + **八方旅人 HD-2D WebGL 移轴剧场** 构建的四层解耦跨平台肉鸽挂机 RPG 工程。当前已在 `v102` 基线上推进 **V3 构筑与装备生态重构**，连续完成 **S1 基础阶段、S2 共享机制阶段、S3 职业专精阶段、S4 装备生态阶段、S5 成长经济与篝火 P0 阶段、S6 挂机与页面阶段，以及 S7 终局与发布验收阶段**（详见 `docs/v3/README.md`、`docs/v3/S1_EVIDENCE.md`～`S7_EVIDENCE.md` 与 `docs/v3/RELEASE_CHECKLIST_Q1_Q136.md`）。

> 启动、发人试玩、网站部署、Windows 打包命令、HTML 体积说明及各平台当前支持边界，请看 **[部署与发布指南](docs/DEPLOYMENT_AND_RELEASE.md)**。下文保留早期工程概述；原生端配置不等于已完成可发布的安装包。

## 一、快速启动与双目标构建指令

```bash
# 1. 安装依赖（Vite 6 + Preact + TypeScript 5.6 + vite-plugin-singlefile）
npm install

# 2. 开发态：VS Code / WebCodex 模块化开发 + 秒级热更新（HMR，直接按需加载二进制 .webp 贴图）
npm run dev

# 3. 正式多端构建：输出分包 JS/CSS + 190 枚原生二进制 .webp 图集至 dist/（零 Base64 膨胀，适用于 Web / PWA / Steam Tauri 2.0 / Capacitor App）
npm run build

# 4. 单文件分享构建：JS/CSS/WebP 内联至 dist-singlefile/index.html；Tailwind CDN 和远程字体仍需网络
npm run build:singlefile

# 5. V3 S1–S7 分阶段专项无界面验证与 V3 发布审计矩阵入口
npm run test:v3-s1
npm run test:v3-s2
npm run test:v3-s3
npm run test:v3-s4
npm run test:v3-s5
npm run test:v3-s6
npm run test:v3-s7
npm run audit:v3-release

# 6. 纯 Node.js 零 DOM 全量内核回归校验（含既有基线与 V3 S1–S5 全套套件）
npm run test:headless

# 6b. Core-Sim v2 切换前基线回归（见 docs/CORE_SIM_V2.md，仅供切换前对照）
npm run audit:v2-balance

# 7. TypeScript 类型检查
npm run typecheck
```

> 离线无 Vite 环境快速编译：亦可直接运行 `npm run build:esbuild`（生成多文件 `dist/`）或 `npm run build:esbuild:singlefile`（生成单文件 `dist-singlefile/d2_roguelike_idle.html`）。

## 二、四层严格单向依赖目录结构

```text
perpetual-dusk/
├── index.html                        # 标准 Vite SPA 挂载入口 (<div id="app"></div>)
├── vite.config.ts                    # Vite 6 分包/二进制 WebP vs vite-plugin-singlefile 单文件双目标配置
├── tsconfig.json                     # TypeScript 5.6 + Preact JSX 路径别名配置
├── src-tauri/tauri.conf.json         # Steam 桌面端 Tauri 2.0 打包配置
├── capacitor.config.ts               # iOS / Android 移动端 Capacitor 打包配置
├── public/
│   ├── manifest.webmanifest          # PWA 离线安装清单
│   └── assets/
│       ├── atlas-manifest.json       # 190 枚双模式精灵尺寸与字节索引清单
│       └── sprites/<8大分类>/*.webp   # 190 枚原生二进制 WebP 贴图（总计 1.11 MB，零 Base64 膨胀）
├── src/
│   ├── main.ts                       # 组合根（注入平台存档适配器 -> 连接四层端口 -> 挂载 AppShell）
│   ├── core-sim/                     # 【第一层】纯 TypeScript 零 DOM 仿真内核（Web/桌面/App/Node/微信抖音小游戏 100% 原样复用）
│   │   ├── v3/                       # V3 S1–S5 纯零 DOM 核心引擎（SHA-256 域快照协议、xorshift32 三流 RNG、1080 条强校验 Definition 编译器、16 路线×32 节点×56 有序基石战斗状态机、144 底材×138 词缀×397 圣杯固定目录物品工厂、D0–D15/WT0–3/三大终局挑战入场冻结掉落追踪管线、13 键材料×10 工艺×10 橙方零套利工坊与可达性求解器、13/14/15/16 纯读模型与 8 层 Location 导航栈）
│   │   ├── v2/                       # Core-Sim v2 基线模块（S6 切换期隔离对照）
│   │   ├── data/*.json               # 纯 JSON 策划配表（含 v3_itemization_manifest.json 单一运行时 S4/S5 装备清单）
│   │   ├── formulas/                 # 动作帧率断点与属性协同公式
│   │   ├── items/                    # 掉落生成、符语铭刻、行囊三层筛选与赫拉迪姆祭坛九页零 DOM 工艺预览引擎
│   │   ├── combat/                   # 25fps 战斗状态机、五幕生态、15 层 DAG 账本、离线蒙特卡洛与不变量看门狗
│   │   ├── ports.ts                  # 六边形输出端口（零 DOM 默认实现）
│   │   └── store.ts                  # 单向只读快照发布中心（coreSimStore.subscribe）
│   ├── storage-adapter/              # 【第二层】异步存档接口层（IStorageAdapter & IV3StorageAdapter）
│   │   ├── v3/                       # V3 独立命名空间原子存储适配器（IndexedDB v3 单事务 CAS + 旧库只读导出、桌面双槽 .tmp 原子切换、小游戏 pd:v3 KV、显式非持久化内存适配器）
│   │   ├── indexedDbAdapter.ts       # 旧版 IndexedDB v2 存储适配器（保持零升级零改动保留旧档）
│   │   ├── tauriFsCloudAdapter.ts    # 旧版桌面存储适配器
│   │   ├── miniGameAdapter.ts        # 旧版小游戏 KV 适配器
│   │   └── memoryAdapter.ts          # 旧版内存适配器
│   ├── render-stage/                 # 【第三层】独立舞台渲染与程序化声学包
│   │   ├── assets/assetProvider.ts   # 双模式贴图加载器（多端加载二进制 .webp URL，单文件自动切换编译期内联虚拟模块）
│   │   ├── webgl/hd2dShaders.ts      # 独立 GLSL 顶点/片元着色器（移轴散景 DoF、ACES 色调映射、冷铁暗角与 HDR 泛光）
│   │   ├── audio/soundFx.ts          # Web Audio API 哥特程序化合成音效
│   │   └── stageBridge.ts            # HD-2D / FC 8-Bit / 纯文字哥特三态渲染器
│   └── ui-shell/                     # 【第四层】Preact TSX 组件化界面层（单向订阅 coreSimStore 快照）
│       ├── components/*.tsx          # 12 个独立 TSX 视图与卡片组件
│       ├── hooks/useSimSnapshot.ts   # 只读订阅 core-sim 快照 Hook
│       ├── controllers/*.ts          # 按职责拆分的视图增量协调器、行囊/祭坛工作台控制器与事件委托路由
│       └── styles/gothicTheme.css    # 三主题联动响应式样式表
├── scripts/
│   ├── build_targets.mjs             # 零 Vite 依赖独立 esbuild 双目标编译器
│   ├── test_v3_s1_foundation.mjs     # V3 S1 基础阶段无界面单测套件
│   ├── test_v3_s2_shared_mechanics.mjs # V3 S2 共享机制阶段无界面单测套件
│   ├── test_v3_s3_masteries.mjs      # V3 S3 职业与双职基石阶段无界面单测套件
│   ├── test_v3_s4_itemization.mjs    # V3 S4 装备生态、397 圣杯与 138 词缀反例无界面单测套件
│   ├── test_v3_s5_progression_economy.mjs # V3 S5 成长经济、零套利可达图、15/16 读模型与全仓零遗留验收套件
│   └── test_headless_core_sim.mjs    # 纯 Node 零 DOM 全量回归测试套件
└── docs/
    ├── v3/                           # V3 构筑与装备生态升级总纲（S0-r1 规格集与 S1～S5_EVIDENCE.md 验收归档）
    ├── FORMULAS_AND_ALGORITHMS.md
    ├── 10_MODULAR_REFACTOR_AND_PLATFORM_MIGRATION.md
    ├── 11_INVENTORY_REFACTOR.md
    ├── 12_WORKSHOP_REFACTOR.md
    ├── 13_CHARACTER_REFACTOR.md
    ├── 14_BATTLE_REFACTOR.md
    ├── 15_GRAIL_REFACTOR.md
    └── 16_CODEX_REFACTOR.md
```
