import { useEffect, useRef } from 'react';
import { useGame, useServerNow } from '../../../hooks/useGame';
import { Sheep } from '../../../components/svg/Sheep';
import { Fence } from '../../../components/svg/Props';
import type { CountLevel, CountState, FlockTally } from '../../../services/IGameClient';
import { TimerBar } from './common';
import { RoundRows } from './common';

const CROSS_MS = { 1: 3400, 2: 2500, 3: 1800 } as const;
const JUMP_HALF = 0.11; // fraction of the crossing spent in the air on either side of the fence

/** Sheep jump the central fence at the server's planned times; one rAF loop moves every element. */
function Flock({ startAt, jumps }: NonNullable<CountState['flock']>) {
  const box = useRef<HTMLDivElement>(null);
  const now = useServerNow();
  useEffect(() => {
    const root = box.current!;
    const els = [...root.querySelectorAll<HTMLDivElement>('[data-j]')];
    let raf = 0;
    const loop = () => {
      const t = now() - startAt;
      const W = root.clientWidth, H = root.clientHeight;
      for (const el of els) {
        const j = jumps[+el.dataset.j!];
        const p = (t - j.t) / CROSS_MS[j.speed] + 0.5; // 0.5 = above the fence
        if (p < -0.05 || p > 1.1) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
        const xr = -0.12 * W + p * 1.24 * W;
        const x = j.v < 0 ? 0.89 * W - xr : xr; // a sheep is .11 W wide: the same path mirrored
        const air = Math.abs(p - 0.5) < JUMP_HALF ? Math.sin(Math.PI * (p - 0.5 + JUMP_HALF) / (2 * JUMP_HALF)) : 0;
        const y = -air * H * 0.34 - j.lane * H * 0.06;
        el.style.display = 'block';
        el.style.transform = `translate3d(${x}px, ${y}px, 0)${j.v < 0 ? ' scaleX(-1)' : ''}`;
        el.dataset.air = air > 0.05 ? '1' : '0';
        el.firstElementChild?.classList.toggle('sheep--jump', air > 0.05);
        el.firstElementChild?.classList.toggle('sheep--run', air <= 0.05);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [startAt, jumps, now]);
  return (
    <div ref={box} className="absolute inset-0">
      {jumps.map((j, i) => (
        <div key={i} data-j={i} className="absolute bottom-[19%] left-0 w-[11%] will-change-transform" style={{ display: 'none', zIndex: j.lane === 0 ? 3 : 1 }}>
          <Sheep pose="run" tagColor={0} gold={j.v === 2} className="w-full" />
        </div>
      ))}
    </div>
  );
}

/** What each kind of sheep is worth; with counts, the breakdown of the answer. */
function Legend({ level, tally }: { level: CountLevel; tally?: FlockTally }) {
  const items = [
    { k: 'right', label: '向右', v: '+1', n: tally?.right }, { k: 'left', label: '向左', v: '−1', n: tally?.left }, { k: 'gold', label: '黃金羊', v: '+2', n: tally?.gold },
  ].filter(i => i.k !== 'gold' || level === 2);
  return (
    <div className={`flex gap-[1.6cqh] whitespace-nowrap ${tally ? 'flex-col' : ''}`} style={{ fontSize: 'var(--fs-host-meta)' }}>
      {items.map(i => (
        <div key={i.k} className="paper flex items-center gap-[1cqh] px-[1.4cqh] py-[0.6cqh] text-on">
          <span className="inline-block w-[7cqh]" style={{ transform: i.k === 'left' ? 'scaleX(-1)' : undefined }}><Sheep gold={i.k === 'gold'} className="w-full" /></span>
          <span className="font-black">{i.label} {i.v}{i.n !== undefined && <span className="num-tab"> × {i.n}</span>}</span>
        </div>
      ))}
    </div>
  );
}

export function CountStage({ state }: { state: CountState }) {
  const { live } = useGame();
  const answered = live?.game === 'count' ? live.answered : state.answered;
  const online = live?.game === 'count' ? live.online : undefined;
  if (state.sub === 'reveal') {
    return (
      <div className="grid h-full grid-cols-[36%_1fr] items-center gap-[3%] px-[4%]">
        <div className="flex flex-col items-center">
          <p style={{ fontSize: 'var(--fs-host-h2)' }}>正確答案</p>
          <p className="num-big text-gold" style={{ fontSize: '30cqh', animation: 'flip-digit 1s var(--ease-pop)' }}>{state.actual}</p>
          <div className="mt-[2cqh]"><Legend level={state.level} tally={state.tally} /></div>
        </div>
        <RoundRows rows={state.top10 ?? []} value={r => `猜 ${r.value}（${r.detail}）`} />
      </div>
    );
  }
  return (
    <div className="relative h-full overflow-hidden">
      <div className="absolute inset-x-[3%] top-[2%] flex items-center justify-between" style={{ fontSize: 'var(--fs-host-h2)' }}>
        <span className="font-black">{state.sub === 'flock' ? '專心數，加加減減別算錯' : '總數是多少？在手機送出答案'}</span>
        {state.sub === 'flock' && <Legend level={state.level} />}
        {state.sub === 'answer' && <span className="num-tab">已作答 {answered}{online ? ` / ${online}` : ''}</span>}
      </div>
      {state.sub === 'answer' && state.endsAt && <div className="absolute inset-x-[3%] top-[14%]"><TimerBar endsAt={state.endsAt} total={10_000} /></div>}
      <div className="absolute inset-x-0 bottom-0 h-[22%] border-t-[3px] border-line bg-grass-2" />
      <div className="absolute bottom-[19%] left-1/2 z-[2] w-[10%] -translate-x-1/2">
        <Fence className="w-full" />
      </div>
      {state.flock && state.sub === 'flock' && <Flock {...state.flock} />}
    </div>
  );
}
