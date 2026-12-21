import { beforeEach, describe, expect, it } from 'vitest';
import { battleTick, createBattle, finishBattle, lootFor } from '../src/game/battle';
import { chooseHeir, newMeta } from '../src/game/dynasty';
import { generateWorld } from '../src/game/land';
import { BOSS_TYPES, campPower, ENEMIES, FACTION_UNITS, spawnBoss, spawnCamp } from '../src/game/military';
import { caravanProblem, sendCaravan } from '../src/game/paths';
import { cap, foodDemand, heatDemand, landCost, newGame, outputRate, step } from '../src/game/sim';
import type { BuildingType, Camp, GameState } from '../src/game/types';
import {
  BIOMES, darkness, DAY_LEN, FACTIONS, isNight, pickBiome, pickFaction, SEASON_LEN, seasonAt, weatherAt, WEATHER_SLOT, worldClock,
} from '../src/game/world';
import type { Biome, Faction } from '../src/game/world';
import { migrate } from '../src/save/migrate';
import { updateEvents } from '../src/game/events';
import {
  artifactEffects, completeSets, FEST_GAP, FEST_TIME, festivalNow, festProblem, findArtifact, finishTourney, holdFestival, journeyProblem,
  lanceScore, startJourney, TOURNEY_FAME_MAX, tourneyProblem,
} from '../src/game/adventure';
import { heroReady } from '../src/game/military';
import { sumPct } from '../src/game/effects';
import { fameParts, maxLives } from '../src/game/dynasty';
import { checkAchievements, toggleChallenge } from '../src/game/feats';
import { tradeProblem } from '../src/game/paths';
import { SAVE_VERSION } from '../src/game/sim';

beforeEach(() => {
  worldClock.on = true;
});

function fill(s: GameState, n = 5000) {
  for (const k of Object.keys(s.resources) as (keyof typeof s.resources)[]) s.resources[k] = n;
}
function place(s: GameState, type: BuildingType, x: number, y: number, level = 1) {
  const b = { id: s.nextId++, type, x, y, level };
  s.buildings.push(b);
  return b;
}
function started(seed = 1, biome: Biome = 'meadow', faction: Faction = 'bandits') {
  const s = newGame(seed, 0);
  s.world = { biome, faction };
  s.tiles = generateWorld(seed, biome);
  s.heirChoices[0].traits = [];
  chooseHeir(s, 0);
  return s;
}
/** Zeitpunkt mit der gewünschten Jahreszeit, klarem Wetter und Tag. */
function timeWith(s: GameState, season: string, weather = 'clear', night = false): number {
  for (let t = 0; t < 40 * SEASON_LEN; t += 100)
    if (seasonAt(s, t) === season && weatherAt(s, t) === weather && isNight(t) === night) return t;
  throw new Error('keine passende Zeit');
}

describe('Landschaften und Fraktionen', () => {
  it('erste Dynastie immer Wiese gegen Banditen, später gemischt', () => {
    expect(pickBiome(5, 1)).toBe('meadow');
    expect(pickFaction(5, 1)).toBe('bandits');
    const biomes = new Set<string>(), factions = new Set<string>();
    for (let seed = 1; seed < 80; seed++) { biomes.add(pickBiome(seed, 2)); factions.add(pickFaction(seed, 2)); }
    expect([...biomes].sort()).toEqual([...BIOMES].sort());
    expect([...factions].sort()).toEqual([...FACTIONS].sort());
    const meta = { ...newMeta(), dynasty: 2 };
    const s = newGame(7, 0, meta);
    expect(s.world.biome).toBe(pickBiome(7, 2));
  });

  it('Wüste hat wenig Wald und viel Berg, Sumpf viel Wasser', () => {
    const count = (b: Biome, t: string) => {
      let n = 0;
      for (let seed = 1; seed <= 5; seed++) n += generateWorld(seed, b).filter((x) => x.terrain === t).length;
      return n;
    };
    expect(count('desert', 'forest')).toBeLessThan(count('meadow', 'forest') * 0.6);
    expect(count('desert', 'mountain')).toBeGreaterThan(count('meadow', 'mountain'));
    expect(count('snow', 'mountain')).toBeGreaterThan(count('meadow', 'mountain'));
    expect(count('swamp', 'water')).toBeGreaterThan(count('meadow', 'water') * 1.5);
  });

  it('Landschaft verändert die Betriebe: Wüste weniger Holz, mehr Stein', () => {
    worldClock.on = false;
    const m = started(1, 'meadow');
    const d = started(1, 'desert');
    const wm = place(m, 'woodcutter', 0, 0), wd = place(d, 'woodcutter', 0, 0);
    const qm = place(m, 'quarry', 1, 0), qd = place(d, 'quarry', 1, 0);
    // Prozente werden addiert, daher nur grob prüfen.
    expect(outputRate(d, wd, 'wood') / outputRate(m, wm, 'wood')).toBeLessThan(0.8);
    expect(outputRate(d, qd, 'stone') / outputRate(m, qm, 'stone')).toBeGreaterThan(1.15);
  });
});

describe('Jahreszeiten, Tag und Nacht, Wetter', () => {
  it('Jahreszeiten wechseln alle 12 Stunden, im Schnee ist der Winter doppelt so lang', () => {
    const s = started();
    expect(seasonAt(s, 0)).toBe('spring');
    expect(seasonAt(s, SEASON_LEN + 1)).toBe('summer');
    expect(seasonAt(s, 3 * SEASON_LEN + 1)).toBe('winter');
    expect(seasonAt(s, 4 * SEASON_LEN + 1)).toBe('spring');
    s.world.biome = 'snow';
    expect(seasonAt(s, 4 * SEASON_LEN + 1)).toBe('winter');
    expect(seasonAt(s, 5 * SEASON_LEN + 1)).toBe('spring');
  });

  it('Herausforderung „Ewiger Winter“ hält den Winter fest', () => {
    const s = started();
    s.challenges = ['winter'];
    expect(seasonAt(s, 0)).toBe('winter');
    expect(seasonAt(s, SEASON_LEN * 1.5)).toBe('winter');
  });

  it('im Sommer wächst mehr Weizen als im Winter', () => {
    const s = started();
    const farm = place(s, 'farm', 0, 0);
    s.simTime = timeWith(s, 'summer');
    const summer = outputRate(s, farm, 'wheat');
    s.simTime = timeWith(s, 'winter');
    const winter = outputRate(s, farm, 'wheat');
    expect(summer / winter).toBeCloseTo(1.25 / 0.75, 5);
  });

  it('im Winter essen Bürger mehr und heizen mit Holz, offline aber nicht', () => {
    const s = started();
    for (let i = 0; i < 6; i++) place(s, 'house', 0, i, 3);
    const tW = timeWith(s, 'winter'), tS = timeWith(s, 'summer');
    s.simTime = tS;
    const food = foodDemand(s);
    expect(heatDemand(s)).toBe(0);
    s.simTime = tW;
    expect(foodDemand(s) / food).toBeCloseTo(1.25, 5);
    expect(heatDemand(s)).toBeGreaterThan(0);
    fill(s, 1000);
    const before = s.resources.wood;
    const off = structuredClone(s);
    step(s, 60);
    expect(s.resources.wood).toBeLessThan(before);
    step(off, 60, true);
    expect(off.resources.wood).toBeGreaterThanOrEqual(before - 1e-9);
  });

  it('Tag und Nacht: 20 Minuten, nachts dunkel', () => {
    expect(isNight(0)).toBe(false);
    expect(isNight(DAY_LEN * 0.75)).toBe(true);
    expect(isNight(DAY_LEN * 1.0)).toBe(false);
    expect(darkness(DAY_LEN * 0.2)).toBe(0);
    expect(darkness(DAY_LEN * 0.8)).toBe(1);
  });

  it('Wetter ist für alle gleich (Seed) und wechselt in Abschnitten', () => {
    const s = started(3);
    const kinds = new Set<string>();
    for (let i = 0; i < 300; i++) kinds.add(weatherAt(s, i * WEATHER_SLOT));
    expect(kinds.has('clear')).toBe(true);
    expect(kinds.has('rain') || kinds.has('snow')).toBe(true);
    expect(kinds.has('fog')).toBe(true);
    expect(kinds.has('storm')).toBe(true);
    expect(weatherAt(s, 10)).toBe(weatherAt(s, WEATHER_SLOT - 10));
  });

  it('Sturm hält Karawanen auf', () => {
    const s = started();
    place(s, 'market', 0, 0);
    s.mastery.merchant = 400;
    fill(s, 2000);
    const t = timeWith(s, 'summer', 'storm');
    s.simTime = t;
    expect(caravanProblem(s, 'wood', cap(s))).toBe(null);
    sendCaravan(s, 0, 'wood', cap(s));
    const due = s.caravans[0].endsAt;
    for (let i = 0; i < 40; i++) step(s, 15);
    expect(s.caravans[0].endsAt).toBeGreaterThan(due + 200);
  });
});

describe('Gegnerfraktionen und Endbosse', () => {
  it('Lager bestehen aus Truppen der Fraktion', () => {
    for (const f of FACTIONS) {
      const s = started(2, 'meadow', f);
      s.threat.counter = 3;
      s.settlement = 2;
      const c = spawnCamp(s)!;
      const allowed = Object.values(FACTION_UNITS[f]);
      if (!c.den) for (const u of c.units) expect(allowed).toContain(u.type);
      expect(campPower(c)).toBeGreaterThan(0);
    }
  });

  it('Tierbauten: Tiere der Landschaft und Beute vor allem Fleisch', () => {
    let found: Camp | null = null;
    for (let seed = 1; seed < 60 && !found; seed++) {
      const s = started(seed, 'desert', 'orcs');
      s.threat.counter = 2;
      const c = spawnCamp(s);
      if (c?.den) found = c;
    }
    expect(found).not.toBeNull();
    expect(found!.units[0].type).toBe('scorpion');
    const loot = lootFor(found!);
    expect(loot.fish!).toBeGreaterThan(loot.gold!);
  });

  it('Untote sind nachts stärker', () => {
    const s = started(1, 'meadow', 'undead');
    const c: Camp = { id: 5, block: 0, x: 0, y: 0, units: [{ type: 'skeleton', count: 10 }], trait: null, spawnedAt: 0 };
    s.camps.push(c);
    s.simTime = timeWith(s, 'spring', 'clear', false);
    const day = createBattle(s, c).groups.find((g) => g.key === 'skeleton')!;
    s.simTime = timeWith(s, 'spring', 'clear', true);
    const night = createBattle(s, c).groups.find((g) => g.key === 'skeleton')!;
    expect(night.atk / day.atk).toBeCloseTo(1.2, 5);
    expect(night.hpPer / day.hpPer).toBeCloseTo(1.2, 5);
  });

  it('„Gegner doppelt so stark“ verdoppelt Leben und Angriff', () => {
    const s = started();
    const c: Camp = { id: 5, block: 0, x: 0, y: 0, units: [{ type: 'thug', count: 10 }], trait: null, spawnedAt: 0 };
    s.camps.push(c);
    const a = createBattle(s, c).groups.find((g) => g.side === 1)!;
    s.challenges = ['strong'];
    const b = createBattle(s, c).groups.find((g) => g.side === 1)!;
    expect(b.atk / a.atk).toBeCloseTo(2, 5);
  });

  for (const f of FACTIONS) {
    it(`Endboss der ${f} kämpft in Phasen und der Kampf endet`, () => {
      const s = started(4, 'meadow', f);
      s.settlement = 3;
      s.army.spear.count = 60; s.army.archer.count = 50; s.army.sword.count = 40; s.army.rider.count = 20; s.army.catapult.count = 10;
      const boss = spawnBoss(s)!;
      expect(boss.units[0].type).toBe(FACTION_UNITS[f].boss);
      expect(BOSS_TYPES).toContain(boss.units[0].type);
      const b = createBattle(s, boss);
      const banners = new Set<string>();
      while (!b.result) {
        battleTick(b);
        if (b.banner) banners.add(b.banner.key);
      }
      expect(b.boss!.phase).toBeGreaterThanOrEqual(2);
      expect(banners.size).toBeGreaterThanOrEqual(2);
      const r = finishBattle(s, b);
      expect(r.boss).toBe(true);
      expect(ENEMIES[FACTION_UNITS[f].boss].big).toBe(true);
    });
  }
});

describe('Spielstand Version 6', () => {
  it('ein Stand aus Etappe 5 lädt: Wiese gegen Banditen, keine Herausforderungen', () => {
    const s = started(3, 'desert', 'orcs') as unknown as Record<string, unknown>;
    s.version = 5;
    for (const k of ['world', 'challenges', 'journeys', 'journeyCounter', 'finds', 'artifacts', 'maps', 'festNext', 'tourney']) delete s[k];
    const meta = s.meta as Record<string, unknown>;
    delete meta.collection;
    delete meta.achievements;
    const m = migrate(s);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.world).toEqual({ biome: 'meadow', faction: 'bandits' });
    expect(m.challenges).toEqual([]);
    expect(m.journeys).toEqual([]);
    expect(m.artifacts).toEqual([]);
    expect(m.maps).toBe(0);
    expect(m.tourney).toEqual({ next: 0, wins: 0, fame: 0 });
    expect(m.meta.collection).toEqual([]);
    expect(m.meta.achievements).toEqual([]);
    for (let i = 0; i < 100; i++) step(m, 0.25);
  });

  it('kaputte Weltdaten werden repariert', () => {
    const s = started() as unknown as Record<string, unknown>;
    s.world = { biome: 'lava', faction: 7 };
    s.challenges = 'x';
    s.journeys = [{ dest: 'nirgendwo', party: 'scout', endsAt: 5 }, { dest: 'grove', party: 'scout', endsAt: 99, seed: 1, id: 1, scale: 1 }];
    s.artifacts = ['crown', 'crown', 'quatsch'];
    s.tourney = null;
    const m = migrate(s);
    expect(m.journeys.map((j) => j.dest)).toEqual(['grove']);
    expect(m.artifacts).toEqual(['crown']);
    expect(m.tourney.wins).toBe(0);
    expect(BIOMES).toContain(m.world.biome);
    expect(FACTIONS).toContain(m.world.faction);
    expect(m.challenges).toEqual([]);
  });
});

describe('Jahreszeiten-Ereignisse', () => {
  it('im Herbst kommt der fahrende Händler, im Sommer nie', () => {
    const count = (season: string) => {
      let n = 0;
      for (let i = 0; i < 60; i++) {
        const s = started(10 + i);
        s.simTime = timeWith(s, season);
        s.activeTime = s.eventAt = 1;
        const ev = {} as Parameters<typeof updateEvents>[3];
        updateEvents(s, 1, false, ev);
        if (s.event?.id === 'merchant') n++;
      }
      return n;
    };
    expect(count('autumn')).toBeGreaterThan(5);
    expect(count('summer')).toBe(0);
  });
});

describe('Expeditionen, Artefakte, Feste, Turniere', () => {
  it('Kundschafter brauchen einen Posten; Expedition kommt offline zurück und bringt etwas mit', () => {
    const s = started();
    fill(s, 200);
    expect(journeyProblem(s, 'grove', 'scout')).toBe('noScout');
    place(s, 'scout', 0, 0);
    expect(journeyProblem(s, 'grove', 'scout')).toBeNull();
    const wood = s.resources.wood;
    expect(startJourney(s, 'grove', 'scout')).toBe(true);
    expect(journeyProblem(s, 'grove', 'scout')).toBe('busy');
    step(s, 14 * 60, true);
    expect(s.journeys.length).toBe(1);
    const ev: Record<string, number> = {};
    step(s, 2 * 60, true, ev);
    expect(s.journeys.length).toBe(0);
    expect(ev.journeys).toBe(1);
    expect(s.finds[0].dest).toBe('grove');
    expect(s.resources.wood).toBeGreaterThan(wood);
  });

  it('ein Held auf Expedition kämpft nicht mit und bekommt Erfahrung', () => {
    const s = started();
    fill(s, 500);
    const k = s.heroes[0];
    expect(startJourney(s, 'ruins', k.id)).toBe(true);
    expect(heroReady(s, k)).toBe(false);
    expect(tourneyProblem(s, k.id)).toBe('away');
    const xp = k.xp + k.level * 100;
    step(s, 3601, true);
    expect(heroReady(s, k)).toBe(true);
    expect(k.xp + k.level * 100).toBeGreaterThan(xp);
  });

  it('Artefakte wirken im Run, bleiben in der Sammlung, ein voller Satz gibt dauerhaft einen Bonus', () => {
    worldClock.on = false;
    const s = started();
    const rnd = () => 0.5;
    const a = findArtifact(s, rnd)!;
    expect(s.artifacts).toContain(a);
    expect(s.meta.collection).toContain(a);
    s.meta.collection = ['crown', 'scepter', 'seal'];
    s.artifacts = [];
    expect(completeSets(s.meta.collection)).toEqual(['royal']);
    expect(artifactEffects(s)).toContainEqual({ kind: 'gold', pct: 5 });
    const next = newGame(9, 0, s.meta);
    expect(next.artifacts).toEqual([]);
    expect(artifactEffects(next)).toContainEqual({ kind: 'gold', pct: 5 });
  });

  it('der Endboss lässt immer ein Artefakt fallen', () => {
    const s = started(4);
    s.settlement = 3;
    s.army.spear.count = 300; s.army.archer.count = 300; s.army.sword.count = 200; s.army.rider.count = 100;
    const boss = spawnBoss(s)!;
    const b = createBattle(s, boss);
    while (!b.result) battleTick(b);
    const r = finishBattle(s, b);
    if (r.win) expect(r.artifact).toBeTruthy();
  });

  it('Feste kosten Nahrung und Gold, wirken drei Stunden, das nächste erst nach acht', () => {
    const s = started();
    fill(s, 500);
    s.simTime = timeWith(s, 'autumn');
    expect(festivalNow(s).id).toBe('harvestfest');
    const happy = sumPct(s, (e) => (e.kind === 'happy' ? e.pct : 0));
    expect(holdFestival(s)).toBe(true);
    expect(sumPct(s, (e) => (e.kind === 'happy' ? e.pct : 0))).toBe(happy + 10);
    expect(festProblem(s)).toBe('active');
    s.simTime += FEST_TIME + 1;
    expect(sumPct(s, (e) => (e.kind === 'happy' ? e.pct : 0))).toBe(happy);
    expect(festProblem(s)).toBe('wait');
    s.simTime += FEST_GAP;
    expect(festProblem(s)).toBeNull();
  });

  it('Turnier: Punkte je Stoß, Sieg ab 4, Ruhm gedeckelt, dann Pause', () => {
    const s = started();
    expect(lanceScore(0.02)).toBe(2);
    expect(lanceScore(0.2)).toBe(1);
    expect(lanceScore(0.6)).toBe(0);
    const id = s.heroes[0].id;
    const r = finishTourney(s, id, [2, 1, 2])!;
    expect(r.win).toBe(true);
    expect(r.fame).toBe(1);
    expect(tourneyProblem(s, id)).toBe('wait');
    expect(finishTourney(s, id, [2, 2, 2])).toBeNull();
    s.tourney.fame = TOURNEY_FAME_MAX;
    s.tourney.next = 0;
    expect(finishTourney(s, id, [2, 2, 2])!.fame).toBe(0);
    expect(finishTourney({ ...s, tourney: { ...s.tourney, next: 0 } }, id, [0, 1, 0])!.win).toBe(false);
    expect(fameParts(s).find((p) => p.key === 'tourney')?.value).toBe(TOURNEY_FAME_MAX);
  });

  it('eine Karte macht das nächste Gebiet kostenlos', () => {
    const s = started();
    s.maps = 1;
    expect(landCost(s)).toEqual({});
  });
});

describe('Herausforderungen und Erfolge', () => {
  it('Herausforderungen werden nach und nach frei, nur vor der Erbenwahl wählbar, und bringen mehr Ruhm', () => {
    const s = newGame(5, 0);
    expect(toggleChallenge(s, 'notrade')).toBe(false);
    s.meta.chronicle.push({ ...structuredClone(started().heirChoices[0] ?? {}), no: 1 } as never);
    expect(toggleChallenge(s, 'notrade')).toBe(true);
    expect(toggleChallenge(s, 'winter')).toBe(false);
    expect(s.challenges).toEqual(['notrade']);
    s.heirChoices[0].traits = [];
    chooseHeir(s, 0);
    expect(toggleChallenge(s, 'notrade')).toBe(false);
    s.settlement = 2;
    const parts = fameParts(s);
    const base = parts.filter((p) => p.key !== 'challenge').reduce((a, p) => a + p.value, 0);
    expect(parts.find((p) => p.key === 'challenge')?.value).toBe(Math.round(base * 0.2));
  });

  it('„Kein Handel“ schließt Markt und Karawanen, „Zerbrechliche Burg“ lässt ein Leben', () => {
    const s = started();
    place(s, 'market', 0, 0);
    fill(s, 300);
    expect(tradeProblem(s, 'wood', true, 10, cap(s))).toBeNull();
    s.challenges = ['notrade', 'fragile'];
    expect(tradeProblem(s, 'wood', true, 10, cap(s))).toBe('market');
    expect(maxLives(s)).toBe(1);
  });

  it('Erfolge werden einmal vergeben und bringen Ruhm', () => {
    const s = started();
    const fame = s.meta.fame;
    s.stats.battlesWon = 1;
    expect(checkAchievements(s)).toEqual(['firstWin']);
    expect(checkAchievements(s)).toEqual([]);
    expect(s.meta.fame).toBe(fame + 2);
    const ev: { achievements?: string[] } = {};
    s.settlement = 2;
    step(s, 5, false, ev);
    expect(ev.achievements).toEqual(['town']);
  });
});
