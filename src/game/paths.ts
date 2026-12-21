/**
 * Die vier Spielwege (Etappe 5): Meisterschaft, Markt und Karawanen, Tribut, Landkauf, Eroberung,
 * Zauber und verfluchtes Land. Reine Spiellogik ohne Darstellung.
 */
import { STORM_CARAVAN, weatherAt, worldClock } from './world';
import { BUILDINGS, WONDERS } from './buildings';
import { allEffects } from './effects';
import { BLOCKS, blockXY, landBuyable, startBlocks } from './land';
import { hash, mulberry32 } from './rng';
import { PATHS } from './types';
import type { Cost, GameState, Path, Resource, UnitType } from './types';
import type { Effect } from './research';
import { campPower } from './military';
import { canAfford, cap, castleLevel, landCost, landProblem, pay } from './sim';

/* ---------------- Meisterschaft ---------------- */

/** Punkte für Stufe 0 bis 5. */
export const MASTERY_AT = [0, 100, 300, 700, 1400, 2500];
export const MAX_MASTERY = 5;
/** Die Neigung des Herrschers: startet auf Stufe 1 und wächst um so viel schneller. */
export const LEANING_GAIN = 1.5;

/** Was jede Stufe freischaltet (Stufe 1 bis 5). */
export const PERKS: Record<Path, string[]> = {
  builder: ['settlers', 'tower', 'wonders', 'ballista', 'masterwork'],
  general: ['conquer', 'herohall', 'warschool', 'spoils', 'glory'],
  merchant: ['tribute', 'caravans', 'buyLand', 'mercs', 'guild'],
  mage: ['fireball', 'spells', 'purify', 'golems', 'archmage'],
};

export function masteryLevel(s: GameState, p: Path): number {
  const pts = s.mastery?.[p] ?? 0;
  let l = 0;
  while (l < MAX_MASTERY && pts >= MASTERY_AT[l + 1]) l++;
  return l;
}

export const hasPerk = (s: GameState, p: Path, level: number) => masteryLevel(s, p) >= level;

export function masteryProgress(s: GameState, p: Path) {
  const level = masteryLevel(s, p);
  const pts = s.mastery[p];
  if (level >= MAX_MASTERY) return { level, share: 1, pts, next: null as number | null };
  const a = MASTERY_AT[level], b = MASTERY_AT[level + 1];
  return { level, share: (pts - a) / (b - a), pts, next: b };
}

export function masteryGainFactor(s: GameState, p: Path): number {
  let f = s.heir?.leaning === p ? LEANING_GAIN : 1;
  for (const e of allEffects(s)) if (e.kind === 'mastery' && e.path === p) f *= 1 + e.pct / 100;
  return f;
}


/** Punkte gutschreiben. Gibt die neue Stufe zurück, wenn eine erreicht wurde, sonst 0. */
export function gainMastery(s: GameState, p: Path, pts: number): number {
  if (!s.mastery || pts <= 0 || s.ended) return 0;
  const before = masteryLevel(s, p);
  s.mastery[p] += pts * masteryGainFactor(s, p);
  const after = masteryLevel(s, p);
  if (s.meta.mastered[p] < after) s.meta.mastered[p] = after;
  if (after > before) {
    (s.masteryUps ??= []).push({ path: p, level: after });
    return after;
  }
  return 0;
}

/** Wirkungen aus Meisterschaft und Wunderbauten. */
export function pathEffects(s: GameState): Effect[] {
  if (!s.mastery) return [];
  const out: Effect[] = [];
  const L = (p: Path) => masteryLevel(s, p);
  if (L('builder') >= 1) out.push({ kind: 'settlers', pct: 25 }, { kind: 'cost', target: 'land', pct: 25 });
  if (L('builder') >= 4) out.push({ kind: 'unlock', unit: 'ballista' });
  if (L('builder') >= 5) out.push({ kind: 'cost', target: 'upgrade', pct: 20 }, { kind: 'build', pct: 10 });
  if (L('general') >= 2) out.push({ kind: 'heroXp', pct: 50 });
  if (L('general') >= 3) out.push({ kind: 'army', stat: 'xp', pct: 50 }, { kind: 'unlock', unit: 'knight' });
  if (L('general') >= 4) out.push({ kind: 'loot', pct: 50 });
  if (L('general') >= 5) out.push({ kind: 'army', stat: 'atk', pct: 15 }, { kind: 'army', stat: 'hp', pct: 15 });
  if (L('merchant') >= 4) out.push({ kind: 'unlock', unit: 'merc' });
  if (L('merchant') >= 5) out.push({ kind: 'gold', pct: 25 }, { kind: 'trade', pct: 15 });
  if (L('mage') >= 4) out.push({ kind: 'unlock', unit: 'golem' });
  if (L('mage') >= 5) out.push({ kind: 'prod', types: ['magetower'], pct: 50 }, { kind: 'spell', pct: 30 });
  for (const b of s.buildings) {
    const w = BUILDINGS[b.type].wonder;
    if (w) out.push(...w(b.level));
  }
  return out;
}

/** Welche Meisterschaft eine Einheit der Spielwege freischaltet. */
export const UNIT_PERK: Partial<Record<UnitType, [Path, number]>> = {
  ballista: ['builder', 4], knight: ['general', 3], merc: ['merchant', 4], golem: ['mage', 4],
};

/** Der Weg mit der höchsten Meisterschaft (bei Gleichstand die Neigung). */
export function mainPath(s: GameState): Path {
  let best: Path = s.heir?.leaning ?? 'builder';
  for (const p of PATHS) if (s.mastery[p] > s.mastery[best]) best = p;
  return best;
}

export function wonderStages(s: GameState): number {
  return s.buildings.filter((b) => WONDERS.includes(b.type)).reduce((a, b) => a + b.level, 0);
}

/* ---------------- Markt ---------------- */

export const TRADE_GOODS: Resource[] = ['wood', 'stone', 'wheat', 'fish', 'flour', 'bread', 'ore', 'iron', 'weapons', 'armor', 'mana'];
export const BASE_PRICE: Partial<Record<Resource, number>> = {
  wood: 1, stone: 1.2, wheat: 0.8, fish: 1, flour: 2, bread: 3, ore: 2, iron: 5, weapons: 14, armor: 14, mana: 4,
};
/** Preise schwanken um bis zu ±25 % in Wellen von 2 bis 5 Stunden. */
export const PRICE_SWING = 0.25;
/** Spanne zwischen Kauf- und Verkaufspreis. */
export const SPREAD = 0.2;
/** Marktdruck klingt in etwa einer Stunde ab. */
export const PRESSURE_DECAY = 3600;

export const markets = (s: GameState) => s.buildings.filter((b) => b.type === 'market');
export const hasMarket = (s: GameState) => markets(s).length > 0;

function tradePct(s: GameState): number {
  return allEffects(s).reduce((a, e) => a + (e.kind === 'trade' ? e.pct : 0), 0) / 100;
}

/** Mittlerer Preis in Gold je Einheit, mit Welle und Marktdruck. */
export function marketPrice(s: GameState, r: Resource): number {
  const base = BASE_PRICE[r] ?? 1;
  const rnd = mulberry32(hash(s.seed, 7070, TRADE_GOODS.indexOf(r)));
  const period = (2 + rnd() * 3) * 3600;
  const phase = rnd() * Math.PI * 2;
  const wave = 1 + PRICE_SWING * Math.sin((s.simTime / period) * Math.PI * 2 + phase);
  const press = Math.min(1.6, Math.max(0.5, Math.exp(-(s.market[r] ?? 0))));
  return base * wave * press;
}

export function spread(s: GameState): number {
  return Math.max(0.04, SPREAD * (1 - tradePct(s)));
}
export const sellPrice = (s: GameState, r: Resource) => marketPrice(s, r) * (1 - spread(s));
export const buyPrice = (s: GameState, r: Resource) => marketPrice(s, r) * (1 + spread(s));

/** Handelsmenge je Klick: wächst mit dem Lager. */
export function tradeLot(_s: GameState, capValue: number): number {
  return Math.max(10, Math.round((capValue * 0.05) / 10) * 10);
}

/** Herausforderung „Kein Handel“. */
const noTrade = (s: GameState) => (s.challenges ?? []).includes('notrade');

export type TradeProblem = 'market' | 'goods' | 'gold' | 'full' | null;

export function tradeProblem(s: GameState, r: Resource, sell: boolean, lot: number, capValue: number): TradeProblem {
  if (!hasMarket(s) || noTrade(s)) return 'market';
  if (sell) {
    if (s.resources[r] < lot) return 'goods';
    if (s.resources.gold >= capValue) return 'full';
  } else {
    if (s.resources.gold < Math.ceil(buyPrice(s, r) * lot)) return 'gold';
    if (s.resources[r] + lot > capValue) return 'full';
  }
  return null;
}

/** Ein Los verkaufen (sell) oder kaufen. Gibt den Goldbetrag zurück oder 0. */
export function trade(s: GameState, r: Resource, sell: boolean, capValue: number): number {
  const lot = tradeLot(s, capValue);
  if (tradeProblem(s, r, sell, lot, capValue)) return 0;
  const press = lot / Math.max(100, capValue * 0.5);
  if (sell) {
    const gold = Math.floor(sellPrice(s, r) * lot);
    s.resources[r] -= lot;
    s.resources.gold = Math.min(capValue, s.resources.gold + gold);
    s.market[r] = (s.market[r] ?? 0) + press;
    gainMastery(s, 'merchant', gold / 50);
    return gold;
  }
  const gold = Math.ceil(buyPrice(s, r) * lot);
  s.resources.gold -= gold;
  s.resources[r] += lot;
  s.market[r] = (s.market[r] ?? 0) - press;
  gainMastery(s, 'merchant', gold / 50);
  return gold;
}

/** Marktdruck klingt ab (auch offline). */
export function decayMarket(s: GameState, dt: number) {
  const k = Math.exp(-dt / PRESSURE_DECAY);
  for (const r of TRADE_GOODS) if (s.market[r]) s.market[r] = Math.abs(s.market[r]! * k) < 1e-4 ? 0 : s.market[r]! * k;
}

/* ---------------- Karawanen ---------------- */

/** Handelsrouten: Dauer in Stunden und Aufschlag auf den Grundpreis. */
export const ROUTES = [
  { hours: 1, mult: 1.3 },
  { hours: 3, mult: 1.6 },
  { hours: 8, mult: 2.1 },
];

export function maxCaravans(s: GameState): number {
  if (!hasPerk(s, 'merchant', 2)) return 0;
  return markets(s).length + (hasPerk(s, 'merchant', 5) ? 1 : 0);
}

export function caravanLoad(s: GameState, capValue: number): number {
  const lvl = markets(s).reduce((a, b) => a + b.level, 0);
  return tradeLot(s, capValue) * (2 + lvl);
}

export function caravanGold(s: GameState, route: number, r: Resource, amount: number): number {
  return Math.round(amount * (BASE_PRICE[r] ?? 1) * ROUTES[route].mult * (1 + tradePct(s)));
}

export type CaravanProblem = 'perk' | 'busy' | 'goods' | null;

export function caravanProblem(s: GameState, r: Resource, capValue: number): CaravanProblem {
  if (!hasPerk(s, 'merchant', 2) || !hasMarket(s) || noTrade(s)) return 'perk';
  if (s.caravans.length >= maxCaravans(s)) return 'busy';
  if (s.resources[r] < Math.min(caravanLoad(s, capValue), 20)) return 'goods';
  return null;
}

export function sendCaravan(s: GameState, route: number, r: Resource, capValue: number): boolean {
  if (!ROUTES[route] || caravanProblem(s, r, capValue)) return false;
  const amount = Math.floor(Math.min(s.resources[r], caravanLoad(s, capValue)));
  s.resources[r] -= amount;
  s.caravans.push({ route, res: r, amount, gold: caravanGold(s, route, r, amount), endsAt: s.simTime + ROUTES[route].hours * 3600 });
  return true;
}

/** Heimgekehrte Karawanen zahlen aus (auch offline: dort passiert nur Gutes). */
const lastCaravanT = new WeakMap<GameState, number>();
export function updateCaravans(s: GameState, capValue: number): number {
  let gold = 0;
  // Sturm: Karawanen kommen nur halb so schnell voran (die Ankunft rückt nach hinten)
  if (worldClock.on && weatherAt(s) === 'storm' && lastCaravanT.has(s)) {
    const dt = s.simTime - lastCaravanT.get(s)!;
    if (dt > 0) for (const c of s.caravans) c.endsAt += dt * (1 - STORM_CARAVAN);
  }
  lastCaravanT.set(s, s.simTime);
  for (const c of s.caravans) {
    if (c.endsAt > s.simTime) continue;
    gold += c.gold;
    s.resources.gold = Math.min(Math.max(capValue, s.resources.gold), s.resources.gold + c.gold);
    gainMastery(s, 'merchant', 10 + c.gold / 50);
  }
  if (gold) s.caravans = s.caravans.filter((c) => c.endsAt > s.simTime);
  return gold;
}

/* ---------------- Verfluchtes Land ---------------- */

/** Einige entfernte Gebiete sind verflucht: Niemand kann sie besiedeln, bis ein Magier sie reinigt. */
export function pickCursed(seed: number, owned: number[]): number[] {
  const rnd = mulberry32(hash(seed, 6660));
  const start = startBlocks();
  const far = (b: number) => {
    const [x, y] = blockXY(b);
    return start.every((o) => {
      const [ox, oy] = blockXY(o);
      return Math.abs(ox - x) + Math.abs(oy - y) >= 2;
    });
  };
  const pool: number[] = [];
  for (let b = 0; b < BLOCKS * BLOCKS; b++) if (!owned.includes(b) && far(b)) pool.push(b);
  const out: number[] = [];
  while (out.length < 4 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out.sort((a, b) => a - b);
}

export function purifyCost(s: GameState): Cost {
  return { mana: Math.round(80 * 1.6 ** s.purified.length), gold: Math.round(200 * 1.6 ** s.purified.length) };
}

/** Schatz im gereinigten Land: seltene Rohstoffe. */
export function purifyTreasure(s: GameState): Cost {
  const f = 1.5 ** s.purified.length;
  return { ore: Math.round(150 * f), iron: Math.round(40 * f), gold: Math.round(200 * f), mana: Math.round(40 * f) };
}

/** Darf dieses verfluchte Gebiet gereinigt werden? (Kosten prüft der Aufrufer.) */
export function purifyProblem(s: GameState, block: number): 'perk' | 'notCursed' | 'far' | 'limit' | null {
  if (!s.cursed.includes(block)) return 'notCursed';
  if (!hasPerk(s, 'mage', 3)) return 'perk';
  const r = landBuyable(s, block);
  if (r === 'far' || r === 'limit') return r;
  return null;
}

/** Reinigen: Das Gebiet gehört danach zum Reich und gibt seinen Schatz frei. */
export function purify(s: GameState, block: number): Cost | null {
  if (purifyProblem(s, block)) return null;
  const c = purifyCost(s);
  if (!canAfford(s, c)) return null;
  pay(s, c);
  const t = purifyTreasure(s);
  const limit = cap(s);
  for (const [k, v] of Object.entries(t) as [Resource, number][]) s.resources[k] = Math.min(Math.max(limit, s.resources[k]), s.resources[k] + v);
  s.cursed = s.cursed.filter((b) => b !== block);
  s.purified.push(block);
  s.owned.push(block);
  s.stats.landBought++;
  gainMastery(s, 'mage', 60);
  return t;
}

/* ---------------- Händler: Tribut und Landkauf ---------------- */

/** Tribut: Gold dafür, dass ein Lager abzieht. Ohne Beute und ohne Segen. */
export function tributeCost(s: GameState, campId: number): number {
  const c = s.camps.find((x) => x.id === campId);
  return c ? Math.round(campPower(c) * 4) : 0;
}

export function tributeProblem(s: GameState, campId: number): 'perk' | 'boss' | 'money' | null {
  const c = s.camps.find((x) => x.id === campId);
  if (!c || !hasPerk(s, 'merchant', 1)) return 'perk';
  if (c.boss) return 'boss';
  if (s.resources.gold < tributeCost(s, campId)) return 'money';
  return null;
}

export function payTribute(s: GameState, campId: number): boolean {
  if (tributeProblem(s, campId)) return false;
  const g = tributeCost(s, campId);
  s.resources.gold -= g;
  s.camps = s.camps.filter((c) => c.id !== campId);
  if (s.threat.nextAt < s.simTime) s.threat.nextAt = s.simTime + 1800;
  gainMastery(s, 'merchant', 10 + g / 50);
  return true;
}

/** Landkauf: Gold statt Siedler, sofort. */
export function landGold(s: GameState): number {
  const c = landCost(s);
  return Math.round(((c.wood ?? 0) + (c.gold ?? 0) + (c.fish ?? 0)) * 1.5);
}

export function buyLandProblem(s: GameState, block: number): string | null {
  if (!hasPerk(s, 'merchant', 3)) return 'perk';
  const p = landProblem(s, block);
  if (p && p !== 'money' && p !== 'busy') return p;
  if (s.expedition?.block === block) return 'busy';
  if (s.resources.gold < landGold(s)) return 'money';
  return null;
}

export function buyLand(s: GameState, block: number): boolean {
  if (buyLandProblem(s, block)) return false;
  const g = landGold(s);
  s.resources.gold -= g;
  s.owned.push(block);
  s.stats.landBought++;
  gainMastery(s, 'merchant', 15 + g / 50);
  return true;
}

/* ---------------- Magier: Wirtschaftszauber ---------------- */

export type SpellId = 'rain' | 'ember' | 'growth' | 'calm';

/** Zauber am Magierturm: eine Stunde lang stärkere Betriebe. */
export const SPELLS: Record<SpellId, { mana: number; minutes: number; effect: Effect }> = {
  rain: { mana: 30, minutes: 60, effect: { kind: 'prod', types: ['farm', 'mill', 'fisher'], pct: 50 } },
  growth: { mana: 30, minutes: 60, effect: { kind: 'prod', types: ['woodcutter', 'quarry'], pct: 50 } },
  ember: { mana: 40, minutes: 60, effect: { kind: 'prod', types: ['mine', 'smelter', 'smithy'], pct: 40 } },
  calm: { mana: 40, minutes: 60, effect: { kind: 'happy', pct: 15 } },
};

export function spellCost(s: GameState, id: SpellId): number {
  const off = allEffects(s).reduce((a, e) => a + (e.kind === 'spell' ? e.pct : 0), 0) / 100;
  return Math.max(1, Math.round(SPELLS[id].mana * (1 + 0.5 * (castleLevel(s) - 1)) * (1 - off)));
}

export function spellProblem(s: GameState, id: SpellId): 'perk' | 'tower' | 'mana' | null {
  if (!hasPerk(s, 'mage', 2)) return 'perk';
  if (!s.buildings.some((b) => b.type === 'magetower')) return 'tower';
  if (s.resources.mana < spellCost(s, id)) return 'mana';
  return null;
}

export const spellActive = (s: GameState, id: SpellId) => s.buffs.find((b) => b.src === `spell:${id}` && b.until > s.simTime);

export function castSpell(s: GameState, id: SpellId): boolean {
  if (spellProblem(s, id)) return false;
  const m = spellCost(s, id);
  s.resources.mana -= m;
  // Gleicher Zauber noch einmal: verlängert statt doppelt zu wirken
  const until = Math.max(s.simTime, spellActive(s, id)?.until ?? 0) + SPELLS[id].minutes * 60;
  s.buffs = s.buffs.filter((b) => b.src !== `spell:${id}`);
  s.buffs.push({ effect: SPELLS[id].effect, until, src: `spell:${id}` });
  s.buffs.sort((a, b) => a.until - b.until);
  gainMastery(s, 'mage', m / 4);
  return true;
}
