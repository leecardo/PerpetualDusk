function createEventableDomEnv() {
  const docListeners = new Map();
  const winListeners = new Map();
  const elementsById = new Map();
  const makeEl = (id = '') => {
    const listeners = new Map();
    const classes = new Set();
    const el = {
      id, textContent: '', innerHTML: '', value: '', checked: false, disabled: false,
      style: { setProperty() {} }, dataset: {}, children: [],
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      setAttribute() {}, getAttribute: () => null, removeAttribute() {},
      appendChild: () => el, replaceChildren() {}, remove() {},
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      dispatch(type, ev) { for (const fn of [...(listeners.get(type) ?? [])]) fn(ev); },
      querySelector: () => el, querySelectorAll: () => [], closest: () => null, contains: () => false,
      getContext: () => null, focus() {}, select() {},
    };
    if (id) elementsById.set(id, el);
    return el;
  };
  const dummy = makeEl('dummy');
  const doc = {
    hidden: false, visibilityState: 'visible', documentElement: dummy, body: dummy,
    getElementById: (id) => elementsById.get(id) ?? makeEl(id),
    querySelector: () => dummy, querySelectorAll: () => [],
    addEventListener(type, fn) { if (!docListeners.has(type)) docListeners.set(type, new Set()); docListeners.get(type).add(fn); },
    removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
    dispatch(type, ev = {}) { for (const fn of [...(docListeners.get(type) ?? [])]) fn(ev); },
    createElement: () => makeEl(),
  };
  const win = {
    addEventListener(type, fn) { if (!winListeners.has(type)) winListeners.set(type, new Set()); winListeners.get(type).add(fn); },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    location: { reload() {} },
  };
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.CSS ??= { escape: String };
  return { doc, win };
}

export { createEventableDomEnv };
