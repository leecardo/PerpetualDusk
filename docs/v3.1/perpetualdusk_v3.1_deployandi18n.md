# PerpetualDusk（庇护所编年史）V3 公网部署优化与 i18n 双语化完整实施路线图

- **适用基线**：`PerpetualDusk-v102`（应用版本锁定 `"2.0.0-v102"`，构筑与物品内核修订号 `S0-r1 / v3.s7.r1`，已完成 Batch 1–5 全量评审修复）
- **基础设施前提**：已具备自有公网域名与个人 VPS 服务器，代码托管于 GitHub
- **目标产物**：零第三方 CDN 阻塞的公网正式版（Web 多文件版 + 离线单文件版双轨可构建）、零丢档原子发布流水线、符合 V3 Zero-DOM 门禁的中英双语（`zh-CN` / `en-US`）渐进式落地体系

## 1. 全局架构边界与四条不可突破的工程红线

在推进公网部署改造与双语化过程中，所有节点均须通过现有的自动化验收门禁，严守以下四条基线约束：

1. **应用版本锁定红线**：`package.json` 中的 `"version": "2.0.0-v102"` 严格保持不变；版本演进通过内容修订号（如 `v3.s7.r2`）、`CHANGELOG.md` 与构建 Commit SHA 追踪。
2. **V3 内核 Zero-DOM 红线**：`scripts/test_v3_s1_foundation.mjs` 至 `test_v3_s7_release_acceptance.mjs` 会对 `src/core-sim/v3/**`（禁止出现 `document | window | HTMLElement | localStorage | indexedDB`）和 `src/storage-adapter/v3/**`（禁止出现 `document | HTMLElement | window.`）执行静态正则扫描，且禁止引入 `ui-shell` 或 `render-stage`。任何新增的 `i18n` 或配置模块若被核心层引用，必须是 **100% 纯内存纯函数实现**。
3. **Zero-Fusion 退役词红线**：全仓源码、脚本与四路构建产物（`dist/` 与 `dist-singlefile/`）禁止出现任何已退役的旧版融合词条或缩写变量名（保持 `vite.config.ts` 中 `esbuild.minifyIdentifiers: false` 不被覆盖）。
4. **IndexedDB Origin 永久固定红线**：浏览器端 V3 双域隔离存档库 `PerpetualDuskChronicleDB_v3` 严格绑定 `https://<子域名>:443` 同源策略（Same-Origin Policy）。上线前一次性敲定专属二级域名（例如 `https://dusk.yourdomain.com`），后续无论切换 CDN、迁移 VPS 机房还是挂载后端 API，均保持该子域名与 HTTPS 协议不变，确保老玩家数百小时圣杯与先驱进度永久继承。

### 总体阶段排期与里程碑总览

| 阶段 | 里程碑名称 | 核心产出 | 预估工期（AI 辅助） | 上线阻塞性 |
| :--- | :--- | :--- | :--- | :--- |
| **Stage 0** | 公网上线瘦身、零外部 CDN 与 VPS 原子部署 | 剥离 `s7ReleaseAuditor` 出生产包、Tailwind 本地编译、西文字体 `.woff2` 自托管、`storage.persist()`、Caddy/Nginx + GitHub Actions 软链发版 | **0.5～1 天** | **P0（上线必做）** |
| **Stage 1** | i18n 一期：Zero-DOM 双语底座与核心游玩闭环 | `src/i18n/{core,browser}.ts`、150 词 ARPG 术语表、按需加载英文包、`formatItemDisplayName` 动态双语物品名、顶栏/篝火选人厅/HUD/8 专精技能双语 | **1～1.5 天** | P1（首版双语可玩） |
| **Stage 2** | i18n 二期：行囊、工坊、角色构建与英文排版适配 | Pages 11–15（行囊过滤器、工坊 10 工艺、角色扰动/6 方案槽、圣杯 397 图鉴）双语、`PD3.1.` 跨语种防呆兼容、`[data-lang="en"]` 防溢出 CSS | **1.5～2 天** | P1（核心系统全覆盖） |
| **Stage 3** | i18n 三期：圣典抽离、防漂移门禁、省电模式与云存档 | `codexAndBuildController.ts` 1.46 万字章节数据化抽离、`check:i18n` CI 门禁、移动端「省电挂机模式」、基于 VPS `/api/*` 的 V3 签名快照云备份 | **1～1.5 天（云存档按需）** | P2（长线体验与演进） |

```mermaid
flowchart LR
  S0["Stage 0: 公网部署P0改造 (去CDN/包瘦身/VPS原子发布)"] --> S1["Stage 1: i18n一期 (Zero-DOM底座/术语表/HUD/动态物品名)"]
  S1 --> S2["Stage 2: i18n二期 (Pages 11-15面板/分享码/英文紧凑CSS)"]
  S2 --> S3["Stage 3: i18n三期 (圣典抽离/CI门禁/省电挂机/VPS云存档)"]
```

## 2. Stage 0：公网上线瘦身、零外部 CDN 改造与自有域名 + VPS 部署落地

本阶段不改变任何游戏机制，专注解决**首屏外部资源阻塞、生产包混入测试审计代码、浏览器存档被系统回收、发版瞬间旧哈希文件 404** 四大上线痛点，完成后即可对外发布高性能中文公网正式版。

### 节点 0.1：从生产包剥离 `s7ReleaseAuditor` 测试审计死代码

- **问题根因（源码定位）**：
  - `vite.config.ts` 第 81 行将 `./src/storage-adapter/index.ts` 划为 `storage-adapter` 分块；
  - `src/storage-adapter/v3/indexedDbV3Adapter.ts` 引用了 `../../core-sim/v3`；
  - `src/core-sim/v3/index.ts` 第 36 行直接 `export * from './s7ReleaseAuditor'`，导致 `3,500+` 行 S7 发布验收、40 流派对照与 8 小时浸泡压测代码被打包进线上玩家的 `storage-adapter-*.js`（当前高达 `1.39 MB`）。
- **改造动作**：
  1. 编辑 `src/core-sim/v3/index.ts`，移除 `export * from './s7ReleaseAuditor';`（保留 `s7ReleaseAuditor.ts` 文件不动，确保 V3 模块总数仍为 `43 >= 41`）。
  2. 编辑 `scripts/audit_v3_release_matrix.mjs` 与 `scripts/test_v3_s7_release_acceptance.mjs` 的 esbuild 入口，显式添加 `export * as S7Auditor from './src/core-sim/v3/s7ReleaseAuditor.ts';`（或合并进 `V3` 命名空间），使审计代码**仅在测试与验收脚本中编译，0 字节进入生产包**。
- **验收指标**：`npm run build` 后 `dist/assets/` 总 JS 体积显著下降，且产物中搜索不到 `runFullV3S7ReleaseAuditMatrixV3` 字符串；`npm run test:v3-s7` 与 `npm run audit:v3-release` 继续 100% 通过。

### 节点 0.2：移除运行时 Tailwind CDN，切换为构建期编译（双构建链同步）

- **问题根因（源码定位）**：
  - `index.html` 第 8 行与 `scripts/build_targets.mjs` 第 122、169 行均硬编码了 `<script src="https://cdn.tailwindcss.com/3.4.17"></script>`。
  - 运行时 JIT 脚本不仅体积约 `350 KB`、阻塞首屏并在部分国内网络超时白屏，还会在每次 DOM `innerHTML` 刷新时触发 MutationObserver 扫描消耗移动端 CPU。
- **改造动作**：
  1. 安装开发依赖：`npm install -D tailwindcss@3 postcss autoprefixer`（选用 v3.4 与现有 `3.4.17` 类名语法 100% 零差异兼容，避免 Tailwind v4 默认边框色与变量变更带来的样式回归）。
  2. 新建 `tailwind.config.cjs` 与 `postcss.config.cjs`：
     - `content` 必须覆盖全部命令式 DOM 拼接文件：`['./index.html', './src/**/*.{ts,tsx}']`。
     - 针对 `src/ui-shell/controllers/` 中少量通过模板变量动态拼接的类名（如稀有度边框、抗性告警色、网格列数），写入 `safelist` 保底。
  3. 在 `src/ui-shell/styles/gothicTheme.css` 顶部加入 `@tailwind base; @tailwind components; @tailwind utilities;`，确保原有自定义规则（如 `.d2-card`、`.text-[10px]` 护眼字号覆盖）位于 `@tailwind utilities` 之后以保持更高优先级。
  4. 删除 `index.html` 第 8 行及 `scripts/build_targets.mjs` 第 122、169 行的 `cdn.tailwindcss.com` `<script>` 标签；在 `scripts/build_targets.mjs` 构建前调用一次 `tailwindcss` CLI 编译 CSS，保证 `build`、`build:singlefile`、`build:esbuild`、`build:esbuild:singlefile` 四路产物全部自包含样式。

```javascript
// tailwind.config.cjs 关键配置参考
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  safelist: [
    { pattern: /^(bg|text|border)-(amber|red|emerald|sky|cyan|purple|fuchsia|lime|orange|yellow|rose|indigo|teal|stone)-(100|200|300|400|500|600|700|800|900|950)(\/(20|30|40|45|50|60|70|75|80|85|90))?$/ },
  ],
  theme: { extend: {} },
  plugins: [],
};
```

### 节点 0.3：Web 字体本地自托管与冗余远程字体清零

- **问题根因（源码定位）**：
  - `index.html` 第 9–11 行请求了 `fonts.googleapis.com` 的 7 个字体家族（含 `Cormorant Garamond`、`LXGW WenKai`、`Noto Sans Mono CJK SC`、`Noto Serif SC`）。
  - 实查 `src/ui-shell/styles/gothicTheme.css` 第 36–51 行：实际生效的远程字体仅有 **3 套西文字体**（标题 `Cinzel`、等宽数值 `JetBrains Mono`、FC 8-Bit 模式 `Press Start 2P`），正文与中文早已使用系统原生字体栈。
- **改造动作**：
  1. 下载以下 4 个纯西文 Latin 子集 `.woff2` 文件放入 `public/assets/fonts/`（总大小仅约 `115 KB`）：
     - `cinzel-v23-latin-700.woff2`
     - `jetbrains-mono-v18-latin-400.woff2`、`jetbrains-mono-v18-latin-700.woff2`
     - `press-start-2p-v15-latin-400.woff2`
  2. 在 `gothicTheme.css` 声明本地 `@font-face`（统一配置 `font-display: swap;`）；对于 `BUILD_TARGET=singlefile` 单文件离线包，可在离线无字体文件时平滑回退 `Georgia` / `ui-monospace`。
  3. 删除 `index.html` 与 `scripts/build_targets.mjs` 中所有 `fonts.googleapis.com` 与 `fonts.gstatic.com` 标签，实现 **浏览器 Network 面板 0 外部第三方请求**。

### 节点 0.4：浏览器持久化存储授权与周期性备份轻提示

- **改造动作**：
  1. 在 `src/ui-shell/index.ts` 的 `bootPerpetualDuskBrowserApp()` 完成首次 `ChronicleRuntime.init()` 后（以及玩家首次在篝火厅点燃新先驱落盘后），异步请求持久化存储权限：
     ```ts
     if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
       navigator.storage.persist().catch(() => {});
     }
     ```
  2. 在档案管理弹窗（`#archiveManagerModal`）状态栏展示当前持久化授权状态（`已获浏览器持久化保护` / `建议定期导出备份`）。
  3. 当检测到当前活跃先驱首次通关普通/噩梦/地狱 `D15`，或距上次手动导出存档超过 `15` 小时有效游玩时长时，弹出一行非阻塞轻提示引导一键导出备份。

### 节点 0.5：自有公网域名 + VPS 网络拓扑抉择与 Caddy / Nginx 生产配置

针对你已拥有公网域名与 VPS 的前提，先按**目标玩家网络分布**确定 DNS 与 CDN 拓扑，再部署静态服务：

| 玩家分布场景 | 推荐 DNS / CDN 拓扑 | 原因与注意事项 |
| :--- | :--- | :--- |
| **场景 A：海外玩家为主（或主要挂代理访问）** | `dusk.yourdomain.com` 开启 **Cloudflare Proxy（橙色小黄云）** -> 回源 VPS 443 端口 | Cloudflare 边缘缓存吃掉 98%+ 静态 JS/WebP 流量，隐藏 VPS 真实 IP，免费抗突发洪峰 |
| **场景 B：国内直连玩家为主（域名未备案、VPS 在港/日/美西 CN2）** | `dusk.yourdomain.com` **DNS 仅解析（灰色云朵直连 VPS）**，由 VPS Caddy 开启 HTTP/3 + Brotli 直出 | 避免免费 Cloudflare 将国内三网流量绕行美西导致首屏从 `0.5s` 劣化到 `5s+` |
| **场景 C：国内外玩家兼顾（进阶最优）** | 使用支持境内外分流的 DNS（如阿里云 DNS / DNSPod 免费版）：**境外线路 CNAME 到 Cloudflare / CF Pages，境内线路 A 记录直连优质线路 VPS** | 同一个 `https://dusk.yourdomain.com` 域名下境内外均走最短链路，且客户端 IndexedDB Origin 完全一致 |

#### 方案 A（首选推荐）：Caddy 2 生产配置（`/etc/caddy/Caddyfile`）

Caddy 2 自动完成 HTTPS 证书签发续期、HTTP/3 QUIC 与 Brotli 压缩，内存占用极低，且已预留未来 `/api/*` 后端反向代理位：

```caddyfile
dusk.yourdomain.com {
    root * /var/www/perpetual-dusk/current
    encode zstd gzip

    # 安全响应头（不开启破坏内联样式的过严 CSP，保护同源存档）
    header {
        X-Content-Type-Options "nosniff"
        X-Frame-Options "SAMEORIGIN"
        Referrer-Policy "strict-origin-when-cross-origin"
    }

    # 1. HTML 入口与 PWA 清单：每次协商校验，确保发版后立刻拿到新入口
    @entry_files {
        path / /index.html /manifest.webmanifest
    }
    header @entry_files Cache-Control "no-cache, must-revalidate"

    # 2. Vite 带内容哈希的 JS/CSS 与本地版本化字体：一年强缓存 + immutable
    @immutable_assets {
        path /assets/*.js /assets/*.css /assets/fonts/*.woff2
    }
    header @immutable_assets Cache-Control "public, max-age=31536000, immutable"

    # 3. 精灵图与静态 WebP 资产：7 天缓存 + 后台静默更新
    @sprite_assets {
        path /assets/sprites/* *.webp *.png *.ico
    }
    header @sprite_assets Cache-Control "public, max-age=604800, stale-while-revalidate=86400"

    # 4. 预留未来同源云存档 / 天梯后端接口（启用时取消注释即可，零换域名）
    # handle /api/* {
    #     reverse_proxy 127.0.0.1:8080
    # }

    handle {
        file_server
    }
}
```

#### 方案 B（若 VPS 已运行 Nginx）：Nginx 等效生产配置（`/etc/nginx/conf.d/perpetual-dusk.conf`）

```nginx
server {
    listen 443 ssl http2;
    server_name dusk.yourdomain.com;

    ssl_certificate     /etc/letsencrypt/live/dusk.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/dusk.yourdomain.com/privkey.pem;

    root /var/www/perpetual-dusk/current;
    index index.html;

    gzip on;
    gzip_comp_level 6;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/json application/javascript image/svg+xml application/manifest+json;

    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;

    location = /index.html {
        add_header Cache-Control "no-cache, must-revalidate" always;
    }

    location = /manifest.webmanifest {
        add_header Cache-Control "no-cache, must-revalidate" always;
    }

    location ~* ^/assets/.*\.(js|css|woff2)$ {
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        access_log off;
    }

    location ~* \.(webp|png|ico)$ {
        add_header Cache-Control "public, max-age=604800, stale-while-revalidate=86400" always;
        access_log off;
    }

    # 预留同源后端 API 反代位
    # location /api/ {
    #     proxy_pass http://127.0.0.1:8080;
    #     proxy_set_header Host $host;
    #     proxy_set_header X-Real-IP $remote_addr;
    # }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

### 节点 0.6：GitHub Actions 全门禁 CI 与 VPS 防 404 原子软链发版

为避免在 VPS 上跑 `npm build` 吃光小机器内存，所有编译与回归测试全部放在 GitHub Actions 执行；VPS 端采用 **`releases/<timestamp_sha>` + 合并上一版 `assets/` 旧哈希文件 + `ln -sfn` 原子切换 `current` 软链**，保证在线挂机玩家发版瞬间绝不遇到旧 chunk 404，且出问题 1 秒回滚。

#### 1. VPS 端初始化与原子切换脚本（`/var/www/perpetual-dusk/deploy_atomic.sh`）

```bash
#!/usr/bin/env bash
set -euo pipefail

BASE_DIR="/var/www/perpetual-dusk"
RELEASES_DIR="${BASE_DIR}/releases"
SHARED_OLD_ASSETS="${BASE_DIR}/rolling_assets_cache"
NEW_REL_NAME="$1"
TARBALL_PATH="$2"

mkdir -p "${RELEASES_DIR}/${NEW_REL_NAME}" "${SHARED_OLD_ASSETS}"

# 1. 解压新版本构建产物
tar -xzf "${TARBALL_PATH}" -C "${RELEASES_DIR}/${NEW_REL_NAME}"
rm -f "${TARBALL_PATH}"

# 2. 将最近 7 天内的历史带哈希 JS/CSS 软链补入新版本 assets（不覆盖新版同名文件），杜绝在线玩家 404
find "${SHARED_OLD_ASSETS}" -type f -mtime +7 -delete
if [ -d "${SHARED_OLD_ASSETS}" ]; then
  cp -rn "${SHARED_OLD_ASSETS}/." "${RELEASES_DIR}/${NEW_REL_NAME}/assets/" 2>/dev/null || true
fi
cp -rf "${RELEASES_DIR}/${NEW_REL_NAME}/assets/"*.js "${SHARED_OLD_ASSETS}/" 2>/dev/null || true
cp -rf "${RELEASES_DIR}/${NEW_REL_NAME}/assets/"*.css "${SHARED_OLD_ASSETS}/" 2>/dev/null || true

# 3. 原子切换 current 软链（零停机）
ln -sfn "${RELEASES_DIR}/${NEW_REL_NAME}" "${BASE_DIR}/current_tmp"
mv -Tf "${BASE_DIR}/current_tmp" "${BASE_DIR}/current"

# 4. 仅保留最近 5 个历史版本目录供一键秒级回滚
ls -1dt "${RELEASES_DIR}"/* | tail -n +6 | xargs -r rm -rf
echo "[DEPLOY OK] Active release -> ${NEW_REL_NAME}"
```

#### 2. GitHub Actions 自动门禁与推送工作流（`.github/workflows/deploy-vps.yml`）

在 GitHub 仓库 `Settings -> Secrets and variables -> Actions` 配置 `VPS_HOST`、`VPS_USER`、`VPS_SSH_KEY`、`VPS_PORT` 四个密钥即可全自动运行：

```yaml
name: Build, Verify V3 Gates & Deploy to VPS

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  verify-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js 20
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Gate 1 - TypeScript strict typecheck
        run: npm run typecheck

      - name: Gate 2 - Build Web & Singlefile targets
        run: |
          npm run build
          npm run build:singlefile

      - name: Gate 3 - V3 S7 Release Acceptance & Zero-DOM/Zero-Fusion Bundle Audit
        run: |
          npm run test:v3-s7
          npm run audit:v3-release

      - name: Package dist tarball
        run: tar -czf dist_release.tar.gz -C dist .

      - name: Upload & Atomic Switch on VPS
        env:
          VPS_HOST: ${{ secrets.VPS_HOST }}
          VPS_USER: ${{ secrets.VPS_USER }}
          VPS_PORT: ${{ secrets.VPS_PORT || '22' }}
          VPS_SSH_KEY: ${{ secrets.VPS_SSH_KEY }}
          REL_ID: ${{ github.run_number }}_${{ github.sha }}
        run: |
          mkdir -p ~/.ssh
          echo "${VPS_SSH_KEY}" > ~/.ssh/id_deploy
          chmod 600 ~/.ssh/id_deploy
          scp -P "${VPS_PORT}" -o StrictHostKeyChecking=accept-new -i ~/.ssh/id_deploy \
            dist_release.tar.gz "${VPS_USER}@${VPS_HOST}:/tmp/dist_${REL_ID}.tar.gz"
          ssh -p "${VPS_PORT}" -o StrictHostKeyChecking=accept-new -i ~/.ssh/id_deploy \
            "${VPS_USER}@${VPS_HOST}" \
            "bash /var/www/perpetual-dusk/deploy_atomic.sh '${REL_ID}' '/tmp/dist_${REL_ID}.tar.gz'"
```

### 节点 0.7：Stage 0 交付验收清单

- [ ] 浏览器打开无痕模式并断网（或屏蔽全部外部第三方域名）访问本地 `dist/`，首屏哥特样式、标题字体、190 张 WebP 精灵图 100% 正常渲染，Network 面板外部请求数为 `0`。
- [ ] `dist/assets/` 中无 `s7ReleaseAuditor` 相关符号，Gzip/Brotli 后冷启动传输体积控制在 `2.0 MB` 以内。
- [ ] Application 面板确认数据库仅存在 `PerpetualDuskChronicleDB_v3`（无 `PerpetualDuskChronicleDB_v2` 新建），且 `navigator.storage.persisted()` 请求已触发。
- [ ] 连续发版两次，未刷新页面的旧标签页一切换视图均无 `404` 报错。

## 3. Stage 1：i18n 一期 —— Zero-DOM 双语底座、术语冻结与核心游玩闭环

项目现有中文体量约 **12.6 万汉字**（源码 69 个文件约 9.3 万字 + 11 个 JSON 数据表约 3.3 万字），且采用**自研轻量 JSX VNode 一次性挂载骨架 + 命令式 Controller 局部更新 DOM + 单文件/多文件双目标构建**。因此不引入 `i18next` 等重型框架，直接自研约 120 行的双层 `src/i18n/` 模块。

### 节点 1.1：符合 V3 Zero-DOM 门禁的双层 `src/i18n/` 模块设计

为避免触发 `src/core-sim/v3/**` 对 `localStorage / window / document` 的静态禁令，必须将 `src/i18n/` 严格拆为两层：

```text
src/i18n/
├── types.ts          # LocaleId ('zh' | 'en') 与翻译字典类型定义
├── glossary.json     # 冻结的 ~150 个 D2/ARPG 核心专有术语对照表（供人工与 AI 翻译统一校验）
├── core.ts           # 【Zero-DOM 纯内存层】无任何浏览器全局对象，可被 core-sim / ui-shell 任意引用
├── browser.ts        # 【浏览器适配层】仅由 main.ts / ui-shell 调用，负责 localStorage 与 reload
├── formatItemName.ts # 双轨结构化装备名称实时派生器（兼容 V3 ItemInstanceV3 与现行 ItemEntity）
└── locales/
    └── en/
        ├── ui_core.json     # 一期/二期 UI 界面文案键值表
        ├── data_items.json  # 底材、词缀、暗金、套装、符语、符文、材料英文表（按稳定 ID 索引）
        └── masteries.json   # 8 大专精、16 路线、32 互斥节点、56 双职基石英文表
```

#### `src/i18n/core.ts` 核心契约（100% Zero-DOM）

```ts
export type LocaleId = 'zh' | 'en';

export interface EnDataBundle {
  ui: Record<string, string>;
  data: Record<string, Record<string, Record<string, string>>>;
}

let _currentLocale: LocaleId = 'zh';
let _enBundle: EnDataBundle = { ui: {}, data: {} };

export function getLocale(): LocaleId {
  return _currentLocale;
}

export function setLocalePure(locale: LocaleId, bundle?: Partial<EnDataBundle>): void {
  _currentLocale = locale === 'en' ? 'en' : 'zh';
  if (bundle?.ui) _enBundle.ui = { ..._enBundle.ui, ...bundle.ui };
  if (bundle?.data) _enBundle.data = { ..._enBundle.data, ...bundle.data };
}

/** UI 键值翻译：缺省平滑回退 fallbackZh，保证渐进迁移零白屏、零裸 key */
export function t(
  key: string,
  fallbackZh: string,
  params?: Record<string, string | number>
): string {
  const raw = _currentLocale === 'en' ? (_enBundle.ui[key] ?? fallbackZh) : fallbackZh;
  if (!params) return raw;
  return raw.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) =>
    params[k] !== undefined ? String(params[k]) : `{${k}}`
  );
}

/** 数据表按稳定 ID 覆盖读取：不篡改底层 JSON 结构与 V3 DefinitionV3 哈希 */
export function td(
  category: string,
  id: string,
  field: string,
  fallbackZh: string
): string {
  if (_currentLocale !== 'en') return fallbackZh;
  return _enBundle.data[category]?.[id]?.[field] ?? fallbackZh;
}

/** 统一替换源码两处写死的 localeCompare(..., 'zh-CN') */
export function compareDisplayString(a: string, b: string): number {
  return a.localeCompare(b, _currentLocale === 'en' ? 'en-US' : 'zh-CN');
}
```

#### `src/i18n/browser.ts` 切换与启动契约（走 `location.reload()` 最简零残留）

由于 `AppShell.tsx` 等 12 个 TSX 骨架在启动时通过 `mountVNode` 一次性挂载，之后由 9 个命令式 Controller 局部刷 DOM 并配合 Canvas2D `StageBridge` 飘字，强行做无刷新热切需要给上千个静态节点挂 `data-i18n` 并清理所有缓存文本。采用 **写 `localStorage('pd_locale')` -> 先调一次 `ChronicleRuntime.flushToIdb(true)` 确保零丢档 -> `window.location.reload()`** 是成本最低、状态最干净的工业级方案。

### 节点 1.2：双构建目标按需加载（中文首屏 0 KB 膨胀 vs 单文件离线内联）

- **Web 多文件生产版（`npm run build`）**：中文是源码原生基准语言（`fallbackZh` 已随逻辑就地存在），中文玩家访问时 **不下载任何英文 JSON（0 KB 额外流量）**；仅当 `resolveInitialLocale() === 'en'` 时，在 `bootPerpetualDuskBrowserApp()` 执行 `mountVNode` 之前通过 `await import('../i18n/locales/en/index.ts')` 异步加载英文 chunk。
- **单文件离线版（`npm run build:singlefile`）**：在 `vite.config.ts` 仿照现有的 `perpetualDuskSpritePlugin` 增加 15 行 `virtual:perpetual-dusk-inline-i18n-en` 虚拟模块——`isSingleFile === true` 时静态内联英文包，`isSingleFile === false` 时导出 `null` 走动态 `import()`，完美兼容单文件离线双语切换。

### 节点 1.3：冻结 D2 / Grim Dawn 风格核心术语字典（`glossary.json`）

在启动任何批量文本翻译前，先在仓库提交 `src/i18n/glossary.json`，所有 AI 辅助翻译脚本必须将该文件作为 System Prompt 强约束词表，防止同一概念在不同文件被译成多个词：

| 类别 | 中文标准词 | 冻结英文标准译名（ARPG 惯例） | 备注 / 禁用机翻词 |
| :--- | :--- | :--- | :--- |
| **八大专精** | 朔风游侠 / 苍穹司祭 / 圣骸炼金师 / 司辰秘术师 | Valkyrie Ranger / Storm Sorcerer / Necrotic Artificer / Horadric Arcanist | 保持与 `MasteryIdV3` 语义对齐 |
| **八大专精** | 荒野古祭司 / 圣堂裁决官 / 荆棘苦修者 / 夜帷刺客 | Primal Druid / Holy Crusader / Zealot Penitent / Shadow Assassin | 路线统一称 `Route A / Route B` |
| **速度与断点** | 快速施法速度 / 攻击速度 / 快速打击恢复 / 快速格挡 | Faster Cast Rate (FCR) / Increased Attack Speed (IAS) / Faster Hit Recovery (FHR) / Faster Block Rate (FBR) | 帧统一用 `f` 或 `Frames` |
| **攻防核心词** | 穿抗 / 破免板 / 压碎性打击 / 致命一击 / 撕裂伤口 | Enemy Resist Pierce / Sunder Charm / Crushing Blow (CB) / Deadly Strike (DS) / Open Wounds (OW) | 禁用直译 `Break Immunity Board` |
| **生存与资源** | 护盾(屏障) / 法力护盾 / 怒气 / 炉温 / 聚气球 / 骸骨 | Ward / Mana Shield / Fury / Arcane Heat / Martial Charges / Bone Stock | 偷取统一称 `Life Leech / Mana Leech` |
| **品质与状态** | 普通(白) / 魔法(蓝) / 稀有(黄) / 手工(橙) / 套装(绿) / 暗金 | Normal / Magic / Rare / Crafted / Set / Unique | 无形=`Ethereal`，超强=`Superior`，已腐化=`Corrupted` |
| **工坊与检定** | 锻造潜能 / 世界之石碎片 / 永恒余烬 / 奥术粉尘 / 铁匠碎块 | Forging Potential (FP) / Worldstone Shard / Eternal Ember / Arcane Dust / Blacksmith Shard | 圣杯统一称 `Holy Grail` |
| **存档与难度** | 普通域 / 专家域 / 普通 / 噩梦 / 地狱 / 苦痛阶(WT0–3) | Normal Domain / Hardcore Domain / Normal / Nightmare / Hell / World Tier (WT0–WT3) | 篝火首页称 `Campfire Sanctuary` |

### 节点 1.4：数据表按稳定 ID 外挂覆盖（零侵入 `core-sim`）

- 11 个 `src/core-sim/data/*.json`（`bases`、`affixes`、`uniques`、`sets`、`runewords`、`runes`、`masteries`、`monsters`、`zones`、`v3_itemization_manifest` 等）与 V3 目录（`144` 底材、`138` 词缀、`397` 圣杯条目、`16` 路线、`56` 双职基石）全部拥有稳定的 ASCII `id`（如 `uniq_shako`、`rw_spirit`、`b17.3`）。
- **绝不修改原 JSON 字段名，也不在 `ItemEntity` / `ItemInstanceV3` 存档结构中新增任何英文字段**（避免违反 `saveProtocol.ts` 的 `ITEM_ALLOWED_KEYS` 严格白名单！），统一由外挂字典 `locales/en/data_items.json` 按 `td('uniques', item.uniqueId, 'name', uDef.name)` 在展示时映射。

### 节点 1.5：攻克最大历史包袱 —— 双轨物品名实时派生器 `formatItemDisplayName(item)`

现行 `src/core-sim/items/itemFactory.ts` 在掉落、合成符语、腐化或橙装锻造时，直接将中文拼接写入 `item.displayName`（如 `超强的 执政官铠甲 [3孔]`、`谐角之冠 [★满变]`、`精神 [水晶剑]`）并持久化到存档中。若直接读 `item.displayName`，切到英文后老存档里的所有装备依然全是中文。

- **标准解法**：新建 `src/i18n/formatItemName.ts`，所有 UI 装备卡片、悬浮 Tooltip、掉落光柱与战斗拾取日志统一调 `formatItemDisplayName(item)` 按结构化元数据实时拼装：
  1. **符文之语**（`item.activeRunewordId` 存在）：`${td('runewords', rwId, 'name', rw.name)} [${baseName}]`（如 `Spirit [Crystal Sword]`）。
  2. **暗金 / 特绿 MI**（`item.uniqueId` 或 V3 `quality === 'unique'`）：`${ethPrefix}${td('uniques', uId, 'name', u.name)}${perfectTag}${corruptTag}`（如 `Ethereal Harlequin Crest [★Perfect]`）。
  3. **职业套装**（`item.setItemId` 或 V3 `quality === 'set'`）：`${td('sets', sId, 'name', s.name)}`。
  4. **手工橙装 / 稀有黄装 / 魔法蓝装 / 普通灰白底材**：按 `isEthereal`（`Ethereal `）、`superior`（`Superior `）、词缀前后缀 ID 或品质名 + `td('bases', item.baseId, 'name', base.name)` + 孔数标签 `[${sockets}os]` 动态组合。
  5. **安全兜底**：仅当极少数旧版纯测试手工对象缺失 `baseId / uniqueId` 时，回退 `item.displayName`。

### 节点 1.6：Stage 1 改造范围与验收标准

- **UI 覆盖面**：
  1. `HeaderHudBar.tsx` 顶栏新增 `🌐 中 / EN` 切换按钮（写入 `pd_locale` -> `flushToIdb(true)` -> `reload()`）。
  2. `HeaderHudBar.tsx`、`MobileTacticalDock.tsx`、主战场 `BattleStageView.tsx` 静态骨架与 `hudAndViewsController.ts` 主 HUD 状态条双语化。
  3. `17` 号永暮残火篝火选人厅（8 先驱名号、三玩法标签、四步建号向导、普通/专家域提示）双语化。
  4. 装备 Tooltip（品质、部位、底材防御/伤害、词缀属性行、套装激活词条、需求等级/力敏）全双语渲染。
  5. 将 `itemFactory.ts` 与 `chronicleKernel.ts` 中写死的 `'zh-CN'` `localeCompare` 替换为 `compareDisplayString`。
- **Stage 1 验收门禁**：
  - [ ] 切换英文后，既有中文老存档中的装备、暗金、符文之语、技能与顶栏无需重开档即 100% 显示地道英文名称；切回中文后毫秒级恢复原中文显示，存档 `checksum` 与 `DomainSnapshotV3` 字段零污染。
  - [ ] `npm run typecheck`、`npm run test:v3-s1`..`test:v3-s7`、`npm run test:headless` 全部 100% GREEN。

## 4. Stage 2：i18n 二期 —— 行囊、工坊、角色构建、分享码与英文紧凑排版

### 节点 2.1：改造前静态清障（消除中文显示名耦合逻辑）

在替换 Controller 字符串前，先执行一次全仓扫描，确保没有任何业务逻辑把中文显示名当作判断条件（V3 内核已 100% 基于 ID，重点清查旧 UI Controller）：

- 检查 `src/ui-shell/controllers/` 中是否存在 `displayName.includes(...)`、`textContent.includes(...)` 或按中文标签做装备筛选的分支；若有，先改为基于 `item.quality`、`item.baseId`、`BASES[item.baseId].slot`、`item.corrupted` 等结构化布尔/枚举字段判断。

### 节点 2.2：Pages 11–15 五大工作台双语化清单

| 页面编号与模块 | 核心目标文件 | 双语化关键细项 |
| :--- | :--- | :--- |
| **Page 11 行囊与护身符** | `InventorySanctuaryView.tsx`、`inventoryWorkspaceController.ts` | 容器分组头、5 种排序模式说明、10×4 护身符矩阵提示、破免板 `-40%` 自身抗性风险预览、11 重守卫战利品过滤器开关 |
| **Page 12 赫拉迪姆祭坛工坊** | `WorkshopAltarView.tsx`、`workshopWorkspaceController.ts` | 10 项核心锻造工艺名与消耗明细、10 个手工橙装固定配方、符文三合一升阶、腐化结果预览、基德赌博与红门终局挑战面板 |
| **Page 13 角色构建与方案槽** | `CharacterMasteryView.tsx`、`codexAndBuildController.ts`（前半） | 四维属性手风琴、主专精 65% / 副专精 35% 树、V3 边际收益 Top-3 排行、40 流派目标缺口诊断、6 方案槽与洗点费用提示 |
| **Page 14 远征地图与三层账本** | `BattleStageView.tsx`、`ceremonyAndStageUiController.ts` | D0–D15 节点地名与词缀、古路点五幕直传、巡航策略（分叉暂停/全自动）、V3 72h 只读离线结算报告、5 秒阵亡复盘账本 |
| **Page 15 永恒圣杯殿堂** | `HolyGrailSanctuaryView.tsx`、`hudAndViewsController.ts` | 397 圣杯分卷标签、点亮/未收集状态筛选、掉落出处指引、里程碑冠冕加成说明、堕落奈非天幻影切磋面板 |

### 节点 2.3：`PD3.1.` 分享码跨语种互通与防呆前缀兼容规范

- **机器载荷天然互通**：`PD3.1.<base64url>` 内部仅编码纯 ASCII `MasteryIdV3`、`defIds`、点数与 `Vec6` 目标向量，中英文客户端互相导入 100% 互通。
- **纯文本摘要防呆守卫兼容（极易踩坑点）**：`presetsAndTactics.ts` 第 1839 行通过 `raw.startsWith('[PerpetualDusk')` 拦截玩家误将“纯文本构筑摘要”粘贴进分享码输入框。因此英文版生成可读摘要时，开头必须保持 `[PerpetualDusk V3 Build Summary · Read-only, not an executable code]`（保留 `[PerpetualDusk` 前缀），确保防误粘贴提示在中英文下同样精准触发。

### 节点 2.4：英文长度膨胀（`+30%～+60%`）专项 CSS 适配与 Canvas 飘字调优

英文单词平均宽度比两字/四字中文词组长 `30%–60%`，必须在 `gothicTheme.css` 中基于 `<html data-lang="en">` 做定向紧凑适配：

1. **顶栏单排防折行（`HeaderHudBar.tsx`）**：
   - 顶栏六大主导航英文采用凝练单字标准词：`⚔ Battle`、`✦ Hero`、`❖ Bag`、`⚒ Forge`、`🏆 Grail`、`📖 Codex`（避免使用 `Inventory`、`Character`、`Workshop` 等长词撑爆 `1280px` 笔记本单行顶栏）。
   - CSS 增加 `html[data-lang="en"] .pd-tb-btn { letter-spacing: 0.01em; padding-left: 0.45rem; padding-right: 0.45rem; }`（取消中文标题宽字距 `0.085em` 对英文大写字母的额外拉伸）。
2. **移动端底部战术 Dock 与按钮组**：开启 `truncate` 与 `min-w-0`，按钮长文案提供 `shortLabel`（例如桌面端显示 `Salvage Filtered`，窄屏 `< 400px` 显示 `Salvage`）。
3. **Canvas 舞台飘字（`src/render-stage/canvas/stageBridge.ts`）**：`Crushing Blow!`、`Sundered!`、`Immune` 等 Canvas 2D 绘制文本在 `getLocale() === 'en'` 时将字号缩放系数乘 `0.88`，防止多怪同屏飘字重叠出框。

## 5. Stage 3：i18n 三期（圣典抽离与 CI 防漂移）、移动端省电挂机与 VPS 云存档演进

### 节点 3.1：`codexAndBuildController.ts`（1.46 万字）圣典百科数据化抽离

`src/ui-shell/controllers/codexAndBuildController.ts` 目前单文件达 `3,600+` 行，其中约一半篇幅是开荒时间轴、断点机制百科、套装手册、专精协同说明等大段静态攻略 HTML 模板。

- **一石二鸟重构法**：不直接在原文件里套几百个 `t(...)` 把文件搞得更臃肿，而是新建 `src/i18n/codex/chapters.zh.ts` 与 `src/i18n/codex/chapters.en.ts`，按 8 大圣典章节（`walkthrough`、`runewords`、`sets`、`breakpoints`、`horadric_cube`、`uber_endgame`、`loot_mechanics`、`proprietary_systems`）提取结构化章节数据，Controller 仅保留 ~300 行纯渲染骨架与搜索高亮逻辑——**既完成第三期双语，又顺带消除了全仓最大的巨型函数维护债**。

### 节点 3.2：战斗日志模板化与 `npm run check:i18n` 防漂移门禁

1. **战斗日志策略**：历史已打印进 DOM 的旧日志在切语言重载后自然清空重建，新产生的 `pushLog` / `showToast` 走参数化 `t('log.boss_slain', '击败首领【{name}】', { name })`，无需把内存日志改造成重型 AST 对象。
2. **防裸中文回流 CI 脚本（`scripts/check_i18n_coverage.mjs`）**：
   - 校验 `locales/en/*.json` 所有占位符 `{param}` 与中文基准 `100%` 对齐（防止漏写 `{val}` 导致线上打出字面量 `{val}`）。
   - 扫描 `src/ui-shell/**` 非注释代码：除 `t(key, '中文默认基准')` / `td(..., '中文默认基准')` 的第二个回退参数外，禁止新增未包裹的裸中文字符串，并将其接入 GitHub Actions CI。

### 节点 3.3：移动端「🌙 省电挂机模式」（Power-Saver Idle Mode）

针对手机/平板连续挂机 1–8 小时的发热与耗电问题，无需冒险把整套 UI 状态强拆进 Web Worker，只需在渲染节拍层做**「逻辑全速、渲染休眠」**解耦：

- 在顶栏右侧或设置抽屉增加 `🌙 省电` 切换开关（快捷键 `P`）：
  1. **逻辑零误差**：25fps（或 2x/5x）核心 `stepSingleTick()` 与掉落入包、自动换装、V3 心跳水位照常精确执行，刷宝收益与正常模式 **100% 一致**。
  2. **GPU 零负载**：暂停 `StageBridge` 的 WebGL 着色器与 Canvas2D 粒子/弹道/光柱逐帧重绘，舞台区覆盖一层极简黑曜石低亮遮罩（仅显示当前区域名、每分钟波速、累计收益与「点击任意处唤醒画面」）。
  3. **DOM 降频 12.5 倍**：将 `renderHud()` 与 `renderBattleDynamic()` 从每帧触发降频为每 `500ms`（`2 Hz`）更新一次生命/经验/出货数字，移动端 CPU/GPU 综合功耗可下降 `70%` 以上。

### 节点 3.4：基于现有 VPS `/api/*` 的可选轻量云存档演进设计（远期按需启用）

由于你在 Stage 0 已经在自有域名 `https://dusk.yourdomain.com` 下预留了同源 `/api/*` 反代位，且 V3 存档协议（`DomainSnapshotV3`）天生具备 **确定性 JSON 序列化 + Zero-DOM SHA-256 `checksum` + 单调 `rev` 与 `claim.highWaterMarkRev` 防回滚水位**，未来只需极小成本即可上线云存档，**完全不需要在服务端运行任何游戏战斗模拟**：

- **极简后端架构**（你熟悉的 Java Spring Boot / Go / Node 均可，在同台 1C1G VPS 或 Docker 容器内仅占 `60–120 MB` 内存，配 SQLite WAL 或 MariaDB 单表）：
  1. `POST /api/v3/cloud-save/{domain}`：校验请求体 `DomainSnapshotV3` 的 SHA-256 `checksum` 合法且 `rev` 大于云端当前 `rev`（若小于则返回 `409 STALE` 提示玩家选择“用云端较新档覆盖本地”或“强制上传”），按 `(user_id, domain)` 存储压缩后的 JSON Blob（单档 Gzip 后仅 `3–15 KB`，1 万名玩家全量双域存档不到 `300 MB` 磁盘）。
  2. `GET /api/v3/cloud-save/{domain}`：拉取云端快照，直接复用现有的 `previewImportDomainSnapshotV3` + `buildConfirmedImportReplacementV3` 走本地预览确认与备份替换流程，与本地存档协议无缝闭环。

## 6. 全流程里程碑回归门禁矩阵

每完成上述任一阶段（Stage 0 / 1 / 2 / 3）的代码提交前，统一执行以下一键门禁命令组作为准出标准：

```bash
npm run typecheck
npm run build
npm run build:singlefile
npm run build:esbuild
npm run build:esbuild:singlefile
npm run test:v3-s1
npm run test:v3-s2
npm run test:v3-s3
npm run test:v3-s4
npm run test:v3-s5
npm run test:v3-s6
npm run test:v3-s7
npm run test:headless
npm run audit:v3-release
```

所有命令退出码均为 `0`，且 `audit:v3-release` 输出 `FINAL VERDICT: releaseReady=true | blockersCount=0`，方可触发 GitHub Actions 推送至 VPS `current` 生产目录。
