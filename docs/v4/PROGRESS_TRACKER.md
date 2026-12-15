# PerpetualDusk V4 开发阶段任务规划与进度看板 (`PROGRESS_TRACKER.md`)

> **步数安全策略**：全流程拆分为 **10 个原子批次（`Batch 0`–`Batch 9`，覆盖 `P0`–`P5`）**，每批次严格控制在单轮工具步数预算内并落盘自动化测试门禁。当前状态：**`10/10` 批次全部完成（`ALL GREEN`, `blockersCount = 0`）**。

| 批次 | 对应阶段 | 核心任务与交付产物 | 自动化门禁 | 状态 |
| --- | --- | --- | --- | --- |
| **Batch 0** | `P0` | 反巨型代码门禁 `check_v4_code_hygiene.mjs`、核心静态契约 `contracts/*`、8 职业分片注册表（300 卡索引） | `npm run test:v4-p0` | ✅ 已完成 |
| **Batch 1** | `P1-A` | 4 流独立 RNG、SHA-256、10 时间域、`f_soft`、`65/35` 前置给点、硬软点隔离、四端隔离 CAS 双槽存储 | `npm run test:v4-p1a` | ✅ 已完成 |
| **Batch 2** | `P1-B` | 单跳转译 DAG、三阶段原量转伤、三态构筑编译器、五基础隔离与 12 步命中数学（`V4-M01..V4-M12`） | `npm run test:v4-p1b` | ✅ 已完成 |
| **Batch 3** | `P2-A` | 8 阶段 `25 FPS` 帧推进器、10 道触发门控＋四计数器、7 类契印状态机、弹道与持续物／尸体全序互斥锁 | `npm run test:v4-p2a` | ✅ 已完成 |
| **Batch 4** | `P2-B` | 4 条垂直切片原型（`1A`、`8B`、`2A`、`8A`）、极端恢复与 `15,000F` 连续／5 段切片／离线比特级一致性 | `npm run test:v4-p2b` | ✅ 已完成 |
| **Batch 5** | `P3-A` | 全部 18 主专精 × 36 条 `L/R` 分支 × 18 个 30 点觉醒分片处理器落盘与首领推进验证 | `npm run test:v4-p3a` | ✅ 已完成 |
| **Batch 6** | `P3-B` | V4 五基础底材表、有限 FP 工坊（彻底零 LP）、事务网关 `Intent->Plan->Commit`、36 纯主职普通五章全通关 | `npm run test:v4-p3b` | ✅ 已完成 |
| **Batch 7** | `P4-A` | 18 副专精、8 本职精研、56 有向双职契印（含 `7+8` 单狼特例）与首批 6 组高风险对向对照验收 | `npm run test:v4-p4a` | ✅ 已完成 |
| **Batch 8** | `P4-B` | 分片自动化矩阵验证套件 `audit_matrix_c1..c8.mjs`，`282` 跨职卡 + `18` 精研卡 = **300 卡全量实测 `passed`** | `npm run test:v4-p4b` | ✅ 已完成 |
| **Batch 9** | `P5` | `ui-shell` 预览／账本／遥测／重配弹窗／圣杯圣典双向跳转、`render-stage` 15 项新动作视觉音效、`main.ts` 一次性切换与旧核物理删除、八职业反事实消融实验、`588,929 FPS` 吞吐与极端同屏浸泡审计、全构建目标 `ALL GREEN` | `npm run audit:v4-release` | ✅ 已完成 |
