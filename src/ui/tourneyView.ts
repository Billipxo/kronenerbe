/** Ritterturnier: Lanzenstechen als Timing-Minispiel. Drei Anritte, tippen, wenn der Zeiger in der Mitte ist. */
import { sound } from '../audio/sound';
import { finishTourney, lanceScore, TOURNEY_ROUNDS } from '../game/adventure';
import type { TourneyResult } from '../game/adventure';
import type { GameState, HeroId } from '../game/types';
import { PAL } from '../render/palette';
import type { Col } from '../render/palette';
import { fig, FIG_FX, FIG_FY } from '../render/unitSprites';
import type { FigKind } from '../render/unitSprites';
import { T } from './texts';

const A = T.adv.tourney;
const LW = 200;
/** Dauer eines Anritts in Sekunden, bis die Lanzen sich treffen. */
const RIDE = 2.4;

export class TourneyView {
  private root: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private z = 2;
  private lw = LW;
  private lh = 300;
  private round = 0;
  private t = 0;
  private points: number[] = [];
  /** Zeit seit dem Stoß (zeigt das Ergebnis des Anritts). */
  private shown = -1;
  private last = 0;
  private done = false;
  private result: TourneyResult | null = null;

  constructor(private s: GameState, private hero: HeroId, private onEnd: (r: TourneyResult | null) => void) {
    this.root = document.createElement('div');
    this.root.id = 'tourney';
    this.root.innerHTML = `<canvas></canvas>
      <div class="t-top panel"><div class="b-title">${T.adv.tabs.tourney}: ${T.heroes[hero].name}</div><div class="t-round small"></div></div>
      <div class="t-msg"></div>
      <div class="t-bottom"><button class="btn primary wide t-tap">${A.tap}</button></div>
      <div class="b-result hidden"></div>`;
    document.body.appendChild(this.root);
    document.body.classList.add('in-battle');
    this.canvas = this.root.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.root.querySelector('.t-tap')!.addEventListener('pointerdown', (e) => { e.preventDefault(); this.tap(); });
    this.root.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-t="close"]')) this.close();
    });
    this.resize();
    window.addEventListener('resize', this.resize);
    this.last = performance.now();
    requestAnimationFrame(this.frame);
    this.updateHud();
  }

  private resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.z = Math.max(1, Math.floor(this.canvas.width / LW));
    this.lw = Math.ceil(this.canvas.width / this.z);
    this.lh = Math.ceil(this.canvas.height / this.z);
    this.ctx.imageSmoothingEnabled = false;
  };

  /** Zeigerstellung −1..1; wird mit jedem Anritt schneller. */
  private pointer(): number {
    const speed = 2.2 + this.round * 0.9;
    return Math.sin(this.t * speed);
  }

  private tap() {
    if (this.done || this.shown >= 0) return;
    const p = lanceScore(Math.abs(this.pointer()));
    this.points.push(p);
    sound.play(p > 0 ? 'lance' : 'click');
    this.shown = 0;
    (this.root.querySelector('.t-msg') as HTMLElement).textContent = A.hit[p];
  }

  private updateHud() {
    (this.root.querySelector('.t-round') as HTMLElement).textContent = A.round(Math.min(this.round + 1, TOURNEY_ROUNDS), TOURNEY_ROUNDS);
  }

  private frame = (now: number) => {
    if (!this.root.isConnected) return;
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.done) {
      if (this.shown >= 0) {
        this.shown += dt;
        if (this.shown > 1.3) this.nextRound();
      } else {
        this.t += dt;
        // Zu spät: der Ritter reitet vorbei
        if (this.t > RIDE + 0.25) {
          this.points.push(0);
          this.shown = 0;
          (this.root.querySelector('.t-msg') as HTMLElement).textContent = A.hit[0];
        }
      }
    }
    this.draw(now / 1000);
  };

  private nextRound() {
    this.round++;
    this.shown = -1;
    this.t = 0;
    (this.root.querySelector('.t-msg') as HTMLElement).textContent = '';
    if (this.round >= TOURNEY_ROUNDS) return this.finish();
    this.updateHud();
  }

  private finish() {
    this.done = true;
    this.result = finishTourney(this.s, this.hero, this.points);
    sound.play(this.result?.win ? 'fanfare' : 'lose');
    const r = this.result;
    const el = this.root.querySelector('.b-result') as HTMLElement;
    el.classList.remove('hidden');
    el.innerHTML = r
      ? `<div class="panel"><h2>${r.win ? A.won : A.lost}</h2><p>${A.result(r.score)}</p><p>${A.reward(r.xp, r.gold, r.fame)}</p>
         <div class="row"><button class="btn primary" data-t="close">${T.ok}</button></div></div>`
      : `<div class="row"><button class="btn primary" data-t="close">${T.ok}</button></div>`;
    (this.root.querySelector('.t-bottom') as HTMLElement).classList.add('hidden');
  }

  private close() {
    window.removeEventListener('resize', this.resize);
    document.body.classList.remove('in-battle');
    this.root.remove();
    this.onEnd(this.result);
  }

  private draw(time: number) {
    const { ctx, z, lw, lh } = this;
    const px = (x: number, y: number, w: number, h: number, c: Col | string) => {
      ctx.fillStyle = c in PAL ? PAL[c as Col] : c;
      ctx.fillRect(Math.round(x) * z, Math.round(y) * z, Math.ceil(w) * z, Math.ceil(h) * z);
    };
    const horizon = Math.round(lh * 0.32);
    px(0, 0, lw, horizon, 'w2');
    px(0, horizon * 0.5, lw, horizon * 0.5, 'w3');
    // Zuschauertribüne mit Bannern
    px(0, horizon - 14, lw, 14, 't1');
    for (let x = 4; x < lw; x += 22) {
      px(x, horizon - 30, 2, 18, 't0');
      px(x + 2, horizon - 30, 8, 6, x % 44 < 22 ? 'b1' : 'r1');
      px(x + 2, horizon - 24, 8, 2, 'y1');
    }
    for (let x = 1; x < lw; x += 5) px(x, horizon - 18 + ((x * 7) % 3), 3, 4, (['pl1', 'r2', 'b2', 'y2', 'f2'] as Col[])[x % 5]);
    // Turnierbahn
    px(0, horizon, lw, lh - horizon, 'g1');
    for (let y = horizon; y < lh; y += 6) px(0, y, lw, 2, 'g2');
    const lane = Math.round(lh * 0.52);
    px(0, lane - 2, lw, 4, 'e2');
    // Trennzaun
    for (let x = 0; x < lw; x += 8) px(x, lane - 8, 2, 8, 't0');
    px(0, lane - 8, lw, 2, 't2');
    px(0, lane - 5, lw, 1, 'r1');
    // Reiter
    const k = this.shown >= 0 ? 1 : Math.min(1, this.t / RIDE);
    const meet = lw / 2;
    const xa = 10 + (meet - 18) * k, xb = lw - 10 - (meet - 18) * k;
    const bob = Math.floor(time * 8) % 2;
    this.rider('rider', xa, lane + 6 + bob, false);
    this.rider('knight', xb, lane - 10 - bob, true);
    // Lanzen
    px(xa + 4, lane - 6 + bob, 14, 1, 't2');
    px(xb - 18, lane - 22 - bob, 14, 1, 's2');
    if (this.shown >= 0 && this.shown < 0.5 && this.points[this.points.length - 1] > 0) {
      for (let i = 0; i < 8; i++) px(meet - 4 + ((i * 37) % 9), lane - 16 + ((i * 53) % 9), 1, 1, 'y2');
    }
    // Zeitleiste mit Zeiger
    const bw = Math.min(lw - 20, 160), bx = Math.round((lw - bw) / 2), by = Math.round(lh * 0.72);
    px(bx - 1, by - 1, bw + 2, 10, 'outline');
    px(bx, by, bw, 8, 'r0');
    px(bx + bw * 0.375, by, bw * 0.25, 8, 'y0');
    px(bx + bw * 0.46, by, bw * 0.08, 8, 'g2');
    if (!this.done) {
      const p = this.shown >= 0 ? this.lastPointer : this.pointer();
      if (this.shown < 0) this.lastPointer = p;
      const x = bx + (p + 1) / 2 * bw;
      px(x - 1, by - 4, 3, 16, 'pl2');
      px(x, by - 3, 1, 14, 'outline');
    }
  }
  private lastPointer = 0;

  private rider(kind: FigKind, x: number, y: number, flip: boolean) {
    const { ctx, z } = this;
    const c = fig(kind, 0);
    ctx.save();
    if (flip) {
      ctx.translate((x + FIG_FX) * z, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(c, 0, (y - FIG_FY) * z, c.width * z, c.height * z);
    } else ctx.drawImage(c, (x - FIG_FX) * z, (y - FIG_FY) * z, c.width * z, c.height * z);
    ctx.restore();
  }
}
