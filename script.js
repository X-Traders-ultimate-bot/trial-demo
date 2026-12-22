/* =========================================================
   Quotex — Demo -> Live skin (DOM-aligned)
   Stop: window.__qxLiveSkin.stop()
   ========================================================= */
(() => {
  'use strict';

  const CFG = {
    title: 'Live trading | Quotex',
    fakeBalance: '250.00 $', // apni desired value yahan likho, warna null
    rewriteLinks: true,      // /en/demo-trade -> /en/trade
    hideWatermark: true,
    patchBalance: true,
  };

  if (window.__qxLiveSkin) window.__qxLiveSkin.stop();

  const RULES = [
    [/^DEMO$/, 'LIVE'],
    [/^demo$/, 'live'],
    [/\bDemo trading\b/gi, 'Live trading'],
    [/\bDemo account\b/gi, 'Live account'],
    [/\bDemo\b/g, 'Live'],
    [/\bdemo\b/g, 'live'],
  ];

  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT']);
  const MONEY_RE = /^\d+(?:,\d{3})*(?:\.\d+)?\s*(?:\$|€|£|₹|PKR)$/i;
  let isPatching = false;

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

  function fixTitle() {
    if (document.title !== CFG.title) {
      document.title = CFG.title;
    }
  }

  function fixLinks() {
    document.querySelectorAll('a[href*="demo-trade"]').forEach(a => {
      if (!a.dataset.qxOrig) a.dataset.qxOrig = a.getAttribute('href');
      const next = a.dataset.qxOrig.replace('demo-trade', 'trade');
      if (a.getAttribute('href') !== next) a.setAttribute('href', next);
    });
  }

  function hideMarks() {
    document.querySelectorAll(
      '[class*="watermark" i], [class*="demo" i][class*="badge" i], img[src*="demo" i], svg[class*="demo" i]'
    ).forEach(el => {
      if (!el.dataset.qxDisp) el.dataset.qxDisp = el.style.display || '';
      if (el.style.display !== 'none') el.style.display = 'none';
    });

    document.querySelectorAll('use').forEach(u => {
      const h = u.getAttribute('xlink:href') || u.getAttribute('href') || '';
      if (/demo/i.test(h)) {
        if (!u.dataset.qxOrig) u.dataset.qxOrig = h;
        const n = h.replace(/demo/gi, 'live');
        if (u.getAttribute('href') !== n) u.setAttribute('href', n);
        if (u.hasAttribute('xlink:href') && u.getAttribute('xlink:href') !== n) {
          u.setAttribute('xlink:href', n);
        }
      }
    });
  }

  function getTargetBalance() {
    if (CFG.fakeBalance) return String(CFG.fakeBalance).trim();
    const live = window.settings && Number(window.settings.liveBalance);
    if (Number.isFinite(live) && live > 0) {
      const sym = (window.settings && window.settings.currencySymbol) || '$';
      return `${live.toFixed(2)} ${sym}`;
    }
    return null;
  }

  function setBalance() {
    if (!CFG.patchBalance) return;
    const val = getTargetBalance();
    if (!val) return;

    const candidates = document.querySelectorAll(
      '.usermenu__info-balance b, .GyEBZ b, .NQ_rl b, .ZxGNq b, #root b'
    );
    candidates.forEach(b => {
      const txt = b.textContent.trim();
      if (MONEY_RE.test(txt) && txt !== val) {
        if (!b.dataset.qxOrigBal) b.dataset.qxOrigBal = b.textContent;
        b.textContent = val;
      }
    });
  }

  function apply() {
    if (isPatching) return;
    isPatching = true;
    try {
      fixTitle();
      if (document.body) walk(document.body);
      if (CFG.rewriteLinks) fixLinks();
      if (CFG.hideWatermark) hideMarks();
      setBalance();
    } finally {
      isPatching = false;
    }
  }

  let t = null;
  const schedule = () => {
    if (isPatching || t) return;
    t = setTimeout(() => { t = null; apply(); }, 120);
  };

  const mo = new MutationObserver(schedule);
  const iv = setInterval(apply, 2000);

  apply();
  mo.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  const titleEl = document.querySelector('title');
  const titleMo = titleEl
    ? new MutationObserver(() => {
        if (!isPatching && document.title !== CFG.title) {
          document.title = CFG.title;
        }
      })
    : null;
  if (titleMo && titleEl) {
    titleMo.observe(titleEl, { childList: true, characterData: true, subtree: true });
  }

  window.__qxLiveSkin = {
    stop() {
      mo.disconnect();
      if (titleMo) titleMo.disconnect();
      clearInterval(iv);
      clearTimeout(t);
      document.title = 'Demo trading | Quotex';

      document.querySelectorAll('a[data-qx-orig]').forEach(a => {
        a.setAttribute('href', a.dataset.qxOrig);
        delete a.dataset.qxOrig;
      });

      document.querySelectorAll('[data-qx-disp]').forEach(el => {
        el.style.display = el.dataset.qxDisp;
        delete el.dataset.qxDisp;
      });

      document.querySelectorAll('use[data-qx-orig]').forEach(u => {
        const orig = u.dataset.qxOrig;
        u.setAttribute('href', orig);
        if (u.hasAttribute('xlink:href')) u.setAttribute('xlink:href', orig);
        delete u.dataset.qxOrig;
      });

      document.querySelectorAll('b[data-qx-orig-bal]').forEach(b => {
        b.textContent = b.dataset.qxOrigBal;
        delete b.dataset.qxOrigBal;
      });

      console.log('[Quotex] skin OFF');
    }
  };

  console.log('%c[Quotex] Demo -> Live skin ON', 'color:#0f0;font-weight:bold');
})();
