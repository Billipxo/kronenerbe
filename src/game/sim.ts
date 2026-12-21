import {
  BUILDINGS, classOfLevel, COPY_GROWTH, COST_GROWTH, FOOD_PER_CITIZEN, GOLD_PER_CITIZEN, NOISE_PENALTY, PROD_GROWTH,
  PRODUCTION_ORDER, storageCap,
} from './buildings';
import type { BuildingDef } from './buildings';
import { blockOf, generateWorld, isOwned, landBuyable, landCostBase, landTimeBase, START_OFFSET, startBlocks, WORLD_SIZE } from './land';
import { CASTLE_POS, NEIGHBORS4, WELL_POS } from './map';
import { checkQuests, initialQuests } from './quests';
import { brake, defaultFormation, FIRST_CAMP_AT, newArmy, newHero, trainTroops, unlockHeroes, updateThreat } from './military';
import { HEAT_WOOD, pickBiome, pickFaction, seasonAt, WINTER_FOOD, worldClock } from './world';
import { BRANCH_PATH, RESEARCH, RESEARCH_CASTLE_LEVEL, researchById } from './research';
import type { Branch } from './research';
import { decayMarket, gainMastery, hasMarket, masteryLevel, pickCursed, updateCaravans } from './paths';
import type { Effect } from './research';
import { allEffects, factor } from './effects';
import { emptyResources, NEEDS, RESOURCES } from './types';
import type { Building, BuildingType, CitizenClass, Cost, GameState, Meta, Need, Path, Resource, ResourceMap, Tile } from './types';
import { makeHeirs, maxLives, newMeta } from './dynasty';
import { FIRST_EVENT_AT, updateEvents } from './events';
import { updateJourneys } from './adventure';
import { checkAchievements } from './feats';

export const SAVE_VERSION = 6;
/** Fester Takt der Simulation im laufenden Spiel (Sekunden). */
export const TICK = 0.25;
/** Berater handeln alle so viele Sekunden. */
export const ADVISOR_INTERVAL = 30;

export function newGame(seed: number, now: number, meta: Meta = newMeta()): GameState {
  const o = START_OFFSET;
  const world = { biome: pickBiome(seed, meta.dynasty), faction: pickFaction(seed, meta.dynasty) };
  return {
    version: SAVE_VERSION,
    seed,
    size: WORLD_SIZE,
    tiles: generateWorld(seed, world.biome),
    owned: startBlocks(),
    buildings: [
      { id: 1, type: 'castle', x: CASTLE_POS.x + o, y: CASTLE_POS.y + o, level: 1 },
      { id: 2, type: 'well', x: WELL_POS.x + o, y: WELL_POS.y + o, level: 1 },
    ],
    nextId: 3,
    resources: { ...emptyResources(), wood: 40, stone: 10, gold: 20, fish: 40 },
    simTime: 0,
    lastSeen: now,
    createdAt: now,
    seenHints: [],
    settings: { sound: true, music: true },
    stats: { built: 0, upgrades: 0, produced: emptyResources(), landBought: 0, questsDone: 0, battlesWon: 0, battlesLost: 0, trained: 0 },
    settlement: 1,
    happy: { food: 1, water: 1, safety: 1, fun: 1 },
    research: { done: [], current: null },
    expedition: null,
    quests: initialQuests(),
    advisors: { builder: { on: false, priority: ['house', 'farm', 'woodcutter', 'mill', 'bakery', 'fisher', 'quarry'] }, scribe: { on: false }, timer: 0 },
    ...militaryStart(),
    ...dynastyStart(meta, seed),
    ...pathStart(seed, startBlocks()),
    world,
    challenges: [],
    ...adventureStart(),
  };
}

/** Startwerte für Expeditionen, Artefakte, Feste und Turniere (auch für die Migration). */
export function adventureStart() {
  return {
    journeys: [], journeyCounter: 0, finds: [], artifacts: [], maps: 0, festNext: 0,
    tourney: { next: 0, wins: 0, fame: 0 },
  };
}

/** Startwerte der Spielwege (auch für die Migration). */
export function pathStart(seed: number, owned: number[]) {
  return {
    mastery: { builder: 0, general: 0, merchant: 0, mage: 0 },
    caravans: [],
    cursed: pickCursed(seed, owned),
    purified: [],
    market: {},
  };
}

/** Startwerte für Dynastie, Segen und Ereignisse (auch für die Migration). */
export function dynastyStart(meta: Meta, seed: number) {
  return {
    meta,
    heir: null,
    heirChoices: makeHeirs(meta, seed),
    blessings: [],
    blessingOffers: [],
    rerolls: 0,
    activeTime: 0,
    event: null,
    eventAt: FIRST_EVENT_AT,
    eventCounter: 0,
    buffs: [],
    ended: null,
  };
}

/** Startwerte für Truppen und Kämpfe (auch für die Migration alter Spielstände). */
export function militaryStart() {
  return {
    army: newArmy(),
    training: {},
    heroes: [newHero('konrad')],
    items: [],
    nextItemId: 1,
    forge: { weapons: 0, armor: 0, crafted: 0 },
    camps: [],
    threat: { nextAt: FIRST_CAMP_AT, counter: 0, offlineSpawned: false, boss: false },
    lives: 3,
    formation: defaultFormation(),
    formations: [null, null, null],
  };
}

/* ---------------- Abfragen ---------------- */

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

function effects(s: GameState): Effect[] {
  return allEffects(s);
}

export function hasAdvisor(s: GameState, id: 'builder' | 'scribe'): boolean {
  return effects(s).some((e) => e.kind === 'advisor' && e.id === id);
}

function effectPct(s: GameState, pred: (e: Effect) => number): number {
  return effects(s).reduce((a, e) => a + pred(e), 0);
}

export function cap(s: GameState): number {
  const storage = s.buildings.reduce((a, b) => a + (BUILDINGS[b.type].storage ?? 0) * b.level, 0);
  const research = effectPct(s, (e) => (e.kind === 'storage' ? e.pct : 0)) / 100;
  return Math.floor(storageCap(castleLevel(s)) * (1 + storage + research));
}

export function housingOf(b: Building): number {
  const d = BUILDINGS[b.type];
  if (!d.housing) return 0;
  return d.housing + (d.housingPerLevel ?? 0) * (b.level - 1);
}

export function classOf(b: Building): CitizenClass {
  return b.type === 'castle' ? 'peasant' : classOfLevel(b.level);
}

export function citizens(s: GameState): number {
  return s.buildings.reduce((n, b) => n + housingOf(b), 0);
}

export function citizensByClass(s: GameState): Record<CitizenClass, number> {
  const out = { peasant: 0, craftsman: 0, noble: 0 };
  for (const b of s.buildings) out[classOf(b)] += housingOf(b);
  return out;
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

/* ---------------- Bedürfnisse ---------------- */

/** Welche Bedürfnisse zählen gerade? Neue kommen mit dem Wachstum dazu. */
export function activeNeeds(s: GameState): Need[] {
  const out: Need[] = ['food', 'water'];
  if (citizens(s) >= 30 || s.settlement >= 2) out.push('safety');
  if (s.settlement >= 2 || citizensByClass(s).craftsman >= 20) out.push('fun');
  return out;
}

/** Zufriedenheit 0..1: Mittel der aktiven Bedürfnisse. */
export function satisfaction(s: GameState): number {
  const act = activeNeeds(s);
  return act.reduce((a, n) => a + s.happy[n], 0) / act.length;
}

/** Faktor auf Produktion und Steuern: 80 % bis 120 %. */
export function happyFactor(s: GameState): number {
  const bonus = effectPct(s, (e) => (e.kind === 'happy' ? e.pct : 0)) / 100;
  return Math.max(0.5, 0.8 + 0.4 * (satisfaction(s) + bonus));
}

/** Ist dieses Haus von einem Gebäude versorgt, das das Bedürfnis erfüllt? */
export function covered(s: GameState, house: Building, need: Need): boolean {
  return s.buildings.some((b) => {
    const sv = BUILDINGS[b.type].serves;
    return sv?.need === need && Math.max(Math.abs(b.x - house.x), Math.abs(b.y - house.y)) <= sv.radius;
  });
}

/** Anteil der Bürger, deren Haus versorgt ist. */
function coverage(s: GameState, need: Need): number {
  let all = 0, ok = 0;
  for (const b of s.buildings) {
    if (b.type !== 'house') continue;
    const n = housingOf(b);
    all += n;
    if (covered(s, b, need)) ok += n;
  }
  return all === 0 ? 1 : ok / all;
}

/** Was fehlt einem Haus für den Aufstieg auf die nächste Stufe? */
export function ascentMissing(s: GameState, b: Building): Need[] {
  if (b.type !== 'house') return [];
  const next = b.level + 1;
  const missing: Need[] = [];
  if (next >= 3) {
    if (s.happy.food < 0.8) missing.push('food');
    if (!covered(s, b, 'water')) missing.push('water');
    if (!covered(s, b, 'safety')) missing.push('safety');
  }
  if (next >= 5 && !covered(s, b, 'fun')) missing.push('fun');
  return missing;
}

/* ---------------- Produktion ---------------- */

export interface BonusPart {
  label: string;
  pct: number;
}

/** Nachbarschaftsboni eines Gebäudes, aufgeschlüsselt (8 Nachbarfelder). */
export function neighborBonusParts(s: GameState, type: BuildingType, x: number, y: number): BonusPart[] {
  const d = BUILDINGS[type];
  const parts: BonusPart[] = [];
  for (const rule of d.neighborBonus ?? []) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (rule.terrain && tileAt(s, x + dx, y + dy)?.terrain === rule.terrain) n++;
        if (rule.type && buildingAt(s, x + dx, y + dy)?.type === rule.type) n++;
      }
    const pct = Math.min(rule.max, n * rule.pct);
    if (pct > 0) parts.push({ label: rule.type ?? rule.terrain!, pct });
  }
  if (type === 'house') {
    let noisy = false;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nb = (dx || dy) && buildingAt(s, x + dx, y + dy);
        if (nb && BUILDINGS[nb.type].noisy) noisy = true;
      }
    if (noisy) parts.push({ label: 'noise', pct: -NOISE_PENALTY * 100 });
  }
  return parts;
}

export function neighborBonus(s: GameState, type: BuildingType, x: number, y: number): number {
  return neighborBonusParts(s, type, x, y).reduce((a, p) => a + p.pct, 0) / 100;
}

function researchProd(s: GameState, type: BuildingType): number {
  return effectPct(s, (e) => (e.kind === 'prod' && e.types.includes(type) ? e.pct : e.kind === 'prodAll' && type !== 'castle' ? e.pct : 0)) / 100;
}

function levelFactor(b: Building) {
  return PROD_GROWTH ** (b.level - 1);
}

/** Produktion je Sekunde bei vollem Nachschub, mit allen Boni. */
export function outputRate(s: GameState, b: Building, res: Resource, offline = false): number {
  const d = BUILDINGS[b.type];
  const p = d.produces?.find((q) => q.res === res);
  if (!p) return 0;
  let r = p.perSec * levelFactor(b);
  if (d.terrainBonus && tileAt(s, b.x, b.y)?.terrain === d.terrainBonus.terrain) r *= d.terrainBonus.factor;
  r *= 1 + neighborBonus(s, b.type, b.x, b.y) + researchProd(s, b.type);
  if (d.workers > 0) r *= workRatio(s);
  if (b.type !== 'castle') r *= happyFactor(s);
  // Wartende Gegnerlager bremsen die Arbeit, aber nie in der Offline-Nachrechnung.
  if (!offline && b.type !== 'castle') r *= 1 - brake(s);
  // Gereinigtes Land ist voller Magie
  if (b.type === 'magetower' && s.purified?.includes(blockOf(b.x, b.y))) r *= PURIFIED_BONUS;
  return r;
}

export const PURIFIED_BONUS = 1.5;

export function inputRate(s: GameState, b: Building, res: Resource, offline = false): number {
  const d = BUILDINGS[b.type];
  const c = d.consumes?.find((q) => q.res === res);
  if (!c) return 0;
  return c.perSec * levelFactor(b) * (d.workers > 0 ? workRatio(s) : 1) * happyFactor(s) * (offline ? 1 : 1 - brake(s));
}

/** Steuern eines Hauses (oder der Burg) pro Sekunde. */
export function taxRate(s: GameState, b: Building): number {
  const n = housingOf(b);
  if (!n) return 0;
  let r = n * GOLD_PER_CITIZEN[classOf(b)];
  if (b.type === 'house') r *= 1 + neighborBonus(s, 'house', b.x, b.y);
  r *= 1 + effectPct(s, (e) => (e.kind === 'gold' ? e.pct : 0)) / 100;
  return r * happyFactor(s);
}

export function foodDemand(s: GameState): number {
  return citizens(s) * FOOD_PER_CITIZEN * (winterNow(s) ? WINTER_FOOD : 1);
}

/** Winter mit Wirkung (in Tests mit abgeschalteter Weltuhr nie). */
export const winterNow = (s: GameState) => worldClock.on && seasonAt(s) === 'winter';
/** Holz zum Heizen je Sekunde (nur im Winter). */
export const heatDemand = (s: GameState) => (winterNow(s) ? citizens(s) * HEAT_WOOD : 0);

/** Grobe Raten für die Anzeige (ohne Nachschub-Engpässe). */
export function productionRates(s: GameState): ResourceMap {
  const r = emptyResources();
  for (const b of s.buildings) {
    const d = BUILDINGS[b.type];
    const f = lastRun.get(b.id) ?? 1;
    for (const p of d.produces ?? []) r[p.res] += outputRate(s, b, p.res) * f;
    for (const c of d.consumes ?? []) r[c.res] -= inputRate(s, b, c.res) * f;
    r.gold += taxRate(s, b);
  }
  // Essen: erst Fisch, dann Brot (Handwerker und Adlige wollen Brot)
  const plan = foodPlan(s, 1, s.resources.fish + 1e9, s.resources.bread + 1e9);
  r.fish -= plan.fish;
  r.bread -= plan.bread;
  r.wood -= heatDemand(s);
  return r;
}

/** Wie stark ein Gebäude im letzten Takt arbeiten konnte (0..1), für die Anzeige. */
export const lastRun = new Map<number, number>();

function foodPlan(s: GameState, dt: number, fish: number, bread: number) {
  const cls = citizensByClass(s);
  const per = FOOD_PER_CITIZEN * (winterNow(s) ? WINTER_FOOD : 1);
  const needBread = (cls.craftsman + cls.noble) * per * dt;
  const needAny = cls.peasant * per * dt;
  const b1 = Math.min(bread, needBread);
  const f1 = Math.min(fish, needAny);
  const b2 = Math.min(bread - b1, needAny - f1);
  const want = needBread + needAny;
  return { fish: f1, bread: b1 + b2, met: want > 0 ? (b1 + f1 + b2) / want : 1 };
}

/* ---------------- Kosten und Aktionen ---------------- */

function scaleCost(c: Cost, f: number): Cost {
  const out: Cost = {};
  for (const k of RESOURCES) if (c[k]) out[k] = Math.ceil(c[k]! * f);
  return out;
}

export function buildCost(s: GameState, type: BuildingType): Cost {
  const count = s.buildings.filter((b) => b.type === type).length;
  let f = (BUILDINGS[type].copyGrowth ?? COPY_GROWTH) ** count;
  if (type === 'house') f *= 1 - effectPct(s, (e) => (e.kind === 'cost' && e.target === 'house' ? e.pct : 0)) / 100;
  f *= 1 - effectPct(s, (e) => (e.kind === 'build' ? e.pct : 0)) / 100;
  return scaleCost(BUILDINGS[type].cost, Math.max(0.2, f));
}

export function upgradeCost(b: Building, s?: GameState): Cost {
  const d = BUILDINGS[b.type];
  if (d.levelCosts) return d.levelCosts[b.level - 1] ?? {};
  let f = COST_GROWTH ** (b.level - 1);
  if (s) f *= 1 - effectPct(s, (e) => (e.kind === 'cost' && e.target === 'upgrade' ? e.pct : 0)) / 100;
  return scaleCost(d.upgradeCost, f);
}

export function canAfford(s: GameState, c: Cost): boolean {
  return RESOURCES.every((k) => (c[k] ?? 0) <= s.resources[k] + 1e-9);
}

export function pay(s: GameState, c: Cost) {
  for (const k of RESOURCES) s.resources[k] -= c[k] ?? 0;
}

export function give(s: GameState, c: Cost) {
  for (const k of RESOURCES) s.resources[k] += c[k] ?? 0;
}

export type LockReason =
  | { craftsmen: number } | { settlement: number } | { castle: number } | { path: Path; level: number } | { unique: true } | null;

export function lockedBy(s: GameState, type: BuildingType): LockReason {
  const d = BUILDINGS[type];
  if (d.unique && s.buildings.some((b) => b.type === type)) return { unique: true };
  const u = d.unlock;
  if (!u) return null;
  if (u.path && masteryLevel(s, u.path) < (u.level ?? 1)) return { path: u.path, level: u.level ?? 1 };
  if (u.castle && castleLevel(s) < u.castle) return { castle: u.castle };
  if (u.settlement && s.settlement < u.settlement) return { settlement: u.settlement };
  if (u.craftsmen && citizensByClass(s).craftsman < u.craftsmen) return { craftsmen: u.craftsmen };
  return null;
}

/** Wie viel Meisterschaft Bauen und Ausbauen bringen (Baumeister: Wohnen, Versorgung, Türme, Wunder). */
function buildMastery(s: GameState, type: BuildingType, level: number) {
  const d = BUILDINGS[type];
  if (d.wonder) gainMastery(s, 'builder', 60 * level);
  else if (type === 'house' || d.category === 'service' || type === 'tower') gainMastery(s, 'builder', 1 + level);
  else if (type === 'market') gainMastery(s, 'merchant', 10 * level);
  else if (type === 'magetower') gainMastery(s, 'mage', 10 * level);
  else if (d.category === 'military' || type === 'warschool' || type === 'herohall') gainMastery(s, 'general', 4 * level);
  else gainMastery(s, 'builder', level / 2);
}

export type PlaceProblem = 'occupied' | 'terrain' | 'neighbor' | 'outside' | 'locked' | 'unowned' | null;

/** Darf dieses Gebäude hier stehen? (Rohstoffe werden nicht geprüft.) */
export function placeProblem(s: GameState, type: BuildingType, x: number, y: number): PlaceProblem {
  const t = tileAt(s, x, y);
  if (!t) return 'outside';
  if (!isOwned(s, x, y)) return 'unowned';
  if (buildingAt(s, x, y)) return 'occupied';
  const d: BuildingDef = BUILDINGS[type];
  if (!d.terrain.includes(t.terrain)) return 'terrain';
  if (d.needsNeighbor && !NEIGHBORS4.some(([dx, dy]) => tileAt(s, x + dx, y + dy)?.terrain === d.needsNeighbor)) return 'neighbor';
  if (lockedBy(s, type)) return 'locked';
  return null;
}

export type ActionResult = { ok: true; building?: Building } | { ok: false; reason: string };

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
  buildMastery(s, type, 1);
  return { ok: true, building: b };
}

/** Höchste erlaubte Stufe: normale Gebäude höchstens so hoch wie die Burg. */
export function levelLimit(s: GameState, b: Building): number {
  const d = BUILDINGS[b.type];
  const max = d.maxLevel;
  // Wunderbauten: jede Stufe braucht eine größere Burg (Stufe 1 ab Burg 3)
  if (d.wonder) return Math.min(max, castleLevel(s) - 2);
  return b.type === 'castle' ? max : Math.min(max, castleLevel(s));
}

export function upgradeProblem(s: GameState, b: Building): string | null {
  if (b.level >= BUILDINGS[b.type].maxLevel) return 'max';
  if (b.level >= levelLimit(s, b)) return 'castle';
  if (ascentMissing(s, b).length) return 'needs';
  if (!canAfford(s, upgradeCost(b, s))) return 'money';
  return null;
}

export function upgrade(s: GameState, id: number): ActionResult {
  const b = s.buildings.find((x) => x.id === id);
  if (!b) return { ok: false, reason: 'missing' };
  const p = upgradeProblem(s, b);
  if (p) return { ok: false, reason: p };
  pay(s, upgradeCost(b, s));
  b.level++;
  s.stats.upgrades++;
  buildMastery(s, b.type, b.level);
  // Der vollendete Dom gibt der Burg ein Leben zurück
  if (b.type === 'cathedral' && b.level === BUILDINGS.cathedral.maxLevel) s.lives = Math.min(maxLives(s), s.lives + 1);
  return { ok: true, building: b };
}

/* ---------------- Forschung ---------------- */

export function researchAvailable(s: GameState): boolean {
  return castleLevel(s) >= RESEARCH_CASTLE_LEVEL;
}

/** Handel braucht einen Markt, Magie einen Magierturm. */
export function branchOpen(s: GameState, br: Branch): boolean {
  if (br === 'trade') return hasMarket(s);
  if (br === 'magic') return s.buildings.some((b) => b.type === 'magetower');
  return true;
}

export function researchProblem(s: GameState, id: string): string | null {
  const r = researchById(id);
  if (!r) return 'missing';
  if (!researchAvailable(s)) return 'castle';
  if (!branchOpen(s, r.branch)) return 'branch';
  if (s.research.done.includes(id)) return 'done';
  if (s.research.current) return 'busy';
  if (r.requires && !s.research.done.includes(r.requires)) return 'requires';
  if (!canAfford(s, r.cost)) return 'money';
  return null;
}

export function startResearch(s: GameState, id: string): ActionResult {
  const p = researchProblem(s, id);
  if (p) return { ok: false, reason: p };
  const r = researchById(id);
  pay(s, r.cost);
  s.research.current = { id, endsAt: s.simTime + r.time / factor(s, 'research') };
  return { ok: true };
}

/* ---------------- Land ---------------- */

export function landCost(s: GameState): Cost {
  if (s.maps > 0) return {};
  const c = landCostBase(s.owned.length - startBlocks().length);
  const off = effectPct(s, (e) => (e.kind === 'cost' && e.target === 'land' ? e.pct : 0)) / 100;
  return scaleCost(c, 1 - off);
}

export function landTime(s: GameState): number {
  const t = landTimeBase(s.owned.length - startBlocks().length);
  return Math.round(t * (1 - effectPct(s, (e) => (e.kind === 'settlers' ? e.pct : 0)) / 100));
}

export function landProblem(s: GameState, block: number): string | null {
  const r = landBuyable(s, block);
  if (r) return r;
  if (s.expedition) return 'busy';
  if (s.camps.some((c) => c.block === block)) return 'camp';
  if (s.cursed.includes(block)) return 'cursed';
  if (!canAfford(s, landCost(s))) return 'money';
  return null;
}

export function sendSettlers(s: GameState, block: number): ActionResult {
  const p = landProblem(s, block);
  if (p) return { ok: false, reason: p };
  if (s.maps > 0) s.maps--;
  else pay(s, landCost(s));
  s.expedition = { block, endsAt: s.simTime + landTime(s) };
  return { ok: true };
}

/* ---------------- Siedlungsstufe ---------------- */

export const SETTLEMENT_GOALS = [
  null,
  null,
  { citizens: 80, castle: 3, craftsmen: 20, nobles: 0 },
  { citizens: 250, castle: 5, craftsmen: 60, nobles: 30 },
] as const;

export function settlementProgress(s: GameState) {
  const goal = SETTLEMENT_GOALS[s.settlement + 1];
  if (!goal) return null;
  const cls = citizensByClass(s);
  return {
    level: s.settlement + 1,
    parts: [
      { key: 'citizens', have: citizens(s), need: goal.citizens },
      { key: 'castle', have: castleLevel(s), need: goal.castle },
      { key: 'craftsmen', have: cls.craftsman, need: goal.craftsmen },
      ...(goal.nobles ? [{ key: 'nobles', have: cls.noble, need: goal.nobles }] : []),
    ],
  };
}

/* ---------------- Berater ---------------- */

/** Baumeister-Berater: baut nach Prioritätenliste aus, lässt aber eine Reserve im Lager. */
function builderAdvisor(s: GameState) {
  const reserve = cap(s) * 0.2;
  for (const type of s.advisors.builder.priority) {
    const list = s.buildings.filter((b) => b.type === type).sort((a, b) => a.level - b.level);
    for (const b of list) {
      if (b.level >= levelLimit(s, b) || ascentMissing(s, b).length) continue;
      const c = upgradeCost(b, s);
      if (RESOURCES.every((k) => !c[k] || s.resources[k] - c[k]! >= reserve)) {
        upgrade(s, b.id);
        return;
      }
    }
  }
}

/* ---------------- Takt ---------------- */

/** Ereignisse eines Schritts, z. B. für Meldungen in der Oberfläche. */
export interface StepEvents {
  research?: string;
  land?: number;
  settlement?: number;
  questsReady?: boolean;
  autoUpgrades?: number;
  autoClaims?: number;
  camp?: number;
  hero?: string;
  boss?: number;
  event?: string;
  /** Gold aus heimgekehrten Karawanen. */
  caravanGold?: number;
  /** Heimgekehrte Expeditionen. */
  journeys?: number;
  /** Neue Erfolge. */
  achievements?: string[];
}

/**
 * Ein Simulationsschritt über dt Sekunden. Wird im Spiel im festen Takt und
 * in der Offline-Nachrechnung mit großen Schritten aufgerufen.
 * Offline (offline = true) passiert nur Gutes: Die Zufriedenheit sinkt nie.
 */
export function step(s: GameState, dt: number, offline = false, ev: StepEvents = {}): ResourceMap {
  if (s.ended) return emptyResources();
  const before = { ...s.resources };
  const limit = cap(s);
  // Produktion entlang der Ketten
  const order = [...s.buildings].sort((a, b) => PRODUCTION_ORDER.indexOf(a.type) - PRODUCTION_ORDER.indexOf(b.type));
  for (const b of order) {
    const d = BUILDINGS[b.type];
    if (!d.produces) continue;
    let f = 1;
    for (const c of d.consumes ?? []) {
      const need = inputRate(s, b, c.res, offline) * dt;
      if (need > 0) f = Math.min(f, s.resources[c.res] / need);
    }
    // Volles Lager: nichts mehr herstellen und nichts verbrauchen
    for (const p of d.produces) {
      const out = outputRate(s, b, p.res, offline) * dt;
      if (out > 0) f = Math.min(f, Math.max(0, limit - s.resources[p.res]) / out);
    }
    f = Math.max(0, Math.min(1, f));
    lastRun.set(b.id, f);
    for (const c of d.consumes ?? []) s.resources[c.res] = Math.max(0, s.resources[c.res] - inputRate(s, b, c.res, offline) * dt * f);
    for (const p of d.produces) s.resources[p.res] += outputRate(s, b, p.res, offline) * dt * f;
  }
  // Ausbildung (läuft auch offline)
  trainTroops(s, dt);
  // Steuern
  let tax = 0;
  for (const b of s.buildings) tax += taxRate(s, b);
  if (s.resources.gold < limit) s.resources.gold = Math.min(limit, s.resources.gold + tax * dt);

  // Essen (offline essen die Bürger nichts vom Vorrat: niemand verliert etwas, während er weg ist)
  const plan = foodPlan(s, dt, s.resources.fish, s.resources.bread);
  // Im Winter wird geheizt; fehlt Holz, frieren die Bürger (zählt beim Essen mit)
  const heat = heatDemand(s) * dt;
  const warm = heat > 0 ? Math.min(1, s.resources.wood / heat) : 1;
  if (!offline) {
    s.resources.fish -= plan.fish;
    s.resources.bread -= plan.bread;
    s.resources.wood = Math.max(0, s.resources.wood - heat);
  }

  // Bedürfnisse: online gleiten sie langsam, offline sinken sie nie
  const target: Record<Need, number> = { food: plan.met * (0.75 + 0.25 * warm), water: coverage(s, 'water'), safety: coverage(s, 'safety'), fun: coverage(s, 'fun') };
  const k = Math.min(1, dt / 30);
  for (const n of NEEDS) {
    const next = n === 'food' ? s.happy.food + (target.food - s.happy.food) * k : target[n];
    s.happy[n] = offline ? Math.max(s.happy[n], next) : next;
  }

  for (const r of RESOURCES) {
    const g = s.resources[r] - before[r];
    if (g > 0) s.stats.produced[r] += g;
  }
  // Mana herstellen lehrt etwas Magie
  const manaMade = s.resources.mana - before.mana;
  if (manaMade > 0) gainMastery(s, 'mage', manaMade / 15);
  s.simTime += dt;
  // Markt und Karawanen (auch offline)
  decayMarket(s, dt);
  if (s.caravans.length) {
    const g = updateCaravans(s, limit);
    if (g) ev.caravanGold = (ev.caravanGold ?? 0) + g;
  }

  // Forschung
  const cur = s.research.current;
  if (cur && s.simTime >= cur.endsAt) {
    s.research.done.push(cur.id);
    s.research.current = null;
    ev.research = cur.id;
    gainMastery(s, BRANCH_PATH[researchById(cur.id).branch], 20);
  }
  // Siedler
  const ex = s.expedition;
  if (ex && s.simTime >= ex.endsAt) {
    if (!s.owned.includes(ex.block)) s.owned.push(ex.block);
    s.stats.landBought++;
    gainMastery(s, 'builder', 10);
    s.expedition = null;
    ev.land = ex.block;
  }
  // Siedlungsstufe (steigt nur)
  const prog = settlementProgress(s);
  if (prog && prog.parts.every((p) => p.have >= p.need)) {
    s.settlement = prog.level;
    ev.settlement = prog.level;
  }
  // Helden und Gegnerlager
  unlockHeroes(s, ev);
  updateJourneys(s, ev);
  // Erfolge alle paar Sekunden prüfen
  if (Math.floor(s.simTime / 5) !== Math.floor((s.simTime - dt) / 5)) {
    const got = checkAchievements(s);
    if (got.length) ev.achievements = [...(ev.achievements ?? []), ...got];
  }
  updateThreat(s, offline, ev);
  updateEvents(s, dt, offline, ev);
  if (s.buffs.length && s.buffs[0].until <= s.simTime) s.buffs = s.buffs.filter((b) => b.until > s.simTime);
  // Aufträge
  checkQuests(s, ev);
  // Berater
  s.advisors.timer += dt;
  if (s.advisors.timer >= ADVISOR_INTERVAL) {
    s.advisors.timer %= ADVISOR_INTERVAL;
    if (s.advisors.builder.on && hasAdvisor(s, 'builder')) {
      const n = s.stats.upgrades;
      builderAdvisor(s);
      if (s.stats.upgrades > n) ev.autoUpgrades = (ev.autoUpgrades ?? 0) + 1;
    }
  }
  const gained = emptyResources();
  for (const r of RESOURCES) gained[r] = s.resources[r] - before[r];
  return gained;
}

export { blockOf, RESEARCH };
