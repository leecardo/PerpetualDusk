/** .14 UI port: .15 supplies committed projections and transactional commands; UI never writes saves. */
import type { ElementV4 } from '../../core-sim/v4/contracts/index.js';
import type { RealmPaymentQuoteV42, SingleKeyCraftQuoteV42 } from '../../core-sim/v4/hostSession/paymentQuotesAndEmbersV42.js';
import { ENDGAME_REALM_SPECS_V42 } from '../../core-sim/v4/hostSession/endgameRealmsDataV42.js';

export interface EndgameViewV42 {
  readonly scopeId: string;
  readonly hasActiveLease: boolean;
  readonly quotes: readonly RealmPaymentQuoteV42[];
  readonly keyQuotes: readonly SingleKeyCraftQuoteV42[];
  readonly encounter: null | {
    readonly runId: string; readonly title: string; readonly phase: 'active' | 'settling';
    readonly waveNumber: number; readonly totalWaves: number; readonly pendingRewards: readonly string[];
  };
  readonly entitlement: null | { readonly id: string; readonly missingElements: readonly ElementV4[] };
  readonly offline: null | {
    readonly qualificationText: string; readonly sourceLabel: string; readonly settledWaves: number;
    readonly pendingWaves: number; readonly reason: string; readonly canClaim: boolean;
  };
}

export type EndgameCommandV42 =
  | { readonly kind: 'open'; readonly quote: RealmPaymentQuoteV42 }
  | { readonly kind: 'craft_key'; readonly quote: SingleKeyCraftQuoteV42 }
  | { readonly kind: 'resume' | 'abandon' | 'settle'; readonly runId: string }
  | { readonly kind: 'claim_sunder'; readonly entitlementId: string; readonly chosenElement?: ElementV4 }
  | { readonly kind: 'claim_offline' };

export interface EndgameUiPortV42 {
  /** Read only. Include only the payment paths quoted by the kernel; never silently choose alternate payment. */
  read(): EndgameViewV42;
  /** Revalidate scope, lease, quote/choice and run identity in the transaction. Retry the same operationId idempotently. */
  execute(command: EndgameCommandV42, context: { scopeId: string; operationId: string }): Promise<{ ok: boolean; message: string }>;
}

type Draft = { command: EndgameCommandV42; scopeId: string; fingerprint: string; operationId: string; invalidated: boolean };
const elemNames: Record<ElementV4, string> = { phys: '物理', fire: '火焰', cold: '冰霜', light: '闪电', poison: '毒素', magic: '秘法' };
const diffNames = { normal: '普通', nightmare: '噩梦', hell: '地狱' };
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const button = (action: string, text: string, disabled = false) => `<button type="button" class="pd-ws-btn pd-ws-btn-secondary min-h-[44px] px-3 py-2 border border-[#574938] rounded bg-[#231F1A] text-[#E6CF9E] disabled:opacity-40" data-eg-action="${esc(action)}" ${disabled ? 'disabled' : ''}>${esc(text)}</button>`;

function quoteHtml(q: RealmPaymentQuoteV42): string {
  const rows = q.costRows.map(r => `<tr><th scope="row" class="px-2 py-2 text-left">${esc(r.label)}</th><td class="px-2 py-2 text-right whitespace-nowrap">${r.required}</td><td class="px-2 py-2 text-right whitespace-nowrap">${r.owned}</td><td class="px-2 py-2 text-right whitespace-nowrap">${r.deficit}</td><td class="px-2 py-2 text-right whitespace-nowrap">${r.remaining}</td></tr>`).join('');
  return `<h3 class="font-bold">${esc(q.realmLabel)} · ${diffNames[q.difficulty]} WT${q.tormentTier} · Lv.${q.areaLevel} · ${q.totalWaves} 波</h3>
    <div class="overflow-x-auto"><table class="pd-ws-quote-table w-full"><thead><tr><th>门票</th><th>扣除</th><th>持有</th><th>缺口</th><th>支付后</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p>${esc(q.clearSummary)}</p>${q.targetOrganBoss ? `<p>本场目标：${esc(q.targetOrganBoss.bossName)}</p>` : ''}
    ${q.guaranteedNaturalT0 ? '<p>保底：天然 ★T0 超限词缀装</p>' : ''}${q.guaranteedUniqueFacet ? '<p>保底：暗金刻面宝珠</p>' : ''}
    <p>${q.noEmberReturnNotice ? '余烬代付路径：不返余烬' : `通关余烬：+${q.clearEmbers}`}</p>
    <p>${esc(q.nonRefundableNotice)}；结算后回原节点，不自动续票。</p><p>${esc(q.reason)}</p>`;
}

function keyHtml(q: SingleKeyCraftQuoteV42): string {
  return `<h3>指定补钥：${esc(q.keyLabel)}</h3><p>奥术粉尘：需 ${q.dustCost} / 持有 ${q.ownedDust} / 缺 ${q.deficitDust} / 兑换后 ${q.remainingDust}</p>
    <p>钥匙：${q.ownedKeyCount} → ${q.nextKeyCount}。每次只兑换所选的一把，不自动兑换。</p><p>${esc(q.reason)}</p>`;
}

const renderedMarkup = new WeakMap<HTMLElement, string>();
function renderSanitizedMarkup(host: HTMLElement, html: string): void {
  if (renderedMarkup.get(host) === html) return;
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const tags = new Set(['DIV', 'SECTION', 'H2', 'H3', 'P', 'UL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'BUTTON']);
  const attrs = new Set(['id', 'class', 'role', 'scope', 'type', 'disabled', 'aria-live', 'aria-modal', 'aria-labelledby', 'data-eg-action', 'data-endgame-owner']);
  for (const el of parsed.body.querySelectorAll('*')) {
    if (!tags.has(el.tagName)) { el.remove(); continue; }
    for (const attr of [...el.attributes]) if (!attrs.has(attr.name)) el.removeAttribute(attr.name);
  }
  host.replaceChildren(...[...parsed.body.childNodes].map(node => document.importNode(node, true)));
  renderedMarkup.set(host, html);
}
export class EndgameUiV42 {
  requestRealm(kind: string, paymentKind?: string, forceSummon = false): boolean {
    const view = this.port?.read();
    const index = view?.quotes.findIndex(q => q.realmKind === kind && q.paymentKind === (forceSummon ? 'embers' : paymentKind ?? q.paymentKind));
    if (index === undefined || index < 0) return false;
    this.handle(`open:${index}`, document.getElementById('v42EndgameWorkbench') ?? document.body);
    return true;
  }
  private port: EndgameUiPortV42 | null = null;
  private draft: Draft | null = null;
  private busy = false;
  private trigger: HTMLElement | null = null;
  private modal: HTMLElement | null = null;
  private status = '';
  private scopeId = '';
  private bound = false;

  bind(port: EndgameUiPortV42 | null): void {
    this.close();
    this.port = port;
    this.status = '';
    this.render();
  }

  attach(): void {
    if (this.bound || typeof document === 'undefined') return;
    this.bound = true;
    document.addEventListener('click', e => {
      const target = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-eg-action]') : null;
      if (!target || target.closest('[data-endgame-owner]')?.getAttribute('data-endgame-owner') !== 'v42') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.handle(target.dataset.egAction ?? '', target);
    }, true);
    document.addEventListener('keydown', e => {
      if (!this.modal) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
      if (e.key === 'Tab') {
        const items = [...this.modal.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    }, true);
  }

  render(): void {
    if (typeof document === 'undefined') return;
    this.attach();
    const host = document.getElementById('v42EndgameWorkbench');
    if (!host) return;
    const view = this.port?.read();
    if (view?.scopeId !== this.scopeId) {
      this.close(); this.status = ''; this.scopeId = view?.scopeId ?? '';
    }
    const locked = this.busy || !view?.hasActiveLease;
    const cards = ENDGAME_REALM_SPECS_V42.map(spec => {
      const quotes = view?.quotes.filter(q => q.realmKind === spec.realmKind && (q.paymentKind !== 'embers' || q.altPaymentAvailable)) ?? [];
      return `<section class="pd-ws-secondary-panel space-y-2"><h3 class="font-bold">${esc(spec.label)}</h3><p>${esc(spec.clearSummary)}</p>
        ${quotes.length ? quotes.map(q => `<div class="space-y-2">${quoteHtml(q)}${button(`open:${view!.quotes.indexOf(q)}`, q.paymentKind === 'embers' ? (q.noEmberReturnNotice ? '选择余烬代付并核对' : '选择付费强召并核对') : '核对本场门票', locked || !q.eligible)}</div>`).join('') : '<p>暂时无法查看费用，无法开启秘境；未扣除任何门票。</p>'}</section>`;
    }).join('');
    const encounter = view?.encounter;
    const recovery = encounter ? `<section class="pd-ws-secondary-panel space-y-2"><h3>已支付场次：${esc(encounter.title)} · 第 ${encounter.waveNumber}/${encounter.totalWaves} 波</h3>
      <p>可从上次保存的波次继续挑战，不回满生命、不重抽奖励、不重复扣除门票。</p>${encounter.phase === 'settling' ? `<p>本场奖励已保存。请先腾出随身背包或共享仓库空间，随后点击下方恢复结算领取；关闭页面不会丢失奖励。</p><ul>${encounter.pendingRewards.map(r => `<li>${esc(r)}</li>`).join('')}</ul>${button('settle', '恢复结算 / 仓满续领', locked)}` : `${button('resume', '继续当前波', locked)}${button('abandon', '放弃本场（门票不退）…', locked)}`}</section>` : '';
    const entitlement = view?.entitlement;
    const claim = entitlement ? `<section class="pd-ws-secondary-panel space-y-2"><h3>首通奖励待领取</h3><p>关闭后保留领取资格；按当前未拥有的破免契石选择，领取后不再额外发放余烬。</p>${entitlement.missingElements.length ? entitlement.missingElements.map(el => button(`sunder:${el}`, `选择${elemNames[el]}破免契石…`, locked)).join('') : button('sunder:skill', '六系已齐，领取职业技能圣板…', locked)}</section>` : '';
    const offline = view?.offline;
    const html = `<div data-endgame-owner="v42" class="space-y-3 text-xs text-[#D4CAB9] break-words"><p role="status" aria-live="polite">${esc(this.status || (!view ? '暂时无法查看费用，无法开启秘境；未扣除任何门票。' : !view.hasActiveLease ? '游戏正在另一窗口运行或当前处于只读保护状态，暂不可提交；请回到原窗口或切换至本窗口后再试。' : '浏览与取消不扣费；每场单独确认。'))}</p>
      ${recovery}${claim}<div class="grid grid-cols-1 lg:grid-cols-2 gap-3">${cards}</div>
      <section class="pd-ws-secondary-panel space-y-2"><h3>指定单把补钥</h3>${view?.keyQuotes.map((q, i) => `<div>${keyHtml(q)}${button(`key:${i}`, `核对兑换${q.keyLabel}`, locked || !q.eligible)}</div>`).join('') || '<p>暂时无法查看钥匙兑换费用，无法兑换钥匙，不会自动扣减粉尘。</p>'}</section>
      <section class="pd-ws-secondary-panel space-y-2"><h3>离线收益与资格</h3><p>特殊秘境与世界事件不参与离线战斗、战斗记录统计、自动扣票或保底；事件进度满后仅在线触发。</p>${offline ? `<p>${esc(offline.qualificationText)}</p><p>记录来源：${esc(offline.sourceLabel)} · 已结算 ${offline.settledWaves} 波 · 待领取 ${offline.pendingWaves} 波</p><p>${esc(offline.reason)}</p>${button('offline', '领取 / 继续领取离线收益', locked || !offline.canClaim)}` : '<p>当前暂无可用的常规路点离线收益；需在同一路点同难度连续稳定完成 3 轮共 15 波（按最近完整 5 波的战斗记录计算），失效后重新完成 1 轮恢复。</p>'}</section></div>`;
    renderSanitizedMarkup(host, html);
    this.renderModal(view);
  }

  private fingerprint(command: EndgameCommandV42, view: EndgameViewV42): string {
    if (!view.hasActiveLease) return '';
    if (command.kind === 'open') {
      if (view.encounter) return '';
      const q = view.quotes.find(q => q.realmKind === command.quote.realmKind && q.paymentKind === command.quote.paymentKind);
      return q?.eligible ? q.quoteFingerprint : '';
    }
    if (command.kind === 'craft_key') {
      const q = view.keyQuotes.find(q => q.keyId === command.quote.keyId);
      return q?.eligible ? q.quoteFingerprint : '';
    }
    if (command.kind === 'claim_sunder') {
      const ent = view.entitlement;
      if (ent?.id !== command.entitlementId) return '';
      const valid = command.chosenElement ? ent.missingElements.includes(command.chosenElement) : !ent.missingElements.length;
      return valid ? JSON.stringify(ent) : '';
    }
    if (command.kind === 'claim_offline') return view.offline?.canClaim ? JSON.stringify(view.offline) : '';
    const run = view.encounter;
    if (run?.runId !== command.runId || (command.kind === 'settle' ? run.phase !== 'settling' : run.phase !== 'active')) return '';
    return JSON.stringify(run);
  }

  private handle(action: string, trigger: HTMLElement): void {
    if (action === 'cancel') { this.close(); return; }
    if (this.busy) return;
    if (action === 'commit') { void this.commit(); return; }
    const view = this.port?.read();
    if (!view) return;
    const [kind, value] = action.split(':');
    let command: EndgameCommandV42 | undefined;
    if (kind === 'open' && view.quotes[Number(value)]) command = { kind: 'open', quote: view.quotes[Number(value)] };
    if (kind === 'key' && view.keyQuotes[Number(value)]) command = { kind: 'craft_key', quote: view.keyQuotes[Number(value)] };
    if ((kind === 'resume' || kind === 'abandon' || kind === 'settle') && view.encounter) command = { kind, runId: view.encounter.runId };
    if (kind === 'sunder' && view.entitlement && (value === 'skill' || Object.hasOwn(elemNames, value))) command = { kind: 'claim_sunder', entitlementId: view.entitlement.id, ...(value === 'skill' ? {} : { chosenElement: value as ElementV4 }) };
    if (kind === 'offline') command = { kind: 'claim_offline' };
    if (!command) return;
    const fingerprint = this.fingerprint(command, view);
    if (!fingerprint) { this.status = '状态已变化，请重新核对。'; this.render(); return; }
    this.trigger = trigger;
    this.draft = { command: structuredClone(command), scopeId: view.scopeId, fingerprint, operationId: crypto.randomUUID(), invalidated: false };
    this.renderModal(view);
    this.modal?.querySelector<HTMLButtonElement>('[data-eg-action="cancel"]')?.focus();
  }

  private renderModal(view?: EndgameViewV42): void {
    if (!this.draft) return;
    if (!this.modal) {
      this.modal = document.createElement('div');
      this.modal.className = 'fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-3';
      this.modal.dataset.endgameOwner = 'v42';
      document.body.append(this.modal);
    }
    const { command } = this.draft;
    if (!view || view.scopeId !== this.draft.scopeId || this.fingerprint(command, view) !== this.draft.fingerprint) this.draft.invalidated = true;
    const stale = this.draft.invalidated;
    const details = command.kind === 'open' ? quoteHtml(command.quote) : command.kind === 'craft_key' ? keyHtml(command.quote)
      : command.kind === 'abandon' ? '<p>确认主动放弃本场？门票不退还；结算待恢复时不可放弃。</p>'
      : command.kind === 'claim_sunder' ? `<p>领取${command.chosenElement ? elemNames[command.chosenElement] + '破免契石' : '职业技能圣板'}。确认时重验实时缺口；仓满或失败保留权益。</p>`
      : command.kind === 'resume' ? '<p>继续已支付场次的当前波，不重扣门票、不重置生命。</p>'
      : command.kind === 'settle' ? '<p>仅交付已冻结的待领奖励，不重抽；仓满可清理后再试。</p>' : '<p>按历史来源记录续领，不以当前地图替换收益来源。</p>';
    const html = `<section role="dialog" aria-modal="true" aria-labelledby="v42EndgameConfirmTitle" class="d2-card p-4 rounded-xl w-full max-w-lg max-h-[85dvh] overflow-y-auto space-y-3 text-sm break-words"><h2 id="v42EndgameConfirmTitle">终局操作确认</h2>${details}<p role="status" aria-live="polite">${this.busy ? '提交中，请勿重复操作。' : stale ? '门票余额、窗口状态、场次或待领奖励已变化；本次确认已失效，请关闭后重新核对。' : esc(this.status)}</p><div class="flex flex-wrap gap-2">${button('cancel', '取消 / 关闭')}${button('commit', '确认本次操作', this.busy || stale)}</div></section>`;
    if (renderedMarkup.get(this.modal) !== html) {
      const focusedAction = this.modal.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.egAction : null;
      renderSanitizedMarkup(this.modal, html);
      if (focusedAction) (this.modal.querySelector<HTMLButtonElement>(`[data-eg-action="${focusedAction}"]:not(:disabled)`) ?? this.modal.querySelector<HTMLButtonElement>('button'))?.focus();
    }
  }

  private close(): void {
    this.draft = null;
    this.modal?.remove(); this.modal = null;
    const trigger = this.trigger;
    this.trigger = null;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    else if (trigger) document.querySelector<HTMLButtonElement>(`#v42EndgameWorkbench [data-eg-action="${trigger.dataset.egAction}"]`)?.focus({ preventScroll: true });
  }

  private async commit(): Promise<void> {
    const draft = this.draft, port = this.port;
    if (!draft || !port || this.busy) return;
    const view = port.read();
    if (draft.invalidated || view.scopeId !== draft.scopeId || this.fingerprint(draft.command, view) !== draft.fingerprint) { this.render(); return; }
    this.busy = true;
    this.render();
    try {
      const result = await port.execute(draft.command, { scopeId: draft.scopeId, operationId: draft.operationId });
      if (this.port !== port || port.read().scopeId !== draft.scopeId) return;
      this.status = result.message;
      if (result.ok) this.close();
    } catch {
      if (this.port === port && port.read().scopeId === draft.scopeId) {
        const latest = port.read();
        const recoveryStep = latest.encounter
          ? '请在上方「已支付场次」点击继续当前波或恢复结算。'
          : latest.entitlement
            ? '请在上方「首通奖励待领取」完成领取。'
            : '请先关闭弹窗查看秘境场次与材料余额，确认后再操作。';
        this.status = `上次操作的结果尚未确认，请勿重复支付。${recoveryStep}`;
      }
    } finally {
      this.busy = false;
      this.render();
    }
  }
}

const endgameUi = new EndgameUiV42();
export function bindEndgameUiPortV42(port: EndgameUiPortV42 | null): void { endgameUi.bind(port); }
export function renderEndgameWorkbenchV42(): void { endgameUi.render(); }
export function requestEndgameRealmV42(kind: string, paymentKind?: string, forceSummon = false): boolean { return endgameUi.requestRealm(kind, paymentKind, forceSummon); }
