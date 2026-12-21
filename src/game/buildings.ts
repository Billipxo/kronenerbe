import type { Effect } from './research';
import type { BuildingType, CitizenClass, Cost, Need, Path, Resource, Terrain, UnitType } from './types';

export interface NeighborBonus {
  /** Bonus für jedes passende Nachbargebäude … */
  type?: BuildingType;
  /** … oder für jedes passende Nachbarfeld. */
  terrain?: Terrain;
  /** Bonus in Prozent je Nachbar. */
  pct: number;
  /** Höchstens so viel Prozent insgesamt aus dieser Regel. */
  max: number;
}

export type Category = 'home' | 'raw' | 'craft' | 'service' | 'military' | 'path';

export interface BuildingDef {
  type: BuildingType;
  category: Category;
  /** Kann der Spieler es selbst bauen? */
  buildable: boolean;
  maxLevel: number;
  /** Kosten für das erste Gebäude dieser Art. Jedes weitere kostet ×COPY_GROWTH. */
  cost: Cost;
  /** Eigener Kostenanstieg je weiterem Gebäude (sonst COPY_GROWTH). */
  copyGrowth?: number;
  /** Kosten für den Ausbau von Stufe 1 auf 2. Jede weitere Stufe ×1,15. */
  upgradeCost: Cost;
  /** Feste Ausbaukosten je Stufe (Burg). levelCosts[0] = Ausbau auf Stufe 2. */
  levelCosts?: Cost[];
  /** Produktion pro Sekunde auf Stufe 1. Jede Stufe ×1,10. */
  produces?: { res: Resource; perSec: number }[];
  /** Verbrauch pro Sekunde auf Stufe 1 (wächst mit der Stufe wie die Produktion, aber ohne Boni). */
  consumes?: { res: Resource; perSec: number }[];
  /** Benötigte Arbeiter (Bürger). */
  workers: number;
  /** Wohnplätze auf Stufe 1, +housingPerLevel je weiterer Stufe. */
  housing?: number;
  housingPerLevel?: number;
  /** Auf welchem Gelände darf es stehen? */
  terrain: Terrain[];
  /** Muss neben einem dieser Gelände liegen. */
  needsNeighbor?: Terrain;
  /** Bonus, wenn es auf diesem Gelände steht. */
  terrainBonus?: { terrain: Terrain; factor: number };
  neighborBonus?: NeighborBonus[];
  /** Laut: Häuser direkt daneben zahlen weniger Steuern. */
  noisy?: boolean;
  /** Versorgt Häuser im Umkreis (Felder, Abstand in beide Richtungen). */
  serves?: { need: Need; radius: number };
  /** Vergrößert das Lager um diesen Anteil je Stufe. */
  storage?: number;
  /** Bildet diese Truppen aus; Platz für so viele Soldaten (Stufe 1, +perLevel je Stufe). */
  trains?: UnitType[];
  capacity?: { base: number; perLevel: number };
  /** Freischaltung. */
  unlock?: { craftsmen?: number; settlement?: number; castle?: number; path?: Path; level?: number };
  /** Nur einmal je Dynastie (Wunderbauten). */
  unique?: boolean;
  /** Dauerhafte Wirkung je nach Stufe (Wunderbauten). */
  wonder?: (level: number) => Effect[];
  /** Schießt im Kampf mit (Wachturm): Schützen je Stufe. */
  guards?: number;
}

export const COST_GROWTH = 1.15;
export const PROD_GROWTH = 1.1;
/** Jedes weitere Gebäude derselben Art kostet so viel mehr. */
export const COPY_GROWTH = 1.45;
/** Steuern pro Bürger und Sekunde, je nach Schicht. */
export const GOLD_PER_CITIZEN: Record<CitizenClass, number> = { peasant: 0.012, craftsman: 0.022, noble: 0.04 };
/** Nahrung pro Bürger und Sekunde. */
export const FOOD_PER_CITIZEN = 0.004;
/** Lärm: Häuser neben lauten Betrieben zahlen so viel weniger Steuern. */
export const NOISE_PENALTY = 0.2;

const land: Terrain[] = ['meadow', 'fertile'];

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  castle: {
    type: 'castle', category: 'home', buildable: false, maxLevel: 5, cost: {},
    upgradeCost: {},
    levelCosts: [
      { wood: 300, stone: 180, wheat: 150, gold: 200 },
      { wood: 600, stone: 400, bread: 100, gold: 400 },
      { wood: 1200, stone: 900, bread: 300, iron: 150, gold: 900 },
      { wood: 2400, stone: 1800, bread: 600, iron: 400, weapons: 80, armor: 80, gold: 2000 },
    ],
    produces: [{ res: 'gold', perSec: 0.05 }, { res: 'wood', perSec: 0.04 }],
    workers: 0, housing: 3, housingPerLevel: 2, terrain: land,
    serves: { need: 'safety', radius: 3 },
  },
  house: {
    type: 'house', copyGrowth: 1.2, category: 'home', buildable: true, maxLevel: 5,
    cost: { wood: 15 }, upgradeCost: { wood: 80, stone: 40, fish: 50 },
    workers: 0, housing: 5, housingPerLevel: 2, terrain: land,
  },
  woodcutter: {
    type: 'woodcutter', category: 'raw', buildable: true, maxLevel: 5,
    cost: { wood: 12 }, upgradeCost: { wood: 80, stone: 50, gold: 50 },
    produces: [{ res: 'wood', perSec: 0.2 }], workers: 2, terrain: land, needsNeighbor: 'forest',
    neighborBonus: [{ terrain: 'forest', pct: 5, max: 20 }],
  },
  quarry: {
    type: 'quarry', category: 'raw', buildable: true, maxLevel: 5,
    cost: { wood: 25, gold: 10 }, upgradeCost: { wood: 100, stone: 40, gold: 60 },
    produces: [{ res: 'stone', perSec: 0.12 }], workers: 2, terrain: land, needsNeighbor: 'mountain',
    neighborBonus: [{ terrain: 'mountain', pct: 5, max: 15 }], noisy: true,
  },
  farm: {
    type: 'farm', category: 'raw', buildable: true, maxLevel: 5,
    cost: { wood: 18, gold: 5 }, upgradeCost: { wood: 80, stone: 40, gold: 50 },
    produces: [{ res: 'wheat', perSec: 0.2 }], workers: 2, terrain: land,
    terrainBonus: { terrain: 'fertile', factor: 1.5 },
    neighborBonus: [{ terrain: 'water', pct: 10, max: 10 }],
  },
  fisher: {
    type: 'fisher', category: 'raw', buildable: true, maxLevel: 5,
    cost: { wood: 22, stone: 5 }, upgradeCost: { wood: 90, stone: 50, gold: 50 },
    produces: [{ res: 'fish', perSec: 0.15 }], workers: 2, terrain: land, needsNeighbor: 'water',
    neighborBonus: [{ terrain: 'water', pct: 5, max: 15 }],
  },
  well: {
    type: 'well', copyGrowth: 1.3, category: 'service', buildable: true, maxLevel: 1,
    cost: { stone: 20, wood: 10 }, upgradeCost: {}, workers: 0, terrain: land,
    serves: { need: 'water', radius: 3 },
  },
  mill: {
    type: 'mill', category: 'craft', buildable: true, maxLevel: 5,
    cost: { wood: 60, stone: 30 }, upgradeCost: { wood: 120, stone: 60, gold: 60 },
    consumes: [{ res: 'wheat', perSec: 0.2 }], produces: [{ res: 'flour', perSec: 0.1 }],
    workers: 2, terrain: land, neighborBonus: [{ type: 'farm', pct: 10, max: 30 }],
  },
  bakery: {
    type: 'bakery', category: 'craft', buildable: true, maxLevel: 5,
    cost: { wood: 80, stone: 50, gold: 30 }, upgradeCost: { wood: 140, stone: 80, gold: 80 },
    consumes: [{ res: 'flour', perSec: 0.1 }, { res: 'wood', perSec: 0.02 }], produces: [{ res: 'bread', perSec: 0.1 }],
    workers: 2, terrain: land, neighborBonus: [{ type: 'mill', pct: 20, max: 20 }],
  },
  storehouse: {
    type: 'storehouse', category: 'service', buildable: true, maxLevel: 5,
    cost: { wood: 120, stone: 60 }, upgradeCost: { wood: 200, stone: 150, gold: 80 },
    workers: 1, terrain: land, storage: 0.25,
  },
  guardhouse: {
    type: 'guardhouse', copyGrowth: 1.3, category: 'service', buildable: true, maxLevel: 1,
    cost: { wood: 80, stone: 120, gold: 60 }, upgradeCost: {}, workers: 2, terrain: land,
    serves: { need: 'safety', radius: 4 },
  },
  tavern: {
    type: 'tavern', copyGrowth: 1.3, category: 'service', buildable: true, maxLevel: 1,
    cost: { wood: 200, stone: 100, bread: 50, gold: 150 }, upgradeCost: {}, workers: 2, terrain: land,
    serves: { need: 'fun', radius: 4 }, unlock: { craftsmen: 1 },
  },
  mine: {
    type: 'mine', category: 'raw', buildable: true, maxLevel: 5,
    cost: { wood: 150, stone: 80, gold: 80 }, upgradeCost: { wood: 200, stone: 120, gold: 120 },
    produces: [{ res: 'ore', perSec: 0.1 }], workers: 3, terrain: land, needsNeighbor: 'mountain',
    neighborBonus: [{ terrain: 'mountain', pct: 5, max: 15 }], noisy: true, unlock: { craftsmen: 1 },
  },
  smelter: {
    type: 'smelter', category: 'craft', buildable: true, maxLevel: 5,
    cost: { wood: 300, stone: 250, gold: 200 }, upgradeCost: { wood: 300, stone: 250, gold: 200 },
    consumes: [{ res: 'ore', perSec: 0.1 }, { res: 'wood', perSec: 0.05 }], produces: [{ res: 'iron', perSec: 0.05 }],
    workers: 3, terrain: land, neighborBonus: [{ type: 'mine', pct: 20, max: 20 }], noisy: true, unlock: { settlement: 2 },
  },
  smithy: {
    type: 'smithy', category: 'craft', buildable: true, maxLevel: 5,
    cost: { wood: 300, stone: 300, iron: 40, gold: 250 }, upgradeCost: { wood: 300, stone: 300, iron: 40, gold: 250 },
    consumes: [{ res: 'iron', perSec: 0.05 }],
    produces: [{ res: 'weapons', perSec: 0.0125 }, { res: 'armor', perSec: 0.0125 }],
    workers: 3, terrain: land, neighborBonus: [{ type: 'smelter', pct: 20, max: 20 }], noisy: true, unlock: { settlement: 2 },
  },
  barracks: {
    type: 'barracks', category: 'military', buildable: true, maxLevel: 5,
    cost: { wood: 30, stone: 10 }, upgradeCost: { wood: 100, stone: 80, gold: 60 },
    workers: 2, terrain: land, noisy: true, trains: ['spear', 'sword'], capacity: { base: 12, perLevel: 6 },
  },
  range: {
    type: 'range', category: 'military', buildable: true, maxLevel: 5,
    cost: { wood: 40, stone: 10 }, upgradeCost: { wood: 120, stone: 60, gold: 60 },
    workers: 2, terrain: land, trains: ['archer'], capacity: { base: 10, perLevel: 5 },
  },
  scout: {
    type: 'scout', category: 'military', buildable: true, maxLevel: 2,
    cost: { wood: 40, stone: 20 }, upgradeCost: { wood: 300, stone: 200, gold: 300 },
    workers: 1, terrain: land,
  },
  stable: {
    type: 'stable', category: 'military', buildable: true, maxLevel: 5,
    cost: { wood: 250, stone: 150, gold: 150 }, upgradeCost: { wood: 250, stone: 150, gold: 150 },
    workers: 2, terrain: land, trains: ['rider'], capacity: { base: 6, perLevel: 3 }, unlock: { settlement: 2 },
  },
  workshop: {
    type: 'workshop', category: 'military', buildable: true, maxLevel: 5,
    cost: { wood: 350, stone: 250, iron: 30, gold: 200 }, upgradeCost: { wood: 300, stone: 250, iron: 20, gold: 200 },
    workers: 3, terrain: land, noisy: true, trains: ['catapult'], capacity: { base: 2, perLevel: 1 }, unlock: { settlement: 2 },
  },
  /* ---------- Etappe 5: Spielwege ---------- */
  market: {
    type: 'market', category: 'path', buildable: true, maxLevel: 5,
    cost: { wood: 200, stone: 120, gold: 150 }, upgradeCost: { wood: 200, stone: 150, gold: 200 }, copyGrowth: 2,
    workers: 2, terrain: land, unlock: { castle: 2 },
  },
  magetower: {
    type: 'magetower', category: 'path', buildable: true, maxLevel: 5,
    cost: { wood: 120, stone: 200, gold: 150 }, upgradeCost: { wood: 150, stone: 250, gold: 200 },
    produces: [{ res: 'mana', perSec: 0.04 }], workers: 2, terrain: land, unlock: { castle: 2 },
    trains: ['golem'], capacity: { base: 3, perLevel: 1 },
    neighborBonus: [{ terrain: 'water', pct: 10, max: 20 }],
  },
  tower: {
    type: 'tower', category: 'path', buildable: true, maxLevel: 5, copyGrowth: 1.3,
    cost: { wood: 80, stone: 160, gold: 60 }, upgradeCost: { wood: 100, stone: 200, gold: 100 },
    workers: 1, terrain: land, serves: { need: 'safety', radius: 3 }, guards: 4,
    trains: ['ballista'], capacity: { base: 2, perLevel: 1 }, unlock: { path: 'builder', level: 2 },
  },
  herohall: {
    type: 'herohall', category: 'path', buildable: true, maxLevel: 5, unique: true,
    cost: { wood: 400, stone: 400, gold: 500 }, upgradeCost: { wood: 300, stone: 300, gold: 400 },
    workers: 2, terrain: land, unlock: { path: 'general', level: 2 },
  },
  warschool: {
    type: 'warschool', category: 'path', buildable: true, maxLevel: 5,
    cost: { wood: 500, stone: 400, iron: 40, gold: 500 }, upgradeCost: { wood: 300, stone: 300, iron: 30, gold: 300 },
    workers: 3, terrain: land, noisy: true, trains: ['knight'], capacity: { base: 4, perLevel: 2 }, unlock: { path: 'general', level: 3 },
  },
  mercs: {
    type: 'mercs', category: 'path', buildable: true, maxLevel: 5,
    cost: { wood: 300, stone: 200, gold: 600 }, upgradeCost: { wood: 200, stone: 150, gold: 500 },
    workers: 1, terrain: land, noisy: true, trains: ['merc'], capacity: { base: 10, perLevel: 5 }, unlock: { path: 'merchant', level: 4, castle: 2 },
  },
  garden: {
    type: 'garden', category: 'path', buildable: true, maxLevel: 3, unique: true,
    cost: { wood: 1200, stone: 800, fish: 600, gold: 800 }, upgradeCost: {},
    levelCosts: [{ wood: 2400, stone: 1600, bread: 600, gold: 1600 }, { wood: 4000, stone: 3000, bread: 1200, gold: 3000 }],
    workers: 4, terrain: land, unlock: { path: 'builder', level: 3, castle: 3 },
    wonder: (l) => [{ kind: 'happy', pct: 6 * l }, { kind: 'prodAll', pct: 4 * l }],
  },
  cathedral: {
    type: 'cathedral', category: 'path', buildable: true, maxLevel: 3, unique: true,
    cost: { wood: 800, stone: 1600, gold: 1000 }, upgradeCost: {},
    levelCosts: [{ wood: 1600, stone: 3200, iron: 100, gold: 2000 }, { wood: 3000, stone: 5000, iron: 300, gold: 4000 }],
    workers: 4, terrain: land, serves: { need: 'fun', radius: 5 }, unlock: { path: 'builder', level: 3, castle: 3 },
    wonder: (l) => [{ kind: 'happy', pct: 4 * l }, ...(l >= 3 ? [{ kind: 'lives', n: 1 } as Effect] : [])],
  },
  observatory: {
    type: 'observatory', category: 'path', buildable: true, maxLevel: 3, unique: true,
    cost: { wood: 1000, stone: 1000, gold: 1200 }, upgradeCost: {},
    levelCosts: [{ wood: 2000, stone: 2000, iron: 80, gold: 2400 }, { wood: 3600, stone: 3600, iron: 200, gold: 4000 }],
    workers: 4, terrain: land, unlock: { path: 'builder', level: 3, castle: 3 },
    wonder: (l) => [{ kind: 'research', pct: 15 * l }, { kind: 'prod', types: ['magetower'], pct: 15 * l }],
  },
};

export const WONDERS: BuildingType[] = ['garden', 'cathedral', 'observatory'];

/** Reihenfolge im Baumenü. */
export const BUILD_MENU: BuildingType[] = [
  'house', 'woodcutter', 'farm', 'fisher', 'quarry', 'well', 'mill', 'bakery', 'storehouse', 'guardhouse', 'tavern', 'mine', 'smelter', 'smithy',
  'barracks', 'range', 'scout', 'stable', 'workshop',
  'market', 'magetower', 'tower', 'herohall', 'warschool', 'mercs', 'garden', 'cathedral', 'observatory',
];

/** Reihenfolge, in der die Gebäude pro Takt arbeiten: erst Rohstoffe, dann Verarbeitung entlang der Ketten. */
export const PRODUCTION_ORDER: BuildingType[] = [
  'castle', 'woodcutter', 'quarry', 'farm', 'fisher', 'mine', 'magetower', 'mill', 'smelter', 'bakery', 'smithy',
];

/** Grundgröße des Lagers je Rohstoff, abhängig von der Burgstufe. */
export function storageCap(castleLevel: number): number {
  return 500 * 2 ** (castleLevel - 1);
}

/** Welche Schicht wohnt in einem Haus dieser Stufe? */
export function classOfLevel(level: number): CitizenClass {
  return level >= 5 ? 'noble' : level >= 3 ? 'craftsman' : 'peasant';
}
