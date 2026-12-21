import type { Effect } from './research';
import type { Find, Journey } from './adventure';
import type { Biome, Faction } from './world';

export const RESOURCES = ['wood', 'stone', 'wheat', 'fish', 'flour', 'bread', 'ore', 'iron', 'weapons', 'armor', 'gold', 'mana'] as const;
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
  | 'mill' | 'bakery' | 'mine' | 'smelter' | 'smithy' | 'storehouse' | 'tavern' | 'guardhouse'
  | 'barracks' | 'range' | 'stable' | 'workshop' | 'scout'
  /* Etappe 5: Spielwege */
  | 'market' | 'magetower' | 'tower' | 'herohall' | 'warschool' | 'mercs' | 'garden' | 'cathedral' | 'observatory';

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

export type QuestKind = 'build' | 'produce' | 'level' | 'citizens' | 'happy' | 'land' | 'win' | 'train';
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

/* ---------- Truppen und Kämpfe (Etappe 3) ---------- */

export const UNIT_TYPES = ['spear', 'archer', 'sword', 'rider', 'catapult', 'ballista', 'knight', 'merc', 'golem'] as const;
export type UnitType = (typeof UNIT_TYPES)[number];
export const ENEMY_TYPES = [
  'thug', 'bowman', 'raider', 'captain', 'king',
  /* Etappe 6: Orks, Untote, Bestien und wilde Tiere */
  'orc', 'goblin', 'wolfrider', 'warlord', 'chief',
  'skeleton', 'bonearcher', 'deathknight', 'wight', 'lich',
  'wolf', 'spider', 'bear', 'troll', 'dragon',
  'boar', 'scorpion', 'frostwolf', 'lizard',
] as const;
export type EnemyType = (typeof ENEMY_TYPES)[number];
export const HERO_IDS = ['konrad', 'mira', 'alma', 'gerold'] as const;
export type HeroId = (typeof HERO_IDS)[number];
export type Row = 'front' | 'back';
export type ItemSlot = 'weapon' | 'armor' | 'charm';

export interface Troop {
  count: number;
  /** Erfahrung aller Soldaten zusammen; der Rang hängt vom Schnitt ab. */
  xp: number;
  /** Gewünschte Zahl; null = so viele, wie Platz ist. */
  target: number | null;
}

export interface Item {
  id: number;
  slot: ItemSlot;
  /** 0 gewöhnlich, 1 selten, 2 episch. */
  rarity: number;
  /** Index des Namens in den Texten. */
  name: number;
  /** Bonus in Prozent. */
  atk: number;
  hp: number;
}

export interface Hero {
  id: HeroId;
  level: number;
  xp: number;
  /** Verletzt bis zu diesem Zeitpunkt (simTime). */
  injuredUntil: number;
  equip: Partial<Record<ItemSlot, number>>;
}

export type CampTrait = 'ambush' | 'palisade' | 'warcry';

export interface Camp {
  id: number;
  block: number;
  x: number;
  y: number;
  units: { type: EnemyType; count: number }[];
  trait: CampTrait | null;
  spawnedAt: number;
  /** Lager des Endbosses (Etappe 4). */
  boss?: boolean;
  /** Bau wilder Tiere (Etappe 6): schwächer, mehr Nahrung als Gold in der Beute. */
  den?: boolean;
}

export type ArmyKey = UnitType | HeroId;
export interface Formation {
  rows: Record<ArmyKey, Row>;
  join: Record<ArmyKey, boolean>;
}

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
  stats: {
    built: number; upgrades: number; produced: ResourceMap; landBought: number; questsDone: number;
    battlesWon: number; battlesLost: number; trained: number;
  };
  /** 1 Dorf, 2 Stadt, 3 Königreich. Sinkt nie. */
  settlement: number;
  /** Erfüllung der Bedürfnisse, 0..1. */
  happy: NeedMap;
  research: { done: string[]; current: { id: string; endsAt: number } | null };
  /** Siedler unterwegs zu einem neuen Gebiet. */
  expedition: { block: number; endsAt: number } | null;
  quests: { slots: QuestSlot[]; counter: number; empire: number };
  advisors: { builder: { on: boolean; priority: BuildingType[] }; scribe: { on: boolean }; timer: number };
  /* Etappe 3 */
  army: Record<UnitType, Troop>;
  /** Ausbildungsfortschritt je Ausbildungsgebäude (Gebäude-ID → Sekunden). */
  training: Record<number, number>;
  heroes: Hero[];
  items: Item[];
  nextItemId: number;
  /** Verbesserungen der Schmiede: Waffen- und Rüstungsstufe. */
  forge: { weapons: number; armor: number; crafted: number };
  camps: Camp[];
  threat: { nextAt: number; counter: number; offlineSpawned: boolean; boss?: boolean };
  lives: number;
  formation: Formation;
  formations: (Formation | null)[];
  /* Etappe 4 */
  /** Was über alle Dynastien hinweg bleibt. */
  meta: Meta;
  /** Herrscher dieser Dynastie; null, solange noch gewählt wird. */
  heir: Heir | null;
  /** Erben zur Wahl, solange heir null ist. */
  heirChoices: Heir[];
  /** Gewählte Segen (IDs). */
  blessings: string[];
  /** Offene Segen-Wahlen (je drei IDs), nach Siegen. */
  blessingOffers: string[][];
  /** Wie oft in dieser Dynastie noch neu gewürfelt werden darf. */
  rerolls: number;
  /** Gespielte Zeit (nur im Spiel, nicht offline), für Ereignisse. */
  activeTime: number;
  event: GameEventState | null;
  eventAt: number;
  eventCounter: number;
  /** Zeitlich begrenzte Wirkungen aus Ereignissen. */
  buffs: Buff[];
  /** Ende der Dynastie; danach wird nicht mehr weitergerechnet. */
  ended: DynastyEnd | null;
  /* Etappe 5 */
  /** Meisterschaftspunkte je Spielweg. */
  mastery: Record<Path, number>;
  /** Karawanen unterwegs. */
  caravans: Caravan[];
  /** Verfluchte Gebiete (Blocknummern): nur Magier können sie reinigen. */
  cursed: number[];
  /** Gereinigte Gebiete: Magiertürme dort arbeiten stärker. */
  purified: number[];
  /** Marktdruck je Rohstoff: eigene Verkäufe drücken den Preis, Käufe heben ihn; klingt mit der Zeit ab. */
  market: Partial<Record<Resource, number>>;
  /** Neue Meisterschaftsstufen, die die Oberfläche noch melden soll. */
  masteryUps?: { path: Path; level: number }[];
  /* Etappe 6: Welt und Atmosphäre */
  /** Landschaft und Gegnerfraktion dieser Dynastie. */
  world: { biome: Biome; faction: Faction };
  /** Gewählte Herausforderungen (IDs); nur vor der Erbenwahl änderbar. */
  challenges: string[];
  /** Expeditionen unterwegs und die letzten Funde. */
  journeys: Journey[];
  journeyCounter: number;
  finds: Find[];
  /** Artefakte dieses Runs. */
  artifacts: string[];
  /** Karten zu neuem Land: das nächste Gebiet kostet nichts. */
  maps: number;
  /** Frühester Beginn des nächsten Fests. */
  festNext: number;
  tourney: { next: number; wins: number; fame: number };
}

export interface Caravan {
  route: number;
  res: Resource;
  amount: number;
  /** Erlös in Gold bei Rückkehr. */
  gold: number;
  endsAt: number;
}

export type Path = 'builder' | 'general' | 'merchant' | 'mage';
export const PATHS: Path[] = ['builder', 'general', 'merchant', 'mage'];

export interface Heir {
  /** Index in der Namensliste. */
  name: number;
  female: boolean;
  /** Zufallszahl für Porträt und Wappen. */
  look: number;
  leaning: Path;
  traits: string[];
}

export interface GameEventState {
  id: string;
  /** Mengen werden beim Erscheinen festgelegt. */
  scale: number;
  seed: number;
}

export interface Buff {
  effect: Effect;
  until: number;
  src: string;
}

export type EndReason = 'fall' | 'abdicate' | 'victory';

export interface FamePart {
  key: string;
  value: number;
}

export interface DynastyEnd {
  reason: EndReason;
  fame: FamePart[];
  total: number;
}

export interface ChronicleEntry {
  no: number;
  heir: Heir;
  seed: number;
  landscape: string;
  /** Gegnerfraktion (ab Etappe 6). */
  faction?: string;
  startedAt: number;
  endedAt: number;
  playSeconds: number;
  reason: EndReason;
  fame: number;
  settlement: number;
  castle: number;
  citizens: number;
  battlesWon: number;
  blessings: string[];
  /** Meisterschaftsstufen am Ende (ab Etappe 5). */
  mastery?: Record<Path, number>;
  /** Gewählte Herausforderungen (ab Etappe 6). */
  challenges?: string[];
}

export interface Meta {
  /** Nummer der laufenden Dynastie (ab 1). */
  dynasty: number;
  /** Ruhm, der noch ausgegeben werden kann. */
  fame: number;
  fameTotal: number;
  /** Stufen der Vermächtnis-Boni. */
  legacy: Record<string, number>;
  chronicle: ChronicleEntry[];
  /** Beste erreichte Meisterschaftsstufe je Weg über alle Dynastien (schaltet Vermächtnis frei). */
  mastered: Record<Path, number>;
  bestiary: Partial<Record<EnemyType, { seen: number; defeated: number }>>;
  /** Je gefundenes Artefakt, über alle Dynastien (Etappe 6). */
  collection: string[];
  /** Erreichte Erfolge (Etappe 6). */
  achievements: string[];
}

export function emptyResources(): ResourceMap {
  return Object.fromEntries(RESOURCES.map((k) => [k, 0])) as ResourceMap;
}
