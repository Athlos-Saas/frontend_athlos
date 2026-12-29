import type { PlayAction } from '@/lib/backendApi';
import type { StepAction } from '@/features/drillLibrary/library';
import type { Drill, Point } from '@/features/tacticalBoard/engine';

/** Unidades de la pizarra (0.1 m, cancha 105x68) → coordenadas StatsBomb (120x80). */
const toSb = ([x, y]: Point): [number, number] => [(x / 1050) * 120, (y / 680) * 80];

/** A menos de esto (yardas) el rival presiona: mismo criterio que "Simular jugada". */
const PRESSURE_YARDS = 4;

/**
 * Traduce una jugada 3D a la secuencia que evalúa el backend. El remate lleva
 * dónde están TODOS los rivales en ese instante: el xG sale del modelo
 * entrenado con posiciones reales, no de un factor fijo de "presión".
 */
export function playToSequence(drill: Drill, actions: StepAction[], header: boolean): { steps: PlayAction[]; frameOf: number[] } {
  const ball = drill.objects.find((o) => o.kind === 'ball');
  const rivals = drill.objects.filter((o) => o.kind === 'player' && o.team === 'b');
  const steps: PlayAction[] = [];
  const frameOf: number[] = [];
  if (!ball) return { steps, frameOf };
  actions.forEach((action, i) => {
    if (!action) return; // el balón lo mueve el rival: no es una acción propia
    const frame = drill.frames[i].pos;
    const [fx, fy] = toSb(frame[ball.id]);
    const [tx, ty] = toSb(drill.frames[i + 1].pos[ball.id]);
    const at = (id: string) => toSb(frame[id]);
    const field = rivals.filter((r) => !r.gk).map((r) => at(r.id));
    const keeper = rivals.find((r) => r.gk);
    steps.push({
      type: action,
      from_x: fx,
      from_y: fy,
      to_x: tx,
      to_y: ty,
      under_pressure: field.some(([x, y]) => Math.hypot(x - fx, y - fy) <= PRESSURE_YARDS),
      ...(action === 'shot'
        ? { body_part: header ? 'Head' : 'Right Foot', defenders: field, keeper: keeper ? at(keeper.id) : undefined }
        : {}),
    });
    frameOf.push(i);
  });
  return { steps, frameOf };
}
