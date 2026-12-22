/* =========================================================
   Quotex — URL mask + Demo->Live text/icons + Watermark off
   Stop: window.__qxLiveSkin.stop()
   ========================================================= */
(() => {
  'use strict';

  const CFG = {
    title: 'Live trading | Quotex',
    maskedPath: '/en/trade', // sirf display mask; agar loop aaye to null kar do
    maskUrl: true,
    hideWatermark: true,
  };

  if (window.__qxLiveSkin) window.__qxLiveSkin.stop();

  const RULES = [
    [/^DEMO$/i, 'LIVE'],
    [/\bDemo trading\b/gi, 'Live trading'],
    [/\bDemo account\b/gi, 'Live account'],
    [/\bDemo\b/gi, 'Live'],
  ];

  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT']);
  const origUrl = location.href;
  const origTitle = document.title;
  let isPatching = false;
  let lastMaskAt = 0;

  // 1) Loop-safe URL mask (same-origin only, rate-limited)
  function maskUrl() {
    if (!CFG.maskUrl || !CFG.maskedPath) return;
    const now = Date.now();
    if (now - lastMaskAt < 800) return;
    if (location.pathname !== CFG.maskedPath) {
      try {
        lastMaskAt = now;
        history.replaceState(history.state, '', CFG.maskedPath + location.search + location.hash);
      } catch (_) {}
    }
  }

  // Hook pushState/replaceState gently so app router doesn't fight it
  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);
  history.pushState = function (state, unused, url) {
    const res = origPush(state, unused, url);
    maskUrl();
    return res;
  };
  history.replaceState = function (state, unused, url) {
    const res = origReplace(state, unused, url);
    if (Date.now() - lastMaskAt > 400) maskUrl();
    return res;
  };

  // 2) Demo text -> Live (without touching balance numbers)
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

  // 3) Demo icons + watermark removal
  function patchIconsAndWatermark() {
    document.querySelectorAll('use').forEach(u => {
      const href = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
      if (/demo/i.test(href)) {
        if (!u.dataset.qxOrigHref) u.dataset.qxOrigHref = href;
        const next = href.replace(/demo/gi, 'live');
        u.setAttribute('href', next);
        if (u.hasAttribute('xlink:href')) u.setAttribute('xlink:href', next);
      }
    });

    if (!CFG.hideWatermark) return;
    document.querySelectorAll(
      '[class*="watermark" i], [class*="demo-watermark" i], [id*="watermark" i], img[src*="watermark" i]'
    ).forEach(el => {
      if (!el.dataset.qxDisp) el.dataset.qxDisp = el.style.display || '';
      el.style.display = 'none';
    });
  }

  function apply() {
    if (isPatching) return;
    isPatching = true;
    try {
      if (document.title !== CFG.title && /demo/i.test(document.title)) {
        document.title = CFG.title;
      }
      if (document.body) walk(document.body);
      patchIconsAndWatermark();
      maskUrl();
    } finally {
      isPatching = false;
    }
  }

  let timer = null;
  const schedule = () => {
    if (isPatching || timer) return;
    timer = setTimeout(() => { timer = null; apply(); }, 180);
  };

  const mo = new MutationObserver(schedule);
  apply();
  mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  const onPop = () => maskUrl();
  window.addEventListener('popstate', onPop);

  window.__qxLiveSkin = {
    stop() {
      mo.disconnect();
      clearTimeout(timer);
      window.removeEventListener('popstate', onPop);
      history.pushState = origPush;
      history.replaceState = origReplace;
      try { history.replaceState(history.state, '', origUrl); } catch (_) {}
      document.title = origTitle;

      document.querySelectorAll('use[data-qx-orig-href]').forEach(u => {
        const orig = u.dataset.qxOrigHref;
        u.setAttribute('href', orig);
        if (u.hasAttribute('xlink:href')) u.setAttribute('xlink:href', orig);
        delete u.dataset.qxOrigHref;
      });

      document.querySelectorAll('[data-qx-disp]').forEach(el => {
        el.style.display = el.dataset.qxDisp;
        delete el.dataset.qxDisp;
      });
      console.log('[Quotex] skin OFF');
    }
  };

  console.log('%c[Quotex] Mask + Live skin ON', 'color:#0f0;font-weight:bold');
})();
