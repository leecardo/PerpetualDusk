#!/usr/bin/env node
/**
 * PerpetualDusk V4.4 · Shard 10 (`v4.4.0.10`) V4.4 Code Review Regression Gate
 * Verifies all 6 Code Review issues end-to-end:
 *  1. [P0] Partial-runeword / loose-rune `W06` socket cleaning classified as `irreversible_hazard`,
 *     `requiresCrimsonConfirm === true`, discloses exact runes (`R17`), and blocks UI execution until crimson checkbox is checked.
 *  2. [P1] `W10` force-salvage confirmation (`#chkV41WsConfirmDestroySocketed`) resets on item switch,
 *     craft switch, inventory jump (`focusedWorkshopItemUid`), and commit — never leaking across items.
 *  3. [P1] `6A-R` (`机关诡术` 右分支) `T` 10-point Boss focus retarget (`retargeted6ATargetId`) honored by `Q`
 *     detonation when trash is at index 0 and Boss is at index 1, with clean fallback after Boss dies.
 *  4. [P1] `6A-R` mine Fire penetration (`bonusDetonatePenetrationPct`) applies per-mine on `Q` detonation only
 *     (newly deployed uncalibrated mines do NOT inherit old mine penetration, and periodic pulses do NOT gain detonation pen).
 *  5. [P2] Tactical decision telemetry samples pre-action world readiness before mana deduction & cooldown write
 *     (`Q` cast recorded as `committed: true`, non-selected affordable `P` recorded as `preempted_by_higher_priority` rather than `mana_or_life_shortage`).
 *  6. [P2] Defeat post-mortem attributes `fatalKillerNameZh` and `fatalAffixLabelsZh` strictly to the actual lethal
 *     enemy (`enemies[1]` `精英电鬼`), separating non-lethal 10s window attackers' affixes into `windowContributorAffixLabelsZh`.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIsolatedViewportContext, MiniElement } from '../v41/m4_mini_dom_harness.mjs';
import { installMiniDomParserV42 } from '../v42/mini_dom_parser_v42.mjs';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function mkMemCasGateway(initRev = 0) {
  let rev = initRev;
  return {
    adapterKind: 'memory_cas',
    loadEnvelope: async () => ({ status: 'EMPTY', envelope: null }),
    commitEnvelopeCas: async (_draft, expectedRev) => {
      if (expectedRev !== rev) return { status: 'CONFLICT', currentRev: rev };
      rev += 1;
      return { status: 'COMMITTED', committedRev: rev };
    },
  };
}

function mkBuild(primaryClassId, primaryMasteryId, primaryPoints, branchChoice = 'R') {
  return {
    level: 65,
    normalMilestonesCleared: 3,
    primaryClassId,
    primaryMasteryId,
    primaryPoints,
    branchChoice,
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 70, dex: 75, vit: 85, ene: 65 },
    activeSlotReplacements: [],
  };
}

function mkEnemy(id, life = 80000, extra = {}) {
  return {
    id,
    name: extra.name ?? id,
    level: 65,
    isEliteOrBoss: Boolean(extra.isEliteOrBoss),
    x: extra.x ?? 0,
    y: extra.y ?? 0,
    maxLife: life,
    life,
    armor: 600,
    physDr: 0,
    resistances: extra.resistances ?? [0, 60, 40, 40, 40, 20],
    ailments: [],
    chilledUntil: 0,
    frozenUntil: 0,
    freezeLockoutUntil: 0,
    markedPrey: false,
    deathSettled: false,
  };
}

function mkSocketedBaseItem(uid, base, sockets, extra = {}) {
  return {
    itemUid: uid,
    baseId: base.baseId,
    tier: base.tier,
    rarity: extra.rarity ?? 'normal',
    itemLevel: 65,
    maxSockets: base.maxSockets,
    sockets,
    activeRunewordId: extra.activeRunewordId ?? null,
    remainingFp: 24,
    maxInitialFp: 24,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: [],
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 25,
    dropSalvageDust: 4,
  };
}

function castSlotOnce(api, world, slot) {
  world.activeAction = null;
  const pm = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === world.build.primaryMasteryId);
  world.cooldownEndFrames[pm.slots[slot].skillId] = 0;
  world.hero.mana = world.hero.maxMana;
  let fired = false;
  api.stepFrameV4(world, {
    choose: (ready) => {
      if (!fired && ready(slot)) {
        fired = true;
        return { slot, multiplier: 1 };
      }
      return null;
    },
  });
  assert.ok(fired, `Expected slot ${slot} on ${world.build.primaryMasteryId} to fire`);
}

function verifyIssue1PureAltarPartialRunewordPolicy(api) {
  const armorBase = api.FORMAL_CATALOG_V41.getBaseById('v41_base_26_body_armor_norm');
  const partialRwItem = mkSocketedBaseItem('partial_rw_r17', armorBase, [
    { kind: 'rune', runeId: 'R17' },
    { kind: 'empty' },
  ]);
  const gemOnlyItem = mkSocketedBaseItem('gem_only_armor', armorBase, [
    { kind: 'gem', gemId: 'gem_ruby_g1' },
    { kind: 'empty' },
  ]);
  const mixedRuneGemItem = mkSocketedBaseItem('mixed_r17_gem', armorBase, [
    { kind: 'rune', runeId: 'R17' },
    { kind: 'gem', gemId: 'gem_ruby_g1' },
  ]);

  assert.equal(api.classifyCraftModeRiskV44('W06', partialRwItem), 'irreversible_hazard');
  assert.equal(api.classifyCraftModeRiskV44('W06', mixedRuneGemItem), 'irreversible_hazard');
  assert.equal(api.classifyCraftModeRiskV44('W06', gemOnlyItem), 'safe_reversible');

  const baseSess = api.createFreshPioneerSessionV41({
    accountId: 'acc_cr', domain: 'normal', slotId: 'slot_cr1', heroName: '清孔校验',
    build: mkBuild('c1_elementalist', '1A', { P: 10, Q: 10, T: 5, U: 2 }, 'L'),
    rng: api.createRngStreamsV4(441001),
  });
  const sess = {
    ...baseSess,
    wallet: { ...baseSess.wallet, gold: 100 },
    inventory: [partialRwItem, gemOnlyItem, mixedRuneGemItem],
  };

  const matrixRows = api.evaluateAltarItemCraftMatrixV44(sess, 'partial_rw_r17');
  const w06Row = matrixRows.find((r) => r.craftMode === 'W06');
  assert.equal(w06Row.riskTier, 'irreversible_hazard');
  assert.equal(w06Row.riskLabelZh, '不可逆高危');
  assert.ok(w06Row.titleZh.includes('销毁') && w06Row.costSummaryZh.includes('销毁'));

  const qPartial = api.evaluateStaticAltarQuoteV44({ session: sess, craftMode: 'W06', itemUid: 'partial_rw_r17' });
  assert.equal(qPartial.ok, true);
  assert.equal(qPartial.riskTier, 'irreversible_hazard');
  assert.equal(qPartial.requiresCrimsonConfirm, true);
  assert.ok(qPartial.worstCaseDisclosureZh?.includes('R17'), 'W06 quote must disclose exact rune R17 destruction');

  const qMixed = api.evaluateStaticAltarQuoteV44({ session: sess, craftMode: 'W06', itemUid: 'mixed_r17_gem' });
  assert.equal(qMixed.requiresCrimsonConfirm, true);
  assert.ok(qMixed.rollBoundsZh?.includes('退还孔内宝石') && qMixed.worstCaseDisclosureZh?.includes('R17'));

  const qGem = api.evaluateStaticAltarQuoteV44({ session: sess, craftMode: 'W06', itemUid: 'gem_only_armor' });
  assert.equal(qGem.riskTier, 'safe_reversible');
  assert.equal(qGem.requiresCrimsonConfirm, false);
}

function verifyIssues3And4Assassin6ARFocusAndPenetration(api) {
  // Issue 3: Trash at index 0, Boss at index 1 -> T (10 pts) locks Boss, Q detonation hits Boss (NOT trash)
  const wFocus = api.createInitialBattleWorldV4({
    build: mkBuild('c6_assassin', '6A', { P: 15, Q: 15, T: 10, U: 5 }, 'R'),
    rng: api.createRngStreamsV4(441003),
    enemies: [
      mkEnemy('trash_idx0', 90000, { x: 0, isEliteOrBoss: false }),
      mkEnemy('boss_idx1', 90000, { x: 4, isEliteOrBoss: true }),
    ],
  });
  castSlotOnce(api, wFocus, 'P');
  castSlotOnce(api, wFocus, 'T');
  assert.equal(wFocus.hero.retargeted6ATargetId, 'boss_idx1');
  castSlotOnce(api, wFocus, 'P');
  const trashHpBeforeQ = wFocus.enemies[0].life;
  const bossHpBeforeQ = wFocus.enemies[1].life;
  castSlotOnce(api, wFocus, 'Q');
  assert.equal(wFocus.enemies[0].life, trashHpBeforeQ, 'Trash at index 0 must take 0 damage while Boss is focus-locked');
  assert.ok(wFocus.enemies[1].life < bossHpBeforeQ, 'Locked Boss at index 1 must receive Q mine detonation damage');

  // After locked Boss dies, Q must cleanly clear lock and fall back to alive trash
  wFocus.enemies[1].life = 0;
  wFocus.enemies[1].deathSettled = true;
  castSlotOnce(api, wFocus, 'P');
  castSlotOnce(api, wFocus, 'Q');
  assert.equal(wFocus.hero.retargeted6ATargetId, undefined);
  assert.ok(wFocus.enemies[0].life < trashHpBeforeQ, 'Q detonation must fall back to alive enemy after locked Boss dies');

  // Issue 4B: Periodic pulses must NOT gain detonation penetration
  const mkPulseWorld = (calibrateWithT) => {
    const w = api.createInitialBattleWorldV4({
      build: mkBuild('c6_assassin', '6A', { P: 15, Q: 15, T: 4, U: 0 }, 'R'),
      rng: api.createRngStreamsV4(441041),
      enemies: [mkEnemy('res_dummy', 200000, { resistances: [0, 60, 0, 0, 0, 0] })],
    });
    castSlotOnce(api, w, 'P');
    if (calibrateWithT) castSlotOnce(api, w, 'T');
    const mine = w.persistentObjects.find((o) => o.kind === 'mine' && !o.terminationReason);
    mine.nextTickFrame = w.frame + 1;
    const hpBeforePulse = w.enemies[0].life;
    api.stepFrameV4(w, { choose: () => null });
    return hpBeforePulse - w.enemies[0].life;
  };
  const uncalibratedPulseDmg = mkPulseWorld(false);
  const calibratedPulseDmg = mkPulseWorld(true);
  assert.ok(uncalibratedPulseDmg > 0);
  assert.equal(
    Math.round(calibratedPulseDmg * 100),
    Math.round(uncalibratedPulseDmg * 100),
    'Periodic mine pulse must NOT gain detonation-only penetration bonus',
  );

  // Issue 4A: 1 calibrated old mine + 4 newly deployed P mines -> ONLY the 1 calibrated mine gets penetration on Q
  const runFiveMineDetonation = (mode) => {
    const w = api.createInitialBattleWorldV4({
      build: mkBuild('c6_assassin', '6A', { P: 15, Q: 15, T: 4, U: 0 }, 'R'),
      rng: api.createRngStreamsV4(441042),
      enemies: [mkEnemy('boss_fire60', 500000, { isEliteOrBoss: true, resistances: [0, 60, 0, 0, 0, 0] })],
    });
    if (mode === 'none') {
      for (let i = 0; i < 5; i++) castSlotOnce(api, w, 'P');
    } else if (mode === 'mixed_1_old_4_new') {
      castSlotOnce(api, w, 'P');
      castSlotOnce(api, w, 'T');
      for (let i = 0; i < 4; i++) castSlotOnce(api, w, 'P');
    } else {
      for (let i = 0; i < 5; i++) castSlotOnce(api, w, 'P');
      castSlotOnce(api, w, 'T');
    }
    for (const m of w.persistentObjects) { m.endFrame = w.frame + 160; m.nextTickFrame = w.frame + 20; m.remainingCharges = 4; }
    const before = w.enemies[0].life;
    castSlotOnce(api, w, 'Q');
    return before - w.enemies[0].life;
  };

  const dmgNone = runFiveMineDetonation('none');
  const dmgMixed = runFiveMineDetonation('mixed_1_old_4_new');
  const dmgAll5 = runFiveMineDetonation('all5');
  assert.ok(dmgNone < dmgMixed && dmgMixed < dmgAll5, `Expected dmgNone (${dmgNone}) < dmgMixed (${dmgMixed}) < dmgAll5 (${dmgAll5})`);
  const singleMinePenGain = dmgMixed - dmgNone;
  const fiveMinePenGain = dmgAll5 - dmgNone;
  assert.ok(
    Math.abs(singleMinePenGain * 5 - fiveMinePenGain) <= Math.max(2, fiveMinePenGain * 0.04),
    `1 calibrated + 4 new mines gain (${singleMinePenGain}) must equal 1/5 of 5 calibrated mines gain (${fiveMinePenGain})`,
  );
}

function mountFullAppMiniDom(width = 1280, height = 840) {
  const proto = MiniElement.prototype;
  if (!proto._v4410Patched) {
    proto._v4410Patched = true;
    proto.getContext = () => new Proxy({
      measureText: (t) => ({ width: String(t ?? '').length * 7 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(16), width: 2, height: 2 }),
    }, { get: (o, k) => (k in o ? o[k] : () => {}) });
    proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300, x: 0, y: 0 });
    proto.hasAttribute = function (n) { return n in this.attributes; };
    proto.removeAttribute = function (n) { delete this.attributes[n]; };
    proto.focus = () => {};
    proto.blur = () => {};
    proto.select = () => {};
    proto.scrollIntoView = () => {};
    proto.contains = function (other) { for (let c = other; c; c = c.parentNode) if (c === this) return true; return false; };
    proto.removeChild = function (ch) { this.children = this.children.filter((c) => c !== ch); if (ch) ch.parentNode = null; return ch; };
    proto.click = function () { return this.triggerAsync('click'); };
  }
  const ctx = createIsolatedViewportContext('', width, height);
  ctx.document.documentElement.setAttribute = function (k, v) { this[k] = v; };
  ctx.document.documentElement.getAttribute = function (k) { return this[k] ?? null; };
  ctx.document.documentElement.style = { setProperty() {} };
  installMiniDomParserV42(ctx, width, height);
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} }, userAgent: 'Mozilla/5.0 V4410Audit' },
  });
  globalThis.Image = class { set src(_v) { setTimeout(() => this.onload && this.onload(), 0); } };
  globalThis.HTMLCanvasElement = MiniElement;
  globalThis.HTMLElement = MiniElement;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = ctx.document;
  globalThis.window = Object.assign(ctx.window, {
    devicePixelRatio: 1, localStorage: globalThis.localStorage, navigator: globalThis.navigator,
    requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  return ctx.document;
}

async function exerciseUiW06AndW10Safety(mod, doc, live) {
  mod.UiShell.switchMainTab('workshop');
  mod.UiShell.renderAll();
  const targetSel = doc.getElementById('selV41WsTargetItem');
  targetSel.value = 'cr10_partial_r17';
  await targetSel.triggerAsync('change');
  const pickW06 = doc.querySelectorAll('[data-v44-pick-craft]').find((el) => el.getAttribute('data-v44-pick-craft') === 'W06');
  await pickW06.click();
  assert.equal(doc.getElementById('wsCrimsonRiskConfirmPanel').classList.contains('hidden'), false);
  assert.ok(doc.getElementById('txtV44WsCrimsonWorstCase').textContent.includes('R17'));
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, true);
  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.ok(doc.getElementById('v41WsCommitResultBanner').textContent.includes('CRIMSON_CONFIRM_REQUIRED'));
  assert.equal(live.getSession().wallet.gold, 100, 'Gold must remain untouched when W06 crimson confirm is unchecked');
  assert.equal(live.getSession().inventory.find((x) => x.itemUid === 'cr10_partial_r17').sockets[0].runeId, 'R17');

  doc.getElementById('chkV44WsConfirmIrreversibleRisk').checked = true;
  await doc.getElementById('chkV44WsConfirmIrreversibleRisk').triggerAsync('change');
  assert.equal(doc.getElementById('btnV41WsCommitCraft').disabled, false);
  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.equal(live.getSession().wallet.gold, 60);
  assert.equal(live.getSession().inventory.find((x) => x.itemUid === 'cr10_partial_r17').sockets[0].kind, 'empty');
  assert.equal(doc.getElementById('chkV44WsConfirmIrreversibleRisk').checked, false, 'Crimson confirm must reset after commit');

  targetSel.value = 'cr10_sock_a';
  await targetSel.triggerAsync('change');
  const pickW10 = doc.querySelectorAll('[data-v44-pick-craft]').find((el) => el.getAttribute('data-v44-pick-craft') === 'W10');
  await pickW10.click();
  const chkDestroy = doc.getElementById('chkV41WsConfirmDestroySocketed');
  chkDestroy.checked = true;
  await chkDestroy.triggerAsync('change');
  assert.equal(chkDestroy.checked, true);

  targetSel.value = 'cr10_sock_b';
  await targetSel.triggerAsync('change');
  assert.equal(chkDestroy.checked, false, 'Switching target item A -> B must clear chkV41WsConfirmDestroySocketed');
  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.ok(doc.getElementById('v41WsCommitResultBanner').textContent.includes('SOCKETED_ITEM_REQUIRES_UNSOCKET_OR_CONFIRM'));
  assert.ok(live.getSession().inventory.some((x) => x.itemUid === 'cr10_sock_b'), 'Item B must NOT be salvaged without fresh confirmation');

  chkDestroy.checked = true;
  await chkDestroy.triggerAsync('change');
  globalThis.PerpetualDuskV41.focusedWorkshopItemUid = 'cr10_sock_a';
  mod.UiShell.renderAll();
  assert.equal(chkDestroy.checked, false, 'Jumping to another item via focusedWorkshopItemUid must clear confirmation');

  chkDestroy.checked = true;
  await chkDestroy.triggerAsync('change');
  await doc.getElementById('btnV41WsCommitCraft').click();
  assert.equal(live.getSession().inventory.some((x) => x.itemUid === 'cr10_sock_a'), false);
  assert.equal(chkDestroy.checked, false, 'Successful W10 salvage must immediately clear confirmation checkbox');
}

function exerciseHostPreActionTelemetryAndDefeatAttribution(mod) {
  mod.CoreSim.clearAllDefeatPostMortemsForTestV44();
  const wLive = mod.CoreSim.createInitialBattleWorldV4({
    build: mkBuild('c1_elementalist', '1A', { P: 10, Q: 10, T: 5, U: 5 }, 'L'),
    rng: mod.CoreSim.createRngStreamsV4(441005),
    enemies: [mkEnemy('e_tel_1', 50000, { name: '测遥测木桩', isEliteOrBoss: true })],
  });
  const v4Sess = {
    getLiveWorld: () => wLive,
    stepLiveFrame: (_emit, _mode, choose) => mod.CoreSim.stepFrameV4(wLive, { choose }),
  };
  const pm1A = mod.CoreSim.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((m) => m.masteryId === '1A');
  const pools1A = mod.CoreSim.evaluateSkillPoolsV4(wLive.build, wLive.hero.softSkills);
  const uCost = mod.CoreSim.resolveNativeSlotManaCostV44(wLive, 'U', pm1A.slots.U, pools1A);
  const pCost = mod.CoreSim.resolveNativeSlotManaCostV44(wLive, 'P', pm1A.slots.P, pools1A);
  assert.ok(pm1A.slots.U.baseCooldownFrames > 0 && uCost >= pCost);
  const preCastMana = uCost + Math.max(1, Math.min(pCost - 1, 2));
  assert.ok(preCastMana >= pCost && preCastMana - uCost < pCost);
  const cMock = {
    tick: 10,
    queuedManualSkill: 'light_bolt',
    queuedManualSkillExpireTick: 25,
    manualPreemptArmedV43: true,
    hero: { hp: 500, maxHp: 500, mana: preCastMana, mp: preCastMana, maxMana: 200, absorbShield: 0 },
    enemies: [{ id: 'e_tel_1', name: '测遥测木桩', hp: 50000, maxHp: 50000 }],
  };
  wLive.activeAction = null;
  wLive.hero.manaTacticalFloor = 0;
  for (const k of Object.keys(wLive.cooldownEndFrames)) wLive.cooldownEndFrames[k] = 0;
  wLive.cooldownEndFrames[pm1A.slots.T.skillId] = 999;
  mod.stepCommittedActionV4(v4Sess, cMock, mod.CoreSim.ChronicleRuntime, mod.CoreSim.ChronicleRuntime.getActiveSlot(), {}, {});
  assert.ok(wLive.cooldownEndFrames[pm1A.slots.U.skillId] > wLive.frame, 'Cast U entered cooldown on this frame');
  assert.ok(wLive.hero.mana < pCost, 'Post-cast mana dropped below P cost');
  const tacSnap = mod.CoreSim.getLiveTacticsTelemetrySnapshotHostV44(mod.CoreSim.ChronicleRuntime);
  assert.equal(tacSnap.totalDecisionPoints, 1);
  const uRow = tacSnap.slots.find((s) => s.slot === 'U');
  const pRow = tacSnap.slots.find((s) => s.slot === 'P');
  assert.equal(uRow.committedCasts, 1, 'Just-cast cooldown skill U must be recorded as committedCasts=1 rather than skipped by post-cast cooldown');
  assert.equal(pRow.nonCastByReason.mana_or_life_shortage, 0, 'Affordable P before Q cast must NOT be marked mana_or_life_shortage');
  assert.equal(pRow.nonCastByReason.preempted_by_higher_priority, 1, 'Affordable P must be marked preempted_by_higher_priority');

  mod.CoreSim.clearAllDefeatPostMortemsForTestV44();
  const slActive = mod.CoreSim.ChronicleRuntime.getActiveSlot();
  slActive.realm = 'softcore';
  const cDefeat = {
    tick: 120,
    hero: { hp: 90, maxHp: 300, mana: 100, mp: 100, maxMana: 100, absorbShield: 0, v41_dodge_pct: 0 },
    merc: { hp: 0, maxHp: 200, reviveTicks: 99 },
    belt: { rejuv: 0, heal: 0, mana: 0 },
    recentDmgWindow: [],
    enemies: [
      { id: 'sk_0', name: '普通骷髅', hp: 500, maxHp: 500, lvl: 60, atkDmg: 20, attackElement: 'phys', affixIds: ['cursed'], elapsed: 20, totalF: 20 },
      { id: 'gh_1', name: '精英电鬼', hp: 1200, maxHp: 1200, lvl: 65, atkDmg: 520, attackElement: 'light', affixIds: ['conviction_aura'], elapsed: 20, totalF: 20 },
    ],
  };
  const cursedName = mod.CoreSim.ENEMY_AFFIX_DEFS_V42.cursed.name;
  const convName = mod.CoreSim.ENEMY_AFFIX_DEFS_V42.conviction_aura.name;
  mod.stepEnemyCounterAndPotionsV4(cDefeat, mod.CoreSim.ChronicleRuntime, slActive, { v41Res: [0, 0, 0, 0, 0, 0], v41_dodge_pct: 0, est_evade_pct: 0 }, {}, cDefeat.enemies);
  const rep = mod.CoreSim.getLastDefeatPostMortemHostV44(mod.CoreSim.ChronicleRuntime);
  assert.ok(rep, 'Defeat post-mortem report must be captured');
  assert.equal(rep.fatalKillerNameZh, '精英电鬼', 'Killer must be the actual lethal attacker (enemies[1]), not alive[0]');
  assert.deepEqual(rep.fatalAffixLabelsZh, [convName], 'fatalAffixLabelsZh must contain ONLY lethal killer affixes');
  assert.deepEqual(rep.windowContributorAffixLabelsZh, [cursedName], 'Non-lethal 10s attackers affixes must be separated into windowContributorAffixLabelsZh');
}

async function verifyLiveUiAltarSafetyAndTelemetryPostMortem() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v44-10-'));
  const stub = path.join(tmpDir, 'stub.mjs');
  fs.writeFileSync(stub, 'export default null;\n');
  const entry = path.join(tmpDir, 'entry.ts');
  const out = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(entry, [
    `import ${JSON.stringify(path.join(ROOT, 'src/main.ts'))};`,
    `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
    `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
    `export { stepCommittedActionV4 } from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/shellCommittedActionV4.ts'))};`,
    `export { stepEnemyCounterAndPotionsV4 } from ${JSON.stringify(path.join(ROOT, 'src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4.ts'))};`,
  ].join('\n'));

  try {
    execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
      entry, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${out}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stub}`,
      '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
    ], { cwd: ROOT, stdio: 'pipe' });

    const doc = mountFullAppMiniDom();
    const mod = await import(pathToFileURL(out).href);
    await mod.UiShell.bootPerpetualDuskBrowserApp();

    doc.getElementById('inpV41HeroName').value = '资产与遥测验收';
    doc.getElementById('selV41Domain').value = 'normal';
    doc.getElementById('selV41MasteryId').value = '1A';
    await doc.getElementById('btnV41CreateFreshHero').click();

    const armorBase = mod.CoreSim.FORMAL_CATALOG_V41.getBaseById('v41_base_26_body_armor_norm');
    const partialRw = mkSocketedBaseItem('cr10_partial_r17', armorBase, [{ kind: 'rune', runeId: 'R17' }, { kind: 'empty' }]);
    const sockItemA = mkSocketedBaseItem('cr10_sock_a', armorBase, [{ kind: 'gem', gemId: 'gem_ruby_g1' }, { kind: 'empty' }]);
    const sockItemB = mkSocketedBaseItem('cr10_sock_b', armorBase, [{ kind: 'rune', runeId: 'R15' }, { kind: 'empty' }]);

    const cur = globalThis.PerpetualDuskV41.session.getSession();
    const seeded = {
      ...cur,
      wallet: { ...cur.wallet, gold: 100, arcaneDust: 50, forgeShards: 10, worldstoneEmbers: 3 },
      inventory: [partialRw, sockItemA, sockItemB],
    };
    const live = new mod.CoreSim.V41LiveSession({
      initialSession: seeded, catalog: mod.CoreSim.FORMAL_CATALOG_V41, gateway: mkMemCasGateway(seeded.rev),
    });
    globalThis.PerpetualDuskV41.session = live;
    mod.CoreSim.registerActiveV41SessionForHostV4(live);

    await exerciseUiW06AndW10Safety(mod, doc, live);
    exerciseHostPreActionTelemetryAndDefeatAttribution(mod);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const { api, cleanup } = loadCoreSimBundleV43();
try {
  verifyIssue1PureAltarPartialRunewordPolicy(api);
  verifyIssues3And4Assassin6ARFocusAndPenetration(api);
} finally {
  cleanup();
}
await verifyLiveUiAltarSafetyAndTelemetryPostMortem();
console.log('[V4.4.0.10 Gate GREEN] All 6 V4.4 Code Review fixes (W06 partial runeword crimson safety, W10 confirm isolation, 6A-R Boss focus Q detonation, 6A-R per-mine detonation-only penetration, pre-action tactical telemetry, and exact lethal killer/affix post-mortem attribution) ALL PASSED.');
process.exit(0);
