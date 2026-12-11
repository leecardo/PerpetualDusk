/**
 * Layer 1: Pure TypeScript Zero-DOM Simulation Kernel Types (`src/core-sim/types.ts`)
 * Zero `window` / `document` dependencies — 100% portable across Web, Desktop, Mobile, Node & Mini-Games.
 */

export type MasteryId =
  | 'storm_sorcery'
  | 'necrotic_artifice'
  | 'horadric_arcanist'
  | 'zealot_penitent'
  | 'holy_crusader'
  | 'shadow_assassin'
  | 'valkyrie_ranger'
  | 'primal_druid';

export type DoctrineCode = 'A' | 'B';
export type DifficultyId = 'normal' | 'nightmare' | 'hell';
export type RealmId = 'softcore' | 'hardcore';
export type ItemQuality = 'normal' | 'superior' | 'magic' | 'rare' | 'crafted' | 'set' | 'unique';

export type EquipSlotId =
  | 'weapon'
  | 'shield'
  | 'alt_weapon'
  | 'alt_shield'
  | 'helm'
  | 'armor'
  | 'amulet'
  | 'belt_eq'
  | 'gloves'
  | 'boots'
  | 'ring'
  | 'ring_2'
  | 'merc_weapon'
  | 'merc_helm'
  | 'merc_armor';

export interface ItemModifier {
  stat: string;
  value: number;
  source?: string;
}

export interface ItemEntity {
  uid: string;
  baseId: string;
  displayName: string;
  quality: ItemQuality;
  ilvl: number;
  alvl: number;
  identified: boolean;
  ethereal?: boolean;
  ethBroken?: boolean;
  ethDur?: number;
  ethMaxDur?: number;
  sockets: number;
  socketedRunes: string[];
  socketedJewels?: string[];
  socketedJewelMetas?: Record<string, any>;
  activeRunewordId?: string | null;
  uniqueId?: string;
  setItemId?: string;
  setId?: string;
  defense?: number;
  weaponDamage?: [number, number];
  modifiers: ItemModifier[];
  legendaryPotential?: number;
  isLegendaryFused?: boolean;
  forgingPotential?: number;
  corrupted?: boolean;
  corruptionTag?: string;
  locked?: boolean;
  _inLockbox?: boolean;
  _isNewLoot?: boolean;
  [key: string]: any;
}

export interface MercSideItemSummary {
  exists: boolean;
  roleBadge: string;
  isCandidate: boolean;
  displayName: string;
  qualityClassTag: ItemQuality | 'runeword' | 'empty';
  ilvl: number;
  primaryMetric: string;
  etherealState: 'none' | 'broken' | 'intact';
  socketText: string;
  topModLines: string[];
  extraModCount: number;
}

export interface MercNetChip {
  text: string;
  tone: 'up' | 'down' | 'gold' | 'cyan' | 'eth' | 'neutral';
  bold?: boolean;
}

export interface MercEquipComparisonResult {
  headerTitle: string;
  mercShortTab: string;
  slotCn: string;
  curFrames: number;
  nextFrames: number;
  curAvgDmg: number;
  nextAvgDmg: number;
  curDps: number;
  nextDps: number;
  canEquip: boolean;
  okClass: boolean;
  reqLvl: number;
  reqStr: number;
  candidateCard: MercSideItemSummary;
  oldEquippedCard: MercSideItemSummary;
  netChips: MercNetChip[];
}

export interface SimSnapshot {
  version: number;
  tick: number;
  paused: boolean;
  speedMult: number;
  activeTab: string;
  inventoryTab: string;
  workshopTab: string;
  hasActiveHero: boolean;
  activeSlotId: string;
  heroName: string;
  heroLevel: number;
  primaryMastery: MasteryId;
  secondaryMastery: MasteryId;
  doctrine: DoctrineCode;
  secDoctrine: DoctrineCode;
  difficulty: DifficultyId;
  mercType: string;
  bagCount: number;
  stashCount: number;
  autoEquipUpgradeCount: number;
  selectedItemUid: string | null;
  storageStatusLabel: string;
}
