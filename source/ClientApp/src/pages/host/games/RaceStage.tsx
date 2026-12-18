import { useGame, useRemaining } from '../../../hooks/useGame';
import { Sheep } from '../../../components/svg/Sheep';
import { EarTag, FinishRibbon } from '../../../components/svg/Props';
import type { RaceState } from '../../../services/IGameClient';

// Track geometry, in % of the track (the lane right of the name column). Running sheep are placed by
// their nose, so a sheep touches the line exactly when it arrives; finishers trot through and wait
// just past the line.
const START = 6;          // nose of a sheep that hasn't moved yet
const LINE = 87;          // the finish line's left edge…
const LINE_W = 2.4;       // …and its width
const PARKED = LINE + LINE_W + 1.2; // tail of a sheep that has arrived

export function RaceStage({ state }: { state: RaceState }) {
  const { live } = useGame();
  const lanes = live?.game === 'race' ? live.lanes : state.lanes;
  const finishers = live?.game === 'race' ? live.finishers : state.finishers;
  const participants = live?.game === 'race' ? live.participants : state.participants;
  const ms = useRemaining(state.endsAt);
  const rows = Array.from({ length: 10 }, (_, i) => lanes[i]);
  return (
    <div className="flex h-full flex-col px-[2%] pb-[0.5cqh]">
      <div className="mb-[1cqh] flex items-baseline justify-between" style={{ fontSize: 'var(--fs-host-body)' }}>
        <span>抵達 <span className="num-tab font-black text-gold">{finishers}</span> 隻　參賽 <span className="num-tab">{participants}</span> 隻</span>
        <span className="num-tab font-black" style={{ color: ms <= 3000 ? 'var(--c-wolf)' : 'var(--c-gold)', fontSize: 'var(--fs-host-h2)' }}>{Math.ceil(ms / 1000)} 秒</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-[var(--r-card)] border-[3px] border-line">
        {rows.map((l, i) => (
          <div key={i} className="relative flex h-[10%] items-center border-b-2 border-line/40" style={{ background: i % 2 ? 'var(--c-grass-2)' : 'var(--c-grass-3)' }}>
            <span className="num-tab z-[1] w-[4%] text-center font-black" style={{ fontSize: 'var(--fs-host-body)' }}>{i + 1}</span>
            {l && (
              <>
                <span className="z-[1] flex w-[15%] min-w-0 items-center gap-[0.8cqh]" style={{ fontSize: 'var(--fs-host-meta)' }}>
                  <EarTag color={l.player.tagColor} className="min-stroke h-[3.2cqh] shrink-0" />
                  <span className="truncate">{l.player.nickname}</span>
                </span>
                <div className="absolute inset-y-0 left-[19%] right-[1%]">
                  <div className="absolute bottom-[4%] h-[92%] will-change-transform"
                    style={l.finished
                      ? { left: `${PARKED}%`, transform: 'translateX(0)', transition: 'left 450ms ease-out, transform 450ms ease-out' }
                      : { left: `${START + Math.min(1, l.progress) * (LINE - START)}%`, transform: 'translateX(-100%)', transition: 'left 220ms linear, transform 450ms ease-out' }}>
                    <Sheep pose={l.finished ? 'idle' : 'run'} tagColor={l.player.tagColor} className="min-stroke h-full w-auto" />
                  </div>
                </div>
              </>
            )}
          </div>
        ))}
        <div className="pointer-events-none absolute inset-y-0 left-[19%] right-[1%]">
          <div className="absolute inset-y-0" style={{ left: `${LINE}%`, width: `${LINE_W}%` }}><FinishRibbon className="h-full w-full" /></div>
        </div>
      </div>
    </div>
  );
}
