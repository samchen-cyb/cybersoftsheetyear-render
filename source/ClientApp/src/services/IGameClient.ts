// Contract between the React front end and the game server (SignalR hub /gamehub).
// The .NET server (Server/Game/Contracts.cs) mirrors these shapes with camelCase JSON.

export type GameId = 'count' | 'herd' | 'race' | 'circle' | 'shear';
export type Role = 'host' | 'player' | 'admin';
export type ConnectionStatus = 'connecting' | 'online' | 'reconnecting' | 'offline';
export type Unsubscribe = () => void;
export type TagColor = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type Choice = 0 | 1 | 2 | 3;
export type TapGame = 'race' | 'shear';

/** Every game the engine knows, in the order of the default lineup. */
export const GAME_ORDER: GameId[] = ['count', 'herd', 'race', 'circle', 'shear'];

/** One entry in the evening's lineup. The same game may appear more than once. */
export interface Stage {
  id: string; game: GameId; title?: string;
  /** 數羊 only: 1 = sheep running left and right, 2 = golden sheep too */
  level?: CountLevel;
}
export type CountLevel = 1 | 2;
export const levelOf = (st: Stage | null | undefined): CountLevel => st?.level ?? 2;
/** What the audience sees: the custom title, else the stage's default name. */
export const stageName = (st: Stage) => st.title?.trim() || defaultStageName(st);
export const defaultStageName = (st: Pick<Stage, 'game' | 'level'>) =>
  STAGE_NAMES[st.game] + (st.game === 'count' ? (st.level === 1 ? '（一）' : '（二）') : '');
/** What the admin sees next to it: which game it is. */
export const gameLabel = (st: Pick<Stage, 'game' | 'level'>) =>
  GAME_NAMES[st.game] + (st.game === 'count' ? (st.level === 1 ? ' 關卡一' : ' 關卡二') : '');
/** The stage the current phase belongs to, with its 1-based number in the lineup. */
export function stageOf(s: Pick<Snapshot, 'stages' | 'current'> | null | undefined): { stage: Stage; no: number; name: string } | null {
  if (!s?.current) return null;
  const i = s.stages.findIndex(x => x.id === s.current);
  return i < 0 ? null : { stage: s.stages[i], no: i + 1, name: stageName(s.stages[i]) };
}

export interface PlayerTag {
  id: string;
  nickname: string;
  empNo: string;
  tagNo: number;
  tagColor: TagColor;
}

export interface RankRow {
  rank: number;
  player: PlayerTag;
  value: number;
  detail?: string;
  /** the player's circle, shown on the results screen: the stroke [x0, y0, x1, y1, …] on a 0–1000 grid */
  art?: number[];
}

// ───────── global phase machine ─────────
export type Phase =
  | { kind: 'lobby' }
  | { kind: 'rules'; game: GameId }
  /** trial: a practice run — nothing it does counts, and the stage stays unplayed */
  | { kind: 'countdown'; game: GameId; endsAt: number; trial?: boolean }
  | { kind: 'playing'; game: GameId; trial?: boolean }
  | { kind: 'roundResult'; game: GameId; top10: RankRow[]; trial?: boolean }
  | { kind: 'leaderboard'; top10: RankRow[]; movers: Record<string, number> };

// ───────── per-game public state ─────────
/** v is what the sheep is worth: +1 runs right, -1 runs left, +2 is a golden sheep (always runs right). */
export interface Jump { t: number; speed: 1 | 2 | 3; lane: number; v: 1 | -1 | 2 }
/** how many sheep of each kind jumped; the answer is right - left + gold * 2 */
export interface FlockTally { right: number; left: number; gold: number }
export interface RaceLane { player: PlayerTag; progress: number; finished: boolean }

export type CountState = {
  game: 'count'; level: CountLevel; sub: 'flock' | 'answer' | 'reveal'; endsAt?: number; answered: number;
  flock?: { startAt: number; jumps: Jump[] }; // host only — players never receive the answer
  actual?: number; tally?: FlockTally; top10?: RankRow[];
};
export type RaceState = {
  game: 'race'; sub: 'running'; endsAt: number; goal: number;
  lanes: RaceLane[]; finishers: number; participants: number;
};
export type ShearState = {
  game: 'shear'; sub: 'running'; endsAt: number; totalSnips: number; woolPerSheep: number; top10: RankRow[];
};
export type HerdState = {
  game: 'herd'; sub: 'question' | 'reveal'; index: number; total: number; endsAt?: number; timeLimit: number;
  question?: { text: string; options: string[] }; answered: number;
  /** distribution[i] = how many picked option i; majority = the option(s) with the most votes */
  reveal?: { distribution: number[]; majority: number[]; top10: RankRow[] };
};
export interface CircleBest { player: PlayerTag; score: number; points: number[] }
export type CircleState = {
  game: 'circle'; sub: 'running'; endsAt: number; top10: RankRow[]; best: CircleBest[]; attempts: number;
};
export type GameState = CountState | HerdState | RaceState | ShearState | CircleState;

export interface Snapshot {
  seq: number;
  serverTime: number;
  roomCode: string;
  phase: Phase;
  game: GameState | null;
  counts: { registered: number; online: number };
  /** the evening's lineup, in order */
  stages: Stage[];
  /** id of the stage the phase belongs to (absent in the lobby) */
  current?: string;
  /** stage ids already played */
  completed: string[];
  options: { herdPerRound: number };
  /** host only, lobby only: the 50 most recent arrivals for the sheep wall */
  lobby?: PlayerTag[];
}

export type SelfGame =
  | { game: 'count'; submitted?: number; roundRank?: number; points?: number }
  | { game: 'race'; progress: number; rank?: number; points?: number }
  | { game: 'shear'; snips: number; rank?: number; points?: number }
  | { game: 'herd'; index: number; choice?: number; inHerd?: boolean; points?: number; herdTotal: number }
  | { game: 'circle'; best?: number; last?: number; tries: number; rank?: number; points?: number };

export interface PlayerSelf {
  player: PlayerTag;
  totalScore: number;
  rank: number;
  totalPlayers: number;
  game?: SelfGame;
}

// ───────── high-frequency patches ─────────
export type LivePatch =
  | { game: 'count' | 'herd'; answered: number; online: number }
  | { game: 'race'; lanes: RaceLane[]; finishers: number; participants: number }
  | { game: 'shear'; totalSnips: number; top10: RankRow[] }
  | { game: 'circle'; top10: RankRow[]; best: CircleBest[]; attempts: number };

// ───────── admin ─────────
/** Herd question: 2–4 options, no right answer — the majority wins. */
export interface HerdQuestion { id: string; text: string; options: string[] }
export interface AdminPlayerRow { player: PlayerTag; totalScore: number; rank: number; online: boolean }
export interface AdminState {
  players: AdminPlayerRow[];
  herd: HerdQuestion[];
  /** ids already asked in a real round; the next round takes the first unasked ones */
  herdPlayed: string[];
}

export type AdminCommand =
  | { type: 'selectStage'; id: string }
  | { type: 'stageAdd'; game: GameId; level?: CountLevel; title?: string; after?: string }
  | { type: 'stageUpdate'; id: string; title?: string }
  | { type: 'stageDelete'; id: string }
  | { type: 'stageReorder'; ids: string[] }
  | { type: 'showRules' }
  | { type: 'startCountdown' }
  | { type: 'startTrial' }
  | { type: 'advance' }
  | { type: 'showRoundResult' }
  | { type: 'showLeaderboard' }
  | { type: 'backToLobby' }
  | { type: 'skipGame'; confirmToken: string }
  | { type: 'forceReset'; scope: 'round' | 'all'; confirmToken: string }
  | { type: 'herdUpsert'; question: HerdQuestion }
  | { type: 'herdDelete'; id: string }
  | { type: 'herdReorder'; ids: string[] }
  | { type: 'herdRestoreDefaults' }
  | { type: 'herdPerRound'; value: number }
  | { type: 'herdClearPlayed' }
  | { type: 'playerRemove'; id: string };

export type CommandResult = { ok: true } | { ok: false; error: string };
export const CONFIRM_TOKEN = 'confirmed';

// ───────── server → client events (SignalR method names) ─────────
export interface ServerEvents {
  Snapshot: Snapshot;
  Live: LivePatch;
  Self: PlayerSelf;
  PlayersJoined: PlayerTag[];
  AdminState: AdminState;
  Kicked: { reason: 'unbound' | 'reset' };
}

export type RegisterResult = { ok: true; playerId: string; token: string } | { ok: false; error: string };
export type ResumeResult = { ok: true; snapshot: Snapshot; self: PlayerSelf } | { ok: false; error: 'invalid-token' };
export type AdminLoginResult = { ok: true } | { ok: false; error: string; lockedUntil?: number };

export interface IGameClient {
  readonly status: ConnectionStatus;
  /** serverTime - Date.now(), refreshed on every Snapshot. */
  readonly clockOffset: number;
  connect(role: Role): Promise<void>;
  disconnect(): Promise<void>;
  on<E extends keyof ServerEvents>(event: E, handler: (payload: ServerEvents[E]) => void): Unsubscribe;
  onStatus(handler: (s: ConnectionStatus) => void): Unsubscribe;
  /** Snapshot for host/admin after (re)connect. Players use resume(). */
  hello(): Promise<Snapshot>;

  // player
  register(empNo: string, nickname: string): Promise<RegisterResult>;
  resume(token: string): Promise<ResumeResult>;
  submitCount(value: number): Promise<CommandResult>;
  /** Accumulates locally; a batcher flushes deltas every ~175 ms. */
  tap(game: TapGame, n?: number): void;
  answerHerd(index: number, choice: number): Promise<CommandResult>;
  /** Circle: one stroke resampled to 64 points, flattened [x0, y0, x1, y1, …] on a 0–1000 grid. */
  submitCircle(points: number[]): Promise<CommandResult>;

  // admin
  adminLogin(pin: string): Promise<AdminLoginResult>;
  command(cmd: AdminCommand): Promise<CommandResult>;
}

// hub method names (client → server)
export const HubMethods = {
  Hello: 'Hello',
  Register: 'Register',
  Resume: 'Resume',
  SubmitCount: 'SubmitCount',
  AnswerHerd: 'AnswerHerd',
  SendTaps: 'SendTaps',
  SubmitCircle: 'SubmitCircle',
  AdminLogin: 'AdminLogin',
  AdminCommand: 'AdminCommand',
} as const;

export const GAME_NAMES: Record<GameId, string> = {
  count: '數羊大挑戰',
  herd: '羊群心理學',
  race: '羊羊得意賽跑',
  shear: '剪羊毛',
  circle: '一筆畫圓圈',
};

/** Default names on stage and phones; the admin can give any stage a title of its own. */
const STAGE_NAMES: Record<GameId, string> = {
  count: '夢境試煉：羊群召喚術',
  herd: '高級心靈感應',
  race: '咩力全開！魔法衝刺賽',
  circle: '初級魔法陣召喚',
  shear: '羊毛消失術！',
};

/** Is a practice run (or its results) on screen? */
export const isTrial = (p: Phase | null | undefined) =>
  !!p && (p.kind === 'countdown' || p.kind === 'playing' || p.kind === 'roundResult') && !!p.trial;
