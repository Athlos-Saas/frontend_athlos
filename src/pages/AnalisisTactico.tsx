/**
 * Análisis táctico IA — lectura de un video ya procesado. El backend decide qué
 * se puede afirmar; aquí se muestra también lo que NO se pudo medir.
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, BrainCircuit, Sparkles, Video } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingOverlay } from '@/components/ui/LoadingOverlay';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { fetchTacticalAnalysis, fetchTacticalNarrative, fetchTacticalVideos } from '@/lib/intelligenceApi';
import { canUseAssistant } from '@/utils/permissions';

export default function AnalisisTactico({ orgId, role }: { orgId: string; role: string | null }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [videoId, setVideoId] = useState('');
  const videos = useQuery({ queryKey: ['intel', 'tacticalVideos', orgId], queryFn: () => fetchTacticalVideos(orgId) });
  const readable = (videos.data ?? []).filter((v) => v.has_metrics);
  const analysis = useQuery({
    queryKey: ['intel', 'tactical', orgId, videoId],
    queryFn: () => fetchTacticalAnalysis(orgId, videoId),
    enabled: !!videoId,
  });
  const report = useMutation({ mutationFn: () => fetchTacticalNarrative(orgId, videoId, i18n.language) });
  const { reset } = report;

  useEffect(() => {
    if (!videoId && readable.length) setVideoId(readable[0].id);
  }, [videoId, readable]);
  // El informe es de UN video: al cambiar de video no puede quedar el anterior.
  useEffect(() => reset(), [videoId, reset]);

  const data = analysis.data;
  const hasReadings = !!data?.teams.some((team) => team.readings.length);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
          <BrainCircuit className="size-6 text-ai" aria-hidden="true" />
          {t('intel.tactical.title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('intel.tactical.subtitle')}</p>
      </div>

      {videos.isPending && <LoadingOverlay message={t('intel.tactical.loadingVideos')} />}
      {videos.isError && <ErrorState title={t('intel.tactical.error')} description={videos.error.message} onRetry={() => videos.refetch()} />}
      {videos.data && readable.length === 0 && (
        <EmptyState
          icon={Video}
          title={t('intel.tactical.noVideos')}
          description={t('intel.tactical.noVideosHelp')}
          action={<Button variant="secondary" onClick={() => navigate('/analisis')}>{t('intel.tactical.goVideos')}</Button>}
        />
      )}

      {readable.length > 0 && (
        <div className="max-w-md">
          <p className="mb-1 text-xs text-muted-foreground">{t('intel.tactical.video')}</p>
          <Select value={videoId} onValueChange={setVideoId}>
            <SelectTrigger aria-label={t('intel.tactical.video')}><SelectValue /></SelectTrigger>
            <SelectContent>
              {readable.map((v) => <SelectItem key={v.id} value={v.id}>{v.title}{v.match_date ? ` · ${v.match_date}` : ''}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {analysis.isLoading && <LoadingOverlay message={t('intel.tactical.reading')} />}
      {analysis.isError && <ErrorState title={t('intel.tactical.error')} description={analysis.error.message} onRetry={() => analysis.refetch()} />}

      {data && (
        <>
          {[data.geometry !== 'calibrated' && `geometry.${data.geometry}`, !data.teams_separated && 'mixedTeams']
            .filter((k): k is string => !!k)
            .map((k) => (
              <p key={k} className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                {t(`intel.tactical.${k}`)}
              </p>
            ))}

          <div className="grid gap-5 lg:grid-cols-2">
            {data.teams.map((team) => (
              <Card key={team.team_cluster}>
                <CardHeader>
                  <div className="w-full">
                    <CardTitle className="flex items-center justify-between gap-2">
                      {t('intel.tactical.team', { n: team.team_cluster + 1 })}
                      {team.formation && <Badge variant="ai">{team.formation}</Badge>}
                    </CardTitle>
                    <CardDescription className="mt-1">{t('intel.tactical.sample', team.sample)}</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {team.readings.length === 0 && <p className="text-sm text-muted-foreground">{t('intel.tactical.noReadings')}</p>}
                  <ul className="space-y-3">
                    {team.readings.map((r) => (
                      <li key={r.code} className="text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-foreground">{t(`intel.tactical.readings.${r.code}.name`)}</span>
                          <Badge variant="neutral">{r.value} {r.unit}</Badge>
                        </div>
                        <p className="mt-0.5 text-muted-foreground">{t(`intel.tactical.readings.${r.code}.text`)}</p>
                      </li>
                    ))}
                  </ul>
                  {team.not_measured.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {t('intel.tactical.notMeasured', { list: team.not_measured.map((k) => t(`intel.tactical.missing.${k}`)).join(', ') })}
                    </p>
                  )}
                  {team.training_focuses.length > 0 && (
                    <Button variant="secondary" size="sm" onClick={() => navigate(`/planificacion?${new URLSearchParams(team.training_focuses.slice(0, 2).map((f) => ['focus', f]))}`)}>
                      {t('intel.tactical.train', { focus: t(`intel.focus.${team.training_focuses[0]}`).toLowerCase() })}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {canUseAssistant(role) && hasReadings && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-2"><Sparkles className="size-4 text-purple" aria-hidden="true" />{t('intel.tactical.report')}</CardTitle>
                  <CardDescription className="mt-1">{t('intel.tactical.reportHelp')}</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {report.data && <p className="max-w-prose whitespace-pre-line text-sm text-foreground">{report.data.text}</p>}
                {report.isError && <p className="text-sm text-danger">{report.error.message}</p>}
                {!report.data && (
                  <Button isLoading={report.isPending} onClick={() => report.mutate()}>{t('intel.tactical.generate')}</Button>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
