/**
 * PerpetualDusk V4.1 (M4) · Full UI Cutover Interactive Event Controller
 * Handles Campfire v41 creation, PerpetualDuskChronicleDB_v41 reload, PD-CHRONICLE-V41- export/import
 * & legacy UNSUPPORTED_SAVE_SCHEMA rejection, 10-slot / 3-merc / 3x3 satchel / W01..W10 workshop & Grail/Codex.
 */

import {
  createFreshPioneerSessionV41,
  FORMAL_CATALOG_V41,
  instantiateRelicByDefIdV41,
  sessionFromEnvelopeV41,
  toEnvelopeDraftV41,
  V41LiveSession,
  type CharacterBuildSpecV4,
  type ClassIdV4,
  type GemColorV41,
  type GemIdV41,
  type HeroEquipSlotV41,
  type IntentV41,
  type MercEquipSlotV41,
  type RuneIdV41,
  type SaveDomainV4,
  type WorkshopCraftSpecV41,
} from '../../core-sim';
import {
  decodeArchiveCodeToEnvelopeV41,
  encodeEnvelopeToArchiveCodeV41,
  sealEnvelopeV41,
  type IV41StorageAdapter,
} from '../../storage-adapter';
import { switchMainTab } from './eventRouter';
import { showToast } from './hudAndViewsController';
import { renderV41LoadoutSummaryDom } from './v4UiBridgeController';
import {
  getActiveV41LiveSession,
  renderV41AllPanelsDom,
  renderV41GrailAndCodexDom,
} from './v41SanctuaryDomRender';

const MASTERY_TO_CLASS: Readonly<Record<string, ClassIdV4>> = {
  '1A': 'c1_elementalist', '1B': 'c1_elementalist',
  '2A': 'c2_necromancer', '2B': 'c2_necromancer',
  '3A': 'c3_astromancer', '3B': 'c3_astromancer',
  '4A': 'c4_bloodsworn', '4B': 'c4_bloodsworn', '4C': 'c4_bloodsworn',
  '5A': 'c5_paladin', '5B': 'c5_paladin',
  '6A': 'c6_assassin', '6B': 'c6_assassin',
  '7A': 'c7_ranger', '7B': 'c7_ranger',
  '8A': 'c8_druid', '8B': 'c8_druid', '8C': 'c8_druid',
};

function getGlobalV41Storage(): IV41StorageAdapter | null {
  const g = globalThis as Record<string, any>;
  return (g.PerpetualDuskV41?.storageAdapter as IV41StorageAdapter | undefined) ?? null;
}

function setGlobalV41Session(next: V41LiveSession): void {
  const g = globalThis as Record<string, any>;
  if (g.PerpetualDuskV41) {
    g.PerpetualDuskV41.session = next;
  }
}

function makeGatewayForAdapter(adapter: IV41StorageAdapter) {
  return {
    adapterKind: adapter.adapterKind,
    loadEnvelope: (accountId: string, domain: SaveDomainV4, slotId: string) =>
      adapter.loadSlot({ accountId, domain, slotId }),
    commitEnvelopeCas: (draft: ReturnType<typeof toEnvelopeDraftV41>, expectedRev: number) =>
      adapter.commitSlotCas(
        { accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId },
        draft,
        { expectedRev },
      ),
  };
}

function refreshAllV41Dom(): void {
  renderV41LoadoutSummaryDom();
  renderV41AllPanelsDom();
}

function buildWorkshopIntentFromDom(v41: V41LiveSession): IntentV41 | null {
  const sess = v41.getSession();
  const itemUid = (document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null)?.value || '';
  const mode = (document.getElementById('selV41WsCraftId') as HTMLSelectElement | null)?.value || 'W01';
  const paramA = (document.getElementById('selV41WsAffixOrGemParam') as HTMLSelectElement | null)?.value || '';
  const paramB = (document.getElementById('selV41WsRuneOrJewelParam') as HTMLSelectElement | null)?.value || 'R01';
  const confirmDisableRisk = Boolean((document.getElementById('chkV41WsConfirmDisableRisk') as HTMLInputElement | null)?.checked);
  const confirmDestroySocketed = Boolean((document.getElementById('chkV41WsConfirmDestroySocketed') as HTMLInputElement | null)?.checked);

  const gemId: GemIdV41 = paramA.startsWith('gem_') ? (paramA as GemIdV41) : 'gem_ruby_g1';
  const gemColor: GemColorV41 = (gemId.split('_')[1] as GemColorV41 | undefined) ?? 'ruby';
  const affixId = paramA.startsWith('v41_aff_') ? paramA : 'v41_aff_core_max_life';
  const runeId: RuneIdV41 = paramB.startsWith('R') ? (paramB as RuneIdV41) : 'R01';
  const jewelUid = paramB.startsWith('jewel:') ? paramB.slice('jewel:'.length) : (sess.wallet.jewels[0]?.jewelUid ?? '');

  let craft: WorkshopCraftSpecV41;
  if (mode === 'W01') craft = { craftId: 'W01', itemUid, affixId };
  else if (mode === 'W02') craft = { craftId: 'W02', itemUid };
  else if (mode === 'W03') craft = { craftId: 'W03', itemUid, gemColor };
  else if (mode === 'W04') craft = { craftId: 'W04', itemUid, mode: 'deterministic_target', targetSockets: 2 };
  else if (mode === 'W05_GEM') craft = { craftId: 'W05', itemUid, insert: { kind: 'gem', gemId } };
  else if (mode === 'W05_RUNE') craft = { craftId: 'W05', itemUid, insert: { kind: 'rune', runeId } };
  else if (mode === 'W05_JEWEL') craft = { craftId: 'W05', itemUid, insert: { kind: 'jewel', jewelUid } };
  else if (mode === 'W06') craft = { craftId: 'W06', itemUid };
  else if (mode === 'W07_GEM') craft = { craftId: 'W07', material: { kind: 'gem', gemId } };
  else if (mode === 'W07_RUNE') craft = { craftId: 'W07', material: { kind: 'rune', outputRuneId: runeId === 'R01' ? 'R02' : runeId } };
  else if (mode === 'W08') craft = { craftId: 'W08', itemUid, gemColor };
  else if (mode === 'W09') craft = { craftId: 'W09', itemUid };
  else craft = { craftId: 'W10', itemUids: itemUid ? [itemUid] : [], confirmDestroySocketed };

  return {
    kind: 'workshop_craft_v41',
    expectedRev: sess.rev,
    craft,
    confirmDisableRisk,
  };
}

export async function initOrRestoreV41BrowserSession(): Promise<void> {
  const v41 = getActiveV41LiveSession();
  if (v41) {
    await v41.reloadFromGateway();
    refreshAllV41Dom();
  }
}

export function bindV41SanctuaryUiEvents(): void {
  if (typeof document === 'undefined') return;

  document.getElementById('btnV41CloseCampfireToTown')?.addEventListener('click', () => {
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    refreshAllV41Dom();
  });

  document.getElementById('btnV41ReloadFromIdb')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const res = await v41.reloadFromGateway();
    const banner = document.getElementById('v41ArchiveStatusBanner');
    if (banner) {
      banner.textContent = res.ok
        ? `已从 PerpetualDuskChronicleDB_v41 重载恢复 (${v41.getSession().heroMeta.heroName} · Rev #${v41.getSession().rev})`
        : `重载状态: ${res.errorCode ?? 'EMPTY'}`;
    }
    refreshAllV41Dom();
  });

  document.getElementById('btnV41CreateFreshHero')?.addEventListener('click', async () => {
    const adapter = getGlobalV41Storage();
    const heroName = ((document.getElementById('inpV41HeroName') as HTMLInputElement | null)?.value || '暮火新先驱').trim();
    const domain = (((document.getElementById('selV41Domain') as HTMLSelectElement | null)?.value || 'normal') as SaveDomainV4);
    const masteryId = (document.getElementById('selV41MasteryId') as HTMLSelectElement | null)?.value || '4A';
    const classId = MASTERY_TO_CLASS[masteryId] ?? 'c4_bloodsworn';
    const slotId = domain === 'expert' ? 'v41_expert_slot_1' : 'v41_normal_slot_1';
    const build: CharacterBuildSpecV4 = {
      level: 1, normalMilestonesCleared: 0, primaryClassId: classId, primaryMasteryId: masteryId,
      primaryPoints: { P: 0, Q: 0, T: 0, U: 0 }, branchChoice: 'none',
      secondary: { kind: 'none', transmutationChannels: [] },
      secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
    };
    const fresh = createFreshPioneerSessionV41({ accountId: 'local_pioneer', domain, slotId, heroName, build });
    let committedRev = 0;
    if (adapter) {
      const cas = await adapter.commitSlotCas({ accountId: 'local_pioneer', domain, slotId }, toEnvelopeDraftV41(fresh, 1), { expectedRev: 0 });
      if (cas.status === 'COMMITTED') {
        committedRev = 1;
      } else if (cas.currentRev !== undefined) {
        const casOverwrite = await adapter.commitSlotCas(
          { accountId: 'local_pioneer', domain, slotId },
          toEnvelopeDraftV41(fresh, cas.currentRev + 1),
          { expectedRev: cas.currentRev },
        );
        committedRev = casOverwrite.committedRev ?? cas.currentRev + 1;
      }
    }
    const nextLive = new V41LiveSession({
      initialSession: { ...fresh, rev: committedRev },
      catalog: FORMAL_CATALOG_V41,
      gateway: adapter ? makeGatewayForAdapter(adapter) : null,
    });
    setGlobalV41Session(nextLive);
    document.getElementById('campfireHallModal')?.classList.add('hidden');
    const banner = document.getElementById('v41ArchiveStatusBanner');
    if (banner) banner.textContent = `已创建 V4.1 新角色 ${heroName} (${domain}/${masteryId}) · CAS Rev #${committedRev}`;
    refreshAllV41Dom();
  });

  document.getElementById('btnV41ExportArchiveCode')?.addEventListener('click', () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const sess = v41.getSession();
    const env = sealEnvelopeV41(toEnvelopeDraftV41(sess, Math.max(1, sess.rev)));
    const code = encodeEnvelopeToArchiveCodeV41(env);
    const txt = document.getElementById('txtV41ArchiveCode') as HTMLTextAreaElement | null;
    if (txt) txt.value = code;
    const banner = document.getElementById('v41ArchiveStatusBanner');
    if (banner) banner.textContent = `导出成功 (${code.slice(0, 22)}... · SHA-256 ${env.payloadSha256.slice(0, 12)})`;
  });

  document.getElementById('btnV41ImportArchiveCode')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const raw = ((document.getElementById('txtV41ArchiveCode') as HTMLTextAreaElement | null)?.value || '').trim();
    const banner = document.getElementById('v41ArchiveStatusBanner');
    const curSess = v41.getSession();
    const coord = { accountId: curSess.accountId, domain: curSess.domain, slotId: curSess.slotId };
    const decoded = decodeArchiveCodeToEnvelopeV41(raw, coord);
    if (!decoded.ok || !decoded.envelope) {
      const msg = decoded.isUnsupportedSchema
        ? `[UNSUPPORTED_SAVE_SCHEMA] V4.1 全新开档：拒绝导入旧版本或非 V4.1 存档（原会话零改动）`
        : `[${decoded.errorCode ?? 'ARCHIVE_REJECTED'}] 存档校验失败，已拒绝导入（原会话零改动）`;
      if (banner) banner.textContent = msg;
      showToast(msg, 'warn');
      return;
    }
    const adapter = getGlobalV41Storage();
    let targetRev = decoded.envelope.rev;
    if (adapter) {
      const existing = await adapter.loadSlot(coord);
      const expRev = existing.envelope?.rev ?? 0;
      targetRev = expRev + 1;
      const cas = await adapter.commitSlotCas(
        coord,
        toEnvelopeDraftV41(sessionFromEnvelopeV41(decoded.envelope), targetRev),
        { expectedRev: expRev },
      );
      if (cas.status !== 'COMMITTED') {
        if (banner) banner.textContent = `[${cas.errorCode ?? cas.status}] CAS 落盘被拒绝`;
        return;
      }
    }
    const nextLive = new V41LiveSession({
      initialSession: { ...sessionFromEnvelopeV41(decoded.envelope), rev: targetRev },
      catalog: FORMAL_CATALOG_V41,
      gateway: adapter ? makeGatewayForAdapter(adapter) : null,
    });
    setGlobalV41Session(nextLive);
    if (banner) banner.textContent = `导入成功：已恢复 ${decoded.envelope.heroMeta.heroName} (CAS Rev #${targetRev})`;
    refreshAllV41Dom();
  });

  document.getElementById('btnV41InvClaimStarter')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    await v41.commitIntent({ kind: 'claim_starter_provision', expectedRev: v41.getSession().rev });
    refreshAllV41Dom();
  });

  document.getElementById('btnV41InvRollDrop')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const sess = v41.getSession();
    await v41.commitIntent({
      kind: 'claim_expedition_drop_v41',
      expectedRev: sess.rev,
      claimId: sess.claimWatermark + 1,
      areaLevel: Math.max(12, sess.build.level),
    });
    refreshAllV41Dom();
  });

  document.getElementById('btnV41BuyVendorBase')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const raw = (document.getElementById('selV41VendorBase') as HTMLSelectElement | null)?.value || 'v41_base_15_throw_axe_norm:2';
    const [baseId, socStr] = raw.split(':');
    await v41.commitIntent({
      kind: 'buy_vendor_base_v41',
      expectedRev: v41.getSession().rev,
      baseId,
      guaranteedOpenSockets: Number(socStr) || 0,
    });
    refreshAllV41Dom();
  });

  document.getElementById('btnV41SwapRings')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    await v41.commitIntent({ kind: 'swap_rings', expectedRev: v41.getSession().rev });
    refreshAllV41Dom();
  });

  document.getElementById('btnV41ClearNightmare')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    await v41.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: v41.getSession().rev, clearedDifficulty: 'nightmare' });
    refreshAllV41Dom();
  });

  document.getElementById('btnV41ClearHell')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    await v41.commitIntent({ kind: 'record_difficulty_clear_v41', expectedRev: v41.getSession().rev, clearedDifficulty: 'hell' });
    refreshAllV41Dom();
  });

  document.getElementById('btnV41EquipRelic')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const sess = v41.getSession();
    const defId = (document.getElementById('selV41RelicCatalog') as HTMLSelectElement | null)?.value || '';
    if (!defId) return;
    const relic = instantiateRelicByDefIdV41(defId, `v41_ui_relic_${sess.rev + 1}_${sess.relicSatchel.equippedRelics.length + 1}`);
    const res = await v41.commitIntent({ kind: 'equip_relic', expectedRev: sess.rev, relic });
    if (!res.ok) showToast(`圣物佩挂拒绝: ${res.errorCode}`, 'warn');
    refreshAllV41Dom();
  });

  document.getElementById('v41InventoryWorkspacePanel')?.addEventListener('click', async (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const sess = v41.getSession();

    const unequipBtn = target.closest('[data-v41-unequip-slot]') as HTMLElement | null;
    if (unequipBtn) {
      const slot = unequipBtn.getAttribute('data-v41-unequip-slot') as HeroEquipSlotV41;
      await v41.commitIntent({ kind: 'unequip_hero_slot', expectedRev: sess.rev, slot, confirmDisableRisk: true });
      refreshAllV41Dom();
      return;
    }
    const unRelicBtn = target.closest('[data-v41-unequip-relic]') as HTMLElement | null;
    if (unRelicBtn) {
      const relicUid = unRelicBtn.getAttribute('data-v41-unequip-relic') || '';
      await v41.commitIntent({ kind: 'unequip_relic', expectedRev: sess.rev, relicUid, confirmDisableRisk: true });
      refreshAllV41Dom();
      return;
    }
    const eqHeroBtn = target.closest('[data-v41-equip-hero]') as HTMLElement | null;
    if (eqHeroBtn) {
      const itemUid = eqHeroBtn.getAttribute('data-v41-equip-hero') || '';
      const targetSlot = (eqHeroBtn.getAttribute('data-v41-slot') || 'mainHand') as HeroEquipSlotV41;
      const res = await v41.commitIntent({ kind: 'equip_hero_item', expectedRev: sess.rev, itemUid, targetSlot, confirmDisableRisk: true });
      if (!res.ok) showToast(`穿戴被拒绝: ${res.errorCode}`, 'warn');
      refreshAllV41Dom();
      return;
    }
    const eqMercBtn = target.closest('[data-v41-equip-merc]') as HTMLElement | null;
    if (eqMercBtn) {
      const itemUid = eqMercBtn.getAttribute('data-v41-equip-merc') || '';
      const targetSlot = (eqMercBtn.getAttribute('data-v41-mslot') || 'mercWeapon') as MercEquipSlotV41;
      const res = await v41.commitIntent({ kind: 'equip_merc_item', expectedRev: sess.rev, itemUid, targetSlot });
      if (!res.ok) showToast(`佣兵穿戴被拒绝: ${res.errorCode}`, 'warn');
      refreshAllV41Dom();
      return;
    }
    const wsBtn = target.closest('[data-v41-focus-ws]') as HTMLElement | null;
    if (wsBtn) {
      const uid = wsBtn.getAttribute('data-v41-focus-ws') || '';
      switchMainTab('workshop');
      refreshAllV41Dom();
      const sel = document.getElementById('selV41WsTargetItem') as HTMLSelectElement | null;
      if (sel && uid) sel.value = uid;
    }
  });

  document.getElementById('btnV41WsPreviewQuote')?.addEventListener('click', () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const intent = buildWorkshopIntentFromDom(v41);
    const box = document.getElementById('v41WsPreviewDiffBox');
    if (!intent || !box) return;
    const before = v41.getCompiledLoadout();
    const dry = v41.dryRunIntent(intent);
    if (!dry.ok) {
      box.textContent = dry.requiresRiskConfirmation
        ? `[需风险确认 ${dry.riskCode}] 将导致槽位 ${dry.newlyDisabledSlots?.join(',')} 失活（勾选 confirmDisableRisk 后可合法提交保存，出征将被阻断）`
        : `[预演拒绝 ${dry.errorCode}] 当前钱包、潜能、腐化锁或参数不满足工艺前置（零状态漂移）`;
      return;
    }
    const after = dry.compiledLoadout;
    box.textContent =
      `[预演通过 · 零消耗] 生命 ${before.maxLife}→${after.maxLife} · 魔力 ${before.maxMana}→${after.maxMana}` +
      ` · 主手W ${Math.round(before.mainHandCarrier?.effectivePhys ?? 0)}→${Math.round(after.mainHandCarrier?.effectivePhys ?? 0)}` +
      ` · 护甲 ${before.liveArmor}→${after.liveArmor}` +
      ` · 激活槽 ${before.heroWear.activeSlots.length}→${after.heroWear.activeSlots.length}/10 · 出征:${dry.canStartExpedition ? '允许' : '阻断'}`;
  });

  document.getElementById('btnV41WsCommitCraft')?.addEventListener('click', async () => {
    const v41 = getActiveV41LiveSession();
    if (!v41) return;
    const intent = buildWorkshopIntentFromDom(v41);
    const banner = document.getElementById('v41WsCommitResultBanner');
    if (!intent) return;
    const res = await v41.commitIntent(intent);
    if (banner) {
      banner.textContent = res.ok
        ? `[CAS COMMITTED · Rev #${res.committedRev}] 工艺已完成并持久化至独立 v41 库`
        : `[${res.status}: ${res.errorCode}] 工艺未提交，原会话与 RNG 游标零变动`;
    }
    refreshAllV41Dom();
  });

  document.getElementById('selV41GrailRarityFilter')?.addEventListener('change', renderV41GrailAndCodexDom);
  document.getElementById('btnV41GrailToCodex')?.addEventListener('click', () => {
    switchMainTab('codex');
    renderV41GrailAndCodexDom();
  });
  document.getElementById('selV41CodexSection')?.addEventListener('change', renderV41GrailAndCodexDom);
  document.getElementById('selV41CodexMastery')?.addEventListener('change', renderV41GrailAndCodexDom);
  document.getElementById('selV41CodexActionBase')?.addEventListener('change', renderV41GrailAndCodexDom);
  document.getElementById('btnV41CodexSearch')?.addEventListener('click', renderV41GrailAndCodexDom);
  document.getElementById('inpV41CodexKeyword')?.addEventListener('input', renderV41GrailAndCodexDom);

  refreshAllV41Dom();
}
