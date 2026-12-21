/** Fenster rund um Dynastien: Erbenwahl, Segen, Ereignisse, Haus, Ende, Vermächtnis und Chronik (nur HTML). */
import { blessingById, LEGACY, traitById } from '../game/dynastyData';
import { canShopLegacy, fameParts, fameSum, legacyCost, legacyLevel, legacyMasteryNeed, legacyProblem, maxLives } from '../game/dynasty';
import { eventById, optionProblem, outcomeOf } from '../game/events';
import type { Outcome } from '../game/events';
import { PATHS, RESOURCES } from '../game/types';
import type { ChronicleEntry, Cost, GameState, Heir, Path } from '../game/types';
import { crestUrl, portraitUrl } from '../render/portraits';
import { livesHtml } from './armyUi';
import { img, resIcon } from './icons';
import { duration, FACTION_TEXT, fmt, ft, T } from './texts';
import { biomeOf } from '../game/world';
import { ACHIEVEMENTS, challengeFamePct, CHALLENGES, challengeUnlocked, titles } from '../game/feats';
import type { Faction } from '../game/world';

const D = T.dyn;

export function costList(c: Cost | undefined, s?: GameState): string {
  if (!c) return '';
  return RESOURCES.filter((k) => c[k])
    .map((k) => `<span class="cost${s && s.resources[k] + 1e-9 < c[k]! ? ' lack' : ''}" title="${T.res[k]}">${img(resIcon(k))}${fmt(c[k]!)}</span>`)
    .join('');
}

export const heirName = (h: Heir) => D.heirName(h);

export function portraitImg(h: Heir, cls = 'portrait') {
  return `<img class="${cls}" src="${portraitUrl(h)}" alt="">`;
}
export function crestImg(seed: number, cls = 'crest') {
  return `<img class="${cls}" src="${crestUrl(seed)}" alt="">`;
}

function traitHtml(id: string): string {
  const d = traitById(id);
  if (!d) return '';
  const name = D.heirTraits[id]?.[0] ?? id;
  return `<div class="trait"><b>${name}</b><span class="pro">${D.effectText(d.pro)}</span><span class="con">${D.effectText(d.con)}</span></div>`;
}

export function heirCard(h: Heir, i: number | null): string {
  return `<div class="heir">
    <div class="heir-head">${portraitImg(h)}<div><b class="heir-name">${heirName(h)}</b>
      <div class="muted small">${D.leaning}: ${D.paths[h.leaning]}</div></div></div>
    ${h.traits.map(traitHtml).join('')}
    ${i !== null ? `<button class="btn primary wide" data-d="heir" data-i="${i}">${D.choose}</button>` : ''}
  </div>`;
}

export function heirChoiceHtml(s: GameState): string {
  const first = s.meta.dynasty === 1 && !s.meta.chronicle.length;
  const legacy = s.meta.fame > 0 || Object.keys(s.meta.legacy).length > 0;
  return `<h2>${D.chooseHeir}</h2>
    <p class="muted">${first ? D.firstHeirInfo : D.chooseHeirInfo}</p>
    <p class="small muted">${D.dynastyNo(s.meta.dynasty)} · ${D.leaningInfo}</p>
    <div class="world-card"><b>${D.worldTitle}: ${D.landscape[biomeOf(s)]}</b>
      <div class="small">${D.landscapeInfo[biomeOf(s)]}</div>
      <div class="small">${D.enemyLine(ft(s).name)}</div></div>
    ${legacy ? `<div class="row"><button class="btn" data-d="legacy">${D.legacyTitle} · ${D.fame(Math.floor(s.meta.fame))}</button></div>` : ''}
    ${challengesHtml(s)}
    <div class="heirs">${s.heirChoices.map((h, i) => heirCard(h, i)).join('')}</div>`;
}

function challengesHtml(s: GameState): string {
  if (!s.meta.chronicle.length) return '';
  const F = T.feats;
  const rows = CHALLENGES.map((c) => {
    const open = challengeUnlocked(s.meta, c), on = s.challenges.includes(c.id);
    const [name, info] = F.challenges[c.id];
    return `<li class="${open ? '' : 'muted'}"><label class="chal"><input type="checkbox" data-d="chal" data-id="${c.id}" ${on ? 'checked' : ''} ${open ? '' : 'disabled'}>
      <b>${name}</b> <span class="small">${open ? F.bonus(c.fame) : F.locked(c.after)}</span></label><div class="small muted">${info}</div></li>`;
  }).join('');
  return `<div class="challenges"><b>${F.challengesTitle}</b>${s.challenges.length ? ` · ${F.bonus(challengeFamePct(s))}` : ''}
    <p class="small muted">${F.challengesInfo}</p><ul class="plain">${rows}</ul></div>`;
}

export function achievementsHtml(s: GameState): string {
  const F = T.feats, m = s.meta;
  const rows = ACHIEVEMENTS.map((a) => {
    const have = m.achievements.includes(a.id);
    const [name, info] = F.ach[a.id];
    return `<li class="${have ? '' : 'muted'}">${img(resIcon(have ? 'star' : 'crate'), have ? 'ico' : 'ico dim')} <b>${name}</b>
      <span class="small">${info} · +${a.fame} ${T.dyn.fameShort}${a.title ? ` · ${F.titles[a.id]}` : ''}</span></li>`;
  }).join('');
  const ts = titles(m).map((id) => F.titles[id]);
  return `<p class="small">${F.achInfo}</p><p class="small muted">${F.count(m.achievements.length, ACHIEVEMENTS.length)}${ts.length ? ` · ${F.titleLine(ts)}` : ''}</p><ul class="plain ach">${rows}</ul>`;
}

/* ---------------- Segen ---------------- */

function blessingText(id: string): string {
  const d = blessingById(id);
  if (!d) return '';
  return [...(d.effects ?? []).map(D.effectText), d.special ? D.blessingSpecial[d.special] : ''].filter(Boolean).join(' · ');
}

export function blessingChoiceHtml(s: GameState): string {
  const offer = s.blessingOffers[0] ?? [];
  return `<h2>${D.chooseBlessing}</h2><p class="muted">${D.blessingInfo}</p>
    <div class="blessings">${offer.map((id, i) => {
      const d = blessingById(id)!;
      return `<button class="bless r${d.rarity}" data-d="bless" data-i="${i}">
        <span class="rar">${D.rarity[d.rarity]}</span><b>${D.blessings[id]}</b><span>${blessingText(id)}</span></button>`;
    }).join('')}</div>
    <div class="row">${s.rerolls > 0 ? `<button class="btn" data-d="reroll">${D.reroll(s.rerolls)}</button>` : ''}
      <button class="btn" data-act="mclose">${D.later}</button></div>`;
}

/* ---------------- Ereignisse ---------------- */

export function outcomeHtml(s: GameState, o: Outcome): string {
  const parts: string[] = [];
  if (o.cost && Object.keys(o.cost).length) parts.push(`<div class="oc"><span class="muted">${D.outcome.pay}</span> ${costList(o.cost, s)}</div>`);
  const gains: string[] = [];
  if (o.gain && Object.keys(o.gain).length) gains.push(costList(o.gain));
  for (const b of o.buffs ?? []) gains.push(`<span class="${isGood(b.effect) ? 'pro' : 'con'}">${D.outcome.buff(D.effectText(b.effect), b.min)}</span>`);
  if (o.troops) gains.push(D.outcome.troops(o.troops.n, T.units[o.troops.unit]));
  if (o.loseTroops) gains.push(`<span class="con">${D.outcome.lose(o.loseTroops.n, T.units[o.loseTroops.unit])}</span>`);
  if (o.heroXp) gains.push(D.outcome.heroXp(o.heroXp));
  if (o.item) gains.push(D.outcome.item);
  if (o.blessing) gains.push(D.outcome.blessing);
  if (o.weaken) gains.push(D.outcome.weaken(Math.round(o.weaken * 100)));
  if (o.campSooner) gains.push(`<span class="con">${D.outcome.campSooner}</span>`);
  if (o.fame) gains.push(D.outcome.fame(o.fame));
  if (gains.length) parts.push(`<div class="oc"><span class="muted">${D.outcome.gain}</span> ${gains.join(' · ')}</div>`);
  if (o.chance !== undefined) parts.push(`<div class="oc small muted">${D.outcome.chance(Math.round(o.chance * 100))}</div>`);
  if (!parts.length) parts.push(`<div class="oc muted">${D.outcome.nothing}</div>`);
  return parts.join('');
}

function isGood(e: { kind: string; pct?: number }): boolean {
  return e.kind === 'enemy' ? (e.pct ?? 0) < 0 : (e.pct ?? 0) >= 0;
}

export function eventHtml(s: GameState): string {
  const st = s.event;
  const e = st && eventById(st.id);
  if (!st || !e) return '';
  const tx = D.events[e.id];
  return `<h2>${tx.title}</h2><p>${tx.text}</p><div class="options">${e.options.map((o, i) => {
    const p = optionProblem(s, i);
    return `<button class="option" data-d="opt" data-i="${i}" ${p ? 'disabled' : ''}><b>${tx.options[i] ?? '?'}</b>
      ${outcomeHtml(s, outcomeOf(s, o, st.scale))}${p ? `<span class="con small">${p === 'troops' ? D.outcome.noTroops : D.outcome.noMoney}</span>` : ''}</button>`;
  }).join('')}</div><div class="row"><button class="btn" data-act="mclose">${D.later}</button></div>`;
}

/* ---------------- Haus ---------------- */

export function fameHtml(parts: { key: string; value: number }[]): string {
  return `<ul class="fame">${parts.map((p) => `<li><span>${D.fameParts[p.key] ?? p.key}</span><b>${p.value}</b></li>`).join('')}
    <li class="sum"><span>${D.fameShort}</span><b>${fameSum(parts)}</b></li></ul>`;
}

export function dynastyHtml(s: GameState, confirm: boolean): string {
  const h = s.heir;
  if (!h) return '';
  const blessings = s.blessings.length
    ? `<ul class="blist">${s.blessings.map((id) => `<li class="r${blessingById(id)?.rarity ?? 0}"><b>${D.blessings[id]}</b> <span class="muted small">${blessingText(id)}</span></li>`).join('')}</ul>`
    : `<p class="muted">${D.noBlessings}</p>`;
  const buffs = s.buffs.filter((b) => b.until > s.simTime);
  return `<div class="house-head">${crestImg(s.seed)}<div><div class="muted small">${D.dynastyNo(s.meta.dynasty)} · ${D.seed(s.seed % 100000)}</div>
      <b>${heirName(h)}</b></div></div>
    ${heirCard(h, null)}
    <p>${livesHtml(s)} ${T.army.lives(s.lives, maxLives(s))}</p>
    ${s.blessingOffers.length ? `<div class="row"><button class="btn primary" data-d="openBless">${D.chooseBlessing}</button></div>` : ''}
    <h3>${D.blessingsTitle}</h3>${blessings}
    ${buffs.length ? `<h3>${D.buffsTitle}</h3><ul class="blist">${buffs.map((b) => `<li class="${isGood(b.effect as never) ? 'pro' : 'con'}">${D.effectText(b.effect)} · ${duration(b.until - s.simTime)}</li>`).join('')}</ul>` : ''}
    <h3>${D.fameNow}</h3>${fameHtml(fameParts(s))}
    <p class="muted small">${D.fame(Math.floor(s.meta.fame))} · ${D.legacyTitle}: ${Object.values(s.meta.legacy).reduce((a, b) => a + b, 0)}</p>
    ${s.challenges.length ? `<p class="small"><b>${T.feats.active}:</b> ${s.challenges.map((c) => T.feats.challenges[c]?.[0] ?? c).join(', ')} (${T.feats.bonus(challengeFamePct(s))})</p>` : ''}
    ${titles(s.meta).length ? `<p class="small muted">${T.feats.titleLine(titles(s.meta).map((id) => T.feats.titles[id]))}</p>` : ''}
    <div class="row"><button class="btn" data-d="chronicle">${D.chronicle}</button><button class="btn" data-d="legacy">${D.legacyTitle}</button><button class="btn" data-d="achievements">${T.feats.achTitle}</button></div>
    <h3>${D.abdicate}</h3><p class="muted small">${D.abdicateInfo}</p>
    <div class="row">${confirm
      ? `<button class="btn danger" data-d="abdicateYes">${D.abdicateYes}</button><button class="btn" data-d="abdicateNo">${T.cancel}</button>`
      : `<button class="btn" data-d="abdicate">${D.abdicate}</button>`}</div>`;
}

/* ---------------- Ende, Vermächtnis, Chronik ---------------- */

export function endHtml(s: GameState): string {
  const e = s.ended!;
  return `<div class="end ${e.reason}"><div class="end-crest">${crestImg(s.seed, 'crest big')}${s.heir ? portraitImg(s.heir, 'portrait big') : ''}</div>
    <h2>${D.endTitle[e.reason]}</h2><p>${D.endInfo[e.reason]}</p>
    ${s.heir ? `<p class="muted">${heirName(s.heir)} · ${D.dynastyNo(s.meta.dynasty)}</p>` : ''}
    ${fameHtml(e.fame)}
    <p><b>${D.fameGained(e.total)}</b></p>
    <div class="row"><button class="btn primary wide" data-d="toLegacy">${D.toLegacy}</button></div></div>`;
}

export function legacyHtml(s: GameState): string {
  const m = s.meta;
  const shop = canShopLegacy(s);
  const items = LEGACY.map((d) => {
    const l = legacyLevel(m, d.id);
    const max = d.costs.length;
    const p = legacyProblem(m, d.id);
    const [name, info] = D.legacy[d.id] ?? [d.id, ''];
    let act = '';
    if (p === 'max') act = `<span class="good small">${D.legacyMax}</span>`;
    else if (p === 'requires') act = `<span class="muted small">${D.legacyRequires(D.legacy[d.requires!]?.[0] ?? '')}</span>`;
    else if (p === 'mastery') act = `<span class="muted small">${D.legacyMastery(D.paths[d.path!], legacyMasteryNeed(m, d.id))}</span>`;
    else if (shop) act = `<button class="btn ${p ? '' : 'primary'}" data-d="buy" data-id="${d.id}" ${p ? 'disabled' : ''}>${D.legacyBuy(legacyCost(m, d.id)!)}</button>`;
    else act = `<span class="muted small">${legacyCost(m, d.id)} ${D.fameShort}</span>`;
    return `<div class="legacy${l ? ' has' : ''}"><div><b>${name}</b><div class="small">${D.legacyLevel(l, max)}</div><div class="muted small">${info}</div></div>${act}</div>`;
  }).join('');
  return `<p class="big-title">${D.fame(Math.floor(m.fame))}</p><p class="muted">${D.legacyInfo}</p>
    ${shop ? '' : `<p class="muted small">${D.legacyOnlyBetween}</p>`}
    <div class="legacies">${items}</div>
    ${s.ended ? `<div class="row"><button class="btn primary wide" data-d="newDynasty">${D.newDynasty}</button></div>` : ''}`;
}

function chronicleEntry(c: ChronicleEntry): string {
  return `<div class="chron ${c.reason}">${crestImg(c.seed)}${portraitImg(c.heir, 'portrait small')}
    <div><b>${D.dynastyNo(c.no)}: ${heirName(c.heir)}</b>
    <div class="small">${D.endReasonShort[c.reason]} · ${D.fame(c.fame)}</div>
    <div class="muted small">${D.chronicleLine(c)}</div>
    <div class="muted small">${D.landscape[c.landscape] ?? ''}${c.faction ? ` · ${FACTION_TEXT[c.faction as Faction]?.name ?? ''}` : ''} · ${D.seed(c.seed % 100000)} · ${D.played(duration(c.playSeconds))}</div>
    ${c.heir.traits.length ? `<div class="muted small">${c.heir.traits.map((t) => D.heirTraits[t]?.[0] ?? t).join(', ')}</div>` : ''}
    ${c.mastery ? `<div class="muted small">${chronicleWays(c.mastery)}</div>` : ''}</div></div>`;
}

/** Spielwege einer Dynastie: der stärkste zuerst, nur Wege mit Meisterschaft. */
function chronicleWays(m: Record<Path, number>): string {
  const list = PATHS.filter((p) => m[p] > 0).sort((a, b) => m[b] - m[a]);
  return list.length ? `${T.ways.title}: ${list.map((p) => `${D.paths[p]} ${m[p]}`).join(', ')}` : '';
}

export function chronicleHtml(s: GameState): string {
  const list = [...s.meta.chronicle].reverse();
  return list.length ? list.map(chronicleEntry).join('') : `<p class="muted">${D.chronicleEmpty}</p>`;
}
