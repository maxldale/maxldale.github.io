(() => {
  const KEY = 'maxldale_theme_v1';
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  const btn = document.querySelector('[data-theme-toggle]');
  const lbl = btn?.querySelector('[data-theme-label]');
  const themeStatus = document.querySelector('[data-theme-status]');
  const memoirStatus = document.querySelector('[data-memoir-status]');

  let themePolicy = globalThis.MaxldaleMemoirsThemePolicy || null;
  function thStep(ev, f, fb) {
    if (themePolicy && typeof themePolicy.tryStep === 'function') {
      const r = themePolicy.tryStep(themePolicy.INITIAL_STATE, ev, { ...themePolicy.defaultContext(), ...f });
      if (r && r.ok) return r.next;
    }
    return fb;
  }
  function readTheme() {
    let stored = false;
    try { stored = localStorage.getItem(KEY) === 'black-label'; } catch { stored = false; }
    return thStep('resolve', { stored_black: stored }, stored ? 'black_label' : 'default') === 'black_label' ? 'black-label' : 'default';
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

  const nextTheme = () => {
    const black = root.getAttribute('data-theme') === 'black-label';
    return thStep('toggle', { is_black: black }, black ? 'default' : 'black_label') === 'black_label' ? 'black-label' : 'default';
  };
  applyTheme(readTheme(), false, false);
  btn?.addEventListener('click', () => applyTheme(nextTheme(), true, true));

  document.addEventListener('keydown', (ev) => {
    const f = { is_t: ev.key === 't' || ev.key === 'T', no_mod: !ev.ctrlKey && !ev.metaKey && !ev.altKey, not_prevented: !ev.defaultPrevented, not_editable: !isEditable(ev.target), no_dialog: !document.querySelector('[role="dialog"]:not([hidden]), dialog[open]') };
    const gate = thStep('shortcut_gate', f, f.is_t && f.no_mod && f.not_prevented && f.not_editable && f.no_dialog ? 'allow_toggle' : 'ignore');
    if (gate !== 'allow_toggle') return;
    ev.preventDefault();
    applyTheme(nextTheme(), true, true);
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
    const ok = hash.startsWith('#'), el = ok ? document.getElementById(hash.slice(1)) : null, pp = globalThis.MaxldaleMemoirPulsePolicy;
    const act = pp ? pp.tryStep(pp.INITIAL_STATE, pp.Event.Decide, { has_hash_prefix: ok, has_el: Boolean(el) }).next : (ok && el ? 'pulse' : 'skip');
    if (act !== 'pulse') return;
    el.classList.remove('memoir-anchor-pulse'); void el.offsetWidth; el.classList.add('memoir-anchor-pulse');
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
