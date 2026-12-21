import { advAction, advHtml } from './adventureUi';
import { toggleChallenge } from '../game/feats';
import { sound } from '../audio/sound';
import type { AdvSel, AdvTab } from './adventureUi';
import { TourneyView } from './tourneyView';
import { biomeOf, isNight, seasonInfo, weatherAt } from '../game/world';
import { maxLives } from '../game/dynasty';
import { BUILD_MENU, BUILDINGS } from '../game/buildings';
import { BLOCK, blockOf, blockXY, isOwned, landBuyable } from '../game/land';
import { claimQuest, currentEmpire, questDone, questProgress, questsUnlocked } from '../game/quests';
import type { EmpireGoal } from '../game/quests';
import { RESEARCH, researchById } from '../game/research';
import {
  activeNeeds, ascentMissing, branchOpen, buildCost, buildingAt, canAfford, cap, citizens, citizensByClass, classOf, covered, happyFactor,
  hasAdvisor, housingOf, inputRate, landCost, landProblem, landTime, lastRun, levelLimit, lockedBy, neighborBonus,
  neighborBonusParts, outputRate, placeProblem, productionRates, researchAvailable, researchProblem, satisfaction,
  sendSettlers, settlementProgress, startResearch, taxRate, tileAt, upgrade, upgradeCost, upgradeProblem, workersNeeded, workRatio,
} from '../game/sim';
import { NEEDS, RESOURCES } from '../game/types';
import type { Building, BuildingType, Cost, GameState, HeroId, ItemSlot, Quest, Resource } from '../game/types';
import type { OfflineReport } from '../game/offline';
import type { Renderer } from '../render/renderer';
import { createBattle } from '../game/battle';
import { brake, scoutLevel, smithyLevel, totalSoldiers } from '../game/military';
import { armyAction, armyModalHtml, campHtml, forgeHtml, livesHtml, trainingHtml } from './armyUi';
import type { ArmyTab } from './armyUi';
import { BattleView } from './battleView';
import { abdicate, chooseBlessing, chooseHeir, buyLegacy, rerollBlessings } from '../game/dynasty';
import { blessingById } from '../game/dynastyData';
import { resolveEvent } from '../game/events';
import { portraitUrl } from '../render/portraits';
import { buyLand, castSpell, payTribute, purify, sendCaravan, trade, tradeLot } from '../game/paths';
import type { SpellId } from '../game/paths';
import { landExtraHtml, marketHtml, spellsHtml, tributeHtml, waysHtml, wonderHtml } from './pathsUi';
import {
  blessingChoiceHtml, chronicleHtml, dynastyHtml, endHtml, eventHtml, heirChoiceHtml, legacyHtml, outcomeHtml, achievementsHtml,
} from './dynastyUi';
import { img, resIcon } from './icons';
import { denTitle, duration, fmt, fmtRate, ft, T } from './texts';

export interface UiActions {
  build(type: BuildingType, x: number, y: number): boolean;
  /** Etwas am Spielstand hat sich geändert: speichern und neu zeichnen. */
  changed(): void;
  exportCode(): string;
  importCode(code: string): Promise<string | null>;
  restoreBeforeImport(): Promise<boolean>;
  hasBeforeImport(): Promise<boolean>;
  lastSaved(): number;
  markHint(id: string): boolean;
  onSelectionChange(): void;
  /** Nach dem Ende einer Dynastie: neuer Stand auf neuer Karte. */
  newDynasty(): void;
}

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

type Sheet =
  | { kind: 'none' }
  | { kind: 'tile'; x: number; y: number; choosing: BuildingType | null }
  | { kind: 'building'; id: number }
  | { kind: 'land'; block: number }
  | { kind: 'camp'; id: number };

const bar = (v: number, cls = '') => `<span class="bar ${cls}"><i style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></span>`;

export class Ui {
  private sheet: Sheet = { kind: 'none' };
  /** Ware für die nächste Karawane. */
  private caravanRes: Resource = 'wood';
  private sheetEl = $('#sheet');
  private topEl = $('#hud-top');
  private toolEl = $('#toolbar');
  private statusEl = $('#status');
  private lastSheetHtml = '';
  private live: { el: HTMLElement; fn: () => string; last: string } | null = null;

  constructor(private getState: () => GameState, private r: Renderer, private act: UiActions) {
    $('#btn-menu').innerHTML = img(resIcon('menu'), 'ico big');
    $('#btn-menu').addEventListener('click', () => this.openMenu());
    this.sheetEl.addEventListener('click', (e) => this.onSheetClick(e));
    this.topEl.addEventListener('click', (e) => {
      const chip = (e.target as HTMLElement).closest('[data-res]') as HTMLElement | null;
      if (!chip) return;
      if (chip.dataset.res === 'storage') this.openStorage();
      else if (chip.dataset.res === 'citizens') this.openRealm();
      else if (chip.dataset.res === 'clock') this.openWorld();
      else if (chip.dataset.res === 'mana') this.openStorage();
      else this.toast(chip.dataset.tip ?? '');
    });
    this.statusEl.addEventListener('click', (e) => {
      const p = (e.target as HTMLElement).closest('[data-pill]') as HTMLElement | null;
      if (p?.dataset.pill === 'event') this.openEvent();
      else if (p?.dataset.pill === 'bless') this.openBlessing();
    });
    this.toolEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-tool]') as HTMLElement | null;
      if (!b) return;
      const t = b.dataset.tool;
      if (t === 'quests') this.openQuests();
      else if (t === 'realm') this.openRealm();
      else if (t === 'research') this.openResearch();
      else if (t === 'advisors') this.openAdvisors();
      else if (t === 'army') this.openArmy();
      else if (t === 'dynasty') this.openDynasty();
      else if (t === 'adventure') this.openAdventure();
    });
  }

  private get s() {
    return this.getState();
  }

  /* ---------- Auswahl ---------- */

  tapTile(x: number, y: number) {
    const s = this.s;
    if (!isOwned(s, x, y)) {
      const block = blockOf(x, y);
      const camp = s.camps.find((c) => c.block === block);
      if (camp) {
        this.sheet = { kind: 'camp', id: camp.id };
        this.syncSelection();
        this.render(true);
        if (!scoutLevel(s) && this.act.markHint('scout')) this.hint(T.hints.scout);
        return;
      }
      const st = landBuyable(s, block);
      if (st === 'far' && !s.cursed.includes(block)) return this.clearSelection();
      this.sheet = { kind: 'land', block };
    } else {
      const b = buildingAt(s, x, y);
      if (this.sheet.kind === 'tile' && this.sheet.choosing && this.sheet.x === x && this.sheet.y === y) return;
      this.sheet = b ? { kind: 'building', id: b.id } : { kind: 'tile', x, y, choosing: null };
    }
    this.syncSelection();
    this.render(true);
  }

  clearSelection() {
    this.sheet = { kind: 'none' };
    this.syncSelection();
    this.render(true);
  }

  private syncSelection() {
    const s = this.s;
    const sh = this.sheet;
    const r = this.r;
    r.selected = null;
    r.ghost = null;
    r.selectedBlock = null;
    r.bonusTiles = [];
    r.radius = null;
    r.selectedCamp = sh.kind === 'camp' ? sh.id : null;
    if (sh.kind === 'tile') {
      r.selected = { x: sh.x, y: sh.y };
      if (sh.choosing) {
        r.ghost = { type: sh.choosing, x: sh.x, y: sh.y, ok: true };
        r.bonusTiles = this.preview(sh.choosing, sh.x, sh.y).tiles;
        const sv = BUILDINGS[sh.choosing].serves;
        if (sv) r.radius = { x: sh.x, y: sh.y, r: sv.radius };
      }
    } else if (sh.kind === 'building') {
      const b = s.buildings.find((q) => q.id === sh.id);
      if (b) {
        r.selected = { x: b.x, y: b.y };
        const sv = BUILDINGS[b.type].serves;
        if (sv) r.radius = { x: b.x, y: b.y, r: sv.radius };
      }
    } else if (sh.kind === 'land') r.selectedBlock = sh.block;
    this.act.onSelectionChange();
  }

  /** Vorschau der Nachbarschaftsboni beim Platzieren. */
  private preview(type: BuildingType, x: number, y: number) {
    const s = this.s;
    const d = BUILDINGS[type];
    const own = neighborBonusParts(s, type, x, y);
    const tiles: { x: number; y: number; good: boolean }[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        const nb = buildingAt(s, nx, ny);
        for (const rule of d.neighborBonus ?? [])
          if ((rule.terrain && tileAt(s, nx, ny)?.terrain === rule.terrain && !nb) || (rule.type && nb?.type === rule.type)) tiles.push({ x: nx, y: ny, good: true });
        if (type === 'house' && nb && BUILDINGS[nb.type].noisy) tiles.push({ x: nx, y: ny, good: false });
      }
    // Was ändert sich für die Nachbarn?
    const others: { name: string; pct: number }[] = [];
    const ghost: Building = { id: -1, type, x, y, level: 1 };
    const neighbors = s.buildings.filter((b) => Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) === 1);
    const before = neighbors.map((b) => neighborBonus(s, b.type, b.x, b.y));
    s.buildings.push(ghost);
    neighbors.forEach((b, i) => {
      const diff = Math.round((neighborBonus(s, b.type, b.x, b.y) - before[i]) * 100);
      if (diff) {
        others.push({ name: T.building[b.type], pct: diff });
        tiles.push({ x: b.x, y: b.y, good: diff > 0 });
      }
    });
    s.buildings.pop();
    return { own, others, tiles };
  }

  /* ---------- Anzeige ---------- */

  render(force = false) {
    this.masteryNews();
    this.renderTop();
    this.renderToolbar();
    this.renderStatus();
    this.renderSheet(force);
    if (this.live) {
      if (!this.live.el.isConnected) this.live = null;
      else {
        const html = this.live.fn();
        if (html !== this.live.last) {
          const scroll = this.live.el.scrollTop;
          this.live.el.innerHTML = html;
          this.live.el.scrollTop = scroll;
          this.live.last = html;
        }
      }
    }
  }

  private renderTop() {
    const s = this.s;
    const rates = productionRates(s);
    const limit = cap(s);
    const chip = (key: string, icon: string, v: string, sub: string, tip: string, cls = '') =>
      `<button class="chip ${cls}" data-res="${key}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${img(icon)}<span class="v">${v}</span><span class="r">${sub}</span></button>`;
    const resChip = (k: Resource) => {
      const full = s.resources[k] >= limit - 0.5;
      const rate = rates[k];
      return chip(k, resIcon(k), fmt(s.resources[k]), `${rate >= 0 ? '+' : ''}${fmtRate(rate)}/Min`,
        `${T.res[k]}: ${fmt(s.resources[k])} von ${fmt(limit)} · ${rate >= 0 ? '+' : ''}${fmtRate(rate)} ${T.perMin}`, full ? 'full' : '');
    };
    const food = s.resources.fish + s.resources.bread;
    const foodRate = rates.fish + rates.bread;
    const c = citizens(s), need = workersNeeded(s);
    const happy = Math.round(happyFactor(s) * 100);
    const html = [
      resChip('wood'),
      resChip('stone'),
      resChip('gold'),
      chip('food', resIcon('food'), fmt(food), `${foodRate >= 0 ? '+' : ''}${fmtRate(foodRate)}/Min`,
        `${T.food} (${T.res.fish} und ${T.res.bread}): ${fmt(food)} · ${fmtRate(foodRate)} ${T.perMin}`, foodRate < 0 && food < 50 ? 'warn' : ''),
      chip('citizens', resIcon('citizens'), String(c), need > c ? `Arbeit: ${need}` : `${happy} %`,
        `${T.citizens}: ${c}`, need > c ? 'warn' : ''),
      chip('storage', resIcon('crate'), T.storageTitle, `bis ${fmt(limit)}`, T.storageTitle),
    ];
    // Mana erst zeigen, wenn es einen Magierturm gibt (statt des Lagers, das es auch im Lagerfenster gibt)
    if (s.buildings.some((b) => b.type === 'magetower') || s.resources.mana >= 1) html[html.length - 1] = resChip('mana');
    html.push(this.clockHtml());
    const htmlStr = html.join('');
    if (htmlStr !== this.topEl.dataset.h) {
      this.topEl.innerHTML = htmlStr;
      this.topEl.dataset.h = htmlStr;
    }
  }

  private renderToolbar() {
    const s = this.s;
    const ready = (() => {
      const g = currentEmpire(s);
      if (g && questDone(s, g)) return true;
      return s.quests.slots.some((sl) => 'quest' in sl && questDone(s, sl.quest));
    })();
    const btn = (id: string, icon: string, label: string, badge = false) =>
      `<button class="tool" data-tool="${id}">${img(icon, 'ico big')}<span>${label}</span>${badge ? '<b class="badge">!</b>' : ''}</button>`;
    const items = [btn('quests', resIcon('scroll'), T.toolbar.quests, ready), btn('realm', resIcon('crown'), T.toolbar.realm)];
    if (s.heir) items.push(btn('dynasty', portraitUrl(s.heir), T.dyn.toolbar, s.blessingOffers.length > 0));
    if (researchAvailable(s)) items.push(btn('research', resIcon('book'), T.toolbar.research));
    if (hasAdvisor(s, 'builder') || hasAdvisor(s, 'scribe')) items.push(btn('advisors', resIcon('advisor'), T.toolbar.advisors));
    if (s.camps.length || totalSoldiers(s) > 0 || s.buildings.some((b) => BUILDINGS[b.type].trains) || s.stats.battlesWon + s.stats.battlesLost > 0)
      items.push(btn('army', resIcon('sword'), T.toolbar.army));
    if (s.heir) items.push(btn('adventure', resIcon('compass'), T.adv.toolbar, !!s.finds.length && s.finds !== this.seenFinds));
    this.toolEl.classList.toggle('many', items.length > 6);
    const html = items.join('');
    if (html !== this.toolEl.dataset.h) {
      this.toolEl.innerHTML = html;
      this.toolEl.dataset.h = html;
    }
    this.toolEl.classList.toggle('hidden', this.sheet.kind !== 'none');
  }

  private renderStatus() {
    const s = this.s;
    const parts: string[] = [];
    if (s.research.current) {
      const left = s.research.current.endsAt - s.simTime;
      parts.push(`${img(resIcon('book'))} ${T.research.names[s.research.current.id]}: ${duration(left)}`);
    }
    for (const j of s.journeys) parts.push(`${img(resIcon('compass'))} ${T.adv.underway(j.party === 'scout' ? T.adv.scouts : T.heroes[j.party].name, duration(j.endsAt - s.simTime))}`);
    if (s.expedition) parts.push(`${img(resIcon('citizens'))} ${T.land.underway(duration(s.expedition.endsAt - s.simTime))}`);
    for (const c of s.caravans) parts.push(`${img(resIcon('coin'))} ${T.ways.caravan.underway(T.ways.caravan.routes[c.route], duration(c.endsAt - s.simTime))}`);
    if (s.camps.length) parts.push(`<span class="bad">${img(resIcon('camp'))} ${T.camp.brake(Math.round(brake(s) * 100))}</span>`);
    if (s.event) parts.push(`<button class="pill" data-pill="event">${img(resIcon('scroll'))} ${T.dyn.eventPill}</button>`);
    if (s.blessingOffers.length) parts.push(`<button class="pill" data-pill="bless">${img(resIcon('crown'))} ${T.dyn.chooseBlessing}</button>`);
    const html = parts.map((p) => `<div>${p}</div>`).join('');
    if (html !== this.statusEl.dataset.h) {
      this.statusEl.innerHTML = html;
      this.statusEl.dataset.h = html;
    }
    this.statusEl.classList.toggle('hidden', !html || this.sheet.kind !== 'none');
    this.r.expeditionBlock = s.expedition?.block ?? null;
  }

  private costHtml(c: Cost) {
    const s = this.s;
    return RESOURCES.filter((k) => c[k])
      .map((k) => `<span class="cost${s.resources[k] + 1e-9 < c[k]! ? ' lack' : ''}" title="${T.res[k]}">${img(resIcon(k))}${fmt(c[k]!)}</span>`)
      .join('');
  }

  private thumb(type: BuildingType, level: number) {
    const sp = this.r.sprite(type, level);
    return `<img class="thumb" src="${thumbUrl(sp.frames[0], `${type}${level}`)}" alt="">`;
  }

  private renderSheet(force: boolean) {
    const s = this.s;
    const sh = this.sheet;
    let html = '';
    if (sh.kind === 'tile') html = this.tileHtml(s, sh);
    else if (sh.kind === 'land') html = this.landHtml(s, sh.block);
    else if (sh.kind === 'camp') {
      const c = s.camps.find((q) => q.id === sh.id);
      html = c
        ? `${this.header(c.boss ? ft(s).bossCamp : c.den ? denTitle : ft(s).camp, '', `<img class="thumb" src="${thumbUrl(this.r.campSprite(!!c.boss, this.r.campStyle(s, c)).frames[0], `${c.boss ? 'boss' : 'camp'}:${this.r.campStyle(s, c)}`)}" alt="">`)}${campHtml(s, c)}${tributeHtml(s, c)}`
        : '';
    }
    else if (sh.kind === 'building') {
      const b = s.buildings.find((q) => q.id === sh.id);
      html = b ? this.buildingHtml(s, b) : '';
    }
    if (!force && html === this.lastSheetHtml) return;
    this.lastSheetHtml = html;
    const scroll = this.sheetEl.scrollTop;
    this.sheetEl.innerHTML = html;
    if (!force) this.sheetEl.scrollTop = scroll;
    this.sheetEl.classList.toggle('open', html !== '');
    if (force) this.reveal();
  }

  /** Gewähltes Feld über das Menü schieben, falls es verdeckt wäre. */
  private reveal() {
    const sel = this.r.selected ?? (this.sheet.kind === 'land' ? this.blockCenter(this.sheet.block) : null);
    if (!sel || this.sheet.kind === 'none') return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const limit = (window.innerHeight - this.sheetEl.offsetHeight - 24) * dpr;
    const top = 130 * dpr;
    const [, sy] = this.r.tileScreen(sel.x, sel.y);
    if (sy > limit) this.r.pan(0, Math.max(limit - sy, top - sy), this.s);
  }

  private blockCenter(b: number) {
    const [bx, by] = blockXY(b);
    return { x: bx * BLOCK + 2, y: by * BLOCK + 2 };
  }

  private header(title: string, sub: string, thumb = '') {
    return `<div class="sheet-head">${thumb}<div class="ttl"><h2>${esc(title)}</h2><div class="sub">${esc(sub)}</div></div>
      <button class="icon-btn" data-act="close" aria-label="${T.close}">${img(resIcon('close'), 'ico big')}</button></div>`;
  }

  private lockText(type: BuildingType) {
    const l = lockedBy(this.s, type);
    if (!l) return '';
    if ('settlement' in l) return T.lockSettlement(T.settlement[l.settlement]);
    if ('castle' in l) return T.lockCastle(l.castle);
    if ('path' in l) return T.lockPath(T.dyn.paths[l.path], l.level);
    if ('unique' in l) return T.lockUnique;
    return T.lockCraftsmen;
  }

  private tileHtml(s: GameState, sh: Extract<Sheet, { kind: 'tile' }>) {
    const t = tileAt(s, sh.x, sh.y)!;
    const name = t.river ? T.river : t.path ? T.path : T.terrain[t.terrain];
    if (sh.choosing) {
      const type = sh.choosing;
      const d = BUILDINGS[type];
      const c = buildCost(s, type);
      const ok = canAfford(s, c);
      const lines: string[] = [];
      const ghost: Building = { id: 0, type, x: sh.x, y: sh.y, level: 1 };
      for (const p of d.produces ?? []) lines.push(`<p>${T.produces}: +${fmtRate(outputRate(s, ghost, p.res))} ${T.res[p.res]} ${T.perMin}</p>`);
      if (d.consumes) lines.push(`<p class="muted">${T.needsIn}: ${d.consumes.map((q) => `${fmtRate(inputRate(s, ghost, q.res))} ${T.res[q.res]}`).join(', ')} ${T.perMin}</p>`);
      if (d.housing) lines.push(`<p>${T.housing(d.housing)}</p>`);
      if (d.serves) lines.push(`<p>${T.serves(T.needs[d.serves.need], d.serves.radius)}</p>`);
      const pv = this.preview(type, sh.x, sh.y);
      const bonus = [
        ...(d.terrainBonus && t.terrain === d.terrainBonus.terrain ? [`<li class="good">${T.terrainBonus(Math.round((d.terrainBonus.factor - 1) * 100))}</li>`] : []),
        ...pv.own.map((p) => `<li class="${p.pct > 0 ? 'good' : 'bad'}">${T.bonus[p.label] ?? p.label}: ${p.pct > 0 ? '+' : ''}${p.pct} %</li>`),
        ...pv.others.map((o) => `<li class="${o.pct > 0 ? 'good' : 'bad'}">${T.bonusOthers(o.name, o.pct)}</li>`),
      ];
      const bonusHtml = d.neighborBonus || type === 'house' || pv.others.length
        ? `<h3>${T.bonus.title}</h3>${bonus.length ? `<ul class="bonus">${bonus.join('')}</ul>` : `<p class="muted">${T.bonus.none}</p>`}`
        : '';
      return `${this.header(T.building[type], T.buildingInfo[type], this.thumb(type, 1))}
        <div class="body">${lines.join('')}${bonusHtml}<div class="costs">${this.costHtml(c)}</div>${ok ? '' : `<p class="warn-text">${T.problem.money}</p>`}</div>
        <div class="row"><button class="btn" data-act="back">${T.cancel}</button>
        <button class="btn primary" data-act="confirm" ${ok ? '' : 'disabled'}>${T.confirmBuild}</button></div>`;
    }
    const buildable = t.terrain === 'meadow' || t.terrain === 'fertile';
    if (!buildable) return `${this.header(name, T.terrainInfo[t.terrain])}`;
    const groups: Record<string, string[]> = {};
    for (const type of BUILD_MENU) {
      const d = BUILDINGS[type];
      // Gebäude der Spielwege erscheinen erst, wenn die Meisterschaft reicht (der Bildschirm bleibt ruhig)
      const lock = lockedBy(s, type);
      if (lock && ('path' in lock || 'unique' in lock)) continue;
      const prob = placeProblem(s, type, sh.x, sh.y);
      const c = buildCost(s, type);
      const afford = canAfford(s, c);
      const reason = prob === 'neighbor' ? T.problem.neighbor[d.needsNeighbor!] : prob === 'locked' ? this.lockText(type) : prob ? T.problem[prob] : '';
      (groups[d.category] ??= []).push(`<button class="card${prob ? ' off' : ''}${!prob && !afford ? ' poor' : ''}" data-act="choose" data-type="${type}" ${prob ? 'disabled' : ''}>
        ${this.thumb(type, 1)}<span class="cname">${T.building[type]}</span>
        <span class="costs">${prob ? `<span class="why">${reason}</span>` : this.costHtml(c)}</span></button>`);
    }
    const body = Object.entries(groups).map(([cat, cards]) => `<h3 class="cat">${T.category[cat]}</h3><div class="cards">${cards.join('')}</div>`).join('');
    return `${this.header(name, T.chooseBuilding)}${body}`;
  }

  private landHtml(s: GameState, block: number) {
    const [bx, by] = blockXY(block);
    const counts: Record<string, number> = {};
    for (let y = 0; y < BLOCK; y++) for (let x = 0; x < BLOCK; x++) {
      const t = tileAt(s, bx * BLOCK + x, by * BLOCK + y)!;
      const k = t.river ? 'river' : t.terrain;
      counts[k] = (counts[k] ?? 0) + 1;
    }
    const contents = Object.entries(counts).map(([k, n]) => `${n} × ${k === 'river' ? T.river : T.terrainShort[k]}`).join(', ');
    const prob = landProblem(s, block);
    const c = landCost(s);
    let action = '';
    if (s.cursed.includes(block)) {
      return `${this.header(T.ways.cursed.title, T.ways.cursed.info)}<div class="body"><p>${T.land.contains} ${contents}</p>${landExtraHtml(s, block)}</div>`;
    }
    if (s.expedition?.block === block) action = `<p>${T.land.underway(duration(s.expedition.endsAt - s.simTime))}</p>`;
    else if (prob === 'limit') action = `<p class="muted">${T.land.limit(T.settlement[s.settlement + 1] ?? '')}</p>`;
    else if (prob === 'busy') action = `<p class="muted">${T.land.busy}</p>`;
    else action = `<div class="costs">${this.costHtml(c)}</div><p class="muted">${T.land.time(duration(landTime(s)))}</p>
      <button class="btn primary wide" data-act="settle" ${prob ? 'disabled' : ''}>${T.land.send}</button>`;
    return `${this.header(T.land.title, T.land.info)}<div class="body"><p>${T.land.contains} ${contents}</p>${action}${landExtraHtml(s, block)}</div>`;
  }

  private buildingHtml(s: GameState, b: Building) {
    const d = BUILDINGS[b.type];
    const lines: string[] = [];
    for (const p of d.produces ?? []) lines.push(`<p>${T.produces}: +${fmtRate(outputRate(s, b, p.res) * (lastRun.get(b.id) ?? 1))} ${T.res[p.res]} ${T.perMin}</p>`);
    if (d.consumes) {
      lines.push(`<p class="muted">${T.needsIn}: ${d.consumes.map((q) => `${fmtRate(inputRate(s, b, q.res))} ${T.res[q.res]}`).join(', ')} ${T.perMin}</p>`);
      const f = lastRun.get(b.id) ?? 1;
      const full = d.produces!.every((p) => s.resources[p.res] >= cap(s) - 0.5);
      if (full) lines.push(`<p class="warn-text">${T.status.full}</p>`);
      else if (f < 0.01) lines.push(`<p class="warn-text">${T.status.idle}</p>`);
      else if (f < 0.98) lines.push(`<p class="warn-text">${T.status.partly(Math.round(f * 100))}</p>`);
    }
    const parts = neighborBonusParts(s, b.type, b.x, b.y);
    if (parts.length) lines.push(`<ul class="bonus">${parts.map((p) => `<li class="${p.pct > 0 ? 'good' : 'bad'}">${T.bonus[p.label] ?? p.label}: ${p.pct > 0 ? '+' : ''}${p.pct} %</li>`).join('')}</ul>`);
    if (d.housing) {
      lines.push(`<p>${T.housing(housingOf(b))} · ${T.taxes}: +${fmtRate(taxRate(s, b))} ${T.res.gold} ${T.perMin}</p>`);
      if (b.type === 'house') {
        lines.push(`<p>${T.houseClass(T.classes[classOf(b)])}</p>`);
        const act = activeNeeds(s);
        lines.push(`<ul class="needs">${NEEDS.filter((n) => n !== 'food').map((n) => {
          const ok = covered(s, b, n);
          return `<li class="${ok ? 'good' : act.includes(n) ? 'bad' : 'muted'}">${ok ? '✓' : '✗'} ${T.needs[n]}</li>`;
        }).join('')}<li class="${s.happy.food >= 0.8 ? 'good' : 'bad'}">${s.happy.food >= 0.8 ? '✓' : '✗'} ${T.needs.food}</li></ul>`);
      }
    }
    if (b.type === 'castle') lines.push(`<p>${T.storage(fmt(cap(s)))}</p><p>${livesHtml(s)} ${T.army.lives(s.lives, maxLives(s))}</p><p class="muted small">${T.army.livesInfo}</p>`);
    if (d.serves) lines.push(`<p>${T.serves(T.needs[d.serves.need], d.serves.radius)}</p>`);
    if (d.workers) {
      const need = workersNeeded(s), have = Math.min(need, citizens(s));
      lines.push(`<p class="${have < need ? 'warn-text' : 'muted'}">${T.workers(have, need)}</p>`);
    }
    let action = '';
    if (d.maxLevel > 1) {
      const p = upgradeProblem(s, b);
      if (p === 'max') action = `<p class="muted">${T.problem.max}</p>`;
      else if (p === 'castle') action = `<p class="muted">${T.problem.castle}</p>`;
      else if (p === 'needs') action = `<p class="warn-text">${T.problem.needs} ${ascentMissing(s, b).map((n) => T.needs[n]).join(', ')}</p>
        <p class="muted small">${ascentMissing(s, b).map((n) => T.needHow[n]).join(' ')}</p>`;
      else {
        const c = upgradeCost(b, s);
        action = `<div class="costs">${this.costHtml(c)}</div>
          <button class="btn primary wide" data-act="upgrade" ${p ? 'disabled' : ''}>${T.upgradeTo(b.level + 1)}</button>`;
      }
    }
    const sub = d.maxLevel > 1 ? T.level(b.level, Math.min(d.maxLevel, levelLimit(s, b) + (b.type === 'castle' ? 0 : 0)) === d.maxLevel ? d.maxLevel : d.maxLevel) : '';
    const extra = trainingHtml(s, b) + (b.type === 'smithy' ? forgeHtml(s) : '') + (b.type === 'market' ? marketHtml(s, this.caravanRes) : '')
      + (b.type === 'magetower' ? spellsHtml(s) : '') + (d.wonder ? wonderHtml(s, b) : '');
    return `${this.header(T.building[b.type], sub, this.thumb(b.type, b.level))}
      <div class="body"><p class="muted">${T.buildingInfo[b.type]}</p>${lines.join('')}${action}${extra}</div>`;
  }

  private onSheetClick(e: Event) {
    const m = (e.target as HTMLElement).closest('[data-m]') as HTMLElement | null;
    if (m && !(m as HTMLButtonElement).disabled) {
      const msg = armyAction(this.s, m, this.armySel);
      if (msg) this.toast(msg);
      this.act.changed();
      this.render(true);
      return;
    }
    const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!el || (el as HTMLButtonElement).disabled) return;
    const sh = this.sheet;
    const s = this.s;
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
            const b = buildingAt(s, sh.x, sh.y)!;
            this.sheet = { kind: 'building', id: b.id };
            this.syncSelection();
            this.render(true);
            if (type === 'mill' && this.act.markHint('chain')) this.hint(T.hints.chain);
            else this.maybeHints();
          }
        }
        break;
      case 'upgrade':
        if (sh.kind === 'building' && upgrade(s, sh.id).ok) {
          sound.play('build');
          const b = s.buildings.find((q) => q.id === sh.id)!;
          this.toast(T.upgraded(T.building[b.type], b.level));
          this.act.changed();
          this.render(true);
          this.maybeHints();
        }
        break;
      case 'attack':
        if (sh.kind === 'camp') this.startBattle(sh.id);
        break;
      case 'formation':
        this.openArmy('formation');
        break;
      case 'settle':
        if (sh.kind === 'land' && sendSettlers(s, sh.block).ok) {
          this.toast(T.land.sent);
          this.act.changed();
          this.clearSelection();
        }
        break;
      case 'sell':
      case 'buy': {
        const r = el.dataset.r as Resource;
        const lot = tradeLot(s, cap(s));
        const g = trade(s, r, el.dataset.act === 'sell', cap(s));
        if (g) sound.play('coin');
        if (g) this.toast(el.dataset.act === 'sell' ? T.ways.market.sold(lot, T.res[r], g) : T.ways.market.bought(lot, T.res[r], g));
        this.act.changed();
        this.render(true);
        break;
      }
      case 'cres':
        this.caravanRes = el.dataset.r as Resource;
        this.render(true);
        break;
      case 'caravan':
        if (sendCaravan(s, Number(el.dataset.route), this.caravanRes, cap(s))) {
          this.toast(T.ways.caravan.sent);
          this.act.changed();
          this.render(true);
        }
        break;
      case 'spell': {
        const id = el.dataset.sp as SpellId;
        if (castSpell(s, id)) {
          this.toast(T.ways.spells.cast_done(T.ways.spells.names[id]));
          this.act.changed();
          this.render(true);
        }
        break;
      }
      case 'tribute':
        if (sh.kind === 'camp' && payTribute(s, sh.id)) {
          this.toast(T.ways.tribute.done);
          this.act.changed();
          this.clearSelection();
        }
        break;
      case 'buyland':
        if (sh.kind === 'land' && buyLand(s, sh.block)) {
          this.toast(T.ways.buyLand.done);
          this.act.changed();
          this.clearSelection();
        }
        break;
      case 'purify':
        if (sh.kind === 'land' && purify(s, sh.block)) {
          this.toast(T.ways.cursed.done);
          this.act.changed();
          this.clearSelection();
        }
        break;
    }
  }

  /** Einmalige Erklärungen, wenn ein neues System dazukommt. */
  maybeHints() {
    const s = this.s;
    const show = (id: string, text: string) => {
      if (this.act.markHint(id)) {
        this.hint(text);
        return true;
      }
      return false;
    };
    if (workersNeeded(s) > citizens(s) && show('workers', T.hints.workers)) return;
    if (s.buildings.length >= 5 && show('needs', T.hints.needs)) return;
    if (questsUnlocked(s) && show('quests', T.hints.quests)) return;
    if (researchAvailable(s) && show('research', T.hints.research)) return;
    if (s.heir && researchAvailable(s) && show('ways', T.ways.hints.ways)) return;
    if (s.buildings.some((b) => b.type === 'market') && show('market', T.ways.hints.market)) return;
    if (s.buildings.some((b) => b.type === 'magetower') && show('magetower', T.ways.hints.magetower)) return;
    if (s.cursed.some((b) => landBuyable(s, b) === null) && show('cursed', T.ways.hints.cursed)) return;
    if (s.stats.questsDone >= 6 && show('land', T.hints.land)) return;
    if (s.buildings.length >= 6 && show('castle', T.hints.castle)) return;
    if (castleLevel3(s) && show('ascent', T.hints.ascent)) return;
    if (activeNeeds(s).includes('safety') && show('safety', T.hints.safety)) return;
    if (activeNeeds(s).includes('fun') && show('fun', T.hints.fun)) return;
    if ((hasAdvisor(s, 'builder') || hasAdvisor(s, 'scribe')) && show('advisor', T.hints.advisor)) return;
    if (s.camps.length && show('camp', T.hints.camp)) return;
    if (totalSoldiers(s) > 0 && show('army', T.hints.army)) return;
    if (s.heroes.length > 1 && show('hero', T.hints.hero)) return;
    if (smithyLevel(s) && show('forge', T.hints.forge)) return;
  }

  /** Neue Meisterschaftsstufen melden (sie entstehen beim Handeln, im Kampf und in der Simulation). */
  private masteryNews() {
    const ups = this.s.masteryUps;
    if (!ups?.length) return;
    this.s.masteryUps = [];
    this.toast(ups.map((u) => T.ways.levelUp(T.dyn.paths[u.path], u.level)).join(' · '));
    if (this.act.markHint('levelUp')) this.hint(T.ways.hints.levelUp);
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

  closeModals() {
    $('#modal-root').innerHTML = '';
  }

  modal(html: string, onOpen?: (root: HTMLElement, close: () => void) => void, locked = false) {
    const root = $('#modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal panel" role="dialog">${html}</div>`;
    root.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap && !locked) close();
      const a = (e.target as HTMLElement).closest('[data-act="mclose"]');
      if (a) close();
    });
    onOpen?.(wrap, close);
    return wrap;
  }

  /** Fenster, dessen Inhalt sich laufend aktualisiert (Zeiten, Fortschritt). */
  private liveModal(title: string, fn: () => string, onClick: (el: HTMLElement) => void) {
    const wrap = this.modal(`<div class="sheet-head"><div class="ttl"><h2>${title}</h2></div>
      <button class="icon-btn" data-act="mclose" aria-label="${T.close}">${img(resIcon('close'), 'ico big')}</button></div><div class="live"></div>`);
    const el = wrap.querySelector('.live') as HTMLElement;
    const html = fn();
    el.innerHTML = html;
    this.live = { el, fn, last: html };
    wrap.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-m]') as HTMLElement | null;
      if (t && !(t as HTMLButtonElement).disabled) {
        onClick(t);
        this.render();
        if (this.live) {
          const html = this.live.fn();
          this.live.el.innerHTML = html;
          this.live.last = html;
        }
      }
    });
  }

  hint(text: string) {
    this.modal(`<p class="hint-text">${esc(text)}</p><div class="row"><button class="btn primary" data-act="mclose">${T.ok}</button></div>`);
  }

  away(rep: OfflineReport) {
    const lines = RESOURCES.filter((k) => rep.gained[k] >= 1)
      .map((k) => `<li>${img(resIcon(k))}<b>+${fmt(rep.gained[k])}</b> ${T.res[k]}</li>`)
      .join('');
    const extra: string[] = [];
    for (const id of rep.research) extra.push(T.away.research(T.research.names[id]));
    if (rep.land) extra.push(T.away.land(rep.land));
    if (rep.settlement) extra.push(T.settlementUp(T.settlement[rep.settlement]));
    if (rep.autoUpgrades) extra.push(T.away.upgrades(rep.autoUpgrades));
    if (rep.autoClaims) extra.push(T.away.claims(rep.autoClaims));
    if (rep.questsReady) extra.push(T.away.quests);
    if (rep.trained) extra.push(T.away.trained(rep.trained));
    if (rep.hero) extra.push(T.away.hero(T.heroes[rep.hero as HeroId].name));
    if (rep.journeys) extra.push(T.adv.back(rep.journeys));
    if (rep.camp) extra.push(T.away.camp);
    const capped = rep.awaySeconds > rep.simulatedSeconds ? `<p class="muted">${T.away.capped(duration(rep.simulatedSeconds))}</p>` : '';
    this.modal(`<h2>${T.away.title}</h2><p>${T.away.time(duration(rep.awaySeconds))}</p>
      ${lines ? `<ul class="gains">${lines}</ul>` : `<p>${T.away.nothing}</p>`}
      ${extra.map((e) => `<p><b>${esc(e)}</b></p>`).join('')}${capped}
      ${rep.hitCap ? `<p class="muted">${T.away.full}</p>` : ''}
      <div class="row"><button class="btn primary" data-act="mclose">${T.away.ok}</button></div>`);
  }

  openStorage() {
    this.liveModal(T.storageTitle, () => {
      const s = this.s;
      const rates = productionRates(s);
      const limit = cap(s);
      const rows = RESOURCES.filter((k) => s.resources[k] >= 0.5 || Math.abs(rates[k]) > 1e-6 || s.stats.produced[k] > 0).map((k) => `<li>${img(resIcon(k))}<span class="n">${T.res[k]}</span>
        <span class="amt">${fmt(s.resources[k])}</span>${bar(s.resources[k] / limit, s.resources[k] >= limit - 0.5 ? 'full' : '')}
        <span class="rate ${rates[k] < 0 ? 'neg' : ''}">${rates[k] >= 0 ? '+' : ''}${fmtRate(rates[k])}/Min</span></li>`).join('');
      return `<p class="muted">${T.storageInfo(fmt(limit))}</p><ul class="store">${rows}</ul>`;
    }, () => undefined);
  }

  private questText(q: Quest | EmpireGoal): string {
    const t = T.quests.text;
    const b = q.target ? T.building[q.target as BuildingType] ?? T.res[q.target as Resource] : '';
    switch (q.kind) {
      case 'build': return t.build(q.amount, b);
      case 'level': return t.level(q.amount, b);
      case 'produce': return t.produce(q.amount, b);
      case 'citizens': return t.citizens(q.amount);
      case 'happy': return t.happy(q.amount);
      case 'land': return t.land(q.amount);
      case 'castle': return t.castle(q.amount);
      case 'settlement': return t.settlement(q.amount);
      case 'research': return t.research(q.amount);
      case 'win': return t.win(q.amount);
      case 'train': return t.train(q.amount);
    }
  }

  private questCard(q: Quest | EmpireGoal, idx: number, empire = false) {
    const s = this.s;
    const [a, b] = questProgress(s, q);
    const done = a >= b;
    return `<div class="quest${empire ? ' empire' : ''}${done ? ' done' : ''}">
      ${empire ? `<div class="qhead">${img(resIcon('crown'))} ${T.quests.empire}</div>` : ''}
      <div class="qtext">${esc(this.questText(q))}</div>
      <div class="qprog">${bar(a / b)}<span>${fmt(Math.max(0, a))} / ${fmt(b)}</span></div>
      <div class="qrew"><span class="muted">${T.quests.reward}</span> ${this.costHtml(q.reward).replace(/ lack/g, '')}</div>
      ${done ? `<button class="btn primary wide" data-m="claim" data-i="${idx}">${T.quests.claim}</button>` : ''}
    </div>`;
  }

  openQuests() {
    this.liveModal(T.quests.title, () => {
      const s = this.s;
      const g = currentEmpire(s);
      let html = g ? this.questCard(g, -1, true) : `<p>${T.quests.empireDone}</p>`;
      if (!questsUnlocked(s)) html += `<p class="muted">${T.quests.lockedHint}</p>`;
      else
        html += s.quests.slots.map((sl, i) => ('quest' in sl ? this.questCard(sl.quest, i)
          : `<div class="quest wait">${img(resIcon('clock'))} ${T.quests.next(duration(Math.max(0, sl.readyAt - s.simTime)))}</div>`)).join('');
      return html;
    }, (el) => {
      if (el.dataset.m === 'claim' && claimQuest(this.s, Number(el.dataset.i))) {
        this.toast(T.quests.claimed);
        this.act.changed();
        this.maybeHints();
      }
    });
  }

  private clockHtml(): string {
    const s = this.s, W = T.world;
    const si = seasonInfo(s), w = weatherAt(s), night = isNight(s.simTime);
    const left = s.challenges.includes('winter') ? '' : ` · ${W.short(si.left / 3600)}`;
    return `<button class="clock" data-res="clock" aria-label="${W.title}">${img(resIcon(si.season))}<span>${W.seasons[si.season]}${left}</span>
      ${img(resIcon(night ? 'moon' : 'sun'))}<span>${night ? W.night : W.day}</span>${w !== 'clear' ? `${img(resIcon(w === 'snow' ? 'snowfall' : w))}<span>${W.weather[w]}</span>` : ''}</button>`;
  }

  openWorld() {
    this.liveModal(T.world.title, () => {
      const s = this.s, W = T.world;
      const si = seasonInfo(s), w = weatherAt(s), night = isNight(s.simTime);
      const eternal = s.challenges.includes('winter');
      return `<div class="world-info">
        <h3>${img(resIcon(si.season))} ${W.seasons[si.season]}${eternal ? '' : ` · ${W.left(duration(si.left))}`}</h3>
        <p>${W.seasonInfo[si.season]}</p>
        <h3>${img(resIcon(w === 'snow' ? 'snowfall' : w))} ${W.weather[w]}</h3>
        <p>${W.weatherInfo[w]}</p>
        <h3>${img(resIcon(night ? 'moon' : 'sun'))} ${night ? W.night : W.day}</h3>
        <p>${W.nightInfo}</p>
        <p class="small muted">${eternal ? W.eternal : W.offline}${biomeOf(s) === 'snow' ? ' ' + W.snowLong : ''}</p>
        <p class="small muted">${T.dyn.landscape[biomeOf(s)]}: ${T.dyn.landscapeInfo[biomeOf(s)]}</p></div>`;
    }, () => {});
  }

  openRealm() {
    this.liveModal(T.realm, () => {
      const s = this.s;
      const cls = citizensByClass(s);
      const prog = settlementProgress(s);
      const act = activeNeeds(s);
      const needs = NEEDS.map((n) => {
        const on = act.includes(n);
        return `<li class="${on ? '' : 'muted'}"><span class="n">${T.needs[n]}</span>${on ? bar(s.happy[n], s.happy[n] < 0.5 ? 'low' : '') : `<span class="later">${T.needLater}</span>`}
          <span class="how">${T.needHow[n]}</span></li>`;
      }).join('');
      const goal = prog
        ? `<h3>${T.settlementNext(T.settlement[prog.level])}</h3><ul class="goals">${prog.parts.map((p) => `<li class="${p.have >= p.need ? 'good' : ''}">
          <span class="n">${T.settlementGoal[p.key]}</span>${bar(p.have / p.need)}<span>${fmt(p.have)} / ${fmt(p.need)}</span></li>`).join('')}</ul>`
        : `<p>${T.settlementMax}</p>`;
      return `<p class="big-title">${img(resIcon('crown'), 'ico big')} ${T.settlement[s.settlement]}</p>
        <p>${T.citizens}: <b>${citizens(s)}</b> · ${T.classes.peasant} ${cls.peasant} · ${T.classes.craftsman} ${cls.craftsman} · ${T.classes.noble} ${cls.noble}</p>
        <h3>${T.happiness}: ${Math.round(satisfaction(s) * 100)} %</h3>
        <p class="muted">${T.productionFactor(Math.round(happyFactor(s) * 100))}${workRatio(s) < 1 ? ' · ' + T.workersShort : ''}</p>
        <ul class="needs-list">${needs}</ul>${goal}${s.heir ? waysHtml(s) : ''}`;
    }, () => undefined);
  }

  openResearch() {
    this.liveModal(T.research.title, () => {
      const s = this.s;
      const branches = ['economy', 'building', ...(['trade', 'magic'] as const).filter((br) => branchOpen(s, br))];
      const locked = (['trade', 'magic'] as const).filter((br) => !branchOpen(s, br) && researchAvailable(s))
        .map((br) => `<p class="muted small">${T.research.branchLocked[br]}</p>`).join('');
      return locked + branches.map((br) => `<h3>${T.research.branches[br]}</h3><div class="research">${RESEARCH.filter((r) => r.branch === br).map((r) => {
        const done = s.research.done.includes(r.id);
        const running = s.research.current?.id === r.id;
        const p = researchProblem(s, r.id);
        let state = '';
        if (done) state = `<span class="good">✓ ${T.research.done}</span>`;
        else if (running) state = `<span>${T.research.running(duration(s.research.current!.endsAt - s.simTime))}</span>${bar(1 - (s.research.current!.endsAt - s.simTime) / r.time)}`;
        else if (p === 'requires') state = `<span class="muted">${T.research.requires(T.research.names[r.requires!])}</span>`;
        else state = `<div class="costs">${this.costHtml(r.cost)}</div><span class="muted small">${img(resIcon('clock'))} ${duration(r.time)}</span>
          <button class="btn primary" data-m="research" data-id="${r.id}" ${p ? 'disabled' : ''}>${T.research.start}</button>`;
        return `<div class="ritem${done ? ' done' : ''}${running ? ' running' : ''}"><b>${T.research.names[r.id]}</b><span class="muted">${T.research.info[r.id]}</span>${state}</div>`;
      }).join('')}</div>`).join('') + (s.research.current ? `<p class="muted">${T.research.busy}</p>` : '');
    }, (el) => {
      if (el.dataset.m === 'research' && startResearch(this.s, el.dataset.id!).ok) {
        this.toast(`${T.research.title}: ${T.research.names[el.dataset.id!]}`);
        this.act.changed();
      }
    });
  }

  openAdvisors() {
    this.liveModal(T.advisors.title, () => {
      const s = this.s;
      const parts: string[] = [];
      if (hasAdvisor(s, 'builder')) {
        const pr = s.advisors.builder.priority;
        parts.push(`<div class="advisor"><div class="arow"><b>${T.advisors.builder}</b>
          <button class="btn ${s.advisors.builder.on ? 'primary' : ''}" data-m="toggle" data-id="builder">${s.advisors.builder.on ? T.advisors.on : T.advisors.off}</button></div>
          <p class="muted">${T.advisors.builderInfo}</p>
          <ol class="prio">${pr.map((t, i) => `<li>${T.building[t]}${i > 0 ? `<button class="icon-btn small" data-m="up" data-i="${i}" aria-label="${T.advisors.up}">${img(resIcon('up'))}</button>` : ''}</li>`).join('')}</ol></div>`);
      }
      if (hasAdvisor(s, 'scribe'))
        parts.push(`<div class="advisor"><div class="arow"><b>${T.advisors.scribe}</b>
          <button class="btn ${s.advisors.scribe.on ? 'primary' : ''}" data-m="toggle" data-id="scribe">${s.advisors.scribe.on ? T.advisors.on : T.advisors.off}</button></div>
          <p class="muted">${T.advisors.scribeInfo}</p></div>`);
      return parts.join('') || `<p class="muted">${T.advisors.none}</p>`;
    }, (el) => {
      const s = this.s;
      if (el.dataset.m === 'toggle') {
        const a = s.advisors[el.dataset.id as 'builder' | 'scribe'];
        a.on = !a.on;
      } else if (el.dataset.m === 'up') {
        const i = Number(el.dataset.i), pr = s.advisors.builder.priority;
        [pr[i - 1], pr[i]] = [pr[i], pr[i - 1]];
      }
      this.act.changed();
    });
  }

  private advSel: AdvSel = { tab: 'journeys', party: null, hero: null };
  /** Funde, die schon angesehen wurden (für das Ausrufezeichen). */
  private seenFinds: unknown = null;

  openAdventure(tab?: AdvTab) {
    if (tab) this.advSel.tab = tab;
    this.seenFinds = this.s.finds;
    this.liveModal(T.adv.title, () => advHtml(this.s, this.advSel), (el) => {
      const msg = advAction(this.s, el, this.advSel);
      if (msg === 'tourney') {
        const hero = this.advSel.hero;
        if (!hero) return;
        this.closeModals();
        new TourneyView(this.s, hero, (r) => {
          this.act.changed();
          this.render(true);
          if (r) this.openAdventure('tourney');
        });
        return;
      }
      if (msg) this.toast(msg);
      this.act.changed();
    });
  }

  private armySel: { hero: HeroId | null; slot: ItemSlot | null; tab: ArmyTab } = { hero: null, slot: null, tab: 'troops' };

  openArmy(tab?: ArmyTab) {
    if (tab) this.armySel.tab = tab;
    this.liveModal(T.army.title, () => armyModalHtml(this.s, this.armySel.tab, this.armySel), (el) => {
      const msg = armyAction(this.s, el, this.armySel);
      if (msg) this.toast(msg);
      this.act.changed();
    });
  }

  battleOpen = false;

  startBattle(campId: number) {
    const s = this.s;
    const camp = s.camps.find((c) => c.id === campId);
    if (!camp) return;
    const b = createBattle(s, camp);
    this.clearSelection();
    this.battleOpen = true;
    document.body.classList.add('in-battle');
    new BattleView(s, b, (r) => {
      this.battleOpen = false;
      document.body.classList.remove('in-battle');
      this.act.changed();
      this.render(true);
      if (r.ended) this.gate();
      else if (r.blessing) this.openBlessing();
      else this.maybeHints();
    });
    if (this.act.markHint('battle')) setTimeout(() => this.hint(T.hints.battle), 50);
  }

  /* ---------- Dynastien ---------- */

  private gateEl: HTMLElement | null = null;

  /** Erbenwahl oder Ende der Dynastie: Diese Fenster lassen sich nicht wegklicken. */
  gate() {
    const s = this.s;
    if (this.gateEl?.isConnected || this.battleOpen) return;
    if (s.ended) this.openEnd();
    else if (!s.heir) this.openHeirs();
  }

  private lockedLive(fn: () => string, onClick: (el: HTMLElement, close: () => void) => void) {
    const wrap = this.modal(`<div class="live"></div>`, undefined, true);
    const el = wrap.querySelector('.live') as HTMLElement;
    const paint = () => (el.innerHTML = fn());
    paint();
    const close = () => wrap.remove();
    wrap.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-d]') as HTMLElement | null;
      if (t && !(t as HTMLButtonElement).disabled) {
        onClick(t, close);
        if (wrap.isConnected) paint();
      }
    });
    this.gateEl = wrap;
    return wrap;
  }

  openHeirs() {
    this.lockedLive(() => heirChoiceHtml(this.s), (el, close) => {
      if (el.dataset.d === 'legacy') this.openLegacy();
      else if (el.dataset.d === 'chal') toggleChallenge(this.s, el.dataset.id!);
      else if (el.dataset.d === 'heir' && chooseHeir(this.s, Number(el.dataset.i))) {
        close();
        this.gateEl = null;
        this.s.lastSeen = Date.now();
        this.act.changed();
        this.render(true);
        if (this.act.markHint('welcome')) this.hint(T.hints.welcome);
        else if (this.act.markHint('heir')) this.hint(T.dyn.hints.heir);
      }
    });
  }

  openEnd() {
    this.lockedLive(() => endHtml(this.s), (el, close) => {
      if (el.dataset.d === 'toLegacy') {
        close();
        this.gateEl = null;
        this.openLegacy(true);
      }
    });
  }

  openLegacy(locked = false) {
    const fn = () => `<div class="sheet-head"><div class="ttl"><h2>${T.dyn.legacyTitle}</h2></div>
      ${locked ? '' : `<button class="icon-btn" data-act="mclose" aria-label="${T.close}">${img(resIcon('close'), 'ico big')}</button>`}</div>${legacyHtml(this.s)}`;
    const wrap = this.modal(`<div class="live"></div>`, undefined, locked);
    const el = wrap.querySelector('.live') as HTMLElement;
    el.innerHTML = fn();
    if (locked) this.gateEl = wrap;
    wrap.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-d]') as HTMLElement | null;
      if (!t || (t as HTMLButtonElement).disabled) return;
      if (t.dataset.d === 'buy' && buyLegacy(this.s.meta, t.dataset.id!)) {
        this.toast(T.dyn.legacyBought(T.dyn.legacy[t.dataset.id!]?.[0] ?? ''));
        this.act.changed();
      } else if (t.dataset.d === 'newDynasty') {
        wrap.remove();
        this.gateEl = null;
        this.act.newDynasty();
        return;
      }
      el.innerHTML = fn();
    });
  }

  openDynasty() {
    let confirm = false;
    this.liveModal(T.dyn.dynastyTitle, () => dynastyHtml(this.s, confirm), () => undefined);
    const wrap = this.live?.el.closest('.modal-wrap') as HTMLElement | null;
    wrap?.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-d]') as HTMLElement | null;
      if (!t) return;
      const d = t.dataset.d;
      if (d === 'chronicle') this.openChronicle();
      else if (d === 'achievements') this.liveModal(T.feats.achTitle, () => achievementsHtml(this.s), () => undefined);
      else if (d === 'legacy') this.openLegacy();
      else if (d === 'openBless') this.openBlessing();
      else if (d === 'abdicate') confirm = true;
      else if (d === 'abdicateNo') confirm = false;
      else if (d === 'abdicateYes') {
        abdicate(this.s);
        wrap.remove();
        this.act.changed();
        this.gate();
        return;
      }
      if (this.live) {
        const html = this.live.fn();
        this.live.el.innerHTML = html;
        this.live.last = html;
      }
    });
    if (this.act.markHint('dynasty')) this.hint(T.dyn.hints.dynasty);
  }

  openChronicle() {
    this.liveModal(T.dyn.chronicle, () => chronicleHtml(this.s), () => undefined);
  }

  openBlessing() {
    if (!this.s.blessingOffers.length) return;
    const wrap = this.modal(`<div class="live"></div>`);
    const el = wrap.querySelector('.live') as HTMLElement;
    el.innerHTML = blessingChoiceHtml(this.s);
    wrap.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-d]') as HTMLElement | null;
      if (!t) return;
      if (t.dataset.d === 'bless') {
        const d = chooseBlessing(this.s, Number(t.dataset.i));
        if (d) this.toast(T.dyn.blessingTaken(T.dyn.blessings[d.id]));
        this.act.changed();
        if (this.s.blessingOffers.length) el.innerHTML = blessingChoiceHtml(this.s);
        else {
          wrap.remove();
          if (this.act.markHint('blessing')) this.hint(T.dyn.hints.blessing);
          else this.maybeHints();
        }
      } else if (t.dataset.d === 'reroll' && rerollBlessings(this.s)) {
        this.act.changed();
        el.innerHTML = blessingChoiceHtml(this.s);
      }
    });
  }

  openEvent() {
    if (!this.s.event) return;
    const wrap = this.modal(`<div class="live"></div>`);
    const el = wrap.querySelector('.live') as HTMLElement;
    el.innerHTML = eventHtml(this.s);
    wrap.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-d="opt"]') as HTMLButtonElement | null;
      if (!t || t.disabled) return;
      const r = resolveEvent(this.s, Number(t.dataset.i));
      if (!r) return;
      this.act.changed();
      const head = r.applied.chance !== undefined || (r.success === false) ? `<p><b>${r.success ? T.dyn.outcome.success : T.dyn.outcome.fail}</b></p>` : '';
      const it = r.item ? `<p><b>${T.battle.itemFound}</b> ${T.itemName(r.item)}</p>` : '';
      el.innerHTML = `${head || `<p><b>${T.dyn.outcome.done}</b></p>`}${outcomeHtml(this.s, { ...r.applied, cost: undefined, chance: undefined })}${it}
        <div class="row"><button class="btn primary" data-act="mclose">${T.ok}</button></div>`;
      if (r.applied.blessing) wrap.addEventListener('click', () => setTimeout(() => this.openBlessing(), 0), { once: true });
    });
    if (this.act.markHint('event')) this.hint(T.dyn.hints.event);
  }

  async openMenu() {
    const ago = duration((Date.now() - this.act.lastSaved()) / 1000);
    const canRestore = await this.act.hasBeforeImport();
    this.modal(
      `<div class="sheet-head"><div class="ttl"><h2>${T.menu}</h2><div class="sub">${T.savedAgo(ago)}</div></div>
        <button class="icon-btn" data-act="mclose" aria-label="${T.close}">${img(resIcon('close'), 'ico big')}</button></div>
      <h3>${T.audio.title}</h3>
      <div class="row"><button class="btn" data-m="snd">${T.audio.sound(this.s.settings.sound)}</button><button class="btn" data-m="mus">${T.audio.music(this.s.settings.music)}</button></div>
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
          if (m.dataset.m === 'snd' || m.dataset.m === 'mus') {
            const st = this.s.settings;
            if (m.dataset.m === 'snd') st.sound = !st.sound;
            else st.music = !st.music;
            sound.unlock();
            sound.setSound(st.sound);
            sound.setMusic(st.music);
            m.textContent = m.dataset.m === 'snd' ? T.audio.sound(st.sound) : T.audio.music(st.music);
            this.act.changed();
          } else if (m.dataset.m === 'show') {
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

function castleLevel3(s: GameState) {
  return s.buildings.some((b) => b.type === 'castle' && b.level >= 2);
}

const thumbs = new Map<string, string>();
function thumbUrl(c: HTMLCanvasElement, key: string) {
  if (!thumbs.has(key)) thumbs.set(key, c.toDataURL());
  return thumbs.get(key)!;
}

void researchById;
void blessingById;
