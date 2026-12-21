import type { BuildingType } from '../game/types';
import type { Col } from './palette';
import { isoP, Px } from './pixel';
import type { Pt } from './pixel';

export interface BuildingSprite {
  frames: HTMLCanvasElement[];
  ax: number;
  ay: number;
  /** Punkte (relativ zum Anker), an denen Rauch aufsteigt. */
  smoke: Pt[];
  /** Leuchtende Fenster bei Nacht (gleiche Größe wie die Bilder). */
  lights?: HTMLCanvasElement;
}

type P3 = (x: number, y: number, z?: number) => Pt;

interface Ctx {
  p: Px;
  P: P3;
  smoke: Pt[];
  cx: number;
  cy: number;
  /** Ebene für Fensterlicht bei Nacht. */
  lights?: Px;
}

/** Glasfarben, die nachts leuchten. */
const GLASS = new Set<Col>(['b0', 'violet', 'v2']);

const brick = (base: Col, mortar: Col) => (x: number, y: number): Col =>
  y % 3 === 0 || (x + (Math.floor(y / 3) % 2) * 2) % 4 === 0 ? mortar : base;

function box(c: Ctx, x0: number, x1: number, y0: number, y1: number, z0: number, h: number, left: Col | ((x: number, y: number) => Col), right: Col | ((x: number, y: number) => Col), top: Col) {
  const { p, P } = c;
  p.poly([P(x0, y0, z0 + h), P(x1, y0, z0 + h), P(x1, y1, z0 + h), P(x0, y1, z0 + h)], top);
  p.poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z0 + h), P(x0, y1, z0 + h)], left);
  p.poly([P(x1, y1, z0), P(x1, y0, z0), P(x1, y0, z0 + h), P(x1, y1, z0 + h)], right);
}

/** Fenster oder Tür auf der linken Wand (y = y1). */
function winL(c: Ctx, y1: number, x: number, z: number, w: number, h: number, col: Col, frame?: Col) {
  const { p, P } = c;
  if (frame) p.poly([P(x - 0.5, y1, z - 1), P(x + w + 0.5, y1, z - 1), P(x + w + 0.5, y1, z + h + 1), P(x - 0.5, y1, z + h + 1)], frame);
  p.poly([P(x, y1, z), P(x + w, y1, z), P(x + w, y1, z + h), P(x, y1, z + h)], col);
  if (c.lights && GLASS.has(col)) c.lights.poly([P(x, y1, z), P(x + w, y1, z), P(x + w, y1, z + h), P(x, y1, z + h)], 'y2');
}

/** Fenster auf der rechten Wand (x = x1). */
function winR(c: Ctx, x1: number, y: number, z: number, w: number, h: number, col: Col) {
  const { p, P } = c;
  p.poly([P(x1, y + w, z), P(x1, y, z), P(x1, y, z + h), P(x1, y + w, z + h)], col);
  if (c.lights && GLASS.has(col)) c.lights.poly([P(x1, y + w, z), P(x1, y, z), P(x1, y, z + h), P(x1, y + w, z + h)], 'y1');
}

interface HouseOpts {
  x0: number; x1: number; y0: number; y1: number; h: number; roofH: number;
  wallL: Col; wallR: Col; timber?: Col; roof: [Col, Col, Col]; storeys?: number;
  chimney?: boolean; windows?: number; door?: boolean; flowers?: boolean; z0?: number;
}

/** Fachwerkhaus mit Satteldach aus Ziegelreihen. First entlang der x-Achse. */
function house(c: Ctx, o: HouseOpts) {
  const { p, P } = c;
  const { x0, x1, y0, y1, h, roofH } = o;
  const z0 = o.z0 ?? 0;
  const ym = (y0 + y1) / 2;
  const zr = z0 + h + roofH;
  const ov = 1;
  // Hintere Dachfläche
  p.poly([P(x0 - ov, ym, zr), P(x1 + ov, ym, zr), P(x1 + ov, y0 - ov, z0 + h - 1), P(x0 - ov, y0 - ov, z0 + h - 1)], o.roof[0]);
  // Schornstein hinten
  if (o.chimney) {
    const cx0 = x0 + 1.5, cy0 = ym - 3;
    box(c, cx0, cx0 + 2.5, cy0, cy0 + 2.5, z0 + h, roofH + 3, 's1', 's2', 's0');
    const top = P(cx0 + 1.2, cy0 + 1.2, zr + 4);
    c.smoke.push([top[0] - c.cx, top[1] - c.cy]);
  }
  // Wände
  box(c, x0, x1, y0, y1, z0, h, o.wallL, o.wallR, o.wallL);
  // Giebel rechts
  p.poly([P(x1, y0, z0 + h), P(x1, y1, z0 + h), P(x1, ym, zr)], o.wallR);
  if (o.timber) {
    const t = o.timber;
    // Fachwerk links
    for (const zz of o.storeys && o.storeys > 1 ? [z0 + h / 2, z0 + h] : [z0 + h]) p.line(P(x0, y1, zz), P(x1, y1, zz), t);
    for (const xx of [x0, (x0 + x1) / 2, x1]) p.line(P(xx, y1, z0), P(xx, y1, z0 + h), t);
    p.line(P(x0, y1, z0 + 1), P(x0 + 2.5, y1, z0 + h * 0.45), t);
    p.line(P(x1, y1, z0 + 1), P(x1 - 2.5, y1, z0 + h * 0.45), t);
    // Fachwerk rechts und im Giebel
    p.line(P(x1, ym, z0), P(x1, ym, zr - 1), t);
    p.line(P(x1, y0, z0 + h), P(x1, y1, z0 + h), t);
    p.line(P(x1, y0 + 1, z0 + h + 1), P(x1, ym, zr - 2), t);
  }
  // Fenster und Tür
  const n = o.windows ?? 1;
  const span = x1 - x0;
  if (o.door !== false) winL(c, y1, x0 + span * 0.25 - 1, z0, 2.5, 5, 't1', 't0');
  const storeys = o.storeys ?? 1;
  for (let s = 0; s < storeys; s++) {
    const zz = z0 + 2 + s * (h / storeys);
    for (let i = 0; i < n; i++) {
      const wx = x0 + span * (0.5 + (i * 0.4) / Math.max(1, n - 1)) - (n === 1 ? 0 : 0.8);
      if (s === 0 && wx < x0 + span * 0.25 + 2.5) continue;
      winL(c, y1, wx, zz, 1.6, 2.5, 'b0', 't0');
      p.set(...P(wx + 1.2, y1, zz + 2.2), 'w3');
      if (o.flowers && s === 0) p.line(P(wx - 0.3, y1, zz - 1), P(wx + 1.9, y1, zz - 1), 'pink');
    }
    winR(c, x1, ym - 0.8, zz, 1.6, 2.5, 'b0');
  }
  // Vordere Dachfläche mit Ziegelreihen
  const a = P(x0 - ov, ym, zr), b = P(x1 + ov, ym, zr), cc = P(x1 + ov, y1 + ov, z0 + h - 1), d = P(x0 - ov, y1 + ov, z0 + h - 1);
  p.poly([a, b, cc, d], o.roof[1]);
  const rows = Math.max(2, Math.round(roofH / 2));
  for (let i = 1; i <= rows; i++) {
    const t = i / (rows + 0.3);
    const l: Pt = [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t];
    const r: Pt = [b[0] + (cc[0] - b[0]) * t, b[1] + (cc[1] - b[1]) * t];
    p.line(l, r, o.roof[0]);
  }
  p.line(a, b, o.roof[2]); // First im Licht
}

function logs(c: Ctx, x: number, y: number, count: number) {
  const { p, P } = c;
  let k = 0;
  count = Math.min(10, Math.floor(count));
  for (let row = 0; row < 4 && k < count; row++)
    for (let i = 0; i < 4 - row && k < count; i++, k++) {
      const [sx, sy] = P(x + i * 1.6 + row * 0.8, y, row * 2.2 + 1.2);
      p.blob(sx, sy, 1.6, 1.5, (xx, yy) => (Math.hypot(xx + 0.5 - sx, yy + 0.5 - sy) < 0.9 ? 'e3' : 't1'));
    }
}

function stones(c: Ctx, x: number, y: number, count: number) {
  for (let i = 0; i < count; i++) {
    const row = i < 3 ? 0 : i < 5 ? 1 : 2;
    const col = i < 3 ? i : i < 5 ? i - 3 : 0;
    const bx = x + col * 2.6 + row * 1.3;
    box(c, bx, bx + 2.2, y, y + 2.2, row * 2.2, 2.2, 's1', 's3', 's2');
  }
}

function fence(c: Ctx, inset: number) {
  const { p, P } = c;
  const e = 8 - inset;
  const edges: [Pt, Pt][] = [
    [[-e, e], [e, e]],
    [[e, e], [e, -e]],
  ];
  // Hinten zuerst (wird später von Pflanzen teils verdeckt), dann vorne
  const back: [Pt, Pt][] = [
    [[-e, -e], [e, -e]],
    [[-e, -e], [-e, e]],
  ];
  for (const [[ax, ay], [bx, by]] of [...back, ...edges]) {
    const steps = Math.round(Math.hypot(bx - ax, by - ay) / 2.5);
    p.line(P(ax, ay, 2), P(bx, by, 2), 't2');
    for (let i = 0; i <= steps; i++) {
      const x = ax + ((bx - ax) * i) / steps, y = ay + ((by - ay) * i) / steps;
      p.line(P(x, y, 0), P(x, y, 3), 't1');
    }
  }
}

function field(c: Ctx, stage: number, inset: number, golden: boolean) {
  const { p, P } = c;
  const e = 8 - inset;
  p.poly([P(-e, -e), P(e, -e), P(e, e), P(-e, e)], 'e1');
  // Furchen entlang x, Halme wachsen nach oben
  for (let yy = -e + 1; yy < e; yy += 2) {
    p.line(P(-e + 0.5, yy + 0.8), P(e - 0.5, yy + 0.8), 'e0');
    for (let xx = -e + 1; xx < e; xx += 1) {
      const [sx, sy] = P(xx, yy);
      const hgt = [0, 1, 2, 3][stage];
      const cols: Col[] = stage === 0 ? ['g2'] : stage === 1 ? ['g1', 'g2'] : stage === 2 ? ['g1', 'g2', 'y0'] : golden ? ['y0', 'y1', 'y2', 'y2'] : ['y0', 'y1', 'y1', 'y2'];
      if (stage === 0) {
        if ((xx + yy) % 2 === 0) p.set(sx, sy, 'g2');
        continue;
      }
      for (let k = 0; k < hgt; k++) p.set(sx, sy - k, cols[Math.min(cols.length - 1, k + (stage === 3 ? 1 : 0))]);
    }
  }
}

function flag(c: Ctx, base: Pt, phase: number, col: Col, colLight: Col) {
  const { p } = c;
  const [x, y] = base;
  for (let i = 0; i < 9; i++) p.set(x, y - i, 't0');
  for (let i = 0; i < 6; i++) {
    const wave = Math.round(Math.sin(i * 0.9 + phase * 2.1));
    p.set(x + 1 + i, y - 8 + wave, colLight);
    p.set(x + 1 + i, y - 7 + wave, col);
    if (i < 5) p.set(x + 1 + i, y - 6 + wave, col);
  }
}

function banner(c: Ctx, y1: number, x: number, ztop: number) {
  const { p, P } = c;
  p.poly([P(x, y1 + 0.2, ztop - 6), P(x + 2, y1 + 0.2, ztop - 6), P(x + 2, y1 + 0.2, ztop), P(x, y1 + 0.2, ztop)], 'b1');
  p.set(...P(x + 1, y1 + 0.2, ztop - 2), 'y2');
  p.set(...P(x + 1, y1 + 0.2, ztop - 7), 'b0');
}

function crenels(c: Ctx, x0: number, x1: number, y0: number, y1: number, z: number, stone: (x: number, y: number) => Col) {
  for (let x = x0; x < x1 - 0.5; x += 2) box(c, x, x + 1, y1 - 1, y1, z, 2, stone, 's3', 's2');
  for (let y = y0; y < y1 - 0.5; y += 2) box(c, x1 - 1, x1, y, y + 1, z, 2, stone, 's3', 's2');
}

function castle(c: Ctx, level: number, phase: number) {
  const stoneL = brick('s1', 's0');
  const stoneR = brick('s2', 's1');
  const towerH = [0, 20, 22, 26, 28, 32][level];
  const wallH = level >= 2 ? 10 : 8;
  const roof: [Col, Col, Col] = level >= 5 ? ['b0', 'b1', 'b2'] : ['r0', 'r1', 'r2'];
  // Turm hinten
  const tx0 = -7, tx1 = -1, ty0 = -7, ty1 = -1;
  box(c, tx0, tx1, ty0, ty1, 0, towerH, stoneL, stoneR, 's2');
  winL(c, ty1, -5, towerH - 7, 1.5, 3, 'outline');
  winR(c, tx1, -4.5, towerH - 7, 1.5, 3, 'outline');
  if (level >= 3) {
    const { p, P } = c;
    const apex = P(-4, -4, towerH + 9);
    p.poly([P(tx0 - 0.5, ty1 + 0.5, towerH), P(tx1 + 0.5, ty1 + 0.5, towerH), apex], roof[1]);
    p.poly([P(tx1 + 0.5, ty1 + 0.5, towerH), P(tx1 + 0.5, ty0 - 0.5, towerH), apex], roof[2]);
    flag(c, apex, phase, level >= 5 ? 'y1' : 'b1', level >= 5 ? 'y2' : 'b2');
  } else {
    crenels(c, tx0, tx1, ty0, ty1, towerH, stoneL);
    flag(c, c.P(-4, -4, towerH + 2), phase, 'b1', 'b2');
  }
  // Mauerring mit Zinnen
  box(c, -8, 8, -8, 8, 0, 0.01, 's1', 's2', 's1');
  box(c, -1, 8, -8, -6, 0, wallH, stoneL, stoneR, 's2'); // hintere rechte Mauer
  box(c, -8, -6, -1, 8, 0, wallH, stoneL, stoneR, 's2'); // hintere linke Mauer
  // Bergfried in der Mitte
  box(c, -4, 4, -4, 4, 0, wallH + 6, stoneL, stoneR, 's2');
  crenels(c, -4, 4, -4, 4, wallH + 6, stoneL);
  winL(c, 4, -1, wallH + 1, 1.5, 3, 'b0');
  winL(c, 4, 2, wallH + 1, 1.5, 3, 'b0');
  winR(c, 4, -1, wallH + 1, 1.5, 3, 'b0');
  // Vordere Mauern
  box(c, -8, 8, 6, 8, 0, wallH, stoneL, stoneR, 's2');
  box(c, 6, 8, -8, 6, 0, wallH, stoneL, stoneR, 's2');
  crenels(c, -8, 8, 6, 8, wallH, stoneL);
  crenels(c, 6, 8, -8, 8, wallH, stoneL);
  // Tor
  winL(c, 8, -2, 0, 4, 6, 'outline', 't0');
  const { p, P } = c;
  for (let x = -1.5; x < 2; x += 1.2) p.line(P(x, 8, 0), P(x, 8, 5.5), 's0');
  if (level >= 2) {
    banner(c, 8, -6, wallH - 1);
    banner(c, 8, 4, wallH - 1);
  }
  if (level >= 4) {
    // Zweiter Turm vorne rechts
    box(c, 5, 9, 5, 9, 0, wallH + 9, stoneL, stoneR, 's2');
    const apex = P(7, 7, wallH + 16);
    p.poly([P(4.5, 9.5, wallH + 9), P(9.5, 9.5, wallH + 9), apex], roof[1]);
    p.poly([P(9.5, 9.5, wallH + 9), P(9.5, 4.5, wallH + 9), apex], roof[2]);
    winL(c, 9, 6.5, wallH + 3, 1.2, 2.5, 'outline');
  }
  if (level >= 5) banner(c, 4, -3, wallH + 5);
}

function well(c: Ctx) {
  const { p, P } = c;
  const [x, y] = P(0, 0);
  p.blob(x, y, 7, 4, (xx, yy) => (yy < y - 1 ? 's2' : xx > x ? 's3' : 's1'));
  p.blob(x, y - 3, 7, 3.5, 's2');
  p.blob(x, y - 3, 5, 2.4, 'w0');
  p.set(x + 1, y - 4, 'w2');
  for (let i = 0; i < 11; i++) {
    p.set(x - 6, y - 3 - i, 't1');
    p.set(x + 6, y - 3 - i, 't2');
  }
  p.line([x - 6, y - 10], [x + 6, y - 10], 't0');
  p.line([x, y - 10], [x, y - 6], 's0');
  p.rect(x - 1, y - 6, 3, 2, 't2');
  p.poly([[x - 9, y - 12], [x, y - 18], [x + 9, y - 12]], (xx) => (xx > x ? 'r2' : 'r1'));
  p.line([x - 9, y - 12], [x + 9, y - 12], 'r0');
}

function sack(c: Ctx, x: number, y: number) {
  const [sx, sy] = c.P(x, y);
  c.p.blob(sx, sy - 2, 2, 2.2, (xx) => (xx > sx ? 'pl1' : 'pl0'));
  c.p.set(sx, sy - 4, 't1');
}

function barrel(c: Ctx, x: number, y: number) {
  const [sx, sy] = c.P(x, y);
  c.p.rect(sx - 2, sy - 5, 4, 5, 't2');
  c.p.rect(sx, sy - 5, 2, 5, 'e3');
  c.p.rect(sx - 2, sy - 4, 4, 1, 's0');
  c.p.rect(sx - 2, sy - 2, 4, 1, 's0');
  c.p.rect(sx - 1, sy - 6, 3, 1, 't1');
}

function crate(c: Ctx, x: number, y: number, z = 0) {
  box(c, x, x + 2.4, y, y + 2.4, z, 2.4, 't2', 'e3', 'e2');
  c.p.line(c.P(x, y + 2.4, z), c.P(x + 2.4, y + 2.4, z + 2.4), 't1');
}

function glow(c: Ctx, x: number, y: number, z: number, frame: number) {
  const cols: Col[] = frame === 0 ? ['a1', 'y2'] : frame === 1 ? ['a2', 'y1'] : ['r2', 'a2'];
  const [sx, sy] = c.P(x, y, z);
  c.p.rect(sx - 1, sy - 2, 3, 3, cols[0]);
  c.p.set(sx, sy - 1, cols[1]);
}

/** Windmühle mit drehenden Flügeln (4 Bilder). */
function mill(c: Ctx, L: number, frame: number) {
  const { p, P } = c;
  const h = 12 + Math.min(L, 4) * 2;
  const base: Col = L >= 4 ? 's1' : 'pl0';
  const baseR: Col = L >= 4 ? 's2' : 'pl1';
  // Turm, nach oben schmaler
  p.poly([P(-4, 4, 0), P(4, 4, 0), P(3, 3, h), P(-3, 3, h)], base);
  p.poly([P(4, 4, 0), P(4, -4, 0), P(3, -3, h), P(3, 3, h)], baseR);
  // Kegeldach
  const apex = P(0, 0, h + 7);
  p.poly([P(-4, 4, h), P(4, 4, h), apex], 't1');
  p.poly([P(4, 4, h), P(4, -4, h), apex], 't2');
  winL(c, 4, -1, 0, 2.5, 4.5, 't0', 't1');
  winR(c, 3.5, -0.8, h - 6, 1.5, 2, 'b0');
  // Flügel vor der linken Seite
  const [hx, hy] = P(0, 4.6, h - 1);
  const ang = (frame * Math.PI) / 8;
  for (let i = 0; i < 4; i++) {
    const a = ang + (i * Math.PI) / 2;
    const ex = hx + Math.cos(a) * 11, ey = hy + Math.sin(a) * 11;
    p.line([hx, hy], [ex, ey], 't0');
    const nx = -Math.sin(a), ny = Math.cos(a);
    for (let k = 4; k <= 10; k++) {
      const bx = hx + Math.cos(a) * k, by = hy + Math.sin(a) * k;
      p.set(bx + nx, by + ny, 'pl2');
      p.set(bx + nx * 2, by + ny * 2, k % 2 ? 'pl1' : 'pl2');
    }
  }
  p.rect(hx - 1, hy - 1, 2, 2, 't0');
  if (L >= 2) { sack(c, -6, 6); sack(c, -4, 7); }
  if (L >= 3) sack(c, 6, 3);
  if (L >= 5) flag(c, apex, frame, 'b1', 'b2');
}

function bakery(c: Ctx, L: number) {
  const big = L >= 3;
  house(c, {
    x0: -6, x1: big ? 3 : 2, y0: -5, y1: big ? 4 : 3, h: big ? 9 : 7, roofH: 6,
    wallL: 'pl0', wallR: 'pl1', timber: 't1', roof: L >= 5 ? ['s0', 's1', 's2'] : ['r0', 'r1', 'r2'], windows: 1, chimney: true,
  });
  // Steinofen rechts
  const { p, P } = c;
  const [ox, oy] = P(6, 0);
  p.blob(ox, oy - 3, 4.5, 4, (x, y) => (y > oy - 2 ? 's1' : x > ox ? 's3' : 's2'));
  p.rect(ox - 1, oy - 3, 3, 2, 'a1');
  p.set(ox, oy - 3, 'y2');
  // Brot-Schild
  const [bx, by] = P(-2, 4.5, 6);
  p.line([bx, by - 3], [bx, by], 't0');
  p.blob(bx + 2, by + 1, 2.2, 1.4, (x) => (x > bx + 2 ? 'y1' : 'y0'));
  if (L >= 2) sack(c, 6, 5);
  if (L >= 4) { const [cx2, cy2] = P(-7, 6); p.rect(cx2 - 2, cy2 - 3, 5, 3, 't2'); p.rect(cx2 - 1, cy2 - 4, 3, 1, 'y1'); }
}

function storehouse(c: Ctx, L: number) {
  house(c, {
    x0: -7, x1: L >= 3 ? 5 : 3, y0: -6, y1: L >= 3 ? 3 : 2, h: L >= 4 ? 10 : 8, roofH: 6,
    wallL: 't2', wallR: 'e3', timber: 't0', roof: L >= 5 ? ['r0', 'r1', 'r2'] : ['t0', 't1', 't2'], windows: 0, door: true,
  });
  crate(c, 4, 4);
  if (L >= 2) barrel(c, 0, 6.5);
  if (L >= 3) crate(c, 6, 1);
  if (L >= 4) crate(c, 4, 4, 2.4);
  if (L >= 5) barrel(c, 2, 7);
}

function guardhouse(c: Ctx, frame: number) {
  const stoneL = brick('s1', 's0');
  const stoneR = brick('s2', 's1');
  box(c, -5, 3, -5, 3, 0, 18, stoneL, stoneR, 's2');
  crenels(c, -5, 3, -5, 3, 18, stoneL);
  winL(c, 3, -3, 0, 3, 5, 't1', 't0');
  winL(c, 3, -1, 10, 1.5, 3, 'outline');
  winR(c, 3, -1.5, 10, 1.5, 3, 'outline');
  banner(c, 3, 0.5, 16);
  flag(c, c.P(-1, -1, 20), frame, 'b1', 'b2');
  // Speere neben der Tür
  c.p.line(c.P(5, 4, 0), c.P(5, 4, 9), 't1');
  c.p.set(...c.P(5, 4, 10), 's3');
}

function tavern(c: Ctx) {
  house(c, {
    x0: -7, x1: 3, y0: -6, y1: 3, h: 10, roofH: 7, storeys: 2,
    wallL: 'pl0', wallR: 'pl1', timber: 't1', roof: ['r0', 'r1', 'r2'], windows: 2, chimney: true, flowers: true,
  });
  const { p, P } = c;
  // Wirtshausschild mit Krug
  const [sx, sy] = P(4.5, 4, 8);
  p.line([sx - 2, sy], [sx + 3, sy], 't0');
  p.rect(sx + 1, sy + 1, 4, 4, 't2');
  p.rect(sx + 2, sy + 2, 2, 2, 'y1');
  barrel(c, 6, 6);
  barrel(c, 4, 7);
  // Bank
  box(c, -5, 0, 5, 6, 1.5, 0.8, 't1', 't2', 't2');
}

function mine(c: Ctx, L: number) {
  const { p, P } = c;
  // Felshügel mit Stolleneingang
  const [cx0, cy0] = P(-2, -2);
  p.blob(cx0, cy0 - 5, 13, 9, (x, y) => (y < cy0 - 9 ? (x > cx0 ? 's3' : 's2') : x > cx0 + 3 ? 's2' : 's1'));
  const [ex, ey] = P(0, 4, 0);
  p.rect(ex - 4, ey - 9, 8, 9, 't1');
  p.rect(ex - 3, ey - 8, 6, 8, 'outline');
  p.rect(ex - 4, ey - 10, 8, 1, 't2');
  // Schienen und Lore
  p.line(P(-1, 4.5), P(-1, 8), 's0');
  p.line(P(1, 4.5), P(1, 8), 's0');
  const [lx, ly] = P(0, 6.5);
  p.rect(lx - 3, ly - 4, 6, 3, 't2');
  p.set(lx - 2, ly - 5, 's0'); p.set(lx, ly - 5, 'a1'); p.set(lx + 1, ly - 5, 's1');
  p.set(lx - 2, ly - 1, 's0'); p.set(lx + 2, ly - 1, 's0');
  if (L >= 2) stones(c, 4, 0, 2);
  if (L >= 3) { p.line(P(6, -4, 0), P(6, -4, 12), 't1'); p.line(P(6, -4, 12), P(2, -4, 12), 't1'); }
  if (L >= 4) { const [lx2, ly2] = P(5, 6); p.rect(lx2 - 3, ly2 - 4, 6, 3, 't2'); p.set(lx2, ly2 - 5, 'a1'); }
  if (L >= 5) flag(c, P(-3, -3, 14), 0, 'b1', 'b2');
}

function smelter(c: Ctx, L: number, frame: number) {
  const stoneL = brick('s1', 's0');
  const stoneR = brick('s2', 's1');
  const h = L >= 3 ? 12 : 10;
  box(c, -5, 3, -5, 3, 0, h, stoneL, stoneR, 's0');
  // Glut in der Öffnung
  winL(c, 3, -2.5, 1, 3, 3.5, 'outline', 's0');
  glow(c, -1, 3, 2, frame);
  // Schornstein
  box(c, -4, -1, -4, -1, h, 8 + L, 's1', 's2', 's0');
  const top = c.P(-2.5, -2.5, h + 9 + L);
  c.smoke.push([top[0] - c.cx, top[1] - c.cy]);
  if (L >= 2) stones(c, 4, 4, 2);
  if (L >= 4) box(c, 4, 7, -4, -1, 0, 4, 't1', 't2', 't2');
}

function smithy(c: Ctx, L: number, frame: number) {
  const { p, P } = c;
  // Offener Unterstand
  const h = 9;
  for (const [x, y] of [[-6, 4], [4, 4], [4, -6]] as Pt[]) p.line(P(x, y, 0), P(x, y, h), 't1');
  p.poly([P(-7, -7, h), P(5, -7, h), P(5, 5, h), P(-7, 5, h)], 't1');
  p.poly([P(-7, 5, h), P(5, 5, h), P(5, 5, h + 1.5), P(-7, 5, h + 1.5)], L >= 3 ? 'r1' : 't2');
  p.poly([P(5, 5, h), P(5, -7, h), P(5, -7, h + 1.5), P(5, 5, h + 1.5)], L >= 3 ? 'r2' : 'e3');
  // Esse mit Glut
  box(c, -6, -2, -6, -2, 0, 5, 's1', 's2', 's0');
  glow(c, -4, -2, 3, frame);
  box(c, -5.5, -3.5, -5.5, -3.5, 5, 9, 's1', 's2', 's0');
  const top = P(-4.5, -4.5, 15);
  c.smoke.push([top[0] - c.cx, top[1] - c.cy]);
  // Amboss
  const [ax, ay] = P(1, 1);
  p.rect(ax - 3, ay - 4, 6, 2, 's0');
  p.rect(ax - 1, ay - 2, 2, 2, 's0');
  p.set(ax + 2, ay - 4, 's2');
  if (L >= 2) { const [wx, wy] = P(6, 6); p.line([wx, wy], [wx, wy - 7], 't1'); p.rect(wx - 1, wy - 7, 3, 2, 's2'); }
  if (L >= 4) barrel(c, -6, 6.5);
  if (L >= 5) flag(c, P(5, -7, h + 1), frame, 'b1', 'b2');
}

/** Holzgestell mit Waffen (Speere, Schilde). */
function rack(c: Ctx, x: number, y: number, n: number) {
  const { p, P } = c;
  p.line(P(x, y, 5), P(x + n * 1.6, y, 5), 't0');
  for (let i = 0; i < n; i++) {
    p.line(P(x + i * 1.6, y, 0), P(x + i * 1.6 + 0.6, y, 9), 't1');
    p.set(...P(x + i * 1.6 + 0.6, y, 10), 's3');
  }
}

/** Übungspuppe aus Stroh. */
function dummy(c: Ctx, x: number, y: number) {
  const { p, P } = c;
  const [sx, sy] = P(x, y);
  p.line([sx, sy], [sx, sy - 9], 't1');
  p.line([sx - 3, sy - 6], [sx + 3, sy - 6], 't1');
  p.rect(sx - 1, sy - 8, 3, 5, 'y1');
  p.blob(sx + 0.5, sy - 10, 1.6, 1.6, 'y2');
}

function barracks(c: Ctx, L: number, frame: number) {
  house(c, {
    x0: -7, x1: L >= 3 ? 5 : 3, y0: -7, y1: -1, h: L >= 4 ? 10 : 8, roofH: 6, z0: 0,
    wallL: L >= 2 ? 's1' : 't2', wallR: L >= 2 ? 's2' : 'e3', timber: L >= 2 ? undefined : 't0',
    roof: L >= 5 ? ['b0', 'b1', 'b2'] : ['r0', 'r1', 'r2'], windows: 2, chimney: L >= 3,
  });
  rack(c, -6, 3, 2 + Math.min(3, L));
  dummy(c, 4, 4);
  if (L >= 2) dummy(c, 6, 1);
  flag(c, c.P(L >= 3 ? 5 : 3, -7, L >= 4 ? 17 : 15), frame, 'b1', 'b2');
}

/** Zielscheibe auf Strohballen. */
function target(c: Ctx, x: number, y: number) {
  const { p, P } = c;
  const [sx, sy] = P(x, y);
  p.rect(sx - 3, sy - 3, 6, 3, 'y1');
  p.blob(sx, sy - 7, 3.2, 3.2, 'pl2');
  p.blob(sx, sy - 7, 2.2, 2.2, 'r1');
  p.blob(sx, sy - 7, 1, 1, 'pl2');
  p.set(sx + 1, sy - 8, 't0');
}

function range(c: Ctx, L: number) {
  const { p, P } = c;
  house(c, {
    x0: -7, x1: -1, y0: -7, y1: -2, h: 6, roofH: 4,
    wallL: 't1', wallR: 't2', roof: L >= 3 ? ['r0', 'r1', 'r2'] : ['t0', 't1', 't2'], windows: 0, door: true,
  });
  target(c, 4, -4);
  target(c, 6, 1);
  if (L >= 2) target(c, 7, 5);
  // Schusslinie mit Pfeilen
  for (let i = 0; i < 2 + L; i++) p.line(P(-4 + i * 1.5, 5, 0), P(-4 + i * 1.5, 5, 2), 't0');
  if (L >= 4) { p.line(P(-6, 3, 0), P(-6, 3, 7), 't1'); p.line(P(-6, 3, 7), P(-3, 3, 7), 't1'); }
}

function scout(c: Ctx, L: number, frame: number) {
  const { p, P } = c;
  const h = L >= 2 ? 22 : 16;
  // Holzturm auf vier Pfosten
  for (const [x, y] of [[-3, -3], [3, -3], [3, 3], [-3, 3]] as Pt[]) p.line(P(x, y, 0), P(x * 0.8, y * 0.8, h), 't1');
  p.line(P(-3, 3, 4), P(3, 3, h - 4), 't0');
  p.line(P(3, 3, 4), P(3, -3, h - 4), 't0');
  box(c, -4, 4, -4, 4, h, 2, 't1', 't2', 't2');
  // Geländer und Dach
  for (const [x, y] of [[-4, 4], [4, 4], [4, -4]] as Pt[]) p.line(P(x, y, h + 2), P(x, y, h + 5), 't1');
  p.line(P(-4, 4, h + 5), P(4, 4, h + 5), 't0');
  p.line(P(4, 4, h + 5), P(4, -4, h + 5), 't0');
  p.poly([P(-5, 0, h + 6), P(0, -5, h + 6), P(0, 0, h + 11)], L >= 2 ? 'r0' : 't0');
  p.poly([P(-5, 0, h + 6), P(0, 5, h + 6), P(0, 0, h + 11)], L >= 2 ? 'r1' : 't1');
  p.poly([P(0, 5, h + 6), P(5, 0, h + 6), P(0, 0, h + 11)], L >= 2 ? 'r2' : 't2');
  // Leiter
  p.line(P(5, 2, 0), P(4, 2, h), 't2');
  p.line(P(5, 4, 0), P(4, 4, h), 't2');
  // Späher mit Fernrohr
  const [sx, sy] = P(1, 4, h + 2);
  p.rect(sx, sy - 4, 2, 3, 'b1');
  p.set(sx, sy - 5, 'pl1');
  p.set(sx + 2, sy - 4 - (frame % 2), 'y1');
  if (L >= 2) flag(c, P(0, 0, h + 11), frame, 'b1', 'b2');
}

/** Kleines Pferd von der Seite (für Stall und Lager). */
function horse(c: Ctx, x: number, y: number, col: Col, mane: Col) {
  const { p, P } = c;
  const [sx, sy] = P(x, y);
  p.rect(sx - 3, sy - 5, 7, 3, col);
  p.rect(sx + 3, sy - 8, 2, 4, col);
  p.rect(sx + 4, sy - 8, 2, 2, col);
  p.set(sx + 3, sy - 9, mane); p.set(sx + 3, sy - 8, mane);
  p.set(sx - 4, sy - 5, mane); p.set(sx - 4, sy - 4, mane);
  for (const lx of [sx - 3, sx - 1, sx + 1, sx + 3]) p.rect(lx, sy - 2, 1, 2, col);
}

function stable(c: Ctx, L: number) {
  house(c, {
    x0: -7, x1: L >= 3 ? 4 : 2, y0: -7, y1: -1, h: 8, roofH: 6,
    wallL: 'a0', wallR: 'e2', timber: 'pl1', roof: L >= 4 ? ['s0', 's1', 's2'] : ['t0', 't1', 't2'], windows: 0, door: true,
  });
  const { p, P } = c;
  // Koppel
  for (let i = 0; i <= 3; i++) p.line(P(-6 + i * 4, 6, 0), P(-6 + i * 4, 6, 3), 't1');
  p.line(P(-6, 6, 3), P(6, 6, 3), 't2');
  p.line(P(6, 6, 0), P(6, 1, 0), 't1');
  horse(c, 0, 3, 'e2', 't0');
  if (L >= 2) horse(c, 5, -2, 'pl1', 's1');
  if (L >= 3) { const [hx, hy] = P(-5, 2); p.rect(hx - 2, hy - 3, 5, 3, 'y1'); }
}

/** Katapult von der Seite (für Werkstatt). */
function catapultModel(c: Ctx, x: number, y: number) {
  const { p, P } = c;
  const [sx, sy] = P(x, y);
  p.rect(sx - 6, sy - 3, 12, 2, 't1');
  p.blob(sx - 4, sy - 1, 1.6, 1.6, 't0');
  p.blob(sx + 4, sy - 1, 1.6, 1.6, 't0');
  p.line([sx - 2, sy - 3], [sx + 1, sy - 9], 't1');
  p.line([sx + 2, sy - 3], [sx + 1, sy - 9], 't1');
  p.line([sx + 1, sy - 6], [sx - 6, sy - 11], 't2');
  p.blob(sx - 6, sy - 11, 1.3, 1.3, 's1');
}

function workshop(c: Ctx, L: number) {
  const { p, P } = c;
  const h = 8;
  for (const [x, y] of [[-7, 2], [2, 2], [2, -7]] as Pt[]) p.line(P(x, y, 0), P(x, y, h), 't1');
  p.poly([P(-8, -8, h), P(3, -8, h), P(3, 3, h), P(-8, 3, h)], 't1');
  p.poly([P(-8, 3, h), P(3, 3, h), P(3, 3, h + 1.5), P(-8, 3, h + 1.5)], L >= 3 ? 'r1' : 't2');
  p.poly([P(3, 3, h), P(3, -8, h), P(3, -8, h + 1.5), P(3, 3, h + 1.5)], L >= 3 ? 'r2' : 'e3');
  catapultModel(c, -2, -2);
  logs(c, 3, 5, 3 + L);
  if (L >= 2) stones(c, -6, 5, 2);
  if (L >= 4) catapultModel(c, 5, 0);
}

/* ---------- Etappe 5: Gebäude der vier Spielwege ---------- */

/** Marktstand mit Stoffdach. */
function stall(c: Ctx, x: number, y: number, a: Col, b: Col) {
  const { p, P } = c;
  for (const [dx, dy] of [[0, 0], [4, 0], [4, -3]] as Pt[]) p.line(P(x + dx, y + dy, 0), P(x + dx, y + dy, 5), 't1');
  box(c, x, x + 4, y - 3, y, 0, 2, 't2', 'e3', 'e3');
  p.poly([P(x - 0.5, y + 0.5, 5), P(x + 4.5, y + 0.5, 5), P(x + 4.5, y - 3.5, 7), P(x - 0.5, y - 3.5, 7)], (xx) => (Math.floor(xx / 2) % 2 ? a : b));
  const [gx, gy] = P(x + 1.5, y - 1, 2);
  p.rect(gx - 1, gy - 1, 3, 1, 'a2');
  p.set(gx + 2, gy - 1, 'f2');
}

function market(c: Ctx, L: number, frame: number) {
  if (L >= 3) house(c, { x0: -8, x1: 0, y0: -8, y1: -3, h: 8, roofH: 5, wallL: 'pl0', wallR: 'pl1', timber: 't1', roof: ['r0', 'r1', 'r2'], windows: 2 });
  stall(c, -6, 4, 'r1', 'pl2');
  stall(c, 2, 2, 'b1', 'pl2');
  if (L >= 2) stall(c, 2, -4, 'y1', 'pl2');
  sack(c, -1, 6);
  barrel(c, 6, 6);
  if (L >= 2) crate(c, -2, 1);
  if (L >= 4) sack(c, 0, 7), barrel(c, 7, 4);
  flag(c, c.P(-1, 3, 0), frame, 'y0', 'y2');
}

function magetower(c: Ctx, L: number, frame: number) {
  const { p, P } = c;
  const h = 18 + Math.min(L, 5) * 2;
  const stoneL = brick('s1', 's0');
  const stoneR = brick('s2', 's1');
  box(c, -4, 4, -4, 4, 0, h, stoneL, stoneR, 's2');
  // Spitzdach in Lila
  const z = h;
  p.poly([P(-5, 5, z), P(5, 5, z), P(0, 0, z + 12)], 'v0');
  p.poly([P(5, 5, z), P(5, -5, z), P(0, 0, z + 12)], 'violet');
  p.set(...P(0, 0, z + 13), 'v2');
  // Leuchtende Fenster
  const glowCol: Col = frame === 1 ? 'v2' : 'violet';
  winL(c, 4, -1, h - 7, 2, 4, glowCol, 's0');
  winR(c, 4, -1, h - 14, 2, 4, glowCol);
  winL(c, 4, -2, 0, 3, 5, 't1', 's0');
  // Schwebende Funken
  const [sx, sy] = P(0, 0, z + 16 + frame);
  p.set(sx - 3, sy + (frame % 2), 'v2');
  p.set(sx + 4, sy + 2 - (frame % 2), 'violet');
  if (L >= 3) { p.blob(...P(6, 5, 2), 2, 2, (x) => (x % 2 ? 'violet' : 'v2')); }
}

/** Kleine Balliste oben auf dem Turm. */
function ballistaModel(c: Ctx, x: number, y: number, z: number) {
  const { p, P } = c;
  const [sx, sy] = P(x, y, z);
  p.rect(sx - 3, sy - 2, 7, 2, 't1');
  p.line([sx - 4, sy - 5], [sx + 1, sy - 2], 't0');
  p.line([sx - 4, sy + 1], [sx + 1, sy - 2], 't0');
  p.line([sx - 2, sy - 3], [sx + 5, sy - 3], 's3');
}

function tower(c: Ctx, L: number, frame: number) {
  const h = 16 + Math.min(L, 5) * 2;
  const stoneL = brick('s1', 's0');
  const stoneR = brick('s2', 's1');
  box(c, -4, 4, -4, 4, 0, h, stoneL, stoneR, 's2');
  crenels(c, -4, 4, -4, 4, h, stoneL);
  winL(c, 4, -1, h - 6, 1.5, 3, 'outline');
  winR(c, 4, -1, h - 9, 1.5, 3, 'outline');
  winL(c, 4, -2, 0, 3, 5, 't1', 't0');
  ballistaModel(c, 0, 0, h);
  if (L >= 3) banner(c, 4, 1.5, h - 2);
  if (L >= 4) flag(c, c.P(-3, -3, h + 2), frame, 'b1', 'b2');
}

function herohall(c: Ctx, L: number, frame: number) {
  const { p, P } = c;
  house(c, {
    x0: -8, x1: 6, y0: -7, y1: 1, h: 11, roofH: 7, storeys: 2,
    wallL: 's2', wallR: 's3', roof: ['y0', 'y1', 'y2'], windows: 3,
  });
  // Säulen vor dem Tor
  for (const x of [-3, 1]) box(c, x, x + 1, 2, 3, 0, 9, 'pl1', 'pl2', 'pl2');
  p.poly([P(-4, 3.5, 9), P(3, 3.5, 9), P(-0.5, 3.5, 12)], 'y1');
  winL(c, 1, -2, 0, 2.5, 6, 'outline', 'y0');
  banner(c, 1, -7, 10);
  banner(c, 1, 3.5, 10);
  // Statue
  const [sx, sy] = P(5, 6);
  p.rect(sx - 2, sy - 2, 5, 2, 's1');
  p.rect(sx - 1, sy - 8, 3, 6, 's2');
  p.set(sx, sy - 9, 's3');
  p.line([sx + 2, sy - 7], [sx + 2, sy - 12], 's3');
  if (L >= 2) flag(c, P(6, -7, 18), frame, 'y0', 'y2');
}

function warschool(c: Ctx, L: number, frame: number) {
  house(c, {
    x0: -8, x1: 3, y0: -8, y1: -2, h: 9, roofH: 6, storeys: 2,
    wallL: 's1', wallR: 's2', roof: ['b0', 'b1', 'b2'], windows: 2, chimney: L >= 2,
  });
  // Turnierschranke mit Schilden
  const { p, P } = c;
  p.line(P(-7, 4, 3), P(1, 4, 3), 't1');
  for (const x of [-7, -3, 1]) p.line(P(x, 4, 0), P(x, 4, 3), 't0');
  for (const [i, x] of [-5, -1].entries()) {
    const [sx, sy] = P(x, 4.2, 4);
    p.rect(sx - 1, sy - 3, 3, 4, i ? 'r1' : 'b1');
    p.set(sx, sy - 2, 'y1');
  }
  dummy(c, 5, 4);
  rack(c, 4, -1, 2 + Math.min(2, L));
  flag(c, P(3, -8, 17), frame, 'r1', 'r2');
}

function mercs(c: Ctx, L: number, frame: number) {
  const { p, P } = c;
  const tent = (x: number, y: number, a: Col, b: Col, hh = 9) => {
    p.poly([P(x - 4, y + 3), P(x + 3, y + 3), P(x, y, hh)], a);
    p.poly([P(x + 3, y + 3), P(x + 3, y - 4), P(x, y, hh)], b);
    const [dx, dy] = P(x - 0.5, y + 3);
    p.rect(dx - 1, dy - 4, 2, 4, 'outline');
  };
  tent(-3, -3, 'y0', 'y1', 11);
  tent(4, -5, 'b0', 'b1');
  if (L >= 3) tent(-6, 3, 'r0', 'r1');
  // Feuer
  const [fx, fy] = P(3, 4);
  p.rect(fx - 3, fy - 1, 6, 1, 't0');
  p.set(fx - 1, fy - 2 - (frame % 2), 'a1'); p.set(fx, fy - 3 - ((frame + 1) % 2), 'a2'); p.set(fx + 1, fy - 2, 'a1');
  c.smoke.push([fx - c.cx, fy - 4 - c.cy]);
  // Goldkiste und Waffenständer
  crate(c, 5, 6);
  const [gx, gy] = P(6.2, 7.2, 2.4);
  p.rect(gx - 1, gy - 1, 3, 1, 'y2');
  rack(c, -7, -6, 2 + Math.min(2, L));
  flag(c, P(-1, 6, 0), frame, 'y1', 'y2');
}

function hedge(c: Ctx, x0: number, x1: number, y0: number, y1: number) {
  box(c, x0, x1, y0, y1, 0, 2, 'f1', 'f2', 'f2');
}

function garden(c: Ctx, L: number, frame: number) {
  const { p, P } = c;
  // Weg
  p.poly([P(-1.5, -9), P(1.5, -9), P(1.5, 9), P(-1.5, 9)], 'pl0');
  p.poly([P(-9, -1.5), P(9, -1.5), P(9, 1.5), P(-9, 1.5)], 'pl0');
  hedge(c, -9, -2, -9, -8); hedge(c, -9, -8, -8, -2);
  hedge(c, 2, 9, 8, 9); hedge(c, 8, 9, 2, 8);
  if (L >= 2) { hedge(c, 2, 9, -9, -8); hedge(c, -9, -2, 8, 9); }
  // Blumenbeete
  const beds: Pt[] = L >= 2 ? [[-5, -5], [5, 5], [5, -5], [-5, 5]] : [[-5, -5], [5, 5]];
  for (const [i, [x, y]] of beds.entries()) {
    const [sx, sy] = P(x, y);
    p.blob(sx, sy - 1, 4, 2, (xx, yy) => ((xx + yy + i) % 3 === 0 ? (['pink', 'y2', 'violet', 'r2'] as Col[])[i] : 'g2'));
  }
  // Brunnen in der Mitte
  const [fx, fy] = P(0, 0);
  p.blob(fx, fy - 1, 5, 2.5, 's2');
  p.blob(fx, fy - 1, 3.5, 1.5, frame % 2 ? 'w2' : 'w1');
  p.rect(fx, fy - 6, 1, 5, 's3');
  p.set(fx - 1 + (frame % 2), fy - 7, 'w3');
  p.set(fx + 1 - (frame % 2), fy - 7, 'foam');
  if (L >= 3) {
    // Pavillon hinten und Rosenbogen
    for (const [x, y] of [[-8, -8], [-4, -8], [-8, -4]] as Pt[]) p.line(P(x, y, 0), P(x, y, 8), 'pl2');
    p.poly([P(-9, -3, 8), P(-3, -3, 8), P(-6, -6, 13)], 'b1');
    p.poly([P(-3, -3, 8), P(-3, -9, 8), P(-6, -6, 13)], 'b2');
    const [ax, ay] = P(0, 9);
    for (let i = -3; i <= 3; i++) p.set(ax + i, ay - 7 + Math.round((i * i) / 3), i % 2 ? 'pink' : 'f2');
  }
}

function cathedral(c: Ctx, L: number, frame: number) {
  const { p, P } = c;
  const stoneL = brick('pl0', 's2');
  const stoneR = brick('pl1', 's2');
  const h = 14;
  // Schiff
  box(c, -9, 3, -5, 3, 0, h, stoneL, stoneR, 'pl1');
  p.poly([P(-10, -1, h + 8), P(4, -1, h + 8), P(4, 4, h - 1), P(-10, 4, h - 1)], 's1');
  p.poly([P(4, 4, h - 1), P(4, -6, h - 1), P(4, -1, h + 8)], 'pl1');
  for (const x of [-7, -4, -1]) winL(c, 3, x, 5, 1.5, 5, frame === 1 ? 'b2' : 'b1', 's1');
  if (L >= 2) {
    // Turm vorn rechts
    const th = L >= 3 ? 30 : 22;
    box(c, 3, 9, -3, 3, 0, th, stoneL, stoneR, 'pl1');
    winL(c, 3, 4.5, 0, 3, 7, 't1', 's1');
    winR(c, 9, -1, th - 8, 2, 4, 'outline');
    p.poly([P(2.5, 3.5, th), P(9.5, 3.5, th), P(6, 0, th + (L >= 3 ? 14 : 6))], 's1');
    p.poly([P(9.5, 3.5, th), P(9.5, -3.5, th), P(6, 0, th + (L >= 3 ? 14 : 6))], 's2');
    if (L >= 3) {
      // Rosenfenster und goldenes Kreuz
      const [rx, ry] = P(6, 3, th - 12);
      p.blob(rx, ry, 2.5, 2.5, (x, y) => ((x + y) % 2 ? 'r2' : 'b2'));
      const [kx, ky] = P(6, 0, th + 14);
      p.rect(kx, ky - 4, 1, 4, 'y2'); p.rect(kx - 1, ky - 3, 3, 1, 'y2');
    }
  } else {
    // Baugerüst
    for (const x of [4, 8]) p.line(P(x, 3, 0), P(x, 3, 16), 't1');
    for (const z of [5, 10, 15]) p.line(P(4, 3, z), P(8, 3, z), 't2');
    stones(c, 6, 6, 3);
  }
}

function observatory(c: Ctx, L: number, frame: number) {
  const { p, P } = c;
  const stoneL = brick('s1', 's0');
  const stoneR = brick('s2', 's1');
  const h = 12 + Math.min(L, 3) * 4;
  // Nebengebäude
  box(c, -9, -3, -2, 5, 0, 7, stoneL, stoneR, 's2');
  p.poly([P(-9.5, 5.5, 7), P(-2.5, 5.5, 7), P(-2.5, -2.5, 7), P(-9.5, -2.5, 7)], 'b0');
  // Turm mit Kuppel
  box(c, -3, 5, -5, 3, 0, h, stoneL, stoneR, 's2');
  winL(c, 3, -1, 0, 3, 5, 't1', 's0');
  winL(c, 3, 0, h - 6, 1.5, 3, 'y1');
  const [dx, dy] = P(1, -1, h);
  p.blob(dx, dy - 2, 7, 6, (x, y) => (y > dy - 2 ? null : x < dx - 2 ? 'b0' : x < dx + 2 ? 'b1' : 'b2'));
  p.rect(dx - 7, dy - 2, 15, 1, 's0');
  // Spalt und Fernrohr
  p.rect(dx, dy - 8, 1, 6, 'outline');
  p.line([dx, dy - 5], [dx + 7, dy - 11], 'y0');
  p.line([dx + 1, dy - 5], [dx + 8, dy - 11], 'y1');
  // Sterne
  const tw = (frame % 2) as number;
  p.set(dx - 6, dy - 14 + tw, 'y2');
  if (L >= 2) p.set(dx + 10, dy - 16, tw ? 'y2' : 'foam');
  if (L >= 3) { p.set(dx - 10, dy - 10, 'v2'); flag(c, P(-6, 1, 7), frame, 'b1', 'b2'); }
}

function draw(type: BuildingType, level: number, frame: number, c: Ctx) {
  const L = level;
  switch (type) {
    case 'castle':
      castle(c, L, frame);
      break;
    case 'well':
      well(c);
      break;
    case 'house': {
      const big = L >= 3;
      house(c, {
        x0: big ? -6 : -5, x1: big ? 6 : 5, y0: big ? -5 : -4, y1: big ? 5 : 4,
        h: L >= 4 ? 14 : big ? 9 : 7, roofH: L >= 4 ? 8 : big ? 7 : 6, storeys: L >= 4 ? 2 : 1,
        wallL: 'pl0', wallR: 'pl1', timber: 't1',
        roof: L >= 5 ? ['s0', 's1', 's2'] : ['r0', 'r1', 'r2'],
        chimney: L >= 2, windows: L >= 3 ? 2 : 1, flowers: L >= 2,
      });
      if (L >= 5) flag(c, c.P(5.5, 0, 14 + 8), frame, 'b1', 'b2');
      break;
    }
    case 'woodcutter': {
      house(c, {
        x0: -7, x1: L >= 3 ? 1 : 0, y0: -7, y1: L >= 3 ? 0 : -1, h: L >= 3 ? 8 : 6, roofH: 5,
        wallL: 't1', wallR: 't2', roof: L >= 4 ? ['r0', 'r1', 'r2'] : ['t0', 't1', 't2'], chimney: L >= 5, windows: 1,
      });
      logs(c, 1, 5, 3 + L * 1.5);
      if (L >= 2) logs(c, -6, 6, L >= 4 ? 7 : 4);
      // Hackklotz mit Axt
      box(c, 4, 6, -4, -2, 0, 2, 't1', 'e3', 'e3');
      c.p.line(c.P(5, -3, 2), c.P(5, -3, 5), 't0');
      c.p.set(...c.P(5.5, -3, 5), 's3');
      break;
    }
    case 'quarry': {
      house(c, {
        x0: -7, x1: 0, y0: -7, y1: -1, h: L >= 3 ? 8 : 6, roofH: 4,
        wallL: 's1', wallR: 's2', roof: L >= 4 ? ['r0', 'r1', 'r2'] : ['t0', 't1', 't2'], windows: 1,
      });
      stones(c, 1, 3, 2 + L);
      if (L >= 3) {
        // Holzkran
        const { p, P } = c;
        p.line(P(3, -4, 0), P(3, -4, 14), 't1');
        p.line(P(3, -4, 14), P(7, -4, 12), 't1');
        p.line(P(7, -4, 12), P(7, -4, 6), 's0');
        box(c, 6.2, 7.8, -4.8, -3.2, 4, 1.6, 's1', 's3', 's2');
      }
      if (L >= 5) stones(c, -6, 4, 3);
      break;
    }
    case 'farm': {
      const inset = L >= 3 ? 0.5 : 1.5;
      field(c, frame % 4, inset, L >= 4);
      fence(c, inset);
      if (L >= 2)
        house(c, { x0: -8, x1: -4, y0: -8, y1: -4, h: 5, roofH: 3, wallL: 't1', wallR: 't2', roof: ['t0', 't1', 't2'], windows: 0, door: true });
      if (L >= 3) {
        const { p, P } = c;
        const [sx, sy] = P(2, 1);
        p.line([sx, sy], [sx, sy - 10], 't1');
        p.line([sx - 3, sy - 7], [sx + 3, sy - 7], 't1');
        p.rect(sx - 1, sy - 12, 3, 3, 'y1');
        p.rect(sx - 1, sy - 8, 3, 3, 'r1');
      }
      if (L >= 5) {
        const { p, P } = c;
        const [hx, hy] = P(6, -6);
        p.blob(hx, hy - 3, 3.5, 3.5, (x) => (x > hx ? 'y2' : 'y1'));
      }
      break;
    }
    case 'mill':
      mill(c, L, frame);
      break;
    case 'bakery':
      bakery(c, L);
      break;
    case 'storehouse':
      storehouse(c, L);
      break;
    case 'guardhouse':
      guardhouse(c, frame);
      break;
    case 'tavern':
      tavern(c);
      break;
    case 'mine':
      mine(c, L);
      break;
    case 'smelter':
      smelter(c, L, frame);
      break;
    case 'smithy':
      smithy(c, L, frame);
      break;
    case 'barracks':
      barracks(c, L, frame);
      break;
    case 'range':
      range(c, L);
      break;
    case 'scout':
      scout(c, L, frame);
      break;
    case 'stable':
      stable(c, L);
      break;
    case 'workshop':
      workshop(c, L);
      break;
    case 'market': market(c, L, frame); break;
    case 'magetower': magetower(c, L, frame); break;
    case 'tower': tower(c, L, frame); break;
    case 'herohall': herohall(c, L, frame); break;
    case 'warschool': warschool(c, L, frame); break;
    case 'mercs': mercs(c, L, frame); break;
    case 'garden': garden(c, L, frame); break;
    case 'cathedral': cathedral(c, L, frame); break;
    case 'observatory': observatory(c, L, frame); break;
    case 'fisher': {
      house(c, {
        x0: -6, x1: L >= 3 ? 2 : 1, y0: -6, y1: L >= 3 ? 1 : 0, h: L >= 4 ? 8 : 6, roofH: 5,
        wallL: 't2', wallR: 'e3', timber: 't0', roof: ['b0', 'b1', 'b2'], windows: 1, chimney: L >= 5,
      });
      const { p, P } = c;
      // Trockengestell mit Fischen
      p.line(P(3, 4, 0), P(3, 4, 6), 't1');
      p.line(P(7, 4, 0), P(7, 4, 6), 't1');
      p.line(P(3, 4, 6), P(7, 4, 6), 't0');
      for (let i = 0; i < Math.min(4, L + 1); i++) {
        const [fx, fy] = P(3.8 + i, 4, 5);
        p.set(fx, fy + 1, 's2');
        p.set(fx, fy + 2, 's3');
        p.set(fx, fy + 3, 's2');
      }
      if (L >= 2) {
        // Netz
        for (let i = 0; i < 4; i++) p.line(P(-6 + i, 6, 0), P(-5 + i, 6, 3), 'pl0');
      }
      if (L >= 3) {
        // Kleines Boot
        const [bx, by] = P(4, -3);
        p.poly([[bx - 6, by - 2], [bx + 6, by - 2], [bx + 4, by + 1], [bx - 4, by + 1]], (x) => (x > bx ? 't2' : 't1'));
        p.line([bx - 6, by - 2], [bx + 6, by - 2], 'e3');
      }
      break;
    }
  }
}

const FRAMES: Partial<Record<BuildingType, number>> = { castle: 3, farm: 4, house: 3, mill: 4, smelter: 3, smithy: 3, guardhouse: 3, barracks: 3, scout: 3,
  market: 3, magetower: 3, tower: 3, herohall: 3, warschool: 3, mercs: 3, garden: 2, cathedral: 2, observatory: 3 };

export function buildingSprite(type: BuildingType, level: number): BuildingSprite {
  const W = 44;
  const H = type === 'castle' || type === 'cathedral' ? 76 : type === 'scout' || type === 'magetower' || type === 'tower' || type === 'observatory' ? 64 : 52;
  const cx = 22, cy = H - 10;
  const smoke: Pt[] = [];
  const n = FRAMES[type] ?? 1;
  const lights = new Px(W, H);
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < n; f++) {
    const p = new Px(W, H);
    const c: Ctx = { p, P: isoP(cx, cy), smoke: f === 0 ? smoke : [], cx, cy, lights: f === 0 ? lights : undefined };
    draw(type, level, f, c);
    frames.push(p.outline().c);
  }
  return { frames, ax: cx, ay: cy, smoke, lights: lights.c };
}

/** Banditenlager an der Grenze: Zelte, Lagerfeuer, Fahne. Bild 0–2 für Feuer und Fahne. */
export function campSprite(): BuildingSprite {
  const W = 44, H = 52, cx = 22, cy = H - 10;
  const smoke: Pt[] = [];
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < 3; f++) {
    const p = new Px(W, H);
    const P = isoP(cx, cy);
    const c: Ctx = { p, P, smoke: f === 0 ? smoke : [], cx, cy };
    // Palisade hinten
    for (let i = 0; i < 7; i++) {
      const [sx, sy] = P(-7 + i * 2, -7);
      p.rect(sx, sy - 7, 2, 7, i % 2 ? 't1' : 't2');
      p.set(sx, sy - 8, 't2');
    }
    // Zelte
    const tent = (x: number, y: number, a: Col, b: Col) => {
      p.poly([P(x - 4, y + 3), P(x + 3, y + 3), P(x, y, 9)], a);
      p.poly([P(x + 3, y + 3), P(x + 3, y - 4), P(x, y, 9)], b);
      const [dx, dy] = P(x - 0.5, y + 3);
      p.rect(dx - 1, dy - 4, 2, 4, 'outline');
    };
    tent(-3, -2, 'r0', 'r1');
    tent(4, -5, 'e1', 'e2');
    // Lagerfeuer
    const [fx, fy] = P(3, 4);
    p.rect(fx - 3, fy - 1, 6, 1, 't0');
    p.set(fx - 1, fy - 2 - (f % 2), 'a1'); p.set(fx, fy - 3 - ((f + 1) % 2), 'a2'); p.set(fx + 1, fy - 2, 'a1');
    p.set(fx, fy - 2, 'y2');
    c.smoke.push([fx - cx, fy - 4 - cy]);
    // Fahne der Banditen
    flag(c, P(-6, 4, 2), f, 'outline', 'r1');
    // Kiste mit Beute
    crate(c, -5, 6);
    frames.push(p.outline().c);
  }
  return { frames, ax: cx, ay: cy, smoke };
}

/** Lager des Räuberkönigs: größer, mit Prunkzelt, zwei Feuern und Kronenbanner. */
export function bossCampSprite(): BuildingSprite {
  const W = 56, H = 64, cx = 28, cy = H - 12;
  const smoke: Pt[] = [];
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < 3; f++) {
    const p = new Px(W, H);
    const P = isoP(cx, cy);
    const c: Ctx = { p, P, smoke: f === 0 ? smoke : [], cx, cy };
    // Palisade rundum hinten
    for (let i = 0; i < 9; i++) {
      const [sx, sy] = P(-9 + i * 2, -9);
      p.rect(sx, sy - 9, 2, 9, i % 2 ? 't0' : 't1');
      p.set(sx, sy - 10, 't2');
    }
    for (let i = 0; i < 5; i++) {
      const [sx, sy] = P(-9, -7 + i * 2);
      p.rect(sx, sy - 8, 2, 8, i % 2 ? 't0' : 't1');
    }
    // Prunkzelt
    p.poly([P(-6, 5), P(5, 5), P(0, 0, 16)], 'r1');
    p.poly([P(5, 5), P(5, -6), P(0, 0, 16)], 'r0');
    for (const z of [5, 10]) {
      const [a0, a1] = [P(-5, 5, z * 0.3), P(5, 5, z * 0.3)];
      p.line(a0, a1, 'y1');
    }
    const [dx, dy] = P(-0.5, 5);
    p.rect(dx - 2, dy - 6, 4, 6, 'outline');
    p.set(dx, dy - 7, 'y2');
    const [tx, ty] = P(0, 0, 16);
    p.rect(tx, ty - 6, 1, 6, 't0');
    p.rect(tx + 1, ty - 6, 4, 3, 'y1');
    // Zwei Feuer
    for (const [ox, oy] of [[6, 7], [-7, 6]] as [number, number][]) {
      const [fx, fy] = P(ox, oy);
      p.rect(fx - 3, fy - 1, 6, 1, 't0');
      p.set(fx - 1, fy - 2 - (f % 2), 'a1'); p.set(fx, fy - 3 - ((f + 1) % 2), 'a2'); p.set(fx + 1, fy - 2, 'a1');
      p.set(fx, fy - 2, 'y2');
      c.smoke.push([fx - cx, fy - 4 - cy]);
    }
    // Banner mit Krone
    flag(c, P(-8, 7, 2), f, 'r0', 'y1');
    crate(c, 7, -3);
    crate(c, 8, 0);
    frames.push(p.outline().c);
  }
  return { frames, ax: cx, ay: cy, smoke };
}

/* ---------- Etappe 6: Lager der anderen Fraktionen und Tierbauten ---------- */

export type CampStyle = 'bandits' | 'orcs' | 'undead' | 'beasts' | 'den';

function spriteFrames(W: number, H: number, n: number, draw: (c: Ctx, f: number) => void): BuildingSprite {
  const cx = Math.round(W / 2), cy = H - (H > 56 ? 12 : 10);
  const smoke: Pt[] = [];
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < n; f++) {
    const p = new Px(W, H);
    const c: Ctx = { p, P: isoP(cx, cy), smoke: f === 0 ? smoke : [], cx, cy };
    draw(c, f);
    frames.push(p.outline().c);
  }
  return { frames, ax: cx, ay: cy, smoke };
}

function campfire(c: Ctx, x: number, y: number, f: number) {
  const { p, P } = c;
  const [fx, fy] = P(x, y);
  p.rect(fx - 3, fy - 1, 6, 1, 't0');
  p.set(fx - 1, fy - 2 - (f % 2), 'a1'); p.set(fx, fy - 3 - ((f + 1) % 2), 'a2'); p.set(fx + 1, fy - 2, 'a1');
  p.set(fx, fy - 2, 'y2');
  c.smoke.push([fx - c.cx, fy - 4 - c.cy]);
}

function hideTent(c: Ctx, x: number, y: number, a: Col, b: Col, h = 9) {
  const { p, P } = c;
  p.poly([P(x - 4, y + 3), P(x + 3, y + 3), P(x, y, h)], a);
  p.poly([P(x + 3, y + 3), P(x + 3, y - 4), P(x, y, h)], b);
  const [dx, dy] = P(x - 0.5, y + 3);
  p.rect(dx - 1, dy - 4, 2, 4, 'outline');
  const [tx, ty] = P(x, y, h);
  p.line([tx, ty], [tx - 2, ty - 3], 't1');
  p.line([tx, ty], [tx + 2, ty - 3], 't1');
}

function skullPole(c: Ctx, x: number, y: number) {
  const { p, P } = c;
  const [sx, sy] = P(x, y);
  p.rect(sx, sy - 10, 1, 10, 't0');
  p.rect(sx - 1, sy - 13, 3, 3, 'pl2');
  p.set(sx - 1, sy - 12, 'outline'); p.set(sx + 1, sy - 12, 'outline');
  p.line([sx - 3, sy - 9], [sx + 3, sy - 9], 't1');
}

function grave(c: Ctx, x: number, y: number) {
  const { p, P } = c;
  const [sx, sy] = P(x, y);
  p.rect(sx - 1, sy - 5, 3, 5, 's1');
  p.set(sx, sy - 6, 's1');
  p.set(sx + 1, sy - 4, 's2');
  p.rect(sx - 2, sy, 5, 1, 'e1');
}

function wisp(c: Ctx, x: number, y: number, z: number, f: number) {
  const [sx, sy] = c.P(x, y, z + f);
  c.p.set(sx, sy, f === 1 ? 'v2' : 'violet');
  c.p.set(sx, sy + 1, 'v0');
}

function bones(c: Ctx, x: number, y: number) {
  const [sx, sy] = c.P(x, y);
  c.p.line([sx - 2, sy - 1], [sx + 2, sy], 'pl2');
  c.p.set(sx - 2, sy - 2, 'pl2'); c.p.set(sx + 2, sy + 1, 'pl2');
}

function cave(c: Ctx, w: number, h: number, glow: boolean, f: number) {
  const { p, P } = c;
  // Felsen als Hügel mit dunklem Eingang
  const [x0, y0] = P(-w, 0), [x1, y1] = P(0, w), [x2] = P(w, 0);
  const [tx, ty] = P(-2, -2, h);
  p.poly([[x0, y0], [tx - 6, ty + 4], [tx, ty], [tx + 8, ty + 3], [x2, P(w, 0)[1]], [x1, y1]], (x, y) => ((x + y) % 7 === 0 ? 's0' : x > tx ? 's2' : 's1'));
  const [ex, ey] = P(0, 2);
  p.blob(ex, ey - 3, 4, 3.5, (_x, y) => (y > ey - 1 ? null : 'outline'));
  if (glow) { p.set(ex - 1, ey - 4, f === 1 ? 'y2' : 'r2'); p.set(ex + 1, ey - 4, f === 1 ? 'y2' : 'r2'); }
}

export function campSpriteOf(style: CampStyle): BuildingSprite {
  if (style === 'bandits') return campSprite();
  return spriteFrames(44, 52, 3, (c, f) => {
    if (style === 'orcs') {
      hideTent(c, -3, -2, 'e1', 'e2', 10);
      hideTent(c, 4, -5, 'g0', 'g1');
      campfire(c, 3, 4, f);
      skullPole(c, -6, 4);
      flag(c, c.P(6, -2, 6), f, 'g0', 'g2');
    } else if (style === 'undead') {
      // Gruft mit Grabsteinen und Irrlichtern
      box(c, -5, 2, -6, 0, 0, 7, brick('s0', 'outline'), brick('s1', 's0'), 's1');
      c.p.poly([c.P(-6, 1, 7), c.P(3, 1, 7), c.P(-1.5, -2.5, 12)], 's0');
      winL(c, 0, -3, 0, 2.5, 4, 'outline');
      for (const [x, y] of [[4, 2], [6, -2], [-6, 4], [1, 5]] as Pt[]) grave(c, x, y);
      wisp(c, 5, 4, 6, f);
      wisp(c, -4, 6, 8, (f + 1) % 3);
    } else if (style === 'beasts') {
      cave(c, 8, 10, true, f);
      bones(c, 5, 5); bones(c, -5, 6); bones(c, 2, 7);
    } else {
      // Tierbau: kleiner Erdhügel mit Loch
      const [hx, hy] = c.P(0, 0);
      c.p.blob(hx, hy - 3, 8, 4, (x, y) => (y < hy - 4 ? 'e2' : x > hx ? 'e2' : 'e1'));
      c.p.blob(hx - 1, hy - 2, 2.5, 1.8, 'outline');
      bones(c, 5, 4);
      const [gx, gy] = c.P(-5, 4);
      for (let i = 0; i < 3; i++) c.p.set(gx + i * 2, gy - 1 - (i % 2), 'g2');
    }
  });
}

export function bossSpriteOf(f: CampStyle): BuildingSprite {
  if (f === 'bandits' || f === 'den') return bossCampSprite();
  return spriteFrames(56, 64, 3, (c, fr) => {
    const { p, P } = c;
    if (f === 'orcs') {
      // Große Hütte mit Hörnern, Pfähle, zwei Feuer
      for (let i = 0; i < 9; i++) { const [sx, sy] = P(-9 + i * 2, -9); p.rect(sx, sy - 9, 2, 9, i % 2 ? 'e0' : 'e1'); p.set(sx, sy - 10, 'pl2'); }
      box(c, -6, 5, -6, 5, 0, 8, 'e1', 'e2', 'e2');
      p.poly([P(-7, 6, 8), P(6, 6, 8), P(6, -7, 8), P(-0.5, -0.5, 20)], (x) => (x > c.cx ? 'g0' : 'm1'));
      const [hx, hy] = P(-0.5, -0.5, 20);
      p.line([hx, hy], [hx - 6, hy - 6], 'pl2');
      p.line([hx, hy], [hx + 6, hy - 6], 'pl2');
      winL(c, 5, -2, 0, 3, 5, 'outline');
      skullPole(c, -8, 7);
      skullPole(c, 8, 7);
      campfire(c, 7, 2, fr);
      flag(c, P(-8, 0, 9), fr, 'g0', 'g2');
    } else if (f === 'undead') {
      // Schwarzer Turm des Lichkönigs mit violettem Leuchten
      box(c, -4, 4, -4, 4, 0, 30, brick('s0', 'outline'), brick('s1', 's0'), 's1');
      crenels(c, -4, 4, -4, 4, 30, brick('s0', 'outline'));
      winL(c, 4, -1, 22, 2, 4, fr === 1 ? 'v2' : 'violet');
      winR(c, 4, -1, 15, 2, 4, fr === 1 ? 'v2' : 'violet');
      winL(c, 4, -2, 0, 3, 6, 'outline');
      const [tx, ty] = P(0, 0, 33);
      p.blob(tx, ty - 3, 3, 3, fr === 2 ? 'v2' : 'violet');
      for (const [x, y] of [[7, 6], [-7, 5], [6, -5], [-3, 8], [9, 1]] as Pt[]) grave(c, x, y);
      wisp(c, 7, 4, 8, fr); wisp(c, -6, 7, 10, (fr + 2) % 3);
    } else {
      // Drachenhort: großer Fels mit glühenden Augen und Goldhaufen
      cave(c, 12, 22, true, fr);
      const [gx, gy] = P(6, 7);
      p.blob(gx, gy - 2, 5, 2.5, (x, y) => ((x + y) % 3 ? 'y1' : 'y2'));
      bones(c, -7, 7); bones(c, -3, 9); bones(c, 9, 2);
      const [sx, sy] = P(-2, -2, 22);
      if (fr !== 2) c.smoke.push([sx - c.cx, sy - c.cy]);
    }
  });
}
