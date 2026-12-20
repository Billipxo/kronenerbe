/**
 * Zeitraffer: spielt einen Run mit einem einfachen Bot durch und gibt die wichtigsten Kurven aus.
 * Nutzt genau dieselbe Spiellogik wie das Spiel (step, catchUp, build, upgrade, …).
 *
 *   npm run zeitraffer            → typischer Spieler: 5 kurze Besuche à 3 Min. + 1 × 30 Min. pro Tag
 *   npm run zeitraffer -- aktiv   → eine Stunde aktiv gegen eine Stunde offline
 */
import { writeFileSync } from 'node:fs';
import { exportCode } from '../src/save/backup';
import { BUILD_MENU, BUILDINGS } from '../src/game/buildings';
import { BLOCK, blockXY, frontierBlocks } from '../src/game/land';
import { catchUp } from '../src/game/offline';
import { claimQuest, currentEmpire, questDone } from '../src/game/quests';
import { RESEARCH } from '../src/game/research';
import {
  activeNeeds, build, buildCost, canAfford, cap, castleLevel, citizens, citizensByClass, covered, landProblem, lockedBy,
  neighborBonus, newGame, placeProblem, productionRates, researchProblem, satisfaction, settlementProgress, sendSettlers, startResearch, step,
  TICK, tileAt, upgrade, upgradeCost, upgradeProblem, workersNeeded,
} from '../src/game/sim';
import type { BuildingType, GameState, Need, Resource } from '../src/game/types';
import { RESOURCES } from '../src/game/types';
import { armyPower, campPower, PREPARED_RATIO } from '../src/game/military';
import { autoAbilities, battleTick, createBattle, finishBattle } from '../src/game/battle';

const seed = Number(process.env.SEED ?? 12345);
const H = 3600;
const sum = (c: Record<string, number | undefined>) => Object.values(c).reduce<number>((a, b) => a + (b ?? 0), 0);

const PRODUCER: [BuildingType, Resource, number][] = [
  ['woodcutter', 'wood', 1],
  ['quarry', 'stone', 0.6],
  ['farm', 'wheat', 0.5],
  ['fisher', 'fish', 0.4],
  ['mill', 'flour', 0.25],
  ['bakery', 'bread', 0.25],
  ['mine', 'ore', 0.2],
  ['smelter', 'iron', 0.1],
  ['smithy', 'weapons', 0.05],
];
const SERVICE: Partial<Record<Need, BuildingType>> = { water: 'well', safety: 'guardhouse', fun: 'tavern' };

const houses = (s: GameState) => s.buildings.filter((b) => b.type === 'house');

function bestSpot(s: GameState, t: BuildingType): [number, number] | null {
  let best: [number, number] | null = null;
  let bestScore = -Infinity;
  const sv = BUILDINGS[t].serves;
  for (let y = 0; y < s.size; y++)
    for (let x = 0; x < s.size; x++) {
      if (placeProblem(s, t, x, y)) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => tileAt(s, x + dx, y + dy)?.terrain);
      const nat = near.filter((n) => n === 'forest' || n === 'mountain' || n === 'water').length;
      let score = 0;
      if (t === 'quarry' || t === 'woodcutter' || t === 'fisher') score = nat;
      else score = -nat;
      if (t === 'farm' && tileAt(s, x, y)!.terrain === 'fertile') score += 3;
      score += neighborBonus(s, t, x, y) * 10;
      if (t === 'house') {
        for (const n of ['water', 'safety', 'fun'] as Need[])
          if (covered(s, { id: 0, type: 'house', x, y, level: 1 }, n)) score += 3;
      }
      if (sv) {
        for (const h of houses(s))
          if (Math.max(Math.abs(h.x - x), Math.abs(h.y - y)) <= sv.radius && !covered(s, h, sv.need)) score += 2;
      }
      if (score > bestScore) [bestScore, best] = [score, [x, y]];
    }
  return best;
}

function tryBuild(s: GameState, t: BuildingType) {
  if (!BUILD_MENU.includes(t) || lockedBy(s, t) || !canAfford(s, buildCost(s, t))) return false;
  const spot = bestSpot(s, t);
  return !!spot && build(s, t, spot[0], spot[1]).ok;
}

/** Ein vernünftiger, entspannter Spieler. Gibt true zurück, wenn er etwas getan hat. */
function botAct(s: GameState): boolean {
  // Aufträge einsammeln
  const g = currentEmpire(s);
  if (g && questDone(s, g) && claimQuest(s, -1)) return true;
  for (let i = 0; i < s.quests.slots.length; i++) {
    const sl = s.quests.slots[i];
    if ('quest' in sl && questDone(s, sl.quest) && claimQuest(s, i)) return true;
  }
  if ((s.camps.length || s.buildings.length >= 8) && !s.buildings.some((b) => b.type === 'barracks') && tryBuild(s, 'barracks')) return true;
  const castle = s.buildings.find((b) => b.type === 'castle')!;
  if (!upgradeProblem(s, castle) && s.buildings.length >= 4 + castle.level * 3) return upgrade(s, castle.id).ok;
  // Burg-Ausbau passt nicht ins Lager → Lagerhaus
  const cc = upgradeCost(castle, s);
  if (castle.level < 5 && RESOURCES.some((k) => (cc[k] ?? 0) > cap(s)) && tryBuild(s, 'storehouse')) return true;
  // Militär: Kaserne früh, dann Schießstand und Späher
  for (const t of ['range', 'scout'] as BuildingType[])
    if (s.buildings.length >= 6 && !s.buildings.some((b) => b.type === t) && !lockedBy(s, t) && reserveOk(s, buildCost(s, t)) && tryBuild(s, t)) return true;
  if (!s.research.current) for (const r of RESEARCH) if (!researchProblem(s, r.id)) return startResearch(s, r.id).ok;
  // Bedürfnisse: Versorgungsgebäude dort, wo Häuser unversorgt sind
  for (const n of activeNeeds(s)) {
    const t = SERVICE[n];
    if (t && houses(s).some((h) => !covered(s, h, n)) && tryBuild(s, t)) return true;
  }
  const prog = settlementProgress(s);
  const wantPeople = prog && citizens(s) < prog.parts[0].need;
  if ((workersNeeded(s) + 2 > citizens(s) || (wantPeople && reserveOk(s, buildCost(s, 'house')))) && tryBuild(s, 'house')) return true;
  // Neues Land, wenn kaum Platz bleibt
  const free = bestSpot(s, 'house') ? countFree(s) : 0;
  const needMountain = !lockedBy(s, 'mine') && !s.buildings.some((b) => b.type === 'mine') && !bestSpot(s, 'mine');
  if ((free < 6 || needMountain) && !s.expedition) {
    const score = (b: number) => meadows(s, b) + (needMountain ? terrainCount(s, b, 'mountain') * 10 : 0);
    const blocks = frontierBlocks(s).filter((b) => !landProblem(s, b)).sort((a, b) => score(b) - score(a));
    if (blocks.length && sendSettlers(s, blocks[0]).ok) return true;
  }
  // Erst je einen der Grundbetriebe, dann den knappsten Rohstoff stärken
  for (const t of ['woodcutter', 'farm', 'quarry', 'fisher', 'mill', 'bakery'] as BuildingType[])
    if (!s.buildings.some((b) => b.type === t) && !lockedBy(s, t)) return tryBuild(s, t);
  const rates = productionRates(s);
  const order = PRODUCER.filter(([t]) => !lockedBy(s, t) && (BUILDINGS[t].consumes ?? []).every((c) => rates[c.res] > 0 || s.resources[c.res] > 50)).sort((a, b) => rates[a[1]] / a[2] - rates[b[1]] / b[2]);
  for (const [t] of order) if (tryBuild(s, t)) return true;
  // Sonst ausbauen, was am wenigsten kostet
  const ups = s.buildings
    .filter((b) => b.type !== 'castle' && !upgradeProblem(s, b))
    .sort((a, b) => sum(upgradeCost(a, s)) - sum(upgradeCost(b, s)));
  if (ups.length && reserveOk(s, upgradeCost(ups[0], s))) return upgrade(s, ups[0].id).ok;
  return false;
}

/** Nicht alles für Kleinkram ausgeben, wenn die Burg als Nächstes dran ist. */
function reserveOk(s: GameState, c: Record<string, number | undefined>) {
  const castle = s.buildings.find((b) => b.type === 'castle')!;
  if (castle.level >= 5) return true;
  const cc = upgradeCost(castle, s);
  return RESOURCES.every((k) => !cc[k] || s.resources[k] - (c[k] ?? 0) >= Math.min(cc[k]!, cap(s)) * 0.5 || !c[k]);
}

function countFree(s: GameState) {
  let n = 0;
  for (let y = 0; y < s.size; y++) for (let x = 0; x < s.size; x++) if (!placeProblem(s, 'house', x, y)) n++;
  return n;
}
function terrainCount(s: GameState, b: number, terrain: string) {
  const [bx, by] = blockXY(b);
  let n = 0;
  for (let y = 0; y < BLOCK; y++) for (let x = 0; x < BLOCK; x++) if (tileAt(s, bx * BLOCK + x, by * BLOCK + y)!.terrain === terrain) n++;
  return n;
}
function meadows(s: GameState, b: number) {
  const [bx, by] = blockXY(b);
  let n = 0;
  for (let y = 0; y < BLOCK; y++) for (let x = 0; x < BLOCK; x++) {
    const t = tileAt(s, bx * BLOCK + x, by * BLOCK + y)!;
    if ((t.terrain === 'meadow' || t.terrain === 'fertile') && !t.river) n++;
  }
  return n;
}

let tAt = 0;
const fights: { at: number; win: boolean; seconds: number; ratio: number }[] = [];
const campTimes: number[] = [];
let seenCamps = new Set<number>();
/** Angreifen, wenn das Heer gut vorbereitet ist. Aktive Spieler setzen Fähigkeiten ein. */
function botFight(s: GameState, active: boolean) {
  for (const c of s.camps) if (!seenCamps.has(c.id)) { seenCamps.add(c.id); campTimes.push(tAt); }
  const camp = [...s.camps].sort((a, b) => campPower(a) - campPower(b))[0];
  if (!camp || armyPower(s) < PREPARED_RATIO * campPower(camp)) return;
  const ratio = armyPower(s) / campPower(camp);
  const b = createBattle(s, camp);
  while (!b.result) { if (active) autoAbilities(b); battleTick(b); }
  const r = finishBattle(s, b);
  fights.push({ at: tAt, win: r.win, seconds: r.seconds, ratio });
}
const milestones: Record<string, number> = {};
function mark(s: GameState) {
  const key = (k: string, ok: boolean) => { if (ok && milestones[k] === undefined) milestones[k] = tAt; };
  key('Kette läuft (Mehl)', s.stats.produced.flour > 0);
  key('Burg 2', castleLevel(s) >= 2);
  key('Burg 3', castleLevel(s) >= 3);
  key('Stadt', s.settlement >= 2);
  key('Burg 5', castleLevel(s) >= 5);
  key('Königreich', s.settlement >= 3);
  key('Erster Kampf', s.stats.battlesWon + s.stats.battlesLost > 0);
}

/** Aktive Zeit: alle 20 Sekunden handelt der Bot. */
function playActive(s: GameState, seconds: number) {
  for (let t = 0; t < seconds; t += TICK) {
    step(s, TICK);
    s.lastSeen += TICK * 1000;
    tAt += TICK;
    if (Math.round(t / TICK) % Math.round(20 / TICK) === 0) {
      for (let i = 0; i < 20 && botAct(s); i++);
      botFight(s, true);
      mark(s);
    }
  }
}
function away(s: GameState, seconds: number) {
  catchUp(s, s.lastSeen + seconds * 1000);
  tAt += seconds;
  mark(s);
}

function typicalDay(s: GameState, days: number) {
  if (s.simTime === 0) playActive(s, 30 * 60);
  for (let d = 0; d < days; d++) {
    for (let v = 0; v < 5; v++) {
      away(s, 3 * H);
      playActive(s, 3 * 60);
    }
    away(s, 6 * H);
    playActive(s, 30 * 60);
    away(s, 1.5 * H);
  }
}

function line(label: string, s: GameState) {
  const c = citizensByClass(s);
  const res = (['wood', 'stone', 'gold', 'fish', 'bread', 'iron'] as Resource[]).map((k) => `${k} ${Math.floor(s.resources[k])}`.padEnd(11)).join('');
  console.log(
    `${label.padEnd(8)} Geb. ${String(s.buildings.length).padStart(3)}  Burg ${castleLevel(s)}  Stufe ${s.settlement}  Land ${s.owned.length}  ` +
      `Bürger ${String(citizens(s)).padStart(3)} (${c.peasant}/${c.craftsman}/${c.noble})  Zufr. ${Math.round(satisfaction(s) * 100)}%  ` +
      `Forsch. ${s.research.done.length}  Auftr. ${s.stats.questsDone}  ${res}`,
  );
}
const fmtT = (t: number) => (t < 2 * H ? `${Math.round(t / 60)} Min` : t < 48 * H ? `${(t / H).toFixed(1)} Std` : `${(t / 86400).toFixed(1)} Tage`);

const mode = process.argv[2] ?? 'typisch';
const checks: [string, boolean][] = [];

if (mode === 'aktiv') {
  // Vergleich ab einem Stand nach einem typischen ersten Tag (nicht ganz am Anfang, wo jedes Gebäude viel ausmacht).
  const base = newGame(seed, 0);
  typicalDay(base, Number(process.env.TAGE ?? 1));
  // Wie ein Spieler, der vor dem Weggehen seine Vorräte ausgibt: Lager auf ein Drittel leeren, damit es nicht gleich voll ist.
  for (const k of RESOURCES) base.resources[k] = Math.min(base.resources[k], cap(base) / 3);
  const a = structuredClone(base);
  const b = structuredClone(base);
  playActive(a, H);
  catchUp(b, b.lastSeen + H * 1000);
  const gold = (x: GameState) => sum(x.stats.produced) - sum(base.stats.produced);
  const f = gold(a) / gold(b);
  console.log(`Produziert in 1 Std. aktiv: ${gold(a).toFixed(0)}, offline: ${gold(b).toFixed(0)}, Faktor ${f.toFixed(2)} (Ziel 2–3)`);
  checks.push(['Aktiv bringt etwa 2–3 × so viel wie offline', f >= 1.8 && f <= 3.5]);
} else {
  const s = newGame(seed, 0);
  playActive(s, 10 * 60);
  line('10 Min', s);
  checks.push(['In 10 Minuten stehen mindestens 5 Gebäude', s.buildings.length - 2 >= 5]);
  playActive(s, 20 * 60);
  line('30 Min', s);
  s.simTime = Math.max(s.simTime, 1);
  for (let day = 1; day <= Number(process.env.TAGE ?? 5); day++) {
    typicalDay(s, 1);
    line(`Tag ${day}`, s);
  }
  if (process.env.DEBUG) {
    for (const t of ['mine', 'smelter', 'smithy', 'tavern', 'house'] as BuildingType[]) {
      const probs: Record<string, number> = {};
      for (let y = 0; y < s.size; y++) for (let x = 0; x < s.size; x++) { const p = placeProblem(s, t, x, y) ?? 'ok'; probs[p] = (probs[p] ?? 0) + 1; }
      console.log(t, lockedBy(s, t), buildCost(s, t), probs.ok, probs.neighbor, s.buildings.filter((b) => b.type === t).length);
    }
    console.log('frontier', frontierBlocks(s).map((b) => landProblem(s, b)), s.expedition, s.resources.ore, s.resources.fish);
    console.log(s.buildings.reduce<Record<string, number>>((a, b) => ((a[b.type] = (a[b.type] ?? 0) + 1), a), {}));
  }
  if (process.env.EXPORT) writeFileSync(process.env.EXPORT, exportCode(s));
  console.log('\nMeilensteine:');
  for (const [k, t] of Object.entries(milestones)) console.log(`  ${k.padEnd(20)} nach ${fmtT(t)}`);
  checks.push(['Erste Produktionskette läuft in den ersten 30 Minuten', (milestones['Kette läuft (Mehl)'] ?? Infinity) <= 30 * 60]);
  const k = milestones['Königreich'] ?? Infinity;
  checks.push(['Königreich nach etwa 3 Tagen (2–4)', k >= 2 * 86400 && k <= 4 * 86400]);
  const won = fights.filter((f) => f.win).length;
  const dur = fights.map((f) => f.seconds);
  const gaps = campTimes.slice(1).map((t, i) => t - campTimes[i]);
  console.log(`\nKämpfe: ${fights.length}, gewonnen ${won}, Dauer ${Math.min(...dur).toFixed(0)}–${Math.max(...dur).toFixed(0)} s, Lager entstanden: ${campTimes.length}, offen: ${s.camps.length}, Burg-Leben ${s.lives}`);
  console.log(`Abstand zwischen Lagern (Spielzeit): ${gaps.map((g) => (g / 60).toFixed(0)).join(', ')} Min`);
  console.log(`Heer: ${Object.entries(s.army).map(([k, t]) => `${k} ${t.count}`).join(', ')}, Helden ${s.heroes.map((h) => `${h.id} ${h.level}`).join(', ')}`);
  if (process.env.KAMPF) for (const f of fights) console.log(`  ${fmtT(f.at).padEnd(9)} ${f.win ? 'Sieg' : 'Nied.'} ${f.seconds.toFixed(0)} s  Verhältnis ${f.ratio.toFixed(2)}`);
  const first = milestones['Erster Kampf'] ?? Infinity;
  checks.push(['Erster Kampf nach 10–15 Minuten Spiel', first >= 8 * 60 && first <= 15 * 60]);
  const near = fights.filter((f) => f.ratio <= 1.2).map((f) => f.seconds);
  checks.push(['Knappe Kämpfe dauern etwa 30–90 Sekunden', near.length > 0 && near.every((d) => d >= 20 && d <= 90.2)]);
  checks.push(['Kein Kampf unter 15 Sekunden', dur.every((d) => d >= 15)]);
  checks.push(['Vorbereitet gewinnt man meistens', fights.length > 0 && won / fights.length >= 0.75]);
  checks.push(['Zahlen bleiben lesbar (unter einigen Millionen)', RESOURCES.every((r) => s.resources[r] < 5e6)]);
}

console.log('\nLeitplanken:');
for (const [name, ok] of checks) console.log(`  ${ok ? '✓' : '✗'} ${name}`);
process.exitCode = checks.every(([, ok]) => ok) ? 0 : 1;
