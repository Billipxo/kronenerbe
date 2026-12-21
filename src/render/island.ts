import { hash } from '../game/rng';
import { blockOf, BLOCK, blockXY, frontierBlocks, isOwned } from '../game/land';
import { buildingAt, tileAt } from '../game/sim';
import type { GameState } from '../game/types';
import { biomeOf, seasonAt } from '../game/world';
import type { Col } from './palette';
import { PAL } from './palette';
import { Px } from './pixel';
import type { Sprite } from './vegetation';
import { bush, cactus, cattail, deadTree, dryBush, flower, grassTuft, iceChunk, leafTree, lily, mesa, mushroom, palm, pineTree, reeds, rock, snowdrift, swampTree } from './vegetation';

export const TILE_W = 32;
export const TILE_H = 16;
export const PAD = 6;
export const MAX_DEPTH = 56;

/** Obere Ecke eines Feldes in Weltkoordinaten. */
export function tileTop(tx: number, ty: number): [number, number] {
  return [(tx - ty) * 16, (tx + ty) * 8];
}

/** Lokale Kachelkoordinate (-8..8) → Welt. */
export function local(tx: number, ty: number, lx: number, ly: number): [number, number] {
  const [sx, sy] = tileTop(tx, ty);
  return [sx + (lx - ly), sy + 8 + (lx + ly) / 2];
}

export function worldToTile(wx: number, wy: number): [number, number] {
  const a = (wy - 8) / 8;
  const b = wx / 16;
  return [Math.round((a + b) / 2), Math.round((a - b) / 2)];
}

export interface Ground {
  canvas: HTMLCanvasElement;
  /** Weltkoordinate der linken oberen Ecke der Leinwand. */
  ox: number;
  oy: number;
  /** Unterkante der Insel je Spalte (Welt-y), für Wasserfall. */
  bottom: (wx: number) => number;
  waterfalls: { x0: number; x1: number; y0: number; y1: number }[];
}

const isWater = (s: GameState, x: number, y: number, river: boolean) => {
  const t = tileAt(s, x, y);
  if (!t) return river; // Fluss läuft über die Kante hinaus
  return t.terrain === 'water';
};

function baseGroundColor(s: GameState, tx: number, ty: number, lx: number, ly: number, px: number, py: number): Col {
  const t = tileAt(s, tx, ty)!;
  const n = hash(s.seed, tx, ty, px, py) % 100;
  switch (t.terrain) {
    case 'water': {
      const river = !!t.river;
      const edges: [number, number, number][] = [
        [8 - lx, 1, 0],
        [8 + lx, -1, 0],
        [8 - ly, 0, 1],
        [8 + ly, 0, -1],
      ];
      for (const [d, dx, dy] of edges) {
        if (isWater(s, tx + dx, ty + dy, river)) continue;
        if (d < 0.7) return n < 50 ? 'g1' : 'g2';
        if (d < 1.6) return n < 70 ? 'e2' : 'e1';
        if (d < 2.2) return 'w0';
      }
      const deep = Math.min(8 - Math.abs(lx), 8 - Math.abs(ly));
      if (!river && deep > 4.5) return n < 85 ? 'w0' : 'w1';
      return n < 8 ? 'w2' : 'w1';
    }
    case 'forest':
      return n < 20 ? 'f0' : n < 30 ? 'g0' : n < 36 ? 'f2' : 'f1';
    case 'mountain':
      return n < 18 ? 's0' : n < 34 ? 's2' : n < 40 ? 'g0' : 's1';
    case 'fertile':
      return n < 22 ? 'e1' : n < 50 ? 'g0' : n < 60 ? 'g2' : 'g1';
    default: {
      if (t.path && Math.abs(lx) < 2.4) return n < 15 ? 'e1' : n < 30 ? 'e3' : 'e2';
      if (t.path && Math.abs(lx) < 3) return 'g0';
      return n < 12 ? 'g2' : n < 18 ? 'g0' : n < 20 ? 'g3' : 'g1';
    }
  }
}

/**
 * Aussehen des Bodens: die Landschaft, im Winter (außer in der Wüste) verschneit.
 * Die Grundfarben der Wiese werden je Aussehen auf andere Farben abgebildet.
 */
export type Look = 'meadow' | 'desert' | 'snow' | 'swamp';
export function groundLook(s: GameState): Look {
  const b = biomeOf(s);
  if (b !== 'desert' && seasonAt(s) === 'winter') return 'snow';
  return b;
}
export const REMAP: Record<Look, Partial<Record<Col, Col>>> = {
  meadow: {},
  desert: { g0: 'd0', g1: 'd1', g2: 'd2', g3: 'd3', f0: 'g0', f1: 'd1', f2: 'd2' },
  snow: { g0: 'n0', g1: 'n1', g2: 'n2', g3: 'n3', f0: 'n0', f1: 'n1', f2: 'n2', e1: 'n0', s2: 'n2', s3: 'n3' },
  swamp: { g0: 'm0', g1: 'm1', g2: 'm2', g3: 'g1', f0: 'm0', f1: 'f0', f2: 'm2', w0: 'q0', w1: 'q1', w2: 'q1', e3: 'm2' },
};
let lookNow: Look = 'meadow';
function groundColor(s: GameState, tx: number, ty: number, lx: number, ly: number, px: number, py: number): Col {
  const c = baseGroundColor(s, tx, ty, lx, ly, px, py);
  const t = tileAt(s, tx, ty)!;
  // Oasen in der Wüste bleiben grün
  if (lookNow === 'desert' && t.terrain === 'fertile') return c;
  // Fließendes Wasser friert nicht ein
  if (lookNow === 'snow' && t.terrain === 'water' && (c[0] === 'w' || c === 'foam')) return c;
  return REMAP[lookNow][c] ?? c;
}

/** Zeichnet Boden und Erdseiten der Insel in eine Leinwand (ändert sich nur, wenn die Insel wächst). */
export function buildGround(s: GameState): Ground {
  lookNow = groundLook(s);
  const N = s.size;
  const w = N * 32 + PAD * 2;
  const h = N * 16 + MAX_DEPTH + PAD * 2;
  const ox = -N * 16 - PAD;
  const oy = -PAD;
  const p = new Px(w, h);
  const img = p.ctx.createImageData(w, h);
  const put = (x: number, y: number, col: Col) => {
    const hex = PAL[col];
    const o = (y * w + x) * 4;
    img.data[o] = parseInt(hex.slice(1, 3), 16);
    img.data[o + 1] = parseInt(hex.slice(3, 5), 16);
    img.data[o + 2] = parseInt(hex.slice(5, 7), 16);
    img.data[o + 3] = 255;
  };
  const edgeY = new Array<number>(w).fill(-1);
  for (let ty = 0; ty < N; ty++)
    for (let tx = 0; tx < N; tx++) {
      if (!isOwned(s, tx, ty)) continue;
      const [sx, sy] = tileTop(tx, ty);
      for (let py = 0; py < 16; py++)
        for (let px = 0; px < 32; px++) {
          const X = px - 15.5, Y = py - 7.5;
          const lx = Y + X / 2, ly = Y - X / 2;
          if (Math.abs(lx) > 8 || Math.abs(ly) > 8) continue;
          const cx = sx - 16 + px - ox, cy = sy + py - oy;
          put(cx, cy, groundColor(s, tx, ty, lx, ly, px, py));
          edgeY[cx] = Math.max(edgeY[cx], cy);
        }
    }
  // Erdseiten: links dunkler, rechts heller (Licht von oben rechts).
  let minC = w, maxC = 0;
  for (let cx = 0; cx < w; cx++) if (edgeY[cx] >= 0) { minC = Math.min(minC, cx); maxC = Math.max(maxC, cx); }
  const centerX = Math.round((minC + maxC) / 2);
  const half = Math.max(48, (maxC - minC) / 2);
  const depth = (cx: number) => {
    const d = Math.abs(cx - centerX) / half;
    const n = (hash(s.seed, cx, 77) % 100) / 100;
    const n2 = (hash(s.seed, Math.floor(cx / 3), 78) % 100) / 100;
    return Math.round(8 + Math.min(56, 10 + half / 4) * 0.8 * Math.max(0, 1 - d) ** 1.4 + n * 2 + n2 * 4);
  };
  const bottoms = new Array<number>(w).fill(0);
  for (let cx = 0; cx < w; cx++) {
    const top = edgeY[cx];
    if (top < 0) continue;
    const right = cx >= centerX;
    const dp = depth(cx);
    const drip = hash(s.seed, cx, 5) % 6 === 0 ? 2 + (hash(s.seed, cx, 6) % 3) : 0;
    for (let k = 1; k <= dp; k++) {
      const y = top + k;
      if (y >= h) break;
      const n = hash(s.seed, cx, y) % 100;
      let col: Col;
      if (k <= 2 + drip) col = REMAP[lookNow][k === 1 ? (right ? 'g2' : 'g1') : right ? 'g1' : 'g0']! ?? (k === 1 ? (right ? 'g2' : 'g1') : right ? 'g1' : 'g0');
      else if (lookNow === 'desert' && k > 2 + drip) col = (hash(s.seed, cx, y, 3) % 100) < 50 ? (right ? 'd2' : 'd1') : right ? 'd1' : 'd0';
      else if (k > dp - 3) col = 'e0';
      else {
        const band = Math.floor((k + (hash(s.seed, Math.floor(cx / 4), 9) % 3)) / 6) % 2;
        col = right ? (band ? 'e2' : 'e3') : band ? 'e1' : 'e2';
        if (n < 3) col = right ? 's2' : 's1';
        else if (n < 5) col = 's0';
        else if (n < 7 && !right) col = 'e0';
      }
      put(cx, y, col);
    }
    // Einzelne Wurzeln und Steine hängen unten heraus
    if (hash(s.seed, cx, 11) % 9 === 0) for (let k = 1; k <= 3; k++) if (top + dp + k < h) put(cx, top + dp + k, 't0');
    bottoms[cx] = top + dp + oy;
  }
  // Steine in den Erdseiten (2×2)
  for (let i = 0; i < N * 6; i++) {
    const cx = hash(s.seed, i, 31) % w;
    if (edgeY[cx] < 0 || edgeY[cx + 1] < 0) continue;
    const y = edgeY[cx] + 5 + (hash(s.seed, i, 32) % Math.max(1, depth(cx) - 9));
    const right = cx >= centerX;
    put(cx, y, right ? 's3' : 's2');
    put(cx + 1, y, right ? 's2' : 's1');
    put(cx, y + 1, 's1');
    put(cx + 1, y + 1, 's0');
  }
  p.ctx.putImageData(img, 0, 0);
  p.outline();

  // Wasserfälle: Wasser an der Vorderkante, dessen Nachbar außerhalb des Reichs liegt
  const waterfalls: Ground['waterfalls'] = [];
  const water = (x: number, y: number) => tileAt(s, x, y)?.terrain === 'water';
  for (let ty = 0; ty < N; ty++)
    for (let tx = 0; tx < N; tx++) {
      if (!isOwned(s, tx, ty) || !water(tx, ty)) continue;
      // Vorderkante links (+y) und rechts (+x)
      for (const [dx, dy] of [[0, 1], [1, 0]] as const) {
        if (isOwned(s, tx + dx, ty + dy) || !water(tx + dx, ty + dy) && tileAt(s, tx + dx, ty + dy)) continue;
        const along = dy ? [tx - 1, ty, tx + 1, ty] : [tx, ty - 1, tx, ty + 1];
        const lo = water(along[0], along[1]) ? -8 : -5.6;
        const hi = water(along[2], along[3]) ? 8 : 5.6;
        const a = dy ? local(tx, ty, lo, 8) : local(tx, ty, 8, lo);
        const b = dy ? local(tx, ty, hi, 8) : local(tx, ty, 8, hi);
        const [l, r] = a[0] < b[0] ? [a, b] : [b, a];
        waterfalls.push({ x0: Math.round(l[0]), x1: Math.round(r[0]), y0: l[1], y1: r[1] });
      }
    }
  return {
    canvas: p.c,
    ox,
    oy,
    bottom: (wx) => bottoms[Math.max(0, Math.min(w - 1, Math.round(wx - ox)))] ?? 0,
    waterfalls,
  };
}

export interface Decor {
  sprite: Sprite;
  wx: number;
  wy: number;
  sway: boolean;
  phase: number;
}

/** Vorab erzeugte Pflanzen-Sprites (viele Varianten). */
export class Flora {
  oak = Array.from({ length: 10 }, (_, i) => leafTree(100 + i, 'oak'));
  birch = Array.from({ length: 5 }, (_, i) => leafTree(200 + i, 'birch'));
  autumn = Array.from({ length: 5 }, (_, i) => leafTree(300 + i, 'autumn'));
  pine = Array.from({ length: 8 }, (_, i) => pineTree(400 + i));
  bushes = Array.from({ length: 6 }, (_, i) => bush(500 + i, i % 3 === 0));
  rocksSmall = Array.from({ length: 4 }, (_, i) => rock(600 + i, false));
  rocksBig = Array.from({ length: 4 }, (_, i) => rock(700 + i, true));
  flowers = (['pink', 'violet', 'pl2', 'y2', 'r2', 'b2'] as Col[]).map((c) => flower(c));
  tufts = Array.from({ length: 4 }, (_, i) => grassTuft(800 + i));
  reed = reeds();
  lily = lily();
  mushroom = mushroom();
  /* Etappe 6 */
  palms = Array.from({ length: 6 }, (_, i) => palm(900 + i));
  cacti = Array.from({ length: 5 }, (_, i) => cactus(950 + i));
  dry = Array.from({ length: 4 }, (_, i) => dryBush(980 + i));
  mesas = Array.from({ length: 3 }, (_, i) => mesa(990 + i));
  snowPine = Array.from({ length: 8 }, (_, i) => pineTree(400 + i, true));
  drifts = Array.from({ length: 4 }, (_, i) => snowdrift(1010 + i));
  ice = Array.from({ length: 3 }, (_, i) => iceChunk(1020 + i));
  swampTrees = Array.from({ length: 6 }, (_, i) => swampTree(1030 + i));
  dead = Array.from({ length: 3 }, (_, i) => deadTree(1040 + i));
  cattail = cattail();
}

export function buildDecor(s: GameState, f: Flora): Decor[] {
  const look = groundLook(s);
  const biome = biomeOf(s);
  const out: Decor[] = [];
  const N = s.size;
  const pick = <T>(arr: T[], h: number) => arr[h % arr.length];
  for (let ty = 0; ty < N; ty++)
    for (let tx = 0; tx < N; tx++) {
      const t = tileAt(s, tx, ty)!;
      if (!isOwned(s, tx, ty) || buildingAt(s, tx, ty)) continue;
      const H = (i: number, j = 0) => hash(s.seed, tx, ty, i, j);
      const add = (sprite: Sprite, lx: number, ly: number, sway = false) => {
        const [wx, wy] = local(tx, ty, lx, ly);
        out.push({ sprite, wx: Math.round(wx), wy: Math.round(wy), sway: sway && sprite.frames.length > 1, phase: (H(99) % 628) / 100 });
      };
      const rpos = (i: number, r = 6): [number, number] => [((H(i, 1) % 1000) / 1000) * 2 * r - r, ((H(i, 2) % 1000) / 1000) * 2 * r - r];
      switch (t.terrain) {
        case 'forest': {
          const spots: [number, number][] = [[-3.5, -3], [3, -2.5], [-1, 3], [4, 4]];
          const count = 3 + (H(1) % 2);
          for (let i = 0; i < count; i++) {
            const [lx, ly] = spots[i];
            const r = H(10, i) % 100;
            const h = H(11, i);
            const tree =
              biome === 'desert' ? (r < 70 ? pick(f.palms, h) : pick(f.cacti, h))
              : biome === 'swamp' ? (r < 65 ? pick(f.swampTrees, h) : r < 85 ? pick(f.dead, h) : pick(f.pine, h))
              : look === 'snow' ? (r < 75 ? pick(f.snowPine, h) : r < 90 ? pick(f.dead, h) : pick(f.birch, h))
              : seasonAt(s) === 'autumn' ? (r < 55 ? pick(f.autumn, h) : r < 80 ? pick(f.pine, h) : pick(f.birch, h))
              : r < 50 ? pick(f.oak, h) : r < 76 ? pick(f.pine, h) : r < 90 ? pick(f.birch, h) : pick(f.autumn, h);
            add(tree, lx + ((H(12, i) % 3) - 1), ly + ((H(13, i) % 3) - 1), true);
          }
          if (biome === 'desert') { add(pick(f.dry, H(3)), ...rpos(4, 5)); break; }
          if (look === 'snow') { add(pick(f.drifts, H(3)), ...rpos(4, 5)); break; }
          if (H(2) % 2) add(biome === 'swamp' ? f.cattail : pick(f.bushes, H(3)), ...rpos(4, 5));
          if (H(5) % 3 === 0) add(f.mushroom, ...rpos(6, 5));
          if (biome !== 'swamp') for (let i = 0; i < 2; i++) add(pick(f.flowers, H(7, i)), ...rpos(20 + i, 6));
          break;
        }
        case 'mountain':
          add(biome === 'desert' ? pick(f.mesas, H(1)) : pick(f.rocksBig, H(1)), 0, 0);
          add(look === 'snow' ? pick(f.drifts, H(2)) : pick(f.rocksSmall, H(2)), ...rpos(3, 6));
          break;
        case 'water': {
          if (!t.river) for (let i = 0; i < 3; i++) add(f.lily, ...rpos(30 + i, 3.5));
          else if (H(1) % 3 === 0) add(f.lily, ...rpos(31, 2));
          // Schilf am Ufer
          const banks: [number, number, number, number][] = [
            [1, 0, 6.3, 0],
            [-1, 0, -6.3, 0],
            [0, 1, 0, 6.3],
            [0, -1, 0, -6.3],
          ];
          for (const [dx, dy, lx, ly] of banks) {
            const n = tileAt(s, tx + dx, ty + dy);
            if (n && n.terrain !== 'water' && H(40, dx * 3 + dy) % (biome === 'swamp' ? 1 : 2) === 0) {
              const off = ((H(41, dx * 3 + dy) % 9) - 4) * 0.8;
              const deco = look === 'snow' ? pick(f.ice, H(42, dx)) : biome === 'swamp' && H(43, dy) % 2 ? f.cattail : biome === 'desert' ? pick(f.palms, H(44, dx + dy)) : f.reed;
              add(deco, lx + (dy ? off : 0), ly + (dx ? off : 0), deco !== f.reed && deco !== f.cattail && biome === 'desert');
            }
          }
          break;
        }
        default: {
          if (biome === 'desert' && t.terrain !== 'fertile') {
            for (let i = 0; i < 2; i++) { const [lx, ly] = rpos(60 + i, 6.5); if (!(t.path && Math.abs(lx) < 3)) add(pick(f.dry, H(61, i)), lx, ly); }
            if (!t.path && H(70) % 100 < 14) add(pick(f.cacti, H(71)), ...rpos(72, 4));
            else if (!t.path && H(70) % 100 < 22) add(pick(f.rocksSmall, H(73)), ...rpos(74, 5));
            break;
          }
          if (look === 'snow') {
            if (!t.path && H(70) % 100 < 30) add(pick(f.drifts, H(71)), ...rpos(72, 5));
            else if (!t.path && H(70) % 100 < 40) add(pick(f.snowPine, H(76)), ...rpos(77, 4), true);
            else if (!t.path && H(70) % 100 < 46) add(pick(f.rocksSmall, H(73)), ...rpos(74, 5));
            break;
          }
          if (biome === 'swamp') {
            for (let i = 0; i < 3; i++) { const [lx, ly] = rpos(60 + i, 6.5); if (!(t.path && Math.abs(lx) < 3)) add(pick(f.tufts, H(61, i)), lx, ly); }
            const r = H(70) % 100;
            if (!t.path && r < 18) add(f.cattail, ...rpos(72, 5));
            else if (!t.path && r < 26) add(f.mushroom, ...rpos(74, 5));
            else if (!t.path && r < 32) add(pick(f.swampTrees, H(76)), ...rpos(77, 4), true);
            break;
          }
          const fertile = t.terrain === 'fertile';
          const nf = fertile ? 2 : 4 + (H(1) % 4);
          for (let i = 0; i < nf; i++) {
            const [lx, ly] = rpos(50 + i, 6.5);
            if (t.path && Math.abs(lx) < 3) continue;
            add(pick(f.flowers, H(51, i) + (H(52) % 3)), lx, ly);
          }
          for (let i = 0; i < 4; i++) {
            const [lx, ly] = rpos(60 + i, 6.5);
            if (t.path && Math.abs(lx) < 3) continue;
            add(pick(f.tufts, H(61, i)), lx, ly);
          }
          if (t.path) break;
          const r = H(70) % 100;
          if (r < 14) add(pick(f.bushes, H(71)), ...rpos(72, 4));
          else if (r < 22) add(pick(f.rocksSmall, H(73)), ...rpos(74, 5));
          else if (r < 28) add(H(75) % 2 ? pick(f.oak, H(76)) : pick(f.birch, H(76)), ...rpos(77, 4), true);
        }
      }
    }
  return out;
}

/** Angrenzende Gebiete als blasse Vorschau (ohne Erdseiten und Pflanzen). */
export function buildGhost(s: GameState): Ground {
  lookNow = groundLook(s);
  const N = s.size;
  const w = N * 32 + PAD * 2;
  const h = N * 16 + PAD * 2;
  const ox = -N * 16 - PAD;
  const oy = -PAD;
  const p = new Px(w, h);
  const img = p.ctx.createImageData(w, h);
  const blocks = new Set(frontierBlocks(s));
  for (let ty = 0; ty < N; ty++)
    for (let tx = 0; tx < N; tx++) {
      if (!blocks.has(blockOf(tx, ty))) continue;
      const [sx, sy] = tileTop(tx, ty);
      const [bx, by] = blockXY(blockOf(tx, ty));
      const bl = tx - bx * BLOCK, bt = ty - by * BLOCK;
      for (let py = 0; py < 16; py++)
        for (let px = 0; px < 32; px++) {
          const X = px - 15.5, Y = py - 7.5;
          const lx = Y + X / 2, ly = Y - X / 2;
          if (Math.abs(lx) > 8 || Math.abs(ly) > 8) continue;
          // Gestrichelter Rand um das Gebiet
          const edge =
            (bl === 0 && lx < -7) || (bl === BLOCK - 1 && lx > 7) || (bt === 0 && ly < -7) || (bt === BLOCK - 1 && ly > 7);
          const col = edge ? ((px + py) % 4 < 2 ? 'pl2' : null) : groundColor(s, tx, ty, lx, ly, px, py);
          if (!col) continue;
          const hex = PAL[col];
          const o = ((sy + py - oy) * w + (sx - 16 + px - ox)) * 4;
          img.data[o] = parseInt(hex.slice(1, 3), 16);
          img.data[o + 1] = parseInt(hex.slice(3, 5), 16);
          img.data[o + 2] = parseInt(hex.slice(5, 7), 16);
          img.data[o + 3] = 255;
        }
    }
  p.ctx.putImageData(img, 0, 0);
  return { canvas: p.c, ox, oy, bottom: () => 0, waterfalls: [] };
}

/** Bildschirm-Rahmen (Weltkoordinaten) aller eigenen Felder. */
export function ownedBounds(s: GameState): { x0: number; x1: number; y0: number; y1: number } {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let ty = 0; ty < s.size; ty++)
    for (let tx = 0; tx < s.size; tx++) {
      if (!isOwned(s, tx, ty)) continue;
      const [sx, sy] = tileTop(tx, ty);
      x0 = Math.min(x0, sx - 16); x1 = Math.max(x1, sx + 16);
      y0 = Math.min(y0, sy); y1 = Math.max(y1, sy + 16);
    }
  return { x0, x1, y0, y1 };
}
