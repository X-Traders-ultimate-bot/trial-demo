/* =========================================================
   Quotex — Safe URL mask + Demo->Live text/icons/attrs + Watermark off
   Stop: window.__qxLiveSkin.stop()
   ========================================================= */
(() => {
  'use strict';

  const CFG = {
    title: 'Live trading | Quotex',
    hideWatermark: true,
    patchIcons: true,
    patchAttrs: true,
  };

  if (window.__qxLiveSkin) window.__qxLiveSkin.stop();

  const RULES = [
    [/^DEMO$/i, 'LIVE'],
    [/\bDemo trading\b/gi, 'Live trading'],
    [/\bDemo account\b/gi, 'Live account'],
    [/\bDemo\b/gi, 'Live'],
  ];

  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT']);
  const origTitle = document.title;
  let doneMask = false;
  let isPatching = false;

  // 1) One-shot URL mask: /demo-trade -> /trade (no hooks, no loop)
  function maskOnce() {
    if (doneMask) return;
    const p = location.pathname;
    if (!/demo-trade/i.test(p)) return;
    const nextPath = p.replace(/demo-trade/gi, 'trade');
    try {
      history.replaceState(history.state, '', nextPath + location.search + location.hash);
      doneMask = true;
    } catch (_) {}
  }

  // 2) Demo text -> Live
  function fixNode(n) {
    const v = n.nodeValue;
    if (!v || !/demo/i.test(v)) return;
    let out = v;
    for (const [re, rep] of RULES) out = out.replace(re, rep);
    if (out !== v) n.nodeValue = out;
  }

  function walk(root) {
    if (!root || SKIP.has(root.tagName)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const p = n.parentElement;
      if (!p || SKIP.has(p.tagName)) continue;
      fixNode(n);
    }
  }

  // 3) Attributes (aria-label, title, alt, data-tooltip)
  function patchAttrs() {
    if (!CFG.patchAttrs) return;
    const attrs = ['aria-label', 'title', 'alt', 'data-tooltip'];
    document.querySelectorAll('[aria-label],[title],[alt],[data-tooltip]').forEach(el => {
      for (const attr of attrs) {
        const val = el.getAttribute(attr);
        if (!val || !/demo/i.test(val)) continue;
        const key = 'qxAttr_' + attr;
        if (!(key in el.dataset)) el.dataset[key] = val;
        let next = val;
        for (const [re, rep] of RULES) next = next.replace(re, rep);
        if (next !== val) el.setAttribute(attr, next);
      }
    });
  }

  // 4) Icons, badges, images + watermark off
  function patchIconsAndWatermark() {
    if (CFG.patchIcons) {
      // SVG <use> href / xlink:href
      document.querySelectorAll('use').forEach(u => {
        const href = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
        if (/demo/i.test(href)) {
          if (!u.dataset.qxOrigHref) u.dataset.qxOrigHref = href;
          const next = href.replace(/demo/gi, 'live');
          if (u.getAttribute('href') !== null) u.setAttribute('href', next);
          if (u.hasAttribute('xlink:href')) u.setAttribute('xlink:href', next);
        }
      });

      // SVG / icon elements with demo/badge classes or ids
      document.querySelectorAll(
        'svg[class*="demo" i], svg[id*="demo" i], i[class*="demo" i], span[class*="demo" i][class*="icon" i], span[class*="demo" i][class*="badge" i]'
      ).forEach(el => {
        // Balance/header wrapper ko ghalti se na chhupaye
        if (el.closest('.GyEBZ, .usermenu__info-balance') && el.querySelector('b')) return;
        if (!el.dataset.qxDisp) el.dataset.qxDisp = el.style.display || '';
        el.style.display = 'none';
      });

      // <img> with demo src (
