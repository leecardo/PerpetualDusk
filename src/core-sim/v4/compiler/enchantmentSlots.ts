/**
 * PerpetualDusk V4 · Single-Hand Primary Enchantment Mutex & Granted Eligibility Deduplication
 * Enforces explicit hand assignment when multiple primary enchantments compete.
 */

export type EnchantTargetHandV4 = 'main' | 'off';

export interface PrimaryEnchantmentRequestV4 {
  readonly enchantId: string;
  readonly label: string;
  readonly targetHand: EnchantTargetHandV4;
  readonly isCompositeSharedBudget?: boolean;
}

export interface EnchantmentResolutionResultV4 {
  readonly ok: boolean;
  readonly conflicts: readonly {
    readonly hand: EnchantTargetHandV4;
    readonly enchantIds: readonly string[];
    readonly remediation: string;
  }[];
  readonly boundByHand: Readonly<{
    readonly main: PrimaryEnchantmentRequestV4 | null;
    readonly off: PrimaryEnchantmentRequestV4 | null;
  }>;
}

export function resolvePrimaryEnchantmentsV4(
  requests: readonly PrimaryEnchantmentRequestV4[],
  hasDualWieldWeapons: boolean,
): EnchantmentResolutionResultV4 {
  const mainList: PrimaryEnchantmentRequestV4[] = [];
  const offList: PrimaryEnchantmentRequestV4[] = [];

  for (const req of requests) {
    if (req.targetHand === 'off') offList.push(req);
    else mainList.push(req);
  }

  const conflicts: { hand: EnchantTargetHandV4; enchantIds: readonly string[]; remediation: string }[] = [];

  if (offList.length > 0 && !hasDualWieldWeapons) {
    conflicts.push({
      hand: 'off',
      enchantIds: offList.map((e) => e.enchantId),
      remediation: '未实际双持两把武器时无法将主要附魔绑定至副手，请改绑主手或移除多余附魔',
    });
  }
  if (mainList.length > 1) {
    conflicts.push({
      hand: 'main',
      enchantIds: mainList.map((e) => e.enchantId),
      remediation: `主手同时勾选了多项主要附魔（${mainList.map((e) => e.label).join(' / ')}），请显式保留一项或双持分手绑定`,
    });
  }
  if (offList.length > 1) {
    conflicts.push({
      hand: 'off',
      enchantIds: offList.map((e) => e.enchantId),
      remediation: `副手同时勾选了多项主要附魔（${offList.map((e) => e.label).join(' / ')}），每个作用手默认仅承载一种主要附魔`,
    });
  }

  if (conflicts.length > 0) {
    return { ok: false, conflicts, boundByHand: { main: null, off: null } };
  }

  return {
    ok: true,
    conflicts: [],
    boundByHand: {
      main: mainList[0] ?? null,
      off: offList[0] ?? null,
    },
  };
}
