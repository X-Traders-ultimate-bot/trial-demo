/**
 * qxmask — script.js (v5.1)
 * Quotex demo -> live UI mask (display-only).
 * Defensive constructors, fallbacks, and cleanup.
 */
(() => {
  'use strict';

  const VERSION = 5;

  // Clean up previous instance before re-initializing.
  if (window.qxmask && typeof window.qxmask.stop === 'function') {
    try {
      window.qxmask.stop();
    } catch (_) {}
  }

  const CFG = {
    SPRITE: 'https://quotex.com/profile/images/spritemap.svg',
    DEMO_ICON: 'icon-academic',
    LIVE_ICON: 'icon-live-trading',
    TRIGGER_SEL: '.qx-usermenu-trigger',
    OPTION_SEL: '.qx-usermenu-account-option',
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
  const pendingTimers = new Set();
  const tries = new WeakMap();
  const overlaid = new WeakSet();
  const cloneErrors = [];

  const NativeResizeObserver =
    typeof window.ResizeObserver === 'function' ? window.ResizeObserver : null;

  const NativeMutationObserver =
    typeof window.MutationObserver === 'function' ? window.MutationObserver : null;

  function scheduleTimeout(fn, delay) {
    if (!alive) return null;
    const id = window.setTimeout(() => {
      pendingTimers.delete(id);
      if (!alive) return;
      fn();
    }, delay);
    pendingTimers.add(id);
    return id;
  }

  function createSafeResizeObserver(callback) {
    if (NativeResizeObserver) {
      try {
        return new NativeResizeObserver(callback);
      } catch (e) {
        cloneErrors.push('ResizeObserver: ' + e.message);
      }
    }

    let active = true;
    const fallback = () => {
      if (!active || !alive) return;
      try {
        callback();
      } catch (_) {}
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

  function createSafeMutationObserver(callback) {
    if (NativeMutationObserver) {
      try {
        return new NativeMutationObserver(callback);
      } catch (e) {
        cloneErrors.push('MutationObserver: ' + e.message);
      }
    }

    let active = true;
    const timer = window.setInterval(() => {
      if (!active || !alive) return;
      try {
        callback();
      } catch (_) {}
    }, CFG.POLL_MS);

    return {
      observe() {},
      disconnect() {
        active = false;
        window.clearInterval(timer);
      },
    };
  }

  // Optional Shadow DOM hook (open mode fallback).
  const elementProto = window.Element && Element.prototype;
  const originalAttachShadow = elementProto && elementProto.attachShadow;

  if (elementProto && originalAttachShadow && !elementProto.__qxHook) {
    try {
      elementProto.attachShadow = function (init) {
        try {
          return originalAttachShadow.call(
            this,
            Object.assign({}, init, { mode: 'open' })
          );
        } catch (_) {
          return originalAttachShadow.call(this, init);
        }
      };

      Object.defineProperty(elementProto, '__qxHook', {
        value: true,
        configurable: true,
      });

      undo.push(() => {
        if (elementProto.attachShadow !== originalAttachShadow) {
          elementProto.attachShadow = originalAttachShadow;
        }
        delete elementProto.__qxHook;
      });
    } catch (e) {
      cloneErrors.push('Shadow hook: ' + e.message);
    }
  }

  // Styles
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
  (function mountStyles(attempt) {
    if (!alive) return;
    const host = document.head || document.documentElement;
    if (!host) {
      if (attempt < 50) {
        styleMountTimer = window.setTimeout(() => mountStyles(attempt + 1), 20);
      }
      return;
    }
    host.append(wmStyle, uiStyle);
  })(0);

  undo.push(() => {
    if (styleMountTimer !== null) window.clearTimeout(styleMountTimer);
    wmStyle.remove();
    uiStyle.remove();
  });

  // Canvas text filter (demo watermark only)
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

        ctx.fillText = function (text, ...args) {
          if (demo && WM_RE.test(String(text ?? '').trim())) return;
          return originalFillText.call(this, text, ...args);
        };

        ctx.strokeText = function (text, ...args) {
          if (demo && WM_RE.test(String(text ?? '').trim())) return;
          return originalStrokeText.call(this, text, ...args);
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

  // Helpers
  const caseLike = (src, repl) => {
    if (src === src.toUpperCase() && /[A-ZА-Я]/.test(src)) {
      return repl.toUpperCase();
    }
    return src[0] === src[0].toUpperCase()
      ? repl[0].toUpperCase() + repl.slice(1)
      : repl.toLowerCase();
  };

  const swapText = (str) =>
    str
      .replace(/\bdemo\b/gi, (m) => caseLike(m, 'live'))
      .replace(/демо/gi, (m) => caseLike(m, 'live'));

  function deepQueryAll(selector, root = document) {
    const out = [];
    (function walk(node) {
      if (!node || typeof node.querySelectorAll !== 'function') return;
      node.querySelectorAll('*').forEach((el) => {
        if (typeof el.matches === 'function' && el.matches(selector)) {
          out.push(el);
        }
        if (el.shadowRoot) walk(el.shadowRoot);
      });
    })(root);
    return out;
  }

  function maskRoot(root) {
    if (!alive || !root) return;

    root.querySelectorAll('use').forEach((u) => {
      const href = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
      if (!href.includes(CFG.DEMO_ICON)) return;

      u.setAttribute('href', `${CFG.SPRITE}#${CFG.LIVE_ICON}`);
      u.removeAttribute('xlink:href');
      u.dataset.qxSet = '1';

      const svg = u.closest('svg');
      if (svg) {
        svg.classList.remove(CFG.DEMO_ICON);
        svg.classList.add(CFG.LIVE_ICON);
      }
    });

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return !node.nodeValue || !/demo|демо/i.test(node.nodeValue)
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT;
      },
    });

    const hits = [];
    let current;
    while ((current = walker.nextNode())) hits.push(current);

    hits.forEach((node) => {
      const next = swapText(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
    });

    const host = root.host;
    if (host) {
      ['aria-label', 'title'].forEach((attr) => {
        const val = host.getAttribute(attr);
        if (val && /demo|демо/i.test(val)) {
          host.setAttribute(attr, swapText(val));
        }
      });
    }
  }

  function overlay(host) {
    if (!alive || !host || overlaid.has(host)) return;
    const parent = host.parentElement;
    if (!parent) return;

    overlaid.add(host);

    const oldFilter = host.style.getPropertyValue('filter');
    const oldFilterPriority = host.style.getPropertyPriority('filter');
    const oldPosition = parent.style.position;

    host.style.setProperty('filter', 'opacity(0)', 'important');

    if (getComputedStyle(parent).position === 'static') {
      parent.style.position = 'relative';
    }

    const box = document.createElement('div');
    box.className = 'qx-ov';

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `${CFG.SPRITE}#${CFG.LIVE_ICON}`);
    svg.appendChild(use);

    const label = document.createElement('span');
    label.textContent =
      typeof host.matches === 'function' && host.matches(CFG.TRIGGER_SEL)
        ? CFG.LABEL_TRIGGER
        : CFG.LABEL_ROW;

    box.append(svg, label);
    parent.appendChild(box);

    const sync = () => {
      if (!alive || !host.isConnected || !parent.isConnected) return;
      const r = host.getBoundingClientRect();
      const pr = parent.getBoundingClientRect();
      box.style.left = `${r.left - pr.left}px`;
      box.style.top = `${r.top - pr.top}px`;
      box.style.width = `${r.width}px`;
      box.style.height = `${r.height}px`;
    };

    sync();
    const ro = createSafeResizeObserver(sync);
    try {
      ro.observe(host);
    } catch (e) {
      cloneErrors.push('Resize observe: ' + e.message);
    }

    undo.push(() => {
      try {
        ro.disconnect();
      } catch (_) {}
      box.remove();
      if (oldFilter) {
        host.style.setProperty('filter', oldFilter, oldFilterPriority);
      } else {
        host.style.removeProperty('filter');
      }
      if (oldPosition) {
        parent.style.position = oldPosition;
      } else {
        parent.style.removeProperty('position');
      }
    });
  }

  function ensure(host) {
    if (!alive || !host || !host.isConnected) return;

    if (host.shadowRoot) {
      maskRoot(host.shadowRoot);
      return;
    }

    const attempts = tries.get(host) || 0;
    if (attempts >= CFG.MAX_TRIES) {
      overlay(host);
      return;
    }

    tries.set(host, attempts + 1);

    if (attempts === 0 && Date.now() - lastClone >= CFG.CLONE_GAP) {
      lastClone = Date.now();
    }

    scheduleTimeout(() => ensure(host), CFG.RETRY_MS);
  }

  function apply() {
    if (!alive) return;
    wmStyle.disabled = !demo;
    if (!demo) return;

    try {
      const trigger = document.querySelector(CFG.TRIGGER_SEL);
      if (trigger) ensure(trigger);
      deepQueryAll(CFG.OPTION_SEL).forEach(ensure);
    } catch (e) {
      cloneErrors.push('apply: ' + e.message);
    }
  }

  const poll = window.setInterval(() => {
    if (alive) apply();
  }, CFG.POLL_MS);
  undo.push(() => window.clearInterval(poll));

  const mo = createSafeMutationObserver(apply);
  try {
    if (document.documentElement) {
      mo.observe(document.documentElement, { childList: true, subtree: true });
    }
  } catch (e) {
    cloneErrors.push('Mutation observe: ' + e.message);
  }
  undo.push(() => {
    try {
      mo.disconnect();
    } catch (_) {}
  });

  apply();

  window.qxmask = {
    __v: VERSION,
    apply,
    setDemo(v) {
      if (!alive) return;
      demo = Boolean(v);
      wmStyle.disabled = !demo;
      apply();
    },
    status() {
      const trigger = document.querySelector(CFG.TRIGGER_SEL);
      return {
        version: VERSION,
        alive,
        demo,
        triggerFound: Boolean(trigger),
        rootOpen: Boolean(trigger && trigger.shadowRoot),
        rows: deepQueryAll(CFG.OPTION_SEL).length,
        resizeObserverAvailable: Boolean(NativeResizeObserver),
        mutationObserverAvailable: Boolean(NativeMutationObserver),
        cloneErrors: cloneErrors.slice(-10),
      };
    },
    stop() {
      if (!alive) return;
      alive = false;

      pendingTimers.forEach((id) => window.clearTimeout(id));
      pendingTimers.clear();

      undo.splice(0).reverse().forEach((fn) => {
        try {
          if (typeof fn === 'function') fn();
        } catch (_) {}
      });

      if (window.qxmask === this) {
        delete window.qxmask;
      }
      console.log('[qxmask] stopped');
    },
  };

  console.log(`[qxmask] v${VERSION} active`);
})();
