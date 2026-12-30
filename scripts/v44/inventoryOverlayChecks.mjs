import assert from 'node:assert/strict';

export async function checkInventoryOverlays(mod, doc) {
  const detail = doc.getElementById('inventoryItemsGrid').querySelector('[data-lazy-craft-uid]');
  detail.open = true;
  await detail.triggerAsync('toggle');
  assert.equal(detail.getAttribute('data-craft-hydrated'), '1');
  assert.match(detail.querySelector('summary').textContent, /制作潜力/);
  const node = doc.createElement('div');
  const { renderSafeHtml, renderSafeHtmlIfChanged } = mod.Html;
  renderSafeHtml(null, '');
  renderSafeHtmlIfChanged(null, '');
  renderSafeHtmlIfChanged(node, '<b>A</b>');
  renderSafeHtml(node, '<b>B</b>');
  renderSafeHtmlIfChanged(node, '<b>A</b>');
  assert.equal(node.textContent, 'A');
  renderSafeHtmlIfChanged(node, '');
  assert.equal(node.hasChildNodes(), false);
  node.replaceChildren = () => assert.fail('empty markup must hit the cache');
  renderSafeHtmlIfChanged(node, '');
  await checkBatchLocks(mod, doc);
}
async function checkBatchLocks(mod, doc) {
  const calls = [];
  const item = itemUid => ({ itemUid, rarity: 'unique', catalogRefId: 'same', affixes: [], sockets: [], locked: true });
  const session = { rev: 1, inventory: [item('a'), item('b')] };
  let finish;
  const v41 = { getSession: () => session, commitIntent: intent => {
    calls.push(intent);
    return new Promise(resolve => { finish = resolve; });
  } };
  const open = () => mod.Overlays.openV41BatchMenuModal({ v41, isStash: false, visibleItems: session.inventory, onCommitted() {} });
  open();
  await doc.querySelector('[data-v41-batch-op="dedupe_catalog"]').click();
  assert.equal(doc.getElementById('btnConfirmInvBatchCommit').disabled, true);
  await doc.getElementById('btnCloseInvBatchPreview').click();
  session.inventory.forEach(it => { it.locked = false; });
  open();
  session.inventory = [item('a'), session.inventory[1], { ...item('c'), locked: false }];
  session.rev++;
  const lock = doc.querySelector('[data-v41-batch-op="lock_treasures"]');
  await lock.click();
  await lock.triggerAsync('click');
  assert.deepEqual(calls, [{ kind: 'set_locks_v48', expectedRev: 2, itemUids: ['b'], locked: true }]);
  finish({ ok: false, errorCode: 'REV_CONFLICT' });
  await new Promise(resolve => setImmediate(resolve));
  for (const code of ['REV_CONFLICT', 'ITEM_NOT_FOUND', 'UNKNOWN_CODE']) assert.doesNotMatch(mod.translateV41ErrorCodeZh(code), /[A-Z_]/);
  for (const code of ['SOCKETED_ITEM_REQUIRES_UNSOCKET_OR_CONFIRM', 'ITEM_NOT_IN_STASH', 'DUPLICATE_SALVAGE_UID', 'RARITY_NOT_FORGEABLE', 'NO_REROLLABLE_VALUE', 'UNKNOWN_BASE_ID']) {
    assert.notEqual(mod.translateV41ErrorCodeZh(code), mod.translateV41ErrorCodeZh('UNKNOWN_CODE'), code);
    assert.match(mod.translateV41ErrorCodeZh(code), /[一-龥]/);
  }
}
