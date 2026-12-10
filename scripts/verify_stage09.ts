import assert from 'node:assert/strict';
import {
  GothicAudioScheduler,
  computeResponsiveDrawerLayout,
  resolveGlobalHotkeyCommand,
  selectRuneDropCue,
} from '../src/core/gothic_audio_ux_engine.ts';

// 1. 验证符文等级分流：1#..22# 走普通石击音，23# Mal..31# Jah 走高号天籁石磬泛音
assert.equal(selectRuneDropCue(8), 'low_rune_clink');
assert.equal(selectRuneDropCue(22), 'low_rune_clink');
assert.equal(selectRuneDropCue(23), 'high_rune_choir_bell');
assert.equal(selectRuneDropCue(30), 'high_rune_choir_bell');

// 2. 验证 125fps 防爆音复音限流器：静音拦截、冷却节流与高号符文高优抢占低优药水声部
{
  const sched = new GothicAudioScheduler(5);
  assert.equal(sched.scheduleCue('high_rune_choir_bell', 1000).allowed, false, '默认静音时应拦截播放');

  sched.setEnabled(true);
  sched.setMasterVolume(0.8);

  const first = sched.scheduleCue('potion_gulp', 1000); // 占 2 声部, priority 35
  assert.equal(first.allowed, true);
  // 20ms 内重复触发同音效必须被 minCooldownMs (95ms) 节流拦截
  const throttled = sched.scheduleCue('potion_gulp', 1020);
  assert.equal(throttled.allowed, false);
  assert.equal(throttled.reason, 'cooldown_throttled');

  const lowRune = sched.scheduleCue('low_rune_clink', 1030); // 再占 2 声部 (共 4/5), priority 45
  assert.equal(lowRune.allowed, true);

  // 此时 4/5 声部在途，高号符文（需 3 声部，priority 100）到来时必须自动抢占淘汰低优药水声部并成功发声！
  const highRune = sched.scheduleCue('high_rune_choir_bell', 1040);
  assert.equal(highRune.allowed, true);
  assert.equal(highRune.patch!.cueId, 'high_rune_choir_bell');
  assert.ok(highRune.detuneRatio! > 0.95 && highRune.detuneRatio! < 1.05);
}

// 3. 验证全局键盘热键路由与输入框焦点避让
assert.equal(resolveGlobalHotkeyCommand({ key: ' ', activeElementTag: 'INPUT' }), null, '输入框聚焦时必须屏蔽单键热键');
assert.equal(resolveGlobalHotkeyCommand({ key: 'g', ctrlKey: true, activeElementTag: 'BODY' }), null, 'Ctrl组合键不得误触游戏热键');
assert.equal(resolveGlobalHotkeyCommand({ key: ' ', activeElementTag: 'BODY' }), 'TOGGLE_PAUSE');
assert.equal(resolveGlobalHotkeyCommand({ key: '1', activeElementTag: 'BODY' }), 'DRINK_REJUV');
assert.equal(resolveGlobalHotkeyCommand({ key: 't', activeElementTag: 'BODY' }), 'EMERGENCY_TOWN_PORTAL');
assert.equal(resolveGlobalHotkeyCommand({ key: 'e', activeElementTag: 'BODY' }), 'PERFECT_WAYPOINT_EXTRACT');
assert.equal(resolveGlobalHotkeyCommand({ key: '3', altKey: true, activeElementTag: 'BODY' }), 'SWITCH_TAB_WORKSHOP');

// 4. 验证移动端响应式单手大拇指热区规格
const mob = computeResponsiveDrawerLayout(390);
assert.equal(mob.isCompactMobile, true);
assert.equal(mob.touchTargetMinPx, 44);
const desk = computeResponsiveDrawerLayout(1280);
assert.equal(desk.isCompactMobile, false);

console.log('Stage 09 (Procedural Gothic Synth Scheduler + Polyphony Preemption + Mobile Drawer & Hotkey Router) ALL TESTS PASSED!');
