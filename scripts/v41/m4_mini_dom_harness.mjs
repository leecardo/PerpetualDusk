/**
 * PerpetualDusk V4.1 (M4) · Zero-Dependency Interactive SSR + Event-Bubbling DOM Viewport Harness
 * Parses real `<AppShell />` SSR HTML (`renderAppShellSsrHtml()`) at isolated Desktop (1280x800)
 * and Mobile (390x844) viewports, enforces unique DOM IDs, supports innerHTML re-parsing, `<select>`
 * options, `closest('[data-*]')`, and bubbling click/change/input dispatch with console error trapping.
 */

class MiniClassList {
  constructor(node) { this.node = node; }
  _set() {
    const raw = String(this.node.attributes.class || '').trim();
    return new Set(raw ? raw.split(/\s+/) : []);
  }
  _save(s) { this.node.attributes.class = Array.from(s).join(' '); }
  add(...tokens) { const s = this._set(); for (const t of tokens) if (t) s.add(t); this._save(s); }
  remove(...tokens) { const s = this._set(); for (const t of tokens) s.delete(t); this._save(s); }
  contains(token) { return this._set().has(token); }
  toggle(token, force) {
    const has = this.contains(token);
    const next = force !== undefined ? Boolean(force) : !has;
    if (next) this.add(token); else this.remove(token);
    return next;
  }
}

function parseAttributes(attrStr) {
  const attrs = {};
  const re = new RegExp('([A-Za-z_:][-A-Za-z0-9_:.]*)(?:\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s"\\x27>]+)))?', 'g');
  let m;
  while ((m = re.exec(attrStr)) !== null) {
    const key = m[1];
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[key] = val.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  }
  return attrs;
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

async function dispatchCaptureAndBubbleAsync(targetNode, type) {
  const ev = {
    type, target: targetNode, currentTarget: targetNode, bubbles: true,
    stopped: false, immediateStopped: false, preventDefault() {},
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; this.immediateStopped = true; },
  };
  const path = [];
  for (let cur = targetNode; cur && cur instanceof MiniElement; cur = cur.parentNode) path.push(cur);
  for (let i = path.length - 1; i >= 1 && !ev.stopped; i--) {
    ev.currentTarget = path[i];
    for (const rec of path[i].listeners.get(type) || []) {
      if (rec.capture) { await rec.fn(ev); if (ev.immediateStopped) break; }
    }
  }
  for (let i = 0; i < path.length && !ev.stopped; i++) {
    ev.currentTarget = path[i];
    for (const rec of path[i].listeners.get(type) || []) {
      if (i === 0 || !rec.capture) { await rec.fn(ev); if (ev.immediateStopped) break; }
    }
  }
}

export class MiniElement {
  constructor(tagName, attrs, doc) {
    this.tagName = tagName.toUpperCase();
    this.attributes = { ...attrs };
    this.ownerDocument = doc;
    this.parentNode = null;
    this.children = [];
    this._text = '';
    this.listeners = new Map();
    this.classList = new MiniClassList(this);
    this.checked = 'checked' in attrs;
    this._value = attrs.value ?? '';
    this.dataset = {};
    this.style = {};
    if (attrs.id) doc.registerId(attrs.id, this);
  }
  get id() { return this.attributes.id || ''; }
  get className() { return this.attributes.class || ''; }
  set className(v) { this.attributes.class = String(v ?? ''); }
  get firstElementChild() { return this.children[0] || null; }
  get childElementCount() { return this.children.length; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get options() {
    if (this.tagName !== 'SELECT') return [];
    return this.children.filter((c) => c.tagName === 'OPTION');
  }
  get value() {
    if (this.tagName === 'SELECT') {
      if (this._value && this.options.some((o) => o.value === this._value)) return this._value;
      return this.options[0]?.value ?? '';
    }
    return this._value;
  }
  set value(v) { this._value = String(v ?? ''); }
  get textContent() {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v) {
    this.children = [];
    this._text = String(v ?? '');
    if (this.tagName === 'OPTION' && !('value' in this.attributes)) this._value = this._text;
    if (this.tagName === 'TEXTAREA') this._value = this._text;
  }
  get innerHTML() { return this._rawHtml || this.textContent; }
  set innerHTML(html) { this.parseMarkup(html); }
  parseMarkup(html) {
    this._rawHtml = String(html ?? '');
    this._text = '';
    this.children = [];
    parseHtmlIntoParent(this._rawHtml, this, this.ownerDocument);
  }
  getAttribute(name) { return name in this.attributes ? this.attributes[name] : null; }
  setAttribute(name, val) {
    this.attributes[name] = String(val);
    if (name === 'id') this.ownerDocument.registerId(String(val), this);
  }
  removeAttribute(name) { delete this.attributes[name]; }
  remove() {
    if (this.parentNode) {
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
      this.parentNode = null;
    }
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  insertBefore(child, before) {
    if (before && before.parentNode !== this) throw new Error('Reference node is not a child');
    if (child === before) return child;
    child.remove();
    if (!before) return this.appendChild(child);
    child.parentNode = this;
    this.children.splice(this.children.indexOf(before), 0, child);
    return child;
  }
  hasChildNodes() { return this.children.length > 0 || Boolean(this._text); }
  replaceChildren(...children) {
    if (children.length === 1 && children[0]?.miniFragmentHtml !== undefined) {
      this.parseMarkup(children[0].miniFragmentHtml);
      return;
    }
    this.textContent = '';
    for (const child of children) this.appendChild(child);
  }
  matchesSelector(sel) {
    if (sel.startsWith('#')) return this.id === sel.slice(1);
    if (sel.startsWith('[') && sel.endsWith(']')) {
      const inner = sel.slice(1, -1);
      const eq = inner.indexOf('=');
      if (eq < 0) return inner in this.attributes;
      const k = inner.slice(0, eq).trim();
      const v = inner.slice(eq + 1).trim().replace(new RegExp('^[\\x22\\x27]|[\\x22\\x27]$', 'g'), '');
      return this.attributes[k] === v;
    }
    return this.tagName === sel.toUpperCase();
  }
  contains(node) {
    for (let cur = node; cur; cur = cur.parentNode) if (cur === this) return true;
    return false;
  }
  closest(sel) {
    let cur = this;
    while (cur && cur instanceof MiniElement) {
      if (cur.matchesSelector(sel)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelector(sel) {
    for (const ch of this.children) {
      if (ch.matchesSelector(sel)) return ch;
      const found = ch.querySelector(sel);
      if (found) return found;
    }
    return null;
  }
  querySelectorAll(sel, acc = []) {
    for (const ch of this.children) {
      if (ch.matchesSelector(sel)) acc.push(ch);
      ch.querySelectorAll(sel, acc);
    }
    return acc;
  }
  addEventListener(type, fn, opts) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
    this.listeners.get(type).push({ fn, capture });
  }
  async triggerAsync(type) { return dispatchCaptureAndBubbleAsync(this, type); }
}

export function parseHtmlIntoParent(html, parent, doc) {
  const tagRe = /<!--[\s\S]*?-->|<\/([A-Za-z0-9-]+)\s*>|<([A-Za-z0-9-]+)([^>]*?)(\/?)>/g;
  const stack = [parent];
  let lastIdx = 0;
  let m;
  while ((m = tagRe.exec(html)) !== null) {
    const txt = html.slice(lastIdx, m.index);
    if (txt) {
      const clean = txt.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
      const top = stack[stack.length - 1];
      top._text += clean;
      if (top.tagName === 'OPTION' && !('value' in top.attributes)) top._value = top._text.trim();
    }
    lastIdx = tagRe.lastIndex;
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) {
      const closing = m[1].toUpperCase();
      while (stack.length > 1 && stack[stack.length - 1].tagName !== closing) stack.pop();
      if (stack.length > 1) stack.pop();
      continue;
    }
    const tag = m[2];
    const attrs = parseAttributes(m[3] || '');
    const selfClose = m[4] === '/' || VOID_TAGS.has(tag.toLowerCase());
    const el = new MiniElement(tag, attrs, doc);
    stack[stack.length - 1].appendChild(el);
    if (!selfClose) stack.push(el);
  }
  const tail = html.slice(lastIdx);
  if (tail) stack[stack.length - 1]._text += tail;
}

export function createIsolatedViewportContext(ssrHtml, width, height) {
  const duplicateIds = [];
  const idMap = new Map();
  const doc = {
    hidden: false,
    documentElement: { dataset: { uiTheme: 'hd2d_diorama' }, clientWidth: width, scrollWidth: width },
    registerId(id, el) {
      if (idMap.has(id) && idMap.get(id) !== el) {
        const prev = idMap.get(id);
        let attached = false;
        let p = prev.parentNode;
        while (p) { if (p === doc.body) attached = true; p = p.parentNode; }
        if (attached) duplicateIds.push(id);
      }
      idMap.set(id, el);
    },
    getElementById(id) { return idMap.get(id) || null; },
    querySelector(sel) { return doc.body.querySelector(sel); },
    querySelectorAll(sel) { return doc.body.querySelectorAll(sel); },
    createElement(tag) { return new MiniElement(tag, {}, doc); },
    addEventListener() {},
  };
  doc.body = new MiniElement('body', {}, doc);
  const appRoot = new MiniElement('div', { id: 'app' }, doc);
  doc.body.appendChild(appRoot);
  parseHtmlIntoParent(ssrHtml, appRoot, doc);

  const win = {
    innerWidth: width,
    innerHeight: height,
    document: doc,
    matchMedia: (q) => ({
      matches: q.includes('1024') ? width >= 1024 : q.includes('640') ? width >= 640 : false,
      addEventListener() {},
    }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
  };
  return { window: win, document: doc, duplicateIds, idCount: idMap.size };
}
