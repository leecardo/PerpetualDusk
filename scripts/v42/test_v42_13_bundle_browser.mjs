import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { launchChromiumBrowser, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';

const server = await startStaticDistServer(resolve('dist'));
const browsers = [];
try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844, mobile: true }]) {
    const sourceBrowser = await launchChromiumBrowser();
    browsers.push(sourceBrowser);
    const { cdp: source } = await sourceBrowser.openTab(server.origin, viewport);
    const ready = 'Boolean(window.ChronicleRuntime?.initialized && window.PerpetualDuskV41?.exportBundleArchive && window.PerpetualDuskV41?.session && window.PerpetualDuskV41.tabLeaseCoordinator?.getSnapshot().subState === "active")';
    await source.waitFor(ready);
    for (const [domain, name] of [['normal', '普通一'], ['normal', '普通二'], ['expert', '专家一']]) {
      await source.evalAsync(`
        document.getElementById('inpV41HeroName').value = ${JSON.stringify(name)};
        document.getElementById('selV41Domain').value = ${JSON.stringify(domain)};
        document.getElementById('selV41MasteryId').value = '4A';
        document.getElementById('btnV41CreateFreshHero').click();
      `);
      await source.waitFor(`window.PerpetualDuskV41.session.getSession().heroMeta.heroName === ${JSON.stringify(name)}`);
    }
    await source.evalAsync(`
      Game.paused = true;
      ChronicleRuntime.realms['softcore:pioneer_s1'].pandemonium.keys.terror = 3;
      ChronicleRuntime.unclaimedOfflineSeconds = 120;
      ChronicleRuntime.realms['hardcore:pioneer_s1'].pandemonium.pendingRightFixture = { id: 'right:1', claimed: false };
      ChronicleRuntime.realms['hardcore:pioneer_s1'].pandemonium.encounterFixture = { phase: 'active', life: 31, rng: 123 };
      document.getElementById('btnCampfireExportArchive').click();
    `);
    await source.waitFor(`document.getElementById('txtCampfireArchiveCode').value.startsWith('PD-CHRONICLE-V41-BUNDLE-')`);
    const exported = await source.evalAsync(`
      const code = document.getElementById('txtCampfireArchiveCode').value;
      const payload = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.slice('PD-CHRONICLE-V41-BUNDLE-'.length)), c => c.charCodeAt(0))));
      return { code, payload };
    `);
    assert.equal(exported.payload.host.slots.length, 3);
    assert.equal(exported.payload.envelopes.length, 3);
    assert.equal(exported.payload.host.unclaimedOfflineSeconds, 120);
    assert.equal(exported.payload.host.realms['softcore:pioneer_s1'].pandemonium.keys.terror, 3);
    assert.deepEqual(exported.payload.host.realms['hardcore:pioneer_s1'].pandemonium.pendingRightFixture, { id: 'right:1', claimed: false });
    assert.deepEqual(exported.payload.host.realms['hardcore:pioneer_s1'].pandemonium.encounterFixture, { phase: 'active', life: 31, rng: 123 });

    const targetBrowser = await launchChromiumBrowser();
    browsers.push(targetBrowser);
    const { cdp: target } = await targetBrowser.openTab(server.origin, viewport);
    await target.waitFor(ready);
    await target.evalAsync(`
      window.confirm = () => true;
      document.getElementById('txtCampfireArchiveCode').value = ${JSON.stringify(exported.code)};
      document.getElementById('btnCampfireImportArchive').click();
    `);
    await target.waitFor('ChronicleRuntime.slots.length === 3 && PerpetualDuskV41.session.getSession().heroMeta.heroName === "专家一"');
    for (let reload = 0; reload < 3; reload++) {
      if (reload) {
        await target.send('Page.reload', { ignoreCache: true });
        await target.waitFor(ready);
      }
      const result = await target.evalAsync(`
        Game.paused = true;
        const cr = ChronicleRuntime;
        return { names: cr.slots.map(s => s.heroName), active: cr.getActiveSlot().heroName,
          pending: cr.realms['hardcore:pioneer_s1'].pandemonium.pendingRightFixture,
          encounter: cr.realms['hardcore:pioneer_s1'].pandemonium.encounterFixture,
          seconds: cr.unclaimedOfflineSeconds, keys: cr.realms['softcore:pioneer_s1'].pandemonium.keys.terror,
          session: PerpetualDuskV41.session.getSession().heroMeta.heroName };
      `);
      assert.deepEqual(result.names, ['普通一', '普通二', '专家一']);
      assert.equal(result.active, '专家一');
      assert.equal(result.session, '专家一');
      assert.equal(result.seconds, 120);
      assert.equal(result.keys, 3);
      assert.deepEqual(result.pending, { id: 'right:1', claimed: false });
      assert.deepEqual(result.encounter, { phase: 'active', life: 31, rng: 123 });
      assert.equal(await target.evalAsync('return await ChronicleRuntime.flushToIdb(true);'), true);
    }
    assert.deepEqual(source.getPageErrors(), []);
    assert.deepEqual(target.getPageErrors(), []);
    console.log(`F02 / M18 browser ${viewport.width}×${viewport.height}: lobby export, fresh-device restore, normal/expert/secondary slots, three cold reads`);
    await sourceBrowser.shutdown();
    await targetBrowser.shutdown();
  }
} finally {
  for (const browser of browsers) await browser.shutdown();
  await server.close();
}
