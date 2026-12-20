/** Alle Spieltexte an einem Ort. */
import type { BuildingType, Resource, Terrain } from '../game/types';

export const T = {
  title: 'Kronenerbe',
  res: { wood: 'Holz', stone: 'Stein', wheat: 'Weizen', fish: 'Fisch', gold: 'Gold' } satisfies Record<Resource, string>,
  citizens: 'Bürger',
  jobs: 'Arbeitsplätze',
  terrain: {
    meadow: 'Wiese',
    fertile: 'Fruchtbarer Boden',
    forest: 'Wald',
    mountain: 'Berg',
    water: 'Wasser',
  } satisfies Record<Terrain, string>,
  river: 'Fluss',
  path: 'Weg',
  terrainInfo: {
    meadow: 'Hier kannst du bauen.',
    fertile: 'Hier wächst Weizen besonders gut (+50 %).',
    forest: 'Hier kann man nicht bauen. Ein Holzfäller daneben holt hier Holz.',
    mountain: 'Hier kann man nicht bauen. Ein Steinbruch daneben holt hier Stein.',
    water: 'Hier kann man nicht bauen. Eine Fischerhütte am Ufer fängt hier Fisch.',
  } satisfies Record<Terrain, string>,
  building: {
    castle: 'Burg',
    house: 'Fachwerkhaus',
    woodcutter: 'Holzfäller',
    quarry: 'Steinbruch',
    farm: 'Weizenfeld',
    fisher: 'Fischerhütte',
    well: 'Brunnen',
  } satisfies Record<BuildingType, string>,
  buildingInfo: {
    castle: 'Das Herz deines Reichs. Ausbauen erhöht die Lager und erlaubt höhere Gebäudestufen.',
    house: 'Hier wohnen Bürger. Sie zahlen Steuern und arbeiten in deinen Betrieben.',
    woodcutter: 'Fällt Holz. Muss neben Wald stehen.',
    quarry: 'Bricht Stein. Muss neben einem Berg stehen.',
    farm: 'Baut Weizen an. Auf fruchtbarem Boden +50 %.',
    fisher: 'Fängt Fisch. Muss am Wasser stehen.',
    well: 'Frisches Wasser für die Stadt.',
  } satisfies Record<BuildingType, string>,
  problem: {
    occupied: 'Hier steht schon etwas.',
    terrain: 'Auf diesem Boden geht das nicht.',
    neighbor: {
      forest: 'Braucht Wald direkt daneben.',
      mountain: 'Braucht einen Berg direkt daneben.',
      water: 'Braucht Wasser direkt daneben.',
      meadow: '',
      fertile: '',
    } satisfies Record<Terrain, string>,
    outside: 'Außerhalb der Insel.',
    money: 'Dafür fehlen noch Rohstoffe.',
    castle: 'Erst die Burg ausbauen.',
    max: 'Höchste Stufe erreicht.',
  },
  level: (l: number, max: number) => `Stufe ${l} von ${max}`,
  perMin: 'pro Minute',
  build: 'Bauen',
  confirmBuild: 'Hier bauen',
  cancel: 'Abbrechen',
  upgrade: 'Ausbauen',
  upgradeTo: (l: number) => `Ausbauen auf Stufe ${l}`,
  close: 'Schließen',
  produces: 'Produziert',
  housing: (n: number) => `Wohnraum für ${n} Bürger`,
  storage: (n: string) => `Lager: bis ${n} je Rohstoff`,
  workers: (have: number, need: number) => `Arbeiter: ${have} von ${need} Plätzen besetzt`,
  workersShort: 'Zu wenig Bürger: Betriebe arbeiten langsamer. Baue Häuser!',
  built: (name: string) => `${name} gebaut`,
  upgraded: (name: string, l: number) => `${name} jetzt auf Stufe ${l}`,
  chooseBuilding: 'Was möchtest du hier bauen?',
  menu: 'Menü',
  away: {
    title: 'Während du weg warst',
    time: (t: string) => `Du warst ${t} weg. Deine Stadt hat weitergearbeitet:`,
    capped: (t: string) => `Nachgerechnet wurden höchstens ${t}.`,
    full: 'Manche Lager sind voll. Baue die Burg aus, damit mehr hineinpasst.',
    nothing: 'In der Zeit kam nichts dazu.',
    ok: 'Weiter',
  },
  backup: {
    title: 'Sicherungscode',
    info: 'Mit diesem Code kannst du deinen Spielstand sichern oder auf ein anderes Gerät bringen.',
    show: 'Code anzeigen',
    copy: 'Kopieren',
    copied: 'Code kopiert',
    copyFail: 'Kopieren ging nicht. Markiere den Text und kopiere ihn selbst.',
    paste: 'Code einfügen',
    pastePlaceholder: 'Sicherungscode hier einfügen …',
    load: 'Spielstand laden',
    confirmLoad: 'Dein jetziger Spielstand wird ersetzt. Er wird vorher automatisch gesichert. Fortfahren?',
    loaded: 'Spielstand geladen',
    restore: 'Stand vor dem letzten Laden zurückholen',
    restored: 'Alter Spielstand zurückgeholt',
  },
  saved: 'Gespeichert',
  savedAgo: (t: string) => `Zuletzt gespeichert: vor ${t}`,
  version: (v: string) => `Version ${v}`,
  brokenSave: 'Dein Spielstand ließ sich nicht laden. Er wurde aufgehoben, und ein neues Spiel beginnt.',
  hints: {
    welcome: 'Willkommen in Kronenerbe! Tippe auf ein freies Feld, um Häuser, Holzfäller und Felder zu bauen – deine Stadt wächst auch weiter, wenn das Spiel zu ist.',
    workers: 'Betriebe brauchen Arbeiter. Baue Häuser, damit genug Bürger da sind.',
    castle: 'Baust du die Burg aus, passen mehr Rohstoffe ins Lager und Gebäude können höher steigen.',
  },
  ok: 'Alles klar',
  install: 'Tipp: Im Browser-Menü „Zum Startbildschirm hinzufügen“ wählen, dann startet Kronenerbe wie eine App.',
};

export function duration(sec: number): string {
  const s = Math.floor(sec);
  if (s < 60) return `${s} Sekunden`;
  const m = Math.floor(s / 60);
  if (m < 60) return m === 1 ? '1 Minute' : `${m} Minuten`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  const hs = h === 1 ? '1 Stunde' : `${h} Stunden`;
  return rm ? `${hs} ${rm} Min.` : hs;
}

/** Große Zahlen abkürzen: 1,2 Tsd., 3,4 Mio. */
export function fmt(n: number): string {
  const v = Math.floor(n + 1e-9);
  const one = (x: number) => {
    const r = x < 100 ? Math.floor(x * 10) / 10 : Math.floor(x);
    return r.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  };
  if (Math.abs(v) < 1000) return String(v);
  if (Math.abs(v) < 1e6) return `${one(v / 1e3)} Tsd.`;
  if (Math.abs(v) < 1e9) return `${one(v / 1e6)} Mio.`;
  return `${one(v / 1e9)} Mrd.`;
}

export function fmtRate(perSec: number): string {
  const m = perSec * 60;
  if (m === 0) return '0';
  if (m < 10) return m.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  return fmt(m);
}
