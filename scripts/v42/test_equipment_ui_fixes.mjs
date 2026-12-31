import assert from 'node:assert/strict';
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchChromiumBrowser, startStaticDistServer } from '../v41/cdp_browser_harness.mjs';
import { rangerBuild, makeEquipment, spriteStub } from './equipmentFixFixtures.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-equipment-ui-'));
let browser, server;
try {
  await build({ stdin: { contents: `export * from './src/core-sim/v4/index.ts';
    export * from './src/ui-shell/controllers/v41MainInventoryController.ts';
    export * from './src/ui-shell/controllers/v41EquipCompareAndSmartWear.ts';
    export * from './src/ui-shell/controllers/v41ItemFormatterZh.ts';
    export * from './src/ui-shell/controllers/v41ItemRequirements.ts';
    export * from './src/ui-shell/controllers/detailsState.ts';`, resolveDir: process.cwd() },
    bundle: true, format: 'iife', globalName: 'probe', outfile: path.join(tmp, 'probe.js'),
    define: { __APP_RELEASE_VERSION__: '"test"' }, plugins: [spriteStub] });
  fs.copyFileSync('src/ui-shell/styles/gothicTheme.css', path.join(tmp, 'theme.css'));
  fs.writeFileSync(path.join(tmp, 'index.html'), '<link rel="stylesheet" href="/theme.css"><section id="view-inventory"><div id="itemInspectorBox"></div><div id="inventoryItemsGrid"></div></section><div id="toastContainer"></div><div id="disclosures"></div><script src="/probe.js"></script>');
  server = await startStaticDistServer(tmp);
  browser = await launchChromiumBrowser();
  const { cdp } = await browser.openTab(server.origin);
  await cdp.waitFor('Boolean(window.probe)');
  const result = await cdp.evalAsync(`
    const m = probe, make = ${makeEquipment.toString()}, build = ${JSON.stringify(rangerBuild)};
    const bow = make(m, 'bow'), sword = make(m, 'one_hand_sword'), claw = make(m, 'claw');
    const initial = m.createFreshPioneerSessionV41({accountId:'ui',domain:'normal',slotId:'slot',heroName:'test',build});
    const v41 = new m.V41LiveSession({initialSession:{...initial,inventory:[bow,sword,claw]},catalog:m.FORMAL_CATALOG_V41});
    m.renderV41MainInventoryWorkspace(v41);
    const box = document.getElementById('itemInspectorBox');
    let detail = box.querySelector('details'); detail.open = true;
    m.renderV41MainInventoryWorkspace(v41);
    const keptOpen = box.querySelector('details').open;
    box.querySelector('details').open = false;
    m.renderV41MainInventoryWorkspace(v41);
    const keptClosed = !box.querySelector('details').open;
    const craft = document.querySelector('#inventoryItemsGrid details'); craft.open = true;
    m.renderV41MainInventoryWorkspace(v41);
    const craftOpen = document.querySelector('#inventoryItemsGrid details').open;
    const root = document.getElementById('disclosures');
    const html = key => '<details data-detail-key="'+key+'"><summary>详情</summary>内容</details>';
    m.replaceHtmlPreservingDetails(root, html('A')); root.firstChild.open = true;
    m.replaceHtmlPreservingDetails(root, html('B')); const independent = !root.firstChild.open;
    m.replaceHtmlPreservingDetails(root, html('A')); const restored = root.firstChild.open;
    const low = new m.V41LiveSession({initialSession:{...initial,build:{...build,level:1,allocatedAttributes:{str:0,dex:0,vit:0,ene:0}}},catalog:m.FORMAL_CATALOG_V41});
    const eliteBow = make(m,'bow','elite-bow','elite');
    const diagnostic = m.getItemWearDiagnosticV41(low,eliteBow);
    const tip = m.renderFullItemTooltipHtmlV41(eliteBow,{},diagnostic);
    const lowTip = m.renderFullItemTooltipHtmlV41(bow,{},m.getItemWearDiagnosticV41(low,bow));
    const themes = ['text_gothic','fc_8bit','hd2d_diorama'].map(theme => {
      document.documentElement.dataset.uiTheme=theme;
      root.innerHTML='<span class="'+m.rarityTextClassV41('rare')+'">亮金</span><span class="'+m.rarityTextClassV41('unique')+'">暗金</span>';
      return [theme,...[...root.children].map(el=>getComputedStyle(el).color)];
    });
    const full = new m.V41LiveSession({initialSession:{...initial,inventory:[bow,...Array.from({length:50},(_,i)=>({...claw,itemUid:'filler-'+i,locked:true}))]},catalog:m.FORMAL_CATALOG_V41});
    const button = document.createElement('button');
    button.id = 'btnAutoEquipBag';
    button.textContent = '⚡ 一键换装 (4)';
    document.getElementById('view-inventory').append(button);
    m.renderV41MainInventoryWorkspace(full);
    const beforeWear = button.textContent;
    const equipped = await m.autoEquipBestFromV41BagSmart(full);
    const successToasts = document.getElementById('toastContainer').children.length;
    m.renderV41MainInventoryWorkspace(full);
    const afterWear = button.textContent;
    const secondWear = await m.autoEquipBestFromV41BagSmart(full);
    document.getElementById('toastContainer').replaceChildren();
    const rejected = new m.V41LiveSession({initialSession:{...initial,inventory:[bow]},catalog:m.FORMAL_CATALOG_V41});
    const dryRun = rejected.dryRunIntent.bind(rejected);
    rejected.dryRunIntent = intent => ({...dryRun(intent),candidateSession:undefined,errorCode:'BAG_CAPACITY_FULL'});
    const failed = await m.autoEquipBestFromV41BagSmart(rejected);
    const failureToasts = [...document.getElementById('toastContainer').children].map(el=>el.textContent);
    return {beforeWear,afterWear,secondWear,equipped,successToasts,failed,failureToasts,craftOpen,keptOpen,keptClosed,independent,restored,tip,lowTip,diagnostic,themes,
      bow:m.formatCompactItemSubtitleZhV41(bow),sword:m.formatCompactItemSubtitleZhV41(sword),claw:m.formatCompactItemSubtitleZhV41(claw)};
  `);
  assert.equal(result.equipped,1,'overfull bag autoequip succeeds');
  assert.equal(result.secondWear, 0);
  assert.equal(result.afterWear, '⚡ 一键换装');
  assert.equal(result.beforeWear, '⚡ 一键换装 (1)');
  assert.equal(result.successToasts,1);
  assert.equal(result.failed,0);
  assert.equal(result.failureToasts.length,1,'failure emits only its specific error');
  assert.match(result.failureToasts[0],/额外背包空位/);
  assert.doesNotMatch(result.failureToasts[0],/暂无/);
  for (const k of ['craftOpen', 'keptOpen', 'keptClosed', 'independent', 'restored']) assert.equal(result[k], true, k);
  assert.match(result.bow, /双手弓（可配箭袋）/);
  assert.match(result.sword, /单手剑/);
  assert.match(result.claw, /单手拳爪/);
  assert.match(result.tip, /text-red-300 font-semibold">需敏捷 52（还差 42）/);
  assert.match(result.tip, /text-red-300 font-semibold">需等级 62（还差 61）/);
  assert.match(result.lowTip, /text-stone-400">需敏捷 10<\/span>/);
  for (const [theme, rare, unique] of result.themes) {
    assert.notEqual(rare, unique, theme);
    const rgb = s => s.match(/\d+/g).map(Number);
    assert.ok(Math.hypot(...rgb(rare).map((n,i)=>n-rgb(unique)[i])) > 90, `${theme}: distinct quality colors`);
  }
  assert.deepEqual(cdp.getPageErrors(), []);
  console.log('PASS: real inventory refresh, independent disclosure keys, handedness, requirement gaps and three-theme quality colors');
} finally {
  await browser?.shutdown(); await server?.close(); fs.rmSync(tmp, {recursive:true,force:true});
}
