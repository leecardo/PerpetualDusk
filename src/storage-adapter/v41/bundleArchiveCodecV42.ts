import type { ChronicleSaveEnvelopeV41, SaveDomainV4 } from '../../core-sim/v4/contracts/index.js';
import { sha256CanonicalV4 } from '../../core-sim/v4/foundation/cryptoSha256.js';
import { isValidSlotBeltFieldsV491 } from '../../core-sim/v4/hostSession/beltPersistenceV491.js';
import { crc32HexV4, decodeBase64Utf8V4, encodeBase64Utf8V4 } from '../../core-sim/v4/hostSession/shellArchiveCodecV4.js';
import type { RollingBufferBundle } from '../types.js';
import { parseAndVerifyBankJsonV41 } from './casProtocolV41.js';
import { parseAndVerifyDomainVaultJsonV43, type DomainVaultEnvelopeV43 } from './domainVaultV43.js';

export const BUNDLE_PREFIX_V42 = 'PD-CHRONICLE-V41-BUNDLE-';
export type ArchiveHostV42 = Pick<RollingBufferBundle, 'slots' | 'realms' | 'itemsLedger' | 'activeSlotId'> & {
  offlineAck: Record<string, unknown>;
  unclaimedOfflineSeconds: number;
};
export interface BundleArchiveV42 {
  version: 1;
  accountId: 'local_pioneer';
  host: ArchiveHostV42;
  envelopes: readonly ChronicleSaveEnvelopeV41[];
  vaults?: readonly DomainVaultEnvelopeV43[];
  sha256: string;
}

export function mappedSlotV42(slots: RollingBufferBundle['slots'], domain: SaveDomainV4, id: string): string {
  const realm = domain === 'expert' ? 'hardcore' : 'softcore';
  const peers = slots.filter(s => s && !s.isStandbyPreview && s.realm === realm);
  const slot = peers.find(s => s.slotId === id);
  if (slot?._v41SlotId) return slot._v41SlotId;
  const cand1 = `v41_${domain}_slot_1`;
  const slot1TakenByOther = peers.some(s => s !== slot && s._v41SlotId === cand1);
  return (peers.length <= 1 || peers[0] === slot) && !slot1TakenByOther
    ? cand1
    : `v41_${domain}_${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

function record(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function archiveHostV42(bundle: RollingBufferBundle): ArchiveHostV42 {
  const b = bundle as RollingBufferBundle & Partial<ArchiveHostV42>;
  return JSON.parse(JSON.stringify({ slots: b.slots, realms: b.realms, itemsLedger: b.itemsLedger,
    activeSlotId: b.activeSlotId, offlineAck: b.offlineAck ?? {}, unclaimedOfflineSeconds: b.unclaimedOfflineSeconds ?? 0 }));
}

export function validateBundleArchiveV42(value: unknown): asserts value is BundleArchiveV42 {
  if (!record(value) || value.version !== 1 || value.accountId !== 'local_pioneer' || !record(value.host) ||
      !Array.isArray(value.envelopes)) throw new Error('整档结构或账号归属无效');
  if (value.vaults !== undefined && !Array.isArray(value.vaults)) throw new Error('整档共享仓库列表无效');
  const { sha256, ...payload } = value;
  if (typeof sha256 !== 'string' || sha256 !== sha256CanonicalV4(payload)) throw new Error('整档 SHA-256 校验失败');
  const seenVaultDomains = new Set<string>();
  for (const v of value.vaults ?? []) {
    if (!record(v) || v.accountId !== 'local_pioneer' || seenVaultDomains.has(v.domain)) {
      throw new Error('整档共享仓库域坐标重复或无效');
    }
    seenVaultDomains.add(v.domain);
    const vCheck = parseAndVerifyDomainVaultJsonV43(JSON.stringify(v), { accountId: 'local_pioneer', domain: v.domain });
    if (!vCheck.ok) throw new Error(vCheck.errorCode ?? '整档共享仓库校验失败');
  }
  const h = value.host;
  if (!Array.isArray(h.slots) || !record(h.realms) || !record(h.itemsLedger) || !record(h.offlineAck) ||
      !Number.isSafeInteger(h.unclaimedOfflineSeconds) || h.unclaimedOfflineSeconds < 0 || typeof h.activeSlotId !== 'string') {
    throw new Error('宿主整档结构无效');
  }
  const ids = new Set<string>();
  const coords = new Set<string>();
  for (const slot of h.slots) {
    if (!record(slot) || typeof slot.slotId !== 'string' || !slot.slotId || ids.has(slot.slotId) ||
        !['softcore', 'hardcore'].includes(slot.realm) || slot.isStandbyPreview) throw new Error('角色槽重复或模式无效');
    if (!isValidSlotBeltFieldsV491(slot)) throw new Error('角色槽腰带存档字段无效');
    ids.add(slot.slotId);
    const realmKey = `${slot.realm}:${slot.seasonId || 'standard'}`;
    if (!record(h.realms[realmKey])) throw new Error('缺少角色对应领域');
    const domain = slot.realm === 'hardcore' ? 'expert' : 'normal';
    const sid = mappedSlotV42(h.slots, domain, slot.slotId);
    const key = `${domain}:${sid}`;
    if (coords.has(key) || !new RegExp(`^v41_${domain}_[a-zA-Z0-9_-]+$`).test(sid)) throw new Error('角色坐标冲突');
    coords.add(key);
    const matches = value.envelopes.filter((env: ChronicleSaveEnvelopeV41) => env?.domain === domain && env?.slotId === sid);
    if (matches.length !== 1) throw new Error('缺少对应角色档或坐标重复');
    const env = matches[0];
    const checked = parseAndVerifyBankJsonV41(JSON.stringify(env), { accountId: 'local_pioneer', domain, slotId: sid });
    if (!checked.ok) throw new Error(checked.errorCode ?? '角色档校验失败');
    const primary = ['storm_sorcery', 'necrotic_artifice', 'horadric_arcanist', 'zealot_penitent',
      'holy_crusader', 'shadow_assassin', 'valkyrie_ranger', 'primal_druid'][Number(env.build.primaryMasteryId[0]) - 1];
    if (!primary || slot.primaryMastery !== primary || slot.heroName !== env.heroMeta.heroName ||
        (slot._v41CreatedLogicalMs !== undefined && slot._v41CreatedLogicalMs !== env.heroMeta.createdLogicalMs)) {
      throw new Error('两库角色身份不一致');
    }
    if (domain === 'expert' && Boolean(slot.isFallenHardcore) !== Boolean(env.expertPermadeathFrozen || env.runtime.life <= 0)) {
      throw new Error('两库专家死亡记录不一致');
    }
  }
  if (coords.size !== value.envelopes.length || (h.activeSlotId ? !ids.has(h.activeSlotId) : ids.size > 0)) {
    throw new Error('活动角色或角色档引用不完整');
  }
  for (const [key, realm] of Object.entries(h.realms)) {
    if (!record(realm) || (realm.realmKey !== undefined && realm.realmKey !== key)) throw new Error('领域坐标冲突');
    if (realm._v41LatestSlotId && !coords.has(`${key.startsWith('hardcore:') ? 'expert' : 'normal'}:${realm._v41LatestSlotId}`)) {
      throw new Error('共享仓库来源引用无效');
    }
  }
  for (const [uid, item] of Object.entries(h.itemsLedger)) {
    if (!record(item) || item.uid !== uid || typeof item.ownerScope !== 'string') throw new Error('物品账本结构无效');
    const owner = item.ownerScope;
    if (owner.startsWith('char:') ? !ids.has(owner.split(':')[1]) :
        !owner.startsWith('shared:') || !record(h.realms[owner.slice(7).replace(/:stash$/, '')])) throw new Error('物品归属引用无效');
  }
}

export function encodeBundleArchiveV42(
  host: ArchiveHostV42,
  envelopes: readonly ChronicleSaveEnvelopeV41[],
  vaults?: readonly DomainVaultEnvelopeV43[],
): string {
  const sorted = [...envelopes].sort((a, b) => `${a.domain}:${a.slotId}`.localeCompare(`${b.domain}:${b.slotId}`));
  const sortedVaults = vaults && vaults.length > 0
    ? [...vaults].sort((a, b) => a.domain.localeCompare(b.domain))
    : undefined;
  const payload = {
    version: 1 as const,
    accountId: 'local_pioneer' as const,
    host,
    envelopes: sorted,
    ...(sortedVaults ? { vaults: sortedVaults } : {}),
  };
  const archive = { ...payload, sha256: sha256CanonicalV4(payload) };
  validateBundleArchiveV42(archive);
  return BUNDLE_PREFIX_V42 + encodeBase64Utf8V4(JSON.stringify(archive));
}

export function decodeBundleArchiveV42(code: string): BundleArchiveV42 {
  const raw = code.trim();
  if (!raw.startsWith(BUNDLE_PREFIX_V42)) throw new Error('备份码格式不支持：请粘贴 PD-CHRONICLE-V41-BUNDLE- 完整存档备份码');
  const parsed: unknown = JSON.parse(decodeBase64Utf8V4(raw.slice(BUNDLE_PREFIX_V42.length)));
  validateBundleArchiveV42(parsed);
  return parsed;
}

export function archiveHostCrcV42(host: ArchiveHostV42): string {
  const { slots, realms, itemsLedger, activeSlotId } = host;
  return crc32HexV4(JSON.stringify({ slots, realms, itemsLedger, activeSlotId }));
}
