import {
  FALLBACK_BUILD_CRAFT, FALLBACK_MILESTONES, FALLBACK_STATS, FALLBACK_STATUS,
  type PublicEtaItem, type PublicMilestoneItem, type PublicUiState,
} from '../../data/publicStatus';
import { islandSignal } from '../../scripts/thinWeb';
import {
  formatBucket, formatEpochUtc, isJsonResponse, MAX_EDGE_BYTES, boundRawJson,
  parseBuildCraft, parseMilestones, parsePublicStats, parsePublicStatus,
} from './schema';

const STATE_LABEL: Record<PublicUiState, string> = {
  operational: 'Operational ✓', degraded: 'Degraded !',
  maintenance: 'Maintenance ◐', outage: 'Outage ×', unavailable: 'Unavailable ○',
};

async function fetchJson<T>(url: string, parse: (v: unknown) => T | null, signal: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal, headers: { Accept: 'application/json' } });
    if (!res.ok || !isJsonResponse(res) || Number(res.headers.get('content-length')) > MAX_EDGE_BYTES) return null;
    if (typeof res.text !== 'function') return parse(await res.json());
    const txt = await res.text();
    return txt.length > MAX_EDGE_BYTES ? null : parse(JSON.parse(txt));
  } catch { return null; }
}

function setText(root: ParentNode, sel: string, value: string): void {
  const el = root.querySelector(sel);
  if (el) el.textContent = value;
}

function mkItem(titleText: string, metaText: string): HTMLLIElement {
  const li = document.createElement('li'), title = document.createElement('span'), meta = document.createElement('span');
  li.className = 'md-status-item';
  title.className = 'md-status-item-title'; title.textContent = titleText;
  meta.className = 'md-status-item-meta tabular-nums'; meta.textContent = metaText;
  li.append(title, meta);
  return li;
}

function renderList(el: Element | null, items: PublicMilestoneItem[], etas: PublicEtaItem[]): void {
  if (!el) return;
  const nodes = items.map((m) => {
    const meta = m.target_epoch && m.target_epoch > 0 ? formatEpochUtc(m.target_epoch) : (m.status ?? 'active');
    return mkItem(m.title, meta);
  });
  for (const e of etas) nodes.push(mkItem(`${e.label} (${e.confidence_band})`, formatEpochUtc(e.window_epoch)));
  if (nodes.length === 0) nodes.push(mkItem('No live milestone or window data available.', 'Unavailable'));
  el.replaceChildren(...nodes);
}

export function mountStatusPage(root: HTMLElement): () => void {
  if (root.dataset.statusMounted === '1') return () => {};
  root.dataset.statusMounted = '1';
  let activeCtrl: AbortController | null = null;
  const btn = root.querySelector<HTMLButtonElement>('[data-status-refresh]');
  const drawerBtn = root.querySelector<HTMLButtonElement>('[data-stats-toggle]');
  const drawer = root.querySelector<HTMLElement>('[data-stats-drawer]');

  const refresh = async (): Promise<void> => {
    activeCtrl?.abort();
    activeCtrl = new AbortController();
    const signal = islandSignal(2500, activeCtrl.signal);
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
    const [s1, s2, s3, st, ms, bc] = await Promise.all([
      fetchJson('/v1/status.json', parsePublicStatus, signal),
      fetchJson('/status.json', parsePublicStatus, signal),
      fetchJson('/public-edge.json', parsePublicStatus, signal),
      fetchJson('/v1/stats.json', parsePublicStats, signal),
      fetchJson('/v1/milestones.json', parseMilestones, signal),
      fetchJson('/v1/build-craft.json', parseBuildCraft, signal),
    ]);
    const liveStatus = s1 ?? s2 ?? s3, status = liveStatus ?? FALLBACK_STATUS, stats = st ?? FALLBACK_STATS;
    const milestones = ms ?? FALLBACK_MILESTONES, build_craft = bc ?? FALLBACK_BUILD_CRAFT, s = stats.stats;
    root.dataset.edgeState = status.state;
    setText(root, '[data-status-badge]', STATE_LABEL[status.state]);
    setText(root, '[data-status-source]', liveStatus || st ? 'Live edge snapshot' : 'Static fallback snapshot');
    setText(root, '[data-status-headline]', status.headline); setText(root, '[data-status-domain]', status.domain);
    setText(root, '[data-status-updated]', formatEpochUtc(status.updated_epoch));
    setText(root, '[data-status-services]', status.services_ok !== undefined ? String(status.services_ok) : 'Unavailable');
    setText(root, '[data-stat-uptime]', s ? (s.uptime_bp > 0 ? `${(s.uptime_bp / 100).toFixed(2)}%` : 'Tracking') : 'Unavailable');
    setText(root, '[data-stat-projects]', s ? String(s.active_projects) : 'Unavailable');
    setText(root, '[data-stat-builds]', s ? String(s.verified_builds_30d) : 'Unavailable');
    setText(root, '[data-stat-bucket]', s ? formatBucket(s.median_build_bucket) : 'Unavailable');
    setText(root, '[data-craft-summary]', build_craft.summary);
    setText(root, '[data-status-raw]', boundRawJson({ status, stats, milestones, build_craft }));
    renderList(root.querySelector('[data-milestones-list]'), milestones, stats.etas);
    if (btn) { btn.disabled = false; btn.setAttribute('aria-busy', 'false'); }
  };

  const onToggle = (): void => {
    if (!drawerBtn || !drawer) return;
    const open = drawerBtn.getAttribute('aria-expanded') === 'true';
    drawerBtn.setAttribute('aria-expanded', String(!open));
    drawer.hidden = open;
  };
  btn?.addEventListener('click', refresh);
  drawerBtn?.addEventListener('click', onToggle);
  void refresh();

  const cleanup = (): void => {
    activeCtrl?.abort();
    btn?.removeEventListener('click', refresh);
    drawerBtn?.removeEventListener('click', onToggle);
    delete root.dataset.statusMounted;
  };
  document.addEventListener('astro:before-swap', cleanup, { once: true });
  window.addEventListener('pagehide', cleanup, { once: true });
  return cleanup;
}
