# 永暮（PerpetualDusk）

**永暮（PerpetualDusk）** 是一款基于 **25fps 经典哥特 ARPG 动作帧率与破免穿透数学**、**65/35 非对称双专精构筑**、**有限 FP 零套利装备工坊** 及 **HD-2D / FC 8-Bit / 纯文字哥特三态舞台** 构建的四层解耦跨平台肉鸽挂机 ARPG（TypeScript + Preact + Vite）。

> 当前仓库处于 **V4.6 威胁升级 · 三大新专精 · 405 跨职矩阵与 W11 咒印直铸** Web 正式封版状态（应用版本 `4.6.0`，与 `package.json`、`package-lock.json`、`src/releaseVersion.ts`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` 五处保持一致；战斗快照 Schema `4.0.0`，宿主滚动缓冲 Schema `4`，角色与共享仓库存储库 `PerpetualDuskChronicleDB_v41` / Schema `4.1.0`）。项目历史上曾使用开发代号“庇护所编年史”，现正式定名为 **《永暮》**。
>
> **Beta 存档边界**：本版全面保障**同版本**读写、跨库原子提交、中断恢复、幂等重试、单活标签页写保护与普通/专家域隔离；不提供旧历史格式（如 `OldSave A～H` 或旧版前缀）自动迁移或双写垫片，无法识别或损坏的数据按只读/拒绝处理，绝不静默当成新档覆盖。
>
> 本地试玩、静态站点部署与多端支持边界详见 **[部署与发布指南](docs/DEPLOYMENT_AND_RELEASE.md)**；自托管字体与离线打包说明详见 **[本地字体与主题加载](docs/FONTS.md)**。仓库内 Tauri / Capacitor 配置仅作为跨端预留，尚不包含完整可发布的桌面/移动端安装包。

---

## 一、核心特性

- **8 职业 × 21 专精与 65/35 非对称双修**
  - 主副专精自由组合：涵盖死灵 `2C` 厄咒巫仪、圣骑 `5C` 圣歌光环、刺客 `6C` 暗影诡道三大新增专精，共 **384 张有向跨职验证卡 + 21 张本职精研卡（405 张配置卡全矩阵实战验证）**。
  - 五大隔离动作载体（武器 `W` / 法术 `S` / 盾击 `B` / 踢击 `K` / 兽爪 `C`）、25fps 八阶段帧调度、三段转伤与六系独立破免穿透。
  - 威胁模型支持 `闪避 → 盾牌格挡 → 武器招架` 检定序、四类有界叠层跨波 DoT（剧毒/流血/灼烧/霜噬）、四项重制高危精英词缀（闪电强化/火焰强化 `25F` 延迟余烬环/冰冷强化/传送奇袭）及战术 AI（Gambit）异常净化反制。
- **V4.6 装备生态、187 圣杯图鉴与 W11 咒印直铸零套利工坊**
  - **99 种**确定性三阶底材（含咒颅、圣纹圆盾、影牙腕刃）、**109 组**阶梯词缀池（含双向跨组互斥与溢抗归元硬封顶）、**187 件**圣杯终局目录（103 暗金 + 21 套三件套共 63 部件 + 21 特绿）。
  - 24 宝石 × 5 宿主部位语义、21 独特刻面宝珠（全身唯一）、24 符文与 42 条孔顶对齐符文之语（含【净疫】与【流亡誓约】）。
  - 3×3 圣物匣（3/6/9 格渐进解锁，含六系破免契石、三系职业技能板与 28 类小护符）与随从独立四槽装备。
  - 十一项有限 FP 工艺：常规 `W01–W10` + 祭坛 **`W11` 咒印直铸**（消耗渊瘴凝粹/冥河咒印在空位直铸 `T3–T5` 抗 DoT 防御或新专精机制词缀，兼容防误拆锁并遵循耗散非套利守恒）。
- **V4.2–V4.6 路点终局、跨库资产安全与体验闭环**
  - 五幕三难度主线推进 + 20 张路点五波循环、路点威胁预警徽标、定向特绿软保底与双专项材料在线/离线严格分流、单一回执跨库原子事务（详见 [`docs/v4.6/V46_BALANCE_REPORT.md`](docs/v4.6/V46_BALANCE_REPORT.md)、[`docs/v4.5/ROADMAP.md`](docs/v4.5/ROADMAP.md) 与 [`docs/v4.5/WRITE-MAP.md`](docs/v4.5/WRITE-MAP.md)）。
- **三态舞台与完全离线自托管资源**
  - 支持 **HD-2D WebGL 移轴剧场**、**FC 8-Bit 复古像素**、**纯文字哥特** 三态实时切换（含 HUD 四色叠层 DoT 角标与双渲染管线舞台 `25F` 熔火余烬预警环）。
  - 668 枚双画风原生二进制 WebP 图集（8 大分类，共 3.30 MB）、Web Audio 程序化哥特音效，以及本地编译 CSS 与自托管 WOFF2 字体（零外部 CDN 依赖，单文件构建可离线打开）。
- **多槽隔离存储与单活标签页安全**
  - 独立存档库 `PerpetualDuskChronicleDB_v41`、双银行 CAS 原子落盘、`PD-CHRONICLE-V41-` 校验存档码（导入严格拒绝旧版 V2/V4 格式，保护既有数据）。
  - 普通/专家双域隔离、同域共享仓库与 187 圣杯跨角继承，内置单活标签页排他锁、待机视图与安全协商移交。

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

推荐使用三层统一门禁入口（`scripts/v43/run_gates_v43.mjs`，所有确定性核心测试在纯 Node.js 零 DOM 下并发运行，且严格校验受跟踪文件零写入）：

```bash
# L1 快速开发门禁：代码卫生 + TypeScript 类型检查 + 自动选测（<= 5 套）
npm run verify:fast

# L2 核心确定性门禁：代码卫生 + tsc --noEmit + 全部 V4..V4.6 确定性套件（104 套）
npm run verify:core

# L3 完整 Web 发布门禁：双构建（dist/ + dist-singlefile/）+ L2 核心 + 统计经济/平衡矩阵审计 + 全部真实 Chromium 套件（11 套）+ 防篡改校验
npm run verify:release

# 单跑 V4.6 M01~M07 里程碑专项门禁
node scripts/v46/test_v46_01_threat_dots_affixes_and_legacy18.mjs
node scripts/v46/test_v46_02_bases_affixes_materials_and_w11_forge.mjs
node scripts/v46/test_v46_03_three_new_masteries_and_synergy_hooks.mjs
node scripts/v46/test_v46_04_405_cards_and_12_benchmarks.mjs
node scripts/v46/test_v46_05_endgame_catalog_and_smart_score.mjs
node scripts/v46/test_v46_06_ui_telemetry_stage_vfx_and_codex.mjs
node scripts/v46/test_v46_07_dual_balance_and_wt0_survival.mjs

# 字体与双目标主题加载校验（需本机 Playwright，用法见 docs/FONTS.md）
npm run test:fonts
```

> 提示：单跑历史脚本 `npm run test:v41-m4` 时需注意 `npm run verify:release` 已内置单次干净双构建与 `dist/` SHA-256 防篡改校验；手动发布静态站点前可执行 `npm run build && npm run build:singlefile`。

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
│   │   ├── v4/                       # V4 ~ V4.6 正式核心引擎
│   │   │   ├── contracts/            # 统一类型契约、装备/存档信封与 21 专精枚举
│   │   │   ├── foundation/           # 四流确定性 RNG、SHA-256、时间域与软递减工具
│   │   │   ├── math/                 # 12 步命中/回避（闪避→格挡→招架）/抗性/转伤/叠层 DoT 结算数学
│   │   │   ├── compiler/             # 构筑编译器与五载体属性聚合
│   │   │   ├── masteries/            # 8 职业 × 21 主/副专精（含 2C/5C/6C）、本职精研与跨职契印运行时
│   │   │   ├── progression/          # 65/35 成长点池、属性软上限与里程碑
│   │   │   ├── runtime/              # 25fps 八阶段帧调度、弹道、触发器、熔火余烬延迟环、战术 AI 与状态机
│   │   │   ├── itemization/          # 99 底材、109 词缀、187 圣杯、42 符语、十一工艺（含 W11 直铸）与掉落管线
│   │   │   ├── economy/              # 经济统计、双专项材料账本与非套利校验
│   │   │   ├── hostSession/          # 实时战斗驱动、V4.1 单源桥接、离线核销与路点生态编排
│   │   │   ├── uiProjection/         # 纯读模型与 UI 投影（含威胁徽标、DoT 叠层遥测与战败归因）
│   │   │   └── validation/           # 405 构筑配置卡与黄金向量验证器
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
│   │   └── stageBridge.ts            # HD-2D / FC 8-Bit / 纯文字哥特三态渲染器（含 25F 熔火余烬环）
│   └── ui-shell/                     # 【第四层】Preact TSX 组件化界面层
│       ├── components/               # 15 个独立 TSX 视图与模态组件（篝火选人、行囊、工坊、圣杯、圣典等）
│       ├── controllers/              # 按职责拆分的交互、渲染、悬停对比、单活锁与路由控制器
│       ├── hooks/useSimSnapshot.ts   # 只读订阅 core-sim 快照 Hook
│       ├── assets/fonts/             # 自托管精简 WOFF2 字体与清单
│       └── styles/                   # 哥特/像素主题响应式样式与本地字体声明
├── scripts/
│   ├── build_targets.mjs             # 零 Vite 依赖 esbuild 双目标构建脚本
│   ├── check_v4_code_hygiene.mjs     # 架构边界、零 DOM、零遗留与反巨型代码块卫生门禁
│   ├── prepare_fonts.py              # 本地字库子集生成脚本
│   ├── test_fonts.mjs                # 字体与离线主题校验脚本
│   ├── v4/ ~ v45/                    # V4 ~ V4.5 全量回归、单活锁、经济与真机浏览器验收套件
│   └── v46/                          # V4.6 M01~M07 威胁、W11 直铸、21 专精、405 卡、双矩阵与 WT0 8,400 次生存门禁
└── docs/
    ├── v4/ ~ v4.5/                   # V4 ~ V4.5 架构设计、装备生态与资产安全路线图
    ├── v4.6/V46_BALANCE_REPORT.md    # V4.6 正式封版四主表数值与生存审计报告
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
  - [V4.6 封版数值平衡与生存分化审计报告](docs/v4.6/V46_BALANCE_REPORT.md)
  - [V4 设计与技术规格总览](docs/v4/README.md)
  - [V4.1 装备、工坊与单活锁规格总览](docs/v4.1/README.md)
  - [V4.2 路点生态与终局刷宝规格总览](docs/v4.2/README.md)
  - [V4.5 资产安全评估与路线图](docs/v4.5/README.md) · [写入与依赖图](docs/v4.5/WRITE-MAP.md)
  - [部署与发布指南](docs/DEPLOYMENT_AND_RELEASE.md)
  - [本地字体与主题加载](docs/FONTS.md)
  - [版本演进变更日志](CHANGELOG.md)
