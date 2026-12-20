import { SAVE_VERSION } from '../game/sim';
import { emptyResources, RESOURCES } from '../game/types';
import type { GameState } from '../game/types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Migration = (old: any) => any;

/**
 * Migrationen: MIGRATIONS[n] hebt einen Stand von Version n auf n+1.
 * Regel: Nie Felder löschen, die ein Spieler nicht zurückbekommt. Neue Felder bekommen sinnvolle Startwerte.
 */
export const MIGRATIONS: Record<number, Migration> = {
  // Beispiel für später: 1: (s) => ({ ...s, version: 2, neuesFeld: 0 }),
};

export class SaveError extends Error {}

export function migrate(raw: unknown, migrations = MIGRATIONS, current = SAVE_VERSION): GameState {
  if (!raw || typeof raw !== 'object') throw new SaveError('kein Spielstand');
  let s: any = structuredClone(raw);
  let v = typeof s.version === 'number' ? s.version : 1;
  if (v > current) throw new SaveError('Spielstand ist neuer als das Spiel');
  while (v < current) {
    const m = migrations[v];
    if (!m) throw new SaveError(`keine Migration von Version ${v}`);
    s = m(s);
    v++;
    s.version = v;
  }
  return repair(s, current);
}

/** Füllt fehlende Felder auf, damit auch leicht beschädigte Stände laden. */
function repair(s: any, version: number): GameState {
  if (!Array.isArray(s.tiles) || !Array.isArray(s.buildings) || typeof s.size !== 'number')
    throw new SaveError('Spielstand unvollständig');
  const res = emptyResources();
  for (const k of RESOURCES) {
    const n = Number(s.resources?.[k]);
    res[k] = Number.isFinite(n) && n >= 0 ? n : 0;
  }
  const produced = emptyResources();
  for (const k of RESOURCES) produced[k] = Number(s.stats?.produced?.[k]) || 0;
  return {
    version,
    seed: s.seed >>> 0,
    size: s.size,
    tiles: s.tiles,
    buildings: s.buildings,
    nextId: Number(s.nextId) || Math.max(0, ...s.buildings.map((b: any) => b.id)) + 1,
    resources: res,
    simTime: Number(s.simTime) || 0,
    lastSeen: Number(s.lastSeen) || Date.now(),
    createdAt: Number(s.createdAt) || Date.now(),
    seenHints: Array.isArray(s.seenHints) ? s.seenHints : [],
    settings: { sound: s.settings?.sound ?? true, music: s.settings?.music ?? true },
    stats: { built: Number(s.stats?.built) || 0, upgrades: Number(s.stats?.upgrades) || 0, produced },
  };
}
