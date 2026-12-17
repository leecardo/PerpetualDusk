# v4.2.0.1 基线与公共契约

起点 `main` / `origin/main`：`a49102598029255caf9bb440d1f4abf3fb31fcf9`（含九份规格、64 张新增 WebP 和双索引）。前置仅此合并提交；Node v26.14.0，`npm ci --no-audit --no-fund --prefer-offline`。本片不变更版本、存档结构或玩法。**.1 通过，P0 尚待 .2 的 F02 单角和 M11 恢复验收。**

## 可复用入口

- `src/core-sim/v4/contracts/waypointV42.ts` 经 `contracts/index.ts` 仅导出类型。`WaypointV42` 为单图投影；`WaveV42` 用 1 起算的波号，只有路点固定五波。`CombatDisplayV42` 用 `waveId` 关联，舞台不从掉落资格推断立绘。`WaveLootContextV42` 按 02 §1，禁止传宿主对象。
- `TransactionReceiptV42` 只描述回执，不是写入协议；相同事务 ID 必须绑定相同载荷。`WaveSampleV42` 只接受主线和路点，`OfflinePlanV42` 携带样本与四流起点。恢复、资格验证和正式落盘分别由后续分片实现。
- `scripts/v42/fixturesV42.ts` 导出 `waypoint / wave / display / receipt / offlinePlan`。王室墓穴地狱 WT0 第三轮末波、双冠名、下一波为 1。名字、耗时和回执为测试值，不是平衡参数或真实哈希。四流种子 4201，按战斗、触发、掉落、遭遇各抽一次，逐步断言其他流不变；快照见 `scripts/v42/test_v42_p0_baseline.mjs`。不计作 M19 真实链路验收。

## 复测和改动

- F01：基线 M4 已通过，内核和玩家检索都命中 6 条，缺口是属性未展开。`catalogUniquesAndSetsV41.ts` 统一圣物匣用语，`playerCatalog.ts` 展开圣物、刻面、宝石和符文，`v41ItemFormatterZh.ts` 修正负法力值的多余加号。
- F03：`.gitattributes`、`scripts/check_v4_code_hygiene.mjs` 归一换行；`frameStepper.ts` → `frameStepperHelpers.ts`，`sets18ThreePieceV41.ts` → `setDefinitionV41.ts`、`setsC5ToC8V41.ts`，保留原聚合顺序。调度器 24,521 → 21,636 B，套装入口 24,433 → 11,460 B，装备目录 13,832 → 13,823 B。
- F05：`v41MainCodexController.ts` 两处 70% 改为元素/秘法 −35%、秘法另 −8% 最大法力、物理受伤 +12%。噩梦/地狱/折磨展示与 V4.1 投影一致（−40/−100/−120%）。
- F06：`v41OfflineClaimCoordinatorV4.ts` 使用本次波数差。`scripts/v41/test_v41_offline_claim_safety.mjs` 新断言修复前报 1,108 波，修复后 7,200 秒无样本显示 6 波，第 4 批失败后续领显示 3 波。
- F08：包版本与运行时兜底均为 `4.1.0-21`。旧报告版本与构建日志口径留 `.16`。

## F02 交 .2（未关闭）

1. `encodeChronicleArchiveStringV4` 生成空槽列表、空 realms/itemsLedger、空 activeSlotId 的合法宿主码，替换前缀为 `PD-CHRONICLE-V2-`、`D2CHRONICLE-V2-`，`decodeAndValidateChronicleArchiveV4` 均返回 `ok: true`。
2. `MemoryV41StorageAdapter` 同账号新建并提交 `expert/v41_expert_slot_1` 和 `normal/v41_normal_slot_2` 测试角色，分别导出。按 `v41SanctuaryController.ts` 当前会话 `normal/v41_normal_slot_1` 验证两者均为 `COORD_DOMAIN_MISMATCH`，导入为 `INVALID_ENVELOPE`；按原坐标向空内存库导入均为 `COMMITTED`。只验证适配器，无真实存档写入。不能据此跳过身份、死亡、租约、版本和跨库恢复检查。整包留 `.13`。

## 通过命令

```sh
node scripts/check_v4_code_hygiene.mjs
npx tsc --noEmit
npx tsc --noEmit --skipLibCheck --target ES2022 --moduleResolution bundler --module esnext scripts/v42/fixturesV42.ts
node scripts/v42/test_v42_p0_baseline.mjs
npm run test:v41-offline-claim
npm run test:v41-m4
npm run build
npm run build:singlefile
node scripts/v42/test_v42_p0_atlas_integrity.mjs
git diff --check
```

LF 与模拟 CRLF 247 文件报告一致、0 违例；离线 5/5，M4 金向量 22/22、桌面和 390px 通过。Web 构建有 >500 kB 分块警告。M01 对 `git archive a491025` 导出的纯净素材、当前 `public` 和 Web 产物均核对 8 bank、564 张、2,977,980 B；相对 `ad7c04d` 旧 500 条元数据逐项相等，图片仅新增 64 张。脚本固定全量元数据与图片摘要，并扫描双产物目录排除预览 PNG。
