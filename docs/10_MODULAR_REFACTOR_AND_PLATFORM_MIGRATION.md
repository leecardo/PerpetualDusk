# 架构评估：单文件 HTML 交付与多平台模块化重构路线图

## 一、当前单文件 HTML 结构的成因与代码体量拆解

当前可玩交付物 `d2_roguelike_idle.html` 总体积约 `3.17 MB`，其真实构成如下：

1. **内嵌双模式美术资产（`StageBridge.nanoBananaRaw`）**：约 `1.56 MB`（占总文件体积 **`49.4%`**，包含 `190` 枚 `HD-2D` 与 `FC 8-Bit` WebP Base64 精灵、五幕背景与真装备图标）。
2. **纯代码部分（HTML + CSS + JS）**：约 `1.60 MB`（约 `2.8` 万行），这是为了让零后端沙盒预览环境（如单文件 Canvas iframe 或双击本地离线打开）无需构建服务器与跨域静态资源即可 100% 运行而采用的 **“发布态单文件打包（Single-File Bundle）”** 形态。

## 二、优势与工程局限性客观评估

* **当前单文件形态的优势**：零依赖分发、双击即玩、离线可用，且内部在逻辑上已经实现了 **“无头 25fps 确定性仿真内核（Zero-UI Simulation Core）”** 与 **“三态渲染适配器（StageBridge WebGL/Canvas2D）”**、**“IndexedDB 双缓冲持久化（ChronicleRuntime）”** 的分层解耦（因此 `15` 套 Node.js 无头 E2E 测试无需浏览器即可直接驱动内核跑完数千帧仿真）。
* **作为长期团队工程源文件的局限**：将 `2.8` 万行逻辑与 `1.56 MB` Base64 字符串直接混存于同一源文件**不符合中大型商业项目的多人协作工程规范**——主要痛点在于 Git Diff 噪音大、缺乏编译期 TypeScript 类型约束、IDE 符号跳转慢、无法对单个子系统做细粒度 Tree-Shaking 与热更新（HMR），以及跨端移植时需要将 Base64 还原为原生二进制贴图流。

## 三、推荐的标准化工程重构与跨平台迁移架构（源码分模块 + 构建产单文件/多端包）

最佳实践不是放弃单文件产物，而是将 **“开发态源码（Modular TypeScript + 独立 WebP 资产）”** 与 **“构建态产物（Vite + `vite-plugin-singlefile` / 多端目标包）”** 分离：

1. **`packages/core-sim`（纯 TypeScript 零 DOM 仿真内核，100% 跨平台直接复用）**：
   * `data/`：底材（`79`）、词缀、暗金（`54`）、绿装（`40`）、符语（`37`）、宝珠与专精表（纯 JSON / TS 常量，支持策划配表校验）。
   * `combat/`：`25fps` 定点帧状态机、Gambit 选技、抗性破免链、`ItemProcRuntime` CtC 触发器、蒙特卡洛离线结算。
   * **跨端复用率 `100%`**：不引用任何 `window` / `document`，可直接运行于 Web Worker、Node 服务端校验、Tauri/Electron 桌面端、React Native / Capacitor 移动端甚至微信/抖音小游戏 JS 虚拟机。
2. **`packages/render-stage`（渲染适配层）**：
   * 将 `190` 枚精灵存回独立 `.webp` 文件（如本仓库 `assets/batch1..5_*.webp`）并通过图集打包（TexturePacker Spritesheet JSON + PNG/WebP），显存占用与首屏解析速度优于 Base64 字符串；WebGL GLSL 移轴景深与 HDR 管线独立封装，迁移至 PixiJS / Phaser / Cocos / 小游戏 Canvas 时仅需替换该适配层。
3. **`packages/storage-adapter`（存档抽象接口 `ISaveRepository`）**：
   * Web 端实现为 `IndexedDB` A/B 双缓冲；桌面端（Steam / Tauri / Electron）替换为本地文件系统原子写入 + Steam Cloud；移动端/小游戏替换为原生异步 KV 存储。
4. **`packages/ui-shell`（界面层）**：
   * 将原手写 DOM 模板按页面拆分为组件（Preact / React / Vue + Tailwind），通过只读快照订阅 `core-sim` 状态；若仍需输出单文件离线版，由 `vite-plugin-singlefile` 一键编译出单 `.html` 产物，兼顾开发体验与单文件便携分发。
