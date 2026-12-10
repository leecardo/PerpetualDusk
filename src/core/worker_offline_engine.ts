/**
 * 环节 08：Web Worker 独立防节流后台逻辑时钟与多存档槽并行离线蒙特卡洛推演无头引擎
 * Zero-UI Headless Core Module (`src/core/worker_offline_engine.ts`)
 *
 * 核心架构与还原：
 * 1. 防浏览器切后台节流双轨时钟（Anti-Throttle Worker Heartbeat & Spiral-of-Death Guard）：
 *    - 提供零外部依赖的 Dedicated Web Worker 内联脚本源码生成器（`buildWorkerClockScriptSource`），在独立线程以 40ms/speedMult 发送单调时钟脉冲，规避主线程 rAF 挂起与常规后台节流。
 *    - `FixedStepAccumulator` 固定步长累加器：
 *      * 微抖动区间（`elapsedMs <= spiralCutoffMs`，默认 3000ms = 75 Ticks）：逐帧精确补齐逻辑帧，保证 25fps 施法断点、FHR 硬直与破免状态 100% 确定性；
 *      * 长时间后台休眠/切标签页（`elapsedMs > spiralCutoffMs`）：自动触发螺旋死亡熔断（Spiral-of-Death Cutoff），将超时段无缝移交至 O(1)+分层抽样的多角色并行蒙特卡洛管线，杜绝主线程同步追几十万帧卡死。
 * 2. 多角色存档槽并行驻守派遣（Multi-Slot Parallel Farm Dispatch）：
 *    - 每个未陨落角色存档槽可独立指派驻守路线（混沌避难所恐怖地带 / 遗忘高塔女伯爵 / 尼拉塞克毁灭钥神殿 / 崔凡克议会挖尸农场）。
 *    - 严格遵守软核（`softcore:<season>`）与专家级（`hardcore:<season>`）物理分区隔离：各角色离线产出的符文、粉尘、世界石碎片、红门三钥与带 LP 暗金装备分别汇入各自所属分区的公共大箱子，绝不跨界串库；已载入英灵殿的陨落 HC 角色自动跳过（0 波次）。
 * 3. 70/30 双专精离线特权与专家级（HC）【离线零冤死安全熔断（HC Safe-Bailout Invariant）】：
 *    - 苦修狂战（`zealot_penitent`）驻守崔凡克或任意路线时，激活【圣物搜刮（Find Item）】无视 NoDrop 二次抽取特权（有效掉落倍率 ×1.55）；死灵构装（`necrotic_artifice`）携带持久化钢铁石魔提升前排生存系数。
 *    - 当角色生存安全度 `survivalScore < 0.78` 遭遇高危词缀尖刺时：软核角色（SC）计入跑尸耗时惩罚（拉长单波 TTK），而专家级角色（HC）严格触发 Gambit 紧急回城卷轴熔断（保留已获保险匣战利品并退回罗格营地安全待命），绝不在离线无监管黑盒中判死 HC 角色！
 */

export const BASE_TICK_INTERVAL_MS = 40; // 25fps 暗黑2标准逻辑帧 (40ms)
export const DEFAULT_SPIRAL_CUTOFF_MS = 3000; // 超过 3 秒（75 帧）自动转入蒙特卡洛快进结算
export const DEFAULT_MAX_OFFLINE_HOURS = 12;

export type ClockDriverKind = 'web_worker' | 'fallback_monotonic';

export type WorkerClockCommand =
  | { type: 'START'; intervalMs: number }
  | { type: 'SET_INTERVAL'; intervalMs: number }
  | { type: 'STOP' };

export interface WorkerClockPulseMessage {
  type: 'PULSE';
  seq: number;
  workerNowMs: number;
}

/**
 * 生成可封装进 `Blob(['...'], { type: 'application/javascript' })` 的内联 Web Worker 时钟源码。
 * 纯标准 ES 语法，零外部依赖，可在浏览器与现代运行时中直接拉起独立后台计时线程。
 */
export function buildWorkerClockScriptSource(): string {
  return [
    'let timerId = null;',
    'let seq = 0;',
    'let intervalMs = 40;',
    'function startTimer(ms) {',
    '  if (timerId !== null) clearInterval(timerId);',
    '  intervalMs = Math.max(8, ms | 0);',
    '  timerId = setInterval(() => {',
    '    seq += 1;',
    '    self.postMessage({ type: "PULSE", seq, workerNowMs: performance.now() });',
    '  }, intervalMs);',
    '}',
    'self.onmessage = (ev) => {',
    '  const msg = ev.data || {};',
    '  if (msg.type === "START" || msg.type === "SET_INTERVAL") {',
    '    startTimer(msg.intervalMs || 40);',
    '  } else if (msg.type === "STOP") {',
    '    if (timerId !== null) { clearInterval(timerId); timerId = null; }',
    '  }',
    '};',
  ].join('\n');
}

export interface ClockStepPlan {
  /** 本次需要逐帧精确执行的 25fps Tick 数量 */
  exactTicksToRun: number;
  /** 若触发螺旋死亡熔断，需移交蒙特卡洛管线快速推演的等效真实秒数（0 表示未触发） */
  offlineCatchUpSeconds: number;
  /** 是否触发了后台长休眠熔断保护 */
  triggeredSpiralGuard: boolean;
  /** 累加器剩余未满一帧的亚帧毫秒数（用于计算表现层插值 alpha = remainderMs / stepMs） */
  remainderMs: number;
  /** 亚帧渲染插值系数 [0, 1) */
  interpolationAlpha: number;
}

export interface ClockTelemetrySnapshot {
  driver: ClockDriverKind;
  speedMultiplier: number;
  measuredTicksPerSec: number;
  avgJitterMs: number;
  totalExactTicks: number;
  totalCatchUpEvents: number;
}

/**
 * 固定时间步长累加器 + 螺旋死亡保护（Spiral-of-Death Guard）+ 实时帧率抖动遥测
 */
export class FixedStepAccumulator {
  private lastTimestampMs: number | null;
  private accumulatorMs: number;
  private speedMultiplier: number;
  private readonly spiralCutoffMs: number;
  private driver: ClockDriverKind;
  private totalExactTicks: number;
  private totalCatchUpEvents: number;
  private recentPulseJitterMs: number[];
  private tickWindow: Array<{ atMs: number; ticks: number }>;

  constructor(
    speedMultiplier = 1,
    spiralCutoffMs = DEFAULT_SPIRAL_CUTOFF_MS,
    driver: ClockDriverKind = 'web_worker'
  ) {
    this.lastTimestampMs = null;
    this.accumulatorMs = 0;
    this.speedMultiplier = Math.max(1, speedMultiplier);
    this.spiralCutoffMs = Math.max(400, spiralCutoffMs);
    this.driver = driver;
    this.totalExactTicks = 0;
    this.totalCatchUpEvents = 0;
    this.recentPulseJitterMs = [];
    this.tickWindow = [];
  }

  public setSpeedMultiplier(speed: number): void {
    this.speedMultiplier = Math.max(1, Math.min(10, speed));
  }

  public setDriver(driver: ClockDriverKind): void {
    this.driver = driver;
  }

  public resetAnchor(nowMs: number): void {
    this.lastTimestampMs = nowMs;
    this.accumulatorMs = 0;
  }

  /**
   * 输入当前单调时间戳（`performance.now()`），计算本拍应执行的精确帧数或离线快进秒数
   */
  public consumeElapsed(nowMs: number, paused = false): ClockStepPlan {
    const effectiveStepMs = BASE_TICK_INTERVAL_MS / this.speedMultiplier;

    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = nowMs;
      return {
        exactTicksToRun: 0,
        offlineCatchUpSeconds: 0,
        triggeredSpiralGuard: false,
        remainderMs: 0,
        interpolationAlpha: 0,
      };
    }

    const rawDeltaMs = Math.max(0, nowMs - this.lastTimestampMs);
    this.lastTimestampMs = nowMs;

    if (paused) {
      this.accumulatorMs = 0;
      return {
        exactTicksToRun: 0,
        offlineCatchUpSeconds: 0,
        triggeredSpiralGuard: false,
        remainderMs: 0,
        interpolationAlpha: 0,
      };
    }

    // 记录与理想脉冲间隔的抖动偏差
    const jitter = Math.abs(rawDeltaMs - effectiveStepMs);
    if (rawDeltaMs <= this.spiralCutoffMs) {
      this.recentPulseJitterMs.push(jitter);
      if (this.recentPulseJitterMs.length > 40) {
        this.recentPulseJitterMs.shift();
      }
    }

    // 超过熔断阈值（如后台挂起数分钟后恢复）：直接转交蒙特卡洛快进管线，保护主线程不卡死
    if (rawDeltaMs > this.spiralCutoffMs) {
      this.totalCatchUpEvents += 1;
      this.accumulatorMs = 0;
      return {
        exactTicksToRun: 0,
        offlineCatchUpSeconds: Number((rawDeltaMs / 1000).toFixed(3)),
        triggeredSpiralGuard: true,
        remainderMs: 0,
        interpolationAlpha: 0,
      };
    }

    this.accumulatorMs += rawDeltaMs;
    const exactTicks = Math.floor(this.accumulatorMs / effectiveStepMs);
    this.accumulatorMs -= exactTicks * effectiveStepMs;
    this.totalExactTicks += exactTicks;

    if (exactTicks > 0) {
      this.tickWindow.push({ atMs: nowMs, ticks: exactTicks });
    }
    const cutoffWindow = nowMs - 2000;
    while (this.tickWindow.length > 0 && this.tickWindow[0]!.atMs < cutoffWindow) {
      this.tickWindow.shift();
    }

    return {
      exactTicksToRun: exactTicks,
      offlineCatchUpSeconds: 0,
      triggeredSpiralGuard: false,
      remainderMs: Number(this.accumulatorMs.toFixed(3)),
      interpolationAlpha: Number(
        Math.min(0.999, Math.max(0, this.accumulatorMs / effectiveStepMs)).toFixed(3)
      ),
    };
  }

  public getTelemetry(nowMs: number): ClockTelemetrySnapshot {
    const cutoffWindow = nowMs - 2000;
    while (this.tickWindow.length > 0 && this.tickWindow[0]!.atMs < cutoffWindow) {
      this.tickWindow.shift();
    }
    const sumTicks = this.tickWindow.reduce((acc, x) => acc + x.ticks, 0);
    const spanMs =
      this.tickWindow.length >= 2
        ? Math.max(250, nowMs - this.tickWindow[0]!.atMs)
        : 1000;
    const tps =
      this.tickWindow.length >= 2
        ? Number(((sumTicks * 1000) / spanMs).toFixed(1))
        : 25 * this.speedMultiplier;

    const avgJitter =
      this.recentPulseJitterMs.length > 0
        ? Number(
            (
              this.recentPulseJitterMs.reduce((a, b) => a + b, 0) /
              this.recentPulseJitterMs.length
            ).toFixed(2)
          )
        : 0;

    return {
      driver: this.driver,
      speedMultiplier: this.speedMultiplier,
      measuredTicksPerSec: tps,
      avgJitterMs: avgJitter,
      totalExactTicks: this.totalExactTicks,
      totalCatchUpEvents: this.totalCatchUpEvents,
    };
  }
}

// ============================================================================
// 多角色存档槽并行驻守农场与离线蒙特卡洛推演引擎
// ============================================================================

export type OfflineFarmRouteId =
  | 'tz_sanctuary'
  | 'countess_tower'
  | 'nihlathak_halls'
  | 'travincal_council';

export type RealmMode = 'softcore' | 'hardcore';

export type MasteryId =
  | 'storm_sorcery'
  | 'necrotic_artifice'
  | 'horadric_arcanist'
  | 'zealot_penitent'
  | 'holy_crusader'
  | 'shadow_assassin';

export interface OfflineFarmRouteSpec {
  routeId: OfflineFarmRouteId;
  nameZh: string;
  recommendedPowerScore: number;
  monsterWaveHp: number;
  runeDropMult: number;
  uniqueDropMult: number;
  lpChanceBonus: number;
  worldstoneChanceMult: number;
  primaryKeyPool: 'terror' | 'hate' | 'destruction' | 'mixed';
  keyDropBaseChance: number;
}

export const OFFLINE_FARM_ROUTES: Record<OfflineFarmRouteId, OfflineFarmRouteSpec> = {
  tz_sanctuary: {
    routeId: 'tz_sanctuary',
    nameZh: '混沌避难所 · 恐怖地带 (TC87暗金/LP与世界石)',
    recommendedPowerScore: 100,
    monsterWaveHp: 42000,
    runeDropMult: 1.15,
    uniqueDropMult: 1.85,
    lpChanceBonus: 0.22,
    worldstoneChanceMult: 1.75,
    primaryKeyPool: 'mixed',
    keyDropBaseChance: 0.035,
  },
  countess_tower: {
    routeId: 'countess_tower',
    nameZh: '遗忘高塔第五层 · 女伯爵秘藏 (高频符文与恐惧/憎恨钥)',
    recommendedPowerScore: 72,
    monsterWaveHp: 28000,
    runeDropMult: 2.35,
    uniqueDropMult: 0.85,
    lpChanceBonus: 0.08,
    worldstoneChanceMult: 1.0,
    primaryKeyPool: 'terror',
    keyDropBaseChance: 0.085,
  },
  nihlathak_halls: {
    routeId: 'nihlathak_halls',
    nameZh: '痛苦之厅 · 尼拉塞克神殿 (高危尸爆 · 毁灭之钥专产)',
    recommendedPowerScore: 128,
    monsterWaveHp: 48000,
    runeDropMult: 1.25,
    uniqueDropMult: 1.3,
    lpChanceBonus: 0.16,
    worldstoneChanceMult: 1.45,
    primaryKeyPool: 'destruction',
    keyDropBaseChance: 0.095,
  },
  travincal_council: {
    routeId: 'travincal_council',
    nameZh: '崔凡克议会 · 苦修挖尸圣地 (高号符文与手工粉尘爆发)',
    recommendedPowerScore: 95,
    monsterWaveHp: 37000,
    runeDropMult: 1.75,
    uniqueDropMult: 1.25,
    lpChanceBonus: 0.12,
    worldstoneChanceMult: 1.2,
    primaryKeyPool: 'hate',
    keyDropBaseChance: 0.055,
  },
};

export interface OfflineSlotInput {
  slotId: string;
  heroName: string;
  level: number;
  realm: RealmMode;
  seasonId: string;
  isFallenHardcore: boolean;
  primaryMastery: MasteryId;
  secondaryMastery: MasteryId;
  assignedRouteId: OfflineFarmRouteId;
  castFrames: number;            // 25fps 施法动作总帧数 (例如 8 帧..13 帧)
  plusSkillsTotal: number;       // +全技能与专精技能总和
  hasSunderCharm: boolean;
  enemyLightResPiercePct: number;
  effectiveHp: number;           // 角色有效生命上限 (如 1400..2600)
  uncappedLightningResPct: number; // 未截断堆叠抗性 (如 135%)
  damageReducedPct: number;      // 物免百分比 (0..50)
  magicFindPct: number;
  hasIronGolem: boolean;
  gambitEvacuateThresholdPct: number; // Gambit 紧急回城阈值 (如 25..45%)
}

export interface SlotCombatEvaluation {
  estimatedDps: number;
  survivalScore: number;         // [0.15 .. 1.35]，< 0.78 视为越级高压危险态
  horkLootMultiplier: number;    // 苦修狂战 Find Item 无视 NoDrop 乘区 (1.55x vs 1.0x)
  rawClearTimeSec: number;
  effectiveClearTimeSec: number; // 软核计入跑尸惩罚后的实际平均单波耗时
  scCorpseRunsTriggered: boolean;
  hcEmergencyBailoutLikely: boolean;
}

export interface RealmAggregatedLoot {
  realmKey: string;              // 'softcore:standard' | 'hardcore:standard'
  realm: RealmMode;
  arcaneDust: number;
  blacksmithShards: number;
  worldstoneShards: number;
  eternalEmbers: number;
  runesByOrder: Record<number, number>; // runeOrder (6..31) -> count
  totalRunesCount: number;
  highRunesCount: number;        // >= 23# Mal
  unidentifiedUniquesCount: number;
  lpUniquesCount: number;
  keysGained: { terror: number; hate: number; destruction: number };
}

export interface SlotOfflineReport {
  slotId: string;
  heroName: string;
  realm: RealmMode;
  realmKey: string;
  routeId: OfflineFarmRouteId;
  routeNameZh: string;
  skippedAsFallen: boolean;
  simulatedSeconds: number;
  activeFarmingSeconds: number;
  wavesCleared: number;
  evaluation: SlotCombatEvaluation;
  hcBailoutTriggered: boolean;
  hcBailoutAtSecond?: number;
  hcBailoutReason?: string;
  runesFound: number;
  highRunesFound: number;
  uniquesFound: number;
  lpUniquesFound: number;
  keysFound: { terror: number; hate: number; destruction: number };
  dustFound: number;
  shardsFound: number;
  worldstoneFound: number;
}

export interface MultiSlotOfflineSummary {
  requestedDurationSec: number;
  cappedDurationSec: number;
  slotReports: SlotOfflineReport[];
  realmTotals: Record<string, RealmAggregatedLoot>;
}

/** 确定性 xorshift32 伪随机数生成器 */
export class OfflineMonteCarloRng {
  private state: number;

  constructor(seed: number) {
    this.state = (seed | 0) !== 0 ? (seed | 0) : 0x5f3759df;
  }

  public nextUint32(): number {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x;
    return x >>> 0;
  }

  public nextFloat(): number {
    return this.nextUint32() / 4294967296;
  }

  public nextInt(minInclusive: number, maxInclusive: number): number {
    if (maxInclusive <= minInclusive) return minInclusive;
    return minInclusive + (this.nextUint32() % (maxInclusive - minInclusive + 1));
  }
}

/**
 * 评估单个角色存档槽在指定驻守农场路线下的 25fps 帧级等效 DPS、生存安全度与双专精特权倍率
 */
export function evaluateSlotOfflineCombatModel(
  slot: OfflineSlotInput
): SlotCombatEvaluation {
  const route = OFFLINE_FARM_ROUTES[slot.assignedRouteId];
  const safeFrames = Math.max(7, Math.min(25, slot.castFrames));
  const castsPerSec = 25 / safeFrames;

  // 技能等级、破免与穿透系数
  const skillFactor = 1 + (20 + Math.max(0, slot.plusSkillsTotal)) * 0.22;
  const pierceFactor =
    (slot.hasSunderCharm ? 1.24 : 0.88) *
    (1 + Math.min(85, Math.max(0, slot.enemyLightResPiercePct)) * 0.008);
  const arcanistBonus = slot.primaryMastery === 'horadric_arcanist' ? 1.12 : slot.primaryMastery === 'shadow_assassin' ? 1.16 : slot.primaryMastery === 'holy_crusader' ? 1.14 : 1.0;

  const estimatedDps = Math.round(1820 * skillFactor * castsPerSec * pierceFactor * arcanistBonus);
  const rawClearTimeSec = Number(
    Math.max(2.1, route.monsterWaveHp / Math.max(900, estimatedDps)).toFixed(2)
  );

  // 生存安全度评估：综合 EHP、溢出抗性（防信念电鬼/尸爆）、物免、钢铁石魔前排与 Gambit 保命阈值
  const ehpPower =
    (slot.effectiveHp / 1550) *
    (1 + Math.min(50, Math.max(0, slot.damageReducedPct)) * 0.011);
  const overcapBonus = Math.max(-0.35, Math.min(0.35, (slot.uncappedLightningResPct - 55) * 0.004));
  const golemShield = slot.primaryMastery === 'holy_crusader' ? 0.24 : slot.primaryMastery === 'shadow_assassin' ? 0.2 : (slot.hasIronGolem || slot.primaryMastery === 'necrotic_artifice' ? 0.16 : 0);
  const gambitSafety = slot.gambitEvacuateThresholdPct >= 30 ? 0.1 : 0;

  const rawPowerScore = (ehpPower + overcapBonus + golemShield + gambitSafety) * 100;
  const survivalScore = Number(
    Math.max(0.18, Math.min(1.35, rawPowerScore / route.recommendedPowerScore)).toFixed(3)
  );

  // 苦修狂战特权：圣物搜刮（Find Item）无视 NoDrop 二次抽 TC（在崔凡克议会达 1.55x，常规地图 1.38x）
  const horkLootMultiplier =
    slot.primaryMastery === 'zealot_penitent'
      ? slot.assignedRouteId === 'travincal_council'
        ? 1.55
        : 1.38
      : 1.0;

  // 若生存系数 < 0.78：软核角色产生阵亡跑尸时间损耗；专家级角色将面临高危熔断检定
  const underGeared = survivalScore < 0.78;
  const scPenaltyMult =
    slot.realm === 'softcore' && underGeared
      ? 1 + (0.82 - survivalScore) * 0.95
      : 1.0;

  return {
    estimatedDps,
    survivalScore,
    horkLootMultiplier,
    rawClearTimeSec,
    effectiveClearTimeSec: Number((rawClearTimeSec * scPenaltyMult).toFixed(2)),
    scCorpseRunsTriggered: slot.realm === 'softcore' && underGeared,
    hcEmergencyBailoutLikely: slot.realm === 'hardcore' && underGeared,
  };
}

function createEmptyRealmLoot(realmKey: string, realm: RealmMode): RealmAggregatedLoot {
  return {
    realmKey,
    realm,
    arcaneDust: 0,
    blacksmithShards: 0,
    worldstoneShards: 0,
    eternalEmbers: 0,
    runesByOrder: {},
    totalRunesCount: 0,
    highRunesCount: 0,
    unidentifiedUniquesCount: 0,
    lpUniquesCount: 0,
    keysGained: { terror: 0, hate: 0, destruction: 0 },
  };
}

const RUNE_SAMPLE_TABLE: Array<{ order: number; weight: number }> = [
  { order: 7, weight: 24 },
  { order: 8, weight: 26 },
  { order: 9, weight: 20 },
  { order: 10, weight: 20 },
  { order: 11, weight: 16 },
  { order: 12, weight: 14 },
  { order: 15, weight: 11 },
  { order: 23, weight: 3.8 },
  { order: 24, weight: 2.9 },
  { order: 29, weight: 1.35 },
  { order: 30, weight: 0.95 },
  { order: 31, weight: 0.75 },
];

function pickWeightedRuneOrder(rng: OfflineMonteCarloRng): number {
  const total = RUNE_SAMPLE_TABLE.reduce((acc, r) => acc + r.weight, 0);
  let roll = rng.nextFloat() * total;
  for (const row of RUNE_SAMPLE_TABLE) {
    if (roll < row.weight) return row.order;
    roll -= row.weight;
  }
  return 8;
}

/**
 * 执行多角色存档槽并行离线蒙特卡洛推演（O(1) 期望折算 + 上限 360 步分层稀有长尾抽样）
 */
export function runMultiSlotOfflineMonteCarlo(
  slots: OfflineSlotInput[],
  requestedDurationSec: number,
  seed: number,
  maxOfflineHours = DEFAULT_MAX_OFFLINE_HOURS
): MultiSlotOfflineSummary {
  const maxSec = Math.max(60, maxOfflineHours * 3600);
  const cappedDurationSec = Math.max(0, Math.min(requestedDurationSec, maxSec));
  const rng = new OfflineMonteCarloRng(seed);

  const realmTotals: Record<string, RealmAggregatedLoot> = {};
  const slotReports: SlotOfflineReport[] = [];

  for (const slot of slots) {
    const realmKey = `${slot.realm}:${slot.seasonId || 'standard'}`;
    if (!realmTotals[realmKey]) {
      realmTotals[realmKey] = createEmptyRealmLoot(realmKey, slot.realm);
    }
    const route = OFFLINE_FARM_ROUTES[slot.assignedRouteId];
    const evaluation = evaluateSlotOfflineCombatModel(slot);

    // 已陨落封存英灵殿的专家级角色严禁参与后台挂机产出
    if (slot.isFallenHardcore || cappedDurationSec <= 0) {
      slotReports.push({
        slotId: slot.slotId,
        heroName: slot.heroName,
        realm: slot.realm,
        realmKey,
        routeId: slot.assignedRouteId,
        routeNameZh: route.nameZh,
        skippedAsFallen: slot.isFallenHardcore,
        simulatedSeconds: cappedDurationSec,
        activeFarmingSeconds: 0,
        wavesCleared: 0,
        evaluation,
        hcBailoutTriggered: false,
        runesFound: 0,
        highRunesFound: 0,
        uniquesFound: 0,
        lpUniquesFound: 0,
        keysFound: { terror: 0, hate: 0, destruction: 0 },
        dustFound: 0,
        shardsFound: 0,
        worldstoneFound: 0,
      });
      continue;
    }

    // 专家级（HC）离线零冤死熔断检定：若越级强刷高危图，模拟遭遇信念电鬼/尸爆尖刺时触发 Gambit 紧急捏卷轴回城
    let activeFarmingSeconds = cappedDurationSec;
    let hcBailoutTriggered = false;
    let hcBailoutAtSecond: number | undefined;
    let hcBailoutReason: string | undefined;

    if (slot.realm === 'hardcore' && evaluation.survivalScore < 0.78) {
      // 生存分越低，越早触发紧急回城保命（保留此前已刷到的全部收益，角色 0 死亡退回营地）
      const safeFraction = Math.max(0.18, Math.min(0.72, evaluation.survivalScore * 0.85));
      const jitterFrac = 0.88 + rng.nextFloat() * 0.2;
      activeFarmingSeconds = Math.max(
        60,
        Math.min(cappedDurationSec, Math.round(cappedDurationSec * safeFraction * jitterFrac))
      );
      if (activeFarmingSeconds < cappedDurationSec) {
        hcBailoutTriggered = true;
        hcBailoutAtSecond = activeFarmingSeconds;
        hcBailoutReason = `离线第 ${Math.round(activeFarmingSeconds / 60)} 分钟遭遇极危【信念+闪电强化】精英尖刺（生存系数 ${evaluation.survivalScore} < 0.78），Gambit 自动捏碎回城卷轴安全撤回罗格营地待命（角色毫发无损）`;
      }
    }

    const wavesCleared = Math.max(
      1,
      Math.floor(activeFarmingSeconds / evaluation.effectiveClearTimeSec)
    );

    // D2 1.10+ 暗金有效 MF 递减公式：effMf = floor(MF * 250 / (MF + 250))
    const mf = Math.max(0, slot.magicFindPct);
    const effUniqueMfMult = 1 + Math.floor((mf * 250) / (mf + 250)) / 100;

    // 分层蒙特卡洛步进（最多 360 个分层桶，每个桶代表 batchScale 波清场）
    const sampleBuckets = Math.min(360, wavesCleared);
    const batchScale = wavesCleared / sampleBuckets;

    let runesFound = 0;
    let highRunesFound = 0;
    let uniquesFound = 0;
    let lpUniquesFound = 0;
    let worldstoneFound = 0;
    const keysFound = { terror: 0, hate: 0, destruction: 0 };
    const bucketLoot = realmTotals[realmKey]!;

    // O(1) 基础拆解材料产出（随波次与挖尸倍率线性增长并带微幅随机波动）
    const dustFound = Math.max(
      1,
      Math.round(wavesCleared * 0.52 * evaluation.horkLootMultiplier * (0.94 + rng.nextFloat() * 0.12))
    );
    const shardsFound = Math.max(
      1,
      Math.round(wavesCleared * 0.18 * evaluation.horkLootMultiplier * (0.94 + rng.nextFloat() * 0.12))
    );

    for (let b = 0; b < sampleBuckets; b++) {
      // 1. 符文抽取判定
      const pRune = Math.min(
        0.92,
        1 - Math.pow(1 - 0.055 * route.runeDropMult * evaluation.horkLootMultiplier, batchScale)
      );
      if (rng.nextFloat() < pRune) {
        const order = pickWeightedRuneOrder(rng);
        bucketLoot.runesByOrder[order] = (bucketLoot.runesByOrder[order] ?? 0) + 1;
        bucketLoot.totalRunesCount += 1;
        runesFound += 1;
        if (order >= 23) {
          bucketLoot.highRunesCount += 1;
          highRunesFound += 1;
        }
      }

      // 2. 暗金与 LP 潜能抽取判定（单次离线每个角色最多向公共箱塞入 12 件精选暗金防爆仓）
      const pUnique = Math.min(
        0.75,
        1 -
          Math.pow(
            1 - 0.011 * route.uniqueDropMult * effUniqueMfMult * evaluation.horkLootMultiplier,
            batchScale
          )
      );
      if (uniquesFound < 12 && rng.nextFloat() < pUnique) {
        uniquesFound += 1;
        bucketLoot.unidentifiedUniquesCount += 1;
        if (rng.nextFloat() < 0.22 + route.lpChanceBonus) {
          lpUniquesFound += 1;
          bucketLoot.lpUniquesCount += 1;
        }
      }

      // 3. 世界之石碎片抽取
      const pWs = Math.min(
        0.8,
        1 - Math.pow(1 - 0.014 * route.worldstoneChanceMult, batchScale)
      );
      if (rng.nextFloat() < pWs) {
        worldstoneFound += 1;
      }

      // 4. 红门三钥抽取
      const pKey = Math.min(
        0.65,
        1 - Math.pow(1 - route.keyDropBaseChance * 0.25, batchScale)
      );
      if (rng.nextFloat() < pKey) {
        let kKind: 'terror' | 'hate' | 'destruction';
        if (route.primaryKeyPool === 'mixed') {
          const allK: Array<'terror' | 'hate' | 'destruction'> = ['terror', 'hate', 'destruction'];
          kKind = allK[rng.nextInt(0, 2)]!;
        } else {
          kKind = route.primaryKeyPool;
        }
        keysFound[kKind] += 1;
        bucketLoot.keysGained[kKind] += 1;
      }
    }

    bucketLoot.arcaneDust += dustFound;
    bucketLoot.blacksmithShards += shardsFound;
    bucketLoot.worldstoneShards += worldstoneFound;

    slotReports.push({
      slotId: slot.slotId,
      heroName: slot.heroName,
      realm: slot.realm,
      realmKey,
      routeId: slot.assignedRouteId,
      routeNameZh: route.nameZh,
      skippedAsFallen: false,
      simulatedSeconds: cappedDurationSec,
      activeFarmingSeconds,
      wavesCleared,
      evaluation,
      hcBailoutTriggered,
      hcBailoutAtSecond,
      hcBailoutReason,
      runesFound,
      highRunesFound,
      uniquesFound,
      lpUniquesFound,
      keysFound,
      dustFound,
      shardsFound,
      worldstoneFound,
    });
  }

  return {
    requestedDurationSec,
    cappedDurationSec,
    slotReports,
    realmTotals,
  };
}