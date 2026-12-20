import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../src/game/buildings';
import { blockOf, frontierBlocks, START_OFFSET, startBlocks } from '../src/game/land';
import { catchUp } from '../src/game/offline';
import { claimQuest, currentEmpire, EMPIRE, questDone, questsUnlocked } from '../src/game/quests';
import { RESEARCH } from '../src/game/research';
import {
  ascentMissing, build, buildingAt, cap, citizensByClass, covered, happyFactor, landCost, neighborBonusParts, newGame,
  outputRate, placeProblem, satisfaction, sendSettlers, startResearch, step, taxRate, upgrade,
} from '../src/game/sim';
import type { BuildingType, GameState } from '../src/game/types';

const O = START_OFFSET;

function fill(s: GameState, n = 5000) {
  for (const k of Object.keys(s.resources) as (keyof typeof s.resources)[]) s.resources[k] = n;
}
function place(s: GameState, type: BuildingType, x: number, y: number, level = 1) {
  const b = { id: s.nextId++, type, x, y, level };
  s.buildings.push(b);
  return b;
}
function freeSpot(s: GameState, type: BuildingType): [number, number] {
  for (let y = 0; y < s.size; y++) for (let x = 0; x < s.size; x++) if (!placeProblem(s, type, x, y)) return [x, y];
  throw new Error('kein Platz');
}
function castle(s: GameState, level: number) {
  s.buildings.find((b) => b.type === 'castle')!.level = level;
}

describe('Produktionsketten', () => {
  it('Mühle macht aus Weizen Mehl, Bäckerei aus Mehl Brot', () => {
    const s = newGame(3, 0);
    for (let i = 0; i < 4; i++) place(s, 'house', O + i, O);
    const mill = place(s, 'mill', O + 1, O + 6);
    place(s, 'bakery', O + 2, O + 6);
    s.resources.wheat = 100;
    s.resources.wood = 100;
    for (let i = 0; i < 40; i++) step(s, 0.25);
    expect(s.resources.wheat).toBeLessThan(100);
    expect(s.resources.flour + s.resources.bread).toBeGreaterThan(0);
    expect(s.resources.bread).toBeGreaterThan(0);
    void mill;
  });

  it('ohne Nachschub ruht nur die betroffene Produktion', () => {
    const s = newGame(3, 0);
    for (let i = 0; i < 4; i++) place(s, 'house', O + i, O);
    place(s, 'mill', O + 1, O + 6);
    const [x, y] = freeSpot(s, 'woodcutter');
    place(s, 'woodcutter', x, y);
    for (let i = 0; i < 40; i++) step(s, 0.25);
    expect(s.resources.flour).toBe(0);
    expect(s.resources.wheat).toBe(0);
    expect(s.resources.wood).toBeGreaterThan(40);
  });

  it('volles Lager: Verarbeitung stoppt und verbraucht nichts', () => {
    const s = newGame(3, 0);
    for (let i = 0; i < 4; i++) place(s, 'house', O + i, O);
    place(s, 'mill', O + 1, O + 6);
    s.resources.wheat = 300;
    s.resources.flour = cap(s);
    step(s, 10);
    expect(s.resources.wheat).toBe(300);
  });

  it('Lagerhaus vergrößert das Lager', () => {
    const s = newGame(3, 0);
    const c0 = cap(s);
    place(s, 'storehouse', O + 1, O + 6, 2);
    expect(cap(s)).toBe(Math.floor(c0 * 1.5));
  });
});

describe('Nachbarschaftsboni', () => {
  it('Mühle neben Feldern produziert mehr, Häuser neben lauten Betrieben zahlen weniger', () => {
    const s = newGame(3, 0);
    for (let i = 0; i < 6; i++) place(s, 'house', O + i, O);
    const mill = place(s, 'mill', O + 1, O + 6);
    s.resources.wheat = 500;
    const base = outputRate(s, mill, 'flour');
    place(s, 'farm', O + 2, O + 6);
    place(s, 'farm', O + 1, O + 5);
    expect(neighborBonusParts(s, 'mill', O + 1, O + 6)).toEqual([{ label: 'farm', pct: 20 }]);
    expect(outputRate(s, mill, 'flour') / base).toBeCloseTo(1.2, 5);

    const house = s.buildings.find((b) => b.type === 'house')!;
    const t0 = taxRate(s, house);
    place(s, 'quarry', house.x, house.y + 1);
    expect(taxRate(s, house) / t0).toBeCloseTo(0.8, 5);
  });
});

describe('Bürger und Zufriedenheit', () => {
  it('Zufriedenheit ändert die Produktion zwischen 80 und 120 Prozent', () => {
    const s = newGame(3, 0);
    s.happy = { food: 0, water: 0, safety: 0, fun: 0 };
    expect(happyFactor(s)).toBeCloseTo(0.8);
    s.happy = { food: 1, water: 1, safety: 1, fun: 1 };
    expect(happyFactor(s)).toBeCloseTo(1.2);
  });

  it('Brunnen versorgt Häuser im Umkreis, Essen kommt aus Fisch', () => {
    const s = newGame(3, 0);
    const near = place(s, 'house', O + 1, O + 4);
    const far = place(s, 'house', O + 7, O + 0);
    expect(covered(s, near, 'water')).toBe(true);
    expect(covered(s, far, 'water')).toBe(false);
    s.resources.fish = 100;
    for (let i = 0; i < 400; i++) step(s, 0.25);
    expect(s.resources.fish).toBeLessThan(100);
    expect(s.happy.food).toBeGreaterThan(0.9);
    expect(s.happy.water).toBeCloseTo(5 / 10);
  });

  it('Aufstieg zum Handwerker braucht versorgte Bedürfnisse', () => {
    const s = newGame(3, 0);
    fill(s);
    castle(s, 5);
    const h = place(s, 'house', O + 7, O + 0, 2);
    s.happy.food = 1;
    expect(ascentMissing(s, h)).toEqual(['water', 'safety']);
    expect(upgrade(s, h.id)).toEqual({ ok: false, reason: 'needs' });
    place(s, 'well', O + 6, O + 0);
    place(s, 'guardhouse', O + 6, O + 1);
    expect(upgrade(s, h.id).ok).toBe(true);
    expect(citizensByClass(s).craftsman).toBe(9);
  });

  it('Handwerker schalten neue Gebäude frei', () => {
    const s = newGame(3, 0);
    fill(s);
    expect(placeProblem(s, 'tavern', ...freeSpot(s, 'house'))).toBe('locked');
    place(s, 'house', O + 7, O + 0, 3);
    expect(placeProblem(s, 'tavern', ...freeSpot(s, 'house'))).toBe(null);
  });

  it('offline sinkt die Zufriedenheit nie und niemand isst den Vorrat leer', () => {
    const s = newGame(3, 0);
    for (let i = 0; i < 5; i++) place(s, 'house', O + i, O + 6);
    s.resources.fish = 50;
    const before = satisfaction(s);
    catchUp(s, s.lastSeen + 10 * 3600 * 1000);
    expect(satisfaction(s)).toBeGreaterThanOrEqual(before);
    expect(s.resources.fish).toBeGreaterThanOrEqual(50);
  });

  it('Siedlungsstufe steigt, wenn alle Ziele erreicht sind, und sinkt nie', () => {
    const s = newGame(3, 0);
    castle(s, 3);
    for (let i = 0; i < 8; i++) place(s, 'house', O + (i % 8), O + 6 + Math.floor(i / 8), 3);
    for (let i = 0; i < 4; i++) place(s, 'house', O + i, O + 7, 4);
    step(s, 1);
    expect(s.settlement).toBe(2);
    s.buildings = s.buildings.filter((b) => b.type !== 'house');
    step(s, 1);
    expect(s.settlement).toBe(2);
  });
});

describe('Forschung', () => {
  it('kostet Rohstoffe und Zeit und läuft offline weiter', () => {
    const s = newGame(3, 0);
    fill(s);
    expect(startResearch(s, 'axes')).toEqual({ ok: false, reason: 'castle' });
    castle(s, 2);
    expect(startResearch(s, 'rotation')).toEqual({ ok: false, reason: 'requires' });
    expect(startResearch(s, 'axes').ok).toBe(true);
    expect(startResearch(s, 'masonry')).toEqual({ ok: false, reason: 'busy' });
    const rep = catchUp(s, s.lastSeen + 4 * 60 * 1000);
    expect(rep.research).toEqual(['axes']);
    expect(s.research.done).toContain('axes');
  });

  it('jede Forschung ist erreichbar (Voraussetzungen existieren)', () => {
    for (const r of RESEARCH) if (r.requires) expect(RESEARCH.some((q) => q.id === r.requires)).toBe(true);
  });
});

describe('Land erweitern', () => {
  it('Siedler schalten ein angrenzendes Gebiet frei, auch offline', () => {
    const s = newGame(3, 0);
    fill(s);
    const front = frontierBlocks(s);
    expect(front.length).toBe(8);
    const target = front[0];
    expect(sendSettlers(s, blockOf(0, 0)).ok).toBe(false);
    const before = landCost(s);
    expect(sendSettlers(s, target).ok).toBe(true);
    expect(sendSettlers(s, front[1])).toEqual({ ok: false, reason: 'busy' });
    catchUp(s, s.lastSeen + 3600 * 1000);
    expect(s.owned).toContain(target);
    expect(landCost(s).gold!).toBeGreaterThan(before.gold!);
  });

  it('im Dorf sind höchstens 9 Gebiete möglich', () => {
    const s = newGame(3, 0);
    fill(s, 1e6);
    s.owned = [...startBlocks()];
    for (const b of frontierBlocks(s)) if (s.owned.length < 9) s.owned.push(b);
    expect(sendSettlers(s, frontierBlocks(s)[0])).toEqual({ ok: false, reason: 'limit' });
  });

  it('auf neuem Land kann man bauen', () => {
    const s = newGame(3, 0);
    fill(s);
    const target = frontierBlocks(s).find((b) => {
      const x0 = (b % 8) * 4, y0 = Math.floor(b / 8) * 4;
      return [0, 1, 2, 3].some((i) => [0, 1, 2, 3].some((j) => s.tiles[(y0 + j) * s.size + x0 + i].terrain === 'meadow'));
    })!;
    const x0 = (target % 8) * 4, y0 = Math.floor(target / 8) * 4;
    let spot: [number, number] | null = null;
    for (let j = 0; j < 4 && !spot; j++) for (let i = 0; i < 4 && !spot; i++) if (s.tiles[(y0 + j) * s.size + x0 + i].terrain === 'meadow') spot = [x0 + i, y0 + j];
    expect(placeProblem(s, 'house', ...spot!)).toBe('unowned');
    s.owned.push(target);
    expect(build(s, 'house', ...spot!).ok).toBe(true);
    expect(buildingAt(s, ...spot!)).toBeTruthy();
  });
});

describe('Aufträge und Berater', () => {
  it('Reichsaufträge führen der Reihe nach, danach kommen drei Aufträge', () => {
    const s = newGame(3, 0);
    fill(s);
    expect(currentEmpire(s)).toEqual(EMPIRE[0]);
    expect(questDone(s, currentEmpire(s)!)).toBe(false);
    build(s, 'woodcutter', ...freeSpot(s, 'woodcutter'));
    const gold = s.resources.gold;
    expect(claimQuest(s, -1)).toBe(true);
    expect(s.resources.gold).toBe(gold + 20);
    expect(questsUnlocked(s)).toBe(false);
    s.quests.empire = 3;
    step(s, 1);
    expect(s.quests.slots.every((sl) => 'quest' in sl)).toBe(true);
  });

  it('der Schreiber holt erledigte Aufträge auch offline ab', () => {
    const s = newGame(3, 0);
    fill(s);
    build(s, 'woodcutter', ...freeSpot(s, 'woodcutter'));
    s.research.done.push('scribes');
    s.advisors.scribe.on = true;
    const rep = catchUp(s, s.lastSeen + 120 * 1000);
    expect(s.quests.empire).toBe(1);
    expect(rep.autoClaims).toBeGreaterThan(0);
  });

  it('der Baumeister baut nach Prioritätenliste aus und lässt eine Reserve', () => {
    const s = newGame(3, 0);
    fill(s, 1000);
    castle(s, 3);
    const h = place(s, 'house', O + 1, O + 6);
    s.research.done.push('steward');
    s.advisors.builder.on = true;
    s.advisors.builder.priority = ['house'];
    catchUp(s, s.lastSeen + 70 * 1000);
    expect(h.level).toBe(2);
    expect(Object.values(s.resources).every((v) => v >= 0)).toBe(true);
  });
});

describe('Daten', () => {
  it('alle Gebäude haben gültige Daten', () => {
    for (const d of Object.values(BUILDINGS)) {
      expect(d.terrain.length).toBeGreaterThan(0);
      for (const p of d.produces ?? []) expect(p.perSec).toBeGreaterThan(0);
    }
  });
});

describe('Kein Festfahren', () => {
  it('die Burg liefert etwas Holz nach, auch wenn alles verbaut ist', () => {
    const s = newGame(7, 0);
    s.resources.wood = 0;
    for (let i = 0; i < 60 * 4; i++) step(s, 0.25);
    expect(s.resources.wood).toBeGreaterThan(2);
  });
});
