import { migrate } from './migrate';
import type { GameState } from '../game/types';

const DB_NAME = 'kronenerbe';
const STORE = 'saves';
export const MAIN_SLOT = 'main';
export const BEFORE_IMPORT_SLOT = 'vor-import';

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Spielstände in IndexedDB. Fällt auf localStorage zurück, falls IndexedDB fehlt. */
export class SaveStore {
  private db: Promise<IDBDatabase> | null;
  constructor(factory: IDBFactory | undefined = globalThis.indexedDB) {
    this.db = factory ? openDb(factory).catch(() => null as unknown as IDBDatabase) : null;
  }

  private async tx<T>(mode: IDBTransactionMode, fn: (st: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
    const db = this.db ? await this.db : null;
    if (!db) return undefined;
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
    });
  }

  async write(slot: string, s: GameState): Promise<void> {
    const json = JSON.stringify(s);
    const db = this.db ? await this.db : null;
    if (db) await this.tx('readwrite', (st) => st.put(json, slot));
    else globalThis.localStorage?.setItem(`${DB_NAME}:${slot}`, json);
  }

  async readRaw(slot: string): Promise<string | undefined> {
    const db = this.db ? await this.db : null;
    if (db) return (await this.tx<string>('readonly', (st) => st.get(slot))) ?? undefined;
    return globalThis.localStorage?.getItem(`${DB_NAME}:${slot}`) ?? undefined;
  }

  async read(slot: string): Promise<GameState | undefined> {
    const raw = await this.readRaw(slot);
    if (!raw) return undefined;
    return migrate(JSON.parse(raw));
  }
}
