/* =========================================================
   Quotex — Demo → Live skin
   Stop: window.__qxLiveSkin.stop()
   ========================================================= */
(() => {
  'use strict';

  const CFG = {
    title: 'Live trading | Quotex',
    fakeBalance: null,     // jaise '124.80 $' chahiye to yahan likho, warna null
    rewriteLinks: true,    // /en/demo-trade  ->  /en/trade
    hideWatermark: true,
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

  /* ---------- text ---------- */
  function fixNode(n) {
    const v = n.nodeValue;
    if (!v || !/[Dd][Ee][Mm][Oo]/.test(v)) return;
    let out = v;
    for (const [re, rep] of RULES) out = out.replace(re, rep);
    if (out !== v) n.nodeValue = out;
  }

  function walk(root) {
    if (!root || root.nodeType !== 1 || SKIP.has(root.tagName)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) fixNode(n);
  }

  /* ---------- title ---------- */
  function fixTitle() {
    if (/demo/i.test(document.title)) document.title = CFG.title;
  }

  /* ---------- demo links (logo) ---------- */
  function fixLinks() {
    document.querySelectorAll('a[href*="demo-trade"]').forEach(a => {
      if (a.dataset.qxOrig) return;
      a.dataset.qxOrig = a.getAttribute('href');
      a.setAttribute('href', a.dataset.qxOrig.replace('demo-trade', 'trade'));
    });
  }

  /* ---------- watermark / demo badge / demo icon ---------- */
  function hideMarks() {
    document.querySelectorAll(
      '[class*="watermark" i], [class*="demo" i][class*="badge" i], img[src*="demo" i], svg[class*="demo" i]'
    ).forEach(el => { if (el.style.display !== 'none') el.style.display = 'none'; });

    // svg <use> icons jinme "demo" hai -> "live"
    document.querySelectorAll('use').forEach(u => {
      const h = u.getAttribute('xlink:href') || u.getAttribute('href') || '';
      if (/demo/i.test(h) && !u.dataset.qxOrig) {
        u.dataset.qxOrig = h;
        const n = h.replace(/demo/gi, 'live');
        u.setAttribute('xlink:href', n);
        u.setAttribute('href', n);
      }
    });
  }

  /* ---------- balance ---------- */
  function setBalance() {
    let val = CFG.fakeBalance;
    if (!val) {
      const live = window.settings && Number(window.settings.liveBalance);
      if (live > 0) val = live.toFixed(2) + ' $';
    }
    if (!val) return;
    document.querySelectorAll('.usermenu__info-balance b, .usermenu__info-balance').forEach(el => {
      if (el.tagName === 'B' && el.textContent.trim() !== val) el.textContent = val;
    });
  }

  /* ---------- run ---------- */
  function apply() {
    fixTitle();
    walk(document.body);
    if (CFG.rewriteLinks) fixLinks();
    if (CFG.hideWatermark) hideMarks();
    setBalance();
  }

  let t = null;
  const schedule = () => { if (!t) t = setTimeout(() => { t = null; apply(); }, 100); };

  const mo = new MutationObserver(schedule);          // NOT new window.MutationObserver()
  const iv = setInterval(apply, 2000);

  apply();
  mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  window.__qxLiveSkin = {
    stop() {
      mo.disconnect(); clearInterval(iv); clearTimeout(t);
      document.title = 'Demo trading | Quotex';
      document.querySelectorAll('a[data-qx-orig]').forEach(a => {
        a.setAttribute('href', a.dataset.qxOrig); delete a.dataset.qxOrig;
      });
      document.querySelectorAll('[class*="watermark" i], img[src*="demo" i]')
        .forEach(el => el.style.display = '');
      console.log('[Quotex] skin OFF');
    }
  };

  console.log('%c[Quotex] Demo → Live skin ON', 'color:#0f0;font-weight:bold');
})();