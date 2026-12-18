// Phone pads for the newer games: ice cream, circle drawing, magic duel.
import { useEffect, useRef, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { useGame, useRemaining } from '../../hooks/useGame';
import { IceCreamCone, Wand } from '../../components/svg/Fun';
import { PaperCard, ToyButton } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { circleScore, resample } from '../../lib/circleScore';
import { DUEL_TEAMS, duelTeamOf, type CircleState, type DuelState, type IcecreamState, type PlayerSelf } from '../../services/IGameClient';

function Secs({ endsAt }: { endsAt: number }) {
  const s = Math.ceil(useRemaining(endsAt) / 1000);
  return <span className="num-tab" style={{ color: s <= 3 ? 'var(--c-wolf)' : undefined }}>剩 {s} 秒</span>;
}

// ───────────────────────────── ice cream ─────────────────────────────
/** Squeeze speed in % per second: starts gentle, speeds up the longer you hold. */
const squeezeRate = (heldSec: number) => Math.min(45, 10 + 35 * heldSec);

export function IcecreamPad({ state, self }: { state: IcecreamState; self: PlayerSelf }) {
  const { client } = useGame();
  const mine = self.game?.game === 'icecream' ? self.game : undefined;
  const [amount, setAmount] = useState(mine?.amount ?? 0);
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(!!mine?.done);
  const amt = useRef(amount);
  const raf = useRef(0);
  const locked = done || !!mine?.done;

  const press = () => {
    if (locked || holding) return;
    haptics.tap();
    setHolding(true);
    const start = performance.now();
    let last = start;
    const step = (now: number) => {
      amt.current = Math.min(130, amt.current + squeezeRate((now - start) / 1000) * ((now - last) / 1000));
      last = now;
      setAmount(amt.current);
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  const release = () => {
    if (!holding) return;
    cancelAnimationFrame(raf.current);
    setHolding(false);
    void client.submitIcecream(Math.round(amt.current * 10) / 10, false);
    if (amt.current > 100) haptics.warn();
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const bust = amount > 100;
  const diff = amount - state.target;
  return (
    <>
      <PaperCard className="p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg">目標線 <span className="num-tab font-black" style={{ color: 'var(--c-wolf)' }}>{state.target}%</span></span>
          <Secs endsAt={state.endsAt} />
        </div>
        <p className="mt-1 text-fs-base font-black" role="status">
          {bust ? '溢出來了！這一杯不算分' : amount === 0 ? '按住下面的按鈕開始擠' : `${amount.toFixed(1)}%，${diff < 0 ? `還差 ${(-diff).toFixed(1)}%` : diff === 0 ? '剛剛好！' : `超過 ${diff.toFixed(1)}%（扣分加倍）`}`}
        </p>
      </PaperCard>
      <div className="flex min-h-0 flex-1 items-end justify-center">
        <IceCreamCone fill={amount / 100} target={state.target / 100} className="h-full max-h-[42dvh]" />
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <ToyButton tone={locked ? 'paper' : 'gold'} disabled={locked} data-pressed={holding}
          className="touch-none py-7 text-fs-2xl font-black" aria-label="按住擠冰淇淋"
          onPointerDown={e => { try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic */ } press(); }}
          onPointerUp={release} onPointerCancel={release} onContextMenu={e => e.preventDefault()}>
          {locked ? '已交出' : holding ? '擠擠擠…' : '按住擠'}
        </ToyButton>
        <ToyButton tone="grass" disabled={locked || holding || amount === 0} className="flex items-center gap-2 px-5 text-fs-lg font-black"
          onClick={() => { setDone(true); haptics.tap(); void client.submitIcecream(Math.round(amt.current * 10) / 10, true); }}>
          <Check className="size-6" strokeWidth={3} />完成
        </ToyButton>
      </div>
    </>
  );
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

// ───────────────────────────── magic duel ─────────────────────────────
export function DuelPad({ state, self }: { state: DuelState; self: PlayerSelf }) {
  const { client } = useGame();
  const mine = self.game?.game === 'duel' ? self.game : undefined;
  const team = mine?.team ?? duelTeamOf(self.player.tagNo);
  const [local, setLocal] = useState(0);
  const [flash, setFlash] = useState(false);
  const color = team ? 'var(--c-q-dia)' : 'var(--c-gold)';
  return (
    <>
      <PaperCard className="p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg font-black" style={{ color: team ? 'var(--c-q-dia)' : '#9A6500' }}>{DUEL_TEAMS[team]}</span>
          <Secs endsAt={state.endsAt} />
        </div>
        <p className="mt-1 text-fs-base">已施咒 <span className="num-tab text-fs-xl font-black">{Math.max(local, mine?.taps ?? 0)}</span> 次，看大螢幕的光束！</p>
      </PaperCard>
      <ToyButton aria-label="施咒" className="flex flex-1 flex-col items-center justify-center gap-4"
        style={{ background: color, color: team ? 'var(--c-paper)' : 'var(--c-ink)' }}
        onPointerDown={() => { haptics.tap(); setLocal(c => c + 1); setFlash(true); client.tap('duel'); }}
        onPointerUp={() => setFlash(false)} onPointerCancel={() => setFlash(false)} onPointerLeave={() => setFlash(false)}>
        <Wand glow={flash ? '#FFF4C2' : 'var(--c-paper)'} className="w-3/4 max-w-80 -rotate-12" />
        <span className="flex items-center gap-2 text-fs-2xl font-black"><Sparkles className="size-8" strokeWidth={2.5} />狂點施咒！</span>
      </ToyButton>
    </>
  );
}
