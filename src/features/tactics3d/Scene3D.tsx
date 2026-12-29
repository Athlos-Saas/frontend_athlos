/**
 * Escena 3D de un ejercicio de la pizarra (cancha de 105x68, SOLO FÚTBOL).
 * Se carga con lazy: three.js pesa ~600 kB y solo baja al abrir la pestaña.
 *
 * El tiempo vive en un ref y no en estado: mover 23 objetos a 60 fps con
 * setState reconciliaría el árbol entero en cada cuadro.
 *
 * Ejes: x = largo (0..105), z = ancho (0..68, igual que la `y` de la pizarra),
 * y = altura. Sin invertir nada: el espejo ya costó dos bugs en los mapas.
 */
import { useEffect, useMemo, useRef, type ElementRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

import { colors, fieldColors } from '@/constants/tokens';
import type { BoardObject, Drill, Point } from '@/features/tacticalBoard/engine';

export type CameraPreset = 'broadcast' | 'tactical' | 'goal' | 'player' | 'free';

const L = 105;
const W = 68;
const LINE_Y = 0.03;
/** Desde esta distancia un pase va por alto (metros). */
const LOFTED_FROM_M = 24;

export interface Scene3DProps {
  drill: Drill;
  /** Progreso en fotogramas (0 .. frames-1). Lo avanza la escena. */
  progressRef: React.MutableRefObject<number>;
  playing: boolean;
  /** Fotogramas por segundo de reproducción. */
  speed: number;
  camera: CameraPreset;
  /** Jugador cuya vista se sigue con la cámara 'player'. */
  followId: string | null;
  /** El último tramo es un remate: el balón sube hacia la portería. */
  shotAtEnd: boolean;
  onProgress: (value: number) => void;
  onEnd: () => void;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Posición (metros) de un objeto en un progreso dado. */
function positionAt(drill: Drill, o: BoardObject, progress: number, ease: boolean): [number, number] {
  const at = (i: number): Point => drill.frames[i]?.pos[o.id] ?? [o.x, o.y];
  const i = Math.min(Math.floor(progress), Math.max(0, drill.frames.length - 1));
  const j = Math.min(i + 1, Math.max(0, drill.frames.length - 1));
  const f = progress - i;
  const t = ease ? smooth(f) : f;
  const [a, b] = [at(i), at(j)];
  return [(a[0] + (b[0] - a[0]) * t) / 10, (a[1] + (b[1] - a[1]) * t) / 10];
}

const circle = (cx: number, cz: number, r: number, from = 0, to = Math.PI * 2, n = 48): [number, number, number][] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = from + ((to - from) * k) / n;
    return [cx + Math.cos(a) * r, LINE_Y, cz + Math.sin(a) * r];
  });

function PitchLines() {
  const lines = useMemo(() => {
    const box = (x1: number, z1: number, x2: number, z2: number): [number, number, number][] => [
      [x1, LINE_Y, z1], [x2, LINE_Y, z1], [x2, LINE_Y, z2], [x1, LINE_Y, z2], [x1, LINE_Y, z1],
    ];
    const arc = Math.acos(5.5 / 9.15);
    return [
      box(0, 0, L, W),
      [[L / 2, LINE_Y, 0], [L / 2, LINE_Y, W]] as [number, number, number][],
      circle(L / 2, W / 2, 9.15),
      box(0, W / 2 - 20.16, 16.5, W / 2 + 20.16),
      box(L - 16.5, W / 2 - 20.16, L, W / 2 + 20.16),
      box(0, W / 2 - 9.16, 5.5, W / 2 + 9.16),
      box(L - 5.5, W / 2 - 9.16, L, W / 2 + 9.16),
      circle(11, W / 2, 9.15, -arc, arc, 20),
      circle(L - 11, W / 2, 9.15, Math.PI - arc, Math.PI + arc, 20),
    ];
  }, []);
  return (
    <>
      {lines.map((points, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <Line key={i} points={points} color={colors.textPrimary} lineWidth={1.6} transparent opacity={0.75} />
      ))}
      {[[L / 2, W / 2], [11, W / 2], [L - 11, W / 2]].map(([x, z]) => (
        <mesh key={`${x}`} position={[x, LINE_Y, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.25, 16]} />
          <meshBasicMaterial color={colors.textPrimary} />
        </mesh>
      ))}
    </>
  );
}

function Ground() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[L / 2, -0.05, W / 2]} receiveShadow>
        <planeGeometry args={[L + 16, W + 14]} />
        <meshStandardMaterial color={fieldColors.grassBottom} />
      </mesh>
      {/* Franjas de corte: dan referencia de distancia al mover la cámara. */}
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[i * 10.5 + 5.25, 0, W / 2]} receiveShadow>
          <planeGeometry args={[10.5, W]} />
          <meshStandardMaterial color={i % 2 ? fieldColors.grassTop : '#17633A'} />
        </mesh>
      ))}
    </group>
  );
}

function Goal({ side }: { side: 0 | 1 }) {
  const x = side ? L : 0;
  const back = side ? 2 : -2;
  const half = 7.32 / 2;
  const h = 2.44;
  const post = (z: number) => (
    <mesh key={z} position={[x, h / 2, W / 2 + z]} castShadow>
      <cylinderGeometry args={[0.07, 0.07, h, 10]} />
      <meshStandardMaterial color={colors.textPrimary} />
    </mesh>
  );
  const net = useMemo(() => {
    const pts: [number, number, number][][] = [];
    for (let i = 0; i <= 8; i += 1) {
      const z = W / 2 - half + (i * 7.32) / 8;
      pts.push([[x, h, z], [x + back, 0, z]]);
    }
    for (let i = 1; i <= 4; i += 1) {
      const k = i / 5;
      pts.push([[x + back * k, h * (1 - k), W / 2 - half], [x + back * k, h * (1 - k), W / 2 + half]]);
    }
    return pts;
  }, [back, half, x]);
  return (
    <group>
      {[-half, half].map(post)}
      <mesh position={[x, h, W / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 7.32, 10]} />
        <meshStandardMaterial color={colors.textPrimary} />
      </mesh>
      {net.map((points, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <Line key={i} points={points} color={colors.textSecondary} lineWidth={0.8} transparent opacity={0.6} />
      ))}
    </group>
  );
}

/** Dorsal como textura de canvas: el <Text> de drei baja su fuente de un CDN. */
function useLabelTexture(text: string, background: string) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = background;
      ctx.beginPath();
      ctx.arc(64, 64, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = colors.textPrimary;
      ctx.stroke();
      ctx.fillStyle = colors.textPrimary;
      ctx.font = `700 ${text.length > 2 ? 44 : 68}px Inter, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 8;
      ctx.strokeStyle = fieldColors.ink;
      ctx.strokeText(text, 64, 68);
      ctx.fillText(text, 64, 68);
    }
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    return result;
  }, [text, background]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function PlayerFigure({ o, drill, progressRef, hidden, labelScale }: { o: BoardObject; drill: Drill; progressRef: Scene3DProps['progressRef']; hidden: boolean; labelScale: number }) {
  const group = useRef<THREE.Group>(null);
  const legs = useRef<THREE.Group>(null);
  const shirt = o.gk ? (o.team === 'b' ? drill.colors.gb : drill.colors.ga) : o.team === 'b' ? drill.colors.b : drill.colors.a;
  const label = useLabelTexture(o.num || o.name?.slice(0, 2) || '', shirt);

  useFrame(() => {
    if (!group.current) return;
    const p = progressRef.current;
    const [x, z] = positionAt(drill, o, p, true);
    const [nx, nz] = positionAt(drill, o, Math.min(p + 0.05, Math.max(0, drill.frames.length - 1)), true);
    const moved = Math.hypot(nx - x, nz - z);
    group.current.position.set(x, 0, z);
    if (moved > 0.02) group.current.rotation.y = -Math.atan2(nz - z, nx - x);
    // Zancada proporcional al recorrido, no al reloj: en pausa no corre.
    if (legs.current) {
      const swing = moved > 0.02 ? Math.sin(p * 26) * 0.7 : 0;
      legs.current.children.forEach((leg, i) => leg.rotation.set(0, 0, i ? swing : -swing));
    }
  });

  return (
    <group ref={group} visible={!hidden} rotation={[0, o.team === 'b' ? Math.PI : 0, 0]}>
      <group ref={legs}>
        {[-0.14, 0.14].map((z) => (
          <group key={z} position={[0, 0.85, z]}>
            <mesh position={[0, -0.42, 0]} castShadow>
              <capsuleGeometry args={[0.09, 0.62, 4, 8]} />
              <meshStandardMaterial color={fieldColors.ink} />
            </mesh>
          </group>
        ))}
      </group>
      <mesh position={[0, 1.18, 0]} castShadow>
        <capsuleGeometry args={[0.25, 0.42, 6, 12]} />
        <meshStandardMaterial color={shirt} roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.72, 0]} castShadow>
        <sphereGeometry args={[0.16, 16, 12]} />
        <meshStandardMaterial color="#C99A73" />
      </mesh>
      <sprite position={[0, 2.75, 0]} scale={[labelScale, labelScale, 1]}>
        <spriteMaterial map={label} depthTest={false} />
      </sprite>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <ringGeometry args={[0.55, 0.72, 28]} />
        <meshBasicMaterial color={shirt} />
      </mesh>
    </group>
  );
}

function ballHeight(drill: Drill, o: BoardObject, p: number, shotAtEnd: boolean): number {
  const last = drill.frames.length - 1;
  if (last < 1) return 0.11;
  const i = Math.min(Math.floor(p), last - 1);
  const f = p - i;
  const [a, b] = [positionAt(drill, o, i, false), positionAt(drill, o, i + 1, false)];
  const distance = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (shotAtEnd && i === last - 1) return 0.11 + f * 1.3;
  return 0.11 + (distance > LOFTED_FROM_M ? Math.sin(Math.PI * f) * distance * 0.14 : 0);
}

function Ball({ o, drill, progressRef, shotAtEnd }: { o: BoardObject; drill: Drill; progressRef: Scene3DProps['progressRef']; shotAtEnd: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const trail = useMemo(() => {
    const last = drill.frames.length - 1;
    if (last < 1) return null;
    return Array.from({ length: last * 14 + 1 }, (_, k) => {
      const p = k / 14;
      const [x, z] = positionAt(drill, o, p, false);
      return [x, ballHeight(drill, o, Math.min(p, last - 1e-6), shotAtEnd), z] as [number, number, number];
    });
  }, [drill, o, shotAtEnd]);
  useFrame(() => {
    const p = progressRef.current;
    const [x, z] = positionAt(drill, o, p, false);
    ref.current?.position.set(x, ballHeight(drill, o, p, shotAtEnd) + 0.1, z);
  });
  return (
    <>
      <mesh ref={ref} castShadow>
        {/* Radio 0.28 (real: 0.11): a escala no se vería desde la cámara de TV. */}
        <sphereGeometry args={[0.28, 20, 16]} />
        <meshStandardMaterial color={colors.textPrimary} emissive={colors.textPrimary} emissiveIntensity={0.25} />
      </mesh>
      {trail && <Line points={trail} color={colors.orange} lineWidth={2} dashed dashSize={0.9} gapSize={0.6} transparent opacity={0.8} />}
    </>
  );
}

function Prop({ o }: { o: BoardObject }) {
  const [x, z] = [o.x / 10, o.y / 10];
  if (o.kind === 'cone')
    return (
      <mesh position={[x, 0.2, z]} castShadow>
        <coneGeometry args={[0.22, 0.4, 14]} />
        <meshStandardMaterial color={colors.orange} />
      </mesh>
    );
  if (o.kind === 'pole')
    return (
      <mesh position={[x, 0.85, z]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 1.7, 8]} />
        <meshStandardMaterial color={colors.orange} />
      </mesh>
    );
  if (o.kind === 'ring')
    return (
      <mesh position={[x, 0.05, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.35, 0.04, 8, 24]} />
        <meshStandardMaterial color={colors.orange} />
      </mesh>
    );
  return null;
}

/** Punto que miran las cámaras fijas: el balón o, si no hay, el centro del ejercicio. */
function useSubject(drill: Drill) {
  return useMemo(() => {
    const ball = drill.objects.find((o) => o.kind === 'ball');
    if (ball) return (p: number) => positionAt(drill, ball, p, false);
    const n = Math.max(1, drill.objects.length);
    const center: [number, number] = drill.objects.length
      ? [drill.objects.reduce((s, o) => s + o.x, 0) / n / 10, drill.objects.reduce((s, o) => s + o.y, 0) / n / 10]
      : [L / 2, W / 2];
    return () => center;
  }, [drill]);
}

function CameraRig({ drill, camera: preset, followId, progressRef }: Pick<Scene3DProps, 'drill' | 'camera' | 'followId' | 'progressRef'>) {
  const { camera, size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const controls = useRef<ElementRef<typeof OrbitControls>>(null);
  const subject = useSubject(drill);
  const look = useRef(new THREE.Vector3(L / 2, 0, W / 2));
  const snap = useRef(true);
  const followed = drill.objects.find((o) => o.id === followId);

  useEffect(() => {
    snap.current = true;
  }, [preset, followId, drill]);

  useFrame((_, delta) => {
    if (preset === 'free') {
      if (snap.current) {
        controls.current?.target.copy(look.current);
        controls.current?.update();
        snap.current = false;
      }
      return;
    }
    const [bx, bz] = subject(progressRef.current);
    const position = new THREE.Vector3();
    const target = new THREE.Vector3(bx, 0.5, bz);
    if (preset === 'broadcast') {
      position.set(THREE.MathUtils.clamp(bx, 22, L - 22), 24, W + 26);
      target.set(THREE.MathUtils.clamp(bx, 18, L - 18), 0, W / 2 + (bz - W / 2) * 0.4);
    } else if (preset === 'tactical') {
      // Altura para que quepa la cancha entera en cualquier proporción de pantalla.
      const visible = 2 * Math.tan(THREE.MathUtils.degToRad(42 / 2));
      position.set(L / 2, Math.max((W + 8) / visible, (L + 8) / (visible * aspect)), W / 2 + 0.1);
      target.set(L / 2, 0, W / 2);
    } else if (preset === 'goal') {
      position.set(L + 15, 9, W / 2);
      target.set(Math.min(bx, L - 4), 0, W / 2 + (bz - W / 2) * 0.5);
    } else if (followed) {
      const [px, pz] = positionAt(drill, followed, progressRef.current, true);
      const away = new THREE.Vector3(px - bx, 0, pz - bz);
      if (away.lengthSq() < 0.5) away.set(followed.team === 'b' ? 1 : -1, 0, 0);
      away.normalize();
      position.set(px + away.x * 0.4, 1.75, pz + away.z * 0.4);
      target.set(bx - away.x * 6, 0.9, bz - away.z * 6);
    }
    const k = snap.current ? 1 : 1 - Math.exp(-delta * 4);
    snap.current = false;
    camera.position.lerp(position, k);
    look.current.lerp(target, k);
    camera.lookAt(look.current);
  });

  return preset === 'free' ? (
    <OrbitControls ref={controls} enableDamping maxPolarAngle={Math.PI / 2 - 0.03} minDistance={4} maxDistance={140} />
  ) : null;
}

function Clock({ drill, progressRef, playing, speed, onProgress, onEnd }: Scene3DProps) {
  const lastSent = useRef(0);
  useFrame((_, delta) => {
    const last = drill.frames.length - 1;
    if (!playing || last < 1) return;
    // Tope de delta: al volver de otra pestaña no salta media jugada.
    progressRef.current = Math.min(last, progressRef.current + Math.min(delta, 0.1) * speed);
    if (Math.abs(progressRef.current - lastSent.current) > 0.04 || progressRef.current >= last) {
      lastSent.current = progressRef.current;
      onProgress(progressRef.current);
    }
    if (progressRef.current >= last) onEnd();
  });
  return null;
}

export default function Scene3D(props: Scene3DProps) {
  const { drill, progressRef, camera, followId, shotAtEnd } = props;
  // La luz apunta al centro de la cancha y no al origen (una esquina): si no,
  // la mitad derecha quedaba fuera de la cámara de sombras.
  const lightTarget = useMemo(() => {
    const target = new THREE.Object3D();
    target.position.set(L / 2, 0, W / 2);
    return target;
  }, []);
  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 42, position: [L / 2, 24, W + 26], near: 0.1, far: 400 }}>
      <color attach="background" args={[colors.bg]} />
      <hemisphereLight args={[colors.textPrimary, fieldColors.grassBottom, 1.1]} />
      <primitive object={lightTarget} />
      <directionalLight
        target={lightTarget}
        position={[L / 2 + 25, 60, 4]}
        intensity={1.8}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-75}
        shadow-camera-right={75}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-far={160}
      />
      <Ground />
      <PitchLines />
      <Goal side={0} />
      <Goal side={1} />
      {drill.objects.map((o) => {
        if (o.kind === 'player')
          return <PlayerFigure key={o.id} o={o} drill={drill} progressRef={progressRef} hidden={camera === 'player' && o.id === followId} labelScale={camera === 'tactical' ? 3.4 : 1.35} />;
        if (o.kind === 'ball') return <Ball key={o.id} o={o} drill={drill} progressRef={progressRef} shotAtEnd={shotAtEnd} />;
        return <Prop key={o.id} o={o} />;
      })}
      <CameraRig drill={drill} camera={camera} followId={followId} progressRef={progressRef} />
      <Clock {...props} />
    </Canvas>
  );
}
