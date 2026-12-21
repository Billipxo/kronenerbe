/**
 * Truppen, Helden, Ausrüstung und Gegnerlager (Etappe 3). Reine Spiellogik ohne Darstellung.
 * Der Kampf selbst steht in battle.ts.
 */
import { biomeOf, factionOf } from './world';
import type { Biome, Faction } from './world';
import { BUILDINGS } from './buildings';
import { BLOCK, blockXY, frontierBlocks } from './land';
import { allEffects, factor, sumPct } from './effects';
import { hash, mulberry32 } from './rng';
import { gainMastery } from './paths';
import { canAfford, castleLevel, citizens, give, pay, tileAt } from './sim';
import type { StepEvents } from './sim';
import { HERO_IDS, UNIT_TYPES } from './types';
import type {
  ArmyKey, BuildingType, Camp, CampTrait, Cost, EnemyType, Formation, GameState, Hero, HeroId, Item, ItemSlot, Path, Row, Troop, UnitType,
} from './types';

export type UnitClass = 'infantry' | 'ranged' | 'cavalry' | 'siege';

export interface FighterDef {
  hp: number;
  atk: number;
  cls: UnitClass;
  /** Fernkampf: trifft auch die hintere Reihe. */
  ranged: boolean;
  /** Großer Gegner: Katapulte treffen ihn besonders hart. */
  big?: boolean;
  row: Row;
}

export interface UnitDef extends FighterDef {
  cost: Cost;
  /** Ausbildungszeit in Sekunden auf Stufe 1. */
  time: number;
  building: BuildingType;
  /** Siedlungsstufe; Einheiten der Spielwege kommen über die Meisterschaft (Wirkung „unlock“). */
  unlock?: { settlement?: number; path?: boolean };
}

export const UNITS: Record<UnitType, UnitDef> = {
  spear: { hp: 26, atk: 5, cls: 'infantry', ranged: false, row: 'front', cost: { fish: 4, wood: 3, gold: 4 }, time: 12, building: 'barracks' },
  archer: { hp: 18, atk: 6, cls: 'ranged', ranged: true, row: 'back', cost: { fish: 4, wood: 5, gold: 5 }, time: 15, building: 'range' },
  sword: {
    hp: 32, atk: 7, cls: 'infantry', ranged: false, row: 'front', cost: { bread: 4, weapons: 1, gold: 8 }, time: 20, building: 'barracks',
    unlock: { settlement: 2 },
  },
  rider: { hp: 46, atk: 9, cls: 'cavalry', ranged: false, row: 'front', cost: { bread: 6, weapons: 1, armor: 1, gold: 14 }, time: 30, building: 'stable' },
  catapult: { hp: 60, atk: 20, cls: 'siege', ranged: true, row: 'back', cost: { wood: 40, stone: 30, iron: 4, gold: 25 }, time: 60, building: 'workshop' },
  /* Etappe 5: Einheiten der Spielwege */
  ballista: { hp: 40, atk: 15, cls: 'siege', ranged: true, row: 'back', cost: { wood: 30, stone: 20, gold: 15 }, time: 40, building: 'tower', unlock: { path: true } },
  knight: {
    hp: 80, atk: 14, cls: 'cavalry', ranged: false, row: 'front', cost: { bread: 8, weapons: 2, armor: 2, gold: 30 }, time: 45, building: 'warschool',
    unlock: { path: true },
  },
  merc: { hp: 34, atk: 8, cls: 'infantry', ranged: false, row: 'front', cost: { gold: 28 }, time: 4, building: 'mercs', unlock: { path: true } },
  golem: { hp: 130, atk: 10, cls: 'infantry', ranged: false, row: 'front', cost: { mana: 20, stone: 15 }, time: 60, building: 'magetower', unlock: { path: true } },
};

export const ENEMIES: Record<EnemyType, FighterDef> = {
  thug: { hp: 24, atk: 5, cls: 'infantry', ranged: false, row: 'front' },
  bowman: { hp: 16, atk: 6, cls: 'ranged', ranged: true, row: 'back' },
  raider: { hp: 40, atk: 8, cls: 'cavalry', ranged: false, row: 'front' },
  captain: { hp: 180, atk: 16, cls: 'infantry', ranged: false, row: 'front', big: true },
  /** Endboss der Banditen: der Räuberkönig. */
  king: { hp: 900, atk: 26, cls: 'infantry', ranged: false, row: 'front', big: true },
  /* Orks: wenige, aber zähe Kämpfer */
  orc: { hp: 34, atk: 6, cls: 'infantry', ranged: false, row: 'front' },
  goblin: { hp: 12, atk: 5, cls: 'ranged', ranged: true, row: 'back' },
  wolfrider: { hp: 46, atk: 9, cls: 'cavalry', ranged: false, row: 'front' },
  warlord: { hp: 220, atk: 18, cls: 'infantry', ranged: false, row: 'front', big: true },
  chief: { hp: 1100, atk: 30, cls: 'infantry', ranged: false, row: 'front', big: true },
  /* Untote: nachts stärker */
  skeleton: { hp: 20, atk: 5, cls: 'infantry', ranged: false, row: 'front' },
  bonearcher: { hp: 14, atk: 6, cls: 'ranged', ranged: true, row: 'back' },
  deathknight: { hp: 44, atk: 9, cls: 'cavalry', ranged: false, row: 'front' },
  wight: { hp: 170, atk: 17, cls: 'infantry', ranged: false, row: 'front', big: true },
  lich: { hp: 850, atk: 28, cls: 'ranged', ranged: true, row: 'back', big: true },
  /* Bestien: viele schnelle Tiere */
  wolf: { hp: 27, atk: 5, cls: 'cavalry', ranged: false, row: 'front' },
  spider: { hp: 22, atk: 5, cls: 'ranged', ranged: true, row: 'back' },
  bear: { hp: 44, atk: 7, cls: 'infantry', ranged: false, row: 'front' },
  troll: { hp: 240, atk: 17, cls: 'infantry', ranged: false, row: 'front', big: true },
  dragon: { hp: 1100, atk: 28, cls: 'infantry', ranged: false, row: 'front', big: true },
  /* Wilde Tiere der Landschaften */
  boar: { hp: 30, atk: 6, cls: 'infantry', ranged: false, row: 'front' },
  scorpion: { hp: 28, atk: 7, cls: 'infantry', ranged: false, row: 'front' },
  frostwolf: { hp: 26, atk: 7, cls: 'cavalry', ranged: false, row: 'front' },
  lizard: { hp: 32, atk: 6, cls: 'infantry', ranged: false, row: 'front' },
};

/** Rollen je Fraktion: Fußvolk, Schützen, Reiter, Anführer und Endboss. */
export const FACTION_UNITS: Record<Faction, { grunt: EnemyType; shooter: EnemyType; fast: EnemyType; elite: EnemyType; boss: EnemyType }> = {
  bandits: { grunt: 'thug', shooter: 'bowman', fast: 'raider', elite: 'captain', boss: 'king' },
  orcs: { grunt: 'orc', shooter: 'goblin', fast: 'wolfrider', elite: 'warlord', boss: 'chief' },
  undead: { grunt: 'skeleton', shooter: 'bonearcher', fast: 'deathknight', elite: 'wight', boss: 'lich' },
  beasts: { grunt: 'bear', shooter: 'spider', fast: 'wolf', elite: 'troll', boss: 'dragon' },
};
/** Wildes Tier je Landschaft (Nebengegner in Tierbauten). */
export const BIOME_ANIMAL: Record<Biome, EnemyType> = { meadow: 'boar', desert: 'scorpion', snow: 'frostwolf', swamp: 'lizard' };
export const BOSS_TYPES: EnemyType[] = ['king', 'chief', 'lich', 'dragon'];
const UNDEAD: EnemyType[] = ['skeleton', 'bonearcher', 'deathknight', 'wight', 'lich'];
export const isUndead = (t: EnemyType) => UNDEAD.includes(t);
/** Anteil der Lager, die Tierbauten sind (nicht das erste Lager). */
export const DEN_CHANCE = 0.25;

export type AbilityId = 'shieldwall' | 'volley' | 'charge' | 'rally' | 'cleave' | 'fireball' | 'icewall';

export interface HeroDef extends FighterDef {
  /** Burgstufe, ab der der Held sich dem Reich anschließt. */
  castle: number;
  passive: { units: UnitType[]; pct: number };
  ability: AbilityId;
}

export const HEROES: Record<HeroId, HeroDef> = {
  konrad: { hp: 200, atk: 16, cls: 'infantry', ranged: false, row: 'front', castle: 1, passive: { units: ['spear', 'sword'], pct: 10 }, ability: 'shieldwall' },
  mira: { hp: 130, atk: 18, cls: 'ranged', ranged: true, row: 'back', castle: 2, passive: { units: ['archer'], pct: 15 }, ability: 'volley' },
  alma: { hp: 170, atk: 15, cls: 'cavalry', ranged: false, row: 'front', castle: 3, passive: { units: ['rider', 'catapult'], pct: 15 }, ability: 'charge' },
  /** Kommt nicht mit der Burg, sondern mit der Heldenhalle (Feldherr). */
  gerold: { hp: 230, atk: 18, cls: 'infantry', ranged: false, row: 'front', castle: 99, passive: { units: ['knight', 'sword', 'merc'], pct: 15 }, ability: 'cleave' },
};

/** Fähigkeiten im Kampf: Abklingzeit und Wirkdauer in Sekunden. */
export const ABILITIES: Record<AbilityId, { cd: number; dur: number; hero?: HeroId }> = {
  shieldwall: { cd: 20, dur: 6, hero: 'konrad' },
  volley: { cd: 20, dur: 0, hero: 'mira' },
  charge: { cd: 25, dur: 6, hero: 'alma' },
  rally: { cd: 25, dur: 5 },
  cleave: { cd: 22, dur: 0, hero: 'gerold' },
  /** Zauber kosten Mana statt einen Helden zu brauchen. */
  fireball: { cd: 15, dur: 0 },
  icewall: { cd: 25, dur: 6 },
};

/** Mana-Kosten der Kampfzauber (wachsen mit der Burg). */
export function spellMana(s: GameState, id: 'fireball' | 'icewall'): number {
  const base = id === 'fireball' ? 15 : 20;
  return Math.max(1, Math.round(base * (1 + 0.5 * (castleLevel(s) - 1)) * (1 - sumPct(s, (e) => (e.kind === 'spell' ? e.pct : 0)) / 100)));
}

/** Stärken und Schwächen: Schadensfaktor von Angreifer gegen Verteidiger. */
export function counter(a: { key: string; cls: UnitClass }, d: { key: string; cls: UnitClass; big?: boolean }): number {
  if (a.key === 'spear' && d.cls === 'cavalry') return 2;
  if (a.cls === 'cavalry' && d.cls === 'siege') return 2.5;
  if (a.cls === 'cavalry' && d.cls === 'ranged') return 2;
  if (a.cls === 'siege' && d.big) return 2.5;
  if (a.cls === 'ranged' && d.cls === 'infantry') return 1.5;
  if (a.key === 'sword' && d.key === 'spear') return 1.75;
  return 1;
}

/** Kampfkraft einer Einheit (für Vergleiche und die Stärke der Lager). */
export const unitPower = (hp: number, atk: number) => Math.sqrt(hp * atk);

/* ---------------- Boni ---------------- */

export function armyPct(s: GameState, stat: 'atk' | 'hp' | 'train' | 'capacity' | 'cooldown' | 'xp'): number {
  return sumPct(s, (e) => (e.kind === 'army' && e.stat === stat ? e.pct : 0)) / 100;
}

export const RANK_XP = [0, 3, 8];
export const RANK_BONUS = [1, 1.15, 1.3];

/** 0 Rekrut, 1 Veteran, 2 Elite – nach der durchschnittlichen Erfahrung. */
export function rankOf(t: Troop): number {
  if (t.count <= 0) return 0;
  const avg = t.xp / t.count;
  return avg >= RANK_XP[2] ? 2 : avg >= RANK_XP[1] ? 1 : 0;
}

export const FORGE_STEP = 0.08;

function heroPassive(s: GameState, u: UnitType, joining?: (k: ArmyKey) => boolean): number {
  let p = 0;
  for (const h of s.heroes) {
    if (joining && !joining(h.id)) continue;
    if (!heroReady(s, h)) continue;
    const d = HEROES[h.id];
    if (d.passive.units.includes(u)) p += d.passive.pct;
  }
  return p / 100;
}

/** Werte einer Truppe im Kampf, mit Forschung, Schmiede, Rang und Heldenboni. */
export function unitStats(s: GameState, u: UnitType, joining?: (k: ArmyKey) => boolean) {
  const d = UNITS[u];
  const r = RANK_BONUS[rankOf(s.army[u])];
  return {
    hp: d.hp * (1 + armyPct(s, 'hp') + s.forge.armor * FORGE_STEP) * r,
    atk: d.atk * (1 + armyPct(s, 'atk') + s.forge.weapons * FORGE_STEP + heroPassive(s, u, joining)) * r,
  };
}

export function heroStats(s: GameState, h: Hero) {
  const d = HEROES[h.id];
  const lvl = 1 + 0.1 * (h.level - 1);
  let atk = 0, hp = 0;
  for (const id of Object.values(h.equip)) {
    const it = s.items.find((i) => i.id === id);
    if (it) {
      atk += it.atk;
      hp += it.hp;
    }
  }
  return { hp: d.hp * lvl * (1 + hp / 100), atk: d.atk * lvl * (1 + atk / 100) };
}

/* ---------------- Ausbildung ---------------- */

export function capacity(s: GameState, type: BuildingType): number {
  const d = BUILDINGS[type];
  if (!d.capacity) return 0;
  const raw = s.buildings.filter((b) => b.type === type).reduce((a, b) => a + d.capacity!.base + d.capacity!.perLevel * (b.level - 1), 0);
  return Math.floor(raw * (1 + armyPct(s, 'capacity')));
}

export function unitLocked(s: GameState, u: UnitType): boolean {
  const l = UNITS[u].unlock;
  if (!l || (!l.path && s.settlement >= (l.settlement ?? 0))) return false;
  return !allEffects(s).some((e) => e.kind === 'unlock' && e.unit === u);
}

/** Soldaten, die in den Gebäuden dieser Art wohnen. */
export function housed(s: GameState, type: BuildingType): number {
  return (BUILDINGS[type].trains ?? []).reduce((a, u) => a + s.army[u].count, 0);
}

export function targetOf(s: GameState, u: UnitType): number {
  const cap = capacity(s, UNITS[u].building);
  const t = s.army[u].target;
  return t === null ? cap : Math.min(t, cap);
}

/** Was bildet dieses Gebäude als Nächstes aus? */
export function nextTrainee(s: GameState, type: BuildingType): UnitType | null {
  if (housed(s, type) >= capacity(s, type)) return null;
  let best: UnitType | null = null;
  let bestRatio = Infinity;
  for (const u of BUILDINGS[type].trains ?? []) {
    if (unitLocked(s, u)) continue;
    const t = targetOf(s, u);
    if (s.army[u].count >= t) continue;
    const ratio = s.army[u].count / Math.max(1, t);
    if (ratio < bestRatio) [best, bestRatio] = [u, ratio];
  }
  return best;
}

/** Ausbildung läuft von selbst, auch offline. Fehlen Rohstoffe, wartet sie. */
export function trainTroops(s: GameState, dt: number) {
  const speed = 1 + armyPct(s, 'train');
  for (const b of s.buildings) {
    if (!BUILDINGS[b.type].trains) continue;
    let prog = (s.training[b.id] ?? 0) + dt * speed * 1.1 ** (b.level - 1);
    for (;;) {
      const u = nextTrainee(s, b.type);
      if (!u) {
        prog = 0;
        break;
      }
      const d = UNITS[u];
      if (prog < d.time) break;
      if (!canAfford(s, d.cost)) {
        prog = d.time;
        break;
      }
      pay(s, d.cost);
      s.army[u].count++;
      s.stats.trained++;
      gainMastery(s, TRAIN_PATH[u] ?? 'general', TRAIN_PATH[u] ? 1 : 0.3);
      prog -= d.time;
    }
    s.training[b.id] = prog;
  }
}

/** Wer welche Einheiten ausbildet, lernt im passenden Weg (sonst Feldherr). */
const TRAIN_PATH: Partial<Record<UnitType, Path>> = { ballista: 'builder', merc: 'merchant', golem: 'mage' };

/* ---------------- Helden und Ausrüstung ---------------- */

export function newHero(id: HeroId): Hero {
  return { id, level: 1, xp: 0, injuredUntil: 0, equip: {} };
}

export const HERO_MAX_LEVEL = 10;
export const heroXpNeed = (level: number) => 10 * level;
export const INJURY_TIME = 30 * 60;

export function giveHeroXp(h: Hero, xp: number) {
  h.xp += xp;
  while (h.level < HERO_MAX_LEVEL && h.xp >= heroXpNeed(h.level)) {
    h.xp -= heroXpNeed(h.level);
    h.level++;
  }
  if (h.level >= HERO_MAX_LEVEL) h.xp = 0;
}

/** Neue Helden schließen sich an, sobald die Burg groß genug ist. */
export function unlockHeroes(s: GameState, ev: StepEvents) {
  for (const id of HERO_IDS) {
    if (s.heroes.some((h) => h.id === id)) continue;
    const ok = id === 'gerold' ? s.buildings.some((b) => b.type === 'herohall') : castleLevel(s) >= HEROES[id].castle;
    if (ok) {
      s.heroes.push(newHero(id));
      ev.hero = id;
    }
  }
}

const RARITY_RANGE = [[5, 10], [10, 18], [18, 28]];
const SLOTS: ItemSlot[] = ['weapon', 'armor', 'charm'];

export function makeItem(s: GameState, rnd: () => number, boost = 0): Item {
  const r = rnd();
  const rarity = r < 0.08 + boost ? 2 : r < 0.4 + boost ? 1 : 0;
  const slot = SLOTS[Math.floor(rnd() * 3)];
  const [lo, hi] = RARITY_RANGE[rarity];
  const v = Math.round(lo + rnd() * (hi - lo));
  const item: Item = {
    id: s.nextItemId++, slot, rarity, name: Math.floor(rnd() * 3),
    atk: slot === 'weapon' ? v : slot === 'charm' ? Math.round(v / 2) : 0,
    hp: slot === 'armor' ? v : slot === 'charm' ? Math.round(v / 2) : 0,
  };
  s.items.push(item);
  return item;
}

export function equip(s: GameState, heroId: HeroId, itemId: number): boolean {
  const h = s.heroes.find((x) => x.id === heroId);
  const it = s.items.find((i) => i.id === itemId);
  if (!h || !it) return false;
  for (const o of s.heroes) if (o.equip[it.slot] === itemId) delete o.equip[it.slot];
  h.equip[it.slot] = itemId;
  return true;
}

export function unequip(s: GameState, heroId: HeroId, slot: ItemSlot) {
  const h = s.heroes.find((x) => x.id === heroId);
  if (h) delete h.equip[slot];
}

export const itemWorn = (s: GameState, id: number) => s.heroes.some((h) => Object.values(h.equip).includes(id));

/** Gegenstand einschmelzen: bringt etwas Eisen zurück. */
export function scrapItem(s: GameState, id: number): boolean {
  const it = s.items.find((i) => i.id === id);
  if (!it || itemWorn(s, id)) return false;
  s.items = s.items.filter((i) => i.id !== id);
  give(s, { iron: 10 * (it.rarity + 1) });
  return true;
}

/* ---------------- Schmiede ---------------- */

export function smithyLevel(s: GameState): number {
  return Math.max(0, ...s.buildings.filter((b) => b.type === 'smithy').map((b) => b.level));
}

export function forgeCost(s: GameState, kind: 'weapons' | 'armor'): Cost {
  const n = s.forge[kind];
  const f = (n + 1) * 1.4 ** n;
  return { iron: Math.round(40 * f), gold: Math.round(150 * f) };
}

export function forgeProblem(s: GameState, kind: 'weapons' | 'armor'): string | null {
  const lvl = smithyLevel(s);
  if (!lvl) return 'smithy';
  if (s.forge[kind] >= 5) return 'max';
  if (s.forge[kind] >= lvl) return 'level';
  if (!canAfford(s, forgeCost(s, kind))) return 'money';
  return null;
}

export function forgeUpgrade(s: GameState, kind: 'weapons' | 'armor'): boolean {
  if (forgeProblem(s, kind)) return false;
  pay(s, forgeCost(s, kind));
  s.forge[kind]++;
  return true;
}

export function craftCost(s: GameState): Cost {
  const f = 1.25 ** s.forge.crafted;
  return { iron: Math.round(30 * f), gold: Math.round(120 * f) };
}

export function craftItem(s: GameState): Item | null {
  const lvl = smithyLevel(s);
  if (!lvl || !canAfford(s, craftCost(s))) return null;
  pay(s, craftCost(s));
  const rnd = mulberry32(hash(s.seed, 4242, s.forge.crafted));
  s.forge.crafted++;
  return makeItem(s, rnd, 0.03 * lvl);
}

/* ---------------- Gegnerlager ---------------- */

export const MAX_CAMPS = 3;
export const FIRST_CAMP_AT = 10 * 60;
/** Neue Lager kommen alle 1 bis 2 Stunden. */
export const CAMP_INTERVAL = [3600, 7200];
export const BRAKE_PER_CAMP = 0.1;
export const MAX_BRAKE = 0.3;

/** Wartende Lager bremsen die Arbeit leicht (nur im Spiel, nie in der Offline-Nachrechnung). */
export function brake(s: GameState): number {
  return Math.min(MAX_BRAKE, BRAKE_PER_CAMP * s.camps.length);
}

/** Wie stark neue Lager werden: hängt an Größe und Fortschritt des Reichs, nicht an der Zeit. */
export function realmThreat(s: GameState): number {
  return 40 + 1.6 * citizens(s) + 30 * (castleLevel(s) - 1) + 6 * Math.max(0, s.owned.length - 4) + 8 * s.stats.battlesWon;
}

export function campPower(c: Camp): number {
  const t = c.trait === 'warcry' ? 1.15 : c.trait === 'palisade' ? 1.2 : c.trait === 'ambush' ? 1.1 : 1;
  return c.units.reduce((a, u) => a + u.count * unitPower(ENEMIES[u.type].hp, ENEMIES[u.type].atk), 0) * t;
}

export function campUnits(power: number, rnd: () => number, faction: Faction = 'bandits'): Camp['units'] {
  const F = FACTION_UNITS[faction];
  const out: Camp['units'] = [];
  let left = power;
  const el = ENEMIES[F.elite];
  const captains = Math.floor(power / 450);
  if (captains) {
    out.push({ type: F.elite, count: captains });
    left -= captains * unitPower(el.hp, el.atk);
  }
  // Bestien kommen vor allem als schnelle Rudel, Orks mit mehr Fußvolk
  const fastW = faction === 'beasts' ? 0.35 : 0.15;
  const mix: [EnemyType, number][] = [[F.grunt, 0.5 + rnd() * 0.2]];
  if (power > 60) mix.push([F.shooter, 0.2 + rnd() * 0.2]);
  if (power > 150 || (faction === 'beasts' && power > 60)) mix.push([F.fast, fastW + rnd() * 0.15]);
  const total = mix.reduce((a, m) => a + m[1], 0);
  for (const [type, w] of mix) {
    const d = ENEMIES[type];
    const n = Math.max(1, Math.round((left * w) / total / unitPower(d.hp, d.atk)));
    out.push({ type, count: n });
  }
  return out;
}

function campSpot(s: GameState, rnd: () => number): { block: number; x: number; y: number } | null {
  const taken = new Set(s.camps.map((c) => c.block));
  const blocks = frontierBlocks(s).filter((b) => !taken.has(b) && s.expedition?.block !== b && !s.cursed?.includes(b));
  if (!blocks.length) return null;
  const block = blocks[Math.floor(rnd() * blocks.length)];
  const [bx, by] = blockXY(block);
  const spots: [number, number][] = [];
  for (let y = 0; y < BLOCK; y++)
    for (let x = 0; x < BLOCK; x++) {
      const t = tileAt(s, bx * BLOCK + x, by * BLOCK + y)!;
      if ((t.terrain === 'meadow' || t.terrain === 'fertile') && !t.river) spots.push([bx * BLOCK + x, by * BLOCK + y]);
    }
  const [x, y] = spots.length ? spots[Math.floor(rnd() * spots.length)] : [bx * BLOCK + 1, by * BLOCK + 1];
  return { block, x, y };
}

export function spawnCamp(s: GameState): Camp | null {
  const rnd = mulberry32(hash(s.seed, 909, s.threat.counter));
  const spot = campSpot(s, rnd);
  if (!spot) return null;
  const first = s.threat.counter === 0;
  const den = !first && rnd() < DEN_CHANCE;
  const power = first ? 45 : realmThreat(s) * (0.85 + rnd() * 0.3) * factor(s, 'enemy') * (den ? 0.7 : 1);
  const traits: CampTrait[] = ['ambush', 'palisade', 'warcry'];
  const F = FACTION_UNITS[factionOf(s)];
  const animal = BIOME_ANIMAL[biomeOf(s)];
  const camp: Camp = {
    id: s.threat.counter + 1, ...spot,
    units: first
      ? [{ type: F.grunt, count: 5 }, { type: F.shooter, count: 2 }]
      : den ? [{ type: animal, count: Math.max(3, Math.round(power / unitPower(ENEMIES[animal].hp, ENEMIES[animal].atk))) }]
      : campUnits(power, rnd, factionOf(s)),
    trait: first || den || rnd() < 0.5 ? null : traits[Math.floor(rnd() * 3)],
    spawnedAt: s.simTime,
    ...(den ? { den: true } : {}),
  };
  s.camps.push(camp);
  s.threat.counter++;
  return camp;
}

/** Bedrohung: neue Lager in Abständen. Offline höchstens eines je Abwesenheit. */
export function updateThreat(s: GameState, offline: boolean, ev: StepEvents) {
  const t = s.threat;
  if (s.settlement >= 3 && !t.boss) {
    const c = spawnBoss(s);
    if (c) {
      t.boss = true;
      ev.boss = c.id;
    }
  }
  if (s.simTime < t.nextAt || s.camps.length >= MAX_CAMPS) return;
  if (offline && t.offlineSpawned) return;
  const c = spawnCamp(s);
  const rnd = mulberry32(hash(s.seed, 910, t.counter));
  t.nextAt = s.simTime + CAMP_INTERVAL[0] + rnd() * (CAMP_INTERVAL[1] - CAMP_INTERVAL[0]);
  if (c) {
    ev.camp = c.id;
    if (offline) t.offlineSpawned = true;
  }
}

/* ---------------- Endboss ---------------- */

/** Der Endboss ist etwa so stark wie ein Lager, aber deutlich größer (Faktor). */
export const BOSS_FACTOR = 1.9;

/** Das Lager des Räuberkönigs: erscheint, sobald das Reich Königreich ist, und wartet wie alle anderen. */
export function spawnBoss(s: GameState): Camp | null {
  const rnd = mulberry32(hash(s.seed, 911, s.threat.counter));
  const spot = campSpot(s, rnd);
  if (!spot) return null;
  const power = realmThreat(s) * BOSS_FACTOR * factor(s, 'enemy');
  const F = FACTION_UNITS[factionOf(s)];
  const king = unitPower(ENEMIES[F.boss].hp, ENEMIES[F.boss].atk);
  const units: Camp['units'] = [{ type: F.boss, count: 1 }, ...campUnits(Math.max(60, power - king), rnd, factionOf(s))];
  const camp: Camp = { id: s.threat.counter + 1, ...spot, units, trait: null, spawnedAt: s.simTime, boss: true };
  s.camps.push(camp);
  s.threat.counter++;
  return camp;
}

/* ---------------- Aufstellung und Kundschafter ---------------- */

export function defaultFormation(): Formation {
  const rows = {} as Formation['rows'];
  const join = {} as Formation['join'];
  for (const u of UNIT_TYPES) {
    rows[u] = UNITS[u].row;
    join[u] = true;
  }
  for (const h of HERO_IDS) {
    rows[h] = HEROES[h].row;
    join[h] = true;
  }
  return { rows, join };
}

export function newArmy(): Record<UnitType, Troop> {
  return Object.fromEntries(UNIT_TYPES.map((u) => [u, { count: 0, xp: 0, target: null }])) as Record<UnitType, Troop>;
}

/** 0 ohne Kundschafter, 1 Art und Zahl, 2 auch Eigenschaften. */
export function scoutLevel(s: GameState): number {
  return Math.max(0, ...s.buildings.filter((b) => b.type === 'scout').map((b) => b.level));
}

/** Bereit: nicht verletzt und nicht auf Expedition. */
export const heroReady = (s: GameState, h: Hero) => h.injuredUntil <= s.simTime && !(s.journeys ?? []).some((j) => j.party === h.id);

/** Kampfkraft des Heers, das in den Kampf zieht. */
export function armyPower(s: GameState, f: Formation = s.formation): number {
  const joining = (k: ArmyKey) => f.join[k];
  let p = 0;
  for (const u of UNIT_TYPES) {
    if (!f.join[u] || !s.army[u].count) continue;
    const st = unitStats(s, u, joining);
    p += s.army[u].count * unitPower(st.hp, st.atk);
  }
  for (const h of s.heroes) {
    if (!f.join[h.id] || !heroReady(s, h)) continue;
    const st = heroStats(s, h);
    p += unitPower(st.hp, st.atk);
  }
  const tw = towerGuards(s);
  if (tw) {
    const st = towerStats(s);
    // Türme können nicht getroffen werden: zählen etwas mehr als gleich viele Schützen
    p += tw * unitPower(st.hp, st.atk) * 1.2;
  }
  return p;
}

/** Schützen auf den Wachtürmen (Baumeister): schießen in jedem Kampf mit. */
export function towerGuards(s: GameState): number {
  return s.buildings.reduce((a, b) => a + (BUILDINGS[b.type].guards ?? 0) * b.level, 0);
}

export function towerStats(s: GameState) {
  const d = UNITS.archer;
  return { hp: d.hp, atk: d.atk * (1 + armyPct(s, 'atk') + s.forge.weapons * FORGE_STEP) };
}

/** Ab diesem Kräfteverhältnis gilt das Heer als gut vorbereitet (etwa 80 % Siegchance ohne Eingreifen). */
export const PREPARED_RATIO = 1.05;

export function totalSoldiers(s: GameState): number {
  return UNIT_TYPES.reduce((a, u) => a + s.army[u].count, 0);
}
