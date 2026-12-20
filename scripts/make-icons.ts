/**
 * Erzeugt das Pixel-Icon (Burg auf schwebender Insel) als PNG in public/.
 * Ohne Grafikprogramm: ein 32×32-Raster, nächster-Nachbar-Vergrößerung, eigener PNG-Encoder.
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const P: Record<string, string> = {
  '.': '', o: '2a1f17', s: '79b4e0', S: 'b9dcf0',
  g: '5a8a34', G: '7fb24a', e: '6e4630', E: '8f5f3c', d: '4a2f22',
  k: '6f727c', K: '9a9ca3', L: 'c6c7c9', r: 'a5432f', R: 'c9643f', b: '3a63a8', y: 'f1d873', w: '4fa0d0',
};

// 32×32: Himmel, Insel mit Erdseite, Burg mit Turm und Fahne.
const art = [
  'ssssssssssssssssssssssssssssssss',
  'ssssssssssssssssssssssssssssssss',
  'sssssssssssssssobbbossssssssssss',
  'sssssssssssssssobybbossSSSSsssss',
  'sssssssssssssssobbbbossSSSSSSsss',
  'sssssssssssssssosssssssssssssss',
  'ssssssssssssssoRosssssssssssssss',
  'sssssssssssssoRRRossssssssssssss',
  'ssssssssssssoRRrRRosssssssssssss',
  'sssssssssssoRRrrrRRossssssssssss',
  'ssssssssssoooooooooossssssssssss',
  'ssssssssssokKKKLLLLossssssssssss',
  'ssssssssssokKoKLoLLossssssssssss',
  'ssssSSSSssokKoKLoLLossssssssssss',
  'sssSSSSSSsokKKKLLLLossssssssssss',
  'ssssssssoooookKKKLLLoooooooossss',
  'ssssssssokoKokKKKLLLoLoLLoLossss',
  'ssssssssokkKKkKKKLLLLLLLLLLossss',
  'ssssssssokkKKkKoooLLLLLLLLLossss',
  'ssssssssokkKKkKoddoLLLLbLLLossss',
  'ssssssssokkKKkKoddoLLLLbLLLossss',
  'sssssoooooooooooooooooooooooooss',
  'ssssogGgGgggGgGgggGggGgGggGgGgos',
  'sssoggggGggwwwgggGggggGggggggggo',
  'sssoeeeeeeeewweEEEEEEEEEEEEEEEEo',
  'ssssoeedeeeewweEEdEEEEEEdEEEEEos',
  'sssssoeeeeeewwoEEEEEdEEEEEEEEoss',
  'ssssssoeedeewwsoEEEEEEEEEdEEosss',
  'sssssssooeeewwssooEEEdEEEEooosss',
  'sssssssssooo wwssssoooEEEoosssss',
  'ssssssssssssswwssssssssoooosssss',
  'sssssssssssss  sssssssssssssssss',
];

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size: number, bg = false): Buffer {
  const scale = size / 32;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const row = art[Math.floor(y / scale)] ?? '';
      let ch = row[Math.floor(x / scale)] ?? 's';
      if (ch === ' ') ch = 'w';
      const hex = P[ch] || (bg ? '79b4e0' : '');
      const o = y * (size * 4 + 1) + 1 + x * 4;
      if (hex) {
        raw[o] = parseInt(hex.slice(0, 2), 16);
        raw[o + 1] = parseInt(hex.slice(2, 4), 16);
        raw[o + 2] = parseInt(hex.slice(4, 6), 16);
        raw[o + 3] = 255;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [['icon-32.png', 32], ['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 192]] as const)
  writeFileSync(`public/${name}`, png(size, true));
console.log('Icons geschrieben.');
