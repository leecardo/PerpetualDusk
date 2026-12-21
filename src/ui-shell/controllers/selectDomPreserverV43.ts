/**
 * PerpetualDusk V4.3 · Native <select> Open-Popup & DOM Node Preserver
 * Prevents periodic 25Hz/wave-clear background `renderAll()` refreshes from replacing
 * `<select>` elements or mutating `.innerHTML` while options are unchanged or focused/expanded.
 */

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
    const prevValue = desiredValue || sel.value;
    sel.innerHTML = nextOptionsHtml;
    (sel as unknown as { _v43OptsHtml?: string })._v43OptsHtml = nextOptionsHtml;
    if (prevValue && Array.from(sel.options).some((o) => o.value === prevValue)) {
      sel.value = prevValue;
    }
    return;
  }

  if (forceValue && desiredValue && Array.from(sel.options).some((o) => o.value === desiredValue)) {
    if (sel.value !== desiredValue) sel.value = desiredValue;
  }
}
