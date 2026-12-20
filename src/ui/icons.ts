import type { Resource } from '../game/types';
import { Px } from '../render/pixel';

/** Pixel-Symbole für die Oberfläche, im Code gezeichnet. */
function make(draw: (p: Px) => void): string {
  const p = new Px(12, 12);
  draw(p);
  p.outline();
  return p.c.toDataURL();
}

const cache = new Map<string, string>();
function cached(key: string, draw: (p: Px) => void) {
  if (!cache.has(key)) cache.set(key, make(draw));
  return cache.get(key)!;
}

export function resIcon(r: Resource | 'citizens' | 'menu' | 'close'): string {
  return cached(r, (p) => {
    switch (r) {
      case 'wood':
        p.rect(1, 4, 9, 4, 't1');
        p.rect(1, 4, 9, 1, 't2');
        p.blob(9.5, 6, 2, 2.2, (x, y) => (Math.hypot(x + 0.5 - 9.5, y + 0.5 - 6) < 1 ? 't1' : 'e3'));
        break;
      case 'stone':
        p.blob(5.5, 7, 4.5, 3.5, (x, y) => (x - y > 0 ? 's3' : x - y < -4 ? 's0' : 's2'));
        p.set(4, 6, 's1');
        break;
      case 'wheat':
        for (let i = 0; i < 3; i++) {
          p.rect(3 + i * 2, 5, 1, 6, 'y0');
          p.rect(2 + i * 2, 1 + (i % 2), 2, 4, i === 1 ? 'y2' : 'y1');
        }
        break;
      case 'fish':
        p.blob(5, 6, 4, 2.4, (_x, y) => (y < 6 ? 's3' : 's2'));
        p.poly([[8, 6], [11, 3], [11, 9]], 's1');
        p.set(3, 5, 'outline');
        break;
      case 'gold':
        p.blob(6, 6, 4.5, 4.5, (x, y) => (x + y > 13 ? 'y0' : x + y < 9 ? 'y2' : 'y1'));
        p.rect(5, 4, 2, 4, 'y0');
        break;
      case 'citizens':
        p.blob(6, 3.5, 2.2, 2.2, 'pl1');
        p.poly([[2, 11], [3, 7], [9, 7], [10, 11]], 'b1');
        p.rect(4, 7, 4, 1, 'b2');
        break;
      case 'menu':
        for (let i = 0; i < 3; i++) p.rect(1, 2 + i * 3, 10, 2, 'pl2');
        break;
      case 'close':
        for (let i = 0; i < 8; i++) {
          p.rect(2 + i, 2 + i, 2, 1, 'pl2');
          p.rect(9 - i, 2 + i, 2, 1, 'pl2');
        }
        break;
    }
  });
}

export function img(src: string, cls = 'ico'): string {
  return `<img class="${cls}" src="${src}" alt="">`;
}
