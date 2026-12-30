import DOMPurify from 'dompurify';

const lastMarkup = new WeakMap<HTMLElement, string>();

export function renderSafeHtml(target: HTMLElement | null, html: string) {
  if (!target) return;
  if (html === '') target.replaceChildren();
  else target.replaceChildren(DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style'],
    RETURN_DOM_FRAGMENT: true,
  }));
  lastMarkup.set(target, html);
}

// 仅用于独占的展示区；表单或有其他 DOM 写入者的容器仍使用 renderSafeHtml。
export function renderSafeHtmlIfChanged(target: HTMLElement | null, html: string) {
  if (!target || (lastMarkup.get(target) === html && target.hasChildNodes() === (html !== ''))) return;
  renderSafeHtml(target, html);
}
