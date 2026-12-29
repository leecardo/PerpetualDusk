/**
 * PerpetualDusk V4.3 (v4.3.0.24) · Battle Interactive DOM Stability & Pointer-Press Guard
 * Prevents 60Hz HD-2D VSync / wave-clear `innerHTML` re-renders from tearing down `<button>` nodes
 * mid-click (`mousedown`/`pointerdown` -> `mouseup`/`click`), while also recovering pressed action
 * targets if a forced render replaced the child node before `click` dispatched.
 */

import { nowMonotonicMs } from '../../core-sim/ports';

const TRACKED_ACTION_ATTRS_V43 = [
  'data-dag-next',
  'data-dag-skip',
  'data-promote-diff',
  'data-recycle-diff',
  'data-open-cow-level',
  'data-switch-diff',
  'data-guide-act',
  'data-drawer-next',
  'data-drawer-extract',
  'data-wp-act-tab',
  'data-wp-preview',
  'data-wp-request-go',
  'data-wp-confirm-go',
  'data-wp-cancel-go',
  'data-wp-close-preview',
  'data-wp-return-codex',
  'data-toggle-tz-follow',
  'data-track-mode',
] as const;

const POINTER_PRESS_HOLD_MS_V43 = 480;

interface GuardedContainerElV43 extends HTMLElement {
  _v43GuardBound?: boolean;
  _v43LastHtml?: string;
  _v43DeferredHtml?: string;
  _v43PressedUntilMs?: number;
  _v43LastPressedSelector?: string | null;
  _v43LastPressedAtMs?: number;
}

function capturePressedActionSelectorV43(target: HTMLElement | null): string | null {
  if (!target || typeof target.closest !== 'function') return null;
  for (const attr of TRACKED_ACTION_ATTRS_V43) {
    const matched = target.closest(`[${attr}]`);
    if (matched) {
      const val = matched.getAttribute(attr);
      return val !== null && val !== '' ? `[${attr}="${val}"]` : `[${attr}]`;
    }
  }
  if (target.closest('.dag-cow-btn')) return '.dag-cow-btn';
  return null;
}

function flushDeferredHtmlIfReadyV43(el: GuardedContainerElV43): void {
  el._v43PressedUntilMs = 0;
  const deferred = el._v43DeferredHtml;
  if (deferred === undefined) return;
  el._v43DeferredHtml = undefined;
  const hasChildren = Array.isArray((el as any).children) ? el.children.length > 0 : Boolean(el.innerHTML);
  if (el._v43LastHtml === deferred && (hasChildren || deferred === '')) return;
  el._v43LastHtml = deferred;
  el.innerHTML = deferred;
}

export function bindInteractivePressGuardV43(rawEl: HTMLElement | null): void {
  const el = rawEl as GuardedContainerElV43 | null;
  if (!el || el._v43GuardBound || typeof el.addEventListener !== 'function') return;
  el._v43GuardBound = true;

  const onPressStart = (ev: Event) => {
    const t = ev.target as HTMLElement | null;
    if (!t || typeof t.closest !== 'function') return;
    const btn = t.closest('button');
    const sel = capturePressedActionSelectorV43(t);
    if (!btn && !sel) return;
    const now = nowMonotonicMs();
    el._v43PressedUntilMs = now + POINTER_PRESS_HOLD_MS_V43;
    if (sel) {
      el._v43LastPressedSelector = sel;
      el._v43LastPressedAtMs = now;
    }
  };

  const onPressRelease = () => {
    if (!el._v43PressedUntilMs) return;
    setTimeout(() => {
      if ((el._v43PressedUntilMs || 0) > 0) flushDeferredHtmlIfReadyV43(el);
    }, 0);
  };

  el.addEventListener('pointerdown', onPressStart, true);
  el.addEventListener('mousedown', onPressStart, true);
  el.addEventListener('touchstart', onPressStart, { capture: true, passive: true });
  el.addEventListener('pointerup', onPressRelease, true);
  el.addEventListener('mouseup', onPressRelease, true);
  el.addEventListener('touchend', onPressRelease, { capture: true, passive: true });
  el.addEventListener('pointercancel', () => flushDeferredHtmlIfReadyV43(el), true);
  el.addEventListener('mouseleave', () => flushDeferredHtmlIfReadyV43(el), true);
}

export function beginInteractiveActionCommitV43(rawEl: HTMLElement | null): void {
  const el = rawEl as GuardedContainerElV43 | null;
  if (!el) return;
  el._v43PressedUntilMs = 0;
  el._v43DeferredHtml = undefined;
}

export function resolveInteractiveTargetV43(rawContainer: HTMLElement | null, ev: Event): HTMLElement | null {
  const container = rawContainer as GuardedContainerElV43 | null;
  const rawTarget = (ev.target as HTMLElement | null) ?? null;
  if (!container) return rawTarget;
  if (rawTarget && rawTarget !== container) {
    container._v43LastPressedSelector = null;
    return rawTarget;
  }
  const sel = container._v43LastPressedSelector;
  const atMs = container._v43LastPressedAtMs || 0;
  container._v43LastPressedSelector = null;
  if (sel && nowMonotonicMs() - atMs <= POINTER_PRESS_HOLD_MS_V43 + 120) {
    const recovered = container.querySelector<HTMLElement>(sel);
    if (recovered) return recovered;
  }
  return rawTarget;
}

export function patchInteractiveHtmlV43(
  rawEl: HTMLElement | null,
  nextHtml: string,
  force = false,
): boolean {
  const el = rawEl as GuardedContainerElV43 | null;
  if (!el) return false;
  bindInteractivePressGuardV43(el);
  if (force) {
    el._v43PressedUntilMs = 0;
    el._v43DeferredHtml = undefined;
  } else if ((el._v43PressedUntilMs || 0) > nowMonotonicMs()) {
    el._v43DeferredHtml = nextHtml;
    return false;
  }
  el._v43DeferredHtml = undefined;
  const hasChildren = Array.isArray((el as any).children) ? el.children.length > 0 : Boolean(el.innerHTML);
  if (el._v43LastHtml === nextHtml && (hasChildren || nextHtml === '')) {
    return false;
  }
  el._v43LastHtml = nextHtml;
  el.innerHTML = nextHtml;
  return true;
}
