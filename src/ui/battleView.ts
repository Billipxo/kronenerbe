import { sound } from '../audio/sound';
import { maxLives } from '../game/dynasty';
/** Kampfansicht: ein kleines Schlachtfeld im Pixel-Stil über der Karte. */
import { abilityReady, battleAdvance, finishBattle, groupCount, resolveInstant, sideShare, useAbility } from '../game/battle';
import type { Battle, BattleResult, BGroup } from '../game/battle';
import { ABILITIES } from '../game/military';
import type { AbilityId } from '../game/military';
import type { EnemyType, GameState } from '../game/types';
import { PAL } from '../render/palette';
import type { Col } from '../render/palette';
import { groundLook, REMAP } from '../render/island';
import { factionOf, isNight } from '../game/world';
import { isUndead } from '../game/military';
import type { Faction } from '../game/world';

/** Zeltfarben des Gegners im Hintergrund. */
const TENT: Record<Faction, [Col, Col]> = { bandits: ['r0', 'r1'], orcs: ['t1', 't2'], undead: ['s0', 's1'], beasts: ['e0', 'e1'] };
import { Px } from '../render/pixel';
import { fig, FIG_FX, FIG_FY, FIG_H, FIG_W } from '../render/unitSprites';
import type { FigKind } from '../render/unitSprites';
import { img, resIcon } from './icons';
import { ft, T } from './texts';

const LW = 160; // logische Breite des Schlachtfelds in Pixeln

export class BattleView {
  private root: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private scale = 2;
  private lw = LW;
  private lh = 200;
  private speed = 1;
  private last = 0;
  private raf = 0;
  private bg: HTMLCanvasElement | null = null;
  private done = false;
  private pos = new Map<number, [number, number]>();
  private initial = 0;

  constructor(private s: GameState, private b: Battle, private onEnd: (r: BattleResult) => void) {
    this.root = document.createElement('div');
    this.root.id = 'battle';
    this.root.innerHTML = `
      <canvas></canvas>
      <div class="b-top panel"><div class="b-title">${b.boss ? ft(this.s).bossTitle : ft(this.s).battle}</div>
        ${isNight(s.simTime) && b.groups.some((g) => g.side === 1 && isUndead(g.key as EnemyType)) ? `<div class="b-note">${T.battle.nightUndead}</div>` : ''}
        <div class="b-bars"><span class="own"><i></i></span><span class="time"></span><span class="foe"><i></i></span></div></div>
      <div class="b-bottom"><div class="b-abilities"></div>
        <div class="b-ctrl"><button class="btn" data-b="speed">1×</button><button class="btn" data-b="instant">${T.battle.instant}</button></div></div>
      <div class="b-banner hidden"></div>
      <div class="b-result hidden"></div>`;
    this.initial = b.groups.length;
    document.body.appendChild(this.root);
    this.canvas = this.root.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.resize();
    window.addEventListener('resize', this.resize);
    this.renderAbilities();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    this.canvas.width = w;
    this.canvas.height = h;
    this.scale = Math.max(1, Math.floor(w / LW));
    this.lw = Math.ceil(w / this.scale);
    this.lh = Math.ceil(h / this.scale);
    this.ctx.imageSmoothingEnabled = false;
    this.bg = null;
    this.pos.clear();
  };

  private frame = (now: number) => {
    if (this.done) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const paused = document.hidden || !!document.querySelector('.modal-wrap');
    if (!paused && !this.b.result) battleAdvance(this.b, dt * this.speed);
    this.draw(now / 1000);
    this.renderHud();
    if (this.b.result) this.finish();
  };

  private onClick(e: Event) {
    const el = (e.target as HTMLElement).closest('[data-b]') as HTMLElement | null;
    if (!el || (el as HTMLButtonElement).disabled) return;
    const a = el.dataset.b!;
    if (a === 'speed') {
      this.speed = this.speed === 1 ? 2 : 1;
      el.textContent = `${this.speed}×`;
    } else if (a === 'instant') {
      resolveInstant(this.b);
    } else if (a === 'close') {
      this.close();
    } else if (a.startsWith('ab:')) {
      useAbility(this.b, a.slice(3) as AbilityId);
    }
  }

  private renderAbilities() {
    const box = this.root.querySelector('.b-abilities')!;
    box.innerHTML = this.b.abilities
      .map((a) => `<button class="ab" data-b="ab:${a.id}"><span class="ab-name">${T.battle.abilities[a.id]}</span>${a.mana ? `<span class="ab-mana">${a.mana} Mana</span>` : ''}<span class="ab-cd"></span></button>`)
      .join('');
  }

  private renderHud() {
    const b = this.b;
    (this.root.querySelector('.own i') as HTMLElement).style.width = `${Math.round(sideShare(b, 0) * 100)}%`;
    (this.root.querySelector('.foe i') as HTMLElement).style.width = `${Math.round(sideShare(b, 1) * 100)}%`;
    const manaLeft = b.abilities.some((a) => a.mana) ? ` · ${Math.floor(b.mana - b.manaUsed)} Mana` : '';
    this.root.querySelector('.time')!.textContent = `${Math.floor(b.t)} s${manaLeft}`;
    const ban = this.root.querySelector('.b-banner') as HTMLElement;
    const showBanner = !!b.banner && b.t - b.banner.at < 2.5 && !b.result;
    if (showBanner) ban.textContent = T.battle.banners[b.banner!.key];
    ban.classList.toggle('hidden', !showBanner);
    for (const a of b.abilities) {
      const btn = this.root.querySelector(`[data-b="ab:${a.id}"]`) as HTMLButtonElement | null;
      if (!btn) continue;
      const ready = abilityReady(b, a.id);
      btn.disabled = !ready;
      const left = Math.max(0, a.readyAt - b.t);
      const cd = ABILITIES[a.id].cd * b.cdFactor;
      (btn.querySelector('.ab-cd') as HTMLElement).style.height = ready ? '0%' : `${Math.min(100, (left / cd) * 100)}%`;
      const act = (b.until[a.id] ?? -1) > b.t;
      btn.classList.toggle('on', act);
    }
  }

  private finish() {
    if (this.done) return;
    this.done = true;
    cancelAnimationFrame(this.raf);
    this.draw(performance.now() / 1000);
    this.renderHud();
    const r = finishBattle(this.s, this.b);
    sound.play(r.win ? 'win' : 'lose');
    const res = this.root.querySelector('.b-result') as HTMLElement;
    const list = (c: Record<string, number | undefined>, names: Record<string, string>) =>
      Object.entries(c).filter(([, v]) => v).map(([k, v]) => `<li>${k in T.res ? img(resIcon(k as never)) : ''}<b>${v}</b> ${names[k] ?? k}</li>`).join('');
    const parts: string[] = [`<h2>${r.win ? T.battle.won : T.battle.lost}</h2>`];
    if (r.ended) parts.push(`<p><b>${r.ended === 'victory' ? ft(this.s).bossWon : T.battle.fell}</b></p>`);
    if (r.blessing) parts.push(`<p class="good"><b>${T.battle.blessing}</b></p>`);
    if (r.win) {
      parts.push(`<h3>${T.battle.loot}</h3><ul class="gains">${list(r.loot, T.res)}</ul>`);
      if (this.b.used) parts.push(`<p class="muted small">${T.battle.activeBonus(Math.min(3, this.b.used) * 10)}</p>`);
      if (r.conquered !== null) parts.push(`<p class="good"><b>${T.battle.conquered}</b></p>`);
      if (r.item) parts.push(`<p><b>${T.battle.itemFound}</b> ${T.itemName(r.item)}</p>`);
      if (r.artifact) parts.push(`<p class="good"><b>${T.adv.collection.found(T.adv.collection.names[r.artifact])}</b></p>`);
    } else {
      parts.push(`<p>${T.battle.lostInfo}</p>`);
      if (Object.keys(r.stolen).length) parts.push(`<h3>${T.battle.stolen}</h3><ul class="gains">${list(r.stolen, T.res)}</ul>`);
      if (r.livesLost && !r.ended) parts.push(`<p>${T.battle.lifeLost(this.s.lives, maxLives(this.s))}</p>`);
    }
    const lost = list(r.lost as Record<string, number>, T.units);
    if (lost) parts.push(`<h3>${T.battle.fallen}</h3><ul class="gains">${lost}</ul>`);
    if (r.mana) parts.push(`<p class="muted small">${T.battle.manaUsed(r.mana)}</p>`);
    for (const h of r.heroUps) parts.push(`<p>${T.battle.heroUp(T.heroes[h].name)}</p>`);
    parts.push(`<p class="muted small">${T.battle.duration(r.seconds)}</p>`);
    parts.push(`<div class="row"><button class="btn primary" data-b="close">${T.ok}</button></div>`);
    res.innerHTML = `<div class="panel">${parts.join('')}</div>`;
    res.classList.remove('hidden');
    this.root.querySelector('.b-bottom')!.classList.add('hidden');
    this.result = r;
  }

  private result: BattleResult | null = null;

  close() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.root.remove();
    this.done = true;
    if (this.result) this.onEnd(this.result);
  }

  /* ---------- Zeichnen ---------- */

  private background(): HTMLCanvasElement {
    if (this.bg) return this.bg;
    const w = this.lw, h = this.lh;
    const p = new Px(w, h);
    const horizon = Math.round(h * 0.3);
    // Himmel in Stufen
    const sky: (keyof typeof PAL)[] = ['w2', 'w3', 'foam'];
    for (let i = 0; i < 3; i++) p.rect(0, Math.round((horizon * i) / 3), w, Math.ceil(horizon / 3) + 1, sky[i]);
    const look = groundLook(this.s);
    const L = (k: Col): Col => REMAP[look][k] ?? k;
    // Hügel
    for (let x = 0; x < w; x++) {
      const hh = Math.round(8 + Math.sin(x / 13) * 4 + Math.sin(x / 5.3) * 2);
      p.rect(x, horizon - hh, 1, hh, x % 7 < 4 ? L('g0') : L('p1'));
    }
    // Wiese mit Streifen, Grasbüscheln und Blumen
    p.rect(0, horizon, w, h - horizon, L('g1'));
    for (let y = horizon; y < h; y += 6) p.rect(0, y, w, 2, L('g2'));
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < w * h * 0.01; i++) {
      const x = Math.floor(rnd() * w), y = horizon + Math.floor(rnd() * (h - horizon));
      const r = rnd();
      if (r < 0.6) { p.set(x, y, L('g0')); p.set(x + 1, y - 1, L('g0')); }
      else if (r < 0.75) p.set(x, y, L('g3'));
      else if (r < 0.85) p.set(x, y, L('y2'));
      else if (r < 0.92) p.set(x, y, L('pink'));
      else p.set(x, y, L('pl2'));
    }
    // Bäume am Rand
    for (const [tx, ty] of [[6, horizon + 4], [w - 10, horizon + 2], [12, h - 14], [w - 12, h - 10]] as [number, number][]) {
      p.rect(tx, ty - 6, 2, 6, 't1');
      p.blob(tx + 1, ty - 10, 6, 6, (x, y) => (y < ty - 12 ? L('f2') : x > tx + 2 ? L('f1') : L('f0')));
    }
    // Eigene Fahne links, Lager des Gegners rechts
    p.rect(14, horizon - 2, 1, 16, 't0');
    p.rect(15, horizon - 2, 7, 5, 'b1');
    p.rect(16, horizon - 1, 2, 2, 'y1');
    const [tent0, tent1] = TENT[factionOf(this.s)];
    p.poly([[w - 28, horizon + 10], [w - 14, horizon + 10], [w - 21, horizon - 2]], tent0);
    p.poly([[w - 21, horizon - 2], [w - 14, horizon + 10], [w - 12, horizon + 6]], tent1);
    p.rect(w - 22, horizon + 5, 2, 5, 'outline');
    this.bg = p.outline().c;
    return this.bg;
  }

  /** Position einer Gruppe auf dem Feld (logische Pixel, Fußpunkt der Mitte). */
  private place(g: BGroup): [number, number] {
    const k = this.pos.get(g.id);
    if (k) return k;
    if (g.id >= this.initial) {
      // Verstärkung des Räuberkönigs: stürmt von vorne heran
      const p: [number, number] = [this.lw / 2 + 10, Math.round(this.lh * 0.58)];
      this.pos.set(g.id, p);
      return p;
    }
    const same = this.b.groups.filter((o) => o.side === g.side && o.row === g.row && o.id < this.initial);
    const i = same.indexOf(g);
    const top = Math.round(this.lh * 0.38), bottom = Math.round(this.lh * 0.78);
    const y = Math.round(top + ((i + 0.5) * (bottom - top)) / same.length);
    const dx = g.row === 'front' ? 22 : 52;
    const x = g.side === 0 ? this.lw / 2 - dx : this.lw / 2 + dx;
    const p: [number, number] = [x, y];
    this.pos.set(g.id, p);
    return p;
  }

  private draw(t: number) {
    const { ctx, scale: z, b } = this;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.background(), 0, 0, this.lw * z, this.lh * z);
    const list = [...b.groups].sort((a, c) => this.place(a)[1] - this.place(c)[1]);
    // Schildwall
    if ((b.until.shieldwall ?? -1) > b.t) {
      ctx.globalAlpha = 0.35 + 0.1 * Math.sin(t * 8);
      ctx.fillStyle = PAL.b2;
      ctx.fillRect((this.lw / 2 - 12) * z, this.lh * 0.3 * z, 3 * z, this.lh * 0.5 * z);
      ctx.globalAlpha = 1;
    }
    for (const g of list) this.drawGroup(g, t);
    this.drawFx(t);
    // Rauch beim Räuberkönig: graue Schwaden über deinen Schützen
    if (b.boss && b.t < b.boss.smokeUntil) {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = PAL.s2;
      for (let i = 0; i < 14; i++) {
        const x = this.lw / 2 - 70 + ((i * 23 + t * 6) % 60), y = this.lh * 0.36 + ((i * 41) % (this.lh * 0.42));
        ctx.fillRect(Math.round(x) * z, Math.round(y) * z, 10 * z, 5 * z);
      }
      ctx.globalAlpha = 1;
    }
    // Ansporn: goldene Funken
    if ((b.until.rally ?? -1) > b.t) {
      ctx.fillStyle = PAL.y2;
      for (let i = 0; i < 20; i++) {
        const x = ((i * 37 + t * 30) % (this.lw / 2)) | 0, y = (this.lh * 0.35 + ((i * 53 + t * 40) % (this.lh * 0.45))) | 0;
        ctx.fillRect(x * z, y * z, z, z);
      }
    }
  }

  private drawGroup(g: BGroup, t: number) {
    const { ctx, scale: z, b } = this;
    const n = groupCount(g);
    const [x, y] = this.place(g);
    if (n <= 0) {
      // Gefallen: kleiner Haufen
      ctx.fillStyle = PAL.e1;
      ctx.fillRect((x - 4) * z, (y - 1) * z, 8 * z, 2 * z);
      return;
    }
    const kind = g.key as FigKind;
    const shown = g.kind === 'hero' || g.kind === 'tower' ? 1 : Math.min(4, Math.max(1, Math.ceil(n / 5)));
    const attacking = g.ranged ? b.t - g.shotAt < 0.3 : g.target >= 0 && Math.floor(t * 3 + g.id) % 2 === 0;
    const hit = b.t - g.hitAt < 0.12 && Math.floor(t * 20) % 2 === 0;
    if (b.t - g.hitAt < 0.03 && Math.random() < 0.3) sound.play('hit');
    const charge = g.side === 0 && !g.ranged && (b.until.charge ?? -1) > b.t;
    for (let i = shown - 1; i >= 0; i--) {
      const ox = (i % 2) * -7 + Math.floor(i / 2) * -3, oy = (i % 2) * 3 - Math.floor(i / 2) * 5;
      const fx = (g.side === 0 ? ox : -ox) + (charge ? (g.side === 0 ? 3 : 0) : 0) + (hit ? 1 : 0);
      const c = fig(kind, attacking && i === 0 ? 1 : 0);
      // Der fliegende Drache schwebt über dem Feld
      const fly = b.boss && g.id === b.boss.king && (b.boss.flyUntil ?? -1) > b.t ? 14 + Math.sin(t * 4) * 2 : 0;
      const px = x + fx, py = y + oy - fly;
      const ax = Math.round((c.width * FIG_FX) / FIG_W), ay = c.height - (FIG_H - FIG_FY);
      ctx.save();
      if (g.side === 1) {
        ctx.translate((px + ax) * z, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(c, 0, (py - ay) * z, c.width * z, c.height * z);
      } else ctx.drawImage(c, (px - ax) * z, (py - ay) * z, c.width * z, c.height * z);
      ctx.restore();
    }
    // Lebensbalken und Zahl
    const share = g.pool / g.maxPool;
    const bx = x - 8, by = y + 4;
    ctx.fillStyle = PAL.outline;
    ctx.fillRect(bx * z, by * z, 16 * z, 3 * z);
    ctx.fillStyle = g.side === 0 ? PAL.g2 : PAL.r2;
    ctx.fillRect((bx + 0.5) * z, (by + 0.5) * z, Math.max(0, 15 * share) * z, 2 * z);
    ctx.font = `600 ${Math.max(10, 6 * z)}px 'Pixelify Sans', monospace`;
    ctx.textAlign = 'center';
    const label = g.kind === 'hero' ? T.heroes[g.key as 'konrad'].name : T.battle.bossNames[g.key] ? T.battle.bossNames[g.key] : g.kind === 'tower' ? `${T.battle.tower} ${n}` : String(n);
    ctx.fillStyle = PAL.outline;
    ctx.fillText(label, x * z + 1, (by + 9) * z + 1);
    ctx.fillStyle = PAL.pl2;
    ctx.fillText(label, x * z, (by + 9) * z);
  }

  /** Feuerball fällt vom Himmel, Eiswand wächst, Spaltschlag blitzt. */
  private drawSpell(kind: 'fire' | 'ice' | 'cleave', k: number, [x, y]: [number, number]) {
    const { ctx, scale: z } = this;
    const px = (xx: number, yy: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(Math.round(xx) * z, Math.round(yy) * z, w * z, h * z); };
    if (kind === 'fire') {
      if (k < 0.5) {
        const q = k / 0.5;
        const fx = x - 30 + 30 * q, fy = y - 70 + 60 * q;
        px(fx - 2, fy - 2, 5, 5, PAL.a1);
        px(fx - 1, fy - 1, 3, 3, PAL.y2);
        px(fx - 5, fy - 5, 2, 2, PAL.a2);
        px(fx - 8, fy - 8, 1, 1, PAL.a0);
      } else {
        const r = 4 + (k - 0.5) * 30;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          px(x + Math.cos(a) * r, y - 10 + Math.sin(a) * r * 0.6, 2, 2, i % 3 ? PAL.a1 : PAL.y2);
        }
        px(x - 3, y - 13, 7, 6, k < 0.75 ? PAL.y2 : PAL.a2);
      }
    } else if (kind === 'ice') {
      const h = Math.min(1, k * 3) * 18;
      ctx.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
      for (let i = -2; i <= 2; i++) {
        const hh = h * (1 - Math.abs(i) * 0.2);
        px(x + i * 3 - 10, y - hh, 2, hh, i % 2 ? PAL.w3 : PAL.w2);
        px(x + i * 3 - 10, y - hh, 2, 1, PAL.foam);
      }
      ctx.globalAlpha = 1;
    } else {
      const w = 6 + k * 16;
      for (let i = 0; i < w; i++) px(x - w / 2 + i, y - 18 + i * 0.6, 1, 1, i % 2 ? PAL.s3 : PAL.pl2);
    }
  }

  private drawFx(t: void | number) {
    void t;
    const { ctx, scale: z, b } = this;
    for (const f of b.fx) {
      const age = b.t - f.at;
      const dur = f.kind === 'stone' ? 0.8 : f.kind === 'volley' ? 0.7 : f.kind === 'swing' ? 0.4 : f.kind === 'fire' ? 0.9 : f.kind === 'ice' ? 1.2 : 0.5;
      if (age < 0 || age > dur) continue;
      const k = age / dur;
      const tgt = b.groups[f.to];
      if (tgt && (f.kind === 'fire' || f.kind === 'ice' || f.kind === 'cleave')) {
        this.drawSpell(f.kind, k, this.place(tgt));
        continue;
      }
      const from = b.groups[f.from], to = tgt;
      if (!from || !to) continue;
      const [x0, y0] = this.place(from), [x1, y1] = this.place(to);
      let x: number, y: number;
      if (f.kind === 'swing') {
        // Kettenschwung: Kette vom König zum Ziel, dann ein Aufprall
        const n = 8;
        ctx.fillStyle = PAL.s1;
        for (let i = 0; i <= n; i++) {
          const q = (i / n) * Math.min(1, k * 2);
          ctx.fillRect(Math.round(x0 + (x1 - x0) * q) * z, Math.round(y0 - 12 + (y1 - y0) * q - Math.sin(q * Math.PI) * 8) * z, z, z);
        }
        if (k > 0.5) {
          ctx.fillStyle = PAL.pl2;
          ctx.fillRect((x1 - 2) * z, (y1 - 12) * z, 4 * z, 4 * z);
        }
        continue;
      }
      if (f.kind === 'volley') {
        x = x1 + ((f.to * 7 + Math.floor(k * 3)) % 9) - 4;
        y = y1 - 30 + k * 26;
      } else {
        x = x0 + (x1 - x0) * k;
        y = y0 - 10 + (y1 - y0) * k - Math.sin(k * Math.PI) * (f.kind === 'stone' ? 25 : 10);
      }
      ctx.fillStyle = f.kind === 'stone' ? PAL.s1 : PAL.t0;
      if (f.kind === 'stone') ctx.fillRect((x - 1) * z, (y - 1) * z, 3 * z, 3 * z);
      else {
        const dir = to.side === 1 ? 1 : -1;
        ctx.fillRect(x * z, y * z, 4 * z * dir, z);
        ctx.fillStyle = PAL.s3;
        ctx.fillRect((x + 3 * dir) * z, y * z, z, z);
      }
    }
  }
}
