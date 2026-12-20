import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { build, newGame, placeProblem } from '../src/game/sim';
import { exportCode, importCode } from '../src/save/backup';
import { migrate, SaveError } from '../src/save/migrate';
import { MAIN_SLOT, SaveStore } from '../src/save/storage';

function played() {
  const s = newGame(99, 1_700_000_000_000);
  s.resources.wood = 200;
  for (let y = 0; y < s.size; y++)
    for (let x = 0; x < s.size; x++) if (!placeProblem(s, 'house', x, y) && s.buildings.length < 4) build(s, 'house', x, y);
  return s;
}

describe('Speichern', () => {
  it('speichert in IndexedDB und lädt denselben Stand', async () => {
    const store = new SaveStore();
    const s = played();
    await store.write(MAIN_SLOT, s);
    expect(await store.read(MAIN_SLOT)).toEqual(s);
  });

  it('leerer Speicher ergibt keinen Stand', async () => {
    const store = new SaveStore();
    expect(await store.read('gibt-es-nicht')).toBeUndefined();
  });
});

describe('Sicherungscode', () => {
  it('Export und Import ergeben denselben Stand', () => {
    const s = played();
    expect(importCode(exportCode(s))).toEqual(s);
  });

  it('verträgt Leerzeichen und Zeilenumbrüche beim Kopieren', () => {
    const s = played();
    const code = exportCode(s).replace(/(.{40})/g, '$1\n ');
    expect(importCode(code)).toEqual(s);
  });

  it('erkennt beschädigte oder fremde Codes', () => {
    const code = exportCode(played());
    expect(() => importCode(code.slice(0, -20) + code.slice(-19))).toThrow(SaveError);
    expect(() => importCode('hallo')).toThrow(SaveError);
    const broken = code.replace(/(KRONENERBE1-)(.)/, (_m, p, c) => p + (c === 'A' ? 'B' : 'A'));
    expect(() => importCode(broken)).toThrow(SaveError);
  });
});

describe('Migration', () => {
  it('hebt alte Stände Schritt für Schritt auf die neue Version', () => {
    const s = played();
    const old = { ...s, version: 1 } as Record<string, unknown>;
    delete old.seenHints;
    const migrations = {
      2: (o: any) => ({ ...o, resources: { ...o.resources, gold: o.resources.gold + 1 } }), // eslint-disable-line @typescript-eslint/no-explicit-any
    };
    const m = migrate({ ...old, version: 2 }, migrations, 3); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(m.version).toBe(3);
    expect(m.resources.gold).toBe(s.resources.gold + 1);
    expect(m.seenHints).toEqual([]);
    expect(m.buildings).toEqual(s.buildings);
  });

  it('repariert fehlende oder kaputte Felder statt abzustürzen', () => {
    const s = played() as unknown as Record<string, unknown>;
    s.resources = { wood: 'x', stone: -5 };
    delete s.settings;
    const m = migrate(s);
    expect(Object.values(m.resources).every((v) => v === 0)).toBe(true);
    expect(m.settings).toEqual({ sound: true, music: true });
  });

  it('lehnt Stände aus einer neueren Spielversion ab, statt sie zu beschädigen', () => {
    expect(() => migrate({ ...played(), version: 999 })).toThrow(SaveError);
  });

  it('lehnt Unsinn ab', () => {
    expect(() => migrate(null)).toThrow(SaveError);
    expect(() => migrate({ version: 1 })).toThrow(SaveError);
  });
});

import { generateMap } from '../src/game/map';
import { START_OFFSET, WORLD_SIZE } from '../src/game/land';
import { SAVE_VERSION } from '../src/game/sim';

describe('Spielstand aus Etappe 1', () => {
  it('wird in die große Welt übernommen, nichts geht verloren', () => {
    const v1 = {
      version: 1, seed: 4242, size: 8, tiles: generateMap(4242),
      buildings: [
        { id: 1, type: 'castle', x: 3, y: 3, level: 2 },
        { id: 2, type: 'well', x: 2, y: 4, level: 1 },
        { id: 3, type: 'house', x: 1, y: 1, level: 3 },
      ],
      nextId: 4, resources: { wood: 123, stone: 45, wheat: 6, fish: 7, gold: 890 },
      simTime: 5000, lastSeen: 1_700_000_000_000, createdAt: 1_699_000_000_000, seenHints: ['welcome'],
      settings: { sound: true, music: false }, stats: { built: 1, upgrades: 2, produced: { wood: 1, stone: 2, wheat: 3, fish: 4, gold: 5 } },
    };
    const s = migrate(v1);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.size).toBe(WORLD_SIZE);
    expect(s.buildings.find((b) => b.id === 3)).toEqual({ id: 3, type: 'house', x: 1 + START_OFFSET, y: 1 + START_OFFSET, level: 3 });
    expect(s.resources.wood).toBe(123);
    expect(s.resources.gold).toBe(890);
    expect(s.resources.bread).toBe(0);
    expect(s.seenHints).toEqual(['welcome']);
    expect(s.settings.music).toBe(false);
    expect(s.lastSeen).toBe(1_700_000_000_000);
    expect(s.tiles[(START_OFFSET + 1) * WORLD_SIZE + START_OFFSET + 1]).toEqual(v1.tiles[9]);
    expect(s.owned.length).toBe(4);
    // Und der Stand läuft weiter
    expect(importCode(exportCode(s))).toEqual(s);
  });
});
