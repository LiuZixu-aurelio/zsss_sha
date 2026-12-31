import { createInitialStands } from '@/data/airport';
import type { AircraftCategory, AppState, Stand, TerminalId } from '@/types';

export function createInitialState(): AppState {
  return {
    simTimeSec: 8 * 3600,
    speed: 1,
    autoMode: true,
    runwayDir: 'SOUTH',
    eatEnabled: true,
    weather: 'CAVOK',
    flowLevel: 2,
    theme: 'dark',
    layers: {
      taxiNames: true,
      eatHighlight: true,
      rwsl: true,
      labels: true,
      routes: true,
      stands: true,
    },
    flights: [],
    queues: { arr: [], dep: [], cross: [] },
    nextFlightId: 1,
    selectedFlightId: null,
    selectedStandId: null,
    followSelected: false,
    activeTab: 'strips',
    stripFilter: 'ALL',
    standFilter: 'ALL',
    logs: [],
    auditResults: [],
    stats: {
      completedMovements: 0,
      eatUsedCount: 5,
      crossUsedCount: 2,
      spawnCooldown: 12,
    },
    rwsl: {
      eastActive: false,
      westActive: false,
    },
    fodPatrol: {
      active: false,
      y: 160,
      timer: 0,
    },
    pekFlowControl: false,
    cam: { x: 0, y: 0, scale: 1, initialized: false },
  };
}

export const STANDS: Stand[] = createInitialStands();
export const state: AppState = createInitialState();

/**
 * Reset stands and application state in place (useful for tests or restarts).
 */
export function resetAppState(): void {
  const freshStands = createInitialStands();
  STANDS.splice(0, STANDS.length, ...freshStands);

  const fresh = createInitialState();
  Object.assign(state, fresh);
}

export function getStand(id: string | null | undefined): Stand | null {
  if (!id) return null;
  return STANDS.find((s) => s.id === id) || null;
}

export function findAvailableStand(terminal: TerminalId, cat: AircraftCategory): Stand | null {
  let candidates = STANDS.filter(
    (s) =>
      s.terminal === terminal &&
      !s.maintenance &&
      !s.occupiedBy &&
      !s.reservedBy &&
      (cat === 'C' || s.maxCat === 'E'),
  );
  if (cat === 'C') {
    const cOnly = candidates.filter((s) => s.maxCat === 'C');
    if (cOnly.length) candidates = cOnly;
  }
  if (!candidates.length) {
    candidates = STANDS.filter(
      (s) => !s.maintenance && !s.occupiedBy && !s.reservedBy && (cat === 'C' || s.maxCat === 'E'),
    );
  }
  if (!candidates.length) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}
