// Authoritative game engine used by the mock client (one leader tab runs it).
// Server/Game/GameEngine.cs implements the same rules for production.
import {
  CONFIRM_TOKEN, GAME_ORDER,
  levelOf, type AdminCommand, type CountLevel, type HerdQuestion, type CircleBest, type Stage, type TapGame, type AdminState, type CommandResult, type GameId, type GameState, type FlockTally, type Jump,
  type LivePatch, type Phase, type PlayerSelf, type PlayerTag, type RankRow,
  type RegisterResult, type Role, type SelfGame, type ServerEvents, type Snapshot, type TagColor,
} from './IGameClient';
import { DEFAULT_HERD } from './defaultHerd';
import { circleScore } from '../lib/circleScore';

/** Each game once, 數羊 as two levels: the second adds golden sheep. */
const DEFAULT_STAGES = (): Stage[] => GAME_ORDER.flatMap((g): Stage[] => (g === 'count'
  ? [{ id: 'count', game: g, level: 1 }, { id: 'count2', game: g, level: 2 }] : [{ id: g, game: g }]));
/**
 * Saves from before 數羊 had levels: a single 數羊 stage becomes level 1 followed by a new level 2;
 * with several, the first is level 1 and the others level 2.
 */
function addLevels(stages: Stage[]): Stage[] {
  const old = stages.filter(x => x.game === 'count' && !x.level);
  if (!old.length) return stages;
  const title = old[0].title === '夢境試煉：羊群召喚術' ? undefined : old[0].title; // now the default name, with its level
  old.forEach((x, i) => { x.level = i ? 2 : 1; });
  if (old.length > 1 || stages.some(x => x.id === 'count2')) return stages;
  old[0].title = title && title.slice(0, 17) + '（一）';
  return stages.flatMap(x => (x === old[0] ? [x, { id: 'count2', game: 'count', level: 2, title: title && title.slice(0, 17) + '（二）' } satisfies Stage] : [x]));
}
const HERD_PTS = 20;       // per question, for picking the majority
const HERD_MS = 8_000;
const HERD_PER_ROUND = 8, HERD_PER_ROUND_MAX = 20;
const COUNT_ANSWER_MS = 10_000;
/** practice runs use demo questions so the real ones stay secret */
const DEMO_HERD: HerdQuestion[] = [{ id: 'demo', text: '試玩題：粽子你吃哪一派？', options: ['北部粽', '南部粽'] }];
/** shakes to the finish line; phones report at most 5 a second, so the anti-cheat cap sits just above that */
const RACE_GOAL = 80, RACE_RATE = 6, RACE_MS = 30_000;

export type Target = 'host' | 'admin' | 'players' | { player: string };
export type Emit = <E extends keyof ServerEvents>(to: Target, event: E, payload: ServerEvents[E]) => void;

interface PlayerRec { tag: PlayerTag; token: string; totalScore: number; joinedAt: number }
interface Conn { role: Role; playerId?: string; admin?: boolean }

const COUNTDOWN_MS = 3200;
const RANK_POINTS = (rank: number) => (rank === 1 ? 100 : rank === 2 ? 80 : rank === 3 ? 60 : rank <= 10 ? 40 : 10);
const CROSS_MS: Record<1 | 2 | 3, number> = { 1: 3400, 2: 2500, 3: 1800 };
/** first jump: 0.55 × the slowest crossing (1870 ms) plus a beat, so no sheep appears mid-field */
const FLOCK_LEAD_MS = 2400;

const rnd = (n: number) => Math.floor(Math.random() * n);
/** One 數羊 round: sheep running right (+1), left (-1) and (level 2 only) golden ones (+2) over about 18 s. The running total never drops below 0. */
export function makeFlock(trial: boolean, level: CountLevel): { jumps: Jump[]; actual: number; tally: FlockTally; end: number } {
  const n = trial ? 10 + rnd(3) : 28 + rnd(7); // practice: a short flock
  const left = trial ? 2 + rnd(2) : 6 + rnd(4);
  const gold = level === 1 ? 0 : trial ? 1 + rnd(2) : 3 + rnd(3);
  const vals: Jump['v'][] = Array.from({ length: n }, (_, i) => (i < left ? -1 : i < left + gold ? 2 : 1));
  for (let i = n - 1; i > 0; i--) { const k = rnd(i + 1); [vals[i], vals[k]] = [vals[k], vals[i]]; }
  for (let i = 0, sum = 0; i < n; sum += vals[i++]) {
    if (vals[i] < 0 && sum === 0) { const k = vals.findIndex((v, x) => x > i && v > 0); [vals[i], vals[k]] = [vals[k], vals[i]]; }
  }
  const jumps: Jump[] = [];
  // a jump time is when the sheep is over the fence; it enters at its edge 0.55 × its crossing time
  // earlier, so the first jump waits long enough for even the slowest sheep to walk in from the edge
  let t = FLOCK_LEAD_MS;
  while (jumps.length < n) {
    const burst = 1 + rnd(4);
    const speed = (1 + rnd(3)) as 1 | 2 | 3;
    for (let i = 0; i < burst && jumps.length < n; i++) {
      jumps.push({ t: Math.round(t), speed, lane: rnd(3), v: vals[jumps.length] });
      t += 170 + Math.random() * 230;
    }
    t += 150 + Math.random() * 450;
  }
  // 0.6 × the crossing time after its jump a sheep has left the screen
  const end = Math.round(Math.max(...jumps.map(j => j.t + 0.6 * CROSS_MS[j.speed])));
  return { jumps, actual: vals.reduce((a, v) => a + v, 0), tally: { right: n - left - gold, left, gold }, end };
}

type CountG = { game: 'count'; level: CountLevel; sub: 'flock' | 'answer' | 'reveal'; endsAt?: number; actual: number; tally: FlockTally; jumps: Jump[]; startAt: number;
  guesses: Map<string, { v: number; at: number }>; top10: RankRow[]; mine: Map<string, { rank: number; pts: number }> };
type RaceG = { game: 'race'; goal: number; rate: number; startAt: number; endsAt: number;
  counts: Map<string, number>; raw: Map<string, number>; order: string[]; seqs: Map<string, number>; mine: Map<string, { rank: number; pts: number }> };
type ShearG = { game: 'shear'; startAt: number; endsAt: number; counts: Map<string, number>; raw: Map<string, number>; total: number; woolPerSheep: number;
  rate: number; seqs: Map<string, number>; mine: Map<string, { rank: number; pts: number }> };
type Mine = Map<string, { rank: number; pts: number }>;
type HerdG = { game: 'herd'; questions: HerdQuestion[]; sub: 'question' | 'reveal'; index: number; qStart: number; endsAt?: number;
  answers: Map<string, { c: number; ms: number }>; totals: Map<string, number>; totalMs: Map<string, number>;
  lastPts: Map<string, number>; dist: number[]; majority: number[] };
type CircleG = { game: 'circle'; startAt: number; endsAt: number; attempts: number;
  best: Map<string, { score: number; points: number[]; at: number }>; last: Map<string, number>; tries: Map<string, number>; mine: Mine };
type G = CountG | HerdG | RaceG | ShearG | CircleG;

export interface EngineSave {
  players: PlayerRec[]; herd?: HerdQuestion[]; herdPlayed?: string[]; completed: string[];
  stages?: Stage[]; current?: string | null;
  roomCode: string; options: Snapshot['options']; tagSeq: number;
  phase: Phase; prevRanks: [string, number][];
}

export class GameEngine {
  players = new Map<string, PlayerRec>();
  private byToken = new Map<string, string>();
  private byEmp = new Map<string, string>();
  private conns = new Map<string, Conn>();
  private tagSeq = 0;
  roomCode = 'Y' + String(1000 + Math.floor(Math.random() * 9000));
  phase: Phase = { kind: 'lobby' };
  private seq = 0;
  private completed = new Set<string>();   // stage ids already played
  private stages: Stage[] = DEFAULT_STAGES();
  private current: string | null = null;  // stage the phase belongs to
  herd: HerdQuestion[] = structuredClone(DEFAULT_HERD);
  private herdPlayed = new Set<string>(); // question ids asked in real rounds
  private options: Snapshot['options'] = { herdPerRound: HERD_PER_ROUND };
  g: G | null = null;
  private roundPoints = new Map<string, number>();
  private prevRanks = new Map<string, number>();

  // dirty tracking
  private dSnap = true; private dLive = false; private dAdmin = true; private dSelfAll = false; private dSelfLive = false;
  private dSelf = new Set<string>();
  private joined: PlayerTag[] = [];
  private lastLive = 0; private lastSelfLive = 0; private lastAdmin = 0; private lastJoin = 0;

  constructor(private emit: Emit) {}

  // ═════════════════════════════ connections ═════════════════════════════
  connect(connId: string, role: Role) {
    this.conns.set(connId, { role });
    this.dAdmin = true;
  }
  disconnect(connId: string) {
    const c = this.conns.get(connId);
    this.conns.delete(connId);
    if (c?.playerId) {
      this.dSnap = true; this.dAdmin = true;
    }
  }
  onlineIds(): Set<string> {
    const s = new Set<string>();
    for (const c of this.conns.values()) if (c.playerId) s.add(c.playerId);
    return s;
  }
  playerOf(connId: string) { return this.conns.get(connId)?.playerId; }

  // ═════════════════════════════ player API ═════════════════════════════
  register(empNo: string, nickname: string): RegisterResult {
    empNo = empNo.trim().toUpperCase();
    nickname = nickname.trim();
    if (!/^\S{1,20}$/.test(empNo)) return { ok: false, error: '請輸入員工編號（不能有空白）' };
    if (nickname.length < 1 || nickname.length > 12) return { ok: false, error: '暱稱請在 1～12 個字之間' };
    if (this.byEmp.has(empNo)) return { ok: false, error: '這個員工編號已經進場了。換手機請找工作人員解除綁定' };
    const n = ++this.tagSeq;
    const tag: PlayerTag = { id: rid(10), nickname, empNo, tagNo: n, tagColor: (((n - 1) % 8) + 1) as TagColor };
    const rec: PlayerRec = { tag, token: rid(24), totalScore: 0, joinedAt: Date.now() };
    this.players.set(tag.id, rec);
    this.byToken.set(rec.token, tag.id);
    this.byEmp.set(empNo, tag.id);
    this.joined.push(tag);
    this.dSnap = this.dAdmin = true;
    return { ok: true, playerId: tag.id, token: rec.token };
  }

  resume(connId: string, token: string): { snapshot: Snapshot; self: PlayerSelf } | null {
    const id = this.byToken.get(token);
    if (!id) return null;
    const c = this.conns.get(connId) ?? { role: 'player' as Role };
    c.playerId = id;
    this.conns.set(connId, c);
    this.dSnap = this.dAdmin = true;
    return { snapshot: this.snapshot('player'), self: this.self(id, this.ranks()) };
  }

  submitCount(connId: string, v: number): CommandResult {
    const id = this.playerOf(connId);
    const g = this.g;
    if (!id) return fail('請先進場');
    if (g?.game !== 'count' || g.sub !== 'answer') return fail('現在不能作答');
    if (!Number.isInteger(v) || v < 0 || v > 999) return fail('請輸入 0～999');
    if (g.guesses.has(id)) return fail('已經送出過了');
    g.guesses.set(id, { v, at: Date.now() });
    this.dSelf.add(id); this.dLive = true;
    return ok();
  }

  sendTaps(connId: string, game: TapGame, batchSeq: number, delta: number): CommandResult {
    const id = this.playerOf(connId);
    const g = this.g;
    if (!id || !g || g.game !== game || this.phase.kind !== 'playing') return ok(); // late packets are harmless
    if (!(delta > 0)) return ok();
    const last = g.seqs.get(id) ?? 0;
    if (batchSeq <= last) return ok(); // duplicate resend
    g.seqs.set(id, batchSeq);
    g.raw.set(id, (g.raw.get(id) ?? 0) + Math.min(delta, 60));
    this.credit(g, id, Date.now());
    return ok();
  }

  /**
   * Lets a player's reported taps through, up to the speed cap. Taps over the cap are kept, not dropped,
   * and get through as the cap rises (settleTaps), so a fast tapper's phone and the stage agree.
   */
  private credit(g: RaceG | ShearG, id: string, now: number) {
    const elapsed = Math.max(0, (now - g.startAt) / 1000);
    const cap = Math.floor(elapsed * g.rate) + 5;
    const cur = g.counts.get(id) ?? 0;
    let next = Math.min(g.raw.get(id) ?? 0, cap);
    if (g.game === 'race') next = Math.min(next, g.goal);
    if (next <= cur) return;
    g.counts.set(id, next);
    if (g.game === 'race' && next >= g.goal && !g.order.includes(id)) g.order.push(id);
    if (g.game === 'shear') g.total += next - cur;
    this.dLive = true; this.dSelfLive = true;
  }
  /** Every tick: credit taps that were held back by the cap. */
  private settleTaps(g: RaceG | ShearG, now: number) {
    for (const [id, raw] of g.raw) if (raw > (g.counts.get(id) ?? 0)) this.credit(g, id, now);
  }

  answerHerd(connId: string, index: number, c: number): CommandResult {
    const id = this.playerOf(connId);
    const g = this.g;
    if (!id) return fail('請先進場');
    if (g?.game !== 'herd' || g.sub !== 'question' || g.index !== index) return fail('這題已經結束了');
    if (!Number.isInteger(c) || c < 0 || c >= g.dist.length) return fail('選項不正確');
    if (g.answers.has(id)) return fail('已經選過了');
    g.answers.set(id, { c, ms: Date.now() - g.qStart });
    g.dist[c]++;
    this.dSelf.add(id); this.dLive = true;
    return ok();
  }

  submitCircle(connId: string, points: number[]): CommandResult {
    const id = this.playerOf(connId);
    const g = this.g;
    if (!id) return fail('請先進場');
    if (g?.game !== 'circle' || this.phase.kind !== 'playing') return fail('現在不能畫');
    if (!Array.isArray(points) || points.length < 32 || points.length > 256 || points.length % 2
      || points.some(v => typeof v !== 'number' || !Number.isFinite(v) || v < -500 || v > 1500)) return fail('筆跡格式不正確');
    const tries = (g.tries.get(id) ?? 0) + 1;
    if (tries > 40) return fail('嘗試次數太多了');
    g.tries.set(id, tries); g.attempts++;
    const score = circleScore(points);
    g.last.set(id, score);
    const best = g.best.get(id);
    if (!best || score > best.score) g.best.set(id, { score, points: points.map(Math.round), at: Date.now() });
    this.dSelf.add(id); this.dLive = true;
    return ok();
  }

  // ═════════════════════════════ admin API ═════════════════════════════
  adminLogin(connId: string) {
    const c = this.conns.get(connId) ?? { role: 'admin' as Role };
    c.admin = true;
    this.conns.set(connId, c);
    this.dAdmin = true;
    this.lastAdmin = 0;
  }
  isAdmin(connId: string) { return !!this.conns.get(connId)?.admin; }

  command(cmd: AdminCommand): CommandResult {
    const p = this.phase;
    const busy = p.kind === 'playing' || p.kind === 'countdown';
    const cur = 'game' in p ? p.game : null;
    switch (cmd.type) {
      case 'selectStage': {
        const st = this.stages.find(x => x.id === cmd.id);
        if (!st) return fail('找不到這個關卡，請重新整理');
        if (busy) return fail('目前關卡還在進行，請先結束或跳過');
        return this.enterStage(st);
      }
      case 'stageAdd': {
        if (!GAME_ORDER.includes(cmd.game)) return fail('未知的遊戲');
        if (this.stages.length >= 30) return fail('最多 30 關');
        const st: Stage = { id: `${cmd.game}-${rid(5)}`, game: cmd.game, title: cleanTitle(cmd.title),
          ...(cmd.game === 'count' ? { level: cmd.level === 1 ? 1 : 2 } : {}) };
        const at = this.stages.findIndex(x => x.id === cmd.after);
        this.stages.splice(at < 0 ? this.stages.length : at + 1, 0, st);
        return this.stagesChanged();
      }
      case 'stageUpdate': {
        const st = this.stages.find(x => x.id === cmd.id);
        if (!st) return fail('找不到這個關卡，請重新整理');
        st.title = cleanTitle(cmd.title);
        return this.stagesChanged();
      }
      case 'stageDelete': {
        const i = this.stages.findIndex(x => x.id === cmd.id);
        if (i < 0) return fail('找不到這個關卡，請重新整理');
        if (this.stageLocked(cmd.id)) return fail('這一關正在進行，不能刪除');
        if (this.stages.length <= 1) return fail('至少要保留一關');
        this.stages.splice(i, 1); this.completed.delete(cmd.id);
        if (this.current === cmd.id) this.current = null;
        return this.stagesChanged();
      }
      case 'stageReorder': {
        const map = new Map(this.stages.map(x => [x.id, x]));
        const next = [...new Set(cmd.ids)].map(id => map.get(id)).filter((x): x is Stage => !!x);
        if (next.length !== this.stages.length) return fail('關卡清單不一致，請重新整理');
        const c = this.current;
        if (c && this.stageLocked(c) && next.findIndex(x => x.id === c) !== this.stages.findIndex(x => x.id === c)) return fail('進行中的關卡不能移動');
        this.stages = next;
        return this.stagesChanged();
      }
      case 'showRules':
        if (!cur) return fail('請先選擇關卡');
        if (busy) return fail('關卡進行中');
        return this.setPhase({ kind: 'rules', game: cur });
      case 'startTrial': {
        if (p.kind !== 'rules') return fail('請先顯示規則');
        return this.setPhase({ kind: 'countdown', game: p.game, endsAt: Date.now() + COUNTDOWN_MS, trial: true });
      }
      case 'startCountdown': {
        if (p.kind !== 'rules') return fail('請先顯示規則');
        return this.setPhase({ kind: 'countdown', game: p.game, endsAt: Date.now() + COUNTDOWN_MS });
      }
      case 'advance': return this.advance();
      case 'showRoundResult':
        if (p.kind === 'playing') { this.endGame(); return ok(); }
        return fail('目前沒有進行中的關卡');
      case 'showLeaderboard':
        if (busy) return fail('關卡進行中');
        this.showLeaderboard(); return ok();
      case 'backToLobby':
        if (busy) return fail('關卡進行中');
        this.g = null; this.current = null;
        return this.setPhase({ kind: 'lobby' });
      case 'skipGame': {
        if (cmd.confirmToken !== CONFIRM_TOKEN) return fail('需要二次確認');
        if (!cur) return fail('目前沒有關卡可以跳過');
        this.revertRound();
        if (this.current) this.completed.add(this.current);
        this.g = null;
        this.showLeaderboard();
        return ok();
      }
      case 'forceReset': {
        if (cmd.confirmToken !== CONFIRM_TOKEN) return fail('需要二次確認');
        if (cmd.scope === 'round') {
          if (!cur) return fail('目前沒有關卡');
          this.revertRound();
          this.g = null;
          return this.setPhase({ kind: 'rules', game: cur });
        }
        for (const r of this.players.values()) r.totalScore = 0;
        this.completed.clear(); this.herdPlayed.clear(); this.prevRanks.clear();
        this.roundPoints.clear(); this.g = null; this.current = null;
        this.dSelfAll = true;
        return this.setPhase({ kind: 'lobby' });
      }
      case 'herdUpsert': {
        if (this.g?.game === 'herd' && this.phase.kind === 'playing') return fail('羊群心理學進行中，結束後再編輯');
        const q = cmd.question;
        const opts = q.options.map(o => o.trim()).filter(Boolean).map(o => o.slice(0, 40));
        if (!q.text.trim()) return fail('請填題目');
        if (opts.length < 2 || opts.length > 4) return fail('選項要 2～4 個');
        const clean: HerdQuestion = { id: q.id || rid(8), text: q.text.trim().slice(0, 120), options: opts };
        const i = this.herd.findIndex(x => x.id === clean.id);
        if (i >= 0) this.herd[i] = clean; else this.herd.push(clean);
        this.dAdmin = true; return ok();
      }
      case 'herdDelete':
        if (this.g?.game === 'herd' && this.phase.kind === 'playing') return fail('羊群心理學進行中，結束後再編輯');
        if (this.herd.length <= 1) return fail('至少要保留一題');
        this.herd = this.herd.filter(q => q.id !== cmd.id); this.dAdmin = true; return ok();
      case 'herdReorder': {
        if (this.g?.game === 'herd' && this.phase.kind === 'playing') return fail('羊群心理學進行中，結束後再編輯');
        const map = new Map(this.herd.map(q => [q.id, q]));
        const next = [...new Set(cmd.ids)].map(id => map.get(id)).filter((q): q is HerdQuestion => !!q);
        if (next.length !== this.herd.length) return fail('題目清單不一致，請重新整理');
        this.herd = next; this.dAdmin = true; return ok();
      }
      case 'herdRestoreDefaults':
        if (this.g?.game === 'herd' && this.phase.kind === 'playing') return fail('羊群心理學進行中，結束後再編輯');
        this.herd = structuredClone(DEFAULT_HERD); this.herdPlayed.clear(); this.dAdmin = true; return ok();
      case 'herdPerRound':
        if (!Number.isInteger(cmd.value) || cmd.value < 1 || cmd.value > HERD_PER_ROUND_MAX) return fail(`每局題數要 1～${HERD_PER_ROUND_MAX}`);
        this.options.herdPerRound = cmd.value; this.dSnap = true; return ok();
      case 'herdClearPlayed':
        this.herdPlayed.clear(); this.dAdmin = true; return ok();
      case 'playerRemove': {
        const r = this.players.get(cmd.id);
        if (!r) return fail('找不到玩家');
        this.players.delete(cmd.id); this.byToken.delete(r.token); this.byEmp.delete(r.tag.empNo);
        for (const [cid, c] of this.conns) if (c.playerId === cmd.id) { c.playerId = undefined; this.conns.set(cid, c); }
        this.emit({ player: cmd.id }, 'Kicked', { reason: 'unbound' });
        this.dSnap = this.dAdmin = true; return ok();
      }
    }
  }

  private advance(): CommandResult {
    const p = this.phase;
    const g = this.g;
    switch (p.kind) {
      case 'lobby': {
        const next = this.stages.find(x => !this.completed.has(x.id));
        if (!next) return fail('全部關卡都玩過了');
        return this.enterStage(next);
      }
      case 'rules': return this.command({ type: 'startCountdown' });
      case 'countdown': return fail('倒數中');
      case 'playing':
        if (!g) return fail('狀態錯誤');
        if (g.game === 'count') {
          if (g.sub === 'flock') { this.countToAnswer(); return ok(); }
          if (g.sub === 'answer') { this.countReveal(); return ok(); }
          this.endGame(); return ok();
        }
        if (g.game === 'herd') {
          if (g.sub === 'question') { this.herdReveal(); return ok(); }
          if (g.index + 1 < g.questions.length) { this.herdNext(); return ok(); }
          this.endGame(); return ok();
        }
        this.endGame(); return ok();
      case 'roundResult':
        // after a practice run, back to the same rules card for the real thing
        if (p.trial) { this.g = null; return this.setPhase({ kind: 'rules', game: p.game }); }
        this.showLeaderboard(); return ok();
      case 'leaderboard': {
        const next = this.stages.find(x => !this.completed.has(x.id));
        if (!next) { this.current = null; return this.setPhase({ kind: 'lobby' }); }
        return this.enterStage(next);
      }
    }
  }

  // ═════════════════════════════ stages ═════════════════════════════
  private enterStage(st: Stage): CommandResult {
    this.g = null; this.roundPoints.clear(); this.current = st.id;
    return this.setPhase({ kind: 'rules', game: st.game });
  }
  /** The current stage can't be deleted or moved while its rules, game or results are on screen. */
  private stageLocked(id: string) {
    const k = this.phase.kind;
    return id === this.current && (k === 'rules' || k === 'countdown' || k === 'playing' || k === 'roundResult');
  }
  private stagesChanged(): CommandResult { this.dSnap = this.dAdmin = true; return ok(); }

  // ═════════════════════════════ game lifecycle ═════════════════════════════
  private setPhase(p: Phase): CommandResult {
    this.phase = p;
    this.dSnap = this.dSelfAll = this.dAdmin = true;
    return ok();
  }

  /** true while a practice run (or its results) is on screen */
  private get trial() { const p = this.phase; return (p.kind === 'countdown' || p.kind === 'playing' || p.kind === 'roundResult') && !!p.trial; }

  private startGame(game: GameId) {
    const trial = this.trial;
    const T = trial ? { trial: true as const } : {};
    const now = Date.now();
    this.roundPoints.clear();
    const online = this.onlineIds();
    switch (game) {
      case 'count': {
        const level = levelOf(this.stages.find(x => x.id === this.current));
        const { jumps, actual, tally, end } = makeFlock(trial, level);
        this.g = { game: 'count', level, sub: 'flock', endsAt: now + end + 400, actual, tally, jumps, startAt: now,
          guesses: new Map(), top10: [], mine: new Map() };
        break;
      }
      case 'race':
        this.g = { game: 'race', goal: RACE_GOAL, rate: RACE_RATE, startAt: now,
          endsAt: now + RACE_MS, counts: new Map(), raw: new Map(), order: [], seqs: new Map(), mine: new Map() };
        break;
      case 'shear':
        this.g = { game: 'shear', startAt: now, endsAt: now + 20_000, counts: new Map(), raw: new Map(), total: 0,
          woolPerSheep: Math.max(60, online.size * 16), rate: 15, seqs: new Map(), mine: new Map() };
        break;
      case 'herd':
        this.g = { game: 'herd', questions: structuredClone(trial ? DEMO_HERD : this.herdPick()), sub: 'question', index: -1, qStart: 0, answers: new Map(),
          totals: new Map(), totalMs: new Map(), lastPts: new Map(), dist: [], majority: [] };
        this.herdNext();
        break;
      case 'circle':
        this.g = { game: 'circle', startAt: now, endsAt: now + 30_000, attempts: 0, best: new Map(), last: new Map(), tries: new Map(), mine: new Map() };
        break;
    }
    this.setPhase({ kind: 'playing', game, ...T });
    this.dLive = true;
  }

  /** Ends the running game, awards points and shows the round's top 10. */
  private endGame() {
    const g = this.g;
    if (!g) return;
    let top10: RankRow[] = [];
    const tag = (id: string) => this.players.get(id)?.tag;
    const rows = (ids: string[], val: (id: string) => number, detail?: (id: string) => string | undefined) =>
      ids.slice(0, 10).flatMap((id, i) => { const t = tag(id); return t ? [{ rank: i + 1, player: t, value: val(id), detail: detail?.(id) }] : []; });

    switch (g.game) {
      case 'count':
        if (g.sub !== 'reveal') this.countReveal();
        top10 = g.top10;
        break;
      case 'race': {
        const ids = [...g.order, ...[...g.counts.entries()].filter(([id, c]) => c > 0 && !g.order.includes(id)).sort((a, b) => b[1] - a[1]).map(e => e[0])];
        this.award('race', ids, [...g.counts.keys()].filter(id => (g.counts.get(id) ?? 0) > 0), g.mine);
        top10 = rows(ids, id => g.counts.get(id) ?? 0, id => (g.order.includes(id) ? '抵達終點' : undefined));
        break;
      }
      case 'shear': {
        const ids = [...g.counts.entries()].filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).map(e => e[0]);
        this.award('shear', ids, ids, g.mine);
        top10 = rows(ids, id => g.counts.get(id) ?? 0);
        break;
      }
      case 'circle': {
        const ids = this.circleOrder(g);
        this.award('circle', ids.filter(id => g.best.get(id)!.score > 0), ids, g.mine);
        top10 = this.circleTop(g, true);
        break;
      }
      case 'herd':
        if (g.sub === 'question') this.herdReveal();
        top10 = this.herdTop(g);
        break;
    }
    // a practice run never completes the stage
    if (this.current && !this.trial) this.completed.add(this.current);
    this.setPhase({ kind: 'roundResult', game: g.game, top10, ...(this.trial ? { trial: true } : {}) });
  }

  private award(game: GameId, ordered: string[], participants: string[], mine: Map<string, { rank: number; pts: number }>) {
    mine.clear();
    ordered.slice(0, 10).forEach((id, i) => { mine.set(id, { rank: i + 1, pts: RANK_POINTS(i + 1) }); this.addPoints(id, RANK_POINTS(i + 1)); });
    for (const id of participants) if (!mine.has(id)) { mine.set(id, { rank: 0, pts: 10 }); this.addPoints(id, 10); }
    void game;
  }

  private addPoints(id: string, pts: number) {
    const r = this.players.get(id);
    if (!r || !pts || this.trial) return; // practice runs score nothing
    r.totalScore += pts;
    this.roundPoints.set(id, (this.roundPoints.get(id) ?? 0) + pts);
    this.dSelf.add(id); this.dAdmin = true;
  }

  private revertRound() {
    for (const [id, pts] of this.roundPoints) { const r = this.players.get(id); if (r) r.totalScore -= pts; }
    this.roundPoints.clear();
    this.dSelfAll = true;
  }

  private showLeaderboard() {
    const ranks = this.ranks();
    const movers: Record<string, number> = {};
    for (const [id, r] of ranks) { const prev = this.prevRanks.get(id); if (prev !== undefined && prev !== r) movers[id] = prev - r; }
    const top = [...this.players.values()].sort((a, b) => (ranks.get(a.tag.id)! - ranks.get(b.tag.id)!) || a.joinedAt - b.joinedAt).slice(0, 10);
    this.prevRanks = ranks;
    this.setPhase({ kind: 'leaderboard', movers, top10: top.map(r => ({ rank: ranks.get(r.tag.id)!, player: r.tag, value: r.totalScore })) });
  }

  // ── count
  private countToAnswer() {
    const g = this.g as CountG;
    g.sub = 'answer'; g.endsAt = Date.now() + COUNT_ANSWER_MS;
    this.dSnap = this.dSelfAll = true; this.dLive = true;
  }
  private countReveal() {
    const g = this.g as CountG;
    const ids = [...g.guesses.entries()].sort((a, b) => Math.abs(a[1].v - g.actual) - Math.abs(b[1].v - g.actual) || a[1].at - b[1].at).map(e => e[0]);
    this.award('count', ids, ids, g.mine);
    g.top10 = ids.slice(0, 10).flatMap((id, i) => {
      const t = this.players.get(id)?.tag; const v = g.guesses.get(id)!.v;
      return t ? [{ rank: i + 1, player: t, value: v, detail: `差 ${Math.abs(v - g.actual)}` }] : [];
    });
    g.sub = 'reveal'; g.endsAt = undefined;
    this.dSnap = this.dSelfAll = true;
  }

  // ── herd
  /** The next round's questions: bank order, unasked first; when those run out, start again from the top. */
  private herdPick(): HerdQuestion[] {
    const fresh = this.herd.filter(q => !this.herdPlayed.has(q.id));
    return [...fresh, ...this.herd.filter(q => this.herdPlayed.has(q.id))].slice(0, this.options.herdPerRound);
  }
  private herdNext() {
    const g = this.g as HerdG;
    g.index++;
    if (!this.trial && g.questions[g.index]) {
      if (this.herd.every(q => this.herdPlayed.has(q.id))) this.herdPlayed.clear(); // whole bank asked: new cycle
      this.herdPlayed.add(g.questions[g.index].id); this.dAdmin = true;
    }
    g.sub = 'question'; g.answers.clear(); g.lastPts.clear(); g.majority = [];
    g.dist = new Array<number>(g.questions[g.index]?.options.length ?? 0).fill(0);
    g.qStart = Date.now(); g.endsAt = g.qStart + HERD_MS;
    this.dSnap = this.dSelfAll = true; this.dLive = true;
  }
  private herdReveal() {
    const g = this.g as HerdG;
    const max = g.dist.length ? Math.max(...g.dist) : 0;
    g.majority = max === 0 ? [] : g.dist.flatMap((n, i) => (n === max ? [i] : []));
    for (const [id, a] of g.answers) {
      const pts = g.majority.includes(a.c) ? HERD_PTS : 0;
      g.lastPts.set(id, pts);
      g.totals.set(id, (g.totals.get(id) ?? 0) + pts);
      g.totalMs.set(id, (g.totalMs.get(id) ?? 0) + a.ms);
      this.addPoints(id, pts);
    }
    g.sub = 'reveal'; g.endsAt = undefined;
    this.dSnap = this.dSelfAll = true;
  }
  /** Most majority picks first; ties → the quicker voter. */
  private herdTop(g: HerdG): RankRow[] {
    return [...g.totals.entries()].filter(e => e[1] > 0)
      .sort((a, b) => b[1] - a[1] || (g.totalMs.get(a[0]) ?? 0) - (g.totalMs.get(b[0]) ?? 0)).slice(0, 10)
      .flatMap(([id, v], i) => { const t = this.players.get(id)?.tag; return t ? [{ rank: i + 1, player: t, value: v, detail: `跟對 ${v / HERD_PTS} 題` }] : []; });
  }

  // ── circle
  private circleOrder(g: CircleG): string[] {
    return [...g.best.entries()].sort((a, b) => b[1].score - a[1].score || a[1].at - b[1].at).map(e => e[0]);
  }
  private circleTop(g: CircleG, art = false): RankRow[] {
    return this.circleOrder(g).slice(0, 10).flatMap((id, i) => {
      const t = this.players.get(id)?.tag; const b = g.best.get(id)!;
      return t ? [{ rank: i + 1, player: t, value: b.score, art: art ? [...b.points] : undefined }] : [];
    });
  }
  private circleBest(g: CircleG): CircleBest[] {
    return this.circleOrder(g).slice(0, 3).flatMap(id => {
      const t = this.players.get(id)?.tag; const b = g.best.get(id)!;
      return t ? [{ player: t, score: b.score, points: b.points }] : [];
    });
  }

  // ═════════════════════════════ tick & flush ═════════════════════════════
  tick() {
    const now = Date.now();
    const p = this.phase;
    if (p.kind === 'countdown' && now >= p.endsAt) this.startGame(p.game);
    const g = this.g;
    if (this.phase.kind === 'playing' && g && (g.game === 'race' || g.game === 'shear')) this.settleTaps(g, now);
    if (this.phase.kind === 'playing' && g) {
      const online = this.onlineIds().size;
      switch (g.game) {
        case 'count':
          if (g.sub === 'flock' && now >= (g.endsAt ?? 0)) this.countToAnswer();
          else if (g.sub === 'answer' && (now >= (g.endsAt ?? 0) || (g.guesses.size > 0 && g.guesses.size >= online))) this.countReveal();
          break;
        case 'race':
          if (now >= g.endsAt || (g.order.length > 0 && g.order.length >= Math.min(10, Math.max(1, online)))) this.endGame();
          break;
        case 'shear':
        case 'circle':
          if (now >= g.endsAt) this.endGame();
          break;
        case 'herd':
          if (g.sub === 'question' && (now >= (g.endsAt ?? 0) || (g.answers.size > 0 && g.answers.size >= online))) this.herdReveal();
          break;
      }
    }
    this.flush(now);
  }

  private flush(now: number) {
    if (this.dSnap) {
      this.dSnap = false;
      this.seq++;
      this.emit('host', 'Snapshot', this.snapshot('host'));
      this.emit('admin', 'Snapshot', this.snapshot('host'));
      this.emit('players', 'Snapshot', this.snapshot('player'));
    }
    if (this.dLive && now - this.lastLive >= 100) {
      this.dLive = false; this.lastLive = now;
      const live = this.live();
      if (live) { this.emit('host', 'Live', live); this.emit('admin', 'Live', live); }
    }
    if (this.joined.length && now - this.lastJoin >= 250) {
      this.emit('host', 'PlayersJoined', this.joined.splice(0));
      this.lastJoin = now;
    }

    const selfIds = new Set<string>(this.dSelf);
    if (this.dSelfAll) for (const id of this.onlineIds()) selfIds.add(id);
    if (this.dSelfLive && now - this.lastSelfLive >= 500) {
      this.dSelfLive = false; this.lastSelfLive = now;
      for (const id of this.onlineIds()) selfIds.add(id);
    }
    if (selfIds.size) {
      const ranks = this.ranks();
      const online = this.onlineIds();
      for (const id of selfIds) if (online.has(id) && this.players.has(id)) this.emit({ player: id }, 'Self', this.self(id, ranks));
    }
    this.dSelf.clear(); this.dSelfAll = false;

    if (this.dAdmin && now - this.lastAdmin >= 1000) {
      this.dAdmin = false; this.lastAdmin = now;
      this.emit('admin', 'AdminState', this.adminState());
    }
  }

  // ═════════════════════════════ views ═════════════════════════════
  ranks(): Map<string, number> {
    const arr = [...this.players.values()].sort((a, b) => b.totalScore - a.totalScore || a.joinedAt - b.joinedAt);
    const m = new Map<string, number>();
    let rank = 0, prev = Number.NaN;
    arr.forEach((r, i) => { if (r.totalScore !== prev) { rank = i + 1; prev = r.totalScore; } m.set(r.tag.id, rank); });
    return m;
  }

  snapshot(view: 'host' | 'player'): Snapshot {
    return {
      seq: this.seq, serverTime: Date.now(), roomCode: this.roomCode, phase: view === 'player' ? withoutArt(this.phase) : this.phase,
      game: this.gameState(view), counts: { registered: this.players.size, online: this.onlineIds().size },
      stages: this.stages.map(x => ({ ...x })), current: this.current ?? undefined,
      completed: [...this.completed], options: { ...this.options },
      lobby: view === 'host' && this.phase.kind === 'lobby'
        ? [...this.players.values()].sort((a, b) => b.joinedAt - a.joinedAt).slice(0, 50).map(r => r.tag) : undefined,
    };
  }

  private tagsOf(ids: Iterable<string>): PlayerTag[] {
    const out: PlayerTag[] = [];
    for (const id of ids) { const t = this.players.get(id)?.tag; if (t) out.push(t); }
    return out;
  }

  private raceLanes(g: RaceG) {
    const ids = [...g.order, ...[...g.counts.entries()].filter(([id]) => !g.order.includes(id)).sort((a, b) => b[1] - a[1]).map(e => e[0])].slice(0, 10);
    return this.tagsOf(ids).map(t => ({ player: t, progress: Math.min(1, (g.counts.get(t.id) ?? 0) / g.goal), finished: g.order.includes(t.id) }));
  }
  private shearTop(g: ShearG): RankRow[] {
    return [...g.counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
      .flatMap(([id, v], i) => { const t = this.players.get(id)?.tag; return t ? [{ rank: i + 1, player: t, value: v }] : []; });
  }
  private gameState(view: 'host' | 'player'): GameState | null {
    const g = this.g;
    if (!g) return null;
    const host = view === 'host';
    switch (g.game) {
      case 'count':
        return { game: 'count', level: g.level, sub: g.sub, endsAt: g.endsAt, answered: g.guesses.size,
          flock: host ? { startAt: g.startAt, jumps: g.jumps } : undefined,
          actual: g.sub === 'reveal' ? g.actual : undefined, tally: g.sub === 'reveal' ? g.tally : undefined, top10: g.sub === 'reveal' ? g.top10 : undefined };
      case 'race':
        return { game: 'race', sub: 'running', endsAt: g.endsAt, goal: g.goal, lanes: this.raceLanes(g),
          finishers: g.order.length, participants: [...g.counts.values()].filter(c => c > 0).length };
      case 'shear':
        return { game: 'shear', sub: 'running', endsAt: g.endsAt, totalSnips: g.total, woolPerSheep: g.woolPerSheep, top10: this.shearTop(g) };
      case 'herd': {
        const q = g.questions[g.index];
        return { game: 'herd', sub: g.sub, index: g.index, total: g.questions.length, endsAt: g.endsAt, timeLimit: HERD_MS,
          question: q ? { text: q.text, options: [...q.options] } : undefined, answered: g.answers.size,
          reveal: g.sub === 'reveal' ? { distribution: [...g.dist], majority: [...g.majority], top10: this.herdTop(g) } : undefined };
      }
      case 'circle':
        return { game: 'circle', sub: 'running', endsAt: g.endsAt, top10: this.circleTop(g), best: host ? this.circleBest(g) : [], attempts: g.attempts };
    }
  }

  private live(): LivePatch | null {
    const g = this.g;
    if (!g || this.phase.kind !== 'playing') return null;
    const online = this.onlineIds().size;
    switch (g.game) {
      case 'count': return { game: 'count', answered: g.guesses.size, online };
      case 'race': return { game: 'race', lanes: this.raceLanes(g), finishers: g.order.length, participants: [...g.counts.values()].filter(c => c > 0).length };
      case 'shear': return { game: 'shear', totalSnips: g.total, top10: this.shearTop(g) };
      case 'herd': return { game: 'herd', answered: g.answers.size, online };
      case 'circle': return { game: 'circle', top10: this.circleTop(g), best: this.circleBest(g), attempts: g.attempts };
      default: return null;
    }
  }

  self(id: string, ranks: Map<string, number>): PlayerSelf {
    const r = this.players.get(id)!;
    const g = this.g;
    let game: SelfGame | undefined;
    if (g && (this.phase.kind === 'playing' || this.phase.kind === 'roundResult')) {
      switch (g.game) {
        case 'count': { const m = g.mine.get(id); game = { game: 'count', submitted: g.guesses.get(id)?.v, roundRank: m?.rank, points: m?.pts }; break; }
        case 'race': {
          const m = g.mine.get(id);
          const lanes = [...g.order, ...[...g.counts.entries()].filter(([x]) => !g.order.includes(x)).sort((a, b) => b[1] - a[1]).map(e => e[0])];
          const idx = lanes.indexOf(id);
          game = { game: 'race', progress: g.counts.get(id) ?? 0, rank: m?.rank || (idx >= 0 ? idx + 1 : undefined), points: m?.pts };
          break;
        }
        case 'shear': {
          const m = g.mine.get(id);
          game = { game: 'shear', snips: g.counts.get(id) ?? 0, rank: m?.rank, points: m?.pts };
          break;
        }
        case 'herd': {
          const a = g.answers.get(id);
          game = { game: 'herd', index: g.index, choice: a?.c, inHerd: g.sub === 'reveal' && a ? g.majority.includes(a.c) : undefined,
            points: g.sub === 'reveal' ? g.lastPts.get(id) ?? 0 : undefined, herdTotal: g.totals.get(id) ?? 0 };
          break;
        }
        case 'circle': {
          const m = g.mine.get(id);
          const idx = this.circleOrder(g).indexOf(id);
          game = { game: 'circle', best: g.best.get(id)?.score, last: g.last.get(id), tries: g.tries.get(id) ?? 0,
            rank: m?.rank || (idx >= 0 ? idx + 1 : undefined), points: m?.pts };
          break;
        }
      }
    }
    return { player: r.tag, totalScore: r.totalScore, rank: ranks.get(id) ?? 0, totalPlayers: this.players.size, game };
  }

  adminState(): AdminState {
    const ranks = this.ranks();
    const online = this.onlineIds();
    return {
      players: [...this.players.values()].sort((a, b) => ranks.get(a.tag.id)! - ranks.get(b.tag.id)!)
        .map(r => ({ player: r.tag, totalScore: r.totalScore, rank: ranks.get(r.tag.id)!, online: online.has(r.tag.id) })),
      herd: this.herd, herdPlayed: [...this.herdPlayed],
    };
  }

  // ═════════════════════════════ persistence (mock leader hand-over) ═════════════════════════════
  save(): EngineSave {
    const p = this.phase;
    const phase: Phase = p.kind === 'playing' || p.kind === 'countdown' ? { kind: 'rules', game: p.game } : p;
    return { players: [...this.players.values()], herd: this.herd, herdPlayed: [...this.herdPlayed],
      completed: [...this.completed], stages: this.stages, current: this.current, roomCode: this.roomCode, options: this.options, tagSeq: this.tagSeq,
      phase, prevRanks: [...this.prevRanks] };
  }
  load(s: EngineSave) {
    this.players.clear(); this.byToken.clear(); this.byEmp.clear();
    for (const r of s.players) { this.players.set(r.tag.id, r); this.byToken.set(r.token, r.tag.id); this.byEmp.set(r.tag.empNo, r.tag.id); }
    if (s.herd?.length) this.herd = s.herd;
    this.herdPlayed = new Set(s.herdPlayed ?? []);
    this.stages = addLevels(s.stages?.filter(x => GAME_ORDER.includes(x.game)) ?? []);
    if (!this.stages.length) this.stages = DEFAULT_STAGES();
    const ids = new Set(this.stages.map(x => x.id));
    this.completed = new Set(s.completed.filter(id => ids.has(id)));
    this.current = s.current && this.stages.some(x => x.id === s.current) ? s.current : null;
    this.roomCode = s.roomCode; this.options = { herdPerRound: s.options.herdPerRound ?? HERD_PER_ROUND }; this.tagSeq = s.tagSeq;
    this.phase = 'game' in s.phase && !GAME_ORDER.includes(s.phase.game) ? { kind: 'lobby' } : s.phase; this.prevRanks = new Map(s.prevRanks); this.g = null;
    this.dSnap = this.dAdmin = this.dSelfAll = true;
  }
}

function ok(): CommandResult { return { ok: true }; }
/** Phones never draw the results' artwork, so their copy goes without it. */
function withoutArt(p: Phase): Phase {
  return p.kind === 'roundResult' && p.top10.some(r => r.art) ? { ...p, top10: p.top10.map(({ art: _art, ...r }) => r) } : p;
}
function fail(error: string): CommandResult { return { ok: false, error }; }
function cleanTitle(t?: string) { const v = t?.trim().slice(0, 20); return v || undefined; }
function rid(n: number) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
}
