import { useGame } from '../../../hooks/useGame';
import { IceCreamCone } from '../../../components/svg/Fun';
import { EarTag } from '../../../components/svg/Props';
import type { IcecreamState } from '../../../services/IGameClient';
import { TimerBar } from './common';

/** Ear-tag colour picks the flavour, so the row of cones isn't all vanilla. */
export const FLAVORS = ['#FAF6EE', '#F7B7C8', '#C5E1A5', '#FAF6EE', '#D9B48F', '#CDB4F0', '#FFD98A', '#FAF6EE', '#BDE0FE'];

export function IcecreamStage({ state }: { state: IcecreamState }) {
  const { live } = useGame();
  const top = (live?.game === 'icecream' ? live.top10 : state.top10).slice(0, 6);
  const players = live?.game === 'icecream' ? live.players : state.players;
  const done = live?.game === 'icecream' ? live.done : state.done;
  const t = state.target / 100;
  return (
    <div className="flex h-full flex-col gap-[2cqh] px-[3%]">
      <TimerBar endsAt={state.endsAt} total={20_000} />
      <div className="flex items-baseline justify-between" style={{ fontSize: 'var(--fs-host-body)' }}>
        <span>目標線 <span className="num-big" style={{ color: 'var(--c-wolf)', fontSize: 'var(--fs-host-h1)' }}>{state.target}%</span></span>
        <span>出手 <span className="num-big text-gold">{players}</span> 人　已交出 <span className="num-big text-gold">{done}</span> 人</span>
      </div>
      {top.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-[6%]">
          <IceCreamCone fill={0.35} target={t} className="h-full max-h-[52cqh]" />
          <p className="font-display" style={{ fontSize: 'var(--fs-host-h1)' }}>按住手機，開始擠！</p>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-[1.5%]" style={{ gridTemplateColumns: `repeat(${Math.max(top.length, 4)}, minmax(0, 1fr))` }}>
          {top.map(r => (
            <div key={r.player.id} className="flex min-h-0 flex-col items-center justify-end">
              <IceCreamCone fill={r.value / 100} target={t} flavor={FLAVORS[r.player.tagColor]} className="min-h-0 w-full flex-1" />
              <div className="paper mt-[1cqh] flex w-full flex-col items-center px-[1cqh] py-[0.6cqh] text-on" style={{ fontSize: 'var(--fs-host-body)' }}>
                <span className="flex max-w-full items-center gap-[0.6cqh]">
                  <span className="num-tab grid size-[4.2cqh] shrink-0 place-items-center rounded-full border-[3px] border-line bg-gold">{r.rank}</span>
                  <EarTag color={r.player.tagColor} className="min-stroke h-[3.6cqh] shrink-0" />
                  <span className="truncate font-black">{r.player.nickname}</span>
                </span>
                <span className="num-tab" style={{ fontSize: 'var(--fs-host-meta)', color: r.detail === '溢出' ? 'var(--c-wolf)' : undefined }}>{r.value}%・{r.detail}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
