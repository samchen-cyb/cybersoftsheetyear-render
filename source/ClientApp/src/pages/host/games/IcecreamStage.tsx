import { useGame } from '../../../hooks/useGame';
import { SwirlImage, artTop } from '../../../components/SwirlImage';
import { EarTag } from '../../../components/svg/Props';
import type { IcecreamState } from '../../../services/IGameClient';
import { RoundRows, TimerBar } from './common';

const MEDAL = ['var(--c-gold)', '#D9DDE3', '#E3A76F'];

/** Live: the three tallest soft-serves (finished, or still being piped), big; 4–10 in a list beside them. */
export function IcecreamStage({ state }: { state: IcecreamState }) {
  const { live } = useGame();
  const l = live?.game === 'icecream' ? live : state;
  const top = l.top10.slice(0, 3);
  const tallest = artTop(top.map(r => r.art));
  return (
    <div className="flex h-full flex-col gap-[1.6cqh] px-[3%]">
      <TimerBar endsAt={state.endsAt} total={60_000} />
      <div className="flex items-baseline justify-between" style={{ fontSize: 'var(--fs-host-body)' }}>
        <span className="font-black">繞圈擠霜淇淋，沒倒的最高一份算成績！</span>
        <span>出手 <span className="num-big text-gold">{l.players}</span> 人　擠製中 <span className="num-big">{l.pouring}</span> 人　最高 <span className="num-big text-gold">{l.highest.toFixed(1)}</span> cm</span>
      </div>
      {top.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-[6%]">
          <SwirlImage className="h-full max-h-[56cqh]" alt="示範霜淇淋" />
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
                    <SwirlImage art={r.art} minTop={tallest} className="min-h-0 w-full flex-1" alt={`${r.player.nickname} 的霜淇淋`} />
                    <span className="mt-[0.8cqh] flex max-w-full items-center gap-[0.8cqh]" style={{ fontSize: 'var(--fs-host-body)' }}>
                      <span className="num-tab grid size-[5cqh] shrink-0 place-items-center rounded-full border-[3px] border-line font-black" style={{ background: MEDAL[i] }}>{r.rank}</span>
                      <EarTag color={r.player.tagColor} className="min-stroke h-[3.8cqh] shrink-0" />
                      <span className="truncate font-black">{r.player.nickname}</span>
                    </span>
                    <span className="num-big" style={{ fontSize: 'var(--fs-host-h2)' }}>
                      {r.value.toFixed(1)}<span style={{ fontSize: 'var(--fs-host-meta)' }}> cm{r.detail ? `・${r.detail}` : ''}</span>
                    </span>
                  </>
                ) : <span className="m-auto text-on-soft" style={{ fontSize: 'var(--fs-host-body)' }}>等你來擠</span>}
              </div>
            );
          })}
          <RoundRows rows={l.top10.slice(3)} value={r => `${r.value.toFixed(1)} cm${r.detail ? `・${r.detail}` : ''}`} title="第 4～10 名" />
        </div>
      )}
    </div>
  );
}
