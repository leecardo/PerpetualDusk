/** V4.2.0.12 · One offline wave uses the frozen online planner and the original loot pipeline. */
import type { ChronicleSaveEnvelopeV41 } from '../contracts/index.js';
import { sha256CanonicalV4 } from '../foundation/cryptoSha256.js';
import { drawUint32V4 } from '../foundation/rng.js';
import { sealEnvelopeV41 } from '../../../storage-adapter/v41/casProtocolV41.js';
import { applyStashOrCombatIntentV41, isEquipmentStorageFullV41 } from '../itemization/stashAndCombatIntentsV41.js';
import { sessionFromEnvelopeV41, toEnvelopeDraftV41 } from '../itemization/intentPlannerV41.js';
import { buildSingleWaveLootIntentV42 } from '../itemization/waveRewardsV41.js';
import { planSingleWaveSettlementV42, resolvePlannedWaveHostMaterialsV42 } from './onlineWaveSettlementV42.js';
import type { PandemoniumLedgerV42 } from './materialLedgerAndDropsV42.js';
import { creditWaveXpV4 } from './waveProgressionV4.js';
import { validateOfflineSnapshotV42 } from '../contracts/offlineV42.js';

export function planOfflineWaveV42(env: ChronicleSaveEnvelopeV41, ledger: PandemoniumLedgerV42) {
  const plan = env.offlinePlan;
  const s = plan?.snapshotV42;
  if (s?.durationPending) throw new Error('OFFLINE_DURATION_NOT_SEALED');
  if (!plan || !validateOfflineSnapshotV42(s) || plan.done !== 0 ||
      s.accountId !== env.accountId || s.domain !== env.domain || s.slotId !== env.slotId ||
      s.characterId !== `${env.slotId}:${env.heroMeta.createdLogicalMs}` ||
      !Number.isSafeInteger(plan.seconds) || plan.seconds < 1 || plan.seconds > 259200 ||
      s.consumedTicks > plan.seconds * 25) throw new Error('INVALID_OFFLINE_PLAN');
  if (env.expertPermadeathFrozen || (env.domain === 'expert' && env.runtime.life <= 0)) throw new Error('HERO_DEAD');
  const t = s.templates[s.nextIndex];
  const budget = plan.seconds * 25;
  if (s.consumedTicks + t.ticks > budget) {
    return { envelope: sealEnvelopeV41({ ...env, offlinePlan: { ...plan, done: 1, elapsed: plan.seconds } }), ledger,
      wave: null, xpGain: 0, consumedSec: plan.seconds - (plan.elapsed ?? 0), completed: true };
  }
  if (sha256CanonicalV4(env.runtime.rng) !== sha256CanonicalV4(s.nextRng)) throw new Error('OFFLINE_RNG_PREFIX_CONFLICT');
  if (isEquipmentStorageFullV41(sessionFromEnvelopeV41(env))) throw new Error('STASH_CAPACITY_FULL');
  const draw = drawUint32V4(env.runtime.rng, 'lootAndForge');
  const isRepeatExpBoss = Boolean(
    t.sourceKind === 'expedition' && t.isBossWave && s.expeditionBossNodeKeyV491
    && (s.expeditionBossClearedBeforeV491 || (plan.waves ?? 0) > 0),
  );
  const wave = planSingleWaveSettlementV42({
    ...t, isOnline: false, hasDotOrElemEnchantedElitePack: false,
    isRepeatExpeditionBossV491: isRepeatExpBoss, heroLevel: s.heroLevel, rollByte: draw.value % 100,
  });
  const current = sessionFromEnvelopeV41(env);
  // Only the reward-affecting loadout is historical; delivery always uses today's bag and wallet.
  const frozen = { ...current, difficulty: t.difficulty, build: { ...s.build, level: s.heroLevel },
    equippedBySlot: s.equippedBySlot, mercEquippedBySlot: s.mercEquippedBySlot, relicSatchel: s.relicSatchel,
    runtime: { ...current.runtime, rng: draw.streams } };
  const intent = buildSingleWaveLootIntentV42({ difficulty: wave.difficulty, areaLevel: t.dropLevel, isBoss: t.isBossWave, playersCount: t.playersCount,
    rollByte: draw.value % 100, expectedRev: env.rev, claimId: env.claimWatermark + 1, lootFilter: s.lootFilter,
    lootContextV42: wave.lootContextV42, guaranteedFixedEmbers: wave.emberSettlement.guaranteedEmber });
  const result = applyStashOrCombatIntentV41(frozen, intent, s.magicFind);
  if (!result.next) throw new Error(result.errorCode ?? 'OFFLINE_LOOT_PLAN_FAILED');
  const materials = resolvePlannedWaveHostMaterialsV42(wave, ledger, result.next.runtime.rng);
  const hero = { level: s.heroLevel, xp: s.heroXp };
  creditWaveXpV4(hero, wave.xpGain);
  const consumedTicks = s.consumedTicks + t.ticks;
  const nextIndex = (s.nextIndex + 1) % s.templates.length;
  const completed = consumedTicks + s.templates[nextIndex].ticks > budget;
  const elapsed = completed ? plan.seconds : Math.floor(consumedTicks / 25);
  const countUniques = (arr?: readonly { rarity: string }[]) => (arr ?? []).reduce((n, x) => n + (x.rarity === 'unique' ? 1 : 0), 0);
  const rareDelta = Math.max(0, (result.next.wallet.miasmaEssence ?? 0) - (current.wallet.miasmaEssence ?? 0))
    + Math.max(0, (result.next.wallet.stygianSigil ?? 0) - (current.wallet.stygianSigil ?? 0))
    + Math.max(0, (result.next.wallet.relics?.length ?? 0) - (current.wallet.relics?.length ?? 0))
    + Math.max(0, countUniques(result.next.inventory) + countUniques(result.next.stash) - countUniques(current.inventory) - countUniques(current.stash));
  const prevDrops = plan.claimDropsV47 ?? { count: 0, waves: 0, includesFinalWave: false };
  const claimDropsV47 = {
    count: prevDrops.count + rareDelta,
    waves: prevDrops.waves + 1,
    includesFinalWave: prevDrops.includesFinalWave || Boolean(t.isBossWave),
  };
  const next = { ...result.next, difficulty: current.difficulty, build: current.build,
    equippedBySlot: current.equippedBySlot, mercEquippedBySlot: current.mercEquippedBySlot, relicSatchel: current.relicSatchel,
    runtime: { ...current.runtime, rng: materials.nextStreams },
    offlinePlan: { ...plan, done: completed ? 1 : 0, waves: (plan.waves ?? 0) + 1, elapsed, claimDropsV47,
      snapshotV42: {
        ...s, nextRng: materials.nextStreams, heroLevel: hero.level, heroXp: hero.xp,
        xpGained: s.xpGained + wave.xpGain, consumedTicks, nextIndex,
        ...(s.expeditionBossNodeKeyV491 ? { expeditionBossClearedBeforeV491: true } : {}),
      } } };
  return { envelope: sealEnvelopeV41(toEnvelopeDraftV41(next, env.rev)), ledger: materials.nextLedger,
    wave, xpGain: wave.xpGain, consumedSec: elapsed - (plan.elapsed ?? 0), completed };
}
