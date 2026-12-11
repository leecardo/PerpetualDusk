# 四层模块化 TypeScript 架构与 Vite 单文件/多端双目标构建指南（`v63` 已落地实现）

本仓库已全面完成从早期单文件原型到 **「四层模块化 TypeScript / Preact TSX 源码 + 10 张纯 JSON 策划配表 + 190 枚原生二进制 `.webp` 图集 + Vite 单文件/多端双目标构建」** 的工业级工程化迁移。

## 一、四层严格单向依赖边界（由 `npm run test:headless` 静态扫描强制守卫）

1. **`src/core-sim/`（纯 TS 无 DOM 仿真内核）**：
   * 包含 `data/*.json`（`79` 底材、`33` 符文、`41` 符文之语、`57` 暗金、`40` 职业绿装、`14` 神珠、`69` 词缀、`8` 专精 `56` 圣契、`4` 契约随从、`20` 五幕战术恶魔）及 `25fps` 定点帧状态机、Gambit、破免三段穿透、CtC 触发器、一键高 `iLvl` 换装、佣兵新旧装备沙盒秒伤推演与离线蒙特卡洛。
   * **零 `window` / `document` 依赖，零 `render-stage` / `ui-shell` 引用**：在 Web Worker、Node 服务端校验、Steam 桌面端、iOS/Android App 乃至微信/抖音小游戏 JS 虚拟机中 **100% 原样复用，一行不用重写**。
2. **`src/storage-adapter/`（异步存档接口层 `IStorageAdapter`）**：
   * 统一抽象 `loadSlot` / `saveSlot` / `loadRollingBuffer` / `saveRollingBuffer` / `wipeAll` 异步接口。
   * 内置 4 套开箱即用实现：`IndexedDbStorageAdapter`（Web 默认 A/B 双缓冲 CRC32）、`TauriFsCloudStorageAdapter`（Steam 桌面端 `.tmp -> rename` 原子写入 + Steam Cloud 云同步）、`MiniGameStorageAdapter`（微信 `wx.setStorage` / 抖音 `tt.setStorage`）与 `MemoryStorageAdapter`（Node 无头压测）。
3. **`src/render-stage/`（独立舞台渲染与声学适配包）**：
   * 独立封装 WebGL GLSL 移轴散景景深/ACES/HDR 着色器（`webgl/hd2dShaders.ts`）、双模式 WebP 贴图提供器（`assets/assetProvider.ts`）、三态画布合成器（`stageBridge.ts`）与程序化哥特声学合成器（`audio/soundFx.ts`）。未来若需在特定平台替换为 PixiJS 或小游戏双 Canvas，仅需替换本目录。
4. **`src/ui-shell/`（Preact TSX 组件化界面层）**：
   * 将顶栏、篝火选人厅、远征战场、背包宝库、佣兵新旧装备双栏对比卡片（`MercEquipDiffCard.tsx`）、赫拉迪姆工坊、65/35 专精加点、攻略圣典、开发者自检台与移动端底栏拆分为 **12 个独立 `.tsx` 组件**，通过 `useSimSnapshot` 单向订阅 `coreSimStore` 快照。

## 二、Vite / esbuild 双目标构建与多端发布工作流

* **正式网页 / PWA / Steam 桌面端（Tauri 2.0） / iOS & Android（Capacitor）**：
  执行 `npm run build`，输出至 `dist/`。此时虚拟模块 `virtual:perpetual-dusk-inline-sprites` 返回 `null`，`JS` 主包不含任何 Base64 字符串，`190` 枚二进制 `.webp` 由浏览器图像解码线程异步流式解码并直传 GPU 纹理，首屏解析速度与显存效率显著优于 Base64 内联。
* **单文件离线分发 / Canvas 沙盒预览**：
  执行 `npm run build:singlefile`，`vite.config.ts` 自动激活内联图集插件与 `vite-plugin-singlefile`，从同一套四层 TS/TSX 源码一键编译出零外部资源依赖的单文件 `dist-singlefile/d2_roguelike_idle.html`。
