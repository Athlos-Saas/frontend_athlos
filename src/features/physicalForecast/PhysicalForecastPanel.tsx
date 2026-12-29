/** Pronóstico físico por atleta: próxima sesión y ACWR a 7 días en 3 escenarios. */
import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, AlertTriangle, Gauge, TrendingUp, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { TrendLineChart } from '@/components/charts/TrendLineChart';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { ChartCard } from '@/components/ui/ChartCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingOverlay } from '@/components/ui/LoadingOverlay';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { StatCard } from '@/components/ui/StatCard';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import { TeamSelect } from '@/components/ui/TeamSelect';
import { fetchPhysicalForecast, type AcwrZone, type ForecastTarget } from '@/lib/intelligenceApi';

export const ZONE_VARIANT: Record<AcwrZone, 'danger' | 'warning' | 'success' | 'ai' | 'neutral'> = {
  high: 'danger', caution: 'warning', optimal: 'success', low: 'ai', no_data: 'neutral',
};
const ZONES: AcwrZone[] = ['high', 'caution', 'optimal', 'low', 'no_data'];
const TARGETS: ForecastTarget[] = ['player_load', 'distance_km', 'top_speed_kmh'];

export function PhysicalForecastPanel({ orgId }: { orgId: string }) {
  const { t } = useTranslation();
  const [teamId, setTeamId] = useState('');
  const [zone, setZone] = useState<AcwrZone | 'all'>('all');
  const [playerId, setPlayerId] = useState('');
  const pickTeam = useCallback((id: string) => { setTeamId(id); setPlayerId(''); }, []);
  const forecast = useQuery({
    queryKey: ['intel', 'physicalForecast', orgId, teamId],
    queryFn: () => fetchPhysicalForecast(orgId, teamId),
    enabled: !!teamId,
  });

  const data = forecast.data;
  const players = data?.players ?? [];
  const rows = zone === 'all' ? players : players.filter((p) => p.zone === zone);
  const selected = players.find((p) => p.player_id === playerId) ?? players[0];
  const count = (z: AcwrZone) => players.filter((p) => p.zone === z).length;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
        <TeamSelect orgId={orgId} value={teamId} onChange={pickTeam} />
        <div>
          <p className="mb-1 text-xs text-muted-foreground">{t('intel.physical.zoneFilter')}</p>
          <Select value={zone} onValueChange={(v) => setZone(v as AcwrZone | 'all')}>
            <SelectTrigger aria-label={t('intel.physical.zoneFilter')}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('intel.common.all')}</SelectItem>
              {ZONES.map((z) => <SelectItem key={z} value={z}>{t(`intel.zones.${z}`)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {forecast.isLoading && <LoadingOverlay message={t('intel.common.calculating')} />}
      {forecast.isError && <ErrorState title={t('intel.physical.error')} description={forecast.error.message} onRetry={() => forecast.refetch()} />}
      {data && !data.available && <EmptyState icon={Activity} title={t('intel.physical.noGps')} description={t('intel.physical.noGpsHelp')} />}

      {data?.available && (
        <>
          {data.stale && (
            <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
              {t('intel.physical.stale', { date: data.as_of, days: data.days_since_last_data })}
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t('intel.physical.kpi.athletes')} value={players.length} icon={Users} accent="ai" />
            <StatCard label={t('intel.physical.kpi.high')} value={count('high')} icon={AlertTriangle} accent={count('high') ? 'danger' : 'success'} />
            <StatCard label={t('intel.physical.kpi.caution')} value={count('caution')} icon={Gauge} accent={count('caution') ? 'warning' : 'success'} />
            <StatCard label={t('intel.physical.kpi.low')} value={count('low')} icon={TrendingUp} accent="purple" />
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>{t('intel.physical.table')}</CardTitle>
                <CardDescription className="mt-1">{t('intel.physical.tableHelp')}</CardDescription>
              </div>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('intel.physical.athlete')}</TableHead>
                  <TableHead>{t('intel.physical.state')}</TableHead>
                  <TableHead className="text-right">ACWR</TableHead>
                  <TableHead className="text-right">{t('intel.physical.trend')}</TableHead>
                  {TARGETS.map((k) => <TableHead key={k} className="text-right">{t(`intel.physical.targets.${k}`)}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => (
                  <TableRow key={p.player_id}>
                    <TableCell>
                      <button type="button" className="focus-ring rounded-sm text-left font-medium text-foreground hover:text-ai" onClick={() => setPlayerId(p.player_id)}>
                        {p.player_name}
                      </button>
                    </TableCell>
                    <TableCell><Badge variant={ZONE_VARIANT[p.zone]}>{t(`intel.zones.${p.zone}`)}</Badge></TableCell>
                    <TableCell className="text-right text-foreground">{p.acwr?.toFixed(2) ?? '--'}</TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {p.load_trend_pct === null ? '--' : `${p.load_trend_pct > 0 ? '+' : ''}${p.load_trend_pct}%`}
                    </TableCell>
                    {TARGETS.map((k) => <TableCell key={k} className="text-right text-foreground">{p.next[k] ?? '--'}</TableCell>)}
                  </TableRow>
                ))}
                {rows.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">{t('intel.physical.noRows')}</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Card>

          {selected && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <ChartCard
                title={t('intel.physical.chart', { name: selected.player_name })}
                description={t('intel.physical.chartHelp')}
                exportData={selected.recent_loads}
              >
                <TrendLineChart data={selected.recent_loads} xKey="date" yKey="load" name="Player Load" referenceY={selected.next.player_load} referenceLabel={t('intel.physical.expected')} />
              </ChartCard>
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>{t('intel.physical.scenarios')}</CardTitle>
                    <CardDescription className="mt-1">{t('intel.physical.scenariosHelp')}</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!selected.scenarios && <p className="text-sm text-muted-foreground">{t('intel.physical.noScenarios')}</p>}
                  {selected.scenarios &&
                    (['reduce', 'maintain', 'increase'] as const).map((k) => {
                      const s = selected.scenarios![k];
                      return (
                        <div key={k} className="flex items-center justify-between gap-3 text-sm">
                          <div>
                            <p className="font-medium text-foreground">{t(`intel.physical.scenario.${k}`)}</p>
                            <p className="text-muted-foreground">{t('intel.physical.weeklyLoad', { value: Math.round(s.weekly_load) })}</p>
                          </div>
                          <Badge variant={ZONE_VARIANT[s.zone]}>ACWR {s.acwr?.toFixed(2) ?? '--'}</Badge>
                        </div>
                      );
                    })}
                </CardContent>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader>
              <div>
                <CardTitle>{t('intel.physical.quality')}</CardTitle>
                <CardDescription className="mt-1">{t('intel.physical.qualityHelp')}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              {TARGETS.map((k) => {
                const m = data.metrics![k];
                return (
                  <div key={k} className="text-sm">
                    <p className="font-medium text-foreground">{t(`intel.physical.targets.${k}`)}</p>
                    {m.mae_model === null ? (
                      <p className="text-muted-foreground">{t('intel.physical.fewSamples', { count: m.samples })}</p>
                    ) : (
                      <>
                        <p className="text-muted-foreground">{t('intel.physical.errors', { model: m.mae_model, average: m.mae_average })}</p>
                        <p className="text-muted-foreground">{t(`intel.physical.method.${m.method}`, { margin: m.margin })}</p>
                      </>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
