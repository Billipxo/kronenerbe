/**
 * Alle dauerhaften und zeitweisen Wirkungen an einer Stelle: Forschung, Eigenschaften des Herrschers,
 * Segen, Vermächtnis, Ereignisse, Meisterschaft und Wunderbauten.
 */
import { artifactEffects } from './adventure';
import { blessingById, legacyEffects, traitById } from './dynastyData';
import { pathEffects } from './paths';
import { worldEffects } from './world';
import { researchById } from './research';
import type { Effect } from './research';
import type { GameState } from './types';

/**
 * Zwischenspeicher: allEffects wird sehr oft je Takt gefragt (für jedes Gebäude). Der Schlüssel enthält alles,
 * was die Wirkungen ändern kann; ändert sich etwas davon, wird neu gesammelt.
 */
const cache = new WeakMap<GameState, { key: string; list: Effect[] }>();

function effectKey(s: GameState): string {
  const m = s.mastery;
  let legacy = 0;
  for (const v of Object.values(s.meta?.legacy ?? {})) legacy = legacy * 7 + v;
  return [
    s.simTime, s.research.done.length, s.blessings?.length, s.buffs?.length, s.artifacts?.length, s.meta?.collection?.length, s.heir?.traits.join(), s.buildings.length, s.stats.upgrades,
    m ? `${m.builder},${m.general},${m.merchant},${m.mage}` : '', legacy, s.meta?.dynasty,
  ].join('|');
}

export function allEffects(s: GameState): Effect[] {
  const key = effectKey(s);
  const c = cache.get(s);
  if (c && c.key === key) return c.list;
  const list = collectEffects(s);
  cache.set(s, { key, list });
  return list;
}

function collectEffects(s: GameState): Effect[] {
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
  out.push(...pathEffects(s));
  out.push(...worldEffects(s));
  out.push(...artifactEffects(s));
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
