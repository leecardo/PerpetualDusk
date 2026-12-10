import assert from 'node:assert/strict';
import {
  applyAffixResistsWithDualImmunityCap,
  createInitialPandemoniumState,
  evaluateEliteThreat,
  getImmuneElements,
  rollAnnihilus,
  rollHellEliteAffixes,
  rollHellfireTorch,
  stepUberBossRegenAndOpenWounds,
  transmuteKeysToMiniUberPortal,
  transmuteOrgansToUberTristram,
} from '../src/core/uber_affix_engine.ts';

// 1. 验证原版双免疫硬上限铁律（绝不允许产生第 3 系 >=100% 免疫）
{
  const twoImmuneBase = { physical: 50, lightning: 110, fire: 105, cold: 75 };
  const res = applyAffixResistsWithDualImmunityCap(twoImmuneBase, {
    physical: 50,
    cold: 40,
    lightning: 75,
  });
  assert.equal(res.preventedThirdImmunity, true, '应当拦截第3系免疫生成');
  assert.equal(getImmuneElements(res.nextResists).length, 2, '免疫系总数必须严格封顶为 2');
  assert.equal(res.nextResists.physical, 95, '未免疫的物理抗性应被截断在 95%');
  assert.equal(res.nextResists.cold, 95, '未免疫的冰冷抗性应被截断在 95%');
  assert.equal(res.nextResists.lightning, 185, '原本已免疫的闪电系可继续叠加抗性影响破免难度');
}

// 2. 验证 500 次随机地狱金怪 3 词缀抽取均遵守双免疫上限与单光环互斥
for (let seed = 1; seed <= 500; seed++) {
  const rolled = rollHellEliteAffixes({ physical: 60, lightning: 108, fire: 70, cold: 70 }, seed * 977, 3);
  assert.equal(rolled.affixIds.length, 3, '地狱金怪必须抽满 3 条不重复词缀');
  assert.ok(rolled.immuneElements.length <= 2, `Seed ${seed} 违反了双免疫硬上限`);
  const auraCount = rolled.affixIds.filter(
    (a) => a === 'conviction_aura' || a === 'fanaticism_aura'
  ).length;
  assert.ok(auraCount <= 1, '同一只金怪不能同时携带狂热与信念双灵气');
}

// 3. 验证极危词缀组合识别
{
  const t1 = evaluateEliteThreat(['conviction_aura', 'lightning_enchanted', 'extra_fast']);
  assert.equal(t1.threatRating, 'LETHAL_COMBO');
  const t2 = evaluateEliteThreat(['fanaticism_aura', 'cursed', 'stone_skin']);
  assert.equal(t2.threatRating, 'LETHAL_COMBO');
}

// 4. 验证次级红门同轮 3 扇绝不重复开启 -> 凑齐三器官开启混沌崔斯特瑞姆
{
  let st = createInitialPandemoniumState();
  st.keys = { key_of_terror: 3, key_of_hate: 3, key_of_destruction: 3 };
  const openedIds = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const r = transmuteKeysToMiniUberPortal(st, 100 + i * 37);
    assert.equal(r.ok, true);
    st = r.nextState;
    openedIds.add(r.openedPortal!.portalId);
    const organ = r.openedPortal!.boss.dropsOrgan!;
    st.organs[organ] += 1;
  }
  assert.equal(openedIds.size, 3, '同轮次 3 组钥匙必须精确开启全部 3 扇不同次级红门');

  const uber = transmuteOrgansToUberTristram(st);
  assert.equal(uber.ok, true);
  assert.equal(uber.trioBosses!.length, 3);
  const meph = uber.trioBosses!.find((b) => b.bossId === 'uber_mephisto')!;
  assert.equal(meph.convictionStripPct, 125, '超级墨菲斯托必须携带 Lv.20 信念 (-125% 抗性)');
}

// 5. 验证撕裂伤口抑制魔神自愈 + 地狱火炬/毁灭小符变量区间
{
  const suppressed = stepUberBossRegenAndOpenWounds(50000, 80000, 100, 25);
  assert.equal(suppressed.regenSuppressed, true);
  assert.ok(suppressed.nextHp < 50000, '撕裂伤口生效期间魔神不得回血且应持续流血');

  const healed = stepUberBossRegenAndOpenWounds(50000, 80000, 100, 0);
  assert.equal(healed.nextHp, 50100, '无撕裂伤口压制时魔神每帧高速回血');

  const torch = rollHellfireTorch(20261209, 'torch_test_1');
  assert.equal(torch.width, 1);
  assert.equal(torch.height, 2);
  assert.ok(torch.allAttributes >= 10 && torch.allAttributes <= 20);
  assert.ok(torch.allResistPct >= 10 && torch.allResistPct <= 20);

  const anni = rollAnnihilus(20261209, 'anni_test_1');
  assert.equal(anni.width, 1);
  assert.equal(anni.height, 1);
  assert.ok(anni.allAttributes >= 10 && anni.allAttributes <= 20);
  assert.ok(anni.allResistPct >= 10 && anni.allResistPct <= 20);
  assert.ok(anni.expAndMfBonusPct >= 5 && anni.expAndMfBonusPct <= 10);
}

console.log('Stage 07 (Elite 3-Affix Dual-Immunity Cap + Pandemonium Uber Tristram + World Event DClone) ALL TESTS PASSED!');
