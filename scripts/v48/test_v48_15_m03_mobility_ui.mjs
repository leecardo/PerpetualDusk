#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { build, transformSync } from 'esbuild';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';

const controllers = new URL('../../src/ui-shell/controllers/', import.meta.url);
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('mobilityUiV48.ts', controllers))],
  bundle: true, format: 'esm', write: false,
});
const { renderMobilityTimingsV48, syncManeuverButtonV48 } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`
);
const stats = (gear, innate = 0, recovery = 0) => ({
  faster_run_walk: Math.round(gear + innate), v41_move_speed_pct: Math.round(gear),
  v41_move_speed_pct_raw: gear, v41Effects: { dodgeRecoveryPct: recovery },
});
for (const [gear, camp, maneuver, dodge] of [
  [0, 8, 150, 10], [20, 7, 134, 10], [30, 7, 129, 10], [39.75, 7, 126, 9], [40, 7, 125, 9],
  [57.25, 6, 120, 9], [60, 6, 120, 9], [80, 6, 116, 9], [102, 6, 113, 9], [103, 6, 113, 9], [100000, 6, 113, 9],
]) {
  const st = stats(gear);
  const html = renderMobilityTimingsV48(st);
  for (const [label, frames, base] of [['自动拔营', camp, 8], ['机动冷却', maneuver, 150], ['闪避后恢复', dodge, 10]]) {
    const saved = base > frames ? ` · 省${(base - frames) / 25}s` : '';
    assert.ok(html.includes(`${label} ${frames}帧 (${frames / 25}s)${saved}</span>`), html);
  }
  const ready = {};
  syncManeuverButtonV48(ready, {}, st);
  assert.ok(ready.textContent.includes(`就绪 · 冷却 ${maneuver}帧 (${maneuver / 25}s)`));
  assert.deepEqual(st, stats(gear));
}
assert.equal(renderMobilityTimingsV48({}), renderMobilityTimingsV48(stats(0)));
assert.match(renderMobilityTimingsV48(stats(40, 15)), /移动速度 55%（含装备 40%）[\s\S]*自动拔营 7帧 \(0.28s\) · 省0.04s/);
assert.match(renderMobilityTimingsV48(stats(40, 20, 20)), /自动拔营 6帧 \(0.24s\) · 省0.04s[\s\S]*闪避后恢复 8帧 \(0.32s\) · 省0.04s/);
assert.match(renderMobilityTimingsV48(stats(40.25, 20)), /自动拔营 6帧/);
assert.doesNotMatch(renderMobilityTimingsV48(stats(-30)), /· 省/);

const buffOnly = {};
syncManeuverButtonV48(buffOnly, { tacticalManeuverCd: 0, tacticalManeuverBuffTicks: 1 }, stats(60));
assert.match(buffOnly.textContent, /就绪 · 冷却 120帧 \(4.8s\) · 闪避\+35% 0.04s/);

// Real compiled gear and host: do not inject moveSpeedPct into the world by hand.
const m = await loadBalanceCoreModule();
const boots = {
  itemUid: 'bt', baseId: 'v41_base_22_boot_light_norm', rarity: 'magic', itemLevel: 1, sockets: [],
  affixes: [{ affixId: 'mv', scope: 'global', tier: 1, reqLevel: 1, payload: { moveSpeedPct: 39.75 } }],
};
const { v41, w, c } = createScenarioFixture(m, {
  pm: m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === '4A'),
  branch: 'L', tier: 'naked', mode: 'waves', seed: 1, overrideEquipped: { boots },
});
assert.equal(w.hero.moveSpeedPct, 39.75);
assert.match(renderMobilityTimingsV48(m.getHeroAggregatedStats()), /机动冷却 126帧 \(5.04s\)/);

// Run the actual key, touch and click handlers with only their DOM dependencies stubbed.
const controller = name => readFileSync(new URL(`${name}.ts`, controllers), 'utf8');
const hud = controller('hudAndViewsController');
for (const source of [hud, controller('codexAndBuildController')]) assert.match(source, /\$\{renderMobilityTimingsV48\(st\)\}/);
assert.doesNotMatch(hud, /getMobilityProfile|tacticalDashCdTicks|tacticalBuffTicks/);
assert.match(hud, /data-tactical-dash="1" aria-keyshortcuts="F Q"/);
const dash = hud.match(/const dashBtnEl = tacStrip\.querySelector[^\n]+\n +if \(dashBtnEl\)[^\n]+/)[0];
const keyboard = controller('ceremonyAndStageUiController').match(/window\.addEventListener\('keydown',[\s\S]*?\n    \}\);/)[0];
const mobile = controller('eventRouter').match(/const tacSkillStripEl =[\s\S]*?\n  \}/)[0];
const listeners = {};
const button = { closest: selector => selector === '[data-tactical-dash]' ? button : null };
const strip = {
  addEventListener: (type, fn) => { listeners[type] = fn; },
  querySelector: selector => selector === '[data-tactical-dash="1"]' ? button : null,
};
const workspace = { hasBlockingModalOpen: () => false };
const source = `function renderBattleDynamic() { const heroStats = getHeroAggregatedStats(); ${dash} }\n${keyboard}\n${mobile}`;
runInNewContext(transformSync(source, { loader: 'ts' }).code, {
  window: strip, document: { querySelector: () => null, getElementById: id => id === 'tacticalActiveSkillStrip' ? strip : null },
  Game: m.Game, InventoryWorkspace: workspace, WorkshopWorkspace: workspace,
  isTabLeaseOverlayBlocking: () => false, isTabLeaseActiveForClocks: () => true,
  triggerTacticalManeuver: m.triggerTacticalManeuver, getHeroAggregatedStats: m.getHeroAggregatedStats,
  tacStrip: strip, c, syncManeuverButtonV48,
});
const logs = m.HeadlessEventLog.logs;
for (const key of ['f', 'F', 'q', 'Q', null]) {
  const event = { target: button, key, preventDefault() {} };
  c.tacticalManeuverCd = 0;
  button.textContent = '';
  const before = logs.length;
  if (key) listeners.keydown(event);
  else { listeners.pointerdown(event); listeners.click(event); }
  assert.equal(logs.length, before + 1);
  assert.equal(c.tacticalManeuverCd, 126);
  assert.equal(w.hero.tacticalManeuverCdFramesV48, 126);
  assert.match(logs.at(-1).msg, /冷却 126帧 \(5.04s\)/);
  assert.match(button.textContent, /\[F\] 机动冷却剩 126帧 \(5.04s\) · 闪避\+35% 2s/);
  assert.match(button.title, /最大生命的 6%.*闪避率 \+35%.*50帧/);
}
const result = await v41.commitIntent({ kind: 'unequip_hero_slot', expectedRev: v41.getSession().rev, slot: 'boots', confirmDisableRisk: true });
assert.equal(result.ok, true, result.errorCode);
const pressF = () => listeners.keydown({ key: 'f', target: button, preventDefault() {} });
pressF();
assert.match(button.textContent, /冷却剩 126帧 \(5.04s\)/);
assert.match(button.title, /下次施放冷却 150帧 \(6s\)/);
assert.match(logs.at(-1).msg, /剩余 126帧 \(5.04s\)/);
c.tacticalManeuverCd = 1;
c.tacticalManeuverBuffTicks = 0;
pressF();
assert.match(button.textContent, /剩 1帧 \(0.04s\)$/);
assert.match(logs.at(-1).msg, /剩余 1帧 \(0.04s\)/);
c.tacticalManeuverCd = 0;
pressF();
assert.equal(c.tacticalManeuverCd, 150);
assert.match(logs.at(-1).msg, /冷却 150帧 \(6s\)/);
assert.match(button.textContent, /冷却剩 150帧 \(6s\)/);
console.log('[V4.8-M03 Gate 15 GREEN] T04 mobility panel, F/Q, mobile button and real host snapshots/logs passed.');
