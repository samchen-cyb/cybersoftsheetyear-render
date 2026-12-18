import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Delete, ExternalLink, GripVertical, Lock, LockKeyhole, Plus, Save, TriangleAlert, Users } from 'lucide-react';
import { useGame } from '../../hooks/useGame';
import { ArmButton, Modal, PaperCard, StatusLight, ToyButton } from '../../components/ui';
import { EarTag, QuizShape } from '../../components/svg/Props';
import { adminPin } from '../../lib/storage';
import {
  CONFIRM_TOKEN, GAME_NAMES, GAME_ORDER, isTrial, stageName, stageOf,
  type AdminCommand, type Choice, type GameId, type HerdQuestion, type QuizQuestion, type Snapshot, type Stage,
} from '../../services/IGameClient';

export default function AdminPage() {
  const { authed } = useGame();
  useEffect(() => { document.body.style.background = '#EFE4CF'; }, []);
  return (
    <div className="theme-admin min-h-dvh text-on" style={{ background: 'var(--canvas)' }}>
      {authed ? <Console /> : <PinLock />}
    </div>
  );
}

// ───────────────────────────── PIN lock ─────────────────────────────
function PinLock() {
  const { login, status } = useGame();
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const submit = async (p: string) => {
    const e = await login(p);
    setErr(e ?? '');
    if (e) setPin('');
  };
  const press = (k: string) => {
    if (k === 'del') return setPin(p => p.slice(0, -1));
    if (k === 'ok') return void submit(pin);
    setPin(p => (p.length < 8 ? p + k : p));
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') press('ok');
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  });
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <PaperCard className="w-full max-w-sm p-6">
        <div className="mb-4 flex items-center gap-3">
          <LockKeyhole className="size-8 text-gold" strokeWidth={2.5} />
          <h1 className="text-2xl font-black">主持人後台</h1>
          <StatusLight status={status} showLabel={false} className="ml-auto" />
        </div>
        <div className="mb-2 flex h-14 items-center justify-center gap-3 rounded-[var(--r-card)] border-2 border-line" style={{ background: 'var(--canvas)' }}>
          {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
            <span key={i} className="size-4 rounded-full border-2" style={{ borderColor: 'var(--foil)', background: i < pin.length ? 'var(--foil)' : 'transparent' }} />
          ))}
        </div>
        <p className="mb-3 min-h-6 text-center font-black" style={{ color: 'var(--c-wolf)' }} role="alert">{err}</p>
        <div className="grid grid-cols-3 gap-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(k => (
            <ToyButton key={k} tone={k === 'ok' ? 'gold' : 'paper'} className="num-tab flex h-16 items-center justify-center text-2xl font-black"
              aria-label={k === 'del' ? '刪除' : k === 'ok' ? '登入' : k} onClick={() => press(k)}>
              {k === 'del' ? <Delete className="size-7" strokeWidth={2.5} /> : k === 'ok' ? '登入' : k}
            </ToyButton>
          ))}
        </div>
      </PaperCard>
    </div>
  );
}

// ───────────────────────────── console ─────────────────────────────
type Run = (cmd: AdminCommand, okText?: string) => Promise<boolean>;

function useCommand() {
  const { client } = useGame();
  const [toast, setToast] = useState<{ text: string; err: boolean } | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.err ? 4000 : 1600); return () => clearTimeout(t); }, [toast]);
  const run: Run = async (cmd, okText = '完成') => {
    const r = await client.command(cmd);
    setToast(r.ok ? { text: okText, err: false } : { text: r.error, err: true });
    return r.ok;
  };
  return { run, toast };
}

function nextAction(s: Snapshot): { label: string; disabled?: boolean } {
  const p = s.phase, g = s.game;
  const nextStage = s.stages.find(x => !s.completed.includes(x.id));
  const next = nextStage ? stageName(nextStage) : null;
  switch (p.kind) {
    case 'lobby': return next ? { label: `開始：${next}` } : { label: '全部關卡都玩過了', disabled: true };
    case 'rules': return p.game === 'lottery' ? { label: '進入羊圈' } : { label: '開始 3-2-1 倒數' };
    case 'countdown': return { label: '倒數中…', disabled: true };
    case 'roundResult': return p.trial ? { label: '試玩結束，回到規則卡' } : { label: '顯示累積總分榜' };
    case 'leaderboard': return next ? { label: `下一關：${next}` } : { label: '回到大廳' };
    case 'playing':
      if (!g) return { label: '…', disabled: true };
      if (g.game === 'count') return { label: g.sub === 'flock' ? '跳到作答' : g.sub === 'answer' ? '公布答案' : '顯示本局 Top 10' };
      if (g.game === 'quiz') return { label: g.sub === 'question' ? '公布答案' : g.index + 1 < g.total ? `下一題（${g.index + 2}/${g.total}）` : '顯示本局 Top 10' };
      if (g.game === 'herd') return { label: g.sub === 'question' ? '公布結果' : g.index + 1 < g.total ? `下一題（${g.index + 2}/${g.total}）` : '顯示本局 Top 10' };
      if (g.game === 'flash') return { label: `提前結束（目前第 ${g.round}/${g.total} 輪），顯示 Top 10` };
      if (g.game === 'lottery') return g.sub === 'drawing' ? { label: '抽獎中…', disabled: true } : { label: g.sub === 'pen' ? '抽獎' : '再抽一輪' };
      return { label: '結束本局，顯示 Top 10' };
  }
}

const STEPS = [
  { kind: 'lobby', label: '大廳' },
  { kind: 'rules', label: '規則卡' },
  { kind: 'countdown', label: '3-2-1 倒數' },
  { kind: 'playing', label: '進行中' },
  { kind: 'roundResult', label: '單局 Top 10' },
  { kind: 'leaderboard', label: '累積總分榜' },
] as const;

const PHASE_LABEL: Record<Snapshot['phase']['kind'], string> = {
  lobby: '大廳', rules: '規則卡', countdown: '倒數', playing: '進行中', roundResult: '單局 Top 10', leaderboard: '累積總分榜',
};

function Console() {
  const { snapshot, status } = useGame();
  const { run, toast } = useCommand();
  const [tab, setTab] = useState<'live' | 'stages' | 'quiz' | 'herd' | 'lottery'>('live');
  if (!snapshot) return <p className="p-8">載入中…</p>;
  const p = snapshot.phase;
  const st = stageOf(snapshot);
  return (
    <div className="pb-16">
      {/* fixed status strip */}
      <header className="sticky top-0 z-30 border-b-2 border-line px-4 py-2" style={{ background: 'rgba(239,228,207,.96)', paddingTop: 'max(8px, env(safe-area-inset-top))' }}>
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-2">
          <StatusLight status={status} className="font-black" />
          <span className="flex items-center gap-2 font-black"><Users className="size-5 text-gold" strokeWidth={2.5} />
            <span className="num-tab text-xl text-gold">{snapshot.counts.online}</span>
            <span className="num-tab text-on-soft">/ {snapshot.counts.registered} 報到</span>
          </span>
          <span className="text-lg font-black">{st ? `第 ${st.no} 關 ${st.name}` : '尚未選關'}<span className="mx-2 text-on-soft">／</span><span className="text-gold">{PHASE_LABEL[p.kind]}{isTrial(p) ? '（試玩）' : ''}</span></span>
          <span className="num-tab text-on-soft">房間 {snapshot.roomCode}</span>
          <ToyButton className="ml-auto flex items-center gap-2 px-4" onClick={() => { adminPin.clear(); location.reload(); }}>
            <Lock className="size-5" strokeWidth={2.5} />鎖定後台
          </ToyButton>
        </div>
        <nav className="mx-auto mt-2 flex max-w-[1400px] gap-2" role="tablist">
          {([['live', '現場主控台'], ['stages', '關卡編排'], ['quiz', '快問快答題庫管理'], ['herd', '羊群心理學題庫'], ['lottery', '抽獎與中獎紀錄']] as const).map(([k, l]) => (
            <ToyButton key={k} role="tab" aria-selected={tab === k} tone={tab === k ? 'gold' : 'paper'} className="px-5" onClick={() => setTab(k)}>{l}</ToyButton>
          ))}
        </nav>
      </header>

      <div className="mx-auto max-w-[1400px] p-4">
        {tab === 'live' && <LiveDesk snapshot={snapshot} run={run} />}
        {tab === 'stages' && <StageEditor snapshot={snapshot} run={run} />}
        {tab === 'quiz' && <QuizTab run={run} locked={snapshot.game?.game === 'quiz'} />}
        {tab === 'herd' && <HerdTab run={run} locked={snapshot.game?.game === 'herd' && snapshot.phase.kind === 'playing'} />}
        {tab === 'lottery' && <LotteryPanel snapshot={snapshot} run={run} />}
      </div>

      {toast && (
        <div className="paper fixed bottom-6 left-1/2 z-50 -translate-x-1/2 px-5 py-3 font-black" role="status"
          style={{ background: toast.err ? 'var(--seal)' : 'var(--surface)', color: toast.err ? 'var(--c-paper)' : undefined, borderColor: toast.err ? 'var(--c-ink)' : 'var(--foil)' }}>{toast.text}</div>
      )}
    </div>
  );
}

function QuizTab({ run, locked }: { run: Run; locked: boolean }) {
  const { admin } = useGame();
  return admin ? <QuizEditor quiz={admin.quiz} run={run} locked={locked} /> : null;
}

// ───────────────────────────── live desk ─────────────────────────────
function LiveDesk({ snapshot, run }: { snapshot: Snapshot; run: Run }) {
  const act = nextAction(snapshot);
  const p = snapshot.phase;
  const cur = 'game' in p ? p.game : null;
  const stepIdx = STEPS.findIndex(s => s.kind === p.kind);
  return (
    <div className="flex flex-col gap-4">
      {/* progress stepper */}
      <PaperCard className="p-4">
        <p className="mb-3 text-on-soft">{stageOf(snapshot) ? `第 ${stageOf(snapshot)!.no} 關　${stageOf(snapshot)!.name}` : '大廳'}</p>
        <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {STEPS.map((s, i) => {
            const done = i < stepIdx, now = i === stepIdx;
            return (
              <li key={s.kind} aria-current={now ? 'step' : undefined}
                className="flex min-h-12 items-center gap-2 rounded-[10px] border-2 px-3 font-black"
                style={{ borderColor: now ? 'var(--foil)' : 'var(--line)', background: now ? 'rgba(212,175,55,.16)' : 'transparent', color: done ? 'var(--on-soft)' : now ? 'var(--foil)' : 'var(--on)' }}>
                <span className="num-tab">{i + 1}</span>{s.label}
              </li>
            );
          })}
        </ol>
      </PaperCard>

      <div className="grid gap-4 lg:grid-cols-[300px_1fr_400px]">
        <GameList snapshot={snapshot} run={run} />

        <div className="flex flex-col gap-4">
          <PaperCard className="flex flex-col gap-4 p-5">
            <p className="text-on-soft">下一步</p>
            <ToyButton tone="gold" disabled={act.disabled} className="px-4 text-3xl font-black" style={{ minHeight: 96 }} onClick={() => void run({ type: 'advance' }, act.label)}>
              {act.label}
            </ToyButton>
            {p.kind === 'rules' && p.game !== 'lottery' && (
              <ToyButton tone="grass" className="px-4 text-xl font-black" style={{ minHeight: 64 }} onClick={() => void run({ type: 'startTrial' }, '試玩開始倒數')}>
                先試玩一次（不計分）
              </ToyButton>
            )}
            {isTrial(p) && <p className="rounded-[10px] border-2 px-3 py-2 font-black" style={{ borderColor: 'var(--c-caution)', background: 'rgba(255,217,102,.25)' }}>試玩局進行中：不加分、不產生決賽者，這一關也不會標記為完成。</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <ToyButton className="px-3" disabled={!cur || p.kind === 'playing' || p.kind === 'countdown'} onClick={() => void run({ type: 'showRules' }, '已顯示規則')}>顯示規則</ToyButton>
              <ToyButton className="px-3" disabled={p.kind !== 'rules'} onClick={() => void run({ type: 'startCountdown' }, '開始倒數')}>開始倒數</ToyButton>
              <ToyButton className="px-3" disabled={p.kind === 'playing' || p.kind === 'countdown'} onClick={() => void run({ type: 'showLeaderboard' }, '已顯示總分榜')}>累積總分榜</ToyButton>
              <ToyButton className="px-3" disabled={p.kind === 'playing' || p.kind === 'countdown'} onClick={() => void run({ type: 'backToLobby' }, '回到大廳')}>回到大廳</ToyButton>
            </div>
          </PaperCard>
          <LiveStats snapshot={snapshot} />
          {cur === 'lottery' && <LotteryPanel snapshot={snapshot} run={run} compact />}
        </div>

        <PaperCard className="p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-black">大螢幕即時預覽</span>
            <a className="flex min-h-12 items-center gap-1 px-2 underline" href="/host" target="_blank" rel="noreferrer">開新視窗<ExternalLink className="size-4" /></a>
          </div>
          <HostPreview />
        </PaperCard>
      </div>

      <details className="paper p-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-black">玩家名單</summary>
        <PlayersPanel run={run} />
      </details>

      <DangerZone snapshot={snapshot} run={run} />
    </div>
  );
}

function GameList({ snapshot, run }: { snapshot: Snapshot; run: Run }) {
  const [raceMode, setRaceMode] = useState(snapshot.options.raceMode);
  const [finalists, setFinalists] = useState(snapshot.options.wolfFinalists);
  const p = snapshot.phase;
  const busy = p.kind === 'playing' || p.kind === 'countdown';
  return (
    <PaperCard className="flex max-h-[720px] flex-col gap-2 overflow-auto p-4">
      <h2 className="mb-1 font-black">關卡（{snapshot.stages.length}）<span className="ml-2 text-sm font-normal text-on-soft">在「關卡編排」新增、刪除、調整順序</span></h2>
      {snapshot.stages.map((stg, i) => {
        const done = snapshot.completed.includes(stg.id);
        const isCur = snapshot.current === stg.id;
        return (
          <div key={stg.id} className="rounded-[10px] border-2 p-2" style={{ borderColor: isCur ? 'var(--foil)' : 'var(--line)', background: isCur ? 'rgba(212,175,55,.14)' : 'transparent' }}>
            <div className="flex items-center gap-2">
              <span className="num-tab w-6 text-center font-black" style={{ color: isCur ? 'var(--foil)' : undefined }}>{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-black">{stageName(stg)}</span>
              <span className="text-sm text-on-soft">{isCur ? '目前' : done ? '完成' : ''}</span>
              <ToyButton className="px-3 text-sm" disabled={busy}
                onClick={() => void run({ type: 'selectStage', id: stg.id, options: { raceMode, wolfFinalists: finalists } }, `已選 ${stageName(stg)}`)}>
                選擇
              </ToyButton>
            </div>
            {stg.game === 'race' && (
              <div className="mt-2 flex gap-2 pl-8 text-sm">
                {(['tap', 'shake'] as const).map(m => (
                  <button key={m} type="button" onClick={() => setRaceMode(m)} className="min-h-11 whitespace-nowrap rounded-full border-2 px-4 font-black"
                    title={m === 'shake' ? '手機需以 HTTPS 開啟才能偵測搖晃，否則自動改成狂點' : undefined}
                    style={{ borderColor: raceMode === m ? 'var(--foil)' : 'var(--line)', background: raceMode === m ? 'var(--c-gold)' : 'transparent', color: raceMode === m ? '#18181B' : undefined }}>
                    {m === 'tap' ? '狂點' : '搖手機'}
                  </button>
                ))}
              </div>
            )}
            {stg.game === 'wolf' && (
              <label className="mt-2 flex items-center gap-2 pl-8 text-sm">
                決賽人數
                <input type="number" min={1} max={100} value={finalists} onChange={e => setFinalists(+e.target.value)} className="num-tab w-20 px-2" />
              </label>
            )}
          </div>
        );
      })}
    </PaperCard>
  );
}

// ───────────────────────────── lineup editor ─────────────────────────────
function StageEditor({ snapshot, run }: { snapshot: Snapshot; run: Run }) {
  const stages = snapshot.stages;
  const k = snapshot.phase.kind;
  const lockedId = snapshot.current && (k === 'rules' || k === 'countdown' || k === 'playing' || k === 'roundResult') ? snapshot.current : null;
  const [game, setGame] = useState<GameId>('lottery');
  const [title, setTitle] = useState('');
  const move = (i: number, d: -1 | 1) => {
    const ids = stages.map(x => x.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    void run({ type: 'stageReorder', ids }, '已調整順序');
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <PaperCard className="p-4">
        <h2 className="mb-1 font-black">今晚的關卡順序（<span className="num-tab">{stages.length}</span> 關）</h2>
        <p className="mb-3 text-on-soft">同一種遊戲可以重複加入（例如抽獎分三輪）。進行中的關卡會鎖定，不能刪除或移動。</p>
        <ol className="flex flex-col gap-2">
          {stages.map((stg, i) => (
            <StageRow key={stg.id} stage={stg} no={i + 1} run={run}
              done={snapshot.completed.includes(stg.id)} current={snapshot.current === stg.id} locked={lockedId === stg.id}
              canUp={i > 0 && lockedId !== stg.id && lockedId !== stages[i - 1].id}
              canDown={i < stages.length - 1 && lockedId !== stg.id && lockedId !== stages[i + 1].id}
              onUp={() => move(i, -1)} onDown={() => move(i, 1)} />
          ))}
        </ol>
      </PaperCard>
      <PaperCard className="flex h-fit flex-col gap-3 p-5">
        <h2 className="font-black">新增關卡</h2>
        <label className="flex flex-col gap-1">遊戲
          <select value={game} onChange={e => setGame(e.target.value as GameId)} className="px-3 text-lg">
            {GAME_ORDER.map(g => <option key={g} value={g}>{GAME_NAMES[g]}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">顯示名稱（選填，例如「抽獎：頭獎」）
          <input value={title} maxLength={20} onChange={e => setTitle(e.target.value)} placeholder={GAME_NAMES[game]} className="px-3 text-lg" />
        </label>
        <ToyButton tone="gold" className="flex items-center justify-center gap-2 font-black" disabled={stages.length >= 30}
          onClick={async () => { if (await run({ type: 'stageAdd', game, title: title.trim() || undefined }, `已加入 ${title.trim() || GAME_NAMES[game]}`)) setTitle(''); }}>
          <Plus className="size-5" strokeWidth={3} />加到最後
        </ToyButton>
        <p className="text-sm text-on-soft">分數照常累計。同一份快問快答題庫會在每個快問快答關卡使用，羊群心理學也一樣；抽獎的獎項與人數在「抽獎與中獎紀錄」設定。</p>
      </PaperCard>
    </div>
  );
}

function StageRow({ stage, no, done, current, locked, canUp, canDown, onUp, onDown, run }: {
  stage: Stage; no: number; done: boolean; current: boolean; locked: boolean; canUp: boolean; canDown: boolean;
  onUp: () => void; onDown: () => void; run: Run;
}) {
  const [title, setTitle] = useState(stage.title ?? '');
  useEffect(() => setTitle(stage.title ?? ''), [stage.title]);
  const save = () => { if (title.trim() !== (stage.title ?? '')) void run({ type: 'stageUpdate', id: stage.id, title: title.trim() || undefined }, '已更新名稱'); };
  const iconBtn = 'grid size-12 place-items-center px-0';
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-[10px] border-2 p-2" style={{ borderColor: current ? 'var(--foil)' : 'var(--line)', background: current ? 'rgba(212,175,55,.14)' : 'transparent' }}>
      <span className="num-tab w-8 text-center text-xl font-black">{no}</span>
      <span className="w-36 shrink-0 font-black">{GAME_NAMES[stage.game]}</span>
      <input value={title} maxLength={20} placeholder="（使用遊戲名稱）" aria-label={`第 ${no} 關顯示名稱`}
        onChange={e => setTitle(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        className="min-w-40 flex-1 px-3" />
      <span className="w-14 text-center text-sm text-on-soft">{locked ? '進行中' : current ? '目前' : done ? '完成' : ''}</span>
      <ToyButton className={iconBtn} aria-label="上移" disabled={!canUp} onClick={onUp}><ArrowUp className="size-5" strokeWidth={3} /></ToyButton>
      <ToyButton className={iconBtn} aria-label="下移" disabled={!canDown} onClick={onDown}><ArrowDown className="size-5" strokeWidth={3} /></ToyButton>
      {locked
        ? <ToyButton className="px-4" disabled>刪除</ToyButton>
        : <ArmButton label="刪除" armedLabel="再按一次刪除" onConfirm={() => void run({ type: 'stageDelete', id: stage.id }, `已刪除 ${stageName(stage)}`)} />}
    </li>
  );
}

const LIGHT = { green: { c: '#3DDC84', t: '綠燈' }, yellow: { c: '#FFD966', t: '黃燈' }, red: { c: '#E63946', t: '紅燈' } } as const;

function LiveStats({ snapshot }: { snapshot: Snapshot }) {
  const { live } = useGame();
  const g = snapshot.game;
  if (!g || snapshot.phase.kind !== 'playing') return <PaperCard className="p-4 text-on-soft">關卡開始後，這裡會顯示即時數據。</PaperCard>;
  const big = (n: number | string, label: string) => (
    <div className="flex flex-col"><span className="num-tab text-4xl font-black text-gold">{n}</span><span className="text-on-soft">{label}</span></div>
  );
  let body;
  switch (g.game) {
    case 'count': body = <>{big(live?.game === 'count' ? live.answered : g.answered, '已作答')}<span className="text-lg font-black">{g.sub === 'flock' ? '羊群跳柵欄中' : g.sub === 'answer' ? '作答中（15 秒）' : `答案 ${g.actual} 隻`}</span></>; break;
    case 'quiz': body = <>{big(live?.game === 'quiz' ? live.answered : g.answered, '已作答')}<span className="text-lg font-black">第 {g.index + 1}/{g.total} 題，{g.sub === 'question' ? '作答中' : '已公布'}</span></>; break;
    case 'race': body = <>{big(live?.game === 'race' ? live.finishers : g.finishers, '抵達終點')}{big(live?.game === 'race' ? live.participants : g.participants, '參賽')}</>; break;
    case 'shear': body = big(live?.game === 'shear' ? live.totalSnips : g.totalSnips, '全場已剪（撮）'); break;
    case 'wolf': {
      const l = LIGHT[g.sub];
      body = (
        <>
          <div className="flex items-center gap-3">
            {(['green', 'yellow', 'red'] as const).map(k => (
              <span key={k} className="size-9 rounded-full border-2 border-line" style={{ background: g.sub === k ? LIGHT[k].c : 'transparent', boxShadow: g.sub === k ? `0 0 14px ${LIGHT[k].c}` : undefined }} />
            ))}
            <span className="text-2xl font-black" style={{ color: l.c }}>{l.t}</span>
          </div>
          {big(`${live?.game === 'wolf' ? live.alive : g.alive}/${g.participants}`, '存活')}
          {big(g.finalistsTarget, '目標決賽人數')}
          <span className="text-lg font-black">第 {g.round} 回合</span>
        </>
      );
      break;
    }
    case 'icecream': body = <>{big(live?.game === 'icecream' ? live.players : g.players, '已出手')}{big(`${live?.game === 'icecream' ? live.highest : g.highest} 球`, '目前最高')}</>; break;
    case 'herd': body = <>{big(live?.game === 'herd' ? live.answered : g.answered, '已作答')}<span className="text-lg font-black">第 {g.index + 1}/{g.total} 題，{g.sub === 'question' ? '作答中' : '已公布'}</span></>; break;
    case 'flash': {
      const reacted = live?.game === 'flash' ? live.reacted : g.reacted, fouls = live?.game === 'flash' ? live.fouls : g.fouls;
      body = <>{big(`${g.round}/${g.total}`, '輪')}<span className="text-2xl font-black" style={{ color: g.sub === 'go' ? '#3DDC84' : g.sub === 'wait' ? '#E63946' : undefined }}>{g.sub === 'wait' ? '紅燈等待中' : g.sub === 'go' ? '綠燈！' : '本輪結果'}</span>{big(reacted, '本輪已按')}{big(fouls, '本輪犯規')}</>;
      break;
    }
    case 'circle': body = <>{big(live?.game === 'circle' ? live.attempts : g.attempts, '全場已畫')}{big((live?.game === 'circle' ? live.top10 : g.top10)[0]?.value.toFixed(1) ?? '–', '目前最高分')}</>; break;
    case 'duel': {
      const pos = live?.game === 'duel' ? live.pos : g.pos;
      body = <>{big(`${Math.round(pos * 100)}`, pos >= 0 ? `${g.teams[0].name}領先` : `${g.teams[1].name}領先`)}{big(g.teams[0].members, g.teams[0].name)}{big(g.teams[1].members, g.teams[1].name)}</>;
      break;
    }
    case 'lottery': body = <>{big(g.poolSize, '符合資格')}<span className="text-lg font-black">{g.sub === 'pen' ? '羊圈待命' : g.sub === 'drawing' ? '抽獎中' : '已揭曉'}</span></>; break;
  }
  return <PaperCard className="flex flex-wrap items-center gap-x-10 gap-y-3 p-5">{body}</PaperCard>;
}

function HostPreview() {
  const [w, setW] = useState(400);
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg border-2 border-line bg-black"
      ref={el => { if (el && el.clientWidth !== w) setW(el.clientWidth); }}>
      <iframe src="/host" title="大螢幕預覽" tabIndex={-1} className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
        style={{ width: 1600, height: 900, transform: `scale(${w / 1600})` }} />
    </div>
  );
}

// ───────────────────────────── danger zone ─────────────────────────────
type Danger = { title: string; body: string; confirm: string; typed?: string; cmd: AdminCommand; ok: string };

function DangerZone({ snapshot, run }: { snapshot: Snapshot; run: Run }) {
  const [pending, setPending] = useState<Danger | null>(null);
  const p = snapshot.phase;
  const cur = 'game' in p ? p.game : null;
  const name = stageOf(snapshot)?.name ?? (cur ? GAME_NAMES[cur] : '');
  const items: (Danger & { enabled: boolean; label: string })[] = [
    { label: '強制結束本局', enabled: p.kind === 'playing', title: `強制結束「${name}」？`, body: '立即停止這一局，以目前成績計分並顯示本局 Top 10。', confirm: '結束本局', cmd: { type: 'showRoundResult' }, ok: '已結束本局' },
    { label: '跳過關卡', enabled: !!cur, title: `跳過「${name}」？`, body: '這一關已發出的分數會收回，直接顯示累積總分榜，並標記為已完成。', confirm: '跳過這一關', cmd: { type: 'skipGame', confirmToken: CONFIRM_TOKEN }, ok: '已跳過' },
    { label: '重置本局', enabled: !!cur, title: `重置「${name}」？`, body: '收回這一關已發出的分數，回到規則卡，可以重新開始這一關。', confirm: '重置本局', cmd: { type: 'forceReset', scope: 'round', confirmToken: CONFIRM_TOKEN }, ok: '已重置本局' },
    { label: '重置全場分數與中獎紀錄', enabled: true, title: '重置全場分數與中獎紀錄？', body: '所有人的分數歸零，決賽者與中獎紀錄一併清除，回到大廳。報到的玩家會保留。', confirm: '全部重置', typed: '重置', cmd: { type: 'forceReset', scope: 'all', confirmToken: CONFIRM_TOKEN }, ok: '已重置全場' },
  ];
  return (
    <section className="rounded-[var(--r-card)] border-2 p-4" style={{ borderColor: 'var(--seal)', background: 'rgba(158,27,36,.10)' }} aria-labelledby="danger-title">
      <h2 id="danger-title" className="mb-3 flex items-center gap-2 font-black" style={{ color: 'var(--c-wolf)' }}>
        <TriangleAlert className="size-5" strokeWidth={2.5} />危險操作（都需要再確認一次）
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(it => (
          <ToyButton key={it.label} tone="wolf" disabled={!it.enabled} className="px-3 font-black" onClick={() => setPending(it)}>{it.label}</ToyButton>
        ))}
      </div>
      <ConfirmModal danger={pending} onClose={() => setPending(null)} run={run} />
    </section>
  );
}

function ConfirmModal({ danger, onClose, run }: { danger: Danger | null; onClose: () => void; run: Run }) {
  const [typed, setTyped] = useState('');
  useEffect(() => setTyped(''), [danger]);
  const ready = !danger?.typed || typed === danger.typed;
  return (
    <Modal open={!!danger} onClose={onClose} title={danger?.title ?? ''}>
      {danger && (
        <div className="flex flex-col gap-4">
          <p className="text-lg leading-relaxed text-on-soft">{danger.body}</p>
          {danger.typed && (
            <label className="flex flex-col gap-1 font-black">輸入「{danger.typed}」兩個字確認
              <input value={typed} onChange={e => setTyped(e.target.value)} className="px-3" autoFocus />
            </label>
          )}
          <div className="flex justify-end gap-3">
            <ToyButton className="px-5" onClick={onClose}>取消</ToyButton>
            <ToyButton tone="wolf" className="px-5 font-black" disabled={!ready}
              onClick={async () => { if (await run(danger.cmd, danger.ok)) onClose(); }}>{danger.confirm}</ToyButton>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ───────────────────────────── quiz editor ─────────────────────────────
function QuizEditor({ quiz, run, locked }: { quiz: QuizQuestion[]; run: Run; locked: boolean }) {
  const [sel, setSel] = useState<string | null>(quiz[0]?.id ?? null);
  const [draft, setDraft] = useState<QuizQuestion | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const current = quiz.find(q => q.id === sel) ?? null;
  useEffect(() => { setDraft(current ? structuredClone(current) : null); }, [sel, current?.text, current?.answer, current?.options.join('|')]);
  const blank = (): QuizQuestion => ({ id: 'n' + Date.now().toString(36), text: '', options: ['', '', '', ''], answer: 0 });
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
      <PaperCard className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="font-black">題目（<span className="num-tab">{quiz.length}</span>）</h2>
          {locked && <span className="rounded-full px-3 py-1 font-black" style={{ background: 'var(--seal)', color: 'var(--c-paper)' }}>快問快答進行中，暫停編輯</span>}
          <ToyButton className="ml-auto flex items-center gap-1 px-4" disabled={locked} onClick={() => { const b = blank(); setSel(null); setDraft(b); }}>
            <Plus className="size-4" strokeWidth={3} />新增
          </ToyButton>
          <ArmButton label="還原預設 10 題" onConfirm={() => void run({ type: 'quizRestoreDefaults' }, '已還原預設題庫')} />
        </div>
        <ol className="flex flex-col gap-2">
          {quiz.map((q, i) => (
            <li key={q.id} draggable={!locked}
              onDragStart={() => setDrag(q.id)} onDragOver={e => e.preventDefault()}
              onDrop={() => {
                if (!drag || drag === q.id) return;
                const ids = quiz.map(x => x.id).filter(x => x !== drag);
                ids.splice(ids.indexOf(q.id), 0, drag);
                void run({ type: 'quizReorder', ids }, '已調整順序');
                setDrag(null);
              }}
              className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border-2 px-3 py-2"
              style={{ borderColor: sel === q.id ? 'var(--foil)' : 'var(--line)', background: sel === q.id ? 'rgba(212,175,55,.14)' : 'transparent' }} onClick={() => setSel(q.id)}>
              <GripVertical className="size-5 shrink-0 text-on-soft" />
              <span className="num-tab w-6">{i + 1}</span>
              <span className="truncate">{q.text}</span>
            </li>
          ))}
        </ol>
      </PaperCard>
      {draft && (
        <PaperCard className="flex flex-col gap-3 p-4">
          <h2 className="font-black">{quiz.some(q => q.id === draft.id) ? '編輯題目' : '新題目'}</h2>
          <label className="flex flex-col gap-1">題目
            <textarea value={draft.text} rows={2} disabled={locked} onChange={e => setDraft({ ...draft, text: e.target.value })} className="px-3 py-2" />
          </label>
          {draft.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <QuizShape kind={i as Choice} className="size-9 shrink-0" />
              <input value={o} disabled={locked} onChange={e => { const opts = [...draft.options] as QuizQuestion['options']; opts[i] = e.target.value; setDraft({ ...draft, options: opts }); }}
                className="flex-1 px-3" aria-label={`選項 ${i + 1}`} />
              <label className="flex min-h-11 items-center gap-2 whitespace-nowrap px-1">
                <input type="radio" name="answer" checked={draft.answer === i} disabled={locked} onChange={() => setDraft({ ...draft, answer: i as Choice })} className="size-5 accent-[var(--foil)]" />正解
              </label>
            </div>
          ))}
          <div className="mt-2 flex gap-3">
            <ToyButton tone="gold" disabled={locked} className="flex items-center gap-2 px-5" onClick={async () => { if (await run({ type: 'quizUpsert', question: draft }, '已儲存題目')) setSel(draft.id); }}>
              <Save className="size-5" strokeWidth={2.5} />儲存
            </ToyButton>
            {quiz.some(q => q.id === draft.id) && (
              <ArmButton label="刪除這題" onConfirm={() => void run({ type: 'quizDelete', id: draft.id }, '已刪除').then(ok => { if (ok) setSel(quiz.find(q => q.id !== draft.id)?.id ?? null); })} />
            )}
          </div>
        </PaperCard>
      )}
    </div>
  );
}

// ───────────────────────────── herd editor ─────────────────────────────
function HerdTab({ run, locked }: { run: Run; locked: boolean }) {
  const { admin } = useGame();
  return admin ? <HerdEditor herd={admin.herd} run={run} locked={locked} /> : null;
}

function HerdEditor({ herd, run, locked }: { herd: HerdQuestion[]; run: Run; locked: boolean }) {
  const [sel, setSel] = useState<string | null>(herd[0]?.id ?? null);
  const [draft, setDraft] = useState<HerdQuestion | null>(null);
  const current = herd.find(q => q.id === sel) ?? null;
  useEffect(() => { setDraft(current ? { ...current, options: padOpts(current.options) } : null); }, [sel, current?.text, current?.options.join('|')]);
  const blank = (): HerdQuestion => ({ id: 'n' + Date.now().toString(36), text: '', options: ['', '', '', ''] });
  const move = (i: number, d: -1 | 1) => {
    const ids = herd.map(x => x.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    void run({ type: 'herdReorder', ids }, '已調整順序');
  };
  const filled = draft ? draft.options.filter(o => o.trim()).length : 0;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
      <PaperCard className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="font-black">羊群題目（<span className="num-tab">{herd.length}</span>）</h2>
          {locked && <span className="rounded-full px-3 py-1 font-black" style={{ background: 'var(--seal)', color: 'var(--c-paper)' }}>羊群心理學進行中，暫停編輯</span>}
          <ToyButton className="ml-auto flex items-center gap-1 px-4" disabled={locked} onClick={() => { setSel(null); setDraft(blank()); }}>
            <Plus className="size-4" strokeWidth={3} />新增
          </ToyButton>
          <ArmButton label="還原預設 5 題" onConfirm={() => void run({ type: 'herdRestoreDefaults' }, '已還原預設題庫')} />
        </div>
        <p className="mb-3 text-on-soft">沒有標準答案：大家選你覺得最多人會選的，選到最多人那一個的得 20 分。</p>
        <ol className="flex flex-col gap-2">
          {herd.map((q, i) => (
            <li key={q.id} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border-2 px-3 py-1"
              style={{ borderColor: sel === q.id ? 'var(--foil)' : 'var(--line)', background: sel === q.id ? 'rgba(212,175,55,.14)' : 'transparent' }} onClick={() => setSel(q.id)}>
              <span className="num-tab w-6">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">{q.text}</span>
              <span className="text-sm text-on-soft">{q.options.length} 選項</span>
              <ToyButton className="grid size-11 place-items-center px-0" aria-label="上移" disabled={locked || i === 0} onClick={e => { e.stopPropagation(); move(i, -1); }}><ArrowUp className="size-4" strokeWidth={3} /></ToyButton>
              <ToyButton className="grid size-11 place-items-center px-0" aria-label="下移" disabled={locked || i === herd.length - 1} onClick={e => { e.stopPropagation(); move(i, 1); }}><ArrowDown className="size-4" strokeWidth={3} /></ToyButton>
            </li>
          ))}
        </ol>
      </PaperCard>
      {draft && (
        <PaperCard className="flex flex-col gap-3 p-4">
          <h2 className="font-black">{herd.some(q => q.id === draft.id) ? '編輯題目' : '新題目'}</h2>
          <label className="flex flex-col gap-1">題目
            <textarea value={draft.text} rows={2} disabled={locked} maxLength={120} onChange={e => setDraft({ ...draft, text: e.target.value })} className="px-3 py-2" />
          </label>
          <p className="text-sm text-on-soft">選項填 2～4 個，空白的選項不會出現。</p>
          {draft.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <QuizShape kind={i as Choice} className="size-9 shrink-0" />
              <input value={o} disabled={locked} maxLength={40} placeholder={i < 2 ? '必填' : '選填'}
                onChange={e => { const opts = [...draft.options]; opts[i] = e.target.value; setDraft({ ...draft, options: opts }); }}
                className="flex-1 px-3" aria-label={`選項 ${i + 1}`} />
            </div>
          ))}
          <div className="mt-2 flex gap-3">
            <ToyButton tone="gold" disabled={locked || !draft.text.trim() || filled < 2} className="flex items-center gap-2 px-5"
              onClick={async () => { if (await run({ type: 'herdUpsert', question: { ...draft, options: draft.options.map(o => o.trim()).filter(Boolean) } }, '已儲存題目')) setSel(draft.id); }}>
              <Save className="size-5" strokeWidth={2.5} />儲存
            </ToyButton>
            {herd.some(q => q.id === draft.id) && (
              <ArmButton label="刪除這題" onConfirm={() => void run({ type: 'herdDelete', id: draft.id }, '已刪除').then(ok => { if (ok) setSel(herd.find(q => q.id !== draft.id)?.id ?? null); })} />
            )}
          </div>
        </PaperCard>
      )}
    </div>
  );
}

const padOpts = (o: string[]) => [...o, '', '', '', ''].slice(0, 4);

// ───────────────────────────── lottery ─────────────────────────────
function LotteryPanel({ snapshot, run, compact }: { snapshot: Snapshot; run: Run; compact?: boolean }) {
  const { admin } = useGame();
  const cfg = admin?.lottery;
  const [prize, setPrize] = useState(cfg?.prize ?? '頭獎');
  const [draw, setDraw] = useState(cfg?.draw ?? 1);
  const [pool, setPool] = useState(cfg?.pool ?? 'all');
  const [exclude, setExclude] = useState(cfg?.excludeWinners ?? true);
  if (!admin) return null;
  const finalists = admin.players.filter(p => p.finalist).length;
  const won = new Set(admin.winners.map(w => w.player.id));
  const eligible = admin.players.filter(p => (pool === 'all' || p.finalist) && !(exclude && won.has(p.player.id))).length;
  // the next lottery stage still to play (or the first one, to draw again)
  const lot = snapshot.stages.find(x => x.game === 'lottery' && !snapshot.completed.includes(x.id)) ?? snapshot.stages.find(x => x.game === 'lottery');
  const inLottery = snapshot.phase.kind === 'playing' && snapshot.game?.game === 'lottery';
  const drawing = inLottery && snapshot.game?.game === 'lottery' && snapshot.game.sub === 'drawing';
  const apply = () => run({ type: 'lotteryConfig', prize, draw, pool, excludeWinners: exclude }, '已套用抽獎設定');
  return (
    <div className={`grid gap-4 ${compact ? '' : 'lg:grid-cols-2'}`}>
      <PaperCard className="flex flex-col gap-4 p-5">
        <h2 className="font-black">羊圈抽獎設定</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="flex flex-col gap-1">獎項名稱
            <input value={prize} onChange={e => setPrize(e.target.value)} className="px-3 text-lg" />
          </label>
          <label className="flex flex-col gap-1">抽出人數
            <input type="number" min={1} max={20} value={draw} onChange={e => setDraw(+e.target.value)} className="num-tab w-28 px-3 text-lg" />
          </label>
        </div>
        <div className="flex flex-col gap-2">
          <span>抽獎池</span>
          <div className="grid grid-cols-2 gap-2" role="radiogroup">
            {([['all', '全體玩家', admin.players.length], ['finalists', '僅限狼來了決賽者', finalists]] as const).map(([k, l, n]) => (
              <ToyButton key={k} role="radio" aria-checked={pool === k} tone={pool === k ? 'gold' : 'paper'} className="px-3 font-black" onClick={() => setPool(k)}>
                {l}（<span className="num-tab">{n}</span>）
              </ToyButton>
            ))}
          </div>
        </div>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" checked={exclude} onChange={e => setExclude(e.target.checked)} className="size-6 accent-[var(--foil)]" />
          排除已中獎者（目前 <span className="num-tab">{won.size}</span> 人）
        </label>
        <p className="rounded-[10px] border-2 border-line px-4 py-3 text-lg font-black">
          符合資格：<span className="num-tab text-2xl text-gold">{eligible}</span> 人
        </p>
        <div className="flex gap-3">
          <ToyButton className="flex-1" onClick={() => void apply()}>套用設定</ToyButton>
          {inLottery ? (
            <ToyButton tone="gold" disabled={drawing || eligible === 0} className="flex-[2] text-2xl font-black"
              onClick={async () => { if (await apply()) await run({ type: 'lotteryDraw' }, '狼出動了'); }}>
              {drawing ? '抽獎中…' : '抽獎！'}
            </ToyButton>
          ) : (
            <ToyButton tone="gold" className="flex-[2] text-xl font-black" disabled={!lot || snapshot.phase.kind === 'playing' || snapshot.phase.kind === 'countdown'}
              onClick={async () => { if (lot && await apply() && await run({ type: 'selectStage', id: lot.id })) await run({ type: 'startCountdown' }, '已進入羊圈'); }}>
              {lot ? `開啟${stageName(lot)}` : '關卡清單沒有抽獎'}
            </ToyButton>
          )}
        </div>
      </PaperCard>
      <PaperCard className="p-5">
        <h2 className="mb-3 font-black">已中獎名單（<span className="num-tab">{admin.winners.length}</span>）</h2>
        <ul className="flex max-h-96 flex-col gap-2 overflow-auto">
          {admin.winners.map(w => (
            <li key={w.player.id + w.at} className="flex min-h-12 items-center gap-3 rounded-[10px] border-2 border-line px-3">
              <EarTag color={w.player.tagColor} className="h-6" />
              <span className="font-black">{w.player.nickname}</span>
              <span className="num-tab text-on-soft">{w.player.empNo}</span>
              <span className="ml-auto text-gold">{w.prize}</span>
            </li>
          ))}
          {admin.winners.length === 0 && <li className="text-on-soft">還沒有人中獎。</li>}
        </ul>
      </PaperCard>
    </div>
  );
}

// ───────────────────────────── players ─────────────────────────────
function PlayersPanel({ run }: { run: Run }) {
  const { admin } = useGame();
  const [q, setQ] = useState('');
  const rows = useMemo(() => (admin?.players ?? []).filter(p => !q || p.player.nickname.includes(q) || p.player.empNo.toLowerCase().includes(q.toLowerCase())), [admin, q]);
  if (!admin) return null;
  return (
    <div className="mt-3">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input placeholder="搜尋員工編號或暱稱" value={q} onChange={e => setQ(e.target.value)} className="w-64 px-3" />
        <span className="text-on-soft">共 <span className="num-tab">{admin.players.length}</span> 人，線上 <span className="num-tab">{admin.players.filter(p => p.online).length}</span> 人</span>
      </div>
      <div className="max-h-[50vh] overflow-auto">
        <table className="w-full border-collapse">
          <thead className="sticky top-0" style={{ background: 'var(--surface)' }}>
            <tr className="text-left">{['名次', '耳標', '暱稱', '員工編號', '總分', '狀態', ''].map(h => <th key={h} className="border-b-2 border-line px-2 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.player.id} className="border-b border-line">
                <td className="num-tab px-2">{r.rank}</td>
                <td className="px-2"><EarTag color={r.player.tagColor} no={r.player.tagNo} className="h-7" /></td>
                <td className="px-2 font-black">{r.player.nickname}</td>
                <td className="num-tab px-2">{r.player.empNo}</td>
                <td className="num-tab px-2">{r.totalScore}</td>
                <td className="px-2">{r.online ? '在線' : '離線'}{r.finalist ? '・決賽者' : ''}</td>
                <td className="px-2 py-1 text-right">
                  <ArmButton label="移除" armedLabel="確認移除" className="text-sm" onConfirm={() => void run({ type: 'playerRemove', id: r.player.id }, `已移除 ${r.player.nickname}`)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-on-soft">移除後，該玩家的手機會回到進場頁，可以用同一個員工編號重新進場（分數不保留）。</p>
    </div>
  );
}
