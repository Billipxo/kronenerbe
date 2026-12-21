/**
 * Daten für Dynastien (Etappe 4): Eigenschaften der Erben, Segen und Vermächtnis.
 * Nur Daten und reine Hilfen, damit es keine Kreise beim Laden gibt.
 */
import type { Effect } from './research';
import type { Path } from './types';

/* ---------------- Eigenschaften der Erben ---------------- */

export interface TraitDef {
  id: string;
  pro: Effect;
  con: Effect;
  /** 0 = von Anfang an, sonst per Vermächtnis freigeschaltet. */
  pack: 0 | 1 | 2;
}

const t = (id: string, pro: Effect, con: Effect, pack: 0 | 1 | 2 = 0): TraitDef => ({ id, pro, con, pack });

export const TRAITS: TraitDef[] = [
  t('brave', { kind: 'army', stat: 'atk', pct: 15 }, { kind: 'cost', target: 'house', pct: -20 }),
  t('learned', { kind: 'research', pct: 20 }, { kind: 'army', stat: 'atk', pct: -10 }),
  t('diligent', { kind: 'prodAll', pct: 10 }, { kind: 'happy', pct: -8 }),
  t('greedy', { kind: 'gold', pct: 20 }, { kind: 'happy', pct: -6 }),
  t('beloved', { kind: 'happy', pct: 10 }, { kind: 'gold', pct: -10 }),
  t('architect', { kind: 'cost', target: 'upgrade', pct: 15 }, { kind: 'research', pct: -15 }),
  t('hunter', { kind: 'prod', types: ['fisher'], pct: 25 }, { kind: 'prod', types: ['farm'], pct: -15 }),
  t('farmer', { kind: 'prod', types: ['farm'], pct: 25 }, { kind: 'prod', types: ['fisher'], pct: -15 }),
  t('forester', { kind: 'prod', types: ['woodcutter'], pct: 25 }, { kind: 'prod', types: ['quarry'], pct: -15 }),
  t('mason', { kind: 'prod', types: ['quarry'], pct: 25 }, { kind: 'prod', types: ['woodcutter'], pct: -15 }),
  t('miner', { kind: 'prod', types: ['mine', 'smelter'], pct: 25 }, { kind: 'prod', types: ['farm'], pct: -10 }),
  t('baker', { kind: 'prod', types: ['mill', 'bakery'], pct: 25 }, { kind: 'prod', types: ['fisher'], pct: -10 }),
  t('smith', { kind: 'prod', types: ['smithy'], pct: 30 }, { kind: 'storage', pct: -10 }),
  t('careful', { kind: 'army', stat: 'hp', pct: 15 }, { kind: 'army', stat: 'atk', pct: -5 }),
  t('fierce', { kind: 'army', stat: 'atk', pct: 20 }, { kind: 'army', stat: 'hp', pct: -10 }),
  t('drillmaster', { kind: 'army', stat: 'train', pct: 30 }, { kind: 'gold', pct: -5 }),
  t('heroic', { kind: 'heroXp', pct: 50 }, { kind: 'army', stat: 'train', pct: -15 }),
  t('tactician', { kind: 'army', stat: 'cooldown', pct: 20 }, { kind: 'army', stat: 'hp', pct: -5 }),
  t('explorer', { kind: 'settlers', pct: 30 }, { kind: 'cost', target: 'land', pct: -15 }),
  t('landhungry', { kind: 'cost', target: 'land', pct: 20 }, { kind: 'settlers', pct: -20 }),
  t('thrifty', { kind: 'storage', pct: 20 }, { kind: 'prodAll', pct: -5 }),
  t('lavish', { kind: 'happy', pct: 8 }, { kind: 'cost', target: 'upgrade', pct: -10 }),
  t('lucky', { kind: 'loot', pct: 30 }, { kind: 'enemy', pct: 5 }),
  t('feared', { kind: 'enemy', pct: -10 }, { kind: 'happy', pct: -5 }),
  t('warlike', { kind: 'loot', pct: 20 }, { kind: 'gold', pct: -10 }),
  t('pious', { kind: 'bless', pct: 50 }, { kind: 'prodAll', pct: -5 }),
  t('tough', { kind: 'army', stat: 'capacity', pct: 25 }, { kind: 'army', stat: 'train', pct: -10 }),
  t('generous', { kind: 'quest', pct: 25 }, { kind: 'gold', pct: -10 }),
  t('impatient', { kind: 'research', pct: 25 }, { kind: 'build', pct: -10 }),
  t('townsman', { kind: 'cost', target: 'house', pct: 20 }, { kind: 'prod', types: ['farm'], pct: -10 }),
  // Paket 1 (Vermächtnis)
  t('wise', { kind: 'research', pct: 30 }, { kind: 'loot', pct: -10 }, 1),
  t('steadfast', { kind: 'army', stat: 'hp', pct: 20 }, { kind: 'settlers', pct: -10 }, 1),
  t('merchant', { kind: 'gold', pct: 25 }, { kind: 'army', stat: 'atk', pct: -5 }, 1),
  t('builder', { kind: 'build', pct: 15 }, { kind: 'gold', pct: -5 }, 1),
  t('cheerful', { kind: 'happy', pct: 12 }, { kind: 'army', stat: 'train', pct: -10 }, 1),
  t('veteran', { kind: 'army', stat: 'xp', pct: 50 }, { kind: 'research', pct: -10 }, 1),
  // Paket 2 (Vermächtnis)
  t('golden', { kind: 'prodAll', pct: 15 }, { kind: 'enemy', pct: 10 }, 2),
  t('warlord', { kind: 'army', stat: 'atk', pct: 25 }, { kind: 'happy', pct: -6 }, 2),
  t('saintly', { kind: 'bless', pct: 100 }, { kind: 'loot', pct: -15 }, 2),
  t('mastermind', { kind: 'army', stat: 'cooldown', pct: 30 }, { kind: 'prodAll', pct: -5 }, 2),
  t('patron', { kind: 'quest', pct: 40 }, { kind: 'storage', pct: -10 }, 2),
  t('pathfinder', { kind: 'settlers', pct: 40 }, { kind: 'army', stat: 'hp', pct: -5 }, 2),
];

export const traitById = (id: string) => TRAITS.find((x) => x.id === id);

/* ---------------- Segen ---------------- */

export type BlessingSpecial = 'life' | 'gift' | 'heroLevel' | 'heroLevels' | 'troops';

export interface BlessingDef {
  id: string;
  /** 0 gewöhnlich, 1 selten, 2 legendär. */
  rarity: 0 | 1 | 2;
  effects?: Effect[];
  special?: BlessingSpecial;
  /** Darf mehrmals gewählt werden. */
  repeat?: boolean;
}

const b = (id: string, rarity: 0 | 1 | 2, effects?: Effect[], special?: BlessingSpecial, repeat = false): BlessingDef => ({
  id, rarity, effects, special, repeat,
});

export const BLESSINGS: BlessingDef[] = [
  // gewöhnlich
  b('timber', 0, [{ kind: 'prod', types: ['woodcutter'], pct: 15 }]),
  b('stone', 0, [{ kind: 'prod', types: ['quarry'], pct: 15 }]),
  b('harvest', 0, [{ kind: 'prod', types: ['farm'], pct: 15 }]),
  b('nets', 0, [{ kind: 'prod', types: ['fisher'], pct: 15 }]),
  b('coins', 0, [{ kind: 'gold', pct: 10 }]),
  b('blades', 0, [{ kind: 'army', stat: 'atk', pct: 6 }]),
  b('mail', 0, [{ kind: 'army', stat: 'hp', pct: 6 }]),
  b('drums', 0, [{ kind: 'army', stat: 'train', pct: 15 }]),
  b('candles', 0, [{ kind: 'research', pct: 10 }]),
  b('barns', 0, [{ kind: 'storage', pct: 10 }]),
  b('sacks', 0, [{ kind: 'loot', pct: 20 }]),
  b('maps', 0, [{ kind: 'cost', target: 'land', pct: 10 }]),
  b('boots', 0, [{ kind: 'settlers', pct: 15 }]),
  b('tools', 0, [{ kind: 'cost', target: 'upgrade', pct: 5 }]),
  b('bricks', 0, [{ kind: 'cost', target: 'house', pct: 10 }]),
  b('tales', 0, [{ kind: 'heroXp', pct: 25 }]),
  b('music', 0, [{ kind: 'happy', pct: 3 }]),
  b('seals', 0, [{ kind: 'quest', pct: 15 }]),
  b('horns', 0, [{ kind: 'army', stat: 'cooldown', pct: 10 }]),
  b('gift', 0, undefined, 'gift', true),
  // selten
  b('plenty', 1, [{ kind: 'prodAll', pct: 6 }]),
  b('sharpen', 1, [{ kind: 'army', stat: 'atk', pct: 12 }]),
  b('bulwark', 1, [{ kind: 'army', stat: 'hp', pct: 12 }]),
  b('dread', 1, [{ kind: 'enemy', pct: -8 }]),
  b('scholars', 1, [{ kind: 'research', pct: 25 }]),
  b('treasury', 1, [{ kind: 'gold', pct: 25 }]),
  b('barracks', 1, [{ kind: 'army', stat: 'capacity', pct: 25 }]),
  b('ovens', 1, [{ kind: 'prod', types: ['mill', 'bakery'], pct: 25 }]),
  b('veins', 1, [{ kind: 'prod', types: ['mine', 'smelter'], pct: 25 }]),
  b('anvil', 1, [{ kind: 'prod', types: ['smithy'], pct: 30 }]),
  b('vaults', 1, [{ kind: 'storage', pct: 25 }]),
  b('plunder', 1, [{ kind: 'loot', pct: 40 }]),
  b('warhorns', 1, [{ kind: 'army', stat: 'cooldown', pct: 20 }]),
  b('mentor', 1, undefined, 'heroLevel', true),
  // legendär
  b('phoenix', 2, undefined, 'life', true),
  b('golden', 2, [{ kind: 'prodAll', pct: 15 }]),
  b('legion', 2, [{ kind: 'army', stat: 'atk', pct: 25 }]),
  b('hoard', 2, [{ kind: 'loot', pct: 100 }]),
  b('legends', 2, undefined, 'heroLevels', true),
  b('golden_age', 2, [{ kind: 'happy', pct: 15 }, { kind: 'gold', pct: 30 }]),
];

export const blessingById = (id: string) => BLESSINGS.find((x) => x.id === id);

/** Gewichte für gewöhnlich, selten, legendär. */
export const RARITY_WEIGHTS = [64, 28, 8];

/* ---------------- Vermächtnis ---------------- */

export type LegacySpecial = 'startRes' | 'startTroops' | 'heroStart' | 'traits1' | 'traits2' | 'heir4' | 'reroll' | 'pathStart';

export interface LegacyDef {
  id: string;
  /** Kosten der Stufen (Länge = höchste Stufe). */
  costs: number[];
  /** Wirkung je erreichter Stufe (wird mit der Stufe multipliziert). */
  effect?: (level: number) => Effect[];
  special?: LegacySpecial;
  requires?: string;
  /** Wegabhängig: Eine frühere Dynastie muss in diesem Weg Meisterschaft 3 erreicht haben (Stufe 2: Meisterschaft 5). */
  path?: Path;
}

export const LEGACY: LegacyDef[] = [
  { id: 'wealth', costs: [25, 45, 80], special: 'startRes' },
  { id: 'industry', costs: [35, 60, 100, 150, 220], effect: (l) => [{ kind: 'prodAll', pct: 15 * l }] },
  { id: 'arms', costs: [35, 60, 100, 150], effect: (l) => [{ kind: 'army', stat: 'atk', pct: 5 * l }, { kind: 'army', stat: 'hp', pct: 5 * l }] },
  { id: 'scholars', costs: [30, 55, 90], effect: (l) => [{ kind: 'research', pct: 10 * l }] },
  { id: 'patience', costs: [40, 80], effect: (l) => [{ kind: 'offline', hours: 6 * l }] },
  { id: 'walls', costs: [90, 220], effect: (l) => [{ kind: 'lives', n: l }] },
  { id: 'steward', costs: [50], effect: () => [{ kind: 'advisor', id: 'builder' }] },
  { id: 'scribe', costs: [35], effect: () => [{ kind: 'advisor', id: 'scribe' }] },
  { id: 'militia', costs: [30, 60], special: 'startTroops' },
  { id: 'swords', costs: [70], effect: () => [{ kind: 'unlock', unit: 'sword' }], requires: 'militia' },
  { id: 'heroes', costs: [60, 120], special: 'heroStart' },
  { id: 'lineage', costs: [40, 90], special: 'traits1' },
  { id: 'court', costs: [70], special: 'heir4', requires: 'lineage' },
  { id: 'oracle', costs: [45, 90], special: 'reroll' },
  /* Etappe 5: wegabhängig */
  { id: 'guildBuilder', costs: [60, 140], special: 'pathStart', path: 'builder' },
  { id: 'guildGeneral', costs: [60, 140], special: 'pathStart', path: 'general' },
  { id: 'guildMerchant', costs: [60, 140], special: 'pathStart', path: 'merchant' },
  { id: 'guildMage', costs: [60, 140], special: 'pathStart', path: 'mage' },
];

export const legacyById = (id: string) => LEGACY.find((x) => x.id === id);

/** Wirkungen aus dem Vermächtnis. */
export function legacyEffects(legacy: Record<string, number>): Effect[] {
  const out: Effect[] = [];
  for (const d of LEGACY) {
    const l = legacy[d.id] ?? 0;
    if (l > 0 && d.effect) out.push(...d.effect(l));
  }
  return out;
}

/** Namen der Erben: so viele Einträge, wie die Texte haben (siehe texts.ts). */
export const NAME_COUNT = 24;
