/** Stimmung auf der Insel: Himmel, Nacht mit Fensterlicht, Wetter, Laub und laufende Bürger (nur Grafik). */
import { isOwned } from '../game/land';
import { buildingAt, citizens, tileAt } from '../game/sim';
import type { GameState } from '../game/types';
import { darkness, isNight, seasonAt, weatherAt } from '../game/world';
import type { Season, Weather } from '../game/world';
import { local } from './island';
import { PAL } from './palette';
import type { Col } from './palette';

interface Drop { x: number; y: number; vx: number; vy: number; col: string; size: number; wob: number }
interface Walker { from: [number, number]; to: [number, number]; k: number; speed: number; body: Col; hat: Col | null; pause: number }

const mix = (a: string, b: string, k: number) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(',')})`;
};

const DAY = ['#79b4e0', '#b9dcf0', '#e6f2f2'];
const NIGHT = ['#10173a', '#232c5c', '#3b3f6a'];
const GREY = ['#8696a6', '#a9b4bf', '#c9cfd3'];
const BODIES: Col[] = ['r1', 'b1', 'y0', 'f1', 'e2', 'pl0', 'v0'];

export class Atmosphere {
  private drops: Drop[] = [];
  private flash = 0;
  private nextFlash = 6;
  private walkers: Walker[] = [];
  private walkKey = '';
  private spots: [number, number][] = [];

  /** Farbverlauf des Himmels für die aktuelle Tageszeit und das Wetter. */
  sky(s: GameState): string[] {
    const t = s.simTime, w = weatherAt(s);
    const dark = darkness(t);
    const grey = w === 'storm' ? 0.75 : w === 'rain' || w === 'snow' ? 0.5 : w === 'fog' ? 0.6 : 0;
    return DAY.map((c, i) => {
      const day = grey ? mix(c, GREY[i], grey) : c;
      const hex = day.startsWith('#') ? day : rgbToHex(day);
      return mix(hex, NIGHT[i], dark * 0.92);
    });
  }

  /** Nacht, Fensterlicht und Wetter über die fertige Insel legen (Bildschirmkoordinaten). */
  overlay(ctx: CanvasRenderingContext2D, s: GameState, W: number, H: number, z: number, dt: number, lights: () => void) {
    const t = s.simTime, w = weatherAt(s), season = seasonAt(s);
    const dark = darkness(t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (dark > 0) {
      ctx.globalAlpha = 0.55 * dark;
      ctx.fillStyle = '#0d1236';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      lights();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (w === 'rain' || w === 'storm' || w === 'fog') {
      ctx.globalAlpha = w === 'fog' ? 0.32 : w === 'storm' ? 0.18 : 0.1;
      ctx.fillStyle = w === 'fog' ? '#e6ecef' : '#4a5a70';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    this.particles(ctx, w, season, W, H, z, dt);
    if (w === 'storm') {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) { this.flash = 0.18; this.nextFlash = 7 + Math.random() * 12; }
      if (this.flash > 0) {
        ctx.globalAlpha = Math.min(0.5, this.flash * 3);
        ctx.fillStyle = '#f4f8ff';
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
        this.flash -= dt;
      }
    }
  }

  private particles(ctx: CanvasRenderingContext2D, w: Weather, season: Season, W: number, H: number, z: number, dt: number) {
    const px = Math.max(2, z - 1);
    const want = w === 'storm' ? 220 : w === 'rain' ? 120 : w === 'snow' ? 110 : season === 'autumn' ? 26 : season === 'spring' ? 16 : 0;
    const kind = w === 'rain' || w === 'storm' ? 'rain' : w === 'snow' ? 'snow' : season === 'autumn' ? 'leaf' : season === 'spring' ? 'petal' : 'none';
    while (this.drops.length < want) this.drops.push(this.newDrop(kind, W, H, px, true));
    if (this.drops.length > want) this.drops.length = want;
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (kind === 'leaf' || kind === 'petal' || kind === 'snow') d.x += Math.sin(d.y / 30 + d.wob) * 12 * dt;
      if (d.y > H || d.x > W + 20 || d.x < -20) this.drops[i] = this.newDrop(kind, W, H, px, false);
    }
    for (const d of this.drops) {
      ctx.fillStyle = d.col;
      const x = Math.round(d.x / px) * px, y = Math.round(d.y / px) * px;
      if (kind === 'rain') {
        ctx.globalAlpha = 0.55;
        ctx.fillRect(x, y, px, px * 3);
        ctx.fillRect(x - px, y + px * 3, px, px * 2);
      } else {
        ctx.globalAlpha = kind === 'snow' ? 0.9 : 1;
        ctx.fillRect(x, y, px * d.size, px * d.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  private newDrop(kind: string, W: number, H: number, px: number, anywhere: boolean): Drop {
    const x = Math.random() * (W + 40) - 20;
    const y = anywhere ? Math.random() * H : -10 - Math.random() * 40;
    if (kind === 'rain') return { x, y, vx: -px * 20, vy: px * 160 + Math.random() * px * 40, col: PAL.w3, size: 1, wob: 0 };
    if (kind === 'snow') return { x, y, vx: -px * 3, vy: px * 14 + Math.random() * px * 10, col: PAL.foam, size: Math.random() < 0.3 ? 2 : 1, wob: Math.random() * 6 };
    if (kind === 'leaf') {
      const cols = [PAL.a0, PAL.a1, PAL.a2, PAL.y1];
      return { x, y, vx: px * 6, vy: px * 10 + Math.random() * px * 6, col: cols[Math.floor(Math.random() * cols.length)], size: Math.random() < 0.4 ? 2 : 1, wob: Math.random() * 6 };
    }
    return { x, y, vx: px * 4, vy: px * 7 + Math.random() * px * 5, col: Math.random() < 0.6 ? PAL.pink : PAL.pl2, size: 1, wob: Math.random() * 6 };
  }

  /* ---------------- Laufende Bürger ---------------- */

  /** Bürger, die über Wege und Wiesen zwischen den Häusern laufen (Weltkoordinaten, nach Tiefe sortierbar). */
  walkerItems(ctx: CanvasRenderingContext2D, s: GameState, t: number, dt: number): { y: number; draw: () => void }[] {
    const key = `${s.owned.join(',')}:${s.buildings.length}`;
    if (key !== this.walkKey) {
      this.walkKey = key;
      this.spots = [];
      for (let ty = 0; ty < s.size; ty++)
        for (let tx = 0; tx < s.size; tx++) {
          const tile = tileAt(s, tx, ty)!;
          if (isOwned(s, tx, ty) && tile.path && !buildingAt(s, tx, ty)) this.spots.push([tx, ty]);
        }
      this.walkers = this.walkers.filter((w) => this.isSpot(w.to));
    }
    if (this.spots.length < 2) return [];
    const night = isNight(s.simTime), wet = ['rain', 'storm', 'snow'].includes(weatherAt(s));
    const want = Math.min(14, Math.floor(citizens(s) / 6) + 1, this.spots.length) * (night || wet ? 0.4 : 1);
    while (this.walkers.length < Math.floor(want)) {
      const a = this.spots[Math.floor(Math.random() * this.spots.length)];
      this.walkers.push({
        from: a, to: this.nextSpot(a), k: Math.random(), speed: 0.13 + Math.random() * 0.08,
        body: BODIES[Math.floor(Math.random() * BODIES.length)], hat: Math.random() < 0.3 ? 'y1' : null, pause: 0,
      });
    }
    if (this.walkers.length > Math.ceil(want)) this.walkers.length = Math.ceil(want);
    const out: { y: number; draw: () => void }[] = [];
    for (const w of this.walkers) {
      if (w.pause > 0) w.pause -= dt;
      else {
        w.k += dt * w.speed;
        if (w.k >= 1) {
          w.k = 0;
          w.from = w.to;
          w.to = this.nextSpot(w.from);
          if (Math.random() < 0.15) w.pause = 1 + Math.random() * 3;
        }
      }
      const [ax, ay] = local(w.from[0], w.from[1], 0, 0);
      const [bx, by] = local(w.to[0], w.to[1], 0, 0);
      const x = Math.round(ax + (bx - ax) * w.k), y = Math.round(ay + (by - ay) * w.k);
      const step = w.pause > 0 ? 0 : Math.floor(t * 6 + w.speed * 100) % 2;
      out.push({
        y: y + 0.05,
        draw: () => {
          const f = (dx: number, dy: number, ww: number, hh: number, c: Col) => { ctx.fillStyle = PAL[c]; ctx.fillRect(x + dx, y + dy, ww, hh); };
          f(-1, -6, 3, 1, 'outline');
          f(-1, -5, 3, 3, w.body);
          f(0, -7, 1, 1, w.hat ?? 'pl1');
          f(0, -8, 1, 1, w.hat ? 'y0' : 'pl1');
          f(step ? -1 : 0, -2, 1, 2, 't0');
          f(step ? 1 : 0, -2, 1, 2, 't0');
        },
      });
    }
    return out;
  }

  private isSpot(p: [number, number]) {
    return this.spots.some((q) => q[0] === p[0] && q[1] === p[1]);
  }

  private nextSpot(a: [number, number]): [number, number] {
    const n = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
      .map(([dx, dy]) => [a[0] + dx, a[1] + dy] as [number, number])
      .filter((p) => this.isSpot(p));
    return n.length ? n[Math.floor(Math.random() * n.length)] : a;
  }
}

function rgbToHex(rgb: string): string {
  const m = rgb.match(/\d+/g)!;
  return '#' + m.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, '0')).join('');
}
