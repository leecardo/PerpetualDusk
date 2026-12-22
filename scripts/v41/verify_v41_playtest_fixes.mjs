import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RETIRED_JSON_FILES = [
  'src/core-sim/data/masteries.json',
  'src/core-sim/data/uniques.json',
  'src/core-sim/data/sets.json',
  'src/core-sim/data/runes.json',
  'src/core-sim/data/runewords.json',
  'src/core-sim/data/jewels.json',
];

async function verifyMasteryNamesRouteCodeRemovalAndWikiJump(mod, doc, width) {
  for (const rel of RETIRED_JSON_FILES) {
    assert.equal(fs.existsSync(path.resolve(rel)), false, `Retired legacy JSON ${rel} must be physically deleted`);
  }

  const archivePanel = doc.getElementById('v41CampfireAndArchivePanel');
  assert.equal(Boolean(archivePanel.querySelector('#btnV41CreateFreshHero')), false);
  assert.equal(Boolean(archivePanel.querySelector('#inpV41HeroName')), false);
  assert.ok(archivePanel.querySelector('#btnV41DeleteCurrentDomainSave'));
  assert.ok(archivePanel.querySelector('#btnV41WipeAllLocalSaves'));

  mod.UiShell.switchMainTab('character');
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
  const attrsText = doc.getElementById('charAttributesList').textContent;
  assert.ok(attrsText.includes('底值10') && attrsText.includes('每点 +5 基础生命'));
  assert.equal(attrsText.includes('★基石已激活'), false);
  assert.equal(attrsText.includes('+4%物免/+8%全抗/+5%CB'), false);
  const newSlotText = doc.getElementById('newSlotModal').textContent;
  for (const v4Name of ['元素法师', '死灵法师', '星界术士', '血誓战士', '圣辉骑士', '暮影刺客', '逐风游侠', '荒野德鲁伊']) {
    assert.ok(newSlotText.includes(v4Name), `Expected V4 class name ${v4Name} in #newSlotModal`);
  }
  assert.equal(/\b[1-8][ABC]\b/.test(newSlotText), false, `Route codes 1A..8C must not be shown in #newSlotModal: ${newSlotText}`);
  const codexMasText = doc.getElementById('selV41CodexMastery')?.textContent || '';
  assert.equal(/\b[1-8][ABC]\b/.test(codexMasText), false, 'Route codes 1A..8C must not be shown in #selV41CodexMastery');

  doc.getElementById('inpV41HeroName').value = width <= 390 ? '战狂试玩' : '血誓试玩先驱';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '4A';
  await doc.getElementById('btnV41CreateFreshHero').click();

  mod.UiShell.switchMainTab('character');
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
  const docBarText = doc.getElementById('priDoctrineSwitchBar').textContent;
  assert.ok(docBarText.includes('双刃狂舞') && docBarText.includes('沸血狂战') && docBarText.includes('破军巨武'));
  assert.equal(/\b[1-8][ABC]\b/.test(docBarText), false, 'Primary doctrine bar must hide 4A/4B/4C route codes');
  assert.equal(/路线\s*[ABC]/.test(docBarText), false, 'Primary doctrine bar must hide 路线 A/B/C prefix');

  const priGridA = doc.getElementById('primarySkillTreeGrid');
  assert.equal(priGridA.children.length, 4);
  assert.equal(priGridA.textContent.includes('破军斩'), false);

  await doc.querySelector('[data-switch-doctrine="C"]').click();
  await new Promise((r) => setTimeout(r, 15));
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().build.primaryMasteryId, '4C');
  const priGridC = doc.getElementById('primarySkillTreeGrid');
  assert.equal(priGridC.children.length, 4);
  for (const sk4C of ['战跃接敌', '破军斩', '蓄势重击', '巨武精通']) {
    assert.ok(priGridC.textContent.includes(sk4C));
  }

  const secAreaText =
    (doc.getElementById('secInvestedCountBadge')?.textContent || '') +
    (doc.getElementById('secManifestStatusCard')?.textContent || '') +
    (doc.getElementById('secondarySkillTreeGrid')?.textContent || '');
  for (const label of ['共鸣', '转化', '传承', '基石', '当前传承：']) assert.ok(secAreaText.includes(label), label);
  for (const devTerm of ['焦点：', '联动转译', '显式转译', '24.5BP', '桶3', 'Strike×', 'Barrage×']) {
    assert.equal(secAreaText.includes(devTerm), false, `Secondary Mastery UI must not leak dev jargon: ${devTerm}`);
  }

  const wikiJumpBtn = doc.querySelector('[data-goto-codex-tab="masteries"]');
  assert.ok(wikiJumpBtn, 'Expected 1-click Wiki jump button [data-goto-codex-tab="masteries"] on Secondary Mastery card');
  await wikiJumpBtn.click();
  const codexHtml = doc.getElementById('codexContentContainer')?.textContent || '';
  assert.equal(codexHtml.split('副专精百科').length - 1, 18);
  assert.ok(codexHtml.includes('职业搭配与基石触发条件'));
  assert.ok(codexHtml.includes('基石逐点收益') && codexHtml.includes('本职精研（8职业）'));
  assert.ok(!codexHtml.includes('尚未接入战斗') && codexHtml.includes('逐点系数'));
  const disclosure = doc.querySelector('details[data-detail-key="keystone:numbers"]');
  disclosure.open = true;
  mod.UiShell.SanctuaryBuildAndCodex.renderCodexView(true);
  assert.equal(doc.querySelector('details[data-detail-key="keystone:numbers"]').open, true);
  assert.equal(codexHtml.split('主修【').length - 1, 8);
  const pairSection = codexHtml.split('职业搭配与基石触发条件')[1];
  assert.equal(pairSection.split(' · ').length - 1, 56);
  assert.doesNotMatch(codexHtml, /undefined|NaN/);
  assert.equal(/\b[1-8][ABC]\b/.test(codexHtml), false, 'Codex Dual-Mastery Wiki must not show raw 1A..8C route codes');
  await verifyPrimaryNumbersWikiJump(mod, doc);
}

async function verifyPrimaryNumbersWikiJump(mod, doc) {
  const ui = mod.UiShell.SanctuaryBuildAndCodex;
  const content = doc.getElementById('codexContentContainer');
  await doc.getElementById('btnPrimarySkillWiki').click();
  assert.equal(ui.codexTab, 'build_master_guide');
  ui.codexTab = 'build_master_guide';
  ui.renderCodexView(true);
  assert.equal(Array.from(content.querySelectorAll('details')).filter(el => el.getAttribute('data-detail-key')?.startsWith('mastery:')).length, 18);
  assert.ok(content.textContent.includes('逐级伤害倍率') && content.textContent.includes('5.5%'));
  assert.doesNotMatch(content.textContent, /undefined|NaN/);
  for (const query of ['破军斩', '单手剑']) {
    ui.codexQuery = query;
    ui.renderCodexView(true);
    assert.ok(content.textContent.includes(query) && !content.textContent.includes('未找到'), query);
  }
  for (const [query, expected] of [['回蓝', '每秒法力回复'], ['吸血', '生命偷取'], ['无法出征', '装备栏'], ['符语', '清孔'], ['硬核', '共享仓库']]) {
    ui.codexQuery = query;
    ui.renderCodexView(true);
    assert.ok(content.textContent.includes(expected), query);
  }
  ui.codexQuery = '';
  ui.codexTab = 'masteries';
  ui.renderCodexView(true);
}

async function verifyAssassin6BOrbsBattleDpsAndInvariantAudit(mod, doc, width) {
  doc.getElementById('inpV41HeroName').value = width <= 390 ? '武学刺客' : '暮影凤凰刺客';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '6B';
  await doc.getElementById('btnV41CreateFreshHero').click();
  const s6B = globalThis.PerpetualDuskV41.session;
  await s6B.commitIntent({ kind: 'claim_starter_provision', expectedRev: s6B.getSession().rev });

  mod.UiShell.renderHud();
  mod.UiShell.switchMainTab('battle');
  mod.UiShell.renderBattleDynamic();
  const bagLenAfterStarter = s6B.getSession().inventory.length;
  assert.ok(bagLenAfterStarter >= 3, 'Starter provision should grant items into inventory');
  assert.equal(doc.getElementById('bagCountLabel').textContent, String(bagLenAfterStarter));
  assert.equal(doc.getElementById('bagMaxCapLabel').textContent, '48');
  assert.equal(doc.getElementById('expeditionBagCount').textContent, String(bagLenAfterStarter));

  for (const [uid, slot] of [
    [s6B.getSession().inventory[0]?.itemUid, 'mainHand'],
    [s6B.getSession().inventory[1]?.itemUid, 'bodyArmor'],
    [s6B.getSession().inventory[2]?.itemUid, 'boots'],
  ]) {
    if (uid) {
      await s6B.commitIntent({ kind: 'equip_hero_item', expectedRev: s6B.getSession().rev, itemUid: uid, targetSlot: slot, confirmDisableRisk: true });
    }
  }

  mod.UiShell.renderBattleDynamic();
  const hotbarText = doc.getElementById('tacticalActiveSkillStrip').textContent;
  for (const sk6B of ['[5] 凝神步法', '[6] 聚势爪击', '[7] 凤凰踢击释放', '[8] 回环护体']) {
    assert.ok(hotbarText.includes(sk6B));
  }

  // The kick requires two primary hard points; a fresh level-one hero has none.
  const assassin = globalThis.ChronicleRuntime.getActiveSlot();
  assassin.level = 10;
  mod.CoreSim.BuildSynergyCore.allocateSkill('pri', 1, 2);
  mod.CoreSim.BuildSynergyCore.allocateSkill('pri', 4, 1);
  await mod.CoreSim.syncV41HeroProgressionFromHostSlotV4(assassin);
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
  assert.equal(sawGatherQiCast, true);
  assert.equal(sawPhoenixKickCast, true);
  assert.ok(observedOrbs.size >= 3 && Math.max(...observedOrbs) >= 3);

  mod.UiShell.renderBattleDynamic();
  assert.match(doc.getElementById('battleHeaderDpsBadge').textContent, /实时秒伤\s*[1-9][0-9,]*\s*DPS/);
  assert.match(doc.getElementById('dpsReadout').textContent, /当前秒伤 DPS:\s*[1-9][0-9,]*/);
  const heroCardText = doc.getElementById('heroBattleCard').textContent;
  assert.equal(/\b[1-8][ABC]/.test(heroCardText), false, 'Battle hero card must not leak 1A..8C route prefixes');

  const auditRes = mod.CoreSim.InvariantAuditorCore.runInvariantAudit(true);
  assert.equal(auditRes.ok, true, `InvariantAuditorCore failed: ${JSON.stringify(auditRes.checks)}`);
}

async function verifyValuableBaseAutoStashAndEarlyDropGates(mod, doc) {
  const s = globalThis.PerpetualDuskV41.session;
  assert.equal(mod.CoreSim.BAG_CAPACITY_V41, 48);

  const quickFltBtn = doc.getElementById('btnQuickToggleLootFilter');
  await quickFltBtn.click();
  await quickFltBtn.click();
  assert.equal(globalThis.Game.filter.ignoreWhite, true, 'Quick toggle must keep white trash auto-salvage enabled');

  let nextClaim = (s.getSession().claimWatermark || 0) + 1000;
  const stashBefore = (s.getSession().stash ?? []).length;

  for (let w = 0; w < 160; w++) {
    await s.commitIntent({
      kind: 'settle_wave_loot_v41',
      expectedRev: s.getSession().rev,
      claimId: nextClaim++,
      areaLevel: 6,
      goldGain: 8,
      rollEquipmentDrop: true,
      rollMaterialDrop: false,
      isBossEncounter: w % 25 === 24,
      lootFilter: {
        salvageWhite: true,
        salvageOneSocketWhite: true,
        autoStashValuableBases: true,
        salvageMagic: false,
        salvageRare: false,
      },
    });
  }

  const curAfter = s.getSession();
  assert.ok(curAfter.inventory.length <= 48, `Backpack exceeded 48 cap: ${curAfter.inventory.length}`);
  for (const it of [...curAfter.inventory, ...(curAfter.stash ?? [])]) {
    assert.equal(
      it.rarity === 'unique' || it.rarity === 'set' || it.rarity === 'monster_infrequent',
      false,
      `Initial map alvl=6 must NEVER drop Unique/Set/MI, got ${it.rarity} (${it.catalogRefId})`,
    );
  }
  for (const bagIt of curAfter.inventory) {
    assert.notEqual(bagIt.rarity, 'normal', `0~1 socket white trash must auto-salvage and >=2-soc RW bases must auto-stash, found normal ${bagIt.baseId} (${bagIt.sockets.length}soc) in bag`);
  }
  const autoStashedBases = (curAfter.stash ?? []).slice(0, (curAfter.stash ?? []).length - stashBefore).filter((x) => x.rarity === 'normal');
  assert.ok(autoStashedBases.length >= 1, 'Expected >=2-socket valuable Runeword white bases to auto-deposit into Shared Stash');
  for (const bIt of autoStashedBases) {
    assert.equal(mod.CoreSim.isValuableRunewordBaseV41(bIt), true);
  }

  const forbiddenEarlyIds = new Set(['v41_mi_crimson_cleaver', 'v41_uniq_bone_sovereign', 'v41_uniq_c3_pulsar_wand']);
  let rng = mod.CoreSim.createRngStreamsV4(0x51a71010);
  let lp = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let gr = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  for (let i = 1; i <= 250; i++) {
    const r = mod.CoreSim.rollExpeditionLootV41({
      rngStreams: rng, difficulty: 'normal', areaLevel: 10, nextItemSequence: i, lootProgress: lp, grail: gr, isBossEncounter: true,
    });
    rng = r.nextRng; lp = r.nextLootProgress; gr = r.nextGrail;
    if (r.item.catalogRefId) {
      assert.equal(forbiddenEarlyIds.has(r.item.catalogRefId), false, `Act 2/3 item ${r.item.catalogRefId} illegally dropped at alvl=10`);
    }
  }

}

async function verifyHard48BagCapacityAndZeroStashDuplication(mod, doc, width) {
  const s = globalThis.PerpetualDuskV41.session;
  let fillGuard = 0;
  while (s.getSession().inventory.length < 48) {
    assert.ok(++fillGuard <= 50, 'Fill loop guard exceeded');
    const rBuy = await s.commitIntent({
      kind: 'buy_vendor_base_v41',
      expectedRev: s.getSession().rev,
      baseId: 'v41_base_01_broadsword_norm',
      guaranteedOpenSockets: 2,
    });
    assert.equal(rBuy.ok, true, `Expected vendor buy ok, got ${rBuy.errorCode}`);
  }
  assert.equal(s.getSession().inventory.length, 48);
  const fullBuy = await s.commitIntent({
    kind: 'buy_vendor_base_v41',
    expectedRev: s.getSession().rev,
    baseId: 'v41_base_01_broadsword_norm',
    guaranteedOpenSockets: 2,
  });
  assert.equal(fullBuy.ok, false);
  assert.equal(fullBuy.errorCode, 'BAG_CAPACITY_FULL');

  mod.UiShell.renderHud();
  assert.equal(doc.getElementById('bagCountLabel').textContent, '48');
  assert.equal(doc.getElementById('bagMaxCapLabel').textContent, '48');

  const testUid = s.getSession().inventory[0].itemUid;
  await s.commitIntent({ kind: 'deposit_stash_v41', expectedRev: s.getSession().rev, itemUids: [testUid] });
  doc.getElementById('inpV41HeroName').value = width <= 390 ? '校验游侠' : '防复制校验游侠';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '7A';
  await doc.getElementById('btnV41CreateFreshHero').click();
  const sB = globalThis.PerpetualDuskV41.session;
  assert.equal(sB.getSession().stash.filter((x) => x.itemUid === testUid).length, 1);
}

async function verifyDruidWolfBearBranchesInheritanceAndExpertise(mod, doc, width) {
  await doc.getElementById('btnOpenCampfireHall').click();
  doc.getElementById('inpV41HeroName').value = width <= 390 ? '荒野变形师' : '德鲁伊狼熊试玩';
  doc.getElementById('selV41Domain').value = 'normal';
  doc.getElementById('selV41MasteryId').value = '8B';
  await doc.getElementById('btnV41CreateFreshHero').click();

  mod.UiShell.switchMainTab('character');
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();

  const brTeaser = doc.getElementById('priBranchSwitchBar').textContent;
  assert.ok(brTeaser.includes('解锁进度 0 / 10 点') && brTeaser.includes('猎血狼人形态') && brTeaser.includes('撼地巨熊形态'));
  assert.equal(doc.querySelector('[data-switch-branch="L"]'), null);

  const sl = globalThis.ChronicleRuntime.getActiveSlot();
  sl.level = 28;
  mod.CoreSim.BuildSynergyCore.allocateSkill('pri',5,5);
  assert.equal(sl.charBuild.priSkills[5],0,'Locked ultimate cannot consume points');
  mod.CoreSim.BuildSynergyCore.allocateSkill('pri',1,6);
  await mod.CoreSim.syncV41HeroProgressionFromHostSlotV4(sl);
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();

  const ultBtn5 = Array.from(doc.getElementById('primarySkillTreeGrid').querySelectorAll('[data-alloc-amt="5"]')).find((el) => el.getAttribute('data-skill-idx') === '5');
  assert.ok(ultBtn5, 'Expected Route-B ultimate +5 button');
  for (let k = 0; k < 4; k++) await ultBtn5.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sl.charBuild.priSkills[5], 15, 'Ultimate slot U must cap at 15 matching V4_POINT_BUDGET.slotCaps.U');
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().build.primaryPoints.U, 15);

  const btnWolf = doc.querySelector('[data-switch-branch="L"]');
  const btnBear = doc.querySelector('[data-switch-branch="R"]');
  assert.ok(btnWolf && btnBear, 'Expected L & R branch cards after 10+ primary points');

  await btnWolf.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().build.branchChoice, 'L');
  assert.ok(doc.getElementById('primarySkillTreeGrid').textContent.includes('狂狼四连袭'));
  const wolfPd = (globalThis.StageBridge || mod.CoreSim.StageBridge).computeHero8BitPaperDollProfile();
  assert.equal(wolfPd.spriteKey, 'druid_werewolf');
  assert.equal(wolfPd.formLabel, '猎血狼人形态');
  assert.equal((globalThis.StageBridge || mod.CoreSim.StageBridge).resolveUnitAssetKey({ kind: 'sorc', mastery: 'primal_druid', doctrine: 'B', branchChoice: 'L', skillKind: 'light_bolt' }), 'druid_werewolf');
  assert.equal((globalThis.StageBridge || mod.CoreSim.StageBridge).resolveUnitAssetKey({ kind: 'sorc', mastery: 'primal_druid', doctrine: 'B', branchChoice: 'L', skillKind: 'chain_light' }), 'druid_werewolf');

  await doc.querySelector('[data-switch-branch="R"]').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(globalThis.PerpetualDuskV41.session.getSession().build.branchChoice, 'R');
  assert.ok(doc.getElementById('primarySkillTreeGrid').textContent.includes('裂地熊震'));
  const bearPd = (globalThis.StageBridge || mod.CoreSim.StageBridge).computeHero8BitPaperDollProfile();
  assert.equal(bearPd.spriteKey, 'druid_werebear');
  assert.equal(bearPd.formLabel, '撼地巨熊形态');
  assert.equal((globalThis.StageBridge || mod.CoreSim.StageBridge).resolveUnitAssetKey({ kind: 'sorc', mastery: 'primal_druid', doctrine: 'B', branchChoice: 'R', skillKind: 'chain_light' }), 'druid_werebear');
  assert.equal((globalThis.StageBridge || mod.CoreSim.StageBridge).resolveUnitAssetKey({ kind: 'sorc', mastery: 'primal_druid', doctrine: 'B', branchChoice: 'R', skillKind: 'static_field' }), 'druid_werebear');

  mod.UiShell.switchMainTab('battle');
  mod.UiShell.renderBattleDynamic();
  assert.ok(doc.getElementById('tacticalActiveSkillStrip').textContent.includes('裂地熊震'));
  assert.ok(doc.getElementById('heroBattleCard').textContent.includes('撼地巨熊形态'));
  mod.UiShell.switchMainTab('character');
  mod.UiShell.SanctuaryBuildAndCodex.renderCharacterSheetView();

  await doc.querySelector('[data-char-tree-toggle="secondary"]').click();
  const inhBtns = doc.querySelectorAll('[data-switch-sec-inh]');
  assert.ok(inhBtns.length >= 2, 'Expected >=2 selectable inheritance choices on Secondary Mastery');
  const secondInhId = inhBtns[1].getAttribute('data-switch-sec-inh');
  await inhBtns[1].click();
  await new Promise((r) => setTimeout(r, 15));

  await doc.querySelector('[data-switch-sec-mode="class_expertise"]').click();
  await new Promise((r) => setTimeout(r, 15));
  await Array.from(doc.getElementById('secondarySkillTreeGrid').querySelectorAll('[data-alloc-amt="5"]')).find((el) => el.getAttribute('data-skill-idx') === '0').click();
  await Array.from(doc.getElementById('secondarySkillTreeGrid').querySelectorAll('[data-alloc-amt="1"]')).find((el) => el.getAttribute('data-skill-idx') === '3').click();
  await new Promise((r) => setTimeout(r, 25));

  const syncedBuild = globalThis.PerpetualDuskV41.session.getSession().build;
  assert.equal(syncedBuild.secondary.kind, 'class_expertise');
  await mod.CoreSim.syncV41HeroProgressionFromHostSlotV4(sl);
  const syncedAfter = globalThis.PerpetualDuskV41.session.getSession().build;
  const secPtsSum = syncedAfter.secondaryPoints.r + syncedAfter.secondaryPoints.t + syncedAfter.secondaryPoints.inh + syncedAfter.secondaryPoints.k;
  assert.ok(secPtsSum >= 6, `Expected >=6 synced secondary pts, got ${JSON.stringify({ secSkills: sl.charBuild.secSkills, sp: syncedAfter.secondaryPoints, pools: mod.CoreSim.BuildSynergyCore.getPointPools(sl) })}`);
  assert.ok(secondInhId);
}

async function verifyCampfireDeleteHeroAndWipeAllSaves(doc, width) {
  await doc.getElementById('btnOpenCampfireHall').click();
  await doc.getElementById('btnCampfireOpenRoster').click();
  const slotsBeforeDel = globalThis.ChronicleRuntime.slots.length;
  assert.ok(slotsBeforeDel >= 2);
  const delBtn = doc.getElementById('campfireRosterCards').querySelector('[data-camp-delete-slot]');
  const delSlotId = delBtn.getAttribute('data-camp-delete-slot');
  await delBtn.click();
  const confirmDelBtn = doc.getElementById('campfireRosterCards').querySelector(`[data-camp-delete-slot="${delSlotId}"]`);
  await confirmDelBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(globalThis.ChronicleRuntime.slots.length, slotsBeforeDel - 1);

  await doc.getElementById('btnCampfireFooterOpenV41Panel').click();
  const wipeBtn = doc.getElementById('btnV41WipeAllLocalSaves');
  await wipeBtn.click();
  await wipeBtn.click();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(globalThis.ChronicleRuntime.slots.length, 0);

  await doc.querySelector('[data-camp-pri="zealot_penitent"]').click();
  const campPillsText = doc.getElementById('campfireStep1RoutePills').textContent;
  assert.equal(/\b[1-8][ABC]\b/.test(campPillsText), false, 'Campfire route pills must hide 4A/4B/4C codes');
  assert.equal(/路线\s*[ABC]/.test(campPillsText), false, 'Campfire route pills must hide 路线 A/B/C prefix');

  const campRouteC = doc.querySelector('[data-camp-route="C"]');
  await campRouteC.click();
  await doc.getElementById('btnCampfireConfirmStep1Primary').click();
  const campPreviewText = doc.getElementById('campfireKeystonePreview')?.textContent || '';
  assert.equal(campPreviewText.includes('显式转译'), false);
  await doc.getElementById('btnCampfireConfirmStep2Secondary').click();
  doc.getElementById('inpCampfireHeroName').value = width <= 390 ? '净档破军' : '净档破军血誓者';
  await doc.getElementById('btnCampfireConfirmStep3Name').click();
  await doc.getElementById('btnStartPureZeroLegacyLv1').click();
  await new Promise((r) => setTimeout(r, 20));
  const cleanWarrior = globalThis.PerpetualDuskV41.session.getSession();
  assert.equal(cleanWarrior.build.primaryMasteryId, '4C');
  assert.equal((cleanWarrior.stash ?? []).length, 0);
}


async function verifyHoverTooltipInspectorCompareStashWorkshopAndSingleSalvage(mod, doc) {
  const s = globalThis.PerpetualDuskV41.session;
  let claimSeq = s.getSession().claimWatermark + 5000;
  for (let i = 0; i < 35; i++) {
    await s.commitIntent({
      kind: 'settle_wave_loot_v41',
      expectedRev: s.getSession().rev,
      claimId: claimSeq++,
      areaLevel: 7,
      goldGain: 10,
      rollEquipmentDrop: true,
      rollMaterialDrop: true,
      lootFilter: { salvageWhite: true, salvageOneSocketWhite: true, autoStashValuableBases: true },
    });
  }
  mod.UiShell.switchMainTab('inventory');
  await doc.getElementById('btnShowBagTab').click();
  await doc.getElementById('btnV41ResetAllInvFilters')?.click?.();

  const bagCard = doc.getElementById('inventoryItemsGrid').querySelector('[data-v41-select-uid]');
  assert.ok(bagCard, 'Expected at least 1 item card with [data-v41-select-uid] in #inventoryItemsGrid');

  mod.UiShell.HoradricHoverTooltip._lastPointerType = 'mouse';
  mod.UiShell.HoradricHoverTooltip.showForEvent({ target: bagCard, clientX: 240, clientY: 200 });
  const tipEl = doc.getElementById('horadricHoverTooltip');
  assert.equal(tipEl.classList.contains('hidden'), false, 'Hovering [data-v41-select-uid] must reveal #horadricHoverTooltip');
  assert.ok(tipEl.textContent.includes('与当前在身装备属性对比') && tipEl.textContent.includes('对比在身'), 'Hover tooltip must show equipped comparison');
  mod.UiShell.HoradricHoverTooltip.hide();

  await bagCard.click();
  const inspText = doc.getElementById('itemInspectorBox').textContent;
  assert.ok(inspText.includes('与当前在身装备属性对比') && inspText.includes('对比在身'), 'Left Inspector must display equipped comparison');
  const salvBtn = doc.getElementById('itemInspectorBox').querySelector('[data-v41-salvage-one]');
  assert.ok(salvBtn, 'Left Inspector must provide direct single-item [data-v41-salvage-one] button');

  const bagLenBeforeSalv = s.getSession().inventory.length;
  const uidToSalv = bagCard.getAttribute('data-v41-select-uid');
  const targetIt = s.getSession().inventory.find((x) => x.itemUid === uidToSalv);
  if (targetIt && (targetIt.rarity === 'magic' || targetIt.rarity === 'rare')) {
    await salvBtn.click();
    assert.equal(s.getSession().inventory.length, bagLenBeforeSalv - 1, '1-click single salvage must remove transition item and refund currency');
  }

  const stashedBase = (s.getSession().stash ?? []).find((x) => x.rarity === 'normal' && x.sockets.length >= 2);
  if (stashedBase) {
    mod.UiShell.switchMainTab('workshop');
    mod.UiShell.renderAll();
    const wsTargetText = doc.getElementById('selV41WsTargetItem')?.textContent || '';
    assert.ok(wsTargetText.includes('[共享仓库]'), 'Horadric Altar target selector must include [共享仓库] auto-stashed bases');
    await doc.getElementById('wsNavBtn_cube_socket').click();
    assert.equal(doc.getElementById('wsParamWrapAffixOrGem').classList.contains('hidden'), true);
    assert.equal(doc.getElementById('wsParamWrapRuneOrJewel').classList.contains('hidden'), true);
  }
  mod.UiShell.switchMainTab('battle');
  const speedBtn = doc.getElementById('battleGambitQuickBar')?.querySelector('[data-gambit-preset="speed"]');
  assert.ok(speedBtn, 'Expected 1-click [data-gambit-preset="speed"] on Battle screen');
  await speedBtn.click();
  assert.equal(globalThis.ChronicleRuntime.getActiveSlot().gambitPreset, 'speed');
  const balancedBtn = doc.getElementById('battleGambitQuickBar')?.querySelector('[data-gambit-preset="balanced"]');
  await balancedBtn.click();
  assert.equal(globalThis.ChronicleRuntime.getActiveSlot().gambitPreset, 'balanced');
}

export async function verifyPlaytestFixesMasteriesAssassinOrbsDpsAndWarriorRouteC(
  mod,
  doc,
  width,
  assertZeroDomAndCanvasLeaks,
) {
  await verifyMasteryNamesRouteCodeRemovalAndWikiJump(mod, doc, width);
  await verifyAssassin6BOrbsBattleDpsAndInvariantAudit(mod, doc, width);
  await verifyValuableBaseAutoStashAndEarlyDropGates(mod, doc);
  await verifyHoverTooltipInspectorCompareStashWorkshopAndSingleSalvage(mod, doc);
  await verifyHard48BagCapacityAndZeroStashDuplication(mod, doc, width);
  await verifyDruidWolfBearBranchesInheritanceAndExpertise(mod, doc, width);
  await verifyCampfireDeleteHeroAndWipeAllSaves(doc, width);
  assertZeroDomAndCanvasLeaks(doc.body, `${width}:playtest-r3-all-8-fixes`);
}
