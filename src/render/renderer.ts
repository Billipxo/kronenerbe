import { hash } from '../game/rng';
import { BLOCK, blockXY, isOwned } from '../game/land';
import { tileAt } from '../game/sim';
import type { BuildingType, GameState } from '../game/types';
import type { BuildingSprite } from './buildingSprites';
import { bossSpriteOf, buildingSprite, campSpriteOf } from './buildingSprites';
import type { CampStyle } from './buildingSprites';
import { darkness, factionOf, seasonAt } from '../game/world';
import { Atmosphere } from './atmosphere';
import type { Decor, Ground } from './island';
import { buildDecor, buildGhost, buildGround, Flora, groundLook, local, ownedBounds, tileTop, worldToTile } from './island';
import { PAL } from './palette';
import { Px } from './pixel';

interface Smoke { x: number; y: number; age: number; life: number; drift: number }

export interface Ghost { type: BuildingType; x: number; y: number; ok: boolean }

/** Zeichnet die Insel auf eine Leinwand. Pixelgenau, ganzzahlige Vergrößerung. */
export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  zoom = 4;
  camX = 0;
  camY = 0;
  selected: { x: number; y: number } | null = null;
  ghost: Ghost | null = null;
  private flora = new Flora();
  private ground!: Ground;
  private ghostLayer!: Ground;
  private waterTiles: [number, number, boolean][] = [];
  /** Hervorgehobenes Gebiet (z. B. beim Antippen von neuem Land). */
  selectedBlock: number | null = null;
  /** Ziel der Siedler (blinkt). */
  expeditionBlock: number | null = null;
  /** Felder, die beim Platzieren einen Bonus geben (grün) oder nehmen (rot). */
  bonusTiles: { x: number; y: number; good: boolean }[] = [];
  /** Gewähltes Gegnerlager. */
  selectedCamp: number | null = null;
  private camps: { id: number; x: number; y: number }[] = [];
  private cursed: number[] = [];
  /** Umkreis eines Versorgungsgebäudes. */
  radius: { x: number; y: number; r: number } | null = null;
  private decor: Decor[] = [];
  private spriteCache = new Map<string, BuildingSprite>();
  private smoke: Smoke[] = [];
  private atmo = new Atmosphere();
  private smokeTimer = 0;
  private clouds: { c: HTMLCanvasElement; x: number; y: number; speed: number }[] = [];
  private groundKey = '';
  private decorKey = '';

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.clouds = Array.from({ length: 5 }, (_, i) => ({ c: cloud(i), x: (i * 97) % 300, y: 10 + i * 23, speed: 1 + (i % 3) * 0.6 }));
  }

  sprite(type: BuildingType, level: number): BuildingSprite {
    const k = `${type}:${level}`;
    let s = this.spriteCache.get(k);
    if (!s) {
      s = buildingSprite(type, level);
      this.spriteCache.set(k, s);
    }
    return s;
  }

  private campSps = new Map<string, BuildingSprite>();
  /** Lagerbild je Fraktion (Endboss, Tierbau oder normales Lager). */
  campSprite(boss = false, style: CampStyle = 'bandits'): BuildingSprite {
    const k = `${boss}:${style}`;
    let sp = this.campSps.get(k);
    if (!sp) this.campSps.set(k, (sp = boss ? bossSpriteOf(style) : campSpriteOf(style)));
    return sp;
  }
  campStyle(s: GameState, c: { boss?: boolean; den?: boolean }): CampStyle {
    return c.den ? 'den' : factionOf(s);
  }

  /** Neu aufbauen, wenn sich Karte oder Gebäude geändert haben. */
  sync(s: GameState) {
    const gk = `${s.seed}:${s.size}:${s.owned.join(',')}:${s.settlement}:${groundLook(s)}`;
    if (gk !== this.groundKey) {
      this.ground = buildGround(s);
      this.ghostLayer = buildGhost(s);
      this.groundKey = gk;
      this.waterTiles = [];
      for (let ty = 0; ty < s.size; ty++)
        for (let tx = 0; tx < s.size; tx++) {
          const t = tileAt(s, tx, ty)!;
          if (t.terrain === 'water' && isOwned(s, tx, ty)) this.waterTiles.push([tx, ty, !!t.river]);
        }
    }
    const dk = gk + seasonAt(s) + s.buildings.map((b) => `${b.x},${b.y}`).join(';');
    if (dk !== this.decorKey) {
      this.decor = buildDecor(s, this.flora);
      this.decorKey = dk;
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(this.canvas.clientWidth * dpr);
    const h = Math.round(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /** Insel mittig einpassen. */
  fit(s: GameState) {
    this.resize();
    const W = this.canvas.width, H = this.canvas.height;
    const bb = ownedBounds(s);
    const bw = bb.x1 - bb.x0 + 8, bh = bb.y1 - bb.y0 + 50;
    this.zoom = Math.max(1, Math.min(8, Math.floor(W / bw), Math.floor((H * 0.62) / bh)));
    this.camX = Math.round(W / 2 - ((bb.x0 + bb.x1) / 2) * this.zoom);
    this.camY = Math.round(H * 0.46 - ((bb.y0 + bb.y1) / 2 + 12) * this.zoom);
  }

  centerOn(s: GameState, sx: number, sy: number) {
    const bb = ownedBounds(s);
    this.camX = Math.round(sx - ((bb.x0 + bb.x1) / 2) * this.zoom);
    this.camY = Math.round(sy - ((bb.y0 + bb.y1) / 2 + 12) * this.zoom);
  }

  setZoom(z: number, fx: number, fy: number) {
    const nz = Math.max(1, Math.min(10, Math.round(z)));
    if (nz === this.zoom) return;
    const wx = (fx - this.camX) / this.zoom, wy = (fy - this.camY) / this.zoom;
    this.zoom = nz;
    this.camX = Math.round(fx - wx * nz);
    this.camY = Math.round(fy - wy * nz);
  }

  pan(dx: number, dy: number, s: GameState) {
    this.camX = Math.round(this.camX + dx);
    this.camY = Math.round(this.camY + dy);
    // Insel (mit Rand für neues Land) nicht ganz aus dem Bild schieben
    const W = this.canvas.width, H = this.canvas.height, z = this.zoom;
    const bb = ownedBounds(s);
    const m = 64;
    this.camX = Math.max(W * 0.15 - (bb.x1 + m) * z, Math.min(W * 0.85 - (bb.x0 - m) * z, this.camX));
    this.camY = Math.max(H * 0.15 - (bb.y1 + m) * z, Math.min(H * 0.85 - (bb.y0 - m) * z, this.camY));
  }

  /** Bildschirmposition der Feldmitte (Gerätepixel). */
  tileScreen(tx: number, ty: number): [number, number] {
    const [wx, wy] = local(tx, ty, 0, 0);
    return [this.camX + wx * this.zoom, this.camY + wy * this.zoom];
  }

  screenToTile(sx: number, sy: number, s: GameState): [number, number] | null {
    const wx = (sx - this.camX) / this.zoom, wy = (sy - this.camY) / this.zoom;
    const [tx, ty] = worldToTile(wx, wy);
    return tileAt(s, tx, ty) ? [tx, ty] : null;
  }

  draw(s: GameState, t: number, dt: number) {
    const { ctx } = this;
    const W = this.canvas.width, H = this.canvas.height, z = this.zoom;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    const [s0, s1, s2] = this.atmo.sky(s);
    sky.addColorStop(0, s0);
    sky.addColorStop(0.6, s1);
    sky.addColorStop(1, s2);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Wolken (langsame Parallaxe)
    const cz = Math.max(2, z - 1);
    for (const c of this.clouds) {
      const span = W / cz + 80;
      const x = (((c.x + t * c.speed * 2 + this.camX / cz / 6) % span) + span) % span - 60;
      ctx.drawImage(c.c, Math.round(x) * cz, Math.round(c.y + this.camY / cz / 8) * cz, c.c.width * cz, c.c.height * cz);
    }

    ctx.setTransform(z, 0, 0, z, this.camX, this.camY);
    const g = this.ground;
    ctx.drawImage(g.canvas, g.ox, g.oy);
    ctx.globalAlpha = 0.42;
    ctx.drawImage(this.ghostLayer.canvas, this.ghostLayer.ox, this.ghostLayer.oy);
    ctx.globalAlpha = 1;
    this.camps = s.camps;
    this.cursed = s.cursed ?? [];
    this.drawBlockMarks(t);
    this.drawWater(s, t);
    this.drawWaterfalls(t);
    this.drawSelection(t);

    // Objekte nach Tiefe sortiert
    type Item = { y: number; draw: () => void };
    const items: Item[] = [];
    for (const d of this.decor) {
      items.push({
        y: d.wy,
        draw: () => {
          const fr = d.sway ? d.sprite.frames[Math.round(Math.sin(t * 1.3 + d.phase) * 0.9) + 1] : d.sprite.frames[0];
          ctx.drawImage(fr, d.wx - d.sprite.ax, d.wy - d.sprite.ay);
        },
      });
    }
    for (const b of s.buildings) {
      const sp = this.sprite(b.type, b.level);
      const [wx, wy] = local(b.x, b.y, 0, 0);
      let frame = 0;
      if (b.type === 'farm') {
        const cyc = (t / 25 + hash(b.id) % 10) % 6;
        frame = Math.min(3, Math.floor(cyc));
      } else if (sp.frames.length > 1) frame = Math.floor(t * 4 + b.id) % sp.frames.length;
      items.push({ y: wy + 0.1, draw: () => ctx.drawImage(sp.frames[frame], wx - sp.ax, wy - sp.ay) });
    }
    if (s.camps.length) {
      for (const c of s.camps) {
        const sp = this.campSprite(!!c.boss, this.campStyle(s, c));
        const [wx, wy] = local(c.x, c.y, 0, 0);
        const frame = Math.floor(t * 4 + c.id) % sp.frames.length;
        items.push({ y: wy + 0.1, draw: () => ctx.drawImage(sp.frames[frame], wx - sp.ax, wy - sp.ay) });
      }
    }
    const gh = this.ghost;
    if (gh) {
      const sp = this.sprite(gh.type, 1);
      const [wx, wy] = local(gh.x, gh.y, 0, 0);
      items.push({
        y: wy + 0.2,
        draw: () => {
          ctx.globalAlpha = 0.55 + Math.sin(t * 5) * 0.15;
          ctx.drawImage(sp.frames[0], wx - sp.ax, wy - sp.ay);
          ctx.globalAlpha = 1;
        },
      });
    }
    items.push(...this.atmo.walkerItems(ctx, s, t, dt));
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    this.updateSmoke(s, dt);
    for (const p of this.smoke) {
      const k = p.age / p.life;
      ctx.globalAlpha = 0.75 * (1 - k);
      ctx.fillStyle = k < 0.3 ? PAL.s3 : PAL.s2;
      const size = k < 0.4 ? 1 : 2;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), size, size);
    }
    ctx.globalAlpha = 1;
    this.atmo.overlay(ctx, s, W, H, z, dt, () => {
      // Fensterlicht über der Dunkelheit
      const dark = darkness(s.simTime);
      ctx.setTransform(z, 0, 0, z, this.camX, this.camY);
      for (const b of s.buildings) {
        const sp = this.sprite(b.type, b.level);
        if (!sp.lights) continue;
        const [wx, wy] = local(b.x, b.y, 0, 0);
        ctx.globalAlpha = dark;
        ctx.drawImage(sp.lights, wx - sp.ax, wy - sp.ay);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = dark * 0.22;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(sp.lights, wx - sp.ax + dx, wy - sp.ay + dy);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    });
  }

  private diamond(tx: number, ty: number, col: string, alpha: number, fill = true) {
    const { ctx } = this;
    const [sx, sy] = tileTop(tx, ty);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = col;
    for (let i = 0; i < 16; i++) {
      const hw = i < 8 ? i * 2 + 2 : (16 - i) * 2;
      if (fill) ctx.fillRect(sx - hw, sy + i, hw * 2, 1);
      else {
        ctx.fillRect(sx - hw, sy + i, 1, 1);
        ctx.fillRect(sx + hw - 1, sy + i, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawBlockMarks(t: number) {
    const mark = (b: number, col: string, a: number) => {
      const [bx, by] = blockXY(b);
      for (let y = 0; y < BLOCK; y++) for (let x = 0; x < BLOCK; x++) this.diamond(bx * BLOCK + x, by * BLOCK + y, col, a);
    };
    // Verfluchtes Land: lila Schleier mit Funken
    for (const b of this.cursed) {
      mark(b, PAL.violet, 0.38 + 0.08 * Math.sin(t * 1.5 + b));
      const [bx, by] = blockXY(b);
      for (let i = 0; i < 6; i++) {
        const h = hash(b, i, 7);
        const ph = (t * 0.5 + (h % 100) / 25) % 3;
        if (ph > 1) continue;
        const [wx, wy] = local(bx * BLOCK + (h % BLOCK), by * BLOCK + ((h >> 5) % BLOCK), 0, 0);
        this.ctx.fillStyle = i % 2 ? PAL.v2 : PAL.violet;
        this.ctx.fillRect(Math.round(wx), Math.round(wy - 4 - ph * 10), 1, 2);
      }
    }
    if (this.expeditionBlock !== null) mark(this.expeditionBlock, PAL.y2, 0.15 + 0.12 * Math.sin(t * 3));
    if (this.selectedBlock !== null) mark(this.selectedBlock, Math.sin(t * 6) > 0 ? PAL.y2 : PAL.pl2, 0.3);
    if (this.radius) {
      const { x, y, r } = this.radius;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) this.diamond(x + dx, y + dy, PAL.b2, 0.2);
    }
    for (const b of this.bonusTiles) this.diamond(b.x, b.y, b.good ? PAL.g3 : PAL.r2, 0.35 + 0.1 * Math.sin(t * 5));
    for (const c of this.camps) this.diamond(c.x, c.y, PAL.r1, c.id === this.selectedCamp ? 0.5 + 0.2 * Math.sin(t * 6) : 0.25 + 0.1 * Math.sin(t * 2));
  }

  private drawWater(s: GameState, t: number) {
    const { ctx } = this;
    for (const [tx, ty, river] of this.waterTiles) {
      {
        const tile = { river };
        // Glitzern
        for (let i = 0; i < 4; i++) {
          const h = hash(s.seed, tx, ty, i);
          const phase = (t * 0.8 + (h % 100) / 25) % 4;
          if (phase > 1) continue;
          const lx = ((h >> 8) % 9) - 4.5, ly = ((h >> 16) % 9) - 4.5;
          const [wx, wy] = local(tx, ty, lx, ly);
          ctx.fillStyle = phase < 0.5 ? PAL.foam : PAL.w3;
          ctx.fillRect(Math.round(wx), Math.round(wy), phase < 0.5 ? 2 : 1, 1);
        }
        // Strömung im Fluss: helle Striche wandern zur Kante
        if (tile.river)
          for (let i = 0; i < 2; i++) {
            const h = hash(s.seed, tx, ty, 50 + i);
            const ly = ((((t * 3 + (h % 16)) % 16) + 16) % 16) - 8;
            const lx = ((h >> 8) % 5) - 2.5;
            const [wx, wy] = local(tx, ty, lx, ly);
            ctx.fillStyle = PAL.w2;
            ctx.fillRect(Math.round(wx) - 1, Math.round(wy), 2, 1);
          }
      }
    }
  }

  private drawWaterfalls(t: number) {
    const { ctx } = this;
    for (const f of this.ground.waterfalls) {
      const w = Math.max(1, f.x1 - f.x0);
      const bottom = Math.max(this.ground.bottom(f.x0), this.ground.bottom(f.x1)) + 26;
      for (let x = 0; x <= w; x++) {
        const wx = f.x0 + x;
        const top = Math.round(f.y0 + ((f.y1 - f.y0) * x) / w);
        for (let y = top; y < bottom; y++) {
          const k = (y - top) / (bottom - top);
          const stripe = (y - Math.floor(t * 30) + x * 3) % 7;
          ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
          ctx.fillStyle = x === 0 ? PAL.w1 : stripe === 0 ? PAL.foam : stripe < 3 ? PAL.w3 : PAL.w2;
          ctx.fillRect(wx, y, 1, 1);
        }
      }
      ctx.globalAlpha = 1;
      // Gischt oben an der Kante
      for (let i = 0; i < 5; i++) {
        const h = hash(i, Math.floor(t * 6));
        ctx.fillStyle = PAL.foam;
        const px = h % (w + 1);
        ctx.fillRect(f.x0 + px, Math.round(f.y0 + ((f.y1 - f.y0) * px) / w) - 1 + ((h >> 4) % 2), 1, 1);
      }
      // Sprühnebel unten
      for (let i = 0; i < 14; i++) {
        const h = hash(i, 7);
        const ph = (t * 0.7 + (h % 100) / 100) % 1;
        const x = f.x0 + w / 2 + (((h >> 5) % 20) - 10) * ph * 1.4;
        const y = bottom - 16 + ph * 14;
        ctx.globalAlpha = 0.7 * (1 - ph);
        ctx.fillStyle = PAL.foam;
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawSelection(t: number) {
    const sel = this.selected;
    if (!sel) return;
    const { ctx } = this;
    const [sx, sy] = tileTop(sel.x, sel.y);
    const pulse = Math.sin(t * 6) > 0;
    ctx.fillStyle = pulse ? PAL.y2 : PAL.pl2;
    for (let i = 0; i < 16; i++) {
      const hw = i < 8 ? i * 2 + 2 : (16 - i) * 2;
      ctx.fillRect(sx - hw, sy + i, 1, 1);
      ctx.fillRect(sx + hw - 1, sy + i, 1, 1);
    }
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 16; i++) {
      const hw = i < 8 ? i * 2 + 2 : (16 - i) * 2;
      ctx.fillRect(sx - hw, sy + i, hw * 2, 1);
    }
    ctx.globalAlpha = 1;
  }

  private updateSmoke(s: GameState, dt: number) {
    this.smokeTimer += dt;
    while (this.smokeTimer > 0.35) {
      this.smokeTimer -= 0.35;
      for (const b of s.buildings) {
        const sp = this.sprite(b.type, b.level);
        const [wx, wy] = local(b.x, b.y, 0, 0);
        for (const [dx, dy] of sp.smoke) this.smoke.push({ x: wx + dx, y: wy + dy, age: 0, life: 2.5 + Math.random(), drift: 2 + Math.random() * 2 });
      }
      for (const c of s.camps) {
          const [wx, wy] = local(c.x, c.y, 0, 0);
          for (const [dx, dy] of this.campSprite(!!c.boss, this.campStyle(s, c)).smoke) this.smoke.push({ x: wx + dx, y: wy + dy, age: 0, life: 2 + Math.random(), drift: 2 + Math.random() * 2 });
        }
    }
    for (const p of this.smoke) {
      p.age += dt;
      p.y -= dt * 5;
      p.x += dt * p.drift * (0.5 + p.age * 0.4);
    }
    this.smoke = this.smoke.filter((p) => p.age < p.life);
    if (this.smoke.length > 400) this.smoke.splice(0, this.smoke.length - 400);
  }
}

function cloud(seed: number): HTMLCanvasElement {
  const p = new Px(48, 16);
  const n = 4 + (seed % 3);
  for (let i = 0; i < n; i++) {
    const x = 8 + i * 7 + (hash(seed, i) % 4), r = 4 + (hash(seed, i, 1) % 4);
    p.blob(x, 10 - r * 0.4, r, r * 0.75, (_x, y) => (y > 11 ? 'w3' : 'foam'));
  }
  p.rect(6, 12, 36, 2, 'w3');
  return p.c;
}
