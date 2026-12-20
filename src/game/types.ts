export const RESOURCES = ['wood', 'stone', 'wheat', 'fish', 'flour', 'bread', 'ore', 'iron', 'weapons', 'armor', 'gold'] as const;
export type Resource = (typeof RESOURCES)[number];
export type ResourceMap = Record<Resource, number>;
export type Cost = Partial<ResourceMap>;

export type Terrain = 'meadow' | 'fertile' | 'forest' | 'mountain' | 'water';

export interface Tile {
  terrain: Terrain;
  /** Weg-Markierung (nur Optik). */
  path?: boolean;
  /** Fluss statt stehendem Wasser (für die Optik und den Wasserfall). */
  river?: boolean;
}

export type BuildingType =
  | 'castle' | 'house' | 'woodcutter' | 'quarry' | 'farm' | 'fisher' | 'well'
  | 'mill' | 'bakery' | 'mine' | 'smelter' | 'smithy' | 'storehouse' | 'tavern' | 'guardhouse';

export interface Building {
  id: number;
  type: BuildingType;
  x: number;
  y: number;
  level: number;
}

/** Bedürfnisse der Bürger, jeweils 0..1. */
export type Need = 'food' | 'water' | 'safety' | 'fun';
export const NEEDS: Need[] = ['food', 'water', 'safety', 'fun'];
export type NeedMap = Record<Need, number>;

/** Bürgerschicht, abhängig von der Stufe des Hauses. */
export type CitizenClass = 'peasant' | 'craftsman' | 'noble';

export type QuestKind = 'build' | 'produce' | 'level' | 'citizens' | 'happy' | 'land';
export interface Quest {
  id: number;
  kind: QuestKind;
  /** Gebäudeart oder Rohstoff, je nach Art. */
  target?: string;
  amount: number;
  /** Stand beim Annehmen (z. B. bisher produziert). */
  start: number;
  reward: Cost;
}
export type QuestSlot = { quest: Quest } | { readyAt: number };

export interface GameState {
  version: number;
  seed: number;
  /** Kantenlänge der ganzen Welt in Feldern. */
  size: number;
  tiles: Tile[];
  /** Freigeschaltete Gebiete (Blocknummern, siehe land.ts). */
  owned: number[];
  buildings: Building[];
  nextId: number;
  resources: ResourceMap;
  /** Gesamte gespielte Simulationszeit in Sekunden. */
  simTime: number;
  /** Letzte bekannte Uhrzeit (ms seit 1970), für die Offline-Nachrechnung. */
  lastSeen: number;
  createdAt: number;
  /** Einmalige Erklärungen, die schon gezeigt wurden. */
  seenHints: string[];
  settings: { sound: boolean; music: boolean };
  stats: { built: number; upgrades: number; produced: ResourceMap; landBought: number; questsDone: number };
  /** 1 Dorf, 2 Stadt, 3 Königreich. Sinkt nie. */
  settlement: number;
  /** Erfüllung der Bedürfnisse, 0..1. */
  happy: NeedMap;
  research: { done: string[]; current: { id: string; endsAt: number } | null };
  /** Siedler unterwegs zu einem neuen Gebiet. */
  expedition: { block: number; endsAt: number } | null;
  quests: { slots: QuestSlot[]; counter: number; empire: number };
  advisors: { builder: { on: boolean; priority: BuildingType[] }; scribe: { on: boolean }; timer: number };
}

export function emptyResources(): ResourceMap {
  return Object.fromEntries(RESOURCES.map((k) => [k, 0])) as ResourceMap;
}
