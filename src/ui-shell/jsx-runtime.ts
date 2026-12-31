/**
 * Lightweight Preact-Compatible JSX / VDOM Runtime (`src/ui-shell/jsx-runtime.ts`)
 * Supports both build-time/SSR `renderToString(<AppShell />)` and browser DOM `mountVNode(<AppShell />, root)`
 * with zero external runtime weight, while remaining 100% compatible with Preact (`h`, `Fragment`).
 */

declare global {
  namespace JSX {
    type IntrinsicElements = Record<keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap, Record<string, unknown>>;
  }
}

export interface VNode {
  type: string | typeof Fragment | ((props: any) => VNode | null);
  props: Record<string, any>;
  children: any[];
}

export function Fragment(props: { children?: any }): any {
  return props.children;
}

function flattenChildren(input: any[], out: any[] = []): any[] {
  for (const ch of input) {
    if (Array.isArray(ch)) flattenChildren(ch, out);
    else if (ch !== null && ch !== undefined && ch !== false && ch !== true) out.push(ch);
  }
  return out;
}

export function h(type: any, props: Record<string, any> | null, ...rawChildren: any[]): VNode {
  const children = flattenChildren(rawChildren);
  return {
    type,
    props: props ? { ...props, children } : { children },
    children,
  };
}

const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderToString(node: any): string {
  if (node === null || node === undefined || node === false || node === true) return '';
  if (typeof node === 'string' || typeof node === 'number') return escapeHtml(String(node));
  if (Array.isArray(node)) return node.map(renderToString).join('');

  const vnode = node as VNode;
  if (vnode.type === Fragment) {
    return renderToString(vnode.children);
  }
  if (typeof vnode.type === 'function') {
    return renderToString(vnode.type(vnode.props));
  }

  const tag = String(vnode.type);
  const attrs: string[] = [];
  let rawInnerHtml: string | null = null;

  for (const [k, v] of Object.entries(vnode.props || {})) {
    if (k === 'children' || k === 'key' || k === 'ref' || typeof v === 'function' || v === undefined || v === null || v === false) {
      continue;
    }
    if (k === 'dangerouslySetInnerHTML' && v && typeof v.__html === 'string') {
      rawInnerHtml = v.__html;
      continue;
    }
    if (k === 'defaultChecked' || k === 'checked') {
      if (v) attrs.push('checked');
      continue;
    }
    if (k === 'disabled' || k === 'selected' || k === 'readOnly') {
      if (v) attrs.push(k.toLowerCase());
      continue;
    }
    const attrName =
      k === 'className' ? 'class'
      : k === 'htmlFor' ? 'for'
      : k === 'maxLength' ? 'maxlength'
      : k === 'tabIndex' ? 'tabindex'
      : k === 'colSpan' ? 'colspan'
      : k === 'rowSpan' ? 'rowspan'
      : k;
    if (v === true) {
      attrs.push(attrName);
    } else {
      attrs.push(`${attrName}="${escapeHtml(String(v))}"`);
    }
  }

  const openTag = attrs.length > 0 ? `<${tag} ${attrs.join(' ')}>` : `<${tag}>`;
  if (VOID_ELEMENTS.has(tag.toLowerCase())) {
    return attrs.length > 0 ? `<${tag} ${attrs.join(' ')} />` : `<${tag} />`;
  }
  const hasOnlyElementChildren = vnode.children.length > 1 && vnode.children.every((c: any) => c && typeof c === 'object');
  const inner = rawInnerHtml !== null ? rawInnerHtml : vnode.children.map(renderToString).join(hasOnlyElementChildren ? String.fromCharCode(10) : '');
  return `${openTag}${inner}</${tag}>`;
}

export function mountVNode(vnode: VNode, container: HTMLElement): void {
  if (!container) return;
  // Hydrate empty SPA root (<div id="app"></div> in Vite dev / standard multi-file build);
  // preserve pre-rendered SSR DOM when already present (singlefile build).
  if (!container.firstElementChild) {
    container.innerHTML = renderToString(vnode);
  }
}
