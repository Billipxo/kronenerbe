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

export type IconName = Resource | 'citizens' | 'menu' | 'close' | 'food' | 'crate' | 'scroll' | 'crown' | 'book' | 'advisor' | 'smile' | 'clock' | 'up' | 'sword' | 'heart' | 'heartEmpty' | 'camp' | 'down' | 'hammer' | 'coin' | 'star'
  | 'spring' | 'summer' | 'autumn' | 'winter' | 'sun' | 'moon' | 'rain' | 'fog' | 'storm' | 'snowfall' | 'clear' | 'compass' | 'gem';

export function resIcon(r: IconName): string {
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
      case 'flour':
        p.poly([[2, 4], [10, 4], [9, 11], [3, 11]], 'pl2');
        p.rect(4, 2, 4, 2, 'pl1');
        p.rect(3, 6, 6, 1, 'pl0');
        break;
      case 'bread':
        p.blob(6, 7, 5, 3.5, (_x, y) => (y < 6 ? 'y1' : 'a1'));
        for (let i = 0; i < 3; i++) p.set(4 + i * 2, 5, 'y2');
        break;
      case 'ore':
        p.blob(6, 7, 4.5, 3.5, (x, y) => (x - y > 0 ? 's1' : 's0'));
        p.set(4, 6, 'a1'); p.set(7, 8, 'a2'); p.set(6, 5, 'a1');
        break;
      case 'iron':
        p.poly([[1, 8], [4, 5], [11, 5], [8, 8]], 's3');
        p.poly([[1, 8], [8, 8], [8, 10], [1, 10]], 's1');
        p.poly([[8, 8], [11, 5], [11, 7], [8, 10]], 's2');
        break;
      case 'weapons':
        p.line([2, 10], [9, 3], 's3');
        p.line([3, 10], [10, 3], 's2');
        p.line([2, 7], [5, 10], 't1');
        p.rect(1, 10, 2, 2, 't1');
        break;
      case 'armor':
        p.poly([[2, 2], [10, 2], [10, 7], [6, 11], [2, 7]], (x) => (x > 6 ? 's3' : 's2'));
        p.rect(5, 3, 2, 6, 'b1');
        break;
      case 'food':
        p.blob(4, 7, 3, 2, 's2');
        p.poly([[6, 7], [8, 5], [8, 9]], 's1');
        p.blob(8, 6, 3.5, 2.5, (_x, y) => (y < 5 ? 'y1' : 'a1'));
        break;
      case 'crate':
        p.rect(1, 3, 10, 8, 't2');
        p.rect(1, 3, 10, 1, 'e3');
        p.line([1, 4], [10, 10], 't1');
        p.rect(1, 7, 10, 1, 't1');
        break;
      case 'scroll':
        p.rect(2, 2, 8, 9, 'pl1');
        p.rect(1, 1, 10, 2, 'pl0');
        p.rect(1, 10, 10, 2, 'pl0');
        for (let i = 0; i < 3; i++) p.rect(3, 4 + i * 2, 6, 1, 't1');
        break;
      case 'crown':
        p.poly([[1, 4], [3.5, 7], [6, 2], [8.5, 7], [11, 4], [10, 10], [2, 10]], (_x, y) => (y > 8 ? 'y0' : 'y1'));
        p.set(6, 6, 'r1'); p.set(3, 8, 'b1'); p.set(9, 8, 'b1');
        break;
      case 'book':
        p.rect(2, 2, 8, 9, 'r1');
        p.rect(3, 3, 7, 7, 'r2');
        p.rect(2, 10, 9, 1, 'pl1');
        p.rect(5, 5, 3, 2, 'y2');
        break;
      case 'advisor':
        p.blob(6, 4, 2.4, 2.4, 'pl1');
        p.rect(3, 1, 6, 2, 'b0');
        p.poly([[2, 11], [3, 7], [9, 7], [10, 11]], 'r1');
        p.rect(5, 7, 2, 4, 'y1');
        break;
      case 'smile':
        p.blob(6, 6, 5, 5, 'y2');
        p.set(4, 5, 'outline'); p.set(8, 5, 'outline');
        p.rect(4, 8, 5, 1, 'outline'); p.set(3, 7, 'outline'); p.set(9, 7, 'outline');
        break;
      case 'clock':
        p.blob(6, 6, 5, 5, 'pl2');
        p.rect(6, 3, 1, 4, 'outline'); p.rect(6, 6, 3, 1, 'outline');
        break;
      case 'sword':
        p.line([2, 10], [9, 3], 's3');
        p.line([3, 10], [10, 3], 's2');
        p.line([2, 7], [5, 10], 'y1');
        p.rect(1, 10, 2, 2, 't1');
        break;
      case 'heart':
      case 'heartEmpty': {
        const c = r === 'heart' ? 'r1' : 's1';
        p.blob(4, 4.5, 2.6, 2.6, c);
        p.blob(8, 4.5, 2.6, 2.6, c);
        p.poly([[1.5, 5], [10.5, 5], [6, 10.5]], c);
        p.set(3, 3, r === 'heart' ? 'r2' : 's2');
        break;
      }
      case 'camp':
        p.poly([[1, 10], [7, 10], [4, 3]], 'r0');
        p.poly([[4, 3], [7, 10], [9, 9]], 'r1');
        p.line([9, 2], [9, 10], 't0');
        p.rect(10, 2, 2, 2, 'outline');
        break;
      case 'down':
        p.poly([[2, 4], [10, 4], [6, 9]], 'r1');
        break;
      case 'mana':
        p.poly([[6, 1], [10, 6], [6, 11], [2, 6]], (x, y) => (x + y > 12 ? 'v0' : x + y < 8 ? 'v2' : 'violet'));
        p.set(5, 4, 'pl2');
        break;
      case 'hammer':
        p.line([3, 10], [8, 5], 't1');
        p.line([4, 10], [9, 5], 't2');
        p.poly([[5, 2], [9, 0], [11, 4], [7, 6]], (x, y) => (x + y > 9 ? 's1' : 's3'));
        break;
      case 'coin':
        p.blob(5, 7, 3.5, 3.5, (x, y) => (x + y > 12 ? 'y0' : 'y1'));
        p.blob(8, 4.5, 3.5, 3.5, (x, y) => (x + y > 12 ? 'y0' : x + y < 9 ? 'y2' : 'y1'));
        p.rect(7, 3, 2, 3, 'y0');
        break;
      case 'star':
        p.poly([[6, 0], [7.6, 4.2], [12, 4.4], [8.6, 7.2], [9.8, 11.6], [6, 9], [2.2, 11.6], [3.4, 7.2], [0, 4.4], [4.4, 4.2]], (x, y) => (x + y > 11 ? 'v0' : x + y < 7 ? 'v2' : 'violet'));
        break;
      case 'spring':
        for (const [x, y] of [[6, 2], [9, 5], [8, 9], [4, 9], [3, 5]]) p.blob(x, y, 2, 2, 'pink');
        p.blob(6, 6, 1.5, 1.5, 'y2');
        break;
      case 'summer':
      case 'sun':
      case 'clear':
        p.blob(6, 6, 3, 3, (x, y) => (x + y > 13 ? 'y1' : 'y2'));
        for (const [x, y] of [[6, 0], [6, 11], [0, 6], [11, 6], [2, 2], [10, 2], [2, 10], [10, 10]]) p.set(x, y, 'y1');
        break;
      case 'autumn':
        p.poly([[2, 10], [3, 4], [8, 1], [11, 2], [9, 7], [4, 10]], (x, y) => (x + y > 12 ? 'a0' : x + y < 8 ? 'a2' : 'a1'));
        p.line([2, 11], [8, 4], 't1');
        break;
      case 'winter':
      case 'snowfall':
        p.line([6, 0], [6, 11], 'foam');
        p.line([1, 3], [11, 8], 'foam');
        p.line([1, 8], [11, 3], 'foam');
        p.set(6, 6, 'w3');
        break;
      case 'moon':
        p.blob(6, 6, 4.5, 4.5, (x, y) => (x + y > 13 ? 'pl1' : 'pl2'));
        for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if ((x - 8.5) ** 2 + (y - 4) ** 2 < 11) p.ctx.clearRect(x, y, 1, 1);
        break;
      case 'rain':
      case 'storm':
        p.blob(4, 4, 3, 2.5, 's2');
        p.blob(8, 4, 3.5, 3, 's3');
        p.rect(1, 5, 11, 2, 's2');
        if (r === 'rain') for (const x of [2, 5, 8, 11]) p.line([x, 8], [x - 1, 11], 'w2');
        else p.poly([[7, 7], [4, 10], [6, 10], [4, 12], [9, 9], [7, 9], [9, 7]], 'y2');
        break;
      case 'compass':
        p.blob(6, 6, 5, 5, (x, y) => (x + y > 13 ? 'y0' : 'y1'));
        p.blob(6, 6, 3.6, 3.6, 'pl2');
        p.poly([[6, 2], [7.4, 6], [4.6, 6]], 'r1');
        p.poly([[6, 10], [7.4, 6], [4.6, 6]], 's1');
        break;
      case 'gem':
        p.poly([[3, 2], [9, 2], [11, 5], [6, 11], [1, 5]], (x, y) => (y < 5 ? (x < 6 ? 'w3' : 'w2') : x < 6 ? 'w1' : 'w0'));
        p.set(4, 3, 'foam');
        break;
      case 'fog':
        for (const y of [2, 5, 8, 11]) p.rect(y % 2 ? 1 : 0, y, 11, 1, y % 3 ? 's3' : 's2');
        break;
      case 'up':
        p.poly([[6, 1], [11, 6], [8, 6], [8, 11], [4, 11], [4, 6], [1, 6]], 'g2');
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
