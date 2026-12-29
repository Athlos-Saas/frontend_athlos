/**
 * Cliente de /v1/intelligence (atlos-backend): lectura táctica de video,
 * análisis automático de rivales, pronóstico físico y plan de entrenamiento.
 * Aparte de backendApi.ts para no seguir engordando ese archivo. El backend
 * devuelve códigos y números; los textos salen de i18n (`intel.*`).
 */
import { backendFetch } from '@/lib/backendApi';

const query = (params: Record<string, string>) => new URLSearchParams(params).toString();

export type FocusKey = 'high_press' | 'possession' | 'defensive_shape' | 'transitions' | 'finishing' | 'set_pieces';
export const FOCUS_KEYS: FocusKey[] = ['high_press', 'possession', 'defensive_shape', 'transitions', 'finishing', 'set_pieces'];

/* ---------- Lectura táctica ---------- */

export interface TacticalVideo {
  id: string;
  title: string;
  match_date: string | null;
  has_metrics: boolean;
}

export interface TacticalReading {
  area: 'shape' | 'defense' | 'possession' | 'attack';
  code: string;
  value: number;
  unit: string;
}

export interface TacticalTeam {
  team_cluster: number;
  formation: string | null;
  readings: TacticalReading[];
  not_measured: string[];
  training_focuses: FocusKey[];
  sample: { frames: number; passes: number; turnovers: number; shots: number };
}

export interface TacticalAnalysis {
  video_id: string;
  title: string;
  match_date: string | null;
  geometry: 'calibrated' | 'approximate' | 'unusable';
  teams_separated: boolean;
  warnings: string[];
  teams: TacticalTeam[];
}

export const fetchTacticalVideos = (orgId: string) =>
  backendFetch<TacticalVideo[]>(`/v1/intelligence/tactical/videos?${query({ org_id: orgId })}`);
export const fetchTacticalAnalysis = (orgId: string, videoId: string) =>
  backendFetch<TacticalAnalysis>(`/v1/intelligence/tactical/${videoId}?${query({ org_id: orgId })}`);
export const fetchTacticalNarrative = (orgId: string, videoId: string, language: string) =>
  backendFetch<{ text: string }>(
    `/v1/intelligence/tactical/${videoId}/narrative?${query({ org_id: orgId, language: language.startsWith('en') ? 'en' : 'es' })}`,
    { method: 'POST' },
  );

/* ---------- Rivales ---------- */

export interface LeagueTeamOption {
  competition: string;
  season: string;
  team: string;
  players: number;
  is_own: boolean;
}

export interface RivalMetric {
  key: string;
  area: 'attack' | 'defense' | 'discipline';
  value: number;
  league_average: number | null;
  own_value: number | null;
  percentile: number | null;
  teams_compared: number;
}

export interface RivalAnalysis {
  competition: string;
  season: string;
  team: string;
  own_team: string | null;
  teams_in_competition: number;
  players_listed: number;
  metrics: RivalMetric[];
  strengths: string[];
  weaknesses: string[];
  key_players: Array<{ name: string; role: string | null; games: number; goals: number; assists: number; shots: number | null; share: number }>;
  training_focuses: Array<{ focus: FocusKey; because: string; type: 'strength' | 'weakness' }>;
  suggested_ratings: { attack: number | null; defense: number | null };
}

export const fetchRivalOptions = (orgId: string) =>
  backendFetch<LeagueTeamOption[]>(`/v1/intelligence/rivals/options?${query({ org_id: orgId })}`);
export const fetchRivalAnalysis = (orgId: string, o: Pick<LeagueTeamOption, 'competition' | 'season' | 'team'>) =>
  backendFetch<RivalAnalysis>(
    `/v1/intelligence/rivals/analysis?${query({ org_id: orgId, competition: o.competition, season: o.season, team: o.team })}`,
  );

/* ---------- Pronóstico físico ---------- */

export type AcwrZone = 'low' | 'optimal' | 'caution' | 'high' | 'no_data';
export type ForecastTarget = 'player_load' | 'distance_km' | 'top_speed_kmh';

export interface ForecastMetric {
  samples: number;
  method: 'model' | 'average';
  mae_model: number | null;
  mae_average: number | null;
  margin: number | null;
}

export interface PhysicalForecastPlayer {
  player_id: string;
  player_name: string;
  position: string | null;
  sessions: number;
  last_session: string;
  load_trend_pct: number | null;
  acute: number;
  chronic: number;
  acwr: number | null;
  zone: AcwrZone;
  next: Record<ForecastTarget, number | null>;
  scenarios: Record<'reduce' | 'maintain' | 'increase', { weekly_load: number; acwr: number | null; zone: AcwrZone }> | null;
  recent_loads: Array<{ date: string; load: number }>;
}

export interface PhysicalForecast {
  available: boolean;
  as_of?: string;
  days_since_last_data?: number;
  stale?: boolean;
  metrics?: Record<ForecastTarget, ForecastMetric>;
  players: PhysicalForecastPlayer[];
}

export const fetchPhysicalForecast = (orgId: string, teamId: string) =>
  backendFetch<PhysicalForecast>(`/v1/intelligence/physical-forecast?${query({ org_id: orgId, team_id: teamId })}`);

/* ---------- Plan de entrenamiento ---------- */

export type PlanGroup = 'unavailable' | 'reduced' | 'controlled' | 'progressive' | 'full';

export interface PlanDay {
  date: string;
  offset: number;
  type: 'build' | 'strength' | 'endurance' | 'speed' | 'activation' | 'match' | 'recovery';
  minutes: number | null;
  load_share: number | null;
  target_load: number | null;
  blocks: Array<{ drill: string; minutes: number }>;
}

export interface TrainingPlan {
  team_id: string;
  match_date: string;
  focuses: FocusKey[];
  focus_source: 'selected' | 'default';
  reference_load: number | null;
  gps_as_of: string | null;
  days_since_last_data: number | null;
  warnings: Array<'no_gps' | 'stale_gps'>;
  days: PlanDay[];
  athletes: Array<{ player_id: string; player_name: string; position: string | null; acwr: number | null; zone: AcwrZone; group: PlanGroup; load_factor: number }>;
  unavailable_count: number;
}

export function fetchTrainingPlan(orgId: string, teamId: string, matchDate: string, focuses: FocusKey[]): Promise<TrainingPlan> {
  const params = new URLSearchParams({ org_id: orgId, team_id: teamId, match_date: matchDate });
  focuses.forEach((f) => params.append('focus', f));
  return backendFetch(`/v1/intelligence/training-plan?${params.toString()}`);
}
