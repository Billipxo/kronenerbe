/**
 * Kampfsimulation: zwei Armeen in vorderer und hinterer Reihe kämpfen nach festen Regeln von selbst.
 * Aktiv lassen sich Fähigkeiten auslösen. Dieselbe Logik läuft in der Kampfansicht, bei
 * „Sofort auflösen“, in den Tests und im Zeitraffer.
 */
import { findArtifact } from './adventure';
import {
  ABILITIES, ENEMIES, HEROES, INJURY_TIME, UNITS, armyPct, campPower, counter, giveHeroXp, heroReady, heroStats, makeItem, spellMana,
  BOSS_TYPES, isUndead, towerGuards, towerStats, unitStats,
} from './military';
import { isNight, NIGHT_UNDEAD } from './world';
import { gainMastery, hasPerk } from './paths';
import { landBuyable } from './land';
import type { AbilityId, UnitClass } from './military';
import { hash, mulberry32 } from './rng';
import { cap } from './sim';
import { endDynasty, offerBlessing } from './dynasty';
import { factor } from './effects';
import { RESOURCES, UNIT_TYPES } from './types';
import type { ArmyKey, Camp, Cost, EndReason, EnemyType, Formation, GameState, HeroId, Item, Row, UnitType } from './types';

export const BATTLE_DT = 0.1;
export const BATTLE_MAX = 90;
/** Der Endboss kämpft in Phasen und darf länger dauern. */
export const BOSS_MAX = 180;
/** Endboss: Phase 2 unter 60 % (Verstärkung), Phase 3 unter 30 % (Raserei und Rauch). */
export const BOSS_PHASES = [0.6, 0.3];
export const BOSS_RAGE = 1.5;
export const BOSS_SWING_EVERY = 12;
export const SMOKE_TIME = 6;
export const SMOKE = 0.4;
export const MORALE = [0.65, 1.35];
/** Wirkung der Fähigkeiten. */
export const SHIELD = 0.65, CHARGE = 1.35, RALLY = 1.35;
/** Zauber: Feuerball trifft die stärkste Gegnergruppe, Eiswand schwächt alle Gegner. Spaltschlag (Gerold) trifft die vordere Reihe. */
export const FIREBALL = 0.3, FIREBALL_BIG = 0.08, ICEWALL = 0.5, CLEAVE = 7;
/** Schadensskala: bestimmt, wie lange Kämpfe dauern. */
export const DMG_SCALE = 0.065;

export interface BGroup {
  id: number;
  side: 0 | 1;
  key: string;
  kind: 'unit' | 'enemy' | 'hero' | 'tower';
  cls: UnitClass;
  ranged: boolean;
  big: boolean;
  row: Row;
  hpPer: number;
  pool: number;
  maxPool: number;
  atk: number;
  /** Tagesform der Gruppe (0,8 bis 1,2): sorgt für etwas Zufall im Ausgang. */
  luck: number;
  startCount: number;
  target: number;
  /** Für die Darstellung: wann zuletzt getroffen bzw. angegriffen. */
  hitAt: number;
  shotAt: number;
}

export type BannerKey =
  | 'summon' | 'rage' | 'swing'
  | 'drums' | 'frenzy' | 'stomp'
  | 'raise' | 'drain' | 'frost'
  | 'breath' | 'flight' | 'claw';

/** Was der Boss in Phase 2 und 3 und bei seinem wiederkehrenden Schlag tut (nur Anzeige-Schlüssel). */
export const BOSS_BANNERS: Record<string, [BannerKey, BannerKey, BannerKey]> = {
  king: ['summon', 'rage', 'swing'],
  chief: ['drums', 'frenzy', 'stomp'],
  lich: ['raise', 'drain', 'frost'],
  dragon: ['breath', 'flight', 'claw'],
};
export const DRAGON_FLY = 8;
export const DRAGON_FLY_EVERY = 20;
export const BREATH = 0.12;
export const DRAIN = 0.04;
export const FRENZY = 1.3;

export interface Fx {
  kind: 'arrow' | 'stone' | 'volley' | 'swing' | 'fire' | 'ice' | 'cleave';
  from: number;
  to: number;
  at: number;
}

export interface Battle {
  campId: number;
  t: number;
  groups: BGroup[];
  abilities: { id: AbilityId; readyAt: number; mana?: number }[];
  /** Mana, das für Zauber bereitsteht, und was davon verbraucht ist. */
  mana: number;
  manaUsed: number;
  until: Partial<Record<AbilityId, number>>;
  trait: Camp['trait'];
  used: number;
  result: null | 'win' | 'loss';
  fx: Fx[];
  rnd: () => number;
  archersAtStart: number;
  cdFactor: number;
  /** Kriegsglück je Seite: macht den Ausgang nicht ganz vorhersehbar. */
  morale: [number, number];
  maxT: number;
  /** Noch nicht verrechnete Zeit aus kurzen Bildern. */
  acc?: number;
  /** Nur beim Endboss. */
  boss: null | {
    /** Gruppe des Endbosses. */
    king: number; kind: EnemyType; phase: number; nextSwing: number; smokeUntil: number; summon: number;
    /** Drache: fliegt bis zu diesem Zeitpunkt (nur Fernkämpfer treffen). */
    flyUntil?: number; nextFly?: number;
  };
  /** Kurze Meldung in der Kampfansicht, z. B. „Der Räuberkönig ruft Verstärkung!“ */
  banner: null | { key: BannerKey; at: number };
}

export const groupCount = (g: BGroup) => (g.pool <= 1e-6 ? 0 : Math.ceil(g.pool / g.hpPer - 1e-9));
const alive = (g: BGroup) => g.pool > 1e-6;

export function createBattle(s: GameState, camp: Camp, f: Formation = s.formation): Battle {
  const seed = hash(s.seed, camp.id, s.stats.battlesWon + s.stats.battlesLost, 31);
  const rnd = mulberry32(seed);
  const groups: BGroup[] = [];
  const luck = () => 0.8 + rnd() * 0.4;
  const joining = (k: ArmyKey) => f.join[k];
  const add = (g: Omit<BGroup, 'id' | 'pool' | 'maxPool' | 'startCount' | 'target' | 'hitAt' | 'shotAt' | 'luck'>, count: number) => {
    if (count <= 0) return;
    groups.push({ ...g, id: groups.length, pool: g.hpPer * count, maxPool: g.hpPer * count, startCount: count, target: -1, hitAt: -9, shotAt: -9, luck: luck() });
  };
  for (const u of UNIT_TYPES) {
    if (!f.join[u]) continue;
    const d = UNITS[u];
    const st = unitStats(s, u, joining);
    add({ side: 0, key: u, kind: 'unit', cls: d.cls, ranged: d.ranged, big: false, row: f.rows[u], hpPer: st.hp, atk: st.atk }, s.army[u].count);
  }
  for (const h of s.heroes) {
    if (!f.join[h.id] || !heroReady(s, h)) continue;
    const d = HEROES[h.id];
    const st = heroStats(s, h);
    add({ side: 0, key: h.id, kind: 'hero', cls: d.cls, ranged: d.ranged, big: false, row: f.rows[h.id], hpPer: st.hp, atk: st.atk }, 1);
  }
  const tw = towerGuards(s);
  if (tw) {
    const st = towerStats(s);
    add({ side: 0, key: 'tower', kind: 'tower', cls: 'ranged', ranged: true, big: false, row: 'back', hpPer: st.hp, atk: st.atk }, tw);
  }
  // Untote sind nachts stärker
  const night = isNight(s.simTime);
  for (const u of camp.units) {
    const d = ENEMIES[u.type];
    const m = night && isUndead(u.type) ? 1 + NIGHT_UNDEAD : 1;
    const ch = s.challenges?.includes('strong') ? 2 : 1;
    add({ side: 1, key: u.type, kind: 'enemy', cls: d.cls, ranged: d.ranged, big: !!d.big, row: d.row, hpPer: d.hp * m * ch, atk: d.atk * m * ch }, u.count);
  }
  const cdFactor = 1 - armyPct(s, 'cooldown');
  const abilities: Battle['abilities'] = [];
  for (const id of ['shieldwall', 'volley', 'charge', 'cleave', 'rally'] as AbilityId[]) {
    const hero = ABILITIES[id].hero;
    if (hero && !groups.some((g) => g.key === hero)) continue;
    abilities.push({ id, readyAt: 4 });
  }
  if (hasPerk(s, 'mage', 1)) abilities.push({ id: 'fireball', readyAt: 2, mana: spellMana(s, 'fireball') });
  if (hasPerk(s, 'mage', 3)) abilities.push({ id: 'icewall', readyAt: 2, mana: spellMana(s, 'icewall') });
  const king = camp.boss ? groups.find((g) => BOSS_TYPES.includes(g.key as EnemyType)) : undefined;
  const grunt = camp.units.find((u) => !BOSS_TYPES.includes(u.type) && ENEMIES[u.type].row === 'front' && !ENEMIES[u.type].big);
  const thugs = grunt?.count ?? 4;
  return {
    campId: camp.id, t: 0, groups, abilities, mana: Math.floor(s.resources.mana), manaUsed: 0, until: {}, trait: camp.trait, used: 0, result: null, fx: [], rnd,
    archersAtStart: f.join.archer ? s.army.archer.count : 0, cdFactor,
    morale: [MORALE[0] + rnd() * (MORALE[1] - MORALE[0]), MORALE[0] + rnd() * (MORALE[1] - MORALE[0])],
    maxT: camp.boss ? BOSS_MAX : BATTLE_MAX,
    boss: king ? { king: king.id, kind: king.key as EnemyType, phase: 1, nextSwing: 8, smokeUntil: -1, summon: Math.max(4, Math.round(thugs * 0.8)) } : null,
    banner: null,
  };
}

function pickTarget(b: Battle, g: BGroup): BGroup | null {
  const foes = b.groups.filter((o) => o.side !== g.side && alive(o) && o.kind !== 'tower');
  if (!foes.length) return null;
  const front = foes.filter((o) => o.row === 'front');
  // Nahkämpfer erreichen die hintere Reihe erst, wenn die vordere gefallen ist; Reiter und Fernkämpfer überall.
  const reach = g.ranged || g.cls === 'cavalry' || !front.length ? foes : front;
  let best = reach[0];
  let score = -Infinity;
  for (const o of reach) {
    const sc = counter(g, o) * 10 + (o.row === 'front' ? 1 : 0) + o.pool / 1e6;
    if (sc > score) [best, score] = [o, sc];
  }
  return best;
}

export function abilityReady(b: Battle, id: AbilityId): boolean {
  const a = b.abilities.find((x) => x.id === id);
  if (!a || b.result) return false;
  const hero = ABILITIES[id].hero;
  if (hero && !b.groups.some((g) => g.key === hero && alive(g))) return false;
  if (a.mana && b.mana - b.manaUsed < a.mana) return false;
  return b.t >= a.readyAt;
}

export function useAbility(b: Battle, id: AbilityId): boolean {
  if (!abilityReady(b, id)) return false;
  const a = b.abilities.find((x) => x.id === id)!;
  const def = ABILITIES[id];
  a.readyAt = b.t + def.cd * b.cdFactor;
  b.used++;
  b.manaUsed += a.mana ?? 0;
  const foesAlive = () => b.groups.filter((g) => g.side === 1 && alive(g));
  if (id === 'fireball') {
    const tgt = foesAlive().sort((x, y) => y.pool - x.pool)[0];
    if (tgt) {
      tgt.pool = Math.max(0, tgt.pool - (tgt.big ? tgt.maxPool * FIREBALL_BIG : tgt.pool * FIREBALL));
      tgt.hitAt = b.t;
      b.fx.push({ kind: 'fire', from: -1, to: tgt.id, at: b.t });
    }
    return true;
  }
  if (id === 'cleave') {
    const ger = b.groups.find((g) => g.key === 'gerold')!;
    const front = foesAlive().filter((g) => g.row === 'front');
    for (const g of front) {
      g.pool = Math.max(0, g.pool - ger.atk * CLEAVE);
      g.hitAt = b.t;
      b.fx.push({ kind: 'cleave', from: ger.id, to: g.id, at: b.t });
    }
    return true;
  }
  if (id === 'icewall') for (const g of foesAlive()) b.fx.push({ kind: 'ice', from: -1, to: g.id, at: b.t });
  if (id === 'volley') {
    const mira = b.groups.find((g) => g.key === 'mira')!;
    const dmg = (25 + 1.5 * b.archersAtStart) * (mira.atk / HEROES.mira.atk) * 1.5;
    const foes = b.groups.filter((g) => g.side === 1 && alive(g));
    const total = foes.reduce((x, g) => x + g.pool, 0);
    for (const g of foes) {
      g.pool = Math.max(0, g.pool - (dmg * g.pool) / total);
      g.hitAt = b.t;
      b.fx.push({ kind: 'volley', from: mira.id, to: g.id, at: b.t });
    }
  } else b.until[id] = b.t + def.dur;
  return true;
}

const active = (b: Battle, id: AbilityId) => (b.until[id] ?? -1) > b.t;

/** Verstärkung für den Boss: eine neue Gruppe Fußvolk seiner Fraktion. */
function summonGroup(b: Battle, type: EnemyType, count: number) {
  if (count <= 0) return;
  const d = ENEMIES[type];
  b.groups.push({
    id: b.groups.length, side: 1, key: type, kind: 'enemy', cls: d.cls, ranged: d.ranged, big: false, row: d.row, hpPer: d.hp,
    atk: d.atk, pool: d.hp * count, maxPool: d.hp * count, startCount: count, target: -1, hitAt: -9, shotAt: -9, luck: 1,
  });
}

/** Endboss: zwei Phasenwechsel (unter 60 % und 30 %) und ein wiederkehrender Schlag, je Boss verschieden. */
function bossTick(b: Battle) {
  const st = b.boss!;
  const king = b.groups[st.king];
  if (!alive(king)) return;
  const [b2, b3, bHit] = BOSS_BANNERS[st.kind] ?? BOSS_BANNERS.king;
  const share = king.pool / king.maxPool;
  const own = () => b.groups.filter((g) => g.side === 0 && alive(g) && g.kind !== 'tower');
  if (st.phase === 1 && share < BOSS_PHASES[0]) {
    st.phase = 2;
    b.banner = { key: b2, at: b.t };
    if (st.kind === 'king') summonGroup(b, 'thug', st.summon);
    else if (st.kind === 'chief') summonGroup(b, 'orc', st.summon);
    else if (st.kind === 'lich') {
      // Die Toten erheben sich: Gefallene kommen als Skelette zurück
      const fallen = b.groups.filter((g) => g.side === 1 && g.id !== king.id).reduce((a, g) => a + (g.startCount - groupCount(g)), 0);
      summonGroup(b, 'skeleton', Math.max(st.summon, Math.round(fallen * 0.4)));
    } else if (st.kind === 'dragon') {
      // Flammenatem trifft alle eigenen Gruppen
      for (const g of own()) {
        g.pool = Math.max(0, g.pool - g.pool * BREATH * (active(b, 'shieldwall') ? SHIELD : 1));
        g.hitAt = b.t;
        b.fx.push({ kind: 'fire', from: king.id, to: g.id, at: b.t });
      }
    }
  }
  if (st.phase === 2 && share < BOSS_PHASES[1]) {
    st.phase = 3;
    b.banner = { key: b3, at: b.t };
    if (st.kind === 'king') st.smokeUntil = b.t + SMOKE_TIME;
    if (st.kind === 'dragon') { st.flyUntil = b.t + DRAGON_FLY; st.nextFly = b.t + DRAGON_FLY_EVERY; }
  }
  // Drache: steigt immer wieder auf
  if (st.kind === 'dragon' && st.phase === 3 && st.nextFly !== undefined && b.t >= st.nextFly) {
    st.flyUntil = b.t + DRAGON_FLY;
    st.nextFly = b.t + DRAGON_FLY_EVERY;
    b.banner = { key: 'flight', at: b.t };
  }
  // Lichkönig: raubt Lebenskraft
  if (st.kind === 'lich' && st.phase === 3) king.pool = Math.min(king.maxPool, king.pool + king.maxPool * DRAIN * BATTLE_DT / 4);
  // Wiederkehrender Schlag: vordere Reihe (Kette, Stampfen, Klauen) oder beim Lich die hintere Reihe (Frost)
  if (b.t >= st.nextSwing) {
    st.nextSwing = b.t + BOSS_SWING_EVERY;
    const row = st.kind === 'lich' ? 'back' : 'front';
    let targets = own().filter((g) => g.row === row);
    if (!targets.length) targets = own();
    for (const g of targets) {
      const d = king.atk * 1.2 * (active(b, 'shieldwall') ? SHIELD : 1) * (st.phase === 3 && st.kind !== 'dragon' ? BOSS_RAGE : 1);
      g.pool = Math.max(0, g.pool - d);
      g.hitAt = b.t;
      b.fx.push({ kind: st.kind === 'lich' ? 'ice' : 'swing', from: king.id, to: g.id, at: b.t });
    }
    if (!b.banner || b.t - b.banner.at > 3) b.banner = { key: bHit, at: b.t };
  }
}

export function battleTick(b: Battle) {
  if (b.result) return;
  if (b.boss) bossTick(b);
  const dmg = new Map<BGroup, number>();
  for (const g of b.groups) {
    if (!alive(g)) continue;
    const tgt = pickTarget(b, g);
    if (!tgt) continue;
    g.target = tgt.id;
    let d = groupCount(g) * g.atk * counter(g, tgt) * g.luck * b.morale[g.side] * BATTLE_DT * DMG_SCALE;
    if (g.side === 0) {
      if (active(b, 'rally')) d *= RALLY;
      if (active(b, 'charge') && !g.ranged) d *= CHARGE;
    } else {
      if (b.trait === 'warcry') d *= 1.15;
      if (b.trait === 'ambush' && b.t < 10) d *= 1.4;
      if (b.boss && g.id === b.boss.king && b.boss.phase === 3 && b.boss.kind !== 'dragon' && b.boss.kind !== 'lich') d *= BOSS_RAGE;
      // Blutrausch des Orkhäuptlings: alle Orks schlagen härter zu
      if (b.boss && b.boss.kind === 'chief' && b.boss.phase === 3) d *= FRENZY;
    }
    if (g.side === 0 && g.ranged && b.boss && b.t < b.boss.smokeUntil) d *= SMOKE;
    if (tgt.side === 0 && active(b, 'shieldwall')) d *= SHIELD;
    if (g.side === 1 && active(b, 'icewall')) d *= ICEWALL;
    if (tgt.side === 1 && b.trait === 'palisade' && g.cls !== 'siege') d *= 0.75;
    // Der fliegende Drache: Nahkämpfer erreichen ihn kaum
    if (b.boss && tgt.id === b.boss.king && (b.boss.flyUntil ?? -1) > b.t && !g.ranged) d *= 0.1;
    dmg.set(tgt, (dmg.get(tgt) ?? 0) + d);
    if (g.ranged && b.t - g.shotAt > 1.1) {
      g.shotAt = b.t;
      b.fx.push({ kind: g.cls === 'siege' ? 'stone' : 'arrow', from: g.id, to: tgt.id, at: b.t });
    }
  }
  for (const [g, d] of dmg) {
    g.pool = Math.max(0, g.pool - d);
    g.hitAt = b.t;
  }
  b.t += BATTLE_DT;
  if (b.fx.length > 80) b.fx.splice(0, b.fx.length - 80);
  const own = b.groups.filter((g) => g.side === 0 && g.kind !== 'tower');
  const foe = b.groups.filter((g) => g.side === 1);
  if (!foe.some(alive)) b.result = 'win';
  else if (!own.some(alive)) b.result = 'loss';
  else if (b.t >= b.maxT) b.result = sideShare(b, 0) >= sideShare(b, 1) ? 'win' : 'loss';
}

/** Verbliebener Anteil einer Seite (0..1). */
export function sideShare(b: Battle, side: 0 | 1): number {
  const gs = b.groups.filter((g) => g.side === side && g.kind !== 'tower');
  const max = gs.reduce((a, g) => a + g.maxPool, 0);
  return max ? gs.reduce((a, g) => a + g.pool, 0) / max : 0;
}

export function battleAdvance(b: Battle, seconds: number) {
  // Restzeit sammeln: bei 60 Bildern pro Sekunde ist ein Bild kürzer als ein Kampfschritt.
  b.acc = (b.acc ?? 0) + seconds;
  while (b.acc >= BATTLE_DT - 1e-9 && !b.result) {
    b.acc -= BATTLE_DT;
    battleTick(b);
  }
}

/** Sofort auflösen: ohne Eingreifen bis zum Ende rechnen. */
export function resolveInstant(b: Battle) {
  while (!b.result) battleTick(b);
}

/** Eingreifen wie ein aufmerksamer Spieler: jede Fähigkeit, sobald sie bereit ist. */
export function autoAbilities(b: Battle) {
  for (const a of b.abilities) if (abilityReady(b, a.id)) useAbility(b, a.id);
}

export interface BattleResult {
  win: boolean;
  loot: Cost;
  stolen: Cost;
  lost: Partial<Record<UnitType, number>>;
  killed: Partial<Record<EnemyType, number>>;
  item: Item | null;
  heroUps: HeroId[];
  livesLost: number;
  seconds: number;
  /** Nach einem Sieg wartet ein Segen. */
  blessing: boolean;
  ended: EndReason | null;
  boss: boolean;
  /** Feldherr: das Gebiet des Lagers gehört jetzt zum Reich. */
  conquered: number | null;
  /** Für Zauber verbrauchtes Mana. */
  mana: number;
  /** Gefundenes Artefakt (Etappe 6). */
  artifact?: string | null;
}

/** Chance auf ein Artefakt nach einem Sieg über ein normales Lager. */
export const ARTIFACT_DROP = 0.06;

export function lootFor(camp: Camp): Cost {
  const p = campPower(camp);
  // Tierbauten: Fleisch und Felle statt Gold
  if (camp.den) return { fish: Math.round(p * 1.6), wood: Math.round(p * 0.4), gold: Math.round(p * 0.5) };
  const c: Cost = { wood: Math.round(p * 1.2), stone: Math.round(p * 0.8), gold: Math.round(p * 1.5), fish: Math.round(p * 0.5) };
  if (p > 200) c.iron = Math.round(p * 0.08);
  return c;
}

/** Beute geben, aber nur bis zur Lagergrenze. */
function giveCapped(s: GameState, c: Cost): Cost {
  const limit = cap(s);
  const got: Cost = {};
  for (const k of RESOURCES) {
    const v = c[k] ?? 0;
    if (!v) continue;
    const add = Math.max(0, Math.min(v, limit - s.resources[k]));
    s.resources[k] += add;
    if (add > 0) got[k] = Math.round(add);
  }
  return got;
}

export const STOLEN_SHARE = 0.15;

/** Ergebnis übernehmen: Verluste, Erfahrung, Beute oder Niederlage. Gebäude werden nie zerstört. */
export function finishBattle(s: GameState, b: Battle): BattleResult {
  if (!b.result) resolveInstant(b);
  const camp = s.camps.find((c) => c.id === b.campId)!;
  const win = b.result === 'win';
  const res: BattleResult = {
    win, loot: {}, stolen: {}, lost: {}, killed: {}, item: null, heroUps: [], livesLost: 0, seconds: Math.round(b.t),
    blessing: false, ended: null, boss: !!camp.boss, conquered: null, mana: Math.min(b.manaUsed, Math.floor(s.resources.mana)),
  };
  if (res.mana > 0) {
    s.resources.mana -= res.mana;
    gainMastery(s, 'mage', res.mana / 3);
  }
  const xpMul = 1 + armyPct(s, 'xp');
  const heroMul = xpMul * factor(s, 'heroXp');
  for (const g of b.groups) {
    const left = groupCount(g);
    if (g.kind === 'unit') {
      const t = s.army[g.key as UnitType];
      const dead = Math.min(t.count, g.startCount - left);
      if (dead > 0) res.lost[g.key as UnitType] = dead;
      t.xp = t.count > 0 ? (t.xp * (t.count - dead)) / t.count : 0;
      t.count -= dead;
      t.xp += left * (win ? 1 : 0.4) * xpMul;
    } else if (g.kind === 'tower') {
      continue;
    } else if (g.kind === 'hero') {
      const h = s.heroes.find((x) => x.id === g.key)!;
      const lvl = h.level;
      giveHeroXp(h, (win ? 10 : 4) * heroMul);
      if (h.level > lvl) res.heroUps.push(h.id);
      if (!win) h.injuredUntil = s.simTime + INJURY_TIME;
    } else {
      const k = g.startCount - left;
      if (k > 0) res.killed[g.key as EnemyType] = (res.killed[g.key as EnemyType] ?? 0) + k;
    }
  }
  for (const u of camp.units) {
    const e = (s.meta.bestiary[u.type] ??= { seen: 0, defeated: 0 });
    e.seen++;
    e.defeated += res.killed[u.type] ?? 0;
  }
  if (win) {
    const bonus = (1 + 0.1 * Math.min(3, b.used)) * factor(s, 'loot');
    const loot = lootFor(camp);
    for (const k of RESOURCES) if (loot[k]) loot[k] = Math.round(loot[k]! * bonus);
    res.loot = giveCapped(s, loot);
    const rnd = mulberry32(hash(s.seed, camp.id, 555));
    if (rnd() < 0.25 + 0.05 * Math.min(3, b.used)) res.item = makeItem(s, rnd);
    if (camp.boss || rnd() < ARTIFACT_DROP) res.artifact = findArtifact(s, rnd);
    s.camps = s.camps.filter((c) => c.id !== camp.id);
    s.stats.battlesWon++;
    gainMastery(s, 'general', 12 + campPower(camp) / 15);
    // Feldherr: Wer ein Lager besiegt, erobert sein Gebiet.
    if (hasPerk(s, 'general', 1) && !camp.boss && landBuyable(s, camp.block) === null && !s.cursed.includes(camp.block)) {
      s.owned.push(camp.block);
      s.stats.landBought++;
      res.conquered = camp.block;
      gainMastery(s, 'general', 20);
    }
    if (s.threat.nextAt < s.simTime) s.threat.nextAt = s.simTime + 1800;
    if (camp.boss) {
      endDynasty(s, 'victory');
      res.ended = 'victory';
    } else {
      offerBlessing(s);
      res.blessing = s.blessingOffers.length > 0;
    }
  } else {
    for (const k of RESOURCES) {
      const v = Math.floor(s.resources[k] * STOLEN_SHARE);
      if (v > 0) {
        s.resources[k] -= v;
        res.stolen[k] = v;
      }
    }
    // Die Burg verliert ein Leben. Ist das letzte weg, endet die Dynastie.
    s.lives--;
    res.livesLost = 1;
    // Das Lager bleibt, aber geschwächt: Gefallene Banditen fehlen, höchstens die Hälfte.
    for (const u of camp.units) u.count = Math.max(Math.ceil(u.count / 2), u.count - (res.killed[u.type] ?? 0));
    s.stats.battlesLost++;
    if (s.lives <= 0) {
      s.lives = 0;
      endDynasty(s, 'fall');
      res.ended = 'fall';
    }
  }
  return res;
}
