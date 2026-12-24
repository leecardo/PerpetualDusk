/**
 * PerpetualDusk V4.1 (M4 + P0 Single-Source Cutover) · Isolated Desktop (1280x800) & Mobile (390x844) Full UI Gate
 * Verifies zero transitional bottom drawers and full single-source workflows through Main Inventory, Main Altar Workshop,
 * Main 144 Holy Grail, Horadric Codex, and Archive Import/Export.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createIsolatedViewportContext } from './m4_mini_dom_harness.mjs';

function bootIsolatedV41Session(uiMod, ctx) {
  const {
    createSimulatedIdbHostV41,
    IndexedDbV41StorageAdapter,
    createFreshPioneerSessionV41,
    V41LiveSession,
    FORMAL_CATALOG_V41,
  } = uiMod;

  // Assert P0 single-source main views exist AND transitional bottom drawers are physically removed!
  for (const mainId of ['v41CampfireAndArchivePanel', 'view-inventory', 'view-workshop', 'v41CharacterBreakdownBox', 'view-grail', 'v41CodexSearchPanel']) {
    assert.ok(ctx.document.getElementById(mainId), `Missing unified V4.1 view #${mainId}`);
  }
  for (const retiredId of ['v41InventoryWorkspacePanel', 'v41WorkshopConsolePanel', 'v41GrailLedgerPanel']) {
    assert.equal(ctx.document.getElementById(retiredId), null, `Transitional bottom drawer #${retiredId} must be physically removed`);
  }

  const idbHost = createSimulatedIdbHostV41();
  const idbAdapter = new IndexedDbV41StorageAdapter(idbHost.createBackend());
  const startBuild = {
    level: 1, normalMilestonesCleared: 0, primaryClassId: 'c4_bloodsworn', primaryMasteryId: '4A',
    primaryPoints: { P: 0, Q: 0, T: 0, U: 0 }, branchChoice: 'none',
    secondary: { kind: 'none', transmutationChannels: [] },
    secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
  };
  const bootSess = new V41LiveSession({
    initialSession: createFreshPioneerSessionV41({
      accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1', heroName: '初启者', build: startBuild,
    }),
    catalog: FORMAL_CATALOG_V41,
    gateway: {
      adapterKind: 'indexeddb',
      loadEnvelope: (accountId, domain, slotId) => idbAdapter.loadSlot({ accountId, domain, slotId }),
      commitEnvelopeCas: (draft, expectedRev) =>
        idbAdapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
    },
  });
  globalThis.PerpetualDuskV41 = {
    appVersion: '2.0.0-v102', engineSchemaVersion: '4.1.0',
    storageAdapter: idbAdapter, catalog: FORMAL_CATALOG_V41, session: bootSess,
  };
  return { idbHost, idbAdapter };
}

async function exerciseMainInventoryStashAndSatchelUi(doc, idbHost, width) {
  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), false);
  doc.getElementById('inpV41HeroName').value = width <= 390 ? '移动先驱' : '桌面先驱';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '7B';
  await doc.getElementById('btnV41CreateFreshHero').triggerAsync('click');
  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), true);
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().rev, 1);
  assert.deepEqual(Array.from(idbHost.openedDatabases), ['PerpetualDuskChronicleDB_v41']);

  // Claim starter provision directly inside Main Inventory (#inventoryItemsGrid)
  const claimBtn = doc.getElementById('btnV41InvClaimStarter');
  assert.ok(claimBtn, 'Main inventory must display starter provision button for fresh hero');
  await claimBtn.triggerAsync('click');
  const live = globalThis.PerpetualDuskV41.session;
  await live.commitIntent({
    kind: 'settle_wave_loot_v41',
    expectedRev: live.getSession().rev,
    claimId: live.getSession().claimWatermark + 1,
    areaLevel: 12,
    goldGain: 150,
    rollEquipmentDrop: true,
    rollMaterialDrop: true,
  });
  await doc.getElementById('btnV41ReloadFromIdb').triggerAsync('click');
  assert.ok(globalThis.PerpetualDuskV41.session.getSession().inventory.length >= 4);

  // Equip onto Main Hero 10-slot grid (#equippedSlotsGrid) & swap rings
  const firstEqBtn = doc.getElementById('inventoryItemsGrid').querySelector('[data-v41-equip-hero]');
  assert.ok(firstEqBtn);
  await firstEqBtn.triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getCompiledLoadout().heroWear.activeSlots.length, 1);
  await doc.getElementById('btnSwapWeaponSet').triggerAsync('click');

  // Deposit remaining unlocked bag items into Main Shared Stash & withdraw one back
  await doc.getElementById('btnQuickDepositAll').triggerAsync('click');
  assert.ok((globalThis.PerpetualDuskV41.session.getSession().stash ?? []).length >= 2);
  await doc.getElementById('btnShowStashTab').triggerAsync('click');
  const wdBtn = doc.getElementById('inventoryItemsGrid').querySelector('[data-v41-withdraw-one]');
  assert.ok(wdBtn);
  await wdBtn.triggerAsync('click');
  await doc.getElementById('btnShowBagTab').triggerAsync('click');

  // Switch to Main 3x3 Relic Satchel tab (#btnShowCharmsTab) & verify 3 -> 6 -> 9 unlock + Sunder equip/unequip
  await doc.getElementById('btnShowCharmsTab').triggerAsync('click');
  assert.ok(doc.getElementById('v41RelicSatchelSummary').textContent.includes('/ 3'));
  const s1 = globalThis.PerpetualDuskV41.session;
  await s1.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: s1.getSession().rev, clearedDifficulty: 'nightmare' });
  await s1.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: s1.getSession().rev, clearedDifficulty: 'hell' });
  const lvBuild = { ...s1.getSession().build, level: 70, allocatedAttributes: { str: 90, dex: 90, vit: 80, ene: 60 } };
  await s1.commitIntent({ kind: 'town_update_build', expectedRev: s1.getSession().rev, nextBuild: lvBuild });
  assert.ok((await s1.commitIntent({ kind: 'sync_host_meta_v41', expectedRev: s1.getSession().rev, difficulty: 'hell' })).ok);
  const sunder = () => s1.getSession().wallet.relics?.find(r => r.isSunderRelic);
  for (let i = 0; !sunder() && i < 1000; i++) {
    const s = s1.getSession();
    assert.ok((await s1.commitIntent({ kind: 'settle_wave_loot_v41', expectedRev: s.rev,
      claimId: s.claimWatermark + 1, areaLevel: 70, rollMaterialDrop: true })).ok);
  }
  const uid = sunder().relicUid;
  await doc.getElementById('btnV41ReloadFromIdb').triggerAsync('click');
  assert.ok(doc.getElementById('v41RelicSatchelSummary').textContent.includes('/ 9'));
  doc.getElementById('selV41RelicCatalog').value = uid;
  await doc.getElementById('btnV41EquipRelic').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().relicSatchel.equippedRelics.length, 1);
  const unRelicBtn = doc.getElementById('v41EquippedRelicsList').querySelector('[data-v41-unequip-relic]');
  await unRelicBtn.triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().relicSatchel.equippedRelics.length, 0);
}

async function exerciseMainAltarWorkshopTenCraftsUi(uiMod, doc, idbAdapter) {
  const { toEnvelopeDraftV41 } = uiMod;
  const cur = globalThis.PerpetualDuskV41.session.getSession();
  const provisioned = {
    ...cur,
    wallet: {
      ...cur.wallet, gold: 2500, arcaneDust: 100, forgeShards: 10, worldstoneEmbers: 4,
      runes: { R04: 2, R08: 2, R09: 2, R17: 2 }, gems: { gem_ruby_g1: 3, gem_ruby_g4: 3 },
    },
    inventory: [
      ...cur.inventory,
      {
        itemUid: 'ui_exc_maul', baseId: 'v41_base_07_maul_exc', tier: 'exceptional', rarity: 'rare',
        itemLevel: 70, maxSockets: 4, sockets: [{ kind: 'empty' }], activeRunewordId: null,
        remainingFp: 24, maxInitialFp: 28, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
        locked: false, affixes: [], totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 25, dropSalvageDust: 3,
      },
    ],
  };
  const coord = { accountId: cur.accountId, domain: cur.domain, slotId: cur.slotId };
  const casSeed = await idbAdapter.commitSlotCas(coord, toEnvelopeDraftV41(provisioned, cur.rev + 1), { expectedRev: cur.rev });
  assert.equal(casSeed.status, 'COMMITTED');
  await doc.getElementById('btnV41ReloadFromIdb').triggerAsync('click');

  // Buy 2-socket throwing axe base from Main Altar Trade/Salvage tab (#wsNavBtn_gamble)
  await doc.getElementById('wsNavBtn_gamble').triggerAsync('click');
  doc.getElementById('selV41VendorBase').value = 'v41_base_15_throw_axe_norm:2';
  await doc.getElementById('btnV41BuyVendorBase').triggerAsync('click');
  const axe = globalThis.PerpetualDuskV41.session.getSession().inventory.find((x) =>
    x.baseId === 'v41_base_15_throw_axe_norm' && !provisioned.inventory.some((prev) => prev.itemUid === x.itemUid));
  assert.ok(axe);

  // Switch to Main Altar Runeword tab (#wsNavBtn_runeword) & craft R04 + R09 runeword -> W06 wipe -> W05 gem -> W09 corrupt -> W10 salvage
  await doc.getElementById('wsNavBtn_runeword').triggerAsync('click');
  doc.getElementById('selV41WsTargetItem').value = axe.itemUid;
  doc.getElementById('selV41WsCraftId').value = 'W05_RUNE';
  doc.getElementById('selV41WsRuneOrJewelParam').value = 'R04';
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  doc.getElementById('selV41WsRuneOrJewelParam').value = 'R09';
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().inventory.find((x) => x.itemUid === axe.itemUid).rarity, 'runeword');

  doc.getElementById('selV41WsCraftId').value = 'W06';
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().inventory.find((x) => x.itemUid === axe.itemUid).rarity, 'runeword');
  doc.getElementById('chkV44WsConfirmIrreversibleRisk').checked = true;
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().inventory.find((x) => x.itemUid === axe.itemUid).rarity, 'normal');

  doc.getElementById('selV41WsCraftId').value = 'W05_GEM';
  doc.getElementById('selV41WsAffixOrGemParam').value = 'gem_ruby_g1';
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  doc.getElementById('selV41WsCraftId').value = 'W06';
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  doc.getElementById('selV41WsCraftId').value = 'W05_GEM';
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  doc.getElementById('selV41WsCraftId').value = 'W09';
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().inventory.find((x) => x.itemUid === axe.itemUid).corrupted, false);
  doc.getElementById('chkV44WsConfirmIrreversibleRisk').checked = true;
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().inventory.find((x) => x.itemUid === axe.itemUid).corrupted, true);

  doc.getElementById('selV41WsCraftId').value = 'W10';
  doc.getElementById('chkV41WsConfirmDestroySocketed').checked = false;
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  assert.ok(doc.getElementById('v41WsCommitResultBanner').textContent.includes('SOCKETED_ITEM_REQUIRES_UNSOCKET_OR_CONFIRM'));
  doc.getElementById('chkV41WsConfirmDestroySocketed').checked = true;
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().inventory.some((x) => x.itemUid === axe.itemUid), false);
}

async function exerciseDisableRiskMainGrailCodexAndArchiveUi(uiMod, doc, idbAdapter) {
  const { Game } = uiMod;
  const sPre = globalThis.PerpetualDuskV41.session;
  await sPre.commitIntent({
    kind: 'town_update_build', expectedRev: sPre.getSession().rev,
    nextBuild: { ...sPre.getSession().build, allocatedAttributes: { str: 55, dex: 90, vit: 80, ene: 60 } },
  });
  await sPre.commitIntent({ kind: 'unequip_hero_slot', expectedRev: sPre.getSession().rev, slot: 'mainHand', confirmDisableRisk: true });
  await sPre.commitIntent({ kind: 'equip_hero_item', expectedRev: sPre.getSession().rev, itemUid: 'ui_exc_maul', targetSlot: 'mainHand' });
  await doc.getElementById('btnV41ReloadFromIdb').triggerAsync('click');

  doc.getElementById('selV41WsTargetItem').value = 'ui_exc_maul';
  doc.getElementById('selV41WsCraftId').value = 'W08';
  doc.getElementById('selV41WsAffixOrGemParam').value = 'gem_ruby_g4';
  doc.getElementById('chkV41WsConfirmDisableRisk').checked = false;
  await doc.getElementById('btnV41WsPreviewQuote').triggerAsync('click');
  assert.ok(doc.getElementById('v41WsPreviewDiffBox').textContent.includes('UPGRADE_WILL_DISABLE_EQUIPPED_ITEM'));
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getCompiledLoadout().heroWear.disabledSlots.length, 0);

  doc.getElementById('chkV41WsConfirmDisableRisk').checked = true;
  await doc.getElementById('btnV41WsCommitCraft').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getCompiledLoadout().heroWear.disabledSlots.includes('mainHand'), true);
  assert.ok(doc.getElementById('equippedSlotsGrid').textContent.includes('未生效：还差'));
  assert.ok(doc.getElementById('v41CharExpeditionGateBadge').textContent.includes('暂时无法出征'));

  // Main 144 Holy Grail Sanctuary (#view-grail)
  Game.activeTab = 'grail';
  await doc.getElementById('btnV41ReloadFromIdb').triggerAsync('click');
  assert.ok(doc.getElementById('grailProgressBadge').textContent.includes('/ 160'));
  assert.ok(doc.getElementById('grailCollectionGrid').children.length > 0);

  // Horadric Codex search (#v41CodexSearchPanel)
  doc.getElementById('selV41CodexSection').value = 'unique';
  doc.getElementById('selV41CodexMastery').value = '7B';
  await doc.getElementById('btnV41CodexSearch').triggerAsync('click');
  assert.ok(doc.getElementById('v41CodexResultsGrid').textContent.includes('朔风双子折返刃'));

  // Archive code export, legacy rejection, tamper rejection, valid restore & cold IDB reload
  await doc.getElementById('btnV41ExportArchiveCode').triggerAsync('click');
  const validCode = doc.getElementById('txtV41ArchiveCode').value;
  assert.ok(validCode.startsWith('PD-CHRONICLE-V41-'));
  const revBeforeRejects = globalThis.PerpetualDuskV41.session.getSession().rev;

  for (const legacyInput of ['PD-CHRONICLE-V4-eyJ2Ijo0fQ==', 'PD-CHRONICLE-V2-eyJ2IjoyNn0=', '{"schemaVersion":"4.0.0"}']) {
    doc.getElementById('txtV41ArchiveCode').value = legacyInput;
    await doc.getElementById('btnV41ImportArchiveCode').triggerAsync('click');
    assert.ok(doc.getElementById('v41ArchiveStatusBanner').textContent.includes('UNSUPPORTED_SAVE_SCHEMA'));
    assert.equal(globalThis.PerpetualDuskV41.session.getSession().rev, revBeforeRejects);
  }
  doc.getElementById('txtV41ArchiveCode').value = validCode.slice(0, -8) + 'XXXXXXXX';
  await doc.getElementById('btnV41ImportArchiveCode').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().rev, revBeforeRejects);

  doc.getElementById('txtV41ArchiveCode').value = validCode;
  await doc.getElementById('btnV41ImportArchiveCode').triggerAsync('click');
  await exerciseConfirmedRestore(uiMod, doc, idbAdapter);
  await checkColdRestore(uiMod, doc, idbAdapter);
}

async function exerciseConfirmedRestore(uiMod, doc, idbAdapter) {
  const status = () => doc.getElementById('v41ArchiveStatusBanner').textContent;
  assert.match(status(), /租约/);
  const cr = uiMod.ChronicleRuntime;
  const prior = Object.getOwnPropertyDescriptors(cr);
  const session = globalThis.PerpetualDuskV41.session.getSession();
  const { slot, realmKey } = uiMod.createMaterializedHeroSlotV4({ heroName: session.heroMeta.heroName,
    realm: 'softcore', pri: 'valkyrie_ranger', sec: 'zealot_penitent', initialDoc: 'B', seq: 1,
    startMode: 'pure_zero_legacy_lv1', restore: { slotId: 'slot_sc_1_1', seed: 1 } }, () => assert.fail());
  slot._v41CreatedLogicalMs = session.heroMeta.createdLogicalMs;
  const core = { slots: [slot], realms: { [realmKey]: uiMod.buildPureZeroLegacyRealmV4('softcore') }, itemsLedger: {}, activeSlotId: slot.slotId };
  const checksumCrc32 = uiMod.crc32HexV4(JSON.stringify(core));
  const banks = { A: structuredClone({ ...core, checksumCrc32, bufferTag: 'A', savedAt: 10, schemaVersion: 4 }) };
  const host = uiMod.createV4BackedPlatformStorageAdapter({ adapterKind: 'indexeddb',
    readRollingBankV4: async (_, tag) => JSON.stringify(banks[tag]),
    writeRollingBankV4: async (_, tag, data) => { banks[tag] = JSON.parse(data); return true; },
  }, { receipts: idbAdapter });
  Object.assign(cr, core, { initialized: true, activeBufferTag: 'B', lastCrc32: checksumCrc32,
    getStorageAdapter: () => host, captureLiveGameIntoActiveSlot() {} });
  uiMod.bindShellLeaseHooksV4({ captureWriteValidityCheck: () => () => true, isActiveForNewWork: () => true });
  try {
    window.confirm = () => false;
    await doc.getElementById('btnV41ImportArchiveCode').triggerAsync('click');
    assert.match(status(), /取消/);
    assert.equal(banks.B, undefined);
    window.confirm = () => true;
    await doc.getElementById('btnV41ImportArchiveCode').triggerAsync('click');
    assert.match(status(), /导入成功/);
    assert.equal((await host.loadRollingBuffer('B')).savedAt, 11);
  } finally {
    uiMod.bindShellLeaseHooksV4(null);
    Object.defineProperties(cr, prior);
  }
}

async function checkColdRestore({ V41LiveSession, createFreshPioneerSessionV41, FORMAL_CATALOG_V41 }, doc, idbAdapter) {
  const coldBoot = new V41LiveSession({
    initialSession: createFreshPioneerSessionV41({
      accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1',
      heroName: '空白占位', build: globalThis.PerpetualDuskV41.session.getSession().build,
    }),
    catalog: FORMAL_CATALOG_V41,
    gateway: {
      adapterKind: 'indexeddb',
      loadEnvelope: (accountId, domain, slotId) => idbAdapter.loadSlot({ accountId, domain, slotId }),
      commitEnvelopeCas: (draft, expectedRev) =>
        idbAdapter.commitSlotCas({ accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId }, draft, { expectedRev }),
    },
  });
  globalThis.PerpetualDuskV41.session = coldBoot;
  await doc.getElementById('btnV41ReloadFromIdb').triggerAsync('click');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().equippedBySlot.mainHand.itemUid, 'ui_exc_maul');
}

async function runSingleViewportUiWorkflow(uiMod, width, height) {
  const ctx = createIsolatedViewportContext(uiMod.renderAppShellSsrHtml(), width, height);
  assert.deepEqual(ctx.duplicateIds, [], `Duplicate DOM IDs at ${width}x${height}: ${ctx.duplicateIds.join(', ')}`);
  assert.equal(ctx.document.documentElement.scrollWidth <= width, true);

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevV41 = globalThis.PerpetualDuskV41;
  const consoleErrors = [];
  const origConsoleError = console.error;
  console.error = (...args) => { consoleErrors.push(args.join(' ')); };

  try {
    globalThis.document = ctx.document;
    globalThis.window = ctx.window;
    const { idbHost, idbAdapter } = bootIsolatedV41Session(uiMod, ctx);
    uiMod.bindV41SanctuaryUiEvents();
    await uiMod.initOrRestoreV41BrowserSession();

    await exerciseMainInventoryStashAndSatchelUi(ctx.document, idbHost, width);
    await exerciseMainAltarWorkshopTenCraftsUi(uiMod, ctx.document, idbAdapter);
    await exerciseDisableRiskMainGrailCodexAndArchiveUi(uiMod, ctx.document, idbAdapter);
    assert.equal(consoleErrors.length, 0, `Unhandled console errors: ${consoleErrors.join('; ')}`);
  } finally {
    console.error = origConsoleError;
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.PerpetualDuskV41 = prevV41;
  }
}

export async function verifyDistStaticHttpZero404(rootDir) {
  const distDir = path.join(rootDir, 'dist');
  assert.equal(fs.existsSync(path.join(distDir, 'index.html')), true);
  const statuses = [];
  const server = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const abs = path.resolve(distDir, rel);
    if (!abs.startsWith(distDir) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
      statuses.push({ url: cleanUrl, status: 404 });
      res.writeHead(404).end();
      return;
    }
    statuses.push({ url: cleanUrl, status: 200 });
    res.writeHead(200).end(fs.readFileSync(abs));
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const indexHtml = await (await fetch(`${origin}/`)).text();
    const refs = new Set(['/manifest.webmanifest']);
    for (const m of indexHtml.matchAll(/(?:href|src)="\.?\/?([^"]+)"/g)) if (!m[1].startsWith('data:')) refs.add('/' + m[1].replace(/^\.?\//, ''));
    const cssRes = await fetch(`${origin}/assets/app.css`);
    if (cssRes.ok) {
      for (const m of (await cssRes.text()).matchAll(/url\(["']?\.?\/?([^)"']+\.woff2)["']?\)/g)) {
        refs.add('/assets/' + path.basename(m[1]));
      }
    }
    for (const u of refs) {
      const r = await fetch(`${origin}${u}`);
      assert.equal(r.status, 200, `Asset ${u} returned HTTP ${r.status}`);
    }
    assert.equal(statuses.filter((s) => s.status >= 400).length, 0);
    return { checkedUrls: refs.size, zero404: true };
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
}

export async function assertDesktopAndMobileUiClosure(uiMod) {
  await runSingleViewportUiWorkflow(uiMod, 1280, 800);
  await runSingleViewportUiWorkflow(uiMod, 390, 844);
  return { desktopViewport: '1280x800', mobileViewport: '390x844', passed: true };
}
