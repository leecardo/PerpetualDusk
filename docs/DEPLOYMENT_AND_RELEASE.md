# 启动、试玩分享与多端部署发布指南

发布版本以 `package.json` 和 `CHANGELOG.md` 为准，已验证的代码提交及构建哈希见 `docs/v4.8/V48_RELEASE_AUDIT.json`。`docs/BUILD_SYSTEM_GUIDE.md` 是游戏装备构筑指南，不是打包说明。

## 1. 先选最省事的方式

| 需求 | 命令 / 交付物 | 当前状态 |
| --- | --- | --- |
| 自己开发、调试 | `npm run dev` | 可用，开发服务器与热更新 |
| 发一个文件给朋友 | `npm run build:singlefile` → `dist-singlefile/index.html` | 已验证 Chromium 直接打开；完整样式仍需网络 |
| 给朋友一个网址 | `npm run build` → 上传整个 `dist/` | 可用，推荐的正式网页发布方式 |
| 同一 Wi-Fi 手机试玩 | 开发服务器或构建预览监听 `0.0.0.0` | 普通网页试玩，不是 APK / iOS App |
| 下载 ZIP 后本机玩网页版 | 整个 `dist/` 加本地 HTTP 服务 | 可用；不能只双击多文件版 HTML |
| 完整离线 / PWA | 还需本地化 Tailwind、处理字体及离线缓存 | 尚未完成 |
| Windows / macOS / Linux 安装包、Steam | Tauri 配置和存储适配器已有，原生工程未补齐 | 不能直接产出安装包 |
| Android / iOS 安装包 | Capacitor 配置已有，原生工程未补齐 | 不能直接产出 APK / IPA |
| 微信 / 抖音小游戏 | 核心与 KV 存储适配器可复用 | 完整游戏端未完成，不能直接上传网页产物 |
| Node 自动化、数值验证 | `npm run test:headless` | 已验证纯 Node 内核及模拟存储 |

**最短选择：临时发人用单文件；长期更新用静态网站。不要为了试玩先做桌面壳。**

## 2. 环境准备与本地启动

建议 Node.js 22 LTS 和 npm。在仓库根目录运行：

```bash
node --version
npm --version
npm ci
npm run dev
```

访问终端打印的地址，通常是 `http://localhost:5173/`；端口占用时 Vite 可能使用下一个端口。不要直接双击源码根目录的 `index.html`，浏览器不能直接运行这里的 TypeScript 模块。

仓库已提交 `package-lock.json`。发布验收请使用干净工作区和完整 Chromium（v4.8.2 已验证 Chromium 148），不要用 `chrome-headless-shell` 替代：它在冻结恢复测试中可能让活动页一直处于隐藏状态。

```bash
npm run verify:core
CHROMIUM_BIN=/path/to/chrome npm run verify:release -- --write-reports
```

确认审计中的 `workingTreeDirty: false`、`l4ReleaseReady: true` 且无跳过项。审计记录的是生成报告前的代码提交；报告另行提交。上述命令不会部署。

### 手机 / 局域网试玩

```bash
npm run dev -- --host 0.0.0.0
```

电脑和手机连同一 Wi-Fi，手机打开 `http://电脑的局域网IP:5173/`，以实际端口为准。若打不开，检查系统防火墙、路由器访客隔离和实际监听地址。手机的 `localhost` 指手机自己，不是电脑。

开发服务器只适合可信局域网，不要直接暴露到公网。生产包局域网预览见下一节。

## 3. 正式网页版：发布一个网址

### 构建与本地验收

```bash
npm run typecheck
npm run test:headless
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

浏览器访问 `http://127.0.0.1:4173/`。局域网预览可改为：

```bash
npm run preview -- --host 0.0.0.0 --port 4173
```

`preview` 只是构建结果验收服务，不是推荐的公网生产服务器。`npm run build` 本身不运行 TypeScript 检查，因此发布前需单独执行 `typecheck` 和测试。

### 上传静态托管

将 **`dist/` 内的全部内容** 放到站点目录，保留结构：

```text
dist/
├── index.html
├── manifest.webmanifest
└── assets/
    ├── index-<hash>.js
    ├── core-sim-engine-<hash>.js
    ├── core-sim-data-<hash>.js
    ├── render-stage-<hash>.js
    ├── storage-adapter-<hash>.js
    ├── index-<hash>.css
    ├── atlas-manifest.json
    └── sprites/...
```

可部署到 GitHub Pages、Cloudflare Pages、Netlify、Vercel 静态站点或现有 Nginx / 对象存储静态站点，无需游戏后端。

常见托管设置：

- 安装：`npm ci`。
- 构建命令：`npm run typecheck && npm run test:headless && npm run build`。
- 发布目录：`dist`。
- Node：22。
- 不配置 `BUILD_TARGET=singlefile`；默认构建才是多文件网页版。
- 当前 Vite `base: './'`，支持站点根路径或项目子目录；访问目录 URL 时保留尾部 `/`，避免相对资源路径解析错误。
- 本地 `npm run build` 不会自动上传、生成 Release 或创建 GitHub Pages 工作流，仍需配置托管发布步骤。

上线建议 HTTPS，JS/CSS 启用正确 MIME 类型及 gzip/Brotli。`index.html` 建议短缓存或重新验证；带 hash 的 JS/CSS 可长期缓存。WebP 文件名不变，构建时按图片内容追加 `?v=<hash>`。CDN 缓存键必须包含 `v` 参数；若忽略查询参数，应对同路径图片启用重新验证，勿设置永久 immutable。更新应整体发布，避免新 HTML 引用到未上传的 JS；有旧页面仍打开时尽量保留上一版 hash 资源。

### 下载 ZIP 的网页版

把整个 `dist/` 压成 ZIP，而不是只压 `index.html`。接收者解压后，在该目录启动 HTTP 服务，例如已安装 Python 3 时：

```bash
# 在解压后的 dist 目录执行，避免暴露其他源码或私人文件
python3 -m http.server 8080 --bind 127.0.0.1
```

Windows 可用 `py -m http.server 8080 --bind 127.0.0.1`。再打开 `http://127.0.0.1:8080/`。多文件构建使用 ES 模块，不保证 `file://` 双击可运行；想让朋友免装服务器，就发下一节的单文件。

## 4. 快速发给朋友：单文件 HTML

### Linux / macOS

```bash
npm run build:singlefile
```

发送新生成的 **`dist-singlefile/index.html`** 即可，可重命名成 `PerpetualDusk-v71.html`，无需附带 `src/`、`public/` 或 `node_modules/`。接收者用近期桌面 Chrome / Edge 打开；手机聊天工具内置文件预览器未必允许执行脚本，手机优先发网页链接。

### Windows PowerShell

现有 npm 脚本使用 Unix 环境变量语法，Windows 默认 shell 可能报 `BUILD_TARGET` 不是命令。可直接运行本地 Vite：

```powershell
$env:BUILD_TARGET = 'singlefile'
try {
  npx --no-install vite build --outDir dist-singlefile
} finally {
  Remove-Item Env:BUILD_TARGET -ErrorAction SilentlyContinue
}
```

Windows CMD：

```bat
set "BUILD_TARGET=singlefile" && npx --no-install vite build --outDir dist-singlefile
set BUILD_TARGET=
```

构建前确认没有意外遗留的 `BUILD_TARGET` 环境变量，避免后续“网页版”被构建成单文件。

### 不是完整离线包

本地 JS、自定义 CSS、策划数据和 WebP 贴图已内联，但 HTML 仍请求：

- `https://cdn.tailwindcss.com/3.4.17`：大量界面布局/工具类样式依赖它。
- Google Fonts：远程字体 CSS 和字体文件。

所以“一个文件可发人”不等于“断网后视觉与功能完整保证”。阻断外网时已验证 JS 初始化与导航不抛异常，但 **Tailwind 不可用会丢失布局、显示隐藏等工具类样式**；字体失败会走系统回退。正式离线包需构建本地 Tailwind CSS，并本地化字体或明确使用系统字体；这属于后续工作，本次没有新增依赖实现。

Vite 单文件模式不复制 `public/`，当前仍保留 manifest 链接；单独交付时它可能找不到 `manifest.webmanifest`。这不代表已具备 PWA 安装/离线能力，也不影响已验证的单文件 JS 启动。

### 避免发错旧文件

| 构建命令 | 产物 | 注意 |
| --- | --- | --- |
| `npm run build` | `dist/index.html` 及配套资源 | 必须整个目录一起部署 |
| `npm run build:singlefile` | `dist-singlefile/index.html` | 本文推荐的单文件入口 |
| `npm run build:esbuild` | `dist/index.html`、`assets/app.js` / `app.css` 等 | 备用路径；当前不做 Vite 式分块与压缩 |
| `npm run build:esbuild:singlefile` | `dist-singlefile/d2_roguelike_idle.html` | 同时覆盖仓库内 `prototype/d2_roguelike_idle.html` |

`prototype/d2_roguelike_idle.html` 是已有生成物，**普通 Vite 构建不会更新它**。修改 `src/` 后直接发这个文件，很可能发出旧代码。备用 esbuild 也需要 Node 和依赖，不是零环境编译；本次仅检查实现，未执行这两条备用命令，以免覆盖 prototype。

## 5. 为什么重构后 HTML 还是大？

模块化解决的是源码职责与维护，并不会让游戏逻辑、配表和美术自动消失。两种发布目标的含义不同：

- **网页多文件版**：HTML 只是入口，逻辑和美术放外部，便于浏览器缓存。HTML 小不代表整个游戏只有几 KB。
- **单文件版**：把 JS、CSS、数据、190 张图全部塞回 HTML，体积大是这一交付方式的直接代价。
- **旧 prototype**：是另一构建路径的既有产物，不能拿它判断 Vite 新包是否已压缩。

本次成功构建的实际字节数（MB 按 1,000,000 字节计；gzip 是构建报告估计，不等于文件在磁盘上变小）：

| 项目 | 实测体积 |
| --- | ---: |
| Vite 网页版 `dist/index.html` | 1,485 B，约 1.49 KB |
| 网页版全部产物（199 个文件） | 2,604,389 B，约 2.60 MB |
| Vite 单文件 `dist-singlefile/index.html` | 2,961,757 B，约 2.96 MB / 2.82 MiB |
| 单文件 gzip | 约 1.61 MB，仅在传输端启用压缩时适用 |
| 当前旧 `prototype/d2_roguelike_idle.html` | 4,077,652 B，约 4.08 MB |
| 190 张原始 WebP 合计 | 1,164,090 B，约 1.16 MB |
| 单文件中的 WebP Base64 数据 URI 合计 | 1,556,742 B，约占整个 HTML 52.6% |

Base64 将每 3 字节表示为 4 个字符，再加 URI 前缀，因此约膨胀三分之一。单文件剩余约 1.405 MB 是压缩后的程序、配表、样式、启动代码等，不能把它全部当图片或“重构无效”。网页分块总计 JS 约 1.39 MB，其中入口约 520 KB、引擎约 446 KB、数据约 222 KB、渲染约 194 KB、存储约 8 KB；Vite 报一个超过 500 KB 的 chunk 警告，但构建成功。

目前这些是静态分块，不是按页面动态懒加载；分包主要改善组织与缓存，不能据此宣称首屏只下载一小块。要压低完整单文件体积，需减少实际内容/图量或改变交付形式，不是继续机械拆源码。若最在意下载、缓存和后续更新，优先多文件网站；若最在意“只发一个文件”，接受约 3 MB 更简单。

## 6. 其他使用方式：现状与缺口

### PWA / 完整离线网页

仓库有 `public/manifest.webmanifest`，但没有 Service Worker 注册和离线缓存实现。Manifest 不会自动缓存游戏，浏览器普通缓存也不等于可保证离线。需要先解决前述 Tailwind/字体外部依赖，再补图标、缓存策略、版本更新与旧缓存清理，并在 HTTPS 或 localhost 下验证安装和断网重开。

### Tauri 桌面 / Steam

已有 `src-tauri/tauri.conf.json` 和 `src/storage-adapter/tauriFsCloudAdapter.ts`，但 `src-tauri/` 尚无完整 Cargo/Rust 工程，也未配置 Tauri CLI、文件插件与权限。当前没有可用的 `npm run tauri build` 命令。

真正发布还需补原生工程和构建工具链、文件系统插件/权限、保存目录创建与桥接验证、安装包图标和签名。Steam Cloud 只有可注入接口，Steam SDK 集成与平台发布未完成。`csp: null` 也只是当前配置，正式壳发布前需安全审查。`npm run build` 只是生成可嵌入的前端，不会生成 EXE / DMG / AppImage。

### Capacitor Android / iOS

已有 `capacitor.config.ts`，`webDir` 指向 `dist`，但未安装 Capacitor 运行与构建依赖，也没有 `android/`、`ios/` 原生工程和现成 npm 打包命令。需要补 Capacitor 工程、Android Studio / Xcode、签名、权限、触屏适配与真机存档验证；前端构建后还需同步至原生工程，不能把 `dist/` 重命名为 APK。iOS 设备签名与发行需 Apple 开发工具链。

### 微信 / 抖音小游戏

纯 `core-sim` 不依赖 DOM；`MiniGameStorageAdapter` 支持 wx/tt KV 接口，headless 测试验证了模拟存储契约。但现有界面仍使用 `document`、HTML、Canvas 和 Web Audio，不能直接作为小游戏包运行。还需平台入口、渲染/交互桥接、资源分包、音频适配、开发者工具和真机验收；WebView 网页与原生小游戏是不同交付路线。

### Node / 自动化仿真

```bash
npm run test:headless
```

该脚本使用 esbuild 打包内核，在无 `window` / `document` 的环境验证架构边界、符文之语、自动换装、佣兵对比、300 tick 战斗和模拟多平台存储。适合回归与数值模拟，不会生成可玩的命令行游戏，也没有启动 HTTP 后端。不要直接用普通 Node 去执行 TypeScript 入口。

## 7. 存档与更新必须注意

- 网页主要使用 IndexedDB，存档在玩家本机，不会因为你部署了静态网站就自动同步到服务器。
- 浏览器、用户配置目录、域名、协议、端口会影响存档可见性；例如 `localhost:5173` 与 `localhost:4173` 不是同一 origin。
- `file://` 存储行为因浏览器与路径而异，重命名/移动单文件后不要假定存档自动跟随。长期存档建议固定网址，并定期导出。
- 平台选择器在不支持 IndexedDB 等后端时可回退内存；内存存档不持久。浏览器隐私模式、清理站点数据也可能导致存档丢失。
- 更新域名、从开发版迁到线上版、切浏览器、改成本地文件之前，先用游戏内导出功能备份，再在目标版本导入验证。
- 发人试玩只发送构建产物，不发送自己的存档、浏览器数据目录、账号信息或整个开发目录。

## 8. 发布前检查清单与本次验证边界

```bash
npm run typecheck
npm run test:headless
npm run build
# 单文件交付时额外执行
npm run build:singlefile
```

交付前逐项检查：

1. 确认产物是本次从当前源码生成的，而非旧 prototype；版本标签需与发布说明核对。
2. 网页版用 HTTP/HTTPS 打开，确认 JS/CSS/WebP 无 404；单文件用实际发送的文件双击测试。
3. 进入角色、开始战斗、换装、切页、保存、刷新重开与导出/导入至少手工走一遍。
4. 在目标手机/浏览器检查布局、音频需用户手势的行为、触摸与下载/导入权限。
5. 断网测试只在打算承诺离线时进行；当前版本不要承诺“完全离线”。
6. 固定正式站点地址与缓存策略，提醒旧玩家更新前导出存档。

本次已通过：TypeScript 检查；纯 Node headless 回归（含 27 文件边界审计与 300 tick 仿真）；Vite 两种构建；Chromium 对网页版 HTTP 和单文件 `file://` 的初始化及战场/角色/仓库/工坊/圣杯/攻略六页导航冒烟检查，无捕获的 JS 异常。浏览器检查阻断了外部 HTTPS 请求，以验证本地脚本不依赖 CDN 才能初始化，**不是完整视觉验收或完全离线可玩认证**。

未验证：实际公网托管账号发布、长时间挂机、全套存档迁移、手机真机、原生安装包、小游戏发布与 Steam。构建有大于 500 KB 的 chunk 警告；没有因此关闭告警或声称性能已优化。
