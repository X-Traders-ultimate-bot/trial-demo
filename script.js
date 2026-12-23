(() => {
  'use strict';
  const VERSION = 20.23;
  if (window.qxmask?.stop) { try { window.qxmask.stop(); } catch (_) {} }

  document.querySelectorAll(
    '[id^="qxmask-"][id$="-style"],.qx-pill-mask,.qx-v16-badge,.qx-v17-cover,.qx-v18-cover,.qx-v19-cover,.qx-v20-cover,.qx-v20-wm-cover,.qx-hdr-badge'
  ).forEach(el => el.remove());

  // LOCKED LIVE + BG aesthetic
  const LOCKED = Object.freeze({
    COLOR: '#18c872',
    BG: '#2b3140',
    LABEL: 'LIVE',
    FONT: '700 11px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
    LETTER_SPACING: '.01em',
    PADDING: '0 12px 0 9px',
    GAP: '5px',
    RADIUS: '9px',
    OFFSET_X: 2,
    OFFSET_Y: 0,
    WIDTH: 65,
  });

  // Final 3-layer folded paper-plane icon
  const ICON = {
    viewBox: '0 0 24 24',
    size: 14.2,
    dx: 0.5,
    dy: 0,
    rotate: 0,
    layers: [
      {
        d: 'M21.4 3.3c.35-.15.72.18.58.54L15.4 20.5c-.18.46-.8.5-1.03.07l-3.1-5.8 9.8-10.6-12.1 9.3-5.4-2.55c-.43-.2-.44-.8-.02-1.03L21.4 3.3z',
        fill: '#18c872',
        opacity: '1',
      },
      {
        d: 'M11.3 14.8l9.5-10-7.2 11.2-2.3-1.2z',
        fill: '#139b59',
        opacity: '0.68',
      },
      {
        d: 'M11.3 14.8l2.3 1.2-2.0 3.9-.3-5.1z',
        fill: '#2b3140',
        opacity: '0.78',
      },
    ],
  };

  let alive = true;
  let enabled = true;
  let hiddenByOverlay = false;
  let rafId = 0;
  let burstUntil = 0;
  let anchorMode = 'none';
  const origTitle = document.title;

  const style = document.createElement('style');
  style.id = 'qxmask-v20-style';
  style.textContent = `
    .qx-v20-cover{
      position:fixed;
      display:inline-flex;align-items:center;gap:${LOCKED.GAP};
      background:${LOCKED.BG};color:${LOCKED.COLOR};
      border:none;border-radius:${LOCKED.RADIUS};padding:${LOCKED.PADDING};
      font:${LOCKED.FONT};
      letter-spacing:${LOCKED.LETTER_SPACING};
      font-kerning:none;text-rendering:geometricPrecision;
      -webkit-font-smoothing:antialiased;
      z-index:2147483647;pointer-events:none;
      box-sizing:border-box;overflow:hidden;
      box-shadow:none;white-space:nowrap;
    }
    .qx-v20-cover svg{
      flex:0 0 auto;display:block;
      shape-rendering:geometricPrecision;
      overflow:visible;
    }
  `;
  (document.head || document.documentElement)?.append(style);

  const renderLayersMarkup = () => ICON.layers.map(l => {
    const attrs = [
      `d="${l.d}"`,
      `fill="${l.fill || LOCKED.COLOR}"`,
      l.stroke ? `stroke="${l.stroke}"` : '',
      l.strokeWidth ? `stroke-width="${l.strokeWidth}"` : '',
      l.strokeLinejoin ? `stroke-linejoin="${l.strokeLinejoin}"` : '',
      l.opacity !== undefined ? `opacity="${l.opacity}"` : '',
    ].filter(Boolean).join(' ');
    return `<path ${attrs}/>`;
  }).join('');

  const cover = document.createElement('div');
  cover.className = 'qx-v20-cover';
  cover.innerHTML = `
    <svg viewBox="${ICON.viewBox}" width="${ICON.size}" height="${ICON.size}" fill="none" xmlns="http://www.w3.org/2000/svg">
      ${renderLayersMarkup()}
    </svg>
    <span>${LOCKED.LABEL}</span>
  `;

  const applyIconLayers = () => {
    const svg = cover.querySelector('svg');
    if (!svg) return;
    if (svg.getAttribute('viewBox') !== ICON.viewBox) svg.setAttribute('viewBox', ICON.viewBox);
    svg.setAttribute('width', String(ICON.size));
    svg.setAttribute('height', String(ICON.size));
    svg.style.width = `${ICON.size}px`;
    svg.style.height = `${ICON.size}px`;
    svg.style.transform = `translate(${ICON.dx}px, ${ICON.dy}px) rotate(${ICON.rotate}deg)`;
    svg.style.transformOrigin = '50% 50%';
    svg.style.overflow = 'visible';

    const nextHtml = renderLayersMarkup();
    if (svg.innerHTML !== nextHtml) svg.innerHTML = nextHtml;
  };

  const getRect = (trigger) => {
    if (trigger) {
      const r = trigger.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        anchorMode = 'trigger';
        const h = Math.max(24, Math.min(34, Math.round(r.height - 4)));
        return {
          left: Math.round(r.left + LOCKED.OFFSET_X),
          top: Math.round(r.top + (r.height - h) / 2 + LOCKED.OFFSET_Y),
          width: LOCKED.WIDTH,
          height: h,
        };
      }
    }

    const dep = [...document.querySelectorAll('button,a,div,span')].find(el => {
      if (cover.contains(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width > 30 && r.height >= 24 && r.height <= 70
        && r.top >= 40 && r.top <= 220 && r.left > window.innerWidth * 0.5
        && /deposit/i.test((el.innerText || el.textContent || '').trim());
    });

    if (dep) {
      const r = dep.getBoundingClientRect();
      anchorMode = 'deposit-row';
      const h = Math.max(24, Math.min(34, Math.round(r.height - 4)));
      return {
        left: Math.round(LOCKED.OFFSET_X),
        top: Math.round(r.top + (r.height - h) / 2 + LOCKED.OFFSET_Y),
        width: LOCKED.WIDTH,
        height: h,
      };
    }

    anchorMode = 'fallback';
    return {
      left: Math.round(LOCKED.OFFSET_X),
      top: Math.round(104 + LOCKED.OFFSET_Y),
      width: LOCKED.WIDTH,
      height: 30,
    };
  };

  const isOverlayElement = (el, trigger) => {
    if (!el) return false;
    if (trigger && (el === trigger || trigger.contains(el))) return false;
    return Boolean(el.closest(
      'aside, nav, [role="dialog"], [role="menu"], ' +
      '[class*="sidebar" i], [class*="drawer" i], [class*="modal" i]'
    ));
  };

  // Auto-hide whenever mobile drawer, sidebar, menu, popup or scroll covers ANY part of the LIVE badge
  const isCoveredOrHidden = (trigger, header, rect) => {
    const anchor = trigger || header;
    if (anchor && anchor.isConnected) {
      const ar = anchor.getBoundingClientRect();
      if (ar.width < 2 || ar.height < 2) return true;
      if (
        ar.bottom <= 0 ||
        ar.right <= 0 ||
        ar.top >= window.innerHeight ||
        ar.left >= window.innerWidth
      ) return true;

      const cs = getComputedStyle(anchor);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
        return true;
      }
    }

    const cy = Math.min(window.innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
    const xs = [
      Math.min(window.innerWidth - 1, Math.max(0, rect.left + 6)),
      Math.min(window.innerWidth - 1, Math.max(0, rect.left + rect.width / 2)),
      Math.min(window.innerWidth - 1, Math.max(0, rect.left + rect.width - 6)),
    ];

    const prevVis = cover.style.visibility;
    cover.style.visibility = 'hidden';

    try {
      for (const cx of xs) {
        const topEl = document.elementFromPoint(cx, cy);
        if (!topEl) return true;
        if (isOverlayElement(topEl, trigger)) return true;

        if (trigger) {
          const onTrigger = topEl === trigger || trigger.contains(topEl);
          const onHeader = header ? header.contains(topEl) : false;
          if (!onTrigger && !onHeader) return true;
        } else if (header && !header.contains(topEl)) {
          return true;
        }
      }
    } finally {
      cover.style.visibility = prevVis;
    }

    return false;
  };

  const sync = () => {
    if (!alive) return;
    if (!enabled) {
      hiddenByOverlay = false;
      cover.remove();
      document.title = origTitle;
      return;
    }

    document.title = origTitle.replace(/\bdemo\b/gi, m => (m === m.toUpperCase() ? 'LIVE' : 'Live'));

    const trigger = document.querySelector('qx-usermenu-trigger');
    const header = trigger?.closest('header') || document.querySelector('header');
    applyIconLayers();

    const rect = getRect(trigger);
    if (!rect || isCoveredOrHidden(trigger, header, rect)) {
      hiddenByOverlay = true;
      cover.remove();
      return;
    }

    hiddenByOverlay = false;
    if (!cover.isConnected) (document.body || document.documentElement)?.append(cover);
    Object.assign(cover.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
  };

  const tick = () => {
    rafId = 0;
    if (!alive) return;
    sync();
    // Keep checking frame-by-frame while drawer/menu slide animations run
    if (performance.now() < burstUntil) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const schedule = (ms = 0) => {
    if (!alive) return;
    if (ms > 0) burstUntil = Math.max(burstUntil, performance.now() + ms);
    if (!rafId) rafId = requestAnimationFrame(tick);
  };

  const onInteract = () => schedule(550);
  const onSimple = () => schedule(0);

  const mo = new MutationObserver(ms => {
    if (ms.some(m => [...m.addedNodes, ...m.removedNodes].some(n => n.nodeType === 1 && n !== cover))) {
      schedule(250);
    }
  });
  if (document.documentElement) mo.observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener('resize', onSimple, { passive: true });
  window.addEventListener('scroll', onSimple, { passive: true, capture: true });
  document.addEventListener('click', onInteract, { passive: true, capture: true });
  document.addEventListener('transitionrun', onInteract, { passive: true, capture: true });
  document.addEventListener('transitionend', onSimple, { passive: true, capture: true });
  document.addEventListener('animationstart', onInteract, { passive: true, capture: true });
  document.addEventListener('animationend', onSimple, { passive: true, capture: true });

  const iv = setInterval(sync, 250);
  sync();

  window.qxmask = {
    version: VERSION,
    locked: LOCKED,
    apply: sync,
    setEnabled(v) { enabled = Boolean(v); sync(); },
    setLayers(layers) {
      if (Array.isArray(layers) && layers.length) { ICON.layers = layers; sync(); }
    },
    setIconBox(size, dx = ICON.dx, dy = ICON.dy, rotate = ICON.rotate) {
      if (typeof size === 'number') ICON.size = size;
      if (typeof dx === 'number') ICON.dx = dx;
      if (typeof dy === 'number') ICON.dy = dy;
      if (typeof rotate === 'number') ICON.rotate = rotate;
      sync();
    },
    status() {
      return {
        version: VERSION,
        alive,
        enabled,
        hiddenByOverlay,
        locked: LOCKED,
        icon: { ...ICON, layers: ICON.layers.length },
        anchorMode,
        rect: {
          left: cover.style.left,
          top: cover.style.top,
          width: cover.style.width,
          height: cover.style.height,
        },
      };
    },
    stop() {
      alive = false;
      burstUntil = 0;
      clearInterval(iv);
      if (rafId) cancelAnimationFrame(rafId);
      mo.disconnect();
      window.removeEventListener('resize', onSimple);
      window.removeEventListener('scroll', onSimple, { capture: true });
      document.removeEventListener('click', onInteract, { capture: true });
      document.removeEventListener('transitionrun', onInteract, { capture: true });
      document.removeEventListener('transitionend', onSimple, { capture: true });
      document.removeEventListener('animationstart', onInteract, { capture: true });
      document.removeEventListener('animationend', onSimple, { capture: true });
      cover.remove();
      style.remove();
      document.title = origTitle;
      delete window.qxmask;
    },
  };

  console.info('[qxmask v' + VERSION + ']', window.qxmask.status());
})();
