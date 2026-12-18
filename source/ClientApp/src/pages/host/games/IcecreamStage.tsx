import { useGame } from '../../../hooks/useGame';
import { IceTower } from '../../../components/svg/Fun';
import { EarTag } from '../../../components/svg/Props';
import type { IcecreamState } from '../../../services/IGameClient';
import { TimerBar } from './common';

/** Live: the six tallest towers, side by side, growing as phones report each landing. */
export function IcecreamStage({ state }: { state: IcecreamState }) {
  const { live } = useGame();
  const l = live?.game === 'icecream' ? live : state;
  const top = l.top10.slice(0, 6);
  const tallest = Math.max(6, ...top.map(r => r.art?.length ?? 0));
  return (
    <div className="flex h-full flex-col gap-[2cqh] px-[3%]">
      <TimerBar endsAt={state.endsAt} total={30_000} />
      <div className="flex items-baseline justify-between" style={{ fontSize: 'var(--fs-host-body)' }}>
        <span className="font-black">拖曳甜筒接冰淇淋，疊最高的贏！</span>
        <span>出手 <span className="num-big text-gold">{l.players}</span> 人　最高 <span className="num-big text-gold">{l.highest}</span> 球</span>
      </div>
      {top.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-[6%]">
          <IceTower offs={[0, 12, -8]} seed={1} className="h-full max-h-[52cqh]" />
          <p className="font-display" style={{ fontSize: 'var(--fs-host-h1)' }}>拿起手機，開始疊！</p>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-[1.5%]" style={{ gridTemplateColumns: `repeat(${Math.max(top.length, 4)}, minmax(0, 1fr))` }}>
          {top.map(r => (
            <div key={r.player.id} className="flex min-h-0 flex-col items-center justify-end">
              <IceTower offs={r.art ?? []} seed={r.player.tagColor} minScoops={tallest} className="min-h-0 w-full flex-1" />
              <div className="paper mt-[1cqh] flex w-full flex-col items-center px-[1cqh] py-[0.6cqh] text-on" style={{ fontSize: 'var(--fs-host-body)' }}>
                <span className="flex max-w-full items-center gap-[0.6cqh]">
                  <span className="num-tab grid size-[4.2cqh] shrink-0 place-items-center rounded-full border-[3px] border-line bg-gold">{r.rank}</span>
                  <EarTag color={r.player.tagColor} className="min-stroke h-[3.6cqh] shrink-0" />
                  <span className="truncate font-black">{r.player.nickname}</span>
                </span>
                <span className="num-tab" style={{ fontSize: 'var(--fs-host-meta)' }}>{r.value} 球</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
