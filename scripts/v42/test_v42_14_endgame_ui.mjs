#!/usr/bin/env node
/** .14 M17/M20 UI contract fixtures, not live economy or realm-tick acceptance. */
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { launchChromiumBrowser, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { reportPath } from '../v41/release_version_meta.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'pd-v42-14-'));
const fixture = `
import { bindEndgameUiPortV42, renderEndgameWorkbenchV42 } from './src/ui-shell/controllers/endgameUiV42';
import { quoteRealmPaymentV42, quoteSingleKeyCraftV42 } from './src/core-sim/v4/hostSession/paymentQuotesAndEmbersV42';
import { normalizePandemoniumLedgerV42 } from './src/core-sim/v4/hostSession/materialLedgerAndDropsV42';
const f = window.fixture = {
  wallet: { gold: 50000, arcaneDust: 50000, worldstoneEmbers: 20 },
  ledger: normalizePandemoniumLedgerV42({ despairSigils: 0 }),
  scopeId: 'normal:slot1:hero1', hasActiveLease: true, encounter: null, entitlement: null,
  offline: null, calls: [], hold: false, full: false, throwOnce: false, receipts: new Map(),
};
function read() {
  const input = { difficulty: 'hell', tormentTier: 3, clearedCurrentDifficulty: true,
    wallet: f.wallet, ledger: f.ledger, hasActiveLease: f.hasActiveLease,
    hasActiveSpecialEncounter: !!f.encounter, atSafeWaveBoundary: true };
  const quotes = ['secret_cow', 'mini_uber', 'uber_tristram', 'wt3_pinnacle', 'world_dclone']
    .map(realmKind => quoteRealmPaymentV42({ ...input, realmKind }));
  quotes.push(quoteRealmPaymentV42({ ...input, realmKind: 'wt3_pinnacle', requestedPaymentKind: 'embers' }));
  quotes.push(quoteRealmPaymentV42({ ...input, realmKind: 'world_dclone', requestedPaymentKind: 'embers', forceSummon: true }));
  return { ...f, quotes, keyQuotes: ['terror', 'hate', 'destruction'].map(keyId => quoteSingleKeyCraftV42({ ...input, keyId })) };
}
f.read = read; f.render = renderEndgameWorkbenchV42;
f.bind = () => bindEndgameUiPortV42({ read, execute: async (cmd, context) => {
  f.calls.push({ cmd, context });
  if (f.hold) await new Promise(resolve => f.release = resolve);
  if (f.throwOnce) { f.throwOnce = false; throw Error('ACK unknown'); }
  if (f.receipts.has(context.operationId)) return f.receipts.get(context.operationId);
  if (cmd.kind === 'open') {
    for (const [key, value] of Object.entries(cmd.quote.v41Debit)) f.wallet[key] -= value;
    f.encounter = { runId: context.operationId, title: cmd.quote.realmLabel, phase: 'active', waveNumber: 1, totalWaves: cmd.quote.totalWaves, pendingRewards: [] };
  }
  if (cmd.kind === 'abandon') f.encounter = null;
  if (cmd.kind === 'settle' && !f.full) f.encounter = null;
  if (cmd.kind === 'claim_sunder' && !f.full) f.entitlement = null;
  if (cmd.kind === 'craft_key') { f.wallet.arcaneDust -= cmd.quote.dustCost; f.ledger.keys[cmd.quote.keyId]++; }
  if (cmd.kind === 'claim_offline') f.offline = { ...f.offline, pendingWaves: 0, canClaim: false };
  const result = { ok: !f.full, message: f.full ? '仓满，权益保留，清理后续领' : '已提交，未自动续票' };
  if (result.ok) f.receipts.set(context.operationId, result);
  return result;
}});
f.bind();
`;

async function browserChecks(browser, origin, viewport) {
  const { targetId, cdp } = await browser.openTab(origin, viewport);
  const js = source => cdp.evalAsync(source);
  const click = action => js(`document.querySelector('[data-eg-action="${action}"]')?.click();`);
  const text = () => js('return document.body.textContent;');
  const count = () => js('return fixture.calls.length;');
  const modal = () => js('return !!document.querySelector("[role=dialog]");');
  const commitDisabled = () => js('return document.querySelector("[data-eg-action=commit]")?.disabled;');
  try {
    await cdp.waitFor('!!window.fixture');
    assert.equal(await count(), 0);
    assert.match(await text(), /需 10000|需 5000|指定单把补钥/);
    // Explicit alternate selection, cancel by keyboard, focus restore and no asset change.
    const before = await js('return JSON.stringify(fixture.wallet);');
    await click('open:5');
    assert.equal(await modal(), true);
    assert.equal(await js('return document.activeElement.dataset.egAction;'), 'cancel');
    await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));`);
    assert.equal(await modal(), false);
    assert.equal(await js('return document.activeElement.dataset.egAction;'), 'open:5');
    assert.equal(await js('return JSON.stringify(fixture.wallet);'), before);
    assert.equal(await count(), 0);
    // Stale balance is sticky even if balance returns to its former value.
    await click('open:5');
    await js('fixture.wallet.worldstoneEmbers--; fixture.render();');
    assert.equal(await commitDisabled(), true);
    await js('fixture.wallet.worldstoneEmbers++; fixture.render();');
    assert.equal(await commitDisabled(), true);
    await click('cancel');
    await click('open:5');
    await js('fixture.hasActiveLease = false; fixture.render();');
    assert.equal(await commitDisabled(), true);
    await click('commit');
    assert.equal(await count(), 0);
    await click('cancel');
    await js('fixture.hasActiveLease = true; fixture.render();');
    // Sigils sufficient: alternate payment is absent, not preselected or silently substituted.
    await js('fixture.ledger.despairSigils = 3; fixture.render();');
    assert.equal(await js('return !!document.querySelector("[data-eg-action=\\"open:5\\"]");'), false);
    await click('open:3');
    assert.match(await js('return document.querySelector("[role=dialog]").textContent;'), /通关余烬：\+5/);
    await click('cancel');
    await js('fixture.ledger.despairSigils = 0; fixture.render();');
    // Duplicate submission is locked before awaiting the receipt; debit exactly once.
    await click('open:5');
    await js('fixture.hold = true; document.querySelector("[data-eg-action=commit]").click(); document.querySelector("[data-eg-action=commit]").click();');
    assert.equal(await count(), 1);
    assert.equal(await commitDisabled(), true);
    await js('fixture.hold = false; fixture.release();');
    await cdp.waitFor('!document.querySelector("[role=dialog]")');
    assert.equal(await js('return fixture.wallet.worldstoneEmbers;'), 14);
    assert.match(await text(), /已支付场次/);
    assert.equal(await js('return fixture.encounter.waveNumber;'), 1);
    await click('resume'); await click('cancel');
    assert.equal(await count(), 1);
    await click('resume'); await click('commit');
    await cdp.waitFor('!document.querySelector("[role=dialog]")');
    assert.equal(await js('return fixture.wallet.worldstoneEmbers;'), 14);
    await click('abandon'); await click('cancel');
    assert.ok(await js('return !!fixture.encounter;'));
    const paidEmbers = await js('return fixture.wallet.worldstoneEmbers;');
    await click('abandon'); await click('commit');
    await cdp.waitFor('!document.querySelector("[role=dialog]")');
    assert.equal(await js('return fixture.encounter;'), null);
    assert.equal(await js('return fixture.wallet.worldstoneEmbers;'), paidEmbers, 'Abandon never refunds');
    await js(`fixture.encounter = { runId: 'paid-reload', title: '恢复场次', phase: 'active', waveNumber: 1, totalWaves: 2, pendingRewards: [] }; fixture.bind();`);
    assert.match(await text(), /已支付场次/);
    await verifySettlingChoiceOfflineAndXss(cdp, { js, click, text, modal, commitDisabled }, viewport);
    console.log(`[.14 GREEN] ${viewport.width}px cancel/stale/lease/duplicate/recovery/full/choice/offline/focus/XSS`);
  } finally { await browser.closeTab(targetId, cdp); }
}

async function verifySettlingChoiceOfflineAndXss(cdp, h, viewport) {
  const { js, click, text, modal, commitDisabled } = h;
    // Settling exposes only delivery, never abandon or a new payment.
    await js(`fixture.encounter.phase = 'settling'; fixture.encounter.pendingRewards = ['天然 ★T0 长剑', '暗金刻面宝珠']; fixture.full = true; fixture.render();`);
    assert.equal(await js('return !!document.querySelector("[data-eg-action=abandon]");'), false);
    await click('settle'); await click('commit');
    await cdp.waitFor('document.body.textContent.includes("仓满，权益保留")');
    assert.ok(await js('return !!fixture.encounter;'));
    await js('fixture.full = false;');
    await click('commit');
    await cdp.waitFor('!document.querySelector("[role=dialog]")');
    assert.equal(await js('return fixture.encounter;'), null);
    // First-clear choice rechecks live gaps; closing retains entitlement; all collected -> skill board.
    await js(`fixture.entitlement = { id: 'first', missingElements: ['fire', 'cold'] }; fixture.render();`);
    await click('sunder:fire');
    await js(`fixture.entitlement.missingElements = ['cold']; fixture.render();`);
    assert.equal(await commitDisabled(), true);
    await click('cancel');
    assert.ok(await js('return !!fixture.entitlement;'));
    await js('fixture.entitlement.missingElements = []; fixture.render();');
    assert.match(await text(), /六系已齐，领取职业技能圣板/);
    await click('sunder:skill');
    await js('fixture.throwOnce = true;');
    await click('commit');
    await cdp.waitFor('document.body.textContent.includes("上次操作的结果尚未确认，请勿重复支付")');
    const id = await js('return fixture.calls.at(-1).context.operationId;');
    await click('commit');
    await cdp.waitFor('!document.querySelector("[role=dialog]")');
    assert.equal(await js('return fixture.calls.at(-1).context.operationId;'), id);
    assert.equal(await js('return fixture.entitlement;'), null);
    // Single-key choice and quote-derived cost, not a second UI price table.
    const dust = await js('return fixture.wallet.arcaneDust;');
    const cost = await js('return fixture.read().keyQuotes[1].dustCost;');
    await click('key:1'); await click('commit');
    await cdp.waitFor('!document.querySelector("[role=dialog]")');
    assert.equal(await js('return fixture.wallet.arcaneDust;'), dust - cost);
    assert.deepEqual(await js('return fixture.ledger.keys;'), { terror: 0, hate: 1, destruction: 0 });
    // Offline uses frozen source and remaining waves; no qualification invention.
    await js(`fixture.offline = { qualificationText: '构筑已变更，复验 4/5 波', sourceLabel: '古代通道 地狱 WT0 第4→5波', settledWaves: 3, pendingWaves: 2, reason: '历史待领不受当前切图影响', canClaim: true }; fixture.render();`);
    assert.match(await text(), /复验 4\/5 波/);
    assert.match(await text(), /第4→5波/);
    await click('offline'); await click('commit');
    await cdp.waitFor('!document.querySelector("[role=dialog]")');
    assert.equal(await js('return fixture.offline.pendingWaves;'), 0);
    // Character switch cancels drafts without executing; hostile labels stay inert.
    await click('open:0');
    await js(`fixture.scopeId = 'expert:slot2:hero2'; fixture.render();`);
    assert.equal(await modal(), false);
    await js(`fixture.encounter = { runId: 'xss', title: '<img src=x onerror="window.xss=1">', phase: 'settling', waveNumber: 1, totalWaves: 1, pendingRewards: ['<script>window.xss=1</script>'] }; fixture.render();`);
    assert.equal(await js('return !!window.xss || !!document.querySelector("img,script:not([src])");'), false);
    await js('fixture.encounter = null; fixture.render();');
    await click('open:0');
    assert.equal(await js('return Math.max(...[...document.querySelectorAll("[role=dialog] button")].map(b => b.getBoundingClientRect().right - innerWidth), 0);'), 0);
    const overflow = await js('return document.documentElement.scrollWidth - innerWidth;');
    assert.ok(overflow <= 2, `overflow=${overflow}`);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(reportPath(`endgame-${viewport.width}.png`, root), Buffer.from(shot.data, 'base64'));
    await click('cancel');
    await js('fixture.bind = null;');
    assert.deepEqual(cdp.getPageErrors(), []);
}

async function productionChecks(browser, origin, viewport) {
  const { targetId, cdp } = await browser.openTab(origin, viewport);
  try {
    await cdp.waitFor('!!document.getElementById("campfireHallModal") || !!document.getElementById("btnTrackModeWaypoint")');
    await cdp.evalAsync(`document.getElementById('btnStartCampfireJourney')?.click(); document.getElementById('btnConfirmCreateHero')?.click();`);
    await cdp.waitFor('window.ChronicleRuntime?.initialized && !!window.PerpetualDuskV41');
    await cdp.evalAsync(`document.querySelector('[data-tab="workshop"]')?.click(); document.querySelector('[data-ws="pandemonium"]')?.click();`);
    await cdp.waitFor('document.querySelector("#v42EndgameWorkbench [data-endgame-owner]")');
    assert.equal(await cdp.evalAsync('return document.getElementById("v41WorkshopCraftBench").classList.contains("hidden");'), true);
    assert.match(await cdp.evalAsync('return document.getElementById("v42EndgameWorkbench").textContent;'), /游戏正在另一窗口运行|每场单独确认/);
    assert.equal(await cdp.evalAsync('return !!document.querySelector("#v42EndgameWorkbench button:not(:disabled)");'), false);
    assert.equal(await cdp.evalAsync('return !!document.getElementById("selV41WsQuickRelic");'), true, 'Keep existing relic equip controls');
    await cdp.evalAsync(`document.querySelector('[data-ws="runeword"]').click();`);
    assert.equal(await cdp.evalAsync('return document.getElementById("v41WorkshopCraftBench").classList.contains("hidden");'), false);
    assert.deepEqual(cdp.getPageErrors(), []);
    console.log(`[.14 production GREEN] ${viewport.width}px workbench navigation, fail-closed entry, relic equip preserved`);
  } finally { await browser.closeTab(targetId, cdp); }
}
try {
  buildSync({ stdin: { contents: fixture, resolveDir: root }, bundle: true, format: 'esm', outfile: join(temp, 'fixture.js') });
  // Use the real production CSS for responsive checks, only the port is a fixture.
  const { readFileSync, readdirSync, copyFileSync } = await import('node:fs');
  const css = readdirSync(join(root, 'dist/assets')).find(n => n.endsWith('.css'));
  assert.ok(css, 'Run npm run build before UI verification');
  copyFileSync(join(root, 'dist/assets', css), join(temp, 'app.css'));
  writeFileSync(join(temp, 'index.html'), '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><main class="p-3"><div id="v42EndgameWorkbench"></div></main><script type="module" src="/fixture.js"></script></body></html>');
  assert.ok(readFileSync(join(temp, 'fixture.js')).length);
  const server = await startStaticDistServer(temp);
  const production = await startStaticDistServer(join(root, 'dist'));
  const browser = await launchChromiumBrowser();
  try {
    for (const viewport of [{ width: 1280, height: 800, mobile: false }, { width: 390, height: 844, mobile: true }]) await browserChecks(browser, server.origin, viewport);
    try {
      for (const viewport of [{ width: 1280, height: 800, mobile: false }, { width: 390, height: 844, mobile: true }]) await productionChecks(browser, production.origin, viewport);
    } finally { await production.close(); }
  } finally { await browser.shutdown(); await server.close(); }
} finally { rmSync(temp, { recursive: true, force: true }); }
