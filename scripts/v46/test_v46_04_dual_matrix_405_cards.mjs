#!/usr/bin/env node
/**
 * PerpetualDusk V4.6-M04 Gate · 405 Build Validation Cards (`384` Directed Dual-Class + `21` Class Expertise)
 * Live Combat Validation, 9 Themes / 12 Benchmark Cross-Class Directions (Spec §6), and Cross-Class vs
 * Class-Expertise Same-Scenario Speed Gain Audit (`<= 22%`, Spec §7).
 */

import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  verifyBenchmarkDirections1To6V46,
  verifyBenchmarkDirections7To12V46,
} from './_m04Benchmark12HelpersV46.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

function loadM04Api() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v46-04-'));
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  const out = join(tmp, 'bundle.cjs');
  buildSync({
    platform: 'node',
    bundle: true,
    outfile: out,
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    stdin: {
      resolveDir: root,
      contents: `
        export * from './src/core-sim/v4/index';
        export * from './src/core-sim/v4/validation/cardMatrixValidator';
        export * from './src/core-sim/v4/masteries/tacticalSlotMartialRangedV44';
        export * from './src/core-sim/v4/hostSession/enemyStatusCheckpointV42';
        export * from './src/core-sim/v4/hostSession/enemyAffixAndCurseRuntimeV42';
      `,
    },
  });
  const req = createRequire(import.meta.url);
  return { api: req(out), cleanup: () => rmSync(tmp, { recursive: true, force: true }) };
}

function measureLv80EndgameBossTtkFrames(api, card, seed = 0x20261219, secOverride = null) {
  const base33 = api.constructCanonicalBuildForCardV4(card);
  const secContainer = card.kind === 'dual_class'
    ? api.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries.find((m) => m.masteryId === card.secondaryMasteryId)
    : api.V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((e) => e.classId === card.primaryClassId);
  const ch0 = secContainer.transmutationChannels[0];
  const build80 = {
    ...base33,
    level: 80,
    normalMilestonesCleared: 6,
    primaryPoints: { P: 20, Q: 20, T: 10, U: 8 },
    secondary: {
      ...base33.secondary,
      ...(secOverride ?? {}),
      transmutationChannels: ch0 ? [{ channelId: ch0.channelId, points: 10 }] : [],
    },
    secondaryPoints: { r: 10, t: 10, inh: 10, k: 5 },
    allocatedAttributes: { str: 110, dex: 110, vit: 120, ene: 110 },
  };

  const kit = api.provisionDeterministicNormalKitV4(card.primaryMasteryId, 5);
  const mhBase = api.getItemBaseByIdV4(kit.mainHandBaseId);
  const ohBase = kit.offHandBaseId ? api.getItemBaseByIdV4(kit.offHandBaseId) : undefined;
  const btBase = api.getItemBaseByIdV4(kit.bootBaseId);
  const loadout = {
    mainHand: { itemId: mhBase.baseId, slotKind: 'weapon', category: mhBase.category, twoHanded: mhBase.twoHanded, basePhys: kit.weaponMainPhys * 2.4 },
    ...(ohBase ? {
      offHand: {
        itemId: ohBase.baseId,
        slotKind: ohBase.equipSlot === 'offHand' ? 'offhand' : 'weapon',
        category: ohBase.category,
        basePhys: (ohBase.actionBaseKind === 'B' ? kit.equippedShieldPhys : kit.weaponOffPhys) * 2.4,
      },
    } : {}),
    boots: { itemId: btBase.baseId, bootStyle: btBase.category === 'iron_boot' ? 'iron_boot' : 'light_boot', baseKickPhys: kit.equippedBootPhys * 2.4 },
    allowShapeshiftClawBody: card.primaryMasteryId === '8B',
    allowDualCrossbows: card.primaryMasteryId === '7A',
  };

  const w = api.createInitialBattleWorldV4({
    build: build80,
    equipmentLoadout: loadout,
    rng: api.createRngStreamsV4(seed),
    weaponMainPhys: kit.weaponMainPhys * 2.4,
    weaponOffPhys: kit.weaponOffPhys * 2.4,
    equippedShieldPhys: kit.equippedShieldPhys * 2.4,
    equippedBootPhys: kit.equippedBootPhys * 2.4,
    hasMercenaryRecruited: true,
    enemies: [{
      id: 'lv80_ttk_boss', x: 2.2, y: 0, life: 160000, maxLife: 160000, isEliteOrBoss: true,
      resistances: [20, 20, 20, 20, 20, 20], ailments: [],
      attackDamage: 32, attackIntervalFrames: 30, nextAttackFrame: 30, deathSettled: false,
    }],
  });

  w.hero.liveArmor = 2400;
  w.hero.softSkills = { allSkills: 6 };
  w.hero.spellAddedFlat = [0, 145, 145, 145, 145, 145];
  w.hero.bodyFlat = [145, 0, 0, 0, 0, 0];
  w.hero.globalIncByElement = [1.45, 1.45, 1.45, 1.45, 1.45, 1.45];
  w.hero.weaponMainLocalEd = 1.25;
  w.hero.weaponOffLocalEd = 1.25;
  w.hero.equippedShieldLocalEd = 1.25;
  w.hero.equippedBootLocalEd = 1.25;
  for (let f = 1; f <= 4500; f++) {
    api.stepFrameV4(w, { emitStageProjection: false });
    if (w.hero.life <= 0) return { cleared: false, frames: f, reason: 'hero_died' };
    if (w.enemies[0].life <= 0) return { cleared: true, frames: f };
  }
  return { cleared: false, frames: 3000, reason: 'timeout' };
}

function verifyFull405CardMatrixAndSpeedPeak(api) {
  const cards = api.V4_STATIC_REGISTRY_BUNDLE.validationCards;
  assert.equal(cards.length, 405, 'Must have 384 directed dual + 21 expertise = 405 validation cards');

  let totalDual = 0;
  let totalExp = 0;
  const allResults = [];
  for (const cls of api.V4_STATIC_REGISTRY_BUNDLE.classes) {
    const shard = api.runClassValidationShardV4(cls.classId);
    totalDual += shard.dualClassCards;
    totalExp += shard.expertiseCards;
    if (shard.failedCards.length > 0) {
      const sample = shard.failedCards.slice(0, 5).map((f) => `${f.cardId}: ${f.failureReason}`).join(' | ');
      assert.fail(`Shard ${cls.classId} had ${shard.failedCards.length} failed card(s): ${sample}`);
    }
    allResults.push(...shard.results);
  }
  assert.equal(totalDual, 384, 'Must validate all 384 directed dual-class cards');
  assert.equal(totalExp, 21, 'Must validate all 21 class-expertise cards');
  assert.equal(allResults.length, 405);

  // Spec §7: Cross-class vs Class-Expertise same-scenario speed gain peak `expFrames / dualFrames - 1 <= 22%`
  // Evaluate all 21 expertise baselines + all new/benchmark cross-class pairs (and full 384 dual matrix!) at Lv.80
  const expCards = cards.filter((c) => c.kind === 'class_expertise');
  const expFramesByMastery = new Map();
  for (const ec of expCards) {
    const ce = api.V4_STATIC_REGISTRY_BUNDLE.classExpertises.find((e) => e.classId === ec.primaryClassId);
    let bestFrames = Infinity;
    for (const rc of ce.resonanceChoices) {
      for (const ic of ce.inheritanceChoices) {
        const out = measureLv80EndgameBossTtkFrames(api, ec, 0x20261219, {
          resonanceChoiceId: rc.choiceId,
          inheritanceChoiceId: ic.choiceId,
        });
        assert.ok(out.cleared, `Expertise baseline ${ec.cardId} (${rc.choiceId}/${ic.choiceId}) must clear Lv.80 boss`);
        if (out.frames < bestFrames) bestFrames = out.frames;
      }
    }
    expFramesByMastery.set(ec.primaryMasteryId, bestFrames);
  }

  let peakGain = -Infinity;
  let peakCardId = '';
  const over22 = [];
  for (const dc of cards.filter((c) => c.kind === 'dual_class')) {
    const out = measureLv80EndgameBossTtkFrames(api, dc);
    assert.ok(out.cleared, `Dual card ${dc.cardId} must clear Lv.80 boss without death/timeout (${out.reason})`);
    const expF = expFramesByMastery.get(dc.primaryMasteryId);
    const gain = expF / out.frames - 1;
    if (gain > peakGain) {
      peakGain = gain;
      peakCardId = `${dc.cardId} (${dc.primaryMasteryId}->${dc.secondaryMasteryId}, exp=${expF}F, dual=${out.frames}F)`;
    }
    if (gain > 0.22) {
      over22.push(`${dc.cardId} (${dc.primaryMasteryId}->${dc.secondaryMasteryId}): +${(gain * 100).toFixed(1)}% (exp=${expF}F vs dual=${out.frames}F)`);
    }
  }
  assert.equal(
    over22.length,
    0,
    `Spec §7 cross-class speed gain over class expertise exceeded 22% on ${over22.length} card(s):\n  ${over22.slice(0, 12).join('\n  ')}`,
  );
  console.log(`[V46-M04.1] 405/405 cards live combat PASSED; Lv.80 cross-class vs expertise speed gain peak = +${(peakGain * 100).toFixed(2)}% on ${peakCardId} (<= 22.00%)`);
}

const { api, cleanup } = loadM04Api();
try {
  verifyBenchmarkDirections1To6V46(api);
  verifyBenchmarkDirections7To12V46(api);
  console.log('[V46-M04.2] All 12 Spec §6 benchmark cross-class directions (triggers, hold-during-ICD, solo-boss fallbacks, negative controls) PASSED.');
  verifyFull405CardMatrixAndSpeedPeak(api);
  console.log('[V4.6-M04 Gate GREEN] 405 Validation Cards + 9 Themes / 12 Benchmark Cross-Class Directions + <=22% Expertise Speed Gain Peak 100% PASSED.');
} finally {
  cleanup();
}
