import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const CHECKPOINTS_H = [1, 4, 8, 24, 72, 168];

function parseCliArgs(argv) {
  const get = (flag, def) => {
    const idx = argv.indexOf(flag);
    return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : def;
  };
  const seeds = Math.max(1, Number(get('--seeds', '3')) || 3);
  const maxHours = Math.max(1, Number(get('--hours', '168')) || 168);
  const rawM = get('--masteries', '');
  const masteries = rawM ? rawM.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const json = argv.includes('--json');
  return { seeds, maxHours, masteries, json };
}

function stageForSec(sec) {
  const h = sec / 3600;
  // Includes wave clear ticks + camp gap + ~3% death/retry overhead
  if (h < 4) return { diff: 'normal', alvl: Math.min(34, 12 + Math.floor(h * 6)), waveSec: 4.0, mf: 15 };
  if (h < 12) return { diff: 'nightmare', alvl: Math.min(56, 40 + Math.floor((h - 4) * 2.5)), waveSec: 3.2, mf: 45 };
  if (h < 48) return { diff: 'hell', alvl: Math.min(85, 70 + Math.floor((h - 12) * 0.6)), waveSec: 2.8, mf: 95 };
  return { diff: 'torment', alvl: 95, waveSec: 2.6, mf: 140 };
}

function pct(arr, p) {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.max(0, Math.min(s.length - 1, Math.ceil(s.length * p) - 1))];
}

function runOneMasterySeed(m, mid, seed, maxHours, ownUniqIds, ownSetIds) {
  let rng = m.createRngStreamsV4(seed);
  let lootProgress = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const seenU = new Set(), seenS = new Set(), ownSetGot = new Set();
  const maxSec = maxHours * 3600;
  const cpSet = CHECKPOINTS_H.filter((h) => h <= maxHours);
  const cpMetrics = {};
  let nextCpIdx = 0;
  let sec = 0, waveNum = 0, seq = 0, bagCount = 0;
  let firstCoreU = Infinity, set2H = Infinity, set3H = Infinity;
  let equips = 0, uniqs = 0, sets = 0, dupU = 0, dupS = 0, ownU = 0, ownS = 0;
  let gold = 0, dust = 0, shards = 0, runes = 0, highRunes = 0, gems = 0, embers = 0;

  const snapCp = (h) => {
    cpMetrics[h] = {
      equips, uniqs, sets, ownU, ownSetCnt: ownSetGot.size,
      goldPerH: Math.round(gold / h), dustPerH: Math.round(dust / h),
      shardsPerH: Number((shards / h).toFixed(1)), highRunes, embers,
    };
  };

  while (sec < maxSec) {
    const st = stageForSec(sec);
    waveNum++;
    const isBoss = waveNum % 5 === 0;
    const dRoll = m.drawUint32V4(rng, 'lootAndForge');
    rng = dRoll.streams;
    const ctx = { sourceKind: 'waypoint', waypointId: 'wp_a4_river', tormentTier: st.diff === 'torment' ? 2 : 0, wsBonusMult: st.diff === 'torment' ? 1.5 : 1 };
    const rew = m.waveRewardsForContextV42({
      areaLevel: st.alvl, isBoss, playersCount: 1, rollByte: dRoll.value % 100, lootContextV42: ctx,
    });
    const cur = m.resolveWaveCurrenciesV42({
      difficulty: st.diff, areaLevel: st.alvl, goldGain: rew.goldGain, dustGain: rew.dustGain, lootContextV42: ctx, rngStreams: rng,
    });
    rng = cur.nextRng; gold += cur.goldGain; dust += cur.dustGain; shards += cur.shardGain; embers += cur.emberGain;
    if (rew.rollMaterialDrop) {
      const mat = m.resolveMaterialDropV42({
        rngStreams: rng, difficulty: st.diff, areaLevel: st.alvl, uid: `m_${seq}`,
        lootProgress, runes: {}, gems: {}, jewels: [],
      });
      rng = mat.nextRng; lootProgress = mat.nextLootProgress;
      if (mat.primaryKind === 'rune') {
        runes++;
        for (const rid of Object.keys(mat.nextRunes)) if (Number(rid.slice(1)) >= 17) highRunes++;
      } else if (mat.primaryKind === 'gem') gems++;
    }
    if (rew.rollEquipmentDrop) {
      const r = m.rollExpeditionLootV41({
        rngStreams: rng, magicFind: st.mf, difficulty: st.diff, areaLevel: st.alvl,
        nextItemSequence: ++seq, lootProgress, grail, isBossEncounter: isBoss, heroPrimaryMasteryId: mid,
      });
      rng = r.nextRng; lootProgress = r.nextLootProgress; grail = r.nextGrail;
      const it = r.item;
      equips++;
      if (it.rarity === 'unique' && it.catalogRefId) {
        uniqs++;
        if (seenU.has(it.catalogRefId)) dupU++; else seenU.add(it.catalogRefId);
        if (ownUniqIds.has(it.catalogRefId)) { ownU++; if (firstCoreU === Infinity) firstCoreU = sec / 3600; }
      } else if (it.rarity === 'set' && it.catalogRefId) {
        sets++;
        if (seenS.has(it.catalogRefId)) dupS++; else seenS.add(it.catalogRefId);
        if (ownSetIds.has(it.catalogRefId)) {
          ownS++; ownSetGot.add(it.catalogRefId);
          if (ownSetGot.size >= 2 && set2H === Infinity) set2H = sec / 3600;
          if (ownSetGot.size >= 3 && set3H === Infinity) set3H = sec / 3600;
        }
      } else {
        // Auto-salvage white/magic in NM+ and white/magic/non-T0 rare in Hell+
        const autoSalv = (st.diff !== 'normal' && (it.rarity === 'normal' || it.rarity === 'magic'))
          || ((st.diff === 'hell' || st.diff === 'torment') && it.rarity === 'rare' && !it.isNaturalT0);
        if (autoSalv) {
          gold += it.dropSalvageGold;
          dust += Math.max(1, it.dropSalvageDust);
          if (it.rarity === 'rare' && it.itemLevel >= 45) shards += 1;
        } else if (++bagCount >= 30) { sec += 20; bagCount = 0; }
      }
    }
    sec += st.waveSec;
    while (nextCpIdx < cpSet.length && sec >= cpSet[nextCpIdx] * 3600) {
      snapCp(cpSet[nextCpIdx++]);
    }
  }
  return { firstCoreU, set2H, set3H, equips, uniqs, sets, dupU, dupS, ownU, ownS, gold, dust, shards, runes, highRunes, gems, embers, cpMetrics };
}

function summarizeMastery(mid, runs, maxHours) {
  const fmt = (v) => (Number.isFinite(v) ? `${v.toFixed(1)}h` : `>${maxHours}h`);
  const fU = runs.map((r) => r.firstCoreU);
  const s2 = runs.map((r) => r.set2H);
  const s3 = runs.map((r) => r.set3H);
  const sum = (k) => runs.reduce((a, r) => a + r[k], 0);
  const n = runs.length;
  const totU = Math.max(1, sum('uniqs')), totS = Math.max(1, sum('sets'));
  return {
    mid,
    u1_p50: fmt(pct(fU, 0.5)),
    u1_p90: fmt(pct(fU, 0.9)),
    u1_unfin: `${fU.filter((x) => !Number.isFinite(x)).length}/${n}`,
    s2_p50: fmt(pct(s2, 0.5)),
    s3_p50: fmt(pct(s3, 0.5)),
    s3_p90: fmt(pct(s3, 0.9)),
    s3_unfin: `${s3.filter((x) => !Number.isFinite(x)).length}/${n}`,
    eq_h: Number((sum('equips') / (n * maxHours)).toFixed(0)),
    u_h: Number((sum('uniqs') / (n * maxHours)).toFixed(2)),
    s_h: Number((sum('sets') / (n * maxHours)).toFixed(2)),
    ownU_pct: `${((sum('ownU') / totU) * 100).toFixed(1)}%`,
    dupU_pct: `${((sum('dupU') / totU) * 100).toFixed(1)}%`,
    dupS_pct: `${((sum('dupS') / totS) * 100).toFixed(1)}%`,
    gold_h: Math.round(sum('gold') / (n * maxHours)),
    dust_h: Math.round(sum('dust') / (n * maxHours)),
    hr_tot: Number((sum('highRunes') / n).toFixed(1)),
  };
}

function runFixedZoneProbe(m, mid, diff, alvl, hours, mf) {
  const catalog = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41;
  const ownUIds = new Set(catalog.filter((c) => c.rarity === 'unique' && c.targetMasteries.includes(mid)).map((c) => c.catalogId));
  let rng = m.createRngStreamsV4(770000 + alvl);
  let lp = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let gr = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const waves = Math.floor((hours * 3600) / 3.0);
  let eq = 0, u = 0, ownU = 0, s = 0;
  for (let w = 1; w <= waves; w++) {
    const isBoss = w % 5 === 0;
    const d = m.drawUint32V4(rng, 'lootAndForge'); rng = d.streams;
    const rew = m.waveRewardsForContextV42({ areaLevel: alvl, isBoss, playersCount: 1, rollByte: d.value % 100 });
    if (!rew.rollEquipmentDrop) continue;
    const r = m.rollExpeditionLootV41({
      rngStreams: rng, magicFind: mf, difficulty: diff, areaLevel: alvl,
      nextItemSequence: ++eq, lootProgress: lp, grail: gr, isBossEncounter: isBoss, heroPrimaryMasteryId: mid,
    });
    rng = r.nextRng; lp = r.nextLootProgress; gr = r.nextGrail;
    if (r.item.rarity === 'unique') { u++; if (ownUIds.has(r.item.catalogRefId)) ownU++; }
    if (r.item.rarity === 'set') s++;
  }
  return { mid, diff, alvl, hours, eq, u, ownU, s };
}

const args = parseCliArgs(process.argv.slice(2));
const { api: m, cleanup } = loadCoreSimBundleV43();
try {
  const catalog = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41;
  const targets = args.masteries ?? [...m.V4_CANONICAL_MASTERY_IDS];
  const rows = [];
  const rawByMid = {};
  for (const mid of targets) {
    const mIdx = m.V4_CANONICAL_MASTERY_IDS.indexOf(mid);
    const ownU = new Set(catalog.filter((c) => c.rarity === 'unique' && c.targetMasteries.includes(mid)).map((c) => c.catalogId));
    const ownS = new Set(catalog.filter((c) => c.rarity === 'set' && c.targetMasteries.includes(mid)).map((c) => c.catalogId));
    const runs = [];
    for (let s = 0; s < args.seeds; s++) {
      runs.push(runOneMasterySeed(m, mid, 910000 + mIdx * 100 + s, args.maxHours, ownU, ownS));
    }
    rawByMid[mid] = runs;
    rows.push(summarizeMastery(mid, runs, args.maxHours));
  }
  const fixedZones = [
    runFixedZoneProbe(m, '2C', 'normal', 34, 8, 15),
    runFixedZoneProbe(m, '5C', 'normal', 34, 8, 15),
    runFixedZoneProbe(m, '6C', 'normal', 34, 8, 15),
    runFixedZoneProbe(m, '1A', 'normal', 34, 8, 15),
    runFixedZoneProbe(m, '2C', 'nightmare', 55, 8, 45),
    runFixedZoneProbe(m, '5C', 'nightmare', 55, 8, 45),
    runFixedZoneProbe(m, '6C', 'nightmare', 55, 8, 45),
    runFixedZoneProbe(m, '1A', 'nightmare', 55, 8, 45),
  ];
  if (args.json) {
    console.log(JSON.stringify({ config: args, rows, fixedZones }, null, 2));
  } else {
    console.log(`R10 Real-Time Hourly Collection Simulation (seeds=${args.seeds}, maxHours=${args.maxHours}h, masteries=${targets.length})`);
    console.table(rows);
    console.log('Fixed-Zone 8h Control (Normal alvl34 & Nightmare alvl55):');
    console.table(fixedZones);
  }
} finally { cleanup(); }
