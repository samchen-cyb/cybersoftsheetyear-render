// One AudioContext for the whole stage, split into two buses so music and effects have their own
// level:  sfxBus ─┐
//         musicBus → duck ─┴→ compressor → master → speakers
// Browsers only start audio after a click or key press, so unlockAudio() must run from a gesture.

export interface AudioGraph { ctx: AudioContext; sfxBus: GainNode; musicBus: GainNode }

let graph: AudioGraph | null = null;
let duckNode: GainNode | null = null;
const readyListeners = new Set<() => void>();

/** The admin console shows /host in an iframe: that copy must stay silent. */
export const isPreviewFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();

export function getAudio(): AudioGraph | null {
  return graph && graph.ctx.state === 'running' ? graph : null;
}

export async function unlockAudio(): Promise<boolean> {
  if (isPreviewFrame) return false;
  try {
    if (!graph) {
      const ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
      comp.attack.value = 0.004; comp.release.value = 0.2;
      const master = ctx.createGain(); master.gain.value = 0.9;
      comp.connect(master).connect(ctx.destination);
      const sfxBus = ctx.createGain();
      const musicBus = ctx.createGain(); musicBus.gain.value = 0;
      duckNode = ctx.createGain();
      sfxBus.connect(comp);
      musicBus.connect(duckNode).connect(comp);
      graph = { ctx, sfxBus, musicBus };
    }
    if (graph.ctx.state !== 'running') await graph.ctx.resume();
  } catch { return false; }
  const ok = graph.ctx.state === 'running';
  if (ok) readyListeners.forEach(f => f());
  return ok;
}

export function onAudioReady(f: () => void): () => void {
  readyListeners.add(f);
  return () => readyListeners.delete(f);
}

/** Pull the music down under a big effect (fanfare, howl) and let it swell back. */
export function duck(depth = 0.3, hold = 1.2) {
  const a = getAudio();
  if (!a || !duckNode) return;
  const t = a.ctx.currentTime;
  const g = duckNode.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.setTargetAtTime(depth, t, 0.04);
  g.setTargetAtTime(1, t + hold, 0.45);
}
