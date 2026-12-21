/** Die feste Palette des Spiels (60 Farben). Jedes Material hat mindestens drei Helligkeitsstufen. */
export const PAL = {
  outline: '#2a1f17',
  // Gras
  g0: '#3b5d2a', g1: '#5a8a34', g2: '#7fb24a', g3: '#a5d16a',
  // Laub
  f0: '#24452a', f1: '#346b37', f2: '#4f9a45',
  // Nadelbäume
  p0: '#1f3d33', p1: '#2e5e46', p2: '#45825a',
  // Erde
  e0: '#4a2f22', e1: '#6e4630', e2: '#8f5f3c', e3: '#b07d4f',
  // Stein
  s0: '#4b4d57', s1: '#6f727c', s2: '#9a9ca3', s3: '#c6c7c9',
  // Wasser
  w0: '#1f4f7a', w1: '#2f74a8', w2: '#4fa0d0', w3: '#9ad7ef', foam: '#e8f6fb',
  // Holz und Fachwerk
  t0: '#3b2618', t1: '#5c3b23', t2: '#7f5533',
  // Putz
  pl0: '#c9b48f', pl1: '#e3d2ad', pl2: '#f4ead2',
  // Dachziegel
  r0: '#7a2e25', r1: '#a5432f', r2: '#c9643f',
  // Weizen und Gold
  y0: '#a7802c', y1: '#d8b040', y2: '#f1d873',
  // Herbstlaub und Feuer
  a0: '#9a3b1e', a1: '#d06a28', a2: '#eda040',
  // Blüten
  pink: '#e46a9b', violet: '#9b6ad0',
  // Banner
  b0: '#27406e', b1: '#3a63a8', b2: '#5d8fd6',
  // Magie (mit „violet“ als Mittelton)
  v0: '#56367f', v2: '#cba4f2',
  // Etappe 6: Sand, Schnee, Moor und trübes Sumpfwasser
  d0: '#a87a45', d1: '#c99c5d', d2: '#e0bd7c', d3: '#f2dba4',
  n0: '#7f93ab', n1: '#b3c3d4', n2: '#dbe5ee', n3: '#f6fafc',
  m0: '#33361f', m1: '#4d5232', m2: '#6a6f45',
  q0: '#2f4a3d', q1: '#466b57',
} as const;

export type Col = keyof typeof PAL;
