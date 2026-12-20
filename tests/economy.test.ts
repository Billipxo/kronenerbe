import { describe, expect, it } from 'vitest';
import { BUILDINGS, storageCap } from '../src/game/buildings';
import { generateMap } from '../src/game/map';
import {
  build, buildCost, canAfford, cap, citizens, newGame, placeProblem, productionRates, step, upgrade, upgradeCost, workRatio,
} from '../src/game/sim';
import type { GameState, Terrain } from '../src/game/types';

function findSpot(s: GameState, type: keyof typeof BUILDINGS): [number, number] {
  for (let y = 0; y < s.size; y++) for (let x = 0; x < s.size; x++) if (!placeProblem(s, type, x, y)) return [x, y];
  throw new Error('kein Platz für ' + type);
}

function rich(s: GameState) {
  s.resources = { wood: 400, stone: 400, wheat: 400, fish: 400, gold: 400 };
}

describe('Karte', () => {
  it('ist für denselben Seed gleich und für andere Seeds verschieden', () => {
    expect(generateMap(42)).toEqual(generateMap(42));
    expect(JSON.stringify(generateMap(42))).not.toEqual(JSON.stringify(generateMap(43)));
  });

  it('hat für viele Seeds Platz für jedes Grundgebäude', () => {
    for (let seed = 1; seed < 200; seed++) {
      const s = newGame(seed, 0);
      const kinds = new Set<Terrain>(s.tiles.map((t) => t.terrain));
      expect(kinds.has('forest') && kinds.has('mountain') && kinds.has('water')).toBe(true);
      for (const t of ['house', 'woodcutter', 'quarry', 'farm', 'fisher'] as const) findSpot(s, t);
      const last = s.tiles.slice((s.size - 1) * s.size);
      expect(last.some((t) => t.river)).toBe(true); // Wasserfall an der vorderen Kante
    }
  });
});

describe('Wirtschaft', () => {
  it('Bauen kostet Rohstoffe, jedes weitere Gebäude derselben Art ×1,45', () => {
    const s = newGame(1, 0);
    rich(s);
    const first = buildCost(s, 'house').wood!;
    const [x, y] = findSpot(s, 'house');
    const before = s.resources.wood;
    expect(build(s, 'house', x, y).ok).toBe(true);
    expect(s.resources.wood).toBe(before - first);
    expect(buildCost(s, 'house').wood).toBe(Math.ceil(BUILDINGS.house.cost.wood! * 1.45));
  });

  it('verbietet falsches Gelände, besetzte Felder und fehlende Nachbarn', () => {
    const s = newGame(1, 0);
    const water = s.tiles.findIndex((t) => t.terrain === 'water');
    expect(placeProblem(s, 'house', water % s.size, Math.floor(water / s.size))).toBe('terrain');
    expect(placeProblem(s, 'house', 3, 3)).toBe('occupied');
    // Ein Wiesenfeld ohne Wald daneben: Holzfäller geht nicht.
    let found = false;
    for (let y = 0; y < s.size && !found; y++)
      for (let x = 0; x < s.size && !found; x++)
        if (!placeProblem(s, 'house', x, y) && placeProblem(s, 'woodcutter', x, y) === 'neighbor') found = true;
    expect(found).toBe(true);
  });

  it('ohne genug Rohstoffe wird nicht gebaut', () => {
    const s = newGame(1, 0);
    s.resources.wood = 0;
    const [x, y] = findSpot(s, 'house');
    expect(build(s, 'house', x, y)).toEqual({ ok: false, reason: 'money' });
    expect(s.buildings.length).toBe(2);
  });

  it('Produktion wächst pro Stufe um ×1,10, Kosten um ×1,15', () => {
    const s = newGame(1, 0);
    rich(s);
    const [hx, hy] = findSpot(s, 'house');
    build(s, 'house', hx, hy);
    const [x, y] = findSpot(s, 'woodcutter');
    const r = build(s, 'woodcutter', x, y);
    if (!r.ok) throw new Error();
    const r1 = productionRates(s).wood;
    const c1 = upgradeCost(r.building).wood!;
    s.buildings.find((b) => b.type === 'castle')!.level = 3;
    upgrade(s, r.building.id);
    expect(productionRates(s).wood / r1).toBeCloseTo(1.1, 5);
    expect(upgradeCost(r.building).wood).toBe(Math.ceil(BUILDINGS.woodcutter.upgradeCost.wood! * 1.15));
    expect(c1).toBe(BUILDINGS.woodcutter.upgradeCost.wood);
  });

  it('Gebäude können nicht höher als die Burg ausgebaut werden', () => {
    const s = newGame(1, 0);
    rich(s);
    const [x, y] = findSpot(s, 'house');
    const r = build(s, 'house', x, y);
    if (!r.ok) throw new Error();
    expect(upgrade(s, r.building.id)).toEqual({ ok: false, reason: 'castle' });
  });

  it('fehlende Arbeiter bremsen die Produktion anteilig', () => {
    const s = newGame(1, 0);
    rich(s);
    for (let i = 0; i < 4; i++) {
      const [x, y] = findSpot(s, 'farm');
      build(s, 'farm', x, y);
    }
    expect(citizens(s)).toBe(3);
    expect(workRatio(s)).toBeCloseTo(3 / 8);
  });

  it('Lager haben eine Obergrenze, die nichts wegnimmt', () => {
    const s = newGame(1, 0);
    s.resources.gold = cap(s) + 50; // z. B. aus Beute
    step(s, 3600);
    expect(s.resources.gold).toBe(cap(s) + 50);
    expect(s.resources.wood).toBeLessThanOrEqual(cap(s));
  });

  it('jeder Ausbau passt ins Lager (keine Sackgasse)', () => {
    for (const type of Object.keys(BUILDINGS) as (keyof typeof BUILDINGS)[]) {
      for (let level = 1; level < BUILDINGS[type].maxLevel; level++) {
        const castleLvl = type === 'castle' ? level : Math.max(level, 1);
        const c = upgradeCost({ id: 0, type, x: 0, y: 0, level });
        for (const v of Object.values(c)) expect(v).toBeLessThanOrEqual(storageCap(castleLvl));
      }
    }
  });

  it('canAfford prüft alle Rohstoffe', () => {
    const s = newGame(1, 0);
    expect(canAfford(s, { wood: 40 })).toBe(true);
    expect(canAfford(s, { wood: 40, stone: 11 })).toBe(false);
    expect(canAfford(s, { wood: 41 })).toBe(false);
  });
});

import { fmt, duration } from '../src/ui/texts';
describe('Anzeige', () => {
  it('kürzt große Zahlen deutsch ab', () => {
    expect(fmt(999.9)).toBe('999');
    expect(fmt(1234)).toBe('1,2 Tsd.');
    expect(fmt(3_400_000)).toBe('3,4 Mio.');
    expect(fmt(25_000)).toBe('25 Tsd.');
    expect(fmt(9_999)).toBe('9,9 Tsd.');
  });
  it('schreibt Zeiten verständlich', () => {
    expect(duration(30)).toBe('30 Sekunden');
    expect(duration(3600 * 2 + 60 * 5)).toBe('2 Stunden 5 Min.');
  });
});
