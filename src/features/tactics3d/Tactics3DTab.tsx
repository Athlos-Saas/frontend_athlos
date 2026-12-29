/**
 * Simulación táctica 3D: reproduce una jugada de la biblioteca (11 contra 11,
 * con las formaciones elegidas) o un ejercicio animado de la pizarra del
 * usuario, y valora la jugada con el modelo de xG.
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pause, PenTool, Play as PlayIcon, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { PLAY_KEYS, SHAPE_KEYS, buildPlay, type StepAction } from '@/features/drillLibrary/library';
import { saveToBoard } from '@/features/drillLibrary/openInBoard';
import type { Drill } from '@/features/tacticalBoard/engine';
import { fetchCloudSessions } from '@/features/tacticalBoard/storage';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { simulatePlay } from '@/lib/backendApi';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { toast } from '@/store/toastStore';

import { playToSequence } from './playMath';
import type { CameraPreset } from './Scene3D';

const Scene3D = lazyWithRetry(() => import('./Scene3D'));

const CAMERAS: CameraPreset[] = ['broadcast', 'tactical', 'goal', 'player', 'free'];
const SPEEDS = { slow: 0.35, normal: 0.7, fast: 1.3 } as const;
type SpeedKey = keyof typeof SPEEDS;

/** WebGL puede faltar (GPU bloqueada, escritorio remoto): se avisa en vez de quedar en negro. */
function hasWebGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function LabeledSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs text-muted-foreground">{label}</p>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}

export function Tactics3DTab({ orgId, userId }: { orgId: string; userId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reducedMotion = usePrefersReducedMotion();
  const webGl = useMemo(hasWebGl, []);

  const [source, setSource] = useState(`play:${PLAY_KEYS[0]}`);
  const [ownShape, setOwnShape] = useState('4-3-3');
  const [rivalShape, setRivalShape] = useState('4-4-2');
  const [camera, setCamera] = useState<CameraPreset>('broadcast');
  const [speed, setSpeed] = useState<SpeedKey>('normal');
  const [followId, setFollowId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const progressRef = useRef(0);

  const board = useQuery({
    queryKey: ['tactics3d', 'boardSessions', orgId, userId],
    queryFn: () => fetchCloudSessions(userId, orgId),
  });
  // Solo cancha de fútbol 11: la escena dibuja 105x68.
  const myDrills = useMemo(
    () =>
      (board.data ?? []).flatMap((s) =>
        (s.drills ?? [])
          .filter((d) => (d.field === 'f11' || d.field === 'half') && d.objects?.length)
          .map((d) => ({ id: `board:${s.id}:${d.id}`, label: `${s.title} · ${d.name}`, drill: { ...d, frames: d.frames ?? [] } })),
      ),
    [board.data],
  );

  const isPlay = source.startsWith('play:');
  const playKey = source.slice(5);
  const scene = useMemo((): { drill: Drill; actions: StepAction[]; header: boolean } | null => {
    if (isPlay) return buildPlay(playKey, t(`intel.plays.${playKey}.name`), ownShape, rivalShape);
    const mine = myDrills.find((d) => d.id === source);
    return mine ? { drill: mine.drill, actions: [], header: false } : null;
  }, [isPlay, playKey, source, ownShape, rivalShape, myDrills, t]);

  const seek = useCallback((value: number) => {
    progressRef.current = value;
    setProgress(value);
  }, []);

  useEffect(() => {
    seek(0);
    setPlaying(!reducedMotion);
    const players = scene?.drill.objects.filter((o) => o.kind === 'player') ?? [];
    setFollowId((players.find((o) => o.team === 'a' && o.num === '10') ?? players[0])?.id ?? null);
  }, [scene, reducedMotion, seek]);

  const sequence = useMemo(() => (scene ? playToSequence(scene.drill, scene.actions, scene.header) : null), [scene]);
  const evaluation = useQuery({
    queryKey: ['tactics3d', 'evaluation', playKey, ownShape, rivalShape],
    queryFn: () => simulatePlay(sequence?.steps ?? []),
    enabled: isPlay && !!sequence?.steps.length,
    staleTime: Infinity,
  });

  const last = Math.max(0, (scene?.drill.frames.length ?? 1) - 1);
  const currentFrame = Math.min(Math.floor(progress), Math.max(0, last - 1));
  const followable = scene?.drill.objects.filter((o) => o.kind === 'player') ?? [];

  const openInBoard = async () => {
    if (!scene) return;
    setSaving(true);
    try {
      await saveToBoard({ userId, orgId, title: scene.drill.name, drills: [{ ...scene.drill, notes: t(`intel.plays.${playKey}.description`) }] });
      navigate('/pizarra');
    } catch (error) {
      toast({ title: t('intel.common.saveError'), description: error instanceof Error ? error.message : String(error), variant: 'danger' });
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-3">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="col-span-2">
            <LabeledSelect label={t('intel.tactics3d.source')} value={source} onChange={setSource}>
              <SelectGroup>
                {PLAY_KEYS.map((k) => <SelectItem key={k} value={`play:${k}`}>{t(`intel.plays.${k}.name`)}</SelectItem>)}
              </SelectGroup>
              {myDrills.map((d) => <SelectItem key={d.id} value={d.id}>{t('intel.tactics3d.fromBoard', { name: d.label })}</SelectItem>)}
            </LabeledSelect>
          </div>
          {isPlay && (
            <>
              <LabeledSelect label={t('intel.tactics3d.ownShape')} value={ownShape} onChange={setOwnShape}>
                {SHAPE_KEYS.map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}
              </LabeledSelect>
              <LabeledSelect label={t('intel.tactics3d.rivalShape')} value={rivalShape} onChange={setRivalShape}>
                {SHAPE_KEYS.map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}
              </LabeledSelect>
            </>
          )}
          <LabeledSelect label={t('intel.tactics3d.camera')} value={camera} onChange={(v) => setCamera(v as CameraPreset)}>
            {CAMERAS.map((k) => <SelectItem key={k} value={k}>{t(`intel.tactics3d.cameras.${k}`)}</SelectItem>)}
          </LabeledSelect>
          {camera === 'player' && followId && (
            <LabeledSelect label={t('intel.tactics3d.follow')} value={followId} onChange={setFollowId}>
              {followable.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {t(o.team === 'b' ? 'intel.tactics3d.rivalPlayer' : 'intel.tactics3d.ownPlayer', { num: o.num || '?' })}
                  {o.name ? ` · ${o.name}` : ''}
                </SelectItem>
              ))}
            </LabeledSelect>
          )}
          <LabeledSelect label={t('intel.tactics3d.speed')} value={speed} onChange={(v) => setSpeed(v as SpeedKey)}>
            {(Object.keys(SPEEDS) as SpeedKey[]).map((k) => <SelectItem key={k} value={k}>{t(`intel.tactics3d.speeds.${k}`)}</SelectItem>)}
          </LabeledSelect>
        </div>

        <div className="h-[320px] overflow-hidden rounded-lg border border-border bg-bg sm:h-[440px] lg:h-[540px]" role="img" aria-label={scene?.drill.name}>
          {!webGl ? (
            <p className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">{t('intel.tactics3d.noWebgl')}</p>
          ) : scene ? (
            <Suspense fallback={<Spinner label={t('intel.tactics3d.loading')} className="h-full" />}>
              <Scene3D
                drill={scene.drill}
                progressRef={progressRef}
                playing={playing}
                speed={SPEEDS[speed]}
                camera={camera}
                followId={followId}
                shotAtEnd={scene.actions[scene.actions.length - 1] === 'shot'}
                onProgress={setProgress}
                onEnd={() => setPlaying(false)}
              />
            </Suspense>
          ) : null}
        </div>

        {last > 0 ? (
          <div className="flex items-center gap-3">
            <Button
              variant="primary"
              size="icon"
              aria-label={playing ? t('intel.tactics3d.pause') : t('intel.tactics3d.play')}
              onClick={() => {
                if (!playing && progressRef.current >= last) seek(0);
                setPlaying(!playing);
              }}
            >
              {playing ? <Pause className="size-4" aria-hidden="true" /> : <PlayIcon className="size-4" aria-hidden="true" />}
            </Button>
            <Button variant="secondary" size="icon" aria-label={t('intel.tactics3d.restart')} onClick={() => { seek(0); setPlaying(true); }}>
              <RotateCcw className="size-4" aria-hidden="true" />
            </Button>
            <input
              type="range"
              min={0}
              max={last}
              step={0.01}
              value={progress}
              aria-label={t('intel.tactics3d.timeline')}
              className="h-1.5 min-w-0 flex-1 cursor-pointer accent-ai"
              onChange={(e) => { setPlaying(false); seek(Number(e.target.value)); }}
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t('intel.tactics3d.static')}</p>
        )}
      </div>

      <div className="space-y-4">
        {isPlay ? (
          <>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>{t(`intel.plays.${playKey}.name`)}</CardTitle>
                  <CardDescription className="mt-1">{t(`intel.plays.${playKey}.description`)}</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <Button variant="secondary" className="w-full" isLoading={saving} onClick={openInBoard}>
                  <PenTool className="size-4" aria-hidden="true" />
                  {t('intel.common.openInBoard')}
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>{t('intel.tactics3d.evaluation')}</CardTitle>
                  <CardDescription className="mt-1">{t('intel.tactics3d.evaluationHelp')}</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {evaluation.isPending && <Spinner label={t('intel.common.calculating')} />}
                {evaluation.isError && (
                  <div className="space-y-2 text-sm text-danger">
                    <p>{evaluation.error.message}</p>
                    <Button variant="secondary" onClick={() => evaluation.refetch()}>{t('intel.common.retry')}</Button>
                  </div>
                )}
                {evaluation.data && sequence && (
                  <>
                    <div className="flex items-end justify-between">
                      <span className="text-sm text-muted-foreground">{t('intel.tactics3d.finalXg')}</span>
                      <span className="text-3xl font-bold text-foreground">{(evaluation.data.final_xg ?? 0).toFixed(2)}</span>
                    </div>
                    <ol className="space-y-1.5">
                      {evaluation.data.actions.map((a, i) => (
                        <li
                          key={a.step}
                          className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm ${sequence.frameOf[i] === currentFrame ? 'bg-ai/15 text-foreground' : 'text-muted-foreground'}`}
                        >
                          <span>
                            {a.step}. {t(`intel.tactics3d.actions.${a.type}`)}
                            {a.distance_m != null && ` · ${a.distance_m} m`}
                          </span>
                          <Badge variant={a.type === 'shot' ? 'ai' : a.success_probability >= 0.7 ? 'success' : 'warning'}>
                            {a.type === 'shot' ? `xG ${(evaluation.data.final_xg ?? 0).toFixed(2)}` : `${Math.round(a.success_probability * 100)}%`}
                          </Badge>
                        </li>
                      ))}
                    </ol>
                    <p className="text-xs text-muted-foreground">
                      {t('intel.tactics3d.overall', { value: evaluation.data.sequence_success_percent })}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          </>
        ) : (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>{scene?.drill.name}</CardTitle>
                {scene?.drill.notes && <CardDescription className="mt-1 whitespace-pre-line">{scene.drill.notes}</CardDescription>}
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{t('intel.tactics3d.boardHelp')}</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
