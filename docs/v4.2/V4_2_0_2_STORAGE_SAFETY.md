# v4.2.0.2 存档安全与跨库恢复

基线：`7c601a8cff6761a693dfc5b64e5f01a133726fdd`（`.1`），分支 `v4.2.0.2`，Node v26.14.0。未修改包版本、锁文件、V4/V4.1 schema 标识或玩法规则。本记录只覆盖 `.2` 单角恢复，不代表 M11/M18 全场景或整个 V4.2 验收完成。

## 行为与边界

- 关闭 `PD-CHRONICLE-V2-`、`D2CHRONICLE-V2-`。宿主 V4 码要求 CRC32；备份提示明确区分选人厅的进度/地图码与 V4.1 面板的装备、通货、仓库、圣杯码。
- 单角码先校验 schema、结构、CRC32、SHA-256，再按信封坐标定位；不再套用当前活跃槽。只接受本地 `local_pioneer`、合法 normal/expert 与模式匹配的槽位。
- 两库均空才新建目标；普通、专家、数字次槽及原生次槽均可恢复。同角恢复必须核对宿主身份标记、创建逻辑时间、名字和主专精，并显示坐标及双方版本供确认；旧版本另警告回档风险。
- 单侧有档、异角、身份未知、死亡记录、确认后目标/版本变化或失租均拒绝。P0 不自动换槽、不覆盖异角。
- 不推断资产合并：同角钱包、物品容器、离线计划必须一致，领取水位必须相等，物品序号、初始补给和圣杯发现不得回退。已有域共享仓库不一致也拒绝。跨设备空槽可恢复完整 V4.1 信封，但不凭单角码重建原宿主地图进度。
- 新创建的角色在首次 V4.1 提交后写入宿主 `_v41SlotId` / `_v41CreatedLogicalMs`。旧宿主缺少身份标记仍可正常读取和游玩，但不能仅凭同名覆盖恢复；不追认未知身份。
- Memory/IndexedDB 实现原子 V4.1 + 回执写入。Tauri/小游戏未实现相应原子能力，单角跨库导入会明确拒绝；不降级为先写一库再写另一库。

## 协议与复用入口

`src/storage-adapter/v41/crossStoreV42.ts`：

1. `commitCrossStoreV42` 将事务 ID 与宿主完整快照、V4.1 结果、旧哈希和回执字段绑定为 canonical SHA-256。
2. 在 V4.1 库保留 pending 回执；同 ID 不同载荷拒绝。同 ID 已提交返回原回执，不重复推进。
3. 宿主旧有效 bank 保留，将确定性结果及 `pendingV42` 意图写入非活跃 bank；回读并校验绑定哈希，再复核旧宿主版本、V4.1 CAS 版本与租约。
4. 同一个 V4.1 read/write 事务中提交新信封和 committed 回执，作为可见性发布点。浏览器 IDB 回调异常会 abort，不把异常当成功。
5. `resolveHostV42` 在启动/恢复时只显示 committed 意图；pending 忽略，继续使用旧 bank。回执损坏、不匹配或不可读取则停止恢复，不能静默回退成“旧宿主 + 新 V4.1”。提交 ACK 丢失时先查回执；无法确认时要求重新恢复。

`src/ui-shell/controllers/singleArchiveV42.ts` 承担目标、身份、死亡、资产与用户确认预检；调用方必须先验证信封，并持有单活租约及宿主保存队列。协议只提交传入的确定性结果，不抽装备、不推进 RNG。`.8`/`.10` 的支付和清波仍须提供各自预检、结果及事务标识，不能把 CAS 当身份验证。

`runExclusiveHostSaveV42` 与已有宿主保存共用队列。普通保存复核磁盘快照，避免提交结果不确定时旧运行时自动保存覆盖已发布结果。空库初始化和主动清空会重置磁盘校验基线；导出不再改写“最后落盘 CRC”。内存保存复制快照，避免后续对象修改污染已保存内容。

为接入真实启动与恢复，本片最小修改了共享入口 `src/main.ts`（注入回执读取器）、`shellRuntimeFacadeV4.ts`（导出不改落盘基线）和 `shellChronicleStateSyncV4.ts`（清空后重置基线）；没有接线波次、掉落或材料玩法。

## 验证

执行目录为仓库根目录；以下均已通过：

```sh
node scripts/v42/test_v42_p0_storage.mjs
node scripts/v42/test_v42_p0_baseline.mjs
node scripts/check_v4_code_hygiene.mjs
npx tsc --noEmit
npm run test:v41-m0
npm run test:v41-m4
npm run test:v41-tab-lease
npm run test:v41-offline-claim
npm run build
npm run build:singlefile
node scripts/v42/test_v42_p0_atlas_integrity.mjs
git diff --check
```

- F02 单角 / M18 本片范围：普通、专家、次槽和缺 V4.2 新玩法字段的 V4.1 信封；完整有效 V4 载荷替换 V2 前缀也拒绝；坏 CRC/SHA/结构、异账号/坐标、身份不明、单侧占用、确认取消/后变更、死亡和资产回退均拒绝。
- M11 本片范围：prepare、宿主写失败/写坏、写后失租、publish、提交成功但 ACK 丢失，均重复冷启动核对两库。pending 恢复旧结果，committed 恢复新结果；相同事务重试幂等，不同载荷拒绝。覆盖并发宿主/V4.1 版本变化、回执读失败，以及不确定提交后的旧运行时自动保存拒绝。
- M4：22/22 金向量、300/300 卡、桌面 1280px / 移动 390px 模拟 DOM、0 HTTP 404；补充真实宿主与租约下取消/确认恢复测试。租约 TL-01..TL-14、离线领取 5/5 通过。
- LF/模拟 CRLF：248 文件，0 违例。关键体积仍为装备目录 13,823 B、套装入口 11,460 B、调度器 21,636 B。M01：public 与 Web 产物均 564 WebP、2,977,980 B。
- Web / singlefile 构建通过；Web 仍有既有 >500 kB chunk 警告。M4 自动生成的旧版 `docs/v4.1/V41_M4_RELEASE_AUDIT.json` 已还原，避免将本片结果冒充旧发布报告。

## 未验收与后续

未执行真实 Chromium 跨设备/断电/磁盘满操作、Tauri/小游戏原子提交实现或硬核五分钟真机挂机。LSP 后续主动检查报告 worktree 不在 session project 内，未能确认；不以其空结果代替全量 `tsc`。支付、清波、领取和整包恢复故障向量由各消费片继续接入；`.13` 负责统一双库整包码，`.15/.16` 负责真实全链路与发布验收。
