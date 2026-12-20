import type { BuildingType, Cost, Resource, Terrain } from './types';

export interface BuildingDef {
  type: BuildingType;
  /** Kann der Spieler es selbst bauen? */
  buildable: boolean;
  maxLevel: number;
  /** Kosten für das erste Gebäude dieser Art. Jedes weitere kostet ×1,15. */
  cost: Cost;
  /** Kosten für den Ausbau von Stufe 1 auf 2. Jede weitere Stufe kostet ×1,15 mehr. */
  upgradeCost: Cost;
  /** Produktion pro Sekunde auf Stufe 1. Jede Stufe ×1,10. */
  produces?: { res: Resource; perSec: number };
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
}

export const COST_GROWTH = 1.15;
/** Jedes weitere Gebäude derselben Art kostet so viel mehr. */
export const COPY_GROWTH = 1.45;
export const PROD_GROWTH = 1.1;
/** Steuern pro Bürger und Sekunde. */
export const GOLD_PER_CITIZEN = 0.012;

const land: Terrain[] = ['meadow', 'fertile'];

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  castle: {
    type: 'castle',
    buildable: false,
    maxLevel: 5,
    cost: {},
    upgradeCost: { wood: 300, stone: 180, wheat: 150, gold: 200 },
    produces: { res: 'gold', perSec: 0.05 },
    workers: 0,
    housing: 3,
    housingPerLevel: 2,
    terrain: land,
  },
  house: {
    type: 'house',
    buildable: true,
    maxLevel: 5,
    cost: { wood: 15 },
    upgradeCost: { wood: 80, stone: 40, fish: 50 },
    workers: 0,
    housing: 5,
    housingPerLevel: 2,
    terrain: land,
  },
  woodcutter: {
    type: 'woodcutter',
    buildable: true,
    maxLevel: 5,
    cost: { wood: 12 },
    upgradeCost: { wood: 80, stone: 50, gold: 50 },
    produces: { res: 'wood', perSec: 0.2 },
    workers: 2,
    terrain: land,
    needsNeighbor: 'forest',
  },
  quarry: {
    type: 'quarry',
    buildable: true,
    maxLevel: 5,
    cost: { wood: 25, gold: 10 },
    upgradeCost: { wood: 100, stone: 40, gold: 60 },
    produces: { res: 'stone', perSec: 0.12 },
    workers: 2,
    terrain: land,
    needsNeighbor: 'mountain',
  },
  farm: {
    type: 'farm',
    buildable: true,
    maxLevel: 5,
    cost: { wood: 18, gold: 5 },
    upgradeCost: { wood: 80, stone: 40, gold: 50 },
    produces: { res: 'wheat', perSec: 0.2 },
    workers: 2,
    terrain: land,
    terrainBonus: { terrain: 'fertile', factor: 1.5 },
  },
  fisher: {
    type: 'fisher',
    buildable: true,
    maxLevel: 5,
    cost: { wood: 22, stone: 5 },
    upgradeCost: { wood: 90, stone: 50, gold: 50 },
    produces: { res: 'fish', perSec: 0.15 },
    workers: 2,
    terrain: land,
    needsNeighbor: 'water',
  },
  well: {
    type: 'well',
    buildable: false,
    maxLevel: 1,
    cost: {},
    upgradeCost: {},
    workers: 0,
    terrain: land,
  },
};

/** Reihenfolge im Baumenü. */
export const BUILD_MENU: BuildingType[] = ['house', 'woodcutter', 'farm', 'quarry', 'fisher'];

/** Lagergrenze je Rohstoff, abhängig von der Burgstufe. */
export function storageCap(castleLevel: number): number {
  return 500 * 2 ** (castleLevel - 1);
}

/** Kosten der Burg wachsen stärker als die normaler Gebäude: sie ist ein Meilenstein. */
export const CASTLE_GROWTH = 2;
