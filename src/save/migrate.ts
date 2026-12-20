import { generateWorld, START_OFFSET, startBlocks, WORLD_SIZE } from '../game/land';
import { initialQuests } from '../game/quests';
import { newGame, SAVE_VERSION } from '../game/sim';
import { emptyResources, NEEDS, RESOURCES } from '../game/types';
import type { GameState } from '../game/types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Migration = (old: any) => any;

/**
 * Migrationen: MIGRATIONS[n] hebt einen Stand von Version n auf n+1.
 * Regel: Nie Felder löschen, die ein Spieler nicht zurückbekommt. Neue Felder bekommen sinnvolle Startwerte.
 */
export const MIGRATIONS: Record<number, Migration> = {
  /** Etappe 2: Die 8 × 8-Insel wird Mitte einer 32 × 32-Welt. Alles rückt um START_OFFSET. */
  1: (s) => {
    const o = START_OFFSET;
    const world = generateWorld(s.seed >>> 0);
    const old: any[] = Array.isArray(s.tiles) ? s.tiles : [];
    const n = s.size ?? 8;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (old[y * n + x]) world[(y + o) * WORLD_SIZE + x + o] = old[y * n + x];
    return {
      ...s,
      size: WORLD_SIZE,
      tiles: world,
      owned: startBlocks(),
      buildings: (s.buildings ?? []).map((b: any) => ({ ...b, x: b.x + o, y: b.y + o })),
    };
  },
};

export class SaveError extends Error {}

export function migrate(raw: unknown, migrations = MIGRATIONS, current = SAVE_VERSION): GameState {
  if (!raw || typeof raw !== 'object') throw new SaveError('kein Spielstand');
  let s: any = structuredClone(raw);
  let v = typeof s.version === 'number' ? s.version : 1;
  if (v > current) throw new SaveError('Spielstand ist neuer als das Spiel');
  if (!Array.isArray(s.tiles) || !Array.isArray(s.buildings) || typeof s.size !== 'number')
    throw new SaveError('Spielstand unvollständig');
  while (v < current) {
    const m = migrations[v];
    if (!m) throw new SaveError(`keine Migration von Version ${v}`);
    s = m(s);
    v++;
    s.version = v;
  }
  return repair(s, current);
}

const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Füllt fehlende Felder auf, damit auch leicht beschädigte oder alte Stände laden. */
function repair(s: any, version: number): GameState {
  if (!Array.isArray(s.tiles) || !Array.isArray(s.buildings) || typeof s.size !== 'number')
    throw new SaveError('Spielstand unvollständig');
  const fresh = newGame(s.seed >>> 0, 0);
  const res = emptyResources();
  for (const k of RESOURCES) {
    const n = Number(s.resources?.[k]);
    res[k] = Number.isFinite(n) && n >= 0 ? n : 0;
  }
  const produced = emptyResources();
  for (const k of RESOURCES) produced[k] = num(s.stats?.produced?.[k]);
  const happy = { ...fresh.happy };
  for (const n of NEEDS) happy[n] = Math.max(0, Math.min(1, num(s.happy?.[n], 1)));
  const q = s.quests && Array.isArray(s.quests.slots) ? s.quests : initialQuests();
  return {
    version,
    seed: s.seed >>> 0,
    size: s.size,
    tiles: s.tiles,
    owned: Array.isArray(s.owned) && s.owned.length ? s.owned : startBlocks(),
    buildings: s.buildings,
    nextId: num(s.nextId) || Math.max(0, ...s.buildings.map((b: any) => b.id)) + 1,
    resources: res,
    simTime: num(s.simTime),
    lastSeen: num(s.lastSeen) || Date.now(),
    createdAt: num(s.createdAt) || Date.now(),
    seenHints: Array.isArray(s.seenHints) ? s.seenHints : [],
    settings: { sound: s.settings?.sound ?? true, music: s.settings?.music ?? true },
    stats: {
      built: num(s.stats?.built), upgrades: num(s.stats?.upgrades), produced,
      landBought: num(s.stats?.landBought), questsDone: num(s.stats?.questsDone),
    },
    settlement: Math.max(1, Math.min(3, num(s.settlement, 1))),
    happy,
    research: {
      done: Array.isArray(s.research?.done) ? s.research.done : [],
      current: s.research?.current && typeof s.research.current.id === 'string' ? s.research.current : null,
    },
    expedition: s.expedition && Number.isFinite(s.expedition.block) ? s.expedition : null,
    quests: { slots: q.slots, counter: num(q.counter), empire: num(q.empire) },
    advisors: {
      builder: {
        on: !!s.advisors?.builder?.on,
        priority: Array.isArray(s.advisors?.builder?.priority) ? s.advisors.builder.priority : fresh.advisors.builder.priority,
      },
      scribe: { on: !!s.advisors?.scribe?.on },
      timer: num(s.advisors?.timer),
    },
  };
}
