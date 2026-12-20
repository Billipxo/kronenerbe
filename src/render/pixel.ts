import { PAL } from './palette';
import type { Col } from './palette';

export type Pt = [number, number];

/** Eine kleine Leinwand zum Zeichnen von Pixel-Sprites ohne Weichzeichnen. */
export class Px {
  readonly c: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  constructor(readonly w: number, readonly h: number) {
    this.c = document.createElement('canvas');
    this.c.width = w;
    this.c.height = h;
    this.ctx = this.c.getContext('2d', { willReadFrequently: true })!;
    this.ctx.imageSmoothingEnabled = false;
  }

  set(x: number, y: number, col: Col | string) {
    this.ctx.fillStyle = col in PAL ? PAL[col as Col] : col;
    this.ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  }

  rect(x: number, y: number, w: number, h: number, col: Col) {
    this.ctx.fillStyle = PAL[col];
    this.ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
  }

  /** Füllt ein Polygon pixelgenau (Pixelmitte im Polygon). */
  poly(pts: Pt[], col: Col | ((x: number, y: number) => Col | null)) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of pts) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++)
      for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
        if (!inside(pts, x + 0.5, y + 0.5)) continue;
        const c = typeof col === 'function' ? col(x, y) : col;
        if (c) this.set(x, y, c);
      }
  }

  line(a: Pt, b: Pt, col: Col) {
    let [x0, y0] = [Math.round(a[0]), Math.round(a[1])];
    const [x1, y1] = [Math.round(b[0]), Math.round(b[1])];
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, col);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Gefüllter Kreis bzw. Ellipse. */
  blob(cx: number, cy: number, rx: number, ry: number, col: Col | ((x: number, y: number) => Col | null)) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy > 1) continue;
        const c = typeof col === 'function' ? col(x, y) : col;
        if (c) this.set(x, y, c);
      }
  }

  /** Dunkle 1-Pixel-Umrandung um alles, was nicht durchsichtig ist. */
  outline(col: string = PAL.outline) {
    const img = this.ctx.getImageData(0, 0, this.w, this.h);
    const d = img.data;
    const a = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : d[(y * this.w + x) * 4 + 3]);
    const mark: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (a(x, y) < 128 && (a(x + 1, y) >= 128 || a(x - 1, y) >= 128 || a(x, y + 1) >= 128 || a(x, y - 1) >= 128))
          mark.push(x, y);
    const r = parseInt(col.slice(1, 3), 16), g = parseInt(col.slice(3, 5), 16), b = parseInt(col.slice(5, 7), 16);
    for (let i = 0; i < mark.length; i += 2) {
      const o = (mark[i + 1] * this.w + mark[i]) * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
    this.ctx.putImageData(img, 0, 0);
    return this;
  }
}

function inside(pts: Pt[], x: number, y: number): boolean {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}

/**
 * Isometrische Hilfe für Sprites: x und y laufen entlang der Kachelachsen (-8..8 ist ein Feld),
 * z ist die Höhe. (cx, cy) ist die Mitte der Grundfläche im Sprite.
 */
export function isoP(cx: number, cy: number) {
  return (x: number, y: number, z = 0): Pt => [cx + (x - y), cy + (x + y) / 2 - z];
}
