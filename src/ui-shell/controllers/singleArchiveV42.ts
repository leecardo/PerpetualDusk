import type { ChronicleSaveEnvelopeV41 } from '../../core-sim/v4/contracts';
import { sha256CanonicalV4 } from '../../core-sim/v4/foundation/cryptoSha256';
import { crc32HexV4, tryRestoreRollingBuffersV4 } from '../../core-sim/v4/hostSession/shellArchiveCodecV4';
import { createMaterializedHeroSlotV4, buildPureZeroLegacyRealmV4, nextLogicalClockMsV4 } from '../../core-sim/v4/hostSession/shellDagAndSlotsV4';
import type { TabLeaseWriteContextV41 } from '../../storage-adapter/v41/tabLeaseWriteGuardV41';
import { commitCrossStoreV42 } from '../../storage-adapter/v41/crossStoreV42';
import { sealEnvelopeV41 } from '../../storage-adapter/v41/casProtocolV41';
import type { IV41StorageAdapter } from '../../storage-adapter/v41/typesV41';
import type { RollingBufferBundle, IStorageAdapter } from '../../storage-adapter/types';
import { mappedSlotV42 } from '../../storage-adapter/v41/bundleArchiveCodecV42';

type Host = Pick<RollingBufferBundle, 'slots' | 'realms' | 'itemsLedger' | 'activeSlotId'> & {
  activeBufferTag: 'A' | 'B'; lastCrc32: string; offlineAck: unknown; unclaimedOfflineSeconds: number;
  getStorageAdapter(): IStorageAdapter;
};

export { mappedSlotV42 } from '../../storage-adapter/v41/bundleArchiveCodecV42';

function snapshot(cr: Host) {
  const { slots, realms, itemsLedger, activeSlotId, offlineAck, unclaimedOfflineSeconds, lastCrc32, activeBufferTag } = cr;
  return JSON.stringify({ slots, realms, itemsLedger, activeSlotId, offlineAck, unclaimedOfflineSeconds, lastCrc32, activeBufferTag });
}

export async function importSingleV42(cr: Host, adapter: IV41StorageAdapter, env: ChronicleSaveEnvelopeV41,
  mastery: { classId: string; priKey: string; secKey: string; doc: string } | undefined,
  valid: () => boolean, confirm: (message: string) => boolean,
  vault?: { sharedStash: ChronicleSaveEnvelopeV41['stash']; sharedGrail: ChronicleSaveEnvelopeV41['grail']; maxItemSequence: number },
  writeContext?: TabLeaseWriteContextV41) {
  const { accountId, domain, slotId, heroMeta, build } = env;
  const expert = domain === 'expert';
  const realm = expert ? 'hardcore' : 'softcore';
  const mode = expert ? 'hc' : 'sc';
  const prefix = `v41_${domain}_`;
  if (!valid()) throw new Error('无有效写入租约');
  if (accountId !== 'local_pioneer' || (!expert && domain !== 'normal') || typeof slotId !== 'string' ||
      !slotId.startsWith(prefix) || !new RegExp(`^slot_(?:[1-9][0-9]{0,8}|${mode}_[a-z0-9]{1,12}_[a-z0-9]{1,12})$`).test(slotId.slice(prefix.length))) {
    throw new Error('账号归属、模式或槽位不合法');
  }
  if (!mastery || mastery.classId !== build.primaryClassId || !heroMeta.createdLogicalMs) throw new Error('无法验证角色身份');
  if (env.expertPermadeathFrozen || (expert && env.runtime.life <= 0)) throw new Error('不能导入已死亡角色');
  const host = cr.getStorageAdapter();
  const before = snapshot(cr);
  const unchanged = () => valid() && snapshot(cr) === before;
  const restored = await tryRestoreRollingBuffersV4(host);
  if (!restored.restored || restored.bundle.checksumCrc32 !== cr.lastCrc32 || restored.bundle.bufferTag === cr.activeBufferTag) {
    throw new Error('宿主存档版本不一致，请重新加载');
  }
  const old = restored.bundle;
  const coord = { accountId, domain, slotId };
  const loaded = await adapter.loadSlot(coord);
  if (loaded.status === 'READONLY_RECOVERY') throw new Error('目标存档损坏，禁止覆盖');
  const current = loaded.envelope;
  const state = JSON.parse(before) as Host;
  const { slots, realms, itemsLedger } = state;
  const matches = slots.filter(s => !s.isStandbyPreview && s.realm === realm && mappedSlotV42(slots, domain, s.slotId) === slotId);
  let target = matches[0];
  if (matches.length > 1 || Boolean(target) !== Boolean(current)) throw new Error('两库槽位冲突，无法确认归属');
  if (slots.some(s => s._v41SlotId === slotId && s !== target)) throw new Error('宿主坐标冲突');
  if (vault && (sha256CanonicalV4(vault.sharedStash ?? []) !== sha256CanonicalV4(env.stash ?? []) ||
      vault.sharedGrail.discoveredNaturalT0Count > env.grail.discoveredNaturalT0Count ||
      vault.sharedGrail.discoveredCatalogIds.some(id => !env.grail.discoveredCatalogIds.includes(id)))) {
    throw new Error('共享仓库或圣杯记录冲突，无法安全合并');
  }
  if (target?.isFallenHardcore || current?.expertPermadeathFrozen || (expert && current && current.runtime.life <= 0)) {
    throw new Error('禁止回滚专家死亡记录');
  }
  if (current) {
    if (target._v41CreatedLogicalMs !== heroMeta.createdLogicalMs || current.heroMeta.createdLogicalMs !== heroMeta.createdLogicalMs ||
        target.heroName !== heroMeta.heroName || current.heroMeta.heroName !== heroMeta.heroName ||
        target.primaryMastery !== mastery.priKey || current.build.primaryClassId !== build.primaryClassId || current.build.primaryMasteryId !== build.primaryMasteryId) {
      throw new Error('目标已被其他角色占用或身份无法核实');
    }
    if (!unchanged() || !confirm(`${heroMeta.heroName} · ${domain}/${slotId}，本地 #${current.rev}，导入 #${env.rev}。` +
        (env.rev < current.rev ? '旧版存档有回档风险！' : '') + '确认恢复此角色？')) throw new Error('已取消或目标已变化');
    if (current.claimWatermark !== env.claimWatermark || current.itemSequence > env.itemSequence ||
        current.grail.discoveredNaturalT0Count > env.grail.discoveredNaturalT0Count ||
        current.grail.discoveredCatalogIds.some(id => !env.grail.discoveredCatalogIds.includes(id)) ||
        sha256CanonicalV4(current.wallet) !== sha256CanonicalV4(env.wallet) ||
        ['inventory', 'stash', 'equippedBySlot', 'mercEquippedBySlot', 'relicSatchel'].some(key =>
          sha256CanonicalV4(current[key as keyof ChronicleSaveEnvelopeV41] ?? null) !== sha256CanonicalV4(env[key as keyof ChronicleSaveEnvelopeV41] ?? null)) ||
        sha256CanonicalV4(current.offlinePlan ?? null) !== sha256CanonicalV4(env.offlinePlan ?? null) ||
        (current.heroMeta.starterProvisionClaimed && !heroMeta.starterProvisionClaimed)) {
      throw new Error('不能安全合并支付、领取或物品记录');
    }
  } else {
    const suffix = slotId.slice(prefix.length);
    const id = /^slot_\d+$/.test(suffix) ? `slot_${mode}_import_${suffix.slice(5)}` : suffix;
    if (slots.some(s => s.slotId === id || s._v41SlotId === slotId)) throw new Error('宿主坐标冲突');
    const created = createMaterializedHeroSlotV4({ heroName: heroMeta.heroName, realm, pri: mastery.priKey,
      sec: mastery.secKey, initialDoc: mastery.doc, startMode: 'pure_zero_legacy_lv1', seq: 0,
      restore: { slotId: id, seed: heroMeta.createdLogicalMs } }, () => {});
    target = created.slot;
    target.level = build.level;
    realms[created.realmKey] ??= buildPureZeroLegacyRealmV4(realm);
    slots.push(target);
  }
  if (!unchanged()) throw new Error('租约失效或目标已变化');
  const checked = await tryRestoreRollingBuffersV4(host);
  if (!checked.restored || checked.bundle.savedAt !== old.savedAt || checked.bundle.checksumCrc32 !== old.checksumCrc32) {
    throw new Error('宿主版本已变化');
  }
  target._v41SlotId = slotId;
  target._v41CreatedLogicalMs = heroMeta.createdLogicalMs;
  const next = sealEnvelopeV41({ ...env, itemSequence: Math.max(env.itemSequence, vault?.maxItemSequence ?? 0), rev: (current?.rev ?? 0) + 1 });
  for (const [key, value] of Object.entries(realms)) {
    if (key.startsWith(`${realm}:`)) Object.assign(value, { _v41LatestSlotId: slotId, _v41LatestRev: next.rev });
  }
  const core = { slots, realms, itemsLedger, activeSlotId: target.slotId };
  const bundle = { ...old, ...core, bufferTag: cr.activeBufferTag, savedAt: old.savedAt + 1,
    checksumCrc32: crc32HexV4(JSON.stringify(core)), offlineAck: state.offlineAck, unclaimedOfflineSeconds: state.unclaimedOfflineSeconds };
  const characterId = `${slotId}:${heroMeta.createdLogicalMs}`;
  const transactionId = sha256CanonicalV4([accountId, characterId, env.payloadSha256, old.savedAt, before, next.rev]);
  await commitCrossStoreV42(host, adapter, bundle, next, current?.payloadSha256 ?? null, {
    transactionId, phase: 'single-import', characterId, runOrBatchId: env.payloadSha256, sequence: next.rev, hostRevision: old.savedAt,
  }, unchanged, undefined, writeContext);
  if (!valid()) throw new Error('提交后租约已转移，请重新加载');
  nextLogicalClockMsV4(bundle.savedAt);
  Object.assign(cr, core, { lastCrc32: bundle.checksumCrc32, activeBufferTag: bundle.bufferTag === 'A' ? 'B' : 'A' });
  // 写入时共享仓库会拆分存储；按冷加载路径恢复会话，避免保留导入前的仓库元数据。
  const saved = await adapter.loadSlot(coord);
  if (!valid() || saved.status !== 'OK' || saved.envelope?.rev !== next.rev) {
    throw new Error('存档已写入，但无法确认最新角色状态，请重新加载');
  }
  return saved.envelope;
}
