(() => {
  'use strict';
  const VERSION = 6;
  if (window.qxmask?.stop) { try { window.qxmask.stop(); } catch (_) {} }

  const CFG = {
    SPRITE: 'https://quotex.com/profile/images/spritemap.svg',
    DEMO_ICON: 'icon-academic',
    LIVE_ICON: 'icon-live-trading',
    TRIGGER_SEL: '.qx-usermenu-trigger',
    OPTION_SEL: '.qx-usermenu-account-option',
    LABEL_TRIGGER: 'Live account',
    LABEL_ROW: 'Live',
    POLL_MS: 800,
    RETRY_MS: 250,
    MAX_TRIES: 10,
  };

  let demo = true, alive = true;
  const undo = [], timers = new Set(), tries = new WeakMap(), overlays = new WeakMap();

  const wait = (fn, ms) => {
    if (!alive) return;
    const id = setTimeout(() => { timers.delete(id); if (alive) fn(); }, ms);
    timers.add(id);
  };

  const wmStyle = document.createElement('style');
  wmStyle.textContent = `#graph [class*="watermark" i],[data-watermark],.chart [class*="watermark" i]{display:none!important}`;
  const uiStyle = document.createElement('style');
  uiStyle.textContent = `.qx-ov{position:absolute;display:flex;align-items:center;gap:6px;pointer-events:none;z-index:99999;overflow:hidden;color:inherit;font:inherit}.qx-ov svg{width:16px;height:16px;flex:0 0 auto}.qx-ov span{white-space:nowrap}`;

  const mountStyles = () => {
    const h = document.head || document.documentElement;
    if (h && !wmStyle.isConnected) h.append(wmStyle, uiStyle);
  };
  mountStyles();
  undo.push(() => { wmStyle.remove(); uiStyle.remove(); });

  const swapText = s => s.replace(/\bdemo\b/gi, m => m === m.toUpperCase() ? 'LIVE' : 'Live').replace(/демо/gi, 'Live');

  const deepAll = (sel, root = document) => {
    const out = [];
    (function walk(r) {
      if (!r || typeof r.querySelectorAll !== 'function') return;
      r.querySelectorAll('*').forEach(el => {
        if (el.matches?.(sel)) out.push(el);
        if (el.shadowRoot) walk(el.shadowRoot);
      });
    })(root);
    return out;
  };

  const maskRoot = root => {
    if (!alive || !root) return;
    root.querySelectorAll('use').forEach(u => {
      const h = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
      if (!h.includes(CFG.DEMO_ICON)) return;
      u.setAttribute('href', `${CFG.SPRITE}#${CFG.LIVE_ICON}`);
      u.removeAttribute('xlink:href');
      u.closest('svg')?.classList?.replace?.(CFG.DEMO_ICON, CFG.LIVE_ICON);
    });
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) {
      if (/demo|демо/i.test(n.nodeValue)) {
        const next = swapText(n.nodeValue);
        if (next !== n.nodeValue) n.nodeValue = next;
      }
    }
  };

  const syncBox = (host, parent, box) => {
    if (!alive || !host.isConnected || !parent.isConnected) return;
    const r = host.getBoundingClientRect(), pr = parent.getBoundingClientRect();
    Object.assign(box.style, {
      left: `${r.left - pr.left}px`,
      top: `${r.top - pr.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
    });
  };

  const overlay = host => {
    if (!alive || !host?.isConnected) return;
    const parent = host.parentElement;
    if (!parent) return;

    let entry = overlays.get(host);
    if (!entry) {
      host.style.setProperty('filter', 'opacity(0)', 'important');
      if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
      const box = document.createElement('div');
      box.className = 'qx-ov';
      box.innerHTML = `<svg><use href="${CFG.SPRITE}#${CFG.LIVE_ICON}"></use></svg><span>${host.matches?.(CFG.TRIGGER_SEL) ? CFG.LABEL_TRIGGER : CFG.LABEL_ROW}</span>`;
      parent.append(box);
      const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => syncBox(host, parent, box)) : null;
      ro?.observe(host);
      entry = { box, ro };
      overlays.set(host, entry);
      undo.push(() => { ro?.disconnect(); box.remove(); host.style.removeProperty('filter'); });
    }
    syncBox(host, parent, entry.box);
  };

  const ensure = host => {
    if (!alive || !host?.isConnected) return;
    if (host.shadowRoot) { maskRoot(host.shadowRoot); return; }
    const n = tries.get(host) || 0;
    if (n >= CFG.MAX_TRIES) { overlay(host); return; }
    tries.set(host, n + 1);
    wait(() => ensure(host), CFG.RETRY_MS);
  };

  const apply = () => {
    if (!alive) return;
    mountStyles();
    wmStyle.disabled = !demo;
    if (!demo) return;
    const t = document.querySelector(CFG.TRIGGER_SEL);
    if (t) ensure(t);
    deepAll(CFG.OPTION_SEL).forEach(ensure);
  };

  const onReady = () => apply();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady, { once: true });
  }
  window.addEventListener('load', onReady, { once: true });
  undo.push(() => {
    document.removeEventListener('DOMContentLoaded', onReady);
    window.removeEventListener('load', onReady);
  });

  const iv = setInterval(apply, CFG.POLL_MS);
  undo.push(() => clearInterval(iv));

  const mo = typeof MutationObserver === 'function' ? new MutationObserver(apply) : null;
  if (mo && document.documentElement) mo.observe(document.documentElement, { childList: true, subtree: true });
  undo.push(() => mo?.disconnect());

  apply();

  window.qxmask = {
    __v: VERSION,
    apply,
    setDemo(v) { demo = Boolean(v); wmStyle.disabled = !demo; apply(); },
    status() {
      const t = document.querySelector(CFG.TRIGGER_SEL);
      return { version: VERSION, alive, demo, triggerFound: Boolean(t), rows: deepAll(CFG.OPTION_SEL).length };
    },
    stop() {
      if (!alive) return;
      alive = false;
      timers.forEach(id => clearTimeout(id));
      timers.clear();
      undo.splice(0).reverse().forEach(fn => { try { fn(); } catch (_) {} });
      delete window.qxmask;
    },
  };
})();
