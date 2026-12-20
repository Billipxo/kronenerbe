import { migrate, SaveError } from './migrate';
import type { GameState } from '../game/types';

const PREFIX = 'KRONENERBE1-';

function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Der ganze Spielstand als kopierbarer Text. */
export function exportCode(s: GameState): string {
  const body = toBase64(JSON.stringify(s));
  return `${PREFIX}${body}.${checksum(body)}`;
}

export function importCode(code: string): GameState {
  const clean = code.replace(/\s+/g, '');
  if (!clean.startsWith(PREFIX)) throw new SaveError('Das ist kein Sicherungscode von Kronenerbe.');
  const rest = clean.slice(PREFIX.length);
  const dot = rest.lastIndexOf('.');
  if (dot < 0) throw new SaveError('Der Code ist unvollständig.');
  const body = rest.slice(0, dot);
  if (checksum(body) !== rest.slice(dot + 1)) throw new SaveError('Der Code ist beschädigt oder unvollständig kopiert.');
  let data: unknown;
  try {
    data = JSON.parse(fromBase64(body));
  } catch {
    throw new SaveError('Der Code ließ sich nicht lesen.');
  }
  return migrate(data);
}
