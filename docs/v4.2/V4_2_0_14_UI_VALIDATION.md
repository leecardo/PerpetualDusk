# V4.2.0.14 终局交互分片验收

日期：2026-12-18；工作树 `/home/ubuntu/projects/PerpetualDusk-worktrees/v4.2.0.14`；分支 `v4.2.0.14`；起点 `0e3ed42`（已含 `.11`），在线基线依赖 `6afd4c2`。

## 交付与边界

- `src/ui-shell/controllers/endgameUiV42.ts`：只读报价/投影与事务命令端口；五种特殊场景卡片（四秘境与独立世界事件）、指定单把补钥、每场独立确认、显式余烬代付/强召、恢复当前波、二次确认放弃、待恢复结算与仓满续领、实时首通缺口/全齐圣板、历史来源离线待领提示。
- `src/ui-shell/components/WorkshopCubeView.tsx` 与 `src/ui-shell/controllers/v41MainWorkshopController.ts`：现有终局导航挂载新面板，保留已持有圣物佩挂；普通工艺与清孔仍从符语导航进入。
- 新确认框默认聚焦取消，支持 Escape、Tab 环绕与焦点返回；提交期间锁定。余额、租约、角色、场次或缺口变化使旧确认失效，不自动切支付方式；同一弹窗重试保留操作编号。模板使用文本转义、惰性 DOMParser 与标签/属性白名单后导入节点，不直接赋值 innerHTML。
- `scripts/v42/test_v42_14_endgame_ui.mjs`：真实 Chromium、生产 CSS、1280×800 与 390×844 的报价/回执夹具验证，另测实际 dist 的导航、未接线拒绝开门及旧佩挂控件。
- `scripts/v42/mini_dom_parser_v42.mjs`：仅给旧 Node UI 完整性测试补最小惰性解析/节点导入支持；真实浏览器负责实际解析与安全用例。旧测试入口只增加导入与安装两行，不放宽断言或 500 行阈值。

本片没有绑定生产交易执行器，**不代表特殊遭遇已经可玩或 M17/M20 全链路关闭**。未绑定时只展示目录与明确禁用原因，不猜余额、不发奖、不写档。未改包版本、锁文件、schema、经济倍率、共享 live driver 或全局组合根；无新依赖。

## 已执行且通过

```sh
npm ci --offline --no-audit --no-fund
npm run typecheck
node scripts/check_v4_code_hygiene.mjs
npm run build
npm run build:singlefile
node scripts/v42/test_v42_14_endgame_ui.mjs
node scripts/v42/test_v42_11_endgame_realms.mjs
node scripts/v42/test_v42_11_recovery.mjs
node scripts/v42/test_v42_08_material_economy_and_payment.mjs
node scripts/v42/test_v42_09_waypoint_codex_ui.mjs
npm run test:v41-ui-integrity
npm run test:v41-regression
git diff --check
```

- `.14` 双视口：取消资产不变、余额/租约过期失效、圣印充足隐藏代付、提交防连击（实际只调用一次）、代付扣 6、恢复不再扣费、仓满保留权益后续领、实时缺口失效/全齐圣板、未知 ACK 同操作编号重试、单钥粉尘差额、离线历史来源/未领波数、切角清确认、恶意标签不执行、取消焦点恢复、按钮无截断与页面零横向溢出、零浏览器未处理异常。
- 实际生产产物双视口：终局/普通工艺切换、未接线不能开门、圣物佩挂控件仍可见。生产入口未使用夹具，也未对真实钱包进行秘境操作。
- `.11` 状态机/跨库恢复与 `.8` 材料支付测试通过；`.9` 路点/圣典桌面与 390px 流程通过；旧 UI 完整性与 18 专精双视口回归通过。
- 类型检查通过；卫生 272 文件、0 违例；双构建通过。保留既有 >500 kB 分包警告，单文件 9,804.33 kB / gzip 5,703.15 kB。
- 截图由 `.14` 测试生成在忽略目录 `dist/v42-14-1280.png`、`dist/v42-14-390.png`，不进入源码或正式发布素材。
- 主动 LSP 检查曾完成新模块检查，后续批次返回 outside-project/inconclusive，故最终以完整 tsc 为类型证据，不声称最终 LSP 全绿。旧工坊文件原有 innerHTML/any 辅助规则告警未扩散重构，新模块无此两类阻塞。

初次新增生产测试错误等待不存在的按钮而超时，改为等待现有选人厅/路点入口后通过；旧 Node harness 初次缺 DOMParser，补测试专用适配后通过；内联适配一度超过测试 500 行限制，移入独立测试辅助模块后卫生及回归通过。失败均未计作通过。

## `.15` 唯一接线入口

从 `src/ui-shell/controllers/endgameUiV42.ts` 导入 `bindEndgameUiPortV42`，提供 `EndgameUiPortV42`：

1. `read(): EndgameViewV42` 返回**已提交**的当前角色、租约、内核报价、场次/冻结待领、持久自选权益与离线来源投影。`scopeId` 必须包含域、槽、角色身份及存档替换世代；不能只用槽名。无资格或失租不能返回可执行状态。余烬报价由内核决定；UI 不提供自动切支付。
2. `execute(command, { scopeId, operationId })` 在宿主队列/事务内重新校验身份、租约、报价指纹、检查点与实时缺口；开门用 `.11` `openRealmEncounterV42` 并传 `expectedQuoteFingerprint`，补钥用 `.8` 原入口。不要在 UI 手改钱包或 Stage7 计数。
3. 将 `operationId` 稳定映射为跨库请求身份，同操作重试复用内容；ACK 不确定先恢复/重载后按回执返回。失败/仓满不删除权益，不重抽奖励。成功才发布新投影，异角晚到回执不影响当前界面。
4. `resume` 恢复完整检查点；`settle` 仅续交付冻结奖励；`abandon` 调已存在终态入口并返回原节点；首通 `claim_sunder` 读取实时 `getRealmSunderChoicesV42` 后调用 `claimRealmSunderV42`，全齐不传 chosenElement；`claim_offline` 接 `.12` 真实历史批次续领。原节点返回、真实战斗 tick 与 SAVING 显式上下文仍按 `.11` 验收文档完成。
5. 与 `.12/.13` 合流后补真实双库/失租/冷启动/重复 ACK 全链路；当前 UI 夹具成功不替代这些验收。

未运行全部 test:v41-*、全量平衡矩阵、真实手机或长时游玩；未提交、推送、部署或授权升版。`.15` 仍需真实持久化链路与手机实机验收。
