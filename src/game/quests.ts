import { factor } from './effects';
import { BUILD_MENU, BUILDINGS } from './buildings';
import { hash, mulberry32 } from './rng';
import {
  castleLevel, citizens, give, hasAdvisor, levelLimit, lockedBy, productionRates, satisfaction,
} from './sim';
import type { StepEvents } from './sim';
import type { BuildingType, Cost, GameState, Quest, QuestKind, QuestSlot, Resource } from './types';

export const QUEST_SLOTS = 3;
/** Nach dem Abholen kommt ein neuer Auftrag nach dieser Zeit (Sekunden). */
export const QUEST_REFILL = 30 * 60;
/** Ab diesem Reichsauftrag gibt es zusätzlich die drei Aufträge. */
export const QUESTS_UNLOCK_AT = 3;

export function initialQuests(): GameState['quests'] {
  return { slots: Array.from({ length: QUEST_SLOTS }, (): QuestSlot => ({ readyAt: 0 })), counter: 0, empire: 0 };
}

export interface EmpireGoal {
  kind: QuestKind | 'castle' | 'settlement' | 'research';
  target?: string;
  amount: number;
  reward: Cost;
}

/** Diese Reichsaufträge kamen mit Etappe 3 an dieser Stelle dazu (für die Migration). */
export const EMPIRE_V3_INSERT_AT = 5;
export const EMPIRE_V3_INSERTED = 2;

/** Reichsaufträge: führen der Reihe nach durch das Spiel. */
export const EMPIRE: EmpireGoal[] = [
  { kind: 'build', target: 'woodcutter', amount: 1, reward: { wood: 30, gold: 20 } },
  { kind: 'build', target: 'house', amount: 3, reward: { wood: 40 } },
  { kind: 'build', target: 'farm', amount: 1, reward: { gold: 30 } },
  { kind: 'build', target: 'fisher', amount: 1, reward: { wood: 50, stone: 20 } },
  { kind: 'build', target: 'quarry', amount: 1, reward: { wood: 60, gold: 30 } },
  { kind: 'build', target: 'barracks', amount: 1, reward: { fish: 40, gold: 40 } },
  { kind: 'win', amount: 1, reward: { wood: 80, gold: 80 } },
  { kind: 'castle', amount: 2, reward: { gold: 100 } },
  { kind: 'build', target: 'mill', amount: 1, reward: { wheat: 100 } },
  { kind: 'build', target: 'bakery', amount: 1, reward: { gold: 150 } },
  { kind: 'research', amount: 1, reward: { gold: 150 } },
  { kind: 'land', amount: 1, reward: { wood: 200, gold: 200 } },
  { kind: 'level', target: 'house', amount: 3, reward: { gold: 300 } },
  { kind: 'build', target: 'storehouse', amount: 1, reward: { stone: 200 } },
  { kind: 'castle', amount: 3, reward: { gold: 400, bread: 100 } },
  { kind: 'settlement', amount: 2, reward: { gold: 600 } },
  { kind: 'produce', target: 'iron', amount: 50, reward: { gold: 600 } },
  { kind: 'castle', amount: 4, reward: { gold: 800 } },
  { kind: 'settlement', amount: 3, reward: { gold: 1500 } },
];

const count = (s: GameState, t: string) => s.buildings.filter((b) => b.type === t).length;
const maxLevel = (s: GameState, t: string) => Math.max(0, ...s.buildings.filter((b) => b.type === t).map((b) => b.level));

/** Aktueller Messwert für eine Auftragsart. */
export function metric(s: GameState, kind: EmpireGoal['kind'], target?: string): number {
  switch (kind) {
    case 'build': return count(s, target!);
    case 'level': return maxLevel(s, target!);
    case 'produce': return s.stats.produced[target as Resource] ?? 0;
    case 'citizens': return citizens(s);
    case 'happy': return Math.round(satisfaction(s) * 100);
    case 'land': return s.stats.landBought;
    case 'castle': return castleLevel(s);
    case 'settlement': return s.settlement;
    case 'research': return s.research.done.length;
    case 'win': return s.stats.battlesWon;
    case 'train': return s.stats.trained;
  }
}

/** Fortschritt eines Auftrags: [jetzt, Ziel]. */
export function questProgress(s: GameState, q: Quest | EmpireGoal): [number, number] {
  const relative = q.kind === 'produce' || q.kind === 'land' || q.kind === 'win' || q.kind === 'train';
  const start = 'start' in q && relative ? q.start : 0;
  return [Math.min(q.amount, metric(s, q.kind, q.target) - start), q.amount];
}

export const questDone = (s: GameState, q: Quest | EmpireGoal) => {
  const [a, b] = questProgress(s, q);
  return a >= b;
};

export function currentEmpire(s: GameState): EmpireGoal | null {
  return EMPIRE[s.quests.empire] ?? null;
}

function makeQuest(s: GameState): Quest | null {
  const rnd = mulberry32(hash(s.seed, s.quests.counter, 777));
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const lvl = castleLevel(s);
  const reward = (mult: number): Cost => {
    const extra = pick<Resource>(['wood', 'stone', 'wheat', 'fish']);
    return { gold: Math.round((25 + 25 * lvl) * mult), [extra]: Math.round((30 + 30 * lvl) * mult) };
  };
  const rates = productionRates(s);
  const options: (() => Quest | null)[] = [
    () => {
      const types = BUILD_MENU.filter((t) => !lockedBy(s, t) && BUILDINGS[t].buildable && t !== 'well');
      const t = pick(types);
      return { id: 0, kind: 'build', target: t, amount: count(s, t) + 1, start: 0, reward: reward(1) };
    },
    () => {
      const res = (Object.keys(rates) as Resource[]).filter((r) => rates[r] > 0.01 && r !== 'gold');
      if (!res.length) return null;
      const r = pick(res);
      const amount = Math.max(20, Math.round((rates[r] * 15 * 60) / 10) * 10);
      return { id: 0, kind: 'produce', target: r, amount, start: s.stats.produced[r], reward: reward(1) };
    },
    () => {
      const cands = s.buildings.filter((b) => b.type !== 'castle' && b.level < levelLimit(s, b));
      if (!cands.length) return null;
      const b = pick(cands);
      return { id: 0, kind: 'level', target: b.type, amount: maxLevel(s, b.type) >= b.level + 1 ? maxLevel(s, b.type) + 1 : b.level + 1, start: 0, reward: reward(1.5) };
    },
    () => ({ id: 0, kind: 'citizens', amount: citizens(s) + 10 + 5 * lvl, start: 0, reward: reward(1.5) }),
    () => (s.stats.battlesWon > 0 ? { id: 0, kind: 'win', amount: 1, start: s.stats.battlesWon, reward: reward(2) } : null),
    () => (s.buildings.some((b) => b.type === 'barracks') ? { id: 0, kind: 'train', amount: 10 + 5 * lvl, start: s.stats.trained, reward: reward(1.2) } : null),
  ];
  for (let i = 0; i < 8; i++) {
    const q = pick(options)();
    if (q && !(q.kind === 'level' && q.amount > levelLimit(s, { id: 0, type: q.target as BuildingType, x: 0, y: 0, level: 1 }))) {
      q.id = ++s.quests.counter;
      return q;
    }
    s.quests.counter++;
  }
  return null;
}

/** Abholen der Belohnung. Index -1 = Reichsauftrag. */
/** Belohnung mit Boni (z. B. Eigenschaft „Großzügig“). */
export function questReward(s: GameState, c: Cost): Cost {
  const f = factor(s, 'quest');
  const out: Cost = {};
  for (const [k, v] of Object.entries(c)) out[k as keyof Cost] = Math.round((v ?? 0) * f);
  return out;
}

export function claimQuest(s: GameState, index: number): boolean {
  if (index === -1) {
    const g = currentEmpire(s);
    if (!g || !questDone(s, g)) return false;
    give(s, questReward(s, g.reward));
    s.quests.empire++;
    s.stats.questsDone++;
    return true;
  }
  const slot = s.quests.slots[index];
  if (!slot || !('quest' in slot) || !questDone(s, slot.quest)) return false;
  give(s, questReward(s, slot.quest.reward));
  s.quests.slots[index] = { readyAt: s.simTime + QUEST_REFILL };
  s.stats.questsDone++;
  return true;
}

export function questsUnlocked(s: GameState) {
  return s.quests.empire >= QUESTS_UNLOCK_AT;
}

/** Neue Aufträge auffüllen, erledigte melden und (mit Schreiber) automatisch abholen. */
export function checkQuests(s: GameState, ev: StepEvents) {
  if (questsUnlocked(s))
    s.quests.slots.forEach((slot, i) => {
      if ('readyAt' in slot && s.simTime >= slot.readyAt) {
        const q = makeQuest(s);
        if (q) s.quests.slots[i] = { quest: q };
      }
    });
  const auto = s.advisors.scribe.on && hasAdvisor(s, 'scribe');
  let ready = false;
  const g = currentEmpire(s);
  if (g && questDone(s, g)) {
    if (auto) {
      claimQuest(s, -1);
      ev.autoClaims = (ev.autoClaims ?? 0) + 1;
    } else ready = true;
  }
  s.quests.slots.forEach((slot, i) => {
    if ('quest' in slot && questDone(s, slot.quest)) {
      if (auto) {
        claimQuest(s, i);
        ev.autoClaims = (ev.autoClaims ?? 0) + 1;
      } else ready = true;
    }
  });
  if (ready) ev.questsReady = true;
}

/** Hilfsfunktion für Tests. */
export function anyQuestReady(s: GameState): boolean {
  const g = currentEmpire(s);
  if (g && questDone(s, g)) return true;
  return s.quests.slots.some((sl) => 'quest' in sl && questDone(s, sl.quest));
}


