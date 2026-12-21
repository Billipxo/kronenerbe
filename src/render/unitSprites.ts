/**
 * Kleine Kampffiguren im Pixel-Stil, von der Seite, Blick nach rechts.
 * Gegner werden beim Zeichnen gespiegelt. Bild 0 steht, Bild 1 schlägt zu.
 */
import type { Col } from './palette';
import { Px } from './pixel';

export const FIG_W = 22;
export const FIG_H = 28;
/** Fußpunkt in der Figur. */
export const FIG_FX = 10;
export const FIG_FY = 26;

interface Body {
  tunic: Col; tunicDark: Col; legs: Col; skin?: Col; hair?: Col; helmet?: Col; cape?: Col; big?: boolean;
}

function human(p: Px, b: Body, x: number, y: number, frame: number) {
  const s = b.big ? 1.4 : 1;
  const r = (xx: number, yy: number, w: number, h: number, c: Col) => p.rect(Math.round(x + xx * s), Math.round(y + yy * s), Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), c);
  // Umhang hinten
  if (b.cape) r(-3, -11, 2, 8, b.cape);
  // Beine (Schritt beim Zuschlagen)
  r(-2 + (frame ? -1 : 0), -4, 2, 4, b.legs);
  r(1 + (frame ? 1 : 0), -4, 2, 4, b.legs);
  // Körper
  r(-2, -10, 5, 6, b.tunic);
  r(-2, -10, 1, 6, b.tunicDark);
  r(-2, -5, 5, 1, 't0');
  // Kopf
  r(-1, -14, 4, 4, b.skin ?? 'pl1');
  r(2, -13, 1, 1, 'outline');
  if (b.hair) r(-1, -15, 4, 2, b.hair), r(-2, -14, 1, 3, b.hair);
  if (b.helmet) r(-2, -15, 5, 2, b.helmet), r(-1, -16, 3, 1, b.helmet);
}

function bow(p: Px, x: number, y: number, frame: number, col: Col = 't1') {
  for (let i = -5; i <= 5; i++) p.set(x + Math.round(Math.cos((i / 5) * 1.2) * 2) + (frame ? 1 : 0), y + i, col);
  p.rect(x - 1 + (frame ? -1 : 0), y - 4, 1, 9, 'pl2');
  if (frame) p.rect(x - 3, y, 6, 1, 'e3');
}

function horse(p: Px, x: number, y: number, col: Col, dark: Col, mane: Col, frame: number) {
  p.rect(x - 7, y - 9, 13, 5, col);
  p.rect(x - 7, y - 5, 13, 1, dark);
  p.rect(x + 5, y - 13, 3, 6, col);
  p.rect(x + 6, y - 14, 4, 3, col);
  p.set(x + 9, y - 13, 'outline');
  p.rect(x + 4, y - 14, 2, 5, mane);
  p.rect(x - 9, y - 9, 2, 5, mane);
  const legs = frame ? [-6, -3, 2, 5] : [-6, -4, 3, 5];
  for (const lx of legs) p.rect(x + lx, y - 4, 1, 4, dark);
}

export type FigKind =
  | 'spear' | 'archer' | 'sword' | 'rider' | 'catapult'
  | 'thug' | 'bowman' | 'raider' | 'captain' | 'king'
  | 'konrad' | 'mira' | 'alma'
  | 'ballista' | 'knight' | 'merc' | 'golem' | 'gerold' | 'tower'
  | 'orc' | 'goblin' | 'wolfrider' | 'warlord' | 'chief'
  | 'skeleton' | 'bonearcher' | 'deathknight' | 'wight' | 'lich'
  | 'wolf' | 'spider' | 'bear' | 'troll' | 'dragon'
  | 'boar' | 'scorpion' | 'frostwolf' | 'lizard';

/** Vierbeiner von der Seite (Wolf, Wildschwein, Bär …). */
function beast(p: Px, x: number, y: number, o: { body: Col; dark: Col; len: number; h: number; head: Col; tusk?: Col; tail?: boolean; eye?: Col }, frame: number) {
  const { len, h } = o;
  p.rect(x - len / 2, y - 3 - h, len, h, o.body);
  p.rect(x - len / 2, y - 4, len, 1, o.dark);
  // Kopf vorn rechts, beim Zuschlagen vorgestreckt
  const hx = x + len / 2 - 1 + frame;
  p.rect(hx, y - h - 2, 4, 3, o.head);
  p.rect(hx + 3, y - h - 1, 2, 2, o.head);
  p.set(hx + 2, y - h - 2, o.eye ?? 'outline');
  if (o.tusk) p.set(hx + 4, y - h + 1, o.tusk);
  p.rect(hx, y - h - 3, 1, 1, o.dark);
  if (o.tail) p.line([x - len / 2, y - h - 1], [x - len / 2 - 3, y - h - 3 + frame], o.body);
  const legs = frame ? [-len / 2 + 1, -len / 2 + 3, len / 2 - 3, len / 2 - 1] : [-len / 2 + 1, -len / 2 + 2, len / 2 - 2, len / 2 - 1];
  for (const lx of legs) p.rect(x + lx, y - 3, 1, 3, o.dark);
}

/** Orks, Untote und Bestien bauen auf dem Menschenkörper auf. */
const SKIN_ORC: Col = 'g1';
const BONE: Col = 'pl2';

/** Der Drache ist größer als alle anderen: eigene Leinwand, Fußpunkt unten in der Mitte. */
export const DRAGON_W = 46, DRAGON_H = 40;
function dragon(frame: number): HTMLCanvasElement {
  const p = new Px(DRAGON_W, DRAGON_H);
  const x = 20, y = 38;
  const wing = frame ? -6 : 0;
  // Flügel hinten
  p.poly([[x - 4, y - 18], [x - 18, y - 32 - wing], [x - 10, y - 20], [x - 16, y - 22 - wing], [x - 2, y - 14]], (xx) => (xx < x - 10 ? 'r0' : 'a0'));
  // Körper und Schwanz
  p.blob(x, y - 11, 10, 6, (_x, yy) => (yy < y - 13 ? 'r1' : 'r0'));
  p.line([x - 9, y - 9], [x - 18, y - 4], 'r0');
  p.line([x - 18, y - 4], [x - 22, y - 7], 'r0');
  p.poly([[x - 22, y - 7], [x - 25, y - 9], [x - 22, y - 10]], 'y1');
  // Bauch
  p.rect(x - 4, y - 8, 10, 3, 'y1');
  // Beine
  for (const lx of [-5, 5]) { p.rect(x + lx, y - 6, 3, 6, 'r0'); p.set(x + lx + 3, y - 1, 'pl2'); }
  // Hals und Kopf
  p.line([x + 7, y - 14], [x + 12 + frame, y - 22], 'r1');
  p.line([x + 8, y - 14], [x + 13 + frame, y - 22], 'r1');
  p.rect(x + 12 + frame, y - 26, 8, 5, 'r1');
  p.rect(x + 18 + frame, y - 24, 4, 3, 'r1');
  p.set(x + 16 + frame, y - 25, 'y2');
  p.line([x + 13 + frame, y - 26], [x + 11 + frame, y - 30], 'pl2');
  p.line([x + 15 + frame, y - 26], [x + 14 + frame, y - 30], 'pl2');
  for (let i = 0; i < 5; i++) p.set(x - 6 + i * 3, y - 17, 'a2');
  if (frame) { p.rect(x + 22, y - 23, 3, 2, 'a2'); p.rect(x + 25, y - 24, 3, 3, 'y2'); }
  return p.outline().c;
}

export function figure(kind: FigKind, frame: number): HTMLCanvasElement {
  if (kind === 'dragon') return dragon(frame);
  const p = new Px(FIG_W, FIG_H);
  const x = FIG_FX, y = FIG_FY;
  switch (kind) {
    case 'spear':
      human(p, { tunic: 'b1', tunicDark: 'b0', legs: 't1', helmet: 's2' }, x, y, frame);
      if (frame) { p.line([x - 2, y - 9], [x + 10, y - 11], 't1'); p.rect(x + 10, y - 12, 2, 2, 's3'); }
      else { p.line([x + 4, y], [x + 4, y - 19], 't1'); p.rect(x + 3, y - 21, 3, 2, 's3'); }
      break;
    case 'archer':
      human(p, { tunic: 'f2', tunicDark: 'f1', legs: 't1', hair: 'f1' }, x, y, frame);
      bow(p, x + 5, y - 9, frame);
      break;
    case 'sword':
      human(p, { tunic: 's1', tunicDark: 'b0', legs: 't0', helmet: 's2' }, x, y, frame);
      p.rect(x - 4, y - 11, 3, 6, 'b1');
      p.set(x - 3, y - 9, 'y1');
      if (frame) p.line([x + 3, y - 9], [x + 9, y - 10], 's3');
      else p.line([x + 4, y - 7], [x + 4, y - 14], 's3');
      break;
    case 'rider':
      horse(p, x, y, 'e2', 'e1', 't0', frame);
      human(p, { tunic: 'b1', tunicDark: 'b0', legs: 'b0', helmet: 's2' }, x - 1, y - 6, 0);
      p.line([x - 4, y - 12], [x + 9 + frame * 2, y - 17 + frame * 4], 't1');
      p.set(x + 10 + frame * 2, y - 17 + frame * 4, 's3');
      break;
    case 'catapult': {
      p.rect(x - 8, y - 4, 16, 2, 't1');
      p.blob(x - 5, y - 1.5, 2, 2, 't0');
      p.blob(x + 5, y - 1.5, 2, 2, 't0');
      p.line([x - 3, y - 4], [x, y - 11], 't1');
      p.line([x + 3, y - 4], [x, y - 11], 't1');
      if (frame) { p.line([x, y - 8], [x + 6, y - 17], 't2'); p.blob(x + 7, y - 18, 1.5, 1.5, 's1'); }
      else { p.line([x, y - 8], [x - 8, y - 12], 't2'); p.blob(x - 8, y - 13, 1.5, 1.5, 's1'); }
      break;
    }
    case 'thug':
      human(p, { tunic: 'e1', tunicDark: 'e0', legs: 't0', hair: 'r0' }, x, y, frame);
      if (frame) p.rect(x + 3, y - 11, 6, 2, 't1');
      else p.rect(x + 3, y - 15, 2, 7, 't1');
      break;
    case 'bowman':
      human(p, { tunic: 't0', tunicDark: 'outline', legs: 'e0', hair: 'r0' }, x, y, frame);
      bow(p, x + 5, y - 9, frame, 't2');
      break;
    case 'raider':
      horse(p, x, y, 't0', 'outline', 'e0', frame);
      human(p, { tunic: 'r0', tunicDark: 'e0', legs: 'e0', hair: 'outline' }, x - 1, y - 6, 0);
      p.line([x + 2, y - 14], [x + 7 + frame * 2, y - 19 + frame * 6], 's2');
      break;
    case 'captain':
      human(p, { tunic: 's0', tunicDark: 'outline', legs: 'e0', helmet: 's1', cape: 'r0', big: true }, x - 1, y, frame);
      if (frame) { p.line([x + 3, y - 12], [x + 10, y - 12], 't1'); p.rect(x + 9, y - 15, 3, 5, 's2'); }
      else { p.line([x + 5, y - 6], [x + 5, y - 20], 't1'); p.rect(x + 5, y - 21, 3, 5, 's2'); }
      break;
    case 'king': {
      // Räuberkönig: groß, mit Krone, rotem Umhang und Kettenkeule
      human(p, { tunic: 'r0', tunicDark: 'outline', legs: 't0', hair: 'outline', cape: 'r1', big: true }, x - 2, y, frame);
      p.rect(x - 3, y - 23, 6, 2, 'y1');
      for (const dx of [-3, 0, 2]) p.rect(x + dx, y - 25, 1, 2, 'y1');
      p.set(x - 1, y - 22, 'r1');
      if (frame) {
        p.line([x + 3, y - 12], [x + 8, y - 15], 's1');
        p.blob(x + 10, y - 16, 2, 2, 's0');
      } else {
        p.line([x + 4, y - 8], [x + 6, y - 3], 's1');
        p.blob(x + 7, y - 2, 2, 2, 's0');
      }
      break;
    }
    case 'ballista': {
      p.rect(x - 7, y - 4, 14, 2, 't1');
      p.blob(x - 5, y - 1.5, 2, 2, 't0');
      p.blob(x + 4, y - 1.5, 2, 2, 't0');
      p.rect(x - 1, y - 8, 2, 4, 't1');
      p.line([x - 6, y - 13], [x, y - 9], 't0');
      p.line([x - 6, y - 5], [x, y - 9], 't0');
      p.rect(x - 5, y - 10, 12, 2, 't2');
      if (frame) p.line([x + 6, y - 10], [x + 11, y - 10], 's3');
      else p.line([x - 4, y - 9], [x + 7, y - 9], 's3');
      break;
    }
    case 'knight':
      horse(p, x, y, 's2', 's1', 'outline', frame);
      p.rect(x - 7, y - 9, 13, 2, 'r1');
      human(p, { tunic: 's2', tunicDark: 's1', legs: 's1', helmet: 's3', cape: 'r1' }, x - 1, y - 6, 0);
      p.line([x - 4, y - 13], [x + 10 + frame * 2, y - 15 + frame * 3], 'y1');
      p.set(x + 11 + frame * 2, y - 15 + frame * 3, 's3');
      p.rect(x - 5, y - 15, 3, 5, 'b1');
      break;
    case 'merc':
      human(p, { tunic: 'y0', tunicDark: 't1', legs: 't0', hair: 'e1' }, x, y, frame);
      p.rect(x - 2, y - 15, 5, 1, 'r1');
      if (frame) { p.line([x + 3, y - 10], [x + 10, y - 13], 's3'); p.rect(x + 9, y - 15, 2, 3, 's2'); }
      else { p.line([x + 4, y - 6], [x + 4, y - 17], 't1'); p.rect(x + 4, y - 18, 3, 4, 's2'); }
      break;
    case 'golem': {
      const dx = frame ? 2 : 0;
      p.rect(x - 4, y - 4, 3, 4, 's0');
      p.rect(x + 1, y - 4, 3, 4, 's0');
      p.rect(x - 5, y - 14, 10, 10, 's1');
      p.rect(x - 5, y - 14, 3, 10, 's0');
      p.rect(x - 3, y - 19, 6, 5, 's2');
      p.set(x + 1, y - 17, 'v2');
      p.rect(x - 1, y - 11, 2, 3, 'violet');
      p.rect(x + 5 + dx, y - 13 + (frame ? -1 : 0), 3, 7, 's2');
      p.rect(x - 8, y - 13, 3, 7, 's1');
      break;
    }
    case 'gerold':
      human(p, { tunic: 'r0', tunicDark: 'outline', legs: 's0', helmet: 's2', cape: 'y0', big: true }, x - 1, y, frame);
      if (frame) { p.line([x + 3, y - 13], [x + 11, y - 9], 't1'); p.rect(x + 10, y - 12, 3, 6, 's3'); }
      else { p.line([x + 5, y - 6], [x + 5, y - 19], 't1'); p.rect(x + 4, y - 22, 4, 5, 's3'); }
      p.set(x, y - 22, 'y2');
      break;
    case 'tower': {
      p.rect(x - 6, y - 24, 12, 24, 's1');
      p.rect(x - 6, y - 24, 4, 24, 's0');
      for (let i = 0; i < 3; i++) p.rect(x - 6 + i * 5, y - 27, 3, 3, 's2');
      p.rect(x - 1, y - 18, 2, 4, 'outline');
      p.rect(x - 2, y - 5, 4, 5, 't1');
      p.line([x + 2, y - 28], [x + 9, y - 28 + (frame ? 0 : -1)], 's3');
      break;
    }
    case 'orc':
      human(p, { tunic: 'e1', tunicDark: 'e0', legs: 't0', skin: SKIN_ORC, hair: 'outline' }, x, y, frame);
      p.set(x + 3, y - 11, 'pl2');
      if (frame) { p.line([x + 3, y - 10], [x + 9, y - 13], 't1'); p.rect(x + 8, y - 15, 3, 3, 's1'); }
      else { p.line([x + 4, y - 6], [x + 4, y - 16], 't1'); p.rect(x + 3, y - 18, 3, 3, 's1'); }
      break;
    case 'goblin': {
      const yy = y + 3;
      p.rect(x - 1, yy - 7, 4, 4, 't1');
      p.rect(x - 1, yy - 3, 1, 3, 't0'); p.rect(x + 2, yy - 3, 1, 3, 't0');
      p.rect(x - 1, yy - 11, 4, 4, 'g2');
      p.set(x - 2, yy - 10, 'g2'); p.set(x + 3, yy - 10, 'g2');
      p.set(x + 2, yy - 10, 'outline');
      if (frame) { p.line([x + 3, yy - 8], [x + 7, yy - 12], 't0'); p.set(x + 8, yy - 13, 's1'); }
      else p.line([x + 3, yy - 6], [x + 5, yy - 10], 't0');
      break;
    }
    case 'wolfrider':
      beast(p, x, y, { body: 's1', dark: 's0', len: 12, h: 5, head: 's1', tail: true, eye: 'y2' }, frame);
      human(p, { tunic: 'e1', tunicDark: 'e0', legs: 'e0', skin: SKIN_ORC }, x - 1, y - 6, 0);
      p.line([x + 2, y - 14], [x + 7 + frame * 2, y - 19 + frame * 6], 's2');
      break;
    case 'warlord':
      human(p, { tunic: 's0', tunicDark: 'outline', legs: 'e0', skin: SKIN_ORC, helmet: 's1', cape: 'e1', big: true }, x - 1, y, frame);
      p.set(x - 2, y - 22, 'pl2'); p.set(x + 3, y - 22, 'pl2');
      if (frame) { p.line([x + 3, y - 12], [x + 10, y - 14], 't1'); p.rect(x + 9, y - 17, 4, 5, 's2'); }
      else { p.line([x + 5, y - 6], [x + 5, y - 20], 't1'); p.rect(x + 4, y - 23, 4, 5, 's2'); }
      break;
    case 'chief': {
      human(p, { tunic: 'e0', tunicDark: 'outline', legs: 't0', skin: 'g0', cape: 'r0', big: true }, x - 2, y, frame);
      // Hörnerhelm
      p.rect(x - 3, y - 23, 6, 2, 's1');
      p.line([x - 3, y - 23], [x - 6, y - 27], 'pl2');
      p.line([x + 3, y - 23], [x + 6, y - 27], 'pl2');
      p.set(x + 1, y - 19, 'pl2');
      if (frame) { p.line([x + 3, y - 12], [x + 9, y - 15], 't0'); p.blob(x + 10, y - 16, 2.5, 2.5, 's1'); }
      else { p.line([x + 4, y - 8], [x + 6, y - 2], 't0'); p.blob(x + 7, y - 2, 2.5, 2.5, 's1'); }
      break;
    }
    case 'skeleton':
      human(p, { tunic: BONE, tunicDark: 's2', legs: BONE, skin: BONE }, x, y, frame);
      p.rect(x - 1, y - 9, 3, 1, 'outline'); p.rect(x - 1, y - 7, 3, 1, 'outline');
      p.set(x + 1, y - 13, 'outline');
      if (frame) p.line([x + 3, y - 9], [x + 9, y - 11], 's2');
      else p.line([x + 4, y - 7], [x + 4, y - 14], 's2');
      break;
    case 'bonearcher':
      human(p, { tunic: BONE, tunicDark: 's2', legs: BONE, skin: BONE, hair: 'v0' }, x, y, frame);
      p.rect(x - 1, y - 8, 3, 1, 'outline');
      bow(p, x + 5, y - 9, frame, 't0');
      break;
    case 'deathknight':
      beast(p, x, y, { body: 'outline', dark: 's0', len: 13, h: 5, head: 'outline', eye: 'v2', tail: true }, frame);
      human(p, { tunic: 's0', tunicDark: 'outline', legs: 's0', helmet: 'outline', cape: 'v0', skin: BONE }, x - 1, y - 6, 0);
      p.line([x - 4, y - 12], [x + 10 + frame * 2, y - 16 + frame * 4], 's1');
      p.set(x + 11 + frame * 2, y - 16 + frame * 4, 'v2');
      break;
    case 'wight':
      human(p, { tunic: 's0', tunicDark: 'outline', legs: 'outline', skin: 'n1', hair: 'n2', cape: 'v0', big: true }, x - 1, y, frame);
      p.set(x + 1, y - 19, 'v2');
      if (frame) p.line([x + 3, y - 12], [x + 12, y - 13], 'n3');
      else p.line([x + 5, y - 6], [x + 5, y - 21], 'n3');
      break;
    case 'lich': {
      // Robe, Krone, leuchtender Stab
      const r = (xx: number, yy: number, w: number, h: number, c: Col) => p.rect(x + xx, y + yy, w, h, c);
      r(-4, -15, 8, 15, 'v0');
      r(-4, -15, 2, 15, 'outline');
      r(1, -15, 3, 15, 'violet');
      r(-2, -21, 5, 5, BONE);
      r(-1, -19, 1, 1, 'v2'); r(1, -19, 1, 1, 'v2');
      r(-3, -23, 7, 2, 'y1');
      for (const dx of [-3, 0, 3]) r(dx, -25, 1, 2, 'y1');
      const sx = frame ? 7 : 6;
      p.line([x + sx, y], [x + sx, y - 22], 't0');
      p.blob(x + sx, y - 23, 2, 2, frame ? 'v2' : 'violet');
      break;
    }
    case 'wolf':
      beast(p, x, y, { body: 's1', dark: 's0', len: 12, h: 5, head: 's1', tail: true, eye: 'y2' }, frame);
      p.set(x + 7 + frame, y - 10, 's0');
      break;
    case 'frostwolf':
      beast(p, x, y, { body: 'n2', dark: 'n0', len: 12, h: 5, head: 'n3', tail: true, eye: 'w2' }, frame);
      break;
    case 'boar':
      beast(p, x, y, { body: 'e1', dark: 'e0', len: 11, h: 6, head: 'e1', tusk: 'pl2' }, frame);
      for (let i = 0; i < 4; i++) p.set(x - 4 + i * 2, y - 10, 'e0');
      break;
    case 'bear':
      beast(p, x, y, { body: 'e1', dark: 'e0', len: 14, h: 8, head: 'e2', eye: 'outline' }, frame);
      p.set(x + 7, y - 13, 'e0');
      break;
    case 'lizard':
      beast(p, x, y, { body: 'm2', dark: 'm0', len: 13, h: 3, head: 'm2', tail: true, eye: 'y2' }, frame);
      for (let i = 0; i < 5; i++) p.set(x - 5 + i * 2, y - 7, 'g2');
      break;
    case 'scorpion': {
      p.rect(x - 5, y - 5, 10, 3, 'd0');
      p.rect(x - 5, y - 5, 10, 1, 'd1');
      for (const lx of [-4, -2, 1, 3]) p.rect(x + lx, y - 2, 1, 2, 'e0');
      // Schwanz mit Stachel über dem Rücken
      p.line([x - 5, y - 5], [x - 6, y - 10], 'd0');
      p.line([x - 6, y - 10], [x - 2 + frame * 2, y - 13], 'd1');
      p.set(x - 1 + frame * 2, y - 12, 'r1');
      p.rect(x + 5, y - 6, 2, 2, 'd1'); p.rect(x + 6 + frame, y - 7, 2, 1, 'd0');
      break;
    }
    case 'spider': {
      p.blob(x - 2, y - 6, 4, 3, 'outline');
      p.blob(x + 3, y - 6, 2, 2, 's0');
      p.set(x + 4, y - 7, 'r2'); p.set(x + 3, y - 7, 'r2');
      p.set(x - 3, y - 8, 'r1');
      for (let i = 0; i < 4; i++) {
        p.line([x - 3 + i * 2, y - 5], [x - 6 + i * 3, y - (frame && i % 2 ? 1 : 0)], 'outline');
      }
      if (frame) p.line([x + 5, y - 6], [x + 10, y - 7], 'g3');
      break;
    }
    case 'troll':
      human(p, { tunic: 'e0', tunicDark: 'outline', legs: 's0', skin: 's2', hair: 'm1', big: true }, x - 1, y, frame);
      p.rect(x - 4, y - 10, 9, 3, 's2');
      if (frame) { p.line([x + 3, y - 12], [x + 10, y - 9], 't1'); p.blob(x + 11, y - 9, 2.5, 2, 't0'); }
      else { p.line([x + 5, y - 6], [x + 6, y - 18], 't1'); p.blob(x + 6, y - 19, 2.5, 2, 't0'); }
      break;
    case 'konrad':
      human(p, { tunic: 's2', tunicDark: 's1', legs: 's1', helmet: 's3', cape: 'b1' }, x, y, frame);
      p.rect(x - 4, y - 11, 3, 7, 'b1');
      p.rect(x - 3, y - 10, 1, 5, 'y1');
      if (frame) p.line([x + 3, y - 10], [x + 11, y - 12], 's3');
      else p.line([x + 4, y - 7], [x + 4, y - 17], 's3');
      p.set(x + 4, y - 7, 'y1');
      break;
    case 'mira':
      human(p, { tunic: 'f2', tunicDark: 'f1', legs: 't1', hair: 'a1', cape: 'f1' }, x, y, frame);
      bow(p, x + 5, y - 10, frame, 'y0');
      break;
    case 'alma':
      horse(p, x, y, 'pl2', 'pl0', 'y1', frame);
      human(p, { tunic: 'y1', tunicDark: 'y0', legs: 'b0', helmet: 'y2', cape: 'b1' }, x - 1, y - 6, 0);
      p.line([x - 4, y - 12], [x + 10 + frame * 2, y - 16 + frame * 4], 'y0');
      p.set(x + 11 + frame * 2, y - 16 + frame * 4, 's3');
      break;
  }
  return p.outline().c;
}

const cache = new Map<string, HTMLCanvasElement>();
export function fig(kind: FigKind, frame: number): HTMLCanvasElement {
  const k = `${kind}:${frame}`;
  let c = cache.get(k);
  if (!c) cache.set(k, (c = figure(kind, frame)));
  return c;
}
