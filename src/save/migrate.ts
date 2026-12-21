import { generateWorld, START_OFFSET, startBlocks, WORLD_SIZE } from '../game/land';
import { defaultFormation, FIRST_CAMP_AT } from '../game/military';
import { EMPIRE_V3_INSERT_AT, EMPIRE_V3_INSERTED, initialQuests } from '../game/quests';
import { adventureStart, dynastyStart, militaryStart, newGame, pathStart, SAVE_VERSION } from '../game/sim';
import { MASTERY_AT, pickCursed, TRADE_GOODS } from '../game/paths';
import { BLOCKS } from '../game/land';
import { founder, makeHeirs, newMeta } from '../game/dynasty';
import { blessingById, legacyById, NAME_COUNT, traitById } from '../game/dynastyData';
import { eventById, FIRST_EVENT_AT } from '../game/events';
import { emptyResources, ENEMY_TYPES, HERO_IDS, NEEDS, PATHS, RESOURCES, UNIT_TYPES } from '../game/types';
import type { GameState, Heir, Meta } from '../game/types';
import { BIOMES, FACTIONS } from '../game/world';
import { artifactById, journeyById } from '../game/adventure';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Migration = (old: any) => any;

/**
 * Migrationen: MIGRATIONS[n] hebt einen Stand von Version n auf n+1.
 * Regel: Nie Felder löschen, die ein Spieler nicht zurückbekommt. Neue Felder bekommen sinnvolle Startwerte.
 */
export const MIGRATIONS: Record<number, Migration> = {
  /** Etappe 2: Die 8 × 8-Insel wird Mitte einer 32 × 32-Welt. Alles rückt um START_OFFSET. */
  1: (s) => {
    const o = START_OFFSET;
    const world = generateWorld(s.seed >>> 0);
    const old: any[] = Array.isArray(s.tiles) ? s.tiles : [];
    const n = s.size ?? 8;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (old[y * n + x]) world[(y + o) * WORLD_SIZE + x + o] = old[y * n + x];
    return {
      ...s,
      size: WORLD_SIZE,
      tiles: world,
      owned: startBlocks(),
      buildings: (s.buildings ?? []).map((b: any) => ({ ...b, x: b.x + o, y: b.y + o })),
    };
  },
  /** Etappe 3: Truppen und Kämpfe. Zwei neue Reichsaufträge (Kaserne, erster Sieg) schieben sich vor die späteren. */
  2: (s) => {
    const empire = num(s.quests?.empire);
    return {
      ...s,
      ...militaryStart(),
      threat: { nextAt: num(s.simTime) + FIRST_CAMP_AT, counter: 0, offlineSpawned: false },
      quests: s.quests ? { ...s.quests, empire: empire >= EMPIRE_V3_INSERT_AT ? empire + EMPIRE_V3_INSERTED : empire } : s.quests,
    };
  },
  /** Etappe 4: Der bisherige Stand wird die erste Dynastie. Ihr Gründer hat keine Eigenschaften; das Bestiarium wandert in den bleibenden Teil. */
  3: (s) => {
    const meta = { ...newMeta(), bestiary: s.bestiary ?? {} };
    const { bestiary: _drop, ...rest } = s;
    void _drop;
    return {
      ...rest,
      ...dynastyStart(meta, s.seed >>> 0),
      heir: founder(s.seed >>> 0),
      heirChoices: [],
    };
  },
  /** Etappe 5: Spielwege. Der Weg, zu dem der Herrscher neigt, startet auf Stufe 1; verfluchtes Land nur außerhalb des Reichs. */
  4: (s) => {
    const owned: number[] = Array.isArray(s.owned) ? s.owned : startBlocks();
    const start = pathStart(s.seed >>> 0, owned);
    if (s.heir && PATHS.includes(s.heir.leaning)) start.mastery[s.heir.leaning as keyof typeof start.mastery] = MASTERY_AT[1];
    return { ...s, ...start, meta: s.meta ? { ...s.meta, mastered: { builder: 0, general: 0, merchant: 0, mage: 0 } } : s.meta };
  },
  /** Etappe 6: Welt und Atmosphäre. Laufende Dynastien bleiben auf Wiese gegen Banditen. */
  5: (s) => ({
    ...s, world: { biome: 'meadow', faction: 'bandits' }, challenges: [], ...adventureStart(),
    meta: s.meta ? { ...s.meta, collection: [], achievements: [] } : s.meta,
  }),
};

export class SaveError extends Error {}

export function migrate(raw: unknown, migrations = MIGRATIONS, current = SAVE_VERSION): GameState {
  if (!raw || typeof raw !== 'object') throw new SaveError('kein Spielstand');
  let s: any = structuredClone(raw);
  let v = typeof s.version === 'number' ? s.version : 1;
  if (v > current) throw new SaveError('Spielstand ist neuer als das Spiel');
  if (!Array.isArray(s.tiles) || !Array.isArray(s.buildings) || typeof s.size !== 'number')
    throw new SaveError('Spielstand unvollständig');
  while (v < current) {
    const m = migrations[v];
    if (!m) throw new SaveError(`keine Migration von Version ${v}`);
    s = m(s);
    v++;
    s.version = v;
  }
  return repair(s, current);
}

const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Füllt fehlende Felder auf, damit auch leicht beschädigte oder alte Stände laden. */
function repair(s: any, version: number): GameState {
  if (!Array.isArray(s.tiles) || !Array.isArray(s.buildings) || typeof s.size !== 'number')
    throw new SaveError('Spielstand unvollständig');
  const fresh = newGame(s.seed >>> 0, 0);
  const res = emptyResources();
  for (const k of RESOURCES) {
    const n = Number(s.resources?.[k]);
    res[k] = Number.isFinite(n) && n >= 0 ? n : 0;
  }
  const produced = emptyResources();
  for (const k of RESOURCES) produced[k] = num(s.stats?.produced?.[k]);
  const happy = { ...fresh.happy };
  for (const n of NEEDS) happy[n] = Math.max(0, Math.min(1, num(s.happy?.[n], 1)));
  const q = s.quests && Array.isArray(s.quests.slots) ? s.quests : initialQuests();
  return {
    version,
    seed: s.seed >>> 0,
    size: s.size,
    tiles: s.tiles,
    owned: Array.isArray(s.owned) && s.owned.length ? s.owned : startBlocks(),
    buildings: s.buildings,
    nextId: num(s.nextId) || Math.max(0, ...s.buildings.map((b: any) => b.id)) + 1,
    resources: res,
    simTime: num(s.simTime),
    lastSeen: num(s.lastSeen) || Date.now(),
    createdAt: num(s.createdAt) || Date.now(),
    seenHints: Array.isArray(s.seenHints) ? s.seenHints : [],
    settings: { sound: s.settings?.sound ?? true, music: s.settings?.music ?? true },
    stats: {
      built: num(s.stats?.built), upgrades: num(s.stats?.upgrades), produced,
      landBought: num(s.stats?.landBought), questsDone: num(s.stats?.questsDone),
      battlesWon: num(s.stats?.battlesWon), battlesLost: num(s.stats?.battlesLost), trained: num(s.stats?.trained),
    },
    settlement: Math.max(1, Math.min(3, num(s.settlement, 1))),
    happy,
    research: {
      done: Array.isArray(s.research?.done) ? s.research.done : [],
      current: s.research?.current && typeof s.research.current.id === 'string' ? s.research.current : null,
    },
    expedition: s.expedition && Number.isFinite(s.expedition.block) ? s.expedition : null,
    quests: { slots: q.slots, counter: num(q.counter), empire: num(q.empire) },
    advisors: {
      builder: {
        on: !!s.advisors?.builder?.on,
        priority: Array.isArray(s.advisors?.builder?.priority) ? s.advisors.builder.priority : fresh.advisors.builder.priority,
      },
      scribe: { on: !!s.advisors?.scribe?.on },
      timer: num(s.advisors?.timer),
    },
    ...repairMilitary(s, fresh),
    ...repairDynasty(s),
    ...repairPaths(s),
    ...repairWorld(s),
  };
}

/** Etappe 6: Landschaft, Fraktion und alles, was dazukam. */
function repairWorld(s: any) {
  const biome = BIOMES.includes(s.world?.biome) ? s.world.biome : 'meadow';
  const faction = FACTIONS.includes(s.world?.faction) ? s.world.faction : 'bandits';
  return {
    world: { biome, faction } as GameState['world'],
    challenges: Array.isArray(s.challenges) ? s.challenges.filter((c: unknown) => typeof c === 'string') : [],
    journeys: Array.isArray(s.journeys)
      ? s.journeys.filter((j: any) => j && journeyById(j.dest) && (j.party === 'scout' || HERO_IDS.includes(j.party)) && Number.isFinite(j.endsAt))
        .map((j: any) => ({ id: num(j.id), dest: j.dest, party: j.party, endsAt: j.endsAt, seed: num(j.seed) >>> 0, scale: Math.max(1, num(j.scale, 1)) }))
      : [],
    journeyCounter: Math.max(0, Math.floor(num(s.journeyCounter))),
    finds: Array.isArray(s.finds) ? s.finds.filter((f: any) => f && typeof f.dest === 'string').slice(0, 6) : [],
    artifacts: strings(s.artifacts).filter((a) => artifactById(a)),
    maps: Math.max(0, Math.floor(num(s.maps))),
    festNext: num(s.festNext),
    tourney: { next: num(s.tourney?.next), wins: Math.max(0, Math.floor(num(s.tourney?.wins))), fame: Math.max(0, Math.floor(num(s.tourney?.fame))) },
  };
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);

function repairPaths(s: any) {
  const blocks = (v: unknown) => (Array.isArray(v) ? v.filter((b) => Number.isInteger(b) && b >= 0 && b < BLOCKS * BLOCKS) : []);
  const owned: number[] = Array.isArray(s.owned) ? s.owned : startBlocks();
  const market: Record<string, number> = {};
  for (const r of TRADE_GOODS) if (Number.isFinite(s.market?.[r])) market[r] = s.market[r];
  return {
    mastery: Object.fromEntries(PATHS.map((p) => [p, Math.max(0, num(s.mastery?.[p]))])) as Record<(typeof PATHS)[number], number>,
    caravans: Array.isArray(s.caravans)
      ? s.caravans.filter((c: any) => c && RESOURCES.includes(c.res) && Number.isFinite(c.endsAt) && Number.isFinite(c.gold)).map((c: any) => ({
          route: Math.max(0, Math.min(2, Math.floor(num(c.route)))), res: c.res, amount: num(c.amount), gold: num(c.gold), endsAt: num(c.endsAt),
        }))
      : [],
    cursed: Array.isArray(s.cursed) ? blocks(s.cursed).filter((b: number) => !owned.includes(b)) : pickCursed(s.seed >>> 0, owned),
    purified: blocks(s.purified),
    market,
  };
}

function repairHeir(h: any): Heir | null {
  if (!h || typeof h !== 'object') return null;
  return {
    name: Math.max(0, Math.floor(num(h.name))) % NAME_COUNT, female: !!h.female, look: num(h.look) >>> 0,
    leaning: PATHS.includes(h.leaning) ? h.leaning : 'builder',
    traits: Array.isArray(h.traits) ? h.traits.filter((t: unknown) => typeof t === 'string' && traitById(t)) : [],
  };
}

function repairDynasty(s: any) {
  const m = s.meta ?? {};
  const bestiary: Meta['bestiary'] = {};
  for (const e of ENEMY_TYPES) if (m.bestiary?.[e]) bestiary[e] = { seen: num(m.bestiary[e].seen), defeated: num(m.bestiary[e].defeated) };
  const legacy: Record<string, number> = {};
  for (const [k, v] of Object.entries(m.legacy ?? {})) if (legacyById(k)) legacy[k] = Math.max(0, Math.floor(num(v)));
  const meta: Meta = {
    dynasty: Math.max(1, Math.floor(num(m.dynasty, 1))),
    fame: Math.max(0, num(m.fame)),
    fameTotal: Math.max(0, num(m.fameTotal)),
    legacy,
    chronicle: Array.isArray(m.chronicle) ? m.chronicle.filter((c: any) => c && typeof c === 'object' && repairHeir(c.heir)) : [],
    bestiary,
    mastered: Object.fromEntries(PATHS.map((p) => [p, Math.max(0, Math.min(5, Math.floor(num(m.mastered?.[p]))))])) as Meta['mastered'],
    collection: strings(m.collection).filter((a) => artifactById(a)),
    achievements: strings(m.achievements),
  };
  const heir = repairHeir(s.heir);
  let heirChoices = Array.isArray(s.heirChoices) ? s.heirChoices.map(repairHeir).filter(Boolean) as Heir[] : [];
  if (!heir && !heirChoices.length) heirChoices = makeHeirs(meta, s.seed >>> 0);
  const ev = s.event && typeof s.event.id === 'string' && eventById(s.event.id) ? { id: s.event.id, scale: num(s.event.scale, 1), seed: num(s.event.seed) } : null;
  const end = s.ended && typeof s.ended === 'object' && ['fall', 'abdicate', 'victory'].includes(s.ended.reason)
    ? { reason: s.ended.reason, fame: Array.isArray(s.ended.fame) ? s.ended.fame : [], total: num(s.ended.total) }
    : null;
  return {
    meta,
    heir: heir,
    heirChoices: heir ? [] : heirChoices,
    blessings: Array.isArray(s.blessings) ? s.blessings.filter((b: unknown) => typeof b === 'string' && blessingById(b)) : [],
    blessingOffers: Array.isArray(s.blessingOffers)
      ? s.blessingOffers.filter((o: unknown) => Array.isArray(o) && o.length && o.every((b) => typeof b === 'string' && blessingById(b)))
      : [],
    rerolls: Math.max(0, Math.floor(num(s.rerolls))),
    activeTime: num(s.activeTime),
    event: ev,
    eventAt: num(s.eventAt, FIRST_EVENT_AT),
    eventCounter: num(s.eventCounter),
    buffs: Array.isArray(s.buffs) ? s.buffs.filter((b: any) => b?.effect && typeof b.effect.kind === 'string' && Number.isFinite(b.until)) : [],
    ended: end,
  };
}

function repairMilitary(s: any, fresh: GameState) {
  const army = fresh.army;
  for (const u of UNIT_TYPES) {
    const t = s.army?.[u];
    army[u] = { count: Math.max(0, Math.floor(num(t?.count))), xp: Math.max(0, num(t?.xp)), target: t?.target === null || t?.target === undefined ? null : Math.max(0, num(t.target)) };
  }
  const heroes = Array.isArray(s.heroes)
    ? s.heroes.filter((h: any) => HERO_IDS.includes(h?.id)).map((h: any) => ({
        id: h.id, level: Math.max(1, num(h.level, 1)), xp: num(h.xp), injuredUntil: num(h.injuredUntil), equip: h.equip && typeof h.equip === 'object' ? h.equip : {},
      }))
    : fresh.heroes;
  const f = defaultFormation();
  const formation = s.formation?.rows && s.formation?.join ? { rows: { ...f.rows, ...s.formation.rows }, join: { ...f.join, ...s.formation.join } } : f;
  return {
    army,
    training: s.training && typeof s.training === 'object' ? s.training : {},
    heroes: heroes.length ? heroes : fresh.heroes,
    items: Array.isArray(s.items) ? s.items : [],
    nextItemId: num(s.nextItemId, 1) || 1,
    forge: { weapons: num(s.forge?.weapons), armor: num(s.forge?.armor), crafted: num(s.forge?.crafted) },
    camps: Array.isArray(s.camps) ? s.camps : [],
    threat: {
      nextAt: num(s.threat?.nextAt, fresh.threat.nextAt), counter: num(s.threat?.counter), offlineSpawned: !!s.threat?.offlineSpawned,
      boss: !!s.threat?.boss,
    },
    lives: Math.max(0, Math.min(9, num(s.lives, 3))),
    formation,
    formations: Array.isArray(s.formations) ? [0, 1, 2].map((i) => s.formations[i] ?? null) : [null, null, null],
  };
}
