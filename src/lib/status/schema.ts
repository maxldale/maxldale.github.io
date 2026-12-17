import type {
  BuildBucket, EtaBand, PublicBuildCraftData, PublicEdgeState,
  PublicEtaItem, PublicMilestoneItem, PublicStatsData, PublicStatusData,
} from '../../data/publicStatus';

const STATES = new Set<PublicEdgeState>(['operational', 'degraded', 'maintenance', 'outage']);
const BANDS = new Set<EtaBand>(['high', 'medium', 'early']);
const BUCKETS = new Set<BuildBucket>(['<1m', '1-5m', '5-15m', '>15m', 'unknown']);

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const asStr = (v: unknown, max = 160): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim().slice(0, max) : null;
const asInt = (v: unknown, min = 0, max = 9_999_999_999): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;

export const MAX_EDGE_BYTES = 32_768;
export const MAX_RAW_CHARS = 4_096;

export function boundRawJson(payload: unknown, maxChars = MAX_RAW_CHARS): string {
  let out: string;
  try { out = JSON.stringify(payload, null, 2) ?? '{}'; } catch { return '{}'; }
  return out.length > maxChars ? out.slice(0, Math.max(0, maxChars - 18)) + '\n... [truncated]' : out;
}

export function isJsonResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json') || ct.includes('+json');
}

export function parsePublicStatus(raw: unknown): PublicStatusData | null {
  if (!isRec(raw) || raw.schema_v !== 1) return null;
  const state = asStr(raw.state, 24) as PublicEdgeState | null;
  const headline = asStr(raw.headline, 220), domain = asStr(raw.domain, 120);
  const updated_epoch = asInt(raw.updated_epoch, 1_000_000_000);
  if (!state || !STATES.has(state) || !headline || updated_epoch === null || !domain) return null;
  const plane_version = asInt(raw.plane_version, 1, 99) ?? undefined;
  const services_ok = asInt(raw.services_ok, 0, 999) ?? undefined;
  return { schema_v: 1, plane_version, state, headline, updated_epoch, domain, services_ok };
}

function parseEta(raw: unknown): PublicEtaItem | null {
  if (!isRec(raw)) return null;
  const id = asStr(raw.id, 64), label = asStr(raw.label, 140);
  const window_epoch = asInt(raw.window_epoch, 1_000_000_000);
  const band = asStr(raw.confidence_band, 24) as EtaBand | null;
  if (!id || !label || window_epoch === null || !band || !BANDS.has(band)) return null;
  return { id, label, window_epoch, confidence_band: band };
}

export function parsePublicStats(raw: unknown): PublicStatsData | null {
  if (!isRec(raw) || raw.schema_v !== 1 || !isRec(raw.stats)) return null;
  const s = raw.stats;
  const uptime_bp = asInt(s.uptime_bp, 0, 10_000), active_projects = asInt(s.active_projects, 0, 999);
  const verified_builds_30d = asInt(s.verified_builds_30d, 0, 999_999);
  const bucket = asStr(s.median_build_bucket, 24) as BuildBucket | null;
  if (uptime_bp === null || active_projects === null || verified_builds_30d === null || !bucket || !BUCKETS.has(bucket)) {
    return null;
  }
  const etas = Array.isArray(raw.etas) ? raw.etas.slice(0, 32).map(parseEta).filter((e): e is PublicEtaItem => e !== null).slice(0, 12) : [];
  const updated_epoch = asInt(raw.updated_epoch, 1_000_000_000) ?? undefined;
  return { schema_v: 1, updated_epoch, stats: { uptime_bp, active_projects, verified_builds_30d, median_build_bucket: bucket }, etas };
}

export function parseMilestones(raw: unknown): PublicMilestoneItem[] | null {
  const list = isRec(raw) && Array.isArray(raw.milestones) ? raw.milestones : Array.isArray(raw) ? raw : null;
  if (!list) return null;
  const out: PublicMilestoneItem[] = [];
  for (const item of list.slice(0, 16)) {
    if (!isRec(item)) continue;
    const id = asStr(item.id, 64), title = asStr(item.title ?? item.label, 160);
    const status = asStr(item.status ?? item.state, 32) ?? undefined;
    const target_epoch = asInt(item.target_epoch, 0) ?? undefined;
    const updated_epoch = asInt(item.updated_epoch, 1_000_000_000) ?? undefined;
    if (id && title) out.push({ id, title, status, target_epoch, updated_epoch });
  }
  return out;
}

export function parseBuildCraft(raw: unknown): PublicBuildCraftData | null {
  if (!isRec(raw)) return null;
  const verified_suites = asInt(raw.verified_suites, 0, 99_999) ?? undefined;
  const passing_checks = asInt(raw.passing_checks, 0, 99_999) ?? undefined;
  const projects = Array.isArray(raw.projects)
    ? raw.projects.slice(0, 32).map((p) => asStr(p, 64)).filter((p): p is string => p !== null).slice(0, 16)
    : undefined;
  const liveSummary = verified_suites !== undefined && passing_checks !== undefined
    ? `${passing_checks} checks passing across ${verified_suites} suites` : null;
  const summary = liveSummary ?? asStr(raw.summary ?? raw.headline, 240);
  if (!summary) return null;
  const checks_passed = asInt(raw.checks_passed, 0, 99_999) ?? passing_checks;
  const updated_epoch = asInt(raw.updated_epoch, 1_000_000_000) ?? undefined;
  return { schema_v: 1, summary, checks_passed, verified_suites, passing_checks, projects, updated_epoch };
}

export function formatEpochUtc(epoch: number | null | undefined): string {
  if (!epoch || epoch <= 0) return 'Unavailable';
  const d = new Date(epoch * 1000);
  return Number.isNaN(d.getTime()) ? 'Unavailable' : d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export function formatBucket(bucket: BuildBucket): string {
  if (bucket === '<1m') return '< 1 min';
  if (bucket === '1-5m') return '1-5 min';
  if (bucket === '5-15m') return '5-15 min';
  if (bucket === '>15m') return '> 15 min';
  return 'Pending';
}
