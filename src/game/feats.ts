/**
 * Etappe 6: Herausforderungen (freiwillige Erschwernisse beim Start, mehr Ruhm) und
 * Erfolge über alle Dynastien (kleine Belohnungen: Ruhm und Titel).
 */
import { completeSets } from './adventure';
import { masteryLevel } from './paths';
import { PATHS } from './types';
import type { GameState, Meta } from './types';
import { BIOMES } from './world';

/* ---------------- Herausforderungen ---------------- */

export interface ChallengeDef {
  id: string;
  /** Aufschlag auf den Ruhm am Ende (Prozent). */
  fame: number;
  /** Freigeschaltet nach so vielen beendeten Dynastien. */
  after: number;
}

export const CHALLENGES: ChallengeDef[] = [
  { id: 'notrade', fame: 20, after: 1 },
  { id: 'winter', fame: 25, after: 2 },
  { id: 'strong', fame: 40, after: 3 },
  { id: 'fragile', fame: 30, after: 4 },
];
export const challengeById = (id: string) => CHALLENGES.find((c) => c.id === id);
export const challengeUnlocked = (m: Meta, c: ChallengeDef) => m.chronicle.length >= c.after;
export const hasChallenge = (s: GameState, id: string) => (s.challenges ?? []).includes(id);

/** Nur vor der Erbenwahl umschaltbar. */
export function toggleChallenge(s: GameState, id: string): boolean {
  const c = challengeById(id);
  if (!c || s.heir || !challengeUnlocked(s.meta, c)) return false;
  s.challenges = hasChallenge(s, id) ? s.challenges.filter((x) => x !== id) : [...s.challenges, id];
  return true;
}

export const challengeFamePct = (s: GameState) => (s.challenges ?? []).reduce((a, id) => a + (challengeById(id)?.fame ?? 0), 0);

/* ---------------- Erfolge ---------------- */

export interface AchievementDef {
  id: string;
  fame: number;
  /** Titel, den der Herrscher danach tragen kann. */
  title?: boolean;
  check: (s: GameState, m: Meta) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'firstWin', fame: 2, check: (s) => s.stats.battlesWon >= 1 },
  { id: 'town', fame: 3, check: (s) => s.settlement >= 2 },
  { id: 'kingdom', fame: 5, title: true, check: (s) => s.settlement >= 3 },
  { id: 'veteran', fame: 4, check: (s) => s.stats.battlesWon >= 25 },
  { id: 'explorer', fame: 3, check: (s) => s.journeyCounter >= 10 },
  { id: 'collector', fame: 5, title: true, check: (_s, m) => completeSets(m.collection).length >= 1 },
  { id: 'jouster', fame: 3, title: true, check: (s) => s.tourney.wins >= 5 },
  { id: 'master', fame: 5, check: (s) => PATHS.some((p) => masteryLevel(s, p) >= 5) },
  { id: 'rich', fame: 3, check: (s) => s.resources.gold >= 5000 },
  { id: 'slayer', fame: 10, title: true, check: (_s, m) => m.chronicle.some((c) => c.reason === 'victory') },
  { id: 'dynasty3', fame: 5, title: true, check: (_s, m) => m.chronicle.length >= 3 },
  { id: 'wanderer', fame: 8, title: true, check: (_s, m) => BIOMES.every((b) => m.chronicle.some((c) => c.landscape === b)) },
  { id: 'challenger', fame: 5, check: (_s, m) => m.chronicle.some((c) => (c.challenges?.length ?? 0) > 0) },
];
export const achievementById = (id: string) => ACHIEVEMENTS.find((a) => a.id === id);

/** Neue Erfolge eintragen und belohnen. Gibt die neuen IDs zurück. */
export function checkAchievements(s: GameState): string[] {
  const m = s.meta;
  if (!m) return [];
  const out: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (m.achievements.includes(a.id)) continue;
    if (!a.check(s, m)) continue;
    m.achievements.push(a.id);
    m.fame += a.fame;
    m.fameTotal += a.fame;
    out.push(a.id);
  }
  return out;
}

export const titles = (m: Meta) => m.achievements.filter((id) => achievementById(id)?.title);
