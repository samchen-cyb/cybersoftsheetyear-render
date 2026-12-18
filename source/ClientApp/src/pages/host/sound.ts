// Synthesised stage effects (no audio files), played on the effects bus of audio.ts.
import { duck, getAudio, unlockAudio } from './audio';

let enabled = false;

export function soundEnabled() { return enabled && !!getAudio(); }

export async function unlock(): Promise<boolean> {
  enabled = await unlockAudio();
  return enabled;
}

export function mute() { enabled = false; }

function bus() { return enabled ? getAudio() : null; }

function tone(freq: number, dur: number, type: OscillatorType = 'square', gain = 0.15, when = 0, slideTo?: number) {
  const a = bus();
  if (!a) return;
  const { ctx } = a;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.sfxBus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, gain = 0.2, hp = 3000) {
  const a = bus();
  if (!a) return;
  const { ctx } = a;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  f.type = 'highpass'; f.frequency.value = hp; g.gain.value = gain;
  src.buffer = buf;
  src.connect(f).connect(g).connect(a.sfxBus);
  src.start();
}

export const sfx = {
  tick: () => tone(660, 0.08, 'square', 0.12),
  countdown: (n: number) => tone(n <= 1 ? 880 : 520, 0.18, 'square', 0.18),
  go: () => { tone(523, 0.12, 'square', 0.16); tone(784, 0.25, 'square', 0.16, 0.1); },
  join: () => tone(1200, 0.06, 'triangle', 0.08, 0, 1800),
  snip: () => noise(0.05, 0.12, 4000),
  howl: () => { if (bus()) duck(0.35, 1.1); tone(300, 0.5, 'sawtooth', 0.12, 0, 720); tone(720, 0.7, 'sawtooth', 0.1, 0.5, 420); },
  warn: () => { tone(440, 0.12, 'triangle', 0.14); tone(440, 0.12, 'triangle', 0.14, 0.18); },
  fanfare: () => { if (bus()) duck(0.3, 0.9); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'square', 0.14, i * 0.12)); },
  reveal: () => { tone(392, 0.15, 'square', 0.14); tone(523, 0.3, 'square', 0.14, 0.12); },
};
