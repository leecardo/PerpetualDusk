# 当前主机手动部署与回滚

## 已上线状态（2026-12-15）

- 地址：<https://dust.sisheshidu.de5.net/>。
- 架构：Cloudflare 小黄云 → 现有 Caddy → 静态文件；无新增后端、数据库、端口、Tunnel 或 GitHub Actions。
- Caddy 配置：`/etc/caddy/Caddyfile`；根目录 `/var/www/perpetual-dusk/current`。
- 当前软链接：`current` → `releases/game-20261215T085900Z`。
- 回滚目录：`releases/ready-20261215T074752Z`（原就绪页，已保留）。
- 发布来源：`main` 的 `2a1f185` 加本轮尚未提交的生产构建改动，不是该提交的纯净构建。未自动提交或推送。
- 目录 root:root / 0755、文件 root:root / 0644，Caddy 只读；只发布 `dist/`，不公开源码、测试、node_modules 或主机文件。

## 构建变更

Tailwind 3.4.17 经 PostCSS 本地编译，Vite 两种构建及备用 `scripts/build_targets.mjs` 均不再加载 Tailwind CDN / Google Fonts。字体使用现有系统回退；未内置原在线字体文件。

S7 发布审计从浏览器的 V3 barrel 导出中移除，审计 CLI 与 S7 测试直接引用审计模块；未修改玩法或存档格式。

Caddy 来源拒绝和缓存头使用同一个有序 `route`：先拒绝非 Cloudflare 来源，再设置默认 `no-cache, must-revalidate`，最后覆盖哈希 JS/CSS 为一年 immutable、sprites 为一天缓存。不要把 `respond` 放到 `route` 外：默认排序可能让 `file_server` 先执行，绕过来源限制。修改后必须检查直连仍403。

## 发布前门禁

在 `/home/ubuntu/projects/PerpetualDusk` 执行，且先确认另一端已停止编辑：

```bash
npm ci
npm run typecheck
npm run build
npm run build:singlefile
npm run test:headless
npm run audit:v3-release
npm audit --omit=dev
git diff --check
```

两种构建必须先完成，再运行 S7 门禁。发布的是普通 Vite `dist/`；`dist-singlefile/index.html` 是单文件分发产物，不混入站点根目录。备用 `scripts/build_targets.mjs --target=singlefile` 会覆盖已跟踪的 `prototype/d2_roguelike_idle.html`，日常发布不使用它。

在真实浏览器或隔离测试上下文验证：建角、主导航、存档导出/有效导入/无效拒绝、刷新恢复、移动视口、资源加载与未捕获 JS 错误。测试不得清空真实用户的浏览器存档。

## 手动发布模板

以下步骤需逐段执行并检查结果；发布前完成门禁，不复用旧 release 名，不直接覆盖 `current/` 的内容。生产发布仍是人工操作，不是 CI。

```bash
set -euo pipefail
cd /home/ubuntu/projects/PerpetualDusk
BASE=/var/www/perpetual-dusk
RELEASE="game-$(date -u +%Y%m%dT%H%M%SZ)"
OLD=$(readlink "$BASE/current")
printf 'previous=%s\nrelease=%s\n' "$OLD" "$RELEASE"
test -f dist/index.html
test ! -e "$BASE/releases/$RELEASE"
test -z "$(find dist -type l -print -quit)"
sudo install -d -o root -g root -m 755 "$BASE/releases/$RELEASE"
sudo cp -R dist/. "$BASE/releases/$RELEASE/"
sudo chown -R root:root "$BASE/releases/$RELEASE"
sudo find "$BASE/releases/$RELEASE" -type d -exec chmod 755 {} +
sudo find "$BASE/releases/$RELEASE" -type f -exec chmod 644 {} +
diff -qr dist "$BASE/releases/$RELEASE"
sudo -u caddy test -r "$BASE/releases/$RELEASE/index.html"
# 记录 OLD，下面的同文件系统 rename 原子替换链接；无需重启 Caddy。
sudo ln -s "releases/$RELEASE" "$BASE/.current-$RELEASE"
sudo mv -Tf "$BASE/.current-$RELEASE" "$BASE/current"
```

切换后核对首页、CSS/JS/sprites、404、HTTP→HTTPS、安全头及缓存头，并重复浏览器冒烟。不符合预期立即按下面回滚。不要在验证前删除旧 release。将来更新时，保留旧 release 不等于旧哈希资源会通过新根目录继续服务；已打开的旧页面可能需要刷新，新增懒加载模块时应先处理跨版本资源兼容。

## 回滚

当前可回到就绪页；未来使用发布前记录的 `OLD`，而不是盲目选择目录名最大的版本：

```bash
BASE=/var/www/perpetual-dusk
TARGET=releases/ready-20261215T074752Z
ROLLBACK_LINK="$BASE/.rollback-$(date -u +%Y%m%dT%H%M%SZ)"
test -f "$BASE/$TARGET/index.html"
sudo ln -s "$TARGET" "$ROLLBACK_LINK"
sudo mv -Tf "$ROLLBACK_LINK" "$BASE/current"
curl --fail --silent --show-error https://dust.sisheshidu.de5.net/
```

回滚只改变静态页面，不删除浏览器 IndexedDB，不迁移/逆向迁移用户存档；后续存档格式变更需另行验证版本兼容性。

## 本次验证与证据

证据目录（仅本机）：`/home/ubuntu/.local/state/perpetual-dusk-manual/20261215T081015Z/`。

- `headless.log`：完整 headless 与 V3 S1–S7 通过。
- `release-audit.log` / `release-audit.json`：`releaseReady=true | blockersCount=0`。
- `browser-smoke.mjs`：复用本机已有 Playwright/Chromium，未新增项目测试依赖；本地桌面/390px移动视口/单文件建角通过；公网桌面/移动通过，桌面另验导航、导出/有效导入/无效拒绝及刷新保留角色。
- `deployed-sha256.txt`：全部327个发布文件校验清单；首页 SHA-256：`6839789e6f9305c1c125c13fc6c278f3eb04b540cdc7cdb91af38b81f519ed71`。
- 实际演练“游戏 → 就绪页 → 游戏”，三次公网响应分别与对应磁盘 HTML 比较通过；最终链接已恢复游戏。
- 公网 HTTPS200，HTTP308，缺失文件404；哈希 CSS `public, max-age=31536000, immutable`，首页 `no-cache, must-revalidate`；IPv4源站直连与IPv6伪造CF来源头403，健康探针200，Caddy/cloudflared active。
- 缓存头修正过程中冒烟发现 `route` 优先于外部 `respond` 导致直连短暂200；已将拒绝规则移入 `route` 首位，复验403。其他站点配置字节未改。
- `Caddyfile.before-cache-fix`：修正前 Caddy 配置备份。它仅供配置回滚，游戏回滚使用软链接，不需要回退配置。

## 边界与后续注意

- Cloudflare 边缘会注入 `static.cloudflareinsights.com` 统计脚本；公网测试阻断该域名后游戏仍正常。未改变控制台统计设置，不能宣称公网零第三方请求。
- Caddy 仅允许官方 Cloudflare 来源网段，不认证具体 CF 账户；网段为2026-12-15静态快照，每月及DNS/代理变更前核对。关闭小黄云会被拒绝。`Full (strict)` 控制台状态仍需人工确认。
- 浏览器存档依赖同一 origin；换域名、浏览器或清理站点数据不会自动迁移，玩家应定期导出。未实现云存档、Service Worker 或断网重新打开网页。
- 未验真实手机/Safari/Firefox、证书实际续期及长时间真人游玩；S7 的模拟 soak 不等同于真实浏览器长时测试。
- `npm audit --omit=dev` 为0；直接开发依赖 esbuild 0.24.2 有1项中危开发服务器告警，未强制跨版本升级；生产仅服务静态文件，不运行开发服务器。
- LSP/静态规则仍提示审计脚本原有 `new Function` 和备用构建模板潜在插值风险；本轮未扩大为构建系统重构，模板路径来自固定本地目录。构建仍有大于500kB分块告警。
