// Mock client: lets /host, /play and /admin run in separate tabs without the .NET backend.
// One tab becomes the leader (Web Locks) and runs GameEngine; every tab talks over a BroadcastChannel.
import { GameEngine, type EngineSave, type Target } from './gameEngine';
import { MockBots } from './mockBots';
import {
  type AdminCommand, type AdminLoginResult, type Choice, type CommandResult, type ConnectionStatus, type IGameClient, type TapGame,
  type RegisterResult, type ResumeResult, type Role, type ServerEvents, type Snapshot, type Unsubscribe,
} from './IGameClient';
import { TapBatcher } from './tapBatcher';

const CHANNEL = 'yeg-mock-v1';
const LOCK = 'yeg-mock-leader';
const SAVE_KEY = 'yeg-mock-save';
const ADMIN_PIN = (import.meta.env.VITE_ADMIN_PIN as string | undefined) ?? '2027';

type Msg =
  | { t: 'hello'; from: string; role: Role }
  | { t: 'welcome'; to: string }
  | { t: 'ping'; from: string }
  | { t: 'bye'; from: string }
  | { t: 'leader'; id: string }
  | { t: 'call'; from: string; req: number; method: string; args: unknown[] }
  | { t: 'reply'; to: string; req: number; ok: boolean; result?: unknown; error?: string }
  | { t: 'event'; to: string[]; event: keyof ServerEvents; payload: unknown };

/** Runs in exactly one tab at a time. */
class Leader {
  engine: GameEngine;
  private roles = new Map<string, { role: Role; seen: number }>();
  private bots: MockBots;
  private worker: Worker;
  private pinFails = new Map<string, { n: number; until: number }>();

  constructor(private chan: BroadcastChannel, private selfId: string, private deliverLocal: (event: keyof ServerEvents, payload: unknown) => void) {
    this.engine = new GameEngine((to, event, payload) => this.route(to, event, payload));
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) this.engine.load(JSON.parse(raw) as EngineSave);
    } catch { /* fresh start */ }
    this.bots = new MockBots(this.engine, Number(import.meta.env.VITE_MOCK_BOTS ?? 40));
    this.bots.adopt();
    // Worker-driven ticks keep running even when the leader tab is in the background.
    const src = 'setInterval(() => postMessage(0), 100)';
    this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    let lastSave = 0;
    this.worker.onmessage = () => {
      const now = Date.now();
      this.prune(now);
      this.bots.tick(now);
      this.engine.tick();
      if (now - lastSave > 1000) {
        lastSave = now;
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.engine.save()));
      }
    };
    this.chan.postMessage({ t: 'leader', id: selfId } satisfies Msg);
  }

  join(id: string, role: Role) {
    if (!this.roles.has(id)) this.engine.connect(id, role);
    this.roles.set(id, { role, seen: Date.now() });
  }
  seen(id: string) { const r = this.roles.get(id); if (r) r.seen = Date.now(); }
  leave(id: string) { this.roles.delete(id); this.engine.disconnect(id); }
  private prune(now: number) {
    for (const [id, r] of this.roles) if (id !== this.selfId && now - r.seen > 7000) this.leave(id);
  }

  private route(to: Target, event: keyof ServerEvents, payload: unknown) {
    const ids: string[] = [];
    for (const [id, r] of this.roles) {
      if (to === 'host' ? r.role === 'host'
        : to === 'admin' ? r.role === 'admin' && this.engine.isAdmin(id)
        : to === 'players' ? r.role === 'player' && !!this.engine.playerOf(id)
        : this.engine.playerOf(id) === to.player) ids.push(id);
    }
    if (!ids.length) return;
    if (ids.includes(this.selfId)) this.deliverLocal(event, payload);
    const others = ids.filter(i => i !== this.selfId);
    if (others.length) this.chan.postMessage({ t: 'event', to: others, event, payload } satisfies Msg);
  }

  handle(from: string, method: string, args: unknown[]): unknown {
    const e = this.engine;
    this.seen(from);
    switch (method) {
      case 'Hello': return e.snapshot(this.roles.get(from)?.role === 'player' ? 'player' : 'host');
      case 'Register': return e.register(String(args[0] ?? ''), String(args[1] ?? '')) satisfies RegisterResult;
      case 'Resume': {
        const r = e.resume(from, String(args[0] ?? ''));
        return (r ? { ok: true, ...r } : { ok: false, error: 'invalid-token' }) satisfies ResumeResult;
      }
      case 'SubmitCount': return e.submitCount(from, Number(args[0]));
      case 'AnswerQuiz': return e.answerQuiz(from, Number(args[0]), Number(args[1]) as Choice);
      case 'SendTaps': return e.sendTaps(from, args[0] as TapGame, Number(args[1]), Number(args[2]));
      case 'AnswerHerd': return e.answerHerd(from, Number(args[0]), Number(args[1]));
      case 'SubmitFlash': return e.submitFlash(from, Number(args[0]), Number(args[1]));
      case 'SubmitIcecream': return e.submitIcecream(from, Number(args[0]), Number(args[1]), args[2] as number[], Number(args[3]), Number(args[4]));
      case 'SubmitCircle': return e.submitCircle(from, args[0] as number[]);
      case 'WolfHold': e.wolfHold(from, !!args[0]); return null;
      case 'AdminLogin': {
        const f = this.pinFails.get(from) ?? { n: 0, until: 0 };
        if (Date.now() < f.until) return { ok: false, error: '錯誤太多次，請稍後再試', lockedUntil: f.until } satisfies AdminLoginResult;
        if (String(args[0]) !== ADMIN_PIN) {
          f.n++; if (f.n >= 5) { f.until = Date.now() + 60_000; f.n = 0; }
          this.pinFails.set(from, f);
          return { ok: false, error: 'PIN 碼不正確' } satisfies AdminLoginResult;
        }
        this.pinFails.delete(from);
        e.adminLogin(from);
        return { ok: true } satisfies AdminLoginResult;
      }
      case 'AdminCommand':
        if (!e.isAdmin(from)) return { ok: false, error: '請先登入後台' } satisfies CommandResult;
        return e.command(args[0] as AdminCommand);
    }
    throw new Error('Unknown method ' + method);
  }
}

export class MockGameClient implements IGameClient {
  status: ConnectionStatus = 'offline';
  clockOffset = 0; // all tabs share the machine clock
  private id = 'c' + Math.random().toString(36).slice(2, 10);
  private chan: BroadcastChannel | null = null;
  private role: Role = 'player';
  private leader: Leader | null = null;
  private leaderKnown = false;
  private req = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private handlers = new Map<keyof ServerEvents, Set<(p: never) => void>>();
  private statusHandlers = new Set<(s: ConnectionStatus) => void>();
  private batcher = new TapBatcher(async (game, seq, delta) => { await this.call('SendTaps', game, seq, delta); });
  private lastHold: boolean | null = null;
  private timers: ReturnType<typeof setInterval>[] = [];

  async connect(role: Role) {
    if (this.chan) return;
    this.role = role;
    this.setStatus('connecting');
    const chan = new BroadcastChannel(CHANNEL);
    this.chan = chan;
    chan.onmessage = ev => this.onMessage(ev.data as Msg);
    // Leader election: the lock is held for the life of the tab.
    navigator.locks.request(LOCK, () => new Promise<void>(() => {
      this.leader = new Leader(chan, this.id, (event, payload) => this.dispatch(event, payload));
      this.leader.join(this.id, this.role);
      this.markOnline(true);
    }));
    const hello = () => { if (!this.leader) chan.postMessage({ t: 'hello', from: this.id, role } satisfies Msg); };
    hello();
    this.timers.push(setInterval(() => { if (!this.leaderKnown) hello(); }, 1000));
    this.timers.push(setInterval(() => { if (!this.leader) chan.postMessage({ t: 'ping', from: this.id } satisfies Msg); }, 2000));
    addEventListener('pagehide', () => chan.postMessage({ t: 'bye', from: this.id } satisfies Msg));
    await new Promise<void>(res => { const t = setInterval(() => { if (this.leaderKnown) { clearInterval(t); res(); } }, 50); });
  }

  async disconnect() {
    this.timers.forEach(clearInterval);
    this.chan?.postMessage({ t: 'bye', from: this.id } satisfies Msg);
    this.chan?.close();
    this.chan = null;
    this.batcher.dispose();
  }

  private markOnline(isNewLeader: boolean) {
    const wasKnown = this.leaderKnown;
    this.leaderKnown = true;
    if (wasKnown && isNewLeader) { this.setStatus('reconnecting'); this.lastHold = null; }
    this.setStatus('online');
  }

  private onMessage(m: Msg) {
    const L = this.leader;
    switch (m.t) {
      case 'hello': if (L) { L.join(m.from, m.role); this.chan?.postMessage({ t: 'welcome', to: m.from } satisfies Msg); } break;
      case 'ping': L?.seen(m.from); break;
      case 'bye': L?.leave(m.from); break;
      case 'welcome': if (m.to === this.id && !this.leaderKnown) this.markOnline(false); break;
      case 'leader':
        if (m.id !== this.id) {
          this.leaderKnown = false;
          this.chan?.postMessage({ t: 'hello', from: this.id, role: this.role } satisfies Msg);
          // a new leader means a fresh session: pages re-run hello/resume when we come back online
          setTimeout(() => this.markOnline(true), 300);
        }
        break;
      case 'call':
        if (L) {
          let reply: Msg;
          try { reply = { t: 'reply', to: m.from, req: m.req, ok: true, result: L.handle(m.from, m.method, m.args) }; }
          catch (e) { reply = { t: 'reply', to: m.from, req: m.req, ok: false, error: (e as Error).message }; }
          this.chan?.postMessage(reply);
        }
        break;
      case 'reply': {
        if (m.to !== this.id) break;
        const p = this.pending.get(m.req);
        if (!p) break;
        clearTimeout(p.timer);
        this.pending.delete(m.req);
        if (m.ok) p.resolve(m.result); else p.reject(new Error(m.error));
        break;
      }
      case 'event':
        if (m.to.includes(this.id)) this.dispatch(m.event, m.payload);
        break;
    }
  }

  private dispatch(event: keyof ServerEvents, payload: unknown) {
    if (event === 'Snapshot') this.lastHold = null;
    // structured clone keeps local delivery identical to cross-tab delivery
    const p = structuredClone(payload);
    this.handlers.get(event)?.forEach(h => (h as (x: unknown) => void)(p));
  }

  private call<T>(method: string, ...args: unknown[]): Promise<T> {
    if (this.leader) {
      try { return Promise.resolve(structuredClone(this.leader.handle(this.id, method, args)) as T); }
      catch (e) { return Promise.reject(e); }
    }
    const req = ++this.req;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(req); reject(new Error('模擬伺服器沒有回應')); }, 4000);
      this.pending.set(req, { resolve: resolve as (v: unknown) => void, reject, timer });
      this.chan?.postMessage({ t: 'call', from: this.id, req, method, args } satisfies Msg);
    });
  }

  private setStatus(s: ConnectionStatus) {
    this.status = s;
    this.statusHandlers.forEach(h => h(s));
  }

  on<E extends keyof ServerEvents>(event: E, handler: (payload: ServerEvents[E]) => void): Unsubscribe {
    const set = this.handlers.get(event) ?? new Set();
    set.add(handler as (p: never) => void);
    this.handlers.set(event, set);
    return () => set.delete(handler as (p: never) => void);
  }
  onStatus(handler: (s: ConnectionStatus) => void): Unsubscribe {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  hello() { return this.call<Snapshot>('Hello'); }
  register(empNo: string, nickname: string) { return this.call<RegisterResult>('Register', empNo, nickname); }
  resume(token: string) { this.lastHold = null; return this.call<ResumeResult>('Resume', token); }
  submitCount(value: number) { return this.safe('SubmitCount', value); }
  answerQuiz(index: number, choice: Choice) { return this.safe('AnswerQuiz', index, choice); }
  tap(game: TapGame, n = 1) { this.batcher.add(game, n); }
  answerHerd(index: number, choice: number) { return this.safe('AnswerHerd', index, choice); }
  submitFlash(round: number, ms: number) { return this.safe('SubmitFlash', round, ms); }
  submitIcecream(piece: number, from: number, beads: number[], flavor: number, status: 0 | 1 | 2) { return this.safe('SubmitIcecream', piece, from, beads, flavor, status); }
  submitCircle(points: number[]) { return this.safe('SubmitCircle', points); }
  setWolfHold(holding: boolean) {
    if (this.lastHold === holding) return;
    this.lastHold = holding;
    this.call('WolfHold', holding, Date.now()).catch(() => { this.lastHold = null; });
  }
  adminLogin(pin: string) { return this.call<AdminLoginResult>('AdminLogin', pin); }
  command(cmd: AdminCommand) { return this.safe('AdminCommand', cmd); }

  private async safe(method: string, ...args: unknown[]): Promise<CommandResult> {
    try { return await this.call<CommandResult>(method, ...args); }
    catch (e) { return { ok: false, error: (e as Error).message }; }
  }
}

/** Clears the mock's saved session (players, scores) — used by the dev reset link. */
export function clearMockSave() { localStorage.removeItem(SAVE_KEY); }
