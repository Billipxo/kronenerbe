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
      1: (o: any) => ({ ...o, renamed: true }), // eslint-disable-line @typescript-eslint/no-explicit-any
      2: (o: any) => ({ ...o, resources: { ...o.resources, gold: o.resources.gold + 1 } }), // eslint-disable-line @typescript-eslint/no-explicit-any
    };
    const m = migrate(old, migrations, 3);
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
    expect(m.resources).toEqual({ wood: 0, stone: 0, wheat: 0, fish: 0, gold: 0 });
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
