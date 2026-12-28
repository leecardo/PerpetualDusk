# 《永暮》(Perpetual Dusk) V4.8 · M06 (W09) 舞台表现集成与三画风收口验收报告

- **基线提交（M01 冻结探针）**：`2d082e1`（`docs/v4.8/M01_V48_BASELINE.json` 与 `M01_STAGE_PERF_BASELINE.json` 锚定）
- **前置提交（M05 · W08 平衡与经济定案）**：`df13857` | **当前基础版本号**：`4.7.0`（M07 · W10 统一升五源至 `4.8.0`）
- **验证环境**：Ubuntu `linux-arm64`，`Node v26.15.1`，真实无头 Chromium `148.0.7778.0`（`DPR=1`），覆盖 `1280×800`、`360×800`、`390×844` 三视口及 Web / `dist-singlefile/index.html` 双构建制品。

## 1. W09 分阶段接入与模块解耦交付总览（回应 `EXTRA-01`、`ANIM-01..03`、`ART-02`）

1. **舞台控制器独立拆解（`EXTRA-01`）**：
   - 新增 `src/render-stage/v48StageRuntimeController.ts`（`562` 行，`24,237 B`）与 `src/render-stage/v48StageVfxAndOverlays.ts`（`284` 行，`12,317 B`），联合 M02 纯状态机 `v48VisualCadenceGovernor.ts`（`439` 行，`≤450` 行）与 `v48UnifiedPopAggregator.ts`（`568` 行），把节拍驻留、分身槽位、六类飘字、受击闪白、缺图程序化回退及哥特文字预警从 `stageBridge.ts` 解耦，全部通过 `check_v4_code_hygiene.mjs` 审计。
2. **第一阶段 · 动作节拍、近战驻留、12 姿态与 6C 独立分身槽（§6.2 / §7.2 / §7.3）**：
   - 接入 `VisualActionCadenceGovernorV48`：`160ms` 接敌/回撤阻尼，`210ms` 进入 `Flurry`、`240ms` 退回 `Discrete` 迟滞窗口；`Flurry` 普通视觉拍间隔 `≥190ms`（恒 `≤5.5 拍/s`），重音技能（`slot_U / slot_T / catalysis_2B / bleed_rend_4B / hex_collapse_2C / major_gear_nova`）即时插入零吞拍，单次 `250ms` 大长帧至多推进 `1` 拍。
   - `6C` 暮影刺客基准阵位锁定 `5.82`，两具影分身分配独立槽位（`laneDelta=1/-0.48` 与 `laneDelta=2/-0.66`），撤去首具时剩余分身保持原槽不换图；切回 `6A` 自动清空分身槽并恢复远程基准 `2.05`。
   - 接入 12 组 B 类攻击姿态（含 `zealot_berserker_2h_ready/strike`、`assassin_shadow_6c_strike`、`necromancer_hex_2c_cast`、`valkyrie_ranger_shot` 等）与 10 组 C 类专属 VFX 键及程序化几何兜底。
3. **第二阶段 · 单向事实投影与六类飘字守恒（§6.1 / §6.3）**：
   - 彻底废除 `recentDmgWindow` 总伤差分反推路径（旧旁路注入实测产出 `0` 条飘字）；统一从只读 `effects.hits`、`dotTicksV47`、`vitalEventsV48` 与宿主有效治疗摄入。
   - 严格执行 `1x=200ms / 2x=240ms / 5x=300ms` 左闭右开墙钟窗口、`burst_cashout` 首笔即显 + `120ms` 原位浮点累加、治疗与付血分桶永不互抵、不同装备 `effectId` 独立分桶、桌面 `≤12` / 窄屏 `≤8` 可见上限及 `≤48 / ≤32` 待显桶上限。
   - `verify_v48_m01_browser_stage.mjs` 同夹具对比 M01 基线：回退阵型次数由周期性往返降至恒 `0`，每秒飘字创建率 `1x: 25.00/s → 5.00/s`、`2x: 50.00/s → 4.17/s`、`5x: 125.00/s → 2.92/s`。
4. **第三阶段 · 受击闪白、WebAudio 节流、25F 危险预警与四档设备预算（§6.4）**：
   - 单位受击闪白固定 `55ms` 高亮 + `110ms` 原色冷却（完整周期占空比 `55/165 = 1/3`），低动效与哥特文字档强制 `0ms`。
   - `SoundFx` 同源音效最短间隔强制 `≥95ms`（`5x` 不缩短、不补播），活跃瞬态节点按 `24 / 16 / 12 / 8` 硬封顶并在离场时排空归 `0`。
   - `syncStageBudgetsV48` 在 `notifyTick`、`pushBurstFx` 与 `paintBattleCanvasNow` 三处收尾裁剪，确保瞬态 VFX（粒子+刀弧+冲击波+新星）严格 `≤36`（桌面）/ `≤22`（窄屏）/ 低动效装饰 `=0`（功能主标识 `≤10/6`）/ 哥特文字 `=0`。
   - `25F` 熔火余烬与破免危险预警在标准、低动效及哥特文字模式 `100%` 保留且不遮挡顶栏与抽屉交互控件；哥特文字模式贴图解码请求恒 `=0`，战报流环形缓冲 `≤40` 行。

## 2. M06 验收矩阵（`T01, T06..T09, T17, T18, T20`）脚本与实测回执

| 用例 | 执行脚本 | 夹具与样本范围 | 实测关键指标与判定结果 |
| :---: | :--- | :--- | :--- |
| `T01` | `test_v48_12` & `verify_v48_m06_browser_stage_closure.mjs` | `6C` `1x/5x` 连续 `100F`；`0/1/2` 分身增删；切回 `6A`；`2C/5C/6C` 与 10 项 C 类 VFX | **PASS**：`6C` 基准 `5.82`，`160ms` 接敌后同战道距离误差 `≤0.25`，回退阵型 `0` 次；撤去 `clone_a` 后 `clone_b` 坐标恒定；`6A` 保持 `2.05` 且零残留 |
| `T06` | `test_v48_06`、`test_v48_12` & `verify_v48_m01` | `6F` 近战、`7F` 施法、`2x` `9F` 连击；`209/210/239/240ms` 边界；`5s` 连续输入 | **PASS**：`210ms→Discrete`、`209ms→Flurry`、`239ms→Flurry`、`240ms→Discrete`；`5s` 普通拍率 `≤5.5/s`，重音 `2/2` 零吞拍，空窗 `0` 空拍 |
| `T07` | `test_v48_06`、`test_v48_12` & `test_v47_10` | 六类伤害/生命事件、同帧双装备 `effectId`、四类自然 DoT、`200/240/300ms` 边界、窄屏满槽 | **PASS**：分桶无重漏，`proc_arc_bolt` 与 `proc_frost_nova` 独立显示，治疗 `+85` 与付血 `-120` 不互抵，单条取整误差 `<1`，桌面 `≤12` / 窄屏 `≤8` 成立 |
| `T08` | `test_v48_12` & `verify_v48_m06_browser_stage_closure.mjs` | 内核与真实 Chromium 双端同种子同输入 `1,500F × 7` 变体（`1x HD2D / 2x 哥特 / 5x FC8 / 关合并 / 低动效 / 故意缺图 / 关反馈` = 各 `10,500F`） | **PASS**：每逻辑帧核对事件序、命中、资源流水、生命/法力与四流 RNG，**全程一致（`firstDivergenceFrame = null`）**；负向篡改探针精确捕获第 `733` 帧；`2x_gothic` 与 `stage_off` 摄入 `0`、贴图解码 `0` |
| `T09` | `test_v48_12`、`verify_v48_m06` & `verify_v47_m06/m07` | `1,650ms` 高频受击、同源 `20ms` 音频连发、`25F` 熔火余烬标准/低动效/哥特文字、按钮命中测试 | **PASS**：闪白占空比 `0.3333 ≤ 1/3`（低动效/哥特 `0`）；同源音效实测放行间隔 `≥95ms`；`25F` 预警三模式完整保留，`btnBattle` 与 `btnToggleLowFx` `elementFromPoint` 可点无遮挡 |
| `T17` | `test_v48_12` & `verify_v48_m06_browser_stage_closure.mjs` | `1x↔5x↔2x`、暂停、后台恢复、`250ms` 大长帧、切波、变形、死亡复活、换角及 `30/60/120Hz` | **PASS**：后台恢复首帧 `dtMs=0` 无跳变，`250ms` 长帧单步仅发 `1` 拍，切波与换角后 `pendingRaw = 0`、旧环与毒雾残留 `0` |
| `T18` | `collect_v48_m01_stage_perf.mjs --phase=smoke` & `verify_v48_m06` | `4A-L / 6C-L / 7A-L / 2B-L / 5C-L / 2A-L+8A` `5x` 压力烟测 + 连续 `20` 次进出战斗与低动效/缺图反复切换 | **PASS**：20 轮切换中缺图键仅标记 `1` 次（零重试风暴），低动效装饰对象恒 `0`，瞬态 VFX `≤36`（窄屏 `≤22`），退场后 `[drainedVfx, drainedPendingRaw, drainedAudio] = [0, 0, 0]`，页面异常 `0` |
| `T20` | `test_v48_12` & `verify_v48_m06_browser_stage_closure.mjs` | 单帧过杀、直伤+爆发+自然 DoT+装备+分身+原生反击+治疗+付血+窄屏 14 保护项满槽省略 | **PASS**：过杀命中投影与怪物实扣生命误差 `≤1e-6`；窄屏满槽触发 `visuallyOmittedRaw > 0` 时未取整守恒误差 `0 ≤ 1e-6`，治疗与付血零混入伤害账本 |

## 3. §9.2 旧门禁升级兼容性与本地未跟踪对照制品索引

- **已同步升级并通过的旧套件**：`scripts/v47/test_v47_10_stage_hud.mjs`（保留 `1x 200ms` 并新增 `2x 240ms / 5x 300ms` 与 `12/8` 上限）、`scripts/v47/verify_v47_m06_browser_all_pages_and_stage.mjs`、`scripts/v47/verify_v47_m07_browser_release_evidence.mjs`、`scripts/v48/verify_v48_m01_browser_stage.mjs`（`--baseline` 原样保留，候选态校验 `recentDmgWindow` 退役与零回阵驻留）。
- **同构筑五模式连续对照帧与窄屏截图（本地未跟踪 `reports/v48/m06/`）**：
  `01_same_build_hd2d_1280x800.png`、`02_same_build_fc8_1280x800.png`、`03_same_build_lowfx_1280x800.png`、`04_same_build_missing_sprite_1280x800.png`、`05_same_build_gothic_text_1280x800.png`、`06_narrow_stage_390x844.png` 及结构化回执 `m06-stage-closure-summary.json`。
