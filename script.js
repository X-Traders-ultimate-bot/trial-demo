(() => {
  'use strict';

  const VERSION = 20.21;

  // =========================================================
  // CONFIG — yahan apni keys, logo URL ya backend API dal dein
  // =========================================================
  const CONFIG = {
    BRAND_NAME: 'QX MODESHIFT',
    EDITION_LABEL: 'Standard Version',
    LOGO_URL: '', // Khali chhoren to built-in SVG logo use hoga
    WHATSAPP_URL:
      'https://wa.me/923310452666?text=' +
      encodeURIComponent('Hello QX MODESHIFT Support, I need help with my key.'),
    STORAGE_KEY: 'qx_std_license_key',
    // Option A: Local keys list (GitHub / testing ke liye)
    VALID_KEYS: ['QX-STD-1001', 'QX-STD-1002', 'TEST-KEY-123'],
    // Option B: Agar apna server verify API lagana ho to URL dal dein (warna '' chhoren)
    // API expects POST { key } -> returns { ok: true } or { valid: true }
    VERIFY_API: '',
  };

  // Purane instances saaf karein
  if (window.qxmask?.stop) {
    try { window.qxmask.stop(); } catch (_) {}
  }
  document.getElementById('qx-std-login-overlay')?.remove();
  document.getElementById('qx-std-login-style')?.remove();

  // =========================================================
  // 1) WATERMARK REMOVER (exact logic from mohid-script)
  // =========================================================
  let wmStyleEl = null;
  let wmMo = null;
  let wmOrigPush = null;
  let wmOrigReplace = null;
  const wmIntervals = [];

  function installWatermarkRemover() {
    if (!window.__mughalWmInstalled) {
      window.__mughalWmInstalled = true;
      try {
        const origGetContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type) {
          const rest = Array.prototype.slice.call(arguments, 1);
          const ctx = origGetContext.apply(this, [type].concat(rest));
          if (!ctx) return ctx;

          if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
            if (!ctx.__mughalPatched) {
              ctx.__mughalPatched = true;
              try {
                const origShaderSource = ctx.shaderSource.bind(ctx);
                ctx.shaderSource = function (shader, source) {
                  const clean = String(source)
                    .replace(/[Dd][Ee][Mm][Oo]/g, '    ')
                    .replace(/demo/gi, '    ');
                  return origShaderSource(shader, clean);
                };

                const origDrawArrays = ctx.drawArrays.bind(ctx);
                const origDrawElements = ctx.drawElements.bind(ctx);
                const origUniform4f = ctx.uniform4f.bind(ctx);
                let skipNextDraw = false;

                ctx.uniform4f = function (loc, r, g, b, a) {
                  if (a !== undefined && a < 0.4 && a > 0) {
                    skipNextDraw = true;
                  }
                  return origUniform4f(loc, r, g, b, a);
                };
                ctx.drawArrays = function (mode, first, count) {
                  if (skipNextDraw) {
                    skipNextDraw = false;
                    return;
                  }
                  return origDrawArrays(mode, first, count);
                };
                ctx.drawElements = function (mode, count, t, offset) {
                  if (skipNextDraw) {
                    skipNextDraw = false;
                    return;
                  }
                  return origDrawElements(mode, count, t, offset);
                };
              } catch (_) {}
            }
          }
          return ctx;
        };
      } catch (_) {}
    }

    function injectWmStyle() {
      try {
        if (document.getElementById('__mughal_wm_style__') || !document.head) return;
        wmStyleEl = document.createElement('style');
        wmStyleEl.id = '__mughal_wm_style__';
        wmStyleEl.textContent =
          '[class*="watermark"],[class*="Watermark"],[id*="watermark"],[id*="Watermark"],' +
          '[class*="demo-label"],[class*="demoLabel"],[class*="demo-badge"],[class*="demoBadge"],' +
          '[class*="demo-overlay"],[class*="demoOverlay"],[data-demo-watermark],[data-watermark]' +
          '{display:none !important;opacity:0 !important;visibility:hidden !important;pointer-events:none !important;}';
        document.head.appendChild(wmStyleEl);
      } catch (_) {}
    }

    function cleanWatermark() {
      injectWmStyle();
      const canvases = document.querySelectorAll(
        'canvas.layer.plot, canvas[class*="plot"], .chart-container canvas'
      );
      for (let i = 0; i < canvases.length; i++) {
        const canvas = canvases[i];
        if (canvas.__mughalCovered || !canvas.parentElement) continue;

        let isWebGL = false;
        try {
          isWebGL = !!canvas.getContext('webgl') || !!canvas.getContext('webgl2');
        } catch (_) {}
        if (isWebGL) {
          canvas.__mughalCovered = true;
          continue;
        }

        canvas.__mughalCovered = true;
        ((target) => {
          const overlay = document.createElement('canvas');
          overlay.width = target.width;
          overlay.height = target.height;
          overlay.setAttribute('data-mughal-overlay', '1');
          overlay.style.cssText =
            'position:absolute;top:' + target.offsetTop + 'px;left:' + target.offsetLeft + 'px;' +
            'width:' + target.offsetWidth + 'px;height:' + target.offsetHeight + 'px;' +
            'pointer-events:none;z-index:9999;background:transparent;';
          target.parentElement.style.position = 'relative';
          target.parentElement.appendChild(overlay);

          const ctx = overlay.getContext('2d');
          let lastW = -1, lastH = -1;

          function paint() {
            if (!ctx) return;
            lastW = overlay.width = target.width;
            lastH = overlay.height = target.height;
            ctx.clearRect(0, 0, overlay.width, overlay.height);
            const bg = getComputedStyle(target).backgroundColor || '#1a1a2e';
            ctx.fillStyle = bg === 'rgba(0, 0, 0, 0)' ? '#1a1a2e' : bg;
            ctx.font = 'bold 20px Arial';
            const boxW = ctx.measureText('Demo').width + 20;
            const boxH = 30;
            for (let y = -overlay.height; y < overlay.height * 2; y += 80) {
              for (let x = -overlay.width; x < overlay.width * 2; x += 120) {
                ctx.fillRect(x, y, boxW, boxH);
              }
            }
          }

          paint();
          const tid = setInterval(() => {
            if (!target.isConnected) {
              overlay.remove();
              clearInterval(tid);
              return;
            }
            if (target.width !== lastW || target.height !== lastH) paint();
          }, 1000);
          wmIntervals.push(tid);
        })(canvas);
      }
    }

    window.__mughalCleanWatermark = cleanWatermark;
    cleanWatermark();

    try {
      let pending = false;
      wmMo = new MutationObserver(() => {
        if (pending) return;
        pending = true;
        setTimeout(() => {
          pending = false;
          cleanWatermark();
        }, 500);
      });
      wmMo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (_) {}

    if (!window.__mughalHistoryPatched) {
      window.__mughalHistoryPatched = true;
      wmOrigPush = history.pushState;
      wmOrigReplace = history.replaceState;
      history.pushState = function () {
        const res = wmOrigPush.apply(this, arguments);
        setTimeout(cleanWatermark, 60);
        setTimeout(cleanWatermark, 600);
        return res;
      };
      history.replaceState = function () {
        const res = wmOrigReplace.apply(this, arguments);
        setTimeout(cleanWatermark, 60);
        setTimeout(cleanWatermark, 600);
        return res;
      };
    }
  }

  // =========================================================
  // 2) QXMASK v20.21 — LIVE badge cover
  // =========================================================
  function startQxMask() {
    installWatermarkRemover();

    document
      .querySelectorAll(
        '[id^="qxmask-"][id$="-style"],.qx-pill-mask,.qx-v16-badge,.qx-v17-cover,.qx-v18-cover,.qx-v19-cover,.qx-v20-cover,.qx-v20-wm-cover,.qx-hdr-badge'
      )
      .forEach((el) => el.remove());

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

    let alive = true,
      enabled = true,
      rafId = 0,
      anchorMode = 'none';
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

    const renderLayersMarkup = () =>
      ICON.layers
        .map((l) => {
          const attrs = [
            `d="${l.d}"`,
            `fill="${l.fill || LOCKED.COLOR}"`,
            l.stroke ? `stroke="${l.stroke}"` : '',
            l.strokeWidth ? `stroke-width="${l.strokeWidth}"` : '',
            l.strokeLinejoin ? `stroke-linejoin="${l.strokeLinejoin}"` : '',
            l.opacity !== undefined ? `opacity="${l.opacity}"` : '',
          ]
            .filter(Boolean)
            .join(' ');
          return `<path ${attrs}/>`;
        })
        .join('');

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

      const dep = [...document.querySelectorAll('button,a,div,span')].find((el) => {
        if (cover.contains(el)) return false;
        const r = el.getBoundingClientRect();
        return (
          r.width > 30 &&
          r.height >= 24 &&
          r.height <= 70 &&
          r.top >= 40 &&
          r.top <= 220 &&
          r.left > window.innerWidth * 0.5 &&
          /deposit/i.test((el.innerText || el.textContent || '').trim())
        );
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

    const sync = () => {
      if (!alive) return;
      if (!enabled) {
        cover.remove();
        document.title = origTitle;
        return;
      }

      const trigger = document.querySelector('qx-usermenu-trigger');
      applyIconLayers();

      const rect = getRect(trigger);
      if (!rect) {
        cover.remove();
        return;
      }
      if (!cover.isConnected) (document.body || document.documentElement)?.append(cover);
      Object.assign(cover.style, {
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
      document.title = origTitle.replace(/\bdemo\b/gi, (m) =>
        m === m.toUpperCase() ? 'LIVE' : 'Live'
      );
    };

    const schedule = () => {
      if (!alive || rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        sync();
      });
    };

    const mo = new MutationObserver((ms) => {
      if (ms.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && n !== cover))) {
        schedule();
      }
    });
    if (document.documentElement) {
      mo.observe(document.documentElement, { childList: true, subtree: true });
    }
    window.addEventListener('resize', schedule, { passive: true });
    const iv = setInterval(sync, 500);
    sync();

    window.qxmask = {
      version: VERSION,
      locked: LOCKED,
      apply: sync,
      setEnabled(v) {
        enabled = Boolean(v);
        sync();
      },
      setLayers(layers) {
        if (Array.isArray(layers) && layers.length) {
          ICON.layers = layers;
          sync();
        }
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
          watermarkRemoved: !!window.__mughalWmInstalled,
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
        wmIntervals.forEach(clearInterval);
        wmIntervals.length = 0;
        if (rafId) cancelAnimationFrame(rafId);
        mo.disconnect();
        wmMo?.disconnect();
        window.removeEventListener('resize', schedule);
        cover.remove();
        style.remove();
        wmStyleEl?.remove();
        document.querySelectorAll('[data-mughal-overlay]').forEach((el) => el.remove());
        document.title = origTitle;
        delete window.qxmask;
      },
    };

    console.info('[qxmask v' + VERSION + ']', window.qxmask.status());
  }

  // =========================================================
  // 3) SIMPLE LOGIN UI (Key + Logo + WhatsApp + Standard Version)
  // =========================================================
  async function verifyKey(rawKey) {
    const key = String(rawKey || '').trim();
    if (!key) return { ok: false, msg: 'Please enter your license key.' };

    if (CONFIG.VERIFY_API) {
      try {
        const res = await fetch(CONFIG.VERIFY_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && (data.ok || data.valid)) return { ok: true };
        return { ok: false, msg: data.message || 'Invalid or expired key.' };
      } catch (_) {
        return { ok: false, msg: 'Network error. Please try again.' };
      }
    }

    const valid = CONFIG.VALID_KEYS.some(
      (k) => k.trim().toLowerCase() === key.toLowerCase()
    );
    return valid ? { ok: true } : { ok: false, msg: 'Invalid key. Please check and try again.' };
  }

  function showLoginUI() {
    const loginStyle = document.createElement('style');
    loginStyle.id = 'qx-std-login-style';
    loginStyle.textContent = `
      #qx-std-login-overlay{
        position:fixed;inset:0;z-index:2147483647;
        display:flex;align-items:center;justify-content:center;padding:16px;
        background:rgba(10,14,24,0.78);
        backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
        box-sizing:border-box;
      }
      #qx-std-login-overlay *{box-sizing:border-box;}
      .qxs-card{
        width:100%;max-width:340px;
        background:linear-gradient(180deg,#161f33 0%,#0f1625 100%);
        border:1px solid rgba(24,200,114,0.28);
        border-radius:18px;padding:24px 20px 18px;
        color:#eef3f8;text-align:center;
        box-shadow:0 20px 50px rgba(0,0,0,0.55);
      }
      .qxs-logo{
        width:52px;height:52px;margin:0 auto 10px;
        border-radius:14px;display:flex;align-items:center;justify-content:center;
        background:rgba(24,200,114,0.14);
        border:1px solid rgba(24,200,114,0.4);
        overflow:hidden;
      }
      .qxs-logo img{width:100%;height:100%;object-fit:cover;display:block;}
      .qxs-title{
        margin:0;font-size:19px;font-weight:800;letter-spacing:0.06em;color:#fff;
      }
      .qxs-sub{
        margin:4px 0 18px;font-size:12px;color:#94a3b8;
      }
      .qxs-input{
        width:100%;height:42px;padding:0 12px;
        border-radius:10px;border:1px solid rgba(148,163,184,0.28);
        background:#0b1120;color:#fff;font-size:13px;outline:none;
        transition:border-color .15s;
      }
      .qxs-input:focus{border-color:#18c872;}
      .qxs-btn{
        width:100%;height:42px;margin-top:10px;border:none;border-radius:10px;
        background:linear-gradient(90deg,#18c872,#12b063);
        color:#062113;font-size:14px;font-weight:700;cursor:pointer;
        transition:opacity .15s;
      }
      .qxs-btn:disabled{opacity:0.65;cursor:wait;}
      .qxs-msg{
        min-height:18px;margin-top:8px;font-size:12px;color:#f87171;
      }
      .qxs-msg.ok{color:#18c872;}
      .qxs-wa{
        display:flex;align-items:center;justify-content:center;gap:8px;
        width:100%;height:38px;margin-top:10px;border-radius:10px;
        background:#25D366;color:#052e16;text-decoration:none;
        font-size:13px;font-weight:700;
      }
      .qxs-edition{
        margin-top:14px;padding-top:10px;
        border-top:1px solid rgba(148,163,184,0.16);
        font-size:11px;font-weight:600;letter-spacing:0.08em;
        text-transform:uppercase;color:#94a3b8;
      }
    `;
    (document.head || document.documentElement)?.appendChild(loginStyle);

    const logoHtml = CONFIG.LOGO_URL
      ? `<img src="${CONFIG.LOGO_URL}" alt="${CONFIG.BRAND_NAME}" />`
      : `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" xmlns="http://www.w3.org/2000/svg">
           <path d="M21.4 3.3c.35-.15.72.18.58.54L15.4 20.5c-.18.46-.8.5-1.03.07l-3.1-5.8 9.8-10.6-12.1 9.3-5.4-2.55c-.43-.2-.44-.8-.02-1.03L21.4 3.3z" fill="#18c872"/>
           <path d="M11.3 14.8l9.5-10-7.2 11.2-2.3-1.2z" fill="#139b59" opacity="0.72"/>
         </svg>`;

    const waSvg =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">' +
      '<path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.9 11.9 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42zM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.44 9.89-9.89 9.89zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.11.57-.08 1.76-.72 2.01-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35z"/>' +
      '</svg>';

    const overlay = document.createElement('div');
    overlay.id = 'qx-std-login-overlay';
    overlay.innerHTML = `
      <div class="qxs-card">
        <div class="qxs-logo">${logoHtml}</div>
        <h2 class="qxs-title">${CONFIG.BRAND_NAME}</h2>
        <div class="qxs-sub">Enter your license key to activate</div>
        <input id="qxs-key-input" class="qxs-input" type="text" placeholder="Enter license key" autocomplete="off" />
        <button id="qxs-activate-btn" class="qxs-btn" type="button">Activate</button>
        <div id="qxs-msg" class="qxs-msg"></div>
        <a class="qxs-wa" href="${CONFIG.WHATSAPP_URL}" target="_blank" rel="noopener noreferrer">
          ${waSvg}
          <span>WhatsApp Support</span>
        </a>
        <div class="qxs-edition">${CONFIG.EDITION_LABEL}</div>
      </div>
    `;
    (document.body || document.documentElement)?.appendChild(overlay);

    const input = overlay.querySelector('#qxs-key-input');
    const btn = overlay.querySelector('#qxs-activate-btn');
    const msg = overlay.querySelector('#qxs-msg');

    const submit = async () => {
      const key = input.value.trim();
      btn.disabled = true;
      btn.textContent = 'Checking...';
      msg.className = 'qxs-msg';
      msg.textContent = '';

      const result = await verifyKey(key);
      if (result.ok) {
        try { localStorage.setItem(CONFIG.STORAGE_KEY, key); } catch (_) {}
        msg.className = 'qxs-msg ok';
        msg.textContent = 'Activated!';
        setTimeout(() => {
          overlay.remove();
          loginStyle.remove();
          startQxMask();
        }, 350);
      } else {
        btn.disabled = false;
        btn.textContent = 'Activate';
        msg.textContent = result.msg || 'Invalid key.';
      }
    };

    btn.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    setTimeout(() => { try { input.focus(); } catch (_) {} }, 50);
  }

  // Agar pehle se valid key saved hai to seedha run ho jayegi
  (async () => {
    let saved = '';
    try { saved = localStorage.getItem(CONFIG.STORAGE_KEY) || ''; } catch (_) {}
    if (saved) {
      const res = await verifyKey(saved);
      if (res.ok) {
        startQxMask();
        return;
      }
    }
    showLoginUI();
  })();
})();
