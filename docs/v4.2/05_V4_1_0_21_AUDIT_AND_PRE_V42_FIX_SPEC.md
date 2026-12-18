# 05｜v4.1.0.21 质量审查复核与 V4.2 前置止血修复规格

**合并后复核：`v4.1.0.22 @ c4a28f6`**。历史输入为 `v4.1.0.21-review.md`；§1 与下文根因记录对应 `b0869856`，不代表当前仍可复现。F 编号及缺陷严重度不等于实施阶段。

- F-03 部分完成：`catalogUniquesAndSetsV41.ts` 13,832 B，拆出 `catalogParityAuditV41.ts` 12,334 B；`node scripts/check_v4_code_hygiene.mjs` 实测 243 文件、0 违例。CRLF 和另外两个临界文件仍待验收。
- F-08 基线已对齐：包版本和运行时兜底均为 `4.1.0-21`，P4 报告动态版本及无 Git 环境仍待验收。
- 其他条目待复测，包括 F-01 历史 `5 !== 6`。P0 先复现再修复，不重复实施已合入项。

---

## 1. 复核结论与三处事实纠偏

以下对比仅针对历史审查，实施时按符号重新定位，并以合并后回归结果为准。

| 差异项 | 原审查报告描述 | `b0869856` 历史复核 | 修正后的工程处理 |
| --- | --- | --- | --- |
| 1. 代码卫生 | 原审查称仅 CRLF 超限 | 旧基线 LF 即超限，装备目录 24,639 B、CRLF 25,109 B；扫描 242 文件 | 当前只按 F-03 剩余项执行 |
| 2. 版本来源 | 原审查称已对齐 | 旧基线包版本 `4.1.0-11`、兜底 `4.1.0-12` | 当前已对齐，保留 F-08 报告验证 |
| **3. 若干行号与细枝修正** | 标 `catalogUniquesAndSetsV41.ts:225-231`、`v41MainCodexController.ts:53`、`build_targets.mjs:143`、`cdp_browser_harness.mjs:209` 未设重试 | 实际行号为 `catalogUniquesAndSetsV41.ts:219-225`、`v41MainCodexController.ts:58`、`build_targets.mjs:5,118,155`；`cdp_browser_harness.mjs:209` 已有 `maxRetries: 5`，仅缺 `retryDelay` 与 `try/catch` | 旧行号只用于追溯 |

---

## 2. 缺陷逐项细化修复规格（`F-01` ～ `F-10`）

### 2.1 P0 级（阻断门禁 / 玩家资产安全）

#### `F-01`：恢复《破界奥术契石》“破免”检索并补全图鉴属性展开（归属：`V4.2-P0`）
- **根因定位**：
  - [catalogUniquesAndSetsV41.ts](../../src/core-sim/v4/itemization/catalogUniquesAndSetsV41.ts)：破免圣物 `summaryText` 被改为 `'放入圣物袋，用来对付免疫对应伤害的敌人。'`，而 6 枚破免契石中唯独 `v41_relic_sunder_magic` 命名为《破界奥术契石》（[relicSatchelAndSunderV41.ts](../../src/core-sim/v4/itemization/relicSatchelAndSunderV41.ts#L92-L104)），导致 `queryCodexEntriesV41({ section: 'relic', keyword: '破免' })` 仅命中 5 条，直接击穿 [m4_catalog_and_parity_assertions.mjs](../../scripts/v41/m4_catalog_and_parity_assertions.mjs#L215)（断言 `=== 6`）。
  - [playerCatalog.ts](../../src/ui-shell/controllers/playerCatalog.ts#L19-L36)：仅对 `unique/set/monster_infrequent`、`affix`、`runeword` 展开了 `formatPayloadLinesZhV41`，遗漏了 `relic`、`facet`、`gem`、`rune` 四类，导致图鉴不显示具体数值且玩家搜“破免”同样漏掉秘法破免。
- **修复契约**：
  1. 将 `catalogUniquesAndSetsV41.ts:223` 改为：
     `rel.isSunderRelic ? '破免契石：放入圣物匣，破除敌人对应伤害免疫。' : '放入圣物匣后生效。'`
  2. 在 `playerCatalog.ts` 中扩展分支：
     - `row.section === 'relic'`：查 `ALL_RELIC_DEFINITIONS_V41`，拼接 `formatPayloadLinesZhV41(rel.payload).join(' · ')`（保留“破免契石”检索语义）；
     - `row.section === 'facet'`：查 `ALL_18_UNIQUE_FACET_JEWELS_V41`，拼接 `formatPayloadLinesZhV41(f.payload).join(' · ')`；
     - `row.section === 'gem'`：查 `ALL_24_GEMS_V41`，按核心宿主位（武器/法器/盾/靴/护甲）展示简要词条摘要；
     - `row.section === 'rune'`：查 `ALL_24_RUNES_V41`，补齐武器/防具核心镶嵌效果摘要。

#### `F-02`：收口双库存档跨设备备份/导入割裂与关闭 V2 旧前缀（归属：`V4.2-P0` 紧急止血 + `V4.2-P4` 整包闭环）
- **根因定位**：
  1. [v41MainCodexController.ts](../../src/ui-shell/controllers/v41MainCodexController.ts#L290) 引导玩家在选人厅导出“全部存档”，但选人厅导出的是 `PD-CHRONICLE-V4-` 宿主码（[shellArchiveCodecV4.ts](../../src/core-sim/v4/hostSession/shellArchiveCodecV4.ts#L143-L161)），不含 `PerpetualDuskChronicleDB_v41` 装备、圣物、材料、仓库与圣杯，新设备导入后直接重建 1 级空白 V4.1 档。
  2. [shellArchiveCodecV4.ts](../../src/core-sim/v4/hostSession/shellArchiveCodecV4.ts#L163) 仍放行 `'PD-CHRONICLE-V2-'` 与 `'D2CHRONICLE-V2-'` 旧前缀，违反 `docs/v4.1/00` 的 R1 工程红线。
  3. [v41SanctuaryController.ts](../../src/ui-shell/controllers/v41SanctuaryController.ts#L1232-L1233) 强制用当前活跃会话 `curSess` 的 `{ accountId, domain, slotId }` 校验导入码，导致新设备在默认 `normal / v41_normal_slot_1` 下导入专家模式（`expert`）或第 2+ 角色时，必然触发 [envelopeValidatorV41.ts](../../src/storage-adapter/v41/envelopeValidatorV41.ts#L201-L203) 的 `COORD_DOMAIN_MISMATCH`。
- **修复契约（分两步落地）**：
  - **第一步（`V4.2-P0` 立即止血）**：
    1. `shellArchiveCodecV4.ts:163` 移除 `'PD-CHRONICLE-V2-'` 与 `'D2CHRONICLE-V2-'`，旧前缀一律返回拒绝提示；
    2. 修正 `v41MainCodexController.ts:290` 备份指引文案，明确区分“选人厅导出（角色进度与地图）”与“V4.1 面板导出（装备、通货、仓库与圣杯）”，在整档码上线前杜绝误导玩家丢装；
    3. `v41SanctuaryController.ts:1224-1273` 单角导入先验 schema、结构、CRC32 和 SHA-256，再按信封 `{ accountId, domain, slotId }` 定位，不沿用当前活跃槽。哈希只证明完整性；须另验本地账号归属、模式与槽位合法性，并核对宿主和 V4.1 两侧角色身份及死亡记录。
       - 两侧均空才按空槽导入；同一角色恢复须展示目标和版本并明确确认，旧版另提示回档风险。不得撤销硬核死亡或回滚已提交的支付、领取记录。
       - 任一侧已有不同角色、身份或归属无法确认、坐标冲突或安全检查失败，拒绝并说明原因。P0 不覆盖异角、不自动换槽、不把专家档写进普通槽。
       - 确认后在单活租约内复核目标身份和版本，再按 [07 §3](07_ECONOMY_OFFLINE_AND_TRANSACTION_SPEC.md) 同步两库。租约失效、版本变化或写入失败均不得以导入档替换原档；CAS 不能代替身份核验。
  - **第二步（`V4.2-P4` 完整双库整档码）**：
    - 在选人厅提供统一 `PD-CHRONICLE-V41-BUNDLE-` 导出/导入协议（封装宿主 `slots/realms/pandemonium` + 全部对应 V4.1 `envelopes[]` + 顶层 SHA-256），导入时先全量预检双库结构与哈希，全部通过后再在单活租约保护下按 [07 §3](07_ECONOMY_OFFLINE_AND_TRANSACTION_SPEC.md) 暂存并整体发布，失败保留旧快照；逐槽顺序 CAS 不足以保证整档一致性。

#### `F-03`：代码卫生红灯清零与 CRLF 字节统计修复（归属：`V4.2-P0`）
- **根因定位**：
  - [check_v4_code_hygiene.mjs](../../scripts/check_v4_code_hygiene.mjs#L297) 使用 `Buffer.byteLength(source, 'utf8')` 未归一化 `\r\n`；
  - `catalogUniquesAndSetsV41.ts` 旧基线 LF 为 `24,639 B`（超标），`frameStepper.ts`（`24,521 B`）与 `sets18ThreePieceV41.ts`（`24,433 B`）几乎无余量。
- **修复契约**：
  1. 将 `check_v4_code_hygiene.mjs:297` 改为 `Buffer.byteLength(source.replace(/\r\n/g, '\n'), 'utf8')`；仓库根目录新增 `.gitattributes` 锁定 `* text=auto eol=lf`（`*.webp binary`、`*.png binary`、`*.woff2 binary`）。
  2. 已合并：复用 `catalogParityAuditV41.ts`，只回归验证装备目录 `< 20 KB`，不重复拆分。
  3. 同步瘦身 `src/core-sim/v4/runtime/frameStepper.ts`（迁出独立持久物/尸体辅助至 `frameStepperHelpers.ts`）与 `src/core-sim/v4/itemization/sets18ThreePieceV41.ts`（按 C1~C4 / C5~C8 分片聚合），两者均压至 `< 22 KB`。

---

### 2.2 P1 级（实战表现、核心文案与并发守卫）

#### `F-04`：五幕关底首领立绘映射类型失配（归属：`V4.2-P1`，与 `03 §4` 合并实施）
- `shellLiveCombatDriverV4.ts:55-61,152-153` 与 `stageBridge.ts:866-870` 的字符串/数字失配问题已完全并入 [03_SPRITE_ATLAS_AND_STAGE_RENDERING_SPEC.md](03_SPRITE_ATLAS_AND_STAGE_RENDERING_SPEC.md)，随 `spriteKey` 优先解析与 24 组新单位立绘统一修复。

#### `F-05`：圣典破免契石自损抗性文案纠偏（归属：`V4.2-P0`）
- **根因定位**：[v41MainCodexController.ts](../../src/ui-shell/controllers/v41MainCodexController.ts#L58) 与 [L279](../../src/ui-shell/controllers/v41MainCodexController.ts#L279) 将自损抗性写为“降低 70%”，而内核 [relicSatchelAndSunderV41.ts](../../src/core-sim/v4/itemization/relicSatchelAndSunderV41.ts#L49-L103) 实为元素/秘法 `-35%`（秘法另 `-8%` 法力上限）、物理 `+12%` 物理易伤（同页 L194 卡片已显示 `-35%`）。
- **修复契约**：
  - 将 `v41MainCodexController.ts:58` 与 `L279` 统一修正为：元素与秘法破免契石使自身对应抗性降低 `35%`（秘法另降 `8%` 最大法力），物理破免契石使受到的物理伤害增加 `12%`。
  - 顺带核对 `affixes.json#DIFFICULTY_TIERS.nightmare.resPenalty`（旧宿主字段为 `50`，V4.1 投影 [v41BridgeCombatProjectionV4.ts](../../src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4.ts#L100-L103) 为 `-40`），确保 UI 展示统一以 V4.1 投影 `-40% / -100% / -120%` 为准。

#### `F-06`：离线战报标题改用真实结算波数（归属：`V4.2-P0`）
- **根因定位**：[v41OfflineClaimCoordinatorV4.ts](../../src/core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4.ts#L280) 仍用 `Math.max(1, Math.round(receipt.settledSec / 6.5))` 估算标题波数，而 `reconcileOfflinePlan`（L324, L332）已计算真实波数差 `(plan.waves ?? 0) - (prior?.waves ?? 0)` 却未返回。
- **修复契约**：
  - `reconcileOfflinePlan` 返回对象新增 `wavesSettled: Math.max(0, (plan.waves ?? 0) - (prior?.waves ?? 0))`；
  - `buildOfflineSettlementReportHtmlV41` 优先渲染 `settledFrames.wavesSettled`（仅当旧测试夹具未提供 `wavesSettled` 时回退），彻底消除“实算 6 波、标题写 1,108 波”的严重失真。

#### `F-07`：单活租约 `SAVING` 阶段写守卫上下文隔离加固（归属：`V4.2-P4`）
- **根因定位**：[tabLeaseWriteGuardV41.ts](../../src/storage-adapter/v41/tabLeaseWriteGuardV41.ts#L97-L101) 在 `SAVING` 阶段中，只要 `this.finalSaveDepth > 0` 或 `this.activeDrainContextIds.size > 0`，`canWrite()` 对未传 `capturedCtx` 的任意旁路写调用一律放行。
- **修复契约**：
  1. 在 `V41CasCommitOptions` / `createGuardedV41StorageAdapter` 增加可选 `writeCtx?: TabLeaseWriteContextV41` 透传给 `gate.trackWrite`；
  2. 由 `V41LiveSession` 排队提交与 `runSerializedHostFlushV4` 显式携带各自获取的 `drainTaskId` 或 `isFinalSave: true` 上下文；
  3. 仅保留带合法 `opts.isFinalSave` 或注册中的 `opts.drainTaskId` 通过 `SAVING` 检查，移除无上下文时的实例级全局宽放分支，并在 `test:v41-tab-lease` 新增“SAVING 期间无令牌旁路写必被拒绝”的负向用例。

---

### 2.3 P2 级（发布工程化、元数据与测试环境健壮性）

#### `F-08`：统一版本事实源与发布脚本无 `.git` 容错（归属：`V4.2-P0` 版本对齐 + `V4.2-P4` 报告切换）
- **修复契约**：
  1. 已合并：P0 只复核 `package.json#version` 与 `src/releaseVersion.ts` 兜底值一致；
  2. 改造 [audit_v41_release.mjs](../../scripts/v41/audit_v41_release.mjs#L102-L117)、[benchmark_v41_balance_matrix.mjs](../../scripts/v41/benchmark_v41_balance_matrix.mjs#L239-L253)、[balance_report_writer.mjs](../../scripts/v41/balance_report_writer.mjs#L117)、[test_v41_browser_e2e_journey.mjs](../../scripts/v41/test_v41_browser_e2e_journey.mjs#L383)，从 `package.json#version` 动态派生版本号与报告文件名；
  3. 给 `audit_v41_release.mjs:105` 的 `execSync('git status --porcelain ...')` 包裹 `try/catch`（无 `.git` 目录时记 `workingTreeDirty: null` 而非崩溃）。

#### `F-09`：多端元数据、变更日志、构建日志与职业译名收口（归属：`V4.2-P4`）
- **修复契约**：
  1. 同步更新 `src-tauri/tauri.conf.json#version`；在 `CHANGELOG.md` 补齐 `v4.1.0.12`～`v4.1.0.21` 及 `v4.2` 关键变更；
  2. 将 [build_targets.mjs](../../scripts/build_targets.mjs#L5) 中的硬编码 `190 binary .webp files` 改为动态读取 `spriteAtlasMeta.json` 实际条目总数（首批为 `564`，双画质扩展后为 `668`）；
  3. 统一 8 职业中文译名唯一常量源：对齐 [v41ItemFormatterZh.ts](../../src/ui-shell/controllers/v41ItemFormatterZh.ts#L56-L63) 与 [v41MainCodexController.ts](../../src/ui-shell/controllers/v41MainCodexController.ts#L209-L216)，统一采用正式译名（`元素法师 / 死灵法师 / 星界术士 / 血誓战士 / 圣辉骑士 / 暮影刺客 / 逐风游侠 / 荒野德鲁伊`），消除三组混用。

#### `F-10`：自动化测试脚本环境兼容性加固（归属：`V4.2-P4`）
- **修复契约**：
  1. 在 `package.json` 增补 `"engines": { "node": ">=22.0.0" }`（显式声明 CDP 脚本对全局 `WebSocket` 的最低版本要求）；
  2. 在 [cdp_browser_harness.mjs](../../scripts/v41/cdp_browser_harness.mjs#L142-L150) 与 [cdp_browser_helper.mjs](../../scripts/v41/cdp_browser_helper.mjs#L169-L173) 的 Chromium 启动参数中补充 `'--no-proxy-server'`；
  3. 将 `cdp_browser_harness.mjs:209` 的 `fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5 })` 补上 `retryDelay: 120` 并加 `try/catch` 防子进程句柄延迟释放抛 `ENOTEMPTY`；
  4. 在 [test_fonts.mjs](../../scripts/test_fonts.mjs#L8) 前置检查 `process.env.PLAYWRIGHT_MODULE`（缺省时先尝试 `import('playwright')`，均不可用时打印清晰用法退出码 1 而非 `ERR_INVALID_ARG_TYPE`）。

---

## 3. 前置修复验收向量（`V4.2-F01` ～ `V4.2-F10`）

| 向量 ID | 归属里程碑 | 精确验收断言 |
| --- | --- | --- |
| `V4.2-F01` | `V4.2-P0` | `queryCodexEntriesV41({ section: 'relic', keyword: '破免' }).length === 6`；`playerCatalog({ section: 'relic', keyword: '破免' }).length === 6` 且返回卡含真实属性数值；`npm run test:v41-m4` 全绿 |
| `V4.2-F02` | `V4.2-P0 / P4` | 选人厅拒绝 `PD-CHRONICLE-V2-` / `D2CHRONICLE-V2-`；新设备默认 `normal` 状态导入 `expert` 或次槽 `PD-CHRONICLE-V41-` 存档码，经归属校验后落入对应 `domain/slotId` 空槽；同角须确认，异角占槽、死亡回滚或失租时拒绝且两库原档不变；`P4` 整档码双库往返恢复装备+地图完整一致 |
| `V4.2-F03` | `V4.2-P0` | `node scripts/check_v4_code_hygiene.mjs` 在 LF 与模拟 CRLF 下均 `0 violations`；`catalogUniquesAndSetsV41.ts` `< 20 KB`，`frameStepper.ts` 与 `sets18ThreePieceV41.ts` 均 `< 22 KB` |
| `V4.2-F04` | `V4.2-P1` | `act_1_andariel..act_5_baal` 与数字 `1..5` 均正确解析为 `boss_act1..5`（并入 `V4.2-M02`） |
| `V4.2-F05` | `V4.2-P0` | `v41MainCodexController.ts` 全文不含“降低 70%”，与 `relicSatchelAndSunderV41.ts` 数值 100% 一致 |
| `V4.2-F06` | `V4.2-P0` | 无样本新角领取 `7,200s` 离线后战报标题精确显示 `6 波`（不再显示 `1,108 波`） |
| `V4.2-F07` | `V4.2-P4` | `SAVING` 阶段内无有效 `drainTaskId / isFinalSave` 上下文的旁路 `commitSlotCas` 必返回 `LEASE_CONTENTION` |
| `V4.2-F08` | `V4.2-P0 / P4` | 4 个发布/平衡脚本输出版本号与 `package.json#version` 严格一致；移走 `.git` 环境下 `audit_v41_release.mjs` 正常写盘不崩溃 |
| `V4.2-F09` | `V4.2-P4` | `build_targets.mjs` 输出与当前清单一致的图集总数 `668`；8 职业中文名全站统一零混用；`tauri.conf.json` 与 `CHANGELOG.md` 同步 |
| `V4.2-F10` | `V4.2-P4` | `package.json#engines.node` 已声明；带 `HTTP_PROXY` 环境下 CDP 测试可正常连回环；`test_fonts.mjs` 缺环境变量给出可读错误而非 `ERR_INVALID_ARG_TYPE` |
