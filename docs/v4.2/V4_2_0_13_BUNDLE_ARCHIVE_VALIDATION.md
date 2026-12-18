# v4.2.0.13 双库整档验收记录

基线：`6afd4c21ac6c874bbae640214cf3e764a1e9dfb7`，分支 `v4.2.0.13`，Node `v26.14.0`。本片覆盖 F02 整包、M11 整档发布及 M18 往返相关向量，不代表 `.11/.12` 状态机或 V4.2 全量验收完成。包版本仍为 `4.2.0-10`，未修改锁文件、存档 schema 或发布元数据。

## 交付与边界

- 选人厅及游戏内存档管理统一使用 `PD-CHRONICLE-V41-BUNDLE-`。一个码包含宿主全部普通／专家角色、次槽、地图、材料、检查点与待领字段、离线水位，以及全部对应 V4.1 信封中的装备、钱包、仓库、圣杯、随机流和离线计划。
- 导出先暂停新工作，排空在线结算与角色待写队列，保存宿主，再在宿主保存队列内复核两库快照。租约或版本变化即拒绝，不返回混合码。
- 导入验证整体 canonical SHA-256、各角色信封校验、结构、账号、模式、坐标唯一性、角色身份、专家死亡一致性及引用完整性；旧宿主码、V2 码不作为双库整档接受。单角恢复入口及其保护保留。
- **只接受本地空档或完全相同的整档**。不同本地记录不能证明支付、领取、离线水位及死亡的单调性，明确拒绝覆盖；不自动换槽、不推断资产合并。不应为绕过冲突而清除仍需保留的本地记录。
- 复用 `.2` 的跨库意图与回执：先写 pending 回执及完整宿主暂存 bank，回读校验后，在一个 V4.1 事务中发布所有角色记录及 committed 回执。发布前重启读完整旧档，发布后读完整新档。提交 ACK 丢失先核对回执；结果不确定或恢复失败保持暂停，要求重新加载。
- 无角色但含领域数据的整档也走同一发布协议，不静默丢弃。自动保存保留 `pandemonium` 中不属于旧材料字段的扩展数据，避免检查点或待领契约样例被覆盖。
- Memory／IndexedDB 支持本协议；缺少快照／原子事务能力的平台明确拒绝，不降级为顺序覆盖两库。SHA-256 用于完整性检查，不是签名或防作弊机制。

## 关键实现

- `src/storage-adapter/v41/bundleArchiveCodecV42.ts`：整包格式、校验、确定性角色排序及共享槽位映射。
- `src/storage-adapter/v41/archiveSnapshotV42.ts`：全角色快照及发布前完整替换预检。
- `src/storage-adapter/v41/bundleArchiveV42.ts`：一致读取、确认后复核、导入发布与运行时更新。
- `src/storage-adapter/v41/crossStoreV42.ts`：将全角色替换纳入已有回执发布点；普通单角／材料／清波调用保持兼容。
- `src/ui-shell/controllers/v41SanctuaryController.ts`：租约、操作登记、暂停、排空、保存队列与恢复接线；两个现有存档界面共用 `bundleArchiveUiV42.ts`。
- `src/core-sim/v4/hostSession/shellChronicleStateSyncV4.ts`：捕获旧材料字段时保留领域扩展字段；未实现或修改遭遇、领取、离线业务状态机。

## 已执行验证

以下命令均在仓库根目录通过：

```sh
node scripts/v42/test_v42_13_bundle_archive.mjs
npm run typecheck
npm run check:v4-hygiene
node scripts/v42/test_v42_p0_storage.mjs
node scripts/v42/test_v42_p0_baseline.mjs
node scripts/v42/test_v42_08_material_economy_and_payment.mjs
npm run test:v41-m0
npm run test:v41-m4
npm run test:v41-tab-lease
npm run test:v41-offline-claim
npm run test:v41-live-loot
npm run test:v41-ui-integrity
npm run build
npm run build:singlefile
node scripts/v42/test_v42_13_bundle_browser.mjs
npm run test:v41-browser-lease
node scripts/v42/test_v42_09_waypoint_codex_ui.mjs
node scripts/v42/test_v42_p0_atlas_integrity.mjs
git diff --check
```

- 整档测试使用真实协议、Memory 和模拟 IndexedDB：普通／专家／次槽及非空随身、穿戴、仓库装备往返；地图、钱包、四流、检查点、待领和离线水位保持。覆盖无角色领域数据及缺新增可选字段的旧档，不凭空补遭遇或离线资格。
- 故障注入覆盖 prepare 前后、宿主写失败／写坏／写后中断、失租、publish 失败／事务 abort、ACK 丢失及发布后失租；重复冷读三次核对全旧或全新，检查同事务重试幂等与不同载荷冲突。
- 拒绝坏哈希／结构、重复坐标、缺失引用、身份与专家死亡不一致；覆盖取消、确认后宿主或 V4.1 变化、发布前并发提交；已领取权益／推进水位／专家死亡后导入旧快照不改变原档。
- 真实 Chromium `148.0.7778.0`：1280×800 与 390×844，隔离源／目标浏览器配置，通过选人厅导出与导入按钮恢复普通、专家和次槽，随后三次读取（含两次刷新）及主动自动保存，核对活动角色、材料、离线秒数、遭遇和待领扩展字段，页面异常为零。
- 旧门禁：租约 TL-01～TL-14、离线领取 5/5、M4 金向量 22/22／卡牌 300/300、UI 双尺寸均通过。材料路径验证支付、清波、冷恢复及随机流隔离；浏览器租约验证接管、BFCache、崩溃恢复和 singlefile。
- 卫生及模拟 CRLF：269 个文件，0 违例。图集 public／dist 均为 668 WebP、3,456,512 B。Web 与 singlefile 构建通过，Web 保留既有大于 500 kB chunk 警告。M4 自动改写的历史 `docs/v4.1/V41_M4_RELEASE_AUDIT.json` 已恢复，不将本片结果写成旧发布报告。
- 主动 LSP 检查未执行到语言服务器：worktree 被报告在 session project 之外，6 个文件均 inconclusive，不视为零错误；全量 `tsc --noEmit` 已通过。

## 尚未覆盖

未执行真实物理断电／磁盘满、Tauri／小游戏原子实现、真机长期挂机或全部 V4.2 发布门禁。检查点、待领与未来离线字段在本片使用契约样例验证保留；真实 `.11/.12` 业务恢复和跨场景整档往返由 `.15` 集成验收。未自动合并不同本地进度，未部署、升版或生成发布审计。
