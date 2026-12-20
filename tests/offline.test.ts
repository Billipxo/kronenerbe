import { describe, expect, it } from 'vitest';
import { catchUp, MAX_OFFLINE_SECONDS } from '../src/game/offline';
import { build, newGame, outputRate, placeProblem, step } from '../src/game/sim';
import type { GameState } from '../src/game/types';

function town(): GameState {
  const s = newGame(7, 0);
  s.resources = { ...s.resources, wood: 300, stone: 300, gold: 300 };
  for (const t of ['house', 'house', 'woodcutter', 'farm', 'quarry'] as const) {
    outer: for (let y = 0; y < s.size; y++)
      for (let x = 0; x < s.size; x++)
        if (!placeProblem(s, t, x, y)) {
          build(s, t, x, y);
          break outer;
        }
  }
  for (const k of Object.keys(s.resources) as (keyof typeof s.resources)[]) s.resources[k] = 0;
  return s;
}

describe('Offline-Fortschritt', () => {
  it('rechnet die volle Grundproduktion nach', () => {
    const s = town();
    const farm = s.buildings.find((b) => b.type === 'farm')!;
    const rate = outputRate(s, farm, 'wheat');
    const r = catchUp(s, s.lastSeen + 10 * 60 * 1000);
    expect(r.simulatedSeconds).toBe(600);
    expect(s.resources.wheat).toBeCloseTo(rate * 600, 6);
    expect(r.gained.wheat).toBeCloseTo(rate * 600, 6);
  });

  it('große Schritte ergeben dasselbe wie viele kleine', () => {
    const a = town();
    const b = town();
    catchUp(a, a.lastSeen + 3 * 3600 * 1000);
    for (let i = 0; i < 3 * 3600 * 4; i++) step(b, 0.25, true);
    for (const k of ['wood', 'stone', 'wheat', 'gold'] as const) expect(a.resources[k] / b.resources[k]).toBeCloseTo(1, 2);
  });

  it('ist auf 24 Stunden begrenzt', () => {
    const s = town();
    const r = catchUp(s, s.lastSeen + 5 * 24 * 3600 * 1000);
    expect(r.awaySeconds).toBe(5 * 24 * 3600);
    expect(r.simulatedSeconds).toBe(MAX_OFFLINE_SECONDS);
  });

  it('eine zurückgestellte Uhr führt zu keinem Fehler und zu keinem Verlust', () => {
    const s = town();
    s.resources.wood = 100;
    const r = catchUp(s, s.lastSeen - 3600 * 1000);
    expect(r.simulatedSeconds).toBe(0);
    expect(s.resources.wood).toBe(100);
    // Danach geht es normal weiter.
    const r2 = catchUp(s, s.lastSeen + 60 * 1000);
    expect(r2.simulatedSeconds).toBe(60);
  });

  it('offline geht nie etwas verloren', () => {
    const s = town();
    for (const k of Object.keys(s.resources) as (keyof typeof s.resources)[]) s.resources[k] = 10;
    const before = { ...s.resources };
    catchUp(s, s.lastSeen + 20 * 3600 * 1000);
    for (const k of Object.keys(before) as (keyof typeof before)[]) expect(s.resources[k]).toBeGreaterThanOrEqual(before[k]);
  });

  it('ungültige Zeiten werden ignoriert', () => {
    const s = town();
    expect(catchUp(s, Number.NaN).simulatedSeconds).toBe(0);
  });
});
