import { describe, expect, it } from 'vitest';
import { autoAbilities, battleAdvance, battleTick, createBattle, finishBattle, resolveInstant, useAbility } from '../src/game/battle';
import {
  armyPower, brake, campPower, campUnits, capacity, counter, craftItem, equip, FIRST_CAMP_AT, forgeUpgrade, heroStats, MAX_CAMPS,
  newHero, rankOf, spawnCamp, unitStats,
} from '../src/game/military';
import { START_OFFSET } from '../src/game/land';
import { catchUp } from '../src/game/offline';
import { mulberry32 } from '../src/game/rng';
import { newGame, outputRate, step } from '../src/game/sim';
import { SAVE_VERSION } from '../src/game/sim';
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
function camp(s: GameState, units: Camp['units'], trait: Camp['trait'] = null): Camp {
  const c: Camp = { id: 100 + s.camps.length, block: 0, x: 0, y: 0, units, trait, spawnedAt: 0 };
  s.camps.push(c);
  return c;
}
function houses(s: GameState, n: number) {
  for (let i = 0; i < n; i++) place(s, 'house', O + (i % 8), O + 6 + Math.floor(i / 8));
}

describe('Ausbildung', () => {
  it('Kaserne bildet von selbst aus, bis zur Kapazität, und zahlt dafür', () => {
    const s = newGame(1, 0);
    houses(s, 2);
    place(s, 'barracks', O + 1, O + 1);
    fill(s, 1000);
    for (let i = 0; i < 20 * 60 * 4; i++) step(s, 0.25);
    expect(s.army.spear.count).toBe(capacity(s, 'barracks'));
    expect(s.army.sword.count).toBe(0); // Schwertkämpfer erst ab der Stadt
    expect(s.resources.wood).toBeLessThan(1000 + 20 * 60 * 0.04 + 1);
  });
  it('Ausbildung läuft auch offline und wartet, wenn Rohstoffe fehlen', () => {
    const s = newGame(1, 0);
    place(s, 'range', O + 1, O + 1);
    s.resources.fish = 8; s.resources.wood = 100; s.resources.gold = 100;
    catchUp(s, 3600 * 1000);
    expect(s.army.archer.count).toBe(2);
    s.resources.fish = 100;
    catchUp(s, 2 * 3600 * 1000);
    expect(s.army.archer.count).toBe(10);
  });
  it('Ziel-Anzahl begrenzt die Ausbildung', () => {
    const s = newGame(1, 0);
    place(s, 'barracks', O + 1, O + 1);
    fill(s);
    s.army.spear.target = 4;
    for (let i = 0; i < 3 * 60 * 4; i++) step(s, 0.25);
    expect(s.army.spear.count).toBe(4);
  });
});

describe('Stärken und Schwächen', () => {
  it('Speer schlägt Reiter, Reiter Bogen, Bogen Fußtruppen, Schwert Speer, Katapult große Gegner', () => {
    expect(counter({ key: 'spear', cls: 'infantry' }, { key: 'raider', cls: 'cavalry' })).toBeGreaterThan(1);
    expect(counter({ key: 'rider', cls: 'cavalry' }, { key: 'bowman', cls: 'ranged' })).toBeGreaterThan(1);
    expect(counter({ key: 'archer', cls: 'ranged' }, { key: 'thug', cls: 'infantry' })).toBeGreaterThan(1);
    expect(counter({ key: 'sword', cls: 'infantry' }, { key: 'spear', cls: 'infantry' })).toBeGreaterThan(1);
    expect(counter({ key: 'catapult', cls: 'siege' }, { key: 'captain', cls: 'infantry', big: true })).toBeGreaterThan(1);
    expect(counter({ key: 'raider', cls: 'cavalry' }, { key: 'catapult', cls: 'siege' })).toBeGreaterThan(1);
  });
  it('Speerträger kämpfen gegen Reiter besser als Bogenschützen gleicher Kraft', () => {
    let spearWins = 0, archerWins = 0;
    for (let i = 0; i < 40; i++) {
      const a = newGame(i, 0); a.formation.join.konrad = false; a.army.spear.count = 14;
      const b = newGame(i, 0); b.formation.join.konrad = false; b.army.archer.count = 14;
      b.army.archer.count = Math.round(armyPower(a) / (armyPower(b) / Math.max(1, b.army.archer.count)));
      const ua = [{ type: 'raider' as const, count: 6 }];
      const ba = createBattle(a, camp(a, ua)); resolveInstant(ba); if (ba.result === 'win') spearWins++;
      const bb = createBattle(b, camp(b, ua)); resolveInstant(bb); if (bb.result === 'win') archerWins++;
    }
    expect(spearWins).toBeGreaterThan(archerWins);
  });
});

describe('Kampf', () => {
  it('ist mit gleichem Stand und gleichen Eingriffen immer gleich', () => {
    const run = () => {
      const s = newGame(5, 0); s.army.spear.count = 10; s.army.archer.count = 6;
      const b = createBattle(s, camp(s, [{ type: 'thug', count: 8 }, { type: 'bowman', count: 3 }]));
      while (!b.result) { autoAbilities(b); battleTick(b); }
      return [b.result, Math.round(b.t * 10), b.groups.map((g) => Math.round(g.pool))].join('|');
    };
    expect(run()).toBe(run());
  });
  it('dauert bei passenden Gegnern 30 bis 90 Sekunden', () => {
    for (let i = 0; i < 20; i++) {
      const s = newGame(i, 0); s.army.spear.count = 10; s.army.archer.count = 8;
      const c = camp(s, campUnits(armyPower(s), mulberry32(i)));
      const b = createBattle(s, c); resolveInstant(b);
      expect(b.t).toBeGreaterThanOrEqual(30);
      expect(b.t).toBeLessThanOrEqual(90.2);
    }
  });
  it('gut vorbereitet gewinnt meist, aktives Eingreifen hilft spürbar', () => {
    let passive = 0, activeW = 0;
    const N = 100;
    for (let i = 0; i < N; i++) {
      const s = newGame(2000 + i, 0); s.army.spear.count = 8; s.army.archer.count = 6;
      const c = camp(s, campUnits(armyPower(s) / 1.05, mulberry32(i + 1)));
      const b1 = createBattle(s, c); resolveInstant(b1); if (b1.result === 'win') passive++;
      const b2 = createBattle(s, c); while (!b2.result) { autoAbilities(b2); battleTick(b2); } if (b2.result === 'win') activeW++;
    }
    expect(passive / N).toBeGreaterThan(0.65);
    expect(passive / N).toBeLessThan(0.92);
    expect((activeW - passive) / N).toBeGreaterThanOrEqual(0.07);
  });
  it('Fähigkeiten haben eine Abklingzeit', () => {
    const s = newGame(1, 0); s.army.spear.count = 5;
    const b = createBattle(s, camp(s, [{ type: 'thug', count: 5 }]));
    expect(useAbility(b, 'rally')).toBe(false); // erst nach ein paar Sekunden bereit
    for (let i = 0; i < 50; i++) battleTick(b);
    expect(useAbility(b, 'rally')).toBe(true);
    expect(useAbility(b, 'rally')).toBe(false);
  });
  it('Sieg bringt Beute und Erfahrung, das Lager verschwindet', () => {
    const s = newGame(1, 0); s.army.spear.count = 30; s.army.archer.count = 20;
    s.resources.wood = 0;
    const c = camp(s, [{ type: 'thug', count: 3 }]);
    const b = createBattle(s, c); resolveInstant(b);
    const r = finishBattle(s, b);
    expect(r.win).toBe(true);
    expect(s.camps).toHaveLength(0);
    expect(s.resources.wood).toBeGreaterThan(0);
    expect(s.army.spear.xp).toBeGreaterThan(0);
    expect(s.stats.battlesWon).toBe(1);
    expect(s.meta.bestiary.thug?.seen).toBe(1);
    expect(s.heroes[0].level * 100 + s.heroes[0].xp).toBeGreaterThan(100);
  });
  it('Niederlage: Rohstoffe weg, Truppen weg, ein Leben weg, Held verletzt, Gebäude bleiben', () => {
    const s = newGame(1, 0); s.army.spear.count = 2;
    fill(s, 100);
    const n = s.buildings.length;
    const c = camp(s, [{ type: 'captain', count: 3 }]);
    const b = createBattle(s, c); resolveInstant(b);
    const r = finishBattle(s, b);
    expect(r.win).toBe(false);
    expect(s.lives).toBe(2);
    expect(s.resources.wood).toBeLessThan(100);
    expect(s.army.spear.count).toBe(0);
    expect(s.buildings.length).toBe(n);
    expect(s.heroes[0].injuredUntil).toBeGreaterThan(s.simTime);
    expect(s.camps).toHaveLength(1);
    // Verletzte Helden ziehen nicht mit
    expect(createBattle(s, c).groups.some((g) => g.key === 'konrad')).toBe(false);
  });
  it('Nach drei Niederlagen fällt die Burg und die Dynastie endet', () => {
    const s = newGame(1, 0);
    for (let i = 0; i < 5; i++) {
      if (s.ended) break;
      const c = camp(s, [{ type: 'captain', count: 3 }]);
      finishBattle(s, createBattle(s, c));
      s.camps = [];
    }
    expect(s.lives).toBe(0);
    expect(s.ended?.reason).toBe('fall');
    expect(s.stats.battlesLost).toBe(3);
  });
});

describe('Gegnerlager', () => {
  it('das erste Lager kommt nach wenigen Minuten und ist schwach', () => {
    const s = newGame(1, 0);
    for (let i = 0; i < (FIRST_CAMP_AT + 5) * 4; i++) step(s, 0.25);
    expect(s.camps).toHaveLength(1);
    expect(campPower(s.camps[0])).toBeLessThan(90);
  });
  it('Stärke hängt an der Größe des Reichs, nicht an der Zeit', () => {
    const a = newGame(1, 0); const b = newGame(1, 0);
    a.threat.counter = 5; b.threat.counter = 5;
    b.simTime = 10 * 86400;
    const pa = campPower(spawnCamp(a)!), pb = campPower(spawnCamp(b)!);
    expect(pb).toBeCloseTo(pa, 5);
    const c = newGame(1, 0); c.threat.counter = 5; houses(c, 20);
    expect(campPower(spawnCamp(c)!)).toBeGreaterThan(pa);
  });
  it('wartende Lager bremsen die Arbeit um 10 % je Lager, höchstens 30 %, aber nicht offline', () => {
    const s = newGame(1, 0);
    houses(s, 2);
    const wc = place(s, 'woodcutter', O + 2, O + 1);
    const base = outputRate(s, wc, 'wood');
    for (let i = 0; i < 4; i++) camp(s, [{ type: 'thug', count: 1 }]);
    expect(brake(s)).toBeCloseTo(0.3);
    expect(outputRate(s, wc, 'wood')).toBeCloseTo(base * 0.7);
    expect(outputRate(s, wc, 'wood', true)).toBeCloseTo(base);
  });
  it('während einer Abwesenheit kommt höchstens ein neues Lager, Angriffe gibt es nie', () => {
    const s = newGame(1, 0);
    const before = { ...s.resources };
    s.threat.nextAt = 0;
    const rep = catchUp(s, 24 * 3600 * 1000);
    expect(s.camps).toHaveLength(1);
    expect(rep.camp).toBe(true);
    expect(s.lives).toBe(3);
    for (const k of Object.keys(before) as (keyof typeof before)[]) expect(s.resources[k]).toBeGreaterThanOrEqual(before[k]);
  });
  it('höchstens drei Lager warten gleichzeitig', () => {
    const s = newGame(1, 0);
    for (let i = 0; i < 10 * 3600; i += 60) step(s, 60);
    expect(s.camps.length).toBeLessThanOrEqual(MAX_CAMPS);
    expect(s.camps.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Helden, Ränge, Schmiede', () => {
  it('Helden kommen mit der Burgstufe dazu', () => {
    const s = newGame(1, 0);
    s.buildings.find((b) => b.type === 'castle')!.level = 3;
    step(s, 0.25);
    expect(s.heroes.map((h) => h.id).sort()).toEqual(['alma', 'konrad', 'mira']);
  });
  it('Ausrüstung macht Helden stärker', () => {
    const s = newGame(1, 0);
    place(s, 'smithy', O + 1, O + 1);
    fill(s);
    const before = heroStats(s, s.heroes[0]);
    const it = craftItem(s)!;
    expect(it).toBeTruthy();
    equip(s, 'konrad', it.id);
    const after = heroStats(s, s.heroes[0]);
    expect(after.atk + after.hp).toBeGreaterThan(before.atk + before.hp);
  });
  it('Schmiede verbessert Waffen bis zur eigenen Stufe', () => {
    const s = newGame(1, 0);
    place(s, 'smithy', O + 1, O + 1);
    fill(s);
    const a = unitStats(s, 'spear').atk;
    expect(forgeUpgrade(s, 'weapons')).toBe(true);
    expect(unitStats(s, 'spear').atk).toBeGreaterThan(a);
    expect(forgeUpgrade(s, 'weapons')).toBe(false);
  });
  it('Ränge: Rekrut, Veteran, Elite', () => {
    expect(rankOf({ count: 10, xp: 0, target: null })).toBe(0);
    expect(rankOf({ count: 10, xp: 30, target: null })).toBe(1);
    expect(rankOf({ count: 10, xp: 80, target: null })).toBe(2);
    const s = newGame(1, 0);
    const a = unitStats(s, 'spear').atk;
    s.army.spear = { count: 10, xp: 80, target: null };
    expect(unitStats(s, 'spear').atk).toBeGreaterThan(a);
  });
  it('neuer Held mit Stufe 1', () => {
    expect(newHero('mira').level).toBe(1);
  });
});

describe('Migration auf Version 3', () => {
  it('ein Stand aus Etappe 2 bekommt Truppen, Held, Leben; Reichsaufträge bleiben an der richtigen Stelle', () => {
    const s = newGame(9, 0) as unknown as Record<string, unknown>;
    for (const k of ['army', 'training', 'heroes', 'items', 'nextItemId', 'forge', 'camps', 'threat', 'lives', 'formation', 'formations', 'bestiary']) delete s[k];
    s.version = 2;
    (s.quests as { empire: number }).empire = 7;
    (s as { simTime: number }).simTime = 5000;
    const m = migrate(s);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.lives).toBe(3);
    expect(m.heroes[0].id).toBe('konrad');
    expect(m.army.spear.count).toBe(0);
    expect(m.quests.empire).toBe(9);
    expect(m.threat.nextAt).toBeGreaterThan(5000);
  });
});

describe('Kampf in Echtzeit', () => {
  it('läuft auch bei kurzen Bildern (60 pro Sekunde) weiter', () => {
    const s = newGame(1, 0);
    s.army.spear.count = 10;
    const b = createBattle(s, camp(s, [{ type: 'thug', count: 5 }]));
    for (let i = 0; i < 60 && !b.result; i++) battleAdvance(b, 1 / 60);
    expect(b.t).toBeGreaterThan(0.9);
  });
});
