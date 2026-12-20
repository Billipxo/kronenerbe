import { cap, step } from './sim';
import { RESOURCES, emptyResources } from './types';
import type { GameState, ResourceMap } from './types';

export const MAX_OFFLINE_SECONDS = 24 * 3600;
/** Schrittweite der Nachrechnung: große Schritte statt Sekunde für Sekunde. */
export const OFFLINE_STEP = 60;

export interface OfflineReport {
  /** Abwesenheit in Sekunden (echt). */
  awaySeconds: number;
  /** Davon nachgerechnet (höchstens MAX_OFFLINE_SECONDS). */
  simulatedSeconds: number;
  gained: ResourceMap;
  /** Mindestens ein Lager wurde voll. */
  hitCap: boolean;
}

/**
 * Rechnet die Zeit seit dem letzten Besuch nach. Offline passiert nur Gutes:
 * Es wird nur produziert, nie etwas abgezogen. Eine zurückgestellte Uhr ergibt einfach 0.
 */
export function catchUp(s: GameState, now: number, maxSeconds = MAX_OFFLINE_SECONDS): OfflineReport {
  const raw = (now - s.lastSeen) / 1000;
  const away = Number.isFinite(raw) && raw > 0 ? raw : 0;
  const total = Math.min(away, maxSeconds);
  const gained = emptyResources();
  let left = total;
  while (left > 1e-6) {
    const dt = Math.min(OFFLINE_STEP, left);
    const g = step(s, dt);
    for (const k of RESOURCES) gained[k] += g[k];
    left -= dt;
  }
  s.lastSeen = now;
  const capReached = RESOURCES.some((k) => gained[k] > 0 && s.resources[k] >= cap(s) - 1e-6);
  return { awaySeconds: away, simulatedSeconds: total, gained, hitCap: capReached };
}

