/**
 * Planificación — microciclo de una semana hacia el próximo partido, con la
 * carga objetivo y los grupos por atleta calculados desde el GPS del equipo.
 * Cada día se puede abrir en la pizarra con sus ejercicios ya dibujados.
 */
import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarRange, PenTool } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { DatePicker } from '@/components/ui/DatePicker';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingOverlay } from '@/components/ui/LoadingOverlay';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { TeamSelect } from '@/components/ui/TeamSelect';
import { buildDrill } from '@/features/drillLibrary/library';
import { saveToBoard } from '@/features/drillLibrary/openInBoard';
import { ZONE_VARIANT } from '@/features/physicalForecast/PhysicalForecastPanel';
import { FOCUS_KEYS, fetchTrainingPlan, type FocusKey, type PlanDay, type PlanGroup } from '@/lib/intelligenceApi';
import { toast } from '@/store/toastStore';

const GROUPS: PlanGroup[] = ['unavailable', 'reduced', 'controlled', 'progressive', 'full'];
const GROUP_VARIANT: Record<PlanGroup, 'danger' | 'warning' | 'ai' | 'success' | 'purple'> = {
  unavailable: 'danger', reduced: 'warning', controlled: 'purple', progressive: 'ai', full: 'success',
};

/** Fecha local a YYYY-MM-DD: `toISOString` la correría un día según el huso. */
const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Próximo sábado con al menos 5 días por delante, para que quepa la semana. */
function defaultMatchDate(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 5);
  while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
  return d;
}

const isFocus = (value: string): value is FocusKey => (FOCUS_KEYS as string[]).includes(value);

export default function PlanificacionEntrenamientos({ orgId, userId }: { orgId: string; userId: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initial = useMemo(() => params.getAll('focus').filter(isFocus), [params]);
  const [team, setTeam] = useState({ id: '', name: '' });
  const [matchDate, setMatchDate] = useState<Date>(defaultMatchDate);
  const [main, setMain] = useState<FocusKey | 'auto'>(initial[0] ?? 'auto');
  const [second, setSecond] = useState<FocusKey | 'auto'>(initial[1] ?? 'auto');
  const [savingDay, setSavingDay] = useState<string | null>(null);
  const pickTeam = useCallback((id: string, name: string) => setTeam({ id, name }), []);

  const iso = toIso(matchDate);
  const focuses = [...new Set([main, second].filter((f): f is FocusKey => f !== 'auto'))];
  const plan = useQuery({
    queryKey: ['intel', 'trainingPlan', orgId, team.id, iso, focuses.join()],
    queryFn: () => fetchTrainingPlan(orgId, team.id, iso, focuses),
    enabled: !!team.id,
  });
  const data = plan.data;
  // Sin GPS reciente no se individualiza: un ACWR de hace meses junto a "carga
  // completa" se contradice, así que ni se muestra ni se afirma un grupo.
  const individualized = !data?.warnings.length;
  const groupText = (g: PlanGroup) => (g === 'full' && !individualized ? 'general' : g);
  const dayName = (date: string) =>
    fromIso(date).toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'short' });

  const openDay = async (day: PlanDay) => {
    setSavingDay(day.date);
    try {
      await saveToBoard({
        userId,
        orgId,
        title: `${t(`intel.plan.types.${day.type}`)} · ${dayName(day.date)}`,
        date: day.date,
        team: team.name,
        rosterTeamId: team.id,
        drills: day.blocks.map((b) => buildDrill(b.drill, t(`intel.drills.${b.drill}.name`), t(`intel.drills.${b.drill}.notes`), b.minutes)),
      });
      navigate('/pizarra');
    } catch (error) {
      toast({ title: t('intel.common.saveError'), description: error instanceof Error ? error.message : String(error), variant: 'danger' });
      setSavingDay(null);
    }
  };

  const focusSelect = (label: string, value: FocusKey | 'auto', onChange: (v: FocusKey | 'auto') => void, exclude?: string) => (
    <div>
      <p className="mb-1 text-xs text-muted-foreground">{label}</p>
      <Select value={value} onValueChange={(v) => onChange(v as FocusKey | 'auto')}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">{t('intel.plan.auto')}</SelectItem>
          {FOCUS_KEYS.filter((f) => f !== exclude).map((f) => <SelectItem key={f} value={f}>{t(`intel.focus.${f}`)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
          <CalendarRange className="size-6 text-ai" aria-hidden="true" />
          {t('intel.plan.title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('intel.plan.subtitle')}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TeamSelect orgId={orgId} value={team.id} onChange={pickTeam} />
        <div>
          <p className="mb-1 text-xs text-muted-foreground">{t('intel.plan.matchDate')}</p>
          <DatePicker value={matchDate} onChange={(d) => d && setMatchDate(d)} />
        </div>
        {focusSelect(t('intel.plan.mainFocus'), main, (v) => { setMain(v); if (v === second) setSecond('auto'); })}
        {focusSelect(t('intel.plan.secondFocus'), second, setSecond, main)}
      </div>

      {plan.isLoading && <LoadingOverlay message={t('intel.plan.loading')} />}
      {plan.isError && <ErrorState title={t('intel.plan.error')} description={plan.error.message} onRetry={() => plan.refetch()} />}

      {data && (
        <>
          {data.warnings.map((w) => (
            <p key={w} className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
              {t(`intel.plan.warnings.${w}`, { date: data.gps_as_of, days: data.days_since_last_data })}
            </p>
          ))}
          <p className="text-sm text-muted-foreground">
            {t(`intel.plan.focusSource.${data.focus_source}`, { focuses: data.focuses.map((f) => t(`intel.focus.${f}`).toLowerCase()).join(', ') })}
          </p>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {data.days.map((day) => (
              <Card key={day.date} className={`flex flex-col ${day.type === 'match' ? 'border-ai/50' : ''}`}>
                <CardHeader>
                  <div className="w-full">
                    <CardDescription className="first-letter:uppercase">{dayName(day.date)}</CardDescription>
                    <CardTitle className="mt-1 flex items-center justify-between gap-2">
                      {t(`intel.plan.types.${day.type}`)}
                      {day.minutes ? <span className="text-sm font-normal text-muted-foreground">{day.minutes} min</span> : null}
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3">
                  {day.load_share !== null && (
                    <div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-border/60">
                        <div className="h-full rounded-full bg-ai" style={{ width: `${Math.min(100, Math.round(day.load_share * 100))}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t('intel.plan.share', { value: Math.round(day.load_share * 100) })}
                        {day.target_load !== null && ` · Player Load ${Math.round(day.target_load)}`}
                      </p>
                    </div>
                  )}
                  <ul className="flex-1 space-y-1 text-sm">
                    {day.blocks.map((b) => (
                      <li key={b.drill} className="flex justify-between gap-2">
                        <span className="text-foreground">{t(`intel.drills.${b.drill}.name`)}</span>
                        <span className="shrink-0 text-muted-foreground">{b.minutes}&apos;</span>
                      </li>
                    ))}
                  </ul>
                  {day.blocks.length > 0 && (
                    <Button variant="secondary" size="sm" isLoading={savingDay === day.date} disabled={savingDay !== null} onClick={() => openDay(day)}>
                      <PenTool className="size-4" aria-hidden="true" />
                      {t('intel.common.openInBoard')}
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>{t('intel.plan.groupsTitle')}</CardTitle>
                <CardDescription className="mt-1">{t('intel.plan.groupsHelp')}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.athletes.length === 0 && <p className="text-sm text-muted-foreground">{t('intel.plan.noAthletes')}</p>}
              {GROUPS.map((g) => {
                const members = data.athletes.filter((a) => a.group === g);
                // Los no disponibles llegan sin nombre a los roles que no ven salud.
                const hidden = g === 'unavailable' ? data.unavailable_count - members.length : 0;
                if (!members.length && hidden <= 0) return null;
                return (
                  <div key={g}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={groupText(g) === 'general' ? 'neutral' : GROUP_VARIANT[g]}>{t(`intel.plan.groups.${groupText(g)}.name`)} · {members.length + Math.max(0, hidden)}</Badge>
                      <span className="text-sm text-muted-foreground">{t(`intel.plan.groups.${groupText(g)}.help`)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {members.map((a) => (
                        <span key={a.player_id} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-panel px-2 py-1 text-sm text-foreground">
                          {a.player_name}
                          {individualized && a.acwr !== null && g !== 'unavailable' && <Badge variant={ZONE_VARIANT[a.zone]}>{a.acwr.toFixed(2)}</Badge>}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground">{t('intel.plan.method')}</p>
        </>
      )}
    </div>
  );
}
