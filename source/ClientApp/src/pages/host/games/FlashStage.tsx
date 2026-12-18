import { useEffect } from 'react';
import { Zap } from 'lucide-react';
import { useGame } from '../../../hooks/useGame';
import { Sheep } from '../../../components/svg/Sheep';
import { EarTag } from '../../../components/svg/Props';
import type { FlashState } from '../../../services/IGameClient';
import { sfx } from '../sound';
import { RoundRows } from './common';

/** wait: red light, nobody move · go: the whole stage flashes green · between: this round's fastest five. */
export function FlashStage({ state }: { state: FlashState }) {
  const { live } = useGame();
  const reacted = live?.game === 'flash' ? live.reacted : state.reacted;
  const fouls = live?.game === 'flash' ? live.fouls : state.fouls;
  useEffect(() => { if (state.sub === 'go') sfx.go(); if (state.sub === 'between') sfx.reveal(); }, [state.sub, state.round]);
  const dots = (
    <div className="flex items-center justify-center gap-[1.4cqh]" aria-label={`第 ${state.round} / ${state.total} 輪`}>
      {Array.from({ length: state.total }, (_, i) => (
        <span key={i} className="size-[2.6cqh] rounded-full border-[3px] border-line"
          style={{ background: i + 1 < state.round || (i + 1 === state.round && state.sub === 'between') ? 'var(--c-gold)' : i + 1 === state.round ? 'var(--c-paper)' : 'transparent' }} />
      ))}
    </div>
  );

  if (state.sub === 'between') {
    return (
      <div className="flex h-full flex-col gap-[2cqh] px-[3%]">
        <div className="flex items-center justify-between" style={{ fontSize: 'var(--fs-host-body)' }}>
          <span className="font-black">第 {state.round} / {state.total} 輪結果</span>
          {dots}
          <span>搶按犯規 <span className="num-big" style={{ color: 'var(--c-wolf)' }}>{fouls}</span> 人</span>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-[1fr_36%] gap-[3%]">
          <div className="flex min-h-0 flex-col justify-center gap-[1.4cqh]">
            <p className="font-display" style={{ fontSize: 'var(--fs-host-h2)' }}>本輪最快</p>
            {(state.roundTop ?? []).length === 0 && <p style={{ fontSize: 'var(--fs-host-body)' }}>這一輪沒有人按到</p>}
            {(state.roundTop ?? []).map((r, i) => (
              <div key={r.player.id} className="paper flex items-center gap-[2cqh] px-[2.5cqh] py-[0.6cqh] text-on"
                style={{ background: i === 0 ? 'var(--paper-grain), var(--c-gold)' : undefined, animation: `card-in .4s var(--ease-pop) ${i * 0.08}s both`, fontSize: 'var(--fs-host-body)' }}>
                <span className="num-big w-[6cqh] text-center" style={{ fontSize: 'var(--fs-host-h2)' }}>{r.rank}</span>
                <EarTag color={r.player.tagColor} no={r.player.tagNo} className="min-stroke h-[4.4cqh] shrink-0" />
                <span className="truncate font-black">{r.player.nickname}</span>
                <span className="num-big ml-auto" style={{ fontSize: 'var(--fs-host-h2)' }}>{r.value}<span style={{ fontSize: 'var(--fs-host-meta)' }}> ms</span></span>
              </div>
            ))}
          </div>
          <RoundRows rows={state.top10} value={r => `${r.value} ms`} title="目前最快前 10 名" />
        </div>
      </div>
    );
  }

  const go = state.sub === 'go';
  return (
    <div className="flex h-full flex-col gap-[2cqh] px-[3%]">
      <div className="flex items-center justify-between" style={{ fontSize: 'var(--fs-host-body)' }}>
        <span className="font-black">第 {state.round} / {state.total} 輪</span>
        {dots}
        <span>{go ? <>已按 <span className="num-big text-gold">{reacted}</span> 人</> : <>搶按犯規 <span className="num-big" style={{ color: 'var(--c-wolf)' }}>{fouls}</span> 人</>}</span>
      </div>
      <div className="paper relative flex min-h-0 flex-1 items-center justify-center gap-[6%] overflow-hidden"
        style={{ background: go ? 'var(--c-grass-3)' : 'var(--c-night)', borderColor: 'var(--c-ink)', transition: 'background .08s' }}>
        <div className="flex flex-col items-center gap-[2cqh]">
          {/* a two-lamp signal: red on while waiting, green on at go */}
          <div className="flex flex-col gap-[2cqh] rounded-[4cqh] border-[0.6cqh] border-ink bg-ink p-[2cqh]">
            <span className="block size-[16cqh] rounded-full border-[0.5cqh] border-ink"
              style={{ background: go ? '#4A1016' : 'var(--c-wolf)', boxShadow: go ? undefined : '0 0 6cqh rgba(230,57,70,.8)' }} />
            <span className="block size-[16cqh] rounded-full border-[0.5cqh] border-ink"
              style={{ background: go ? '#3DDC84' : '#123018', boxShadow: go ? '0 0 8cqh rgba(61,220,132,.9)' : undefined }} />
          </div>
        </div>
        <div className="flex flex-col items-center text-paper">
          {go ? (
            <>
              <span className="font-display flex items-center gap-[2cqh] leading-none" style={{ fontSize: 'var(--fs-host-hero)', animation: 'flip-digit .4s var(--ease-pop)' }}>
                <Zap className="size-[14cqh]" strokeWidth={2.5} fill="var(--c-gold)" color="var(--c-ink)" />按！
              </span>
              <Sheep pose="run" tagColor={6} className="mt-[2cqh] w-[28cqh]" />
            </>
          ) : (
            <>
              <span className="font-display leading-tight" style={{ fontSize: 'var(--fs-host-h1)' }}>等綠燈⋯</span>
              <span style={{ fontSize: 'var(--fs-host-body)' }}>手指準備好，紅燈先別按</span>
              <Sheep pose="still" tagColor={6} className="mt-[2cqh] w-[24cqh]" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
