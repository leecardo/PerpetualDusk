/**
 * PerpetualDusk V4.3 · Unified Interactive Control Focus Guard & DOM Node Preserver
 * Layer 1: Defers passive background 25Hz/wave-clear container rebuilds whenever an interactive
 *          form control (`<select>`, text/number `<input>`, `<textarea>`) inside that container
 *          currently holds focus, automatically flushing once `change` or `focusout` fires.
 * Layer 2: Preserves `<select>` options and `<input>` values in-place across active re-renders.
 */

const NON_TEXTUAL_INPUT_TYPES_V43 = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'image',
]);

let _passiveGuardDeferredCountV43 = 0;
let _passiveGuardFlushPendingV43 = false;
let _passiveGuardBoundDocV43: Document | null = null;
let _passiveGuardFlushCallbackV43: (() => void) | null = null;

export function isInteractiveElementV43(el: Element | null | undefined): boolean {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'SELECT' || tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const inpType = String((el as HTMLInputElement).type || 'text').toLowerCase();
    return !NON_TEXTUAL_INPUT_TYPES_V43.has(inpType);
  }
  return false;
}

export function isInteractiveControlFocusedInsideV43(container: Element | null | undefined): boolean {
  if (!container || typeof document === 'undefined') return false;
  const active = document.activeElement;
  if (!active || !isInteractiveElementV43(active)) return false;
  return container === active || (typeof container.contains === 'function' && container.contains(active));
}

export function ensureGlobalFocusGuardFlushBoundV43(onFlush: () => void): void {
  _passiveGuardFlushCallbackV43 = onFlush;
  if (typeof document === 'undefined' || _passiveGuardBoundDocV43 === document) return;
  _passiveGuardBoundDocV43 = document;

  const tryFlushDeferred = () => {
    if (!_passiveGuardFlushPendingV43) return;
    _passiveGuardFlushPendingV43 = false;
    _passiveGuardFlushCallbackV43?.();
  };

  document.addEventListener('change', (ev) => {
    if (isInteractiveElementV43(ev.target as Element | null)) {
      tryFlushDeferred();
    }
  });
  document.addEventListener('focusout', () => {
    tryFlushDeferred();
  });
}

export function markPassiveFocusGuardDeferredV43(): void {
  _passiveGuardDeferredCountV43 += 1;
  _passiveGuardFlushPendingV43 = true;
}

export function getGlobalFocusGuardStatsV43(): {
  readonly deferredCount: number;
  readonly flushPending: boolean;
} {
  return {
    deferredCount: _passiveGuardDeferredCountV43,
    flushPending: _passiveGuardFlushPendingV43,
  };
}

function selectHasOptionValueV43(sel: HTMLSelectElement, val: string): boolean {
  const list = Array.from((sel.options ?? sel.children ?? []) as ArrayLike<Element & { value?: string }>);
  if (list.length === 0) return true;
  return list.some((o) => (o.value ?? o.getAttribute?.('value')) === val);
}

export function syncSelectOptionsPreservingOpenV43(
  sel: HTMLSelectElement | null,
  nextOptionsHtml: string,
  desiredValue?: string,
  forceValue = false,
): void {
  if (!sel) return;
  const cached = (sel as unknown as { _v43OptsHtml?: string })._v43OptsHtml;
  const isFocused = typeof document !== 'undefined' && document.activeElement === sel;

  if (cached !== nextOptionsHtml && !isFocused) {
    const prevValue = desiredValue !== undefined ? desiredValue : sel.value;
    sel.innerHTML = nextOptionsHtml;
    (sel as unknown as { _v43OptsHtml?: string })._v43OptsHtml = nextOptionsHtml;
    if (prevValue !== undefined && selectHasOptionValueV43(sel, prevValue)) {
      sel.value = prevValue;
    }
    return;
  }

  if (forceValue && desiredValue !== undefined && !isFocused) {
    if (selectHasOptionValueV43(sel, desiredValue) && sel.value !== desiredValue) {
      sel.value = desiredValue;
    }
  }
}

export function syncInputValuePreservingFocusV43(
  inp: HTMLInputElement | HTMLTextAreaElement | null,
  desiredValue: string,
  bounds?: { readonly min?: number | string; readonly max?: number | string },
): void {
  if (!inp) return;
  if (bounds && inp.tagName.toUpperCase() === 'INPUT') {
    if (bounds.min !== undefined) inp.setAttribute('min', String(bounds.min));
    if (bounds.max !== undefined) inp.setAttribute('max', String(bounds.max));
  }
  const isFocused = typeof document !== 'undefined' && document.activeElement === inp;
  if (!isFocused && inp.value !== desiredValue) {
    inp.value = desiredValue;
  }
}
