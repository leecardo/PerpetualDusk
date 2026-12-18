# 永暮（PerpetualDusk）

**永暮（PerpetualDusk）** 是一款基于 **25fps 经典哥特 ARPG 动作帧率与破免穿透数学**、**65/35 非对称双专精构筑**、**有限 FP 零套利装备工坊** 及 **HD-2D / FC 8-Bit / 纯文字哥特三态舞台** 构建的四层解耦跨平台肉鸽挂机 ARPG（TypeScript + Preact + Vite）。

> 当前仓库以 **V4 战斗/职业内核 + V4.1 装备/工坊/单活租约体系** 为运行时基线（包版本 `4.2.0-10`，引擎与存档 Schema `4.1.0`），并正在按 [`docs/v4.2/`](docs/v4.2/README.md) 持续推进 **V4.2 路点生态与终局刷宝** 演进。项目历史上曾使用开发代号“庇护所编年史”，现正式定名为 **《永暮》**。
>
> 本地试玩、静态站点部署与多端支持边界详见 **[部署与发布指南](docs/DEPLOYMENT_AND_RELEASE.md)**；自托管字体与离线打包说明详见 **[本地字体与主题加载](docs/FONTS.md)**。仓库内 Tauri / Capacitor 配置仅作为跨端预留，尚不包含完整可发布的桌面/移动端安装包。

---

## 一、核心特性

- **8 职业 × 18 专精与 65/35 非对称双修**
  - 主副专精自由组合：56 组有向跨职契印 + 8 组本职精研（共 300 张基础验证配置卡）。
  - 五大隔离动作载体（武器 `W` / 法术 `S` / 盾击 `B` / 踢击 `K` / 兽爪 `C`）、25fps 八阶段帧调度、三段转伤与六系独立破免穿透。
  - 战术 AI（Gambit）驱动三大姿态（速刷 / 均衡 / 稳健）与自定义优先级规则。
- **V4.1 装备生态、160 圣杯图鉴与零套利工坊**
  - 90 种确定性三阶底材、86 组阶梯词缀池、160 件圣杯终局目录（88 暗金 + 18 套三件套共 54 部件 + 18 特绿）。
  - 24 宝石 × 5 宿主部位语义、18 独特刻面宝珠（全身唯一）、24 符文与 36 条孔顶对齐符文之语。
  - 3×3 圣物匣（3/6/9 格渐进解锁，含六系破免契石、三系职业技能板与小护符）与随从独立四槽装备。
  - 十项有限 FP 工艺（含零金币无死锁拆解与瓦尔腐化），全资产遵循耗散非套利守恒。
- **V4.2 路点生态与定向刷宝（演进中）**
  - 五幕三难度主线推进 + 20 张路点五波循环、定向特绿软保底与路点特产偏置、宿主材料账本与跨库原子事务（设计规格与阶段验收见 [`docs/v4.2/README.md`](docs/v4.2/README.md)）。
- **三态舞台与完全离线自托管资源**
  - 支持 **HD-2D WebGL 移轴剧场**、**FC 8-Bit 复古像素**、**纯文字哥特** 三态实时切换。
  - 668 枚双画风原生二进制 WebP 图集（8 大分类，共 3.30 MB）、Web Audio 程序化哥特音效，以及本地编译 CSS 与自托管 WOFF2 字体（零外部 CDN 依赖，单文件构建可离线打开）。
- **多槽隔离存储与单活标签页安全**
  - 独立存档库 `PerpetualDuskChronicleDB_v41`、双银行 CAS 原子落盘、`PD-CHRONICLE-V41-` 校验存档码（导入严格拒绝旧版 V2/V4 格式，保护既有数据）。
  - 普通/专家双域隔离、同域共享仓库与 160 圣杯跨角继承，内置单活标签页排他锁、待机视图与安全协商移交。

---

## 二、快速开始与双目标构建

建议环境：**Node.js 22+** 与 **npm**。

```bash
# 1. 安装依赖（Vite 6 + Preact + TypeScript 5.6 + Tailwind CSS + vite-plugin-singlefile）
npm install

# 2. 启动本地开发服务器（HMR，按需加载原生二进制 .webp 图集）
npm run dev

# 2b. 局域网手机 / 同 Wi-Fi 设备试玩
npm run dev -- --host 0.0.0.0

# 3. 正式多文件 Web 构建（输出至 dist/，适合静态站点与长期部署）
npm run build

# 4. 离线单文件分享构建（将 JS / CSS / WebP / 本地字体全部内联至 dist-singlefile/index.html）
npm run build:singlefile

# 5. 本地预览生产构建产物
npm run preview

# 6. TypeScript 类型检查与 V4/V4.1 代码卫生门禁
npm run typecheck
npm run check:v4-hygiene
```

> 备用无 Vite 构建：可运行 `npm run build:esbuild`（多文件 `dist/`）或 `npm run build:esbuild:singlefile`（单文件产物）。

---

## 三、测试与验收门禁

所有核心内核与经济测试均在纯 Node.js（Zero-DOM）下运行：

```bash
# V4 战斗、职业、300 卡矩阵与发布审计
npm run test:v4-p0
npm run test:v4-p1a
npm run test:v4-p1b
npm run test:v4-p2a
npm run test:v4-p2b
npm run test:v4-p3a
npm run test:v4-p3b
npm run test:v4-p4a
npm run test:v4-p4b
npm run audit:v4-release

# V4.1 装备、宝石、符语、工坊、单活锁、经济与全链路回归
npm run test:v41-m0
npm run test:v41-m1
npm run test:v41-m2
npm run test:v41-m3
npm run test:v41-m4
npm run test:v41-p0-bridge
npm run test:v41-p2-affixes
npm run test:v41-p3-uniques-relics-merc
npm run test:v41-tab-lease
npm run test:v41-offline-claim
npm run test:v41-mf-economy
npm run test:v41-jewel-relic-lifecycle
npm run test:v41-regression
npm run test:v41-ui-integrity
npm run audit:v41-balance
npm run audit:v41-release

# V4.2 路点、图集、舞台与在线闭环验证
node scripts/v42/test_v42_p0_baseline.mjs
node scripts/v42/test_v42_p0_atlas_integrity.mjs
node scripts/v42/test_v42_p0_storage.mjs
node scripts/v42/test_v42_p1_stage.mjs
node scripts/v42/test_v42_p2_waypoints_and_ecology.mjs
node scripts/v42/test_v42_p3_targeted_loot.mjs
npm run test:v42-p4 -- --with-browser

# 一键运行 V4.2 全套宿主机回归（含 5 分钟硬核自动挂机、27 项 V4.1 审计与 P0~P4，报告写入 reports/）
npm run audit:v42-release

# 字体与双目标主题加载校验（需本机 Playwright，用法见 docs/FONTS.md）
npm run test:fonts
```

> 提示：`npm run test:v41-m4` 在校验过程中会通过 esbuild 覆盖 `dist/`，发布静态站点前请重新执行 `npm run build && npm run build:singlefile`。

---

## 四、四层单向依赖目录结构

```text
PerpetualDusk/
├── index.html                        # 标准 Vite SPA 挂载入口（<div id="app"></div>）
├── vite.config.ts                    # Vite 6 分包多端 Web vs vite-plugin-singlefile 单文件双目标配置
├── tsconfig.json                     # TypeScript 5.6 + Preact JSX 编译配置
├── tailwind.config.cjs               # 本地 Tailwind CSS 编译配置
├── src-tauri/                        # 桌面端 Tauri 2.0 预留配置
├── capacitor.config.ts               # 移动端 Capacitor 预留配置
├── public/
│   ├── manifest.webmanifest          # PWA 清单
│   ├── licenses/fonts/               # 自托管字体版权与 OFL 许可证
│   └── assets/
│       ├── atlas-manifest.json       # 668 枚双风格精灵尺寸与字节索引清单
│       └── sprites/<8大分类>/*.webp   # 668 枚原生二进制 WebP 贴图（3.30 MB：hd2d/fc8 × units/stages/icons/vfx）
├── src/
│   ├── main.ts                       # 组合根（装配单活写闸、存储适配器、V4/V4.1 会话并启动 UI Shell）
│   ├── releaseVersion.ts             # 构建期版本号注入（读取 APP_VERSION / package.json#version）
│   ├── core-sim/                     # 【第一层】纯 TypeScript 零 DOM 仿真内核
│   │   ├── v4/                       # V4 / V4.1 / V4.2 正式核心引擎
│   │   │   ├── contracts/            # 统一类型契约、装备/存档信封与职业枚举
│   │   │   ├── foundation/           # 四流确定性 RNG、SHA-256、时间域与软递减工具
│   │   │   ├── math/                 # 12 步命中/防御/抗性/转伤/异常结算数学
│   │   │   ├── compiler/             # 构筑编译器与五载体属性聚合
│   │   │   ├── masteries/            # 8 职业 × 18 主/副专精、本职精研与 56 契印运行时
│   │   │   ├── progression/          # 65/35 成长点池、属性软上限与里程碑
│   │   │   ├── runtime/              # 25fps 八阶段帧调度、弹道、触发器、战术 AI 与状态机
│   │   │   ├── itemization/          # 90 底材、86 词缀、160 圣杯、宝石/符语/圣物、十工艺与掉落管线
│   │   │   ├── economy/              # 经济统计、材料账本与非套利校验
│   │   │   ├── hostSession/          # 实时战斗驱动、V4.1 单源桥接、离线核销与路点生态编排
│   │   │   ├── uiProjection/         # 纯读模型与 UI 投影
│   │   │   └── validation/           # 300 构筑配置卡与黄金向量验证器
│   │   ├── data/                     # 基础策划配表
│   │   ├── formulas/                 # 动作帧率断点与协同公式
│   │   ├── items/                    # 行囊筛选与工坊预览辅助
│   │   ├── ports.ts                  # 六边形输出端口（零 DOM 默认实现）
│   │   └── store.ts                  # 单向只读快照发布中心
│   ├── storage-adapter/              # 【第二层】异步原子存储与单活锁层
│   │   ├── v4/                       # 宿主存档适配器（IndexedDB / 桌面 / 小游戏 / 内存）
│   │   └── v41/                      # V4.1 独立命名空间双银行 CAS、存档码编解码与单活标签页租约协调器
│   ├── render-stage/                 # 【第三层】独立舞台渲染与程序化声学层
│   │   ├── assets/                   # 双模式贴图加载器（多端加载 .webp URL，单文件内联虚拟模块）
│   │   ├── webgl/                    # HD-2D GLSL 移轴散景、ACES 色调映射与泛光着色器
│   │   ├── audio/                    # Web Audio API 程序化哥特音效
│   │   └── stageBridge.ts            # HD-2D / FC 8-Bit / 纯文字哥特三态渲染器
│   └── ui-shell/                     # 【第四层】Preact TSX 组件化界面层
│       ├── components/               # 15 个独立 TSX 视图与模态组件（篝火选人、行囊、工坊、圣杯、圣典等）
│       ├── controllers/              # 30 个按职责拆分的交互、渲染、悬停对比、单活锁与路由控制器
│       ├── hooks/useSimSnapshot.ts   # 只读订阅 core-sim 快照 Hook
│       ├── assets/fonts/             # 自托管精简 WOFF2 字体与清单
│       └── styles/                   # 哥特/像素主题响应式样式与本地字体声明
├── scripts/
│   ├── build_targets.mjs             # 零 Vite 依赖 esbuild 双目标构建脚本
│   ├── check_v4_code_hygiene.mjs     # 架构边界、零 DOM、零遗留与反巨型代码块卫生门禁
│   ├── prepare_fonts.py              # 本地字库子集生成脚本
│   ├── test_fonts.mjs                # 字体与离线主题校验脚本
│   ├── v4/                           # V4 P0–P5 自动化测试与发布审计套件
│   ├── v41/                          # V4.1 M0–M4、单活锁、经济、回归与 E2E 套件
│   └── v42/                          # V4.2 路点生态、图集、舞台与定向掉落套件
└── docs/
    ├── v4/                           # V4 玩法设计、战斗数学与工程架构规格（01–17）
    ├── v4.1/                         # V4.1 装备、工坊、单活锁与发布收口路线图（00–08）
    ├── v4.2/                         # V4.2 路点生态、终局刷宝与在线闭环验收规格（00–07）
    ├── DEPLOYMENT_AND_RELEASE.md     # 启动、试玩分享与部署指南
    ├── FONTS.md                      # 本地自托管字体构建与验收说明
    └── FORMULAS_AND_ALGORITHMS.md    # 战斗公式与核心算法参考
```

---

## 五、工程约束与文档索引

- **核心工程红线**（由 `npm run check:v4-hygiene` 自动巡检）：
  - `src/core-sim/v4/**` 严禁依赖浏览器 DOM、`Date.now`、`performance.now`、`Math.random`；随机事件严格隔离于确定性四流 RNG。
  - V4/V4.1 源码单文件 `<= 600` 行且 `<= 24 KB`，单函数 `<= 90` 行，分支 `<= 20`，嵌套 `<= 4` 层；测试脚本 `<= 500` 行。
  - V4.1 存储模块严格隔离命名空间，不引用旧版 V2/V3/V4 数据库或旧存档前缀。
- **核心文档导航**：
  - [V4 设计与技术规格总览](docs/v4/README.md)
  - [V4.1 装备、工坊与单活锁规格总览](docs/v4.1/README.md)
  - [V4.2 路点生态与终局刷宝规格总览](docs/v4.2/README.md)
  - [部署与发布指南](docs/DEPLOYMENT_AND_RELEASE.md)
  - [本地字体与主题加载](docs/FONTS.md)
  - [版本演进变更日志](CHANGELOG.md)
