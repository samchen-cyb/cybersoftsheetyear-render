// Contract between the React front end and the game server (SignalR hub /gamehub).
// The .NET server (Server/Game/Contracts.cs) mirrors these shapes with camelCase JSON.

export type GameId = 'count' | 'quiz' | 'herd' | 'flash' | 'race' | 'shear' | 'wolf' | 'lottery' | 'icecream' | 'circle' | 'duel';
export type Role = 'host' | 'player' | 'admin';
export type ConnectionStatus = 'connecting' | 'online' | 'reconnecting' | 'offline';
export type Unsubscribe = () => void;
export type TagColor = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type Choice = 0 | 1 | 2 | 3;
export type TapGame = 'race' | 'shear' | 'duel';

/** Every game the engine knows, in the order of the default lineup. */
export const GAME_ORDER: GameId[] = ['count', 'quiz', 'herd', 'icecream', 'flash', 'race', 'circle', 'shear', 'duel', 'wolf', 'lottery'];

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
  /** the player's work, for games that show it on the results screen:
   *  circle = the stroke [x0, y0, x1, y1, …] on a 0–1000 grid; icecream = the swirl's rings [c0, w0, c1, w1, …] (see ICE_*) */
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
/** Soft-serve swirl: one machine pours a continuous rope, players steer the cone to coil it into rings.
 *  A swirl is its rings bottom-up as [c0, w0, c1, w1, …] (centre and width, cone centre = 0). Once it
 *  falls the player is out; their score is the ring count just before it fell. */
export type IcecreamState = {
  game: 'icecream'; sub: 'running'; swirl: true; endsAt: number; top10: RankRow[]; players: number; fallen: number; highest: number;
};
export type HerdState = {
  game: 'herd'; sub: 'question' | 'reveal'; index: number; total: number; endsAt?: number; timeLimit: number;
  question?: { text: string; options: string[] }; answered: number;
  /** distribution[i] = how many picked option i; majority = the option(s) with the most votes */
  reveal?: { distribution: number[]; majority: number[]; top10: RankRow[] };
};
/** Flash sheep: wait (red, the server keeps the go time secret) → go (green) → between (round results). */
export type FlashState = {
  game: 'flash'; sub: 'wait' | 'go' | 'between'; round: number; total: number; endsAt?: number;
  reacted: number; fouls: number; roundTop?: RankRow[]; top10: RankRow[];
};
export interface CircleBest { player: PlayerTag; score: number; points: number[] }
export type CircleState = {
  game: 'circle'; sub: 'running'; endsAt: number; top10: RankRow[]; best: CircleBest[]; attempts: number;
};
export interface DuelTeam { name: string; members: number; taps: number }
export type DuelState = {
  game: 'duel'; sub: 'running'; endsAt: number; pos: number; teams: [DuelTeam, DuelTeam]; mvp: RankRow[];
};
export type GameState = CountState | QuizState | HerdState | FlashState | RaceState | ShearState | WolfState | LotteryState | IcecreamState | CircleState | DuelState;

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
  | { game: 'icecream'; rings: number[]; fallen: boolean; rank?: number; points?: number }
  | { game: 'herd'; index: number; choice?: number; inHerd?: boolean; points?: number; herdTotal: number }
  /** times[r]: 0 = no tap yet, -1 = false start, otherwise reaction time in ms */
  | { game: 'flash'; round: number; times: number[]; avg?: number; rank?: number; points?: number }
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
  | { game: 'count' | 'quiz' | 'herd'; answered: number; online: number }
  | { game: 'flash'; reacted: number; fouls: number }
  | { game: 'race'; lanes: RaceLane[]; finishers: number; participants: number }
  | { game: 'shear'; totalSnips: number; top10: RankRow[] }
  | { game: 'wolf'; alive: number; front: WolfRunner[] }
  | { game: 'icecream'; top10: RankRow[]; players: number; fallen: number; highest: number }
  | { game: 'circle'; top10: RankRow[]; best: CircleBest[]; attempts: number }
  | { game: 'duel'; pos: number; taps: [number, number]; mvp: RankRow[] };

// ───────── admin ─────────
export interface QuizQuestion { id: string; text: string; options: [string, string, string, string]; answer: Choice }
/** Herd question: 2–4 options, no right answer — the majority wins. */
export interface HerdQuestion { id: string; text: string; options: string[] }
export interface AdminPlayerRow { player: PlayerTag; totalScore: number; rank: number; online: boolean; finalist: boolean }
export interface LotteryWin { player: PlayerTag; prize: string; at: number }
export interface AdminState {
  players: AdminPlayerRow[];
  quiz: QuizQuestion[];
  herd: HerdQuestion[];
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
  | { type: 'startTrial' }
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
  | { type: 'herdUpsert'; question: HerdQuestion }
  | { type: 'herdDelete'; id: string }
  | { type: 'herdReorder'; ids: string[] }
  | { type: 'herdRestoreDefaults' }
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
  answerHerd(index: number, choice: number): Promise<CommandResult>;
  /** Flash: reaction time in ms for this round, or -1 for a tap before the light turned green. */
  submitFlash(round: number, ms: number): Promise<CommandResult>;
  /** Ice cream: the whole swirl (see IcecreamState) after every finished ring; fallen = it just toppled. */
  submitIcecream(rings: number[], fallen: boolean): Promise<CommandResult>;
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
  AnswerHerd: 'AnswerHerd',
  SubmitFlash: 'SubmitFlash',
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
  herd: '羊群心理學',
  flash: '閃電羊反應力',
  race: '羊羊得意賽跑',
  shear: '剪羊毛',
  wolf: '狼來了',
  lottery: '羊圈抽獎',
  icecream: '擠冰淇淋大賽',
  circle: '一筆畫圓圈',
  duel: '魔杖對決',
};

// ───────── soft-serve swirl rules (Server/Game/GameEngine.Fun.cs mirrors these) ─────────
// World units: the cone's rim is 124 wide; y grows upwards from the rim.
/** thickness of the rope the machine pours */
export const ICE_ROPE = 22;
/** how much one ring adds to the height */
export const ICE_RING_H = 18;
/** half-width of the cone's rim, the first ring's support */
export const ICE_RIM = 62;
/** a ring can carry at most this × its width in height above it before it buckles */
export const ICE_ASPECT = 4;
/** rope poured per second */
export const ICE_FLOW = 70;
export const ICE_MAX_RINGS = 60;
/** rope a ring of width w needs: most of one pass across (the rope stretches a little), at least a small coil */
export const iceRopeFor = (w: number) => Math.max(0.8 * (w - ICE_ROPE), ICE_ROPE * 1.2);

/**
 * Whether a swirl (rings as [c0, w0, c1, w1, …]) stands. It falls when the rings above any level lean
 * past that level's edge (the cone rim for the bottom ring), or when a level carries more than
 * ICE_ASPECT × its width of swirl above it: wide at the bottom and narrowing upwards is what stands.
 */
export function iceStands(rings: number[]): boolean { return iceFallReason(rings) === null; }

/** Why a swirl falls: 'lean' (tipped past an edge), 'slender' (a ring too narrow for what is on it), or null. */
export function iceFallReason(rings: number[]): 'lean' | 'slender' | null {
  const n = rings.length / 2;
  // suffix sums so the centre of mass above each level is O(1)
  const sw = new Array<number>(n + 1).fill(0), swc = new Array<number>(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) { sw[i] = sw[i + 1] + rings[2 * i + 1]; swc[i] = swc[i + 1] + rings[2 * i + 1] * rings[2 * i]; }
  for (let k = -1; k < n - 1; k++) {
    const above = k + 1;
    const com = swc[above] / sw[above];
    const c = k < 0 ? 0 : rings[2 * k], half = k < 0 ? ICE_RIM : rings[2 * k + 1] / 2;
    if (Math.abs(com - c) > half) return 'lean';
    if (k >= 0 && (n - 1 - k) * ICE_RING_H > ICE_ASPECT * rings[2 * k + 1]) return 'slender';
  }
  return null;
}

/** Is a practice run (or its results) on screen? */
export const isTrial = (p: Phase | null | undefined) =>
  !!p && (p.kind === 'countdown' || p.kind === 'playing' || p.kind === 'roundResult') && !!p.trial;
