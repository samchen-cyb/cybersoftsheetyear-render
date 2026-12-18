import { useGame } from '../../../hooks/useGame';
import { Doodle } from '../../../components/svg/Fun';
import { EarTag } from '../../../components/svg/Props';
import type { CircleState } from '../../../services/IGameClient';
import { RoundRows, TimerBar } from './common';

export function CircleStage({ state }: { state: CircleState }) {
  const { live } = useGame();
  const top = live?.game === 'circle' ? live.top10 : state.top10;
  const best = live?.game === 'circle' ? live.best : state.best;
  const attempts = live?.game === 'circle' ? live.attempts : state.attempts;
  return (
    <div className="flex h-full flex-col gap-[2cqh] px-[3%]">
      <TimerBar endsAt={state.endsAt} total={30_000} />
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_34%] gap-[3%]">
        <div className="flex min-h-0 flex-col gap-[1.5cqh]">
          <p style={{ fontSize: 'var(--fs-host-body)' }}>最圓的前三名　全場已畫 <span className="num-big text-gold">{attempts}</span> 筆</p>
          <div className="grid min-h-0 flex-1 grid-cols-3 gap-[3%]">
            {[0, 1, 2].map(i => {
              const b = best[i];
              return (
                <div key={i} className="paper flex min-h-0 flex-col items-center justify-between p-[2cqh] text-on"
                  style={{ background: i === 0 && b ? 'var(--paper-grain), var(--c-gold)' : undefined }}>
                  <span className="num-big" style={{ fontSize: 'var(--fs-host-h2)' }}>{i + 1}</span>
                  {b ? (
                    <>
                      <Doodle key={b.score} points={b.points} className="aspect-square min-h-0 w-full flex-1" />
                      <span className="flex max-w-full items-center gap-[0.8cqh]" style={{ fontSize: 'var(--fs-host-body)' }}>
                        <EarTag color={b.player.tagColor} className="min-stroke h-[3.4cqh] shrink-0" />
                        <span className="truncate font-black">{b.player.nickname}</span>
                      </span>
                      <span className="num-big" style={{ fontSize: 'var(--fs-host-h1)' }}>{b.score.toFixed(1)}</span>
                    </>
                  ) : <span className="flex-1 content-center text-on-soft" style={{ fontSize: 'var(--fs-host-body)' }}>等你來畫</span>}
                </div>
              );
            })}
          </div>
        </div>
        <RoundRows rows={top} value={r => `${r.value.toFixed(1)} 分`} title="即時排行" />
      </div>
    </div>
  );
}
