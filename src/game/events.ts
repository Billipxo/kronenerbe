/**
 * Ereignisse mit Entscheidungen (Etappe 4). Sie kommen nur, während gespielt wird,
 * nie in der Offline-Nachrechnung. Jede Wahl hat Vor- und Nachteile.
 */
import { offerBlessing } from './dynasty';
import type { Effect } from './research';
import { hash, mulberry32 } from './rng';
import { canAfford, cap, castleLevel, pay } from './sim';
import type { StepEvents } from './sim';
import { makeItem, giveHeroXp, heroReady } from './military';
import { RESOURCES } from './types';
import { seasonAt, worldClock } from './world';
import type { Season } from './world';
import type { Cost, GameState, Item, UnitType } from './types';

export interface Outcome {
  cost?: Cost;
  gain?: Cost;
  buffs?: { effect: Effect; min: number }[];
  troops?: { unit: UnitType; n: number };
  loseTroops?: { unit: UnitType; n: number };
  heroXp?: number;
  item?: boolean;
  blessing?: boolean;
  /** Bruchteil der Banditen, die das schwächste Lager verlässt. */
  weaken?: number;
  /** Das nächste Lager kommt früher. */
  campSooner?: boolean;
  fame?: number;
  /** Erfolgschance (0..1); sonst gilt fail. */
  chance?: number;
  fail?: Outcome;
}

export interface EventDef {
  id: string;
  req?: (s: GameState) => boolean;
  /** Nur in dieser Jahreszeit (Etappe 6). */
  season?: Season;
  options: Outcome[];
}

const has = (s: GameState, t: string) => s.buildings.some((b) => b.type === t);
const M = 60;

export const EVENTS: EventDef[] = [
  { id: 'wizard', options: [{ cost: { gold: 60 }, buffs: [{ effect: { kind: 'prodAll', pct: 25 }, min: 30 }] }, {}] },
  { id: 'refugees', options: [{ cost: { fish: 50 }, troops: { unit: 'spear', n: 4 } }, { cost: { fish: 40 }, buffs: [{ effect: { kind: 'prodAll', pct: 15 }, min: 30 }] }, {}] },
  { id: 'ironTrader', req: (s) => castleLevel(s) >= 2, options: [{ cost: { gold: 80 }, gain: { iron: 20 } }, {}] },
  { id: 'storm', options: [{ cost: { wood: 50 } }, { buffs: [{ effect: { kind: 'prodAll', pct: -15 }, min: 20 }] }] },
  { id: 'feast', req: (s) => s.resources.bread >= 1, options: [{ cost: { bread: 40, gold: 40 }, buffs: [{ effect: { kind: 'happy', pct: 12 }, min: 30 }] }, {}] },
  { id: 'knight', req: (s) => s.heroes.some((h) => heroReady(s, h)), options: [{ cost: { gold: 50 }, heroXp: 15 }, { cost: { fish: 30 }, troops: { unit: 'spear', n: 3 } }, {}] },
  { id: 'treasureMap', options: [{ cost: { gold: 40 }, chance: 0.6, item: true, fail: {} }, {}] },
  { id: 'harvest', options: [{ gain: { wheat: 80, fish: 40 } }, { gain: { gold: 70 } }] },
  { id: 'defector', req: (s) => s.camps.some((c) => !c.boss), options: [{ cost: { gold: 50 }, weaken: 0.3 }, {}] },
  { id: 'fire', options: [{ cost: { stone: 40, wood: 30 } }, { buffs: [{ effect: { kind: 'prodAll', pct: -20 }, min: 15 }] }] },
  { id: 'monastery', req: (s) => s.stats.battlesWon >= 1, options: [{ cost: { gold: 100 }, blessing: true }, {}] },
  {
    id: 'wolves', req: (s) => s.army.spear.count >= 2,
    options: [{ loseTroops: { unit: 'spear', n: 2 }, gain: { gold: 60, fish: 40 } }, { buffs: [{ effect: { kind: 'prod', types: ['fisher'], pct: -20 }, min: 30 }] }],
  },
  { id: 'inventor', req: (s) => castleLevel(s) >= 2, options: [{ cost: { gold: 70, wood: 40 }, buffs: [{ effect: { kind: 'research', pct: 50 }, min: 30 }] }, {}] },
  { id: 'taxman', options: [{ cost: { gold: 60 } }, { buffs: [{ effect: { kind: 'happy', pct: -8 }, min: 30 }] }] },
  { id: 'actors', options: [{ cost: { gold: 30 }, buffs: [{ effect: { kind: 'happy', pct: 8 }, min: 30 }] }, {}] },
  { id: 'oreVein', req: (s) => castleLevel(s) >= 2, options: [{ cost: { wood: 60 }, gain: { ore: 60 } }, {}] },
  { id: 'mercenaries', req: (s) => has(s, 'barracks'), options: [{ cost: { gold: 120 }, troops: { unit: 'spear', n: 6 } }, {}] },
  { id: 'fishPlague', options: [{ cost: { bread: 30 } }, { buffs: [{ effect: { kind: 'prod', types: ['fisher'], pct: -30 }, min: 30 }] }] },
  { id: 'wanderSmith', req: (s) => castleLevel(s) >= 2, options: [{ cost: { iron: 15, gold: 60 }, item: true }, {}] },
  { id: 'envoy', req: (s) => s.settlement >= 2, options: [{ cost: { gold: 150 }, fame: 5 }, { campSooner: true }] },
  { id: 'ruin', options: [{ cost: { fish: 40 }, chance: 0.5, gain: { gold: 120 }, fail: {} }, {}] },
  {
    id: 'petition',
    options: [
      { buffs: [{ effect: { kind: 'gold', pct: -20 }, min: 30 }, { effect: { kind: 'happy', pct: 10 }, min: 30 }] },
      { buffs: [{ effect: { kind: 'happy', pct: -5 }, min: 30 }] },
    ],
  },
  { id: 'bear', options: [{ cost: { gold: 20 }, buffs: [{ effect: { kind: 'happy', pct: 5 }, min: 20 }] }, {}] },
  { id: 'woodTrader', options: [{ cost: { stone: 60 }, gain: { wood: 80 } }, { cost: { wood: 60 }, gain: { stone: 70 } }, {}] },
  /* Etappe 6: Jahreszeiten */
  { id: 'merchant', season: 'autumn', options: [{ cost: { gold: 90 }, item: true }, { cost: { wood: 60 }, gain: { gold: 70 } }, {}] },
  { id: 'spices', season: 'autumn', options: [{ cost: { gold: 50 }, buffs: [{ effect: { kind: 'happy', pct: 10 }, min: 40 }] }, {}] },
  { id: 'frost', season: 'winter', options: [{ cost: { wood: 50 } }, { buffs: [{ effect: { kind: 'happy', pct: -8 }, min: 30 }] }] },
  { id: 'blossom', season: 'spring', options: [{ cost: { gold: 30 }, buffs: [{ effect: { kind: 'prod', types: ['farm'], pct: 20 }, min: 40 }] }, {}] },
  { id: 'talent', req: (s) => has(s, 'barracks'), options: [{ cost: { gold: 60 }, buffs: [{ effect: { kind: 'army', stat: 'train', pct: 50 }, min: 30 }] }, {}] },
];

export const eventById = (id: string) => EVENTS.find((e) => e.id === id);

/** Erstes Ereignis nach 20 Minuten Spiel, dann alle 15 bis 30 Minuten. */
export const FIRST_EVENT_AT = 20 * M;
export const EVENT_GAP = [15 * M, 30 * M];

/** Mengen wachsen mit dem Reich: Lagergröße der Burg / 500. */
export function eventScale(s: GameState): number {
  return 2 ** (castleLevel(s) - 1);
}

function scaled(c: Cost | undefined, f: number): Cost {
  const out: Cost = {};
  for (const k of RESOURCES) if (c?.[k]) out[k] = Math.round(c[k]! * f);
  return out;
}

/** Truppen wachsen langsamer als Rohstoffe. */
const troopN = (n: number, f: number) => Math.round(n * f ** 0.6);

/** Das Ergebnis einer Wahl, wie es angezeigt und angewendet wird (Mengen schon skaliert). */
export function outcomeOf(s: GameState, o: Outcome, f: number): Outcome {
  return {
    ...o,
    cost: o.cost && scaled(o.cost, f),
    gain: o.gain && scaled(o.gain, f),
    troops: o.troops && { unit: o.troops.unit, n: troopN(o.troops.n, f) },
    loseTroops: o.loseTroops && { unit: o.loseTroops.unit, n: Math.min(s.army[o.loseTroops.unit].count, o.loseTroops.n) },
    fail: o.fail && outcomeOf(s, o.fail, f),
  };
}

export function optionProblem(s: GameState, index: number): 'money' | 'troops' | null {
  const e = s.event && eventById(s.event.id);
  const o = e?.options[index];
  if (!o || !s.event) return 'money';
  const x = outcomeOf(s, o, s.event.scale);
  if (x.cost && !canAfford(s, x.cost)) return 'money';
  if (o.loseTroops && s.army[o.loseTroops.unit].count < o.loseTroops.n) return 'troops';
  return null;
}

/** Ereignisse kommen nur im Spiel; offline wird nichts ausgelöst. */
export function updateEvents(s: GameState, dt: number, offline: boolean, ev: StepEvents) {
  if (offline || !s.heir || s.ended) return;
  s.activeTime += dt;
  if (s.event || s.activeTime < s.eventAt) return;
  const rnd = mulberry32(hash(s.seed, 6060, s.eventCounter));
  const season = worldClock.on ? seasonAt(s) : null;
  const pool = EVENTS.filter((e) => (!e.req || e.req(s)) && (!e.season || e.season === season));
  // Im Herbst kommt oft ein fahrender Händler
  const seasonal = pool.filter((e) => e.season);
  const e = seasonal.length && rnd() < 0.45 ? seasonal[Math.floor(rnd() * seasonal.length)] : pool[Math.floor(rnd() * pool.length)];
  s.eventCounter++;
  s.eventAt = s.activeTime + EVENT_GAP[0] + rnd() * (EVENT_GAP[1] - EVENT_GAP[0]);
  if (!e) return;
  s.event = { id: e.id, scale: eventScale(s), seed: Math.floor(rnd() * 2 ** 31) };
  ev.event = e.id;
}

export interface EventResult {
  ok: boolean;
  /** Bei Glücksspiel: hat es geklappt? */
  success: boolean;
  applied: Outcome;
  item: Item | null;
}

export function resolveEvent(s: GameState, index: number): EventResult | null {
  const st = s.event;
  const e = st && eventById(st.id);
  if (!st || !e || !e.options[index] || optionProblem(s, index)) return null;
  const full = outcomeOf(s, e.options[index], st.scale);
  if (full.cost) pay(s, full.cost);
  let o = full;
  let success = true;
  if (full.chance !== undefined) {
    success = mulberry32(st.seed)() < full.chance;
    if (!success) o = full.fail ?? {};
  }
  const res: EventResult = { ok: true, success, applied: o, item: null };
  if (o.gain) {
    const limit = cap(s);
    for (const k of RESOURCES) if (o.gain[k]) s.resources[k] = Math.min(Math.max(limit, s.resources[k]), s.resources[k] + o.gain[k]!);
  }
  for (const b of o.buffs ?? []) s.buffs.push({ effect: b.effect, until: s.simTime + b.min * M, src: st.id });
  if (o.troops) s.army[o.troops.unit].count += o.troops.n;
  if (o.loseTroops) s.army[o.loseTroops.unit].count -= o.loseTroops.n;
  if (o.heroXp) for (const h of s.heroes) giveHeroXp(h, o.heroXp);
  if (o.item) res.item = makeItem(s, mulberry32(st.seed + 1));
  if (o.blessing) offerBlessing(s);
  if (o.weaken) {
    const camp = s.camps.filter((c) => !c.boss).sort((a, b) => a.units.length - b.units.length)[0];
    if (camp) for (const u of camp.units) u.count = Math.max(1, Math.round(u.count * (1 - o.weaken)));
  }
  if (o.campSooner) s.threat.nextAt = Math.min(s.threat.nextAt, s.simTime + 10 * M);
  if (o.fame) {
    s.meta.fame += o.fame;
    s.meta.fameTotal += o.fame;
  }
  s.event = null;
  // Abgelaufene Wirkungen aufräumen
  s.buffs = s.buffs.filter((b) => b.until > s.simTime);
  return res;
}

