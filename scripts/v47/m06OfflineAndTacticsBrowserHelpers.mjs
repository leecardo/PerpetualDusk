/**
 * PerpetualDusk V4.7fix · M06 Browser Assertions for FIX-01 (Read-Only Offline Modal & Cold Reopen)
 * and FIX-15 (Live 2B-L / 4B Tactics Reason Telemetry & Posture Sync).
 */
import assert from 'node:assert/strict';

export async function verifyLiveTacticsTelemetryInBrowser(tab, expectedKind) {
  const res = await tab.evalJs(`(() => {
    document.querySelector('[data-tab="character"]')?.click();
    document.querySelector('[data-char-subtab="gambit"]')?.click();
    window.renderAll?.();
    const el = document.querySelector('#v44TacticsDecisionTelemetryPanel [data-v47-live-tactics-reason]');
    return {
      kind: el?.getAttribute('data-v47-live-tactics-reason') || null,
      text: el?.textContent || '',
    };
  })()`);
  assert.equal(res.kind, expectedKind, `Expected live tactics reason kind=${expectedKind}, got ${JSON.stringify(res)}`);
  if (expectedKind === '2B-L') {
    assert.ok(res.text.includes('本职瘟毒') && res.text.includes('非消耗催化'), `2B-L tactics telemetry missing copy: ${res.text}`);
  }
}

async function verify4BPostureLiveSyncInTab(tabA) {
  const t4B = await tabA.evalJs(`(async () => {
    const sl = window.ChronicleRuntime.getActiveSlot();
    sl.level = 16;
    await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
    document.querySelector('[data-tab="character"]')?.click();
    document.querySelector('[data-char-subtab="skills"]')?.click();
    window.renderAll?.();
    for (let i = 0; i < 6; i++) document.querySelector('[data-v44-pri-slot-card="P"] button[data-alloc-amt="1"]')?.click();
    for (let i = 0; i < 4; i++) document.querySelector('[data-v44-pri-slot-card="Q"] button[data-alloc-amt="1"]')?.click();
    await window.waitForV41SettlementDrainV4?.();
    window.renderAll?.();
    document.querySelector('#priBranchSwitchBar [data-switch-branch="L"]')?.click();
    await window.waitForV41SettlementDrainV4?.();
    document.querySelector('[data-char-subtab="gambit"]')?.click();
    window.renderAll?.();
    const out = {};
    for (const p of ['speed', 'balanced', 'survival']) {
      document.querySelector('#gambitPresetBtnGroup [data-gambit-preset="' + p + '"]')?.click();
      out[p] = document.querySelector('#v44TacticsDecisionTelemetryPanel [data-v47-live-tactics-reason="4B"]')?.textContent || '';
    }
    document.querySelector('[data-tab="battle"]')?.click();
    return out;
  })()`);
  assert.ok(t4B.speed.includes('1 层') && t4B.speed.includes('36% 安全线'), `4B speed posture missing 1层/36%: ${t4B.speed}`);
  assert.ok(t4B.balanced.includes('2 层') && t4B.balanced.includes('42% 安全线'), `4B balanced posture missing 2层/42%: ${t4B.balanced}`);
  assert.ok(t4B.survival.includes('2 层') && t4B.survival.includes('50% 安全线'), `4B survival posture missing 2层/50%: ${t4B.survival}`);
}

async function runRealWaypointWavesAndModalChecks(tabA) {
  return tabA.evalJs(`(async () => {
    window.Game.paused = true;
    const cr = window.ChronicleRuntime, sl = cr.getActiveSlot(), live = window.PerpetualDuskV41.session;
    await live.commitIntent({ kind: 'claim_starter_provision', expectedRev: live.getSession().rev });
    sl.merc = { hired: true, type: 'a2_might', aura: 'might', sunderEnabled: true };
    Object.assign(sl, { level: 70, xp: 0, unlockedActsByDiff: { normal: [1] }, clearedDifficulties: ['normal'] });
    sl.charBuild = { allocationVersion: 1, doctrine: 'A', branchChoice: 'L', secDoctrine: 'A',
      secMode: 'dual_class', priSkills: [15, 15, 10, 5, 0, 0], secSkills: [0, 0, 0, 0],
      str: 180, dex: 80, vit: 220, ene: 60 };
    await window.syncV41HeroProgressionFromHostSlotV4(sl);
    cr.v4Session.syncFromShellSlot(sl);
    await cr.flushToIdb(true);
    if (!cr.selectDirectWaypoint('wp_a1_countess')) throw new Error('Waypoint wp_a1_countess unavailable');
    await cr.waitForPendingHostSaves();
    const stepWaves = async (targetCount) => {
      let cleared = 0;
      for (let t = 0; t < 35000 && cleared < targetCount; t++) {
        const wave = sl.waypointWaveNumber;
        window.Game.combat.hero.hp = window.Game.combat.hero.maxHp;
        window.stepSingleTick();
        if (sl.waypointWaveNumber === wave) continue;
        await window.waitForV41SettlementDrainV4();
        await cr.waitForPendingHostSaves();
        window.Game.combat.hero.hp = window.Game.combat.hero.maxHp;
        cleared += 1;
      }
      return cleared;
    };
    await stepWaves(10);
    const key = sl.offlineActiveKeyV42;
    const before = JSON.parse(JSON.stringify(sl.waypointOfflineQualByKey[key]));
    window.Stage8Runtime.openOfflineDispatchModal(0);
    window.Stage8Runtime.renderOfflineModalContent();
    window.Stage8Runtime.renderOfflineModalContent();
    document.dispatchEvent(new Event('visibilitychange'));
    const modalHtml10 = document.getElementById('offlineModalBody')?.textContent || '';
    document.getElementById('btnCloseOfflineModal')?.click();
    const after10 = JSON.parse(JSON.stringify(sl.waypointOfflineQualByKey[key]));
    await stepWaves(5);
    window.Stage8Runtime.openOfflineDispatchModal(0);
    window.Stage8Runtime.renderOfflineModalContent();
    document.getElementById('btnCloseOfflineModal')?.click();
    const after15 = JSON.parse(JSON.stringify(sl.waypointOfflineQualByKey[key]));
    await cr.flushToIdb(true);
    return { key, before, after10, after15, modalHtml10 };
  })()`);
}

export async function verify4BPostureSyncAndOfflineModalReadOnlyInBrowser(browser, tabA, webUrl, viewport, readyExpr) {
  await verify4BPostureLiveSyncInTab(tabA);
  const modal10 = await runRealWaypointWavesAndModalChecks(tabA);
  assert.equal(modal10.before.status, 'verifying');
  assert.equal(modal10.after10.status, 'verifying', 'FIX-01 browser: 10-wave verifying must not reset to locked');
  assert.equal(modal10.after10.completedRounds, 2, 'FIX-01 browser: 10-wave completedRounds must remain 2');
  assert.ok(modal10.modalHtml10.includes('2/3'), `FIX-01 browser modal must display 2/3 rounds: ${modal10.modalHtml10}`);
  assert.equal(modal10.after15.status, 'unlocked', 'FIX-01 browser: 15-wave unlocked must not mutate to reverify_build_changed');
  assert.equal(modal10.after15.completedRounds, 3);

  const hold = await browser.openTab('about:blank', viewport);
  await tabA.close();
  const tabReopen = await browser.openTab(webUrl, viewport);
  await hold.close();
  await tabReopen.waitFor(readyExpr, 20000);
  const coldCheck = await tabReopen.evalJs(`(async () => {
    window.Game.paused = true;
    const sl = window.ChronicleRuntime.getActiveSlot();
    const live = window.PerpetualDuskV41.session;
    window.Stage8Runtime.openOfflineDispatchModal(0);
    window.Stage8Runtime.renderOfflineModalContent();
    const coldQual = JSON.parse(JSON.stringify(sl.waypointOfflineQualByKey[${JSON.stringify(modal10.key)}]));
    const s0 = live.getSession();
    await live.commitIntent({
      kind: 'settle_wave_loot_v41', expectedRev: s0.rev, claimId: s0.claimWatermark + 1,
      areaLevel: 20, goldGain: 5000, dustGain: 10, shardGain: 2, emberGain: 0, rollEquipmentDrop: false,
    });
    await live.commitIntent({
      kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_29_amulet_norm', guaranteedOpenSockets: 0,
    });
    const amu = live.getSession().inventory.at(-1);
    await live.commitIntent({ kind: 'equip_hero_item', expectedRev: live.getSession().rev, itemUid: amu.itemUid, targetSlot: 'amulet' });
    await window.waitForV41SettlementDrainV4?.();
    window.Stage8Runtime.renderOfflineModalContent();
    const modalAfterSwap = document.getElementById('offlineModalBody')?.textContent || '';
    document.getElementById('btnCloseOfflineModal')?.click();
    sl.battleTrackMode = 'expedition';
    sl.activeWaypointId = null;
    return { coldQual, modalAfterSwap };
  })()`);
  assert.equal(coldCheck.coldQual.status, 'unlocked', 'Cold reopen must preserve 15-wave unlocked status');
  assert.equal(coldCheck.coldQual.completedRounds, 3);
  assert.ok(coldCheck.modalAfterSwap.includes('复验') || coldCheck.modalAfterSwap.includes('变更'), `Real gear swap must trigger reverify display: ${coldCheck.modalAfterSwap}`);
  return tabReopen;
}
