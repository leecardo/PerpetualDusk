/**
 * PerpetualDusk V4 · Four-Difficulty Loot Resolver (MI / Runewords / Sets / Uniques / ★T0)
 * Strictly isolated to lootAndForge RNG stream; zero infinite-fusion mechanics.
 */

import type { DifficultyTierV4, RngFourStreamsStateV4 } from '../contracts/index.js';
import { drawFloat01V4 } from '../foundation/rng.js';
import { V4_AFFIX_POOL } from './affixPoolsV4.js';
import type { EquipmentInstanceV4, ItemRarityV4 } from './fpWorkshop.js';
import { V4_ITEM_BASES } from './itemBasesV4.js';

export interface CatalogUniqueOrRunewordV4 {
  readonly catalogId: string;
  readonly label: string;
  readonly category: 'unique' | 'set' | 'runeword' | 'monster_infrequent';
  readonly baseId: string;
  readonly minDifficulty: DifficultyTierV4;
  readonly recommendedMasteries: readonly string[];
  readonly fixedAffixIds: readonly string[];
}

export const V4_ENDGAME_ITEM_CATALOG: readonly CatalogUniqueOrRunewordV4[] = Object.freeze([
  { catalogId: 'uniq_storm_prism', label: '雷穹折光镜', category: 'unique', baseId: 'base_off_orb_focus', minDifficulty: 'normal', recommendedMasteries: ['1A', '1B'], fixedAffixIds: ['aff_global_fcr', 'aff_global_mana_regen'] },
  { catalogId: 'uniq_bone_sovereign', label: '白骨君王权杖', category: 'unique', baseId: 'base_1h_wand', minDifficulty: 'normal', recommendedMasteries: ['2A', '2B'], fixedAffixIds: ['aff_perm_command', 'aff_global_fcr'] },
  { catalogId: 'rw_event_horizon', label: '符语·事件视界', category: 'runeword', baseId: 'base_2h_elder_staff', minDifficulty: 'nightmare', recommendedMasteries: ['3A', '3B', '8A'], fixedAffixIds: ['aff_global_fcr', 'aff_global_mana_regen'] },
  { catalogId: 'mi_crimson_cleaver', label: '特绿·渴血断头斧', category: 'monster_infrequent', baseId: 'base_1h_waraxe', minDifficulty: 'normal', recommendedMasteries: ['4A', '4B'], fixedAffixIds: ['aff_local_weapon_ed', 'aff_local_weapon_ias'] },
  { catalogId: 'set_aegis_cathedral', label: '套装·圣垒大教堂塔盾', category: 'set', baseId: 'base_shield_tower', minDifficulty: 'normal', recommendedMasteries: ['5A', '5B'], fixedAffixIds: ['aff_local_shield_ed', 'aff_global_max_life'] },
  { catalogId: 'uniq_phoenix_greaves', label: '涅槃火羽铁靴', category: 'unique', baseId: 'base_boot_iron', minDifficulty: 'normal', recommendedMasteries: ['6A', '6B'], fixedAffixIds: ['aff_local_boot_ed', 'aff_global_max_life'] },
  { catalogId: 'rw_ricochet_gale', label: '符语·朔风回锋', category: 'runeword', baseId: 'base_1h_throw_axe', minDifficulty: 'normal', recommendedMasteries: ['7A', '7B'], fixedAffixIds: ['aff_local_weapon_ed', 'aff_local_weapon_ias'] },
  { catalogId: 'uniq_wild_pack_totem', label: '荒野万兽护符', category: 'unique', baseId: 'base_amulet_chronicle', minDifficulty: 'normal', recommendedMasteries: ['8B', '8C'], fixedAffixIds: ['aff_perm_command', 'aff_grant_onhit_bolt'] },
]);

export function rollExpeditionLootV4(params: {
  readonly rngStreams: RngFourStreamsStateV4;
  readonly difficulty: DifficultyTierV4;
  readonly areaLevel: number;
  readonly itemSeq: number;
}): { readonly item: EquipmentInstanceV4; readonly nextRng: RngFourStreamsStateV4 } {
  let rng = params.rngStreams;
  const pull = () => {
    const d = drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    return d.value;
  };

  const diffBonus = params.difficulty === 'torment' ? 0.18
    : params.difficulty === 'hell' ? 0.12
    : params.difficulty === 'nightmare' ? 0.06
    : 0;

  const rRoll = pull();
  const isNaturalT0 = params.difficulty === 'torment' && pull() < 0.08;

  if (rRoll < 0.12 + diffBonus) {
    const entry = V4_ENDGAME_ITEM_CATALOG[Math.floor(pull() * V4_ENDGAME_ITEM_CATALOG.length)];
    const base = V4_ITEM_BASES.find((b) => b.baseId === entry.baseId) ?? V4_ITEM_BASES[0];
    const tier = (isNaturalT0 ? 5 : 4) as 4 | 5;
    const affixes = entry.fixedAffixIds
      .map((aid) => V4_AFFIX_POOL.find((a) => a.affixId === aid))
      .filter((a): a is NonNullable<typeof a> => Boolean(a))
      .map((a) => ({ affixId: a.affixId, tier, scalarValue: a.tierValues[tier - 1] }));

    return {
      nextRng: rng,
      item: {
        itemUid: `loot_${params.itemSeq}`,
        baseId: base.baseId,
        rarity: entry.category,
        itemLevel: params.areaLevel,
        remainingFp: base.initialFpMax,
        maxInitialFp: base.initialFpMax,
        corrupted: false,
        isNaturalT0,
        affixes,
        totalGoldInvested: base.vendorBuyGold,
        totalDustInvested: 0,
        catalogRefId: entry.catalogId,
      },
    };
  }

  const base = V4_ITEM_BASES[Math.floor(pull() * V4_ITEM_BASES.length)];
  const legalAffixes = V4_AFFIX_POOL.filter((a) => a.allowedEquipSlots.includes(base.equipSlot));
  const rarity: ItemRarityV4 = rRoll < 0.55 ? 'rare' : 'magic';
  const count = rarity === 'rare' ? Math.min(3, legalAffixes.length) : Math.min(1, legalAffixes.length);
  const picked = legalAffixes.slice(0, count).map((a) => {
    const tier = (isNaturalT0 ? 5 : Math.min(5, Math.max(1, Math.ceil(pull() * 4)))) as 1 | 2 | 3 | 4 | 5;
    return { affixId: a.affixId, tier, scalarValue: a.tierValues[tier - 1] };
  });
  const fp = base.initialFpMin + Math.floor(pull() * (base.initialFpMax - base.initialFpMin + 1));

  return {
    nextRng: rng,
    item: {
      itemUid: `loot_${params.itemSeq}`,
      baseId: base.baseId,
      rarity,
      itemLevel: params.areaLevel,
      remainingFp: fp,
      maxInitialFp: fp,
      corrupted: false,
      isNaturalT0,
      affixes: picked,
      totalGoldInvested: base.vendorBuyGold,
      totalDustInvested: 0,
    },
  };
}
