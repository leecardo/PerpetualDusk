# 庇护所编年史（PerpetualDusk）· 四层模块化 TypeScript + Vite 双目标工程 (`v102`)

基于 **经典硬核哥特 ARPG 底材词缀/25fps动作帧率/破免穿透数学** + **现代 ARPG 终局工艺（FP/LP/瓦尔腐化/65-35 非对称双专精）** + **八方旅人 HD-2D WebGL 移轴剧场** 构建的四层解耦跨平台肉鸽挂机 RPG 工程。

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

# 5. 纯 Node.js 零 DOM 内核回归校验（window === undefined && document === undefined）与行囊/祭坛全量重构验收矩阵
npm run test:headless

# 5b. Core-Sim v2 可达配点估算、两职动作靶场与三档 224 组合回归（见 docs/CORE_SIM_V2.md）
npm run audit:v2-balance

# 6. TypeScript 类型检查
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
│   │   ├── v2/                       # Core-Sim v2 插件化专精注册表、可达分配预算审计器、四桶六系转系防火墙、4×4 标签基石与第5槽 oskill 引擎
│   │   ├── data/*.json               # 10 张纯 JSON 策划配表（79 底材 / 33 符文 / 41 符语 / 57 暗金 / 40 绿装 / 14 宝珠 / 69 词缀 / 8 专精 56 圣契 / 4 随从 / 20 生态恶魔）
│   │   ├── formulas/                 # 25fps (40ms/Tick) AnimData 帧率断点、破免三段穿透、CtH、4 节点协同与 65/35 共鸣数学
│   │   ├── items/                    # 掉落生成、符语铭刻、智能换装、佣兵秒伤沙盒对比、行囊三层筛选与赫拉迪姆祭坛十页零 DOM 工艺预览/指纹重校验引擎
│   │   ├── combat/                   # 25fps 战斗状态机、Gambit、CtC 触发器、五幕恶魔生态、15 层 DAG 账本、离线蒙特卡洛与 7 大不变量看门狗
│   │   ├── ports.ts                  # 六边形输出端口（零 DOM 默认实现）
│   │   └── store.ts                  # 单向只读快照发布中心（coreSimStore.subscribe）
│   ├── storage-adapter/              # 【第二层】异步存档接口层（IStorageAdapter）
│   │   ├── indexedDbAdapter.ts       # Web 端 IndexedDB v2 A/B 双缓冲 CRC32 原子事务存储
│   │   ├── tauriFsCloudAdapter.ts    # Steam 桌面端（Tauri 2.0 / Electron）本地 .tmp->rename 原子落盘 + Steam Cloud 同步
│   │   ├── miniGameAdapter.ts        # 微信 / 抖音小游戏（wx.setStorage / tt.setStorage）异步 KV 适配器
│   │   └── memoryAdapter.ts          # Node 服务端 / 单元测试纯内存适配器
│   ├── render-stage/                 # 【第三层】独立舞台渲染与程序化声学包
│   │   ├── assets/assetProvider.ts   # 双模式贴图加载器（多端加载二进制 .webp URL，单文件自动切换编译期内联虚拟模块）
│   │   ├── webgl/hd2dShaders.ts      # 独立 GLSL 顶点/片元着色器（移轴散景 DoF、ACES 色调映射、冷铁暗角与 HDR 泛光）
│   │   ├── audio/soundFx.ts          # Web Audio API 哥特程序化合成音效
│   │   └── stageBridge.ts            # HD-2D / FC 8-Bit / 纯文字哥特三态渲染器
│   └── ui-shell/                     # 【第四层】Preact TSX 组件化界面层（单向订阅 coreSimStore 快照）
│       ├── components/*.tsx          # 12 个独立 TSX 视图与卡片组件（AppShell、BattleExpeditionView、InventoryVaultView、MercEquipDiffCard 等）
│       ├── hooks/useSimSnapshot.ts   # 只读订阅 core-sim 快照 Hook
│       ├── controllers/*.ts          # 按职责拆分的视图增量协调器、行囊/共享库工作台控制器与事件委托路由
│       └── styles/gothicTheme.css    # 三主题联动响应式样式表
├── scripts/
│   ├── build_targets.mjs             # 零 Vite 依赖独立 esbuild 双目标编译器
│   └── test_headless_core_sim.mjs    # 纯 Node 零 DOM 架构边界、300 帧战斗与行囊 P0+P1+P2 验收矩阵回归测试
├── prototype/
│   ├── d2_roguelike_idle.html        # 由四层 TS/TSX 源码一键编译生成的单文件离线试玩包
│   └── perpetual_dusk_wiki.html      # 官方赫拉迪姆攻略圣典与 65/35 构筑模拟器
└── docs/
    ├── FORMULAS_AND_ALGORITHMS.md    # 核心数值公式与算法技术白皮书
    ├── 10_MODULAR_REFACTOR_AND_PLATFORM_MIGRATION.md
    ├── 11_INVENTORY_REFACTOR.md      # 行囊与共享仓库三阶段全量重构规格与交付记录
    ├── 12_WORKSHOP_REFACTOR.md       # 赫拉迪姆祭坛（工坊）重构开发规格与验收用例
    ├── 13_CHARACTER_REFACTOR.md      # 角色栏四分页重构开发规格与验收用例
    ├── 14_BATTLE_REFACTOR.md         # 征战页面重构开发规格与验收用例
    ├── 15_GRAIL_REFACTOR.md          # 圣杯页面重构开发规格与验收用例
    └── 16_CODEX_REFACTOR.md          # 圣典页面重构开发规格与验收用例
```
