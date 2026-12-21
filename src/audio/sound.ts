/**
 * Ton und Musik, ganz im Code mit WebAudio erzeugt (Etappe 6).
 * Startet erst nach der ersten Berührung. Geräusche und Musik sind getrennt abschaltbar.
 */

export type Sfx = 'click' | 'build' | 'coin' | 'hit' | 'win' | 'lose' | 'lance' | 'fanfare' | 'page';

/** D-Dur-Pentatonik über zwei Oktaven (Frequenzen in Hz). */
const SCALE = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77];
/** Akkordfolge I – vi – IV – V als Grundtöne (Hz) mit Terz und Quinte. */
const CHORDS = [
  [146.83, 185, 220], // D
  [123.47, 146.83, 185], // h-Moll
  [196, 246.94, 293.66], // G
  [220, 277.18, 329.63], // A
];
const BEAT = 0.8;
const BAR = BEAT * 4;

class SoundSystem {
  private ctx: AudioContext | null = null;
  private sfxGain!: GainNode;
  private musicGain!: GainNode;
  private sfxOn = true;
  private musicOn = true;
  private nextBar = 0;
  private bar = 0;
  private melody = 4;
  private timer = 0;
  private lastSfx = new Map<Sfx, number>();

  /** Nach der ersten Berührung aufrufen (Browser erlauben Ton erst dann). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxOn ? 0.35 : 0;
    this.sfxGain.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicOn ? 0.12 : 0;
    this.musicGain.connect(this.ctx.destination);
    this.nextBar = this.ctx.currentTime + 0.3;
    this.timer = window.setInterval(() => this.schedule(), 250);
  }

  setSound(on: boolean) {
    this.sfxOn = on;
    if (this.ctx) this.sfxGain.gain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.05);
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    if (this.ctx) this.musicGain.gain.setTargetAtTime(on ? 0.12 : 0, this.ctx.currentTime, 0.4);
  }

  /** Im Hintergrund pausieren, damit der Akku geschont wird. */
  pause(hidden: boolean) {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend();
    else {
      void this.ctx.resume();
      this.nextBar = Math.max(this.nextBar, this.ctx.currentTime + 0.2);
    }
  }

  play(kind: Sfx) {
    const c = this.ctx;
    if (!c || !this.sfxOn || c.state !== 'running') return;
    const now = c.currentTime;
    // Nicht zu oft dasselbe Geräusch
    if ((this.lastSfx.get(kind) ?? -1) > now - 0.06) return;
    this.lastSfx.set(kind, now);
    switch (kind) {
      case 'click': this.tone(880, now, 0.05, 'square', 0.15); break;
      case 'page': this.tone(520, now, 0.06, 'triangle', 0.25); this.tone(780, now + 0.04, 0.06, 'triangle', 0.2); break;
      case 'build':
        this.noise(now, 0.08, 900, 0.5);
        this.noise(now + 0.14, 0.08, 700, 0.45);
        this.tone(392, now + 0.24, 0.18, 'triangle', 0.35);
        this.tone(587, now + 0.32, 0.25, 'triangle', 0.3);
        break;
      case 'coin': this.tone(1318, now, 0.07, 'square', 0.18); this.tone(1760, now + 0.07, 0.16, 'square', 0.16); break;
      case 'hit': this.noise(now, 0.06, 1400 + Math.random() * 800, 0.35); break;
      case 'lance': this.noise(now, 0.12, 600, 0.7); this.tone(140, now, 0.18, 'sawtooth', 0.25, 70); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, now + i * 0.12, 0.3, 'square', 0.18)); break;
      case 'lose': [392, 330, 262].forEach((f, i) => this.tone(f, now + i * 0.18, 0.35, 'triangle', 0.3)); break;
      case 'fanfare': [587, 740, 880, 1175].forEach((f, i) => this.tone(f, now + i * 0.1, i === 3 ? 0.5 : 0.14, 'square', 0.16)); break;
    }
  }

  private tone(freq: number, at: number, len: number, type: OscillatorType, vol: number, slideTo?: number, out?: AudioNode) {
    const c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + len);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(out ?? this.sfxGain);
    o.start(at);
    o.stop(at + len + 0.05);
  }

  private noise(at: number, len: number, freq: number, vol: number) {
    const c = this.ctx!;
    const n = Math.floor(c.sampleRate * len);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(at);
  }

  /** Ruhige Musik: weiche Akkordflächen und eine langsame Melodie, Takt für Takt vorausgeplant. */
  private schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (!this.musicOn) {
      this.nextBar = c.currentTime + 0.3;
      return;
    }
    while (this.nextBar < c.currentTime + 1.2) {
      const t = this.nextBar;
      const chord = CHORDS[this.bar % CHORDS.length];
      for (const f of chord) this.pad(f, t, BAR);
      this.pad(chord[0] / 2, t, BAR, 0.5);
      for (let beat = 0; beat < 4; beat++) {
        if (Math.random() < (beat === 0 ? 0.85 : 0.5)) {
          this.melody = Math.max(0, Math.min(SCALE.length - 1, this.melody + Math.floor(Math.random() * 5) - 2));
          const len = Math.random() < 0.3 ? BEAT * 2 : BEAT * 0.9;
          this.tone(SCALE[this.melody], t + beat * BEAT, len, 'triangle', 0.22, undefined, this.musicGain);
        }
      }
      this.bar++;
      this.nextBar += BAR;
    }
  }

  private pad(freq: number, at: number, len: number, vol = 0.3) {
    const c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol * 0.4, at + len * 0.35);
    g.gain.linearRampToValueAtTime(0.0001, at + len + 0.4);
    o.connect(g).connect(this.musicGain);
    o.start(at);
    o.stop(at + len + 0.5);
  }

  dispose() {
    clearInterval(this.timer);
  }
}

export const sound = new SoundSystem();
