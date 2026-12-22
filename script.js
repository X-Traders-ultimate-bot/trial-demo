

/**
 * qxmask — script.js (v5)
 * Quotex demo → live mask.
 * Defensive constructors, fallbacks and cleanup.
 * Original UI labels and demo/live state preserved.
 */
(() => {
  'use strict';

  const VERSION = 5;

  // Prevent duplicate execution.
  if (window.qxmask && window.qxmask.__v === VERSION) {
    window.qxmask.apply();
    return;
  }

  // Clean up previous version.
  if (window.qxmask && typeof window.qxmask.stop === 'function') {
    try { window.qxmask.stop(); } catch (e) {}
  }

  const CFG = {
    SPRITE: 'https://quotex.com/profile/images/spritemap.svg',
    DEMO_ICON: 'icon-academic',
    LIVE_ICON: 'icon-live-trading',
    TRIGGER: 'qx-usermenu-trigger',
    OPTION: 'qx-usermenu-account-option',
    LABEL_TRIGGER: 'Live account',
    LABEL_ROW: 'Live',
    POLL_MS: 700,
    RETRY_MS: 200,
    MAX_TRIES: 12,
    CLONE_GAP: 900,
  };

  const WM_RE = /^(?:demo|демо|demo[\s\-]*account|демо[\s\-]*сч[её]т)$/i;

  let demo = true;
  let alive = true;
  let lastClone = 0;

  const undo = [];
  const tries = new WeakMap();
  const cloneErrors = [];

  // Preserve original native constructors.
  const NativeResizeObserver =
    typeof window.ResizeObserver === 'function'
      ? window.ResizeObserver
      : null;

  const NativeMutationObserver =
    typeof window.MutationObserver === 'function'
      ? window.MutationObserver
      : null;

  /* Safe ResizeObserver */
  function createSafeResizeObserver(callback) {
    if (typeof window.ResizeObserver === 'function') {
      try {
        return new window.ResizeObserver(callback);
      } catch (e) {
        cloneErrors.push('ResizeObserver: ' + e.message);
      }
    }

    let active = true;

    const fallback = () => {
      if (!active || !alive) return;
      try { callback(); } catch (e) {}
    };

    window.addEventListener('resize', fallback);

    return {
      observe() {
        fallback();
      },
      disconnect() {
        active = false;
        window.removeEventListener('resize', fallback);
      },
    };
  }

  /* Safe MutationObserver */
  function createSafeMutationObserver(callback) {
    if (typeof window.MutationObserver === 'function') {
      try {
        return new window.MutationObserver(callback);
      } catch (e) {
        cloneErrors.push('MutationObserver: ' + e.message);
      }
    }

    let active = true;

    const timer = window.setInterval(() => {
      if (!active || !alive) return;
      try { callback(); } catch (e) {}
    }, CFG.POLL_MS);

    return {
      observe() {},
      disconnect() {
        active = false;
        window.clearInterval(timer);
      },
    };
  }

  /* Shadow DOM hook */
  const elementProto = window.Element && Element.prototype;
  const originalAttachShadow = elementProto && elementProto.attachShadow;
  let shadowHookInstalled = false;

  if (elementProto && !elementProto.__qxHook) {
    try {
      const hookedAttachShadow = function (init) {
        try {
          return originalAttachShadow.call(
            this,
            Object.assign({}, init, { mode: 'open' })
          );
        } catch (e) {
          return originalAttachShadow.call(this, init);
        }
      };

      elementProto.attachShadow = hookedAttachShadow;

      Object.defineProperty(elementProto, '__qxHook', {
        value: true,
        configurable: true,
      });

      shadowHookInstalled = true;
    } catch (e) {
      cloneErrors.push('Shadow hook: ' + e.message);
    }
  }

  if (shadowHookInstalled) {
    undo.push(() => {
      if (elementProto.attachShadow !== originalAttachShadow) {
        elementProto.attachShadow = originalAttachShadow;
      }
      delete elementProto.__qxHook;
    });
  }

  /* Styles */
  const wmStyle = document.createElement('style');

  wmStyle.textContent = `
    #graph [class*="watermark" i],
    #graph [data-watermark],
    #graph canvas[class*="watermark" i],
    .chart [class*="watermark" i] {
      display: none !important;
    }
  `;

  const uiStyle = document.createElement('style');

  uiStyle.textContent = `
    .qx-ov {
      position: absolute;
      display: flex;
      align-items: center;
      gap: 6px;
      pointer-events: none;
      z-index: 9999;
      overflow: hidden;
      color: inherit;
      font: inherit;
    }
    .qx-ov svg {
      width: 16px;
      height: 16px;
      flex: 0 0 auto;
    }
    .qx-ov span {
      white-space: nowrap;
    }
  `;

  let styleMountTimer = null;

  (function mountStyles(n) {
    if (!alive) return;

    const host = document.head || document.documentElement;

    if (!host) {
      if (n < 50) {
        styleMountTimer = setTimeout(() => mountStyles(n + 1), 20);
      }
      return;
    }

    host.append(wmStyle, uiStyle);
  })(0);

  undo.push(() => {
    if (styleMountTimer !== null) clearTimeout(styleMountTimer);
    wmStyle.remove();
    uiStyle.remove();
  });

  /* Canvas watermark filter */
  if (typeof window.CanvasRenderingContext2D === 'function') {
    const ctx = CanvasRenderingContext2D.prototype;

    if (!ctx.__qx) {
      const originalFillText = ctx.fillText;
      const originalStrokeText = ctx.strokeText;

      try {
        Object.defineProperty(ctx, '__qx', {
          value: true,
          configurable: true,
        });

        ctx.fillText = function (t, ...a) {
          if (demo && WM_RE.test(String(t).trim())) return;
          return originalFillText.call(this, t, ...a);
        };

        ctx.strokeText = function (t, ...a) {
          if (demo && WM_RE.test(String(t).trim())) return;
          return originalStrokeText.call(this, t, ...a);
        };

        undo.push(() => {
          ctx.fillText = originalFillText;
          ctx.strokeText = originalStrokeText;
          delete ctx.__qx;
        });
      } catch (e) {
        cloneErrors.push('Canvas hook: ' + e.message);
      }
    }
  }

  /* Helpers */
  const caseLike = (src, repl) =>
    src === src.toUpperCase() && /[A-ZА-Я]/.test(src)
      ? repl.toUpperCase()
      : (
          src[0] === src[0].toUpperCase()
            ? repl[0].toUpperCase() + repl.slice(1)
            : repl.toLowerCase()
        );

  const swapText = s =>
    s.replace(/\bdemo\b/gi, m => caseLike(m, 'live'))
     .replace(/демо/gi, m => caseLike(m, 'live'));

  function deepQueryAll(sel, root = document) {
    const out = [];

    (function walk(r) {
      if (!r || !r.querySelectorAll) return;

      r.querySelectorAll('*').forEach(el => {
        if (el.matches && el.matches(sel)) out.push(el);
        if (el.shadowRoot) walk(el.shadowRoot);
      });
    })(root);

    return out;
  }

  /* Replacement */
  function maskRoot(root) {
    if (!alive || !root) return;

    root.querySelectorAll('use').forEach(u => {
      const h =
        u.getAttribute('href') ||
        u.getAttribute('xlink:href') ||
        '';

      if (!h.includes(CFG.DEMO_ICON)) return;

      u.setAttribute('href', CFG.SPRITE + '#' + CFG.LIVE_ICON);
      u.removeAttribute('xlink:href');
      u.dataset.qxSet = '1';

      const svg = u.closest('svg');

      if (svg) {
        svg.classList.remove(CFG.DEMO_ICON);
        svg.classList.add(CFG.LIVE_ICON);
      }
    });

    const w = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: n =>
          (!n.nodeValue || !/demo|демо/i.test(n.nodeValue))
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT,
      }
    );

    const hits = [];
    let n;

    while ((n = w.nextNode())) hits.push(n);

    hits.forEach(node => {
      const t = swapText(node.nodeValue);
      if (t !== node.nodeValue) node.nodeValue = t;
    });

    const host = root.host;

    if (host) {
      ['aria-label', 'title'].forEach(a => {
        const v = host.getAttribute(a);
        if (v && /demo|демо/i.test(v)) {
          host.setAttribute(a, swapText(v));
        }
      });
    }
  }

  /* Three-strategy instantiate */
  function instantiate(host) {
    try {
      const c = host.cloneNode(false);
      if (c) return c;
    } catch (e) {
      cloneErrors.push('cloneNode: ' + e.message);
    }

    try {
      const el = document.createElement(host.localName);

      Array.from(host.attributes).forEach(a => {
        el.setAttribute(a.name, a.value);
      });

      if (window.customElements) {
        window.customElements.upgrade(el);
      }

      return el;
    } catch (e) {
      cloneErrors.push('createElement: ' + e.message);
    }

    try {
      const tpl = document.createElement('template');
      tpl.innerHTML = host.outerHTML;

      const el = tpl.content.firstElementChild;
      if (!el) return null;

      return document.adoptNode(el);
    } catch (e) {
      cloneErrors.push('template: ' + e.message);
    }

    return null;
  }

  /* Overlay fallback */
  function overlay(host) {
    if (!alive || !host || host.dataset.qxOv === '1') return;

    const par = host.parentElement;
    if (!par) return;

    host.dataset.qxOv = '1';

    const oldFilter = host.style.getPropertyValue('filter');
    const oldFilterPriority = host.style.getPropertyPriority('filter');
    const oldPosition = par.style.position;

    host.style.setProperty('filter', 'opacity(0)', 'important');

    if (getComputedStyle(par).position === 'static') {
      par.style.position = 'relative';
    }

    const box = document.createElement('div');
    box.className = 'qx-ov';

    box.innerHTML =
      '<svg><use href="' + CFG.SPRITE + '#' + CFG.LIVE_ICON + '"></use></svg>' +
      '<span>' +
      (host.matches(CFG.TRIGGER) ? CFG.LABEL_TRIGGER : CFG.LABEL_ROW) +
      '</span>';

    par.appendChild(box);

    const sync = () => {
      if (!alive || !host.isConnected || !par.isConnected) return;

      const r = host.getBoundingClientRect();
      const pr = par.getBoundingClientRect();

      box.style.cssText +=
        `;left:${r.left - pr.left}px;` +
        `top:${r.top - pr.top}px;` +
        `width:${r.width}px;` +
        `height:${r.height}px`;
    };

    sync();

    const ro = createSafeResizeObserver(sync);

    try {
      ro.observe(host);
    } catch (e) {
      cloneErrors.push('Resize observe: ' + e.message);
    }

    undo.push(() => {
      try { ro.disconnect(); } catch (e) {}

      box.remove();

      if (oldFilter) {
        host.style.setProperty('filter', oldFilter, oldFilterPriority);
      } else {
        host.style.removeProperty('filter');
      }

      if (oldPosition) {
        par.style.position = oldPosition;
      } else {
        par.style.removeProperty('position');
      }

      delete host.dataset.qxOv;
    });
  }

  /* Ensure */
  function retryLater(el) {
    const timer = setTimeout(() => {
      if (!alive || !el.isConnected) return;

      if (el.shadowRoot) {
        maskRoot(el.shadowRoot);
        return;
      }

      ensure(el);
    }, CFG.RETRY_MS);

    undo.push(() => clearTimeout(timer));
  }

  function ensure(host) {
    if (!alive || !host || !host.isConnected) return;

    if (host.shadowRoot) {
      maskRoot(host.shadowRoot);
      return;
    }

    const n = tries.get(host) || 0;

    if (n >= CFG.MAX_TRIES) {
      overlay(host);
      return;
    }

    tries.set(host, n + 1);

    if (n === 0) {
      if (Date.now() - lastClone < CFG.CLONE_GAP) {
        retryLater(host);
        return;
      }

      lastClone = Date.now();

      let fresh = null;

      try {
        fresh = instantiate(host);
      } catch (e) {
        cloneErrors.push('instantiate: ' + e.message);
      }

      if (!fresh) {
        overlay(host);
        return;
      }

      try {
        host.replaceWith(fresh);
      } catch (e) {
        overlay(host);
        return;
      }

      tries.set(fresh, 1);
      retryLater(fresh);
      return;
    }

    retryLater(host);
  }

  /* Apply */
  function apply() {
    if (!alive) return;

    wmStyle.disabled = !demo;

    if (!demo) return;

    try {
      ensure(document.querySelector(CFG.TRIGGER));
      deepQueryAll(CFG.OPTION).forEach(ensure);
    } catch (e) {
      cloneErrors.push('apply: ' + e.message);
    }
  }

  /* Main polling */
  const poll = window.setInterval(() => {
    if (alive) apply();
  }, CFG.POLL_MS);

  undo.push(() => window.clearInterval(poll));

  /* Main mutation observer */
  const mo = createSafeMutationObserver(apply);

  try {
    if (document.documentElement) {
      mo.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    }
  } catch (e) {
    cloneErrors.push('Mutation observe: ' + e.message);
  }

  undo.push(() => {
    try { mo.disconnect(); } catch (e) {}
  });

  /* Initial apply */
  apply();

  /* Public API */
  window.qxmask = {
    __v: VERSION,

    apply,

    setDemo(v) {
      if (!alive) return;

      demo = !!v;
      wmStyle.disabled = !demo;
      apply();
    },

    status() {
      const t = document.querySelector(CFG.TRIGGER);

      return {
        version: VERSION,
        alive,
        demo,
        triggerFound: !!t,
        rootOpen: !!(t && t.shadowRoot),
        rows: deepQueryAll(CFG.OPTION).length,
        resizeObserverAvailable: typeof NativeResizeObserver === 'function',
        mutationObserverAvailable: typeof NativeMutationObserver === 'function',
        cloneErrors: cloneErrors.slice(-10),
      };
    },

    stop() {
      if (!alive) return;

      alive = false;

      undo.splice(0).reverse().forEach(fn => {
        try {
          if (typeof fn === 'function') fn();
        } catch (e) {}
      });

      if (window.qxmask === this) {
        delete window.qxmask;
      }

      console.log('[qxmask] stopped');
    },
  };

  console.log('[qxmask] v' + VERSION + ' active');

})();
