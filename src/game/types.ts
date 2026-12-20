export const RESOURCES = ['wood', 'stone', 'wheat', 'fish', 'gold'] as const;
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

export type BuildingType = 'castle' | 'house' | 'woodcutter' | 'quarry' | 'farm' | 'fisher' | 'well';

export interface Building {
  id: number;
  type: BuildingType;
  x: number;
  y: number;
  level: number;
}

export interface GameState {
  version: number;
  seed: number;
  size: number;
  tiles: Tile[];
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
  stats: { built: number; upgrades: number; produced: ResourceMap };
}

export function emptyResources(): ResourceMap {
  return { wood: 0, stone: 0, wheat: 0, fish: 0, gold: 0 };
}
