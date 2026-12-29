import { newSession, type Drill } from '@/features/tacticalBoard/engine';
import { deviceStore, saveCloudSession } from '@/features/tacticalBoard/storage';

/**
 * Guarda ejercicios como sesión de la pizarra y la deja como "última abierta".
 * Primero en el dispositivo y luego en la nube, como hace la propia pizarra: si
 * la red falla, la pizarra la sube sola la próxima vez que se abra.
 */
export async function saveToBoard(params: {
  userId: string;
  orgId: string;
  title: string;
  date?: string;
  team?: string;
  rosterTeamId?: string;
  drills: Drill[];
}): Promise<void> {
  const session = newSession(params.title, '');
  session.drills = params.drills;
  if (params.date) session.date = params.date;
  if (params.team) session.team = params.team;
  if (params.rosterTeamId) session.rosterTeamId = params.rosterTeamId;
  const stored = deviceStore(params.userId, params.orgId).put(session);
  try {
    await saveCloudSession(params.orgId, session);
  } catch (error) {
    if (!stored) throw error;
  }
}
