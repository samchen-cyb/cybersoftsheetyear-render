import { useEffect, useMemo, useRef } from 'react';
import { useGame } from '../../../hooks/useGame';
import { Sheep } from '../../../components/svg/Sheep';
import { WolfHead } from '../../../components/svg/Wolf';
import { Bush } from '../../../components/svg/Props';
import type { WolfState } from '../../../services/IGameClient';
import { sfx } from '../sound';

function lane(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 5;
}

export function WolfStage({ state }: { state: WolfState }) {
  const { live } = useGame();
  const light = state.sub;
  const alive = live?.game === 'wolf' ? live.alive : state.alive;
  const front = live?.game === 'wolf' ? live.front : state.front;
  const maxPos = useMemo(() => Math.max(8, ...front.map(f => f.position)), [front]);
  const prevLight = useRef(light);
  useEffect(() => {
    if (light !== prevLight.current) {
      if (light === 'red') sfx.howl();
      if (light === 'yellow') sfx.warn();
      prevLight.current = light;
    }
  }, [light]);

  return (
    <div className="relative h-full overflow-hidden rounded-[var(--r-card)]" style={{ animation: light === 'yellow' ? 'caution-pulse .5s infinite' : undefined }}>
      {/* red light: the whole stage goes dark red (slow fade, no hard flash) */}
      <div className="pointer-events-none absolute inset-0 z-[5] transition-opacity duration-700" style={{ background: 'var(--c-night)', opacity: light === 'red' ? 0.82 : 0 }} />

      {/* status row */}
      <div className="absolute inset-x-[3%] top-[1%] z-[8] flex items-center justify-between">
        <div className="flex items-baseline gap-[1.5cqh]">
          <span style={{ fontSize: 'var(--fs-host-body)' }}>存活</span>
          <span className="num-big text-gold" style={{ fontSize: 'var(--fs-host-hero)' }}>{alive}</span>
          <span className="num-tab" style={{ fontSize: 'var(--fs-host-body)' }}>/ {state.participants}</span>
        </div>
        <div className="paper flex items-center gap-[1.6cqh] px-[2cqh] py-[1cqh]">
          {(['green', 'yellow', 'red'] as const).map(l => (
            <span key={l} className="block size-[6cqh] rounded-full border-[3px] border-line"
              style={{ background: light === l ? (l === 'green' ? '#3DDC84' : l === 'yellow' ? 'var(--c-caution)' : 'var(--c-wolf)') : 'var(--c-paper-2)',
                boxShadow: light === l ? `0 0 3cqh ${l === 'red' ? 'var(--c-wolf)' : l === 'yellow' ? 'var(--c-caution)' : '#3DDC84'}` : undefined }} />
          ))}
        </div>
        <div className="text-right" style={{ fontSize: 'var(--fs-host-body)' }}>
          <span>第 {state.round} 回合</span><br />
          <span className="text-paper/80" style={{ fontSize: 'var(--fs-host-meta)' }}>留下 {state.finalistsTarget} 位決賽者</span>
        </div>
      </div>

      {/* field */}
      <div className="absolute inset-x-0 bottom-0 top-[24%] border-t-[3px] border-line bg-grass-2" style={{ zIndex: light === 'red' ? 6 : undefined, background: light === 'red' ? 'transparent' : undefined, borderColor: light === 'red' ? 'transparent' : undefined, transition: 'background .7s ease' }}>
        {front.map(f => (
          <div key={f.player.id} className="absolute w-[6.5%]"
            style={{ left: `${3 + (f.position / maxPos) * 62}%`, top: `${6 + lane(f.player.id) * 17}%`, transition: 'left 300ms linear', zIndex: 6 }}>
            <Sheep pose={light === 'red' ? 'startled' : 'walk'} tagColor={f.player.tagColor} className="min-stroke w-full" />
          </div>
        ))}
      </div>

      {/* wolf + eye beam */}
      <div className="absolute bottom-[8%] right-[2%] z-[7] w-[26%]">
        <Bush className="absolute -bottom-[12%] -left-[18%] w-[70%]" />
        <WolfHead view={light === 'green' ? 'back' : light === 'yellow' ? 'side' : 'front'} eyes={light === 'red' ? 'red' : 'open'} className="relative w-full" />
        {light === 'red' && (
          <div className="pointer-events-none absolute"
            style={{ right: '52%', top: '40%', width: '150cqh', height: '14cqh', transformOrigin: '100% 50%', animation: 'beam-sweep 1.2s ease-in-out infinite alternate' }}>
            <div className="h-full w-full" style={{ background: 'linear-gradient(270deg, rgba(230,57,70,.9), rgba(230,57,70,0))', clipPath: 'polygon(0 0, 100% 44%, 100% 56%, 0 100%)' }} />
          </div>
        )}
      </div>

      {/* caught ticker */}
      <div className="absolute bottom-[3%] left-[2%] z-[8] flex max-w-[60%] flex-wrap gap-[1cqh]" style={{ fontSize: 'var(--fs-host-meta)' }}>
        {state.caught.slice(0, 8).map(t => (
          <span key={t.id} className="rounded-md border-[3px] border-line bg-cage px-[1cqh] text-on" style={{ animation: 'cage-drop .5s var(--ease-pop)' }}>
            {t.nickname} 被叼走
          </span>
        ))}
      </div>
    </div>
  );
}
