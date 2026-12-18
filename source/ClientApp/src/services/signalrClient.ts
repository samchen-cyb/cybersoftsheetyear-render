import * as signalR from '@microsoft/signalr';
import {
  HubMethods,
  type AdminCommand, type AdminLoginResult, type Choice, type CommandResult, type ConnectionStatus, type IGameClient, type TapGame,
  type RegisterResult, type ResumeResult, type Role, type ServerEvents, type Snapshot, type Unsubscribe,
} from './IGameClient';
import { TapBatcher } from './tapBatcher';

const EVENTS: (keyof ServerEvents)[] = ['Snapshot', 'Live', 'Self', 'PlayersJoined', 'WolfCaught', 'AdminState', 'Kicked'];

/** Production client: talks to the .NET hub at /gamehub and reconnects forever. */
export class SignalRGameClient implements IGameClient {
  status: ConnectionStatus = 'offline';
  clockOffset = 0;
  private conn: signalR.HubConnection | null = null;
  private handlers = new Map<keyof ServerEvents, Set<(p: never) => void>>();
  private statusHandlers = new Set<(s: ConnectionStatus) => void>();
  private batcher = new TapBatcher((game, seq, delta) => this.invoke<void>(HubMethods.SendTaps, game, seq, delta));
  private lastHold: boolean | null = null;
  private wanted = false;

  constructor(private url = '/gamehub') {}

  async connect(role: Role) {
    if (this.conn) return;
    this.wanted = true;
    const conn = new signalR.HubConnectionBuilder()
      .withUrl(`${this.url}?role=${role}`)
      .withAutomaticReconnect({ nextRetryDelayInMilliseconds: ctx => Math.min(8000, 500 + ctx.previousRetryCount * 1000) })
      .configureLogging(signalR.LogLevel.Warning)
      .build();
    conn.serverTimeoutInMilliseconds = 40_000;
    conn.keepAliveIntervalInMilliseconds = 10_000;
    for (const e of EVENTS) {
      conn.on(e, (payload: unknown) => {
        if (e === 'Snapshot') { this.clockOffset = (payload as Snapshot).serverTime - Date.now(); this.lastHold = null; }
        this.handlers.get(e)?.forEach(h => (h as (p: unknown) => void)(payload));
      });
    }
    conn.onreconnecting(() => this.setStatus('reconnecting'));
    conn.onreconnected(() => { this.lastHold = null; this.setStatus('online'); });
    conn.onclose(() => { this.setStatus('offline'); if (this.wanted) setTimeout(() => void this.start(), 2000); });
    this.conn = conn;
    document.addEventListener('visibilitychange', this.onVisible);
    await this.start();
  }

  private onVisible = () => {
    if (document.visibilityState === 'visible' && this.conn?.state === signalR.HubConnectionState.Disconnected) void this.start();
  };

  private async start() {
    const conn = this.conn;
    if (!conn || conn.state !== signalR.HubConnectionState.Disconnected) return;
    this.setStatus('connecting');
    try {
      await conn.start();
      this.setStatus('online');
    } catch {
      this.setStatus('offline');
      if (this.wanted) setTimeout(() => void this.start(), 2500);
    }
  }

  async disconnect() {
    this.wanted = false;
    document.removeEventListener('visibilitychange', this.onVisible);
    this.batcher.dispose();
    await this.conn?.stop();
    this.conn = null;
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

  private async invoke<T>(method: string, ...args: unknown[]): Promise<T> {
    if (!this.conn || this.conn.state !== signalR.HubConnectionState.Connected) throw new Error('尚未連線');
    return this.conn.invoke<T>(method, ...args);
  }

  async hello() {
    const s = await this.invoke<Snapshot>(HubMethods.Hello);
    this.clockOffset = s.serverTime - Date.now();
    return s;
  }

  register(empNo: string, nickname: string) { return this.invoke<RegisterResult>(HubMethods.Register, empNo, nickname); }

  async resume(token: string) {
    const r = await this.invoke<ResumeResult>(HubMethods.Resume, token);
    if (r.ok) this.clockOffset = r.snapshot.serverTime - Date.now();
    this.lastHold = null;
    return r;
  }

  submitCount(value: number) { return this.safe(HubMethods.SubmitCount, value); }
  answerQuiz(index: number, choice: Choice) { return this.safe(HubMethods.AnswerQuiz, index, choice); }

  tap(game: TapGame, n = 1) { this.batcher.add(game, n); }
  answerHerd(index: number, choice: number) { return this.safe(HubMethods.AnswerHerd, index, choice); }
  submitFlash(round: number, ms: number) { return this.safe(HubMethods.SubmitFlash, round, ms); }
  submitIcecream(piece: number, from: number, beads: number[], flavor: number, status: 0 | 1 | 2) { return this.safe(HubMethods.SubmitIcecream, piece, from, beads, flavor, status); }
  submitCircle(points: number[]) { return this.safe(HubMethods.SubmitCircle, points); }

  setWolfHold(holding: boolean) {
    if (this.lastHold === holding) return;
    this.lastHold = holding;
    this.invoke(HubMethods.WolfHold, holding, Date.now()).catch(() => { this.lastHold = null; });
  }

  adminLogin(pin: string) { return this.invoke<AdminLoginResult>(HubMethods.AdminLogin, pin); }
  command(cmd: AdminCommand) { return this.safe(HubMethods.AdminCommand, cmd); }

  private async safe(method: string, ...args: unknown[]): Promise<CommandResult> {
    try { return await this.invoke<CommandResult>(method, ...args); }
    catch { return { ok: false, error: '連線中斷，請稍候再試一次' }; }
  }
}
