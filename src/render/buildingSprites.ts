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
}

type P3 = (x: number, y: number, z?: number) => Pt;

interface Ctx {
  p: Px;
  P: P3;
  smoke: Pt[];
  cx: number;
  cy: number;
}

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
}

/** Fenster auf der rechten Wand (x = x1). */
function winR(c: Ctx, x1: number, y: number, z: number, w: number, h: number, col: Col) {
  const { p, P } = c;
  p.poly([P(x1, y + w, z), P(x1, y, z), P(x1, y, z + h), P(x1, y + w, z + h)], col);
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

const FRAMES: Partial<Record<BuildingType, number>> = { castle: 3, farm: 4, house: 3 };

export function buildingSprite(type: BuildingType, level: number): BuildingSprite {
  const W = 44;
  const H = type === 'castle' ? 76 : 52;
  const cx = 22, cy = H - 10;
  const smoke: Pt[] = [];
  const n = FRAMES[type] ?? 1;
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < n; f++) {
    const p = new Px(W, H);
    const c: Ctx = { p, P: isoP(cx, cy), smoke: f === 0 ? smoke : [], cx, cy };
    draw(type, level, f, c);
    frames.push(p.outline().c);
  }
  return { frames, ax: cx, ay: cy, smoke };
}
