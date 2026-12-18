import { useEffect, useRef } from 'react';
import { useRemaining } from '../../../hooks/useGame';
import { EarTag } from '../../../components/svg/Props';
import type { RankRow } from '../../../services/IGameClient';
import { sfx } from '../sound';

/** Thick paper timer bar: gold, turning wolf-red for the last 3 seconds (with a tick each second). */
export function TimerBar({ endsAt, total }: { endsAt: number; total: number }) {
  const ms = useRemaining(endsAt, 50);
  const s = Math.ceil(ms / 1000);
  const late = ms <= 3000;
  const last = useRef(s);
  useEffect(() => { if (s !== last.current) { last.current = s; if (late && s > 0) sfx.tick(); } }, [s, late]);
  return (
    <div className="flex items-center gap-[2cqh]">
      <div className="h-[3.4cqh] flex-1 overflow-hidden rounded-full border-[3px] border-line bg-surface-2">
        <div className="h-full" style={{ width: `${Math.min(100, (ms / total) * 100)}%`, background: late ? 'var(--c-wolf)' : 'var(--c-gold)', transition: 'width 60ms linear' }} />
      </div>
      <span className="num-big w-[10cqh] text-right" style={{ fontSize: 'var(--fs-host-h2)', color: late ? 'var(--c-wolf)' : 'var(--c-gold)' }}>{s}</span>
    </div>
  );
}

/** Compact top-10 list for side panels. */
export function RoundRows({ rows, value, title }: { rows: RankRow[]; value: (r: RankRow) => string; title?: string }) {
  return (
    <div className="flex h-full min-h-0 flex-col justify-center gap-[0.6cqh]" style={{ fontSize: 'var(--fs-host-meta)' }}>
      {title && <p className="mb-[0.6cqh] font-black" style={{ fontSize: 'var(--fs-host-body)' }}>{title}</p>}
      {rows.length === 0 && <p className="text-paper/80">還沒有人上榜</p>}
      {rows.map(r => (
        <div key={r.player.id} className="paper flex items-center gap-[1.4cqh] px-[1.8cqh] py-0 text-on">
          <span className="num-tab grid size-[4cqh] shrink-0 place-items-center rounded-full border-[3px] border-line bg-gold" style={{ fontSize: 'var(--fs-host-meta)' }}>{r.rank}</span>
          <EarTag color={r.player.tagColor} className="min-stroke h-[3.6cqh] shrink-0" />
          <span className="truncate">{r.player.nickname}</span>
          <span className="num-tab ml-auto shrink-0">{value(r)}</span>
        </div>
      ))}
    </div>
  );
}
