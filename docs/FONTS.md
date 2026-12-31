# 本地字体与主题加载

字体原库位于本机 `/home/ubuntu/projects/font/`，含十个开源字体家族、官方发行包、许可证与来源校验和。该目录不是网站部署目录，不加入本项目发布包。

## 当前接入

| 主题/区域 | 字体 |
|---|---|
| 哥特、HD-2D 英文正文 | Inter 精简版 |
| 哥特、HD-2D 中文正文 | 系统中文黑体回退，不下载完整思源黑体 |
| 哥特、HD-2D 标题 | Cinzel + 思源宋体 Bold 精简版 |
| 非像素数值 | JetBrains Mono 精简版 |
| FC 正文 | Fusion Pixel 12px 简体比例版 |
| FC 数值与词缀 | Fusion Pixel 12px 简体等宽版 |
| FC 英文标题 | Press Start 2P 精简版 |

霞鹜文楷、EB Garamond、完整思源黑体、更纱黑体暂存在共享库，未增加运行时下载。修改后的子集内部名称和 CSS 名称使用 `PD ...`，不冒用上游保留字体名称。

## 更新字库

```sh
uv run scripts/prepare_fonts.py
# 可指定其他原库路径：
uv run scripts/prepare_fonts.py /path/to/font
# 仅基于已提交的 serif-sc.woff2 重新切分 Web 营地/其余子集：
uv run scripts/split_serif.py
```

脚本通过 PEP 723 固定 FontTools 版本，从 `src/`、`docs/` 与入口 HTML 收集字符，生成 `src/ui-shell/assets/fonts/`、`src/ui-shell/styles/fonts.css`、`src/ui-shell/styles/serif-offline.css` 与 `src/ui-shell/styles/serif-web.css`。新增游戏文本后显式重新运行；普通 `npm run build` 不联网下载字体、不依赖 Python 或本机共享目录。发布时携带这些生成文件。用户输入和字库不支持的字符使用回退字体；本子集不是完整汉字库。

基础 7 个字库文件约 1.22 MiB（含完整离线宋体 `serif-sc.woff2` 约 1.01 MiB，像素比例和等宽合计约 161 KiB）。Web 目标通过 `scripts/split_serif.py` 将宋体按 CSS `unicode-range` 切分为首屏营地子集 `serif-camp.woff2`（约 33 KiB）与按需加载的 `serif-rest.woff2`（约 1.00 MiB），离线单文件目标则通过构建别名保留未切分的 `serif-sc.woff2` 以避免体积膨胀。全部 9 个生成文件的精确大小及源文件/产物 SHA-256 见 `src/ui-shell/assets/fonts/manifest.json`。

## 构建与部署

- Vite / esbuild Web：生成独立字体资源，Vite 和 esbuild 均使用内容哈希文件名；浏览器按实际 CSS 使用的字体下载，无全主题 preload。
- 字体仅从游戏同源加载，`font-display: swap`，不依赖 Google Fonts 或其他字体 CDN。
- 相对资源路径支持子目录部署；服务器为 WOFF2 返回 `font/woff2`，哈希资源可长期缓存。
- Vite / esbuild 单文件：内嵌全部游戏字体，体积会增加；断网也可使用。单文件没有 Web 版按需传输的体积优势。
- Web 分发许可证位于 `public/licenses/fonts/`；生成 CSS 同时保留许可证注释，确保单文件也携带版权和 OFL 条款。
- 不改变 FC 字号策略，12px 字体缩放与手机阅读舒适度仍需人工验收。

## 验证

依次生成两个单文件目标（Vite 会清空目标目录，因此顺序不能反过来）：

```sh
npm run build
npm run build:singlefile
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/test_fonts.mjs index.html
npm run build:esbuild:singlefile
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/test_fonts.mjs
npm run build:esbuild
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/test_fonts.mjs
npm run typecheck
```

浏览器测试复用本机 Playwright，不给游戏新增运行时依赖。验证实际 FontFace 加载、初始不加载像素字库、主题切换、资源无 404、两个离线 HTML 字库及许可证。未覆盖移动设备视觉效果或完整游戏玩法。
