(() => {
  const KEY = 'maxldale_theme_v1';
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  const btn = document.querySelector('[data-theme-toggle]');
  const lbl = btn?.querySelector('[data-theme-label]');
  const themeStatus = document.querySelector('[data-theme-status]');
  const memoirStatus = document.querySelector('[data-memoir-status]');

  function readTheme() {
    try { return localStorage.getItem(KEY) === 'black-label' ? 'black-label' : 'default'; }
    catch { return 'default'; }
  }

  function applyTheme(mode, persist, announce) {
    const black = mode === 'black-label';
    if (black) root.setAttribute('data-theme', 'black-label');
    else root.removeAttribute('data-theme');
    if (meta) meta.setAttribute('content', black ? '#050506' : '#101012');
    if (persist) {
      try { localStorage.setItem(KEY, black ? 'black-label' : 'default'); } catch { void 0; }
    }
    if (btn) {
      btn.setAttribute('aria-pressed', String(black));
      btn.setAttribute('aria-label', black ? 'Switch to default dark theme (shortcut: T)' : 'Switch to Black Label OLED theme (shortcut: T)');
    }
    if (lbl) lbl.textContent = black ? 'Black Label' : 'OLED';
    if (announce && themeStatus) {
      themeStatus.textContent = black ? 'Theme set to Black Label OLED high contrast.' : 'Theme set to default dark palette.';
    }
  }

  function isEditable(target) {
    if (!target || !(target instanceof Element)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.hasAttribute('contenteditable');
  }

  applyTheme(readTheme(), false, false);
  btn?.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'black-label' ? 'default' : 'black-label';
    applyTheme(next, true, true);
  });

  document.addEventListener('keydown', (ev) => {
    if ((ev.key !== 't' && ev.key !== 'T') || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (isEditable(ev.target) || document.querySelector('[role="dialog"]:not([hidden]), dialog[open]')) return;
    ev.preventDefault();
    const next = root.getAttribute('data-theme') === 'black-label' ? 'default' : 'black-label';
    applyTheme(next, true, true);
  });

  function copyFallback(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { void 0; }
    ta.remove();
  }

  let copyPolicy = globalThis.MaxldaleCopyAnchorPolicy || null;
  function decideCopy(hasTrigger, hasClip, hasHash) {
    if (copyPolicy && typeof copyPolicy.tryStep === 'function') {
      const res = copyPolicy.tryStep(copyPolicy.INITIAL_STATE, copyPolicy.Event.Click, { has_trigger: hasTrigger, has_clip: hasClip, has_hash: hasHash });
      if (res && res.ok) return res.next;
    }
    if (!hasTrigger) return 'ignore';
    return (hasClip ? 'clipboard_' : 'fallback_') + (hasHash ? 'pulse' : 'only');
  }

  function pulseTarget(hash) {
    const el = hash.startsWith('#') ? document.getElementById(hash.slice(1)) : null;
    if (!el) return;
    el.classList.remove('memoir-anchor-pulse');
    void el.offsetWidth;
    el.classList.add('memoir-anchor-pulse');
  }

  document.addEventListener('click', async (ev) => {
    const trigger = ev.target instanceof Element ? ev.target.closest('[data-copy-anchor]') : null;
    const hash = trigger ? (trigger.getAttribute('data-copy-anchor') || '') : '';
    const hasClip = Boolean(navigator.clipboard && navigator.clipboard.writeText);
    const mode = decideCopy(Boolean(trigger), hasClip, Boolean(hash));
    if (mode === 'ignore') return;
    const url = window.location.origin + window.location.pathname + hash;
    if (mode.startsWith('clipboard_')) {
      try { await navigator.clipboard.writeText(url); }
      catch { copyFallback(url); }
    } else {
      copyFallback(url);
    }
    if (memoirStatus) memoirStatus.textContent = 'Link copied.';
    if (mode.endsWith('_pulse')) pulseTarget(hash);
  });
})();
