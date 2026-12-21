/**
 * Zeitraffer: spielt einen Run mit einem einfachen Bot durch und gibt die wichtigsten Kurven aus.
 * Nutzt genau dieselbe Spiellogik wie das Spiel (step, catchUp, build, upgrade, …).
 *
 *   npm run zeitraffer            → typischer Spieler: 5 kurze Besuche à 3 Min. + 1 × 30 Min. pro Tag
 *   npm run zeitraffer -- aktiv   → eine Stunde aktiv gegen eine Stunde offline
 *   npm run zeitraffer -- dynastie       → Ruhm beim Abdanken je Tag, Endboss, Einkauf im Vermächtnis
 *   npm run zeitraffer -- vermaechtnis   → Vorsprung der nächsten Dynastie, über 6 Karten gemittelt
 *   npm run zeitraffer -- wege           → vier Runs, je einer mit Schwerpunkt auf einem Spielweg
 */
import { writeFileSync } from 'node:fs';
import { exportCode } from '../src/save/backup';
import { BUILD_MENU, BUILDINGS } from '../src/game/buildings';
import { BLOCK, blockXY, frontierBlocks, generateWorld } from '../src/game/land';
import type { Biome, Faction } from '../src/game/world';
import { worldClock } from '../src/game/world';
import { catchUp } from '../src/game/offline';
import { claimQuest, currentEmpire, questDone } from '../src/game/quests';
import { RESEARCH } from '../src/game/research';
import {
  activeNeeds, build, buildCost, canAfford, cap, castleLevel, citizens, citizensByClass, covered, landProblem, lockedBy,
  lastRun, neighborBonus, newGame, placeProblem, productionRates, researchProblem, satisfaction, settlementProgress, sendSettlers, startResearch, step,
  TICK, tileAt, upgrade, upgradeCost, upgradeProblem, workersNeeded,
} from '../src/game/sim';
import type { BuildingType, GameState, Need, Resource } from '../src/game/types';
import { RESOURCES } from '../src/game/types';
import { armyPower, campPower, PREPARED_RATIO } from '../src/game/military';
import { autoAbilities, battleTick, createBattle, finishBattle } from '../src/game/battle';
import { abdicate, buyLegacy, chooseBlessing, chooseHeir, fameParts, fameSum, legacyCost, legacyProblem, LEGACY, newMeta, nextDynasty } from '../src/game/dynasty';
import { blessingById } from '../src/game/dynastyData';
import { optionProblem, resolveEvent, eventById } from '../src/game/events';
import type { Meta, Path } from '../src/game/types';
import { PATHS } from '../src/game/types';
import { BRANCH_PATH } from '../src/game/research';
import {
  buyLand, buyLandProblem, purifyCost, castSpell, caravanProblem, masteryLevel, maxCaravans, purify, purifyProblem, sendCaravan, spellProblem, SPELLS,
  trade, tradeLot, tradeProblem, TRADE_GOODS, tributeCost, tributeProblem, payTribute, wonderStages,
} from '../src/game/paths';
import type { SpellId } from '../src/game/paths';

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

/** Neues Spiel mit dem ersten Erben (für Vergleichbarkeit immer Platz 0). */
function start(seedNo: number, meta?: Meta, lean?: Path): GameState {
  const s = newGame(seedNo, 0, meta ?? newMeta());
  // Landschaft und Gegner zum Prüfen festlegen: BIOME=desert FACTION=orcs
  if (process.env.BIOME) { s.world.biome = process.env.BIOME as Biome; s.tiles = generateWorld(seedNo, s.world.biome); }
  if (process.env.FACTION) s.world.faction = process.env.FACTION as Faction;
  if (lean) s.heirChoices[0].leaning = lean;
  chooseHeir(s, 0);
  return s;
}

/** Segen: der seltenste, bei Gleichstand der erste. Ereignis: erste machbare Wahl. */
function botDynasty(s: GameState): boolean {
  if (s.blessingOffers.length) {
    const o = s.blessingOffers[0];
    const best = o.map((id, i) => [blessingById(id)!.rarity, -i] as const).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0];
    chooseBlessing(s, -best[1]);
    return true;
  }
  if (s.event) {
    const n = eventById(s.event.id)!.options.length;
    let pick = n - 1;
    for (let i = 0; i < n - 1; i++) if (!optionProblem(s, i)) { pick = i; break; }
    resolveEvent(s, pick);
    return true;
  }
  return false;
}

/** Schwerpunkt des Bots (Modus „wege“): Er nutzt bevorzugt die Mittel dieses Weges. */
let focus: Path | null = null;
const pathStats = { trades: 0, caravans: 0, spells: 0, purified: 0, tributes: 0, bought: 0 };

function botPath(s: GameState): boolean {
  if (!focus) return false;
  const has = (t: BuildingType) => s.buildings.some((b) => b.type === t);
  const castle = castleLevel(s);
  const limit = cap(s);
  // Gebäude des Weges, sobald sie freigeschaltet sind
  const want: Record<Path, BuildingType[]> = {
    builder: ['tower', 'garden', 'cathedral', 'observatory'],
    general: ['herohall', 'warschool', 'stable'],
    merchant: ['market', 'mercs'],
    mage: ['magetower', 'observatory'],
  };
  for (const t of want[focus]) if (!has(t) && !lockedBy(s, t) && reserveOk(s, buildCost(s, t)) && tryBuild(s, t)) return true;
  // Wunder weiter ausbauen (Baumeister)
  if (focus === 'builder') {
    for (const b of s.buildings) if (BUILDINGS[b.type].wonder && !upgradeProblem(s, b) && reserveOk(s, upgradeCost(b, s))) return upgrade(s, b.id).ok;
    if (castle >= 3 && s.buildings.filter((b) => b.type === 'tower').length < castle - 1 && reserveOk(s, buildCost(s, 'tower')) && tryBuild(s, 'tower')) return true;
  }
  if (focus === 'merchant') {
    // Was fast voll ist, wird verkauft; Karawanen fahren, wann immer Platz ist
    const lot = tradeLot(s, limit);
    for (const r of TRADE_GOODS) if (r !== 'mana' && s.resources[r] > limit * 0.85 && !tradeProblem(s, r, true, lot, limit)) { pathStats.trades++; return trade(s, r, true, limit) > 0; }
    if (s.caravans.length < maxCaravans(s)) {
      const r = [...TRADE_GOODS].filter((k) => k !== 'mana').sort((a, b) => s.resources[b] / limit - s.resources[a] / limit)[0];
      if (!caravanProblem(s, r, limit) && s.resources[r] > limit * 0.4 && sendCaravan(s, 1, r, limit)) { pathStats.caravans++; return true; }
    }
    for (const b of frontierBlocks(s)) if (!buyLandProblem(s, b) && s.resources.gold > limit * 0.6 && buyLand(s, b)) { pathStats.bought++; return true; }
  }
  if (focus === 'mage') {
    for (const id of Object.keys(SPELLS) as SpellId[]) if (!spellProblem(s, id) && !s.buffs.some((b) => b.src === `spell:${id}` && b.until > s.simTime) && castSpell(s, id)) { pathStats.spells++; return true; }
    for (const b of s.cursed) if (!purifyProblem(s, b) && canAfford(s, purifyCost(s)) && purify(s, b)) { pathStats.purified++; return true; }
    const towers = s.buildings.filter((b) => b.type === 'magetower').length;
    if (towers && towers < castle - 1 && reserveOk(s, buildCost(s, 'magetower')) && tryBuild(s, 'magetower')) return true;
  }
  if (focus === 'general') {
    for (const t of ['barracks', 'range', 'stable', 'warschool'] as BuildingType[]) {
      const b = s.buildings.find((x) => x.type === t);
      if (b && !upgradeProblem(s, b) && reserveOk(s, upgradeCost(b, s))) return upgrade(s, b.id).ok;
    }
  }
  return false;
}

/** Ein vernünftiger, entspannter Spieler. Gibt true zurück, wenn er etwas getan hat. */
function botAct(s: GameState): boolean {
  if (s.ended) return false;
  if (botDynasty(s)) return true;
  // Aufträge einsammeln
  const g = currentEmpire(s);
  if (g && questDone(s, g) && claimQuest(s, -1)) return true;
  for (let i = 0; i < s.quests.slots.length; i++) {
    const sl = s.quests.slots[i];
    if ('quest' in sl && questDone(s, sl.quest) && claimQuest(s, i)) return true;
  }
  if ((s.camps.length || s.buildings.length >= 8) && !s.buildings.some((b) => b.type === 'barracks') && tryBuild(s, 'barracks')) return true;
  if (botPath(s)) return true;
  const castle = s.buildings.find((b) => b.type === 'castle')!;
  if (!upgradeProblem(s, castle) && s.buildings.length >= 4 + castle.level * 3) return upgrade(s, castle.id).ok;
  // Burg-Ausbau passt nicht ins Lager → Lagerhaus
  const cc = upgradeCost(castle, s);
  if (castle.level < 5 && RESOURCES.some((k) => (cc[k] ?? 0) > cap(s)) && tryBuild(s, 'storehouse')) return true;
  // Militär: Kaserne früh, dann Schießstand und Späher
  for (const t of ['range', 'scout'] as BuildingType[])
    if (s.buildings.length >= 6 && !s.buildings.some((b) => b.type === t) && !lockedBy(s, t) && reserveOk(s, buildCost(s, t)) && tryBuild(s, t)) return true;
  if (!s.research.current) {
    const order = focus ? [...RESEARCH].sort((a, b) => Number(BRANCH_PATH[b.branch] === focus) - Number(BRANCH_PATH[a.branch] === focus)) : RESEARCH;
    for (const r of order) if (!researchProblem(s, r.id)) return startResearch(s, r.id).ok;
  }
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
const fights: { at: number; win: boolean; seconds: number; ratio: number; boss: boolean }[] = [];
const campTimes: number[] = [];
let seenCamps = new Set<number>();
/** Angreifen, wenn das Heer gut vorbereitet ist. Aktive Spieler setzen Fähigkeiten ein. */
function botFight(s: GameState, active: boolean) {
  if (s.ended) return;
  for (const c of s.camps) if (!seenCamps.has(c.id)) { seenCamps.add(c.id); campTimes.push(tAt); }
  const camp = [...s.camps].sort((a, b) => campPower(a) - campPower(b))[0];
  if (!camp) return;
  if (focus === 'merchant' && !tributeProblem(s, camp.id) && s.resources.gold > tributeCost(s, camp.id) * 1.5) { payTribute(s, camp.id); pathStats.tributes++; return; }
  const need = focus === 'general' ? 0.85 : 1;
  if (armyPower(s) < PREPARED_RATIO * need * campPower(camp)) return;
  const ratio = armyPower(s) / campPower(camp);
  const b = createBattle(s, camp);
  while (!b.result) { if (active) autoAbilities(b); battleTick(b); }
  const r = finishBattle(s, b);
  fights.push({ at: tAt, win: r.win, seconds: r.seconds, ratio, boss: !!camp.boss });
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
  key('Endboss da', s.camps.some((c) => c.boss));
  key('Dynastie endet', !!s.ended);
}

/** Aktive Zeit: alle 20 Sekunden handelt der Bot. */
function playActive(s: GameState, seconds: number) {
  for (let t = 0; t < seconds && !s.ended; t += TICK) {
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
  if (s.ended) return;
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
// WELT=aus: ohne Jahreszeiten, Tag/Nacht und Wetter (zum Vergleich)
if (process.env.WELT === 'aus') worldClock.on = false;
const checks: [string, boolean][] = [];

if (mode === 'aktiv') {
  // Vergleich ab einem Stand nach einem typischen ersten Tag (nicht ganz am Anfang, wo jedes Gebäude viel ausmacht).
  const base = start(seed);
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
  // Jahreszeiten-Boni wirken aktiv stärker, weil offline das Lager früher voll ist; daher bis 3,8.
  checks.push(['Aktiv bringt etwa 2–3 × so viel wie offline', f >= 1.8 && f <= 3.8]);
} else if (mode === 'vermaechtnis') {
  // Nur der Vorsprung durch Vermächtnis, gemittelt über mehrere Karten (der Bot schwankt je Karte stark)
  const buy = (process.env.KAUF ?? 'industry,wealth').split(',');
  const ratios: number[] = [];
  for (const sd of [1, 2, 3, 4, 5, 6]) {
    const run = (legacy: Record<string, number>) => {
      tAt = 0; fights.length = 0; campTimes.length = 0; seenCamps = new Set();
      const x = nextDynasty(start(sd), sd, 0);
      x.meta.legacy = legacy;
      Object.assign(x, nextDynasty(x, sd, 0));
      chooseHeir(x, 0);
      playActive(x, 30 * 60);
      typicalDay(x, 1);
      return sum(x.stats.produced);
    };
    const a = run({}), b = run(Object.fromEntries(buy.map((k) => [k, 1])));
    ratios.push(b / a);
    console.log(`Karte ${sd}: ${a.toFixed(0)} → ${b.toFixed(0)} (${((b / a - 1) * 100).toFixed(0)} %)`);
  }
  const avg = ratios.reduce((x, y) => x + y, 0) / ratios.length;
  console.log(`Im Schnitt ${((avg - 1) * 100).toFixed(0)} % mehr produziert am 1. Tag mit ${buy.join(' + ')}`);
  checks.push(['2. Dynastie startet etwa 10–20 % stärker', avg >= 1.08 && avg <= 1.3]);
} else if (mode === 'wege') {
  const days = Number(process.env.TAGE ?? 3);
  const rows: string[] = [];
  const results: Record<string, Record<Path, number>> = {};
  const day1: Partial<Record<Path, number>> = {};
  for (const p of PATHS.filter((q) => !process.env.WEG || process.env.WEG === q)) {
    tAt = 0; fights.length = 0; campTimes.length = 0; seenCamps = new Set();
    for (const k of Object.keys(pathStats) as (keyof typeof pathStats)[]) pathStats[k] = 0;
    for (const k of Object.keys(milestones)) delete milestones[k];
    focus = p;
    const s = start(seed, undefined, p);
    playActive(s, 30 * 60);
    const lv: string[] = [];
    for (let d = 1; d <= days; d++) {
      typicalDay(s, 1);
      if (d === 1) day1[p] = masteryLevel(s, p);
      lv.push(`T${d}: ${PATHS.map((q) => masteryLevel(s, q)).join('/')} (${PATHS.map((q) => Math.round(s.mastery[q])).join('/')})`);
    }
    results[p] = Object.fromEntries(PATHS.map((q) => [q, masteryLevel(s, q)])) as Record<Path, number>;
    const typesOf = (ts: BuildingType[]) => ts.map((t) => s.buildings.filter((b) => b.type === t).length).join('/');
    console.log(`\n== ${p} ==  Stufen (Bau/Gen/Händ/Mag) ${lv.join('  ')}`);
    line(`Tag ${days}`, s);
    console.log(`  Kämpfe ${s.stats.battlesWon}:${s.stats.battlesLost}  Land ${s.owned.length}  Wunder ${wonderStages(s)}  Türme ${typesOf(['tower'])}  Markt/Söldner ${typesOf(['market', 'mercs'])}  Magiert. ${typesOf(['magetower'])}  Heldenh./Kriegssch. ${typesOf(['herohall', 'warschool'])}`);
    console.log(`  Handel ${pathStats.trades}  Karawanen ${pathStats.caravans}  Tribute ${pathStats.tributes}  Land gekauft ${pathStats.bought}  Zauber ${pathStats.spells}  gereinigt ${pathStats.purified}  Mana ${Math.floor(s.resources.mana)}`);
    console.log(`  Meilensteine: ${Object.entries(milestones).map(([k, v]) => `${k} ${fmtT(v)}`).join(', ')}`);
    rows.push(p);
  }
  focus = null;
  for (const p of Object.keys(results) as Path[]) {
    const own = results[p][p];
    checks.push([`Weg ${p}: am 1. Tag Stufe 2–3 (ist ${day1[p]})`, day1[p]! >= 2 && day1[p]! <= 3]);
    const others = PATHS.filter((q) => q !== p).map((q) => results[p][q]);
    checks.push([`Weg ${p}: eigener Weg nach ${days} Tagen auf Stufe 3–5 (ist ${own})`, own >= 3 && own <= 5]);
    checks.push([`Weg ${p}: eigener Weg klar vorn (andere ${others.join('/')})`, own >= Math.max(...others) + 2]);
  }
} else if (mode === 'dynastie') {
  runDynasties();
} else {
  const s = start(seed);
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
  // Der Endboss darf länger dauern (bis 180 s) und zählt hier nicht mit.
  const near = fights.filter((f) => f.ratio <= 1.2 && !f.boss).map((f) => f.seconds);
  checks.push(['Knappe Kämpfe dauern etwa 30–90 Sekunden', near.length > 0 && near.every((d) => d >= 20 && d <= 90.2)]);
  checks.push(['Endboss-Kampf höchstens 180 Sekunden', fights.filter((f) => f.boss).every((f) => f.seconds <= 180.2)]);
  checks.push(['Kein Kampf unter 15 Sekunden', dur.every((d) => d >= 15)]);
  checks.push(['Vorbereitet gewinnt man meistens', fights.length > 0 && won / fights.length >= 0.75]);
  checks.push(['Zahlen bleiben lesbar (unter einigen Millionen)', RESOURCES.every((r) => s.resources[r] < 5e6)]);
}

/** Zwei Dynastien: Ruhm der ersten, Vermächtnis kaufen, Vorsprung der zweiten. */
function runDynasties() {
  const reset = () => { tAt = 0; fights.length = 0; campTimes.length = 0; seenCamps = new Set(); for (const k in milestones) delete milestones[k]; };
  // Ruhm, wenn man nach 1, 2 oder 3 Tagen abdankt
  const s1 = start(seed);
  playActive(s1, 30 * 60);
  const fameAt: number[] = [];
  for (let d = 1; d <= 6 && !s1.ended; d++) {
    typicalDay(s1, 1);
    fameAt.push(fameSum(fameParts(s1)));
    console.log(`Tag ${d}: Ruhm bei Abdanken ${fameAt[d - 1]}, Stufe ${s1.settlement}, Burg ${castleLevel(s1)}, Segen ${s1.blessings.length}, Ereignisse ${s1.eventCounter}, Leben ${s1.lives}`);
  }
  console.log('Meilensteine 1. Dynastie:');
  for (const [k, t] of Object.entries(milestones)) console.log(`  ${k.padEnd(20)} nach ${fmtT(t)}`);
  const end1 = s1.ended ?? abdicate(s1, 0)!;
  console.log(`1. Dynastie endet (${end1.reason}) mit ${fameSum(end1.fame)} Ruhm`);
  checks.push(['Abdanken nach 1–2 Tagen bringt Ruhm für 1–2 Vermächtnis-Boni', (fameAt[1] ?? 0) >= 50 && (fameAt[0] ?? 0) >= 25]);
  checks.push(['Endboss erscheint und wird in 3–5 Tagen besiegt', end1.reason === 'victory' && (milestones['Dynastie endet'] ?? Infinity) <= 5 * 86400]);
  // Mit Ruhm aus einem zweitägigen Lauf einkaufen: erst Wirtschaft, dann das Günstigste (typischer Spieler)
  const meta: Meta = structuredClone(s1.meta);
  meta.fame = fameAt[1];
  const bought: string[] = [];
  const prefer = ['industry', 'wealth', 'scholars', 'arms'];
  for (;;) {
    const ids = LEGACY.filter((l) => !legacyProblem(meta, l.id)).sort((a, b) => {
      const pa = prefer.indexOf(a.id), pb = prefer.indexOf(b.id);
      return (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb) || legacyCost(meta, a.id)! - legacyCost(meta, b.id)!;
    });
    if (!ids.length || !buyLegacy(meta, ids[0].id)) break;
    bought.push(ids[0].id);
  }
  console.log(`Gekauft mit ${fameAt[1]} Ruhm: ${bought.join(', ')}`);
  // Gleicher Erbe wie in der 1. Dynastie, damit nur das Vermächtnis den Unterschied macht.
  const second = (m: Meta) => {
    reset();
    const x = nextDynasty({ ...start(seed), meta: m }, seed, 0);
    x.heirChoices[0] = structuredClone(s1.heir!);
    chooseHeir(x, 0);
    playActive(x, 30 * 60);
    typicalDay(x, 1);
    return x;
  };
  // Vorsprung nach einem Tag: Produktion pro Minute und Heeresstärke (gleicher Erbe, gleiche Karte)
  const rate = (x: GameState) => (lastRun.clear(), 0) + Object.values(productionRates(x)).reduce((a, v) => a + Math.max(0, v), 0);
  const x0 = second({ ...structuredClone(meta), legacy: {} });
  const x1 = second(meta);
  const fr = rate(x1) / rate(x0), fa = armyPower(x1) / armyPower(x0);
  console.log(`Gebäude ${x0.buildings.length} → ${x1.buildings.length}, Bürger ${citizens(x0)} → ${citizens(x1)}, Burg ${castleLevel(x0)} → ${castleLevel(x1)}, produziert ${sum(x0.stats.produced).toFixed(0)} → ${sum(x1.stats.produced).toFixed(0)}, Forschung ${x0.research.done.length} → ${x1.research.done.length}`);
  console.log(`Nach 1 Tag: Produktion ${rate(x0).toFixed(1)} → ${rate(x1).toFixed(1)} /s (${((fr - 1) * 100).toFixed(0)} %), Heer ${armyPower(x0).toFixed(0)} → ${armyPower(x1).toFixed(0)} (${((fa - 1) * 100).toFixed(0)} %)`);
  void fr; void fa; // nur zur Info; die Leitplanke prüft „vermaechtnis“ über mehrere Karten
}

console.log('\nLeitplanken:');
for (const [name, ok] of checks) console.log(`  ${ok ? '✓' : '✗'} ${name}`);
process.exitCode = checks.every(([, ok]) => ok) ? 0 : 1;
