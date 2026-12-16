import assert from 'node:assert/strict';

async function verifyMasteryNamesAndWarriorRouteC(mod, doc, width) {
  const newSlotText = doc.getElementById('newSlotModal').textContent;
  for (const v4Name of ['元素法师', '死灵法师', '星界术士', '血誓战士', '圣辉骑士', '暮影刺客', '逐风游侠', '荒野德鲁伊']) {
    assert.ok(newSlotText.includes(v4Name), `Expected finalized V4 class name ${v4Name} in #newSlotModal`);
  }
  for (const legacyName of ['苍穹司祭', '圣骸炼金师', '荆棘苦修者']) {
    assert.equal(newSlotText.includes(legacyName), false, `Legacy V2 name ${legacyName} leaked in #newSlotModal`);
  }

  await doc.getElementById('btnOpenCampfireHall').click();
  await doc.getElementById('btnCampfireFooterOpenV41Panel').click();
  doc.getElementById('inpV41HeroName').value = width <= 390 ? '战狂试玩' : '血誓试玩先驱';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '4A';
  await doc.getElementById('btnV41CreateFreshHero').click();

  mod.UiShell.switchMainTab('character');
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
  const docBarText = doc.getElementById('priDoctrineSwitchBar').textContent;
  assert.ok(docBarText.includes('4A 双刃狂舞'), 'Missing 4A 双刃狂舞 route button');
  assert.ok(docBarText.includes('4B 沸血狂战'), 'Missing 4B 沸血狂战 route button');
  assert.ok(docBarText.includes('4C 破军巨武'), 'Missing Warrior C route (4C 破军巨武) button');
  const btnRouteC = doc.querySelector('[data-switch-doctrine="C"]');
  assert.ok(btnRouteC, 'Expected [data-switch-doctrine="C"] button on Warrior character page');
  await btnRouteC.click();
  await new Promise((r) => setTimeout(r, 15));
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().build.primaryMasteryId, '4C');
  const priGridText = doc.getElementById('primarySkillTreeGrid').textContent;
  for (const sk4C of ['战跃接敌', '破军斩', '蓄势重击', '巨武精通']) {
    assert.ok(priGridText.includes(sk4C), `Missing 4C skill ${sk4C} in #primarySkillTreeGrid`);
  }
  const secGridText = doc.getElementById('secondarySkillTreeGrid').textContent;
  assert.ok(secGridText.includes('共鸣·') && secGridText.includes('传承·'), 'Expected V4 secondary resonance & inheritance nodes');
}

export async function verifyPlaytestFixesMasteriesAssassinOrbsDpsAndWarriorRouteC(
  mod,
  doc,
  width,
  assertZeroDomAndCanvasLeaks,
) {
  await verifyMasteryNamesAndWarriorRouteC(mod, doc, width);

  await doc.getElementById('btnOpenCampfireHall').click();
  await doc.getElementById('btnCampfireFooterOpenV41Panel').click();
  doc.getElementById('inpV41HeroName').value = width <= 390 ? '武学刺客' : '暮影凤凰刺客';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '6B';
  await doc.getElementById('btnV41CreateFreshHero').click();
  const s6B = globalThis.PerpetualDuskV41.session;
  await s6B.commitIntent({ kind: 'claim_starter_provision', expectedRev: s6B.getSession().rev });
  for (const [uid, slot] of [
    [s6B.getSession().inventory[0]?.itemUid, 'mainHand'],
    [s6B.getSession().inventory[1]?.itemUid, 'bodyArmor'],
    [s6B.getSession().inventory[2]?.itemUid, 'boots'],
  ]) {
    if (uid) {
      await s6B.commitIntent({ kind: 'equip_hero_item', expectedRev: s6B.getSession().rev, itemUid: uid, targetSlot: slot, confirmDisableRisk: true });
    }
  }

  mod.UiShell.switchMainTab('battle');
  mod.UiShell.renderBattleDynamic();
  const hotbarText = doc.getElementById('tacticalActiveSkillStrip').textContent;
  for (const sk6B of ['[5] 凝神步法', '[6] 聚势爪击', '[7] 凤凰踢击释放', '[8] 回环护体']) {
    assert.ok(hotbarText.includes(sk6B), `Expected Assassin 6B hotbar skill ${sk6B}, got: ${hotbarText}`);
  }

  globalThis.ChronicleRuntime.martialCharges = 0;
  const observedOrbs = new Set([0]);
  let sawGatherQiCast = false;
  let sawPhoenixKickCast = false;
  for (let t = 0; t < 200; t++) {
    mod.CoreSim.stepSingleTick();
    observedOrbs.add(Number(globalThis.ChronicleRuntime.martialCharges || 0));
    if (globalThis.Game.combat.hero.skillKind === 'static_field') sawGatherQiCast = true;
    if (globalThis.Game.combat.hero.skillKind === 'chain_light') sawPhoenixKickCast = true;
  }
  assert.equal(sawGatherQiCast, true, 'Assassin 6B must actively cast [6] 聚势爪击 (static_field) to build charges');
  assert.equal(sawPhoenixKickCast, true, 'Assassin 6B must cast [7] 凤凰踢击释放 (chain_light) once charges reach threshold');
  assert.ok(observedOrbs.size >= 3 && Math.max(...observedOrbs) >= 3, `Expected dynamic Phoenix combo orb progression, observed: ${[...observedOrbs].join(',')}`);

  mod.UiShell.renderBattleDynamic();
  const hdrDpsText = doc.getElementById('battleHeaderDpsBadge').textContent;
  const canvasDpsText = doc.getElementById('dpsReadout').textContent;
  const heroCardText = doc.getElementById('heroBattleCard').textContent;
  const mercCardText = doc.getElementById('mercBattleCard').textContent;
  assert.match(hdrDpsText, /实时秒伤\s*[1-9][0-9,]*\s*DPS/, `Expected live non-zero header DPS, got: ${hdrDpsText}`);
  assert.match(canvasDpsText, /当前秒伤 DPS:\s*[1-9][0-9,]*/, `Expected live non-zero canvas DPS, got: ${canvasDpsText}`);
  assert.equal(heroCardText.includes('INACTIVE'), false, 'Hero battle card must not leak raw 自燃状态: INACTIVE');
  assert.ok(heroCardText.includes('主角实时秒伤') && heroCardText.includes('技能动作帧进度'), 'Hero card missing labeled frame bar & hero DPS');
  assert.ok(mercCardText.includes('随从攻击动作进度') && mercCardText.includes('满绿条自动出手') && mercCardText.includes('随从实时秒伤'), 'Mercenary card missing green action bar label & merc DPS');
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:playtest-4-fixes`);
}
