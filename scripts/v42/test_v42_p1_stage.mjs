// Run after both Vite builds. Uses the same disposable Chromium profile as the V4.1 gates.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { getFreePort, launchChromiumCdp, startVitePreviewServer } from '../v41/cdp_browser_helper.mjs';

const _fixRes = buildSync({
  entryPoints: [fileURLToPath(new URL('./fixturesV42.ts', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
});
const _fixMod = { exports: {} };
new Function('module', 'exports', _fixRes.outputFiles[0].text)(_fixMod, _fixMod.exports);
const { display } = _fixMod.exports;

async function checkHeroesAndDruidFlip(s, ctx, heroes, check) {
  const raws = s.nanoBananaRaw, cache = s.imgCache;
  for (const [bank, fc] of [['hd2d_units', false], ['fc8_units', true]]) {
    for (const key of heroes) {
      check(raws[bank][key], `missing hero source ${bank}/${key}`);
      const sprite = s.getUnitSprite({ team: 'hero', spriteKey: key }, fc);
      check(sprite === cache[bank][key], `hero ready ${bank}/${key}`);
      const corrected = bank === 'hd2d_units' && key === 'primal_druid';
      check((sprite.img instanceof HTMLCanvasElement) === corrected, `source facing ${bank}/${key}`);
      let rendered = false;
      const drawHero = ctx.drawImage.bind(ctx);
      ctx.drawImage = (image, ...args) => { if (image === sprite.img) rendered = true; drawHero(image, ...args); };
      const unit = { id: 'sorc', kind: 'sorc', team: 'ally', spriteKey: key, phase: 'idle', scale: 1, hideOverheadBars: true, x: 3, lane: 1 };
      s.tier = fc ? 'fc_8bit' : 'hd2d_diorama';
      s.drawPaperStandee(ctx, unit, { sx: 100, sy: 120, sc: 1 });
      check(rendered, `actual hero sprite drawn ${bank}/${key}`);
      if (!fc) {
        rendered = false; s.frameLights = [];
        s.drawHd2dLitUnit(ctx, ctx, unit, { sx: 100, sy: 120, sc: 1 });
        check(rendered, `lit hero sprite drawn ${bank}/${key}`);
      }
      ctx.drawImage = drawHero;
    }
  }
  const original = await new Promise((resolve, reject) => {
    const img = new Image(); img.onload = () => resolve(img); img.onerror = reject;
    img.src = raws.hd2d_units.primal_druid.uri;
  });
  const probe = document.createElement('canvas');
  probe.width = original.naturalWidth; probe.height = original.naturalHeight;
  const pixels = probe.getContext('2d');
  pixels.translate(probe.width, 0); pixels.scale(-1, 1); pixels.drawImage(original, 0, 0);
  const expected = pixels.getImageData(0, 0, probe.width, probe.height).data;
  const actual = cache.hd2d_units.primal_druid.img.getContext('2d').getImageData(0, 0, probe.width, probe.height).data;
  check(actual.length === expected.length && actual.every((v, i) => v === expected[i]), 'druid exact horizontal flip');
}

async function checkFaultInjection(s, ctx, w, h, enemy, stage, node, tracker, check) {
  const raws = s.nanoBananaRaw, cache = s.imgCache;
  const loadPair = async (unitUri, stageUri) => {
    s.nanoBananaRaw = { ...raws, hd2d_units: { [enemy.spriteKey]: { ...raws.hd2d_units[enemy.spriteKey], uri: unitUri } },
      hd2d_stages: { [stage]: stageUri }, fc8_units: {}, fc8_stages: {}, hd2d_vfx: {}, fc8_vfx: {}, fc8_icons: {} };
    s.assetsPreloaded = false;
    try { await s.preloadNanoBananaAssets(); } finally { s.nanoBananaRaw = raws; }
  };
  delete cache.hd2d_units[enemy.spriteKey];
  delete cache.hd2d_stages[stage];
  await loadPair('data:image/webp;base64,AA==', 'data:image/webp;base64,AQ==');
  node.stageKey = stage;
  for (let i = 0; i < 10; i++) {
    await s.preloadNanoBananaAssets();
    check(s.getUnitSprite(enemy, false) === cache.hd2d_units.mob_ranged_archer, 'role fallback');
    s.drawStageBackdropImage(ctx, w, h);
    check(tracker.drawn === cache.hd2d_stages[2], 'act fallback');
  }
  check(!cache.hd2d_units[enemy.spriteKey] && !cache.hd2d_stages[stage], 'unexpected retry');
  const role = cache.hd2d_units.mob_ranged_archer, act = cache.hd2d_stages[2];
  delete cache.hd2d_units.mob_ranged_archer; delete cache.hd2d_stages[2];
  check(!s.getUnitSprite(enemy, false) && !s.drawStageBackdropImage(ctx, w, h), 'placeholder');
  Game.combat.enemies = [{ ...enemy, id: 'fallback', hp: 1, maxHp: 1, elapsed: 1, totalF: 10 }];
  s.drawHd2dDiorama(ctx, w, h, s.buildSnapshot(0));
  cache.hd2d_units.mob_ranged_archer = role; cache.hd2d_stages[2] = act;
  await loadPair(raws.hd2d_units[enemy.spriteKey].uri, raws.hd2d_stages[stage]);
  s.drawStageBackdropImage(ctx, w, h);
  check(tracker.drawn === cache.hd2d_stages[stage] && s.getUnitSprite(enemy, false) === cache.hd2d_units[enemy.spriteKey], 'recovery');
  return [];
}

function checkOneMasteryBranchSkills(s, ctx, w, h, fc, bank, mastery, doctrine, branchChoice, targets, tracker, seen, check) {
  const raws = s.nanoBananaRaw, cache = s.imgCache;
  const cast = { id: 'sorc', kind: 'sorc', team: 'ally', x: 2, lane: 1, phase: 'active', prog: 0.7 };
  const proj = (x, lane) => s.projectStagePoint(w, h, x, lane, fc);
  for (const [i, skillKind] of ['curse_lr', 'static_field', 'chain_light', 'light_bolt'].entries()) {
    const hero = { ...cast, mastery, doctrine, branchChoice, skillKind, primaryPoints: { P: 7, Q: 5 } };
    const idx = doctrine === 'B' && i > 1 ? i + 2 : i;
    const uri = s.getSkillEmblemUri(mastery, idx, doctrine, branchChoice, [0, 7, 0, 0, 5]);
    const label = `${bank} ${mastery}-${doctrine}-${branchChoice} ${skillKind}`;
    check(uri, `empty emblem ${label}`);
    tracker.drawn = null;
    if (!fc) s.renderHd2dVolumetricSkillSpectacle(ctx, ctx, w, h, hero, targets, proj, { doctrine });
    tracker.drawCount = 0;
    s.drawMasterySkillFx(ctx, hero, targets, proj, { doctrine }, fc);
    const key = Object.keys(cache[bank]).find(k => cache[bank][k].img === tracker.drawn);
    check(key, `no sprite ${label}`);
    seen.add(key);
    if (mastery === 'valkyrie_ranger' && doctrine === 'B' && branchChoice === 'R' && (i === 1 || i === 2)) {
      check(key === 'vfx_boomerang_axe' && tracker.drawCount === i, `returning axes ${label}`);
    }
    if (mastery === 'primal_druid' && doctrine === 'A') {
      check(key === `vfx_${['storm_eye_sigil', 'primal_tornado', 'volcano_fissure', 'hurricane_ward'][i]}`, label);
      check(uri === raws[bank][key].uri, `emblem ${label}`);
    }
    if (mastery === 'storm_sorcery' && doctrine === 'B' && branchChoice === 'R' && i === 1) {
      check(key === 'vfx_meteor_fireball' && uri === raws[bank][key].uri, label);
      s.drawMasterySkillFx(ctx, { ...hero, nativeElement: 'cold' }, targets, proj, { doctrine }, fc);
      check(tracker.drawn === cache[bank].vfx_frozen_orb.img, 'committed cold wins');
      check(s.getSkillEmblemUri(mastery, 4, doctrine, 'R', [0, 8, 0, 0, 5]) === raws[bank].vfx_frozen_orb.uri, 'mono-cold preview');
    }
  }
}

function checkTierUnitsAndScenes(s, ctx, w, h, fc, display, enemy, stage, node, draw, tracker, mobile, captureShots, shots, check) {
  const cache = s.imgCache;
  const units = fc ? cache.fc8_units : cache.hd2d_units;
  const stages = fc ? cache.fc8_stages : cache.hd2d_stages;
  const resolve = props => s.resolveUnitAssetKey({ team: 'enemy', ...props });
  ['andariel', 'duriel', 'mephisto', 'diablo', 'baal'].forEach((name, i) => {
    for (const actBossId of [i + 1, `act_${i + 1}_${name}`]) check(resolve({ actBossId }) === `boss_act${i + 1}_${name}`, name);
  });
  for (const [bossId, key] of Object.entries({ boss_cow_king: 'boss_cow_king', matrons_den: 'boss_uber_lilith', furnace_of_pain: 'boss_uber_izual', wt3_pinnacle_malthael: 'boss_pinnacle_reaper' })) {
    check(resolve({ bossId, isCow: true, actBossId: 1 }) === key, bossId);
  }
  for (const combatRole of ['melee_bruiser', 'ranged_archer', 'ranged_caster', 'dot_inflictor', 'hexer_curser']) {
    check(resolve({ combatRole, spriteKey: '__proto__' }) === `mob_${combatRole}`, combatRole);
  }
  const keys = Object.keys(units).filter(k => /^(mob_a\d|boss_mini_|boss_cow_|boss_pinnacle_|boss_uber_lilith)/.test(k));
  check(keys.length === 24, 'unit count');
  for (const spriteKey of keys) {
    check(s.getUnitSprite({ ...enemy, spriteKey, actBossId: 3 }, fc) === units[spriteKey], spriteKey);
    if (spriteKey.startsWith('boss_')) check(resolve({ bossId: spriteKey }) === spriteKey, spriteKey);
    const { img, w: uw, h: uh } = units[spriteKey];
    ctx.clearRect(0, 0, uw, uh); draw(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, uw, uh).data;
    check(pixels[3] === 0 && pixels.some((v, i) => i % 4 === 3 && v > 200), `alpha ${spriteKey}`);
  }
  const waiting = units[enemy.spriteKey];
  units[enemy.spriteKey] = { ...waiting, img: { complete: false, naturalWidth: 0 } };
  check(s.getUnitSprite(enemy, fc) === units.mob_ranged_archer, 'pending unit fallback');
  units[enemy.spriteKey] = waiting;
  check(s.getUnitSprite(enemy, fc) === waiting, 'late unit recovery');
  const scenes = Object.keys(stages).filter(k => k.startsWith('stage_'));
  check(scenes.length === 8, 'stage count');
  for (const key of scenes) {
    node.stageKey = key;
    s.drawStageBackdropImage(ctx, w, h, 0, s.tier);
    check(tracker.drawn === stages[key], key);
    if (key === 'stage_a2_arcane_tomb') check(tracker.drawArgs[1] + tracker.drawArgs[3] === Math.round(272 * 0.84), 'tomb platform crop');
    const decor = { stage_end_secret_cow: 1, stage_end_uber_tristram: 4, stage_end_reaper_altar: 5 };
    check(s.getStageDecorAct() === (decor[key] ?? Number(key[7])), `decor ${key}`);
    if (captureShots && !mobile) shots.push(ctx.canvas.toDataURL('image/jpeg', 0.9));
  }
  const pendingKey = scenes[0], readyStage = stages[pendingKey];
  node.stageKey = pendingKey; stages[pendingKey] = { complete: false, naturalWidth: 0 };
  s.drawStageBackdropImage(ctx, w, h, 0, s.tier); check(tracker.drawn === stages[2], 'pending backdrop fallback');
  stages[pendingKey] = readyStage; s.drawStageBackdropImage(ctx, w, h, 0, s.tier); check(tracker.drawn === readyStage, 'late backdrop recovery');
  node.stageKey = display.stageKey;
  Stage7Runtime.activeSpecialEncounter = { stageKey: stage };
  check(s.getActiveStageKey() === stage && s.getStageDecorAct() === 1 && s.getActiveStageKey(5) === '5', 'priority');
  Stage7Runtime.activeSpecialEncounter.stageKey = 'bad'; check(s.getActiveStageKey() === display.stageKey, 'node fallback');
  Stage7Runtime.activeSpecialEncounter = null; node.stageKey = 'bad'; check(s.getActiveStageKey() === '2', 'act fallback');
  return scenes;
}

function checkTierPacksAndFarTargets(s, ctx, w, h, fc, scenes, stage, display, node, captureShots, shots, check) {
  for (const count of [3, 5, 6, 8, 9, 10]) {
    node.stageKey = count === 8 ? stage : scenes[count % 8];
    Game.combat.enemies = Array.from({ length: count }, (_, i) => ({
      id: `e${i}`, hp: 100, maxHp: 100, elapsed: 1, totalF: 10, lowerResistTicks: i === 2 ? 2 : 0,
      ...(count === 3 ? { isBoss: true, actBossId: i + 3 } : count === 8 ? { isCow: true } : display.units[i] ?? { spriteKey: 'mob_a3_stygian_mauler' }),
    }));
    if (count >= 6) {
      const session = PerpetualDuskV4.session;
      session.syncFromShellSlot({ primaryMastery: fc ? 'zealot_penitent' : 'storm_sorcery', level: 30 });
      const world = session.getLiveWorld();
      if (fc) world.equipmentLoadout = { mainHand: { itemId: 'stage-test-sword', slotKind: 'weapon', category: 'one_hand_sword' } };
      const far = Game.combat.enemies.at(-1);
      world.enemies = Game.combat.enemies.map(({ id }, i) => ({
        id, x: 3.2 + Math.floor(i / 3) * 0.55 + (i % 3) * 0.12, y: i % 3,
        isEliteOrBoss: id === far.id, life: 100000, maxLife: 100000, resistances: [0, 0, 0, 0, 0, 0],
        ailments: [], attackDamage: 0, attackIntervalFrames: 25, deathSettled: false,
      }));
      const target = world.enemies.pop();
      world.enemies.unshift(target);
      let committed = false;
      for (let tick = 0; tick < 100; tick++) {
        const { effects, stage: stg } = session.stepLiveFrame(true, 'shell', ready => ready('P') ? { slot: 'P', multiplier: 1 } : null);
        if (stg.events.some(e => e.kind === 'action_committed' && e.targetId === far.id)) {
          committed = s.buildSnapshot(0).some(u => u.id === far.id && u.isTarget);
        }
        if (effects.hits.some(hit => hit.source === 'action' && hit.targetId === far.id && hit.damage > 0)) {
          far._hitFlashFrames = 4; break;
        }
      }
      check(committed && far._hitFlashFrames && target.life < 100000, `far hit ${count}`);
    }
    const snapshot = s.buildSnapshot(0);
    const pack = snapshot.filter(u => u.team === 'enemy');
    check(pack.length === count && new Set(pack.map(u => `${u.x}:${u.lane}`)).size === count, 'position');
    if (count === 10) check(pack[0].isNamedMiElite && pack[1].spriteKey === display.units[1].spriteKey, 'display');
    for (const [i, u] of pack.entries()) {
      if (count >= 6) check(u.lane === [1, 0, 2][i % 3] && u.x <= 11.1, 'lane');
      const p = s.resolveLiveTargetCoord(u.x, u.lane);
      check(p.x === u.x && p.lane === u.lane, 'target projection');
    }
    if (fc) s.drawFc8Bit(ctx, w, h, snapshot); else s.drawHd2dDiorama(ctx, w, h, snapshot);
    if (captureShots && (count === 10 || count === 3 || count === 8)) shots.push(ctx.canvas.toDataURL());
  }
}

async function checkStage(display, mobile, inject, captureShots = false) {
  const s = window.StageBridge;
  const check = (value, message) => { if (!value) throw Error(message); };
  const canvas = document.createElement('canvas');
  const w = canvas.width = s.logicalW = mobile ? 390 : 960;
  const h = canvas.height = s.logicalH = mobile ? 148 : 272;
  s.dpr = 1;
  const ctx = canvas.getContext('2d');
  const enemy = { team: 'enemy', combatRole: 'ranged_archer', spriteKey: 'mob_a1_fallen_imp' };
  const stage = 'stage_end_secret_cow';
  const raws = s.nanoBananaRaw, cache = s.imgCache;
  const groups = ['fc8_vfx', 'hd2d_vfx', 'fc8_units', 'hd2d_units', 'fc8_stages', 'hd2d_stages'];
  await s.preloadNanoBananaAssets();
  for (let i = 0; i < 200 && groups.some(g => Object.keys(cache[g]).length !== Object.keys(raws[g]).length); i++) {
    await new Promise(r => setTimeout(r, 25));
  }
  for (const g of groups) check(Object.keys(cache[g]).length === Object.keys(raws[g]).length, `missing ${g}`);
  const heroes = ['storm_sorcery', 'zealot_penitent', 'holy_crusader', 'valkyrie_ranger',
    'necrotic_artifice', 'shadow_assassin', 'horadric_arcanist', 'primal_druid',
    'druid_werebear', 'druid_werewolf', 'druid_beastmaster_8c', 'assassin_martial_6b',
    'sorceress_icefire_1b', 'necromancer_plague_2b', 'arcanist_singularity_3b', 'ranger_thrower_7b', 'valkyrie_javazon', 'crusader_zeal_sword', 'zealot_berserker_2h', 'zealot_colossus_4c'];
  await checkHeroesAndDruidFlip(s, ctx, heroes, check);
  const node = Game.mapNodes[Game.currentNodeIndex || 0] = { act: 2, stageKey: display.stageKey };
  const draw = ctx.drawImage.bind(ctx);
  const tracker = { drawn: null, drawArgs: null, drawCount: 0 };
  ctx.drawImage = (img, ...args) => { tracker.drawCount++; tracker.drawn = img; tracker.drawArgs = args; draw(img, ...args); };
  if (inject) return checkFaultInjection(s, ctx, w, h, enemy, stage, node, tracker, check);
  const shots = [];
  for (const fc of [false, true]) {
    s.tier = fc ? 'fc_8bit' : 'hd2d_diorama';
    const bank = fc ? 'fc8_vfx' : 'hd2d_vfx';
    const targets = [{ ...enemy, id: 'target', x: 8, lane: 1, isTarget: true }];
    const seen = new Set();
    for (const mastery of heroes.slice(0, 8)) {
      const docs = ['primal_druid', 'zealot_penitent'].includes(mastery) ? 'ABC' : 'AB';
      for (const doctrine of docs) {
        for (const branchChoice of 'LR') {
          checkOneMasteryBranchSkills(s, ctx, w, h, fc, bank, mastery, doctrine, branchChoice, targets, tracker, seen, check);
        }
      }
    }
    for (const key of ['volcano_fissure', 'pack_howl', 'feral_claw_rend', 'astral_orbit', 'colossus_slam', 'blood_nova', 'shield_bash', 'dragon_kick', 'boomerang_axe']) check(seen.has(`vfx_${key}`), key);
    check(s.isHeroMeleeAction('holy_crusader', { doctrine: 'B' }, 'static_field'), 'shield contact');
    check(!s.isHeroMeleeAction('valkyrie_ranger', { doctrine: 'B' }, 'light_bolt'), 'no buff lunge');
    const scenes = checkTierUnitsAndScenes(s, ctx, w, h, fc, display, enemy, stage, node, draw, tracker, mobile, captureShots, shots, check);
    checkTierPacksAndFarTargets(s, ctx, w, h, fc, scenes, stage, display, node, captureShots, shots, check);
  }
  const world = PerpetualDuskV4.session.getLiveWorld();
  world.companions = []; world.persistentObjects = [];
  const summons = () => s.buildSnapshot(0).filter(u => u.isSummon).map(u => u.summonKey);
  check(!summons().length, 'no phantom units');
  world.companions = ['golem', 'skeleton_mage', 'wolf'].map((role, i) => ({ uid: role, role, state: i === 2 ? 'DOWNED_IN_PLACE' : 'ACTIVE', life: 12, maxLife: 20 }));
  world.persistentObjects = ['mine', 'sentry'].map((kind, i) => ({ uid: kind, kind, terminationReason: i ? 'expired' : null, endFrame: world.frame + 10 }));
  check(summons().join() === 'sum_bone_colossus,sum_bone_mage,sum_fire_mine', 'active units only');
  window.__p1Shots = shots;
  return shots.length;
}

const profile = mkdtempSync(join(tmpdir(), 'pd-stage-'));
const server = await startVitePreviewServer(process.cwd(), await getFreePort());
let browser;
try {
  browser = await launchChromiumCdp(profile);
  for (const [name, url] of [['web', server.url], ['single', new URL('../../dist-singlefile/index.html', import.meta.url).href]]) {
    for (const mode of ['desktop', 'mobile', 'fault']) {
      const mobile = mode === 'mobile';
      const tab = await browser.openTab(url, { width: mobile ? 390 : 1280, height: 844, mobile });
      await tab.waitFor('window.StageBridge && window.Game?.combat');
      const wantShots = Boolean(process.env.STAGE_SHOTS);
      const stageBundleSrc = `${checkHeroesAndDruidFlip};${checkFaultInjection};${checkOneMasteryBranchSkills};${checkTierUnitsAndScenes};${checkTierPacksAndFarTargets};(${checkStage})`;
      const shotCount = await tab.evalJs(`(() => { return ${stageBundleSrc}(${JSON.stringify(display)}, ${mobile}, ${mode === 'fault'}, ${wantShots}); })()`);
      assert.deepEqual(tab.pageErrors, []);
      if (wantShots) {
        for (let i = 0; i < shotCount; i++) {
          const data = await tab.evalJs(`window.__p1Shots[${i}]`);
          const ext = data.startsWith('data:image/jpeg') ? 'jpg' : 'png';
          writeFileSync(join(process.env.STAGE_SHOTS, `${name}-${mode}-${i}.${ext}`), Buffer.from(data.split(',')[1], 'base64'));
        }
        await tab.evalJs(`window.__p1Shots = null`);
      }
      await tab.close();
      console.log(`M02/F04 ${name} ${mode} OK`);
    }
  }
} finally {
  await browser?.close();
  server.close();
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 }); } catch { /* ignore delayed handle release */ }
}
