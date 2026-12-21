/**
 * Alle dauerhaften und zeitweisen Wirkungen an einer Stelle: Forschung, Eigenschaften des Herrschers,
 * Segen, Vermächtnis und Ereignisse.
 */
import { blessingById, legacyEffects, traitById } from './dynastyData';
import { researchById } from './research';
import type { Effect } from './research';
import type { GameState } from './types';

export function allEffects(s: GameState): Effect[] {
  const out: Effect[] = [];
  for (const id of s.research.done) {
    const e = researchById(id)?.effect;
    if (e) out.push(e);
  }
  for (const id of s.heir?.traits ?? []) {
    const d = traitById(id);
    if (d) out.push(d.pro, d.con);
  }
  for (const id of s.blessings ?? []) out.push(...(blessingById(id)?.effects ?? []));
  if (s.meta) out.push(...legacyEffects(s.meta.legacy));
  for (const b of s.buffs ?? []) if (b.until > s.simTime) out.push(b.effect);
  return out;
}

/** Summe der Prozentwerte aller passenden Wirkungen. */
export function sumPct(s: GameState, pick: (e: Effect) => number): number {
  return allEffects(s).reduce((a, e) => a + pick(e), 0);
}

/** Faktor für eine einfache Wirkungsart, z. B. pct(s, 'loot') → 1,2 bei +20 %. */
export function factor(s: GameState, kind: 'prodAll' | 'research' | 'loot' | 'enemy' | 'quest' | 'heroXp' | 'bless'): number {
  return Math.max(0.1, 1 + sumPct(s, (e) => (e.kind === kind ? e.pct : 0)) / 100);
}
