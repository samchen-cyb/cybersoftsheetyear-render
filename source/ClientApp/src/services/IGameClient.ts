// Contract between the React front end and the game server (SignalR hub /gamehub).
// The .NET server (Server/Game/Contracts.cs) mirrors these shapes with camelCase JSON.

export type GameId = 'count' | 'quiz' | 'race' | 'shear' | 'wolf' | 'lottery' | 'icecream' | 'circle' | 'duel';
export type Role = 'host' | 'player' | 'admin';
export type ConnectionStatus = 'connecting' | 'online' | 'reconnecting' | 'offline';
export type Unsubscribe = () => void;
export type TagColor = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type Choice = 0 | 1 | 2 | 3;
export type TapGame = 'race' | 'shear' | 'duel';

/** Every game the engine knows, in the order of the default lineup. */
export const GAME_ORDER: GameId[] = ['count', 'quiz', 'icecream', 'race', 'circle', 'shear', 'duel', 'wolf', 'lottery'];

/** One entry in the evening's lineup. The same game may appear more than once (e.g. three prize draws). */
export interface Stage { id: string; game: GameId; title?: string }
export const stageName = (st: Stage) => st.title?.trim() || GAME_NAMES[st.game];
/** The stage the current phase belongs to, with its 1-based number in the lineup. */
export function stageOf(s: Pick<Snapshot, 'stages' | 'current'> | null | undefined): { stage: Stage; no: number; name: string } | null {
  if (!s?.current) return null;
  const i = s.stages.findIndex(x => x.id === s.current);
  return i < 0 ? null : { stage: s.stages[i], no: i + 1, name: stageName(s.stages[i]) };
}

/** Magic-duel teams: odd ear-tag numbers vs even. */
export const DUEL_TEAMS = ['金羊學院', '藍月學院'] as const;
export const duelTeamOf = (tagNo: number): 0 | 1 => (tagNo % 2 === 1 ? 0 : 1);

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
}

// ───────── global phase machine ─────────
export type Phase =
  | { kind: 'lobby' }
  | { kind: 'rules'; game: GameId }
  | { kind: 'countdown'; game: GameId; endsAt: number }
  | { kind: 'playing'; game: GameId }
  | { kind: 'roundResult'; game: GameId; top10: RankRow[] }
  | { kind: 'leaderboard'; top10: RankRow[]; movers: Record<string, number> };

// ───────── per-game public state ─────────
export interface Jump { t: number; speed: 1 | 2 | 3; lane: number }
export interface RaceLane { player: PlayerTag; progress: number; finished: boolean }
export interface WolfRunner { player: PlayerTag; position: number }

export type CountState = {
  game: 'count'; sub: 'flock' | 'answer' | 'reveal'; endsAt?: number; answered: number;
  flock?: { startAt: number; jumps: Jump[] }; // host only — players never receive the answer
  actual?: number; top10?: RankRow[];
};
export type QuizState = {
  game: 'quiz'; sub: 'question' | 'reveal'; index: number; total: number; endsAt?: number; timeLimit: number;
  question?: { text: string; options: [string, string, string, string] }; answered: number;
  reveal?: { correct: Choice; distribution: [number, number, number, number]; top10: RankRow[] };
};
export type RaceState = {
  game: 'race'; sub: 'running'; endsAt: number; goal: number; mode: 'shake' | 'tap';
  lanes: RaceLane[]; finishers: number; participants: number;
};
export type ShearState = {
  game: 'shear'; sub: 'running'; endsAt: number; totalSnips: number; woolPerSheep: number; top10: RankRow[];
};
export type WolfState = {
  game: 'wolf'; sub: 'green' | 'yellow' | 'red'; lightEndsAt: number; round: number;
  alive: number; participants: number; finalistsTarget: number; caught: PlayerTag[]; front: WolfRunner[];
};
export type LotteryState = {
  game: 'lottery'; sub: 'pen' | 'drawing' | 'winner'; prize: string; draw: number;
  pool: 'all' | 'finalists'; excludeWinners: boolean; poolSize: number;
  penPlayers?: PlayerTag[]; // host only
  winners?: PlayerTag[]; revealAt?: number;
};
export type IcecreamState = {
  game: 'icecream'; sub: 'running'; endsAt: number; target: number; top10: RankRow[]; players: number; done: number;
};
export interface CircleBest { player: PlayerTag; score: number; points: number[] }
export type CircleState = {
  game: 'circle'; sub: 'running'; endsAt: number; top10: RankRow[]; best: CircleBest[]; attempts: number;
};
export interface DuelTeam { name: string; members: number; taps: number }
export type DuelState = {
  game: 'duel'; sub: 'running'; endsAt: number; pos: number; teams: [DuelTeam, DuelTeam]; mvp: RankRow[];
};
export type GameState = CountState | QuizState | RaceState | ShearState | WolfState | LotteryState | IcecreamState | CircleState | DuelState;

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
  options: { raceMode: 'shake' | 'tap'; wolfFinalists: number };
  /** host only, lobby only: the 50 most recent arrivals for the sheep wall */
  lobby?: PlayerTag[];
}

export type SelfGame =
  | { game: 'count'; submitted?: number; roundRank?: number; points?: number }
  | { game: 'quiz'; index: number; choice?: Choice; correct?: boolean; points?: number; quizTotal: number }
  | { game: 'race'; progress: number; rank?: number; points?: number }
  | { game: 'shear'; snips: number; rank?: number; points?: number }
  | { game: 'wolf'; participant: boolean; alive: boolean; position: number; caughtReason?: 'moved-on-red' | 'idle' | 'cut'; points?: number }
  | { game: 'lottery'; inPool: boolean; won?: { prize: string } }
  | { game: 'icecream'; amount: number; done: boolean; bust: boolean; rank?: number; points?: number }
  | { game: 'circle'; best?: number; last?: number; tries: number; rank?: number; points?: number }
  | { game: 'duel'; team: 0 | 1; taps: number; won?: boolean; points?: number };

export interface PlayerSelf {
  player: PlayerTag;
  totalScore: number;
  rank: number;
  totalPlayers: number;
  finalist: boolean;
  game?: SelfGame;
}

// ───────── high-frequency patches ─────────
export type LivePatch =
  | { game: 'count' | 'quiz'; answered: number; online: number }
  | { game: 'race'; lanes: RaceLane[]; finishers: number; participants: number }
  | { game: 'shear'; totalSnips: number; top10: RankRow[] }
  | { game: 'wolf'; alive: number; front: WolfRunner[] }
  | { game: 'icecream'; top10: RankRow[]; players: number; done: number }
  | { game: 'circle'; top10: RankRow[]; best: CircleBest[]; attempts: number }
  | { game: 'duel'; pos: number; taps: [number, number]; mvp: RankRow[] };

// ───────── admin ─────────
export interface QuizQuestion { id: string; text: string; options: [string, string, string, string]; answer: Choice }
export interface AdminPlayerRow { player: PlayerTag; totalScore: number; rank: number; online: boolean; finalist: boolean }
export interface LotteryWin { player: PlayerTag; prize: string; at: number }
export interface AdminState {
  players: AdminPlayerRow[];
  quiz: QuizQuestion[];
  winners: LotteryWin[];
  lottery: { prize: string; draw: number; pool: 'all' | 'finalists'; excludeWinners: boolean };
}

export type AdminCommand =
  | { type: 'selectStage'; id: string; options?: { raceMode?: 'shake' | 'tap'; wolfFinalists?: number } }
  | { type: 'stageAdd'; game: GameId; title?: string; after?: string }
  | { type: 'stageUpdate'; id: string; title?: string }
  | { type: 'stageDelete'; id: string }
  | { type: 'stageReorder'; ids: string[] }
  | { type: 'showRules' }
  | { type: 'startCountdown' }
  | { type: 'advance' }
  | { type: 'showRoundResult' }
  | { type: 'showLeaderboard' }
  | { type: 'backToLobby' }
  | { type: 'skipGame'; confirmToken: string }
  | { type: 'forceReset'; scope: 'round' | 'all'; confirmToken: string }
  | { type: 'quizUpsert'; question: QuizQuestion }
  | { type: 'quizDelete'; id: string }
  | { type: 'quizReorder'; ids: string[] }
  | { type: 'quizRestoreDefaults' }
  | { type: 'lotteryConfig'; prize: string; draw: number; pool: 'all' | 'finalists'; excludeWinners: boolean }
  | { type: 'lotteryDraw' }
  | { type: 'playerRemove'; id: string };

export type CommandResult = { ok: true } | { ok: false; error: string };
export const CONFIRM_TOKEN = 'confirmed';

// ───────── server → client events (SignalR method names) ─────────
export interface ServerEvents {
  Snapshot: Snapshot;
  Live: LivePatch;
  Self: PlayerSelf;
  PlayersJoined: PlayerTag[];
  WolfCaught: PlayerTag[];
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
  answerQuiz(index: number, choice: Choice): Promise<CommandResult>;
  /** Accumulates locally; a batcher flushes deltas every ~175 ms. */
  tap(game: TapGame, n?: number): void;
  /** Ice cream: how full the cone is (0–130 %), sent on every release; done locks it in. */
  submitIcecream(amount: number, done: boolean): Promise<CommandResult>;
  /** Circle: one stroke resampled to 64 points, flattened [x0, y0, x1, y1, …] on a 0–1000 grid. */
  submitCircle(points: number[]): Promise<CommandResult>;
  /** Sent only when the value changes. */
  setWolfHold(holding: boolean): void;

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
  AnswerQuiz: 'AnswerQuiz',
  SendTaps: 'SendTaps',
  WolfHold: 'WolfHold',
  SubmitIcecream: 'SubmitIcecream',
  SubmitCircle: 'SubmitCircle',
  AdminLogin: 'AdminLogin',
  AdminCommand: 'AdminCommand',
} as const;

export const GAME_NAMES: Record<GameId, string> = {
  count: '數羊大挑戰',
  quiz: '羊來運轉快問快答',
  race: '羊羊得意賽跑',
  shear: '剪羊毛',
  wolf: '狼來了',
  lottery: '羊圈抽獎',
  icecream: '擠冰淇淋大賽',
  circle: '一筆畫圓圈',
  duel: '魔杖對決',
};
