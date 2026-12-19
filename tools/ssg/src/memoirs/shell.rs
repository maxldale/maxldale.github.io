//! Shared HTML5 document shell matching `maxldale.com` (FOUC-free theme sync, nav, footer).

use super::escape::html_escape;

pub const THEME_INIT_SCRIPT: &str = r#"(function(){try{var r=document.documentElement,m=document.querySelector('meta[name="theme-color"]');if(localStorage.getItem('maxldale_theme_v1')==='black-label'){r.setAttribute('data-theme','black-label');if(m)m.setAttribute('content','#050506');}else{r.removeAttribute('data-theme');if(m)m.setAttribute('content','#101012');}}catch(_){}})();"#;

pub fn wrap_page(title: &str, description: &str, canonical_path: &str, robots_noindex: bool, body: &str) -> String {
    let etitle = html_escape(title);
    let edesc = html_escape(description);
    let ecanon = html_escape(&format!("https://maxldale.com{canonical_path}"));
    let robots = if robots_noindex { "\n  <meta name=\"robots\" content=\"noindex\" />" } else { "" };
    format!(
        r##"<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <meta name="theme-color" content="#101012" />
  <script>{THEME_INIT_SCRIPT}</script>
  <meta name="description" content="{edesc}" />{robots}
  <link rel="canonical" href="{ecanon}" />
  <title>{etitle}</title>
  <link rel="stylesheet" href="/memoirs.css" />
  <script src="/memoirs.js" defer></script>
</head>
<body>
  <a href="#main-content" class="skip-link">Skip to main content</a>
  <header class="memoirs-header">
    <nav aria-label="Main navigation" class="memoirs-nav">
      <a href="/" class="memoirs-brand">maxldale</a>
      <div class="memoirs-nav-links">
        <a href="/memoirs/" aria-current="page">Memoirs</a>
        <a href="/#projects">Projects</a>
        <a href="/">Home</a>
        <button type="button" data-theme-toggle aria-pressed="false" aria-label="Switch to Black Label OLED theme (shortcut: T)" title="Toggle Black Label OLED theme (T)" class="memoirs-theme-btn">
          <span aria-hidden="true" class="memoirs-theme-dot"></span>
          <span data-theme-label>OLED</span>
        </button>
        <span data-theme-status role="status" aria-live="polite" class="sr-only"></span>
      </div>
    </nav>
  </header>
  <main id="main-content" tabindex="-1" class="memoirs-main">
{body}
  </main>
  <footer class="memoirs-footer">
    <p>© 2026 Maxl Dale <span aria-hidden="true">·</span> <a href="https://athousandcarets.com" target="_blank" rel="noopener noreferrer">aThousandCarets, LLC</a> <span aria-hidden="true">·</span> All rights reserved. <span aria-hidden="true">·</span> <a href="https://athousandcarets.com/legal/privacy" target="_blank" rel="noopener noreferrer">Privacy Notice</a> <span aria-hidden="true">·</span> <a href="/status">Status</a></p>
  </footer>
</body>
</html>
"##
    )
}
