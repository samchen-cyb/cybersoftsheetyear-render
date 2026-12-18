import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useGame } from '../../hooks/useGame';
import { Sheep } from '../../components/svg/Sheep';
import { Ticker } from '../../components/ui';
import type { PlayerTag } from '../../services/IGameClient';
import { sfx } from './sound';

const SLOTS = 50; // DOM cap: the wall shows at most 50 sheep, newest first

interface Slot { tag: PlayerTag; born: number }

export function LobbyView() {
  const { snapshot, client } = useGame();
  const url = `${location.origin}/play`;
  const [slots, setSlots] = useState<(Slot | null)[]>(() => Array(SLOTS).fill(null));
  const cursor = useRef(0);
  const seeded = useRef(false);

  const place = (tags: PlayerTag[], animate: boolean) => {
    setSlots(prev => {
      const next = [...prev];
      const present = new Set(next.filter(Boolean).map(s => s!.tag.id));
      for (const t of tags) {
        if (present.has(t.id)) continue;
        next[cursor.current % SLOTS] = { tag: t, born: animate ? performance.now() : 0 };
        cursor.current++;
        present.add(t.id);
      }
      return next;
    });
  };

  // initial wall from the snapshot sample (oldest first so the newest end up last-placed)
  useEffect(() => {
    if (seeded.current || !snapshot?.lobby) return;
    seeded.current = true;
    place([...snapshot.lobby].reverse(), false);
  }, [snapshot?.lobby]);

  useEffect(() => client.on('PlayersJoined', tags => { place(tags, true); sfx.join(); }), [client]);

  const total = snapshot?.counts.registered ?? 0;
  const hidden = Math.max(0, total - SLOTS);
  // a fixed shuffled grid order so the wall fills unevenly like a real pasture
  const order = useMemo(() => [...Array(SLOTS).keys()].sort((a, b) => ((a * 37) % 53) - ((b * 37) % 53)), []);

  return (
    <div className="grid h-full grid-cols-[30%_1fr] gap-[2.5%] px-[3%] pb-[1%]">
      {/* left: just the QR code */}
      <div className="flex flex-col justify-center">
        <div className="paper flex flex-col items-center gap-[1.5cqh] p-[3cqh]">
          <div className="rounded-xl p-[1.6cqh]" style={{ background: 'var(--qr-bg)', border: 'var(--ink)' }}>
            <QRCodeSVG value={url} size={512} level="M" marginSize={2} bgColor="#FFFFFF" fgColor="#000000" style={{ width: '46cqh', height: '46cqh', display: 'block' }} />
          </div>
          <p className="font-black text-on" style={{ fontSize: 'var(--fs-host-h2)' }}>手機掃碼進場</p>
        </div>
      </div>

      {/* right: count + wall */}
      <div className="flex min-h-0 flex-col gap-[2cqh]">
        <div className="flex items-end justify-between">
          <h1 className="font-display leading-none" style={{ fontSize: 'var(--fs-host-h1)' }}>羊群進場中</h1>
          <div className="flex items-baseline gap-[1cqh]">
            <span className="num-big text-gold" style={{ fontSize: 'var(--fs-host-hero)' }}><Ticker value={total} className="num-big" /></span>
            <span style={{ fontSize: 'var(--fs-host-h2)' }}>隻羊</span>
          </div>
        </div>
        <div className="paper relative min-h-0 flex-1 overflow-hidden" style={{ background: 'var(--paper-grain), var(--c-grass-2)' }}>
          <div className="grid h-full grid-cols-10 grid-rows-5 p-[1cqh]">
            {order.map(i => {
              const s = slots[i];
              return (
                <div key={i} className="relative flex flex-col items-center justify-end overflow-visible">
                  {s && (
                    <div key={s.tag.id} className="flex w-full flex-col items-center" style={{ animation: s.born ? 'drop-in .55s var(--ease-pop)' : undefined }}>
                      <Sheep pose="idle" tagColor={s.tag.tagColor} className="min-stroke w-[86%]" />
                      <span className="max-w-full truncate rounded-md border-2 border-line bg-surface px-[0.6cqh] font-black text-on" style={{ fontSize: '1.9cqh', marginTop: '-0.6cqh' }}>
                        {s.tag.nickname}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {total === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-paper" style={{ fontSize: 'var(--fs-host-h2)' }}>
              草地還是空的，掃左邊的 QR Code 放第一隻羊進來
            </div>
          )}
        </div>
        <p className="text-right text-paper/80" style={{ fontSize: 'var(--fs-host-meta)', minHeight: '1.4em' }}>
          {hidden > 0 ? `還有 ${hidden} 隻在草地另一頭` : ''}
        </p>
      </div>
    </div>
  );
}
