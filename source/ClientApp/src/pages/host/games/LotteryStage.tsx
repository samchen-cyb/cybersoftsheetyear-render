import { useEffect, useRef, useState } from 'react';
import { useServerNow } from '../../../hooks/useGame';
import { Sheep } from '../../../components/svg/Sheep';
import { WolfRunner } from '../../../components/svg/Wolf';
import { Bush, EarTag, RoundPen, Spotlight } from '../../../components/svg/Props';
import type { LotteryState, PlayerTag } from '../../../services/IGameClient';
import { sfx } from '../sound';
import { PenCanvas, type PenHandle } from './PenCanvas';

export function LotteryStage({ state }: { state: LotteryState }) {
  const now = useServerNow();
  const pen = useRef<PenHandle>(null);
  const [wolf, setWolf] = useState<{ x: number; y: number; ms: number; flip: boolean; carrying: boolean } | null>(null);
  const [frozen, setFrozen] = useState<Set<string>>(new Set());
  const players = state.penPlayers ?? [];

  // drawing: the wolf bursts out of the bush, feints twice, then grabs each winner
  useEffect(() => {
    if (state.sub !== 'drawing' || !state.winners?.length) return;
    const winners = state.winners;
    setFrozen(new Set(winners.map(w => w.id)));
    pen.current?.showAll();
    const total = Math.max(2600, (state.revealAt ?? 0) - now() - 500);
    const stops: ({ x: number; y: number } | PlayerTag)[] = [
      { x: 30 + Math.random() * 15, y: 40 + Math.random() * 25 },
      { x: 60 + Math.random() * 15, y: 45 + Math.random() * 25 },
      ...winners,
    ];
    const step = total / stops.length;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cx = -8;
    setWolf({ x: -8, y: 64, ms: 0, flip: true, carrying: false });
    stops.forEach((s, i) => timers.push(setTimeout(() => {
      const target = 'id' in s ? pen.current?.pos(s.id) : s;
      if (!target) return;
      const flip = target.x > cx;
      cx = target.x;
      setWolf({ x: target.x, y: target.y, ms: step * 0.75, flip, carrying: i > 2 });
      if ('id' in s) timers.push(setTimeout(() => { pen.current?.hide(s.id); sfx.snip(); setWolf(w => w && { ...w, carrying: true }); }, step * 0.78));
    }, 80 + i * step)));
    return () => timers.forEach(clearTimeout);
  }, [state.sub, state.revealAt]);

  useEffect(() => {
    if (state.sub === 'winner') { sfx.fanfare(); setWolf(null); }
    if (state.sub === 'pen') { setWolf(null); setFrozen(new Set()); pen.current?.showAll(); }
  }, [state.sub]);

  const dark = state.sub === 'drawing';
  return (
    <div className="relative h-full overflow-hidden px-[3%]">
      <div className="relative z-[6] flex items-baseline gap-[3cqh]">
        <h1 className="font-display" style={{ fontSize: 'var(--fs-host-h1)' }}>{state.prize}</h1>
        <span style={{ fontSize: 'var(--fs-host-body)' }}>
          抽 {state.draw} 名　{state.pool === 'finalists' ? '狼來了決賽者' : '全體玩家'} {state.poolSize} 人{state.excludeWinners ? '（已排除中獎者）' : ''}
        </span>
      </div>

      <div className="absolute inset-x-[6%] bottom-[2%] top-[14%]">
        <RoundPen part="back" className="absolute inset-0 h-full w-full" />
        <PenCanvas ref={pen} players={players} frozen={frozen} />
        <RoundPen part="front" className="pointer-events-none absolute inset-0 h-full w-full" />
        <Bush className="absolute -left-[6%] bottom-[8%] w-[16%]" />
        {/* lights out + spotlight that follows the wolf */}
        <div className="pointer-events-none absolute -inset-[20%] z-[3] bg-ink transition-opacity duration-500" style={{ opacity: dark ? 0.72 : 0 }} />
        {wolf && (
          <>
            <Spotlight className="pointer-events-none absolute z-[4] h-[120%] w-[34%]"
              style={{ left: `${wolf.x - 17}%`, top: '-20%', transition: `left ${wolf.ms}ms var(--ease-paper)` }} />
            <div className="absolute z-[5] w-[16%]"
              style={{ left: `${wolf.x - 8}%`, top: `${wolf.y - 14}%`, transition: `left ${wolf.ms}ms var(--ease-paper), top ${wolf.ms}ms var(--ease-paper)`, transform: wolf.flip ? 'scaleX(-1)' : undefined }}>
              <WolfRunner carrying={wolf.carrying} className="w-full" />
              {wolf.carrying && <Sheep pose="startled" className="absolute -left-[10%] top-[28%] w-[40%]" />}
            </div>
          </>
        )}
      </div>

      {state.sub === 'winner' && state.winners && (
        <div className="absolute inset-0 z-[10] flex flex-col items-center justify-center gap-[3cqh] bg-ink/70">
          <p className="font-display text-gold" style={{ fontSize: 'var(--fs-host-h1)' }}>恭喜中獎　{state.prize}</p>
          <div className="flex flex-wrap justify-center gap-[3cqh]">
            {state.winners.map((w, i) => (
              <div key={w.id} className="paper flex flex-col items-center px-[4cqh] py-[2.5cqh] text-on"
                style={{ background: 'var(--paper-grain), var(--c-gold)', animation: `card-in .7s var(--ease-pop) ${i * 0.25}s both, gold-glow 1.6s ${1 + i * 0.25}s infinite`, minWidth: state.winners!.length > 3 ? '30cqh' : '46cqh' }}>
                <EarTag color={w.tagColor} no={w.tagNo} className={state.winners!.length > 3 ? 'h-[7cqh]' : 'h-[11cqh]'} />
                <span className="num-tab mt-[1cqh]" style={{ fontSize: 'var(--fs-host-h2)' }}>{w.empNo}</span>
                <span className="font-black leading-tight" style={{ fontSize: state.winners!.length > 3 ? 'var(--fs-host-h2)' : 'var(--fs-host-hero)' }}>{w.nickname}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
