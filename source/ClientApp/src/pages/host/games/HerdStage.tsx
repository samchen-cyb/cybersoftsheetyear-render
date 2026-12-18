import { useEffect } from 'react';
import { useGame } from '../../../hooks/useGame';
import { QuizShape } from '../../../components/svg/Props';
import { Sheep } from '../../../components/svg/Sheep';
import type { HerdState } from '../../../services/IGameClient';
import { sfx } from '../sound';
import { RoundRows, TimerBar } from './common';

export const HERD_FILL = ['var(--c-q-tri)', 'var(--c-q-dia)', 'var(--c-q-cir)', 'var(--c-q-sqr)'];
export const HERD_INK = ['var(--c-ink)', 'var(--c-paper)', 'var(--c-paper)', 'var(--c-ink)'];

/** Question: big options. Reveal: a vote bar per option, the herd's pick(s) in gold. */
export function HerdStage({ state }: { state: HerdState }) {
  const { live } = useGame();
  const reveal = state.sub === 'reveal' ? state.reveal : undefined;
  useEffect(() => { if (reveal) sfx.reveal(); }, [!!reveal]);
  const answered = live?.game === 'herd' ? live.answered : state.answered;
  const online = live?.game === 'herd' ? live.online : undefined;
  const q = state.question;
  const opts = q?.options ?? [];
  const total = reveal ? reveal.distribution.reduce((a, b) => a + b, 0) : 0;
  const max = reveal ? Math.max(1, ...reveal.distribution) : 1;
  return (
    <div className="flex h-full flex-col gap-[2cqh] px-[3%] pb-[1cqh]">
      <div className="flex items-center gap-[3cqh]" style={{ fontSize: 'var(--fs-host-body)' }}>
        <span className="num-tab shrink-0">第 {state.index + 1} / {state.total} 題</span>
        <div className="flex-1">{state.sub === 'question' && state.endsAt ? <TimerBar endsAt={state.endsAt} total={state.timeLimit} /> : null}</div>
        <span className="num-tab shrink-0">已選 {answered}{online ? ` / ${online}` : ''}</span>
      </div>
      <div className="paper flex items-center gap-[2cqh] px-[3cqh] py-[2cqh] text-on" style={{ animation: 'card-in .45s var(--ease-pop)' }}>
        <p className="flex-1 font-black leading-snug" style={{ fontSize: 'var(--fs-host-h1)' }}>{q?.text}</p>
        {!reveal && <span className="shrink-0 rounded-full border-[3px] border-line bg-gold px-[2cqh] py-[0.4cqh] font-black" style={{ fontSize: 'var(--fs-host-meta)' }}>選你覺得最多人選的</span>}
      </div>
      <div className={`grid min-h-0 flex-1 gap-[3%] ${reveal ? 'grid-cols-[1fr_36%]' : 'grid-cols-1'}`}>
        {reveal ? (
          <div className="flex min-h-0 flex-col justify-center gap-[1.6cqh]">
            {opts.map((o, i) => {
              const n = reveal.distribution[i] ?? 0;
              const herd = reveal.majority.includes(i);
              return (
                <div key={i} className="flex items-center gap-[2cqh]" style={{ opacity: herd ? 1 : 0.55 }}>
                  <QuizShape kind={i as 0 | 1 | 2 | 3} className="min-stroke size-[7cqh] shrink-0" />
                  <div className="relative h-[9cqh] flex-1 overflow-hidden rounded-[1.4cqh] border-[3px] border-line" style={{ background: 'var(--surface-2)' }}>
                    <div className="absolute inset-y-0 left-0" style={{ width: `${(n / max) * 100}%`, background: herd ? 'var(--c-gold)' : HERD_FILL[i], transition: 'width .9s var(--ease-paper)' }} />
                    <span className="relative flex h-full items-center px-[2cqh] font-black text-ink" style={{ fontSize: 'var(--fs-host-body)' }}>
                      {o}{herd && <span className="ml-[1.5cqh] rounded-full bg-ink px-[1.4cqh] text-paper" style={{ fontSize: 'var(--fs-host-meta)' }}>羊群在這裡</span>}
                    </span>
                  </div>
                  <span className="num-big w-[24cqh] shrink-0 whitespace-nowrap text-right" style={{ fontSize: 'var(--fs-host-h2)', color: herd ? 'var(--c-gold)' : undefined }}>
                    {n}<span style={{ fontSize: 'var(--fs-host-meta)' }}> 人{total ? `・${Math.round((n / total) * 100)}%` : ''}</span>
                  </span>
                </div>
              );
            })}
            {total === 0 && <p className="text-center" style={{ fontSize: 'var(--fs-host-body)' }}>這題沒有人作答</p>}
          </div>
        ) : (
          <div className={`grid gap-[2.2cqh] ${opts.length > 2 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-2'}`}>
            {opts.map((o, i) => (
              <div key={i} className="btn-toy relative flex items-center gap-[2cqh] overflow-hidden px-[2.5cqh]" style={{ background: HERD_FILL[i], color: HERD_INK[i] }}>
                <QuizShape kind={i as 0 | 1 | 2 | 3} mono className="min-stroke size-[9cqh] shrink-0" />
                <span className="font-black leading-tight" style={{ fontSize: 'var(--fs-host-h2)' }}>{o}</span>
                {opts.length === 2 && <Sheep pose="walk" tagColor={i ? 6 : 2} className="absolute -bottom-[6%] right-[4%] w-[30%] opacity-90" />}
              </div>
            ))}
          </div>
        )}
        {reveal && <RoundRows rows={reveal.top10} value={r => `${r.value} 分`} title="跟對羊群最多次" />}
      </div>
    </div>
  );
}
