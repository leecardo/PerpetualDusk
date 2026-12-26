/**
 * PerpetualDusk V4.7fix · M05/FIX-17 Three-Origin Codex Return Verification Helper
 * Verifies character, inventory, and workshop/altar origins via Esc and Return button,
 * including focus, scroll, <details open>, selected item UID, and salvaged-item fallback.
 */
export async function verifyThreeCodexOriginsInTab(tab) {
  return tab.evalJs(`(async () => {
    const live = window.PerpetualDuskV41.session;
    document.querySelector('[data-tab="character"]')?.click();
    document.querySelector('[data-char-subtab="skills"]')?.click();
    window.renderAll?.();
    const pDet = document.querySelector('[data-v44-pri-slot-card="P"] details');
    if (pDet) pDet.open = true;
    const pSel = '[data-v44-pri-slot-card="P"] [data-v44-open-codex-term]';
    document.querySelector(pSel).focus({ preventScroll: true });
    document.querySelector(pSel).click();
    document.getElementById('btnCodexCrossPageReturn')?.click();
    const charBtnReturnOk = window.Game.activeTab === 'character'
      && Boolean(document.querySelector('[data-v44-pri-slot-card="P"] details')?.open)
      && Boolean(document.activeElement?.matches?.(pSel));

    await live.commitIntent({ kind: 'buy_vendor_base_v41', expectedRev: live.getSession().rev, baseId: 'v41_base_26_body_armor_norm', guaranteedOpenSockets: 0 });
    const invItem = live.getSession().inventory.at(-1);
    invItem.rarity = 'rare'; invItem.itemLevel = 60;
    invItem.affixes = [{ affixId: 'v41_aff_core_life', scope: 'core_defense', tier: 2, reqLevel: 1, payload: { flatLife: 30 } }];
    document.querySelector('[data-tab="inventory"]')?.click();
    window.refreshAllV41Dom?.();
    document.querySelector('[data-v41-select-uid="' + invItem.itemUid + '"]')?.click();
    const invBtnSel = '#itemInspectorBox [data-v44-open-codex-term]';
    document.querySelector(invBtnSel)?.focus({ preventScroll: true });
    const style = document.createElement('style');
    style.textContent = '#itemInspectorBox .pd-insp-scroll-body { max-height: 80px !important; }';
    document.head.append(style);
    const inspector = () => document.querySelector('#itemInspectorBox .pd-insp-scroll-body');
    inspector().scrollTop = 46;
    const innerY = inspector().scrollTop;
    window.scrollTo(0, 120);
    const invY = Math.round(window.scrollY);
    document.querySelector(invBtnSel)?.click();
    inspector().scrollTop = 0;
    window.scrollTo(0, 0);
    document.getElementById('btnCodexCrossPageReturn')?.click();
    const invOriginReturnOk = window.Game.activeTab === 'inventory'
      && Boolean(document.querySelector('#itemInspectorBox [data-v47-focus-ws-w11="' + invItem.itemUid + '"]'))
      && Boolean(document.activeElement?.matches?.(invBtnSel))
      && innerY > 0 && inspector().scrollTop === innerY
      && Math.abs(Math.round(window.scrollY) - invY) <= 2;
    style.remove();

    live.getSession().wallet.miasmaEssence = 0;
    document.querySelector('#itemInspectorBox [data-v47-focus-ws-w11="' + invItem.itemUid + '"]')?.click();
    const wsDrawer = document.querySelector('details[data-v47-w11-source-drawer]');
    if (wsDrawer) wsDrawer.open = true;
    document.getElementById('btnV47W11OpenCodexTerm')?.focus({ preventScroll: true });
    window.scrollTo(0, 130);
    const wsY = Math.round(window.scrollY);
    document.getElementById('btnV47W11OpenCodexTerm')?.click();
    window.scrollTo(0, 0);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const wsEscReturnOk = window.Game.activeTab === 'workshop'
      && document.getElementById('selV41WsTargetItem')?.value === invItem.itemUid
      && Boolean(document.querySelector('details[data-v47-w11-source-drawer]')?.open)
      && document.activeElement?.id === 'btnV47W11OpenCodexTerm'
      && Math.abs(Math.round(window.scrollY) - wsY) <= 2;

    document.getElementById('btnV47W11OpenCodexTerm')?.click();
    await live.commitIntent({ kind: 'workshop_craft_v41', expectedRev: live.getSession().rev, craft: { craftId: 'W10', itemUids: [invItem.itemUid], confirmDestroySocketed: false } });
    document.getElementById('btnCodexCrossPageReturn')?.click();
    const wsMissingItemFallbackOk = window.Game.activeTab === 'workshop'
      && document.getElementById('selV41WsTargetItem')?.value === ''
      && Boolean(document.querySelector('#v41WsCommitResultBanner [data-v47-stale-item-fallback="1"]'));
    return { charBtnReturnOk, invOriginReturnOk, wsEscReturnOk, wsMissingItemFallbackOk };
  })()`);
}
