/** Explicit equipment context for isolated action tests that use the world's synthetic damage carriers. */
export function withActionTestLoadout(snapshot, masteryId) {
  const twoHand = masteryId === '4C';
  const category = masteryId === '7A' ? 'bow' : masteryId === '7B' ? 'throwing_axe' : twoHand ? 'two_hand_sword' : 'one_hand_sword';
  const dualOffCategory = masteryId === '4A' ? 'one_hand_axe' : masteryId === '6B' ? 'claw' : masteryId === '7B' ? 'throwing_axe' : null;
  const offHand = masteryId === '5B'
    ? { itemId: 'test-shield', slotKind: 'offhand', category: 'shield' }
    : dualOffCategory
      ? { itemId: 'test-off', slotKind: 'weapon', category: dualOffCategory }
      : undefined;
  return {
    ...snapshot,
    compilerLoadout: {
      mainHand: { itemId: 'test-main', slotKind: 'weapon', category, ...(twoHand ? { twoHanded: true } : {}) },
      offHand,
      boots: { itemId: 'test-boots', bootStyle: 'light_boot', baseKickPhys: 95 },
      allowShapeshiftClawBody: masteryId === '8B',
    },
  };
}
