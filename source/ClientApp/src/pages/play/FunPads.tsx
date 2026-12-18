// Phone pads for the newer games: ice-cream tower, circle drawing, magic duel.
import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useGame, useRemaining, useServerNow } from '../../hooks/useGame';
import { Wand } from '../../components/svg/Fun';
import { PaperCard, ToyButton } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { circleScore, resample } from '../../lib/circleScore';
import { CONE_H, CONE_W, conePath, flavorOf, scoopPath, scoopY, towerXs } from '../../lib/iceTower';
import { DUEL_TEAMS, ICE_CATCH, duelTeamOf, iceTopple, type CircleState, type DuelState, type IcecreamState, type PlayerSelf } from '../../services/IGameClient';

export function Secs({ endsAt }: { endsAt: number }) {
  const s = Math.ceil(useRemaining(endsAt) / 1000);
  return <span className="num-tab" style={{ color: s <= 3 ? 'var(--c-wolf)' : undefined }}>剩 {s} 秒</span>;
}

// ───────────────────────────── ice cream tower ─────────────────────────────
// World units: a scoop is 100 wide (see lib/iceTower). y grows upwards; the cone tip sits at y = 0.
const FIELD = 190;          // half-width of the playfield
const GRAVITY = 1700;       // units / s²
const INK_HEX = '#18181B';
const SCOOP = new Path2D(scoopPath());
const CONE = new Path2D(conePath());

/** ctx.roundRect without relying on it (older iOS Safari lacks it). */
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

interface Falling { x: number; y: number; vy: number; missed: boolean; flavor: string }
interface Debris { x: number; y: number; vx: number; vy: number; rot: number; vr: number; flavor: string }
interface Sim {
  offs: number[]; coneX: number; falling: Falling[]; debris: Debris[]; drops: number;
  phase: number; nextDrop: number; camY: number; last: number; over: boolean;
  w: number; h: number; unit: number;
}

export function IcecreamPad({ state, self }: { state: IcecreamState; self: PlayerSelf }) {
  const { client } = useGame();
  const serverNow = useServerNow();
  const mine = self.game?.game === 'icecream' ? self.game : undefined;
  const box = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const sim = useRef<Sim | null>(null);
  const endsAt = useRef(state.endsAt);
  endsAt.current = state.endsAt;
  const seed = self.player.tagColor;
  const [height, setHeight] = useState(mine?.stack.length ?? 0);
  const [best, setBest] = useState(mine?.stack.length ?? 0);
  const [msg, setMsg] = useState('拖曳甜筒，接住冰淇淋！');
  const [over, setOver] = useState(false);

  useEffect(() => {
    const c = cvs.current!, b = box.current!;
    const ctx = c.getContext('2d')!;
    const S: Sim = { offs: [...(mine?.stack ?? [])], coneX: 0, falling: [], debris: [], drops: 0, phase: 0,
      nextDrop: performance.now() + 600, camY: -40, last: performance.now(), over: false, w: 0, h: 0, unit: 1 };
    sim.current = S;
    if (import.meta.env.DEV) (window as unknown as { __ice?: Sim }).__ice = S; // lets the dev playtest script steer
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      S.w = b.clientWidth; S.h = b.clientHeight;
      c.width = S.w * dpr; c.height = S.h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      S.unit = S.w / (FIELD * 2);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);

    const report = () => {
      setHeight(S.offs.length);
      setBest(v => Math.max(v, S.offs.length));
      void client.submitIcecream([...S.offs]);
    };
    const land = (f: Falling) => {
      const xs = towerXs(S.offs);
      const top = S.offs.length ? xs[xs.length - 1] : 0;
      const dx = f.x - (S.coneX + top);
      if (Math.abs(dx) > ICE_CATCH) { f.missed = true; return false; }
      S.offs.push(Math.round(dx));
      const k = iceTopple(S.offs);
      if (k < 0) {
        haptics.tap();
        setMsg(S.offs.length % 5 === 0 ? `${S.offs.length} 球了，繼續！` : Math.abs(dx) < 12 ? '正中央！' : '接到了！');
      } else {
        // everything from scoop k up slides off, towards the side it was leaning
        const all = towerXs(S.offs);
        const support = k === 0 ? 0 : all[k - 1];
        const com = all.slice(k).reduce((a, x) => a + x, 0) / (all.length - k);
        const dir = com >= support ? 1 : -1;
        for (let i = k; i < all.length; i++) {
          S.debris.push({ x: S.coneX + all[i], y: scoopY(i), vx: dir * (110 + Math.random() * 120), vy: 160 + Math.random() * 160,
            rot: 0, vr: dir * (2 + Math.random() * 3), flavor: flavorOf(seed, i) });
        }
        const lost = all.length - k;
        S.offs.splice(k);
        haptics.warn();
        setMsg(`疊歪了，倒了 ${lost} 球！`);
      }
      report();
      return true;
    };

    let raf = 0;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - S.last) / 1000);
      S.last = now;
      const { unit, w, h } = S;
      const VH = h / unit;
      const n = S.offs.length;
      if (!S.over && serverNow() >= endsAt.current) { S.over = true; setOver(true); setMsg('時間到！看大螢幕'); }

      // camera keeps the top of the tower a little below the middle
      const camT = Math.max(-40, scoopY(n) - VH * 0.52);
      S.camY += (camT - S.camY) * Math.min(1, dt * 4);
      const sy = (y: number) => h - (y - S.camY) * unit;
      const sx = (x: number) => (x + FIELD) * unit;

      // the machine sweeps faster the higher you go
      S.phase += dt * Math.min(3.4, 1.25 + n * 0.08);
      const mx = (FIELD - 70) * Math.sin(S.phase);
      const my = S.camY + VH - 46;
      if (!S.over && now >= S.nextDrop) {
        S.falling.push({ x: mx, y: my - 44, vy: -60, missed: false, flavor: flavorOf(seed, n) });
        S.drops++;
        S.nextDrop = now + Math.max(720, 1250 - n * 26);
      }
      for (const f of S.falling) {
        f.vy -= GRAVITY * dt; f.y += f.vy * dt;
        if (!f.missed && f.y <= scoopY(S.offs.length)) {
          f.flavor = flavorOf(seed, S.offs.length);
          if (land(f)) f.y = -1e9; // consumed
        }
      }
      S.falling = S.falling.filter(f => f.y > S.camY - 200);
      for (const d of S.debris) { d.vy -= GRAVITY * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt; }
      S.debris = S.debris.filter(d => d.y > S.camY - 300);

      // ── draw
      ctx.clearRect(0, 0, w, h);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      // height marks every 5 scoops
      ctx.font = `900 ${Math.max(12, 15 * unit * 1.1)}px "Noto Sans TC", sans-serif`;
      for (let lv = 5; lv <= 80; lv += 5) {
        const y = sy(scoopY(lv - 1));
        if (y < -20 || y > h + 20) continue;
        ctx.strokeStyle = 'rgba(24,24,27,.18)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(24,24,27,.45)'; ctx.fillText(`${lv} 球`, 8, y - 6);
      }
      const shape = (path: Path2D, x: number, y: number, fill: string, rot = 0) => {
        ctx.save(); ctx.translate(sx(x), sy(y)); ctx.rotate(rot); ctx.scale(unit, unit);
        ctx.fillStyle = fill; ctx.fill(path);
        ctx.lineWidth = 6; ctx.strokeStyle = INK_HEX; ctx.stroke(path);
        ctx.restore();
      };
      // cone + tower
      shape(CONE, S.coneX, 0, '#C98F57');
      ctx.save(); ctx.translate(sx(S.coneX), sy(CONE_H)); ctx.scale(unit, unit);
      ctx.fillStyle = '#C98F57'; ctx.strokeStyle = INK_HEX; ctx.lineWidth = 6;
      roundRect(ctx, -CONE_W / 2 - 6, -9, CONE_W + 12, 18, 9); ctx.fill(); ctx.stroke();
      ctx.restore();
      const xs = towerXs(S.offs);
      xs.forEach((x, i) => shape(SCOOP, S.coneX + x, scoopY(i), flavorOf(seed, i)));
      // a falling scoop already wears the flavour it will have once it lands
      for (const f of S.falling) shape(SCOOP, f.x, f.y, f.missed ? f.flavor : flavorOf(seed, S.offs.length));
      for (const d of S.debris) shape(SCOOP, d.x, d.y, d.flavor, d.rot);
      // machine on its rail
      const ry = sy(my + 34);
      ctx.strokeStyle = INK_HEX; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, ry); ctx.lineTo(w, ry); ctx.stroke();
      ctx.save(); ctx.translate(sx(mx), sy(my)); ctx.scale(unit, unit);
      ctx.fillStyle = '#F7B7C8'; ctx.strokeStyle = INK_HEX; ctx.lineWidth = 6;
      roundRect(ctx, -52, -46, 104, 64, 14); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FAF6EE'; ctx.beginPath(); ctx.moveTo(-18, 18); ctx.lineTo(18, 18); ctx.lineTo(0, 44); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK_HEX; ctx.beginPath(); ctx.arc(-22, -16, 6, 0, Math.PI * 2); ctx.arc(22, -16, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const drag = (e: React.PointerEvent) => {
    const S = sim.current;
    if (!S || S.over) return;
    const r = cvs.current!.getBoundingClientRect();
    S.coneX = Math.max(-FIELD + 64, Math.min(FIELD - 64, (e.clientX - r.left) / S.unit - FIELD));
  };

  return (
    <>
      <PaperCard className="p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg">已疊 <span className="num-tab text-fs-xl font-black">{height}</span> 球{best > height ? <span className="text-fs-sm text-on-soft">（最高 {best}）</span> : null}</span>
          <Secs endsAt={state.endsAt} />
        </div>
        <p className="mt-1 text-fs-base font-black" role="status">{msg}</p>
      </PaperCard>
      <div ref={box} className="paper relative min-h-0 flex-1 overflow-hidden" style={{ opacity: over ? 0.75 : 1 }}>
        <canvas ref={cvs} className="absolute inset-0 h-full w-full touch-none" aria-label="拖曳甜筒接冰淇淋"
          onPointerDown={e => { try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic */ } drag(e); }}
          onPointerMove={e => { if (e.buttons || e.pointerType === 'touch') drag(e); }} />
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
