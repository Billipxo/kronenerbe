/**
 * Etappe 6: Expeditionen, Artefakte mit Sammlung, Feste und Ritterturniere.
 * Reine Spiellogik. Expeditionen laufen auch offline weiter (sie bringen nur Gutes).
 */
import { eventScale } from './events';
import { frontierBlocks } from './land';
import { giveHeroXp, heroReady, makeItem, scoutLevel } from './military';
import type { Effect } from './research';
import { hash, mulberry32 } from './rng';
import { canAfford, cap, castleLevel, pay } from './sim';
import type { StepEvents } from './sim';
import { RESOURCES } from './types';
import type { Cost, GameState, HeroId, Item, Resource } from './types';
import { seasonAt } from './world';
import type { Season } from './world';

const M = 60, H = 3600;

/* ---------------- Artefakte ---------------- */

export interface ArtifactDef { id: string; set: string; effect: Effect }
export interface ArtifactSet { id: string; bonus: Effect }

/** Zwölf Artefakte in vier Sätzen zu je drei. */
export const ARTIFACTS: ArtifactDef[] = [
  { id: 'crown', set: 'royal', effect: { kind: 'gold', pct: 10 } },
  { id: 'scepter', set: 'royal', effect: { kind: 'happy', pct: 5 } },
  { id: 'seal', set: 'royal', effect: { kind: 'trade', pct: 10 } },
  { id: 'fang', set: 'war', effect: { kind: 'army', stat: 'atk', pct: 6 } },
  { id: 'shield', set: 'war', effect: { kind: 'army', stat: 'hp', pct: 6 } },
  { id: 'horn', set: 'war', effect: { kind: 'army', stat: 'train', pct: 20 } },
  { id: 'sickle', set: 'nature', effect: { kind: 'prod', types: ['farm'], pct: 15 } },
  { id: 'amber', set: 'nature', effect: { kind: 'prod', types: ['fisher'], pct: 15 } },
  { id: 'acorn', set: 'nature', effect: { kind: 'prod', types: ['woodcutter'], pct: 15 } },
  { id: 'moonstone', set: 'arcane', effect: { kind: 'spell', pct: 15 } },
  { id: 'starmap', set: 'arcane', effect: { kind: 'research', pct: 15 } },
  { id: 'rune', set: 'arcane', effect: { kind: 'prodAll', pct: 3 } },
];
/** Vollständige Sätze in der Sammlung geben kleine Boni für alle künftigen Dynastien. */
export const ARTIFACT_SETS: ArtifactSet[] = [
  { id: 'royal', bonus: { kind: 'gold', pct: 5 } },
  { id: 'war', bonus: { kind: 'army', stat: 'atk', pct: 3 } },
  { id: 'nature', bonus: { kind: 'prodAll', pct: 3 } },
  { id: 'arcane', bonus: { kind: 'research', pct: 8 } },
];
export const artifactById = (id: string) => ARTIFACTS.find((a) => a.id === id);

export function completeSets(collection: string[]): string[] {
  return ARTIFACT_SETS.filter((set) => ARTIFACTS.filter((a) => a.set === set.id).every((a) => collection.includes(a.id))).map((x) => x.id);
}

/** Wirkungen der Artefakte dieses Runs und der vollständigen Sätze. */
export function artifactEffects(s: GameState): Effect[] {
  const out: Effect[] = [];
  for (const id of s.artifacts ?? []) {
    const a = artifactById(id);
    if (a) out.push(a.effect);
  }
  for (const id of completeSets(s.meta?.collection ?? [])) out.push(ARTIFACT_SETS.find((x) => x.id === id)!.bonus);
  return out;
}

/** Ein Artefakt finden, das in diesem Run noch fehlt. Bevorzugt eines, das noch nicht in der Sammlung ist. */
export function findArtifact(s: GameState, rnd: () => number): string | null {
  const free = ARTIFACTS.filter((a) => !s.artifacts.includes(a.id));
  if (!free.length) return null;
  const fresh = free.filter((a) => !s.meta.collection.includes(a.id));
  const pool = fresh.length && rnd() < 0.6 ? fresh : free;
  const a = pool[Math.floor(rnd() * pool.length)];
  s.artifacts.push(a.id);
  if (!s.meta.collection.includes(a.id)) s.meta.collection.push(a.id);
  return a.id;
}

/* ---------------- Expeditionen ---------------- */

export interface JourneyDef {
  id: string;
  time: number;
  cost: Cost;
  gain: Cost;
  item: number;
  artifact: number;
  /** Chance auf eine Karte zu neuem Land. */
  map: number;
  castle: number;
}

export const JOURNEYS: JourneyDef[] = [
  { id: 'grove', time: 15 * M, cost: { fish: 15 }, gain: { wood: 45, fish: 30 }, item: 0, artifact: 0.03, map: 0, castle: 1 },
  { id: 'ruins', time: 1 * H, cost: { fish: 30, gold: 20 }, gain: { gold: 70, stone: 50 }, item: 0.35, artifact: 0.15, map: 0, castle: 1 },
  { id: 'peaks', time: 3 * H, cost: { fish: 60, gold: 40 }, gain: { ore: 70, iron: 15, gold: 80 }, item: 0.5, artifact: 0.3, map: 0.2, castle: 2 },
  { id: 'unknown', time: 8 * H, cost: { fish: 100, gold: 80 }, gain: { gold: 150, wood: 100, stone: 100 }, item: 0.5, artifact: 0.6, map: 0.8, castle: 2 },
];
export const journeyById = (id: string) => JOURNEYS.find((j) => j.id === id);

export interface Journey { id: number; dest: string; party: 'scout' | HeroId; endsAt: number; seed: number; scale: number }
export interface Find { dest: string; party: 'scout' | HeroId; gain: Cost; item: Item | null; artifact: string | null; map: boolean; xp: number }

/** Helden bringen mehr mit. */
export const HERO_BONUS = 1.5;

const scaleCost = (c: Cost, f: number): Cost => {
  const out: Cost = {};
  for (const k of RESOURCES) if (c[k]) out[k] = Math.round(c[k]! * f);
  return out;
};

export const journeyCost = (s: GameState, d: JourneyDef) => scaleCost(d.cost, eventScale(s));

/** Kundschafter-Trupps: einer mit Kundschafterposten, zwei ab Stufe 3. */
export const scoutSlots = (s: GameState) => (scoutLevel(s) <= 0 ? 0 : scoutLevel(s) >= 3 ? 2 : 1);
export const heroAway = (s: GameState, id: HeroId) => (s.journeys ?? []).some((j) => j.party === id);

export function journeyProblem(s: GameState, dest: string, party: 'scout' | HeroId): string | null {
  const d = journeyById(dest);
  if (!d) return 'unknown';
  if (castleLevel(s) < d.castle) return 'castle';
  if (party === 'scout') {
    if (scoutSlots(s) === 0) return 'noScout';
    if (s.journeys.filter((j) => j.party === 'scout').length >= scoutSlots(s)) return 'busy';
  } else {
    const h = s.heroes.find((x) => x.id === party);
    if (!h) return 'unknown';
    if (heroAway(s, party)) return 'away';
    if (!heroReady(s, h)) return 'injured';
  }
  if (!canAfford(s, journeyCost(s, d))) return 'money';
  return null;
}

export function startJourney(s: GameState, dest: string, party: 'scout' | HeroId): boolean {
  if (journeyProblem(s, dest, party)) return false;
  const d = journeyById(dest)!;
  pay(s, journeyCost(s, d));
  s.journeyCounter++;
  s.journeys.push({ id: s.journeyCounter, dest, party, endsAt: s.simTime + d.time, seed: hash(s.seed, 7300, s.journeyCounter), scale: eventScale(s) });
  return true;
}

/** Heimgekehrte Expeditionen auswerten. Auch offline. */
export function updateJourneys(s: GameState, ev: StepEvents) {
  if (!s.journeys?.length) return;
  const limit = cap(s);
  for (const j of [...s.journeys]) {
    if (j.endsAt > s.simTime) continue;
    s.journeys = s.journeys.filter((x) => x !== j);
    const d = journeyById(j.dest);
    if (!d) continue;
    const rnd = mulberry32(j.seed);
    const hero = j.party === 'scout' ? 1 : HERO_BONUS;
    const gain = scaleCost(d.gain, j.scale * hero * (0.8 + rnd() * 0.4));
    for (const k of Object.keys(gain) as Resource[]) s.resources[k] = Math.min(limit, s.resources[k] + gain[k]!);
    const item = rnd() < d.item * hero ? makeItem(s, rnd, j.party === 'scout' ? 0 : 0.1) : null;
    const artifact = rnd() < d.artifact + (j.party === 'scout' ? 0 : 0.1) ? findArtifact(s, rnd) : null;
    const map = rnd() < d.map && frontierBlocks(s).length > 0;
    if (map) s.maps++;
    let xp = 0;
    if (j.party !== 'scout') {
      const h = s.heroes.find((x) => x.id === j.party);
      xp = Math.round(d.time / M / 5);
      if (h) giveHeroXp(h, xp);
    }
    s.finds.unshift({ dest: j.dest, party: j.party, gain, item, artifact, map, xp });
    s.finds.length = Math.min(s.finds.length, 6);
    ev.journeys = (ev.journeys ?? 0) + 1;
  }
}

/* ---------------- Feste ---------------- */

export interface FestivalDef { id: string; season: Season; effects: Effect[] }
export const FESTIVALS: FestivalDef[] = [
  { id: 'mayfest', season: 'spring', effects: [{ kind: 'happy', pct: 10 }, { kind: 'prodAll', pct: 5 }, { kind: 'settlers', pct: 25 }] },
  { id: 'solstice', season: 'summer', effects: [{ kind: 'happy', pct: 10 }, { kind: 'research', pct: 25 }] },
  { id: 'harvestfest', season: 'autumn', effects: [{ kind: 'happy', pct: 10 }, { kind: 'prod', types: ['farm', 'mill', 'bakery'], pct: 20 }] },
  { id: 'wintermarket', season: 'winter', effects: [{ kind: 'happy', pct: 10 }, { kind: 'gold', pct: 15 }] },
];
export const FEST_TIME = 3 * H;
/** Nach dem Beginn eines Fests dauert es 8 Stunden bis zum nächsten. */
export const FEST_GAP = 8 * H;
export const festivalNow = (s: GameState) => FESTIVALS.find((f) => f.season === seasonAt(s))!;
export const festCost = (s: GameState): Cost => scaleCost({ fish: 60, gold: 60 }, eventScale(s));
export const festActive = (s: GameState) => s.buffs.find((b) => b.src.startsWith('fest:') && b.until > s.simTime) ?? null;

export function festProblem(s: GameState): string | null {
  if (festActive(s)) return 'active';
  if (s.simTime < s.festNext) return 'wait';
  if (!canAfford(s, festCost(s))) return 'money';
  return null;
}

export function holdFestival(s: GameState): boolean {
  if (festProblem(s)) return false;
  const f = festivalNow(s);
  pay(s, festCost(s));
  for (const e of f.effects) s.buffs.push({ effect: e, until: s.simTime + FEST_TIME, src: `fest:${f.id}` });
  s.festNext = s.simTime + FEST_GAP;
  return true;
}

/* ---------------- Ritterturniere ---------------- */

export const TOURNEY_GAP = 4 * H;
export const TOURNEY_ROUNDS = 3;
/** Höchstens so viel Ruhm pro Dynastie aus Turnieren. */
export const TOURNEY_FAME_MAX = 10;
/** Punkte je Lauf: 0 daneben, 1 getroffen, 2 genau getroffen. Ab 4 von 6 ist das Turnier gewonnen. */
export const TOURNEY_WIN = 4;

export function tourneyProblem(s: GameState, hero: HeroId): string | null {
  if (s.simTime < s.tourney.next) return 'wait';
  const h = s.heroes.find((x) => x.id === hero);
  if (!h) return 'unknown';
  if (heroAway(s, hero)) return 'away';
  if (!heroReady(s, h)) return 'injured';
  return null;
}

/** Wie gut ein Stoß war: Abstand des Zeigers zur Mitte (0..1, 0 = Mitte). */
export const lanceScore = (dist: number) => (dist <= 0.08 ? 2 : dist <= 0.25 ? 1 : 0);

export interface TourneyResult { score: number; win: boolean; xp: number; gold: number; fame: number }

export function finishTourney(s: GameState, hero: HeroId, points: number[]): TourneyResult | null {
  if (tourneyProblem(s, hero)) return null;
  const score = points.slice(0, TOURNEY_ROUNDS).reduce((a, p) => a + Math.max(0, Math.min(2, Math.round(p))), 0);
  const win = score >= TOURNEY_WIN;
  const xp = 5 + 4 * score;
  const gold = Math.round(15 * score * eventScale(s));
  const fame = win && s.tourney.fame < TOURNEY_FAME_MAX ? 1 : 0;
  giveHeroXp(s.heroes.find((x) => x.id === hero)!, xp);
  s.resources.gold = Math.min(cap(s), s.resources.gold + gold);
  s.tourney.fame += fame;
  if (win) s.tourney.wins++;
  s.tourney.next = s.simTime + TOURNEY_GAP;
  return { score, win, xp, gold, fame };
}
