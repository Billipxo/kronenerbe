import { achievementById } from '../src/game/feats';
import { describe, expect, it } from 'vitest';
import { autoAbilities, battleTick, createBattle, finishBattle } from '../src/game/battle';
import {
  abdicate, buyLegacy, chooseBlessing, chooseHeir, endDynasty, fameParts, fameSum, legacyProblem, makeHeirs, maxLives, newMeta, nextDynasty,
  offerBlessing, rerollBlessings, rollBlessings,
} from '../src/game/dynasty';
import { BLESSINGS, TRAITS } from '../src/game/dynastyData';
import { EVENTS, FIRST_EVENT_AT, optionProblem, resolveEvent } from '../src/game/events';
import { START_OFFSET } from '../src/game/land';
import { spawnBoss } from '../src/game/military';
import { catchUp, MAX_OFFLINE_SECONDS, maxOffline } from '../src/game/offline';
import { cap, newGame, outputRate, SAVE_VERSION, startResearch, step } from '../src/game/sim';
import { migrate } from '../src/save/migrate';
import type { BuildingType, Camp, GameState } from '../src/game/types';

const O = START_OFFSET;
function fill(s: GameState, n = 5000) {
  for (const k of Object.keys(s.resources) as (keyof typeof s.resources)[]) s.resources[k] = n;
}
function place(s: GameState, type: BuildingType, x: number, y: number, level = 1) {
  const b = { id: s.nextId++, type, x, y, level };
  s.buildings.push(b);
  return b;
}
function camp(s: GameState, units: Camp['units']): Camp {
  const c: Camp = { id: 100 + s.camps.length, block: 0, x: 0, y: 0, units, trait: null, spawnedAt: 0 };
  s.camps.push(c);
  return c;
}
function started(seed = 1) {
  const s = newGame(seed, 0);
  s.heirChoices[0].traits = [];
  chooseHeir(s, 0);
  return s;
}

describe('Erben', () => {
  it('ein neues Spiel bietet drei verschiedene Erben mit je zwei Eigenschaften', () => {
    const s = newGame(5, 0);
    expect(s.heir).toBeNull();
    expect(s.heirChoices).toHaveLength(3);
    expect(new Set(s.heirChoices.map((h) => h.name)).size).toBe(3);
    for (const h of s.heirChoices) {
      expect(h.traits).toHaveLength(2);
      expect(h.traits[0]).not.toBe(h.traits[1]);
    }
  });
  it('es gibt rund 30 Eigenschaften zum Start und weitere über das Vermächtnis', () => {
    expect(TRAITS.filter((t) => t.pack === 0).length).toBeGreaterThanOrEqual(30);
    expect(TRAITS.length).toBeGreaterThan(30);
  });
  it('Eigenschaften wirken mit Vor- und Nachteil', () => {
    const s = newGame(1, 0);
    const w = place(s, 'woodcutter', O + 2, O + 2);
    const q = place(s, 'quarry', O + 3, O + 4);
    const wood = outputRate(s, w, 'wood');
    const stone = outputRate(s, q, 'stone');
    s.heirChoices[0].traits = ['forester'];
    chooseHeir(s, 0);
    expect(outputRate(s, w, 'wood')).toBeCloseTo(wood * 1.25, 5);
    expect(outputRate(s, q, 'stone')).toBeCloseTo(stone * 0.85, 5);
  });
});

describe('Segen', () => {
  it('nach einem Sieg wartet eine Wahl aus drei verschiedenen Segen', () => {
    const s = started();
    s.army.spear.count = 30;
    s.army.archer.count = 20;
    const c = camp(s, [{ type: 'thug', count: 3 }]);
    const r = finishBattle(s, createBattle(s, c));
    expect(r.win).toBe(true);
    expect(r.blessing).toBe(true);
    expect(s.blessingOffers).toHaveLength(1);
    expect(new Set(s.blessingOffers[0]).size).toBe(3);
  });
  it('rund 40 Segen in drei Seltenheiten', () => {
    expect(BLESSINGS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(BLESSINGS.map((b) => b.rarity)).size).toBe(3);
  });
  it('ein gewählter Segen wirkt bis zum Ende der Dynastie', () => {
    const s = started();
    const w = place(s, 'woodcutter', O + 2, O + 2);
    const before = outputRate(s, w, 'wood');
    s.blessingOffers.push(['timber', 'coins', 'mail']);
    chooseBlessing(s, 0);
    expect(outputRate(s, w, 'wood')).toBeCloseTo(before * 1.15, 5);
    expect(s.blessingOffers).toHaveLength(0);
    // nicht noch einmal angeboten
    for (let i = 0; i < 30; i++) expect(rollBlessings(s, i)).not.toContain('timber');
  });
  it('Phönix gibt der Burg ein Leben zurück und kommt nur, wenn eines fehlt', () => {
    const s = started();
    for (let i = 0; i < 50; i++) expect(rollBlessings(s, i)).not.toContain('phoenix');
    s.lives = 2;
    s.blessingOffers.push(['phoenix', 'coins', 'mail']);
    chooseBlessing(s, 0);
    expect(s.lives).toBe(3);
  });
  it('neu würfeln geht nur mit Orakel', () => {
    const s = started();
    offerBlessing(s);
    expect(rerollBlessings(s)).toBe(false);
    s.rerolls = 1;
    expect(rerollBlessings(s)).toBe(true);
    expect(s.rerolls).toBe(0);
  });
});

describe('Ereignisse', () => {
  it('rund 25 Ereignisse, jedes mit mindestens zwei Wahlmöglichkeiten', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(25);
    for (const e of EVENTS) expect(e.options.length).toBeGreaterThanOrEqual(2);
  });
  it('kommen nur, während gespielt wird, nie offline', () => {
    const s = started();
    s.lastSeen = 0;
    catchUp(s, 5 * 3600 * 1000);
    expect(s.event).toBeNull();
    for (let i = 0; i < (FIRST_EVENT_AT + 10) * 4; i++) step(s, 0.25);
    expect(s.event).not.toBeNull();
  });
  it('kommen nicht, solange noch kein Erbe gewählt ist', () => {
    const s = newGame(1, 0);
    for (let i = 0; i < (FIRST_EVENT_AT + 10) * 4; i++) step(s, 0.25);
    expect(s.event).toBeNull();
  });
  it('eine Wahl kostet, bringt und wirkt eine Weile', () => {
    const s = started();
    fill(s, 400);
    const w = place(s, 'woodcutter', O + 2, O + 2);
    const before = outputRate(s, w, 'wood');
    s.event = { id: 'wizard', scale: 1, seed: 1 };
    const gold = s.resources.gold;
    expect(resolveEvent(s, 0)?.ok).toBe(true);
    expect(s.resources.gold).toBe(gold - 60);
    expect(outputRate(s, w, 'wood')).toBeGreaterThan(before * 1.2);
    expect(s.event).toBeNull();
    for (let i = 0; i < 31 * 60; i++) step(s, 1);
    expect(s.buffs).toHaveLength(0);
  });
  it('ohne Rohstoffe ist die teure Wahl gesperrt, Ablehnen geht immer', () => {
    const s = started();
    fill(s, 0);
    s.event = { id: 'wizard', scale: 1, seed: 1 };
    expect(optionProblem(s, 0)).toBe('money');
    expect(optionProblem(s, 1)).toBeNull();
    expect(resolveEvent(s, 0)).toBeNull();
    expect(resolveEvent(s, 1)?.ok).toBe(true);
  });
});

describe('Endboss', () => {
  it('erscheint, sobald das Reich Königreich ist', () => {
    const s = started();
    for (let i = 0; i < 40; i++) step(s, 1);
    expect(s.camps.some((c) => c.boss)).toBe(false);
    s.settlement = 3;
    step(s, 1);
    expect(s.camps.filter((c) => c.boss)).toHaveLength(1);
    step(s, 1);
    expect(s.camps.filter((c) => c.boss)).toHaveLength(1);
  });
  it('kämpft in Phasen und beendet die Dynastie siegreich', () => {
    const s = started();
    s.settlement = 3;
    const boss = spawnBoss(s)!;
    s.army.spear.count = 120;
    s.army.archer.count = 80;
    s.army.sword.count = 60;
    const b = createBattle(s, boss);
    const groups = b.groups.length;
    let sawRage = false;
    while (!b.result) {
      autoAbilities(b);
      battleTick(b);
      if (b.boss?.phase === 3) sawRage = true;
    }
    expect(b.groups.length).toBe(groups + 1);
    expect(sawRage).toBe(true);
    const r = finishBattle(s, b);
    expect(r.win).toBe(true);
    expect(r.ended).toBe('victory');
    expect(s.ended?.fame.some((p) => p.key === 'boss')).toBe(true);
    expect(s.meta.chronicle).toHaveLength(1);
  });
});

describe('Ende, Ruhm und Vermächtnis', () => {
  it('Abdanken bringt Ruhm für den Fortschritt und einen Eintrag in der Chronik', () => {
    const s = started();
    s.settlement = 2;
    s.stats.battlesWon = 5;
    const fame = fameSum(fameParts(s));
    expect(fame).toBeGreaterThanOrEqual(30);
    abdicate(s, 1000);
    expect(s.ended?.reason).toBe('abdicate');
    // Dazu kommt Ruhm aus Erfolgen (ab Etappe 6), hier „Erster Sieg“ und „Stadtgründer“.
    const ach = s.meta.achievements.reduce((a, id) => a + (achievementById(id)?.fame ?? 0), 0);
    expect(s.meta.fame).toBe(fame + ach);
    expect(s.meta.chronicle[0].reason).toBe('abdicate');
    // Nach dem Ende läuft nichts mehr
    const wood = s.resources.wood;
    step(s, 100);
    expect(s.resources.wood).toBe(wood);
  });
  it('eine neue Dynastie: neue Karte, Vermächtnis und Bestiarium bleiben', () => {
    const s = started();
    s.meta.bestiary.thug = { seen: 3, defeated: 9 };
    s.seenHints.push('intro');
    endDynasty(s, 'fall', 0);
    s.meta.fame = 500;
    expect(buyLegacy(s.meta, 'industry')).toBe(true);
    expect(buyLegacy(s.meta, 'walls')).toBe(true);
    expect(buyLegacy(s.meta, 'wealth')).toBe(true);
    const n = nextDynasty(s, 777, 0);
    expect(n.meta.dynasty).toBe(2);
    expect(n.meta.bestiary.thug?.defeated).toBe(9);
    expect(n.seed).toBe(777);
    expect(n.tiles).not.toEqual(s.tiles);
    expect(n.heir).toBeNull();
    expect(n.seenHints).toContain('intro');
    const wood = n.resources.wood;
    chooseHeir(n, 0);
    expect(n.resources.wood).toBe(wood + 100);
    expect(maxLives(n)).toBe(4);
    expect(n.lives).toBe(4);
  });
  it('Vermächtnis kostet Ruhm und hat Voraussetzungen', () => {
    const m = newMeta();
    m.fame = 50;
    expect(legacyProblem(m, 'court')).toBe('requires');
    expect(legacyProblem(m, 'walls')).toBe('fame');
    expect(buyLegacy(m, 'wealth')).toBe(true);
    expect(m.fame).toBe(25);
    expect(m.legacy.wealth).toBe(1);
  });
  it('Stammbaum schaltet weitere Eigenschaften frei, Großer Hof einen vierten Erben', () => {
    const m = newMeta();
    m.legacy = { lineage: 2, court: 1 };
    const all = new Set<string>();
    for (let i = 0; i < 40; i++) for (const h of makeHeirs({ ...m, dynasty: i }, i)) h.traits.forEach((t) => all.add(t));
    expect([...all].some((t) => TRAITS.find((x) => x.id === t)!.pack > 0)).toBe(true);
    expect(makeHeirs(m, 1)).toHaveLength(4);
  });
  it('längere Offline-Zeit über das Vermächtnis', () => {
    const s = started();
    expect(maxOffline(s)).toBe(MAX_OFFLINE_SECONDS);
    s.meta.legacy.patience = 2;
    expect(maxOffline(s)).toBe(MAX_OFFLINE_SECONDS + 12 * 3600);
  });
  it('Forschung wird durch Eigenschaften schneller', () => {
    const s = newGame(1, 0);
    s.heirChoices[0].traits = ['learned'];
    chooseHeir(s, 0);
    s.buildings.find((b) => b.type === 'castle')!.level = 2;
    fill(s, 1000);
    startResearch(s, 'axes');
    expect(s.research.current!.endsAt).toBeCloseTo(180 / 1.2, 5);
    expect(cap(s)).toBeGreaterThan(0);
  });
});

describe('Migration auf Version 4', () => {
  it('der alte Stand wird die erste Dynastie mit einem Gründer ohne Eigenschaften', () => {
    const s = newGame(9, 0) as unknown as Record<string, unknown>;
    for (const k of ['meta', 'heir', 'heirChoices', 'blessings', 'blessingOffers', 'rerolls', 'activeTime', 'event', 'eventAt', 'eventCounter', 'buffs', 'ended']) delete s[k];
    s.bestiary = { thug: { seen: 2, defeated: 7 } };
    s.version = 3;
    s.lives = 2;
    const m = migrate(s);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.heir).not.toBeNull();
    expect(m.heir!.traits).toEqual([]);
    expect(m.meta.dynasty).toBe(1);
    expect(m.meta.bestiary.thug?.defeated).toBe(7);
    expect((m as unknown as Record<string, unknown>).bestiary).toBeUndefined();
    expect(m.lives).toBe(2);
    expect(m.ended).toBeNull();
  });
});
