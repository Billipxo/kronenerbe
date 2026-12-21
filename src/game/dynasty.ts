/**
 * Dynastien als Roguelike-Runs (Etappe 4): Erben, Segen, Ruhm, Ende, Vermächtnis und Chronik.
 */
import { BLESSINGS, blessingById, LEGACY, legacyById, NAME_COUNT, RARITY_WEIGHTS, TRAITS } from './dynastyData';
import type { BlessingDef } from './dynastyData';
import { allEffects, factor } from './effects';
import { giveHeroXp, HERO_MAX_LEVEL, heroXpNeed } from './military';
import { hash, mulberry32 } from './rng';
import { cap, castleLevel, citizens, newGame } from './sim';
import { MASTERY_AT, MAX_MASTERY, hasPerk, masteryLevel, wonderStages } from './paths';
import { PATHS } from './types';
import { biomeOf, factionOf } from './world';
import { challengeFamePct, checkAchievements, hasChallenge } from './feats';
import type { ChronicleEntry, DynastyEnd, EndReason, FamePart, GameState, Heir, Meta, Path, Resource } from './types';

export function newMeta(): Meta {
  return { dynasty: 1, fame: 0, fameTotal: 0, legacy: {}, chronicle: [], bestiary: {}, mastered: { builder: 0, general: 0, merchant: 0, mage: 0 }, collection: [], achievements: [] };
}

export const legacyLevel = (m: Meta, id: string) => m.legacy[id] ?? 0;

/* ---------------- Erben ---------------- */

export function unlockedTraits(m: Meta) {
  const pack = legacyLevel(m, 'lineage');
  return TRAITS.filter((t) => t.pack <= pack);
}

export function heirCount(m: Meta): number {
  return 3 + legacyLevel(m, 'court');
}

/** Drei (mit Vermächtnis vier) Erben zur Wahl, verschieden in Namen, Neigung und Eigenschaften. */
export function makeHeirs(m: Meta, seed: number): Heir[] {
  const rnd = mulberry32(hash(seed, 4242, m.dynasty));
  const pool = unlockedTraits(m);
  const out: Heir[] = [];
  const names = new Set<number>();
  const leanings = [...PATHS].sort(() => rnd() - 0.5);
  for (let i = 0; i < heirCount(m); i++) {
    let name = Math.floor(rnd() * NAME_COUNT);
    while (names.has(name)) name = (name + 1) % NAME_COUNT;
    names.add(name);
    const a = pool[Math.floor(rnd() * pool.length)];
    let b = pool[Math.floor(rnd() * pool.length)];
    // Zwei verschiedene Eigenschaften, die sich nicht gegenseitig aufheben
    for (let k = 0; k < 20 && (b.id === a.id || b.pro.kind === a.con.kind || b.con.kind === a.pro.kind); k++) b = pool[Math.floor(rnd() * pool.length)];
    out.push({ name, female: name % 2 === 1, look: Math.floor(rnd() * 2 ** 31), leaning: leanings[i % 4], traits: [a.id, b.id] });
  }
  return out;
}

/** Für alte Spielstände: der Gründer ohne Eigenschaften, damit sich nichts am Gleichgewicht ändert. */
export function founder(seed: number): Heir {
  const rnd = mulberry32(hash(seed, 77));
  const name = Math.floor(rnd() * NAME_COUNT);
  return { name, female: name % 2 === 1, look: Math.floor(rnd() * 2 ** 31), leaning: PATHS[Math.floor(rnd() * 4)], traits: [] };
}

export function maxLives(s: GameState): number {
  if (hasChallenge(s, 'fragile')) return 1;
  return 3 + allEffects(s).reduce((a, e) => a + (e.kind === 'lives' ? e.n : 0), 0);
}

/** Erben wählen: Die Dynastie beginnt, Startboni aus dem Vermächtnis kommen dazu. */
export function chooseHeir(s: GameState, index: number): boolean {
  if (s.heir || !s.heirChoices[index]) return false;
  s.heir = s.heirChoices[index];
  s.heirChoices = [];
  const m = s.meta;
  const wealth = legacyLevel(m, 'wealth');
  if (wealth) for (const k of ['wood', 'stone', 'gold', 'fish'] as Resource[]) s.resources[k] += 100 * wealth;
  const militia = legacyLevel(m, 'militia');
  if (militia) s.army.spear.count += 5 * militia;
  const heroes = legacyLevel(m, 'heroes');
  if (heroes) for (const h of s.heroes) h.level = Math.min(HERO_MAX_LEVEL, h.level + heroes);
  s.lives = maxLives(s);
  s.rerolls = legacyLevel(m, 'oracle');
  // Neigung: Dieser Weg startet auf Stufe 1. Das Vermächtnis der Zünfte hebt Wege um weitere Stufen.
  const start: Record<string, number> = { builder: 0, general: 0, merchant: 0, mage: 0 };
  start[s.heir.leaning] = 1;
  for (const d of LEGACY) if (d.path) start[d.path] += legacyLevel(m, d.id);
  for (const p of PATHS) s.mastery[p] = Math.max(s.mastery[p], MASTERY_AT[Math.min(MAX_MASTERY, start[p])]);
  return true;
}

/* ---------------- Segen ---------------- */

function blessingAvailable(s: GameState, d: BlessingDef): boolean {
  if (!d.repeat && s.blessings.includes(d.id)) return false;
  if (d.special === 'life' && s.lives >= maxLives(s)) return false;
  return true;
}

/** Drei verschiedene Segen zur Wahl. Glück (Eigenschaft „Fromm“) macht seltene häufiger. */
export function rollBlessings(s: GameState, seed: number): string[] {
  const rnd = mulberry32(seed);
  const luck = factor(s, 'bless');
  const w = [RARITY_WEIGHTS[0], RARITY_WEIGHTS[1] * luck, RARITY_WEIGHTS[2] * luck];
  const out: string[] = [];
  const n = hasPerk(s, 'general', 4) ? 4 : 3;
  for (let tries = 0; out.length < n && tries < 60; tries++) {
    let r = rnd() * (w[0] + w[1] + w[2]);
    const rarity = r < w[0] ? 0 : (r -= w[0]) < w[1] ? 1 : 2;
    const pool = BLESSINGS.filter((d) => d.rarity === rarity && blessingAvailable(s, d) && !out.includes(d.id));
    if (!pool.length) continue;
    out.push(pool[Math.floor(rnd() * pool.length)].id);
  }
  return out;
}

export function offerBlessing(s: GameState) {
  const seed = hash(s.seed, 8080, s.stats.battlesWon, s.blessings.length, s.blessingOffers.length);
  const offer = rollBlessings(s, seed);
  if (offer.length) s.blessingOffers.push(offer);
}

export function chooseBlessing(s: GameState, index: number): BlessingDef | null {
  const offer = s.blessingOffers[0];
  const d = offer && blessingById(offer[index]);
  if (!d) return null;
  s.blessingOffers.shift();
  s.blessings.push(d.id);
  if (d.special === 'life') s.lives = Math.min(maxLives(s), s.lives + 1);
  if (d.special === 'gift') {
    const v = Math.round(cap(s) * 0.15);
    for (const k of ['wood', 'stone', 'gold', 'fish'] as Resource[]) s.resources[k] = Math.min(cap(s), s.resources[k] + v);
  }
  if (d.special === 'heroLevel' || d.special === 'heroLevels') {
    const n = d.special === 'heroLevel' ? 1 : 3;
    for (const h of s.heroes) for (let i = 0; i < n && h.level < HERO_MAX_LEVEL; i++) giveHeroXp(h, heroXpNeed(h.level) - h.xp);
  }
  return d;
}

export function rerollBlessings(s: GameState): boolean {
  if (s.rerolls <= 0 || !s.blessingOffers.length) return false;
  s.rerolls--;
  s.blessingOffers[0] = rollBlessings(s, hash(s.seed, 8181, s.rerolls, s.blessings.length));
  return true;
}

/* ---------------- Ruhm und Ende ---------------- */

export const FAME_SETTLEMENT = [0, 0, 25, 60];
export const FAME_BOSS = 120;

/** Ruhm für den bisherigen Fortschritt, aufgeschlüsselt. */
export function fameParts(s: GameState, victory = false): FamePart[] {
  const parts: FamePart[] = [
    { key: 'settlement', value: FAME_SETTLEMENT[s.settlement] ?? 0 },
    { key: 'castle', value: 4 * (castleLevel(s) - 1) },
    { key: 'citizens', value: Math.floor(citizens(s) / 20) },
    { key: 'battles', value: s.stats.battlesWon },
    { key: 'research', value: s.research.done.length },
    { key: 'mastery', value: 4 * PATHS.reduce((a, p) => a + masteryLevel(s, p), 0) },
    { key: 'wonders', value: 10 * wonderStages(s) },
    { key: 'tourney', value: s.tourney?.fame ?? 0 },
  ];
  if (victory) parts.push({ key: 'boss', value: FAME_BOSS });
  const pct = challengeFamePct(s);
  if (pct) parts.push({ key: 'challenge', value: Math.round((fameSum(parts) * pct) / 100) });
  return parts.filter((p) => p.value > 0);
}

export const fameSum = (parts: FamePart[]) => parts.reduce((a, p) => a + p.value, 0);

/** Die Dynastie endet: Ruhm gutschreiben und in die Chronik eintragen. */
export function endDynasty(s: GameState, reason: EndReason, now = Date.now()): DynastyEnd {
  if (s.ended) return s.ended;
  const fame = fameParts(s, reason === 'victory');
  const total = fameSum(fame);
  s.ended = { reason, fame, total };
  const m = s.meta;
  m.fame += total;
  m.fameTotal += total;
  if (s.heir) {
    const entry: ChronicleEntry = {
      no: m.dynasty, heir: s.heir, seed: s.seed, landscape: biomeOf(s), faction: factionOf(s), startedAt: s.createdAt, endedAt: now,
      playSeconds: Math.round(s.simTime), reason, fame: total, settlement: s.settlement, castle: castleLevel(s),
      citizens: citizens(s), battlesWon: s.stats.battlesWon, blessings: [...s.blessings],
      mastery: Object.fromEntries(PATHS.map((p) => [p, masteryLevel(s, p)])) as Record<Path, number>,
      challenges: [...(s.challenges ?? [])],
    };
    m.chronicle.push(entry);
    checkAchievements(s);
  }
  s.camps = [];
  s.event = null;
  return s.ended;
}

export function abdicate(s: GameState, now = Date.now()): DynastyEnd | null {
  if (s.ended || !s.heir) return null;
  return endDynasty(s, 'abdicate', now);
}

/** Eine neue Dynastie auf einer neuen Karte. Vermächtnis, Chronik, Bestiarium und Einstellungen bleiben. */
export function nextDynasty(s: GameState, seed: number, now: number): GameState {
  const meta = structuredClone(s.meta);
  meta.dynasty++;
  const n = newGame(seed, now, meta);
  n.settings = { ...s.settings };
  n.seenHints = [...s.seenHints];
  return n;
}

/* ---------------- Vermächtnis ---------------- */

export function legacyCost(m: Meta, id: string): number | null {
  const d = legacyById(id);
  if (!d) return null;
  return d.costs[legacyLevel(m, id)] ?? null;
}

/** Wegabhängige Boni: Stufe 1 braucht Meisterschaft 3 in einer früheren Dynastie, Stufe 2 Meisterschaft 5. */
export function legacyMasteryNeed(m: Meta, id: string): number {
  return legacyLevel(m, id) >= 1 ? 5 : 3;
}

export function legacyProblem(m: Meta, id: string): 'max' | 'requires' | 'mastery' | 'fame' | null {
  const d = legacyById(id);
  if (!d) return 'max';
  const c = legacyCost(m, id);
  if (c === null) return 'max';
  if (d.requires && !legacyLevel(m, d.requires)) return 'requires';
  if (d.path && (m.mastered?.[d.path] ?? 0) < legacyMasteryNeed(m, id)) return 'mastery';
  if (m.fame < c) return 'fame';
  return null;
}

export function buyLegacy(m: Meta, id: string): boolean {
  if (legacyProblem(m, id)) return false;
  m.fame -= legacyCost(m, id)!;
  m.legacy[id] = legacyLevel(m, id) + 1;
  return true;
}

/** Vermächtnis kaufen geht nur zwischen zwei Dynastien. */
export const canShopLegacy = (s: GameState) => !!s.ended || !s.heir;

export { LEGACY };
