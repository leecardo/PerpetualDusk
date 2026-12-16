# 07｜PerpetualDusk V4.1 单活标签页租约接管锁（方案 A）完整架构设计规范

**文档编号**：`docs/v4.1/07_SINGLE_ACTIVE_TAB_LEASE_LOCK_DESIGN.md`  
**目标版本**：`v4.1.0.13`（基于 `v4.1.0.12` 基线演进，存档 Schema 保持 `'4.1.0'` 零破坏兼容）  
**适用范围**：Web / PWA 多标签浏览器、离线单文件 `dist-singlefile/index.html`（`file://`）、Tauri 2.0 桌面端、Capacitor 移动端 WebView  
**核心原则**：同一账号命名空间（`accountId`）在同一时刻至多允许 **1 个活跃主控标签页（`ACTIVE_LEADER`）** 驱动战斗时钟与双库持久化；新标签页采用 **「启动先拦截待机 → 玩家显式确认接管 → 旧主排空落盘移交 → 新主全量重水合接棒」** 的无损单活协议，从数学与工程根源彻底消灭多开回档、`REV_CONFLICT` 掉宝丢失与共享仓库分叉覆盖。

## 1. 背景问题诊断与设计目标

### 1.1 现网多标签并发的四大根因缺陷

在 `v4.1.0.12` 中，玩家若在同一浏览器打开两个标签页分别挂机不同（或相同）角色，会触发双存储引擎与后台时钟的四重竞态：

| 故障维度 | 触发根因（现网代码位置） | 玩家可见破坏后果 |
| :--- | :--- | :--- |
| **宿主名册整包回档与吞号** | `ChronicleRuntime.flushToIdb()`（`shellRuntimeFacadeV4.ts`）将内存中的完整 `this.slots` 数组整包序列化覆写至 `PerpetualDuskChronicleDB_v4` 双缓冲 `A/B`，且 `visibilitychange` / `pagehide` 切后台即自动触发写盘 | 标签 1 与标签 2 来回切换时互相用对方的旧快照覆盖角色等级、经验、技能点与推图节点；双开期间新建的角色会被旧标签后台落盘直接抹除 |
| **V4.1 槽位 `REV_CONFLICT` 掉宝停滞** | 新开标签页默认先加载上次同一个 `activeSlotId`；只要新标签发生一次 V4.1 写盘使 `rev` 递增，原标签内存中的 `expectedRev` 即刻过期（`sessionV41.ts#commitNow`） | 原标签画面战斗仍在继续，但所有战利品结算、锻造与符文合成均被 CAS 拒绝（`结算未完成：REV_CONFLICT`），掉落装备与通货全部丢失 |
| **同域共享仓库分叉覆盖** | 共享仓库 `stash` 与 160 圣杯并非独立跨进程表，而是依赖单标签内存 `_domainVaultByDomain`（`v41SanctuaryController.ts`）在切人时通过 `sync_host_meta_v41` 整包覆盖目标角色的 `stash` 副本 | 多标签并发自动入库或存取装备后，回到单标签切换角色时，一方的 `sharedStash` 快照会直接覆写另一方，导致入库底材蒸发或已穿戴装备出现同 `itemUid` 克隆 |
| **离线时长重算与双倍资源消耗** | 每个标签各自运行 `Stage8Runtime` Dedicated Web Worker 25fps 时钟与 HD-2D 渲染循环，切回前台时各自根据 `lastLiveHeartbeatAtMs` 核销离线奖励 | 后台标签持续吃满双倍 CPU/GPU 与音频混叠，切前后台时心跳与离线补偿账本相互踩踏 |

### 1.2 核心设计目标与全局红线对齐

1. **零回档与零掉宝丢失**：移交前后双库（`PerpetualDuskChronicleDB_v4` 与 `PerpetualDuskChronicleDB_v41`）的 `CRC32`、`rev`、角色等级、随身背包、共享仓库与 160 圣杯 100% 连续无损。
2. **僵尸标签硬隔离（Epoch Write Fence）**：已被接管或挂起的后台标签，即使因操作系统休眠唤醒（macOS App Nap / 移动端后台冻结）在异步回调中途苏醒，也必须在触碰 IndexedDB 前被同步世代栅栏（`leaseEpoch`）100% 物理拦截。
3. **单标签玩家零感知**：仅打开 1 个标签页（含合盖休眠数小时后唤醒、F5 刷新页面、关闭后重开）时，启动耗时增加 `< 5ms`，不弹任何多余确认框，正常结算真实离线收益。
4. **严格遵守 V4.1 六条全局工程红线（`R1–R6`）**：
   - **R1 命名空间隔离**：租约键固定为 `pd:v41:tab_lease:<accountId>`，广播频道固定为 `pd:v41:tab_bus:<accountId>`，Web Lock 名称固定为 `pd_v41_leader_<accountId>`，零旧库读写。
   - **R2 代码卫生**：所有新增 `.ts` / `.tsx` 文件严格 `<= 600` 行且 `<= 24 KB`，单函数 `<= 90` 行，`switch <= 20` 分支，控制流嵌套 `<= 4` 层，新增测试脚本 `<= 500` 行。
   - **R3 Zero-DOM 内核纯净**：`BroadcastChannel`、`navigator.locks`、`localStorage` 与 `document.visibilityState` 严禁进入 `src/core-sim/v4/**`，全部封装在 `src/storage-adapter/v41/` 与 `src/ui-shell/`，向内核仅注入纯函数式同步写栅栏回调 `() => boolean`。
   - **R4 零刷宝与零专家逃课套利**：接管移交时必须原样封存当前帧的血量、蓝量、冷却与四流 RNG 状态（`rng`），严禁因切标签接管触发专家模式（Hardcore）免费回满血或重掷掉落随机数。

## 2. 核心架构选型：为什么必须「先待机拦截、排空后再水合」

多标签单活锁最容易踩的工程陷阱是**「新标签打开即自动强抢并立刻读盘开跑」**：

- 假设标签 1 正在挂机，距离上一次 `ChronicleRuntime.flushToIdb()` 已有 35 秒内存增量，或 `v41SingleSourceBridgeV4.ts` 的 `pendingSettlement` 队列中正有一笔首领暗金掉落写入在途；
- 若标签 2 一打开就立刻读取 IndexedDB 并抢走锁，标签 2 读到的是 **35 秒前的旧档**；哪怕同时发广播让标签 1 停机，标签 1 来不及在标签 2 读盘前完成最后一次排空写盘，照样造成 35 秒回档或 `rev` 交叉冲突。

因此，方案 A 采用 **「启动预检拦截 + 显式三步排空移交（Drain-Flush-Rehydrate Handshake）」**：

1. **启动预检先于一切存储水合**：在 `src/ui-shell/index.ts` 启动入口中，`TabLeaseCoordinatorV41.bootProbe()` 严格置于 `ChronicleRuntime.init()`、`initOrRestoreV41BrowserSession()` 与 `restartLoopTimer()` **之前**执行。
2. **无主直通，有主待机**：
   - 若当前无活跃主标签（占 99% 正常单开与 F5 刷新场景），当前标签在 `< 5ms` 内直接晋升 `ACTIVE_LEADER`，正常加载双库并启动 25fps 时钟；
   - 若检测到已有活跃主标签，新标签**绝不启动时钟、绝不写入双库**，直接停泊于 `PARKED_STANDBY`（安全待机态），弹出庇护所接管面板展示原标签正在挂机的角色摘要。
3. **三步原子排空接管**：唯有玩家点击「在此标签页接管征战」时，才发起 `PREEMPT_REQUEST(nextEpoch)` → 等待原主标签冻结时钟、排空在途事务、完成最后一次 `flushToIdb` 并回传 `YIELD_ACK` → 新主标签从磁盘**全新重读（Rehydrate）**双库最新状态后再启动时钟。

```mermaid
sequenceDiagram
  participant T1 as "标签页 1 (原 ACTIVE_LEADER)"
  participant BUS as "BroadcastChannel + localStorage 租约表"
  participant IDB as "IndexedDB (DB_v4 + DB_v41)"
  participant T2 as "标签页 2 (新开窗口)"

  T2->>BUS: "1. bootProbe() 检测存活租约 (TTL 与 Web Lock)"
  BUS-->>T2: "发现 T1 持有 epoch=1 (Lv.42 暮影刺客 · 噩梦 D8)"
  Note over T2: "进入 PARKED_STANDBY 待机拦截态 (0 写盘 / 0 时钟)"

  Note over T2: "玩家点击 [⚡ 在此标签页接管征战]"
  T2->>BUS: "2. 写入抢占意向并广播 PREEMPT_REQUEST(nextEpoch=2)"
  BUS->>T1: "收到 PREEMPT_REQUEST(nextEpoch=2)"
  Note over T1: "3. 进入 DRAINING_YIELD：立即停止 25fps 时钟与音频"
  T1->>IDB: "等待 V41 在途队列排空 + 执行最终 flushToIdb(true)"
  T1->>BUS: "撤销本地写权限，释放 Web Lock，发送 YIELD_ACK(epoch=2, rev)"
  Note over T1: "切换为 YIELDED_SUSPENDED 休眠帷幕 (~0% CPU)"

  BUS-->>T2: "收到 YIELD_ACK (或 800ms 超时兜底接管)"
  T2->>BUS: "4. 正式写入 Leader 租约 (holder=T2, epoch=2) 并持有 Web Lock"
  T2->>IDB: "5. 全新重读 DB_v4 全名册 + DB_v41 最新信封与共享仓库"
  Note over T2: "晋升 ACTIVE_LEADER，启动 25fps 战斗时钟与渲染"
```

## 3. 三层复合锁与四端全兼容降级矩阵

为同时满足现代桌面/移动浏览器、离线单文件 `file://`、Tauri 桌面容器与无头测试环境，协调器采用 **「Web Locks 瞬时崩溃感知 + BroadcastChannel 毫秒级信令 + localStorage 同步世代账本」** 三层复合机制：

| 运行环境 | Web Locks (`navigator.locks`) | `BroadcastChannel` | `localStorage` + `storage` 事件 | 实际生效策略与降级行为 |
| :--- | :--- | :--- | :--- | :--- |
| **Web / PWA (`https://`, `localhost`)** | 可用 | 可用 | 可用 | **完整三层模式**：Web Lock 毫秒级探测标签强杀崩溃；BC `< 2ms` 完成排空握手；LS 提供同步世代写栅栏 |
| **单文件离线包 (`file://` 协议)** | 部分浏览器抛 `SecurityError` | 同源策略因浏览器而异 | 同目录 `file://` 多数可用（受阻时捕获异常） | **双层/单层自适应降级**：`try/catch` 探测能力；Web Lock 不可用时自动退化为 `LS 心跳租约 (脉冲 1500ms / 过期 4500ms) + storage 事件信令`；若 `LS` 亦被沙箱禁用则退化为单实例直通模式，绝不白屏报错 |
| **Tauri 2.0 桌面端 / Capacitor 移动端** | 单窗口 WebView | 可用 | 可用 | 单主窗口天然无冲突直通；若桌面端开启多窗口则自动启用完整三层防护 |
| **Node.js 自动化门禁测试** | 注入模拟宿主 | 注入模拟总线 | 注入内存 KV | 通过 `SimulatedMultiTabHostV41` 在单进程内确定性模拟 2～5 个并发标签页、崩溃断联与僵尸唤醒 |

### 3.1 租约账本数据结构（`localStorage` 键：`pd:v41:tab_lease:<accountId>`）

```ts
export interface TabLeaseRecordV41 {
  readonly schema: 'PD_TAB_LEASE_V41';
  readonly accountId: string;
  readonly holderTabId: string;        // 形如 "tab_1734351200123_a8f3c2"
  readonly leaseEpoch: number;         // 全局严格单调递增正整数 (1, 2, 3...)
  readonly acquiredAtMs: number;
  readonly heartbeatAtMs: number;
  readonly expiresAtMs: number;        // heartbeatAtMs + LEASE_TTL_MS (4500ms)
  readonly pendingPreempt?: {
    readonly requesterTabId: string;
    readonly requestedEpoch: number;
    readonly requestedAtMs: number;
  } | null;
  readonly activeHeroSummary: {
    readonly heroName: string;
    readonly level: number;
    readonly masteryLabelZh: string;
    readonly domain: 'normal' | 'expert';
    readonly locationLabelZh: string;  // 例："噩梦难度 · 第3幕 D8"
    readonly v41Rev: number;
  };
}
```

### 3.2 关键时间常数冻结

- **`HEARTBEAT_INTERVAL_MS = 1500`**：主控标签每 `1.5s` 刷新一次 `heartbeatAtMs` 与 `expiresAtMs`（由独立定时器或 Worker 脉冲顺带驱动，即使主标签切到后台仍能维持心跳）。
- **`LEASE_TTL_MS = 4500`**：连续 3 次心跳未更新且无活跃异标签 Web Lock 持有者时，判定原主标签已崩溃或被强关。
- **`HANDOVER_DRAIN_TIMEOUT_MS = 800`**：发起 `PREEMPT_REQUEST` 后等待原主标签排空回传 `YIELD_ACK` 的最大宽限时间；若原标签在 `15ms` 内回传 `YIELD_ACK` 则立即接管，若原标签卡死超过 `800ms` 则新主标签直接递增 `leaseEpoch` 强制夺锁并从双银行 CAS 最新完好快照恢复。
- **F5 单标签刷新零弹窗优化**：主控标签触发 `pagehide` / `beforeunload` 时，在完成同步/最终快照标记后，将自身 `TabLeaseRecordV41` 的 `expiresAtMs` 置为 `0`（主动释权），使 F5 刷新后的新页面 `0ms` 无缝直通，绝不误弹「检测到另一标签页」提示。

## 4. 状态机设计与双库同步世代写栅栏（Epoch Write Fence）

### 4.1 标签页生命周期五态机（FSM）

```mermaid
stateDiagram-v2
  [*] --> BOOT_PROBING
  BOOT_PROBING --> ACTIVE_LEADER: "无存活租约 / 本标签自续期"
  BOOT_PROBING --> PARKED_STANDBY: "检测到其他标签持有存活租约"

  PARKED_STANDBY --> ACQUIRING_HANDOVER: "玩家点击 [在此标签页接管征战]"
  ACQUIRING_HANDOVER --> ACTIVE_LEADER: "收到 YIELD_ACK 或 800ms 超时夺锁 + 双库重水合完成"
  ACQUIRING_HANDOVER --> PARKED_STANDBY: "并发三开争抢落败"

  ACTIVE_LEADER --> DRAINING_YIELD: "收到更高世代 PREEMPT_REQUEST"
  DRAINING_YIELD --> YIELDED_SUSPENDED: "停钟 + 排空 V41 队列 + 最终 flushToIdb + 发送 YIELD_ACK"

  YIELDED_SUSPENDED --> ACQUIRING_HANDOVER: "玩家点击 [切回此标签页继续挂机]"
```

各状态下子系统启停矩阵：

| 状态 | 25fps 战斗时钟 & Worker | Canvas 舞台渲染 | Web Audio 音效 | 双库写入权限 (`canWrite`) | 切前后台离线结算 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`BOOT_PROBING`** | 关闭 | 未启动 | 未激活 | **禁止** | 禁止 |
| **`PARKED_STANDBY`** | 关闭 | 静态休眠 (0 FPS) | 静音挂起 | **禁止** | 禁止 |
| **`ACQUIRING_HANDOVER`** | 关闭（等待重水合） | 过渡遮罩 | 静音挂起 | **禁止（重水合完开启）** | 禁止 |
| **`ACTIVE_LEADER`** | **正常运行** | **正常渲染** | **正常播放** | **允许（需校验 `epoch`）** | **正常累计与核销** |
| **`DRAINING_YIELD`** | **立即冻结停步** | 冻结末帧 | 立即 `suspend()` | **仅允许当次排空尾写** | 禁止新增累计 |
| **`YIELDED_SUSPENDED`** | 关闭 | 静态休眠 (0 FPS) | 静音挂起 | **永久禁止（直至重接管）** | 禁止 |

### 4.2 同步世代写栅栏（`assertTabLeaseWriteAllowed`）—— 封死僵尸标签的最后一道铁闸

浏览器异步任务（如 `IndexedDB` 事务回调、被系统挂起 10 分钟后恢复的 `Promise.then` 或定时器尾帧）可能在标签页失去 Leader 身份后才执行。为此设计**零异步间隙的同步写栅栏**：

```ts
export function canCurrentTabWriteStorage(): boolean {
  // 1. 内存状态机必须处于 ACTIVE_LEADER 或正在执行最终排空的 DRAINING_YIELD
  if (this.state !== 'ACTIVE_LEADER' && this.state !== 'DRAINING_YIELD') {
    return false;
  }
  // 2. 同步读取 localStorage 最新权威租约，核验 holderTabId 与 leaseEpoch
  const latest = this.readRawLeaseSync();
  if (!latest) return true; // 单实例无 LS 降级模式
  if (latest.holderTabId !== this.tabId || latest.leaseEpoch !== this.currentEpoch) {
    // 发现自身已被更高世代抢占 -> 立即自降级为 YIELDED_SUSPENDED 并阻断写盘！
    this.forceDemoteToSuspendedSync(latest);
    return false;
  }
  return true;
}
```

**四大强制挂载点**：
1. **`ChronicleRuntime.flushToIdb()` 入口第一行**：若 `!canCurrentTabWriteStorage()`，直接 `return false`，杜绝旧 `this.slots` 覆写 `PerpetualDuskChronicleDB_v4`。
2. **`V41PersistenceGateway.commitEnvelopeCas()` 入口第一行**：若 `!canCurrentTabWriteStorage()`，直接返回 `{ status: 'TAB_LEASE_REVOKED', errorCode: 'TAB_LEASE_REVOKED' }`，杜绝推进 `PerpetualDuskChronicleDB_v41` 的 `rev`。
3. **`visibilitychange` 监听器**：当 `!isActiveLeader()` 时，`document.hidden` 不调用 `flushToIdb`，`document.visibilityState === 'visible'` 不调用 `accrueOfflineSecondsFromClockGap` 与 `settleOfflineSecondsIntoV41V4`。
4. **`pagehide` / `beforeunload` 监听器**：当 `!isActiveLeader()` 时，关闭已被接管的旧标签页执行 **0 磁盘写入**，绝不在临关窗口时把旧内存刷回数据库。

## 5. 五大高危边界场景处理规范

### 5.1 场景一：单标签玩家笔记本合盖休眠 2 小时后唤醒（防误自锁）
- **风险**：合盖 2 小时期间定时器冻结，`localStorage` 中的 `expiresAtMs` 早已过期；唤醒瞬间若误判为租约失效自踢，会导致单标签玩家莫名被暂停。
- **解法**：唤醒或心跳检查时，只要 `latest.holderTabId === this.tabId && latest.leaseEpoch === this.currentEpoch`（说明休眠期间**没有任何其他标签页介入抢占**），主控标签直接**原位自续期**刷新 `expiresAtMs`，随后正常执行 2 小时离线挂机收益核销。

### 5.2 场景二：A → B 接管换职业入库 → A 再次接管切回（来回乒乓接管）
- **风险**：标签 1 原本停在法师页面（内存残留旧 `_domainVaultByDomain` 与旧 `ChronicleRuntime.slots`）；玩家在标签 2 接管后切换为刺客、刷出 3 件符语底材存入共享仓库并升了 2 级，随后又点回标签 1 点击「切回此标签页继续挂机」。
- **解法**：`YIELDED_SUSPENDED -> ACTIVE_LEADER` 重接管时，**严禁仅恢复 `Game.paused = false`**！必须执行完整 `rehydrateAllRuntimeFromDiskV41()`：
  1. 清空本标签内存 `_domainVaultByDomain`；
  2. 重新执行 `ChronicleRuntime.reloadFromRollingBuffersV4()` 拉取最新 `slots`、`activeSlotId`、`realms` 与 `lastLiveHeartbeatAtMs`；
  3. 重新从 `PerpetualDuskChronicleDB_v41` 加载当前 `activeSlotId` 的最新信封，重建 `V41LiveSession` 与 `SimBattleWorldV4`；
  4. 刷新全量 UI 面板（行囊、共享仓库、圣杯、技能树、舞台立绘），再重启 25fps 时钟。

### 5.3 场景三：三个及以上标签页在同一毫秒并发点击「接管」
- **风险**：标签 2 与标签 3 同时向标签 1 发送 `PREEMPT_REQUEST`。
- **解法**：
  - 支持 `navigator.locks` 时，夺锁过程放入同一个排他锁队列串行化；
  - 写入 `TabLeaseRecordV41` 时校验 `nextEpoch === currentRecord.leaseEpoch + 1`，写后立即回读校验 `readRawLeaseSync()?.holderTabId === this.tabId`；竞争落败方自动退回 `PARKED_STANDBY` 并刷新显示新胜出标签的角色摘要。

### 5.4 场景四：专家模式（Hardcore）高压战斗中途切标签接管（防强退免死套利）
- **风险**：玩家在专家模式残血（如 15% HP）遭遇首领重击前，试图通过新标签接管重置战斗波次免费回满血。
- **解法**：
  - 原主标签收到 `PREEMPT_REQUEST` 时，先将当前实时战斗帧的 `Game.combat.hero.hp`、`mana`、冷却与 `V41LiveSession` 的 `runtime.life / rng` 原值同步封存落盘；
  - 新主标签重水合后，精确继承移交帧的真实剩余生命比率与 RNG 游标，既不会在移交瞬间暴毙，也不会凭空刷满血条或改变掉落序列。

### 5.5 场景五：原主标签页崩溃或进程被强杀（无 `YIELD_ACK`）
- **解法**：
  - 若浏览器支持 `navigator.locks`，原标签崩溃瞬间浏览器内核自动释放排他锁，新标签 `0ms` 感知无主；
  - 若降级至 `localStorage` 模式，超过 `LEASE_TTL_MS (4500ms)` 或排空等待满 `HANDOVER_DRAIN_TIMEOUT_MS (800ms)` 无响应后，新标签直接以 `currentEpoch + 1` 覆写租约，并依靠双库既有的 Dual-Bank `A/B` `CRC32` / `SHA-256` 校验自动回退至崩溃前最后一次完整提交的事务点。

## 6. 模块拆分、文件预算与核心接口契约

严格遵循 `check_v4_code_hygiene.mjs`（单文件 `<= 600` 行、`<= 24 KB`，`src/core-sim/v4/**` 零 DOM 全局）：

| 文件路径 | 所属层级 | 新增/修改 | 行数预算 | 核心职责 |
| :--- | :--- | :--- | :--- | :--- |
| `src/storage-adapter/v41/tabLeaseTypesV41.ts` | Layer 2 存储适配 | **新增** | ~95 行 | 租约状态枚举、广播消息联合类型、世代写栅栏接口 `ITabLeaseFenceV41`、时间常数定义 |
| `src/storage-adapter/v41/tabLeaseCoordinatorV41.ts` | Layer 2 存储适配 | **新增** | ~280 行 | `BroadcastChannel` + `navigator.locks` + `localStorage` 三层协调器、同步写栅栏、多标签内存模拟宿主 `createSimulatedTabBusHostV41()` |
| `src/ui-shell/components/TabLeaseTakeoverModal.tsx` | Layer 4 界面组件 | **新增** | ~90 行 | 哥特暗黑风「待机接管确认弹层」与「已移交休眠帷幕」双态模态框组件（无任何底层术语暴露） |
| `src/ui-shell/controllers/v41TabLeaseUiController.ts` | Layer 4 界面控制 | **新增** | ~220 行 | 启动预检编排、排空落盘回调、双库全量重水合（`rehydrateAllFromDisk`）、时钟/音频/渲染启停控制 |
| `src/core-sim/v4/hostSession/shellRuntimeFacadeV4.ts` | Layer 1 核心门面 | 微改 (+12 行) | 保持 `< 24 KB` | 注入纯函数 `storageWriteGuard?: () => boolean`，在 `flushToIdb()` 顶部校验栅栏，并暴露 `reloadFromStorageV4()` |
| `src/ui-shell/controllers/v41SanctuaryController.ts` | Layer 4 界面控制 | 微改 (+28 行) | 保持合规 | 在 `makeGatewayForAdapter.commitEnvelopeCas` 接入写栅栏；导出重接管时的 `_domainVaultByDomain` 重置与会话重水合函数 |
| `src/ui-shell/controllers/ceremonyAndStageUiController.ts` | Layer 4 界面控制 | 微改 (+8 行) | 保持合规 | `visibilitychange` 与 `pagehide` 仅在 `isTabLeaseActiveLeader()` 为 `true` 时执行落盘与离线时长核销 |
| `src/ui-shell/index.ts` | Layer 4 启动入口 | 微改 (+15 行) | 保持合规 | 在 `ChronicleRuntime.init()` 前挂载 `bootV41TabLeaseGuard()`，按返回状态决定直通启动或停泊待机 |
| `scripts/v41/test_v41_tab_lease_preemption.mjs` | 自动化验收门禁 | **新增** | ~360 行 | 8 大并发场景（休眠自续、排空接管、僵尸拦截、乒乓共享仓库守恒、崩溃夺锁、三开风暴、降级容错）确定性回归门禁 |

### 6.1 协调器核心接口定义

```ts
export type TabLeaseLifecycleStateV41 =
  | 'BOOT_PROBING'
  | 'PARKED_STANDBY'
  | 'ACQUIRING_HANDOVER'
  | 'ACTIVE_LEADER'
  | 'DRAINING_YIELD'
  | 'YIELDED_SUSPENDED';

export type TabBusMessageV41 =
  | { readonly type: 'PREEMPT_REQUEST'; readonly requesterTabId: string; readonly nextEpoch: number; readonly sentAtMs: number }
  | { readonly type: 'YIELD_ACK'; readonly fromTabId: string; readonly acceptedEpoch: number; readonly flushedV41Rev: number; readonly flushedCrc32: string }
  | { readonly type: 'LEADER_HEARTBEAT'; readonly lease: TabLeaseRecordV41 };

export interface TabLeaseCallbacksV41 {
  /** 原主标签收到抢占时触发：冻结时钟、排空在途队列、执行最终落盘并返回最新摘要 */
  onDrainAndFlushBeforeYield(): Promise<{ readonly flushedV41Rev: number; readonly flushedCrc32: string }>;
  /** 新主标签获锁后触发：从双库全新重读名册、信封与共享仓库，完成后启动时钟 */
  onRehydrateAndResumeAsLeader(leaseEpoch: number, isInitialBoot: boolean): Promise<void>;
  /** 状态切换通知 UI 更新遮罩与顶栏徽标 */
  onStateChanged(state: TabLeaseLifecycleStateV41, activeLeaderInfo: TabLeaseRecordV41 | null): void;
  /** 心跳采样当前挂机角色摘要 */
  readCurrentHeroSummary(): TabLeaseRecordV41['activeHeroSummary'];
}
```

## 7. 交互体验与哥特视觉呈现规范

面向玩家的界面严格屏蔽 `CAS`、`Epoch`、`IndexedDB`、`BroadcastChannel` 等技术词汇，保持庇护所暗金羊皮纸沉浸质感（`#0d0b09` / `#d4af37`）：

1. **新开第二标签待机面板（`PARKED_STANDBY`）**：
   - **标题**：`🕯 庇护所编年史正在另一窗口运行`
   - **正文摘要**：动态显示原标签实时广播的角色卡片，例如：`当前征战先驱：【Lv.42 暮火刺客 · 凤凰武学】｜普通模式 · 噩梦第 3 幕（存档受单活契约保护中）`。
   - **说明提示**：`为防止多窗口同时读写导致角色等级回档或共享仓库装备覆盖，同一时刻仅允许一个活跃征战窗口。`
   - **操作按钮**：
     - 主按钮（琥珀流光 `ruin-btn-ember`）：`⚡ 在此标签页接管征战（原窗口将自动安全保存并暂停）`
     - 辅助提示：`若无需切换窗口，可直接关闭本标签页返回原挂机页面。`
2. **原标签被接管后的休眠帷幕（`YIELDED_SUSPENDED`）**：
   - 全屏半透明毛玻璃暗幕（`z-[98] bg-black/85 backdrop-blur-sm`），暂停舞台 Canvas 重绘与全部音效；
   - **标题**：`🛡 征战进度已无损移交至新标签页`
   - **正文**：`本窗口已完成最终存档封存并进入零耗电休眠态，关闭本页面不会丢失任何进度或装备。`
   - **操作按钮**：`⚡ 切回此标签页继续挂机`（点击后反向执行同一套三步排空重水合握手，随时可在多个打开的标签间无损接力）。
3. **顶栏存储徽标微提示**：
   - 在现有存储状态徽标旁附加轻量状态点：`● 单活守护`，让玩家明确知晓当前窗口拥有权威写盘权。

## 8. 自动化验收门禁与回归矩阵（`npm run test:v41-tab-lease`）

新增独立验收脚本 `scripts/v41/test_v41_tab_lease_preemption.mjs` 并并入 `package.json`，在不依赖外部真实浏览器的前提下，通过共享 `SimulatedIdbHostV41` 与内存广播总线模拟多标签页并发时序，覆盖以下 **8 项硬性断言**：

| 用例编号 | 测试场景 | 通过判据（硬断言） |
| :--- | :--- | :--- |
| **TL-01** | 单标签冷启动 + 模拟笔记本合盖休眠 2 小时后唤醒 | 首次启动直进 `ACTIVE_LEADER`；休眠 2h 后自续期成功（`epoch=1` 不变、零弹窗自锁），离线 2h 奖励精准核销 1 次 |
| **TL-02** | 标签 1 挂机中，打开标签 2 不点接管直接关闭标签 2 | 标签 2 停留在 `PARKED_STANDBY`，对 `DB_v4` 与 `DB_v41` 产生 **0 次写操作**；关闭标签 2 触发 `pagehide` 亦产生 **0 次写操作**；标签 1 全程零中断 |
| **TL-03** | 标签 1 有在途首领掉落与升级未落盘时，标签 2 点击接管 | 标签 1 先完成在途 `settle_wave_loot_v41` 与 `flushToIdb` 再发 `YIELD_ACK`；标签 2 重水合后角色等级、背包新增暗金、`rev` 与 `CRC32` 与标签 1 末帧 **100% 逐位一致** |
| **TL-04** | 僵尸标签晚到写盘注入攻击 | 标签 1 移交进入 `YIELDED_SUSPENDED` 后，人工强行调用标签 1 的 `flushToIdb()`、`v41.commitIntent()`、`visibilitychange` 与 `pagehide` -> 同步写栅栏 **100% 拦截**，双库 `rev` 与内容零变化 |
| **TL-05** | 双职业乒乓接力与共享仓库守恒（`Tab1 法师 -> Tab2 接管切刺客存底材 -> Tab1 重接管切回法师`） | 法师等级、刺客等级、刺客存入共享仓库的符语底材、双方各自钱包符文与圣杯并集 **100% 完整保留**，零回档、零同 `itemUid` 克隆 |
| **TL-06** | 专家模式（Hardcore）残血帧中途接管反作弊校验 | 标签 1 专家角色在 `32% HP` 时被标签 2 接管 -> 标签 2 重水合后生命仍为 `32% HP` 且四流 `rng` 游标连续，无法通过切标签刷满血或改命重骰 |
| **TL-07** | 标签 1 模拟崩溃失联（不回 `YIELD_ACK`）+ 三标签同时抢锁风暴 | 标签 2 在 `800ms` 超时窗口后安全夺锁恢复至最新完好 Dual-Bank 快照；`Tab 2` 与 `Tab 3` 同帧并发抢锁时严格仅 1 个晋升 `ACTIVE_LEADER`、`leaseEpoch` 严格单调递增 |
| **TL-08** | `file://` 单文件无 `navigator.locks` / 无 `BroadcastChannel` 降级与全量 21 项既有门禁回归 | 屏蔽 `navigator.locks` 与 `BroadcastChannel` 后零异常运行；既有 `check:v4-hygiene`、`test:v41-m4`、`test:v41-regression`、`vite build` 与 `build:singlefile` 全部保持 GREEN |
