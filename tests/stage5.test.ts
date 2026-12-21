import { describe, expect, it } from 'vitest';
import { battleTick, createBattle, finishBattle, useAbility } from '../src/game/battle';
import { buyLegacy, chooseHeir, endDynasty, fameParts, legacyProblem, maxLives, newMeta, nextDynasty, offerBlessing } from '../src/game/dynasty';
import { BLOCKS, frontierBlocks, START_OFFSET } from '../src/game/land';
import { armyPower, spellMana, trainTroops, unitLocked, unlockHeroes } from '../src/game/military';
import { catchUp } from '../src/game/offline';
import {
  buyLand, buyLandProblem, buyPrice, castSpell, caravanProblem, gainMastery, MASTERY_AT, marketPrice, masteryLevel, payTribute, purify,
  purifyProblem, sellPrice, sendCaravan, spellActive, trade, tributeCost,
} from '../src/game/paths';
import {
  build, cap, landProblem, levelLimit, lockedBy, newGame, outputRate, SAVE_VERSION, researchProblem, startResearch, step, upgrade,
} from '../src/game/sim';
import { migrate } from '../src/save/migrate';
import type { BuildingType, Camp, GameState, Path } from '../src/game/types';

const O = START_OFFSET;
function fill(s: GameState, n = 5000) {
  for (const k of Object.keys(s.resources) as (keyof typeof s.resources)[]) s.resources[k] = n;
}
function place(s: GameState, type: BuildingType, x: number, y: number, level = 1) {
  const b = { id: s.nextId++, type, x, y, level };
  s.buildings.push(b);
  return b;
}
function camp(s: GameState, units: Camp['units'], block = 0): Camp {
  const c: Camp = { id: 100 + s.camps.length, block, x: 0, y: 0, units, trait: null, spawnedAt: 0 };
  s.camps.push(c);
  return c;
}
/** Ein begonnenes Spiel mit einem Erben ohne Eigenschaften und der gewünschten Neigung. */
function started(leaning: Path = 'builder', seed = 1) {
  const s = newGame(seed, 0);
  s.heirChoices[0].traits = [];
  s.heirChoices[0].leaning = leaning;
  chooseHeir(s, 0);
  return s;
}
function setLevel(s: GameState, p: Path, level: number) {
  s.mastery[p] = MASTERY_AT[level];
}
const castle = (s: GameState) => s.buildings.find((b) => b.type === 'castle')!;

describe('Meisterschaft', () => {
  it('die Neigung startet auf Stufe 1 und wächst anderthalbmal so schnell', () => {
    const s = started('merchant');
    expect(masteryLevel(s, 'merchant')).toBe(1);
    expect(masteryLevel(s, 'mage')).toBe(0);
    gainMastery(s, 'merchant', 100);
    gainMastery(s, 'mage', 100);
    expect(s.mastery.merchant).toBe(MASTERY_AT[1] + 150);
    expect(s.mastery.mage).toBe(100);
    expect(masteryLevel(s, 'mage')).toBe(1);
    expect(s.masteryUps?.some((u) => u.path === 'mage' && u.level === 1)).toBe(true);
    expect(s.meta.mastered.mage).toBe(1);
  });
  it('Forschung, Siege und Bauen bringen Punkte im passenden Weg', () => {
    const s = started('builder');
    castle(s).level = 2;
    fill(s);
    const before = { ...s.mastery };
    startResearch(s, 'drill');
    for (let i = 0; i < 5 * 60 * 4; i++) step(s, 0.25);
    expect(s.mastery.general).toBeGreaterThan(before.general);
    expect(build(s, 'house', O + 3, O + 6).ok).toBe(true);
    expect(s.mastery.builder).toBeGreaterThan(before.builder);
  });
  it('Gebäude der Wege sind gesperrt, bis die Meisterschaft reicht; Markt und Magierturm gibt es für alle ab Burg 2', () => {
    const s = started('builder');
    expect(lockedBy(s, 'market')).toEqual({ castle: 2 });
    castle(s).level = 2;
    expect(lockedBy(s, 'market')).toBeNull();
    expect(lockedBy(s, 'magetower')).toBeNull();
    expect(lockedBy(s, 'tower')).toEqual({ path: 'builder', level: 2 });
    setLevel(s, 'builder', 2);
    expect(lockedBy(s, 'tower')).toBeNull();
    expect(lockedBy(s, 'herohall')).toEqual({ path: 'general', level: 2 });
    setLevel(s, 'builder', 3);
    expect(lockedBy(s, 'garden')).toEqual({ castle: 3 });
  });
  it('Einheiten der Wege kommen mit der Meisterschaft', () => {
    const s = started('mage');
    expect(unitLocked(s, 'golem')).toBe(true);
    expect(unitLocked(s, 'knight')).toBe(true);
    setLevel(s, 'mage', 4);
    expect(unitLocked(s, 'golem')).toBe(false);
    place(s, 'magetower', O + 1, O + 1);
    fill(s, 200);
    for (let i = 0; i < 240; i++) trainTroops(s, 1);
    expect(s.army.golem.count).toBeGreaterThan(0);
  });
});

describe('Händler', () => {
  it('Verkaufen bringt Gold und drückt den Preis, Kaufen hebt ihn; der Druck klingt ab', () => {
    const s = started('merchant');
    castle(s).level = 2;
    s.resources.wood = 400;
    s.resources.gold = 0;
    expect(trade(s, 'wood', true, cap(s))).toBe(0); // ohne Markt
    place(s, 'market', O + 1, O + 1);
    const p0 = marketPrice(s, 'wood');
    expect(sellPrice(s, 'wood')).toBeLessThan(buyPrice(s, 'wood'));
    const gold = trade(s, 'wood', true, cap(s));
    expect(gold).toBeGreaterThan(0);
    expect(s.resources.gold).toBe(gold);
    expect(marketPrice(s, 'wood')).toBeLessThan(p0);
    const m0 = s.mastery.merchant;
    s.resources.gold = 500;
    expect(trade(s, 'stone', false, cap(s))).toBeGreaterThan(0);
    expect(s.mastery.merchant).toBeGreaterThan(m0);
    const press = s.market.wood!;
    for (let i = 0; i < 3600; i++) step(s, 1);
    expect(s.market.wood!).toBeLessThan(press / 2);
  });
  it('Karawanen brauchen Händler-Stufe 2 und kehren auch offline mit Gold zurück', () => {
    const s = started('merchant');
    castle(s).level = 2;
    place(s, 'market', O + 1, O + 1);
    s.resources.wheat = 300;
    expect(caravanProblem(s, 'wheat', cap(s))).toBe('perk');
    setLevel(s, 'merchant', 2);
    expect(sendCaravan(s, 1, 'wheat', cap(s))).toBe(true);
    expect(s.resources.wheat).toBeLessThan(300);
    expect(caravanProblem(s, 'wheat', cap(s))).toBe('busy');
    const gold = s.caravans[0].gold;
    expect(gold).toBeGreaterThan(0);
    s.resources.gold = 0;
    catchUp(s, s.lastSeen + 3 * 3600 * 1000 + 60000);
    expect(s.caravans.length).toBe(0);
    expect(s.resources.gold).toBeGreaterThanOrEqual(gold);
  });
  it('Tribut lässt ein Lager abziehen, ohne Beute und ohne Segen', () => {
    const s = started('merchant');
    const c = camp(s, [{ type: 'thug', count: 6 }]);
    s.resources.gold = 5000;
    const cost = tributeCost(s, c.id);
    expect(cost).toBeGreaterThan(0);
    expect(payTribute(s, c.id)).toBe(true);
    expect(s.camps.length).toBe(0);
    expect(s.resources.gold).toBe(5000 - cost);
    expect(s.blessingOffers.length).toBe(0);
    expect(s.stats.battlesWon).toBe(0);
  });
  it('Land kaufen mit Gold ab Händler-Stufe 3, sofort', () => {
    const s = started('merchant');
    const b = frontierBlocks(s).find((x) => !landProblem(s, x) || landProblem(s, x) === 'money')!;
    s.resources.gold = 10000;
    expect(buyLandProblem(s, b)).toBe('perk');
    setLevel(s, 'merchant', 3);
    expect(buyLand(s, b)).toBe(true);
    expect(s.owned).toContain(b);
  });
});

describe('Feldherr', () => {
  it('ein Sieg erobert das Gebiet des Lagers', () => {
    const s = started('general');
    s.army.spear.count = 40;
    const b = frontierBlocks(s).find((x) => !s.cursed.includes(x))!;
    const c = camp(s, [{ type: 'thug', count: 3 }], b);
    const bt = createBattle(s, c);
    while (!bt.result) battleTick(bt);
    const r = finishBattle(s, bt);
    expect(r.win).toBe(true);
    expect(r.conquered).toBe(b);
    expect(s.owned).toContain(b);
  });
  it('die Heldenhalle bringt Gerold, Siegesbeute vier Segen zur Wahl', () => {
    const s = started('general');
    setLevel(s, 'general', 2);
    place(s, 'herohall', O + 1, O + 1);
    unlockHeroes(s, {});
    expect(s.heroes.some((h) => h.id === 'gerold')).toBe(true);
    offerBlessing(s);
    expect(s.blessingOffers[0].length).toBe(3);
    setLevel(s, 'general', 4);
    offerBlessing(s);
    expect(s.blessingOffers[1].length).toBe(4);
  });
});

describe('Baumeister', () => {
  it('Wachtürme schießen im Kampf mit und können nicht fallen', () => {
    const s = started('builder');
    setLevel(s, 'builder', 2);
    const p0 = armyPower(s);
    place(s, 'tower', O + 1, O + 1, 2);
    expect(armyPower(s)).toBeGreaterThan(p0);
    const c = camp(s, [{ type: 'thug', count: 30 }]);
    const bt = createBattle(s, c);
    const tower = bt.groups.find((g) => g.key === 'tower')!;
    expect(tower.startCount).toBe(8);
    while (!bt.result) battleTick(bt);
    expect(tower.pool).toBe(tower.maxPool);
    expect(bt.result).toBe('loss'); // ohne Truppen hilft auch der Turm nicht lange
  });
  it('Wunderbauten: einmalig, Stufen brauchen eine größere Burg, der Dom gibt ein Leben zurück', () => {
    const s = started('builder');
    setLevel(s, 'builder', 3);
    castle(s).level = 3;
    fill(s, 9000);
    expect(build(s, 'cathedral', O + 2, O + 6).ok).toBe(true);
    expect(lockedBy(s, 'cathedral')).toEqual({ unique: true });
    const dom = s.buildings.find((b) => b.type === 'cathedral')!;
    expect(levelLimit(s, dom)).toBe(1);
    castle(s).level = 5;
    s.lives = 1;
    expect(upgrade(s, dom.id).ok).toBe(true);
    fill(s, 9000);
    expect(upgrade(s, dom.id).ok).toBe(true);
    expect(maxLives(s)).toBe(4);
    expect(s.lives).toBe(2);
    expect(fameParts(s).find((p) => p.key === 'wonders')?.value).toBe(30);
  });
});

describe('Magier', () => {
  it('Feuerball kostet Mana und trifft die stärkste Gruppe', () => {
    const s = started('mage');
    s.army.spear.count = 5;
    s.resources.mana = 100;
    const c = camp(s, [{ type: 'thug', count: 20 }]);
    const bt = createBattle(s, c);
    expect(bt.abilities.some((a) => a.id === 'fireball')).toBe(true);
    expect(bt.abilities.some((a) => a.id === 'icewall')).toBe(false);
    for (let i = 0; i < 30; i++) battleTick(bt);
    const thugs = bt.groups.find((g) => g.key === 'thug')!;
    const before = thugs.pool;
    expect(useAbility(bt, 'fireball')).toBe(true);
    expect(thugs.pool).toBeLessThan(before * 0.75);
    const m0 = s.mastery.mage;
    const r = finishBattle(s, bt);
    expect(r.mana).toBe(spellMana(s, 'fireball'));
    expect(s.resources.mana).toBe(100 - r.mana);
    expect(s.mastery.mage).toBeGreaterThan(m0);
  });
  it('ohne Mana kein Zauber', () => {
    const s = started('mage');
    s.resources.mana = 0;
    s.army.spear.count = 5;
    const bt = createBattle(s, camp(s, [{ type: 'thug', count: 5 }]));
    for (let i = 0; i < 30; i++) battleTick(bt);
    expect(useAbility(bt, 'fireball')).toBe(false);
  });
  it('Wirtschaftszauber stärken Betriebe eine Stunde lang; noch einmal zaubern verlängert', () => {
    const s = started('mage');
    castle(s).level = 2;
    const farm = place(s, 'farm', O + 1, O + 1);
    place(s, 'magetower', O + 3, O + 1);
    s.resources.mana = 500;
    expect(castSpell(s, 'rain')).toBe(false); // erst ab Stufe 2
    setLevel(s, 'mage', 2);
    const r0 = outputRate(s, farm, 'wheat');
    expect(castSpell(s, 'rain')).toBe(true);
    expect(outputRate(s, farm, 'wheat')).toBeCloseTo(r0 * 1.5, 5);
    expect(castSpell(s, 'rain')).toBe(true);
    expect(spellActive(s, 'rain')!.until).toBeCloseTo(s.simTime + 7200, 3);
    expect(s.buffs.filter((b) => b.src === 'spell:rain').length).toBe(1);
  });
  it('verfluchtes Land kann niemand besiedeln, bis ein Magier es reinigt', () => {
    const s = started('mage');
    expect(s.cursed.length).toBe(4);
    const blk = s.cursed[0];
    // Reich bis an das verfluchte Gebiet heranführen
    s.settlement = 3;
    const [bx, by] = [blk % BLOCKS, Math.floor(blk / BLOCKS)];
    const nb = [bx > 0 ? blk - 1 : blk + 1, by > 0 ? blk - BLOCKS : blk + BLOCKS];
    for (const b of nb) if (!s.owned.includes(b) && !s.cursed.includes(b)) s.owned.push(b);
    expect(nb.some((b) => s.owned.includes(b))).toBe(true);
    fill(s);
    expect(landProblem(s, blk)).toBe('cursed');
    expect(purifyProblem(s, blk)).toBe('perk');
    setLevel(s, 'mage', 3);
    expect(purify(s, blk)).not.toBeNull();
    expect(s.owned).toContain(blk);
    expect(s.cursed).not.toContain(blk);
    expect(s.purified).toContain(blk);
  });
});

describe('Vermächtnis und Ruhm', () => {
  it('Zünfte gibt es erst nach Meisterschaft 3 in einem Weg; sie heben die Startstufe', () => {
    const m = newMeta();
    m.fame = 500;
    expect(legacyProblem(m, 'guildMage')).toBe('mastery');
    m.mastered.mage = 3;
    expect(buyLegacy(m, 'guildMage')).toBe(true);
    expect(legacyProblem(m, 'guildMage')).toBe('mastery'); // Stufe 2 braucht Meisterschaft 5
    const s = newGame(3, 0, m);
    s.heirChoices[0].leaning = 'mage';
    chooseHeir(s, 0);
    expect(masteryLevel(s, 'mage')).toBe(2);
  });
  it('Meisterschaft bringt Ruhm, die beste Stufe bleibt für spätere Dynastien', () => {
    const s = started('general');
    setLevel(s, 'general', 4);
    gainMastery(s, 'general', 1);
    expect(fameParts(s).find((p) => p.key === 'mastery')?.value).toBe(16);
    expect(s.meta.mastered.general).toBe(4);
    endDynasty(s, 'abdicate', 0);
    expect(s.meta.chronicle[0].mastery?.general).toBe(4);
    const n = nextDynasty(s, 9, 0);
    expect(n.meta.mastered.general).toBe(4);
    expect(n.mastery.general).toBe(0);
  });
  it('Forschung in Handel und Magie braucht Markt bzw. Magierturm', () => {
    const s = started('merchant');
    castle(s).level = 2;
    fill(s);
    expect(researchProblem(s, 'coinage')).toBe('branch');
    place(s, 'market', O + 1, O + 1);
    expect(researchProblem(s, 'coinage')).toBeNull();
    expect(researchProblem(s, 'runes')).toBe('branch');
  });
});

describe('Spielstand Version 5', () => {
  it('ein Stand aus Etappe 4 lädt: Neigung auf Stufe 1, Mana 0, verfluchtes Land außerhalb des Reichs', () => {
    const s = started('mage') as unknown as Record<string, unknown>;
    s.version = 4;
    for (const k of ['mastery', 'caravans', 'cursed', 'purified', 'market']) delete s[k];
    delete (s.resources as Record<string, number>).mana;
    delete ((s.meta as Record<string, unknown>).mastered);
    const army = s.army as Record<string, unknown>;
    for (const k of ['ballista', 'knight', 'merc', 'golem']) delete army[k];
    const m = migrate(s);
    expect(m.version).toBe(SAVE_VERSION);
    expect(masteryLevel(m, 'mage')).toBe(1);
    expect(masteryLevel(m, 'builder')).toBe(0);
    expect(m.resources.mana).toBe(0);
    expect(m.army.golem.count).toBe(0);
    expect(m.formation.join.golem).toBe(true);
    expect(m.cursed.length).toBe(4);
    expect(m.cursed.some((b) => m.owned.includes(b))).toBe(false);
    expect(m.meta.mastered).toEqual({ builder: 0, general: 0, merchant: 0, mage: 0 });
    expect(m.caravans).toEqual([]);
    for (let i = 0; i < 100; i++) step(m, 0.25);
  });
});
