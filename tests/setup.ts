/** Ältere Tests rechnen Faktoren genau nach: Jahreszeit und Wetter sind dort aus. Tests für Etappe 6 schalten sie wieder ein. */
import { beforeEach } from 'vitest';
import { worldClock } from '../src/game/world';

beforeEach(() => {
  worldClock.on = false;
});
