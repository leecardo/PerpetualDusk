/**
 * PerpetualDusk V3 · S1–S5 Core Types & Contracts (`src/core-sim/v3/types.ts`)
 * Zero-DOM pure TypeScript types implementing S0.2 (ARCHITECTURE.md), S0.3 (COMBAT.md),
 * S0.4 (ROUTES.md & PAIRS.md), S0.5 (ITEMS.md & CATALOG.md), and S0.6 (ECONOMY.md).
 */

export const V3_SCHEMA_VERSION = 1 as const;
export const V3_CONTENT_REV_S1 = 'v3.s1.r1' as const;
export const V3_CONTENT_REV_S2 = 'v3.s2.r1' as const;
export const V3_CONTENT_REV_S3 = 'v3.s3.r1' as const;
export const V3_CONTENT_REV_S4 = 'v3.s4.r1' as const;
export const V3_CONTENT_REV_S5 = 'v3.s5.r1' as const;
export const V3_LOGIC_FRAME_MS = 40 as const;
export const V3_FRAMES_PER_SECOND = 25 as const;
export const V3_RNG_ALGO_VERSION = 'xorshift32-13-17-5-v1' as const;

/** Fixed 6-element order per COMBAT.md §4: [物, 火, 冰, 电, 毒, 魔] */
export const ELEMENT_ORDER_V3 = ['phys', 'fire', 'cold', 'light', 'poison', 'magic'] as const;
export type ElementV3 = (typeof ELEMENT_ORDER_V3)[number];

export type Vec6 = [number, number, number, number, number, number];

export const ELEMENT_INDEX_V3: Record<ElementV3, 0 | 1 | 2 | 3 | 4 | 5> = {
  phys: 0,
  fire: 1,
  cold: 2,
  light: 3,
  poison: 4,
  magic: 5,
};

export type DomainIdV3 = 'normal' | 'expert';

export type MasteryIdV3 =
  | 'storm_sorcery'
  | 'necrotic_artifice'
  | 'horadric_arcanist'
  | 'zealot_penitent'
  | 'holy_crusader'
  | 'shadow_assassin'
  | 'valkyrie_ranger'
  | 'primal_druid';

export type RouteBranchV3 = 'A' | 'B';
export type SkillSlotKeyV3 = 'P' | 'Q' | 'T' | 'U';
export type MutexNodeChoiceV3 = 'none' | 'L' | 'R';
export type RoutePolarityV3 = 'cold' | 'fire';
export type SummonFormationPreferenceV3 = 'legion' | 'elite' | 'balanced' | 'guardian' | 'custom';

/** Four orthogonal damage tag axes per COMBAT.md §3: 方式 / 形态 / 元素 / 直接或持续 */
export type DamageModeTagV3 =
  | 'attack'
  | 'spell'
  | 'summon'
  | 'trap'
  | 'counter'
  | 'reflect'
  | 'reaction';

export type DamageFormTagV3 =
  | 'melee'
  | 'ranged'
  | 'projectile'
  | 'aoe'
  | 'field'
  | 'slam'
  | 'whirlwind'
  | 'shield_bash'
  | 'martial'
  | 'shapeshift'
  | 'construct'
  | 'chain'
  | 'split'
  | 'return'
  | 'aura'
  | 'triggered_spell';

export type DamageNatureTagV3 = 'direct' | 'dot';

export interface ActionTagProfileV3 {
  mode: DamageModeTagV3;
  forms: readonly DamageFormTagV3[];
  nativeElements: readonly ElementV3[];
  nature: DamageNatureTagV3;
  extraTags?: readonly string[];
}

export type ResourceKindV3 =
  | 'mana'
  | 'life'
  | 'fury'
  | 'heat'
  | 'charge'
  | 'corpse'
  | 'bone'
  | 'ward';

/** Effect contract per ARCHITECTURE.md §契约 */
export type EffectOpV3 =
  | 'flat'
  | 'inc'
  | 'more'
  | 'convert'
  | 'grant'
  | 'replace'
  | 'trigger'
  | 'cap';

export type EffectUnitV3 =
  | 'point'
  | 'pct_point'
  | 'ratio'
  | 'frame'
  | 'ms'
  | 'count';

export type EffectScopeV3 =
  | 'self'
  | 'local_weapon'
  | 'summon'
  | 'trap'
  | 'mercenary'
  | 'construct'
  | 'aura_team'
  | 'enemy';

export type ConditionNodeV3 =
  | { kind: 'always' }
  | { kind: 'all'; children: readonly ConditionNodeV3[] }
  | { kind: 'any'; children: readonly ConditionNodeV3[] }
  | { kind: 'not'; child: ConditionNodeV3 }
  | { kind: 'has_tag'; tag: string }
  | { kind: 'hp_ratio_lte'; threshold: number }
  | { kind: 'hp_ratio_gt'; threshold: number }
  | { kind: 'resource_gte'; resource: ResourceKindV3; amount: number }
  | { kind: 'enemy_count_gte'; count: number }
  | { kind: 'target_has_state'; state: string; minStacks?: number }
  | { kind: 'is_boss'; value: boolean }
  | { kind: 'is_elite_or_boss'; value: boolean }
  | { kind: 'hand_is'; hand: 'main' | 'off' }
  | { kind: 'weapon_family_in'; families: readonly string[] }
  | { kind: 'route_is'; routeKey: string }
  | { kind: 'node_is'; choice: 'L' | 'R' };

export interface EffectSpecV3 {
  id: string;
  key: string;
  scope: EffectScopeV3;
  op: EffectOpV3;
  value: number;
  unit: EffectUnitV3;
  condition?: ConditionNodeV3;
  group?: string;
  limit?: number;
  sourceId: string;
  refId?: string;
  fromElement?: ElementV3;
  toElement?: ElementV3;
  matchTags?: readonly string[];
  icdFrames?: number;
  cooldownFrames?: number;
}

export interface NormalizedEffectV3 {
  id: string;
  key: string;
  scope: EffectScopeV3;
  op: EffectOpV3;
  rawValue: number;
  /** Kernel-ingested value: pct_point divided by 100 exactly once */
  normalizedValue: number;
  unit: EffectUnitV3;
  condition: ConditionNodeV3;
  group: string;
  limit: number | null;
  sourceId: string;
  refId: string | null;
  fromElement: ElementV3 | null;
  toElement: ElementV3 | null;
  matchTags: readonly string[];
  icdFrames: number | null;
  cooldownFrames: number | null;
  originHand?: 'main' | 'off' | 'global';
}

export type DefinitionCategoryV3 =
  | 'base'
  | 'affix'
  | 'unique'
  | 'mi'
  | 'set_piece'
  | 'set_bonus'
  | 'rune'
  | 'runeword'
  | 'jewel'
  | 'charm'
  | 'skill'
  | 'keystone'
  | 'monster'
  | 'mercenary';

export interface BaseEquipMetaV3 {
  familyCode: string;
  tier: 1 | 2 | 3;
  slotGroup:
    | 'weapon_1h'
    | 'weapon_2h'
    | 'shield'
    | 'quiver'
    | 'caster_offhand'
    | 'armor'
    | 'helm'
    | 'ring'
    | 'amulet'
    | 'gloves'
    | 'boots'
    | 'belt';
  weaponCategory?: 'melee' | 'ranged' | 'caster';
  basePhysDamage?: number;
  baseArmor?: number;
  baseFrames?: number;
  maxSockets: number;
  minIlvl?: number;
  reqLevel: number;
  reqAttr?: { stat: 'str' | 'dex' | 'ene'; value: number };
}

export interface DefinitionV3 {
  id: string;
  revision: number;
  category?: DefinitionCategoryV3;
  displayName?: string;
  description?: string;
  tags: readonly string[];
  effects: readonly EffectSpecV3[];
  sourceKeys: readonly string[];
  baseMeta?: BaseEquipMetaV3;
}

export interface NormalizedDefinitionV3 {
  id: string;
  revision: number;
  category: DefinitionCategoryV3;
  displayName: string;
  description: string;
  tags: readonly string[];
  effects: readonly NormalizedEffectV3[];
  sourceKeys: readonly string[];
  baseMeta: BaseEquipMetaV3 | null;
}

/** Item contract per ARCHITECTURE.md §契约 */
export type ItemQualityV3 =
  | 'normal'
  | 'superior'
  | 'magic'
  | 'rare'
  | 'crafted'
  | 'set'
  | 'unique'
  | 'runeword'
  | 'rune'
  | 'jewel'
  | 'charm';

export interface ItemRollV3 {
  affixDefId: string;
  group: string;
  tier: number;
  rawValue: number;
  natural: boolean;
  locked: boolean;
}

export type EquipSlotV3 =
  | 'main_hand'
  | 'off_hand'
  | 'alt_main_hand'
  | 'alt_off_hand'
  | 'helm'
  | 'armor'
  | 'gloves'
  | 'boots'
  | 'belt'
  | 'amulet'
  | 'ring_1'
  | 'ring_2'
  | 'merc_weapon'
  | 'merc_off_hand'
  | 'merc_helm'
  | 'merc_armor';

export type ItemLocationV3 =
  | { kind: 'stash' }
  | { kind: 'equipped'; slotId: string; equipSlot: EquipSlotV3 }
  | { kind: 'bag'; slotId: string }
  | { kind: 'staging'; slotId: string }
  | { kind: 'socketed'; parentUid: string; socketIndex: number }
  | { kind: 'ground'; slotId: string };

export type CorruptModEffectIdV3 =
  | 'res_all_8'
  | 'added_socket'
  | 'unchanged'
  | 'max_life_minus_5pct';

export interface ItemFlagsV3 {
  locked?: boolean;
  corrupted?: boolean;
  ethereal?: boolean;
  identified?: boolean;
  frozenHeritage?: boolean;
  quarantinedMissingDef?: boolean;
  /** S5: Natural T0 affixes already rerolled once (`T0每条最多一次须单独确认`) */
  t0RerolledAffixIds?: string[];
  /** S5: T2 -> T1 rare upgrade used once on this item (`升T1另加世界石1星核1，每物一次`) */
  t1UpgradedOnce?: boolean;
  /** S5: Colored item single-socket punch used once (`蓝黄橙无孔只开1孔，各物一次`) */
  coloredSocketPunchedOnce?: boolean;
  /** S5: Corruption outcome materialized by compiler (`30%全抗+8 / 20%+1合法孔 / 30%不变 / 20%血上限-5%`) */
  corruptModEffectId?: CorruptModEffectIdV3;
}

export interface ItemInstanceV3 {
  uid: string;
  defId: string;
  baseId: string;
  ilvl: number;
  quality: ItemQualityV3;
  implicit: readonly ItemRollV3[];
  fixed: readonly ItemRollV3[];
  rolls: readonly ItemRollV3[];
  fp: number;
  /** Ordered child UIDs socketed into this item */
  sockets: readonly (string | null)[];
  durability: { current: number; max: number } | null;
  flags: ItemFlagsV3;
  origin: string;
  revision: number;
  location: ItemLocationV3;
}

export interface CharmPlacementV3 {
  uid: string;
  col: number;
  row: number;
  height: 1 | 2 | 3;
}

export interface LoadoutPresetRefV3 {
  presetId: string;
  name: string;
  routeBranch: RouteBranchV3;
  secRouteBranch: RouteBranchV3;
  equippedUidRefs: Partial<Record<EquipSlotV3, string>>;
}

export interface ActiveEndgameEncounterStateV3 {
  challengeId: 'uber_diablo' | 'red_portal' | 'pinnacle_reaper';
  worldTier: 0 | 1 | 2 | 3;
  stageIndex: number;
  stagesTotal: number;
  bossHpRemaining: number;
  bossMaxHp: number;
  shieldNextTriggerFrame: number;
  startedAtRev: number;
}

export interface CharacterSlotV3 {
  slotId: string;
  heroName: string;
  level: number;
  xp: number;
  primaryMastery: MasteryIdV3;
  secondaryMastery: MasteryIdV3 | null;
  routeBranch: RouteBranchV3;
  secRouteBranch: RouteBranchV3;
  mutexNode: MutexNodeChoiceV3;
  routePolarity?: RoutePolarityV3;
  summonFormation?: SummonFormationPreferenceV3;
  activeMercenaryId?: 'act1_rogue' | 'act2_desert' | 'act3_ironwolf' | 'act5_barbarian' | null;
  activeCharmPlacements?: CharmPlacementV3[];
  allocatedAttrs: {
    str: number;
    dex: number;
    vit: number;
    ene: number;
  };
  priHardRanks: Record<SkillSlotKeyV3, number>;
  secHardRanks: {
    r: number;
    t: number;
    k: number;
  };
  equippedUids: Partial<Record<EquipSlotV3, string>>;
  bagUids: string[];
  stagingUids: string[];
  groundUids: string[];
  bagCapacity: number;
  stagingCapacity: number;
  loadouts: LoadoutPresetRefV3[];
  atSafeZone: boolean;
  frozenByExpertDeath: boolean;
  quarantinedReasons: string[];
  currentMapId: string;
  /** S5 Progression, Staging & Endgame Challenge State */
  unlockedDifficulty?: 'normal' | 'nightmare' | 'hell';
  unlockedWorldTier?: 0 | 1 | 2 | 3;
  clearedNodesByDiff?: Partial<Record<'normal' | 'nightmare' | 'hell', string[]>>;
  clearedHellWorldTierD15?: number[];
  pendingStagingGold?: number;
  pendingStagingMaterials?: Record<string, number>;
  activeEndgameEncounter?: ActiveEndgameEncounterStateV3 | null;
  effectivePlayFrames?: number;
  mercenaryAlive?: boolean;
  uncommittedBagUids?: string[];
}

export interface DomainAccountV3 {
  accountId: string;
  gold: number;
  materials: Record<string, number>;
  runes: Record<string, number>;
  unlockedGrailKeys: string[];
  unlockedCodexKeys: string[];
  unlockedRecipes: string[];
  sharedStashUids: string[];
  stashCapacity: number;
  /** S5 Ordinary Unique 200-miss soft pity counter (`ECONOMY.md` line 15) */
  uniquePityMissCount?: number;
  /** S5 Single active tracked target ID (`ECONOMY.md` line 17) */
  trackedTargetId?: string | null;
  /** S5 Total 397/397 Grail commemorative cosmetic unlocked (`ECONOMY.md` line 49) */
  cosmeticFullGrailUnlocked?: boolean;
}

export interface ClaimWatermarkV3 {
  highWaterMarkRev: number;
  claimedRewardKeys: string[];
  lastOfflineClaimLogicalFrame: number;
}

export interface LogicalClockV3 {
  frameMs: typeof V3_LOGIC_FRAME_MS;
  logicalFrame: number;
}

export interface RngStreamSnapshotV3 {
  algo: typeof V3_RNG_ALGO_VERSION;
  initialSeed: number;
  state: number;
  cursor: number;
}

export interface IsolatedRngSnapshotV3 {
  combat: RngStreamSnapshotV3;
  loot: RngStreamSnapshotV3;
  workshop: RngStreamSnapshotV3;
}

export interface DomainSnapshotV3 {
  schema: number;
  contentRev: string;
  domain: DomainIdV3;
  rev: number;
  account: DomainAccountV3;
  slots: Record<string, CharacterSlotV3>;
  ledger: Record<string, ItemInstanceV3>;
  claim: ClaimWatermarkV3;
  clock: LogicalClockV3;
  rng: IsolatedRngSnapshotV3;
  checksum: string;
}

/** Intent -> Plan -> Commit contract per ARCHITECTURE.md §契约 */
export type IntentErrorCodeV3 =
  | 'STALE'
  | 'DOMAIN'
  | 'OCCUPIED'
  | 'ILLEGAL'
  | 'COST'
  | 'FULL'
  | 'UNSAFE'
  | 'IO';

export type IntentKindV3 =
  | 'create_slot'
  | 'allocate_points'
  | 'equip_item'
  | 'unequip_item'
  | 'move_item_container'
  | 'socket_item'
  | 'unsocket_item'
  | 'place_charm'
  | 'unplace_charm'
  | 'set_mercenary'
  | 'save_loadout'
  | 'apply_loadout'
  | 'spend_currency'
  | 'mark_expert_death'
  | 'workshop_craft'
  | 'craft_orange_recipe'
  | 'upgrade_rune'
  | 'salvage_item'
  | 'gamble_item'
  | 'repair_item'
  | 'revive_mercenary'
  | 'claim_grail_milestone'
  | 'claim_first_act_reward'
  | 'set_tracked_target'
  | 'safe_deposit_expedition'
  | 'risky_retreat_expedition'
  | 'enter_endgame_challenge';

export interface IntentV3<TArgs = Record<string, unknown>> {
  domain: DomainIdV3;
  slot: string | null;
  expectedRev: number;
  commandId: string;
  kind: IntentKindV3;
  args: TArgs;
}

export interface IntentFailureV3 {
  ok: false;
  code: IntentErrorCodeV3;
  field: string;
  required: unknown;
  actual: unknown;
  reason: string;
}

export function isIntentFailureV3(value: { ok: boolean }): value is IntentFailureV3 {
  return value.ok === false;
}

export interface IntentPlanV3 {
  ok: true;
  commandId: string;
  domain: DomainIdV3;
  basedOnRev: number;
  preconditions: readonly string[];
  costRange: { minGold: number; maxGold: number; materials: Record<string, number> };
  deltas: readonly string[];
  risks: readonly string[];
  reasons: readonly string[];
}

export type IntentPlanResultV3 = IntentPlanV3 | IntentFailureV3;

export type IntentCommitResultV3 =
  | {
      ok: true;
      commandId: string;
      previousRev: number;
      committedRev: number;
      plan: IntentPlanV3;
      snapshot: DomainSnapshotV3;
    }
  | IntentFailureV3;

/** Combat Event format per ARCHITECTURE.md §契约 (extended for S2–S4 shared mechanics, keystones, item procs & Page 14 projections) */
export type CombatEventKindV3 =
  | 'cast'
  | 'attempt'
  | 'dodge'
  | 'block'
  | 'hit'
  | 'crit'
  | 'dot_tick'
  | 'reaction'
  | 'reflect'
  | 'ailment_apply'
  | 'ailment_expire'
  | 'cc_apply'
  | 'cc_expire'
  | 'knockback'
  | 'field_place'
  | 'field_expire'
  | 'unit_spawn'
  | 'unit_dismiss'
  | 'corpse_spawn'
  | 'corpse_consume'
  | 'fhr_lock'
  | 'fbr_lock'
  | 'heal'
  | 'leech'
  | 'resource_paid'
  | 'shield_absorb'
  | 'trigger_fire'
  | 'trigger_rejected'
  | 'keystone_fire'
  | 'kill'
  | 'death';

export type SameFramePhaseV3 =
  | 0 // DoT & previous interval expiry/death
  | 1 // Buff/field expiration & natural recovery
  | 2 // Projectile impact & field/unit periodic tick
  | 3 // Queued triggered events
  | 4; // Idle unit action selection & windup payment

export interface CombatEventV3 {
  seq: number;
  frame: number;
  root: number;
  parent: number | null;
  depth: number;
  actor: string;
  owner: string;
  target: string | null;
  action: string;
  kind: CombatEventKindV3;
  tags: readonly string[];
  sourceIds: readonly string[];
  /** Damage vectors strictly present on damage events, omitted on non-damage events */
  raw?: Vec6;
  converted?: Vec6;
  effective?: Vec6;
  paid: Partial<Record<ResourceKindV3, number>>;
  flags: readonly string[];
}

export type RenderQualityTierV3 = 'none' | 'low' | 'high';
