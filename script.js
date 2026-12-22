/* =========================================================
   Quotex — URL Mask + Title + Safe Text/Watermark (No-Hang)
   Stop: window.__qxLiveSkin.stop()
   ========================================================= */
(() => {
  'use strict';

  const TARGET_TITLE = 'Live trading | Quotex';
  const origTitle = document.title;

  if (window.__qxLiveSkin) window.__qxLiveSkin.stop();

  // 1) URL mask: /en/demo-trade -> /en/trade
  const origPath = location.pathname;
  const maskedPath = origPath.replace(/\/demo-trade(?=\/|$)/i, '/trade');
  if (maskedPath !== origPath) {
    try {
      history.replaceState(history.state, '', maskedPath + location.search + location.hash);
    } catch (_) {}
  }

  // 2) Title fix
  try { document.title = TARGET_TITLE; } catch (_) {}

  // 3) Lightweight text & watermark pass (no MutationObserver loop)
  function runOnce() {
    if (document.title !== TARGET_TITLE && /demo/i.test(document.title)) {
      try { document.title = TARGET_TITLE; } catch (_) {}
    }

    if (document.body) {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const p = n.parentElement;
        if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT)$/.test(p.tagName)) continue;
        const v = n.nodeValue;
        if (v && v.length < 80 && /\bdemo\b/i.test(v)) {
          n.nodeValue = v.replace(/\bdemo\b/gi, 'Live');
        }
      }

      document.querySelectorAll('[class*="watermark" i], [id*="watermark" i]').forEach(el => {
        if (!el.dataset.qxDisp) el.dataset.qxDisp = el.style.display || '';
        el.style.display = 'none';
      });
    }
  }

  runOnce();
  const t1 = setTimeout(runOnce, 600);
  const t2 = setTimeout(runOnce, 2000);

  window.__qxLiveSkin = {
    stop() {
      clearTimeout(t1);
      clearTimeout(t2);
      try { document.title = origTitle; } catch (_) {}
      try { history.replaceState(history.state, '', origPath + location.search + location.hash); } catch (_) {}
      document.querySelectorAll('[data-qx-disp]').forEach(el => {
        el.style.display = el.dataset.qxDisp;
        delete el.dataset.qxDisp;
      });
      console.log('[Quotex] skin OFF');
    }
  };

  console.log('[Quotex] mask + title applied:', location.pathname);
})();
