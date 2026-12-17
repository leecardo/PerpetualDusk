import type { CombatDisplayV42, OfflinePlanV42, TransactionReceiptV42, WaveV42, WaypointV42 } from '../../src/core-sim/v4/contracts/index.js';

// 01 §1.2: one example, not a second catalog. Times and transaction IDs are synthetic.
export const waypoint = {
  waypointId: 'wp_a1_crypt', act: 1, label: '先祖密林·王室墓穴', stageKey: 'stage_a1_catacombs',
  levels: { normal: 9, nightmare: 37, hell: 68 }, noImmuneElements: ['fire', 'magic'],
  monsterIds: ['a1_plague_ghoul', 'a1_abbey_hexer'],
} as const satisfies WaypointV42;

const source = { sourceKind: 'waypoint', waypointId: waypoint.waypointId, miDropMult: 1, wsBonusMult: 1 } as const;
const node = { nodeId: waypoint.waypointId, difficulty: 'hell', tormentTier: 0 } as const;
export const wave = {
  ...node, waveId: 'crypt:3:5', waveNumber: 5, isFinalWave: true, areaLevel: waypoint.levels.hell, isTz: false,
  lootContextV42: {
    ...source, namedMiCatalogIds: ['v41_mi_2A_cryptlord_wand', 'v41_mi_8C_totem_amulet'],
    specialtyBias: { relicWeightMult: 2, relicFilter: 'small_only' },
  },
} as const satisfies WaveV42;

export const display = {
  waveId: wave.waveId, stageKey: waypoint.stageKey,
  units: [
    { id: 'u1', monsterId: waypoint.monsterIds[0], spriteKey: 'mob_dot_inflictor', isNamedMiElite: true, name: '墓穴领主' },
    { id: 'u2', monsterId: waypoint.monsterIds[1], spriteKey: 'mob_hexer_curser', isNamedMiElite: true, name: '图腾守卫' },
  ],
} as const satisfies CombatDisplayV42;

export const receipt = {
  transactionId: 'hero:crypt:3:clear:5', payloadHash: 'fixture:crypt:3:5', accountId: 'fixture', domain: 'normal',
  slotId: 'v41_normal_slot_1', characterId: 'hero', runOrBatchId: 'crypt:3', phase: 'clear', sequence: 5,
  hostRevision: 16, v41Revision: 19, status: 'committed',
} as const satisfies TransactionReceiptV42;

export const offlinePlan = {
  characterId: receipt.characterId, batchId: 'offline:1', nextWaveNumber: 1, heroLevel: 70,
  areaLevel: wave.areaLevel, isTz: false,
  samples: [125, 135, 162, 190, 232].map((elapsedFrames, i) => ({
    ...node, source, waveId: `crypt:3:${i + 1}`, waveNumber: i + 1, elapsedFrames,
    characterId: receipt.characterId, buildFingerprint: 'build:1',
  })),
  rngStart: { combatHitAndCrit: 2011659911, triggerAndProc: 3217523820, lootAndForge: 1436534731, encounterSpawn: 213868128 },
} as const satisfies OfflinePlanV42;
