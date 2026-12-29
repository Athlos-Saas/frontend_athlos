/**
 * Análisis automático de un rival con las estadísticas de liga cargadas. El
 * usuario solo elige liga y equipo; todo lo demás sale del backend.
 */
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Save, ShieldAlert, ShieldCheck, Target } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingOverlay } from '@/components/ui/LoadingOverlay';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import { createRival } from '@/lib/backendApi';
import { fetchRivalAnalysis, fetchRivalOptions, type RivalMetric } from '@/lib/intelligenceApi';
import { toast } from '@/store/toastStore';

const PERCENT_METRICS = new Set(['conversion', 'accuracy', 'goal_concentration', 'save_pct']);

const format = (key: string, value: number | null) =>
  value === null ? '--' : PERCENT_METRICS.has(key) ? `${(value * 100).toFixed(1)}%` : value.toFixed(2);

function PercentileBar({ metric }: { metric: RivalMetric }) {
  const p = metric.percentile;
  if (p === null) return <span className="text-muted-foreground">--</span>;
  const tone = p >= 70 ? 'bg-danger' : p <= 30 ? 'bg-success' : 'bg-warning';
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-border/60">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(4, p)}%` }} />
      </div>
      <span className="w-8 text-right text-sm font-semibold text-foreground">{p}</span>
    </div>
  );
}

export function RivalAnalysisPanel({ orgId, writable, registered, onRegistered }: {
  orgId: string;
  writable: boolean;
  /** Nombres ya guardados en `rivals`, para no ofrecer guardar dos veces. */
  registered: string[];
  onRegistered: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const options = useQuery({ queryKey: ['intel', 'rivalOptions', orgId], queryFn: () => fetchRivalOptions(orgId) });
  const leagues = useMemo(() => [...new Set((options.data ?? []).map((o) => `${o.competition}|${o.season}`))], [options.data]);
  const [league, setLeague] = useState('');
  const [team, setTeam] = useState('');
  const [saving, setSaving] = useState(false);

  // Por defecto, la liga donde juega un equipo propio: ahí están los rivales de verdad.
  useEffect(() => {
    if (league || !options.data?.length) return;
    const own = options.data.find((o) => o.is_own) ?? options.data[0];
    setLeague(`${own.competition}|${own.season}`);
  }, [options.data, league]);

  const teams = useMemo(
    () => (options.data ?? []).filter((o) => `${o.competition}|${o.season}` === league && !o.is_own),
    [options.data, league],
  );
  useEffect(() => {
    if (teams.length && !teams.some((o) => o.team === team)) setTeam(teams[0].team);
  }, [teams, team]);

  const selected = teams.find((o) => o.team === team);
  const analysis = useQuery({
    queryKey: ['intel', 'rivalAnalysis', orgId, league, team],
    queryFn: () => fetchRivalAnalysis(orgId, selected!),
    enabled: !!selected,
  });

  if (options.isPending) return <LoadingOverlay message={t('intel.rival.loadingOptions')} />;
  if (options.isError)
    return <ErrorState title={t('intel.rival.error')} description={options.error.message} onRetry={() => options.refetch()} />;
  if (!options.data.length)
    return <EmptyState icon={ShieldAlert} title={t('intel.rival.noData')} description={t('intel.rival.noDataHelp')} />;

  const data = analysis.data;
  const save = async () => {
    if (!data) return;
    setSaving(true);
    const { attack, defense } = data.suggested_ratings;
    try {
      await createRival(orgId, {
        name: data.team,
        competition: data.competition,
        play_style: 'equilibrado',
        attack_rating: attack,
        defense_rating: defense,
      });
      toast({ title: t('intel.rival.saved'), variant: 'success' });
      onRegistered();
    } catch (error) {
      toast({ title: t('intel.common.saveError'), description: error instanceof Error ? error.message : String(error), variant: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  const findings = (keys: string[], tone: 'danger' | 'success', kind: 'strength' | 'weakness') =>
    keys.length === 0 ? (
      <p className="text-sm text-muted-foreground">{t('intel.rival.noFindings')}</p>
    ) : (
      <ul className="space-y-3">
        {keys.map((key) => {
          const m = data!.metrics.find((x) => x.key === key)!;
          return (
            <li key={key} className="text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">{t(`intel.rival.metrics.${key}`)}</span>
                <Badge variant={tone}>{format(key, m.value)}</Badge>
              </div>
              <p className="mt-0.5 text-muted-foreground">{t(`intel.rival.advice.${kind}.${key}`)}</p>
            </li>
          );
        })}
      </ul>
    );

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
        <div>
          <p className="mb-1 text-xs text-muted-foreground">{t('intel.rival.league')}</p>
          <Select value={league} onValueChange={setLeague}>
            <SelectTrigger aria-label={t('intel.rival.league')}><SelectValue /></SelectTrigger>
            <SelectContent>
              {leagues.map((l) => <SelectItem key={l} value={l}>{l.replace('|', ' · ')}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <p className="mb-1 text-xs text-muted-foreground">{t('intel.rival.team')}</p>
          <Select value={team} onValueChange={setTeam}>
            <SelectTrigger aria-label={t('intel.rival.team')}><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-80">
              {teams.map((o) => <SelectItem key={o.team} value={o.team}>{o.team}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {analysis.isLoading && <LoadingOverlay message={t('intel.rival.analyzing')} />}
      {analysis.isError && <ErrorState title={t('intel.rival.error')} description={analysis.error.message} onRetry={() => analysis.refetch()} />}
      {data && (
        <>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><ShieldAlert className="size-4 text-danger" aria-hidden="true" />{t('intel.rival.strengths')}</CardTitle>
              </CardHeader>
              <CardContent>{findings(data.strengths, 'danger', 'strength')}</CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-success" aria-hidden="true" />{t('intel.rival.weaknesses')}</CardTitle>
              </CardHeader>
              <CardContent>{findings(data.weaknesses, 'success', 'weakness')}</CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>{t('intel.rival.comparison')}</CardTitle>
                <CardDescription className="mt-1">
                  {t('intel.rival.comparisonHelp', { players: data.players_listed, teams: data.teams_in_competition })}
                </CardDescription>
              </div>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('intel.rival.metric')}</TableHead>
                  <TableHead className="text-right">{data.team}</TableHead>
                  {data.own_team && <TableHead className="text-right">{data.own_team}</TableHead>}
                  <TableHead className="text-right">{t('intel.rival.leagueAverage')}</TableHead>
                  <TableHead className="text-right">{t('intel.rival.percentile')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.metrics.map((m) => (
                  <TableRow key={m.key}>
                    <TableCell className="font-medium text-foreground">{t(`intel.rival.metrics.${m.key}`)}</TableCell>
                    <TableCell className="text-right text-foreground">{format(m.key, m.value)}</TableCell>
                    {data.own_team && <TableCell className="text-right text-muted-foreground">{format(m.key, m.own_value)}</TableCell>}
                    <TableCell className="text-right text-muted-foreground">{format(m.key, m.league_average)}</TableCell>
                    <TableCell><PercentileBar metric={m} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>{t('intel.rival.keyPlayers')}</CardTitle>
                  <CardDescription className="mt-1">{t('intel.rival.keyPlayersHelp')}</CardDescription>
                </div>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('intel.rival.player')}</TableHead>
                    <TableHead className="text-right">{t('intel.rival.games')}</TableHead>
                    <TableHead className="text-right">{t('intel.rival.goals')}</TableHead>
                    <TableHead className="text-right">{t('intel.rival.assists')}</TableHead>
                    <TableHead className="text-right">{t('intel.rival.share')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.key_players.map((p) => (
                    <TableRow key={p.name}>
                      <TableCell>
                        <span className="font-medium text-foreground">{p.name}</span>
                        {p.role && <span className="block text-xs text-muted-foreground">{p.role}</span>}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">{p.games}</TableCell>
                      <TableCell className="text-right text-foreground">{p.goals}</TableCell>
                      <TableCell className="text-right text-foreground">{p.assists}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{Math.round(p.share * 100)}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Target className="size-4 text-ai" aria-hidden="true" />{t('intel.rival.prepare')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.training_focuses.length === 0 && <p className="text-sm text-muted-foreground">{t('intel.rival.noFindings')}</p>}
                <ol className="space-y-2 text-sm">
                  {data.training_focuses.map((f, i) => (
                    <li key={f.focus}>
                      <span className="font-medium text-foreground">{i + 1}. {t(`intel.focus.${f.focus}`)}</span>
                      <span className="block text-muted-foreground">
                        {t(`intel.rival.because.${f.type}`, { metric: t(`intel.rival.metrics.${f.because}`).toLowerCase() })}
                      </span>
                    </li>
                  ))}
                </ol>
                {data.training_focuses.length > 0 && (
                  <Button variant="primary" className="w-full" onClick={() => navigate(`/planificacion?${new URLSearchParams(data.training_focuses.slice(0, 2).map((f) => ['focus', f.focus]))}`)}>
                    {t('intel.common.planWeek')}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                )}
                {writable && !registered.includes(data.team) && (
                  <Button variant="secondary" className="w-full" isLoading={saving} onClick={save}>
                    <Save className="size-4" aria-hidden="true" />
                    {t('intel.rival.save')}
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>
          <p className="text-xs text-muted-foreground">{t('intel.rival.limits')}</p>
        </>
      )}
    </div>
  );
}
