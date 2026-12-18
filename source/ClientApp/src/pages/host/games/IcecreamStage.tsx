import { useGame } from '../../../hooks/useGame';
import { SoftServe } from '../../../components/svg/Fun';
import { EarTag } from '../../../components/svg/Props';
import type { IcecreamState } from '../../../services/IGameClient';
import { RoundRows, TimerBar } from './common';

const MEDAL = ['var(--c-gold)', '#D9DDE3', '#E3A76F'];

/** Live: the three tallest swirls, big, updating with every ring; 4–10 in a list beside them. */
export function IcecreamStage({ state }: { state: IcecreamState }) {
  const { live } = useGame();
  const l = live?.game === 'icecream' ? live : state;
  const top = l.top10.slice(0, 3);
  const tallest = Math.max(8, ...top.map(r => (r.art?.length ?? 0) / 2));
  return (
    <div className="flex h-full flex-col gap-[1.6cqh] px-[3%]">
      <TimerBar endsAt={state.endsAt} total={30_000} />
      <div className="flex items-baseline justify-between" style={{ fontSize: 'var(--fs-host-body)' }}>
        <span className="font-black">左右移動甜筒繞圈，倒下之前疊最高的贏！</span>
        <span>出手 <span className="num-big text-gold">{l.players}</span> 人　已倒 <span className="num-big" style={{ color: 'var(--c-wolf)' }}>{l.fallen}</span> 人　最高 <span className="num-big text-gold">{l.highest}</span> 圈</span>
      </div>
      {top.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-[6%]">
          <SoftServe rings={[0, 150, 3, 128, -2, 106, 2, 84, 0, 62, 1, 40]} tagColor={1} className="h-full max-h-[56cqh]" />
          <p className="font-display" style={{ fontSize: 'var(--fs-host-h1)' }}>拿起手機，開始擠！</p>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[1fr_1fr_1fr_26%] gap-[2%]">
          {[0, 1, 2].map(i => {
            const r = top[i];
            return (
              <div key={r?.player.id ?? i} className="paper flex min-h-0 flex-col items-center px-[1.5cqh] pb-[1cqh] pt-[1cqh] text-on"
                style={{ background: i === 0 && r ? 'var(--paper-grain), var(--c-gold)' : undefined }}>
                {r ? (
                  <>
                    <SoftServe rings={r.art ?? []} tagColor={r.player.tagColor} minRings={tallest} className="min-h-0 w-full flex-1" />
                    <span className="mt-[0.8cqh] flex max-w-full items-center gap-[0.8cqh]" style={{ fontSize: 'var(--fs-host-body)' }}>
                      <span className="num-tab grid size-[5cqh] shrink-0 place-items-center rounded-full border-[3px] border-line font-black" style={{ background: MEDAL[i] }}>{r.rank}</span>
                      <EarTag color={r.player.tagColor} className="min-stroke h-[3.8cqh] shrink-0" />
                      <span className="truncate font-black">{r.player.nickname}</span>
                    </span>
                    <span className="num-big" style={{ fontSize: 'var(--fs-host-h2)' }}>
                      {r.value}<span style={{ fontSize: 'var(--fs-host-meta)' }}> 圈{r.detail ? `・${r.detail}` : ''}</span>
                    </span>
                  </>
                ) : <span className="m-auto text-on-soft" style={{ fontSize: 'var(--fs-host-body)' }}>等你來擠</span>}
              </div>
            );
          })}
          <RoundRows rows={l.top10.slice(3)} value={r => `${r.value} 圈${r.detail ? '・倒' : ''}`} title="第 4～10 名" />
        </div>
      )}
    </div>
  );
}
