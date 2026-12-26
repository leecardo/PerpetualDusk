# 《永暮》V4.7 · 首批双画风图形素材入库清单与角色动作锚点（M01 / D05）

> **状态：首批 12 张透明静态无损 WebP 已生成、通过叠放与灰度剪影质检并正式入库。**  
> 质检与锚点总览图见同目录 `M01_SPRITES_AND_ANCHORS_QA.png`；图集元数据 `src/render-stage/assets/spriteAtlasMeta.json`、`public/assets/atlas-manifest.json` 与 `scripts/v42/test_v42_p0_atlas_integrity.mjs` 已同步升级至 **680 张精灵**。

## 1. 首批 12 张双画风素材入库明细（FX01～FX04、UI01～UI02）

全部采用 sRGB 带 Alpha 通道无损 `.webp` 编码，四边留有 ≥5% 安全边距，同键在 HD2D 与 FC8 保持严格一致的朝向与中心锚点；FC8 状态图标采用手工级整像素硬边（二值 Alpha `[0, 255]`、8 色高反差调色板与 1px 深色外轮廓），拒绝模糊抗锯齿缩放。

| 工单号 | 资源键（Key） | 图集库（Bank） | 像素尺寸 | 字节数 | 锚点与留白规范 | SHA-256 摘要 |
| --- | --- | --- | --- | ---: | --- | --- |
| FX01 | `vfx_plague_seed` | `hd2d_vfx` | `104×104` | 4,370 B | 画布中心 `(52,52)`，尖头朝右，无爆点 | `7fa4d7eba64863dd398dfe29af4d98404e5a7a85a4cc31af9a68c340eb5425da` |
| FX01 | `vfx_plague_seed` | `fc8_vfx` | `72×72` | 342 B | 画布中心 `(36,36)`，尖头朝右，整像素边缘 | `4d046f4048be57a2b0bce04225e0faa0b7443ebd5e18f02d122f12b203cdd2b8` |
| FX02 | `vfx_plague_mist` | `hd2d_vfx` | `104×104` | 6,450 B | 贴地半环中心透明，左右不对称，底留 8px | `2d80e1e89b194b7522ed3278469f799eef72fed3e33a78a9260e7c4bbb0ed3fd` |
| FX02 | `vfx_plague_mist` | `fc8_vfx` | `72×72` | 408 B | 2×2 Bayer 有序像素网点半透雾带，底留空 | `78408d8e34b62c4217a11ef34d2e949509bfa5585bf98e1c1d93e70d963c45f6` |
| FX03 | `vfx_plague_catalysis` | `hd2d_vfx` | `104×104` | 15,036 B | 中心 `(52,52)` 空心破环＋三向内收束尖刺，无尸骨/底雾 | `21f043ddee57a4e5d9d72ddda2acab43f0df88b2853a808869772f322e2710a0` |
| FX03 | `vfx_plague_catalysis` | `fc8_vfx` | `72×72` | 810 B | 中心 `(36,36)` 高亮黄绿破环＋三内刺 | `63975b39cc6fe6d098008c498f264d504f89a7eb7a32d659ef03f995b1b6ae91` |
| FX04 | `vfx_bleed_rend` | `hd2d_vfx` | `104×104` | 8,218 B | 交点居中 `(52,52)`，主斜线左下→右上双斜裂口 | `65ebf060ea113c197691d06ebb9b870f12ffe86d0bb4a994c20066cc30380c64` |
| FX04 | `vfx_bleed_rend` | `fc8_vfx` | `72×72` | 686 B | 交点居中 `(36,36)`，深红双斜裂口＋浅色锐边 | `82ac6132ab9bd8e23301863ae70a8bb9284fac2f382ef2b3f57f3e5415bfce2c` |
| UI01 | `status_plague_stack` | `hd2d_icons` | `72×72` | 3,228 B | 实心毒滴含三枚孢点，偏左上，右下留层数数字位 | `7966e3adb810f8096c8d2acd7928f61e5779eca9953eb57f30b0645684a1d360` |
| UI01 | `status_plague_stack` | `fc8_icons` | `56×56` | 494 B | 整像素毒滴＋三孢点＋1px 深色轮廓，右下留空 | `1e263aad877823b471fc311049968445a217b7db5cdd91dbd62e55edcf007f6c` |
| UI02 | `status_bleed_stack` | `hd2d_icons` | `72×72` | 2,962 B | 三道平行斜爪痕＋左上血滴，右下 16×16 留空 | `e4f4608e07d2f0c50e9fd00c7531c64fefd39bd0da228ec236496b56daecf4f8` |
| UI02 | `status_bleed_stack` | `fc8_icons` | `56×56` | 460 B | 整像素三爪痕＋血滴，16/24px 灰度与 UI01 完全可辨 | `f54c8d86b6f5f836018078d94da01ec2315efbda6adfcd5586048d1ce8fcb0ea` |

## 2. 图集与双构建产物增量记录（规格书 §6.3）

- **精灵总数**：`668 → 680`（`+12` 张，8 个图集库结构不变）。
- **图集二进制总字节**：`3,456,512 B → 3,499,976 B`（净增 **`+43,464 B` / `+42.45 KiB`**）。
- **图集全量一致性 SHA-256**：`d7540613be8319817d9f80c8495b5347332a9fa5bee5714762598aa96f0817e5`。
- **双目标构建实测体积**：
  - Web 标准包（`dist/`）：`render-stage` chunk `264.02 kB → 265.39 kB`（元数据净增 `+1.37 kB`），12 张 `.webp` 按需异步解码，JS 零 Base64 膨胀。
  - 离线单文件（`dist-singlefile/index.html`）：`10,521.77 kB → 10,581.62 kB`（含 Base64 内联净增 `+59.85 kB`）。
  - 真实 Chromium 解码验证：`verify_v47_m01_browser_baseline.mjs` 已在 `dist/` 与 `dist-singlefile/index.html` 双目标下逐张校验 `naturalWidth / naturalHeight` 全部通过。

## 3. 2B 与 4B 双画风立绘动作关键锚点标定（规格书 §6.2 M01）

| 角色立绘键 | 画风与画布尺寸 | 朝向 | 施法/握持手部坐标 | 武器尖端坐标 | 胸口受击/催化中心 | 足底落地中点 |
| --- | --- | --- | --- | --- | --- | --- |
| `necromancer_plague_2b` | HD2D `129×132` | 正偏右（Front-Right） | 提炉手 `(96, 52)` | 淬毒匕尖 `(13, 88)` | `(64, 54)` | `(64, 118)` |
| `necromancer_plague_2b` | FC8 `78×80` | 正偏右（Front-Right） | 提炉手 `(62, 31)` | 淬毒匕尖 `(5, 55)` | `(39, 32)` | `(39, 75)` |
| `zealot_berserker_2h` | HD2D `127×132` | 朝右（`+X`） | 双手握柄 `(68, 70)` | 巨剑剑尖 `(107, 29)` | `(58, 56)` | `(60, 114)` |
| `zealot_berserker_2h` | FC8 `72×80` | 朝右（`+X`） | 双手握柄 `(40, 44)` | 巨剑剑尖 `(68, 10)` | `(33, 33)` | `(33, 73)` |
