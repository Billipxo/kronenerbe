import { foggy } from '../game/world';
import { maxLives } from '../game/dynasty';
/** Oberfläche für Heer, Helden, Aufstellung, Bestiarium, Lager und Schmiede (HTML-Bausteine). */
import { BUILDINGS } from '../game/buildings';
import {
  ABILITIES, armyPower, campPower, capacity, craftCost, craftItem, defaultFormation, ENEMIES, equip, forgeCost, forgeProblem, forgeUpgrade,
  HEROES, heroReady, heroXpNeed, HERO_MAX_LEVEL, housed, itemWorn, nextTrainee, PREPARED_RATIO, rankOf, scoutLevel, scrapItem, smithyLevel,
  targetOf, unequip, UNITS, unitLocked,
} from '../game/military';
import { UNIT_PERK } from '../game/paths';
import { canAfford } from '../game/sim';
import { ENEMY_TYPES, HERO_IDS, RESOURCES, UNIT_TYPES } from '../game/types';
import type { ArmyKey, Building, Camp, Cost, GameState, HeroId, ItemSlot, UnitType } from '../game/types';
import { img, resIcon } from './icons';
import { duration, fmt, ft, T } from './texts';

const SLOTS: ItemSlot[] = ['weapon', 'armor', 'charm'];

export function costHtml(s: GameState, c: Cost, check = true) {
  return RESOURCES.filter((k) => c[k])
    .map((k) => `<span class="cost${check && s.resources[k] + 1e-9 < c[k]! ? ' lack' : ''}" title="${T.res[k]}">${img(resIcon(k))}${fmt(c[k]!)}</span>`)
    .join('');
}

export function livesHtml(s: GameState) {
  const max = maxLives(s);
  return `<span class="lives" title="${T.army.lives(s.lives, max)}">${Array.from({ length: max }, (_, i) => img(resIcon(i < s.lives ? 'heart' : 'heartEmpty'))).join('')}</span>`;
}

/** Abschnitt im Gebäudemenü von Kaserne, Schießstand, Stall und Werkstatt. */
export function trainingHtml(s: GameState, b: Building): string {
  const d = BUILDINGS[b.type];
  if (!d.trains) return '';
  const cap = capacity(s, b.type);
  const next = nextTrainee(s, b.type);
  let status = T.army.trainingFull;
  if (next) {
    const u = UNITS[next];
    status = canAfford(s, u.cost) ? T.army.training(T.units[next], duration(u.time / 1.1 ** (b.level - 1))) : T.army.trainingWait;
  }
  const rows = d.trains.map((u) => {
    if (unitLocked(s, u)) {
      const perk = UNIT_PERK[u];
      const why = perk ? T.lockPath(T.dyn.paths[perk[0]], perk[1]) : T.army.locked(T.settlement[UNITS[u].unlock!.settlement ?? 2]);
      return `<div class="trow off"><b>${T.units[u]}</b><span class="muted">${why}</span></div>`;
    }
    const t = s.army[u];
    const tgt = targetOf(s, u);
    return `<div class="trow"><div><b>${T.units[u]}</b> <span class="muted small">${T.ranks[rankOf(t)]}</span><br><span class="muted small">${T.unitInfo[u]}</span>
      <div class="costs">${T.army.cost} ${costHtml(s, UNITS[u].cost)}</div></div>
      <div class="tctl"><span class="big-n">${t.count}</span><span class="muted small">${T.army.target}: ${t.target === null ? T.army.max : tgt}</span>
      <div><button class="icon-btn small" data-m="tgt" data-u="${u}" data-d="-5" aria-label="weniger">${img(resIcon('down'))}</button>
      <button class="icon-btn small" data-m="tgt" data-u="${u}" data-d="5" aria-label="mehr">${img(resIcon('up'))}</button></div></div></div>`;
  });
  return `<h3>${T.army.title}</h3><p>${T.army.capacity(housed(s, b.type), cap)}</p><p class="muted small">${status}</p>${rows.join('')}`;
}

export function forgeHtml(s: GameState): string {
  if (!smithyLevel(s)) return '';
  const row = (kind: 'weapons' | 'armor') => {
    const p = forgeProblem(s, kind);
    const label = kind === 'weapons' ? T.smithy.weapons(s.forge.weapons) : T.smithy.armor(s.forge.armor);
    if (p === 'max') return `<p>${label}</p><p class="muted small">${T.smithy.max}</p>`;
    if (p === 'level') return `<p>${label}</p><p class="muted small">${T.smithy.level}</p>`;
    return `<p>${label}</p><div class="costs">${costHtml(s, forgeCost(s, kind))}</div>
      <button class="btn wide" data-m="forge" data-k="${kind}" ${p ? 'disabled' : ''}>${T.smithy.improve}</button>`;
  };
  const cc = craftCost(s);
  return `<h3>${T.smithy.title}</h3>${row('weapons')}${row('armor')}
    <h3>${T.smithy.craft}</h3><div class="costs">${costHtml(s, cc)}</div>
    <button class="btn wide" data-m="craft" ${canAfford(s, cc) ? '' : 'disabled'}>${T.smithy.craft}</button>`;
}

export function compare(s: GameState, c: Camp): 'strong' | 'even' | 'weak' {
  const r = armyPower(s) / Math.max(1, campPower(c));
  return r >= PREPARED_RATIO ? 'strong' : r >= 0.85 ? 'even' : 'weak';
}

export function campHtml(s: GameState, c: Camp): string {
  // Nebel macht Kundschafter blind
  const fog = foggy(s);
  const lvl = fog ? 0 : scoutLevel(s);
  const total = c.units.reduce((a, u) => a + u.count, 0);
  let enemy: string;
  if (lvl === 0) enemy = `<p>${T.camp.unknown(Math.max(5, Math.round(total / 5) * 5))}</p>${fog && scoutLevel(s) ? `<p class="small muted">${T.camp.fog}</p>` : ''}`;
  else {
    enemy = `<ul class="foes">${c.units.map((u) => `<li><b>${u.count}</b> ${T.enemies[u.type]} <span class="muted small">(${T.army.weak} ${T.enemyInfo[u.type].weak})</span></li>`).join('')}</ul>`;
    if (lvl >= 2) enemy += `<p class="small">${c.trait ? `<b>${T.camp.trait}</b> ${T.traits[c.trait]}` : T.camp.noTrait}</p>`;
  }
  const own = UNIT_TYPES.filter((u) => s.formation.join[u] && s.army[u].count > 0).map((u) => `${s.army[u].count} ${T.units[u]}`);
  const heroes = s.heroes.filter((h) => s.formation.join[h.id] && heroReady(s, h)).map((h) => T.heroes[h.id].name);
  const any = own.length > 0 || heroes.length > 0;
  const cmp = lvl > 0 && any ? `<p class="${compare(s, c) === 'strong' ? 'good' : compare(s, c) === 'weak' ? 'bad' : ''}"><b>${T.camp.compare[compare(s, c)]}</b></p>` : '';
  return `<div class="body"><p class="muted">${c.boss ? ft(s).bossInfo : c.den ? T.camp.denInfo : T.camp.info}</p><h3>${T.camp.enemy}</h3>${enemy}
    <h3>${T.camp.yourArmy}</h3><p>${any ? [...own, ...heroes].join(', ') : T.camp.noArmy}</p>${cmp}
    <div class="row"><button class="btn" data-act="formation">${T.camp.formation}</button>
    <button class="btn primary" data-act="attack" ${any ? '' : 'disabled'}>${img(resIcon('sword'), 'ico big')} ${T.camp.attack}</button></div></div>`;
}

/* ---------- Heer-Fenster ---------- */

export type ArmyTab = 'troops' | 'heroes' | 'formation' | 'bestiary';

export function armyModalHtml(s: GameState, tab: ArmyTab, sel: { hero: HeroId | null; slot: ItemSlot | null }): string {
  const tabs = (Object.keys(T.army.tabs) as ArmyTab[])
    .map((k) => `<button class="tab${k === tab ? ' on' : ''}" data-m="tab" data-t="${k}">${T.army.tabs[k]}</button>`)
    .join('');
  let body = '';
  if (tab === 'troops') body = troopsHtml(s);
  else if (tab === 'heroes') body = heroesHtml(s, sel);
  else if (tab === 'formation') body = formationHtml(s);
  else body = bestiaryHtml(s);
  return `<div class="tabs">${tabs}</div><p class="lives-row">${livesHtml(s)} <span class="small">${T.army.lives(s.lives, maxLives(s))}</span></p>${body}`;
}

function troopsHtml(s: GameState): string {
  const rows = UNIT_TYPES.filter((u) => s.army[u].count > 0 || s.buildings.some((b) => b.type === UNITS[u].building))
    .map((u) => {
      const t = s.army[u];
      const cap = capacity(s, UNITS[u].building);
      return `<li><span class="n"><b>${T.units[u]}</b> <span class="muted small">${T.ranks[rankOf(t)]}</span></span><span class="big-n">${t.count}</span>
        <span class="muted small">${T.army.target}: ${t.target === null ? T.army.max : Math.min(t.target, cap)}</span>
        <span><button class="icon-btn small" data-m="tgt" data-u="${u}" data-d="-5" aria-label="weniger">${img(resIcon('down'))}</button>
        <button class="icon-btn small" data-m="tgt" data-u="${u}" data-d="5" aria-label="mehr">${img(resIcon('up'))}</button></span>
        <span class="info muted small">${T.unitInfo[u]}</span></li>`;
    });
  return `<p class="muted small">${T.army.power(fmt(armyPower(s)))}</p>${rows.length ? `<ul class="troops">${rows.join('')}</ul>` : `<p>${T.army.none}</p>`}`;
}

function heroesHtml(s: GameState, sel: { hero: HeroId | null; slot: ItemSlot | null }): string {
  const cards = HERO_IDS.map((id) => {
    const h = s.heroes.find((x) => x.id === id);
    const d = HEROES[id];
    const tx = T.heroes[id];
    if (!h) return `<div class="hero off"><b>${tx.name}</b> <span class="muted small">${tx.cls}</span><p class="muted small">${T.army.heroLocked(d.castle)}</p></div>`;
    const slots = SLOTS.map((sl) => {
      const it = s.items.find((i) => i.id === h.equip[sl]);
      const on = sel.hero === id && sel.slot === sl;
      return `<button class="slot${on ? ' on' : ''} r${it?.rarity ?? 0}" data-m="slot" data-h="${id}" data-s="${sl}">
        <span class="muted small">${T.slots[sl]}</span><span>${it ? T.itemName(it) : T.army.empty}</span></button>`;
    }).join('');
    const xp = h.level >= HERO_MAX_LEVEL ? '' : ` · ${T.army.heroXp(Math.floor(h.xp), heroXpNeed(h.level))}`;
    return `<div class="hero"><div class="arow"><b>${tx.name}</b><span class="muted small">${tx.cls} · ${T.army.heroLevel(h.level)}${xp}</span></div>
      ${heroReady(s, h) ? '' : `<p class="bad small">${T.army.injured(duration(h.injuredUntil - s.simTime))}</p>`}
      <p class="small">${tx.passive}</p>
      <p class="small"><b>${T.army.ability}</b> ${T.battle.abilities[d.ability]} – ${T.battle.abilityInfo[d.ability]}</p>
      <div class="slots">${slots}</div>
      ${sel.hero === id && sel.slot ? chestHtml(s, id, sel.slot) : ''}</div>`;
  });
  return cards.join('') + `<p class="muted small">${T.battle.abilities.rally}: ${T.battle.abilityInfo.rally} (${ABILITIES.rally.cd} s)</p>`;
}

function chestHtml(s: GameState, hero: HeroId, slot: ItemSlot): string {
  const h = s.heroes.find((x) => x.id === hero)!;
  const items = s.items.filter((i) => i.slot === slot);
  const worn = h.equip[slot];
  const list = items.map((it) => {
    const mine = it.id === worn;
    const other = !mine && itemWorn(s, it.id);
    return `<li class="r${it.rarity}"><span><b>${T.itemName(it)}</b> <span class="muted small">${T.rarity[it.rarity]} · ${T.itemStats(it)}</span></span>
      ${mine ? `<button class="btn small" data-m="unequip" data-h="${hero}" data-s="${slot}">${T.army.unequip}</button>`
        : `<button class="btn small primary" data-m="equip" data-h="${hero}" data-i="${it.id}">${T.army.equip}</button>
           ${other ? '' : `<button class="btn small" data-m="scrap" data-i="${it.id}">${T.army.scrap}</button>`}`}</li>`;
  });
  return `<div class="chest"><b>${T.army.chest}: ${T.slots[slot]}</b>${list.length ? `<ul>${list.join('')}</ul>` : `<p class="muted small">${T.army.chestEmpty}</p>`}</div>`;
}

function formationHtml(s: GameState): string {
  const keys: ArmyKey[] = [...UNIT_TYPES.filter((u) => s.army[u].count > 0), ...s.heroes.map((h) => h.id)];
  const f = s.formation;
  const rows = keys.map((k) => {
    const name = (HERO_IDS as readonly string[]).includes(k) ? T.heroes[k as HeroId].name : `${s.army[k as UnitType].count} ${T.units[k as UnitType]}`;
    return `<li><span class="n">${name}</span>
      <button class="btn small${f.join[k] ? ' primary' : ''}" data-m="join" data-k="${k}">${f.join[k] ? T.army.join : T.army.stay}</button>
      <button class="btn small" data-m="row" data-k="${k}">${T.rows[f.rows[k]]}</button></li>`;
  });
  const presets = [0, 1, 2].map((i) => `<div class="preset"><button class="btn small" data-m="fsave" data-i="${i}">${T.army.save(i + 1)}</button>
    <button class="btn small" data-m="fload" data-i="${i}" ${s.formations[i] ? '' : 'disabled'}>${T.army.load(i + 1)}</button></div>`).join('');
  return `<p class="muted small">${T.army.formationInfo}</p><ul class="formation">${rows.join('')}</ul><div class="presets">${presets}</div>`;
}

function bestiaryHtml(s: GameState): string {
  const list = ENEMY_TYPES.filter((e) => s.meta.bestiary[e]).map((e) => {
    const d = ENEMIES[e];
    const b = s.meta.bestiary[e]!;
    return `<div class="beast"><b>${T.enemies[e]}</b> <span class="muted small">${T.army.beaten(b.defeated)}</span>
      <p class="small">Leben ${d.hp} · Angriff ${d.atk}${d.ranged ? ' · Fernkampf' : ''}${d.big ? ' · groß' : ''}</p>
      <p class="small"><b>${T.army.strong}</b> ${T.enemyInfo[e].strong} <b>${T.army.weak}</b> ${T.enemyInfo[e].weak}</p></div>`;
  });
  return list.length ? list.join('') : `<p class="muted">${T.army.bestiaryEmpty}</p>`;
}

/** Klicks in Heer-Fenster und Gebäudemenü. Gibt eine Meldung zurück oder null. */
export function armyAction(s: GameState, el: HTMLElement, sel: { hero: HeroId | null; slot: ItemSlot | null; tab: ArmyTab }): string | null {
  const m = el.dataset.m;
  switch (m) {
    case 'tab':
      sel.tab = el.dataset.t as ArmyTab;
      return null;
    case 'tgt': {
      const u = el.dataset.u as UnitType;
      const cap = capacity(s, UNITS[u].building);
      const cur = targetOf(s, u);
      const next = Math.max(0, cur + Number(el.dataset.d));
      s.army[u].target = next >= cap ? null : next;
      return null;
    }
    case 'forge':
      return forgeUpgrade(s, el.dataset.k as 'weapons' | 'armor') ? T.smithy.improve : null;
    case 'craft': {
      const it = craftItem(s);
      return it ? T.smithy.crafted(T.itemName(it)) : null;
    }
    case 'slot': {
      const h = el.dataset.h as HeroId, sl = el.dataset.s as ItemSlot;
      const same = sel.hero === h && sel.slot === sl;
      sel.hero = same ? null : h;
      sel.slot = same ? null : sl;
      return null;
    }
    case 'equip':
      equip(s, el.dataset.h as HeroId, Number(el.dataset.i));
      return null;
    case 'unequip':
      unequip(s, el.dataset.h as HeroId, el.dataset.s as ItemSlot);
      return null;
    case 'scrap':
      scrapItem(s, Number(el.dataset.i));
      return null;
    case 'join': {
      const k = el.dataset.k as ArmyKey;
      s.formation.join[k] = !s.formation.join[k];
      return null;
    }
    case 'row': {
      const k = el.dataset.k as ArmyKey;
      s.formation.rows[k] = s.formation.rows[k] === 'front' ? 'back' : 'front';
      return null;
    }
    case 'fsave':
      s.formations[Number(el.dataset.i)] = structuredClone(s.formation);
      return T.army.saved;
    case 'fload': {
      const f = s.formations[Number(el.dataset.i)];
      if (!f) return null;
      const d = defaultFormation();
      s.formation = { rows: { ...d.rows, ...f.rows }, join: { ...d.join, ...f.join } };
      return T.army.loaded;
    }
  }
  return null;
}
