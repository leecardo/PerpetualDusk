import DOMPurify from 'dompurify';

export function renderSafeHtml(target: HTMLElement, html: string) {
  target.replaceChildren(DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style'],
    RETURN_DOM_FRAGMENT: true,
  }));
}

// 仅用于独占的展示区；表单或有其他 DOM 写入者的容器仍使用 renderSafeHtml。
const lastMarkup = new WeakMap<HTMLElement, string>();
export function renderSafeHtmlIfChanged(target: HTMLElement, html: string) {
  if (target.hasChildNodes() && lastMarkup.get(target) === html) return;
  renderSafeHtml(target, html);
  lastMarkup.set(target, html);
}
