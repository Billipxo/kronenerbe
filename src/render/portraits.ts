/**
 * Pixel-Porträts der Erben und Wappen der Dynastien, ganz aus Code und aus einer Zufallszahl.
 */
import { mulberry32 } from '../game/rng';
import type { Heir } from '../game/types';
import type { Col } from './palette';
import { Px } from './pixel';

const SKIN: [Col, Col][] = [['pl1', 'pl0'], ['pl2', 'pl1'], ['e3', 'e2'], ['e2', 'e1']];
const HAIR: [Col, Col][] = [['t0', 'outline'], ['t1', 't0'], ['y1', 'y0'], ['a0', 'r0'], ['s2', 's1'], ['e1', 'e0']];
const CLOTH: [Col, Col][] = [['b1', 'b0'], ['r1', 'r0'], ['f2', 'f1'], ['violet', 'b0'], ['y0', 'e1'], ['s1', 's0']];

export const PORTRAIT_W = 24;
export const PORTRAIT_H = 26;

export function portrait(h: Heir): HTMLCanvasElement {
  const rnd = mulberry32(h.look);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const [skin, skinD] = pick(SKIN);
  const [hair, hairD] = pick(HAIR);
  const [cloth, clothD] = pick(CLOTH);
  const beard = !h.female && rnd() < 0.55;
  const longHair = h.female ? rnd() < 0.85 : rnd() < 0.2;
  const crown = rnd() < 0.6;
  const p = new Px(PORTRAIT_W, PORTRAIT_H);
  // Hintergrund: Bogenfenster
  p.rect(0, 0, 24, 26, 'pl0');
  p.blob(12, 9, 10, 9, 'pl1');
  p.rect(2, 9, 20, 17, 'pl1');
  // Schultern und Gewand
  p.poly([[2, 26], [4, 20], [9, 18], [15, 18], [20, 20], [22, 26]], cloth);
  p.poly([[2, 26], [4, 20], [8, 18.5], [7, 26]], clothD);
  p.rect(10, 18, 4, 3, skinD);
  // Pelzkragen
  for (let x = 5; x < 20; x++) p.set(x, 19 + (x % 2), x % 3 ? 'pl2' : 's3');
  // langes Haar hinten
  if (longHair) p.rect(6, 7, 12, 12, hairD), p.rect(7, 8, 10, 11, hair);
  // Gesicht
  p.blob(12, 11, 4.6, 5.6, skin);
  p.rect(8, 12, 1, 3, skinD);
  // Augen, Nase, Mund
  p.rect(10, 11, 1, 1, 'outline');
  p.rect(14, 11, 1, 1, 'outline');
  p.set(12, 13, skinD);
  p.rect(11, 15, 3, 1, h.female ? 'r1' : skinD);
  // Haar oben
  p.blob(12, 7, 5.5, 3.2, hair);
  p.rect(7, 7, 1, 4, hair);
  p.rect(17, 7, 1, 4, hair);
  p.rect(9, 6, 6, 1, hairD);
  if (beard) {
    p.poly([[7.5, 13], [16.5, 13], [15, 18], [12, 19], [9, 18]], hair);
    p.rect(10, 15, 5, 1, hairD);
    p.rect(11, 14, 3, 1, skin);
  }
  // Krone oder Reif
  if (crown) {
    p.rect(7, 4, 10, 2, 'y1');
    for (const x of [7, 10, 13, 16]) p.rect(x, 2, 1, 2, 'y1');
    p.set(12, 4, 'r1');
    p.set(9, 4, 'b2');
    p.set(15, 4, 'f2');
    p.rect(7, 5, 10, 1, 'y0');
  } else {
    p.rect(7, 5, 10, 1, 's3');
    p.set(12, 5, 'b2');
  }
  return p.outline().c;
}

/* ---------------- Wappen ---------------- */

const TINCT: Col[] = ['r1', 'b1', 'f1', 'outline', 'violet'];
const METAL: Col[] = ['y1', 'pl2'];

export const CREST_W = 18;
export const CREST_H = 20;

/** Ein kleines Wappen: Schildform, Teilung, zwei Farben und ein Zeichen. */
export function crest(seed: number): HTMLCanvasElement {
  const rnd = mulberry32(seed ^ 0x5bd1e995);
  const a = TINCT[Math.floor(rnd() * TINCT.length)];
  const m = METAL[Math.floor(rnd() * METAL.length)];
  const div = Math.floor(rnd() * 6);
  const charge = Math.floor(rnd() * 6);
  const p = new Px(CREST_W, CREST_H);
  const shield: [number, number][] = [[1, 1], [17, 1], [17, 10], [13, 16], [9, 19], [5, 16], [1, 10]];
  const field = (x: number, y: number): Col => {
    switch (div) {
      case 1: return x < 9 ? a : m; // gespalten
      case 2: return y < 9 ? m : a; // geteilt
      case 3: return (x < 9) !== (y < 9) ? m : a; // geviert
      case 4: return x - y > -2 && x - y < 4 ? m : a; // Schrägbalken
      case 5: return y > 13 - Math.abs(x - 9) && y < 17 - Math.abs(x - 9) ? m : a; // Sparren
      default: return a;
    }
  };
  p.poly(shield, field);
  // Das Zeichen hebt sich immer vom Feld ab: Metall auf Farbe, Farbe auf Metall
  const fg = (x: number, y: number): Col => (field(x, y) === m ? a : m);
  const dot = (x: number, y: number) => p.set(x, y, fg(x, y));
  const bar = (x: number, y: number, w: number, h: number) => {
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) dot(x + xx, y + yy);
  };
  const cx = 9, cy = div === 2 ? 12 : 8;
  switch (charge) {
    case 0: // Krone
      bar(cx - 4, cy, 9, 3);
      for (const dx of [-4, 0, 4]) bar(cx + dx, cy - 2, 1, 2);
      break;
    case 1: // Stern
      bar(cx - 3, cy, 7, 1); bar(cx, cy - 3, 1, 7);
      dot(cx - 1, cy - 1); dot(cx + 1, cy + 1); dot(cx + 1, cy - 1); dot(cx - 1, cy + 1);
      break;
    case 2: // Turm
      bar(cx - 2, cy - 2, 5, 6);
      for (const dx of [-3, -1, 1, 3]) bar(cx + dx, cy - 4, 1, 2);
      bar(cx - 3, cy - 3, 7, 1);
      break;
    case 3: // Schwert
      bar(cx, cy - 4, 1, 8); bar(cx - 2, cy + 1, 5, 1);
      break;
    case 4: // Kreuz
      bar(cx - 3, cy, 7, 2); bar(cx - 1, cy - 3, 2, 8);
      break;
    default: // Baum
      p.blob(cx + 0.5, cy - 1, 3, 3, (x, y) => fg(x, y)); bar(cx, cy + 1, 1, 4);
  }
  return p.outline().c;
}

const urls = new Map<string, string>();
export function portraitUrl(h: Heir): string {
  const k = `p${h.look}`;
  if (!urls.has(k)) urls.set(k, portrait(h).toDataURL());
  return urls.get(k)!;
}
export function crestUrl(seed: number): string {
  const k = `c${seed}`;
  if (!urls.has(k)) urls.set(k, crest(seed).toDataURL());
  return urls.get(k)!;
}
