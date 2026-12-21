/**
 * Welt und Atmosphäre (Etappe 6): Landschaft und Gegnerfraktion je Dynastie,
 * Jahreszeiten, Tag und Nacht und Wetter. Alles hängt nur von Seed und Spielzeit ab,
 * damit es offline genauso weiterläuft wie im Spiel.
 */
import { hash } from './rng';
import type { Effect } from './research';
import type { GameState } from './types';

export type Biome = 'meadow' | 'desert' | 'snow' | 'swamp';
export const BIOMES: Biome[] = ['meadow', 'desert', 'snow', 'swamp'];
export type Faction = 'bandits' | 'orcs' | 'undead' | 'beasts';
export const FACTIONS: Faction[] = ['bandits', 'orcs', 'undead', 'beasts'];

/** Die erste Dynastie spielt immer auf Wiese gegen Banditen: sanfter Einstieg. Danach entscheidet der Seed. */
export function pickBiome(seed: number, dynasty: number): Biome {
  if (dynasty <= 1) return 'meadow';
  return BIOMES[hash(seed, 61) % BIOMES.length];
}
export function pickFaction(seed: number, dynasty: number): Faction {
  if (dynasty <= 1) return 'bandits';
  return FACTIONS[hash(seed, 62) % FACTIONS.length];
}

export const biomeOf = (s: GameState): Biome => s.world?.biome ?? 'meadow';
export const factionOf = (s: GameState): Faction => s.world?.faction ?? 'bandits';

/** Dauerhafte Wirkungen der Landschaft. */
export const BIOME_EFFECTS: Record<Biome, Effect[]> = {
  meadow: [],
  desert: [
    { kind: 'prod', types: ['woodcutter'], pct: -30 },
    { kind: 'prod', types: ['quarry'], pct: 25 },
    { kind: 'gold', pct: 15 },
    { kind: 'prod', types: ['farm'], pct: -15 },
  ],
  snow: [
    { kind: 'prod', types: ['mine'], pct: 30 },
    { kind: 'prod', types: ['farm'], pct: -15 },
    { kind: 'prod', types: ['woodcutter'], pct: 10 },
  ],
  swamp: [
    { kind: 'prod', types: ['magetower'], pct: 30 },
    { kind: 'prod', types: ['fisher'], pct: 15 },
    { kind: 'prod', types: ['quarry'], pct: -15 },
  ],
};

/* ---------------- Jahreszeiten ---------------- */

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
/** Eine Jahreszeit dauert 12 Stunden; im Schnee dauert der Winter doppelt so lang. */
export const SEASON_LEN = 12 * 3600;

function seasonLengths(s: GameState): number[] {
  const w = biomeOf(s) === 'snow' ? 2 : 1;
  return [SEASON_LEN, SEASON_LEN, SEASON_LEN, SEASON_LEN * w];
}

export function seasonInfo(s: GameState, t = s.simTime): { season: Season; left: number; share: number } {
  if (s.challenges?.includes('winter')) return { season: 'winter', left: Infinity, share: 0 };
  const lens = seasonLengths(s);
  const year = lens.reduce((a, b) => a + b, 0);
  let x = ((t % year) + year) % year;
  for (let i = 0; i < 4; i++) {
    if (x < lens[i]) return { season: SEASONS[i], left: lens[i] - x, share: x / lens[i] };
    x -= lens[i];
  }
  return { season: 'spring', left: lens[0], share: 0 };
}
export const seasonAt = (s: GameState, t = s.simTime) => seasonInfo(s, t).season;

export const SEASON_EFFECTS: Record<Season, Effect[]> = {
  spring: [{ kind: 'prodAll', pct: 5 }, { kind: 'settlers', pct: 20 }],
  summer: [{ kind: 'prod', types: ['farm'], pct: 25 }, { kind: 'prod', types: ['fisher'], pct: 10 }],
  autumn: [{ kind: 'prod', types: ['farm'], pct: 10 }, { kind: 'trade', pct: 15 }],
  winter: [{ kind: 'prod', types: ['farm'], pct: -25 }, { kind: 'prod', types: ['fisher'], pct: -10 }],
};
/** Im Winter essen die Bürger mehr und heizen mit Holz (nur im Spiel; offline wird nichts verbraucht). */
export const WINTER_FOOD = 1.25;
/** Holz je Bürger und Sekunde im Winter (1 Holz je 10 Bürger pro Minute). */
export const HEAT_WOOD = 1 / 600;

/* ---------------- Tag und Nacht ---------------- */

/** Ein Tag dauert 20 Minuten. */
export const DAY_LEN = 20 * 60;
/** Tageszeit 0..1: 0 Morgen, 0,5 Abend; Nacht von 0,62 bis 0,95. */
export const dayTime = (t: number) => (((t % DAY_LEN) + DAY_LEN) % DAY_LEN) / DAY_LEN;
export const isNight = (t: number) => {
  const d = dayTime(t);
  return d >= 0.62 && d < 0.95;
};
/** Dunkelheit für die Darstellung, 0 (Tag) bis 1 (tiefe Nacht), mit Dämmerung. */
export function darkness(t: number): number {
  const d = dayTime(t);
  const ramp = (a: number, b: number, x: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  if (d < 0.55) return 0;
  if (d < 0.66) return ramp(0.55, 0.66, d);
  if (d < 0.9) return 1;
  return 1 - ramp(0.9, 1, d);
}
/** Untote sind nachts um 20 % stärker. */
export const NIGHT_UNDEAD = 0.2;

/* ---------------- Wetter ---------------- */

export type Weather = 'clear' | 'rain' | 'fog' | 'storm' | 'snow';
/** Wetter wechselt höchstens alle 40 Minuten. */
export const WEATHER_SLOT = 40 * 60;

export function weatherAt(s: GameState, t = s.simTime): Weather {
  const slot = Math.floor(t / WEATHER_SLOT);
  const r = hash(s.seed, slot, 71) % 100;
  const biome = biomeOf(s);
  const winter = seasonAt(s, t) === 'winter';
  // Wahrscheinlichkeiten je Landschaft: Regen, Nebel, Sturm (Rest klar)
  const [rain, fog, storm] = biome === 'desert' ? [6, 4, 14] : biome === 'swamp' ? [22, 30, 6] : biome === 'snow' ? [20, 10, 10] : [20, 12, 8];
  if (r < rain) return winter || biome === 'snow' ? 'snow' : 'rain';
  if (r < rain + fog) return 'fog';
  if (r < rain + fog + storm) return 'storm';
  return 'clear';
}

export const WEATHER_EFFECTS: Record<Weather, Effect[]> = {
  clear: [],
  rain: [{ kind: 'prod', types: ['farm'], pct: 15 }],
  snow: [],
  fog: [],
  storm: [{ kind: 'prod', types: ['fisher'], pct: -30 }],
};
/** Sturm: Karawanen kommen langsamer voran (halbe Geschwindigkeit). */
export const STORM_CARAVAN = 0.5;

/** Nur für Tests: Jahreszeit und Wetter abschalten, damit Faktoren genau nachrechenbar sind. */
export const worldClock = { on: true };

/** Alle Wirkungen von Landschaft, Jahreszeit und Wetter zusammen. */
export function worldEffects(s: GameState): Effect[] {
  if (!worldClock.on) return BIOME_EFFECTS[biomeOf(s)];
  return [...BIOME_EFFECTS[biomeOf(s)], ...SEASON_EFFECTS[seasonAt(s)], ...WEATHER_EFFECTS[weatherAt(s)]];
}

/** Nebel macht Kundschafter blind. */
export const foggy = (s: GameState) => weatherAt(s) === 'fog';
