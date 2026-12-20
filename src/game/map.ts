import { mulberry32 } from './rng';
import type { Tile } from './types';

export const START_SIZE = 8;
export const CASTLE_POS = { x: 3, y: 3 };
export const WELL_POS = { x: 2, y: 4 };

/**
 * Erzeugt die Start-Insel aus einem Seed. Gleicher Seed → gleiche Karte.
 * Die Karte hat immer: Wald, Berg, Wasser und Wiese, damit alle Grundgebäude Platz finden.
 */
export function generateMap(seed: number, size = START_SIZE): Tile[] {
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const tiles: Tile[] = Array.from({ length: size * size }, () => ({ terrain: 'meadow' as const }));
  const at = (x: number, y: number) => tiles[y * size + x];
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size;
  const reserved = new Set<string>();
  const key = (x: number, y: number) => `${x},${y}`;
  // Burg, Brunnen und der Weg bleiben frei.
  for (const [x, y] of [
    [CASTLE_POS.x, CASTLE_POS.y],
    [WELL_POS.x, WELL_POS.y],
    [CASTLE_POS.x + 1, CASTLE_POS.y],
  ]) reserved.add(key(x, y));
  for (let y = CASTLE_POS.y + 1; y < size; y++) reserved.add(key(CASTLE_POS.x, y));

  // Fluss: von der hinteren Kante (y = 0) bis zur vorderen linken Kante (y = size-1), dort Wasserfall.
  let rx = 5 + Math.floor(rnd() * 2);
  for (let y = 0; y < size; y++) {
    const t = at(rx, y);
    t.terrain = 'water';
    t.river = true;
    if (y < size - 1 && y > 0 && rnd() < 0.35) {
      const nx = rx + (rnd() < 0.5 ? -1 : 1);
      if (inside(nx, y) && nx >= 5 && nx <= size - 1 && !reserved.has(key(nx, y))) {
        rx = nx;
        const t2 = at(rx, y);
        t2.terrain = 'water';
        t2.river = true;
      }
    }
  }
  for (let i = 0; i < tiles.length; i++) if (tiles[i].river) reserved.add(key(i % size, Math.floor(i / size)));

  // Kleiner Teich mit Seerosen neben dem Fluss.
  const pondCandidates: [number, number][] = [];
  for (let y = 1; y < size - 2; y++)
    for (let x = 4; x < size; x++)
      if (!at(x, y).river && !reserved.has(key(x, y)) && (at(x - 1, y)?.river || (inside(x + 1, y) && at(x + 1, y).river)))
        pondCandidates.push([x, y]);
  if (pondCandidates.length) {
    const [px, py] = pondCandidates[Math.floor(rnd() * pondCandidates.length)];
    at(px, py).terrain = 'water';
    reserved.add(key(px, py));
  }

  // Berg: eine Gruppe in der hinteren Ecke.
  const mountains: [number, number][] = [
    [0, 0],
    [1, 0],
    [0, 1],
  ];
  if (rnd() < 0.5) mountains.push([2, 0]);
  else mountains.push([1, 1]);
  for (const [x, y] of mountains) if (!reserved.has(key(x, y))) at(x, y).terrain = 'mountain';

  // Wald: eine große Gruppe links und ein Wäldchen rechts hinten.
  const forestCenters: [number, number][] = [
    [0, 5 + Math.floor(rnd() * 2)],
    [3 + Math.floor(rnd() * 2), 0],
  ];
  forestCenters.forEach(([cx, cy], idx) => {
    const r = idx === 0 ? 1.8 : 1.2;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - cx, y - cy) + rnd() * 0.8;
        if (d <= r && !reserved.has(key(x, y)) && at(x, y).terrain === 'meadow') at(x, y).terrain = 'forest';
      }
  });

  // Fruchtbarer Boden am Fluss.
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = at(x, y);
      if (t.terrain !== 'meadow' || reserved.has(key(x, y))) continue;
      const nearWater = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => inside(x + dx, y + dy) && at(x + dx, y + dy).terrain === 'water');
      if (nearWater && rnd() < 0.55) t.terrain = 'fertile';
    }

  // Weg von der Burg zur vorderen Kante.
  for (let y = CASTLE_POS.y + 1; y < size; y++) {
    const t = at(CASTLE_POS.x, y);
    if (t.terrain === 'meadow' || t.terrain === 'fertile') {
      t.terrain = 'meadow';
      t.path = true;
    }
  }
  return tiles;
}

export const NEIGHBORS4: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
