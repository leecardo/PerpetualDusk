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

async function checkClipboard(tab, label) {
    const copied = await tab.evalJs(`(async () => {
      const prior = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      const command = Object.getOwnPropertyDescriptor(document, 'execCommand');
      const count = document.querySelectorAll('textarea').length;
      const mock = value => Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
      try {
        mock({ writeText: async () => { throw new Error('denied'); } });
        const denied = await window.copyTextSafe('R14');
        mock(undefined);
        document.execCommand = cmd => cmd === 'copy' && document.activeElement.value === 'R14';
        const offline = await window.copyTextSafe('R14');
        return { denied, offline, cleaned: document.querySelectorAll('textarea').length === count };
      } finally {
        if (prior) Object.defineProperty(navigator, 'clipboard', prior); else delete navigator.clipboard;
        if (command) Object.defineProperty(document, 'execCommand', command); else delete document.execCommand;
      }
    })()`);
    assert.deepEqual(copied, { denied: false, offline: true, cleaned: true }, `${label}: copy fallback`);
}

async function checkPreviews(tab, label) {
    const plan = await tab.evalJs(`(() => {
      document.getElementById('btnSmartAllocComboAll').click();
      const banner = document.getElementById('charAllocPreviewConfirmBanner');
      const cancel = banner.querySelector('[data-char-plan-cancel]');
      const result = {
        summary: banner.textContent.includes('双职推荐配点'),
        confirm: !!banner.querySelector('[data-char-plan-confirm]:enabled'),
      };
      cancel.click();
      return { ...result, closed: banner.classList.contains('hidden') };
    })()`);
    assert.deepEqual(plan, { summary: true, confirm: true, closed: true }, `${label}: allocation preview`);

    const charm = await tab.evalJs(`(() => {
      const uid = 'R14" data-modal-delete="wrong&slot';
      const name = '<b>护符</b>&amp;';
      const original = Stage6Runtime.reserveCharms;
      try {
        Stage6Runtime.reserveCharms = [{ uid, name, w: 1, h: 1, color: 'test" data-extra="unexpected' }];
        Stage6Runtime.renderCharmMatrixUI();
        const list = document.getElementById('charmReserveList');
        const button = list.querySelector('[data-inspect-reserve-charm]');
        return {
          literal: button.textContent.includes(name),
          uid: button.dataset.inspectReserveCharm === uid && list.querySelector('[data-lock-charm]').dataset.lockCharm === uid,
          injected: !!list.querySelector('b, [data-modal-delete], [data-extra]'),
        };
      } finally {
        Stage6Runtime.reserveCharms = original;
        Stage6Runtime.renderCharmMatrixUI();
      }
    })()`);
    assert.deepEqual(charm, { literal: true, uid: true, injected: false }, `${label}: unsafe charm preview`);

    const routes = await tab.evalJs(`(() => {
      const sl = ChronicleRuntime.getActiveSlot();
      const original = sl.slotId;
      try {
        sl.slotId = 'R14" data-extra="test&slot';
        Stage8Runtime.renderOfflineModalContent();
        const route = document.querySelector('#offlineModalBody [data-slot-route]');
        Stage8Runtime.renderOfflineModalContent();
        return route.isConnected && route.dataset.slotRoute === sl.slotId && route.options.length > 0 && !route.hasAttribute('data-extra');
      } finally {
        sl.slotId = original;
        Stage8Runtime.renderOfflineModalContent();
      }
    })()`);
    assert.equal(routes, true, `${label}: offline route identity`);
}

async function checkMapFields(tab, label) {
  const safe = await tab.evalJs(`(() => {
    const sl = ChronicleRuntime.getActiveSlot();
    const curr = ChronicleRuntime.getCurrentDagNode();
    const next = sl.dagNodes.find(n => n.nodeId === curr.nextNodeIds[0]);
    const original = { name: curr.name, mod: curr.mod, nextNodeIds: curr.nextNodeIds };
    const branch = { name: next.name, mod: next.mod, nodeId: next.nodeId };
    const boss = sl.dagNodes.find(n => n.type === 'boss' && n.depth > curr.depth);
    const bossName = boss.name;
    const mode = RuinsUxRuntime.cruiseMode;
    const marker = '<b data-map-marker>地图&amp;</b>';
    const id = 'route" data-map-marker="1';
    try {
      Object.assign(curr, { name: marker, mod: marker, nextNodeIds: [id] });
      Object.assign(next, { name: marker, mod: marker, nodeId: id });
      ChronicleRuntime.renderExpeditionAndSlotsUI();
      Stage9Runtime.renderDrawerBranches();
      boss.name = '魔神·' + marker;
      const guide = document.getElementById('expeditionAutoGuideStrip');
      const guideSafe = ['manual', 'full_auto'].every(mode => {
        RuinsUxRuntime.cruiseMode = mode;
        RuinsUxRuntime.renderExpeditionAutoGuide();
        return !guide.querySelector('[data-map-marker]') && guide.textContent.split(marker).length === 3;
      });
      return guideSafe && [[roguelikeMapGrid, 'data-dag-next'], [drawerNextBranchesBox, 'data-drawer-next']].every(([box, attr]) =>
        !box.querySelector('[data-map-marker]') && box.textContent.includes(marker) &&
        box.querySelector('[' + attr + ']')?.getAttribute(attr) === id);
    } finally {
      Object.assign(curr, original);
      Object.assign(next, branch);
      boss.name = bossName;
      RuinsUxRuntime.cruiseMode = mode;
      RuinsUxRuntime.renderExpeditionAutoGuide();
      ChronicleRuntime.renderExpeditionAndSlotsUI();
      Stage9Runtime.renderDrawerBranches();
    }
  })()`);
  assert.equal(safe, true, `${label}: map fields must remain literal text and intact IDs`);
}

async function runBrowserXssAndStorageSafety(url, label) {
  const profile = mkdtempSync(join(tmpdir(), `pd-r14-${label}-`));
  let browser;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(url);
    await tab.waitFor('window.ChronicleRuntime && window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot()?.phase === "ACTIVE"');
    const preview = await tab.evalJs(`(() => {
      const input = document.getElementById('inpCampfireHeroName');
      const card = document.getElementById('campfireStep4SummaryCard');
      const original = input.value;
      const show = name => {
        input.value = name;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return card.firstElementChild.textContent.split(' · ')[0];
      };
      try {
        const invalid = show('<b>Hero</b>');
        const markup = !!card.querySelector('b');
        const valid = show('  先驱&amp;A  ');
        return { invalid, markup, valid };
      } finally { show(original); }
    })()`);
    assert.deepEqual(preview, { invalid: '未命名', markup: false, valid: '先驱&amp;A' }, `${label}: unsafe name preview`);
    await tab.evalJs(`if (!ChronicleRuntime.hasActiveCharacter()) { inpV41HeroName.value = 'R14Safe'; btnV41CreateFreshHero.click(); }`);
    await tab.waitFor(`ChronicleRuntime.hasActiveCharacter()`);
    await checkPreviews(tab, label);
    await checkClipboard(tab, label);
    await checkMapFields(tab, label);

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
        return { fired: Boolean(window.__r14XssFired), injected, preserved, version: document.body.textContent.includes('4.8.6') || Boolean(window.PerpetualDuskV41) };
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
  console.log('PASS: R14 browser save security and chunks', JSON.stringify({ maxChunkKb: chunks[0]?.kb, chunkCount: chunks.length, webXss: webXss.injected, sfXss: sfXss.injected }));
} finally {
  await webSrv.close();
  await sfSrv.close();
}
