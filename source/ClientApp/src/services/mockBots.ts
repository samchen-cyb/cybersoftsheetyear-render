// Simulated players for mock previews, so the host walls and lanes have life.
import type { GameEngine } from './gameEngine';

const SURNAMES = '陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周';
const GIVEN = ['怡君', '志豪', '雅婷', '家豪', '淑芬', '建宏', '佳穎', '宗翰', '惠雯', '俊傑', '雅雯', '冠廷', '詩涵', '承恩', '欣怡', '柏翰'];

interface Bot { conn: string; id: string; skill: number; batchSeq: number; acc: number; lastSend: number; plan: Map<string, number> }

export class MockBots {
  private bots: Bot[] = [];
  private toJoin = 0;
  private lastJoin = 0;

  constructor(private engine: GameEngine, count: number) {
    this.toJoin = count;
  }

  /** Re-attach bots that were registered by a previous leader tab. */
  adopt() {
    for (const r of this.engine.players.values()) {
      if (!r.tag.empNo.startsWith('BOT')) continue;
      const conn = 'bot:' + r.tag.id;
      this.engine.connect(conn, 'player');
      this.engine.resume(conn, r.token);
      this.bots.push(this.mk(conn, r.tag.id));
      this.toJoin = Math.max(0, this.toJoin - 1);
    }
  }

  private mk(conn: string, id: string): Bot {
    return { conn, id, skill: .55 + Math.random() * .45,
      batchSeq: 0, acc: 0, lastSend: 0, plan: new Map() };
  }

  tick(now: number) {
    const e = this.engine;
    // trickle in, one bot every ~180 ms, only while in the lobby
    if (this.toJoin > 0 && e.phase.kind === 'lobby' && now - this.lastJoin > 180) {
      this.lastJoin = now;
      const n = this.bots.length + 1;
      const name = SURNAMES[n % SURNAMES.length] + GIVEN[(n * 7) % GIVEN.length];
      const res = e.register('BOT' + String(n).padStart(3, '0'), name);
      if (res.ok) {
        const conn = 'bot:' + res.playerId;
        e.connect(conn, 'player');
        const tok = res.token;
        e.resume(conn, tok);
        this.bots.push(this.mk(conn, res.playerId));
      }
      this.toJoin--;
    }
    const g = e.g;
    if (!g || e.phase.kind !== 'playing') { for (const b of this.bots) b.plan.clear(); return; }

    for (const b of this.bots) {
      switch (g.game) {
        case 'count':
          if (g.sub === 'answer' && !g.guesses.has(b.id)) {
            const at = b.plan.get('count') ?? b.plan.set('count', now + 800 + Math.random() * 9000).get('count')!;
            if (now >= at) e.submitCount(b.conn, Math.max(0, g.actual + Math.round((Math.random() - .5) * 12)));
          }
          break;
        case 'race':
        case 'shear': {
          const rate = (g.game === 'race' ? 4.4 : 8.5) * b.skill;
          b.acc += rate * 0.1 * (0.6 + Math.random() * 0.8);
          if (now - b.lastSend >= 180 && b.acc >= 1) {
            const d = Math.floor(b.acc);
            b.acc -= d; b.lastSend = now;
            e.sendTaps(b.conn, g.game, ++b.batchSeq, d);
          }
          break;
        }
        case 'herd': {
          if (g.sub !== 'question' || g.answers.has(b.id)) break;
          const key = 'h' + g.index;
          const at = b.plan.get(key) ?? b.plan.set(key, now + 900 + Math.random() * 5500).get(key)!;
          if (now < at) break;
          // a loose herd: each question has a favourite the bots lean towards
          const n = g.dist.length, fav = (g.index * 7 + 1) % n;
          e.answerHerd(b.conn, g.index, Math.random() < .45 + .2 * b.skill ? fav : Math.floor(Math.random() * n));
          break;
        }
        case 'circle': {
          const key = 'c' + (g.tries.get(b.id) ?? 0);
          if ((g.tries.get(b.id) ?? 0) >= 4) break;
          const at = b.plan.get(key) ?? b.plan.set(key, now + 2500 + Math.random() * 6000).get(key)!;
          if (now < at) break;
          const wob = (1.15 - b.skill) * 60, sq = 1 + (Math.random() - .5) * .5 * (1.2 - b.skill);
          const pts: number[] = [];
          for (let i = 0; i < 64; i++) {
            const t = (i / 63) * 2 * Math.PI * (0.92 + Math.random() * 0.15);
            const rr = 300 + Math.sin(t * 3) * wob + (Math.random() - .5) * wob * .5;
            pts.push(Math.round(500 + rr * Math.cos(t) * sq), Math.round(500 + rr * Math.sin(t)));
          }
          e.submitCircle(b.conn, pts);
          break;
        }
      }
    }
  }
}
