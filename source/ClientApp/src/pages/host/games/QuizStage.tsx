import { useEffect } from 'react';
import { useGame } from '../../../hooks/useGame';
import { QuizShape } from '../../../components/svg/Props';
import type { QuizState } from '../../../services/IGameClient';
import { sfx } from '../sound';
import { RoundRows, TimerBar } from './common';

const FILL = ['var(--c-q-tri)', 'var(--c-q-dia)', 'var(--c-q-cir)', 'var(--c-q-sqr)'];
const INK = ['var(--c-ink)', 'var(--c-paper)', 'var(--c-paper)', 'var(--c-ink)'];

export function QuizStage({ state }: { state: QuizState }) {
  const { live } = useGame();
  const reveal = state.sub === 'reveal' ? state.reveal : undefined;
  useEffect(() => { if (reveal) sfx.reveal(); }, [!!reveal]);
  const answered = live?.game === 'quiz' ? live.answered : state.answered;
  const online = live?.game === 'quiz' ? live.online : undefined;
  const total = reveal ? reveal.distribution.reduce((a, b) => a + b, 0) : 0;
  const q = state.question;
  return (
    <div className="flex h-full flex-col gap-[2cqh] px-[3%] pb-[1cqh]">
      <div className="flex items-center gap-[3cqh]" style={{ fontSize: 'var(--fs-host-body)' }}>
        <span className="num-tab shrink-0">第 {state.index + 1} / {state.total} 題</span>
        <div className="flex-1">{state.sub === 'question' && state.endsAt ? <TimerBar endsAt={state.endsAt} total={state.timeLimit} /> : null}</div>
        <span className="num-tab shrink-0">已作答 {answered}{online ? ` / ${online}` : ''}</span>
      </div>
      <div className="paper px-[3cqh] py-[2.4cqh] text-on" style={{ animation: 'card-in .45s var(--ease-pop)' }}>
        <p className="font-black leading-snug" style={{ fontSize: 'var(--fs-host-h1)' }}>{q?.text}</p>
      </div>
      <div className={`grid min-h-0 flex-1 gap-[3%] ${reveal ? 'grid-cols-[1fr_38%]' : 'grid-cols-1'}`}>
        <div className="grid grid-cols-2 grid-rows-2 gap-[2.2cqh]">
          {q?.options.map((o, i) => {
            const correct = reveal?.correct === i;
            const n = reveal?.distribution[i] ?? 0;
            return (
              <div key={i} className="btn-toy relative flex items-center gap-[2cqh] overflow-hidden px-[2.5cqh]"
                style={{ background: FILL[i], color: INK[i], opacity: reveal && !correct ? 0.4 : 1, outline: correct ? '0.8cqh solid var(--c-gold)' : undefined, outlineOffset: '0.4cqh' }}>
                {reveal && (
                  <div className="absolute inset-y-0 left-0 bg-ink/20" style={{ width: `${total ? (n / total) * 100 : 0}%`, transition: 'width .8s var(--ease-paper)' }} />
                )}
                <QuizShape kind={i as 0 | 1 | 2 | 3} mono className="min-stroke relative size-[9cqh] shrink-0" />
                <span className="relative font-black leading-tight" style={{ fontSize: reveal ? 'var(--fs-host-body)' : 'var(--fs-host-h2)' }}>{o}</span>
                {reveal && <span className="num-tab relative ml-auto font-black" style={{ fontSize: 'var(--fs-host-h2)' }}>{n}</span>}
              </div>
            );
          })}
        </div>
        {reveal && <RoundRows rows={reveal.top10} value={r => `${r.value} 分`} title="快問快答前 10 名" />}
      </div>
    </div>
  );
}
