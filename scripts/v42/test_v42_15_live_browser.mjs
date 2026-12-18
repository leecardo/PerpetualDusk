import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChromiumBrowser, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { reportPath } from '../v41/release_version_meta.mjs';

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
        claimId: live.getSession().claimWatermark + 1, areaLevel: 90, goldGain: 20000, dustGain: 450, emberGain: 25, rollEquipmentDrop: false });
      if (!result.ok) throw new Error(JSON.stringify(result));
      const ledger = cr.getActiveRealmObj().pandemonium;
      Object.assign(ledger, { keys: { terror: 1, hate: 1, destruction: 1 },
        organs: { horn: 1, eye: 1, brain: 1 }, despairSigils: 3, worldEventPct: 0 });
      cr.projectPandemoniumLedger(ledger);
      if (!await cr.flushToIdb(true)) throw new Error('Failed to prepare realm ledger');
      document.querySelector('[data-tab="workshop"]').click();
      document.querySelector('[data-ws="pandemonium"]').click();
    `);
    const click = action => cdp.evalAsync(`document.querySelector('[data-eg-action="${action}"]').click();`);
    await cdp.waitFor('document.querySelector("[data-eg-action=\\"open:0\\"]:not(:disabled)")');
    await verifyWorkbench(cdp, viewport);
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

// Physical coordinate hit-testing + Escape focus return across key craft, portals, altar & forced summon
async function verifyWorkbench(cdp, viewport) {
  const assets = () => cdp.evalAsync(`
    Game.paused = true;
    await waitForV41SettlementDrainV4();
    const s = PerpetualDuskV41.session.getSession(), r = ChronicleRuntime.getActiveRealmObj(), p = r.pandemonium;
    const ch = r.realmCharactersV42?.[s.slotId + ':' + s.heroMeta.createdLogicalMs];
    return { gold: s.wallet.gold, dust: s.wallet.arcaneDust, ember: s.wallet.worldstoneEmbers,
      keys: p.keys, organs: p.organs, sigils: p.despairSigils, kind: ch?.encounter?.realmKind ?? null };
  `);
  async function physClick(action) {
    const selector = JSON.stringify('[data-eg-action="' + action + '"]:not(:disabled)');
    await cdp.waitFor('!!document.querySelector(' + selector + ')');
    const { x, y, hit } = await cdp.evalAsync(`
      const e = document.querySelector(${selector});
      e.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise(requestAnimationFrame);
      const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      return { x, y, hit: document.elementFromPoint(x, y)?.closest('button')?.dataset.egAction };
    `);
    assert.equal(hit, action);
    if (viewport.mobile) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      }
    }
  }
  const closed = () => cdp.waitFor('!document.querySelector("[data-eg-action=commit]")');
  const confirm = async (action) => { await physClick(action); await physClick('commit'); await closed(); };
  let before = await assets();
  await physClick('open:0');
  await cdp.waitFor('document.activeElement?.dataset?.egAction === "cancel"');
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(reportPath(`live-confirm-${viewport.width}.png`), Buffer.from(shot.data, 'base64'));
  for (const type of ['keyDown', 'keyUp']) {
    await cdp.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  }
  await closed();
  assert.equal(await cdp.evalAsync('return document.activeElement?.dataset?.egAction;'), 'open:0');
  assert.deepEqual(await assets(), before);
  await confirm('key:1');
  assert.deepEqual(await assets(), { ...before, dust: before.dust - 150, keys: { ...before.keys, hate: before.keys.hate + 1 } });
  for (const [kind, action] of [['mini_uber', 'open:1'], ['uber_tristram', 'open:2'],
    ['wt3_pinnacle', 'open:3'], ['wt3_pinnacle', 'open:4'], ['world_dclone', 'open:6']]) {
    before = await assets();
    await physClick(action);
    await physClick('cancel');
    await closed();
    assert.deepEqual(await assets(), before);
    await confirm(action);
    const expected = structuredClone(before);
    expected.kind = kind;
    if (kind === 'mini_uber') for (const k of Object.keys(expected.keys)) expected.keys[k]--;
    else if (kind === 'uber_tristram') for (const k of Object.keys(expected.organs)) expected.organs[k]--;
    else if (action === 'open:3') expected.sigils -= 3;
    else expected.ember -= 6;
    assert.deepEqual(await assets(), expected);
    await confirm('abandon');
    assert.deepEqual(await assets(), { ...expected, kind: null });
  }
  console.log('M20', viewport.width, 'Escape, focus, key(150 dust), portals, altar, forced summon and non-refundable payments OK');
}
