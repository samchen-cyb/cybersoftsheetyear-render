// Phone pads for the newer games: circle drawing (the soft-serve pad is in IcecreamPad.tsx).
import { useEffect, useRef, useState } from 'react';
import { useGame, useRemaining } from '../../hooks/useGame';
import { PaperCard } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { circleScore, resample } from '../../lib/circleScore';
import { type CircleState, type PlayerSelf } from '../../services/IGameClient';

export function Secs({ endsAt }: { endsAt: number }) {
  const s = Math.ceil(useRemaining(endsAt) / 1000);
  return <span className="num-tab" style={{ color: s <= 3 ? 'var(--c-wolf)' : undefined }}>剩 {s} 秒</span>;
}

// ───────────────────────────── circle ─────────────────────────────
export function CirclePad({ state, self }: { state: CircleState; self: PlayerSelf }) {
  const { client } = useGame();
  const mine = self.game?.game === 'circle' ? self.game : undefined;
  const box = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ x: number; y: number }[]>([]);
  const [last, setLast] = useState<number | null>(null);
  const [best, setBest] = useState(mine?.best ?? 0);

  useEffect(() => {
    const c = cvs.current!, b = box.current!;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      c.width = b.clientWidth * dpr; c.height = b.clientHeight * dpr;
      c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (mine?.best !== undefined) setBest(b => Math.max(b, mine.best!)); }, [mine?.best]);

  const ctx = () => cvs.current!.getContext('2d')!;
  const at = (e: React.PointerEvent) => { const r = cvs.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent) => {
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const c = ctx();
    c.clearRect(0, 0, cvs.current!.width, cvs.current!.height);
    c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#18181B';
    const p = at(e);
    stroke.current = [p];
    c.beginPath(); c.moveTo(p.x, p.y);
    setLast(null);
  };
  const move = (e: React.PointerEvent) => {
    if (!stroke.current.length) return;
    const p = at(e);
    stroke.current.push(p);
    const c = ctx();
    c.lineTo(p.x, p.y); c.stroke();
  };
  const up = () => {
    const s = stroke.current;
    stroke.current = [];
    if (s.length < 8) return;
    const b = box.current!;
    const flat = resample(s, { w: b.clientWidth, h: b.clientHeight });
    if (flat.length < 32) return;
    const score = circleScore(flat);
    setLast(score);
    setBest(v => Math.max(v, score));
    if (score >= 90) haptics.win(); else haptics.tap();
    void client.submitCircle(flat);
  };

  return (
    <>
      <PaperCard className="p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg">最佳 <span className="num-tab text-fs-xl font-black">{best.toFixed(1)}</span> 分</span>
          <Secs endsAt={state.endsAt} />
        </div>
        <p className="mt-1 text-fs-base font-black" role="status">
          {last === null ? '手指不離開螢幕，一筆畫一個圓' : `這次 ${last.toFixed(1)} 分${last >= 95 ? '，太圓了！' : last >= 85 ? '，很圓！' : '，再畫一次？'}`}
        </p>
      </PaperCard>
      <div ref={box} className="paper relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={cvs} className="absolute inset-0 h-full w-full touch-none" aria-label="畫圓的區域"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
    </>
  );
}
