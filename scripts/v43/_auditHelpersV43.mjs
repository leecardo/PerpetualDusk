/**
 * PerpetualDusk V4.3 · Honest No-Cheat 300-Card & 18-Mastery Affix Sensitivity Audit Helpers
 * Removes virtual 0.25 dodge / 0.35 block injection from balance_extended_audits.mjs:84-85,
 * wiring real 10-slot CompiledLoadoutSnapshotV41 stats into SimBattleWorldV4 as the V4.3 baseline anchor.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { buildCanonicalHeroBuild, buildTierLoadoutForMastery } from '../v41/balance_loadout_presets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_V43 = path.resolve(__dirname, '../..');

export function loadCoreSimBundleV43(extraExports = '') {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-core-'));
  const spritesStub = path.join(tmpDir, 'sprites.js');
  const outCjs = path.join(tmpDir, 'bundle.cjs');
  fs.writeFileSync(spritesStub, 'export default {};\n', 'utf8');
  buildSync({
    platform: 'node',
    bundle: true,
    format: 'cjs',
    outfile: outCjs,
    alias: { 'virtual:perpetual-dusk-inline-sprites': spritesStub },
    stdin: {
      resolveDir: ROOT_V43,
      contents: `
        export * from './src/core-sim';
        export * from './src/core-sim/state';
        export * from './src/core-sim/ports';
        export * from './src/core-sim/v4/validation/cardMatrixValidator';
        export * from './src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4';
        export * from './src/storage-adapter';
        export * from './src/storage-adapter/v41/casProtocolV41';
        export * from './src/storage-adapter/v41/crossStoreV42';
        ${extraExports}
      `,
    },
  });
  const api = createRequire(import.meta.url)(outCjs);
  return {
    api,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
}

export function wireRealCompiledLoadoutToWorldV43(m, world, compiled) {
  const h = world.hero;
  const lvl = Math.max(1, world.build.level);
  const main = compiled.mainHandCarrier?.actionBaseKind === 'W' ? compiled.mainHandCarrier : undefined;
  const off = compiled.offHandCarrier?.actionBaseKind === 'W' ? compiled.offHandCarrier : undefined;
  const shield = compiled.offHandCarrier?.actionBaseKind === 'B' ? compiled.offHandCarrier : undefined;

  h.maxLife = Math.max(60, Math.round(compiled.maxLife));
  h.life = h.maxLife;
  h.maxMana = Math.max(30, Math.round(compiled.maxMana));
  h.mana = h.maxMana;
  h.manaRegenPerSec = Math.max(1, compiled.manaRegenPerSec);
  h.lifeRegenPerSec = Math.max(0, compiled.lifeRegenPerSec);
  h.liveArmor = Math.max(0, Math.round(compiled.liveArmor));
  h.physDrPct = compiled.physDrPct;
  h.physVuln = compiled.physVuln;
  h.dodgeChance = compiled.dodgeChance;
  const speeds = m.extractCarrierLocalSpeedsV43(compiled.mainHandCarrier, compiled.offHandCarrier, compiled.bootCarrier);
  h.weaponParryChance = compiled.weaponParryChance;
  h.gearParryChance = compiled.weaponParryChance;
  h.shieldBlockChance = shield ? shield.blockChance : 0;
  h.gearBlockChance = h.shieldBlockChance;
  h.manaShieldRatio = compiled.manaShieldRatio;
  h.gearManaShieldRatio = compiled.manaShieldRatio;
  h.globalIasPct = compiled.globalIasPct;
  h.mainHandLocalIasPct = speeds.mainHandLocalIasPct;
  h.offHandLocalIasPct = speeds.offHandLocalIasPct;
  h.shieldLocalIasPct = speeds.shieldLocalIasPct;
  h.bootLocalIasPct = speeds.bootLocalIasPct;
  h.deploySpeedPct = compiled.deploySpeedPct;
  h.globalFcrPct = compiled.globalFcrPct;
  h.globalFhrPct = compiled.globalFhrPct;
  h.manaReservationEfficiency = Math.max(0, Math.min(0.60, compiled.manaReservationEfficiency ?? 0));
  if (h.activeAuraId) {
    const baseRatio = h.activeAuraId === 'sec_5a_blessing' ? 0.15 : 0.20;
    h.reservedMana = Math.floor(h.maxMana * baseRatio * (1 - h.manaReservationEfficiency));
    h.mana = Math.min(h.mana, Math.max(0, h.maxMana - h.reservedMana));
  }
  h.dualWieldWeapons = Boolean(main && off);
  h.commandPerm = compiled.commandPerm;
  h.summonCap = Math.max(4, compiled.summonCap);
  h.summonDamageInc = compiled.summonDamageInc;
  h.summonIasPct = compiled.summonIasPct;
  h.summonLifeInc = compiled.summonLifeInc;
  h.constructCap = Math.max(3, compiled.constructCap);
  h.softSkills = compiled.softSkills;
  h.sunderAuthorized = compiled.sunderAuthorizedMask;
  h.sourcePenetration = compiled.sourcePenetration;
  h.spellAddedFlat = compiled.spellAddedFlat;
  h.globalIncByElement = compiled.globalIncByElement;
  h.stage2Conversions = compiled.stage2Conversions;
  h.effectiveResistances = compiled.effectiveResistances;
  h.maxResCaps = compiled.maxResCaps;
  h.combatEffects = compiled.combatEffects;
  h.finalPermStats = compiled.heroWear.finalPermStats;
  h.attackLeechRate = (Math.max(0, compiled.lifeLeechPct) / 100) * 0.35;
  h.manaLeechRate = (Math.max(0, compiled.manaLeechPct) / 100) * 0.22;
  h.lifeOnHitFlat = Math.max(0, compiled.lifeOnHit);
  h.v41DefenseWired = true;
  h.globalCritChance = compiled.globalCritChance;
  h.globalCritMultiBonus = compiled.globalCritMultiBonus;
  h.weaponMainCrit = 0.05 + (main?.localCritChance ?? 0);
  h.weaponOffCrit = 0.05 + (off?.localCritChance ?? 0);
  h.weaponMainPhys = main?.basePhys ?? 8 + lvl * 2.2;
  h.weaponMainLocalEd = main?.localEd ?? 0;
  h.weaponMainLocalFlat = main?.localFlat;
  h.weaponMainLocalFlatLight = main?.localFlat[3] ?? 0;
  h.weaponOffPhys = off?.basePhys ?? 8 + lvl * 2.2;
  h.weaponOffLocalEd = off?.localEd ?? 0;
  h.weaponOffLocalFlat = off?.localFlat;
  h.weaponOffLocalFlatFire = off?.localFlat[1] ?? 0;
  h.equippedShieldPhys = shield?.basePhys ?? 10 + lvl * 1.6;
  h.equippedShieldLocalEd = shield?.localEd ?? 0;
  h.shieldFlat = shield?.localFlat;
  h.equippedBootPhys = compiled.bootCarrier?.baseKickPhys ?? 12 + lvl * 2;
  h.equippedBootLocalEd = compiled.bootCarrier?.localBootEd ?? 0;
  h.bootFlat = compiled.bootCarrier?.localBootFlat;
  h.clawBodyOverride = m.evaluateEffectiveClawBodyPhysV43
    ? m.evaluateEffectiveClawBodyPhysV43(lvl, compiled.clawBodyScale, 0)
    : (18 + 2.7 * (lvl - 1)) * (1 + compiled.clawBodyScale);
  h.bodyFlat = compiled.clawBodyFlat;
  refreshSecondaryStatsOnWiredWorldV43(m, world);
}

function refreshSecondaryStatsOnWiredWorldV43(m, world) {
  const h = world.hero;
  if (world.build.secondary.kind !== 'none' && typeof m.refreshInheritanceGearBonusesV4 === 'function') {
    const passives = typeof m.evaluateWorldSecondaryPassivesV43 === 'function'
      ? m.evaluateWorldSecondaryPassivesV43(world)
      : m.evaluateSecondaryResonanceAndTransmuteV4(
          world.build,
          h.commandPerm,
          h.liveArmor,
          { fcr: h.globalFcrPct, ias: (h.globalIasPct ?? 0) + (h.mainHandLocalIasPct ?? 0), deploySpeed: h.deploySpeedPct, weaponMass: h.weaponMainPhys },
        );
    h.manaRegenPerSec += passives.resonanceManaRegenFlat;
    h.lifeRegenPerSec += passives.resonanceLifeRegenFlat;
    h.physDrPct = Math.min(0.5, h.physDrPct + passives.pressureMitigationBonus);
    if (passives.stage3ConversionEdges?.length > 0) h.stage3Conversions = [...passives.stage3ConversionEdges];
    m.refreshInheritanceGearBonusesV4(world, m.evaluateSkillPoolsV4(world.build, h.softSkills));
  }
  if (typeof m.syncActiveCompanionStatsOnLoadoutChangeV43 === 'function') {
    m.syncActiveCompanionStatsOnLoadoutChangeV43(world);
  }
}

export function createNoCheatCardWorldV43(m, card, options = {}) {
  const { tier = 'graduation', level = 85, seed = 430101, withKeystone = true, startHp = 900000 } = options;
  const baseBuild = m.constructCanonicalBuildForCardV4(card);
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((x) => x.masteryId === card.primaryMasteryId);
  const hasTrans = baseBuild.secondary.transmutationChannels.length > 0;
  const secPoints = level >= 75
    ? { r: 10, t: hasTrans ? 10 : 0, inh: 10, k: withKeystone ? 8 : 0 }
    : withKeystone
      ? baseBuild.secondaryPoints
      : { ...baseBuild.secondaryPoints, k: 0 };
  const secSpec = level >= 75 && hasTrans
    ? {
        ...baseBuild.secondary,
        transmutationChannels: baseBuild.secondary.transmutationChannels.map((c) => ({ ...c, points: 10 })),
      }
    : baseBuild.secondary;
  const build = level >= 75
    ? buildCanonicalHeroBuild(m, pm, baseBuild.branchChoice, level, { secondary: secSpec, secondaryPoints: secPoints })
    : { ...baseBuild, secondary: secSpec, secondaryPoints: secPoints };

  const preset = buildTierLoadoutForMastery(m, pm, tier, build);
  const compiled = m.compileLoadoutToBattleWorldV4({
    build,
    equippedBySlot: preset.equippedBySlot,
    mercEquippedBySlot: {},
    relicSatchel: preset.relicSatchel,
    catalog: m.FORMAL_CATALOG_V41,
  });
  const world = m.createInitialBattleWorldV4({
    build,
    commandPerm: compiled.commandPerm,
    summonDamageInc: compiled.summonDamageInc,
    summonIasPct: compiled.summonIasPct,
    summonLifeInc: compiled.summonLifeInc,
    rng: m.createRngStreamsV4(seed),
    equipmentLoadout: compiled.compilerLoadout,
    weaponMainPhys: compiled.mainHandCarrier?.effectivePhys ?? 60,
    weaponOffPhys: compiled.offHandCarrier?.effectivePhys ?? 0,
    equippedShieldPhys: compiled.offHandCarrier?.actionBaseKind === 'B' ? compiled.offHandCarrier.effectivePhys : 0,
    equippedBootPhys: compiled.bootCarrier?.effectiveKickPhys ?? 70,
    hasMercenaryRecruited: true,
    enemies: [{
      id: 'v43_audit_boss', x: 2.5, y: 0, life: startHp, maxLife: startHp, isEliteOrBoss: true,
      resistances: [25, 25, 25, 25, 25, 25], ailments: [], attackDamage: 32,
      attackIntervalFrames: 20, nextAttackFrame: 20, deathSettled: false,
    }],
  });
  wireRealCompiledLoadoutToWorldV43(m, world, compiled);
  return { world, compiled, build };
}

export function probeSingleCardNoCheatV43(m, card, options = {}) {
  const frames = options.frames ?? 300;
  const seed = options.seed ?? 430101;
  const kOn = createNoCheatCardWorldV43(m, card, { ...options, seed, withKeystone: true });
  const kOff = createNoCheatCardWorldV43(m, card, { ...options, seed, withKeystone: false });
  const startHp = kOn.world.enemies[0].maxLife;

  for (let f = 0; f < frames; f++) {
    if (kOn.world.enemies[0].life > 0) m.stepFrameV4(kOn.world, { emitStageProjection: false });
    if (kOff.world.enemies[0].life > 0) m.stepFrameV4(kOff.world, { emitStageProjection: false });
  }
  const dealtWithK = Math.max(0, startHp - kOn.world.enemies[0].life);
  const dealtWithoutK = Math.max(0, startHp - kOff.world.enemies[0].life);
  const shieldDelta = kOn.world.hero.shield - kOff.world.hero.shield;
  const firedCount = kOn.world.keystoneState.firedCount;
  const effectiveGain = (dealtWithK - dealtWithoutK) + Math.max(0, shieldDelta);

  return {
    cardId: card.cardId,
    kind: card.kind,
    primaryMasteryId: card.primaryMasteryId,
    secondaryMasteryId: card.secondaryMasteryId ?? 'expertise',
    disabledSlots: kOn.compiled.heroWear.disabledSlots.length,
    firedCount,
    dealtWithK: Math.round(dealtWithK),
    dealtWithoutK: Math.round(dealtWithoutK),
    effectiveGain: Math.round(effectiveGain),
    dpsInverted: dealtWithK < dealtWithoutK * 0.995,
  };
}

export function auditNoCheat300CardsV43(m, options = {}) {
  const cards = options.cards ?? m.V4_STATIC_REGISTRY_BUNDLE.validationCards;
  const rows = cards.map((card, idx) =>
    probeSingleCardNoCheatV43(m, card, { ...options, seed: (options.seedBase ?? 430100) + idx }),
  );
  return {
    totalCards: rows.length,
    disabledLoadoutCount: rows.filter((r) => r.disabledSlots > 0).length,
    zeroTriggerCount: rows.filter((r) => r.firedCount === 0).length,
    zeroGainCount: rows.filter((r) => r.firedCount > 0 && r.effectiveGain <= 0).length,
    dpsInvertedCount: rows.filter((r) => r.dpsInverted).length,
    rows,
  };
}

export function audit18MasteryBaselineDpsV43(m, frames = 250) {
  const rows = [];
  for (const pm of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    const build = buildCanonicalHeroBuild(m, pm, 'L', 85);
    const preset = buildTierLoadoutForMastery(m, pm, 'graduation', build);
    const compiled = m.compileLoadoutToBattleWorldV4({
      build,
      equippedBySlot: preset.equippedBySlot,
      mercEquippedBySlot: {},
      relicSatchel: preset.relicSatchel,
      catalog: m.FORMAL_CATALOG_V41,
    });
    const startHp = 250000;
    const world = m.createInitialBattleWorldV4({
      build,
      commandPerm: compiled.commandPerm,
      summonDamageInc: compiled.summonDamageInc,
      summonIasPct: compiled.summonIasPct,
      summonLifeInc: compiled.summonLifeInc,
      rng: m.createRngStreamsV4(431800 + rows.length),
      equipmentLoadout: compiled.compilerLoadout,
      hasMercenaryRecruited: true,
      enemies: [{
        id: 'm18_boss', x: 2.5, y: 0, life: startHp, maxLife: startHp, isEliteOrBoss: true,
        resistances: [25, 25, 25, 25, 25, 25], ailments: [], attackDamage: 28,
        attackIntervalFrames: 20, nextAttackFrame: 20, deathSettled: false,
      }],
    });
    wireRealCompiledLoadoutToWorldV43(m, world, compiled);
    for (let f = 0; f < frames && world.enemies[0].life > 0; f++) {
      m.stepFrameV4(world, { emitStageProjection: false });
    }
    const dealt = Math.round(startHp - world.enemies[0].life);
    rows.push({
      masteryId: pm.masteryId,
      disabledSlots: compiled.heroWear.disabledSlots.length,
      dealt,
      dps: Math.round((dealt / frames) * 25),
    });
  }
  return rows;
}

export async function compileCoreSimProbeV43(_prefix = 'pd-v43-core-') {
  const b = loadCoreSimBundleV43();
  return { mod: b.api, api: b.api, cleanup: b.cleanup };
}

export function makeDefaultDummyPackV43(hp = 90000, res = [25, 25, 25, 25, 25, 25]) {
  return [
    {
      id: 'v43_dummy_boss',
      x: 2.5,
      y: 0,
      life: hp,
      maxLife: hp,
      isEliteOrBoss: true,
      resistances: res,
      ailments: [],
      attackDamage: 24,
      attackIntervalFrames: 20,
      nextAttackFrame: 20,
      deathSettled: false,
    },
  ];
}
