import { cap, step } from './sim';
import type { StepEvents } from './sim';
import { RESOURCES, emptyResources } from './types';
import { CAMP_INTERVAL } from './military';
import { allEffects } from './effects';
import type { GameState, ResourceMap } from './types';

export const MAX_OFFLINE_SECONDS = 24 * 3600;

/** Höchstens 24 Stunden, mit Vermächtnis mehr. */
export function maxOffline(s: GameState): number {
  return MAX_OFFLINE_SECONDS + allEffects(s).reduce((a, e) => a + (e.kind === 'offline' ? e.hours * 3600 : 0), 0);
}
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
  /** Was in der Zeit fertig wurde. */
  research: string[];
  land: number;
  settlement?: number;
  autoUpgrades: number;
  autoClaims: number;
  questsReady: boolean;
  /** Neues Gegnerlager während der Abwesenheit. */
  camp: boolean;
  trained: number;
  hero?: string;
  /** Heimgekehrte Expeditionen. */
  journeys: number;
}

/**
 * Rechnet die Zeit seit dem letzten Besuch nach. Offline passiert nur Gutes:
 * Es wird nur produziert, die Zufriedenheit sinkt nie. Eine zurückgestellte Uhr ergibt einfach 0.
 */
export function catchUp(s: GameState, now: number, maxSeconds = maxOffline(s)): OfflineReport {
  const raw = (now - s.lastSeen) / 1000;
  const away = Number.isFinite(raw) && raw > 0 ? raw : 0;
  // Nach dem Ende einer Dynastie läuft nichts weiter (die Erbenwahl hält das Spiel in main.ts an).
  const total = s.ended ? 0 : Math.min(away, maxSeconds);
  const start = { ...s.resources };
  const trained = s.stats.trained;
  const rep: OfflineReport = {
    awaySeconds: away, simulatedSeconds: total, gained: emptyResources(), hitCap: false,
    research: [], land: 0, autoUpgrades: 0, autoClaims: 0, questsReady: false, camp: false, trained: 0, journeys: 0,
  };
  // Während einer Abwesenheit kommt höchstens ein neues Gegnerlager.
  s.threat.offlineSpawned = false;
  let left = total;
  while (left > 1e-6) {
    const dt = Math.min(OFFLINE_STEP, left);
    const ev: StepEvents = {};
    step(s, dt, true, ev);
    if (ev.research) rep.research.push(ev.research);
    if (ev.land !== undefined) rep.land++;
    if (ev.settlement) rep.settlement = ev.settlement;
    rep.autoUpgrades += ev.autoUpgrades ?? 0;
    rep.autoClaims += ev.autoClaims ?? 0;
    if (ev.questsReady) rep.questsReady = true;
    if (ev.camp) rep.camp = true;
    if (ev.hero) rep.hero = ev.hero;
    rep.journeys += ev.journeys ?? 0;
    left -= dt;
  }
  // Kam unterwegs ein Lager, folgt das nächste frühestens eine Stunde nach der Rückkehr.
  if (rep.camp) s.threat.nextAt = Math.max(s.threat.nextAt, s.simTime + CAMP_INTERVAL[0]);
  if (Number.isFinite(now)) s.lastSeen = now;
  for (const k of RESOURCES) rep.gained[k] = s.resources[k] - start[k];
  rep.trained = s.stats.trained - trained;
  rep.hitCap = RESOURCES.some((k) => rep.gained[k] > 0 && s.resources[k] >= cap(s) - 1e-6);
  return rep;
}
