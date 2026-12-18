import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { EyeOff, Minus, Plus, Send, Smartphone, Zap } from 'lucide-react';
import { useGame, useRemaining } from '../../hooks/useGame';
import { requestMotion, useMotionState, useShake } from '../../hooks/useShake';
import { Sheep } from '../../components/svg/Sheep';
import { WolfHead } from '../../components/svg/Wolf';
import { Chains, QuizShape, Scissors, WaxSeal } from '../../components/svg/Props';
import { haptics } from '../../lib/haptics';
import { PaperCard, StatusLight, Ticker, ToyButton } from '../../components/ui';
import { RULES } from '../../lib/rules';
import { GAME_NAMES, isTrial, stageOf, type Choice, type GameId, type PlayerSelf, type Snapshot } from '../../services/IGameClient';
import { CirclePad, DuelPad } from './FunPads';
import { FlashPad, HerdPad } from './PartyPads';
import { SwirlImage } from '../../components/SwirlImage';

// the 3D soft-serve pad brings three.js along: fetched when its rules card is up, not on every phone at the door
const loadIcePad = () => import('./IcecreamPad');
const IcecreamPad = lazy(() => loadIcePad().then(m => ({ default: m.IcecreamPad })));

export default function PlayPage() {
  const { status, snapshot, self, needsJoin } = useGame();

  // lock the page: no pull-to-refresh, no double-tap zoom
  useEffect(() => {
    const h = document.documentElement, b = document.body;
    h.style.overscrollBehavior = 'none'; b.style.overscrollBehavior = 'none'; b.style.background = '#FAF6EE';
    const wake = async () => { try { await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<unknown> } }).wakeLock?.request('screen'); } catch { /* optional */ } };
    document.addEventListener('pointerdown', wake, { once: true });
    const onVis = () => { if (document.visibilityState === 'visible') void wake(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const dead = self?.game?.game === 'wolf' && self.game.participant && !self.game.alive && snapshot?.phase.kind === 'playing';
  return (
    <div className="theme-play no-scroll-page flex flex-col select-none text-on" style={{ background: 'var(--paper-grain), var(--canvas)', filter: dead ? 'grayscale(1)' : undefined }}>
      <TopBar />
      {isTrial(snapshot?.phase) && !needsJoin && (
        <div className="border-b-2 border-line px-4 py-1 text-center text-fs-base font-black" style={{ background: 'var(--c-caution)', color: 'var(--c-ink)' }} role="status">
          試玩局・不計分
        </div>
      )}
      <main className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-3" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
        {needsJoin ? <Join /> : !snapshot || !self ? <Waiting text={status === 'online' ? '正在找回你的羊…' : '連線中…'} /> : <Router snapshot={snapshot} self={self} />}
      </main>
    </div>
  );
}

function TopBar() {
  const { status, self } = useGame();
  return (
    <header className="flex items-center gap-3 border-b-2 border-line bg-surface px-4 pb-2 text-fs-sm font-black" style={{ paddingTop: 'max(8px, env(safe-area-inset-top))' }}>
      <StatusLight status={status} />
      {self && (
        <div className="ml-auto flex items-center gap-2">
          <span className="max-w-[7em] truncate">{self.player.nickname}</span>
          <span className="flex items-center gap-1 rounded-full border-2 border-line bg-gold px-3 py-0.5" style={{ boxShadow: 'var(--shadow-pressed)' }}>
            <Ticker value={self.totalScore} />
            <span className="text-xs">分</span>
            <span className="num-tab text-xs">#{self.rank}</span>
          </span>
        </div>
      )}
    </header>
  );
}

function Waiting({ text }: { text: string }) {
  return <div className="flex flex-1 items-center justify-center text-fs-lg text-on-soft">{text}</div>;
}

// ───────────────────────────────── join ─────────────────────────────────
function Join() {
  const { register } = useGame();
  const [emp, setEmp] = useState('');
  const [nick, setNick] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="flex flex-1 flex-col gap-4" onSubmit={async e => {
      e.preventDefault();
      setBusy(true); setErr('');
      try {
        const r = await register(emp, nick);
        if (!r.ok) setErr(r.error);
      } catch { setErr('連不上伺服器。請確認手機連的是會場 Wi-Fi，再按一次。'); }
      finally { setBusy(false); }
    }}>
      <div className="flex items-end gap-3">
        <Sheep pose="idle" tagColor={1} className="w-28 shrink-0" />
        <h1 className="text-fs-xl font-black leading-tight">喜氣羊羊<br />經貿牧場</h1>
      </div>
      <p className="text-on-soft">輸入員工編號領一隻羊，今晚的每一關都靠牠。</p>
      <Field label="員工編號" value={emp} onChange={setEmp} autoCapitalize="characters" maxLength={20} />
      <Field label="暱稱（大螢幕會顯示）" value={nick} onChange={setNick} maxLength={12} />
      <p className="min-h-6 text-wolf" role="alert">{err}</p>
      <ToyButton tone="gold" type="submit" disabled={busy || !emp.trim() || !nick.trim()} className="mt-auto py-5 text-fs-xl font-black">
        領取我的羊
      </ToyButton>
    </form>
  );
}

function Field({ label, value, onChange, ...rest }: { label: string; value: string; onChange: (v: string) => void; maxLength: number; autoCapitalize?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-fs-sm text-on-soft">{label}</span>
      <input value={value} onChange={e => onChange(e.target.value)} {...rest} required
        className="rounded-[var(--r-card)] border-[3px] border-line bg-surface px-4 py-3 text-fs-lg outline-none focus:bg-surface-2" />
    </label>
  );
}

// ───────────────────────────────── router ─────────────────────────────────
function Router({ snapshot, self }: { snapshot: Snapshot; self: PlayerSelf }) {
  const p = snapshot.phase;
  const key = `${p.kind}:${'game' in p ? p.game : ''}:${snapshot.game && 'index' in snapshot.game ? snapshot.game.index : ''}`;
  let view: ReactNode;
  switch (p.kind) {
    case 'lobby': view = <Lobby self={self} />; break;
    case 'rules': view = <Rules game={p.game} snapshot={snapshot} />; break;
    case 'countdown': view = <Countdown endsAt={p.endsAt} game={p.game} />; break;
    case 'playing': view = <Playing snapshot={snapshot} self={self} />; break;
    case 'roundResult': view = <RoundResult game={p.game} self={self} />; break;
    case 'leaderboard': view = <Standing self={self} />; break;
  }
  return <div key={key} className="flex min-h-0 flex-1 flex-col gap-3" style={{ animation: 'card-in .35s var(--ease-pop)' }}>{view}</div>;
}

/** Name of the current lineup entry ("抽獎：頭獎"), falling back to the game's own name. */
function useStageName(game: GameId) {
  const { snapshot } = useGame();
  const st = stageOf(snapshot);
  return st && st.stage.game === game ? st.name : GAME_NAMES[game];
}

function InfoCard({ children, kraft }: { children: ReactNode; kraft?: boolean }) {
  return <PaperCard kraft={kraft} className="p-4">{children}</PaperCard>;
}

function Lobby({ self }: { self: PlayerSelf }) {
  return (
    <>
      <InfoCard>
        <p className="text-fs-sm text-on-soft">你的羊</p>
        <p className="text-fs-xl font-black">耳標 #{self.player.tagNo}</p>
      </InfoCard>
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <Sheep pose="idle" tagColor={self.player.tagColor} tagNo={self.player.tagNo} className="w-3/4 max-w-72" />
        <p className="text-center text-fs-lg">看大螢幕，等主持人開始</p>
      </div>
    </>
  );
}

function Rules({ game, snapshot }: { game: GameId; snapshot: Snapshot }) {
  useEffect(() => { if (game === 'icecream') void loadIcePad(); }, [game]);
  const motion = useMotionState();
  const shake = game === 'race' && snapshot.options.raceMode === 'shake';
  return (
    <>
      <InfoCard kraft>
        <p className="text-fs-sm">下一關</p>
        <h2 className="text-fs-2xl font-black leading-tight">{useStageName(game)}</h2>
      </InfoCard>
      <p className="text-fs-lg leading-relaxed">{RULES[game].phone}</p>
      <div className="mt-auto">
        {shake && (motion === 'granted' ? (
          <p className="paper p-4 text-center">搖晃偵測已開啟，比賽開始後用力搖。</p>
        ) : motion === 'unknown' ? (
          <ToyButton tone="gold" className="flex w-full items-center justify-center gap-3 py-6 text-fs-xl font-black" onClick={() => void requestMotion()}>
            <Smartphone className="size-8" strokeWidth={2.5} />允許偵測搖晃
          </ToyButton>
        ) : (
          <p className="paper p-4 text-center">這支手機不能偵測搖晃，比賽時會改用狂點加速鍵。</p>
        ))}
      </div>
    </>
  );
}

function Countdown({ endsAt, game }: { endsAt: number; game: GameId }) {
  const ms = useRemaining(endsAt, 50);
  const n = Math.max(1, Math.ceil(ms / 1000));
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2">
      <p className="text-fs-lg">{useStageName(game)}</p>
      <span key={n} className="num-big text-[40vw]" style={{ color: n === 1 ? 'var(--c-wolf)' : 'var(--c-ink)', animation: 'flip-digit .9s var(--ease-pop)' }}>{n}</span>
    </div>
  );
}

function RoundResult({ game, self }: { game: GameId; self: PlayerSelf }) {
  const { snapshot } = useGame();
  const trial = isTrial(snapshot?.phase);
  const g = self.game;
  const pts = g && 'points' in g ? g.points : undefined;
  const rank = g && 'rank' in g ? g.rank : g && 'roundRank' in g ? g.roundRank : undefined;
  const top10 = !!rank && rank <= 10;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="text-fs-lg">{useStageName(game)} {trial ? '試玩結束' : '結束'}</p>
      {g?.game === 'duel' && g.won !== undefined && <p className="text-fs-xl font-black">{g.won ? '你的學院獲勝！' : '這次對方贏了'}</p>}
      {g?.game === 'icecream' && g.bestArt && <SwirlImage art={g.bestArt} className="h-[34dvh] w-full" alt="你最高的一份霜淇淋" />}
      {g?.game === 'icecream' && <p className="text-fs-lg">{g.best ? `最高的一份 ${g.best.toFixed(1)} cm` : '這局沒有完成的作品'}</p>}
      {g?.game === 'flash' && g.avg !== undefined && <p className="text-fs-lg">平均 <span className="num-tab font-black">{g.avg}</span> ms</p>}
      {trial ? (
        <div className="paper w-full p-6" style={{ background: 'var(--c-caution)' }}>
          {rank ? <p className="text-fs-xl font-black">試玩第 {rank} 名</p> : null}
          <p className="text-fs-lg">這一局不計分，等一下正式開始！</p>
        </div>
      ) : top10 ? (
        <div className="paper w-full p-6" style={{ background: 'var(--c-gold)', animation: 'gold-glow 1.6s infinite' }}>
          <p className="text-fs-lg">本局第</p>
          <p className="num-big text-fs-hero">{rank}</p>
          <p className="text-fs-lg">名，+{pts ?? 0} 分</p>
        </div>
      ) : g?.game === 'herd' ? (
        <p className="text-fs-xl font-black">{g.herdTotal ? `跟對羊群 ${g.herdTotal / 20} 題，共 +${g.herdTotal} 分` : '這次都是少數派'}</p>
      ) : (
        <p className="text-fs-xl font-black">{pts ? `+${pts} 分` : '看大螢幕的前 10 名'}</p>
      )}
    </div>
  );
}

function Standing({ self }: { self: PlayerSelf }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <p className="text-fs-lg">累積總分</p>
      <p className="num-big text-fs-hero"><Ticker value={self.totalScore} /></p>
      <p className="text-fs-lg">第 <span className="num-tab">{self.rank}</span> 名，共 {self.totalPlayers} 人</p>
    </div>
  );
}

// ───────────────────────────────── playing ─────────────────────────────────
function Playing({ snapshot, self }: { snapshot: Snapshot; self: PlayerSelf }) {
  const g = snapshot.game;
  if (!g) return <Waiting text="請看大螢幕" />;
  switch (g.game) {
    case 'count': return <CountPad state={g} self={self} />;
    case 'quiz': return <QuizPad state={g} self={self} />;
    case 'race': return <RacePad state={g} self={self} />;
    case 'shear': return <ShearPad self={self} endsAt={g.endsAt} />;
    case 'wolf': return <WolfPad state={g} self={self} />;
    case 'lottery': return <LotteryPad state={g} self={self} />;
    case 'icecream': return (
      <Suspense fallback={<p className="m-auto text-fs-lg">霜淇淋機準備中…</p>}><IcecreamPad state={g} self={self} /></Suspense>
    );
    case 'circle': return <CirclePad state={g} self={self} />;
    case 'duel': return <DuelPad state={g} self={self} />;
    case 'herd': return <HerdPad state={g} self={self} />;
    case 'flash': return <FlashPad state={g} self={self} />;
  }
}

function TimeLeft({ endsAt }: { endsAt?: number }) {
  const ms = useRemaining(endsAt);
  if (!endsAt) return null;
  const s = Math.ceil(ms / 1000);
  return <span className="num-tab" style={{ color: s <= 3 ? 'var(--c-wolf)' : undefined }}>剩 {s} 秒</span>;
}

function CountPad({ state, self }: { state: Extract<Snapshot['game'], { game: 'count' }>; self: PlayerSelf }) {
  const { client } = useGame();
  const [n, setN] = useState(0);
  const [err, setErr] = useState('');
  const mine = self.game?.game === 'count' ? self.game : undefined;
  if (state.sub === 'reveal') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <p className="text-fs-lg">正確答案</p>
        <p className="num-big text-fs-hero">{state.actual}</p>
        <p className="text-fs-lg">{mine?.submitted !== undefined ? `你猜 ${mine.submitted}，差 ${Math.abs(mine.submitted - (state.actual ?? 0))} 隻` : '這一輪你沒有送出'}</p>
        {mine?.roundRank ? <p className="text-fs-xl font-black">第 {mine.roundRank} 名，+{mine.points} 分</p> : null}
      </div>
    );
  }
  const sent = mine?.submitted;
  return (
    <>
      <InfoCard>
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg">{state.sub === 'flock' ? '盯著大螢幕數羊' : sent !== undefined ? '已送出' : '數完了，送出答案'}</span>
          {state.sub === 'answer' && <TimeLeft endsAt={state.endsAt} />}
        </div>
      </InfoCard>
      <div className="flex flex-1 flex-col items-center justify-center">
        <span className="num-big text-[28vw]">{sent ?? n}</span>
        <span className="text-fs-lg">隻</span>
      </div>
      {sent === undefined && (
        <div className="grid h-[45%] grid-cols-[1fr_2fr] gap-3">
          <ToyButton aria-label="減一" className="flex items-center justify-center" onPointerDown={() => { haptics.tap(); setN(x => Math.max(0, x - 1)); }}>
            <Minus className="size-12" strokeWidth={3} />
          </ToyButton>
          {state.sub === 'flock' ? (
            <ToyButton tone="grass" aria-label="加一" className="flex items-center justify-center" onPointerDown={() => { haptics.tap(); setN(x => Math.min(999, x + 1)); }}>
              <Plus className="size-20" strokeWidth={3} />
            </ToyButton>
          ) : (
            <div className="grid grid-rows-2 gap-3">
              <ToyButton tone="grass" aria-label="加一" className="flex items-center justify-center" onPointerDown={() => { haptics.tap(); setN(x => Math.min(999, x + 1)); }}>
                <Plus className="size-12" strokeWidth={3} />
              </ToyButton>
              <ToyButton tone="gold" className="flex items-center justify-center gap-2 text-fs-lg font-black" onClick={async () => {
                const r = await client.submitCount(n);
                setErr(r.ok ? '' : r.error);
              }}>
                <Send className="size-6" strokeWidth={3} />送出 {n} 隻
              </ToyButton>
            </div>
          )}
        </div>
      )}
      {err && <p className="text-wolf" role="alert">{err}</p>}
    </>
  );
}

const OPT_TONE = ['tri', 'dia', 'cir', 'sqr'] as const;

function QuizPad({ state, self }: { state: Extract<Snapshot['game'], { game: 'quiz' }>; self: PlayerSelf }) {
  const { client, snapshot } = useGame();
  const mine = self.game?.game === 'quiz' && self.game.index === state.index ? self.game : undefined;
  const [picked, setPicked] = useState<Choice | null>(null);
  const choice = mine?.choice ?? picked;
  const reveal = state.sub === 'reveal' ? state.reveal : undefined;
  return (
    <>
      <InfoCard>
        <div className="mb-1 flex justify-between text-fs-sm text-on-soft">
          <span>第 {state.index + 1} / {state.total} 題</span>
          {state.sub === 'question' && <TimeLeft endsAt={state.endsAt} />}
        </div>
        <p className="text-fs-lg leading-snug">{state.question?.text}</p>
      </InfoCard>
      {reveal && (
        <p className="text-center text-fs-xl font-black" style={{ color: mine?.correct ? 'var(--c-ink)' : 'var(--c-wolf)' }}>
          {choice == null ? '這題沒有作答' : mine?.correct ? (isTrial(snapshot?.phase) ? '答對了（試玩不計分）' : `答對了，+${mine.points} 分`) : '答錯了'}
        </p>
      )}
      <div className="grid flex-1 grid-cols-2 grid-rows-2 gap-3">
        {([0, 1, 2, 3] as Choice[]).map(i => {
          const dim = reveal ? reveal.correct !== i : choice != null && choice !== i;
          return (
            <ToyButton key={i} tone={OPT_TONE[i]} disabled={choice != null || state.sub !== 'question'} data-pressed={choice === i}
              aria-label={state.question?.options[i]}
              className="flex flex-col items-center justify-center gap-2 p-2 text-fs-base"
              style={{ opacity: dim ? 0.3 : 1, outline: reveal?.correct === i ? '4px solid var(--c-ink)' : undefined }}
              onClick={async () => {
                haptics.tap();
                setPicked(i);
                const r = await client.answerQuiz(state.index, i);
                if (!r.ok) setPicked(null);
              }}>
              <QuizShape kind={i} className="size-14" mono />
              <span className="line-clamp-2 text-center leading-tight">{state.question?.options[i]}</span>
            </ToyButton>
          );
        })}
      </div>
    </>
  );
}

function RacePad({ state, self }: { state: Extract<Snapshot['game'], { game: 'race' }>; self: PlayerSelf }) {
  const { client } = useGame();
  const motion = useMotionState();
  const shake = state.mode === 'shake' && motion === 'granted';
  const [local, setLocal] = useState(0);
  const lastTap = useRef(0);
  const server = self.game?.game === 'race' ? self.game.progress : 0;
  const count = Math.min(state.goal, Math.max(local, server));
  // only the server says you crossed the line; until then keep the button live
  const finished = server >= state.goal;
  const bump = () => {
    // the tap fallback in shake mode is throttled so tapping can't beat shaking
    const now = performance.now();
    if (state.mode === 'shake' && now - lastTap.current < 200) return;
    lastTap.current = now;
    if (finished) return;
    haptics.tap();
    setLocal(c => c + 1);
    client.tap('race');
  };
  useShake(shake, bump);
  const rank = self.game?.game === 'race' ? self.game.rank : undefined;
  return (
    <>
      <InfoCard>
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg">{finished ? `抵達終點，第 ${rank ?? '-'} 名` : count >= state.goal ? '衝線中，繼續按！' : `目前第 ${rank ?? '-'} 名`}</span>
          <TimeLeft endsAt={state.endsAt} />
        </div>
        <div className="mt-3 h-6 overflow-hidden rounded-full border-[3px] border-line bg-surface-2">
          <div className="h-full bg-gold" style={{ width: `${(count / state.goal) * 100}%`, transition: 'width 120ms' }} />
        </div>
        <p className="num-tab mt-1 text-right">{count} / {state.goal}</p>
      </InfoCard>
      {shake ? (
        <div className="paper flex flex-1 flex-col items-center justify-center gap-3" style={{ background: 'var(--c-grass-3)', color: 'var(--c-paper)' }}>
          <Smartphone className="size-24" strokeWidth={2.5} style={{ animation: 'shake-x .3s infinite' }} />
          <span className="text-fs-2xl font-black">用力搖</span>
          <Sheep pose="run" tagColor={self.player.tagColor} className="w-40" />
        </div>
      ) : (
        <ToyButton tone="grass" className="flex flex-1 flex-col items-center justify-center gap-2" onPointerDown={bump} aria-label="加速">
          <Sheep pose="run" tagColor={self.player.tagColor} className="w-44" />
          <span className="flex items-center gap-2 text-fs-2xl font-black"><Zap className="size-10" strokeWidth={3} />加速</span>
        </ToyButton>
      )}
    </>
  );
}

function ShearPad({ self, endsAt }: { self: PlayerSelf; endsAt: number }) {
  const { client } = useGame();
  const [local, setLocal] = useState(0);
  const [closed, setClosed] = useState(false);
  const server = self.game?.game === 'shear' ? self.game.snips : 0;
  return (
    <>
      <InfoCard>
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg">已剪 <span className="num-tab text-fs-xl font-black">{Math.max(local, server)}</span> 撮</span>
          <TimeLeft endsAt={endsAt} />
        </div>
      </InfoCard>
      <ToyButton tone="paper" aria-label="剪" className="flex flex-1 items-center justify-center"
        onPointerDown={() => { haptics.tap(); setLocal(c => c + 1); setClosed(true); client.tap('shear'); }}
        onPointerUp={() => setClosed(false)} onPointerCancel={() => setClosed(false)} onPointerLeave={() => setClosed(false)}>
        <Scissors open={closed ? 0 : 1} className="w-4/5 max-w-80" />
      </ToyButton>
    </>
  );
}

function WolfPad({ state, self }: { state: Extract<Snapshot['game'], { game: 'wolf' }>; self: PlayerSelf }) {
  const { client } = useGame();
  const mine = self.game?.game === 'wolf' ? self.game : undefined;
  const [holding, setHolding] = useState(false);
  const holdFrom = useRef(0);
  const set = (h: boolean) => { if (h) { haptics.tap(); holdFrom.current = Date.now(); } setHolding(h); client.setWolfHold(h); };
  const light = state.sub;
  // the server only books distance when the finger lifts; show a live estimate while holding
  const [, tick] = useState(0);
  useEffect(() => { if (!holding || light === 'red') return; const t = setInterval(() => tick(x => x + 1), 100); return () => clearInterval(t); }, [holding, light]);
  useEffect(() => { holdFrom.current = Date.now(); }, [mine?.position]);
  // release when the view goes away (e.g. caught, game over)
  useEffect(() => () => client.setWolfHold(false), [client]);
  // a finger already down when the light changes is re-announced (the server may have ignored it earlier)
  useEffect(() => { if (holding) client.setWolfHold(true); }, [state.sub, state.round]);
  useEffect(() => { if (light === 'red') haptics.warn(); }, [light, state.round]);
  const wasAlive = useRef(true);
  useEffect(() => {
    if (mine && !mine.alive && wasAlive.current && mine.participant) haptics.caught();
    wasAlive.current = mine?.alive ?? true;
  }, [mine?.alive]);

  if (!mine?.participant) return <Waiting text="遊戲開始時你不在線上，這一輪先看大螢幕" />;
  if (!mine.alive) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <span className="rounded-full border-2 border-line px-4 py-1 text-fs-base font-black">觀戰模式</span>
        <div className="relative w-64" style={{ animation: 'cage-drop .6s var(--ease-pop)' }}>
          <Sheep caged tagColor={self.player.tagColor} className="w-full" />
          <Chains className="absolute inset-0 h-full w-full" />
        </div>
        <p className="text-fs-2xl font-black">被狼叼走了</p>
        <p className="text-fs-lg text-on-soft">{mine.caughtReason === 'idle' ? '這一輪沒有前進，睡著了' : mine.caughtReason === 'cut' ? '撐到最後，但走得不夠遠' : '紅燈時還按著'}</p>
        <p className="text-fs-base text-on-soft">看大螢幕，幫還在場上的同事加油</p>
      </div>
    );
  }
  const safe = !holding;
  const bg = light === 'red' ? (holding ? 'var(--c-wolf)' : 'var(--surface)') : light === 'yellow' ? 'var(--c-caution)' : 'var(--c-grass-3)';
  const fg = light === 'yellow' || (light === 'red' && !holding) ? 'var(--c-ink)' : 'var(--c-paper)';
  const label = light === 'red' ? (holding ? '放開！' : '潛行隱身中') : holding ? (light === 'yellow' ? '小心，快放開' : '前進中') : '按住前進';
  return (
    <>
      {/* red light: blood-red edge that breathes slowly (no flashing) */}
      {light !== 'green' && (
        <div className="pointer-events-none fixed inset-0 z-40" aria-hidden
          style={{ boxShadow: light === 'red' ? 'inset 0 0 70px 26px rgba(230,57,70,.75)' : 'inset 0 0 50px 14px rgba(255,183,3,.5)', animation: 'vignette-breathe 2.4s ease-in-out infinite' }} />
      )}
      <InfoCard>
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg">已走 <span className="num-tab font-black">{(mine.position + (holding && light !== 'red' ? (Date.now() - holdFrom.current) / 1000 : 0)).toFixed(1)}</span> 步</span>
          <span>存活 <span className="num-tab">{state.alive}</span> / {state.participants}</span>
        </div>
        <p className="mt-2 flex items-center gap-2 text-fs-base font-black" style={{ color: safe ? 'var(--c-grass-3)' : 'var(--on-soft)' }} role="status">
          {safe ? <><EyeOff className="size-5" strokeWidth={2.5} />潛行隱身中（安全）</> : light === 'red' ? '紅燈！馬上放開' : '前進中，紅燈前要放開'}
        </p>
      </InfoCard>
      <button type="button" className="btn-toy flex flex-1 touch-none flex-col items-center justify-center gap-2"
        data-pressed={holding} style={{ background: bg, color: fg }} aria-label={label}
        onPointerDown={e => { try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic events */ } set(true); }}
        onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onContextMenu={e => e.preventDefault()}>
        <WolfHead view={light === 'green' ? 'back' : light === 'yellow' ? 'side' : 'front'} eyes={light === 'red' ? 'red' : 'open'} className="w-36" />
        <span className="text-fs-2xl font-black">{label}</span>
        {light === 'red' && !holding && <span className="text-fs-base">安全，等綠燈再按</span>}
      </button>
    </>
  );
}

function LotteryPad({ state, self }: { state: Extract<Snapshot['game'], { game: 'lottery' }>; self: PlayerSelf }) {
  const mine = self.game?.game === 'lottery' ? self.game : undefined;
  const won = state.sub === 'winner' && !!mine?.won;
  useEffect(() => { if (won) haptics.win(); }, [won]);
  if (won && mine?.won) {
    // gold card + wax seal so staff can spot winners walking up
    return (
      <div className="flex flex-1 flex-col justify-center">
        <div className="relative flex flex-col items-center gap-2 rounded-[var(--r-card)] border-[3px] p-6 text-center"
          style={{ background: 'var(--paper-grain), var(--c-gold)', color: 'var(--c-ink)', borderColor: 'var(--c-ink)', boxShadow: 'var(--shadow-hard)', animation: 'gold-glow 1.4s infinite, card-in .6s var(--ease-pop)' }}>
          <WaxSeal className="absolute -right-4 -top-6 w-24 rotate-12" />
          <p className="text-fs-lg font-black">恭喜中獎</p>
          <p className="font-display text-fs-2xl" style={{ color: 'var(--seal)' }}>{mine.won.prize}</p>
          <Sheep pose="idle" tagColor={self.player.tagColor} tagNo={self.player.tagNo} className="w-28" />
          <p className="font-black leading-tight" style={{ fontSize: 56 }}>{self.player.nickname}</p>
          <p className="num-tab font-black" style={{ fontSize: 40 }}>{self.player.empNo}</p>
          <p className="mt-2 rounded-full border-[3px] border-ink bg-paper px-5 py-2 text-fs-lg font-black">請上台領獎</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="text-fs-lg">{state.prize}，抽 {state.draw} 名</p>
      {state.sub === 'drawing' ? (
        <>
          <WolfHead view="front" eyes="red" className="w-48" />
          <p className="text-fs-xl font-black">狼衝進羊圈了…</p>
        </>
      ) : (
        <>
          <Sheep pose={mine?.inPool ? 'walk' : 'still'} tagColor={self.player.tagColor} className="w-48" />
          <p className="text-fs-lg">{state.sub === 'winner' ? '這次沒抽中，下一輪再來' : mine?.inPool ? '你的羊在羊圈裡，等狼來挑羊' : '這一輪你不在抽獎名單內'}</p>
        </>
      )}
    </div>
  );
}
