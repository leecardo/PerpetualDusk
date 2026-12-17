export const rangerBuild = {
  level: 60, normalMilestonesCleared: 5, primaryClassId: 'c7_ranger', primaryMasteryId: '7A',
  primaryPoints: { P: 15, Q: 10, T: 5, U: 5 }, branchChoice: 'L',
  secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
  allocatedAttributes: { str: 65, dex: 65, vit: 65, ene: 65 }, activeSlotReplacements: [],
};
export function makeEquipment(m, category, uid = category, tier = 'normal') {
  const base = m.ALL_90_ITEM_BASES_V41.find(b => b.category === category && b.tier === tier);
  return { itemUid: uid, baseId: base.baseId, tier, rarity: 'rare', itemLevel: 60,
    maxSockets: base.maxSockets, sockets: [], activeRunewordId: null, remainingFp: 10, maxInitialFp: 10,
    corrupted: false, isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes: [],
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 3, dropSalvageDust: 1, isTestFixture: false };
}
export const spriteStub = { name: 'test-sprites', setup(b) {
  b.onResolve({ filter: /^virtual:/ }, a => ({ path: a.path, namespace: 'test-sprites' }));
  b.onLoad({ filter: /.*/, namespace: 'test-sprites' }, () => ({ contents: 'export default null' }));
} };
