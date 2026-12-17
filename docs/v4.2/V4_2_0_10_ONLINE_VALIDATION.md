# V4.2.0.10 在线闭环内部稳定版验收

日期：2026-12-17。基线：`ca65a79`（集成分支父版本 `c546397`），Node `26.14.0` / npm `11.21.3`。

## 范围与修复

- 集成真实选图、五波循环、定向掉落、宿主材料与 V41 钱包跨库提交、战况展示和冷启动恢复；保留可供 `.12` 调用的逐波结算入口。
- 远征恢复接入生态前的 HP 等级/身份基线，路点仍使用模板 `hpM`。远征攻击按旧攻击周期与主角受击概率预算归一化，保留生态攻速、狙击及词缀；直击预算保留 20% 给新增词缀/DoT。普通/噩梦远征首领正抗性使用模板的 50%，负抗弱点、地狱及路点配置不变。这是本轮主线兼容校准，不是路点/终局经济的最终调校。
- 修复平衡夹具：无路点 ID 的合成节点明确使用远征；过期词缀 ID 改为正式目录 ID，未知 ID 直接报错，不再静默剥掉抗性/防御。在线经济采样逐帧等待结算，不以 XP 变化判断清波；旧离线对照使用双方同为 55 级的远征样本。
- 生命周期测试保留 M07 等级差折减，推进预算改为每难度最多 120,000 tick（80 模拟分钟）。实际新角自动推进至地狱时为 Lv.5；不将直推低等级体验视为已完成最终体验调校。
- 没有修改包版本、锁文件、存档 schema、M07 公式或卫生阈值；没有开放 `.11` 秘境/DClone 状态机或 `.12` 路点离线资格。

## 已执行且通过

```sh
npm run test:v41-m4
npm run test:v41-jewel-relic-lifecycle
npm run audit:v41-balance -- --no-write
npm run test:v41-live-loot
npm run test:v41-mf-economy
npm run test:v41-offline-claim
npm run test:v41-tab-lease
node scripts/v42/test_v42_p0_baseline.mjs
node scripts/v42/test_v42_p0_atlas_integrity.mjs
node scripts/v42/test_v42_p0_storage.mjs
node scripts/v42/test_v42_p2_waypoints_and_ecology.mjs
node scripts/v42/test_v42_p3_targeted_loot.mjs
node scripts/check_v4_code_hygiene.mjs
npx tsc --noEmit
npm run build
npm run build:singlefile
node scripts/v42/test_v42_p1_stage.mjs
node scripts/v42/test_v42_p3_targeted_loot.mjs
```

M4 会覆盖 `dist`；最后重新执行 Vite 双构建，P1/P3 又在最终 Vite 产物上通过。

- 卫生：262 文件，0 违例；图集：564 WebP / 2,977,980 B。
- M4：300/300 卡、8/8 消融、22/22 黄金向量、桌面/390px UI、0 HTTP 404。
- P2：20 图 × 三难度、六系免疫/主线保护、M07、状态固定轨迹、五波及桌面/390px 选图。新增远征 HP/攻击预算、普通/噩梦与地狱首领抗性隔离断言。
- P3：Chromium 中真实建角和选图，五次清波水位精确 +1..+5，普通波不修改冠名保底，末波有资格，金币/XP/材料实际增长；冷启动后角色标识、钱包、水位、保底、RNG、波号与轮次一致。最终 Vite 产物用例约 4,898 tick。
- 原始平衡种子 `0x20261219 / 0x20261220 / 0x20261221`：360 场景 × 3，19-B 双修/专精 64/64，战术/难度/硬核/在线离线对照通过；毕业首领极值比 4.41×，穿装英雄百波死亡率 0，所有原阈值未变。
- 额外独立种子 `42061001 / 42061002 / 42061003`：对全部 18 主专精 × 左右分支 × rare/unique/set/graduation × waves/solo_boss 的 288 场景调用 `runMultiSeedScenario`，断言原档位极值比、穿装死亡率 ≤5、无失活槽位及毕业首领击杀率 100%。最大死亡率 0；毕业清波/首领极值比 3.71× / 4.41×。
- MF：360,000 次掉落及 3,000 CRN；离线领取 5 组故障注入、租约 14 组、跨库恢复/失租/重试守恒通过。

## 边界

LSP 在本会话工作树不可用，未声称 IDE 诊断通过；已用完整 `tsc --noEmit` 检查。Vite 有既有大分包警告，单文件约 9.15 MB（gzip 约 5.22 MB）。没有做真实手机、长时游玩或 P4 全终局/离线体验验收；本报告不代表 V4.2 最终候选版。生产是否发布成功，以实际 `git push deploy main` 日志、`last-success.json`、`current` 和公网验收为准。
