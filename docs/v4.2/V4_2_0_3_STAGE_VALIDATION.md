# v4.2.0.3｜舞台渲染与图集接入验收记录

## 范围与基线

- 分支：`v4.2.0.3`；起点及依赖：`7c601a8cff6761a693dfc5b64e5f01a133726fdd`（`.1` 冻结基线）。
- 实现：`src/render-stage/stageBridge.ts`；测试：`scripts/v42/test_v42_p1_stage.mjs`，复用 `.1` 的 `fixturesV42.ts` 展示样例与既有 CDP 浏览器工具。
- 不改图集索引、图片、刷怪器、经济逻辑、版本号、锁文件和存档 schema；不依赖其他 worktree 的未提交代码。
- 本片只完成渲染消费端。路点与遭遇实际产生 `spriteKey`、`stageKey`、冠名标记，以及高密度逻辑坐标，由后续玩法片接入；不能把注入样例当成在线闭环验收。

## 实现结果

- 24 组新增单位、8 张语义背景在 HD-2D / FC 8-Bit 命中；显式立绘优先，特殊首领别名与数字/字符串五魔神兼容，未知键回退五职责。
- 场景优先级：强制幕 → 遭遇有效键 → 节点有效键 → 原幕；背景失败/未就绪用当前画质原幕图，继续失败保留程序化场景。装饰、环境光和纸娃娃远景窗接入语义键。
- 6～10 怪使用三战道交错纵深；渲染快照、弹道起点及特效坐标共用位置。窄屏密集单位及三魔神限制立绘高度，血条最后叠绘；冠名紫金标记不替换首领立绘。
- 已提交动作的真实目标 ID 决定目标标记、主角靠近站位及主要特效目标；实际受击对象用于飘字定位。
- 资产绘制路径不发起加载，不逐帧重试；迟到的图片写入缓存后自然替换职责图/占位，显式重新预载也可恢复。

### 背景校准

浏览器画布按原图 960×272 分区投射，检查双画质原图与绘制结果。墙地分界如下：

| 键 | 地平线 | 装饰幕 |
| --- | ---: | ---: |
| `stage_a1_catacombs` | 0.725 | 1 |
| `stage_a2_arcane_tomb` | 0.720 | 2 |
| `stage_a3_durance_temple` | 0.730 | 3 |
| `stage_a4_hellforge_sanctum` | 0.755 | 4 |
| `stage_a5_glacial_worldstone` | 0.765 | 5 |
| `stage_end_secret_cow` | 0.690 | 1 |
| `stage_end_uber_tristram` | 0.750 | 4 |
| `stage_end_reaper_altar` | 0.740 | 5 |

古墓图底部 84% 以下是平台垂直立面，不能作为可站立地面；该图额外裁至 0.84。双画质共用上述标定。24 组单位双画质透明边缘与面向检查通过，未改源图。

## 验证命令与结果

环境：Linux ARM64，Node `v26.14.0`，Chrome for Testing `159.0.8154.6`；使用临时浏览器档案，不使用真实存档。

```bash
npm run typecheck
node scripts/v42/test_v42_p0_baseline.mjs
npm run test:v41-m4
npm run test:v41-ui-integrity
npm run build
npm run build:singlefile
node scripts/v42/test_v42_p0_atlas_integrity.mjs
CHROMIUM_BIN="$HOME/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux-arm64/chrome-headless-shell" node scripts/v42/test_v42_p1_stage.mjs
git diff --check
```

- 以上命令全部通过。M4：247 文件 hygiene 无违规、22/22 黄金向量、300/300 卡片；UI 完整性 `ALL_GREEN`、DOM/Canvas 文本泄漏 0。旧版门禁重写的测速报告不纳入本片。
- M01：`public/` 与 Web 产物均为 564 WebP、2,977,980 B；不新增预览 PNG。
- M02/F04：Web HTTP / SingleFile `file://` × 桌面 / 390px / 故障注入，共 6 组通过；双画质 5 魔神两类 ID、24 单位与 8 场景、优先级、未知键、职责回退均有断言。
- 3 魔神、5/6/8/9/10 怪（8 怪为奶牛）实际绘制；双精英/宽体样例、位置唯一性与目标投射检查通过。最远目标用原显示位置及紧凑逻辑坐标，通过宿主动作选择入口执行近战/远程 P 技能，断言实际目标 ID、命中和生命减少；不是仅靠设置受击标记判定命中。
- 故障注入与正常检查分离：Web / SingleFile 各使用损坏 WebP 触发 HD 单位和背景加载失败，检查职责图/原幕回退、二次缺失占位、连续预载不逐帧重试，以及显式重新预载后的恢复。测试不把故障当正常缺图放行。
- 最终 Vite Web 文件合计 **7,699,757 B**；SingleFile HTML **8,955,114 B**（构建输出 gzip 5,161.48 kB）。Web 有既有大 chunk 警告，构建成功；此片不改拆包策略。
- LSP：测试文件无错误；`stageBridge.ts` 超过工具 5,000 行上限，未获得 LSP 诊断，已由完整 `tsc --noEmit` 和构建检查补足。

## 未覆盖与集成注意

- 390px 是 Chromium 视口/画布模拟，不是真实手机、触控或移动 GPU 验证；未宣称性能、操作手感和所有技能特效真机通过。
- 当前没有战场逐只点选 UI；目标验证走实际宿主动作目标与舞台坐标，不新增手动选怪玩法。
- 高密度 `v4Enemies` 紧凑逻辑坐标只在测试样例中注入，刷怪器未改；后续在线集成必须复核所有近战/范围技能与真实生态波次。
- 本次不是全版本发布验收；不修改路线图总体“尚未实施验收”的状态，不提交、推送或部署。
