(() => {
  'use strict';
  const VERSION = 20.22;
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
  let anchorMode = 'none';
  const origTitle = document.title;
  const timers = [];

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

  // Auto-hide when sidebar, menu, popup, modal or scroll covers the LIVE badge area
  const isCoveredOrHidden = (anchor, rect) => {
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

    const cx = Math.min(window.innerWidth - 1, Math.max(0, rect.left + rect.width / 2));
    const cy = Math.min(window.innerHeight - 1, Math.max(0, rect.top + rect.height / 2));

    const prevVis = cover.style.visibility;
    cover.style.visibility = 'hidden';
    const topEl = document.elementFromPoint(cx, cy);
    cover.style.visibility = prevVis;

    if (!topEl) return true;

    if (anchor) {
      const header = anchor.closest('header');
      const isSame =
        topEl === anchor ||
        anchor.contains(topEl) ||
        topEl.contains(anchor) ||
        (header && header.contains(topEl));
      return !isSame;
    }

    // Fallback check when no anchor element is found
    const header = document.querySelector('header');
    return header ? !header.contains(topEl) : false;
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
    applyIconLayers();

    const rect = getRect(trigger);
    if (!rect) {
      hiddenByOverlay = true;
      cover.remove();
      return;
    }

    const anchor = trigger || document.querySelector('header');
    if (isCoveredOrHidden(anchor, rect)) {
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

  const schedule = () => {
    if (!alive || rafId) return;
    rafId = requestAnimationFrame(() => { rafId = 0; sync(); });
  };

  const onClick = () => {
    timers.push(setTimeout(schedule, 60));
    timers.push(setTimeout(schedule, 220));
  };

  const mo = new MutationObserver(ms => {
    if (ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && n !== cover))) schedule();
  });
  if (document.documentElement) mo.observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('scroll', schedule, { passive: true, capture: true });
  document.addEventListener('click', onClick, { passive: true, capture: true });

  const iv = setInterval(sync, 300);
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
      clearInterval(iv);
      timers.forEach(t => clearTimeout(t));
      timers.length = 0;
      if (rafId) cancelAnimationFrame(rafId);
      mo.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, { capture: true });
      document.removeEventListener('click', onClick, { capture: true });
      cover.remove();
      style.remove();
      document.title = origTitle;
      delete window.qxmask;
    },
  };

  console.info('[qxmask v' + VERSION + ']', window.qxmask.status());
})();
