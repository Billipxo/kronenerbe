import { mulberry32 } from '../game/rng';
import type { Col } from './palette';
import { Px } from './pixel';

/** Ein Sprite mit Ankerpunkt (Fußpunkt auf dem Boden). */
export interface Sprite {
  frames: HTMLCanvasElement[];
  ax: number;
  ay: number;
}

const shade = (dx: number, dy: number, dark: Col, mid: Col, light: Col): Col => {
  // Licht von oben rechts.
  const v = dx * 0.7 - dy * 0.7;
  return v > 0.35 ? light : v < -0.35 ? dark : mid;
};

/** Laubbaum (rund), Herbstbaum oder Birke. Drei Bilder für das Wiegen im Wind. */
export function leafTree(seed: number, kind: 'oak' | 'autumn' | 'birch'): Sprite {
  const rnd = mulberry32(seed);
  const w = 20, h = 28;
  const cols: [Col, Col, Col] =
    kind === 'autumn' ? (rnd() < 0.5 ? ['a0', 'a1', 'a2'] : ['r0', 'a1', 'y1']) : kind === 'birch' ? ['g0', 'g1', 'g2'] : ['f0', 'f1', 'f2'];
  const blobs = Array.from({ length: 5 + Math.floor(rnd() * 3) }, () => ({
    x: 10 + (rnd() - 0.5) * 8,
    y: 10 + (rnd() - 0.5) * 7,
    r: 3 + rnd() * 2.5,
  }));
  const frames = [-1, 0, 1].map((sway) => {
    const p = new Px(w, h);
    // Stamm
    const trunk: Col = kind === 'birch' ? 'pl2' : 't1';
    for (let y = 13; y < h - 2; y++) {
      p.set(9, y, trunk);
      p.set(10, y, kind === 'birch' ? 'pl1' : 't2');
      if (kind === 'birch' && (y * 7 + seed) % 4 === 0) p.set(9 + (y % 2), y, 'outline');
    }
    p.set(8, h - 3, 't0');
    p.set(11, h - 3, 't1');
    for (const b of blobs)
      p.blob(b.x + sway, b.y, b.r, b.r * 0.9, (x, y) => shade((x - b.x - sway) / b.r, (y - b.y) / b.r, cols[0], cols[1], cols[2]));
    // Glanzlichter
    for (let i = 0; i < 6; i++) {
      const b = blobs[i % blobs.length];
      p.set(b.x + sway + b.r * 0.3, b.y - b.r * 0.4, cols[2]);
    }
    return p.outline().c;
  });
  return { frames, ax: 10, ay: h - 2 };
}

export function pineTree(seed: number, snowy = false): Sprite {
  const rnd = mulberry32(seed);
  const w = 16, h = 30;
  const tiers = 3 + Math.floor(rnd() * 2);
  const frames = [-1, 0, 1].map((sway) => {
    const p = new Px(w, h);
    p.rect(7, h - 6, 2, 4, 't1');
    for (let i = 0; i < tiers; i++) {
      const top = 2 + i * 5;
      const bottom = top + 10;
      const half = 3 + i * 1.3;
      const off = sway * (1 - i / tiers);
      p.poly(
        [
          [8 + off, top],
          [8 + half + 1 + off * 0.5, bottom],
          [8 - half - 1 + off * 0.5, bottom],
        ],
        (x) => (x >= 8 + off ? (x > 9 + off ? 'p2' : 'p1') : x < 6 + off ? 'p0' : 'p1'),
      );
      if (snowy) p.line([8 - half + off, bottom - 1], [8 + half + off, bottom - 1], 'pl2');
    }
    return p.outline().c;
  });
  return { frames, ax: 8, ay: h - 3 };
}

export function bush(seed: number, berries: boolean): Sprite {
  const rnd = mulberry32(seed);
  const p = new Px(12, 10);
  p.blob(4.5, 6, 3.5, 3, (x, y) => shade((x - 4.5) / 3.5, (y - 6) / 3, 'f0', 'f1', 'f2'));
  p.blob(7.5, 5.5, 3.5, 3.2, (x, y) => shade((x - 7.5) / 3.5, (y - 5.5) / 3, 'f0', 'f1', 'f2'));
  if (berries) for (let i = 0; i < 5; i++) p.set(3 + rnd() * 7, 4 + rnd() * 4, rnd() < 0.5 ? 'r1' : 'violet');
  return { frames: [p.outline().c], ax: 6, ay: 9 };
}

export function rock(seed: number, big: boolean): Sprite {
  const rnd = mulberry32(seed);
  if (!big) {
    const p = new Px(8, 6);
    p.blob(4, 3.5, 2.5 + rnd(), 2, (x, y) => shade((x - 4) / 3, (y - 3.5) / 2, 's0', 's1', 's2'));
    return { frames: [p.outline().c], ax: 4, ay: 5 };
  }
  // Felsgruppe für Berge
  const w = 30, h = 26;
  const p = new Px(w, h);
  const peaks = [
    { x: 15 + (rnd() - 0.5) * 4, top: 2 + rnd() * 3, half: 10 },
    { x: 8 + rnd() * 2, top: 9 + rnd() * 3, half: 7 },
    { x: 22 + rnd() * 2, top: 10 + rnd() * 3, half: 6 },
  ];
  for (const k of peaks) {
    p.poly(
      [
        [k.x, k.top],
        [k.x + k.half, h - 4],
        [k.x - k.half, h - 4],
      ],
      (x, y) => {
        if (y < k.top + 3 && k.top < 6) return 'pl2'; // Schneekappe
        return x >= k.x ? (x > k.x + k.half * 0.5 ? 's3' : 's2') : x < k.x - k.half * 0.5 ? 's0' : 's1';
      },
    );
    p.line([k.x, k.top + 2], [k.x - 2, k.top + 8], 's0');
  }
  return { frames: [p.outline().c], ax: 15, ay: h - 4 };
}

/** Kleine Bodendetails ohne Umrandung (sonst würden sie zu dunklen Klecksen). */
export function flower(col: Col): Sprite {
  const p = new Px(3, 4);
  p.set(1, 2, 'g0');
  p.set(1, 3, 'g0');
  p.set(1, 1, col);
  p.set(0, 1, col);
  p.set(2, 1, col);
  p.set(1, 0, col);
  p.set(1, 1, 'y2');
  return { frames: [p.c], ax: 1, ay: 3 };
}

export function grassTuft(seed: number): Sprite {
  const rnd = mulberry32(seed);
  const p = new Px(5, 4);
  for (let i = 0; i < 3; i++) {
    const x = 1 + i;
    const hgt = 2 + Math.floor(rnd() * 2);
    for (let y = 0; y < hgt; y++) p.set(x + (y === hgt - 1 ? i - 1 : 0), 3 - y, y > 1 ? 'g3' : 'g2');
  }
  return { frames: [p.c], ax: 2, ay: 3 };
}

export function reeds(): Sprite {
  const p = new Px(7, 9);
  for (const [x, hgt] of [[1, 6], [3, 8], [5, 5]] as [number, number][]) {
    for (let y = 0; y < hgt; y++) p.set(x, 8 - y, y > hgt - 3 ? 'g2' : 'g1');
    p.set(x, 8 - hgt, 't1');
    p.set(x, 9 - hgt, 't1');
  }
  return { frames: [p.c], ax: 3, ay: 8 };
}

export function lily(): Sprite {
  const p = new Px(7, 5);
  p.blob(3.5, 2.5, 3, 1.8, (x, y) => (x === 3 && y <= 2 ? null : shade((x - 3.5) / 3, (y - 2.5) / 2, 'g0', 'g1', 'g2')));
  p.set(4, 1, 'pink');
  p.set(5, 1, 'pl2');
  return { frames: [p.c], ax: 3, ay: 3 };
}

export function mushroom(): Sprite {
  const p = new Px(5, 5);
  p.rect(2, 3, 1, 2, 'pl1');
  p.rect(1, 1, 3, 2, 'r1');
  p.set(0, 2, 'r1');
  p.set(4, 2, 'r1');
  p.set(2, 1, 'pl2');
  return { frames: [p.outline().c], ax: 2, ay: 4 };
}

/* ---------- Etappe 6: Pflanzen der Landschaften ---------- */

/** Palme mit gebogenem Stamm (Wüste, Oase). */
export function palm(seed: number): Sprite {
  const rnd = mulberry32(seed);
  const w = 22, h = 30;
  const bend = rnd() < 0.5 ? -1 : 1;
  const frames = [-1, 0, 1].map((sway) => {
    const p = new Px(w, h);
    let x = 11;
    for (let y = h - 2; y > 9; y--) {
      const k = (h - 2 - y) / (h - 11);
      x = 11 + bend * Math.round(k * k * 3);
      p.set(x, y, (y % 3) ? 'd1' : 'd0');
      p.set(x + 1, y, 'd2');
    }
    const tx = x + sway, ty = 9;
    for (const [dx, dy, len] of [[-1, 0, 7], [1, 0, 7], [-1, 1, 5], [1, 1, 5], [0, -1, 3]] as [number, number, number][])
      for (let i = 1; i <= len; i++) {
        const px = tx + dx * i, py = ty + dy * i + Math.floor((i * i) / 10);
        p.set(px, py, i < 3 ? 'f1' : 'f2');
        if (dy >= 0) p.set(px, py + 1, 'f0');
      }
    p.set(tx, ty + 1, 't0');
    p.set(tx + 1, ty + 1, 't1');
    return p.outline().c;
  });
  return { frames, ax: 11, ay: h - 2 };
}

/** Kaktus mit Armen. */
export function cactus(seed: number): Sprite {
  const rnd = mulberry32(seed);
  const p = new Px(12, 16);
  const hgt = 9 + Math.floor(rnd() * 4);
  p.rect(5, 15 - hgt, 3, hgt, 'g1');
  p.rect(7, 15 - hgt, 1, hgt, 'g2');
  if (rnd() < 0.8) { p.rect(2, 10 - Math.floor(rnd() * 3), 2, 3, 'g1'); p.rect(2, 12, 4, 1, 'g1'); }
  if (rnd() < 0.7) { p.rect(9, 8, 2, 4, 'g2'); p.rect(7, 11, 3, 1, 'g1'); }
  if (rnd() < 0.4) p.set(6, 15 - hgt - 1, 'pink');
  return { frames: [p.outline().c], ax: 6, ay: 15 };
}

/** Dürrer Busch (Wüste) oder Gestrüpp. */
export function dryBush(seed: number): Sprite {
  const rnd = mulberry32(seed);
  const p = new Px(10, 8);
  for (let i = 0; i < 6; i++) p.line([5, 7], [1 + rnd() * 8, 1 + rnd() * 4], i % 2 ? 'd0' : 't2');
  return { frames: [p.c], ax: 5, ay: 7 };
}

/** Sandstein-Tafelberg für Berge in der Wüste. */
export function mesa(seed: number): Sprite {
  const rnd = mulberry32(seed);
  const w = 30, h = 24;
  const p = new Px(w, h);
  const tops = [{ x0: 4, x1: 18, top: 4 + rnd() * 3 }, { x0: 14, x1: 27, top: 9 + rnd() * 3 }];
  for (const t of tops) {
    p.poly([[t.x0 + 2, t.top], [t.x1 - 2, t.top], [t.x1, h - 4], [t.x0, h - 4]], (x, y) => {
      if (y < t.top + 2) return 'd3';
      if ((y - Math.round(t.top)) % 5 === 0) return 'd0';
      return x > (t.x0 + t.x1) / 2 ? 'd2' : 'd1';
    });
  }
  return { frames: [p.outline().c], ax: 15, ay: h - 4 };
}

/** Schneeverwehung. */
export function snowdrift(seed: number): Sprite {
  const rnd = mulberry32(seed);
  const p = new Px(12, 6);
  p.blob(6, 4, 4 + rnd() * 1.5, 2, (x, y) => (y < 3 ? 'n3' : x > 6 ? 'n2' : 'n1'));
  return { frames: [p.c], ax: 6, ay: 5 };
}

/** Eisbrocken am Ufer. */
export function iceChunk(seed: number): Sprite {
  const rnd = mulberry32(seed);
  const p = new Px(8, 6);
  p.poly([[1, 5], [3 + rnd() * 2, 1], [7, 5]], (x) => (x > 4 ? 'n3' : 'w3'));
  return { frames: [p.outline().c], ax: 4, ay: 5 };
}

/** Knorriger Sumpfbaum mit hängendem Moos. */
export function swampTree(seed: number): Sprite {
  const rnd = mulberry32(seed);
  const w = 22, h = 28;
  const branches = Array.from({ length: 4 }, () => ({ dx: (rnd() - 0.5) * 14, dy: 6 + rnd() * 6 }));
  const frames = [-1, 0, 1].map((sway) => {
    const p = new Px(w, h);
    p.line([10, h - 2], [11, 12], 'm0');
    p.line([11, h - 2], [12, 12], 'm1');
    p.set(8, h - 2, 'm0'); p.set(13, h - 2, 'm0');
    for (const b of branches) {
      p.line([11, 13], [11 + b.dx + sway, b.dy], 'm0');
      p.blob(11 + b.dx + sway, b.dy - 1, 3, 2, (x, y) => ((x + y) % 3 ? 'm2' : 'f0'));
      for (let i = 1; i < 4; i++) p.set(11 + b.dx + sway, b.dy + i, i % 2 ? 'g0' : 'm2');
    }
    return p.outline().c;
  });
  return { frames, ax: 11, ay: h - 2 };
}

/** Rohrkolben im Sumpf. */
export function cattail(): Sprite {
  const p = new Px(6, 10);
  for (const [x, hgt] of [[1, 7], [4, 9]] as [number, number][]) {
    for (let y = 0; y < hgt; y++) p.set(x, 9 - y, 'm2');
    p.rect(x, 9 - hgt, 1, 3, 't1');
  }
  p.set(2, 5, 'g1'); p.set(3, 6, 'g1');
  return { frames: [p.c], ax: 3, ay: 9 };
}

/** Kahler, toter Baum (Sumpf, Schnee). */
export function deadTree(seed: number): Sprite {
  const rnd = mulberry32(seed);
  const p = new Px(16, 22);
  p.line([8, 21], [8, 6], 't1');
  p.line([9, 21], [9, 8], 't2');
  for (let i = 0; i < 4; i++) {
    const y = 8 + i * 3;
    p.line([8, y], [8 + (i % 2 ? 1 : -1) * (3 + rnd() * 3), y - 3], 't1');
  }
  return { frames: [p.outline().c], ax: 8, ay: 21 };
}
