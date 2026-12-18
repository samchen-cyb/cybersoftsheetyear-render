// Coalesces high-frequency taps into one delta per game every ~175 ms.
// A failed send puts the delta back so it rides along with the next batch.

import type { TapGame } from './IGameClient';
export type { TapGame };
export type SendTaps = (game: TapGame, batchSeq: number, delta: number) => Promise<void>;

export class TapBatcher {
  private pending: Record<TapGame, number> = { race: 0, shear: 0, duel: 0 };
  private seq = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private inFlight = false;

  constructor(private send: SendTaps, private intervalMs = 175) {}

  add(game: TapGame, n = 1) {
    this.pending[game] += n;
    if (!this.timer) this.timer = setInterval(() => void this.flush(), this.intervalMs);
  }

  async flush() {
    if (this.inFlight) return;
    const games: TapGame[] = ['race', 'shear', 'duel'];
    const work = games.filter(g => this.pending[g] > 0);
    if (work.length === 0) {
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
      return;
    }
    this.inFlight = true;
    try {
      for (const g of work) {
        const delta = this.pending[g];
        this.pending[g] = 0;
        try {
          await this.send(g, ++this.seq, delta);
        } catch {
          this.pending[g] += delta; // retry with the next batch
        }
      }
    } finally {
      this.inFlight = false;
    }
  }

  reset() {
    this.pending = { race: 0, shear: 0, duel: 0 };
  }

  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
