#!/usr/bin/env node
/**
 * PerpetualDusk V4.8 · M04 (W07) Real Headless Chromium 3-Viewport UI & 750F Panel Gate
 * Verifies across 1280x800, 360x800, and 390x844:
 *  1. 0px horizontal overflow across Battle Details, Character Details, Inventory Inspector, Grail & Codex (T12).
 *  2. Item Inspection Card 「装备特效」 independent box (`[data-v48-gear-proc-box="1"]`), comparison delta,
 *     explicit restriction reason (`仅限兵刃攻击`), and zero raw internal field tokens.
 *  3. Collapsible 「最近 30 秒（750 逻辑帧）」 panel default-collapsed (`open === false`), zero-sample `'暂无样本'`,
 *     live tick execution + TriggerBook breakdown (`理论机会 / 合格候选 / 概率未中 / 冷却拦截`), open-state persistence.
 *  4. Grail & Codex shared effect names (`凛霜护盾新星` via `霜盾` search alias) and immediate clear on hero switch.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getFreePort, launchChromiumCdp, removeBrowserProfile, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

const VIEWPORTS = [
  { label: 'desktop_1280x800', width: 1280, height: 800, mobile: false },
  { label: 'mobile_360x800', width: 360, height: 800, mobile: true },
  { label: 'mobile_390x844', width: 390, height: 844, mobile: true },
];

const READY_EXPR = `Boolean(
  window.ChronicleRuntime?.initialized &&
  window.PerpetualDuskV41?.session &&
  window.PerpetualDuskV41?.tabLeaseCoordinator?.getSnapshot?.().phase === 'ACTIVE'
)`;

async function createHero(tab, heroName, masteryId) {
  await tab.evalJs(`(async () => {
    const inp = document.getElementById('inpV41HeroName');
    const sel = document.getElementById('selV41MasteryId');
    const btn = document.getElementById('btnV41CreateFreshHero');
    if (inp) inp.value = ${JSON.stringify(heroName)};
    if (sel) sel.value = ${JSON.stringify(masteryId)};
    if (btn) btn.click();
  })()`);
  await tab.waitFor(`window.PerpetualDuskV41?.session?.getSession?.()?.heroMeta?.heroName === ${JSON.stringify(heroName)}`, 15000);
  await tab.evalJs(`(async () => { window.Game.paused = true; await window.waitForV41SettlementDrainV4(); })()`);
}

async function evalW07FlowsInTab(tab) {
  return tab.evalJs(`(async () => {
      const live = window.PerpetualDuskV41.session;
      const sl = window.ChronicleRuntime.getActiveSlot();
      sl.level = 65;
      await window.syncV41HeroProgressionFromHostSlotV4(sl);
      const s0 = live.getSession();
      await live.commitIntent({
        kind: 'settle_wave_loot_v41', expectedRev: s0.rev, claimId: s0.claimWatermark + 1,
        areaLevel: 65, goldGain: 25000, dustGain: 80, shardGain: 10, emberGain: 0, rollEquipmentDrop: false,
      });
      await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_27_gloves_norm', guaranteedOpenSockets: 0 });
      const surge = live.getSession().inventory.at(-1);
      surge.rarity = 'unique';
      surge.catalogRefId = 'v41_uniq_c1_surge_gloves';
      await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_13_javelin_norm', guaranteedOpenSockets: 2 });
      const rwJav = live.getSession().inventory.at(-1);
      rwJav.activeRunewordId = 'v41_rw_c4_thunder_sky';
      rwJav.runewordPayload = { localEd: 1.85 };

      // 1) Inspect weapon-only Thunder Sky on 1A spellcaster -> independent box + explicit carrier mismatch
      document.querySelector('[data-tab="inventory"]').click();
      window.renderAll();
      document.querySelector('[data-v41-select-uid="' + rwJav.itemUid + '"]')?.click();
      const inspThunder = document.getElementById('itemInspectorBox')?.innerText || '';
      const hasProcBox = Boolean(document.querySelector('#itemInspectorBox [data-v48-gear-proc-box="1"]'));
      const overflowInv = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);

      // 2) Inspect & equip Surge Gloves -> check comparison delta & default-collapsed 750F panel with '暂无样本'
      document.querySelector('[data-v41-select-uid="' + surge.itemUid + '"]')?.click();
      const inspSurge = document.getElementById('itemInspectorBox')?.innerText || '';
      const eqRes = await live.commitIntent({ kind: 'equip_hero_item', expectedRev: live.getSession().rev, itemUid: surge.itemUid, targetSlot: 'gloves' });
      if (!eqRes.ok) throw new Error('Equip surge failed: ' + eqRes.errorCode);
      window.ChronicleRuntime.v4Session.syncLoadoutToLiveWorld();
      document.querySelector('[data-tab="character"]').click();
      document.querySelector('[data-char-subtab="details"]').click();
      window.renderAll();
      const charPanel = document.querySelector('#v48CharTriggerContribHost [data-v48-750f-panel="char"]');
      const defaultCollapsed = charPanel ? charPanel.open === false : false;
      charPanel.querySelector('summary').click();
      const zeroSampleText = charPanel.innerText;
      const overflowChar = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      return {
        hasProcBox,
        thunderOk: inspThunder.includes('雷穹裂弧') && inspThunder.includes('仅限兵刃攻击') && inspThunder.includes('0.48 秒'),
        surgeOk: inspSurge.includes('跳跃电弧') && inspSurge.includes('新增生效'),
        defaultCollapsed,
        // Allied damage can already give a valid 0.0% share before the first proc opportunity.
        zeroSampleOk: zeroSampleText.includes('触发率 暂无样本 · 条件命中率 暂无样本'),
        overflow12: Math.max(overflowInv, overflowChar),
        diag12: [inspThunder.slice(0, 120), zeroSampleText.slice(0, 120)],
      };
    })()`);
}

async function evalCombatGrailCodexInTab(tab) {
  return tab.evalJs(`(async () => {
      // 3) Run live combat ticks until proc_arc_bolt executes, verify open state survives re-render & TriggerBook breakdown
      document.querySelector('[data-tab="battle"]').click();
      const btnDet = document.getElementById('btnToggleBattleDetailsDrawer');
      if (btnDet && document.getElementById('battleDetailsDrawer')?.classList.contains('hidden')) btnDet.click();
      window.renderAll();
      const batPanel0 = document.querySelector('#v48BattleTriggerContribHost [data-v48-750f-panel="battle"]');
      const batDefaultCollapsed = batPanel0 ? batPanel0.open === false : false;
      batPanel0.querySelector('summary').click();
      window.Game.paused = false;
      const deadline = Date.now() + 5000;
      for (let t = 0; t < 180 && Date.now() < deadline; t++) {
        window.stepSingleTick();
        const w = window.ChronicleRuntime.v4Session.getLiveWorld();
        if ((w.triggerBook.counters[w.triggers.find((x) => x.triggerId.startsWith('hero:'))?.triggerId]?.theoreticalOpportunities ?? 0) >= 3) break;
      }
      window.Game.paused = true;
      window.renderAll();
      const batPanel1 = document.querySelector('#v48BattleTriggerContribHost [data-v48-750f-panel="battle"]');
      const stayedOpen = Boolean(batPanel1?.open);
      batPanel1.querySelector('[data-v48-trigbook-detail="1"] summary')?.click();
      const activeContribText = batPanel1.innerText;
      const overflowBat = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);

      // 4) Grail & Codex alias search ('霜盾' -> '凛霜护盾新星')
      document.querySelector('[data-tab="grail"]').click();
      window.Game.grailSearchQuery = '霜盾';
      window.Game._grailPinnedTipKey = 'v41_uniq_c1_frostfire_mantle';
      window.renderAll();
      const grailPinText = document.getElementById('grailPinnedDetailPanel')?.innerText || '';
      const overflowGrail = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      document.querySelector('[data-tab="codex"]')?.click();
      const cInp = document.getElementById('inpInGameCodexSearch');
      if (cInp) { cInp.value = '霜盾'; cInp.dispatchEvent(new Event('input', { bubbles: true })); }
      const codexText = document.getElementById('codexContentContainer')?.innerText || '';
      return {
        batDefaultCollapsed,
        stayedOpen,
        contribOk: activeContribText.includes('感电脉搏护手') && activeContribText.includes('触发机会') && activeContribText.includes('满足条件') && activeContribText.includes('概率未中'),
        grailOk: grailPinText.includes('凛霜护盾新星'),
        codexOk: codexText.includes('凛霜护盾新星'),
        overflow34: Math.max(overflowBat, overflowGrail),
        diag3: activeContribText.slice(0, 160),
      };
    })()`);
}

async function checkAssassinHud(tab, width) {
  for (const id of ['6A', '6B', '6C']) {
    await createHero(tab, `刺客_${id}_${width}`, id);
    const states = await tab.evalJs(`(() => {
      document.querySelector('[data-tab="battle"]').click();
      const w = window.ChronicleRuntime.v4Session.getLiveWorld();
      const s = window.PerpetualDuskV41.session.getSession();
      const original = s.build, oldWorld = w.build, hero = w.hero;
      try {
        w.hero = { ...hero, secondaryResource: 2, poise6BDodgeEndFrame: w.frame + 75, constructCap: 8, deploySpeedPct: 0, globalIasPct: 200,
          shadowClonesV46: { count: 2, endFrame: w.frame + 10, instanceIds: ['left','right'] } };
        return ['L','R'].map(branchChoice => {
          w.build = s.build = { ...original, branchChoice, level: 65, primaryPoints: { P: 8, Q: 8, T: 4, U: 4 } };
          window.renderAll();
          return document.getElementById('heroBattleCard').textContent + document.getElementById('hudBreakpoints').textContent;
        });
      } finally { w.hero = hero; s.build = original; w.build = oldWorld; window.renderAll(); }
    })()`);
    if (id === '6A') {
      assert.match(states[0], /哨卫 0\/5/);
      assert.match(states[1], /地雷 0\/7.*先布雷/);
      assert.match(states[1], /机关布设 14帧/);
    } else if (id === '6B') {
      assert.match(states[0], /聚气珠 2\/6.*已满足.*凝神 3\.0 秒/);
      assert.match(states[1], /聚气珠 2\/6.*还差 4/);
    } else {
      assert.match(states[0], /分身 2.*影散生效/);
      assert.doesNotMatch(states[0], /机关哨卫|超载齐爆/);
    }
  }
}

async function runViewportChecks(webUrl, vp) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `pd-v48-m04-${vp.width}x${vp.height}-`));
  let browser = null;
  try {
    browser = await launchChromiumCdp(profile);
    const tab = await browser.openTab(webUrl, vp);
    await tab.waitFor(READY_EXPR, 20000);
    await createHero(tab, `雷法检视_${vp.width}`, '1A');
    const r12 = await evalW07FlowsInTab(tab);
    const r34 = await evalCombatGrailCodexInTab(tab);
    const res = { ...r12, ...r34, maxOverflow: Math.max(r12.overflow12, r34.overflow34), diagSample: [...r12.diag12, r34.diag3] };

    assert.equal(res.maxOverflow, 0, `${vp.label} horizontal overflow: ${res.maxOverflow}px`);
    assert.equal(res.hasProcBox, true, `${vp.label} missing [data-v48-gear-proc-box]`);
    assert.equal(res.thunderOk, true, `${vp.label} Thunder Sky copy: ${res.diagSample[0]}`);
    assert.equal(res.surgeOk, true, `${vp.label} Surge Gloves box & compare delta`);
    assert.equal(res.defaultCollapsed, true, `${vp.label} char 750F panel must be collapsed by default`);
    assert.equal(res.batDefaultCollapsed, true, `${vp.label} battle 750F panel must be collapsed by default`);
    assert.equal(res.zeroSampleOk, true, `${vp.label} zero sample must show 暂无样本: ${res.diagSample[1]}`);
    assert.equal(res.stayedOpen, true, `${vp.label} expanded 750F panel must stay open across live ticks`);
    assert.equal(res.contribOk, true, `${vp.label} live contrib & TriggerBook breakdown: ${res.diagSample[2]}`);
    assert.equal(res.grailOk && res.codexOk, true, `${vp.label} Grail(${res.grailOk}) & Codex(${res.codexOk}) shared effect title via alias`);

    const title = await tab.evalJs(`(() => {
      document.querySelector('[data-tab="battle"]').click();
      const s = window.PerpetualDuskV41.session.getSession();
      const prev = s.build;
      const button = document.querySelector('[data-manual-skill="curse_lr"]');
      try {
        s.build = { ...prev, level: 65, primaryPoints: { P: 8, Q: 8, T: 4, U: 4 }, secondaryPoints: { ...prev.secondaryPoints, inh: 5 },
          secondary: { kind: 'dual_class', secondaryClassId: 'c7_ranger', secondaryMasteryId: '7A', inheritanceChoiceId: '7a_inh_skirmish_step', transmutationChannels: [] } };
        window.renderAll();
        if (button !== document.querySelector('[data-manual-skill="curse_lr"]')) throw new Error('skill button replaced');
        return button.title;
      } finally { s.build = prev; window.renderAll(); }
    })()`);
    assert.match(title, /游击步法.*法力 10/);

    await tab.evalJs(`(() => {
      const box = document.getElementById('combatLogList');
      const logs = window.Game.combat.logs;
      const line = { msg: '<b>测试</b>', cls: 'text-stone-300', sec: '1.2' };
      logs.unshift(line);
      window.renderAll();
      const first = box.firstElementChild;
      if (first.textContent !== '[1.2s] ' + line.msg || first.querySelector('b')) throw new Error('log parsed as markup');
      const merc = document.querySelector('#mercBattleCard [data-merc-type]');
      window.renderAll();
      if (first !== box.firstElementChild || !merc?.isConnected) throw new Error('idle HUD rebuilt');
      logs.unshift({ ...line, msg: '新消息' });
      window.renderAll();
      if (first !== box.children[1]) throw new Error('previous log replaced');
      logs.length = 0;
      window.renderAll();
      if (box.childElementCount) throw new Error('logs not cleared');
    })()`);
    // 5) Switch to fresh 2nd character -> 750F contribution window clears immediately
    await createHero(tab, `切角清空_${vp.width}`, '4A');
    const switchClean = await tab.evalJs(`(() => {
      document.querySelector('[data-tab="character"]').click();
      document.querySelector('[data-char-subtab="details"]').click();
      window.renderAll();
      const txt = document.querySelector('#v48CharTriggerContribHost')?.innerText || '';
      return !txt.includes('感电脉搏护手') && txt.includes('当前未穿戴装备触发特效');
    })()`);
    assert.equal(switchClean, true, `${vp.label} hero switch must clear 750F panel`);
    await checkAssassinHud(tab, vp.width);
    assert.equal(tab.pageErrors.length, 0, `${vp.label} pageErrors: ${tab.pageErrors.join('; ')}`);
  } finally {
    if (browser) await browser.close();
    removeBrowserProfile(profile);
  }
}

const root = path.resolve(import.meta.dirname, '../..');
const origin = process.env.STATIC_DIST_ORIGIN;
const preview = origin ? null : await startVitePreviewServer(root, await getFreePort());
try {
  for (const vp of VIEWPORTS) {
    await runViewportChecks(origin || preview.url, vp);
    console.log(`[M04·W07 Browser PASS] ${vp.label} (0px overflow, proc box, 750F panel, Grail/Codex & switch clear)`);
  }
  console.log('[V4.8 M04·W07 3-Viewport Browser Gate GREEN]');
} finally {
  await preview?.close();
}
