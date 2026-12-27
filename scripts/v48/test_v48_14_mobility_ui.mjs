import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.endsWith('/runtime/mobilityV48') ? `${specifier}.ts` : specifier, context);
  },
});
const { renderMobilityTimingsV48, syncManeuverButtonV48 } = await import('../../src/ui-shell/controllers/mobilityUiV48.ts');
hooks.deregister();

const panel = (gear, innate = 0, recovery = 0) => renderMobilityTimingsV48({
  faster_run_walk: Math.round(gear + innate), v41_move_speed_pct: Math.round(gear),
  v41Effects: { dodgeRecoveryPct: recovery },
}, gear);
for (const [gear, camp, maneuver, dodge] of [
  [0, 8, 150, 10], [20, 7, 134, 10], [30, 7, 129, 10], [39.75, 7, 126, 9], [40, 7, 125, 9],
  [60, 6, 120, 9], [80, 6, 116, 9], [102, 6, 113, 9], [103, 6, 113, 9], [100000, 6, 113, 9],
]) {
  const html = panel(gear);
  for (const [name, frames] of [['自动拔营', camp], ['机动冷却', maneuver], ['闪避后恢复', dodge]]) {
    assert.ok(html.includes(`${name} ${frames}帧 (${frames / 25}s)`), html);
  }
  const ready = {};
  syncManeuverButtonV48(ready, {}, gear);
  assert.ok(ready.textContent.includes(`就绪 · 冷却 ${maneuver}帧 (${maneuver / 25}s)`));
}
assert.equal(renderMobilityTimingsV48({}), panel(0));
assert.match(panel(0, 15), /自动拔营 8帧/);
assert.match(panel(40, 15), /高跑 55%（含装备 40%）[\s\S]*自动拔营 7帧 \(0.28s\) · 省0.04s/);
assert.match(panel(40, 20), /自动拔营 6帧 \(0.24s\) · 省0.04s/);
assert.match(panel(40, 0, 20), /闪避后恢复 8帧 \(0.32s\) · 省0.04s/);
assert.match(panel(57.25), /自动拔营 7帧/); // Camp follows rounded host gear, not the raw compiled value.
assert.doesNotMatch(panel(0), /· 省/);
assert.doesNotMatch(panel(30), /闪避后恢复[^<]*· 省/);
assert.equal(panel(-30), panel(0).replace('高跑 0%', '高跑 -30%'));
const snapshot = { tacticalManeuverCd: 125, tacticalManeuverBuffTicks: 25 };
const snapshotButton = {};
syncManeuverButtonV48(snapshotButton, snapshot, 60);
assert.match(snapshotButton.textContent, /冷却剩 125帧 \(5s\)/);
assert.match(snapshotButton.title, /下次施放冷却 120帧 \(4.8s\)/);
assert.deepEqual(snapshot, { tacticalManeuverCd: 125, tacticalManeuverBuffTicks: 25 });

// Exercise the UI listeners without booting a live session. The host supplies a cast snapshot.
const controller = name => readFileSync(new URL(`../../src/ui-shell/controllers/${name}.ts`, import.meta.url), 'utf8');
const hud = controller('hudAndViewsController');
const stats = { faster_run_walk: 40, v41_move_speed_pct: 40, v41Effects: { dodgeRecoveryPct: 0 } };
const live = { getCompiledLoadout: () => ({ moveSpeedPct: 39.75 }) };
for (const [source, session] of [[hud, { v41Hud: live }], [controller('codexAndBuildController'), { getRegisteredV41SessionForHostV4: () => live }]]) {
  const call = source.match(/\$\{(renderMobilityTimingsV48\(st,[^\n]+)\}/)[1];
  const html = runInNewContext(call, { st: stats, renderMobilityTimingsV48, ...session });
  assert.equal(html, renderMobilityTimingsV48(stats, 39.75));
  assert.match(html, /机动冷却 126帧/);
}
assert.deepEqual(stats, { faster_run_walk: 40, v41_move_speed_pct: 40, v41Effects: { dodgeRecoveryPct: 0 } });
assert.doesNotMatch(hud, /getMobilityProfile|tacticalDashCdTicks|tacticalBuffTicks/);
const dash = hud.match(/const dashBtnEl = tacStrip\.querySelector[^\n]+\n +if \(dashBtnEl\)[^\n]+/)[0];
const keyboard = controller('ceremonyAndStageUiController').match(/window\.addEventListener\('keydown',[\s\S]*?\n    \}\);/)[0];
const mobile = controller('eventRouter').match(/const tacSkillStripEl =[\s\S]*?\n  \}/)[0];
const listeners = {};
const strip = {
  addEventListener: (type, fn) => { listeners[type] = fn; },
  querySelector: selector => selector === '[data-tactical-dash="1"]' ? button : null,
};
const button = { closest: selector => selector === '[data-tactical-dash]' ? button : null };
const workspace = { hasBlockingModalOpen: () => false };
let casts = 0;
const combat = {};
runInNewContext(stripTypeScriptTypes(`function renderBattleDynamic() { ${dash} }\n${keyboard}\n${mobile}`), {
  window: strip, document: { getElementById: id => id === 'tacticalActiveSkillStrip' ? strip : null },
  Game: { activeTab: 'battle' }, InventoryWorkspace: workspace, WorkshopWorkspace: workspace,
  isTabLeaseOverlayBlocking: () => false, isTabLeaseActiveForClocks: () => true,
  triggerTacticalManeuver() {
    casts++;
    Object.assign(combat, { tacticalManeuverCd: 125, tacticalManeuverBuffTicks: 50 });
  },
  tacStrip: strip, c: combat, syncManeuverButtonV48,
  v41Bat: { getCompiledLoadout: () => ({ moveSpeedPct: 40 }) },
});
for (const key of ['f', 'F', 'q', 'Q', null]) {
  const event = { target: button, key, preventDefault() {} };
  button.textContent = '';
  if (key) listeners.keydown(event);
  else { listeners.pointerdown(event); listeners.click(event); }
  assert.match(button.textContent, /\[F\/Q\] 机动冷却剩 125帧 \(5s\) · 闪避\+35% 2s/);
  assert.match(button.title, /最大生命的 6%.*闪避率 \+35%.*50帧/);
}
assert.equal(casts, 5);
syncManeuverButtonV48(button, { tacticalManeuverCd: 1 }, 60);
assert.match(button.textContent, /剩 1帧 \(0.04s\)$/);
assert.match(button.title, /下次施放冷却 120帧 \(4.8s\)/);
syncManeuverButtonV48(button, { tacticalManeuverCd: 0, tacticalManeuverBuffTicks: 1 }, 60);
assert.match(button.textContent, /就绪.*闪避\+35% 0.04s/);
console.log('T04 mobility panel, F/Q and mobile maneuver feedback passed');
