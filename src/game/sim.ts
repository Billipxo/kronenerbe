import { BUILDINGS, CASTLE_GROWTH, COPY_GROWTH, COST_GROWTH, GOLD_PER_CITIZEN, PROD_GROWTH, storageCap } from './buildings';
import { CASTLE_POS, generateMap, NEIGHBORS4, START_SIZE, WELL_POS } from './map';
import { RESOURCES, emptyResources } from './types';
import type { Building, BuildingType, Cost, GameState, ResourceMap, Tile } from './types';

export const SAVE_VERSION = 1;
/** Fester Takt der Simulation im laufenden Spiel (Sekunden). */
export const TICK = 0.25;

export function newGame(seed: number, now: number): GameState {
  const tiles = generateMap(seed, START_SIZE);
  return {
    version: SAVE_VERSION,
    seed,
    size: START_SIZE,
    tiles,
    buildings: [
      { id: 1, type: 'castle', x: CASTLE_POS.x, y: CASTLE_POS.y, level: 1 },
      { id: 2, type: 'well', x: WELL_POS.x, y: WELL_POS.y, level: 1 },
    ],
    nextId: 3,
    resources: { wood: 40, stone: 10, wheat: 0, fish: 0, gold: 20 },
    simTime: 0,
    lastSeen: now,
    createdAt: now,
    seenHints: [],
    settings: { sound: true, music: true },
    stats: { built: 0, upgrades: 0, produced: emptyResources() },
  };
}

export function tileAt(s: GameState, x: number, y: number): Tile | undefined {
  if (x < 0 || y < 0 || x >= s.size || y >= s.size) return undefined;
  return s.tiles[y * s.size + x];
}

export function buildingAt(s: GameState, x: number, y: number): Building | undefined {
  return s.buildings.find((b) => b.x === x && b.y === y);
}

export function castleLevel(s: GameState): number {
  return s.buildings.find((b) => b.type === 'castle')?.level ?? 1;
}

export function cap(s: GameState): number {
  return storageCap(castleLevel(s));
}

export function housingOf(b: Building): number {
  const d = BUILDINGS[b.type];
  if (!d.housing) return 0;
  return d.housing + (d.housingPerLevel ?? 0) * (b.level - 1);
}

export function citizens(s: GameState): number {
  return s.buildings.reduce((n, b) => n + housingOf(b), 0);
}

export function workersNeeded(s: GameState): number {
  return s.buildings.reduce((n, b) => n + BUILDINGS[b.type].workers, 0);
}

/** Anteil der Arbeitsplätze, die besetzt sind (0..1). */
export function workRatio(s: GameState): number {
  const need = workersNeeded(s);
  if (need === 0) return 1;
  return Math.min(1, citizens(s) / need);
}

/** Produktion eines einzelnen Gebäudes pro Sekunde (ohne Arbeitermangel). */
export function baseProduction(s: GameState, b: Building): number {
  const d = BUILDINGS[b.type];
  if (!d.produces) return 0;
  let p = d.produces.perSec * PROD_GROWTH ** (b.level - 1);
  if (d.terrainBonus && tileAt(s, b.x, b.y)?.terrain === d.terrainBonus.terrain) p *= d.terrainBonus.factor;
  return p;
}

export function buildingRate(s: GameState, b: Building): number {
  const d = BUILDINGS[b.type];
  return baseProduction(s, b) * (d.workers > 0 ? workRatio(s) : 1);
}

export function productionRates(s: GameState): ResourceMap {
  const r = emptyResources();
  const ratio = workRatio(s);
  for (const b of s.buildings) {
    const d = BUILDINGS[b.type];
    if (d.produces) r[d.produces.res] += baseProduction(s, b) * (d.workers > 0 ? ratio : 1);
  }
  r.gold += citizens(s) * GOLD_PER_CITIZEN;
  return r;
}

function scaleCost(c: Cost, f: number): Cost {
  const out: Cost = {};
  for (const k of RESOURCES) if (c[k]) out[k] = Math.ceil(c[k]! * f);
  return out;
}

export function buildCost(s: GameState, type: BuildingType): Cost {
  const count = s.buildings.filter((b) => b.type === type).length;
  return scaleCost(BUILDINGS[type].cost, COPY_GROWTH ** count);
}

export function upgradeCost(b: Building): Cost {
  const growth = b.type === 'castle' ? CASTLE_GROWTH : COST_GROWTH;
  return scaleCost(BUILDINGS[b.type].upgradeCost, growth ** (b.level - 1));
}

export function canAfford(s: GameState, c: Cost): boolean {
  return RESOURCES.every((k) => (c[k] ?? 0) <= s.resources[k] + 1e-9);
}

function pay(s: GameState, c: Cost) {
  for (const k of RESOURCES) s.resources[k] -= c[k] ?? 0;
}

export type PlaceProblem = 'occupied' | 'terrain' | 'neighbor' | 'outside' | null;

/** Darf dieses Gebäude hier stehen? (Rohstoffe werden nicht geprüft.) */
export function placeProblem(s: GameState, type: BuildingType, x: number, y: number): PlaceProblem {
  const t = tileAt(s, x, y);
  if (!t) return 'outside';
  if (buildingAt(s, x, y)) return 'occupied';
  const d = BUILDINGS[type];
  if (!d.terrain.includes(t.terrain)) return 'terrain';
  if (d.needsNeighbor && !NEIGHBORS4.some(([dx, dy]) => tileAt(s, x + dx, y + dy)?.terrain === d.needsNeighbor))
    return 'neighbor';
  return null;
}

export type ActionResult = { ok: true; building: Building } | { ok: false; reason: string };

export function build(s: GameState, type: BuildingType, x: number, y: number): ActionResult {
  if (!BUILDINGS[type].buildable) return { ok: false, reason: 'notBuildable' };
  const p = placeProblem(s, type, x, y);
  if (p) return { ok: false, reason: p };
  const c = buildCost(s, type);
  if (!canAfford(s, c)) return { ok: false, reason: 'money' };
  pay(s, c);
  const b: Building = { id: s.nextId++, type, x, y, level: 1 };
  s.buildings.push(b);
  s.stats.built++;
  return { ok: true, building: b };
}

/** Höchste erlaubte Stufe: normale Gebäude höchstens so hoch wie die Burg. */
export function levelLimit(s: GameState, b: Building): number {
  const max = BUILDINGS[b.type].maxLevel;
  return b.type === 'castle' ? max : Math.min(max, castleLevel(s));
}

export function upgrade(s: GameState, id: number): ActionResult {
  const b = s.buildings.find((x) => x.id === id);
  if (!b) return { ok: false, reason: 'missing' };
  if (b.level >= BUILDINGS[b.type].maxLevel) return { ok: false, reason: 'max' };
  if (b.level >= levelLimit(s, b)) return { ok: false, reason: 'castle' };
  const c = upgradeCost(b);
  if (!canAfford(s, c)) return { ok: false, reason: 'money' };
  pay(s, c);
  b.level++;
  s.stats.upgrades++;
  return { ok: true, building: b };
}

/**
 * Ein Simulationsschritt über dt Sekunden. Wird im Spiel im festen Takt und
 * in der Offline-Nachrechnung mit großen Schritten aufgerufen.
 * Gibt zurück, was in diesem Schritt hinzukam.
 */
export function step(s: GameState, dt: number): ResourceMap {
  const rates = productionRates(s);
  const limit = cap(s);
  const gained = emptyResources();
  for (const k of RESOURCES) {
    const before = s.resources[k];
    // Über der Grenze (z. B. durch Beute) wird nichts weggenommen, nur nichts mehr dazu.
    const after = before >= limit ? before : Math.min(limit, before + rates[k] * dt);
    s.resources[k] = after;
    gained[k] = after - before;
    s.stats.produced[k] += gained[k];
  }
  s.simTime += dt;
  return gained;
}
