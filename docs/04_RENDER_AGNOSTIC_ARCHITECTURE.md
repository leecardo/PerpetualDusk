# 04. 可升维无头核心与多态渲染适配架构（Text / FC 8-Bit / HD-2D）

## 一、设计目标

效仿《暗黑破坏神2：重制版》（D2R）“底层 25fps 原版逻辑核 + 上层高刷图形壳一键热切换”的工程范式，将 **逻辑仿真层（`src/core/` & `src/engine/`）** 与 **视觉表现层（`src/renderers/`）** 彻底单向解耦：

1. **无头纯数据仿真（Zero-UI Headless Core）**：核心层零 DOM、零 Canvas、零 CSS 类名、零拼接战报字符串，可直接在 Node.js CLI、Web Worker 或离线蒙特卡洛测试台中无界面高速运行。
2. **一套逻辑核，三代视觉形态无缝升维与热插拔**：
   - **阶段一（`text_gothic`）**：哥特暗黑纯文字摸鱼视图，消费方位语义与高价值领域事件，低功耗展示帧进度条与词缀卡片。
   - **阶段二（`fc_8bit`）**：FC 红白机 8-Bit 复古像素舞台，消费双缓冲快照 + `alpha` 插值绘制像素小人四相位动作、锯齿闪电弹跳与像素跳字。
   - **阶段三（`hd2d_diorama`）**：《八方旅人》风格 HD-2D 微缩剧场沙盘，消费舞台三维映射 `(x, lane -> X, Z)`、纸片人立柱阴影、动态点光源、移轴景深 Bokeh 粒子，以及破免瞬间的压暗聚光爆闪演出（`PresentationCue`）。

## 二、五大跨层架构契约

| 架构契约模块 | 所在源码路径 | 核心职责与数据结构 |
| :--- | :--- | :--- |
| **跨层快照与事件协议** | `src/core/render_protocol.ts` | 定义 `WorldSnapshot`、`UnitRenderSnapshot`（含四相位 `windup/active/recovery/hit_stun`）、`ProjectileSnapshot`、`SimulationEvent`、`PresentationCue` 与 `IRenderAdapter` 接口 |
| **微缩舞台空间与几何拓扑** | `src/core/stage_geometry.ts` | 定义 `12 × 3` 三战线舞台坐标 `{ x, lane }`，实现 `melee_front`（前排肉盾拦截）、`pierce_line`（直线贯穿）、`chain_bounce`（邻近电弧弹跳）、`ring_nova`（圆环新星）及 `lerpStagePosition` 插值 |
| **固定步长双缓冲插值时钟** | `src/core/fixed_clock.ts` | 严格按 `40ms`（25fps）步进逻辑帧，维护 `prevSnapshot / currSnapshot` 并向 60/144Hz 渲染器传递 `alpha in [0, 1)`；支持 `hotSwapAdapter()` 零丢帧运行时热切换渲染器 |
| **三态视觉资产清单映射** | `src/core/asset_manifest.ts` | 核心实体仅持语义 `assetKey`（如 `hero_sorceress`、`vfx_chain_lightning`），通过 `TEXT_GOTHIC_MANIFEST`、`FC_8BIT_MANIFEST`、`HD2D_DIORAMA_MANIFEST` 外挂切换视觉资源 |
| **无头战斗仿真会话** | `src/core/headless_session.ts` | 整合 25fps 档位、Gambit AI、舞台走位、飞行弹道与破免剧场信号，作为所有渲染器共享的单一事实源 |

## 三、视觉演出与后台刷宝效率隔离原则

- **绝不反向阻塞逻辑时钟**：HD-2D 模式下的破免特写、重击顿帧（Hitstop）与相机微震统一通过 `PRESENTATION_CUE` 事件下发，仅在当前挂载的图形渲染器内部做视觉帧缓动或局部滤镜压暗，后台 `40ms` 逻辑 Tick 永远保持恒定确定性吞吐，确保挂机刷宝效率不受任何动画时长影响。
