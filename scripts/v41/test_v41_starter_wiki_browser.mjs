import assert from 'node:assert/strict';
import path from 'node:path';
import { launchChromiumBrowser, startStaticDistServer } from './cdp_browser_harness.mjs';

const server = await startStaticDistServer(path.resolve('dist'));
try {
  for (const viewport of [{ width: 1280, height: 800, mobile: false }, { width: 390, height: 844, mobile: true }]) {
    const browser = await launchChromiumBrowser();
    let tab;
    try {
      tab = await browser.openTab(server.origin, viewport);
      const cdp = tab.cdp;
      await cdp.waitFor('Boolean(window.ChronicleRuntime?.initialized && document.getElementById("btnV41CreateFreshHero"))');
      const mastery = viewport.mobile ? '7A' : '4A';
      await cdp.evalAsync(`
        document.getElementById('inpV41HeroName').value = '初装数值验收';
        document.getElementById('selV41Domain').value = 'normal';
        document.getElementById('selV41MasteryId').value = '${mastery}';
        document.getElementById('btnV41CreateFreshHero').click();
      `);
      await cdp.waitFor(`window.PerpetualDuskV41?.session?.getSession().build.primaryMasteryId === '${mastery}' && window.PerpetualDuskV41.session.getSession().heroMeta.heroName === '初装数值验收'`);
      await cdp.evalAsync(`window.switchMainTab('inventory');`);
      await cdp.waitFor('Boolean(document.getElementById("btnV41InvClaimStarter"))');
      await cdp.evalAsync(`document.getElementById('btnV41InvClaimStarter').click();`);
      await cdp.waitFor('window.PerpetualDuskV41.session.getSession().heroMeta.starterProvisionClaimed');
      await cdp.evalAsync(`document.getElementById('btnAutoEquipBag').click();`);
      await cdp.waitFor(`(() => { const s = window.PerpetualDuskV41.session.getSession(); return Boolean(s.equippedBySlot.mainHand && s.equippedBySlot.bodyArmor && s.equippedBySlot.boots${mastery === '4A' ? ' && s.equippedBySlot.offHand' : ''}); })()`);
      await cdp.evalAsync(`window.switchMainTab('character');`);
      const attrs = await cdp.evalAsync(`return document.getElementById('charAttributesList').textContent;`);
      assert.ok(attrs.includes('底值10') && attrs.includes('每点 +5 基础生命'));
      assert.ok(!attrs.includes('★基石已激活') && !attrs.includes('+5%CB'));
      await cdp.evalAsync(`document.getElementById('btnPrimarySkillWiki').click();`);
      await cdp.waitFor('Boolean(document.querySelector("details[data-detail-key=\\"primary-formula:4C\\"]"))');
      const growth = await cdp.evalAsync(`return document.getElementById('codexContentContainer').textContent;`);
      assert.ok(growth.includes('逐级伤害倍率') && growth.includes('本路线独立数值公式'));
      await cdp.evalAsync(`
        const ui = window.SanctuaryBuildAndCodex;
        ui.codexTab = 'masteries'; ui.renderCodexView(true);
        document.querySelector('details[data-detail-key="keystone:numbers"]').open = true;
        ui.renderCodexView(true);
      `);
      const result = await cdp.evalAsync(`return {
        open: document.querySelector('details[data-detail-key="keystone:numbers"]').open,
        expertises: document.querySelectorAll('details[data-detail-key^="expertise:"]').length,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
        bad: /undefined|NaN/.test(document.getElementById('codexContentContainer').textContent),
        unused: document.getElementById('codexContentContainer').textContent.includes('尚未接入战斗')
      };`);
      assert.deepEqual(result, { open: true, expertises: 8, overflow: false, bad: false, unused: true });
      assert.deepEqual(cdp.getPageErrors(), []);
      console.log(`PASS: Chromium ${viewport.width}x${viewport.height}, ${mastery} starter claim/auto-equip, true attributes, primary Wiki jump, secondary formulas and disclosure preservation`);
    } finally {
      if (tab) await browser.closeTab(tab.targetId, tab.cdp);
      await browser.shutdown();
    }
  }
} finally { await server.close(); }
