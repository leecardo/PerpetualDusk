/**
 * PerpetualDusk V4.1 · Deterministic Test Fixtures for Single-Active-Tab Lease (A-Lite)
 * Provides controllable Web Locks, BroadcastChannel hub, and dual-DB instrumented storage
 * distinguishing read/write counts, business failures, tx completion/abort, and memory-only writes.
 */

export function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function createDeterministicLockManager(eventLog = []) {
  const held = new Map();
  let mode = 'normal'; // 'normal' | 'unavailable' | 'throw'
  let thrownError = null;
  let seq = 0;

  return {
    held,
    setMode(nextMode, err = null) {
      mode = nextMode;
      thrownError = err;
    },
    isHeld(name) {
      return held.has(name);
    },
    getHolderTab(name) {
      return held.get(name)?.tabTag ?? null;
    },
    forceCrashRelease(name) {
      const cur = held.get(name);
      if (!cur) return false;
      held.delete(name);
      eventLog.push({ type: 'lock_crash_released', name, tabTag: cur.tabTag, holdId: cur.holdId });
      cur.onCrashRelease?.();
      return true;
    },
    createForTab(tabTag) {
      return {
        request: async (name, options, callback) => {
          if (mode === 'unavailable') {
            throw new TypeError('navigator.locks is unavailable');
          }
          if (mode === 'throw') {
            throw thrownError ?? new DOMException('Locks blocked', 'SecurityError');
          }
          const opts = typeof options === 'function' ? {} : (options ?? {});
          const cb = typeof options === 'function' ? options : callback;
          if (!opts.ifAvailable) {
            throw new Error('A-Lite forbids blocking lock queues; must pass ifAvailable: true');
          }
          if (held.has(name)) {
            eventLog.push({ type: 'lock_busy', name, tabTag, holder: held.get(name).tabTag });
            return await cb(null);
          }
          const holdId = ++seq;
          const entry = { name, tabTag, holdId, released: false, onCrashRelease: null };
          held.set(name, entry);
          eventLog.push({ type: 'lock_acquired', name, tabTag, holdId });
          try {
            return await cb({ name, mode: opts.mode ?? 'exclusive' });
          } finally {
            if (held.get(name)?.holdId === holdId) {
              held.delete(name);
              entry.released = true;
              eventLog.push({ type: 'lock_released', name, tabTag, holdId });
            }
          }
        },
      };
    },
  };
}

export function createDeterministicBroadcastHub(eventLog = []) {
  const channels = new Set();
  const frozenTabs = new Set();
  let disabled = false;
  let dropPredicate = null;
  let interceptDeliver = null;

  return {
    setDisabled(v) { disabled = Boolean(v); },
    setFrozen(tabTag, frozen) {
      if (frozen) frozenTabs.add(tabTag);
      else frozenTabs.delete(tabTag);
    },
    setDropPredicate(fn) { dropPredicate = fn; },
    setInterceptor(fn) { interceptDeliver = fn; },
    createFactoryForTab(tabTag) {
      return (channelName) => {
        if (disabled) return null;
        const listeners = new Set();
        const ch = {
          name: channelName,
          tabTag,
          closed: false,
          onmessage: null,
          addEventListener(type, fn) {
            if (type === 'message') listeners.add(fn);
          },
          removeEventListener(type, fn) {
            if (type === 'message') listeners.delete(fn);
          },
          postMessage(data) {
            if (ch.closed || frozenTabs.has(tabTag)) return;
            const cloned = JSON.parse(JSON.stringify(data));
            eventLog.push({ type: 'bc_post', from: tabTag, channel: channelName, msgType: cloned?.type, msg: cloned });
            const deliverToTarget = (target, payload) => {
              if (target.closed || frozenTabs.has(target.tabTag)) return;
              if (dropPredicate && dropPredicate({ from: tabTag, to: target.tabTag, msg: payload })) {
                eventLog.push({ type: 'bc_dropped', from: tabTag, to: target.tabTag, msgType: payload?.type });
                return;
              }
              const ev = { data: JSON.parse(JSON.stringify(payload)) };
              if (typeof target.onmessage === 'function') target.onmessage(ev);
              for (const fn of [...listenersOf(target)]) fn(ev);
            };
            const targets = [...channels].filter((other) => other !== ch && !other.closed && other.name === channelName);
            if (interceptDeliver) {
              interceptDeliver({ from: tabTag, targets, payload: cloned, deliver: deliverToTarget });
              return;
            }
            for (const target of targets) {
              queueMicrotask(() => deliverToTarget(target, cloned));
            }
          },
          close() {
            ch.closed = true;
            channels.delete(ch);
          },
          _listeners: listeners,
        };
        channels.add(ch);
        return ch;
      };
    },
  };
}

function listenersOf(ch) {
  return ch._listeners;
}

function makeSerialRunner() {
  let mutex = Promise.resolve();
  return (fn) => {
    const prev = mutex;
    let release;
    mutex = new Promise((r) => { release = r; });
    return prev.then(() => fn()).finally(() => release());
  };
}

function makeInstrumentedDbBackend(ctx, kind, dbName, tabTag) {
  const storeMap = kind === 'v4' ? ctx.v4Tables : ctx.v41Tables;
  const runSerial = kind === 'v4' ? ctx.runV4 : ctx.runV41;
  const m = ctx.metrics[kind];
  const f = ctx.faults[kind];
  const getTable = () => {
    if (!storeMap.has(dbName)) storeMap.set(dbName, new Map());
    return storeMap.get(dbName);
  };
  return {
    dbName,
    runRead: (storeName, fn) => runSerial(async () => {
      m.reads += 1;
      m.txStarted += 1;
      ctx.eventLog.push({ type: 'db_read', kind, tabTag, storeName });
      if (f.failNextRead) {
        const err = f.failNextRead;
        f.failNextRead = null;
        m.readErrors += 1;
        m.txAborted += 1;
        ctx.eventLog.push({ type: 'db_read_error', kind, tabTag, message: String(err?.message ?? err) });
        throw err;
      }
      const out = fn(getTable());
      m.txCompleted += 1;
      return out;
    }),
    runReadWrite: (storeName, fn) => runSerial(async () => {
      m.writes += 1;
      m.txStarted += 1;
      ctx.eventLog.push({ type: 'db_write_start', kind, tabTag, storeName });
      if (f.failNextWrite) {
        const err = f.failNextWrite;
        f.failNextWrite = null;
        m.txAborted += 1;
        ctx.eventLog.push({ type: 'db_write_error', kind, tabTag, message: String(err?.message ?? err) });
        throw err;
      }
      const table = getTable();
      const staged = new Map(table);
      const out = fn(staged);
      if (f.writeGate) {
        const gate = f.writeGate;
        f.writeGate = null;
        gate.started.resolve();
        await gate.release.promise;
      }
      if (f.abortNextWrite) {
        const err = f.abortNextWrite;
        f.abortNextWrite = null;
        m.txAborted += 1;
        ctx.eventLog.push({ type: 'db_write_aborted', kind, tabTag, message: String(err?.message ?? err) });
        throw err;
      }
      table.clear();
      for (const [k, v] of staged.entries()) table.set(k, v);
      m.txCompleted += 1;
      ctx.eventLog.push({ type: 'db_write_complete', kind, tabTag, storeName });
      return out;
    }),
  };
}

export function createInstrumentedStorageHub(eventLog = []) {
  const ctx = {
    eventLog,
    v4Tables: new Map(),
    v41Tables: new Map(),
    runV4: makeSerialRunner(),
    runV41: makeSerialRunner(),
    metrics: {
      v4: { reads: 0, writes: 0, txStarted: 0, txCompleted: 0, txAborted: 0, readErrors: 0 },
      v41: { reads: 0, writes: 0, txStarted: 0, txCompleted: 0, txAborted: 0, readErrors: 0 },
      memoryOnlyWrites: 0,
      businessRejections: 0,
    },
    faults: {
      v4: { failNextRead: null, failNextWrite: null, abortNextWrite: null, writeGate: null },
      v41: { failNextRead: null, failNextWrite: null, abortNextWrite: null, writeGate: null },
    },
  };

  return {
    metrics: ctx.metrics,
    faults: ctx.faults,
    v4Tables: ctx.v4Tables,
    v41Tables: ctx.v41Tables,
    recordMemoryOnlyWrite() { ctx.metrics.memoryOnlyWrites += 1; },
    recordBusinessRejection() { ctx.metrics.businessRejections += 1; },
    pauseNextWrite(kind) {
      const started = createDeferred();
      const release = createDeferred();
      ctx.faults[kind].writeGate = { started, release };
      return {
        started: started.promise,
        complete: () => release.resolve(),
        abort: (err = new Error(`${kind.toUpperCase()}_TX_ABORTED`)) => {
          ctx.faults[kind].abortNextWrite = err;
          release.resolve();
        },
      };
    },
    resetMetrics() {
      for (const k of ['v4', 'v41']) {
        Object.assign(ctx.metrics[k], { reads: 0, writes: 0, txStarted: 0, txCompleted: 0, txAborted: 0, readErrors: 0 });
      }
      ctx.metrics.memoryOnlyWrites = 0;
      ctx.metrics.businessRejections = 0;
    },
    createV4Backend(tabTag, dbName = 'PerpetualDuskChronicleDB_v4') {
      return makeInstrumentedDbBackend(ctx, 'v4', dbName, tabTag);
    },
    createV41Backend(tabTag, dbName = 'PerpetualDuskChronicleDB_v41') {
      return makeInstrumentedDbBackend(ctx, 'v41', dbName, tabTag);
    },
  };
}

export function buildMultiHeroFixtureSpecs() {
  return {
    normalHero1: {
      heroName: '普通先驱甲',
      realm: 'softcore',
      domain: 'normal',
      primaryMastery: 'zealot_penitent',
      secondaryMastery: 'holy_crusader',
      primaryClassId: 'c4_bloodsworn',
      v41MasteryId: '4A',
      doc: 'A',
    },
    normalHero2: {
      heroName: '普通先驱乙',
      realm: 'softcore',
      domain: 'normal',
      primaryMastery: 'storm_sorcery',
      secondaryMastery: 'horadric_arcanist',
      primaryClassId: 'c1_elementalist',
      v41MasteryId: '1A',
      doc: 'A',
    },
    expertHero1: {
      heroName: '专家先驱丙',
      realm: 'hardcore',
      domain: 'expert',
      primaryMastery: 'holy_crusader',
      secondaryMastery: 'zealot_penitent',
      primaryClassId: 'c5_paladin',
      v41MasteryId: '5A',
      doc: 'A',
    },
  };
}

export function createTestStashEquipmentV41(itemUid, baseId = 'b_s1_short_sword') {
  return {
    itemUid,
    baseId,
    tier: 'normal',
    rarity: 'rare',
    itemLevel: 18,
    maxSockets: 2,
    sockets: [],
    activeRunewordId: null,
    remainingFp: 18,
    maxInitialFp: 20,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: [],
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 40,
    dropSalvageDust: 5,
    isTestFixture: true,
  };
}
