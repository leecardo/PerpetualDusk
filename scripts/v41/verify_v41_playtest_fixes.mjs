import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

async function verifyMasteryNamesSingleRouteSkillsAndNoLegacyMasteriesJson(mod, doc, width) {
  const legacyMasteriesPath = path.resolve('src/core-sim/data/masteries.json');
  assert.equal(fs.existsSync(legacyMasteriesPath), false, 'Legacy src/core-sim/data/masteries.json must be physically deleted');

  const archivePanel = doc.getElementById('v41CampfireAndArchivePanel');
  assert.equal(Boolean(archivePanel.querySelector('#btnV41CreateFreshHero')), false, 'Archive Management must NOT contain character creation button');
  assert.equal(Boolean(archivePanel.querySelector('#inpV41HeroName')), false, 'Archive Management must NOT contain character creation input');
  assert.ok(archivePanel.querySelector('#btnV41DeleteCurrentDomainSave'), 'Archive Management missing #btnV41DeleteCurrentDomainSave');
  assert.ok(archivePanel.querySelector('#btnV41WipeAllLocalSaves'), 'Archive Management missing #btnV41WipeAllLocalSaves');

  const newSlotText = doc.getElementById('newSlotModal').textContent;
  for (const v4Name of ['元素法师', '死灵法师', '星界术士', '血誓战士', '圣辉骑士', '暮影刺客', '逐风游侠', '荒野德鲁伊']) {
    assert.ok(newSlotText.includes(v4Name), `Expected finalized V4 class name ${v4Name} in #newSlotModal`);
  }
  for (const legacyName of ['苍穹司祭', '圣骸炼金师', '荆棘苦修者']) {
    assert.equal(newSlotText.includes(legacyName), false, `Legacy V2 name ${legacyName} leaked in #newSlotModal`);
  }

  doc.getElementById('inpV41HeroName').value = width <= 390 ? '战狂试玩' : '血誓试玩先驱';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '4A';
  await doc.getElementById('btnV41CreateFreshHero').click();

  mod.UiShell.switchMainTab('character');
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
  const docBarText = doc.getElementById('priDoctrineSwitchBar').textContent;
  assert.ok(docBarText.includes('4A 双刃狂舞') && docBarText.includes('4B 沸血狂战') && docBarText.includes('4C 破军巨武'));

  // Verify Route A shows ONLY 4A's 4 skills (zero 4B/4C skills, zero 🔒 路线 cards)
  const priGridA = doc.getElementById('primarySkillTreeGrid');
  assert.equal(priGridA.children.length, 4, `Expected exact 4 skill cards on 4A route, got ${priGridA.children.length}`);
  assert.equal(priGridA.textContent.includes('破军斩'), false, '4A route must hide 4C skills');
  assert.equal(priGridA.textContent.includes('🔒 路线'), false, 'Primary skill grid must not render inactive route cards');

  // Switch to Route C -> must show ONLY 4C's 4 skills
  await doc.querySelector('[data-switch-doctrine="C"]').click();
  await new Promise((r) => setTimeout(r, 15));
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().build.primaryMasteryId, '4C');
  const priGridC = doc.getElementById('primarySkillTreeGrid');
  assert.equal(priGridC.children.length, 4, `Expected exact 4 skill cards on 4C route, got ${priGridC.children.length}`);
  for (const sk4C of ['战跃接敌', '破军斩', '蓄势重击', '巨武精通']) {
    assert.ok(priGridC.textContent.includes(sk4C), `Missing 4C skill ${sk4C} in #primarySkillTreeGrid`);
  }
  assert.equal(priGridC.textContent.includes('旋风斩'), false, '4C route must hide 4A skills');
  const secGridText = doc.getElementById('secondarySkillTreeGrid').textContent;
  assert.ok(secGridText.includes('共鸣·') && secGridText.includes('传承·'), 'Expected V4 secondary resonance & inheritance nodes');
}

async function verifyAssassin6BOrbsAndBattleDpsLabels(mod, doc, width) {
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
  assert.ok(observedOrbs.size >= 3 && Math.max(...observedOrbs) >= 3, `Expected dynamic Phoenix combo orb progression`);

  mod.UiShell.renderBattleDynamic();
  assert.match(doc.getElementById('battleHeaderDpsBadge').textContent, /实时秒伤\s*[1-9][0-9,]*\s*DPS/);
  assert.match(doc.getElementById('dpsReadout').textContent, /当前秒伤 DPS:\s*[1-9][0-9,]*/);
  const heroCardText = doc.getElementById('heroBattleCard').textContent;
  const mercCardText = doc.getElementById('mercBattleCard').textContent;
  assert.equal(heroCardText.includes('INACTIVE'), false, 'Hero battle card must not leak raw 自燃状态: INACTIVE');
  assert.ok(heroCardText.includes('主角实时秒伤') && heroCardText.includes('技能动作帧进度'));
  assert.ok(mercCardText.includes('随从攻击动作进度') && mercCardText.includes('满绿条自动出手') && mercCardText.includes('随从实时秒伤'));
}

async function verifyCalibratedLootDropsAndNoStashDuplication(doc, width) {
  const s = globalThis.PerpetualDuskV41.session;
  const sumRunes = (st) => Object.values(st.wallet.runes || {}).reduce((a, b) => a + Number(b || 0), 0);
  const runesBefore = sumRunes(s.getSession());
  const bagBefore = new Set(s.getSession().inventory.map((it) => it.itemUid));
  let nextClaim = (s.getSession().claimWatermark || 0) + 1000;

  for (let w = 0; w < 200; w++) {
    const rollEquip = (w * 37 + 11) % 100 < 22;
    const rollMat = (w * 53 + 19) % 100 >= 92;
    await s.commitIntent({
      kind: 'settle_wave_loot_v41',
      expectedRev: s.getSession().rev,
      claimId: nextClaim++,
      areaLevel: 8,
      goldGain: 10,
      rollEquipmentDrop: rollEquip,
      rollMaterialDrop: rollMat,
      isBossEncounter: false,
    });
  }

  const newDrops = s.getSession().inventory.filter((it) => !bagBefore.has(it.itemUid));
  assert.ok(newDrops.length >= 20, `Expected simulated trash drops to populate bag, got ${newDrops.length}`);
  for (const it of newDrops) {
    const label = String(it.displayName || it.catalogRefId || it.baseId || '');
    assert.notEqual(it.rarity, 'monster_infrequent', `Trash wave must NEVER drop Boss MI (${label})`);
    assert.equal(label.includes('新月小盾') || label.includes('uniq_pelta_lunata'), false, 'Legacy Pelta Lunata must never drop');
  }
  const runeGain = sumRunes(s.getSession()) - runesBefore;
  assert.ok(runeGain <= 12, `Trash-wave rune drop rate too high: gained ${runeGain} runes in 200 trash waves`);

  const seedA = JSON.stringify(s.getSession().runtime.rng.lootAndForge);
  const testUid = newDrops[0].itemUid;
  await s.commitIntent({ kind: 'deposit_stash_v41', expectedRev: s.getSession().rev, itemUids: [testUid] });
  assert.equal(s.getSession().stash.filter((x) => x.itemUid === testUid).length, 1);

  doc.getElementById('inpV41HeroName').value = width <= 390 ? '校验游侠' : '防复制校验游侠';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '7A';
  await doc.getElementById('btnV41CreateFreshHero').click();

  const sB = globalThis.PerpetualDuskV41.session;
  const seedB = JSON.stringify(sB.getSession().runtime.rng.lootAndForge);
  assert.notEqual(seedA, seedB, 'Newly created heroes must receive distinct high-entropy RNG seeds');
  assert.equal(sB.getSession().stash.filter((x) => x.itemUid === testUid).length, 1);
  await sB.commitIntent({ kind: 'withdraw_stash_v41', expectedRev: sB.getSession().rev, itemUid: testUid });
  assert.equal(sB.getSession().stash.filter((x) => x.itemUid === testUid).length, 0);
  assert.equal(sB.getSession().inventory.filter((x) => x.itemUid === testUid).length, 1);
}

async function verifyCampfireDeleteHeroAndWipeAllSaves(doc, width) {
  await doc.getElementById('btnOpenCampfireHall').click();
  await doc.getElementById('btnCampfireOpenRoster').click();
  const slotsBeforeDel = globalThis.ChronicleRuntime.slots.length;
  assert.ok(slotsBeforeDel >= 2, 'Expected at least 2 slots before testing delete character');
  const delBtn = doc.getElementById('campfireRosterCards').querySelector('[data-camp-delete-slot]');
  assert.ok(delBtn, 'Expected [data-camp-delete-slot] delete button in Campfire Roster');
  const delSlotId = delBtn.getAttribute('data-camp-delete-slot');
  await delBtn.click(); // 1st click arms 2-step confirmation
  const confirmDelBtn = doc.getElementById('campfireRosterCards').querySelector(`[data-camp-delete-slot="${delSlotId}"]`);
  assert.ok(confirmDelBtn, 'Expected armed confirmation button in Campfire Roster');
  await confirmDelBtn.click(); // 2nd click deletes character
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(globalThis.ChronicleRuntime.slots.length, slotsBeforeDel - 1, 'Character deletion must remove slot');

  await doc.getElementById('btnCampfireFooterOpenV41Panel').click();
  const wipeBtn = doc.getElementById('btnV41WipeAllLocalSaves');
  await wipeBtn.click(); // 1st click arms
  await wipeBtn.click(); // 2nd click wipes all saves
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(globalThis.ChronicleRuntime.slots.length, 0, 'Wipe All Saves must empty ChronicleRuntime.slots');
  assert.equal(doc.getElementById('campfireHallModal').classList.contains('hidden'), false, 'Campfire must open after wiping saves');

  await doc.querySelector('[data-camp-pri="zealot_penitent"]').click();
  const campRouteC = doc.querySelector('[data-camp-route="C"]');
  assert.ok(campRouteC, 'Campfire Step 1 must offer [data-camp-route="C"] for Warrior');
  await campRouteC.click();
  await doc.getElementById('btnCampfireConfirmStep1Primary').click();
  await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
  doc.getElementById('inpCampfireHeroName').value = width <= 390 ? '净档破军' : '净档破军血誓者';
  await doc.getElementById('btnCampfireConfirmStep3Name').click();
  await doc.getElementById('btnStartPureZeroLegacyLv1').click();
  await new Promise((r) => setTimeout(r, 20));
  const cleanWarrior = globalThis.PerpetualDuskV41.session.getSession();
  assert.equal(cleanWarrior.build.primaryMasteryId, '4C', 'Campfire Step 1 Route C selection must initialize 4C mastery');
  const cleanStashLen = (cleanWarrior.stash ?? []).length;
  assert.equal(cleanStashLen, 0, `Freshly created first Warrior after wipe must start with 0 stash items, got ${cleanStashLen}`);
}

export async function verifyPlaytestFixesMasteriesAssassinOrbsDpsAndWarriorRouteC(
  mod,
  doc,
  width,
  assertZeroDomAndCanvasLeaks,
) {
  await verifyMasteryNamesSingleRouteSkillsAndNoLegacyMasteriesJson(mod, doc, width);
  await verifyAssassin6BOrbsAndBattleDpsLabels(mod, doc, width);
  await verifyCalibratedLootDropsAndNoStashDuplication(doc, width);
  await verifyCampfireDeleteHeroAndWipeAllSaves(doc, width);
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:playtest-r2-all-6-fixes`);
}
