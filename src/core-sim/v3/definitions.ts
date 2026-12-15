/**
 * V3 Strict Definition Validator, Bounded Condition Evaluator & Content Digest (`src/core-sim/v3/definitions.ts`)
 * Implements ARCHITECTURE.md §拆旧账 & §契约:
 *  - ASCII stable IDs; localized displayName excluded from functional replay digest
 *  - Strict op (`flat|inc|more|convert|grant|replace|trigger|cap`) & unit (`point|pct_point|ratio|frame|ms|count`)
 *  - `pct_point` divided by 100 exactly once upon kernel ingestion
 *  - Bounded enum condition tree (no scripts/functions)
 *  - Unknown fields, NaN/Infinity, negative base/cooldown/conversion, duplicate IDs, missing handlers,
 *    dangling references, and cyclic references report exact path and reject load without silent zeroing
 */

import { canonicalizeJsonV3, compareCodePointsV3, sha256HexV3 } from './cryptoSha256';
import {
  BaseEquipMetaV3,
  ConditionNodeV3,
  DefinitionCategoryV3,
  DefinitionV3,
  EffectOpV3,
  EffectScopeV3,
  EffectSpecV3,
  EffectUnitV3,
  ELEMENT_ORDER_V3,
  ElementV3,
  NormalizedDefinitionV3,
  NormalizedEffectV3,
  ResourceKindV3,
} from './types';

const ASCII_ID_RE = /^[a-zA-Z0-9_.:-]+$/;

const VALID_OPS = new Set<EffectOpV3>([
  'flat',
  'inc',
  'more',
  'convert',
  'grant',
  'replace',
  'trigger',
  'cap',
]);

const VALID_UNITS = new Set<EffectUnitV3>([
  'point',
  'pct_point',
  'ratio',
  'frame',
  'ms',
  'count',
]);

const VALID_SCOPES = new Set<EffectScopeV3>([
  'self',
  'local_weapon',
  'summon',
  'trap',
  'mercenary',
  'construct',
  'aura_team',
  'enemy',
]);

const VALID_ELEMENTS = new Set<ElementV3>(ELEMENT_ORDER_V3);

const VALID_RESOURCES = new Set<ResourceKindV3>([
  'mana',
  'life',
  'fury',
  'heat',
  'charge',
  'corpse',
  'bone',
  'ward',
]);

const VALID_CATEGORIES = new Set<DefinitionCategoryV3>([
  'base',
  'affix',
  'unique',
  'mi',
  'set_piece',
  'set_bonus',
  'rune',
  'runeword',
  'jewel',
  'charm',
  'skill',
  'keystone',
  'monster',
  'mercenary',
]);

export interface EffectKeyHandlerSpecV3 {
  allowedOps: ReadonlySet<EffectOpV3>;
  allowedUnits: ReadonlySet<EffectUnitV3>;
  allowNegative?: boolean;
  requiresRef?: boolean;
  requiresConversionElements?: boolean;
}

function makeSpec(
  ops: EffectOpV3[],
  units: EffectUnitV3[],
  opts: Partial<Pick<EffectKeyHandlerSpecV3, 'allowNegative' | 'requiresRef' | 'requiresConversionElements'>> = {}
): EffectKeyHandlerSpecV3 {
  return {
    allowedOps: new Set(ops),
    allowedUnits: new Set(units),
    ...opts,
  };
}

/**
 * Exhaustive registered handler table for V3 effect keys.
 * Any definition referencing an unregistered key ("无处理器") is rejected at compile/load time.
 */
export const REGISTERED_EFFECT_KEYS_V3: Readonly<Record<string, EffectKeyHandlerSpecV3>> = (() => {
  const map: Record<string, EffectKeyHandlerSpecV3> = {
    // Base vitals & attributes
    life: makeSpec(['flat', 'inc'], ['point', 'pct_point', 'ratio'], { allowNegative: true }),
    mana: makeSpec(['flat', 'inc'], ['point', 'pct_point', 'ratio'], { allowNegative: true }),
    armor: makeSpec(['flat', 'inc'], ['point', 'pct_point', 'ratio'], { allowNegative: true }),
    ward_cap: makeSpec(['flat', 'inc', 'cap'], ['point', 'pct_point', 'ratio'], { allowNegative: true }),
    ward_regen: makeSpec(['inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    life_regen_per_sec: makeSpec(['flat'], ['point']),
    mana_regen_per_sec: makeSpec(['flat', 'inc'], ['point', 'pct_point', 'ratio']),
    str: makeSpec(['flat'], ['point'], { allowNegative: true }),
    dex: makeSpec(['flat'], ['point'], { allowNegative: true }),
    vit: makeSpec(['flat'], ['point'], { allowNegative: true }),
    ene: makeSpec(['flat'], ['point'], { allowNegative: true }),
    command: makeSpec(['flat'], ['point'], { allowNegative: true }),
    magic_find: makeSpec(['flat', 'inc'], ['pct_point', 'ratio', 'point']),

    // Local weapon base & local ED (Q34)
    weapon_phys_base: makeSpec(['flat'], ['point']),
    local_ed: makeSpec(['inc'], ['pct_point', 'ratio']),

    // Generic / scoped damage modifiers (Q35, Q36)
    dmg_all: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_attack: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_spell: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_melee: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_ranged: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_projectile: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_aoe: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_slam: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_whirlwind: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_shield_bash: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_martial: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_shapeshift: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_construct: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_summon: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_trap: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_mercenary: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_split: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_return: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_dot: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_bleed: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_ignite: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_poison_dot: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_reaction: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_triggered_spell: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_low_life: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    dmg_conditional: makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true }),
    added_dmg_eff_mult: makeSpec(['inc'], ['pct_point', 'ratio']),

    // Conversion (Q3, Q41) — negative conversion strictly forbidden (`allowNegative: false`)
    convert_element: makeSpec(['convert'], ['pct_point', 'ratio'], {
      allowNegative: false,
      requiresConversionElements: true,
    }),

    // Crit (Q37, Q38, Q56)
    crit_chance: makeSpec(['flat', 'inc', 'cap'], ['pct_point', 'ratio'], { allowNegative: true }),
    crit_damage: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    zero_crit: makeSpec(['grant'], ['count']),

    // Speeds & frame timing (Q39)
    ias: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    fcr: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    fhr: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    fbr: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    frw: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    deploy_speed: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    period_speed: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    cd_recovery: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    action_frame_delta: makeSpec(['flat'], ['frame'], { allowNegative: true }),
    summon_ias: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    golem_ias: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    trap_ias: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    mercenary_ias: makeSpec(['flat', 'inc'], ['pct_point', 'ratio'], { allowNegative: true }),

    // Defenses, sustain & utility caps (Q53, Q54, Q55, Q56)
    res_all: makeSpec(['flat'], ['pct_point', 'ratio'], { allowNegative: true }),
    max_res_all: makeSpec(['cap', 'flat'], ['pct_point', 'ratio']),
    summon_res_all: makeSpec(['flat'], ['pct_point', 'ratio'], { allowNegative: true }),
    summon_life: makeSpec(['inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    summon_crit_chance: makeSpec(['flat'], ['pct_point', 'ratio']),
    mercenary_res_all: makeSpec(['flat'], ['pct_point', 'ratio'], { allowNegative: true }),
    mercenary_life: makeSpec(['inc'], ['pct_point', 'ratio'], { allowNegative: true }),
    phys_dr: makeSpec(['flat', 'cap'], ['pct_point', 'ratio'], { allowNegative: true }),
    dodge: makeSpec(['flat', 'cap'], ['pct_point', 'ratio'], { allowNegative: true }),
    block: makeSpec(['flat', 'cap'], ['pct_point', 'ratio'], { allowNegative: true }),
    reflect_phys: makeSpec(['flat'], ['point']),
    life_on_hit: makeSpec(['flat'], ['point']),
    life_on_kill_pct: makeSpec(['flat'], ['pct_point', 'ratio']),
    attack_leech: makeSpec(['flat'], ['pct_point', 'ratio']),
    spell_leech: makeSpec(['flat'], ['pct_point', 'ratio']),
    cost_reduction: makeSpec(['flat', 'inc', 'cap'], ['pct_point', 'ratio'], { allowNegative: true }),
    pierce_chance: makeSpec(['flat', 'cap'], ['pct_point', 'ratio'], { allowNegative: true }),
    charge_retention: makeSpec(['flat', 'cap'], ['pct_point', 'ratio']),
    fury_gain: makeSpec(['inc'], ['pct_point', 'ratio']),
    heat_gain: makeSpec(['inc'], ['pct_point', 'ratio']),
    aura_effect: makeSpec(['inc'], ['pct_point', 'ratio']),
    field_duration: makeSpec(['inc'], ['pct_point', 'ratio']),
    trap_duration: makeSpec(['inc'], ['pct_point', 'ratio']),
    mark_duration: makeSpec(['inc'], ['pct_point', 'ratio']),
    ailment_duration: makeSpec(['inc'], ['pct_point', 'ratio']),
    bleed_chance: makeSpec(['flat'], ['pct_point', 'ratio']),
    ignite_chance: makeSpec(['flat'], ['pct_point', 'ratio']),
    poison_chance: makeSpec(['flat'], ['pct_point', 'ratio']),
    elem_trigger_chance: makeSpec(['flat'], ['pct_point', 'ratio']),
    hit_trigger_chance: makeSpec(['flat'], ['pct_point', 'ratio']),
    ward_on_paid_flat: makeSpec(['flat'], ['point']),
    chill_gain: makeSpec(['inc'], ['pct_point', 'ratio']),
    shock_duration: makeSpec(['inc'], ['pct_point', 'ratio']),
    arcane_mark_duration: makeSpec(['inc'], ['pct_point', 'ratio']),
    damage_sharing: makeSpec(['flat', 'cap'], ['pct_point', 'ratio']),
    mercenary_damage_sharing: makeSpec(['flat'], ['pct_point', 'ratio']),
    mana_shield_enable: makeSpec(['grant'], ['count']),

    // S4 Itemization specialized mechanics (CATALOG.md)
    ignore_equip_attr_req: makeSpec(['grant'], ['count']),
    cannot_be_frozen: makeSpec(['grant'], ['count']),
    indestructible: makeSpec(['grant'], ['count']),
    set_piece_req_minus_one: makeSpec(['grant'], ['count']),
    secondary_color_pierce: makeSpec(['flat'], ['pct_point', 'ratio']),
    highest_converted_elem_pierce: makeSpec(['flat'], ['pct_point', 'ratio']),
    wolf_cap: makeSpec(['grant', 'flat'], ['count'], { allowNegative: true }),
    bone_cap: makeSpec(['grant', 'flat'], ['count']),
    steady_heat_band_widen: makeSpec(['flat'], ['point'], { allowNegative: true }),
    steady_heat_extra_frame_delta: makeSpec(['flat'], ['frame'], { allowNegative: true }),
    life_paid_to_ward_ratio: makeSpec(['flat'], ['pct_point', 'ratio']),
    mana_paid_30_to_ward: makeSpec(['flat'], ['point']),
    ward_on_hit_taken: makeSpec(['flat'], ['point']),
    dual_element_hit_mana_on_root: makeSpec(['flat'], ['point']),
    out_of_combat_mana_regen_mult: makeSpec(['inc'], ['pct_point', 'ratio']),
    blink_away_after_T: makeSpec(['flat'], ['point']),
    hammer_period_delta_frames: makeSpec(['flat'], ['frame'], { allowNegative: true }),
    hammer_duration_delta_frames: makeSpec(['flat'], ['frame'], { allowNegative: true }),
    zero_charge_bonus_charge: makeSpec(['grant', 'flat'], ['count']),
    disable_leech: makeSpec(['grant'], ['count']),
    disable_return: makeSpec(['grant'], ['count']),
    disable_special_scatter: makeSpec(['grant'], ['count']),
    route_mechanic_mod: makeSpec(
      ['grant', 'flat', 'inc'],
      ['count', 'point', 'pct_point', 'ratio', 'frame'],
      { allowNegative: true, requiresRef: true }
    ),

    // Discrete counts, soft skill ranks & authorizations (Q8, Q40, Q45, Q47, Q54, Q57)
    pierce_count: makeSpec(['grant', 'flat'], ['count'], { allowNegative: true }),
    chain_count: makeSpec(['grant', 'flat'], ['count'], { allowNegative: true }),
    split_count: makeSpec(['grant', 'flat'], ['count'], { allowNegative: true }),
    projectile_count: makeSpec(['grant', 'flat'], ['count'], { allowNegative: true }),
    field_cap: makeSpec(['grant', 'flat'], ['count'], { allowNegative: true }),
    summon_cap: makeSpec(['grant', 'flat'], ['count'], { allowNegative: true }),
    sentry_cap: makeSpec(['grant', 'flat'], ['count'], { allowNegative: true }),
    soft_rank_P: makeSpec(['grant', 'flat'], ['count']),
    soft_rank_Q: makeSpec(['grant', 'flat'], ['count']),
    soft_rank_T: makeSpec(['grant', 'flat'], ['count']),
    soft_rank_U: makeSpec(['grant', 'flat'], ['count']),
    soft_rank_all: makeSpec(['grant', 'flat'], ['count']),
    authorize_thermal_shock: makeSpec(['grant'], ['count']),
    authorize_shatter: makeSpec(['grant'], ['count']),
    authorize_poison_burst: makeSpec(['grant'], ['count']),
    authorize_dot_leech: makeSpec(['grant'], ['count']),
    authorize_summon_leech_link: makeSpec(['grant'], ['count']),
    authorize_leech_to_ward: makeSpec(['grant'], ['count']),
    authorize_return: makeSpec(['grant'], ['count']),
    authorize_special_scatter: makeSpec(['grant'], ['count']),
    authorize_trigger_depth2: makeSpec(['grant'], ['count']),
    knockback_on_hit: makeSpec(['grant'], ['count']),

    // Triggers & replacements (all 11 hooks per COMBAT.md §投射物与事件预算)
    trigger_on_attack_cast: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_cast: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_hit: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_crit: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_kill: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_damaged: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_block: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_dodge: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_paid: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_detonate: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    trigger_on_summon_hit: makeSpec(['trigger'], ['pct_point', 'ratio'], { requiresRef: true }),
    replace_action_form: makeSpec(['replace'], ['count'], { requiresRef: true }),
    grant_skill_ref: makeSpec(['grant'], ['count'], { requiresRef: true }),
  };

  for (const el of ELEMENT_ORDER_V3) {
    map[`dmg_${el}`] = makeSpec(['inc', 'more'], ['pct_point', 'ratio'], { allowNegative: true });
    map[`flat_attack_${el}`] = makeSpec(['flat'], ['point']);
    map[`flat_spell_${el}`] = makeSpec(['flat'], ['point']);
    map[`flat_summon_${el}`] = makeSpec(['flat'], ['point']);
    map[`flat_trap_${el}`] = makeSpec(['flat'], ['point']);
    map[`flat_generic_${el}`] = makeSpec(['flat'], ['point']);
    map[`flat_innate_weapon_${el}`] = makeSpec(['flat'], ['point']);
    map[`res_${el}`] = makeSpec(['flat'], ['pct_point', 'ratio'], { allowNegative: true });
    map[`max_res_${el}`] = makeSpec(['cap', 'flat'], ['pct_point', 'ratio']);
    map[`pierce_${el}`] = makeSpec(['flat'], ['pct_point', 'ratio']);
    map[`enemy_lower_res_${el}`] = makeSpec(['flat'], ['pct_point', 'ratio']);
    map[`sunder_${el}`] = makeSpec(['grant'], ['count']);
  }

  return map;
})();

const ALLOWED_DEFINITION_KEYS = new Set([
  'id',
  'revision',
  'category',
  'displayName',
  'description',
  'tags',
  'effects',
  'sourceKeys',
  'baseMeta',
]);

const ALLOWED_EFFECT_KEYS = new Set([
  'id',
  'key',
  'scope',
  'op',
  'value',
  'unit',
  'condition',
  'group',
  'limit',
  'sourceId',
  'refId',
  'fromElement',
  'toElement',
  'matchTags',
  'icdFrames',
  'cooldownFrames',
]);

const ALLOWED_BASE_META_KEYS = new Set([
  'familyCode',
  'tier',
  'slotGroup',
  'weaponCategory',
  'basePhysDamage',
  'baseArmor',
  'baseFrames',
  'maxSockets',
  'minIlvl',
  'reqLevel',
  'reqAttr',
]);

const VALID_SLOT_GROUPS = new Set([
  'weapon_1h',
  'weapon_2h',
  'shield',
  'quiver',
  'caster_offhand',
  'armor',
  'helm',
  'ring',
  'amulet',
  'gloves',
  'boots',
  'belt',
]);

const VALID_REQ_ATTR_STATS = new Set(['str', 'dex', 'ene']);

export interface DefinitionValidationErrorV3 {
  path: string;
  code:
    | 'UNKNOWN_FIELD'
    | 'INVALID_ID'
    | 'DUPLICATE_ID'
    | 'NON_FINITE_NUMBER'
    | 'NEGATIVE_FORBIDDEN'
    | 'UNKNOWN_ENUM'
    | 'UNHANDLED_EFFECT_KEY'
    | 'ILLEGAL_COMBINATION'
    | 'MISSING_SOURCE'
    | 'DANGLING_REFERENCE'
    | 'CYCLIC_REFERENCE'
    | 'INVALID_CONDITION';
  message: string;
}

export class DefinitionLoadExceptionV3 extends Error {
  readonly errors: readonly DefinitionValidationErrorV3[];
  constructor(errors: readonly DefinitionValidationErrorV3[]) {
    super(
      `[V3 DefinitionLoader] Rejected ${errors.length} error(s): ` +
        errors.map(e => `${e.path} [${e.code}] ${e.message}`).join('; ')
    );
    this.name = 'DefinitionLoadExceptionV3';
    this.errors = errors;
  }
}

function validateConditionNode(
  node: unknown,
  path: string,
  depth: number,
  errors: DefinitionValidationErrorV3[]
): ConditionNodeV3 {
  if (depth > 8) {
    errors.push({
      path,
      code: 'INVALID_CONDITION',
      message: 'Condition AST exceeds maximum bounded depth of 8',
    });
    return { kind: 'always' };
  }
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    errors.push({
      path,
      code: 'INVALID_CONDITION',
      message: 'Condition must be a plain bounded enum AST object (scripts/functions forbidden)',
    });
    return { kind: 'always' };
  }
  const rec = node as Record<string, unknown>;
  for (const v of Object.values(rec)) {
    if (typeof v === 'function') {
      errors.push({
        path,
        code: 'INVALID_CONDITION',
        message: 'Executable functions/scripts are strictly forbidden in Condition AST',
      });
      return { kind: 'always' };
    }
  }

  const checkOnlyKeys = (allowed: string[]) => {
    const set = new Set(allowed);
    for (const k of Object.keys(rec)) {
      if (!set.has(k)) {
        errors.push({
          path: `${path}.${k}`,
          code: 'UNKNOWN_FIELD',
          message: `Unknown field "${k}" in condition kind "${String(rec.kind)}"`,
        });
      }
    }
  };

  switch (rec.kind) {
    case 'always':
      checkOnlyKeys(['kind']);
      return { kind: 'always' };
    case 'all':
    case 'any': {
      checkOnlyKeys(['kind', 'children']);
      if (!Array.isArray(rec.children) || rec.children.length === 0) {
        errors.push({
          path: `${path}.children`,
          code: 'INVALID_CONDITION',
          message: `"${rec.kind}" requires non-empty children array`,
        });
        return { kind: 'always' };
      }
      return {
        kind: rec.kind,
        children: rec.children.map((c, idx) =>
          validateConditionNode(c, `${path}.children[${idx}]`, depth + 1, errors)
        ),
      };
    }
    case 'not':
      checkOnlyKeys(['kind', 'child']);
      return {
        kind: 'not',
        child: validateConditionNode(rec.child, `${path}.child`, depth + 1, errors),
      };
    case 'has_tag':
      checkOnlyKeys(['kind', 'tag']);
      if (typeof rec.tag !== 'string' || !ASCII_ID_RE.test(rec.tag)) {
        errors.push({ path: `${path}.tag`, code: 'INVALID_CONDITION', message: 'Invalid ASCII tag' });
      }
      return { kind: 'has_tag', tag: String(rec.tag || '') };
    case 'hp_ratio_lte':
    case 'hp_ratio_gt': {
      checkOnlyKeys(['kind', 'threshold']);
      const th = rec.threshold;
      if (typeof th !== 'number' || !Number.isFinite(th) || th < 0 || th > 1) {
        errors.push({
          path: `${path}.threshold`,
          code: 'INVALID_CONDITION',
          message: 'HP ratio threshold must be finite in [0, 1]',
        });
      }
      return { kind: rec.kind, threshold: Number(th) || 0 };
    }
    case 'resource_gte': {
      checkOnlyKeys(['kind', 'resource', 'amount']);
      if (typeof rec.resource !== 'string' || !VALID_RESOURCES.has(rec.resource as ResourceKindV3)) {
        errors.push({
          path: `${path}.resource`,
          code: 'UNKNOWN_ENUM',
          message: `Unknown resource "${String(rec.resource)}"`,
        });
      }
      if (typeof rec.amount !== 'number' || !Number.isFinite(rec.amount) || rec.amount < 0) {
        errors.push({
          path: `${path}.amount`,
          code: 'NON_FINITE_NUMBER',
          message: 'Resource threshold must be a finite non-negative number',
        });
      }
      return {
        kind: 'resource_gte',
        resource: (rec.resource as ResourceKindV3) || 'mana',
        amount: Number(rec.amount) || 0,
      };
    }
    case 'enemy_count_gte': {
      checkOnlyKeys(['kind', 'count']);
      if (typeof rec.count !== 'number' || !Number.isInteger(rec.count) || rec.count < 1) {
        errors.push({
          path: `${path}.count`,
          code: 'INVALID_CONDITION',
          message: 'enemy_count_gte requires integer >= 1',
        });
      }
      return { kind: 'enemy_count_gte', count: Number(rec.count) || 1 };
    }
    case 'target_has_state': {
      checkOnlyKeys(['kind', 'state', 'minStacks']);
      if (typeof rec.state !== 'string' || !ASCII_ID_RE.test(rec.state)) {
        errors.push({ path: `${path}.state`, code: 'INVALID_CONDITION', message: 'Invalid state key' });
      }
      if (rec.minStacks !== undefined && (typeof rec.minStacks !== 'number' || !Number.isInteger(rec.minStacks) || rec.minStacks < 1)) {
        errors.push({ path: `${path}.minStacks`, code: 'INVALID_CONDITION', message: 'minStacks must be integer >= 1' });
      }
      return {
        kind: 'target_has_state',
        state: String(rec.state || ''),
        ...(rec.minStacks !== undefined ? { minStacks: Number(rec.minStacks) } : {}),
      };
    }
    case 'is_boss':
    case 'is_elite_or_boss':
      checkOnlyKeys(['kind', 'value']);
      if (typeof rec.value !== 'boolean') {
        errors.push({ path: `${path}.value`, code: 'INVALID_CONDITION', message: 'value must be boolean' });
      }
      return { kind: rec.kind, value: Boolean(rec.value) };
    case 'hand_is':
      checkOnlyKeys(['kind', 'hand']);
      if (rec.hand !== 'main' && rec.hand !== 'off') {
        errors.push({ path: `${path}.hand`, code: 'UNKNOWN_ENUM', message: 'hand must be "main" or "off"' });
      }
      return { kind: 'hand_is', hand: rec.hand === 'off' ? 'off' : 'main' };
    case 'weapon_family_in':
      checkOnlyKeys(['kind', 'families']);
      if (!Array.isArray(rec.families) || rec.families.length === 0 || rec.families.some(f => typeof f !== 'string' || !ASCII_ID_RE.test(f))) {
        errors.push({ path: `${path}.families`, code: 'INVALID_CONDITION', message: 'families must be non-empty ASCII array' });
      }
      return { kind: 'weapon_family_in', families: Array.isArray(rec.families) ? rec.families.map(String) : [] };
    case 'route_is':
      checkOnlyKeys(['kind', 'routeKey']);
      if (typeof rec.routeKey !== 'string' || !ASCII_ID_RE.test(rec.routeKey)) {
        errors.push({ path: `${path}.routeKey`, code: 'INVALID_CONDITION', message: 'Invalid routeKey' });
      }
      return { kind: 'route_is', routeKey: String(rec.routeKey || '') };
    case 'node_is':
      checkOnlyKeys(['kind', 'choice']);
      if (rec.choice !== 'L' && rec.choice !== 'R') {
        errors.push({ path: `${path}.choice`, code: 'UNKNOWN_ENUM', message: 'choice must be "L" or "R"' });
      }
      return { kind: 'node_is', choice: rec.choice === 'R' ? 'R' : 'L' };
    default:
      errors.push({
        path: `${path}.kind`,
        code: 'UNKNOWN_ENUM',
        message: `Unknown condition kind "${String(rec.kind)}"`,
      });
      return { kind: 'always' };
  }
}

export interface ConditionEvalContextV3 {
  tags: ReadonlySet<string>;
  hpRatio: number;
  resources: Partial<Record<ResourceKindV3, number>>;
  enemyCount: number;
  targetStates: Readonly<Record<string, number>>;
  isBoss: boolean;
  isElite: boolean;
  activeHand: 'main' | 'off';
  activeWeaponFamily: string | null;
  routeKey: string;
  mutexNode: 'none' | 'L' | 'R';
}

export function evaluateConditionTreeV3(node: ConditionNodeV3, ctx: ConditionEvalContextV3): boolean {
  switch (node.kind) {
    case 'always':
      return true;
    case 'all':
      return node.children.every(c => evaluateConditionTreeV3(c, ctx));
    case 'any':
      return node.children.some(c => evaluateConditionTreeV3(c, ctx));
    case 'not':
      return !evaluateConditionTreeV3(node.child, ctx);
    case 'has_tag':
      return ctx.tags.has(node.tag);
    case 'hp_ratio_lte':
      return ctx.hpRatio <= node.threshold + 1e-12;
    case 'hp_ratio_gt':
      return ctx.hpRatio > node.threshold + 1e-12;
    case 'resource_gte':
      return (ctx.resources[node.resource] ?? 0) >= node.amount - 1e-12;
    case 'enemy_count_gte':
      return ctx.enemyCount >= node.count;
    case 'target_has_state':
      return (ctx.targetStates[node.state] ?? 0) >= (node.minStacks ?? 1);
    case 'is_boss':
      return ctx.isBoss === node.value;
    case 'is_elite_or_boss':
      return (ctx.isBoss || ctx.isElite) === node.value;
    case 'hand_is':
      return ctx.activeHand === node.hand;
    case 'weapon_family_in':
      return ctx.activeWeaponFamily !== null && node.families.includes(ctx.activeWeaponFamily);
    case 'route_is':
      return ctx.routeKey === node.routeKey;
    case 'node_is':
      return ctx.mutexNode === node.choice;
  }
}

export interface DefinitionRegistryV3 {
  readonly contentRev: string;
  /** Functional digest excluding localized displayName / description */
  readonly contentDigestSha256: string;
  readonly byId: ReadonlyMap<string, NormalizedDefinitionV3>;
  readonly orderedIds: readonly string[];
}

export function validateAndCompileDefinitionsV3(
  rawDefinitions: readonly unknown[],
  contentRev = 'v3.s1.r1'
): DefinitionRegistryV3 {
  const errors: DefinitionValidationErrorV3[] = [];
  if (!Array.isArray(rawDefinitions)) {
    throw new DefinitionLoadExceptionV3([
      { path: 'definitions', code: 'UNKNOWN_FIELD', message: 'definitions must be an array' },
    ]);
  }

  const seenDefIds = new Set<string>();
  const seenEffectIds = new Set<string>();
  const normalizedDefs: NormalizedDefinitionV3[] = [];
  const origEffectIndexById = new Map<string, number>();

  for (let dIdx = 0; dIdx < rawDefinitions.length; dIdx++) {
    const dPath = `definitions[${dIdx}]`;
    const rawDef = rawDefinitions[dIdx];
    if (!rawDef || typeof rawDef !== 'object' || Array.isArray(rawDef)) {
      errors.push({ path: dPath, code: 'UNKNOWN_FIELD', message: 'Definition must be a plain object' });
      continue;
    }
    const defRec = rawDef as Record<string, unknown>;
    for (const k of Object.keys(defRec)) {
      if (!ALLOWED_DEFINITION_KEYS.has(k)) {
        errors.push({
          path: `${dPath}.${k}`,
          code: 'UNKNOWN_FIELD',
          message: `Unknown field "${k}" on Definition`,
        });
      }
    }

    const defId = typeof defRec.id === 'string' ? defRec.id : '';
    if (!defId || !ASCII_ID_RE.test(defId)) {
      errors.push({
        path: `${dPath}.id`,
        code: 'INVALID_ID',
        message: `Definition id must be non-empty ASCII matching ^[a-zA-Z0-9_.:-]+$, got "${String(defRec.id)}"`,
      });
    } else if (seenDefIds.has(defId)) {
      errors.push({
        path: `${dPath}.id`,
        code: 'DUPLICATE_ID',
        message: `Duplicate definition id "${defId}"`,
      });
    } else {
      seenDefIds.add(defId);
    }

    const revision = defRec.revision;
    if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 1) {
      errors.push({
        path: `${dPath}.revision`,
        code: 'NON_FINITE_NUMBER',
        message: `revision must be positive integer, got ${String(revision)}`,
      });
    }

    const category: DefinitionCategoryV3 =
      defRec.category === undefined
        ? 'affix'
        : (defRec.category as DefinitionCategoryV3);
    if (!VALID_CATEGORIES.has(category)) {
      errors.push({
        path: `${dPath}.category`,
        code: 'UNKNOWN_ENUM',
        message: `Unknown definition category "${String(defRec.category)}"`,
      });
    }

    if (!Array.isArray(defRec.tags) || defRec.tags.some(t => typeof t !== 'string' || !ASCII_ID_RE.test(t))) {
      errors.push({
        path: `${dPath}.tags`,
        code: 'INVALID_ID',
        message: 'tags must be an array of ASCII tag identifiers',
      });
    }

    if (
      !Array.isArray(defRec.sourceKeys) ||
      defRec.sourceKeys.length === 0 ||
      defRec.sourceKeys.some(s => typeof s !== 'string' || !ASCII_ID_RE.test(s))
    ) {
      errors.push({
        path: `${dPath}.sourceKeys`,
        code: 'MISSING_SOURCE',
        message: 'sourceKeys must be a non-empty array of ASCII provenance keys',
      });
    }

    let baseMeta: BaseEquipMetaV3 | null = null;
    if (defRec.baseMeta !== undefined) {
      if (!defRec.baseMeta || typeof defRec.baseMeta !== 'object' || Array.isArray(defRec.baseMeta)) {
        errors.push({ path: `${dPath}.baseMeta`, code: 'UNKNOWN_FIELD', message: 'baseMeta must be an object' });
      } else {
        const bm = defRec.baseMeta as Record<string, unknown>;
        for (const bk of Object.keys(bm)) {
          if (!ALLOWED_BASE_META_KEYS.has(bk)) {
            errors.push({
              path: `${dPath}.baseMeta.${bk}`,
              code: 'UNKNOWN_FIELD',
              message: `Unknown field "${bk}" on baseMeta`,
            });
          }
        }
        if (bm.basePhysDamage !== undefined && (typeof bm.basePhysDamage !== 'number' || !Number.isFinite(bm.basePhysDamage) || bm.basePhysDamage < 0)) {
          errors.push({
            path: `${dPath}.baseMeta.basePhysDamage`,
            code: 'NEGATIVE_FORBIDDEN',
            message: 'basePhysDamage must be finite and >= 0',
          });
        }
        if (bm.baseArmor !== undefined && (typeof bm.baseArmor !== 'number' || !Number.isFinite(bm.baseArmor) || bm.baseArmor < 0)) {
          errors.push({
            path: `${dPath}.baseMeta.baseArmor`,
            code: 'NEGATIVE_FORBIDDEN',
            message: 'baseArmor must be finite and >= 0',
          });
        }
        if (bm.baseFrames !== undefined && (typeof bm.baseFrames !== 'number' || !Number.isInteger(bm.baseFrames) || bm.baseFrames < 0)) {
          errors.push({
            path: `${dPath}.baseMeta.baseFrames`,
            code: 'NEGATIVE_FORBIDDEN',
            message: 'baseFrames must be integer >= 0',
          });
        }
        if (typeof bm.familyCode !== 'string' || !ASCII_ID_RE.test(bm.familyCode)) {
          errors.push({ path: `${dPath}.baseMeta.familyCode`, code: 'INVALID_ID', message: 'familyCode must be non-empty ASCII' });
        }
        if (bm.tier !== 1 && bm.tier !== 2 && bm.tier !== 3) {
          errors.push({ path: `${dPath}.baseMeta.tier`, code: 'UNKNOWN_ENUM', message: 'tier must be 1, 2, or 3' });
        }
        if (typeof bm.slotGroup !== 'string' || !VALID_SLOT_GROUPS.has(bm.slotGroup)) {
          errors.push({ path: `${dPath}.baseMeta.slotGroup`, code: 'UNKNOWN_ENUM', message: `Invalid slotGroup "${String(bm.slotGroup)}"` });
        }
        if (typeof bm.maxSockets !== 'number' || !Number.isInteger(bm.maxSockets) || bm.maxSockets < 0 || bm.maxSockets > 6) {
          errors.push({ path: `${dPath}.baseMeta.maxSockets`, code: 'NEGATIVE_FORBIDDEN', message: 'maxSockets must be integer in 0..6' });
        }
        if (bm.minIlvl !== undefined && (typeof bm.minIlvl !== 'number' || !Number.isInteger(bm.minIlvl) || bm.minIlvl < 1 || bm.minIlvl > 99)) {
          errors.push({ path: `${dPath}.baseMeta.minIlvl`, code: 'ILLEGAL_COMBINATION', message: 'minIlvl must be integer in 1..99' });
        }
        if (typeof bm.reqLevel !== 'number' || !Number.isInteger(bm.reqLevel) || bm.reqLevel < 1 || bm.reqLevel > 99) {
          errors.push({ path: `${dPath}.baseMeta.reqLevel`, code: 'ILLEGAL_COMBINATION', message: 'reqLevel must be integer in 1..99' });
        }
        if (bm.reqAttr !== undefined) {
          const ra = bm.reqAttr as Record<string, unknown>;
          if (
            !ra ||
            typeof ra !== 'object' ||
            Array.isArray(ra) ||
            typeof ra.stat !== 'string' ||
            !VALID_REQ_ATTR_STATS.has(ra.stat) ||
            typeof ra.value !== 'number' ||
            !Number.isFinite(ra.value) ||
            ra.value < 0
          ) {
            errors.push({
              path: `${dPath}.baseMeta.reqAttr`,
              code: 'ILLEGAL_COMBINATION',
              message: 'reqAttr must be { stat: "str"|"dex"|"ene", value >= 0 }',
            });
          }
        }
        baseMeta = defRec.baseMeta as BaseEquipMetaV3;
      }
    }

    const normEffects: NormalizedEffectV3[] = [];
    if (!Array.isArray(defRec.effects)) {
      errors.push({ path: `${dPath}.effects`, code: 'UNKNOWN_FIELD', message: 'effects must be an array' });
    } else {
      for (let eIdx = 0; eIdx < defRec.effects.length; eIdx++) {
        const ePath = `${dPath}.effects[${eIdx}]`;
        const rawEff = defRec.effects[eIdx];
        if (!rawEff || typeof rawEff !== 'object' || Array.isArray(rawEff)) {
          errors.push({ path: ePath, code: 'UNKNOWN_FIELD', message: 'Effect must be a plain object' });
          continue;
        }
        const eff = rawEff as Record<string, unknown>;
        for (const ek of Object.keys(eff)) {
          if (!ALLOWED_EFFECT_KEYS.has(ek)) {
            errors.push({
              path: `${ePath}.${ek}`,
              code: 'UNKNOWN_FIELD',
              message: `Unknown field "${ek}" on Effect`,
            });
          }
        }

        const effId = typeof eff.id === 'string' ? eff.id : '';
        if (!effId || !ASCII_ID_RE.test(effId)) {
          errors.push({
            path: `${ePath}.id`,
            code: 'INVALID_ID',
            message: `Effect id must be non-empty ASCII, got "${String(eff.id)}"`,
          });
        } else if (seenEffectIds.has(effId)) {
          errors.push({
            path: `${ePath}.id`,
            code: 'DUPLICATE_ID',
            message: `Duplicate effect id "${effId}"`,
          });
        } else {
          seenEffectIds.add(effId);
          origEffectIndexById.set(effId, eIdx);
        }

        const sourceId = typeof eff.sourceId === 'string' ? eff.sourceId : '';
        if (!sourceId || !ASCII_ID_RE.test(sourceId)) {
          errors.push({
            path: `${ePath}.sourceId`,
            code: 'MISSING_SOURCE',
            message: 'Effect sourceId must be non-empty ASCII',
          });
        }

        const op = eff.op as EffectOpV3;
        if (!VALID_OPS.has(op)) {
          errors.push({
            path: `${ePath}.op`,
            code: 'UNKNOWN_ENUM',
            message: `Invalid op "${String(eff.op)}"`,
          });
        }

        const unit = eff.unit as EffectUnitV3;
        if (!VALID_UNITS.has(unit)) {
          errors.push({
            path: `${ePath}.unit`,
            code: 'UNKNOWN_ENUM',
            message: `Invalid unit "${String(eff.unit)}"`,
          });
        }

        const scope = eff.scope as EffectScopeV3;
        if (!VALID_SCOPES.has(scope)) {
          errors.push({
            path: `${ePath}.scope`,
            code: 'UNKNOWN_ENUM',
            message: `Invalid scope "${String(eff.scope)}"`,
          });
        }

        const key = typeof eff.key === 'string' ? eff.key : '';
        const handler = REGISTERED_EFFECT_KEYS_V3[key];
        if (!handler) {
          errors.push({
            path: `${ePath}.key`,
            code: 'UNHANDLED_EFFECT_KEY',
            message: `No registered V3 handler for effect key "${key}"`,
          });
        } else {
          if (VALID_OPS.has(op) && !handler.allowedOps.has(op)) {
            errors.push({
              path: `${ePath}.op`,
              code: 'ILLEGAL_COMBINATION',
              message: `Effect key "${key}" does not allow op "${op}"`,
            });
          }
          if (VALID_UNITS.has(unit) && !handler.allowedUnits.has(unit)) {
            errors.push({
              path: `${ePath}.unit`,
              code: 'ILLEGAL_COMBINATION',
              message: `Effect key "${key}" does not allow unit "${unit}"`,
            });
          }
        }

        const val = eff.value;
        if (typeof val !== 'number' || !Number.isFinite(val)) {
          errors.push({
            path: `${ePath}.value`,
            code: 'NON_FINITE_NUMBER',
            message: `Effect value must be finite number, got ${String(val)}`,
          });
        } else if (val < 0 && !(handler && handler.allowNegative)) {
          errors.push({
            path: `${ePath}.value`,
            code: 'NEGATIVE_FORBIDDEN',
            message: `Negative value (${val}) is forbidden for effect key "${key}"`,
          });
        }

        if (op === 'more' && (typeof eff.group !== 'string' || !ASCII_ID_RE.test(eff.group))) {
          errors.push({
            path: `${ePath}.group`,
            code: 'ILLEGAL_COMBINATION',
            message: 'Explicit "more" effects must declare an explicit ASCII mechanism group',
          });
        }

        if (eff.icdFrames !== undefined) {
          if (typeof eff.icdFrames !== 'number' || !Number.isFinite(eff.icdFrames) || eff.icdFrames < 0) {
            errors.push({
              path: `${ePath}.icdFrames`,
              code: 'NEGATIVE_FORBIDDEN',
              message: `icdFrames must be finite and >= 0, got ${String(eff.icdFrames)}`,
            });
          }
        }

        if (eff.cooldownFrames !== undefined) {
          if (typeof eff.cooldownFrames !== 'number' || !Number.isFinite(eff.cooldownFrames) || eff.cooldownFrames < 0) {
            errors.push({
              path: `${ePath}.cooldownFrames`,
              code: 'NEGATIVE_FORBIDDEN',
              message: `cooldownFrames must be finite and >= 0, got ${String(eff.cooldownFrames)}`,
            });
          }
        }

        if (eff.limit !== undefined) {
          if (typeof eff.limit !== 'number' || !Number.isFinite(eff.limit) || eff.limit < 0) {
            errors.push({
              path: `${ePath}.limit`,
              code: 'NEGATIVE_FORBIDDEN',
              message: `limit must be finite and >= 0, got ${String(eff.limit)}`,
            });
          }
        }

        let fromElem: ElementV3 | null = null;
        let toElem: ElementV3 | null = null;
        if (handler?.requiresConversionElements || op === 'convert') {
          if (typeof eff.fromElement !== 'string' || !VALID_ELEMENTS.has(eff.fromElement as ElementV3)) {
            errors.push({
              path: `${ePath}.fromElement`,
              code: 'ILLEGAL_COMBINATION',
              message: 'convert effect requires valid fromElement',
            });
          } else {
            fromElem = eff.fromElement as ElementV3;
          }
          if (typeof eff.toElement !== 'string' || !VALID_ELEMENTS.has(eff.toElement as ElementV3)) {
            errors.push({
              path: `${ePath}.toElement`,
              code: 'ILLEGAL_COMBINATION',
              message: 'convert effect requires valid toElement',
            });
          } else {
            toElem = eff.toElement as ElementV3;
          }
        }

        let refId: string | null = null;
        if (eff.refId !== undefined) {
          if (typeof eff.refId !== 'string' || !ASCII_ID_RE.test(eff.refId)) {
            errors.push({
              path: `${ePath}.refId`,
              code: 'INVALID_ID',
              message: `refId must be valid ASCII identifier, got "${String(eff.refId)}"`,
            });
          } else {
            refId = eff.refId;
          }
        } else if (handler?.requiresRef) {
          errors.push({
            path: `${ePath}.refId`,
            code: 'ILLEGAL_COMBINATION',
            message: `Effect key "${key}" requires refId`,
          });
        }

        const matchTags: string[] = [];
        if (eff.matchTags !== undefined) {
          if (!Array.isArray(eff.matchTags) || eff.matchTags.some(t => typeof t !== 'string' || !ASCII_ID_RE.test(t))) {
            errors.push({
              path: `${ePath}.matchTags`,
              code: 'INVALID_ID',
              message: 'matchTags must be an array of ASCII tag identifiers',
            });
          } else {
            matchTags.push(...eff.matchTags.map(String));
          }
        }

        const condition =
          eff.condition !== undefined
            ? validateConditionNode(eff.condition, `${ePath}.condition`, 0, errors)
            : ({ kind: 'always' } as const);

        const rawNumeric = typeof val === 'number' && Number.isFinite(val) ? val : 0;
        /** Divide percentage points by 100 ONCE on kernel ingestion (ARCHITECTURE.md §契约) */
        const normalizedValue = unit === 'pct_point' ? rawNumeric / 100 : rawNumeric;

        normEffects.push({
          id: effId,
          key,
          scope,
          op,
          rawValue: rawNumeric,
          normalizedValue,
          unit,
          condition,
          group: typeof eff.group === 'string' && eff.group ? eff.group : 'default',
          limit: typeof eff.limit === 'number' && Number.isFinite(eff.limit) ? eff.limit : null,
          sourceId,
          refId,
          fromElement: fromElem,
          toElement: toElem,
          matchTags,
          icdFrames: typeof eff.icdFrames === 'number' ? eff.icdFrames : null,
          cooldownFrames: typeof eff.cooldownFrames === 'number' ? eff.cooldownFrames : null,
        });
      }
    }

    normEffects.sort((a, b) => {
      const sCmp = compareCodePointsV3(a.sourceId, b.sourceId);
      return sCmp !== 0 ? sCmp : compareCodePointsV3(a.id, b.id);
    });

    normalizedDefs.push({
      id: defId,
      revision: typeof revision === 'number' ? revision : 1,
      category,
      displayName: typeof defRec.displayName === 'string' ? defRec.displayName : defId,
      description: typeof defRec.description === 'string' ? defRec.description : '',
      tags: Array.isArray(defRec.tags) ? [...defRec.tags].map(String).sort(compareCodePointsV3) : [],
      effects: normEffects,
      sourceKeys: Array.isArray(defRec.sourceKeys)
        ? [...defRec.sourceKeys].map(String).sort(compareCodePointsV3)
        : [],
      baseMeta,
    });
  }

  // Second pass: Dangling reference & Directed Cycle (`A -> B -> A`) detection
  const defIndexMap = new Map<string, { def: NormalizedDefinitionV3; idx: number }>();
  normalizedDefs.forEach((def, idx) => {
    if (def.id) defIndexMap.set(def.id, { def, idx });
  });

  const adj = new Map<string, Array<{ targetId: string; path: string }>>();
  normalizedDefs.forEach((def, dIdx) => {
    const edges: Array<{ targetId: string; path: string }> = [];
    def.effects.forEach((eff, eIdx) => {
      if (eff.refId) {
        const origIdx = origEffectIndexById.get(eff.id) ?? eIdx;
        const path = `definitions[${dIdx}].effects[${origIdx}].refId`;
        if (!defIndexMap.has(eff.refId)) {
          errors.push({
            path,
            code: 'DANGLING_REFERENCE',
            message: `Definition "${def.id}" references unknown definition "${eff.refId}"`,
          });
        } else {
          edges.push({ targetId: eff.refId, path });
        }
      }
    });
    adj.set(def.id, edges);
  });

  // 3-color DFS cycle check
  const color = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  const stack: string[] = [];

  function dfs(u: string) {
    color.set(u, 1);
    stack.push(u);
    for (const edge of adj.get(u) || []) {
      const c = color.get(edge.targetId) ?? 0;
      if (c === 1) {
        const cycleStart = stack.indexOf(edge.targetId);
        const cycleChain = [...stack.slice(cycleStart), edge.targetId].join(' -> ');
        errors.push({
          path: edge.path,
          code: 'CYCLIC_REFERENCE',
          message: `Cyclic definition reference detected: ${cycleChain}`,
        });
      } else if (c === 0) {
        dfs(edge.targetId);
      }
    }
    stack.pop();
    color.set(u, 2);
  }

  for (const def of normalizedDefs) {
    if ((color.get(def.id) ?? 0) === 0) {
      dfs(def.id);
    }
  }

  if (errors.length > 0) {
    throw new DefinitionLoadExceptionV3(errors);
  }

  normalizedDefs.sort((a, b) => compareCodePointsV3(a.id, b.id));
  const byId = new Map<string, NormalizedDefinitionV3>();
  const orderedIds: string[] = [];
  const functionalProjection = normalizedDefs.map(d => {
    byId.set(d.id, d);
    orderedIds.push(d.id);
    // Explicitly strip localized displayName & description from functional content digest
    return {
      id: d.id,
      revision: d.revision,
      category: d.category,
      tags: d.tags,
      effects: d.effects,
      sourceKeys: d.sourceKeys,
      baseMeta: d.baseMeta,
    };
  });

  const contentDigestSha256 = sha256HexV3(
    canonicalizeJsonV3({ contentRev, definitions: functionalProjection })
  );

  return {
    contentRev,
    contentDigestSha256,
    byId,
    orderedIds,
  };
}
