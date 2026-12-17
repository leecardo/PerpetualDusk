/** Preserve user disclosure choices across periodic HTML refreshes, keyed by content identity. */
const states = new WeakMap<HTMLElement, Map<string, boolean>>();

export function replaceHtmlPreservingDetails(root: HTMLElement, html: string): void {
  let saved = states.get(root);
  if (!saved) { saved = new Map(); states.set(root, saved); }
  for (const detail of root.querySelectorAll<HTMLDetailsElement>('details[data-detail-key]')) {
    saved.set(detail.dataset.detailKey!, detail.open);
  }
  root.innerHTML = html;
  for (const detail of root.querySelectorAll<HTMLDetailsElement>('details[data-detail-key]')) {
    const open = saved.get(detail.dataset.detailKey!);
    if (open !== undefined) detail.open = open;
  }
}
