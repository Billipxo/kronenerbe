import { hash, mulberry32 } from './rng';
import { generateMap, START_SIZE } from './map';
import type { Cost, GameState, Tile } from './types';
import type { Biome } from './world';

/** Die Welt ist 32 × 32 Felder groß und in Gebiete aus 4 × 4 Feldern geteilt. */
export const WORLD_SIZE = 32;
export const BLOCK = 4;
export const BLOCKS = WORLD_SIZE / BLOCK;
/** Die Start-Insel (8 × 8) liegt in der Mitte der Welt. */
export const START_OFFSET = (WORLD_SIZE - START_SIZE) / 2;

export const blockOf = (x: number, y: number) => Math.floor(y / BLOCK) * BLOCKS + Math.floor(x / BLOCK);
export const blockXY = (b: number): [number, number] => [b % BLOCKS, Math.floor(b / BLOCKS)];

export function startBlocks(): number[] {
  const out: number[] = [];
  const b0 = START_OFFSET / BLOCK;
  for (let by = b0; by < b0 + START_SIZE / BLOCK; by++) for (let bx = b0; bx < b0 + START_SIZE / BLOCK; bx++) out.push(by * BLOCKS + bx);
  return out;
}

export function isOwned(s: GameState, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= s.size || y >= s.size) return false;
  return s.owned.includes(blockOf(x, y));
}

/** Weiche Zufallswerte (0..1) für Wald, Berge und Seen. */
function valueNoise(seed: number, x: number, y: number, scale: number): number {
  const gx = x / scale, gy = y / scale;
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const fx = gx - x0, fy = gy - y0;
  const v = (i: number, j: number) => (hash(seed, i, j) % 10000) / 10000;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * sx;
  const b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * sx;
  return a + (b - a) * sy;
}

/** Schwellen für Berg, See und Wald je Landschaft: Wüste mit wenig Wald und kleinen Oasen, Schnee mit viel Berg, Sumpf mit viel Wasser. */
const TERRAIN_LIMITS: Record<Biome, [number, number, number]> = {
  meadow: [0.7, 0.13, 0.6],
  desert: [0.62, 0.07, 0.74],
  snow: [0.62, 0.1, 0.52],
  swamp: [0.78, 0.25, 0.56],
};

/**
 * Erzeugt die ganze Welt aus einem Seed. Die Mitte ist genau die Start-Insel aus Etappe 1,
 * der Fluss läuft von dort weiter bis an beide Weltränder.
 */
export function generateWorld(seed: number, biome: Biome = 'meadow'): Tile[] {
  const N = WORLD_SIZE;
  const tiles: Tile[] = Array.from({ length: N * N }, () => ({ terrain: 'meadow' as const }));
  const at = (x: number, y: number) => tiles[y * N + x];
  const o = START_OFFSET;
  const inStart = (x: number, y: number) => x >= o && y >= o && x < o + START_SIZE && y < o + START_SIZE;
  const rnd = mulberry32(seed ^ 0x51ed27);

  // Gelände außerhalb der Start-Insel aus Rauschen
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (inStart(x, y)) continue;
      const forest = valueNoise(seed + 1, x, y, 4.5) * 0.75 + valueNoise(seed + 2, x, y, 2) * 0.25;
      const rock = valueNoise(seed + 3, x, y, 5) * 0.8 + valueNoise(seed + 4, x, y, 2.2) * 0.2;
      const lake = valueNoise(seed + 5, x, y, 4);
      const t = at(x, y);
      const [rockAt, lakeAt, forestAt] = TERRAIN_LIMITS[biome];
      if (rock > rockAt) t.terrain = 'mountain';
      else if (lake < lakeAt) t.terrain = 'water';
      else if (forest > forestAt) t.terrain = 'forest';
    }

  // Start-Insel einsetzen
  const start = generateMap(seed, START_SIZE);
  for (let y = 0; y < START_SIZE; y++) for (let x = 0; x < START_SIZE; x++) tiles[(y + o) * N + x + o] = { ...start[y * START_SIZE + x] };

  // Fluss verlängern: nach hinten bis y = 0, nach vorne bis y = N-1
  const riverX = (yy: number) => {
    for (let x = 0; x < START_SIZE; x++) if (start[yy * START_SIZE + x].river) return x + o;
    return o + 5;
  };
  const extend = (fromX: number, fromY: number, dir: 1 | -1) => {
    let x = fromX;
    for (let y = fromY + dir; y >= 0 && y < N; y += dir) {
      const t = at(x, y);
      t.terrain = 'water';
      t.river = true;
      t.path = false;
      if (rnd() < 0.3) {
        const nx = Math.max(1, Math.min(N - 2, x + (rnd() < 0.5 ? -1 : 1)));
        if (!inStart(nx, y)) {
          x = nx;
          const t2 = at(x, y);
          t2.terrain = 'water';
          t2.river = true;
        }
      }
    }
  };
  extend(riverX(0), o, -1);
  extend(riverX(START_SIZE - 1), o + START_SIZE - 1, 1);

  // Fruchtbarer Boden am Wasser (außerhalb der Start-Insel)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (inStart(x, y) || at(x, y).terrain !== 'meadow') continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy)?.terrain === 'water');
      if (near && hash(seed, x, y, 7) % 100 < 50) at(x, y).terrain = 'fertile';
    }
  return tiles;
}

/** Wie viele Gebiete darf das Reich auf dieser Siedlungsstufe haben? */
export function maxBlocks(settlement: number): number {
  return [0, 9, 20, 36][settlement] ?? 36;
}

export function landBuyable(s: GameState, block: number): 'owned' | 'far' | 'limit' | null {
  if (s.owned.includes(block)) return 'owned';
  const [bx, by] = blockXY(block);
  const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const nx = bx + dx, ny = by + dy;
    return nx >= 0 && ny >= 0 && nx < BLOCKS && ny < BLOCKS && s.owned.includes(ny * BLOCKS + nx);
  });
  if (!adj) return 'far';
  if (s.owned.length >= maxBlocks(s.settlement)) return 'limit';
  return null;
}

/** Gebiete, die direkt an das Reich grenzen. */
export function frontierBlocks(s: GameState): number[] {
  const out: number[] = [];
  for (let b = 0; b < BLOCKS * BLOCKS; b++) {
    const r = landBuyable(s, b);
    if (r === null || r === 'limit') out.push(b);
  }
  return out;
}

/** Siedler-Kosten für das nächste Gebiet. */
export function landCostBase(extra: number): Cost {
  const f = 1.15 ** extra;
  return { wood: Math.ceil(60 * f), gold: Math.ceil(60 * f), fish: Math.ceil(25 * f) };
}

/** Dauer der Siedlerreise in Sekunden. */
export function landTimeBase(extra: number): number {
  return Math.round(180 * 1.08 ** extra);
}
