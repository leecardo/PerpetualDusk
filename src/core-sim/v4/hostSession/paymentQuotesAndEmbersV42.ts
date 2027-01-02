/**
 * PerpetualDusk V4.2 (v4.2.0.8) · Targeted Single-Key Craft Quotes,
 * Endgame Realm Payment Quotes & Worldstone Ember Source Settlement Rules (Pure Zero-DOM).
 */

import type { EconomyWalletV41, WaveLootContextV42 } from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import {
  getRealmAreaLevelV42,
  getRealmSpecByKindV42,
  getWaypointByIdV42,
  normalizeTormentTierV42,
  normalizeWaypointDifficultyV42,
  type EndgameRealmKindV42,
  type EndgameRealmSpecV42,
  type MiniUberOrganBossV42,
  type WaypointDifficultyV42,
} from './waypointAndRealmCatalogV42.js';
import {
  evaluateWorldEventTriggerV42,
  normalizePandemoniumLedgerV42,
  PANDEMONIUM_KEY_IDS_V42,
  PANDEMONIUM_KEY_LABELS_V42,
  resolveEconomyConfigV42,
  selectMissingMiniUberOrganV42,
  type MaterialEconomyConfigV42,
  type PandemoniumKeyIdV42,
  type PandemoniumLedgerDeltaV42,
  type PandemoniumLedgerV42,
} from './materialLedgerAndDropsV42.js';

export type RealmPaymentKindV42 = 'gold' | 'keys' | 'organs' | 'sigils' | 'embers' | 'world_event';

export interface WalletDebitV42 {
  readonly gold?: number;
  readonly arcaneDust?: number;
  readonly worldstoneEmbers?: number;
}

export interface PaymentCostRowV42 {
  readonly currencyId: string;
  readonly label: string;
  readonly required: number;
  readonly owned: number;
  readonly deficit: number;
  readonly remaining: number;
}

export interface SingleKeyCraftQuoteInputV42 {
  readonly keyId: string;
  readonly difficulty: string;
  readonly wallet: Pick<EconomyWalletV41, 'arcaneDust'>;
  readonly ledger: PandemoniumLedgerV42;
  readonly isHeroDead?: boolean;
  readonly hasPendingTransaction?: boolean;
  readonly hasActiveLease?: boolean;
  readonly requireHell?: boolean;
  readonly config?: Partial<MaterialEconomyConfigV42>;
}

export interface SingleKeyCraftQuoteV42 {
  readonly ok: boolean;
  readonly eligible: boolean;
  readonly errorCode?: string;
  readonly reason: string;
  readonly keyId: PandemoniumKeyIdV42 | null;
  readonly keyLabel: string;
  readonly dustCost: number;
  readonly ownedDust: number;
  readonly remainingDust: number;
  readonly deficitDust: number;
  readonly ownedKeyCount: number;
  readonly nextKeyCount: number;
  readonly quoteFingerprint: string;
}

export interface RealmPaymentQuoteInputV42 {
  readonly realmKind: EndgameRealmKindV42;
  readonly difficulty: string;
  readonly tormentTier?: number;
  readonly clearedCurrentDifficulty?: boolean;
  readonly requestedPaymentKind?: RealmPaymentKindV42;
  readonly forceSummon?: boolean;
  readonly wallet: Pick<EconomyWalletV41, 'gold' | 'arcaneDust' | 'worldstoneEmbers'>;
  readonly ledger: PandemoniumLedgerV42;
  readonly hasActiveSpecialEncounter?: boolean;
  readonly hasPendingSettlement?: boolean;
  readonly stashFull?: boolean;
  readonly isHeroDead?: boolean;
  readonly isOffline?: boolean;
  readonly hasActiveLease?: boolean;
  readonly atSafeWaveBoundary?: boolean;
  readonly config?: Partial<MaterialEconomyConfigV42>;
}

export interface RealmPaymentQuoteV42 {
  readonly ok: boolean;
  readonly eligible: boolean;
  readonly errorCode?: string;
  readonly reason: string;
  readonly realmKind: EndgameRealmKindV42;
  readonly realmLabel: string;
  readonly difficulty: WaypointDifficultyV42;
  readonly tormentTier: 0 | 1 | 2 | 3;
  readonly areaLevel: number;
  readonly totalWaves: number;
  readonly paymentKind: RealmPaymentKindV42;
  readonly altPaymentAvailable: boolean;
  readonly requiresExplicitAltSelection: boolean;
  readonly noEmberReturnNotice: boolean;
  readonly nonRefundableNotice: string;
  readonly costRows: readonly PaymentCostRowV42[];
  readonly v41Debit: WalletDebitV42;
  readonly hostDebit: PandemoniumLedgerDeltaV42;
  readonly clearEmbers: number;
  readonly netEmberDeltaOnClear: number;
  readonly targetOrganBoss: MiniUberOrganBossV42 | null;
  readonly guaranteedNaturalT0: boolean;
  readonly guaranteedUniqueFacet: boolean;
  readonly clearSummary: string;
  readonly quoteFingerprint: string;
}

export interface EmberSettlementInputV42 {
  readonly sourceKind: WaveLootContextV42['sourceKind'];
  readonly waypointId?: string;
  readonly realmKind?: EndgameRealmKindV42;
  readonly paymentKind?: RealmPaymentKindV42;
  readonly areaLevel: number;
  readonly isBossWave: boolean;
  readonly isFinalClear?: boolean;
  readonly isRepeatExpeditionBoss?: boolean;
  readonly wsBonusMult?: number;
  readonly randomEmberRoll?: number;
}

export interface EmberSettlementResultV42 {
  readonly baseEmber: number;
  readonly guaranteedEmber: number;
  readonly randomEmber: number;
  readonly totalEmberGain: number;
  readonly suppressedByRealm: boolean;
  readonly mergedBaalBaseAndFixed: boolean;
}

const NON_REFUNDABLE_NOTICE_ZH = '主动放弃或阵亡不退票';

function safeNonNeg(n: unknown): number {
  const v = Math.floor(Number(n) || 0);
  return Number.isSafeInteger(v) && v > 0 ? v : 0;
}

function makeCostRow(currencyId: string, label: string, required: number, owned: number): PaymentCostRowV42 {
  const req = safeNonNeg(required);
  const own = safeNonNeg(owned);
  return {
    currencyId,
    label,
    required: req,
    owned: own,
    deficit: Math.max(0, req - own),
    remaining: Math.max(0, own - req),
  };
}

export function isValidPandemoniumKeyIdV42(keyId: string): keyId is PandemoniumKeyIdV42 {
  return (PANDEMONIUM_KEY_IDS_V42 as readonly string[]).includes(keyId);
}

export function quoteSingleKeyCraftV42(input: SingleKeyCraftQuoteInputV42): SingleKeyCraftQuoteV42 {
  const cfg = resolveEconomyConfigV42(input.config);
  const dustCost = Math.max(1, safeNonNeg(cfg.singleKeyDustCost));
  const ownedDust = safeNonNeg(input.wallet?.arcaneDust);
  const ledger = normalizePandemoniumLedgerV42(input.ledger);
  const diff = normalizeWaypointDifficultyV42(input.difficulty);

  if (!isValidPandemoniumKeyIdV42(input.keyId)) {
    return {
      ok: false, eligible: false, errorCode: 'INVALID_KEY_ID',
      reason: '仅支持兑换单把指定钥匙（恐惧/憎恨/毁灭），已撤销整套配方',
      keyId: null, keyLabel: '', dustCost, ownedDust,
      remainingDust: ownedDust, deficitDust: Math.max(0, dustCost - ownedDust),
      ownedKeyCount: 0, nextKeyCount: 0, quoteFingerprint: '',
    };
  }

  const keyId = input.keyId;
  const keyLabel = PANDEMONIUM_KEY_LABELS_V42[keyId];
  const ownedKeyCount = ledger.keys[keyId];
  const deficitDust = Math.max(0, dustCost - ownedDust);
  const remainingDust = Math.max(0, ownedDust - dustCost);

  let errorCode: string | undefined;
  let reason = `消耗 ${dustCost} 奥术粉尘兑换 1 把${keyLabel}`;
  if (input.hasActiveLease === false) {
    errorCode = 'LEASE_REQUIRED';
    reason = '无有效单活写入租约，禁止兑换';
  } else if (input.isHeroDead) {
    errorCode = 'HERO_DEAD';
    reason = '已阵亡角色不可执行补钥兑换';
  } else if (input.hasPendingTransaction) {
    errorCode = 'PENDING_TRANSACTION';
    reason = '存在未决跨库事务，请先恢复后再兑换';
  } else if (input.requireHell !== false && diff !== 'hell') {
    errorCode = 'DIFFICULTY_TOO_LOW';
    reason = '红门三钥仅在地狱难度开放补钥兑换';
  } else if (deficitDust > 0) {
    errorCode = 'INSUFFICIENT_ARCANE_DUST';
    reason = `奥术粉尘不足（需 ${dustCost}，当前 ${ownedDust}，还缺 ${deficitDust}）`;
  }

  const eligible = !errorCode;
  const quoteFingerprint = sha256CanonicalV4({
    kind: 'single_key_craft', keyId, diff, dustCost, ownedDust, ownedKeyCount, eligible,
  });

  return {
    ok: eligible,
    eligible,
    ...(errorCode ? { errorCode } : {}),
    reason,
    keyId,
    keyLabel,
    dustCost,
    ownedDust,
    remainingDust,
    deficitDust,
    ownedKeyCount,
    nextKeyCount: ownedKeyCount + 1,
    quoteFingerprint,
  };
}

interface PaymentResolutionV42 {
  readonly paymentKind: RealmPaymentKindV42;
  readonly altPaymentAvailable: boolean;
  readonly requiresExplicitAltSelection: boolean;
  readonly noEmberReturnNotice: boolean;
  readonly costRows: readonly PaymentCostRowV42[];
  readonly v41Debit: WalletDebitV42;
  readonly hostDebit: PandemoniumLedgerDeltaV42;
  readonly clearEmbers: number;
  readonly targetOrganBoss: MiniUberOrganBossV42 | null;
  readonly errorCode?: string;
  readonly reason?: string;
}

function resolveWt3PinnaclePayment(
  spec: EndgameRealmSpecV42,
  input: RealmPaymentQuoteInputV42,
  ledger: PandemoniumLedgerV42,
): PaymentResolutionV42 {
  const sigilCost = spec.ticket.amount ?? 3;
  const emberCost = spec.altTicket?.amount ?? 6;
  const ownedSigils = ledger.despairSigils;
  const ownedEmbers = safeNonNeg(input.wallet.worldstoneEmbers);
  const sigilsEnough = ownedSigils >= sigilCost;

  if (input.requestedPaymentKind === 'embers') {
    if (sigilsEnough) {
      return {
        paymentKind: 'embers', altPaymentAvailable: false, requiresExplicitAltSelection: false,
        noEmberReturnNotice: true,
        costRows: [makeCostRow('worldstone_embers', '世界石余烬（代付）', emberCost, ownedEmbers)],
        v41Debit: { worldstoneEmbers: emberCost }, hostDebit: {}, clearEmbers: 0, targetOrganBoss: null,
        errorCode: 'SIGILS_SUFFICIENT_NO_ALT_PAY',
        reason: `当前持有 ${ownedSigils} 枚绝望圣印，圣印充足时禁止切换余烬代付或混付`,
      };
    }
    const row = makeCostRow('worldstone_embers', '世界石余烬（代付，不返余烬）', emberCost, ownedEmbers);
    return {
      paymentKind: 'embers', altPaymentAvailable: true, requiresExplicitAltSelection: true,
      noEmberReturnNotice: true, costRows: [row],
      v41Debit: { worldstoneEmbers: emberCost }, hostDebit: {}, clearEmbers: 0, targetOrganBoss: null,
      ...(row.deficit > 0 ? {
        errorCode: 'INSUFFICIENT_WORLDSTONE_EMBERS',
        reason: `世界石余烬不足（需 ${emberCost}，当前 ${ownedEmbers}，还缺 ${row.deficit}）`,
      } : {}),
    };
  }

  const row = makeCostRow('despair_sigils', '绝望圣印', sigilCost, ownedSigils);
  return {
    paymentKind: 'sigils',
    altPaymentAvailable: !sigilsEnough,
    requiresExplicitAltSelection: !sigilsEnough,
    noEmberReturnNotice: false,
    costRows: [row],
    v41Debit: {},
    hostDebit: { despairSigils: -sigilCost },
    clearEmbers: spec.ticket.clearEmbers ?? 5,
    targetOrganBoss: null,
    ...(row.deficit > 0 ? {
      errorCode: 'INSUFFICIENT_DESPAIR_SIGILS',
      reason: `绝望圣印不足（需 ${sigilCost}，当前 ${ownedSigils}，还缺 ${row.deficit}）；可手动选择 6 世界石余烬代付（不返余烬）`,
    } : {}),
  };
}

function resolveWorldDclonePayment(
  spec: EndgameRealmSpecV42,
  input: RealmPaymentQuoteInputV42,
  ledger: PandemoniumLedgerV42,
  cfg: MaterialEconomyConfigV42,
): PaymentResolutionV42 {
  const clearEmbers = spec.guaranteedEmbersOnClear ?? 3;
  const full = ledger.worldEventPct >= cfg.worldEventCapPct;
  const wantForce = Boolean(input.forceSummon || input.requestedPaymentKind === 'embers');

  if (full) {
    if (input.requestedPaymentKind === 'embers') {
      return {
        paymentKind: 'embers', altPaymentAvailable: false, requiresExplicitAltSelection: false,
        noEmberReturnNotice: false, costRows: [], v41Debit: {}, hostDebit: {},
        clearEmbers, targetOrganBoss: null,
        errorCode: 'WORLD_EVENT_ALREADY_FULL',
        reason: '世界事件进度已达 100%，无需支付强召费用',
      };
    }
    return {
      paymentKind: 'world_event', altPaymentAvailable: false, requiresExplicitAltSelection: false,
      noEmberReturnNotice: false,
      costRows: [makeCostRow('world_event_pct', '世界事件进度', cfg.worldEventCapPct, ledger.worldEventPct)],
      v41Debit: {}, hostDebit: {}, clearEmbers, targetOrganBoss: null,
    };
  }

  const forceCost = Math.max(clearEmbers + 1, safeNonNeg(cfg.worldEventForceSummonEmberCost));
  const ownedEmbers = safeNonNeg(input.wallet.worldstoneEmbers);
  if (!wantForce) {
    return {
      paymentKind: 'world_event', altPaymentAvailable: true, requiresExplicitAltSelection: true,
      noEmberReturnNotice: false,
      costRows: [makeCostRow('world_event_pct', '世界事件进度', cfg.worldEventCapPct, ledger.worldEventPct)],
      v41Debit: {}, hostDebit: {}, clearEmbers, targetOrganBoss: null,
      errorCode: 'WORLD_EVENT_PROGRESS_INCOMPLETE',
      reason: `世界事件进度仅 ${ledger.worldEventPct}% / 100%，可手动选择支付 ${forceCost} 余烬强召`,
    };
  }

  const row = makeCostRow('worldstone_embers', '世界石余烬（强召费用）', forceCost, ownedEmbers);
  return {
    paymentKind: 'embers', altPaymentAvailable: true, requiresExplicitAltSelection: true,
    noEmberReturnNotice: false, costRows: [row],
    v41Debit: { worldstoneEmbers: forceCost }, hostDebit: {}, clearEmbers, targetOrganBoss: null,
    ...(row.deficit > 0 ? {
      errorCode: 'INSUFFICIENT_WORLDSTONE_EMBERS',
      reason: `强召世界石余烬不足（需 ${forceCost}，当前 ${ownedEmbers}，还缺 ${row.deficit}）`,
    } : {}),
  };
}

function resolveStandardRealmPayment(
  spec: EndgameRealmSpecV42,
  input: RealmPaymentQuoteInputV42,
  ledger: PandemoniumLedgerV42,
  cfg: MaterialEconomyConfigV42,
): PaymentResolutionV42 {
  if (spec.realmKind === 'wt3_pinnacle') return resolveWt3PinnaclePayment(spec, input, ledger);
  if (spec.realmKind === 'world_dclone') return resolveWorldDclonePayment(spec, input, ledger, cfg);

  if (spec.realmKind === 'secret_cow') {
    const cost = spec.ticket.amount ?? 15000;
    const row = makeCostRow('gold', '金币', cost, input.wallet.gold);
    return {
      paymentKind: 'gold', altPaymentAvailable: false, requiresExplicitAltSelection: false,
      noEmberReturnNotice: false, costRows: [row],
      v41Debit: { gold: cost }, hostDebit: {}, clearEmbers: 0, targetOrganBoss: null,
      ...(row.deficit > 0 ? {
        errorCode: 'INSUFFICIENT_GOLD',
        reason: `金币不足（需 ${cost.toLocaleString()}，当前 ${row.owned.toLocaleString()}，还缺 ${row.deficit.toLocaleString()}）`,
      } : {}),
    };
  }

  if (spec.realmKind === 'mini_uber') {
    const rows = [
      makeCostRow('key_terror', '恐惧之钥', 1, ledger.keys.terror),
      makeCostRow('key_hate', '憎恨之钥', 1, ledger.keys.hate),
      makeCostRow('key_destruction', '毁灭之钥', 1, ledger.keys.destruction),
    ];
    const missing = rows.filter((r) => r.deficit > 0);
    return {
      paymentKind: 'keys', altPaymentAvailable: false, requiresExplicitAltSelection: false,
      noEmberReturnNotice: false, costRows: rows, v41Debit: {},
      hostDebit: { keys: { terror: -1, hate: -1, destruction: -1 } },
      clearEmbers: 0, targetOrganBoss: selectMissingMiniUberOrganV42(ledger.organs),
      ...(missing.length > 0 ? {
        errorCode: 'INSUFFICIENT_KEYS',
        reason: `红门钥匙不足：缺 ${missing.map((m) => m.label).join('、')}`,
      } : {}),
    };
  }

  const rows = [
    makeCostRow('organ_horn', '暗黑之角', 1, ledger.organs.horn),
    makeCostRow('organ_eye', '魔神之眼', 1, ledger.organs.eye),
    makeCostRow('organ_brain', '墨菲斯托之脑', 1, ledger.organs.brain),
  ];
  const missing = rows.filter((r) => r.deficit > 0);
  return {
    paymentKind: 'organs', altPaymentAvailable: false, requiresExplicitAltSelection: false,
    noEmberReturnNotice: false, costRows: rows, v41Debit: {},
    hostDebit: { organs: { horn: -1, eye: -1, brain: -1 } },
    clearEmbers: spec.guaranteedEmbersOnClear ?? 3, targetOrganBoss: null,
    ...(missing.length > 0 ? {
      errorCode: 'INSUFFICIENT_ORGANS',
      reason: `魔神器官不足：缺 ${missing.map((m) => m.label).join('、')}`,
    } : {}),
  };
}

function checkRealmPreconditions(
  spec: EndgameRealmSpecV42,
  input: RealmPaymentQuoteInputV42,
  diff: WaypointDifficultyV42,
  tormentTier: 0 | 1 | 2 | 3,
  ledger: PandemoniumLedgerV42,
): { readonly errorCode?: string; readonly reason?: string } {
  if (input.hasActiveLease === false) return { errorCode: 'LEASE_REQUIRED', reason: '无有效单活写入租约，禁止开门' };
  if (input.isOffline) return { errorCode: 'OFFLINE_REALM_FORBIDDEN', reason: '离线严禁自动扣票或开启特殊遭遇' };
  if (input.isHeroDead) return { errorCode: 'HERO_DEAD', reason: '角色已阵亡，禁止开启特殊遭遇' };
  if (input.hasActiveSpecialEncounter) return { errorCode: 'ACTIVE_ENCOUNTER_IN_PROGRESS', reason: '已有特殊遭遇进行中，禁止重复开门或覆盖战场' };
  if (input.hasPendingSettlement) return { errorCode: 'PENDING_SETTLEMENT_LOCKED', reason: '存在未决结算事务，请先恢复' };
  if (input.stashFull) return { errorCode: 'STASH_CAPACITY_FULL', reason: '共享仓库已满，请先清理仓库再开启秘境' };
  if (spec.minDifficulty === 'hell' && diff !== 'hell') return { errorCode: 'DIFFICULTY_TOO_LOW', reason: `${spec.label}仅在地狱难度开放` };
  if (spec.minTormentTier > 0 && tormentTier < spec.minTormentTier) {
    return { errorCode: 'TORMENT_TIER_TOO_LOW', reason: `${spec.label}需地狱 WT${spec.minTormentTier} 誓约` };
  }
  if (spec.requiresClearedCurrentDifficulty && !input.clearedCurrentDifficulty) {
    return { errorCode: 'DIFFICULTY_NOT_CLEARED', reason: '需先击败当前难度 D15 毁灭之王·巴尔方可开启' };
  }
  if (spec.realmKind === 'world_dclone') {
    const chk = evaluateWorldEventTriggerV42({
      difficulty: diff,
      worldEventPct: ledger.worldEventPct,
      isOffline: input.isOffline,
      hasActiveSpecialEncounter: input.hasActiveSpecialEncounter,
      hasPendingSettlement: input.hasPendingSettlement,
      isHeroDead: input.isHeroDead,
      atSafeWaveBoundary: input.atSafeWaveBoundary,
      isForceSummon: Boolean(input.forceSummon || input.requestedPaymentKind === 'embers'),
    });
    if (!chk.canTrigger && chk.reasonCode !== 'PROGRESS_INCOMPLETE') {
      return { errorCode: chk.reasonCode, reason: chk.reason };
    }
  }
  return {};
}

export function quoteRealmPaymentV42(input: RealmPaymentQuoteInputV42): RealmPaymentQuoteV42 {
  const spec = getRealmSpecByKindV42(input.realmKind);
  if (!spec) throw new Error(`Unknown realmKind: ${String(input.realmKind)}`);
  const cfg = resolveEconomyConfigV42(input.config);
  const diff = normalizeWaypointDifficultyV42(input.difficulty);
  const tormentTier = diff === 'hell' ? normalizeTormentTierV42(input.tormentTier) : 0;
  const ledger = normalizePandemoniumLedgerV42(input.ledger);
  const areaLevel = getRealmAreaLevelV42(spec.realmKind, diff);

  const pre = checkRealmPreconditions(spec, input, diff, tormentTier, ledger);
  const pay = resolveStandardRealmPayment(spec, input, ledger, cfg);
  const errorCode = pre.errorCode ?? pay.errorCode;
  const eligible = !errorCode;
  const reason = pre.reason ?? pay.reason ?? `确认支付并开启${spec.label}`;
  const emberCost = safeNonNeg(pay.v41Debit.worldstoneEmbers);
  const netEmberDeltaOnClear = pay.clearEmbers - emberCost;

  const quoteFingerprint = sha256CanonicalV4({
    realmKind: spec.realmKind, diff, tormentTier, paymentKind: pay.paymentKind,
    v41Debit: pay.v41Debit, hostDebit: pay.hostDebit, eligible,
    altPaymentAvailable: pay.altPaymentAvailable, targetOrgan: pay.targetOrganBoss?.organ ?? null,
    costRows: pay.costRows.map((r) => [r.currencyId, r.required, r.owned]),
  });

  return {
    ok: eligible,
    eligible,
    ...(errorCode ? { errorCode } : {}),
    reason,
    realmKind: spec.realmKind,
    realmLabel: spec.label,
    difficulty: diff,
    tormentTier,
    areaLevel,
    totalWaves: spec.totalWaves,
    paymentKind: pay.paymentKind,
    altPaymentAvailable: pay.altPaymentAvailable,
    requiresExplicitAltSelection: pay.requiresExplicitAltSelection,
    noEmberReturnNotice: pay.noEmberReturnNotice,
    nonRefundableNotice: NON_REFUNDABLE_NOTICE_ZH,
    costRows: pay.costRows,
    v41Debit: pay.v41Debit,
    hostDebit: pay.hostDebit,
    clearEmbers: pay.clearEmbers,
    netEmberDeltaOnClear,
    targetOrganBoss: pay.targetOrganBoss,
    guaranteedNaturalT0: Boolean(spec.guaranteedNaturalT0),
    guaranteedUniqueFacet: Boolean(spec.guaranteedUniqueFacet),
    clearSummary: spec.clearSummary,
    quoteFingerprint,
  };
}

export function resolveEmberSettlementV42(input: EmberSettlementInputV42): EmberSettlementResultV42 {
  const alvl = Math.max(1, Math.floor(Number(input.areaLevel) || 1));

  // 07 §1: Special encounters suppress base +1 and random embers across ALL waves (incl. guards/mid-waves).
  if (input.sourceKind === 'realm') {
    if (!input.isFinalClear || !input.realmKind) {
      return {
        baseEmber: 0, guaranteedEmber: 0, randomEmber: 0, totalEmberGain: 0,
        suppressedByRealm: true, mergedBaalBaseAndFixed: false,
      };
    }
    const spec = getRealmSpecByKindV42(input.realmKind);
    let guaranteed = 0;
    if (input.realmKind === 'wt3_pinnacle') {
      guaranteed = input.paymentKind === 'sigils' ? (spec?.ticket.clearEmbers ?? 5) : 0;
    } else if (input.realmKind === 'uber_tristram' || input.realmKind === 'world_dclone') {
      guaranteed = spec?.guaranteedEmbersOnClear ?? 3;
    }
    return {
      baseEmber: 0, guaranteedEmber: guaranteed, randomEmber: 0, totalEmberGain: guaranteed,
      suppressedByRealm: true, mergedBaalBaseAndFixed: false,
    };
  }

  const baseEmber = input.isBossWave && alvl >= 45 && !(input.sourceKind === 'expedition' && input.isRepeatExpeditionBoss) ? 1 : 0;
  const wsMult = Math.max(1, Number(input.wsBonusMult) || 1);
  const randomRaw = Math.max(0, Number(input.randomEmberRoll) || 0);
  const randomEmber = randomRaw > 0 ? Math.floor(randomRaw * wsMult) : 0;

  if (input.sourceKind === 'waypoint') {
    const wp = input.waypointId ? getWaypointByIdV42(input.waypointId) : undefined;
    const isFinal = input.isFinalClear ?? input.isBossWave;
    const wpGuaranteed = isFinal && wp ? safeNonNeg(wp.guaranteedEmbers) : 0;
    // 07 §1: Merge Baal waypoint fixed +1 with boss>=45 base +1 into ONE share (never +2, never scaled).
    const mergedFixed = Math.max(baseEmber, wpGuaranteed);
    return {
      baseEmber: wpGuaranteed > 0 ? 0 : baseEmber,
      guaranteedEmber: wpGuaranteed > 0 ? mergedFixed : 0,
      randomEmber,
      totalEmberGain: mergedFixed + randomEmber,
      suppressedByRealm: false,
      mergedBaalBaseAndFixed: baseEmber > 0 && wpGuaranteed > 0,
    };
  }

  return {
    baseEmber,
    guaranteedEmber: 0,
    randomEmber,
    totalEmberGain: baseEmber + randomEmber,
    suppressedByRealm: false,
    mergedBaalBaseAndFixed: false,
  };
}
