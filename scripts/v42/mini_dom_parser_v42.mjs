/** Narrow inert-DOM support for the existing Node UI harness; browser tests validate real parsing. */
import { createIsolatedViewportContext } from '../v41/m4_mini_dom_harness.mjs';

export function installMiniDomParserV42(ctx, width, height) {
  globalThis.DOMParser = class {
    parseFromString(html) {
      const parsed = createIsolatedViewportContext(html, width, height).document;
      const walk = node => node.children.flatMap(child => [child, ...walk(child)]);
      const nodes = walk(parsed.body);
      for (const node of [parsed.body, ...nodes]) {
        Object.defineProperty(node, 'attributes', { value: Object.entries(node.attributes).map(([name, value]) => ({ name, value })), configurable: true });
        Object.defineProperty(node, 'childNodes', { get: () => node.children });
      }
      parsed.body.querySelectorAll = () => nodes;
      return parsed;
    }
  };
  ctx.document.importNode = function clone(node) {
    const copy = ctx.document.createElement(node.tagName);
    for (const { name, value } of node.attributes) copy.setAttribute(name, value);
    copy.textContent = node._text;
    for (const child of node.children) copy.appendChild(clone(child));
    return copy;
  };
}
