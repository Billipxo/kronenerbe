import type { BuildingType, Cost } from './types';

export type Branch = 'economy' | 'building';

export type Effect =
  | { kind: 'prod'; types: BuildingType[]; pct: number }
  | { kind: 'gold'; pct: number }
  | { kind: 'storage'; pct: number }
  | { kind: 'cost'; target: 'house' | 'upgrade' | 'land'; pct: number }
  | { kind: 'settlers'; pct: number }
  | { kind: 'advisor'; id: 'builder' | 'scribe' };

export interface ResearchDef {
  id: string;
  branch: Branch;
  cost: Cost;
  /** Dauer in Sekunden. */
  time: number;
  requires?: string;
  effect: Effect;
}

const MIN = 60;

/** Forschungsbaum, Etappe 2: Zweige Wirtschaft und Bauwesen. */
export const RESEARCH: ResearchDef[] = [
  { id: 'axes', branch: 'economy', cost: { wood: 80, gold: 60 }, time: 3 * MIN, effect: { kind: 'prod', types: ['woodcutter'], pct: 15 } },
  { id: 'rotation', branch: 'economy', cost: { wheat: 150, gold: 120 }, time: 10 * MIN, requires: 'axes', effect: { kind: 'prod', types: ['farm'], pct: 15 } },
  { id: 'smokehouse', branch: 'economy', cost: { fish: 150, gold: 150 }, time: 10 * MIN, requires: 'axes', effect: { kind: 'prod', types: ['fisher'], pct: 15 } },
  { id: 'millstones', branch: 'economy', cost: { stone: 300, gold: 300 }, time: 30 * MIN, requires: 'rotation', effect: { kind: 'prod', types: ['mill', 'bakery'], pct: 20 } },
  { id: 'steward', branch: 'economy', cost: { gold: 500, bread: 100 }, time: 45 * MIN, requires: 'rotation', effect: { kind: 'advisor', id: 'builder' } },
  { id: 'granary', branch: 'economy', cost: { wood: 800, stone: 600, gold: 600 }, time: 90 * MIN, requires: 'millstones', effect: { kind: 'storage', pct: 25 } },
  { id: 'taxes', branch: 'economy', cost: { gold: 1200, bread: 300 }, time: 120 * MIN, requires: 'steward', effect: { kind: 'gold', pct: 20 } },

  { id: 'masonry', branch: 'building', cost: { stone: 60, gold: 60 }, time: 3 * MIN, effect: { kind: 'prod', types: ['quarry'], pct: 15 } },
  { id: 'timber', branch: 'building', cost: { wood: 200, gold: 150 }, time: 10 * MIN, requires: 'masonry', effect: { kind: 'cost', target: 'house', pct: 20 } },
  { id: 'wagons', branch: 'building', cost: { wood: 300, gold: 250 }, time: 20 * MIN, requires: 'masonry', effect: { kind: 'settlers', pct: 30 } },
  { id: 'mining', branch: 'building', cost: { stone: 500, gold: 500 }, time: 45 * MIN, requires: 'timber', effect: { kind: 'prod', types: ['mine', 'smelter'], pct: 20 } },
  { id: 'survey', branch: 'building', cost: { gold: 800, bread: 200 }, time: 60 * MIN, requires: 'wagons', effect: { kind: 'cost', target: 'land', pct: 20 } },
  { id: 'scribes', branch: 'building', cost: { gold: 600, wood: 400 }, time: 45 * MIN, requires: 'wagons', effect: { kind: 'advisor', id: 'scribe' } },
  { id: 'scaffold', branch: 'building', cost: { wood: 1500, stone: 1200, gold: 1000 }, time: 120 * MIN, requires: 'mining', effect: { kind: 'cost', target: 'upgrade', pct: 15 } },
];

export const researchById = (id: string) => RESEARCH.find((r) => r.id === id)!;

/** Forschung gibt es ab Burgstufe 2. */
export const RESEARCH_CASTLE_LEVEL = 2;
