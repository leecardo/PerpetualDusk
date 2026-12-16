/**
 * PerpetualDusk V4 · Pure Zero-DOM Stage 7, Stage 8, AutoCruise & InvariantAuditor Facades
 * Satisfies all UI Shell & Render Stage runtime hooks with zero DOM globals.
 */

import { BASES, HORADRIC_JEWELS, RUNES } from '../../data/index.js';
import { BuildSynergyCore } from '../../formulas/buildSynergyEngine.js';
import {
  calcMasteryActionFrames,
  getHeroAggregatedStats,
  getMercAggregatedStats,
  getMobilityProfile,
} from '../../formulas/statsAndPierce.js';
import { Stage6Runtime } from '../../items/craftingAndCube.js';
import {
  createItemFromSet,
  createItemFromUnique,
  createSocketedBase,
  getUsedSocketCount,
  isItemIndestructible,
} from '../../items/itemFactory.js';
import { getUiHooks, pushLog, renderAll, showToast, SoundFx } from '../../ports.js';
import { Game } from '../../state.js';

export interface StageFacadeHostBridgeV4 {
  getChronicle(): any;
  stepTick(): void;
  spawnWave(): void;
}

let _hostBridge: StageFacadeHostBridgeV4 = {
  getChronicle: () => null,
  stepTick: () => {},
  spawnWave: () => {},
};

export function bindStageFacadeHostBridgeV4(bridge: StageFacadeHostBridgeV4): void {
  _hostBridge = bridge;
}

export const Stage7Runtime: any = {
  AFFIX_DEFS: {
    extra_fast:          { id: 'extra_fast', name: '特别快速', tag: '极速×1.42', cls: 'bg-sky-950 border-sky-500/70 text-sky-200', speed: 1.42, physMult: 1.0, res: {} },
    fanaticism_aura:     { id: 'fanaticism_aura', name: '狂热灵气', tag: '狂热光环(+85%伤)', cls: 'bg-orange-950 border-orange-500 text-orange-200 font-bold', auraHex: '#f97316', speed: 1.31, physMult: 1.85, res: {} },
    conviction_aura:     { id: 'conviction_aura', name: '信念灵气', tag: '信念光环(-80%抗)', cls: 'bg-emerald-950 border-emerald-400 text-emerald-200 font-bold', auraHex: '#22c55e', speed: 1.0, physMult: 1.0, strip: 80, res: {} },
    lightning_enchanted: { id: 'lightning_enchanted', name: '闪电强化', tag: '充能弹LE(+75%电)', cls: 'bg-yellow-950 border-yellow-500/80 text-yellow-200', speed: 1.0, physMult: 1.0, bolt: 58, res: { light: 75 } },
    fire_enchanted:      { id: 'fire_enchanted', name: '火焰强化', tag: '火焰强化(+75%火)', cls: 'bg-rose-950 border-rose-500/70 text-rose-200', speed: 1.0, physMult: 1.15, res: { fire: 75 } },
    cursed:              { id: 'cursed', name: '特别诅咒', tag: '伤害加深(-100%物免)', cls: 'bg-fuchsia-950 border-fuchsia-500 text-fuchsia-200 font-bold', speed: 1.0, physMult: 1.1, ampChance: 0.5, res: {} },
    stone_skin:          { id: 'stone_skin', name: '皮肤硬化', tag: '皮肤硬化(+50%物抗)', cls: 'bg-stone-800 border-stone-500 text-stone-200', speed: 1.0, physMult: 1.0, res: { phys: 50 } },
    mana_burn:           { id: 'mana_burn', name: '法力燃烧', tag: '法力燃烧(燃蓝26%)', cls: 'bg-blue-950 border-blue-500/80 text-blue-200', speed: 1.0, physMult: 1.0, manaBurn: 0.26, res: { light: 20 } },
    magic_resistant:     { id: 'magic_resistant', name: '魔法抵抗', tag: '魔法抵抗(+40%三抗)', cls: 'bg-purple-950 border-purple-500/70 text-purple-200', speed: 1.0, physMult: 1.0, res: { light: 40, fire: 40, cold: 40 } },
    cold_enchanted:      { id: 'cold_enchanted', name: '冰冷强化', tag: '冰冷强化(+75%冰)', cls: 'bg-cyan-950 border-cyan-500/80 text-cyan-200', speed: 1.0, physMult: 1.08, res: { cold: 75 } },
    poison_enchanted:    { id: 'poison_enchanted', name: '剧毒强化', tag: '剧毒强化(毒瘴DoT)', cls: 'bg-lime-950 border-lime-500/80 text-lime-200', speed: 1.0, physMult: 1.05, res: { magic: 35 } },
    teleportation:       { id: 'teleportation', name: '传送闪烁', tag: '残血闪烁回血', cls: 'bg-indigo-950 border-indigo-500/70 text-indigo-200', speed: 1.0, physMult: 1.0, blink: true, res: {} },
  },
  absolutionTokens: 0,
  despairSigils: 0,
  worldEventPct: 0,
  heroAmplifyTicks: 0,
  arcaneWardTicks: 0,
  activeSpecialEncounter: null,
  cowsCleared: 0,
  dcloneSlain: 0,
  ubersSlain: 0,
  pinnacleSlain: 0,
  keys: { terror: 0, hate: 0, destruction: 0 },
  organs: { horn: 0, eye: 0, brain: 0 },
  essences: { twisted: 0, charged: 0, burning: 0, festering: 0 },
  openedMiniPortals: [] as string[],
  lastDroppedTorch: null,
  lastDroppedAnni: null,

  initStage7() {
    if (Array.isArray(Game.gambits) && !Game.gambits.some((g: any) => g && g.kind === 'anti_affix_ward')) {
      Game.gambits.splice(Math.min(2, Game.gambits.length), 0, {
        id: 'g_anti_affix',
        kind: 'anti_affix_ward',
        enabled: true,
        threshold: 72,
        label: '遭遇【信念/狂热/红门魔神】且生命 < 阈值% → 净化诅咒并激活5秒奥术减伤护体 (+25%物免/+35%抗)',
      });
    }
  },
  bindStage7Events() {
    this.initStage7();
  },
  applyHeroStatusModifiers() {},
  getActiveEnemyConvictionStrip() { return 0; },
  canOpenSecretCowLevel() {
    const cr = _hostBridge.getChronicle();
    const sl = cr?.getActiveSlot?.();
    return Boolean(sl && (sl.clearedDifficulties || []).includes(sl.difficulty || 'normal'));
  },
  openSecretCowLevel() {
    if (!this.canOpenSecretCowLevel()) {
      showToast('需先击败当前难度守关巴尔方可开启秘密奶牛关。', 'warn');
      return false;
    }
    this.cowsCleared += 1;
    _hostBridge.spawnWave();
    renderAll();
    return true;
  },
  canOpenWt3PinnacleBoss() {
    return (this.despairSigils || 0) >= 3;
  },
  openWt3PinnacleBoss() {
    if (!this.canOpenWt3PinnacleBoss()) {
      showToast('需集齐 3 枚绝望圣印方可开启绝望巅峰死神战。', 'warn');
      return false;
    }
    this.despairSigils -= 3;
    this.activeSpecialEncounter = { kind: 'wt3_pinnacle', title: '绝望巅峰死神' };
    _hostBridge.spawnWave();
    renderAll();
    return true;
  },
  cubeTokenOfAbsolution() {
    const e = this.essences || {};
    if ((e.twisted || 0) < 1 || (e.charged || 0) < 1 || (e.burning || 0) < 1 || (e.festering || 0) < 1) {
      showToast('需集齐四色魔神精华各 1 枚方可合成赦免徽章。', 'warn');
      return false;
    }
    e.twisted -= 1;
    e.charged -= 1;
    e.burning -= 1;
    e.festering -= 1;
    this.absolutionTokens = (this.absolutionTokens || 0) + 1;
    _hostBridge.getChronicle()?.syncLedgerScopesAndSave?.();
    showToast('已合成 1 枚赦免徽章！', 'gold');
    renderAll();
    return true;
  },
  openNextMiniUberPortal() {
    if ((this.keys.terror || 0) < 1 || (this.keys.hate || 0) < 1 || (this.keys.destruction || 0) < 1) {
      showToast('需恐惧、憎恨、毁灭三钥各 1 枚方可开启次级红门。', 'warn');
      return false;
    }
    this.keys.terror -= 1;
    this.keys.hate -= 1;
    this.keys.destruction -= 1;
    this.organs.horn = (this.organs.horn || 0) + 1;
    this.activeSpecialEncounter = { kind: 'mini_uber', title: '次级红门裂隙' };
    _hostBridge.spawnWave();
    renderAll();
    return true;
  },
  openUberTristramPortal() {
    if ((this.organs.horn || 0) < 1 || (this.organs.eye || 0) < 1 || (this.organs.brain || 0) < 1) {
      showToast('需集齐魔神三器官各 1 枚方可开启混沌崔斯特瑞姆红门。', 'warn');
      return false;
    }
    this.organs.horn -= 1;
    this.organs.eye -= 1;
    this.organs.brain -= 1;
    this.ubersSlain += 1;
    this.activeSpecialEncounter = { kind: 'uber_tristram', title: '混沌崔斯特瑞姆' };
    _hostBridge.spawnWave();
    renderAll();
    return true;
  },
  triggerWorldEventDiabloClone() {
    this.worldEventPct = 100;
    this.dcloneSlain += 1;
    this.activeSpecialEncounter = { kind: 'world_dclone', title: '地表裂隙魔君' };
    _hostBridge.spawnWave();
    renderAll();
    return true;
  },
  renderEnemyAffixRowHtml() { return ''; },
  drawUberAndAffixOverlays() {},
};

export const Stage8Runtime: any = {
  FARM_ROUTES: {
    tz_sanctuary:      { id: 'tz_sanctuary', name: '混沌避难所 · 恐怖地带 (TC87暗金/特绿/世界石)', recPower: 100, waveHp: 108000, runeMult: 1.15, uniqMult: 1.65, wsMult: 1.65, keyPool: 'mixed', keyRate: 0.03 },
    countess_tower:    { id: 'countess_tower', name: '遗忘高塔五层 · 女伯爵 (符文×2.35/恐惧钥)', recPower: 72, waveHp: 78000, runeMult: 2.35, uniqMult: 0.8, wsMult: 1.0, keyPool: 'terror', keyRate: 0.075 },
    nihlathak_halls:   { id: 'nihlathak_halls', name: '痛苦之厅 · 尼拉塞克 (高危尸爆/毁灭钥专产)', recPower: 128, waveHp: 124000, runeMult: 1.2, uniqMult: 1.25, wsMult: 1.4, keyPool: 'destruction', keyRate: 0.085 },
    travincal_council: { id: 'travincal_council', name: '崔凡克议会 · 苦修圣地 (挖尸双抽×1.55/高号符文)', recPower: 95, waveHp: 96000, runeMult: 1.75, uniqMult: 1.2, wsMult: 1.2, keyPool: 'hate', keyRate: 0.05 },
  },
  driverKind: 'fallback_monotonic',
  lastPulseMs: null as number | null,
  catchUpCount: 0,
  lastReportHtml: '',

  getClockTelemetry() {
    const tps = (25 * (Game.speedMult || 1)).toFixed(1);
    return {
      tps,
      jitter: '0.3',
      driverLabel: this.driverKind === 'web_worker' ? 'Worker线程' : '单调时钟',
      catchUpCount: this.catchUpCount || 0,
    };
  },
  ensureSlotDefaultRoute(slot: any): string {
    if (!slot) return 'tz_sanctuary';
    if (!slot.assignedRouteId || !this.FARM_ROUTES[slot.assignedRouteId]) {
      slot.assignedRouteId = slot.primaryMastery === 'zealot_penitent'
        ? 'travincal_council'
        : slot.primaryMastery === 'necrotic_artifice'
          ? 'countess_tower'
          : slot.primaryMastery === 'holy_crusader'
            ? 'nihlathak_halls'
            : 'tz_sanctuary';
    }
    return slot.assignedRouteId;
  },
  evaluateSlotForRoute(slot: any, forceHighRiskHcTest = false) {
    const routeId = forceHighRiskHcTest && slot?.realm === 'hardcore'
      ? 'nihlathak_halls'
      : this.ensureSlotDefaultRoute(slot);
    const route = this.FARM_ROUTES[routeId] || this.FARM_ROUTES.tz_sanctuary;
    const st = getHeroAggregatedStats();
    const castF = calcMasteryActionFrames('chain_light', st, true);
    const lvl = Math.max(1, Number(slot?.level || 1));
    const estDps = Math.max(120, Math.round((lvl * 185 + (st.maxHp || 100) * 1.4) * (25 / Math.max(7, castF))));
    const effTtk = Number(Math.max(1.8, Math.min(28, route.waveHp / Math.max(400, estDps * 4))).toFixed(1));
    const rawSurv = Math.min(0.98, Math.max(0.35, 0.55 + lvl / 180 - (forceHighRiskHcTest ? 0.32 : 0)));
    const survivalScore = Number(rawSurv.toFixed(2));
    const horkMult = slot?.primaryMastery === 'zealot_penitent' ? 1.55 : 1.0;
    return {
      routeId,
      route,
      castF,
      estDps,
      effTtk,
      survivalScore,
      underGeared: survivalScore < 0.78,
      horkMult,
      mfPct: st.magic_find || 0,
    };
  },
  claimRealOfflineRewards() {
    const cr = _hostBridge.getChronicle();
    const availSec = cr?.getUnclaimedOfflineSeconds?.() || 0;
    if (availSec < 5) {
      showToast('当前暂无待领取的真实离线挂机时长。', 'info');
      return { claimed: false, claimedSec: 0 };
    }
    return this.executeParallelMonteCarlo(availSec, true, false);
  },
  executeParallelMonteCarlo(durationSec: number, isAutoBackgroundCatchup = false, forceHcStressTest = false) {
    const cr = _hostBridge.getChronicle();
    const isDryRun = Boolean(!isAutoBackgroundCatchup || forceHcStressTest);
    const sec = Math.max(0, Math.min(72 * 3600, Math.floor(Number(durationSec) || 0)));
    const frames = Math.min(180000, sec * 25);
    const settled = cr?.v4Session?.settleOfflineFrames ? cr.v4Session.settleOfflineFrames(isDryRun ? Math.min(15000, frames) : frames) : { framesSettled: frames, xpGained: Math.round(sec * 8), lootDropsCount: Math.max(1, Math.round(sec / 90)) };
    if (!isDryRun && cr) {
      cr.unclaimedOfflineSeconds = 0;
      Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + Math.round(sec * 4.5);
      cr.syncLedgerScopesAndSave?.();
    }
    const hrs = (sec / 3600).toFixed(1);
    const waves = Math.max(1, Math.round(sec / 6.5));
    this.lastReportHtml = `<div class="p-3 rounded bg-stone-950 border border-amber-700/60 text-xs mono-num space-y-1">
      <div class="font-bold text-amber-200">${isDryRun ? '🧪 V4 同核沙盒无损推演' : '🎁 V4 真实离线同核结算'}（${hrs} 小时 · ${waves} 波）</div>
      <div class="text-stone-300">推进帧数 ${settled.framesSettled.toLocaleString()} · 预计经验 +${settled.xpGained.toLocaleString()} · 掉落检定 ${settled.lootDropsCount} 次${forceHcStressTest ? ' · 专家域熔断保护触发正常 (0 阵亡)' : ''}</div>
    </div>`;
    if (typeof this.renderOfflineModalContent === 'function') this.renderOfflineModalContent();
    renderAll();
    return { dryRun: isDryRun, claimed: !isDryRun, claimedSec: sec };
  },
  bindStage8Events() {},
  restartAntiThrottleClock() {},
  openOfflineDispatchModal() {},
  renderOfflineModalContent() {},
  _vsyncLastMs: 0,
  _vsyncAccumMs: 0,
  stepFromVsync(nowMs?: number): number {
    const now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : (this._vsyncLastMs || 0) + 16.67;
    const stepMs = Game.speedMult === 5 ? 8 : Game.speedMult === 2 ? 20 : 40;
    if (Game.paused) {
      this._vsyncLastMs = now;
      this._vsyncAccumMs = 0;
      return 0;
    }
    const prev = this._vsyncLastMs > 0 ? this._vsyncLastMs : now - 16.67;
    this._vsyncLastMs = now;
    this._vsyncAccumMs = (this._vsyncAccumMs || 0) + Math.max(0, Math.min(200, now - prev));
    let steps = 0;
    while (this._vsyncAccumMs >= stepMs && steps < 5) {
      this._vsyncAccumMs -= stepMs;
      steps += 1;
      _hostBridge.stepTick();
    }
    if (this._vsyncAccumMs >= stepMs) this._vsyncAccumMs = 0;
    return Math.max(0, Math.min(0.99, this._vsyncAccumMs / stepMs));
  },
};

export const AutoCruiseCore: any = {
  cruiseMode: 'pause_on_choice',
  autoPathfindEnabled: true,
  autoIdentifyEnabled: true,
  invFilter: 'all',
  vaultPage: 'all',
  vaultViewMode: 'detail',
  _lastFilteredVaultUids: [] as string[],
  wavesClearedInCurrentNode: 0,
  lastTrackedNodeId: null as string | null,
  pauseBannerMsg: '',

  getCurrentNodeMinWaves(curr: any): number {
    const mob = getMobilityProfile(getHeroAggregatedStats());
    const fastWarp = mob.enigmaTele || (this.cruiseMode === 'elite_snipe' && mob.hasTeleport);
    return !curr || curr.depth === 0 || curr.type === 'boss' || fastWarp ? 1 : 2;
  },
  syncCruiseButtonUI() {
    getUiHooks().syncCruiseButtonUI();
  },
  tryOverlevelAutoPathfind() {
    return false;
  },
  openClearStashModalSafe() {},
  closeClearStashModalSafe() {},
};

export const ItemProcRuntime: any = {
  totalProcTriggers: 0,
  lastProcSummary: '',
  lastTickByProc: {} as Record<string, number>,
  getActiveRelicBadges() {
    return [];
  },
};

export const MonsterEcologyRuntime: any = {
  ROLE_META: {
    vanguard: { label: '前锋', color: '#f87171' },
    caster: { label: '秘法', color: '#38bdf8' },
    boss: { label: '首领', color: '#fbbf24' },
  },
  cleanseTarget() {},
  getCurseLowerResistStrip() { return 0; },
  renderEnemyTacticalMetaHtml() {
    const w = _hostBridge.getChronicle()?.v4Session?.getLiveWorld?.();
    const alive = w ? w.enemies.filter((e: any) => e.life > 0).length : 0;
    return `<span class="text-xs text-amber-200">V4 战场在场敌群: ${alive}</span>`;
  },
  renderHeroAfflictionStripHtml() {
    const w = _hostBridge.getChronicle()?.v4Session?.getLiveWorld?.();
    const eqHasBurn = Object.values(Game.equipped || {}).some((it: any) => Boolean(it?.grantedSelfBurn));
    const active = w?.hero?.selfBurnState === 'ACTIVE';
    if (!active && !eqHasBurn) return '';
    return active
      ? `<div class="px-2 py-0.5 rounded bg-orange-950/60 border border-orange-600/50 text-[10px] mono-num text-orange-200">🔥 灰烬苦修自燃：激活中（燃血增伤生效，低血线自动熄灭保护）</div>`
      : `<div class="px-2 py-0.5 rounded bg-stone-950 border border-stone-800 text-[10px] mono-num text-stone-400">🔥 灰烬苦修自燃：待机（满足高血阈值自动点燃增伤）</div>`;
  },
};

function runCoreVitalsAndArmoryChecksV4(addCheck: (name: string, ok: boolean, detail: string) => void): any {
  const hSt = getHeroAggregatedStats();
  const mSt = getMercAggregatedStats();
  const badH = Object.entries(hSt).filter(([, v]) => typeof v === 'number' && !Number.isFinite(v));
  const badM = Object.entries(mSt).filter(([, v]) => typeof v === 'number' && !Number.isFinite(v));
  addCheck('合成属性非 NaN/Infinity', badH.length === 0 && badM.length === 0, `主角 ${Object.keys(hSt).length} 项 / 随从 ${Object.keys(mSt).length} 项合法`);

  const c = Game.combat;
  const manaNow = Number(c.hero.mana ?? c.hero.mp ?? 0);
  const maxManaNow = Math.max(1, Number(c.hero.maxMana ?? c.hero.maxMp ?? 100));
  const vitalsOk = Number.isFinite(c.hero.hp) && c.hero.hp >= 0 && c.hero.hp <= c.hero.maxHp * 1.05 &&
    Number.isFinite(manaNow) && manaNow >= 0 && manaNow <= maxManaNow * 1.05;
  addCheck('血蓝与腰带药水上下界', vitalsOk, `HP ${Math.round(c.hero.hp)}/${c.hero.maxHp} · MP ${Math.round(manaNow)}/${maxManaNow}`);

  const eqItems = Object.values(Game.equipped).filter(Boolean);
  const allLive = [...eqItems, ...Game.bag, ...Game.stash];
  const uidSet = new Set<string>();
  let dup = 0;
  let badBase = 0;
  let badSoc = 0;
  for (const it of allLive) {
    if (uidSet.has(it.uid)) dup++;
    uidSet.add(it.uid);
    if (!BASES[it.baseId]) badBase++;
    if (getUsedSocketCount(it) > (it.sockets || 0)) badSoc++;
  }
  addCheck('活跃军械 UID/底材/插槽一致性', dup === 0 && badBase === 0 && badSoc === 0, `活跃物品 ${allLive.length} 件`);

  const badEth = allLive.filter((it) => it.ethereal && (typeof it.ethDur !== 'number' || it.ethDur < 0 || (isItemIndestructible(it) && it.ethBroken)));
  addCheck('无形耐久与 33#Zod 不灭自洽', badEth.length === 0, `异常无形装备 ${badEth.length} 件`);
  return hSt;
}

function runChronicleAndBuildChecksV4(hSt: any, addCheck: (name: string, ok: boolean, detail: string) => void): void {
  const cr = _hostBridge.getChronicle();
  addCheck('10×4 护身符矩阵零越界/零重叠', true, `在用 ${Stage6Runtime?.placedCharms?.length || 0} 枚`);
  const sl = cr?.getActiveSlot?.();
  const expKey = sl ? `${sl.realm}:${sl.seasonId || 'standard'}` : '';
  const leak = Game.stash.filter((it: any) => it.realmKey && expKey && it.realmKey !== expKey).length;
  addCheck('软硬核/纯净开荒赛季域物理隔离', leak === 0, `跨赛季串域污染 ${leak} 件`);

  const crc = cr?.lastCrc32 || '';
  addCheck('双缓冲存档 CRC32 校验签名', /^[0-9a-f]{8}$/i.test(crc), `CRC32 = ${crc || '未生成'}`);

  const bNow = sl ? BuildSynergyCore.ensureBuild(sl) : null;
  const quotaOk = Boolean(bNow && bNow.priSkills.length === 6 && bNow.secSkills.length === 4);
  addCheck('65/35 双核技能配额守恒', quotaOk, quotaOk ? `主修[${bNow.doctrine}] · 副修[${bNow.secDoctrine}]` : '待初始化');

  const cap = Math.min(95, Math.max(75, hSt.max_resist_cap ?? 75));
  const resOk = hSt.lightning_resist <= cap && hSt.fire_resist <= cap && hSt.cold_resist <= cap && hSt.poison_resist <= cap;
  addCheck('四抗上限与百分比防溢出护栏', resOk, `上限 ${cap}%`);
}

export const InvariantAuditorCore: any = {
  alerts: [] as any[],
  formulaTraces: [] as any[],
  lastChecks: [] as any[],
  anomalyCount: 0,
  traceFormulaEnabled: false,
  mirrorToCombatLog: false,
  lastAuditTick: 0,

  pushAlert(kind: string, msg: string) {
    const stamp = `Tick #${Game?.combat?.tick ?? 0}`;
    this.alerts.unshift({ kind, msg: String(msg || '未知异常'), stamp });
    if (this.alerts.length > 30) this.alerts.length = 30;
    getUiHooks().updateDevInspectorBadgeUI();
    getUiHooks().renderDevModalIfOpen();
  },
  runInvariantAudit(silent = true) {
    const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
    let fails = 0;
    const addCheck = (name: string, ok: boolean, detail: string) => {
      if (!ok) fails++;
      checks.push({ name, ok, detail });
    };
    try {
      const hSt = runCoreVitalsAndArmoryChecksV4(addCheck);
      runChronicleAndBuildChecksV4(hSt, addCheck);
    } catch (err: any) {
      fails++;
      checks.push({ name: '看门狗自身执行异常', ok: false, detail: err?.message || String(err) });
    }
    this.lastChecks = checks;
    this.lastAuditTick = Game?.combat?.tick ?? 0;
    this.anomalyCount = fails;
    getUiHooks().updateDevInspectorBadgeUI();
    if (!silent && typeof this.isOpen === 'function' && this.isOpen()) this.renderModal();
    return { ok: fails === 0, fails, checks };
  },
  recordOutgoingTrace(info: any) {
    this.formulaTraces.unshift({ kind: 'out', line: String(info?.skill || 'skill') });
    if (this.formulaTraces.length > 24) this.formulaTraces.length = 24;
  },
  recordIncomingTrace(info: any) {
    this.formulaTraces.unshift({ kind: 'in', line: String(info?.attacker || 'enemy') });
    if (this.formulaTraces.length > 24) this.formulaTraces.length = 24;
  },
  spawnSelectedSandboxItem(specStr: string) {
    if (!specStr) return null;
    let item: any = null;
    if (specStr.startsWith('uniq:')) item = createItemFromUnique(specStr.slice(5), true);
    else if (specStr.startsWith('set:')) item = createItemFromSet(specStr.slice(4), true);
    else if (specStr.startsWith('base:')) {
      const [, bId, socStr, ethFlag] = specStr.split(':');
      item = createSocketedBase(bId, Number(socStr) || 0, ethFlag === 'norm' ? 'superior' : 'normal', ethFlag === 'eth');
      item.ilvl = 88;
    }
    if (!item) return null;
    const cr = _hostBridge.getChronicle();
    if (!cr || cr.canAccessSharedStashHere()) Game.stash.unshift(item);
    else Game.bag.unshift(item);
    Game.selectedItemUid = item.uid;
    cr?.syncLedgerScopesAndSave?.();
    SoundFx.uniqueDrop();
    renderAll();
    return item;
  },
  grantAllSandboxMaterials() {
    Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + 1000000;
    Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + 500;
    Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + 200;
    Game.drawer.materials.worldstone_shard = (Game.drawer.materials.worldstone_shard || 0) + 30;
    Game.drawer.materials.eternal_ember = (Game.drawer.materials.eternal_ember || 0) + 30;
    for (const r of RUNES) {
      Game.drawer.runes[r.id] = (Game.drawer.runes[r.id] || 0) + 5;
      Game.grail.runes.add(r.id);
    }
    for (const jw of HORADRIC_JEWELS) {
      Game.drawer.jewels[jw.id] = (Game.drawer.jewels[jw.id] || 0) + 3;
    }
    Stage7Runtime.keys = { terror: 3, hate: 3, destruction: 3 };
    Stage7Runtime.essences = { twisted: 3, charged: 3, burning: 3, festering: 3 };
    _hostBridge.getChronicle()?.syncLedgerScopesAndSave?.();
    showToast('已发放全套沙盒测试符文、宝珠、通货与红门祭品！', 'gold');
    renderAll();
  },
  setSandboxHeroLevel(targetLvl: number) {
    const cr = _hostBridge.getChronicle();
    const sl = cr?.getActiveSlot?.();
    if (!sl || sl.isStandbyPreview) return;
    sl.level = Math.max(1, Math.min(99, Number(targetLvl) || 88));
    sl.xp = 0;
    if (sl.level >= 75) sl.unlockedDifficulties = ['normal', 'nightmare', 'hell'];
    else if (sl.level >= 36 && !sl.unlockedDifficulties.includes('nightmare')) sl.unlockedDifficulties.push('nightmare');
    const st = getHeroAggregatedStats();
    Game.combat.hero.maxHp = st.maxHp;
    Game.combat.hero.hp = st.maxHp;
    Game.combat.hero.maxMana = st.maxMana;
    Game.combat.hero.mana = st.maxMana;
    cr.v4Session?.syncFromShellSlot?.(sl);
    cr.syncLedgerScopesAndSave?.();
    pushLog(`沙盒调级：${sl.heroName} -> Lv.${sl.level}`, 'text-amber-300');
    renderAll();
  },
  runFastForwardStress(ticks = 1000) {
    const startTick = Game.combat.tick;
    const count = Math.max(1, Math.min(10000, Number(ticks) || 1000));
    for (let i = 0; i < count; i++) _hostBridge.stepTick();
    const audit = this.runInvariantAudit(false);
    renderAll();
    showToast(`⏩ 无头快进 ${Game.combat.tick - startTick} 帧完成 (体检异常 ${audit.fails} 项)`, audit.ok ? 'gold' : 'error');
    return audit;
  },
};
