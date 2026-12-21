import { generateWorld } from './game/land';
import { isNight, seasonAt, weatherAt } from './game/world';
import { achievementById } from './game/feats';
import { sound } from './audio/sound';
import type { Biome } from './game/world';
import '@fontsource/pixelify-sans/600.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './ui/style.css';
import { registerSW } from 'virtual:pwa-register';
import { catchUp } from './game/offline';
import { randomSeed } from './game/rng';
import { build, newGame, TICK, step } from './game/sim';
import { nextDynasty } from './game/dynasty';
import type { StepEvents } from './game/sim';
import type { GameState } from './game/types';
import { attachInput } from './input';
import { Renderer } from './render/renderer';
import { exportCode, importCode } from './save/backup';
import { BEFORE_IMPORT_SLOT, MAIN_SLOT, SaveStore } from './save/storage';
import { ft, T } from './ui/texts';
import { Ui } from './ui/ui';

const AUTOSAVE_MS = 30_000;
const ACTIVE_MS = 5_000;
const IDLE_FRAME_MS = 1000 / 12;

async function main() {
  registerSW({ immediate: true });
  const store = new SaveStore();
  let state: GameState;
  let brokenSave = false;
  try {
    state = (await store.read(MAIN_SLOT)) ?? newGame(randomSeed(), Date.now());
  } catch {
    // Kaputter Stand: aufheben, nie überschreiben.
    const raw = await store.readRaw(MAIN_SLOT).catch(() => undefined);
    if (raw) localStorage.setItem(`kronenerbe:defekt:${Date.now()}`, raw);
    state = newGame(randomSeed(), Date.now());
    brokenSave = true;
  }

  const canvas = document.getElementById('map') as HTMLCanvasElement;
  const r = new Renderer(canvas);
  r.sync(state);
  r.fit(state);

  let lastSaved = Date.now();
  let lastInput = performance.now();
  const save = async () => {
    state.lastSeen = Math.max(state.lastSeen, 0);
    await store.write(MAIN_SLOT, state);
    lastSaved = Date.now();
  };

  const ui = new Ui(() => state, r, {
    build(type, x, y) {
      const res = build(state, type, x, y);
      if (!res.ok) return false;
      sound.play('build');
      r.sync(state);
      void save();
      return true;
    },
    changed() {
      r.sync(state);
      void save();
      ui.render();
    },
    exportCode: () => exportCode(state),
    async importCode(code) {
      try {
        const next = importCode(code);
        await store.write(BEFORE_IMPORT_SLOT, state);
        next.lastSeen = Date.now(); // Keine Offline-Zeit aus dem fremden Stand nachrechnen
        state = next;
        await save();
        afterSwap();
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    },
    async restoreBeforeImport() {
      const old = await store.read(BEFORE_IMPORT_SLOT).catch(() => undefined);
      if (!old) return false;
      await store.write(BEFORE_IMPORT_SLOT, state);
      old.lastSeen = Date.now();
      state = old;
      await save();
      afterSwap();
      return true;
    },
    hasBeforeImport: async () => !!(await store.readRaw(BEFORE_IMPORT_SLOT).catch(() => undefined)),
    lastSaved: () => lastSaved,
    markHint(id) {
      if (state.seenHints.includes(id)) return false;
      state.seenHints.push(id);
      return true;
    },
    onSelectionChange() {
      lastInput = performance.now();
    },
    newDynasty() {
      state = nextDynasty(state, randomSeed(), Date.now());
      void save();
      afterSwap();
      ui.gate();
    },
  });

  function afterSwap() {
    ui.clearSelection();
    r.sync(state);
    r.fit(state);
    ui.render(true);
  }

  attachInput(canvas, {
    tap(x, y) {
      const t = r.screenToTile(x, y, state);
      if (t) ui.tapTile(t[0], t[1]);
      else ui.clearSelection();
    },
    pan: (dx, dy) => r.pan(dx, dy, state),
    zoomStep: (dir, x, y) => r.setZoom(r.zoom + dir, x, y),
    activity: () => (lastInput = performance.now()),
  });
  window.addEventListener('resize', () => {
    const ow = canvas.width, oh = canvas.height;
    r.resize();
    r.pan((canvas.width - ow) / 2, (canvas.height - oh) / 2, state);
    lastInput = performance.now();
  });

  // Offline-Nachrechnung beim Start und beim Zurückkehren
  const resume = () => {
    // Während der Erbenwahl und nach dem Ende läuft keine Zeit.
    if (!state.heir || state.ended) {
      state.lastSeen = Date.now();
      ui.gate();
      return;
    }
    const rep = catchUp(state, Date.now());
    if (rep.awaySeconds >= 60) ui.away(rep);
    ui.render(true);
  };
  resume();
  if (brokenSave) ui.hint(T.brokenSave);
  else if (state.heir && !state.seenHints.includes('welcome')) {
    state.seenHints.push('welcome');
    ui.hint(T.hints.welcome);
  }

  // Ton erst nach der ersten Berührung; Knöpfe klicken leise.
  sound.setSound(state.settings.sound);
  sound.setMusic(state.settings.music);
  window.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) sound.play('click');
  }, { capture: true });

  document.addEventListener('visibilitychange', () => {
    sound.pause(document.hidden);
    if (document.hidden) void save();
    else {
      resume();
      lastInput = performance.now();
    }
  });
  window.addEventListener('pagehide', () => void save());
  setInterval(() => void save(), AUTOSAVE_MS);

  let questsWereReady = true;
  function announce(ev: StepEvents) {
    const msgs: string[] = [];
    if (ev.research) msgs.push(T.away.research(T.research.names[ev.research]));
    if (ev.land !== undefined) msgs.push(T.land.arrived);
    if (ev.settlement) msgs.push(T.settlementUp(T.settlement[ev.settlement]));
    if (ev.autoUpgrades) msgs.push(T.away.upgrades(ev.autoUpgrades));
    if (ev.camp) msgs.push(T.away.camp);
    if (ev.hero) msgs.push(T.away.hero(T.heroes[ev.hero as 'konrad'].name));
    if (ev.event) msgs.push(T.dyn.eventNew(T.dyn.events[ev.event]?.title ?? ''));
    if (ev.journeys) msgs.push(T.adv.back(ev.journeys));
    if (ev.achievements?.length) sound.play('fanfare');
    if (ev.journeys || ev.caravanGold) sound.play('coin');
    for (const id of ev.achievements ?? []) msgs.push(T.feats.got(T.feats.ach[id]?.[0] ?? id, achievementById(id)?.fame ?? 0));
    if (ev.caravanGold) msgs.push(T.ways.caravan.back(Math.round(ev.caravanGold)));
    if (ev.boss) {
      r.sync(state);
      ui.hint(ft(state).bossAppears);
    }
    const ready = !!ev.questsReady;
    if (ready && !questsWereReady) msgs.push(T.quests.ready);
    questsWereReady = ready;
    if (ev.land !== undefined || ev.settlement || ev.autoUpgrades || ev.autoClaims) r.sync(state);
    if (msgs.length) {
      ui.toast(msgs.join(' · '));
      ui.render(true);
      ui.maybeHints();
      void save();
    }
  }

  // Hauptschleife: fester Simulationstakt, gedrosselte Darstellung ohne Eingabe.
  let lastFrame = performance.now();
  let lastDraw = 0;
  let lastUi = 0;
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const wall = Date.now();
    if (wall < state.lastSeen) state.lastSeen = wall; // Uhr zurückgestellt
    if (!state.heir || state.ended) {
      state.lastSeen = wall;
      ui.gate();
    }
    const ticks = Math.floor((wall - state.lastSeen) / (TICK * 1000));
    if (ticks > 40) resume();
    else if (ticks > 0) {
      const ev: StepEvents = {};
      for (let i = 0; i < ticks; i++) {
        step(state, TICK, false, ev);
        state.lastSeen += TICK * 1000;
      }
      announce(ev);
    }
    if (ui.battleOpen) {
      if (now - lastUi > 1000) {
        ui.render();
        lastUi = now;
      }
      return;
    }
    const active = now - lastInput < ACTIVE_MS;
    if (!active && now - lastDraw < IDLE_FRAME_MS) return;
    const dt = Math.min(0.25, (now - lastFrame) / 1000);
    lastFrame = now;
    lastDraw = now;
    r.draw(state, now / 1000, dt);
    if (now - lastUi > 250) {
      // Jahreszeit kann den Boden ändern (Schnee im Winter): sync baut nur neu, wenn sich etwas geändert hat
      r.sync(state);
      ui.render();
      lastUi = now;
    }
  };
  requestAnimationFrame(frame);
  // Für Tests im Browser
  (window as unknown as { __kronenerbe: unknown }).__kronenerbe = {
    get state() { return state; }, r, ui,
    /** Landschaft wechseln (nur zum Ausprobieren). */
    biome(b: Biome) { state.world.biome = b; state.tiles = generateWorld(state.seed, b); },
    /** Zu einer Zeit mit passender Jahreszeit, Wetter und Tageszeit springen (nur zum Ausprobieren). */
    when(season: string, weather = 'clear', night = false) {
      for (let t = state.simTime; t < state.simTime + 80 * 12 * 3600; t += 60)
        if (seasonAt(state, t) === season && weatherAt(state, t) === weather && isNight(t) === night) { state.simTime = t; return t; }
      return -1;
    },
  };
}

void main();
