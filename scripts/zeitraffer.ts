/**
 * Zeitraffer: spielt einen Run mit einem einfachen Bot durch und gibt die wichtigsten Kurven aus.
 * Nutzt genau dieselbe Spiellogik wie das Spiel (step, catchUp, build, upgrade).
 *
 *   npm run zeitraffer            → typischer Spieler: 5 kurze Besuche à 3 Min. + 1 × 30 Min. pro Tag
 *   npm run zeitraffer -- aktiv   → nur aktive Stunde zum Vergleich gegen eine Stunde offline
 */
import { BUILD_MENU } from '../src/game/buildings';
import { catchUp } from '../src/game/offline';
import {
  build, buildCost, canAfford, castleLevel, citizens, levelLimit, newGame, placeProblem, productionRates, step, TICK, upgrade, upgradeCost, workersNeeded,
} from '../src/game/sim';
import type { BuildingType, GameState } from '../src/game/types';
import { RESOURCES } from '../src/game/types';

const seed = Number(process.env.SEED ?? 12345);
const H = 3600;

/** Ein einfacher, vernünftiger Spieler: Häuser, wenn Arbeiter fehlen; sonst den knappsten Rohstoff stärken; Burg ausbauen. */
function botAct(s: GameState): boolean {
  const castle = s.buildings.find((b) => b.type === 'castle')!;
  if (castle.level < 5 && canAfford(s, upgradeCost(castle)) && s.buildings.length >= 4 + castle.level * 3) return upgrade(s, castle.id).ok;
  const want: BuildingType[] = [];
  if (workersNeeded(s) + 2 > citizens(s)) want.push('house');
  const rates = productionRates(s);
  const order = (['woodcutter', 'farm', 'quarry', 'fisher'] as BuildingType[]).sort((a, b) => {
    const ra = { woodcutter: rates.wood, farm: rates.wheat, quarry: rates.stone, fisher: rates.fish }[a as 'farm'] ?? 0;
    const rb = { woodcutter: rates.wood, farm: rates.wheat, quarry: rates.stone, fisher: rates.fish }[b as 'farm'] ?? 0;
    return ra - rb;
  });
  want.push(...order);
  for (const t of want) {
    if (!BUILD_MENU.includes(t) || !canAfford(s, buildCost(s, t))) continue;
    const spot = bestSpot(s, t);
    if (spot && build(s, t, spot[0], spot[1]).ok) return true;
  }
  // Sonst ausbauen, was am wenigsten kostet
  const ups = s.buildings
    .filter((b) => b.type !== 'castle' && b.type !== 'well' && b.level < levelLimit(s, b))
    .sort((a, b) => sum(upgradeCost(a)) - sum(upgradeCost(b)));
  for (const b of ups) if (canAfford(s, upgradeCost(b))) return upgrade(s, b.id).ok;
  return false;
}
/** Häuser und Felder nicht auf Plätze stellen, die Holzfäller, Steinbruch oder Fischer brauchen. */
function bestSpot(s: GameState, t: BuildingType): [number, number] | null {
  let best: [number, number] | null = null;
  let bestScore = -Infinity;
  for (let y = 0; y < s.size; y++)
    for (let x = 0; x < s.size; x++) {
      if (placeProblem(s, t, x, y)) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => s.tiles[(y + dy) * s.size + x + dx]?.terrain);
      let score = -near.filter((n) => n === 'forest' || n === 'mountain' || n === 'water').length;
      if (t === 'farm' && s.tiles[y * s.size + x].terrain === 'fertile') score += 3;
      if (t === 'quarry' || t === 'woodcutter' || t === 'fisher') score = -score;
      if (score > bestScore) [bestScore, best] = [score, [x, y]];
    }
  return best;
}
const sum = (c: Record<string, number | undefined>) => Object.values(c).reduce<number>((a, b) => a + (b ?? 0), 0);

/** Aktive Zeit: alle 20 Sekunden handelt der Bot (ein entspannter Spieler). */
function playActive(s: GameState, seconds: number) {
  for (let t = 0; t < seconds; t += TICK) {
    step(s, TICK);
    s.lastSeen += TICK * 1000;
    if (Math.round(t / TICK) % Math.round(20 / TICK) === 0) while (botAct(s));
  }
}

function value(s: GameState) {
  return RESOURCES.reduce((a, k) => a + s.resources[k], 0) + s.buildings.length * 0; // grobe Summe
}

function line(label: string, s: GameState) {
  const r = productionRates(s);
  const res = RESOURCES.map((k) => `${k} ${Math.floor(s.resources[k])}`.padEnd(12)).join('');
  const rate = RESOURCES.map((k) => (r[k] * 60).toFixed(0)).join('/');
  console.log(
    `${label.padEnd(8)} Gebäude ${String(s.buildings.length - 2).padStart(2)}  Burg ${castleLevel(s)}  Bürger ${String(citizens(s)).padStart(3)}  ${res} pro Min ${rate}`,
  );
}

const mode = process.argv[2] ?? 'typisch';
const checks: [string, boolean][] = [];

if (mode === 'aktiv') {
  // Vergleich: 1 Stunde aktiv vs. 1 Stunde offline, ab einem gleichen Stand nach 30 Min. Spiel.
  const base = newGame(seed, 0);
  playActive(base, 10 * 60);
  const a = structuredClone(base);
  const b = structuredClone(base);
  const v0 = value(base);
  playActive(a, H);
  catchUp(b, b.lastSeen + H * 1000);
  const ga = value(a) + a.stats.produced.wood * 0 - v0;
  const pa = sum(a.stats.produced) - sum(base.stats.produced);
  const pb = sum(b.stats.produced) - sum(base.stats.produced);
  console.log(`Produziert in 1 h aktiv: ${pa.toFixed(0)}, offline: ${pb.toFixed(0)}, Faktor ${(pa / pb).toFixed(2)} (Ziel 2–3)`);
  void ga;
  // In Etappe 1 gibt es noch keine Nachbarschaftsboni, Kämpfe oder Ereignisse: der Faktor ist nur zur Info.
  console.log('  (Info: Der Zielwert wird ab Etappe 2 und 3 geprüft.)');
} else {
  const s = newGame(seed, 0);
  // Erste Sitzung: 10 Minuten aktiv
  playActive(s, 10 * 60);
  line('10 Min', s);
  checks.push(['In 10 Minuten stehen mindestens 5 Gebäude', s.buildings.length - 2 >= 5]);
  playActive(s, 20 * 60);
  line('30 Min', s);
  // Rest des Tages: 5 Besuche à 3 Minuten, dazwischen offline
  for (let day = 1; day <= 3; day++) {
    for (let v = 0; v < 5; v++) {
      catchUp(s, s.lastSeen + 3 * H * 1000);
      playActive(s, 3 * 60);
    }
    catchUp(s, s.lastSeen + 6 * H * 1000);
    playActive(s, 30 * 60);
    catchUp(s, s.lastSeen + 1.5 * H * 1000);
    line(`Tag ${day}`, s);
  }
  checks.push(['Zahlen bleiben lesbar (unter einigen Millionen)', RESOURCES.every((k) => s.resources[k] < 5e6)]);
}

console.log('\nLeitplanken:');
for (const [name, ok] of checks) console.log(`  ${ok ? '✓' : '✗'} ${name}`);
process.exitCode = checks.every(([, ok]) => ok) ? 0 : 1;
