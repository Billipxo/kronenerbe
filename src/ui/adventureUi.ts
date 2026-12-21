/** Fenster „Abenteuer“: Expeditionen, Feste, Turnier und Artefakt-Sammlung (nur HTML und Klicks). */
import {
  ARTIFACT_SETS, ARTIFACTS, completeSets, festActive, festCost, festivalNow, festProblem, holdFestival, heroAway, journeyById,
  journeyCost, journeyProblem, JOURNEYS, scoutSlots, startJourney, tourneyProblem,
} from '../game/adventure';
import type { Find } from '../game/adventure';
import { heroReady } from '../game/military';
import type { GameState, HeroId } from '../game/types';
import { costHtml } from './armyUi';
import { img, resIcon } from './icons';
import { duration, T } from './texts';

const A = T.adv;
export type AdvTab = 'journeys' | 'fest' | 'tourney' | 'collection';
export interface AdvSel { tab: AdvTab; party: 'scout' | HeroId | null; hero: HeroId | null }

const partyName = (p: 'scout' | HeroId) => (p === 'scout' ? A.scouts : T.heroes[p].name);

export function advHtml(s: GameState, sel: AdvSel): string {
  const tabs = (Object.keys(A.tabs) as AdvTab[])
    .map((k) => `<button class="tab${k === sel.tab ? ' on' : ''}" data-m="tab" data-t="${k}">${A.tabs[k]}</button>`).join('');
  const body = sel.tab === 'journeys' ? journeysHtml(s, sel) : sel.tab === 'fest' ? festHtml(s) : sel.tab === 'tourney' ? tourneyHtml(s, sel) : collectionHtml(s);
  return `<div class="tabs">${tabs}</div>${body}`;
}

function parties(s: GameState): ('scout' | HeroId)[] {
  const out: ('scout' | HeroId)[] = [];
  if (scoutSlots(s) > 0) out.push('scout');
  for (const h of s.heroes) out.push(h.id);
  return out;
}

function journeysHtml(s: GameState, sel: AdvSel): string {
  const ps = parties(s);
  if (!sel.party || !ps.includes(sel.party)) sel.party = ps.find((p) => p === 'scout' || (!heroAway(s, p) && heroReady(s, s.heroes.find((h) => h.id === p)!))) ?? ps[0] ?? null;
  const party = sel.party;
  const pick = ps.map((p) => {
    const busy = p === 'scout' ? s.journeys.filter((j) => j.party === 'scout').length >= scoutSlots(s) : heroAway(s, p) || !heroReady(s, s.heroes.find((h) => h.id === p)!);
    return `<button class="tab${p === party ? ' on' : ''}${busy ? ' muted' : ''}" data-m="party" data-p="${p}">${partyName(p)}</button>`;
  }).join('');
  const dests = JOURNEYS.map((d) => {
    const prob = party ? journeyProblem(s, d.id, party) : 'noScout';
    const [name, info] = A.dest[d.id];
    return `<li><div class="n"><b>${name}</b> <span class="muted small">${duration(d.time)}</span></div>
      <div class="small">${info}</div>
      <div class="row">${costHtml(s, journeyCost(s, d))}
        <button class="btn primary" data-m="send" data-d="${d.id}" ${prob ? 'disabled' : ''}>${A.send}</button></div>
      ${prob && prob !== 'money' ? `<div class="small muted">${A.problem[prob]}</div>` : ''}</li>`;
  }).join('');
  const under = s.journeys.length
    ? `<ul class="plain">${s.journeys.map((j) => `<li>${img(resIcon('compass'))} ${A.underway(`${partyName(j.party)} · ${A.dest[j.dest]?.[0] ?? ''}`, duration(j.endsAt - s.simTime))}</li>`).join('')}</ul>`
    : `<p class="muted small">${A.noneUnderway}</p>`;
  const finds = s.finds.length ? `<h3 class="cat">${A.finds}</h3><ul class="plain">${s.finds.map(findHtml).join('')}</ul>` : '';
  return `<p class="small">${A.journeyInfo}</p>${under}
    ${s.maps ? `<p class="good small">${A.maps(s.maps)}</p>` : ''}
    <h3 class="cat">${A.party}</h3>${ps.length ? `<div class="tabs">${pick}</div>` : `<p class="muted">${A.problem.noScout}</p>`}
    <ul class="journeys">${dests}</ul>${finds}`;
}

function findHtml(f: Find): string {
  const parts: string[] = [];
  const gain = costHtml(null as unknown as GameState, f.gain, false);
  if (f.artifact) parts.push(`<b>${img(resIcon('gem'))} ${A.collection.names[f.artifact]}</b>`);
  if (f.item) parts.push(T.itemName(f.item));
  if (f.map) parts.push(A.map);
  if (f.xp) parts.push(A.xp(f.xp));
  return `<li class="small"><b>${A.dest[f.dest]?.[0] ?? ''}</b> (${partyName(f.party)}): ${gain} ${parts.join(' · ')}</li>`;
}

function festHtml(s: GameState): string {
  const f = festivalNow(s);
  const act = festActive(s);
  const prob = festProblem(s);
  const effects = f.effects.map((e) => `<li>${T.dyn.effectText(e)}</li>`).join('');
  const state = act
    ? `<p class="good">${A.fest.running(duration(act.until - s.simTime))}</p>`
    : prob === 'wait' ? `<p class="muted">${A.fest.next(duration(s.festNext - s.simTime))}</p>` : '';
  return `<p class="small">${A.fest.info}</p>
    <h3 class="cat">${img(resIcon(festSeason(s)))} ${A.fest.names[f.id]}</h3><ul class="bonus">${effects}</ul>${state}
    <div class="row">${costHtml(s, festCost(s))}<button class="btn primary" data-m="fest" ${prob ? 'disabled' : ''}>${A.fest.hold}</button></div>`;
}
const festSeason = (s: GameState) => festivalNow(s).season;

function tourneyHtml(s: GameState, sel: AdvSel): string {
  if (!sel.hero || !s.heroes.some((h) => h.id === sel.hero)) sel.hero = s.heroes.find((h) => !tourneyProblem(s, h.id))?.id ?? s.heroes[0]?.id ?? null;
  const pick = s.heroes.map((h) => `<button class="tab${h.id === sel.hero ? ' on' : ''}" data-m="thero" data-h="${h.id}">${T.heroes[h.id].name}</button>`).join('');
  const prob = sel.hero ? tourneyProblem(s, sel.hero) : 'unknown';
  return `<p class="small">${A.tourney.info}</p>
    <p class="small muted">${A.tourney.wins(s.tourney.wins, s.tourney.fame)}</p>
    <h3 class="cat">${A.tourney.hero}</h3><div class="tabs">${pick}</div>
    ${prob === 'wait' ? `<p class="muted">${A.tourney.next(duration(s.tourney.next - s.simTime))}</p>` : prob ? `<p class="muted small">${A.problem[prob]}</p>` : ''}
    <div class="row"><button class="btn primary" data-m="tourney" ${prob ? 'disabled' : ''}>${A.tourney.start}</button></div>`;
}

function collectionHtml(s: GameState): string {
  const col = s.meta.collection;
  const done = completeSets(col);
  const sets = ARTIFACT_SETS.map((set) => {
    const items = ARTIFACTS.filter((a) => a.set === set.id).map((a) => {
      const have = col.includes(a.id), now = s.artifacts.includes(a.id);
      return `<li class="${have ? '' : 'muted'}">${img(resIcon('gem'), have ? 'ico' : 'ico dim')} <b>${have ? A.collection.names[a.id] : A.collection.unknown}</b>
        ${have ? `<span class="small">${T.dyn.effectText(a.effect)}${now ? ` · <span class="good">${A.collection.thisRun}</span>` : ''}</span>` : ''}</li>`;
    }).join('');
    const isDone = done.includes(set.id);
    return `<h3 class="cat">${A.collection.sets[set.id]}${isDone ? ` · <span class="good">${A.collection.setDone}</span>` : ''}</h3>
      <ul class="plain">${items}</ul><p class="small ${isDone ? 'good' : 'muted'}">${T.dyn.effectText(set.bonus)} (dauerhaft)</p>`;
  }).join('');
  return `<p class="small">${A.collection.info}</p>${sets}`;
}

/** Klicks im Fenster. Gibt eine Meldung zurück oder 'tourney', wenn das Minispiel starten soll. */
export function advAction(s: GameState, el: HTMLElement, sel: AdvSel): string | null {
  switch (el.dataset.m) {
    case 'tab': sel.tab = el.dataset.t as AdvTab; return null;
    case 'party': sel.party = el.dataset.p as 'scout' | HeroId; return null;
    case 'thero': sel.hero = el.dataset.h as HeroId; return null;
    case 'send': {
      const d = el.dataset.d!;
      if (!sel.party || !journeyById(d)) return null;
      return startJourney(s, d, sel.party) ? A.sent : null;
    }
    case 'fest': return holdFestival(s) ? A.fest.started : null;
    case 'tourney': return 'tourney';
  }
  return null;
}
