import { BUILD_MENU, BUILDINGS } from '../game/buildings';
import {
  baseProduction, buildCost, buildingAt, canAfford, cap, castleLevel, citizens, housingOf, levelLimit, placeProblem,
  productionRates, tileAt, upgradeCost, workersNeeded, workRatio,
} from '../game/sim';
import type { OfflineReport } from '../game/offline';
import { RESOURCES } from '../game/types';
import type { Building, BuildingType, Cost, GameState } from '../game/types';
import type { Renderer } from '../render/renderer';
import { img, resIcon } from './icons';
import { duration, fmt, fmtRate, T } from './texts';

export interface UiActions {
  build(type: BuildingType, x: number, y: number): boolean;
  upgrade(id: number): boolean;
  exportCode(): string;
  importCode(code: string): Promise<string | null>;
  restoreBeforeImport(): Promise<boolean>;
  hasBeforeImport(): Promise<boolean>;
  lastSaved(): number;
  markHint(id: string): boolean;
  onSelectionChange(): void;
}

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

type Sheet =
  | { kind: 'none' }
  | { kind: 'tile'; x: number; y: number; choosing: BuildingType | null }
  | { kind: 'building'; id: number };

export class Ui {
  private sheet: Sheet = { kind: 'none' };
  private sheetEl = $('#sheet');
  private topEl = $('#hud-top');
  private lastSheetHtml = '';

  constructor(private getState: () => GameState, private r: Renderer, private act: UiActions) {
    $('#btn-menu').innerHTML = img(resIcon('menu'), 'ico big');
    $('#btn-menu').addEventListener('click', () => this.openMenu());
    this.sheetEl.addEventListener('click', (e) => this.onSheetClick(e));
    this.topEl.addEventListener('click', (e) => {
      const chip = (e.target as HTMLElement).closest('[data-res]') as HTMLElement | null;
      if (chip) this.toast(chip.dataset.tip ?? '');
    });
  }

  /* ---------- Auswahl ---------- */

  tapTile(x: number, y: number) {
    const s = this.getState();
    const b = buildingAt(s, x, y);
    if (this.sheet.kind === 'tile' && this.sheet.choosing && this.sheet.x === x && this.sheet.y === y) return;
    this.sheet = b ? { kind: 'building', id: b.id } : { kind: 'tile', x, y, choosing: null };
    this.syncSelection();
    this.render(true);
  }

  clearSelection() {
    this.sheet = { kind: 'none' };
    this.syncSelection();
    this.render(true);
  }

  private syncSelection() {
    const s = this.getState();
    const sh = this.sheet;
    if (sh.kind === 'none') {
      this.r.selected = null;
      this.r.ghost = null;
    } else if (sh.kind === 'tile') {
      this.r.selected = { x: sh.x, y: sh.y };
      this.r.ghost = sh.choosing ? { type: sh.choosing, x: sh.x, y: sh.y, ok: true } : null;
    } else {
      const b = s.buildings.find((q) => q.id === sh.id);
      this.r.selected = b ? { x: b.x, y: b.y } : null;
      this.r.ghost = null;
    }
    this.act.onSelectionChange();
  }

  /* ---------- Anzeige ---------- */

  render(force = false) {
    this.renderTop();
    this.renderSheet(force);
  }

  private renderTop() {
    const s = this.getState();
    const rates = productionRates(s);
    const limit = cap(s);
    const chips = RESOURCES.map((k) => {
      const full = s.resources[k] >= limit - 0.5;
      const tip = `${T.res[k]}: ${fmt(s.resources[k])} von ${fmt(limit)} · +${fmtRate(rates[k])} ${T.perMin}`;
      return `<button class="chip${full ? ' full' : ''}" data-res="${k}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">
        ${img(resIcon(k))}<span class="v">${fmt(s.resources[k])}</span><span class="r">+${fmtRate(rates[k])}/Min</span></button>`;
    });
    const c = citizens(s), need = workersNeeded(s);
    const short = need > c;
    const tip = `${T.citizens}: ${c} · ${T.jobs}: ${need}${short ? ' · ' + T.workersShort : ''}`;
    chips.push(`<button class="chip${short ? ' warn' : ''}" data-res="citizens" data-tip="${esc(tip)}" aria-label="${esc(tip)}">
      ${img(resIcon('citizens'))}<span class="v">${c}</span><span class="r">Arbeit: ${need}</span></button>`);
    const html = chips.join('');
    if (html !== this.topEl.dataset.h) {
      this.topEl.innerHTML = html;
      this.topEl.dataset.h = html;
    }
  }

  private costHtml(c: Cost) {
    const s = this.getState();
    return RESOURCES.filter((k) => c[k])
      .map((k) => `<span class="cost${s.resources[k] + 1e-9 < c[k]! ? ' lack' : ''}">${img(resIcon(k))}${fmt(c[k]!)}</span>`)
      .join('');
  }

  private thumb(type: BuildingType, level: number) {
    const sp = this.r.sprite(type, level);
    return `<img class="thumb" src="${thumbUrl(sp.frames[0], `${type}${level}`)}" alt="">`;
  }

  private renderSheet(force: boolean) {
    const s = this.getState();
    const sh = this.sheet;
    let html = '';
    if (sh.kind === 'tile') html = this.tileHtml(s, sh);
    else if (sh.kind === 'building') {
      const b = s.buildings.find((q) => q.id === sh.id);
      html = b ? this.buildingHtml(s, b) : '';
    }
    if (!force && html === this.lastSheetHtml) return;
    this.lastSheetHtml = html;
    this.sheetEl.innerHTML = html;
    this.sheetEl.classList.toggle('open', html !== '');
    if (force) this.reveal();
  }

  /** Gewähltes Feld über das Menü schieben, falls es verdeckt wäre. */
  private reveal() {
    const sel = this.r.selected;
    if (!sel || this.sheet.kind === 'none') return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const limit = (window.innerHeight - this.sheetEl.offsetHeight - 24) * dpr;
    const top = 130 * dpr;
    const [, sy] = this.r.tileScreen(sel.x, sel.y);
    const s = this.getState();
    if (sy > limit) this.r.pan(0, Math.max(limit - sy, top - sy), s);
  }

  private header(title: string, sub: string, thumb = '') {
    return `<div class="sheet-head">${thumb}<div class="ttl"><h2>${esc(title)}</h2><div class="sub">${esc(sub)}</div></div>
      <button class="icon-btn" data-act="close" aria-label="${T.close}">${img(resIcon('close'), 'ico big')}</button></div>`;
  }

  private tileHtml(s: GameState, sh: Extract<Sheet, { kind: 'tile' }>) {
    const t = tileAt(s, sh.x, sh.y)!;
    const name = t.river ? T.river : t.path ? T.path : T.terrain[t.terrain];
    if (sh.choosing) {
      const type = sh.choosing;
      const d = BUILDINGS[type];
      const c = buildCost(s, type);
      const ok = canAfford(s, c);
      const prod = d.produces ? `<p>${T.produces}: +${fmtRate(baseProduction(s, { id: 0, type, x: sh.x, y: sh.y, level: 1 }))} ${T.res[d.produces.res]} ${T.perMin}</p>` : '';
      const housing = d.housing ? `<p>${T.housing(d.housing)}</p>` : '';
      return `${this.header(T.building[type], T.buildingInfo[type], this.thumb(type, 1))}
        <div class="body">${prod}${housing}<div class="costs">${this.costHtml(c)}</div>${ok ? '' : `<p class="warn-text">${T.problem.money}</p>`}</div>
        <div class="row"><button class="btn" data-act="back">${T.cancel}</button>
        <button class="btn primary" data-act="confirm" ${ok ? '' : 'disabled'}>${T.confirmBuild}</button></div>`;
    }
    const buildable = t.terrain === 'meadow' || t.terrain === 'fertile';
    if (!buildable) return `${this.header(name, T.terrainInfo[t.terrain])}`;
    const cards = BUILD_MENU.map((type) => {
      const d = BUILDINGS[type];
      const prob = placeProblem(s, type, sh.x, sh.y);
      const c = buildCost(s, type);
      const afford = canAfford(s, c);
      const reason = prob === 'neighbor' ? T.problem.neighbor[d.needsNeighbor!] : prob ? T.problem[prob] : '';
      return `<button class="card${prob ? ' off' : ''}${!prob && !afford ? ' poor' : ''}" data-act="choose" data-type="${type}" ${prob ? 'disabled' : ''}>
        ${this.thumb(type, 1)}<span class="cname">${T.building[type]}</span>
        <span class="costs">${prob ? `<span class="why">${reason}</span>` : this.costHtml(c)}</span></button>`;
    }).join('');
    return `${this.header(name, T.chooseBuilding)}<div class="cards">${cards}</div>`;
  }

  private buildingHtml(s: GameState, b: Building) {
    const d = BUILDINGS[b.type];
    const lines: string[] = [];
    if (d.produces) {
      const ratio = d.workers ? workRatio(s) : 1;
      lines.push(`<p>${T.produces}: +${fmtRate(baseProduction(s, b) * ratio)} ${T.res[d.produces.res]} ${T.perMin}</p>`);
    }
    if (d.housing) lines.push(`<p>${T.housing(housingOf(b))}</p>`);
    if (b.type === 'castle') lines.push(`<p>${T.storage(fmt(cap(s)))}</p>`);
    if (d.workers) {
      const need = workersNeeded(s), have = Math.min(need, citizens(s));
      lines.push(`<p class="${have < need ? 'warn-text' : ''}">${T.workers(have, need)}</p>`);
    }
    let action = '';
    if (d.maxLevel > 1) {
      if (b.level >= d.maxLevel) action = `<p class="muted">${T.problem.max}</p>`;
      else if (b.level >= levelLimit(s, b)) action = `<p class="muted">${T.problem.castle}</p>`;
      else {
        const c = upgradeCost(b);
        const ok = canAfford(s, c);
        action = `<div class="costs">${this.costHtml(c)}</div>
          <button class="btn primary wide" data-act="upgrade" ${ok ? '' : 'disabled'}>${T.upgradeTo(b.level + 1)}</button>`;
      }
    }
    const sub = d.maxLevel > 1 ? T.level(b.level, d.maxLevel) : '';
    return `${this.header(T.building[b.type], sub, this.thumb(b.type, b.level))}
      <div class="body"><p class="muted">${T.buildingInfo[b.type]}</p>${lines.join('')}${action}</div>`;
  }

  private onSheetClick(e: Event) {
    const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!el || (el as HTMLButtonElement).disabled) return;
    const sh = this.sheet;
    switch (el.dataset.act) {
      case 'close':
        this.clearSelection();
        break;
      case 'choose':
        if (sh.kind === 'tile') {
          sh.choosing = el.dataset.type as BuildingType;
          this.syncSelection();
          this.render(true);
        }
        break;
      case 'back':
        if (sh.kind === 'tile') {
          sh.choosing = null;
          this.syncSelection();
          this.render(true);
        }
        break;
      case 'confirm':
        if (sh.kind === 'tile' && sh.choosing) {
          const type = sh.choosing;
          if (this.act.build(type, sh.x, sh.y)) {
            this.toast(T.built(T.building[type]));
            const b = buildingAt(this.getState(), sh.x, sh.y)!;
            this.sheet = { kind: 'building', id: b.id };
            this.syncSelection();
            this.render(true);
            this.maybeHints();
          }
        }
        break;
      case 'upgrade':
        if (sh.kind === 'building' && this.act.upgrade(sh.id)) {
          const b = this.getState().buildings.find((q) => q.id === sh.id)!;
          this.toast(T.upgraded(T.building[b.type], b.level));
          this.render(true);
        }
        break;
    }
  }

  maybeHints() {
    const s = this.getState();
    if (workersNeeded(s) > citizens(s) && this.act.markHint('workers')) this.hint(T.hints.workers);
    else if (s.buildings.length >= 6 && castleLevel(s) === 1 && this.act.markHint('castle')) this.hint(T.hints.castle);
  }

  /* ---------- Fenster ---------- */

  toast(msg: string) {
    if (!msg) return;
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout((el as unknown as { _t: number })._t);
    (el as unknown as { _t: number })._t = window.setTimeout(() => el.classList.remove('show'), 2600);
  }

  modal(html: string, onOpen?: (root: HTMLElement, close: () => void) => void) {
    const root = $('#modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal panel" role="dialog">${html}</div>`;
    root.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) close();
      const a = (e.target as HTMLElement).closest('[data-act="mclose"]');
      if (a) close();
    });
    onOpen?.(wrap, close);
  }

  hint(text: string) {
    this.modal(`<p class="hint-text">${esc(text)}</p><div class="row"><button class="btn primary" data-act="mclose">${T.ok}</button></div>`);
  }

  away(rep: OfflineReport) {
    const lines = RESOURCES.filter((k) => rep.gained[k] >= 1)
      .map((k) => `<li>${img(resIcon(k))}<b>+${fmt(rep.gained[k])}</b> ${T.res[k]}</li>`)
      .join('');
    const capped = rep.awaySeconds > rep.simulatedSeconds ? `<p class="muted">${T.away.capped(duration(rep.simulatedSeconds))}</p>` : '';
    this.modal(`<h2>${T.away.title}</h2><p>${T.away.time(duration(rep.awaySeconds))}</p>
      ${lines ? `<ul class="gains">${lines}</ul>` : `<p>${T.away.nothing}</p>`}${capped}
      ${rep.hitCap ? `<p class="muted">${T.away.full}</p>` : ''}
      <div class="row"><button class="btn primary" data-act="mclose">${T.away.ok}</button></div>`);
  }

  async openMenu() {
    const ago = duration((Date.now() - this.act.lastSaved()) / 1000);
    const canRestore = await this.act.hasBeforeImport();
    this.modal(
      `<div class="sheet-head"><div class="ttl"><h2>${T.menu}</h2><div class="sub">${T.savedAgo(ago)}</div></div>
        <button class="icon-btn" data-act="mclose" aria-label="${T.close}">${img(resIcon('close'), 'ico big')}</button></div>
      <h3>${T.backup.title}</h3><p class="muted">${T.backup.info}</p>
      <div class="row"><button class="btn" data-m="show">${T.backup.show}</button><button class="btn" data-m="paste">${T.backup.paste}</button></div>
      <div class="m-area"></div>
      ${canRestore ? `<div class="row"><button class="btn" data-m="restore">${T.backup.restore}</button></div>` : ''}
      <p class="muted small">${T.install}</p>
      <p class="muted small">${T.version(__APP_VERSION__)}</p>`,
      (root, close) => {
        const area = root.querySelector('.m-area') as HTMLElement;
        root.addEventListener('click', async (e) => {
          const m = (e.target as HTMLElement).closest('[data-m]') as HTMLElement | null;
          if (!m) return;
          if (m.dataset.m === 'show') {
            area.innerHTML = `<textarea readonly rows="5">${esc(this.act.exportCode())}</textarea>
              <div class="row"><button class="btn primary" data-m="copy">${T.backup.copy}</button></div>`;
          } else if (m.dataset.m === 'copy') {
            const ta = area.querySelector('textarea')!;
            try {
              await navigator.clipboard.writeText(ta.value);
              this.toast(T.backup.copied);
            } catch {
              ta.select();
              this.toast(T.backup.copyFail);
            }
          } else if (m.dataset.m === 'paste') {
            area.innerHTML = `<textarea rows="5" placeholder="${T.backup.pastePlaceholder}"></textarea>
              <div class="row"><button class="btn primary" data-m="load">${T.backup.load}</button></div>`;
          } else if (m.dataset.m === 'load') {
            const code = area.querySelector('textarea')!.value;
            if (!code.trim() || !confirm(T.backup.confirmLoad)) return;
            const err = await this.act.importCode(code);
            if (err) this.toast(err);
            else {
              this.toast(T.backup.loaded);
              close();
            }
          } else if (m.dataset.m === 'restore') {
            if (!confirm(T.backup.confirmLoad)) return;
            if (await this.act.restoreBeforeImport()) {
              this.toast(T.backup.restored);
              close();
            }
          }
        });
      },
    );
  }
}

const thumbs = new Map<string, string>();
function thumbUrl(c: HTMLCanvasElement, key: string) {
  if (!thumbs.has(key)) thumbs.set(key, c.toDataURL());
  return thumbs.get(key)!;
}
