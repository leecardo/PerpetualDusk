/**
 * Headless Mutable Simulation State Container (`src/core-sim/state.ts`)
 * Pure in-memory state — subscribed to unidirectionally via `coreSimStore.getSnapshot()`.
 */
import type { ItemEntity } from './types';

export const Game: { equipped: Record<string, ItemEntity | null>; [key: string]: any } = {
  paused: false,
  speedMult: 1, // 1x(40ms), 2x(20ms), 5x(8ms)
  playersCount: 1, // 1 | 3 | 5 | 8 (/players N 单机多人难度模拟)
  invSearchQuery: '',
  invSortMode: 'slot_category', // 'tier_quality' | 'slot_category' | 'build_fit' | 'base_sockets' | 'ilvl_desc'
  autoSortOnDeposit: true,
  invGroupHeaders: true,
  timerId: null,
  activeTab: 'battle',
  inventoryTab: 'bag', // 'bag' | 'stash'
  workshopTab: 'runeword', // 'runeword' | 'fp' | 'corrupt'
  selectedItemUid: null,
  wsSelectedHostUid: null,

  sunderEnabled: true,
  filter: {
    ignoreWhite: true,
    autoStashValuableBases: true,
    salvageMagic: false,
    salvageLowRare: false
  },

  atlasPoints: 3,
  atlasRanks: { at_tz_surge: 1, at_rune_echo: 0, at_worldstone: 1, at_pack_size: 0 },

  drawer: {
    runes: {
      rune_06_ith: 2,
      rune_07_tal: 4,
      rune_08_ral: 3,
      rune_09_ort: 4,
      rune_10_thul: 3,
      rune_11_amn: 3,
      rune_12_sol: 2,
      rune_15_hel: 3,
      rune_23_mal: 1,
      rune_24_ist: 1,
      rune_30_ber: 1,
      rune_31_jah: 1,
      rune_32_cham: 1,
      rune_33_zod: 1
    },
    jewels: {
      jwl_rainbow_facet: 2,
      jwl_ruby_fervor: 2,
      jwl_scintillating: 2,
      jwl_primal_pack: 1
    },
    materials: {
      gold: 185000,
      arcane_dust: 48,
      blacksmith_shard: 18,
      worldstone_shard: 4,
      eternal_ember: 2
    }
  },

  grail: {
    uniques: new Set(['uniq_oculus', 'uniq_vipermagi']),
    sets: new Set(),
    runewords: new Set(['rw_infinity']),
    runes: new Set(['rune_07_tal', 'rune_09_ort', 'rune_10_thul', 'rune_11_amn', 'rune_15_hel', 'rune_30_ber'])
  },

  mercType: 'act2_desert', // 'act1_rogue' | 'act2_desert' | 'act3_ironwolf' | 'act5_barbarian'
  mercAura: 'holy_freeze',
  activeWeaponSet: 1, // 1 = 主战套装I, 2 = 副手战术/CTA战吼套装II
  equipped: {
    weapon: null,
    helm: null,
    armor: null,
    shield: null,
    alt_weapon: null,
    alt_shield: null,
    amulet: null,
    belt_eq: null,
    gloves: null,
    boots: null,
    ring: null,
    ring_2: null,
    merc_weapon: null,
    merc_helm: null,
    merc_armor: null
  },

  bag: [],
  stash: [],

  gambits: [
    { id: 'g_evac', label: '绝境保命回城 (HP低于阈值且大紫与超红耗尽)', enabled: true, threshold: 25, kind: 'evacuate' },
    { id: 'g_rejuv', label: '先驱濒危秒喝腰带药水', enabled: true, threshold: 42, kind: 'self_heal', lastTick: -99 },
    { id: 'g_mana', label: '先驱法力低于阈值% (防燃蓝断档) → 瞬饮腰带超蓝药水', enabled: true, threshold: 32, kind: 'self_mana', lastTick: -99 },
    { id: 'g_tele_leash', label: '随从遇险遭集火读条时 → 优先【相位牵引(TP救随从)】断锁省药水', enabled: true, threshold: 52, kind: 'merc_leash', lastTick: -99 },
    { id: 'g_merc', label: '契约随从残血自动喂药 (Shift+药水)', enabled: true, threshold: 38, kind: 'merc_heal', lastTick: -99 },
    { id: 'g_lr', label: '目标仍处于电免时 → 切副手放【降低抵抗】诅咒 (-41%全抗)', enabled: true, threshold: 0, kind: 'curse_lr', lastTick: -99 },
    { id: 'g_static', label: '精英血量高于阈值时 → 施放【静电立场】削血25% (地狱下限50%)', enabled: true, threshold: 55, kind: 'static_field' },
    { id: 'g_cl', label: '存活敌人数 ≥ 2 时 → 施放【连锁闪电】群体清场', enabled: true, threshold: 2, kind: 'chain_light' },
    { id: 'g_bolt', label: '单体目标 → 施放高伤【闪电束】点杀', enabled: true, threshold: 0, kind: 'light_bolt' }
  ],

  mapNodes: [],
  currentNodeIndex: 0,

  combat: {
    tick: 0,
    heroChillTicks: 0,
    ethWepWearAcc: 0,
    ethArmWearAcc: 0,
    belt: { rejuv: 4, heal: 4, mana: 4 },
    hero: { hp: 1480, maxHp: 1480, mana: 960, maxMana: 960, state: 'idle', skillName: '待命', elapsed: 0, actionF: 7, totalF: 12, fhrLeft: 0 },
    merc: { hp: 2700, maxHp: 2700, state: 'idle', skillName: '双连戳刺', elapsed: 0, actionF: 5, totalF: 11, fhrLeft: 0 },
    enemies: [],
    logs: [],
    recentDmgWindow: []
  }
};

