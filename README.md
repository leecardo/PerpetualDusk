# 永暮（PerpetualDusk）

《永暮》是一款能在浏览器里离线游玩的暗黑风挂机 ARPG。角色自动战斗，你来搭配专精、设置战术、锻造装备，挑战五幕战役和三档难度。通关后，还能在不同路点反复刷取目标装备。

## 玩法特色

- **双专精构筑**：从 8 个职业、21 个专精中选择主修，搭配其他职业的副修，或精研本职。
- **装备联动**：用暗金、套装和符文之语改变战斗方式。招架后反击、闪避时射出影镖，还能在战斗面板查看这些效果的实际贡献。
- **三种画风**：随时切换 HD-2D、8 位像素和哥特文字模式。

> **存档提示**：进度保存在当前浏览器本地。清除网站数据、更换设备或切换游戏网址前，请先导出存档码。旧版存档不保证兼容。

## 本地运行

安装 [Node.js](https://nodejs.org/) 22 或更高版本，在项目根目录运行：

```bash
npm ci
npm run dev
```

打开终端显示的本地地址即可游玩。想离线游玩，运行 `npm run build:singlefile`，然后用浏览器打开 `dist-singlefile/index.html`。

## 开发与发布

项目使用 TypeScript、Preact 和 Vite。

| 命令 | 用途 |
| --- | --- |
| `npm run verify:fast` | 日常开发快速检查 |
| `npm run build` | 构建静态站点，输出到 `dist/` |
| `npm run preview` | 本地预览已构建的站点 |
| `npm run verify:release` | 发布前完整验证 |

[更新日志](CHANGELOG.md) · [部署与发布指南](docs/DEPLOYMENT_AND_RELEASE.md)
