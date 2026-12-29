import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

function auditWebChunkBudgets() {
  const assetsDir = join(process.cwd(), 'dist', 'assets');
  const jsFiles = readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
  const chunks = jsFiles.map((f) => ({ file: f, kb: Number((statSync(join(assetsDir, f)).size / 1024).toFixed(1)) }));
  const codexChunk = chunks.find((c) => c.file.startsWith('ui-codex-reference-'));
  const indexChunk = chunks.find((c) => c.file.startsWith('index-'));
  assert.ok(codexChunk && codexChunk.kb > 100, `Expected split ui-codex-reference chunk, got ${JSON.stringify(chunks)}`);
  assert.ok(indexChunk && indexChunk.kb < 1350, `Expected index chunk < 1350 kB after codex split, got ${indexChunk?.kb} kB`);
  return chunks.sort((a, b) => b.kb - a.kb);
}

async function runBrowserXssAndStorageSafety(url, label) {
  const profile = mkdtempSync(join(tmpdir(), `pd-r14-${label}-`));
  let browser;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(url);
    await tab.waitFor('window.ChronicleRuntime && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase === "ACTIVE"');
    await tab.evalJs(`if (!ChronicleRuntime.hasActiveCharacter()) { inpV41HeroName.value = 'R14Safe'; btnV41CreateFreshHero.click(); }`);
    await tab.waitFor(`ChronicleRuntime.hasActiveCharacter()`);

    const xss = await tab.evalJs(`(async () => {
      Game.paused = true;
      window.__r14XssFired = false;
      const payload = '<img src="x" onerror="window.__r14XssFired=true"><b>Hero&X</b>';
      const sl = ChronicleRuntime.getActiveSlot();
      const origName = sl.heroName;
      const origFallen = sl.isFallenHardcore;
      const origEpitaph = sl.epitaph;
      sl.heroName = payload;
      sl.isFallenHardcore = true;
      sl.epitaph = '陨落于 ' + payload;
      try {
        ChronicleRuntime.renderExpeditionAndSlotsUI();
        ChronicleRuntime.renderArchiveModalBody();
        Stage8Runtime.renderOfflineModalContent();
        if (typeof SanctuaryBuildAndCodex !== 'undefined' && typeof SanctuaryBuildAndCodex.renderCampfireSelectorUI === 'function') {
          SanctuaryBuildAndCodex.renderCampfireSelectorUI();
        }
        await new Promise((r) => setTimeout(r, 80));
        const ids = ['slotSwitcherPills', 'archiveSlotsTable', 'hallOfFallenList', 'offlineModalBody', 'campfireRosterDrawer'];
        const injected = {};
        const preserved = {};
        for (const id of ids) {
          const el = document.getElementById(id);
          injected[id] = el ? el.querySelectorAll('img[src="x"], b').length : -1;
          preserved[id] = el ? el.textContent.includes('<img src="x"') : false;
        }
        return { fired: Boolean(window.__r14XssFired), injected, preserved, version: document.body.textContent.includes('4.8.0') || Boolean(window.PerpetualDuskV41) };
      } finally {
        sl.heroName = origName;
        sl.isFallenHardcore = origFallen;
        sl.epitaph = origEpitaph;
        ChronicleRuntime.renderExpeditionAndSlotsUI();
      }
    })()`);

    assert.equal(xss.fired, false, `${label}: XSS payload executed!`);
    for (const [id, count] of Object.entries(xss.injected)) {
      assert.equal(count, 0, `${label}: raw markup injected in #${id}: ${count}`);
    }
    assert.equal(xss.preserved.slotSwitcherPills, true, `${label}: slotSwitcherPills lost escaped text`);
    assert.equal(xss.preserved.archiveSlotsTable, true, `${label}: archiveSlotsTable lost escaped text`);
    assert.equal(xss.preserved.hallOfFallenList, true, `${label}: hallOfFallenList lost escaped text`);
    assert.equal(xss.preserved.offlineModalBody, true, `${label}: offlineModalBody lost escaped text`);
    assert.deepEqual(tab.pageErrors, []);
    return xss;
  } finally {
    await browser?.close();
    removeBrowserProfile(profile);
  }
}

async function startSingleFileServer(cwd, port) {
  const html = readFileSync(join(cwd, 'dist-singlefile/index.html'));
  const srv = createServer((_req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => srv.listen(port, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${port}/`, close: () => new Promise((r) => srv.close(r)) };
}

const chunks = auditWebChunkBudgets();
const webSrv = await startVitePreviewServer(process.cwd(), await getFreePort());
const sfSrv = await startSingleFileServer(process.cwd(), await getFreePort());
try {
  const webXss = await runBrowserXssAndStorageSafety(webSrv.url, 'web');
  const sfXss = await runBrowserXssAndStorageSafety(sfSrv.url, 'singlefile');
  console.log('PASS: test_v48_r14_save_security_and_chunks', JSON.stringify({ maxChunkKb: chunks[0]?.kb, chunkCount: chunks.length, webXss: webXss.injected, sfXss: sfXss.injected }));
} finally {
  await webSrv.close();
  await sfSrv.close();
}
