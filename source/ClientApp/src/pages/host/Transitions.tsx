import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useGame, useRemaining } from '../../hooks/useGame';
import { Sheep } from '../../components/svg/Sheep';
import { WolfHead } from '../../components/svg/Wolf';
import { EarTag, Fence, QuizShape, Scissors } from '../../components/svg/Props';
import { Zap } from 'lucide-react';
import { Doodle, SoftServe, Wand, WizardHat } from '../../components/svg/Fun';
import { RULES } from '../../lib/rules';
import { GAME_NAMES, isTrial, stageOf, type GameId, type RankRow } from '../../services/IGameClient';
import { sfx } from './sound';

function Illustration({ game }: { game: GameId }) {
  switch (game) {
    case 'count': return <div className="flex items-end"><Sheep pose="jump" tagColor={2} className="w-[55%]" /><Fence className="w-[40%]" /></div>;
    case 'quiz': return <div className="grid grid-cols-2 gap-[2cqh] p-[2cqh]">{([0, 1, 2, 3] as const).map(k => <QuizShape key={k} kind={k} />)}</div>;
    case 'race': return <Sheep pose="run" tagColor={6} className="w-full" />;
    case 'shear': return <div className="relative"><Sheep tagColor={5} className="w-full" /><Scissors open={0.6} className="absolute -bottom-[10%] -left-[10%] w-1/2" /></div>;
    case 'wolf': return <WolfHead view="front" eyes="red" className="w-full" />;
    case 'lottery': return <div className="flex items-end"><WolfHead view="front" eyes="open" jaw className="w-1/2" /><Sheep pose="startled" tagColor={1} className="w-1/2" /></div>;
    case 'icecream': return <SoftServe rings={SWIRL_DEMO} tagColor={1} className="mx-auto h-[46cqh]" />;
    case 'herd': return (
      <div className="flex items-end justify-center">
        <Sheep pose="walk" tagColor={3} className="w-[38%]" /><Sheep pose="walk" tagColor={5} className="-ml-[8%] w-[38%]" /><Sheep pose="idle" tagColor={1} className="-ml-[8%] w-[38%]" />
      </div>
    );
    case 'flash': return (
      <div className="relative">
        <Sheep pose="startled" tagColor={6} className="w-full" />
        <Zap className="absolute -right-[6%] -top-[12%] size-[45%] rotate-12" strokeWidth={2.2} fill="var(--c-gold)" color="var(--c-ink)" />
      </div>
    );
    case 'circle': return <Doodle points={CIRCLE_DEMO} className="w-full" />;
    case 'duel': return (
      <div className="relative">
        <Sheep pose="idle" tagColor={8} className="w-full" />
        <WizardHat className="absolute left-[52%] top-[-30%] w-[42%] rotate-12" />
        <Wand className="absolute -bottom-[4%] right-[-8%] w-[55%] -rotate-[25deg]" />
      </div>
    );
  }
}

// a textbook swirl for the rules card: wide base, narrowing to a curl
const SWIRL_DEMO = [0, 150, 4, 132, -2, 116, 3, 100, -1, 86, 2, 72, 0, 58, 2, 44, 0, 32];

// a hand-drawn-looking demo circle for the rules card
const CIRCLE_DEMO = Array.from({ length: 64 }, (_, i) => {
  const t = (i / 63) * Math.PI * 2.08, rr = 300 + 14 * Math.sin(t * 3);
  return [Math.round(500 + rr * Math.cos(t)), Math.round(500 + rr * Math.sin(t))];
}).flat();

/** Stage number and name of the current lineup entry (falls back to the game's own name). */
function useStageTitle(game: GameId) {
  const { snapshot } = useGame();
  const st = stageOf(snapshot);
  return { no: st?.no, name: st && st.stage.game === game ? st.name : GAME_NAMES[game] };
}

export function RulesView({ game }: { game: GameId }) {
  const r = RULES[game];
  const st = useStageTitle(game);
  return (
    <div className="flex h-full items-center justify-center px-[5%]">
      <div className="paper-kraft grid w-full grid-cols-[1fr_32%] items-center gap-[4%] px-[5%] py-[5cqh] text-on">
        <div>
          {st.no && <p style={{ fontSize: 'var(--fs-host-body)' }}>第 {st.no} 關</p>}
          <h1 className="font-display mb-[3cqh] leading-tight" style={{ fontSize: 'var(--fs-host-h1)' }}>{st.name}</h1>
          <ul className="flex flex-col gap-[1.6cqh]" style={{ fontSize: 'var(--fs-host-body)' }}>
            {r.host.map(line => (
              <li key={line} className="flex items-start gap-[1.4cqh]">
                <span className="mt-[1.2cqh] inline-block size-[1.6cqh] shrink-0 rotate-45 border-[3px] border-line bg-surface" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="mt-[3cqh] inline-block rounded-full border-[3px] border-line bg-gold px-[2cqh] py-[0.5cqh]" style={{ fontSize: 'var(--fs-host-meta)' }}>{r.scoring}</p>
        </div>
        <Illustration game={game} />
      </div>
    </div>
  );
}

export function CountdownView({ endsAt, game }: { endsAt: number; game: GameId }) {
  const ms = useRemaining(endsAt, 50);
  const st = useStageTitle(game);
  const n = Math.max(1, Math.ceil(ms / 1000));
  const last = useRef(0);
  useEffect(() => {
    if (n !== last.current) { last.current = n; sfx.countdown(n); }
  }, [n]);
  useEffect(() => () => sfx.go(), []);
  return (
    <div className="flex h-full flex-col items-center justify-center" style={{ background: n === 1 ? 'var(--c-wolf)' : undefined, transition: 'background .4s' }}>
      <p className="font-black" style={{ fontSize: 'var(--fs-host-h2)' }}>{st.name}</p>
      <span key={n} className="num-big" style={{ fontSize: 'var(--fs-host-count)', color: n === 1 ? 'var(--c-paper)' : 'var(--c-gold)', animation: 'flip-digit .95s var(--ease-pop)' }}>{n}</span>
    </div>
  );
}

function RowTag({ row }: { row: RankRow }) {
  return (
    <span className="flex min-w-0 items-center gap-[1cqh]">
      <EarTag color={row.player.tagColor} no={row.player.tagNo} className="min-stroke h-[3.8cqh] shrink-0" />
      <span className="truncate">{row.player.nickname}</span>
    </span>
  );
}

const VALUE_UNIT: Record<GameId, (r: RankRow) => string> = {
  count: r => `猜 ${r.value}${r.detail ? `，${r.detail}` : ''}`,
  quiz: r => `${r.value} 分`,
  herd: r => `${r.value} 分${r.detail ? `・${r.detail}` : ''}`,
  flash: r => `平均 ${r.value} ms`,
  race: r => r.detail ?? `${r.value} 步`,
  shear: r => `${r.value} 撮`,
  wolf: r => `${r.value} 步`,
  lottery: r => `${r.value}`,
  icecream: r => `${r.value} 圈${r.detail ? `・${r.detail}` : ''}`,
  circle: r => `${r.value.toFixed(1)} 分`,
  duel: r => `${r.value} 次${r.detail ? `・${r.detail}` : ''}`,
};

/** Podium for 1–3, two columns for 4–10. All top-10 badges are gold. */
export function RoundResultView({ game, rows }: { game: GameId; rows: RankRow[] }) {
  useEffect(() => { sfx.fanfare(); }, []);
  const trial = isTrial(useGame().snapshot?.phase);
  if (rows.some(r => r.art?.length)) return <ArtResultView game={game} rows={rows} />;
  const st = useStageTitle(game);
  const { snapshot } = useGame();
  const duel = snapshot?.game?.game === 'duel' ? snapshot.game : null;
  const podium = [rows[1], rows[0], rows[2]];
  const heights = ['11cqh', '15cqh', '8cqh'];
  return (
    <div className="flex h-full flex-col px-[4%]">
      <h1 className="font-display text-center" style={{ fontSize: 'var(--fs-host-h1)' }}>{st.name}　{trial ? '試玩結果（不計分）' : duel ? '施咒最多前 10 名' : '前 10 名'}</h1>
      {duel && (
        <p className="text-center font-black text-gold" style={{ fontSize: 'var(--fs-host-h2)' }}>
          {duel.pos === 0 ? '平手！兩院各得 40 分' : `${duel.teams[duel.pos > 0 ? 0 : 1].name} 獲勝！`}
        </p>
      )}
      {rows.length === 0 ? (
        <p className="m-auto" style={{ fontSize: 'var(--fs-host-h2)' }}>這一局沒有人參加</p>
      ) : (
        <>
          <div className="mt-[2cqh] flex items-end justify-center gap-[3%]">
            {podium.map((r, i) => r ? (
              <div key={r.player.id} className="flex w-[22%] flex-col items-center" style={{ animation: `card-in .6s var(--ease-pop) ${[0.3, 0.6, 0][i]}s both` }}>
                <Sheep pose="idle" tagColor={r.player.tagColor} tagNo={r.player.tagNo} className="min-stroke w-[42%]" />
                <p className="max-w-full truncate font-black leading-tight" style={{ fontSize: 'var(--fs-host-h2)' }}>{r.player.nickname}</p>
                <p className="num-tab text-gold" style={{ fontSize: 'var(--fs-host-meta)' }}>{VALUE_UNIT[game](r)}</p>
                <div className="paper mt-[0.6cqh] flex w-full items-center justify-center" style={{ height: heights[i], background: 'var(--paper-grain), var(--c-gold)', borderRadius: '12px 12px 0 0' }}>
                  <span className="num-big text-ink" style={{ fontSize: i === 1 ? '9cqh' : '7cqh' }}>{r.rank}</span>
                </div>
              </div>
            ) : <div key={i} className="w-[22%]" />)}
          </div>
          <div className="mt-[2cqh] grid grid-cols-2 gap-x-[3%] gap-y-[1cqh]" style={{ fontSize: 'var(--fs-host-meta)' }}>
            {rows.slice(3).map((r, i) => (
              <div key={r.player.id} className="paper flex items-center gap-[1.5cqh] px-[2cqh] py-[0.2cqh] text-on" style={{ animation: `card-in .4s var(--ease-pop) ${0.9 + i * 0.06}s both` }}>
                <span className="num-tab grid size-[4.4cqh] shrink-0 place-items-center rounded-full border-[3px] border-line bg-gold">{r.rank}</span>
                <RowTag row={r} />
                <span className="num-tab ml-auto shrink-0">{VALUE_UNIT[game](r)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** The player's work: their circle or their ice-cream tower. */
function Art({ game, row, minScoops, className }: { game: GameId; row: RankRow; minScoops: number; className?: string }) {
  if (!row.art?.length) return <div className={className} />;
  return game === 'icecream'
    ? <SoftServe rings={row.art} tagColor={row.player.tagColor} minRings={minScoops} className={className} />
    : <Doodle points={row.art} className={className} />;
}

/**
 * Results for games with a visible work (circle, ice cream): the top three as big cards with their
 * work, 4–10 as a row of smaller cards — every entry shows what the player made.
 */
function ArtResultView({ game, rows }: { game: GameId; rows: RankRow[] }) {
  const st = useStageTitle(game);
  const trial = isTrial(useGame().snapshot?.phase);
  const tallest = game === 'icecream' ? Math.max(6, ...rows.map(r => (r.art?.length ?? 0) / 2)) : 0;
  const podium = [rows[1], rows[0], rows[2]];
  return (
    <div className="flex h-full flex-col px-[3%]">
      <h1 className="font-display text-center leading-tight" style={{ fontSize: 'var(--fs-host-h1)' }}>{st.name}　{trial ? '試玩作品（不計分）' : '前 10 名作品'}</h1>
      <div className="mt-[1.5cqh] flex min-h-0 flex-[1.35] items-end justify-center gap-[2.5%]">
        {podium.map((r, i) => r ? (
          <div key={r.player.id} className="paper flex h-full w-[26%] min-h-0 flex-col items-center px-[1.5cqh] pb-[1cqh] pt-[1.5cqh] text-on"
            style={{ height: ['92%', '100%', '86%'][i], background: i === 1 ? 'var(--paper-grain), var(--c-gold)' : undefined, animation: `card-in .6s var(--ease-pop) ${[0.3, 0.6, 0][i]}s both` }}>
            <Art game={game} row={r} minScoops={tallest} className="min-h-0 w-full flex-1" />
            <span className="mt-[1cqh] flex max-w-full items-center gap-[1cqh]" style={{ fontSize: 'var(--fs-host-body)' }}>
              <span className="num-tab grid size-[5cqh] shrink-0 place-items-center rounded-full border-[3px] border-line bg-gold font-black">{r.rank}</span>
              <EarTag color={r.player.tagColor} className="min-stroke h-[3.8cqh] shrink-0" />
              <span className="truncate font-black">{r.player.nickname}</span>
            </span>
            <span className="num-tab font-black" style={{ fontSize: 'var(--fs-host-body)' }}>{VALUE_UNIT[game](r)}</span>
          </div>
        ) : <div key={i} className="w-[26%]" />)}
      </div>
      {rows.length > 3 && (
        <div className="mt-[1.5cqh] grid min-h-0 flex-1 gap-[1.2%]" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
          {rows.slice(3).map((r, i) => (
            <div key={r.player.id} className="paper flex min-h-0 flex-col items-center px-[0.8cqh] pb-[0.6cqh] pt-[1cqh] text-on"
              style={{ animation: `card-in .4s var(--ease-pop) ${0.9 + i * 0.06}s both`, fontSize: 'var(--fs-host-meta)' }}>
              <Art game={game} row={r} minScoops={tallest} className="min-h-0 w-full flex-1" />
              <span className="mt-[0.6cqh] flex max-w-full items-center gap-[0.6cqh]">
                <span className="num-tab grid h-[3.6cqh] min-w-[3.6cqh] shrink-0 place-items-center rounded-full border-[3px] border-line bg-gold px-[0.3cqh]">{r.rank}</span>
                <span className="truncate font-black">{r.player.nickname}</span>
              </span>
              <span className="num-tab">{VALUE_UNIT[game](r)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LeaderboardView({ rows, movers }: { rows: RankRow[]; movers: Record<string, number> }) {
  return (
    <div className="flex h-full flex-col px-[8%]">
      <h1 className="font-display mb-[1cqh] text-center leading-tight" style={{ fontSize: 'var(--fs-host-h1)' }}>累積總分榜</h1>
      <ol className="flex min-h-0 flex-1 flex-col justify-center gap-[0.8cqh]" style={{ fontSize: '3cqh' }}>
        {rows.map((r, i) => {
          const m = movers[r.player.id] ?? 0;
          return (
            <li key={r.player.id} className="paper flex items-center gap-[2cqh] px-[2.5cqh] py-[0.1cqh] text-on"
              style={{ background: i < 3 ? 'var(--paper-grain), var(--c-gold)' : undefined, animation: `card-in .45s var(--ease-pop) ${(rows.length - i) * 0.08}s both` }}>
              <span className="num-tab w-[5cqh] text-center font-black">{r.rank}</span>
              <RowTag row={r} />
              <span className="ml-auto flex w-[9cqh] items-center justify-end gap-[0.5cqh]" style={{ fontSize: 'var(--fs-host-meta)' }}>
                {m > 0 && <><ArrowUp className="size-[3cqh]" strokeWidth={3} />{m}</>}
                {m < 0 && <><ArrowDown className="size-[3cqh] text-wolf" strokeWidth={3} />{-m}</>}
              </span>
              <span className="num-tab w-[16cqh] text-right font-black">{r.value.toLocaleString('zh-TW')}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
