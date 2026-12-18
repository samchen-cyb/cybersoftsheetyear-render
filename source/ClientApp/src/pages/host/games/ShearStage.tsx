import { useEffect, useRef } from 'react';
import { useGame, useRemaining } from '../../../hooks/useGame';
import { GiantSheep } from '../../../components/svg/GiantSheep';
import { EarTag, Scissors } from '../../../components/svg/Props';
import { Ticker } from '../../../components/ui';
import type { ShearState } from '../../../services/IGameClient';
import { sfx } from '../sound';

export function ShearStage({ state }: { state: ShearState }) {
  const { live } = useGame();
  const total = live?.game === 'shear' ? live.totalSnips : state.totalSnips;
  const top = live?.game === 'shear' ? live.top10 : state.top10;
  const per = state.woolPerSheep;
  const cycle = Math.floor(total / per);
  const shorn = (total % per) / per;
  const ms = useRemaining(state.endsAt);
  const prev = useRef(total);
  useEffect(() => { if (total > prev.current) sfx.snip(); prev.current = total; }, [total]);
  const max = Math.max(1, ...top.map(r => r.value));
  return (
    <div className="grid h-full grid-cols-[52%_1fr] gap-[3%] px-[3%]">
      <div className="relative flex flex-col items-center justify-center">
        <GiantSheep shorn={shorn} cycle={cycle} className="w-[92%]" />
        <Scissors open={total % 2 ? 0.2 : 1} className="absolute bottom-[8%] left-[2%] w-[24%] -rotate-12" />
        <div className="mt-[1cqh] flex items-baseline gap-[4cqh]" style={{ fontSize: 'var(--fs-host-body)' }}>
          <span>全場已剪 <Ticker value={total} className="num-big text-gold" /> 撮</span>
          <span>剪光 <span className="num-big text-gold">{cycle}</span> 隻</span>
        </div>
      </div>
      <div className="flex min-h-0 flex-col justify-center gap-[1cqh]">
        <div className="mb-[1cqh] flex items-baseline justify-between">
          <span className="font-black" style={{ fontSize: 'var(--fs-host-h2)' }}>剪毛前 10 名</span>
          <span className="num-big" style={{ fontSize: 'var(--fs-host-h2)', color: ms <= 3000 ? 'var(--c-wolf)' : 'var(--c-gold)' }}>{Math.ceil(ms / 1000)}</span>
        </div>
        {Array.from({ length: 10 }, (_, i) => top[i]).map((r, i) => (
          <div key={r?.player.id ?? i} className="flex h-[6.4cqh] items-center gap-[1.2cqh]" style={{ fontSize: 'var(--fs-host-meta)' }}>
            <span className="num-tab w-[3.5cqh] text-right">{i + 1}</span>
            {r ? (
              <>
                <EarTag color={r.player.tagColor} className="min-stroke h-[3.4cqh] shrink-0" />
                <span className="w-[22%] truncate">{r.player.nickname}</span>
                <div className="h-[72%] flex-1">
                  <div className="h-full rounded-r-lg border-[3px] border-line bg-foil" style={{ width: `${Math.max(3, (r.value / max) * 100)}%`, transition: 'width 200ms linear' }} />
                </div>
                <span className="num-tab w-[9cqh] text-right">{r.value}</span>
              </>
            ) : <span className="text-paper/40">—</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
