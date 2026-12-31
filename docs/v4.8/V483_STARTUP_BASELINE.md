# v4.8.3 Web 冷启动基线（12f61d3）

```sh
npm run build
npm run measure:v48-sprite-startup                 # 独立运行 3 次，取各指标中位数
npm run measure:v48-sprite-startup -- --coverage  # 单独跑，插桩会改变耗时和堆大小
```

Chromium 148.0.7778.0，Vite preview 回环，无网络或 CPU 限速，每个视口独立新用户目录。移动端仅模拟视口与 DPR。可交互指租约 ACTIVE、命中可见先驱按钮并成功切换；随后立即采样 CDP ScriptDuration 增量与 JSHeapUsedSize，再换画风。覆盖率模式在此结束，不测换肤与带档重载。

| 视口 | 可交互 ms | 脚本 ms | JS 堆 MiB | 全量预载 ms | HD / FC 营地末项序号（排除图标） |
|---|---:|---:|---:|---:|---:|
| 1280×800 | 1021 | 230 | 11.72 | 2588 | 10 / 20 |
| 390×844 | 927 | 223 | 11.68 | 2185 | 10 / 20 |

资源按 Resource Timing 已完成响应统计，`encodedBytes` 是编码后正文，`transferBytes` 含浏览器估计的协议开销。可交互时 6 个 JS 共 1,321,306 B、38 个精灵共 166,162 B；字体 5/6 次为 4 个共 1,102,868 B，另一次仅 3 个共 43,468 B，此时尚未计入 Serif SC。切换画风并等预载与字体就绪后，599 条精灵资源共 3,369,076 B，7 个字体共 1,275,840 B。舞台缓存 571 张，RGBA8 估算 40.34 MiB，不代表真实 GPU 占用。六次带档重载均通过活跃画风优先断言。

| JS | gzip B | 桌面 / 移动已覆盖源码字节比例 |
|---|---:|---:|
| core-sim-data | 615407 | 31.08% / 31.08% |
| index | 375193 | 30.45% / 30.45% |
| render-stage | 110772 | 50.62% / 50.59% |
| ui-codex-reference | 96568 | 45.87% / 45.87% |
| storage-adapter | 69786 | 55.51% / 55.51% |
| core-sim-engine | 53580 | 66.88% / 66.88% |

V8 块覆盖率按 UTF-8 源码字节计，不代表可移除的 gzip 字节。两个只在内存执行的估算：

- Vite `enforce: 'pre'` 暂去 `codexAndBuildController.ts` 中 `renderCodexView` 到 `bindEvents` 之前的 134,199 B，六块合计降至 1,243,673 B（−77,633 B，5.88%）。这是删除功能的对照，不是可运行的拆包结果。值得验证保留功能的原型，只有初始 gzip 降 ≥5%、可交互中位数改善 ≥10% 且离线和发布门禁通过才考虑合入。
- `scripts/prepare_fonts.py` 已裁剪字体。用两视口默认营地和切换先驱后的 `body.innerText` 字符并集与现有 Serif SC 取交集，fontTools 4.61.1 对现有 WOFF2 再分组：常用组 304,064 B、其余 794,168 B。若只取前组，首屏少 755,336 B；两组都取反而多 38,832 B。仅作候选估算，需验证 CSS unicode-range、动态名字、标点、带档入口和单文件体积；不能直接删字。
