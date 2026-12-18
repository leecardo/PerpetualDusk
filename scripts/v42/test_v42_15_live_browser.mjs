import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { launchChromiumBrowser, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';

const server = await startStaticDistServer(resolve('dist'));
const browsers = [];
const ready = 'window.ChronicleRuntime?.initialized && window.PerpetualDuskV41?.session && PerpetualDuskV41.tabLeaseCoordinator?.getSnapshot().subState === "active"';
try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844, mobile: true }]) {
    const browser = await launchChromiumBrowser();
    browsers.push(browser);
    const { cdp } = await browser.openTab(server.origin, viewport);
    await cdp.waitFor(ready);
    await cdp.evalAsync(`
      document.getElementById('inpV41HeroName').value = '真实秘境验收';
      document.getElementById('selV41MasteryId').value = '4A';
      document.getElementById('btnV41CreateFreshHero').click();
    `);
    await cdp.waitFor('PerpetualDuskV41.session.getSession().heroMeta.heroName === "真实秘境验收"');
    // Funding/progression is test setup only; payment, checkpoint and archive paths below are production code.
    await cdp.evalAsync(`
      Game.paused = true;
      const cr = ChronicleRuntime, slot = cr.getActiveSlot();
      Object.assign(slot, { level: 90, xp: 0, difficulty: 'hell', hellTormentTier: 3,
        clearedDifficulties: ['normal', 'nightmare', 'hell'], currentNodeId: 'd0_camp', battleTrackMode: 'expedition' });
      await syncV41HeroProgressionFromHostSlotV4(slot);
      cr.v4Session.syncFromShellSlot(slot);
      const live = PerpetualDuskV41.session;
      const result = await live.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: live.getSession().rev,
        claimId: live.getSession().claimWatermark + 1, areaLevel: 90, goldGain: 20000, rollEquipmentDrop: false });
      if (!result.ok) throw new Error(JSON.stringify(result));
      await cr.flushToIdb(true);
      document.querySelector('[data-tab="workshop"]').click();
      document.querySelector('[data-ws="pandemonium"]').click();
    `);
    const click = action => cdp.evalAsync(`document.querySelector('[data-eg-action="${action}"]').click();`);
    await cdp.waitFor('document.querySelector("[data-eg-action=\\"open:0\\"]:not(:disabled)")');
    const before = await cdp.evalAsync('return PerpetualDuskV41.session.getSession().wallet.gold;');
    await click('open:0');
    await click('cancel');
    assert.equal(await cdp.evalAsync('return PerpetualDuskV41.session.getSession().wallet.gold;'), before);
    await click('open:0');
    await cdp.evalAsync('document.querySelector("[data-eg-action=commit]").click(); document.querySelector("[data-eg-action=commit]").click();');
    try { await cdp.waitFor('!document.querySelector("[data-endgame-owner=v42] [role=dialog]")'); }
    catch (error) { throw new Error(`${error.message}\n${await cdp.evalAsync('return document.querySelector("[data-endgame-owner=v42] [role=dialog]")?.textContent;')}`); }
    const paid = await cdp.evalAsync(`
      Game.paused = true;
      await waitForV41SettlementDrainV4();
      const cr = ChronicleRuntime, s = PerpetualDuskV41.session.getSession();
      const state = cr.getActiveRealmObj().realmCharactersV42[s.slotId + ':' + s.heroMeta.createdLogicalMs];
      return { gold: s.wallet.gold, encounter: state.encounter, enemies: Game.combat.enemies.length };
    `);
    assert.equal(paid.gold, before - 15000);
    assert.equal(paid.enemies, 8);
    assert.equal(paid.encounter.realmKind, 'secret_cow');
    await cdp.evalAsync(`
      Game.combat.hero.hp = Math.min(Game.combat.hero.hp, 77);
      stepSingleTick();
      await waitForV41SettlementDrainV4();
      document.getElementById('btnCampfireExportArchive').click();
    `);
    await cdp.waitFor('document.getElementById("txtCampfireArchiveCode").value.startsWith("PD-CHRONICLE-V41-BUNDLE-")');
    const snapshot = await cdp.evalAsync(`
      const cr = ChronicleRuntime, s = PerpetualDuskV41.session.getSession();
      return { code: document.getElementById('txtCampfireArchiveCode').value,
        encounter: cr.getActiveRealmObj().realmCharactersV42[s.slotId + ':' + s.heroMeta.createdLogicalMs].encounter };
    `);
    assert.equal(snapshot.encounter.checkpointNumber, 1);
    assert.ok(snapshot.encounter.checkpoint.combat.hero.hp < snapshot.encounter.checkpoint.combat.hero.maxHp, 'damaged checkpoint must not heal to full');
    const restoredBrowser = await launchChromiumBrowser();
    browsers.push(restoredBrowser);
    const { cdp: restored } = await restoredBrowser.openTab(server.origin, viewport);
    await restored.waitFor(ready);
    await restored.evalAsync(`
      Game.paused = true;
      window.confirm = () => true;
      document.getElementById('txtCampfireArchiveCode').value = ${JSON.stringify(snapshot.code)};
      document.getElementById('btnCampfireImportArchive').click();
    `);
    await restored.waitFor('PerpetualDuskV41.session.getSession().heroMeta.heroName === "真实秘境验收"');
    const checkRestored = async () => {
      const result = await restored.evalAsync(`
        Game.paused = true;
        const cr = ChronicleRuntime, s = PerpetualDuskV41.session.getSession();
        return { gold: s.wallet.gold, encounter: cr.getActiveRealmObj().realmCharactersV42[s.slotId + ':' + s.heroMeta.createdLogicalMs].encounter };
      `);
      assert.equal(result.gold, before - 15000);
      assert.deepEqual(result.encounter, snapshot.encounter);
    };
    await checkRestored();
    await restored.send('Page.reload', { ignoreCache: true });
    await restored.waitFor(ready);
    await checkRestored();
    await restored.evalAsync(`
      document.querySelector('[data-tab="workshop"]').click();
      document.querySelector('[data-ws="pandemonium"]').click();
      document.querySelector('[data-eg-action="abandon"]').click();
      document.querySelector('[data-eg-action="commit"]').click();
    `);
    await restored.waitFor('!document.querySelector("[data-endgame-owner=v42] [role=dialog]")');
    const terminal = await restored.evalAsync(`
      const cr = ChronicleRuntime, s = PerpetualDuskV41.session.getSession();
      return { gold: s.wallet.gold, state: cr.getActiveRealmObj().realmCharactersV42[s.slotId + ':' + s.heroMeta.createdLogicalMs] };
    `);
    assert.equal(terminal.gold, before - 15000);
    assert.equal(terminal.state.encounter, null);
    assert.equal(terminal.state.lastTerminal.outcome, 'abandon');
    assert.deepEqual(cdp.getPageErrors(), []);
    assert.deepEqual(restored.getPageErrors(), []);
    console.log(`.15 browser ${viewport.width}px: real confirmation/cancel/duplicate payment → frame checkpoint → fresh-device archive → cold restore → non-refundable abandon`);
    await browser.shutdown();
    await restoredBrowser.shutdown();
  }
} finally {
  for (const browser of browsers) await browser.shutdown();
  await server.close();
}
