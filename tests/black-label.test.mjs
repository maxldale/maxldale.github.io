import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  MAXLDALE_THEME_STORAGE_KEY,
  applySiteTheme,
  initBlackLabelToggle,
  loadSavedSiteTheme,
  normalizeSiteTheme,
  saveSiteTheme,
  shouldIgnoreThemeHotkey,
} from '../src/scripts/theme/blackLabel.ts';
import { siteConfig } from '../src/site.config.ts';

const SITE_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC_ROOT = join(SITE_ROOT, 'src');
const OPEN_DIALOG_SELECTOR = '[role="dialog"]:not([hidden]):not(.hidden), dialog[open]';

function hexToRgb(hex) {
  const clean = hex.trim().replace(/^#/, '');
  assert.match(clean, /^[0-9a-f]{6}$/i, `expected 6-digit hex color, got ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseCssBlockTokens(cssText, blockPattern, label) {
  const match = cssText.match(blockPattern);
  assert.ok(match, `missing expected CSS block: ${label}`);
  const tokens = {};
  for (const line of match[1].split('\n')) {
    const m = line.match(/(--[a-z0-9-]+)\s*:\s*([^;]+);/);
    if (m) tokens[m[1]] = m[2].trim().toLowerCase();
  }
  return tokens;
}

function walkFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function makeMockDocument({ openDialogKind = null } = {}) {
  const rootAttrs = new Map();
  const metaAttrs = new Map([['content', '#101012']]);
  const btnAttrs = new Map([['aria-pressed', 'false']]);
  const listeners = new Map();
  const listenerCalls = { btn: 0, doc: 0 };
  const labelEl = { textContent: 'OLED' };
  const statusEl = { textContent: '' };
  const metaEl = {
    getAttribute: (k) => metaAttrs.get(k) ?? null,
    setAttribute: (k, v) => metaAttrs.set(k, String(v)),
  };
  const btnEl = {
    dataset: {},
    getAttribute: (k) => btnAttrs.get(k) ?? null,
    setAttribute: (k, v) => btnAttrs.set(k, String(v)),
    querySelector: (sel) => (sel === '[data-theme-label]' ? labelEl : null),
    addEventListener(type, fn) {
      listenerCalls.btn += 1;
      listeners.set(`btn:${type}`, fn);
    },
  };
  const doc = {
    openDialogKind,
    documentElement: {
      getAttribute: (k) => rootAttrs.get(k) ?? null,
      setAttribute: (k, v) => rootAttrs.set(k, String(v)),
      removeAttribute: (k) => rootAttrs.delete(k),
    },
    querySelector(sel) {
      if (sel === 'meta[name="theme-color"]') return metaEl;
      if (sel === '[data-theme-toggle]') return btnEl;
      if (sel === '[data-theme-status]') return statusEl;
      if (sel === OPEN_DIALOG_SELECTOR) {
        if (doc.openDialogKind === 'role-dialog') return { role: 'dialog', hidden: false };
        if (doc.openDialogKind === 'native-dialog') return { tagName: 'DIALOG', open: true };
        return null;
      }
      return null;
    },
    addEventListener(type, fn) {
      listenerCalls.doc += 1;
      listeners.set(`doc:${type}`, fn);
    },
  };
  return { doc, rootAttrs, metaAttrs, btnAttrs, labelEl, statusEl, listeners, listenerCalls };
}

test('Black Label OLED and default dark theme tokens satisfy WCAG 2.1 AAA (>= 7.0:1) across all surfaces', () => {
  assert.equal(Number(contrastRatio('#ffffff', '#000000').toFixed(2)), 21.0);
  assert.equal(contrastRatio('#050506', '#050506'), 1.0);

  const blackLabelCss = readFileSync(join(SRC_ROOT, 'styles/black-label.css'), 'utf8');
  const bl = parseCssBlockTokens(
    blackLabelCss,
    /:root\[data-theme="black-label"\]\s*\{([^}]+)\}/,
    ':root[data-theme="black-label"]',
  );

  assert.equal(bl['--surface-ground'], '#050506');
  assert.equal(bl['--surface-card'], '#121216');
  assert.equal(bl['--surface-card-hover'], '#1a1a20');
  assert.equal(bl['--ink-primary'], '#f5f5f7');
  assert.equal(bl['--ink-secondary'], '#d4d4dc');
  assert.equal(bl['--ink-muted'], '#a9a9b5');
  assert.equal(bl['--accent-amber'], '#e8a24a');
  assert.equal(bl['--accent-ink'], '#050506');

  for (const bgKey of ['--surface-ground', '--surface-band', '--surface-card', '--surface-card-hover']) {
    for (const fgKey of ['--ink-primary', '--ink-secondary', '--ink-muted', '--accent-amber', '--accent-amber-hover']) {
      const ratio = contrastRatio(bl[fgKey], bl[bgKey]);
      assert.ok(
        ratio >= 7.0,
        `Black Label AAA failure for ${fgKey} (${bl[fgKey]}) on ${bgKey} (${bl[bgKey]}): ${ratio.toFixed(2)}:1 < 7.0:1`,
      );
    }
  }

  for (const accentKey of ['--accent-amber', '--accent-amber-hover']) {
    const accentInkRatio = contrastRatio(bl['--accent-ink'], bl[accentKey]);
    assert.ok(
      accentInkRatio >= 7.0,
      `Black Label AAA failure for --accent-ink (${bl['--accent-ink']}) on ${accentKey} (${bl[accentKey]}): ${accentInkRatio.toFixed(2)}:1`,
    );
  }

  const globalCss = readFileSync(join(SRC_ROOT, 'styles/global.css'), 'utf8');
  const def = parseCssBlockTokens(globalCss, /:root\s*\{([^}]+)\}/, ':root');
  for (const bgKey of ['--surface-ground', '--surface-band', '--surface-card', '--surface-card-hover']) {
    for (const fgKey of ['--ink-primary', '--ink-secondary', '--ink-muted', '--accent-amber', '--accent-amber-hover']) {
      const ratio = contrastRatio(def[fgKey], def[bgKey]);
      assert.ok(
        ratio >= 7.0,
        `Default dark AAA failure for ${fgKey} (${def[fgKey]}) on ${bgKey} (${def[bgKey]}): ${ratio.toFixed(2)}:1 < 7.0:1`,
      );
    }
  }
  for (const accentKey of ['--accent-amber', '--accent-amber-hover']) {
    const ratio = contrastRatio(def['--accent-ink'], def[accentKey]);
    assert.ok(
      ratio >= 7.0,
      `Default dark AAA failure for --accent-ink (${def['--accent-ink']}) on ${accentKey} (${def[accentKey]}): ${ratio.toFixed(2)}:1`,
    );
  }

  assert.ok(bl['--hero-glow'], 'Missing --hero-glow token in black-label.css :root[data-theme="black-label"]');
  assert.ok(def['--hero-glow'], 'Missing --hero-glow token in global.css :root');
  assert.ok(readFileSync(join(SRC_ROOT, 'components/Hero.astro'), 'utf8').includes('var(--hero-glow)'));

  const highlightKeys = [
    '--highlight-mine-bg',
    '--highlight-1-bg',
    '--highlight-2-bg',
    '--highlight-3-bg',
    '--highlight-4-bg',
    '--highlight-passage-bg',
  ];
  for (const bgKey of highlightKeys) {
    assert.ok(def[bgKey], `Missing highlight token ${bgKey} in global.css :root`);
    for (const [themeName, inkHex] of [['default-dark', def['--ink-primary']], ['black-label', bl['--ink-primary']]]) {
      const ratio = contrastRatio(inkHex, def[bgKey]);
      assert.ok(
        ratio >= 7.0,
        `${themeName} highlight AAA failure for --ink-primary (${inkHex}) on ${bgKey} (${def[bgKey]}): ${ratio.toFixed(2)}:1 < 7.0:1`,
      );
    }
  }
});

test('normalizeSiteTheme, applySiteTheme, and maxldale_theme_v1 storage helpers stay deterministic and fail-safe', () => {
  assert.equal(MAXLDALE_THEME_STORAGE_KEY, 'maxldale_theme_v1');
  assert.equal(normalizeSiteTheme('black-label'), 'black-label');
  assert.equal(normalizeSiteTheme('  BLACK-LABEL  '), 'black-label');
  assert.equal(normalizeSiteTheme('default'), 'default');
  assert.equal(normalizeSiteTheme('dark'), 'default');
  assert.equal(normalizeSiteTheme('light'), null);
  assert.equal(normalizeSiteTheme(''), null);
  assert.equal(normalizeSiteTheme(null), null);
  assert.equal(normalizeSiteTheme(undefined), null);

  const { doc, rootAttrs, metaAttrs } = makeMockDocument();
  assert.equal(applySiteTheme('black-label', doc), 'black-label');
  assert.equal(rootAttrs.get('data-theme'), 'black-label');
  assert.equal(metaAttrs.get('content'), '#050506');

  assert.equal(applySiteTheme('default', doc), 'default');
  assert.equal(rootAttrs.has('data-theme'), false);
  assert.equal(metaAttrs.get('content'), '#101012');

  const backing = new Map();
  const storage = {
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => backing.set(k, v),
  };
  saveSiteTheme('black-label', storage);
  assert.equal(backing.get(MAXLDALE_THEME_STORAGE_KEY), 'black-label');
  assert.equal(loadSavedSiteTheme(storage), 'black-label');

  const throwingStorage = {
    getItem() { throw new Error('quota'); },
    setItem() { throw new Error('quota'); },
  };
  assert.doesNotThrow(() => saveSiteTheme('black-label', throwingStorage));
  assert.equal(loadSavedSiteTheme(throwingStorage), null);
});

test('shouldIgnoreThemeHotkey checks open role/native dialogs before null target and blocks editable/modifier events', () => {
  const { doc } = makeMockDocument({ openDialogKind: null });
  const baseEv = (overrides = {}) => ({
    defaultPrevented: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    target: { tagName: 'BODY', isContentEditable: false, closest: () => null },
    ...overrides,
  });

  assert.equal(shouldIgnoreThemeHotkey(baseEv(), doc), false);
  assert.equal(shouldIgnoreThemeHotkey(baseEv({ target: null }), doc), false);

  // Open [role="dialog"]:not([hidden]):not(.hidden) and <dialog open> MUST block even with null target.
  doc.openDialogKind = 'role-dialog';
  assert.equal(shouldIgnoreThemeHotkey(baseEv({ target: null }), doc), true);
  assert.equal(shouldIgnoreThemeHotkey(baseEv(), doc), true);

  doc.openDialogKind = 'native-dialog';
  assert.equal(shouldIgnoreThemeHotkey(baseEv({ target: null }), doc), true);
  assert.equal(shouldIgnoreThemeHotkey(baseEv(), doc), true);

  // Hidden / closed dialog allows hotkey again.
  doc.openDialogKind = null;
  assert.equal(shouldIgnoreThemeHotkey(baseEv({ target: null }), doc), false);

  for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
    assert.equal(
      shouldIgnoreThemeHotkey(baseEv({ target: { tagName, isContentEditable: false, closest: () => null } }), doc),
      true,
      `hotkey must ignore ${tagName}`,
    );
  }

  assert.equal(
    shouldIgnoreThemeHotkey(baseEv({ target: { tagName: 'DIV', isContentEditable: true, closest: () => null } }), doc),
    true,
  );
  assert.equal(
    shouldIgnoreThemeHotkey(baseEv({ target: { tagName: 'SPAN', isContentEditable: false, closest: () => ({}) } }), doc),
    true,
  );

  for (const mod of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { defaultPrevented: true }]) {
    assert.equal(shouldIgnoreThemeHotkey(baseEv(mod), doc), true);
  }
});

test('initBlackLabelToggle binds listeners strictly once, persists storage, and announces live status', () => {
  const { doc, rootAttrs, btnAttrs, labelEl, statusEl, listeners, listenerCalls } = makeMockDocument();
  const backing = new Map();
  const storage = {
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => backing.set(k, v),
  };

  initBlackLabelToggle(doc, storage);
  initBlackLabelToggle(doc, storage);
  assert.equal(listenerCalls.btn, 1, 'button click listener must be registered exactly once');
  assert.equal(listenerCalls.doc, 1, 'document keydown listener must be registered exactly once');
  assert.equal(btnAttrs.get('aria-pressed'), 'false');
  assert.equal(labelEl.textContent, 'OLED');

  listeners.get('btn:click')();
  assert.equal(rootAttrs.get('data-theme'), 'black-label');
  assert.equal(btnAttrs.get('aria-pressed'), 'true');
  assert.equal(labelEl.textContent, 'Black Label');
  assert.equal(backing.get(MAXLDALE_THEME_STORAGE_KEY), 'black-label');
  assert.equal(statusEl.textContent, 'Theme set to Black Label OLED high contrast.');

  let prevented = false;
  listeners.get('doc:keydown')({
    key: 'T',
    defaultPrevented: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    target: { tagName: 'BODY', isContentEditable: false, closest: () => null },
    preventDefault() { prevented = true; },
  });
  assert.equal(prevented, true);
  assert.equal(rootAttrs.has('data-theme'), false);
  assert.equal(btnAttrs.get('aria-pressed'), 'false');
  assert.equal(statusEl.textContent, 'Theme set to default dark palette.');

  // Cross-tab storage sync via defaultView storage listener.
  const winListeners = new Map();
  const winDoc = makeMockDocument();
  winDoc.doc.defaultView = {
    addEventListener(type, fn) { winListeners.set(type, fn); },
  };
  const sharedStore = { getItem: (k) => backing.get(k) ?? null, setItem: (k, v) => backing.set(k, v) };
  initBlackLabelToggle(winDoc.doc, sharedStore);
  backing.set(MAXLDALE_THEME_STORAGE_KEY, 'black-label');
  winListeners.get('storage')?.({ key: MAXLDALE_THEME_STORAGE_KEY });
  assert.equal(winDoc.rootAttrs.get('data-theme'), 'black-label');
  assert.equal(winDoc.labelEl.textContent, 'Black Label');
});

test('BaseLayout, ThemeToggle, SiteFooter, and src/** uphold FOUC-free script, a11y, zero innerHTML, and quiet LLC footer', () => {
  const layout = readFileSync(join(SRC_ROOT, 'layouts/BaseLayout.astro'), 'utf8');
  const blackLabelCss = readFileSync(join(SRC_ROOT, 'styles/black-label.css'), 'utf8');
  const toggle = readFileSync(join(SRC_ROOT, 'components/ThemeToggle.astro'), 'utf8');
  const footer = readFileSync(join(SRC_ROOT, 'components/SiteFooter.astro'), 'utf8');

  // FOUC-free pre-paint inline script in <head>.
  const headSection = layout.split('</head>')[0];
  assert.ok(headSection.includes('<script is:inline>'), 'BaseLayout <head> missing inline pre-paint script');
  assert.ok(headSection.includes("localStorage.getItem('maxldale_theme_v1') === 'black-label'"));
  assert.ok(headSection.includes("document.documentElement.setAttribute('data-theme', 'black-label')"));
  assert.ok(headSection.includes("setAttribute('content', '#050506')"));

  // Skip-link & main landmark focus target.
  assert.ok(layout.includes('<a href="#main-content" class="skip-link">Skip to main content</a>'));
  assert.ok(layout.includes('<main id="main-content" tabindex="-1"'));
  assert.ok(blackLabelCss.includes('.skip-link {') && blackLabelCss.includes('.skip-link:focus-visible'));

  // Accessible theme toggle with polite status live region.
  assert.ok(toggle.includes('data-theme-toggle'));
  assert.ok(/data-theme-status\s+role="status"\s+aria-live="polite"/.test(toggle));

  // Quiet public LLC footer intact via siteConfig (no internal proprietary notice).
  assert.equal(siteConfig.ownerName, 'Maxl Dale');
  assert.equal(siteConfig.studio.name, 'aThousandCarets, LLC');
  assert.equal(siteConfig.studio.url, 'https://athousandcarets.com');
  assert.equal(siteConfig.studio.privacyUrl, 'https://athousandcarets.com/legal/privacy');
  assert.equal(siteConfig.studio.privacyLabel, 'Privacy Notice');
  assert.equal(siteConfig.copyrightTail, 'All rights reserved.');
  assert.equal(siteConfig.variantLabel, 'Maxl Dale Variant');
  assert.equal(siteConfig.theme.storageKey, MAXLDALE_THEME_STORAGE_KEY);
  assert.ok(footer.includes('siteConfig.ownerName'));
  assert.ok(footer.includes('siteConfig.studio.url'));
  assert.ok(footer.includes('siteConfig.studio.name'));
  assert.ok(footer.includes('siteConfig.studio.privacyUrl'));
  assert.ok(footer.includes('siteConfig.studio.privacyLabel'));
  assert.ok(footer.includes('siteConfig.copyrightTail'));
  assert.ok(footer.includes('rel="noopener noreferrer"'));
  assert.ok(footer.includes('data-atomic'));
  assert.equal(footer.includes('Proprietary'), false);

  const distIndex = readFileSync(join(SITE_ROOT, 'dist/index.html'), 'utf8');
  const distFooterMatch = distIndex.match(/<footer[\s\S]*?<\/footer>/);
  assert.ok(distFooterMatch, 'Built dist/index.html missing <footer>');
  const distFooter = distFooterMatch[0];
  assert.ok(distFooter.includes('Maxl Dale'));
  assert.ok(distFooter.includes('aThousandCarets, LLC'));
  assert.ok(distFooter.includes('https://athousandcarets.com'));
  assert.ok(distFooter.includes('https://athousandcarets.com/legal/privacy'));
  assert.ok(distFooter.includes('Privacy Notice'));
  assert.ok(distFooter.includes('All rights reserved.'));
  assert.ok(distFooter.includes('rel="noopener noreferrer"'));
  assert.equal(distFooter.includes('Proprietary'), false);

  // Zero innerHTML / outerHTML across entire src/** tree.
  const files = walkFiles(SRC_ROOT);
  assert.ok(files.length > 0);
  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    assert.equal(/\b(?:innerHTML|outerHTML)\b/.test(content), false, `DOM HTML sink found in ${file}`);
  }
});

test('SiteFooter, essay.css, pieces/*, and essay chrome rely on semantic theme tokens instead of hardcoded palette colors', () => {
  const legacyHexRe = /#(?:767068|a6a098|938c84|efece6|d99b4e|e8b36b|26262c|16161a|101012|1b1b21|0a0a0c|383842)\b/i;
  const legacyRgbaRe = /rgba\(\s*(?:239,\s*236,\s*230|217,\s*155,\s*78|22,\s*22,\s*26)\s*,/;
  const rawTailwindPaletteRe = /\b(?:text|bg|border|decoration|ring)-(?:slate|zinc)-\d+/;

  const tokenizedFiles = [
    'components/SiteFooter.astro',
    'components/SiteHeader.astro',
    'components/Hero.astro',
    'components/RedirectPage.astro',
    'components/EssayHighlights.astro',
    'components/PoemComparison.astro',
    'components/pieces/EssayShell.astro',
    'components/pieces/PieceCard.astro',
    'components/pieces/PieceHeader.astro',
    'components/pieces/SideBySideShell.astro',
    'components/pieces/VideoShell.astro',
    'pages/pieces/index.astro',
    'pages/404.astro',
    'styles/essay.css',
    'styles/highlights.css',
  ];

  for (const rel of tokenizedFiles) {
    const src = readFileSync(join(SRC_ROOT, rel), 'utf8');
    assert.equal(legacyHexRe.test(src), false, `Hardcoded palette hex found in ${rel}`);
    assert.equal(legacyRgbaRe.test(src), false, `Hardcoded essay/surface rgba found in ${rel}`);
    assert.equal(rawTailwindPaletteRe.test(src), false, `Raw Tailwind slate/zinc utility found in ${rel}`);
    assert.equal(src.includes('border-white/['), false, `Non-theme white border alpha found in ${rel}`);
  }

  const highlightsCss = readFileSync(join(SRC_ROOT, 'styles/highlights.css'), 'utf8');
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(highlightsCss), false, 'highlights.css must not hardcode hex colors');
  assert.ok(highlightsCss.includes('color: var(--ink-primary);'));
  assert.ok(highlightsCss.includes('color: var(--accent-ink);'));
  assert.ok(highlightsCss.includes('var(--highlight-mine-bg)'));
  assert.ok(highlightsCss.includes('var(--highlight-passage-bg)'));

  const footer = readFileSync(join(SRC_ROOT, 'components/SiteFooter.astro'), 'utf8');
  assert.ok(footer.includes('var(--surface-ground)'));
  assert.ok(footer.includes('var(--border-hairline)'));
  assert.ok(footer.includes('var(--ink-muted)'));
  assert.ok(footer.includes('var(--ink-secondary)'));
  assert.ok(footer.includes('var(--accent-amber)'));

  const essayCss = readFileSync(join(SRC_ROOT, 'styles/essay.css'), 'utf8');
  assert.ok(essayCss.includes('color: var(--ink-primary);'));
  assert.ok(essayCss.includes('color: var(--ink-secondary);'));
  assert.ok(essayCss.includes('color: var(--accent-amber);'));
  assert.ok(essayCss.includes('var(--border-hairline)'));
});
