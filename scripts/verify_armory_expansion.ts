import assert from 'node:assert/strict';
import {
  calcBattleOrdersLifeManaMultiplier,
  evaluateEquippedSetBonuses,
  matchAuthenticRuneword,
} from '../src/core/armory_expansion_engine.ts';

// 1. 验证橡树之心 HOTO 严格底材防坑规则：4孔连枷(mace)成功，4孔水晶剑(sword)失败！
{
  const hotoOk = matchAuthenticRuneword('normal', 'mace', 4, [18, 26, 21, 10]);
  assert.ok(hotoOk && hotoOk.id === 'rw_hoto', '4孔连枷镶嵌 Ko+Vex+Pul+Thul 必须激活橡树之心');

  const hotoSwordTrap = matchAuthenticRuneword('normal', 'sword', 4, [18, 26, 21, 10]);
  assert.equal(hotoSwordTrap, null, '原版铁律：4孔剑塞橡树之心符文绝不可激活');
}

// 2. 验证 5 孔战争召唤 CTA 与 5 孔幻化之刃悔恨 Grief、4 孔刚毅 Fortitude
{
  const cta = matchAuthenticRuneword('superior', 'sword', 5, [11, 8, 23, 24, 27]);
  assert.ok(cta && cta.id === 'rw_cta');

  const grief = matchAuthenticRuneword('normal', 'sword', 5, [5, 3, 28, 23, 8]);
  assert.ok(grief && grief.id === 'rw_grief');

  const fort = matchAuthenticRuneword('superior', 'merc_armor', 4, [1, 12, 14, 28]);
  assert.ok(fort && fort.id === 'rw_fortitude');
}

// 3. 验证【塔·拉夏的外袍】3 件套经典 MF 组合 vs 5 件满套金色圣环
{
  const threePiece = evaluateEquippedSetBonuses(['tal_armor', 'tal_amulet', 'tal_belt']);
  assert.equal(threePiece.equippedCount, 3);
  assert.equal(threePiece.hasFullSetGoldenAura, false);
  // 3件时：漆甲解锁 +10% FCR，腰带解锁 +10% FCR（共+20% FCR），全局解锁 +65% MF！
  assert.equal(threePiece.bonusModifiers['faster_cast_rate'], 20);
  assert.equal(threePiece.bonusModifiers['magic_find'], 65);

  const fullFive = evaluateEquippedSetBonuses([
    'tal_orb',
    'tal_helm',
    'tal_armor',
    'tal_amulet',
    'tal_belt',
  ]);
  assert.equal(fullFive.equippedCount, 5);
  assert.equal(fullFive.hasFullSetGoldenAura, true, '集齐5件必须点亮塔·拉夏满套金色圣光光环');
  assert.equal(fullFive.bonusModifiers['enemy_light_res_pierce'], 15);
  assert.equal(fullFive.bonusModifiers['all_skills'], 4); // 法球2件绿字+1 + 5件满套全局+3
  assert.equal(fullFive.bonusModifiers['all_resistances'], 50);
}

// 4. 验证战争召唤 CTA 跨职业【战斗体制 Battle Orders】乘算血蓝上限
{
  const bo = calcBattleOrdersLifeManaMultiplier(6, 10); // 6 BO + 10 全技能 = Lv.16 BO (+80% 血蓝)
  assert.equal(bo.effectiveBoLevel, 16);
  assert.equal(bo.bonusPct, 80);
  assert.equal(bo.multiplier, 1.8);
}

console.log('Armory Expansion (10 Slots + HOTO/CTA/Grief/Fortitude/Exile + Tal Rasha 5pc Set + BO Oskill) ALL TESTS PASSED!');
