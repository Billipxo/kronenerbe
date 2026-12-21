import type { BuildingType, Cost, Path, UnitType } from './types';

export type Branch = 'economy' | 'building' | 'military' | 'trade' | 'magic';

export type Effect =
  | { kind: 'prod'; types: BuildingType[]; pct: number }
  | { kind: 'gold'; pct: number }
  | { kind: 'storage'; pct: number }
  | { kind: 'cost'; target: 'house' | 'upgrade' | 'land'; pct: number }
  | { kind: 'settlers'; pct: number }
  | { kind: 'advisor'; id: 'builder' | 'scribe' }
  | { kind: 'army'; stat: 'atk' | 'hp' | 'train' | 'capacity' | 'cooldown' | 'xp'; pct: number }
  /* Etappe 4: Eigenschaften, Segen, Vermächtnis und Ereignisse */
  | { kind: 'prodAll'; pct: number }
  /** Zufriedenheit in Prozentpunkten (wirkt auf Produktion und Steuern). */
  | { kind: 'happy'; pct: number }
  | { kind: 'research'; pct: number }
  | { kind: 'loot'; pct: number }
  /** Stärke neuer Gegnerlager (positiv = stärker). */
  | { kind: 'enemy'; pct: number }
  | { kind: 'quest'; pct: number }
  /** Baukosten aller Gebäude (positiv = billiger). */
  | { kind: 'build'; pct: number }
  | { kind: 'heroXp'; pct: number }
  | { kind: 'offline'; hours: number }
  | { kind: 'lives'; n: number }
  /** Glück bei Segen: seltene und legendäre kommen öfter. */
  | { kind: 'bless'; pct: number }
  | { kind: 'unlock'; unit: UnitType }
  /* Etappe 5: Spielwege */
  /** Bessere Preise am Markt und mehr Erlös für Karawanen. */
  | { kind: 'trade'; pct: number }
  /** Zauber kosten weniger Mana. */
  | { kind: 'spell'; pct: number }
  /** Meisterschaft eines Wegs wächst schneller. */
  | { kind: 'mastery'; path: Path; pct: number };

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

  { id: 'drill', branch: 'military', cost: { wood: 100, gold: 100 }, time: 5 * MIN, effect: { kind: 'army', stat: 'train', pct: 25 } },
  { id: 'spears', branch: 'military', cost: { wood: 250, stone: 100, gold: 200 }, time: 15 * MIN, requires: 'drill', effect: { kind: 'army', stat: 'atk', pct: 10 } },
  { id: 'shields', branch: 'military', cost: { wood: 300, stone: 200, gold: 250 }, time: 20 * MIN, requires: 'drill', effect: { kind: 'army', stat: 'hp', pct: 10 } },
  { id: 'camp', branch: 'military', cost: { wood: 600, stone: 400, gold: 400 }, time: 40 * MIN, requires: 'spears', effect: { kind: 'army', stat: 'capacity', pct: 25 } },
  { id: 'tactics', branch: 'military', cost: { gold: 800, bread: 200 }, time: 60 * MIN, requires: 'shields', effect: { kind: 'army', stat: 'cooldown', pct: 20 } },
  { id: 'veterans', branch: 'military', cost: { gold: 1200, bread: 300 }, time: 90 * MIN, requires: 'camp', effect: { kind: 'army', stat: 'xp', pct: 50 } },
  { id: 'steel', branch: 'military', cost: { iron: 200, gold: 1500 }, time: 120 * MIN, requires: 'tactics', effect: { kind: 'army', stat: 'atk', pct: 15 } },

  { id: 'coinage', branch: 'trade', cost: { gold: 300, stone: 150 }, time: 15 * MIN, effect: { kind: 'gold', pct: 10 } },
  { id: 'scales', branch: 'trade', cost: { gold: 600, wood: 300 }, time: 30 * MIN, requires: 'coinage', effect: { kind: 'trade', pct: 10 } },
  { id: 'ledger', branch: 'trade', cost: { gold: 900, bread: 200 }, time: 60 * MIN, requires: 'scales', effect: { kind: 'storage', pct: 15 } },
  { id: 'charter', branch: 'trade', cost: { gold: 1800, iron: 100 }, time: 120 * MIN, requires: 'ledger', effect: { kind: 'trade', pct: 15 } },

  { id: 'runes', branch: 'magic', cost: { mana: 60, gold: 300 }, time: 15 * MIN, effect: { kind: 'prod', types: ['magetower'], pct: 20 } },
  { id: 'focus', branch: 'magic', cost: { mana: 120, gold: 500 }, time: 30 * MIN, requires: 'runes', effect: { kind: 'spell', pct: 20 } },
  { id: 'wards', branch: 'magic', cost: { mana: 200, stone: 600, gold: 700 }, time: 60 * MIN, requires: 'focus', effect: { kind: 'army', stat: 'hp', pct: 10 } },
  { id: 'arcana', branch: 'magic', cost: { mana: 400, gold: 1500 }, time: 120 * MIN, requires: 'wards', effect: { kind: 'prod', types: ['magetower'], pct: 30 } },
];

/** Welcher Weg durch Forschung eines Zweigs Meisterschaft gewinnt. */
export const BRANCH_PATH: Record<Branch, Path> = { economy: 'builder', building: 'builder', military: 'general', trade: 'merchant', magic: 'mage' };

export const researchById = (id: string) => RESEARCH.find((r) => r.id === id)!;

/** Forschung gibt es ab Burgstufe 2. */
export const RESEARCH_CASTLE_LEVEL = 2;
