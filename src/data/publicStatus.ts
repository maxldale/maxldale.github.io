export type PublicEdgeState = 'operational' | 'degraded' | 'maintenance' | 'outage';
export type PublicUiState = PublicEdgeState | 'unavailable';
export type EtaBand = 'high' | 'medium' | 'early';
export type BuildBucket = '<1m' | '1-5m' | '5-15m' | '>15m' | 'unknown';

export interface PublicStatusData {
  schema_v: 1;
  plane_version?: number;
  state: PublicUiState;
  headline: string;
  updated_epoch: number | null;
  domain: string;
  services_ok?: number;
}

export interface PublicEtaItem {
  id: string;
  label: string;
  window_epoch: number;
  confidence_band: EtaBand;
}

export interface PublicStatsSummary {
  uptime_bp: number;
  active_projects: number;
  verified_builds_30d: number;
  median_build_bucket: BuildBucket;
}

export interface PublicStatsData {
  schema_v: 1;
  updated_epoch?: number;
  stats: PublicStatsSummary | null;
  etas: PublicEtaItem[];
}

export interface PublicMilestoneItem {
  id: string;
  title: string;
  status?: string;
  target_epoch?: number;
  updated_epoch?: number;
}

export interface PublicBuildCraftData {
  schema_v?: 1;
  summary: string;
  checks_passed?: number;
  verified_suites?: number;
  passing_checks?: number;
  projects?: string[];
  updated_epoch?: number;
}

export const FALLBACK_STATUS: PublicStatusData = {
  schema_v: 1,
  state: 'unavailable',
  headline: 'Status unavailable — live snapshot unreachable.',
  updated_epoch: null,
  domain: 'maxldale.com',
};

export const FALLBACK_STATS: PublicStatsData = {
  schema_v: 1,
  stats: null,
  etas: [],
};

export const FALLBACK_MILESTONES: PublicMilestoneItem[] = [];

export const FALLBACK_BUILD_CRAFT: PublicBuildCraftData = {
  schema_v: 1,
  summary: 'Static build verified; live telemetry unavailable.',
};
