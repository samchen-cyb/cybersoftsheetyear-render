// Stage background music. Every track is an original tune synthesised live with Web Audio, so
// the build stays offline and needs no licensed recordings. To use your own recordings instead,
// drop <scene>.mp3 into /audio (ClientApp/public/audio, or wwwroot/audio after publishing):
// that file then loops in place of the built-in tune for that scene.
import type { Snapshot } from '../../services/IGameClient';
import { musicPref, musicVol } from '../../lib/storage';
import { getAudio, onAudioReady, type AudioGraph } from './audio';

export const SCENES = [
  'lobby', 'rules', 'count', 'think', 'race', 'shear',
  'wolfGreen', 'wolfYellow', 'wolfRed', 'pen', 'drumroll', 'celebrate',
] as const;
export type Scene = typeof SCENES[number];

export const SCENE_NAMES: Record<Scene, string> = {
  lobby: '進場大廳', rules: '規則說明', count: '數羊（羊群跳欄）', think: '作答思考（猜數量／問答）',
  race: '羊羊賽跑', shear: '剪羊毛', wolfGreen: '大野狼：綠燈', wolfYellow: '大野狼：黃燈',
  wolfRed: '大野狼：紅燈', pen: '抽獎：羊圈', drumroll: '抽獎：抽出中', celebrate: '揭曉／頒獎／排行榜',
};

/** Which music the current game state calls for. null = silence (the countdown beeps alone). */
export function sceneFor(s: Snapshot | null): Scene | null {
  if (!s) return null;
  const p = s.phase;
  switch (p.kind) {
    case 'lobby': return 'lobby';
    case 'rules': return 'rules';
    case 'countdown': return null;
    case 'roundResult': case 'leaderboard': return 'celebrate';
    case 'playing': {
      const g = s.game;
      if (!g) return null;
      switch (g.game) {
        case 'count': return g.sub === 'flock' ? 'count' : g.sub === 'answer' ? 'think' : 'celebrate';
        case 'quiz': return g.sub === 'question' ? 'think' : 'celebrate';
        case 'herd': return g.sub === 'question' ? 'think' : 'celebrate';
        case 'flash': return 'wolfGreen';
        case 'race': return 'race';
        case 'shear': return 'shear';
        case 'wolf': return g.sub === 'green' ? 'wolfGreen' : g.sub === 'yellow' ? 'wolfYellow' : 'wolfRed';
        case 'lottery': return g.sub === 'pen' ? 'pen' : g.sub === 'drawing' ? 'drumroll' : 'celebrate';
        case 'icecream': return 'count';
        case 'circle': return 'think';
        case 'duel': return 'race';
      }
    }
  }
  return null;
}

// ─── score format ────────────────────────────────────────────────────────────────────────────
// The grid is 16 steps per bar. `res` is how many tokens make one bar (1, 2, 4, 8 or 16).
// Melodic voices: space-separated tokens, "C5", "Bb3", chords "C4+E4+G4", "." rest, "-" hold.
// Drum voices: one character per token, "." rest, "o" soft, "x" normal, "X" accent, "1"-"9" level.
// "|" marks bars for readability only. Each voice loops on its own length.

type Inst = 'lead' | 'pluck' | 'bell' | 'bass' | 'pad' | 'kick' | 'heart' | 'snare' | 'hat' | 'clap' | 'wood';
interface Voice { inst: Inst; res: number; seq: string; gain?: number }
export interface Track { bpm: number; voices: Voice[] }

const GRID = 16;
const DRUMS = new Set<Inst>(['kick', 'heart', 'snare', 'hat', 'clap', 'wood']);
const PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function hz(note: string) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(note);
  if (!m) throw new Error(`bad note ${note}`);
  const midi = 12 * (+m[3] + 1) + PITCH[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}
const octUp = (n: string, k: number) => n.replace(/\d$/, d => String(+d + k));
/** One bar per chord; pattern indexes chord tones, past the top wraps an octave up, -1 = rest. */
const arp = (chords: string[], pattern: number[]) => chords.map(c => {
  const ns = c.split('+');
  return pattern.map(i => (i < 0 ? '.' : octUp(ns[i % ns.length], Math.floor(i / ns.length)))).join(' ');
}).join(' | ');

const TRACKS: Record<Scene, Track> = {
  // Festive welcome in C major pentatonic: I – vi – IV – V, then a lifted second half.
  lobby: {
    bpm: 104,
    voices: [
      { inst: 'lead', res: 8, seq: `
        E5 G5 A5 G5 E5 - D5 C5 | D5 E5 G5 E5 A4 - - . | C5 D5 E5 G5 A5 G5 E5 D5 | D5 - E5 D5 G4 - - . |
        E5 G5 A5 C6 A5 G5 E5 G5 | A5 - G5 E5 D5 E5 C5 . | D5 E5 G5 A5 G5 E5 D5 E5 | C5 - - - . . G4 .` },
      { inst: 'pluck', res: 8, gain: 0.45, seq: arp(
        ['C4+E4+G4', 'A3+C4+E4', 'F3+A3+C4', 'G3+B3+D4', 'C4+E4+G4', 'A3+C4+E4', 'D4+F4+A4', 'C4+E4+G4'],
        [0, 1, 2, 3, 2, 1, 2, 1]) },
      { inst: 'pad', res: 2, seq: `
        C4+E4+G4 - | A3+C4+E4 - | F3+A3+C4 - | G3+B3+D4 - | C4+E4+G4 - | A3+C4+E4 - | D4+F4+A4 G3+B3+D4 | C4+E4+G4 -` },
      { inst: 'bass', res: 8, seq: `
        C3 . C3 . G2 . C3 . | A2 . A2 . E2 . A2 . | F2 . F2 . C3 . F2 . | G2 . G2 . D3 . G2 . |
        C3 . C3 . G2 . C3 . | A2 . A2 . E2 . A2 . | D3 . A2 . G2 . D3 . | C3 . G2 . C3 - - .` },
      { inst: 'kick', res: 16, seq: 'x.......x.....x.' },
      { inst: 'snare', res: 16, gain: 0.7, seq: '....x.......x...' },
      { inst: 'hat', res: 16, seq: '..o...o...o...o.' },
      { inst: 'wood', res: 16, gain: 0.6, seq: '................|..........o..o..' },
    ],
  },
  // Light, sunny arpeggio to talk over while the host explains the rules.
  rules: {
    bpm: 92,
    voices: [
      { inst: 'pluck', res: 16, gain: 0.6, seq: arp(['C4+E4+G4', 'F4+A4+C5', 'G4+B4+D5', 'C4+E4+G4'],
        [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 1]) },
      { inst: 'bell', res: 4, gain: 0.4, seq: '. . E6 - | . . C6 - | . . D6 - | G5 - - -' },
      { inst: 'pad', res: 1, gain: 0.7, seq: 'C4+E4+G4 | F3+A3+C4 | G3+B3+D4 | C4+E4+G4' },
      { inst: 'bass', res: 4, gain: 0.8, seq: 'C3 - G2 - | F2 - C3 - | G2 - D3 - | C3 - G2 -' },
      { inst: 'hat', res: 8, gain: 0.6, seq: '.o.o.o.o' },
    ],
  },
  // Bouncy oom-pah while the flock jumps the fence.
  count: {
    bpm: 128,
    voices: [
      { inst: 'pluck', res: 8, gain: 1.1, seq: `
        C5 . E5 G5 . E5 C5 . | D5 . F5 A5 . G5 F5 . | E5 . G5 C6 . A5 G5 E5 | D5 E5 D5 C5 G4 . . .` },
      { inst: 'bell', res: 8, gain: 0.35, seq: `
        . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . D6 -` },
      { inst: 'pad', res: 1, gain: 0.7, seq: 'C4+E4+G4 | D4+F4+A4 | C4+E4+A4 | B3+D4+G4' },
      { inst: 'bass', res: 8, seq: `
        C3 . G2 . C3 . G2 . | D3 . A2 . D3 . A2 . | A2 . E2 . A2 . E2 . | G2 . D3 . G2 . B2 .` },
      { inst: 'kick', res: 16, seq: 'x.......x.......' },
      { inst: 'wood', res: 16, gain: 0.8, seq: '..x...x...x...x.' },
      { inst: 'snare', res: 16, gain: 0.5, seq: '....x.......x...' },
      { inst: 'hat', res: 16, gain: 0.7, seq: 'o.o.o.o.o.o.o.o.' },
    ],
  },
  // Cheerful tick-tock in F major for answering.
  think: {
    bpm: 116,
    voices: [
      { inst: 'wood', res: 16, seq: 'x...o...x...o...' },
      { inst: 'pluck', res: 8, gain: 0.9, seq: `
        F5 . A5 . C6 . A5 . | Bb5 . G5 . D5 . . . | C5 . E5 . G5 . Bb5 . | A5 . F5 . C5 . . .` },
      { inst: 'pad', res: 1, gain: 0.7, seq: 'F3+A3+C4 | Bb3+D4+F4 | C4+E4+G4 | F3+A3+C4' },
      { inst: 'bass', res: 8, gain: 0.8, seq: `
        F2 . C3 . F2 . C3 . | Bb2 . F2 . Bb2 . F2 . | C3 . G2 . C3 . G2 . | F2 . C3 . F2 . A2 .` },
      { inst: 'hat', res: 16, gain: 0.6, seq: '..o...o...o...o.' },
    ],
  },
  // Driving 168 BPM gallop for the race.
  race: {
    bpm: 168,
    voices: [
      { inst: 'lead', res: 8, seq: `
        G5 E5 G5 A5 G5 E5 D5 C5 | E5 - D5 - C5 D5 E5 - | A5 G5 A5 C6 A5 G5 F5 E5 | D5 E5 G5 - D5 B4 G4 . |
        E5 G5 C6 - G5 E5 C5 D5 | E5 G5 E5 D5 C5 - - . | F5 A5 C6 A5 F5 A5 C6 D6 | B5 - G5 - D6 - - .` },
      { inst: 'bass', res: 8, seq: `
        C2 C3 C2 C3 C2 C3 C2 C3 | C2 C3 C2 C3 C2 C3 C2 C3 | F2 F3 F2 F3 F2 F3 F2 F3 | G2 G3 G2 G3 G2 G3 G2 G3` },
      { inst: 'pad', res: 1, gain: 0.6, seq: 'C4+E4+G4 | C4+E4+G4 | F4+A4+C5 | G3+B3+D4' },
      { inst: 'kick', res: 16, seq: 'x...x...x...x...' },
      { inst: 'snare', res: 16, seq: '....x.......x...|....x.......x.xx' },
      { inst: 'hat', res: 16, seq: 'xoxoxoxoxoxoxoxo' },
    ],
  },
  // Bouncy G-major staccato for the shearing frenzy: snip, snip, snip.
  shear: {
    bpm: 144,
    voices: [
      { inst: 'pluck', res: 8, gain: 1.1, seq: `
        D5 . B4 . D5 . G5 . | E5 . C5 . E5 . G5 . | F#5 . A5 . F#5 . D5 . | G5 . D5 . B4 . . . |
        B5 . B5 . A5 . G5 . | E5 . G5 . C6 . . . | A5 . F#5 . D5 . F#5 . | G5 . B5 . G5 . G4 .` },
      { inst: 'pad', res: 1, gain: 0.6, seq: 'G3+B3+D4 | C4+E4+G4 | D4+F#4+A4 | G3+B3+D4' },
      { inst: 'bass', res: 8, seq: `
        G2 . D3 . G2 . D3 . | C3 . G2 . C3 . G2 . | D3 . A2 . D3 . A2 . | G2 . D3 . G2 . B2 .` },
      { inst: 'kick', res: 16, seq: 'x.....x.x.......' },
      { inst: 'snare', res: 16, gain: 0.8, seq: '....x.......x...' },
      { inst: 'hat', res: 16, seq: 'x.x.x.xxx.x.x.xx' },
      { inst: 'clap', res: 16, gain: 0.6, seq: '................|............x...' },
    ],
  },
  // Cartoon tip-toe in C major: the wolf is looking away, sneak forward.
  wolfGreen: {
    bpm: 104,
    voices: [
      { inst: 'pluck', res: 8, gain: 0.9, seq: `
        G4 . . E4 G4 . . E4 | A4 . . F4 A4 . . F4 | G4 . . E4 G4 . C5 . | B4 . A4 . G4 . . .` },
      { inst: 'bell', res: 8, gain: 0.4, seq: `
        . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . D6 -` },
      { inst: 'bass', res: 8, seq: `
        C3 . G2 . C3 . G2 . | F2 . C3 . F2 . C3 . | C3 . G2 . C3 . E3 . | G2 . D3 . G2 . B2 .` },
      { inst: 'pad', res: 1, gain: 0.5, seq: 'C4+E4+G4 | F3+A3+C4 | C4+E4+G4 | G3+B3+D4' },
      { inst: 'kick', res: 16, gain: 0.7, seq: 'x.......x.......' },
      { inst: 'wood', res: 16, gain: 0.6, seq: '....o.......o...' },
      { inst: 'hat', res: 16, gain: 0.6, seq: '..o...o...o...o.' },
    ],
  },
  // Faster, giggly major trill: the wolf is about to turn round.
  wolfYellow: {
    bpm: 140,
    voices: [
      { inst: 'pluck', res: 16, gain: 0.7, seq: `
        G5 A5 G5 A5 G5 A5 G5 A5 G5 A5 G5 A5 G5 A5 G5 A5 | A5 B5 A5 B5 A5 B5 A5 B5 A5 B5 A5 B5 A5 B5 A5 B5` },
      { inst: 'pad', res: 1, gain: 0.7, seq: 'C4+E4+G4 | D4+F#4+A4' },
      { inst: 'bass', res: 8, seq: 'C3 C3 C3 C3 C3 C3 C3 C3 | D3 D3 D3 D3 D3 D3 D3 D3' },
      { inst: 'kick', res: 16, seq: 'x...x...x...x...' },
      { inst: 'snare', res: 16, gain: 0.5, seq: 'o.o.o.o.o.o.o.o.' },
    ],
  },
  // Red light: a hushed music box and a soft clock. Freeze, but smile.
  wolfRed: {
    bpm: 88,
    voices: [
      { inst: 'bell', res: 8, gain: 1.1, seq: 'E6 . C6 . G5 . C6 . | D6 . B5 . G5 . . .' },
      { inst: 'wood', res: 16, gain: 0.5, seq: 'x.......o.......' },
      { inst: 'pad', res: 1, gain: 0.6, seq: 'C4+E4+G4 | G3+B3+D4' },
      { inst: 'bass', res: 4, gain: 0.6, seq: 'C3 - - - | G2 - - -' },
    ],
  },
  // Dreamy major-7th music box while the flock wanders the lottery pen.
  pen: {
    bpm: 100,
    voices: [
      { inst: 'bell', res: 8, gain: 0.8, seq: arp(['C5+E5+G5+B5', 'F4+A4+C5+E5', 'D5+F5+A5+C6', 'G4+B4+D5+F5'],
        [0, 2, 1, 3, 2, 1, 3, 2]) },
      { inst: 'pad', res: 1, gain: 0.7, seq: 'C4+E4+G4 | F3+A3+C4 | D4+F4+A4 | G3+B3+D4' },
      { inst: 'bass', res: 4, gain: 0.8, seq: 'C3 - G2 - | F2 - C3 - | D3 - A2 - | G2 - D3 -' },
      { inst: 'kick', res: 16, gain: 0.5, seq: 'x.......x.......' },
      { inst: 'hat', res: 16, gain: 0.5, seq: '..o...o...o...o.' },
    ],
  },
  // Snare roll that swells for four bars under a horn climbing step by step.
  drumroll: {
    bpm: 240,
    voices: [
      { inst: 'snare', res: 16, seq: `
        4343434343434343 | 5454545454545454 | 6565656565656565 | 8787878787879999` },
      { inst: 'heart', res: 16, seq: 'X...............|................' },
      { inst: 'lead', res: 1, gain: 0.8, seq: 'G4 | A4 | B4 | D5' },
      { inst: 'pad', res: 1, gain: 0.7, seq: 'G3+B3+D4 - - -' },
    ],
  },
  // Bright fanfare for reveals, results and the winners.
  celebrate: {
    bpm: 120,
    voices: [
      { inst: 'lead', res: 8, seq: `
        C5 E5 G5 C6 - G5 C6 - | A5 - F5 A5 C6 . A5 . | G5 A5 G5 D5 B4 D5 G5 . | C6 - - - G5 - C6 . |
        E6 - C6 A5 E5 A5 C6 . | A5 - C6 A5 G5 . F5 . | D5 G5 B5 G5 D6 - B5 . | C6 - - - . . . .` },
      { inst: 'pad', res: 1, gain: 0.8, seq: `
        C4+E4+G4 | F4+A4+C5 | G3+B3+D4 | C4+E4+G4 | A3+C4+E4 | F3+A3+C4 | G3+B3+D4 | C4+E4+G4` },
      { inst: 'bass', res: 8, seq: `
        C3 . C3 G2 C3 . E3 . | F2 . F2 C3 F2 . A2 . | G2 . G2 D3 G2 . B2 . | C3 . C3 G2 C3 . E3 . |
        A2 . A2 E2 A2 . C3 . | F2 . F2 C3 F2 . A2 . | G2 . G2 D3 G2 . B2 . | C3 . G2 . C3 - - .` },
      { inst: 'kick', res: 16, seq: 'x...x...x...x...' },
      { inst: 'snare', res: 16, gain: 0.7, seq: '....x.......x...' },
      { inst: 'clap', res: 16, gain: 0.8, seq: '....x.......x...' },
      { inst: 'hat', res: 16, seq: '..x...x...x...x.' },
    ],
  },
};
export { TRACKS };

// ─── sequencer ───────────────────────────────────────────────────────────────────────────────

interface Ev { freqs: number[]; len: number; vel: number }
interface Lane { inst: Inst; gain: number; len: number; at: Map<number, Ev> }

function lane(v: Voice): Lane {
  const mul = GRID / v.res;
  const at = new Map<number, Ev>();
  if (DRUMS.has(v.inst)) {
    const cs = v.seq.replace(/[\s|]/g, '');
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      const vel = c === 'X' ? 1 : c === 'x' ? 0.75 : c === 'o' ? 0.45 : /[1-9]/.test(c) ? +c / 9 : 0;
      if (vel) at.set(i * mul, { freqs: [], len: mul, vel });
    }
    return { inst: v.inst, gain: v.gain ?? 1, len: cs.length * mul, at };
  }
  const tk = v.seq.split(/[\s|]+/).filter(Boolean);
  for (let i = 0; i < tk.length; i++) {
    if (tk[i] === '.' || tk[i] === '-') continue;
    let h = 1;
    while (tk[i + h] === '-') h++;
    at.set(i * mul, { freqs: tk[i].split('+').map(hz), len: h * mul, vel: 1 });
  }
  return { inst: v.inst, gain: v.gain ?? 1, len: tk.length * mul, at };
}

/** Bar count of each voice of a track (for checks: every voice should be whole bars). */
export const laneBars = (s: Scene) => TRACKS[s].voices.map(v => lane(v).len / GRID);

export class TrackPlayer {
  private lanes: Lane[];
  private stepDur: number;
  private next: number;
  private step = 0;
  stopAt = Infinity;

  constructor(private ctx: BaseAudioContext, private dest: AudioNode, track: Track, start: number) {
    this.lanes = track.voices.map(lane);
    this.stepDur = 60 / track.bpm / 4;
    this.next = start;
  }

  schedule(until: number) {
    // if the clock stalled (tab asleep, context suspended), skip ahead instead of bursting
    const late = this.ctx.currentTime - this.next;
    if (late > 0.1) { const n = Math.ceil(late / this.stepDur); this.step += n; this.next += n * this.stepDur; }
    const end = Math.min(until, this.stopAt);
    while (this.next < end) {
      for (const l of this.lanes) {
        const e = l.at.get(this.step % l.len);
        if (e) play(this.ctx, this.dest, l.inst, e.freqs, this.next, e.len * this.stepDur, e.vel * l.gain);
      }
      this.next += this.stepDur;
      this.step++;
    }
  }
}

// ─── instruments ─────────────────────────────────────────────────────────────────────────────

const noiseBufs = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuf(ctx: BaseAudioContext) {
  let b = noiseBufs.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBufs.set(ctx, b);
  }
  return b;
}

function gainNode(ctx: BaseAudioContext, dest: AudioNode, value = 0) {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(dest);
  return g;
}
function filter(ctx: BaseAudioContext, dest: AudioNode, type: BiquadFilterType, freq: number, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  f.connect(dest);
  return f;
}
function osc(ctx: BaseAudioContext, dest: AudioNode, type: OscillatorType, freq: number, t: number, end: number, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.value = freq; o.detune.value = detune;
  o.connect(dest); o.start(t); o.stop(end);
  return o;
}
function noise(ctx: BaseAudioContext, dest: AudioNode, t: number, dur: number) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf(ctx);
  s.connect(dest);
  s.start(t, Math.random() * 0.5, dur);
}
/** Percussive envelope: instant attack, exponential fall to silence. */
function hit(g: GainNode, t: number, peak: number, decay: number) {
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
}

function play(ctx: BaseAudioContext, out: AudioNode, inst: Inst, freqs: number[], t: number, dur: number, vel: number) {
  switch (inst) {
    case 'lead': { // soft square, lowpassed so it never gets shrill
      const g = gainNode(ctx, filter(ctx, out, 'lowpass', 2600));
      const p = 0.055 * vel, rel = t + dur * 0.9;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p, t + 0.01);
      g.gain.setTargetAtTime(p * 0.6, t + 0.01, 0.08);
      g.gain.setTargetAtTime(0, rel, 0.03);
      for (const f of freqs) { osc(ctx, g, 'square', f, t, rel + 0.25); osc(ctx, g, 'triangle', f, t, rel + 0.25, 7); }
      break;
    }
    case 'pluck': {
      const g = gainNode(ctx, out);
      const decay = Math.min(0.5, dur + 0.1), p = 0.16 * vel;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p, t + 0.004);
      g.gain.setTargetAtTime(0, t + 0.004, decay / 4);
      for (const f of freqs) osc(ctx, g, 'triangle', f, t, t + decay + 0.15);
      break;
    }
    case 'bell': { // sine with a quiet 3rd partial
      const g = gainNode(ctx, out), g3 = gainNode(ctx, g, 0.22);
      const p = 0.12 * vel;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p, t + 0.003);
      g.gain.setTargetAtTime(0, t + 0.003, 0.35);
      for (const f of freqs) { osc(ctx, g, 'sine', f, t, t + 1.8); osc(ctx, g3, 'sine', f * 3, t, t + 1.8); }
      break;
    }
    case 'bass': {
      const g = gainNode(ctx, filter(ctx, out, 'lowpass', 900));
      const sq = gainNode(ctx, g, 0.25);
      const p = 0.22 * vel, rel = t + dur * 0.85;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p, t + 0.006);
      g.gain.setTargetAtTime(p * 0.7, t + 0.006, 0.1);
      g.gain.setTargetAtTime(0, rel, 0.03);
      for (const f of freqs) { osc(ctx, g, 'triangle', f, t, rel + 0.25); osc(ctx, sq, 'square', f, t, rel + 0.25); }
      break;
    }
    case 'pad': { // two detuned saws per note through a dark lowpass, slow in and out
      const g = gainNode(ctx, filter(ctx, out, 'lowpass', 1300, 0.5));
      const p = 0.028 * vel, atk = Math.min(0.4, dur * 0.3);
      g.gain.setValueAtTime(0, t);
      g.gain.setTargetAtTime(p, t, atk / 3);
      g.gain.setTargetAtTime(0, t + dur, 0.18);
      for (const f of freqs) { osc(ctx, g, 'sawtooth', f, t, t + dur + 1.2, -8); osc(ctx, g, 'sawtooth', f, t, t + dur + 1.2, 8); }
      break;
    }
    case 'kick': {
      const g = gainNode(ctx, out);
      const o = osc(ctx, g, 'sine', 150, t, t + 0.35);
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      hit(g, t, 0.5 * vel, 0.3);
      break;
    }
    case 'heart': { // deep thud, also used as a timpani
      const g = gainNode(ctx, filter(ctx, out, 'lowpass', 260));
      const o = osc(ctx, g, 'sine', 90, t, t + 0.45);
      o.frequency.setValueAtTime(90, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.16);
      hit(g, t, 0.6 * vel, 0.4);
      break;
    }
    case 'snare': {
      const g = gainNode(ctx, filter(ctx, out, 'bandpass', 1800, 0.7));
      noise(ctx, g, t, 0.16);
      hit(g, t, 0.22 * vel, 0.14);
      const b = gainNode(ctx, out);
      osc(ctx, b, 'triangle', 185, t, t + 0.1);
      hit(b, t, 0.1 * vel, 0.08);
      break;
    }
    case 'hat': {
      const g = gainNode(ctx, filter(ctx, out, 'highpass', 7000));
      noise(ctx, g, t, 0.05);
      hit(g, t, 0.06 * vel, 0.04);
      break;
    }
    case 'clap': { // three quick bursts, then a short tail
      const g = gainNode(ctx, filter(ctx, out, 'bandpass', 1200, 1));
      noise(ctx, g, t, 0.2);
      const p = 0.22 * vel;
      for (const k of [0, 0.011, 0.022]) {
        g.gain.setValueAtTime(p, t + k);
        g.gain.exponentialRampToValueAtTime(p * 0.1, t + k + 0.01);
      }
      g.gain.setValueAtTime(p * 0.8, t + 0.033);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      break;
    }
    case 'wood': {
      const g = gainNode(ctx, out);
      osc(ctx, g, 'triangle', 950, t, t + 0.08);
      hit(g, t, 0.14 * vel, 0.06);
      break;
    }
  }
}

// ─── engine: one scene at a time, crossfaded ─────────────────────────────────────────────────

const FADE = 0.6;
const LOOKAHEAD = 0.2;

interface Playing { scene: Scene; out: GainNode; player?: TrackPlayer; el?: HTMLAudioElement }

let want: Scene | null = null;
let on = musicPref.get();
let vol = musicVol.get();
let cur: Playing | null = null;
const live = new Set<TrackPlayer>();
let files: Map<Scene, string | null> | null = null;
let probing: Promise<void> | null = null;
let ticker: Worker | number | null = null;

/** Look for /audio/<scene>.mp3. The SPA fallback answers unknown paths with index.html, so only
 *  a real audio content-type counts. */
async function probe() {
  const found = new Map<Scene, string | null>();
  await Promise.all(SCENES.map(async s => {
    const url = `${import.meta.env.BASE_URL}audio/${s}.mp3`;
    try {
      const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      found.set(s, r.ok && (r.headers.get('content-type') ?? '').startsWith('audio/') ? url : null);
    } catch { found.set(s, null); }
  }));
  files = found;
}

function tick() {
  const a = getAudio();
  if (!a) return;
  const until = a.ctx.currentTime + LOOKAHEAD;
  live.forEach(p => p.schedule(until));
}

function ensureTicker() {
  if (ticker !== null) return;
  // a worker keeps ticking even when the browser throttles timers on the page itself
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'], { type: 'text/javascript' })));
    w.onmessage = tick;
    ticker = w;
  } catch {
    ticker = window.setInterval(tick, 25);
  }
}

function applyVolume(a: AudioGraph) {
  a.musicBus.gain.setTargetAtTime(vol ** 1.5, a.ctx.currentTime, 0.08);
}

function start(a: AudioGraph, scene: Scene, t: number): Playing {
  const out = a.ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(1, t + FADE);
  out.connect(a.musicBus);
  const url = files?.get(scene);
  if (url) {
    const el = new Audio(url);
    el.loop = true;
    a.ctx.createMediaElementSource(el).connect(out);
    void el.play().catch(() => {});
    return { scene, out, el };
  }
  const player = new TrackPlayer(a.ctx, out, TRACKS[scene], t);
  live.add(player);
  player.schedule(a.ctx.currentTime + LOOKAHEAD);
  return { scene, out, player };
}

function release(p: Playing, t: number) {
  const g = p.out.gain;
  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
  else { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }
  g.linearRampToValueAtTime(0.0001, t + FADE);
  if (p.player) p.player.stopAt = t + FADE;
  setTimeout(() => {
    if (p.player) live.delete(p.player);
    p.el?.pause();
    p.out.disconnect();
  }, (FADE + 2) * 1000);
}

function sync() {
  const a = getAudio();
  if (!a) return;
  applyVolume(a);
  const target = on ? want : null;
  if ((cur?.scene ?? null) === target) return;
  if (target && !files) { probing ??= probe().then(sync); return; }
  const t = a.ctx.currentTime + 0.05;
  if (cur) release(cur, t);
  cur = target ? start(a, target, t) : null;
  ensureTicker();
}

onAudioReady(sync);

export const music = {
  /** Ask for a scene; it starts once audio is unlocked and music is on. */
  scene(s: Scene | null) { want = s; sync(); },
  enabled: () => on,
  /** The scene actually playing right now (null = silent). */
  nowPlaying: (): Scene | null => cur?.scene ?? null,
  setEnabled(v: boolean) { on = v; musicPref.set(v); sync(); },
  volume: () => vol,
  setVolume(v: number) {
    vol = Math.round(Math.min(1, Math.max(0, v)) * 20) / 20;
    musicVol.set(vol);
    const a = getAudio();
    if (a) applyVolume(a);
    return vol;
  },
};
