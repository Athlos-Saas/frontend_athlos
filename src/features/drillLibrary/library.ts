/**
 * Biblioteca de ejercicios y jugadas (SOLO FÚTBOL) en el formato de la pizarra
 * (`Drill`). Un único formato a propósito: lo mismo se dibuja en la pizarra, se
 * reproduce en 3D y se guarda en `training_sessions`.
 *
 * Aquí van solo coordenadas (metros, cancha de 105x68; el equipo A ataca hacia
 * x=105). Los textos están en i18n: `intel.drills.<clave>` / `intel.plays.<clave>`.
 */
import { newDrill, r1, rid, type BoardObject, type Drill, type ObjectKind, type Point } from '@/features/tacticalBoard/engine';

type Spot = [number, number];

const obj = (kind: ObjectKind, [x, y]: Spot, extra: Partial<BoardObject> = {}): BoardObject => ({
  id: rid('o'),
  kind,
  x: r1(x * 10),
  y: r1(y * 10),
  ...extra,
});

/* ------------------------------------------------------------------ */
/* Ejercicios de entrenamiento                                          */
/* ------------------------------------------------------------------ */

interface DrillSpec {
  a?: Spot[];
  b?: Spot[];
  gkA?: Spot;
  gkB?: Spot;
  ball?: Spot;
  cones?: Spot[];
  poles?: Spot[];
  /** Pases y desmarques dibujados: [tipo, desde, hasta]. */
  lines?: Array<['pass' | 'run' | 'dribble', Spot, Spot]>;
  /** Recorrido del balón: un fotograma por punto. */
  ballPath?: Spot[];
}

const square = (x: number, y: number, w: number, h: number): Spot[] => [
  [x, y], [x + w, y], [x + w, y + h], [x, y + h],
];

const DRILLS: Record<string, DrillSpec> = {
  warm_up: {
    a: [[42, 26], [42, 30], [42, 34], [42, 38], [42, 42]],
    cones: [[46, 26], [50, 26], [54, 26], [46, 34], [50, 34], [54, 34], [46, 42], [50, 42], [54, 42]],
    lines: [['run', [43, 26], [58, 26]], ['run', [43, 34], [58, 34]], ['run', [43, 42], [58, 42]]],
  },
  mobility: {
    a: [[46, 28], [52, 26], [58, 28], [60, 34], [58, 40], [52, 42], [46, 40], [44, 34]],
    cones: square(42, 24, 20, 20),
  },
  recovery_circuit: {
    a: [[40, 22], [44, 22], [48, 22], [65, 46], [61, 46], [57, 46]],
    cones: square(36, 20, 33, 28),
    lines: [['run', [50, 22], [66, 22]], ['run', [67, 24], [67, 44]], ['run', [55, 46], [39, 46]], ['run', [38, 44], [38, 24]]],
  },
  activation_rondo: {
    a: [[47, 28], [57, 28], [57, 40], [47, 40], [52, 26]], b: [[50, 33], [54, 35]], ball: [47, 29.5],
    cones: square(46, 27, 12, 14), ballPath: [[56, 29], [56, 39], [48, 39], [51, 27.5]],
  },
  positional_rondo: {
    a: [[42, 24], [62, 24], [62, 44], [42, 44], [52, 34], [52, 23]], b: [[48, 30], [56, 31], [55, 39], [48, 39]], ball: [43, 25],
    cones: square(41, 22, 22, 24), ballPath: [[52, 24], [52, 33], [61, 43], [61, 25], [43, 25]],
    lines: [['pass', [43, 25], [51, 24]], ['pass', [52, 25], [52, 32]], ['pass', [53, 35], [61, 43]]],
  },
  build_up: {
    gkA: [4, 34], a: [[14, 22], [14, 46], [24, 6], [24, 62], [28, 34], [38, 24], [38, 44]],
    b: [[22, 28], [22, 40], [32, 14], [32, 34], [32, 54]], ball: [6, 34],
    ballPath: [[14, 23], [27, 33], [14, 45], [24, 61], [38, 45]],
    lines: [['pass', [6, 34], [13, 23]], ['pass', [15, 23], [27, 33]], ['pass', [27, 35], [15, 45]], ['run', [38, 44], [46, 52]]],
  },
  press_trap: {
    a: [[70, 30], [76, 14], [70, 12], [62, 20], [62, 34]], b: [[88, 24], [92, 38], [84, 6], [76, 20]], gkB: [102, 34], ball: [88, 25.5],
    ballPath: [[84, 7.5], [79, 9]], lines: [['run', [70, 30], [84, 24]], ['run', [76, 14], [82, 8]], ['pass', [88, 23], [84, 8]]],
  },
  press_after_loss: {
    a: [[48, 28], [56, 28], [52, 34], [48, 40], [56, 40]], b: [[52, 26], [58, 34], [52, 42], [46, 34]], ball: [52, 33],
    cones: square(42, 22, 20, 24), ballPath: [[57, 34], [53, 41]], lines: [['run', [56, 28], [58, 32]], ['run', [56, 40], [58, 36]]],
  },
  block_shift: {
    a: [[24, 12], [22, 26], [22, 42], [24, 56], [36, 12], [34, 26], [34, 42], [36, 56]], gkA: [4, 34],
    b: [[52, 8], [50, 24], [50, 44], [52, 60]], ball: [51, 24],
    ballPath: [[52, 9.5], [51, 24], [51, 43], [52, 58.5]], lines: [['run', [34, 42], [35, 32]], ['run', [22, 42], [22, 34]]],
  },
  box_defense: {
    gkA: [2, 34], a: [[9, 26], [8, 32], [8, 38], [10, 44], [16, 34]], b: [[24, 8], [13, 28], [12, 37], [20, 40]], ball: [24, 9.5],
    ballPath: [[9, 33], [24, 9.5]], lines: [['pass', [23, 10], [10, 33]], ['run', [8, 38], [9, 33]]],
  },
  counter_attack: {
    a: [[36, 30], [44, 12], [46, 34], [44, 56]], b: [[74, 26], [74, 42]], gkB: [102, 34], ball: [37, 30],
    ballPath: [[52, 34], [76, 14], [94, 32]],
    lines: [['pass', [37, 30], [48, 34]], ['run', [44, 12], [78, 12]], ['run', [44, 56], [92, 40]], ['pass', [54, 33], [76, 14]]],
  },
  transition_waves: {
    a: [[40, 24], [40, 34], [40, 44]], b: [[72, 28], [72, 40], [84, 34]], gkA: [22, 34], gkB: [102, 34], ball: [41, 34],
    ballPath: [[58, 26], [78, 40], [96, 34]], lines: [['dribble', [41, 34], [56, 28]], ['run', [40, 44], [76, 44]]],
  },
  finishing_circuit: {
    a: [[76, 34], [84, 22], [84, 46], [70, 34]], gkB: [103, 34], ball: [77, 34], poles: [[88, 30], [88, 38]],
    ballPath: [[84, 23], [91, 33], [105, 32]],
    lines: [['pass', [77, 33], [84, 24]], ['run', [76, 34], [90, 33]], ['pass', [85, 24], [91, 32]]],
  },
  cross_finish: {
    a: [[80, 60], [84, 30], [82, 40], [76, 34]], b: [[92, 32], [92, 38]], gkB: [103, 34], ball: [81, 60],
    ballPath: [[96, 60], [97, 36], [105, 35]], lines: [['dribble', [81, 60], [95, 61]], ['run', [84, 30], [97, 31]], ['run', [82, 40], [97, 37]], ['pass', [96, 59], [97, 38]]],
  },
  corner_attack: {
    a: [[105, 0.5], [90, 28], [90, 33], [91, 38], [92, 43], [84, 34], [98, 30]], b: [[100, 30], [99, 34], [99, 38], [96, 32], [95, 41]], gkB: [104, 34], ball: [104.6, 0.8],
    ballPath: [[98, 32], [105, 33]], lines: [['pass', [104, 1.5], [98, 31]], ['run', [90, 28], [98, 31]], ['run', [91, 38], [100, 40]]],
  },
  corner_defense: {
    gkA: [1.2, 34], a: [[5, 28], [6, 32], [6, 36], [6, 40], [10, 34], [12, 28]], b: [[0.5, 67.5], [12, 38], [12, 32], [13, 42], [8, 30]], ball: [0.8, 67],
    ballPath: [[6, 36], [30, 30]], lines: [['pass', [1, 66], [6, 37]], ['run', [6, 40], [24, 48]]],
  },
  sprint_reaction: {
    a: [[44, 26], [44, 34], [44, 42]], b: [[43, 28], [43, 36], [43, 44]], cones: [[64, 26], [64, 34], [64, 42]],
    lines: [['run', [45, 26], [63, 26]], ['run', [45, 34], [63, 34]], ['run', [45, 42], [63, 42]]],
  },
  small_sided: {
    a: [[46, 28], [46, 40], [52, 34], [58, 28]], b: [[60, 40], [60, 30], [54, 40], [66, 34]], gkA: [38, 34], gkB: [68, 34], ball: [47, 28],
    cones: square(37, 20, 32, 28), ballPath: [[52, 33], [58, 29], [67, 35]],
  },
  conditioned_match: {
    gkA: [20, 34], a: [[30, 16], [30, 34], [30, 52], [44, 24], [44, 44], [56, 34]],
    gkB: [85, 34], b: [[75, 16], [75, 34], [75, 52], [62, 24], [62, 44], [50, 34]], ball: [31, 34], cones: square(18, 8, 69, 52),
    ballPath: [[44, 25], [56, 33], [70, 48], [84, 36]],
  },
};

export type DrillKey = keyof typeof DRILLS;

export function buildDrill(key: string, name: string, notes: string, minutes: number): Drill {
  const spec = DRILLS[key];
  const d = newDrill(name);
  d.minutes = minutes;
  d.notes = notes;
  if (!spec) return d;
  const team = (spots: Spot[] | undefined, side: 'a' | 'b', keeper?: Spot) => {
    if (keeper) d.objects.push(obj('player', keeper, { team: side, gk: true, num: '1' }));
    spots?.forEach((s, i) => d.objects.push(obj('player', s, { team: side, num: String(i + 2) })));
  };
  spec.cones?.forEach((s) => d.objects.push(obj('cone', s)));
  spec.poles?.forEach((s) => d.objects.push(obj('pole', s)));
  team(spec.a, 'a', spec.gkA);
  team(spec.b, 'b', spec.gkB);
  const count = (spec.a?.length ?? 0) + (spec.b?.length ?? 0) + (spec.gkA ? 1 : 0) + (spec.gkB ? 1 : 0);
  d.players = String(count);
  spec.lines?.forEach(([kind, from, to]) =>
    d.drawings.push({ id: rid('w'), kind, color: '#FFFFFF', pts: [from, to].map(([x, y]) => [r1(x * 10), r1(y * 10)] as Point) }),
  );
  if (spec.ball) {
    const ball = obj('ball', spec.ball);
    d.objects.push(ball);
    if (spec.ballPath) {
      const base = Object.fromEntries(d.objects.map((o) => [o.id, [o.x, o.y] as Point]));
      d.frames = [spec.ball, ...spec.ballPath].map(([x, y]) => ({ pos: { ...base, [ball.id]: [r1(x * 10), r1(y * 10)] as Point } }));
    }
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Jugadas 11 contra 11 para la simulación 3D                            */
/* ------------------------------------------------------------------ */

/** Acción con la que el balón LLEGA a este paso; `null` = lo tiene el rival. */
export type StepAction = 'pass' | 'carry' | 'shot' | null;

interface PlayStep {
  ball: Spot;
  action: StepAction;
  /** Posiciones forzadas por índice (0 = portero); el resto sigue al bloque. */
  a?: Record<number, Spot>;
  b?: Record<number, Spot>;
}

interface PlaySpec {
  start: Spot;
  a?: Record<number, Spot>;
  b?: Record<number, Spot>;
  steps: PlayStep[];
  /** El remate final es de cabeza. */
  header?: boolean;
  /** Pelota parada: nadie se mueve con el bloque, solo quien se indique. */
  setPiece?: boolean;
}

/** Bloques base (metros), portero primero. A ataca hacia x=105 y B la defiende. */
export const SHAPES: Record<string, Spot[]> = {
  '4-3-3': [[5, 34], [30, 9], [24, 26], [24, 42], [30, 59], [38, 34], [48, 22], [48, 46], [62, 9], [66, 34], [62, 59]],
  '4-4-2': [[5, 34], [28, 9], [24, 26], [24, 42], [28, 59], [46, 9], [42, 26], [42, 42], [46, 59], [62, 28], [62, 40]],
  '4-2-3-1': [[5, 34], [28, 9], [24, 26], [24, 42], [28, 59], [38, 26], [38, 42], [52, 10], [54, 34], [52, 58], [66, 34]],
  '3-5-2': [[5, 34], [24, 18], [22, 34], [24, 50], [44, 7], [40, 24], [38, 34], [40, 44], [44, 61], [62, 28], [62, 40]],
  '5-3-2': [[5, 34], [28, 7], [22, 20], [21, 34], [22, 48], [28, 61], [42, 22], [40, 34], [42, 46], [60, 28], [60, 40]],
};
export const SHAPE_KEYS = Object.keys(SHAPES);

const PLAYS: Record<string, PlaySpec> = {
  counter_attack: {
    start: [28, 30],
    steps: [
      { ball: [46, 24], action: 'pass', a: { 6: [46, 23], 8: [58, 8], 9: [62, 36] } },
      { ball: [68, 10], action: 'pass', a: { 8: [68, 9], 9: [74, 34], 10: [72, 56] } },
      { ball: [88, 14], action: 'carry', a: { 8: [88, 13], 9: [91, 31], 10: [92, 46] } },
      { ball: [95, 31], action: 'pass', a: { 9: [94.5, 31], 10: [97, 44] } },
      { ball: [105, 35.5], action: 'shot', a: { 9: [96, 31.5] } },
    ],
  },
  build_up: {
    start: [7, 34],
    steps: [
      { ball: [22, 24], action: 'pass', a: { 2: [21.5, 24] } },
      { ball: [38, 33], action: 'pass', a: { 5: [37.5, 33] } },
      { ball: [54, 45], action: 'pass', a: { 7: [53.5, 45], 10: [66, 60] } },
      { ball: [76, 58], action: 'pass', a: { 10: [76, 59], 9: [84, 32] } },
      { ball: [90, 60], action: 'carry', a: { 10: [90, 61], 9: [94, 32], 8: [92, 22] } },
      { ball: [96, 35], action: 'pass', a: { 9: [95.5, 35] } },
      { ball: [105, 32.5], action: 'shot' },
    ],
  },
  overlap: {
    start: [58, 48],
    a: { 4: [50, 62], 7: [58, 47], 10: [70, 58] },
    steps: [
      { ball: [71, 57], action: 'pass', a: { 10: [70.5, 57], 4: [64, 64] } },
      { ball: [76, 52], action: 'carry', a: { 10: [75.5, 52], 4: [80, 64] } },
      { ball: [91, 62], action: 'pass', a: { 4: [90.5, 62.5], 9: [93, 32], 8: [91, 24] } },
      { ball: [94, 36], action: 'pass', a: { 9: [97, 30], 10: [93.5, 36] } },
      { ball: [105, 36], action: 'shot' },
    ],
  },
  third_man: {
    start: [44, 34],
    a: { 5: [43.5, 34] },
    steps: [
      { ball: [70, 34], action: 'pass', a: { 9: [70.5, 34], 6: [54, 26] } },
      { ball: [62, 28], action: 'pass', a: { 6: [62, 27], 9: [73, 36], 8: [74, 14] } },
      { ball: [88, 26], action: 'pass', a: { 8: [88, 25], 9: [84, 40] } },
      { ball: [105, 34.5], action: 'shot' },
    ],
  },
  corner_kick: {
    start: [104.6, 0.8],
    setPiece: true,
    header: true,
    a: { 1: [58, 24], 2: [91, 30], 3: [91, 38], 4: [58, 44], 5: [84, 34], 6: [82, 24], 7: [93, 43], 8: [104.8, 0.2], 9: [98, 33], 10: [88, 34] },
    b: { 0: [104, 34], 1: [100, 30], 2: [98, 34], 3: [98, 38], 4: [101, 37], 5: [95, 30], 6: [94, 36], 7: [94, 41], 8: [88, 30], 9: [82, 36], 10: [70, 34] },
    steps: [
      { ball: [97, 31], action: 'pass', a: { 2: [96.5, 31], 3: [99, 38], 7: [101, 41], 10: [93, 35] }, b: { 1: [101, 31], 5: [97.5, 29], 6: [95, 33] } },
      { ball: [105, 32], action: 'shot' },
    ],
  },
  high_press: {
    start: [96, 34],
    b: { 0: [97, 34], 1: [92, 60], 2: [91, 44], 3: [91, 24], 4: [92, 8] },
    a: { 6: [66, 24], 7: [66, 44], 8: [80, 14], 9: [84, 34], 10: [80, 54], 5: [58, 34] },
    steps: [
      { ball: [91, 25], action: null, a: { 9: [88, 29], 8: [86, 13] }, b: { 3: [91.5, 25] } },
      { ball: [90, 9], action: null, a: { 8: [88, 11], 6: [78, 16], 9: [90, 22] }, b: { 4: [90.5, 8.5] } },
      { ball: [87, 13], action: 'carry', a: { 8: [87, 12.5], 9: [92, 28] } },
      { ball: [94, 29], action: 'pass', a: { 9: [93.5, 29], 10: [92, 44] } },
      { ball: [105, 33], action: 'shot' },
    ],
  },
};
export const PLAY_KEYS = Object.keys(PLAYS);

export interface Play {
  drill: Drill;
  /** Acción que lleva de un fotograma al siguiente (longitud = frames - 1). */
  actions: StepAction[];
  header: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function buildPlay(key: string, name: string, ownShape: string, rivalShape: string): Play {
  const spec = PLAYS[key];
  const d = newDrill(name);
  const baseA = SHAPES[ownShape] ?? SHAPES['4-3-3'];
  // B se espeja: defiende la portería de x=105.
  const baseB = (SHAPES[rivalShape] ?? SHAPES['4-4-2']).map(([x, y]) => [105 - x, 68 - y] as Spot);
  const idsA = baseA.map(() => rid('o'));
  const idsB = baseB.map(() => rid('o'));
  const ballId = rid('o');

  // Una posición forzada se mantiene como desvío respecto del bloque: tras
  // desmarcarse, el jugador sigue moviéndose con el equipo en vez de volver.
  const offsetA: Record<number, Spot> = {};
  const offsetB: Record<number, Spot> = {};

  const blockA = (i: number, [bx, by]: Spot): Spot => {
    const [x, y] = baseA[i];
    if (i === 0) return [clamp(4 + bx * 0.12, 4, 16), 34 + (by - 34) * 0.1];
    return [clamp(x + (bx - 40) * 0.6, 8, 97), clamp(y + (by - 34) * 0.12, 2, 66)];
  };
  const blockB = (i: number, [bx, by]: Spot): Spot => {
    const [x, y] = baseB[i];
    if (i === 0) return [clamp(98 + bx * 0.05, 98, 103), 34 + (by - 34) * 0.12];
    return [clamp(x + (bx - 52) * 0.42, 30, 99), clamp(y + (by - 34) * 0.28, 2, 66)];
  };

  const frameAt = (ball: Spot, forcedA?: Record<number, Spot>, forcedB?: Record<number, Spot>) => {
    const pos: Record<string, Point> = { [ballId]: [r1(ball[0] * 10), r1(ball[1] * 10)] };
    const place = (ids: string[], block: (i: number, b: Spot) => Spot, offsets: Record<number, Spot>, forced?: Record<number, Spot>) =>
      ids.forEach((id, i) => {
        const base = block(i, spec.setPiece ? spec.start : ball);
        const fixed = forced?.[i];
        if (fixed) offsets[i] = [fixed[0] - base[0], fixed[1] - base[1]];
        const [ox, oy] = offsets[i] ?? [0, 0];
        pos[id] = [r1(clamp(base[0] + ox, 0.5, 104.8) * 10), r1(clamp(base[1] + oy, 0.2, 67.8) * 10)];
      });
    place(idsA, blockA, offsetA, forcedA);
    place(idsB, blockB, offsetB, forcedB);
    return { pos };
  };

  d.frames = [frameAt(spec.start, spec.a, spec.b), ...spec.steps.map((s) => frameAt(s.ball, s.a, s.b))];
  const first = d.frames[0].pos;
  const player = (id: string, i: number, team: 'a' | 'b'): BoardObject => ({
    id, kind: 'player', team, gk: i === 0 || undefined, num: String(i + 1), x: first[id][0], y: first[id][1],
  });
  d.objects = [
    ...idsA.map((id, i) => player(id, i, 'a')),
    ...idsB.map((id, i) => player(id, i, 'b')),
    { id: ballId, kind: 'ball', x: first[ballId][0], y: first[ballId][1] },
  ];
  return { drill: d, actions: spec.steps.map((s) => s.action), header: !!spec.header };
}
