# S0.2 现状、写入边界与替换顺序

基线 `886e8f7`，下表路径相对 `src/`。左列是查找入口而非方法稳定性承诺；右列为目标，不代表已有 API。Q3/4/31/33/66/107/129–136。

## 拆旧账：按消费者切换，禁止双算

|现有入口|保留与替换|必须一起验证|
|---|---|---|
|core-sim/data/index.ts、data/*.json、types.ts|保留静态导入及稳定键；构建时查重复键、悬空引用、无处理器、非法组合，失败拒绝打包；不能再靠描述猜效果|首屏、单文件离线、图鉴、模拟同一内容摘要|
|core-sim/v2/masteryRegistry.ts:291–340、plugins/eightMasteriesV2.ts|沿用职业ID，替换名称推导穿透和技能标签；旧技能槽按路线表重绑定|改中文名重放哈希不变|
|core-sim/formulas/statsAndPierce.ts:927–979、buildSynergyEngine.ts、animBreakpoints.ts|移除 getEquippedConversionElem 阈值与 getActiveDamageProfile 代算；统一来源表、转译、断点；旧 profile 只能读结果|49/50/51%连续，装备预览与命中同源|
|core-sim/v2/damageEngine.ts:31–66、keystoneMatrix.ts、combatAction.ts、oskillEngine.ts|可复用副转曲线；16格矩阵和旧基石倍率退出执行，56名称按有序对关联；外来技能走同一动作入口|同一次主副协同只产生一个登记效果|
|core-sim/combat/combatTickEngine.ts:1472–1494、1570–1602、2031–2040|保留战斗调度；撤通用旧乘区、V2二次结算与游侠延迟倍率/密度倍率，按事件命中|固定敌数换站位可改变命中，不改变单箭基数|
|core-sim/combat/chronicleKernel.ts、monsterEcology.ts、invariantAuditor.ts|保留地图、职业状态容器与不变量检查；炉温、聚气、尸体每次只由动作写；怪物输出六抗与来源键|禁用渲染同种子同状态|
|core-sim/items/itemFactory.ts:166–187、craftingAndCube.ts、inventoryRefactorEngine.ts、workshopRefactorEngine.ts|复用前后预算、空间检查；同一合法池服务掉落/打造；移除融合及LP价值|生成→穿戴→预览→入库→重载→分解闭环|
|core-sim/combat/offlineMonteCarlo.ts:34–109、237–239、555–579|分开模拟按钮与真实 claimRealOfflineRewards；替换圣杯 maxOfflineHrs 与先扣后发路径；旧幻影召唤不能作为目标导入|中断、跨槽、重复领取、分享码不造物|
|core-sim/state.ts、store.ts、ports.ts、storage-adapter/*|保留快照订阅和端口；增域级原子提交，不拼接多次 saveSlot 假装事务|跨标签竞写最多一个成功|
|ui-shell/controllers/eventRouter.ts、hudAndViewsController.ts、codexAndBuildController.ts、render-stage/stageBridge.ts|只派意图和展示投影；删 runLpFusion、旧奖励和视觉反推命中；其他入口见 UI|HUD、悬浮窗、移动端、快捷键不留旁路|

S1 先冻结旧档样本指纹及无装备、单手、双持、转伤、死亡五条旧事件轨迹（用来定位差异，不以旧伤害作金标准）。S2 以可注入时钟/RNG 的纯内核替换结算；S3–S5 分批切数据、生成和经济；S6 切所有写入口。开发期新旧仅可在隔离内存对照，V3 不得因未实现而回调旧算法。S7 从干净克隆重跑。

## 契约：一个入口、三类投影

- `Definition{id,revision,tags[],effects[],sourceKeys[]}`：ID 为稳定 ASCII 键，显示名可译。`Effect{key,scope,op,value,unit,condition,group,limit,sourceId}`。op 限 flat/inc/more/convert/grant/replace/trigger/cap；unit 限点数、百分点、比例、帧、毫秒、次数。配置百分数入核除100一次。条件是有界枚举树，禁止脚本。未知字段/负冷却/NaN/循环引用在载入时指明路径并拒绝，不静默归零。
- `Item{uid,defId,baseId,ilvl,quality,implicit[],fixed[],rolls[],fp,sockets[],durability,flags,origin,revision}`；roll 记 group/tier/rawValue/natural/locked，孔按顺序引用子UID；唯一位置为域内仓、装备、携包、暂存、嵌入或地面之一。定义不存实例可变值。跨角色方案只是引用，不可跨域。
- `Intent{domain,slot,expectedRev,commandId,kind,args}` → 校验域、存活、安全状态、版本、能力、所有权、费用、容量 → 在只读快照上计划 `Plan{preconditions,costRange,deltas,risks,reasons}` → 确认后复验并原子提交。预览不消耗随机数、不写历史、不解锁。失败返回 `STALE/DOMAIN/OCCUPIED/ILLEGAL/COST/FULL/UNSAFE/IO` + 字段、需要/现有；不得部分应用。
- `compile(snapshot,contentRev)` 生成不可变来源账、动作表、目标约束；缓存键含域/槽/角色/物品/方案/地图/规则版本，临时状态另按事件读。`step(state,intent,clock,rng)` 返回新状态与有序事件；战斗、预览、离线、测试调用同核，预览用副本。结算后才发渲染、分账及仓储投影，UI 既不写血量也不抽掉落。
- `Event{seq,frame,root,parent,depth,actor,owner,target,action,kind,tags,sourceIds,raw[6],converted[6],effective[6],paid,flags}`；非伤害事件省向量。actor 是实际单位，owner 是收益归属。每局 seq 递增，根无父。战斗/掉落/工坊用隔离随机流，固定算法版本、种子和游标；建议 xorshift32 非零种，移位13/17/5，逐步无符号32位，输出除2^32；同帧按阶段、单位ID、创建序排，禁止依赖对象遍历或本地化排序。特效不耗逻辑流。

## 存档协议与恢复

1. `storage-adapter/indexedDbAdapter.ts` 旧库 `PerpetualDuskChronicleDB_v2` 不升级；新库 `PerpetualDuskChronicleDB_v3`。文件、小游戏、浏览器缓存、自动备份、导入导出均使用 `pd:v3:<account>:<normal|expert>` 前缀或等价独立目录。旧档入口只允许显式只读导出；首次选择解释新开档。内存适配器明确提示不持久化，不能假报成功。
2. 域快照 `{schema,contentRev,domain,rev,account,slots,ledger,claim,clock,rng,checksum}`；account 按 Q130 存共享资产和已领奖键，slots 保存角色进度、战斗、授权、方案和携包。专家角色死亡冻结角色与佩戴、随身资产，保留域仓；不可借方案抽回遗产。校验规范化UTF-8 JSON（对象键排序、数组保序、排除 checksum）的 SHA-256，校验非防作弊。
3. IDB 同一 readwrite 事务比较 rev、写域快照和上一有效版本；文件用单写锁、临时写并校验再替换，不能原子替换的平台双槽校验后切指针。无可靠互斥时第二实例只读。存储失败保留旧指针和未确认提示；回读校验失败只读展示备份恢复选项，不自动回空档。拒绝未来 schema，旧 V3 小版本只在副本迁移并校验后切换；定义消失先隔离并阻止结算，不吞物。
4. 导入整档仅到隔离预览，拒跨域、重复 UID、负资产、环形嵌入、越级点数、越界时间和未知规则；只可确认替换而非合并，先备份并保持领取水位不倒退。离线批次见自动化，写入与收益共用同一 rev。回滚应用时不降级写新档。

## 删除验收

对 `src`、`scripts`、运行时帮助和构建产物检索 `runLpFusion|legendaryPotential|\blp\b|传奇潜能|传奇潜力|融合祭坛|maxOfflineHrs`（忽略大小写）。逐条分类，不把无关缩写当机制；清掉 affixes.json、状态、神恩、地图、苦痛、保底、过滤评分、工坊、tooltip、视觉、旧分享与测试依赖。历史文档仅作历史说明，不进入游戏帮助。再造含废字段的 V3 输入必须失败；旧库字节不变。双写故障注入：rev7 两槽争同 UID→一个 rev8，另一个 STALE；写新快照中断→重启只见完整7或8；篡改校验→只读恢复；取消预览→所有游标与版本均不变。
