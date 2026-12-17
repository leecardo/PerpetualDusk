import {
  compileLoadoutToBattleWorldV4, simulateEquipmentSwapV41,
  type EquipmentInstanceV41, type SlotWearDiagnosticV41, type V41LiveSession,
} from '../../core-sim';

/** Use the wear solver after replacement: old gear and the candidate cannot satisfy their own prerequisites. */
export function getItemWearDiagnosticV41(
  v41: V41LiveSession, item: EquipmentInstanceV41, actor: 'hero' | 'merc' = 'hero',
): SlotWearDiagnosticV41<string> | undefined {
  const session = v41.getSession();
  const catalog = v41.getCatalog();
  const base = catalog.getBaseById(item.baseId);
  const snap = v41.getCompiledLoadout();
  const merc = actor === 'merc' || !base?.allowedHeroSlots.length;
  const worn = Object.values(merc ? snap.mercWear.bySlot : snap.heroWear.bySlot).find(d => d?.itemUid === item.itemUid);
  if (worn) return worn;
  const candidates = merc
    ? (base?.allowedMercSlots ?? []).map(slot => compileLoadoutToBattleWorldV4({ ...session, catalog,
      mercEquippedBySlot: { ...session.mercEquippedBySlot, [slot]: item } }).mercWear.bySlot[slot])
    : (base?.allowedHeroSlots ?? []).map(slot => compileLoadoutToBattleWorldV4({ ...session, catalog,
      equippedBySlot: simulateEquipmentSwapV41(session.equippedBySlot, item, slot, catalog).nextEquipped }).heroWear.bySlot[slot]);
  const deficit = (d: SlotWearDiagnosticV41<string>) => d.missingLevel + Object.values(d.missingStats).reduce((a, b) => a + b, 0);
  return candidates.filter((d): d is NonNullable<typeof d> => d !== undefined).sort((a, b) => deficit(a) - deficit(b))[0];
}
