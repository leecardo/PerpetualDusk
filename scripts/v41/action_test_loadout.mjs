/** Explicit equipment context for isolated action tests that use the world's synthetic damage carriers. */
export function withActionTestLoadout(snapshot, masteryId) {
  const category = masteryId === '7A' ? 'bow' : masteryId === '7B' ? 'throwing_axe' : 'one_hand_sword';
  return { ...snapshot, compilerLoadout: {
    mainHand: { itemId:'test-main',slotKind:'weapon',category },
    offHand: masteryId === '5B' ? { itemId:'test-shield',slotKind:'offhand',category:'shield' } : undefined,
    boots: { itemId:'test-boots',bootStyle:'light_boot',baseKickPhys:95 },
    allowShapeshiftClawBody: masteryId === '8B',
  } };
}
