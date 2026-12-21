/**
 * Oberfläche der Spielwege (Etappe 5): Meisterschaften, Markt, Karawanen, Zauber, Wunderbauten,
 * Tribut, Landkauf und verfluchtes Land. Nur HTML-Bausteine; die Klicks wertet ui.ts aus.
 */
import { BUILDINGS } from '../game/buildings';
import {
  buyLandProblem, buyPrice, caravanGold, caravanLoad, caravanProblem, landGold, MAX_MASTERY, marketPrice, masteryProgress, maxCaravans,
  PERKS, purifyCost, purifyProblem, ROUTES, sellPrice, SPELLS, spellActive, spellCost, spellProblem, TRADE_GOODS, tradeLot, tradeProblem,
  BASE_PRICE, tributeCost, tributeProblem,
} from '../game/paths';
import type { SpellId } from '../game/paths';
import { cap, canAfford } from '../game/sim';
import { PATHS } from '../game/types';
import type { Building, Camp, Cost, GameState, Path, Resource } from '../game/types';
import { img, resIcon } from './icons';
import type { IconName } from './icons';
import { duration, fmt, T } from './texts';

const W = () => T.ways;

function costList(s: GameState, c: Cost): string {
  return (Object.keys(c) as Resource[])
    .filter((k) => c[k])
    .map((k) => `<span class="cost${s.resources[k] + 1e-9 < c[k]! ? ' lack' : ''}" title="${T.res[k]}">${img(resIcon(k))}${fmt(c[k]!)}</span>`)
    .join('');
}

const PATH_ICON: Record<Path, IconName> = { builder: 'hammer', general: 'sword', merchant: 'coin', mage: 'star' };
export const pathIcon = (p: Path) => resIcon(PATH_ICON[p]);

/** Meisterschaften aller vier Wege mit Fortschritt und Freischaltungen. */
export function waysHtml(s: GameState): string {
  const cards = PATHS.map((p) => {
    const pr = masteryProgress(s, p);
    const lean = s.heir?.leaning === p;
    const perks = PERKS[p].map((id, i) => {
      const on = pr.level >= i + 1;
      const [name, info] = W().perks[id];
      return `<li class="${on ? 'on' : 'off'}"><b>${i + 1}</b><span><b>${name}</b> <span class="small">${info}</span></span></li>`;
    }).join('');
    const prog = pr.level >= MAX_MASTERY
      ? `<span class="good">${W().max}</span>`
      : `<span class="bar"><i style="width:${Math.round(pr.share * 100)}%"></i></span><span class="small muted">${W().next(pr.pts, pr.next!)}</span>`;
    return `<div class="way${lean ? ' lean' : ''}"><div class="way-head">${img(pathIcon(p), 'ico big')}<b>${T.dyn.paths[p]}</b>
      <span class="lvl">${W().level(pr.level)}</span></div>
      ${lean ? `<p class="small lean-note">${W().leaning}</p>` : ''}
      <div class="way-prog">${prog}</div><p class="small muted">${W().how[p]}</p><ol class="perks">${perks}</ol></div>`;
  }).join('');
  return `<h3>${W().title}</h3><p class="muted small">${W().info}</p><div class="ways">${cards}</div>`;
}

/** Markt: Preise, Kaufen und Verkaufen, Karawanen. */
export function marketHtml(s: GameState, caravanRes: Resource): string {
  if (s.challenges?.includes('notrade')) return `<h3>${W().market.title}</h3><p class="muted">${T.feats.noTrade}</p>`;
  const limit = cap(s);
  const lot = tradeLot(s, limit);
  const rows = TRADE_GOODS.filter((r) => r !== 'mana' || s.resources.mana > 0 || s.buildings.some((b) => b.type === 'magetower')).map((r) => {
    const mid = marketPrice(s, r) / (BASE_PRICE[r] ?? 1);
    const trend = mid > 1.12 ? 'up' : mid < 0.88 ? 'down' : 'mid';
    const sp = tradeProblem(s, r, true, lot, limit), bp = tradeProblem(s, r, false, lot, limit);
    return `<tr><td>${img(resIcon(r))} ${T.res[r]} <span class="small muted">${fmt(s.resources[r])}</span></td>
      <td class="pr ${trend}">${priceFmt(sellPrice(s, r))} / ${priceFmt(buyPrice(s, r))}${W().market.trend[trend] ? `<br><span class="small">${W().market.trend[trend]}</span>` : ''}</td>
      <td><button class="btn small" data-act="sell" data-r="${r}" ${sp ? 'disabled' : ''}>${W().market.sell}</button>
      <button class="btn small" data-act="buy" data-r="${r}" ${bp ? 'disabled' : ''}>${W().market.buy}</button></td></tr>`;
  }).join('');
  return `<h3>${W().market.title}</h3><p class="muted small">${W().market.lot(lot)} · ${W().market.price}: ${W().market.sell} / ${W().market.buy} (${T.res.gold})</p>
    <table class="market">${rows}</table>${caravanHtml(s, caravanRes)}`;
}

const priceFmt = (n: number) => (n < 10 ? n.toFixed(1).replace('.', ',') : String(Math.round(n)));

function caravanHtml(s: GameState, res: Resource): string {
  const limit = cap(s);
  const max = maxCaravans(s);
  if (!max) return `<h3>${W().caravan.title}</h3><p class="muted small">${W().caravan.locked}</p>`;
  const load = Math.floor(Math.min(s.resources[res], caravanLoad(s, limit)));
  const under = s.caravans.map((c) => `<li>${img(resIcon(c.res))} ${W().caravan.underway(W().caravan.routes[c.route], duration(c.endsAt - s.simTime))} · +${fmt(c.gold)} ${T.res.gold}</li>`).join('');
  const goods = TRADE_GOODS.filter((r) => s.resources[r] >= 20).map((r) =>
    `<button class="chip-sel${r === res ? ' on' : ''}" data-act="cres" data-r="${r}">${img(resIcon(r))}</button>`).join('');
  const prob = caravanProblem(s, res, limit);
  const routes = ROUTES.map((_, i) => `<div class="route"><span><b>${W().caravan.routes[i]}</b><br><span class="small muted">${W().caravan.gain(caravanGold(s, i, res, load))}</span></span>
    <button class="btn small primary" data-act="caravan" data-route="${i}" ${prob ? 'disabled' : ''}>${W().caravan.send}</button></div>`).join('');
  return `<h3>${W().caravan.title} (${s.caravans.length}/${max})</h3><p class="muted small">${W().caravan.info(caravanLoad(s, limit))}</p>
    ${under ? `<ul class="caravans">${under}</ul>` : ''}
    ${s.caravans.length >= max ? `<p class="muted">${W().caravan.busy}</p>` : `<p class="small">${W().caravan.choose}</p><div class="goods">${goods}</div>${routes}`}`;
}

/** Magierturm: Wirtschaftszauber. */
export function spellsHtml(s: GameState): string {
  if (spellProblem(s, 'rain') === 'perk') return `<h3>${W().spells.title}</h3><p class="muted small">${W().spells.locked}</p>`;
  const rows = (Object.keys(SPELLS) as SpellId[]).map((id) => {
    const act = spellActive(s, id);
    const p = spellProblem(s, id);
    return `<div class="route"><span><b>${W().spells.names[id]}</b>${act ? ` <span class="good small">${W().spells.active(duration(act.until - s.simTime))}</span>` : ''}<br>
      <span class="small muted">${W().spells.info[id]}</span></span>
      <button class="btn small primary" data-act="spell" data-sp="${id}" ${p ? 'disabled' : ''}>${W().spells.cast(spellCost(s, id))}</button></div>`;
  }).join('');
  return `<h3>${W().spells.title}</h3><p class="small">${img(resIcon('mana'))} ${fmt(s.resources.mana)} ${T.res.mana}</p>${rows}`;
}

/** Wunderbau: Wirkung je Abschnitt. */
export function wonderHtml(s: GameState, b: Building): string {
  const w = BUILDINGS[b.type].wonder!;
  const now = w(b.level).map((e) => T.dyn.effectText(e)).join(', ');
  const next = b.level < BUILDINGS[b.type].maxLevel ? w(b.level + 1).map((e) => T.dyn.effectText(e)).join(', ') : '';
  void s;
  return `<p><b>${T.dyn.buffsTitle}:</b> ${now}</p>${next ? `<p class="muted small">Nächster Abschnitt: ${next}</p>` : ''}`;
}

/** Händler: Tribut statt Kampf. */
export function tributeHtml(s: GameState, c: Camp): string {
  const p = tributeProblem(s, c.id);
  if (p === 'perk') return '';
  if (p === 'boss') return `<p class="muted small">${W().tribute.boss}</p>`;
  return `<div class="body tribute"><p class="muted small">${W().tribute.info}</p>
    <button class="btn wide" data-act="tribute" ${p ? 'disabled' : ''}>${img(resIcon('coin'))} ${W().tribute.pay(fmt(tributeCost(s, c.id)))}</button></div>`;
}

/** Land: mit Gold kaufen (Händler) oder verfluchtes Land reinigen (Magier). */
export function landExtraHtml(s: GameState, block: number): string {
  if (s.cursed.includes(block)) {
    const p = purifyProblem(s, block);
    const c = purifyCost(s);
    if (p === 'perk') return `<p class="muted small">${W().cursed.needPerk}</p>`;
    if (p === 'far') return `<p class="muted small">${W().cursed.far}</p>`;
    if (p === 'limit') return `<p class="muted small">${T.land.limit(T.settlement[s.settlement + 1] ?? '')}</p>`;
    return `<div class="costs">${costList(s, c)}</div><button class="btn primary wide" data-act="purify" ${canAfford(s, c) ? '' : 'disabled'}>${W().cursed.purify}</button>`;
  }
  const p = buyLandProblem(s, block);
  if (p === 'perk' || (p && p !== 'money')) return '';
  return `<button class="btn wide" data-act="buyland" ${p ? 'disabled' : ''}>${img(resIcon('coin'))} ${W().buyLand.buy(fmt(landGold(s)))}</button>`;
}
