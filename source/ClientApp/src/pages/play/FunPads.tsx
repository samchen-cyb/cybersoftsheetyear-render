// Phone pads for the newer games: soft-serve swirl, circle drawing, magic duel.
import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useGame, useRemaining, useServerNow } from '../../hooks/useGame';
import { Wand } from '../../components/svg/Fun';
import { PaperCard, ToyButton } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { circleScore, resample } from '../../lib/circleScore';
import { CONE_H, CONE_W, RING_DRAW_H, catchHalf, flavorOf, ringY, ringsOf, supportOf, type Ring } from '../../lib/softServe';
import { DUEL_TEAMS, ICE_FLOW, ICE_ROPE, duelTeamOf, iceFallReason, iceRopeFor, iceStands, type CircleState, type DuelState, type IcecreamState, type PlayerSelf } from '../../services/IGameClient';

export function Secs({ endsAt }: { endsAt: number }) {
  const s = Math.ceil(useRemaining(endsAt) / 1000);
  return <span className="num-tab" style={{ color: s <= 3 ? 'var(--c-wolf)' : undefined }}>剩 {s} 秒</span>;
}

// ───────────────────────────── ice cream: soft-serve swirl ─────────────────────────────
// World units (see lib/softServe): the cone rim is at y = 0, y grows upwards. The machine's nozzle is
// fixed at x = 0; the player slides the cone under it, so the rope lands at u = -coneX on the swirl.
const FIELD = 190;            // half-width of the playfield
const GRAVITY = 1700;         // units / s², for falling drips and toppled rings
const INK_HEX = '#18181B';

/** ctx.roundRect without relying on it (older iOS Safari lacks it). */
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

interface Bit { x: number; y: number; vx: number; vy: number; rot: number; vr: number; w: number; h: number }
interface Piping { min: number; max: number; len: number; path: number[]; dir: number; ext: number; turned: boolean }
const piping = (u: number): Piping => ({ min: u, max: u, len: 0, path: [u], dir: 0, ext: u, turned: false });
/** sliding back this far from the furthest point counts as turning round */
const TURN = 6;

interface Swirl {
  /** the ring being piped: its extent, rope laid, path, sweep direction and furthest point, whether it turned */
  rings: Ring[]; cur: Piping | null;
  coneX: number; flowing: boolean; streamY: number; fallen: boolean; over: boolean; missing: boolean;
  bits: Bit[]; lastDrip: number; camY: number; last: number; w: number; h: number; unit: number;
}

const flat = (rings: Ring[]) => rings.flatMap(r => [r.c, r.w]);

export function IcecreamPad({ state, self }: { state: IcecreamState; self: PlayerSelf }) {
  const { client } = useGame();
  const serverNow = useServerNow();
  const mine = self.game?.game === 'icecream' ? self.game : undefined;
  const box = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const sim = useRef<Swirl | null>(null);
  const endsAt = useRef(state.endsAt);
  endsAt.current = state.endsAt;
  const flavor = flavorOf(self.player.tagColor);
  const [rings, setRings] = useState(Math.floor((mine?.rings.length ?? 0) / 2));
  const [msg, setMsg] = useState(mine?.fallen ? '倒了，看大螢幕' : '點一下畫面，冰淇淋機開始擠');
  const [phase, setPhase] = useState<'ready' | 'flowing' | 'fallen' | 'over'>(mine?.fallen ? 'fallen' : (mine?.rings.length ?? 0) > 0 ? 'flowing' : 'ready');
  const [warn, setWarn] = useState(false);

  useEffect(() => {
    const c = cvs.current!, b = box.current!;
    const ctx = c.getContext('2d')!;
    const resumed = ringsOf(mine?.rings ?? []);
    const S: Swirl = { rings: resumed, cur: null, coneX: 0, flowing: resumed.length > 0 && !mine?.fallen, streamY: 0,
      fallen: !!mine?.fallen, over: false, missing: false, bits: [], lastDrip: 0, camY: -CONE_H - 30, last: performance.now(), w: 0, h: 0, unit: 1 };
    sim.current = S;
    if (import.meta.env.DEV) (window as unknown as { __swirl?: Swirl }).__swirl = S; // lets the dev playtest script steer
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

    /** the swirl falls: everything tumbles off towards the side it leaned */
    const topple = (all: Ring[]) => {
      const com = all.reduce((a, r) => a + r.c * r.w, 0) / all.reduce((a, r) => a + r.w, 0);
      const dir = com >= 0 ? 1 : -1;
      all.forEach((r, k) => S.bits.push({ x: S.coneX + r.c, y: ringY(k), w: r.w, h: RING_DRAW_H,
        vx: dir * (60 + k * 14 + Math.random() * 60), vy: 120 + Math.random() * 120, rot: 0, vr: dir * (1 + k * 0.25 + Math.random()) }));
      S.rings = []; S.cur = null; S.fallen = true; S.flowing = false;
      haptics.caught();
    };

    const finishRing = (u: number) => {
      const cur = S.cur!;
      const ring = { c: Math.round((cur.min + cur.max) / 2), w: Math.round(cur.max - cur.min + ICE_ROPE) };
      const next = [...S.rings, ring];
      const why = iceFallReason(flat(next));
      if (why) {
        void client.submitIcecream(flat(S.rings), true);
        topple(next);
        setPhase('fallen'); setWarn(false);
        setMsg(why === 'lean' ? '歪太多了，整支冰淇淋倒下來' : '下面那圈太窄，撐不住上面的重量');
        return;
      }
      S.rings = next;
      S.cur = piping(u);
      setRings(next.length);
      void client.submitIcecream(flat(next), false);
      haptics.tap();
      if (next.length % 5 === 0) setMsg(`${next.length} 圈了，越上面要越窄！`);
    };

    let raf = 0;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - S.last) / 1000);
      S.last = now;
      const { unit, w, h } = S;
      const VH = h / unit;
      const n = S.rings.length;
      if (!S.over && serverNow() >= endsAt.current) {
        S.over = true; S.flowing = false;
        if (!S.fallen) { setPhase('over'); setMsg(`時間到！疊了 ${S.rings.length} 圈`); }
      }

      // camera keeps the growing top a little below the middle
      const camT = Math.max(-CONE_H - 30, ringY(n) - VH * 0.45);
      S.camY += (camT - S.camY) * Math.min(1, dt * 3);
      const sy = (y: number) => h - (y - S.camY) * unit;
      const sx = (x: number) => (x + FIELD) * unit;
      const nozzleY = S.camY + VH - 78;
      const contactY = ringY(n) + ICE_ROPE / 2;

      // ── pour
      if (S.flowing) {
        // the stream's front falls from the nozzle; once it touches the swirl it keeps coming
        if (S.streamY === 0) S.streamY = nozzleY;
        S.streamY = Math.max(contactY, S.streamY - 900 * dt);
        if (S.streamY <= contactY + 0.5) {
          const u = -S.coneX;
          const sup = supportOf(S.rings, n);
          S.missing = Math.abs(u - sup.c) > catchHalf(sup.half);
          if (S.missing) {
            // nothing under the nozzle: it drips past the swirl (the ring being piped stays as it is)
            if (now - S.lastDrip > 160) { S.lastDrip = now; S.bits.push({ x: 0, y: contactY, w: ICE_ROPE, h: ICE_ROPE, vx: 0, vy: -40, rot: 0, vr: 0 }); }
          } else {
            if (!S.cur) S.cur = piping(u);
            const cur = S.cur;
            cur.min = Math.min(cur.min, u); cur.max = Math.max(cur.max, u);
            cur.len += ICE_FLOW * dt;
            if (Math.abs(u - cur.path[cur.path.length - 1]) > 1.5) cur.path.push(u);
            // one ring is one sweep across: it ends when the cone turns round (and enough rope is down);
            // holding still just coils the rope into a narrow ring
            if (cur.dir === 0) { if (Math.abs(u - cur.ext) > 4) { cur.dir = Math.sign(u - cur.ext); cur.ext = u; } }
            else if ((u - cur.ext) * cur.dir > 0) cur.ext = u;
            else if ((cur.ext - u) * cur.dir > TURN) cur.turned = true;
            const need = iceRopeFor(cur.max - cur.min + ICE_ROPE);
            if (cur.len >= need && (cur.turned || (cur.dir === 0 && cur.len >= ICE_ROPE * 1.6))) finishRing(u);
          }
        }
      }
      // would the ring being piped topple the swirl? tint it red as a warning
      const cur = S.cur;
      const risky = !!cur && !S.fallen && !iceStands(flat([...S.rings, { c: Math.round((cur.min + cur.max) / 2), w: Math.round(cur.max - cur.min + ICE_ROPE) }]));
      setWarn(risky);
      for (const d of S.bits) { d.vy -= GRAVITY * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt; }
      S.bits = S.bits.filter(d => d.y > S.camY - 300);

      // ── draw
      ctx.clearRect(0, 0, w, h);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.font = `900 ${Math.max(12, 16 * unit)}px "Noto Sans TC", sans-serif`;
      for (let lv = 5; lv <= 60; lv += 5) {
        const y = sy(ringY(lv - 1));
        if (y < -20 || y > h + 20) continue;
        ctx.strokeStyle = 'rgba(24,24,27,.18)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(24,24,27,.45)'; ctx.fillText(`${lv} 圈`, 8, y - 6);
      }
      const capsule = (x: number, y: number, cw: number, ch: number, fill: string, rot = 0) => {
        ctx.save(); ctx.translate(sx(x), sy(y)); ctx.rotate(rot); ctx.scale(unit, unit);
        roundRect(ctx, -cw / 2, -ch / 2, cw, ch, Math.min(ch, cw) / 2);
        ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK_HEX; ctx.stroke();
        ctx.restore();
      };
      // cone
      ctx.save(); ctx.translate(sx(S.coneX), sy(0)); ctx.scale(unit, unit);
      ctx.beginPath(); ctx.moveTo(-CONE_W / 2, 0); ctx.lineTo(CONE_W / 2, 0); ctx.lineTo(0, CONE_H); ctx.closePath();
      ctx.fillStyle = '#C98F57'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK_HEX; ctx.stroke();
      ctx.strokeStyle = '#8A5A2E'; ctx.lineWidth = 5;
      for (const i of [-1, 0, 1]) {
        ctx.beginPath(); ctx.moveTo(i * 30 - 20, 4); ctx.lineTo(i * 10 + 8, CONE_H - 30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i * 30 + 20, 4); ctx.lineTo(i * 10 - 8, CONE_H - 30); ctx.stroke();
      }
      roundRect(ctx, -CONE_W / 2 - 6, -9, CONE_W + 12, 18, 9); ctx.fillStyle = '#C98F57'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK_HEX; ctx.stroke();
      ctx.restore();
      // finished rings ride with the cone, unaffected by how it moves
      S.rings.forEach((r, k) => capsule(S.coneX + r.c, ringY(k), r.w, RING_DRAW_H, flavor));
      // the ring being piped: the rope's actual path
      if (cur && cur.path.length) {
        const y = sy(ringY(n));
        for (const [lw, col] of [[ICE_ROPE + 10, INK_HEX], [ICE_ROPE, risky ? '#F4A0A6' : flavor]] as const) {
          ctx.strokeStyle = col; ctx.lineWidth = lw * unit;
          ctx.beginPath();
          cur.path.forEach((u, i) => { const x = sx(S.coneX + u); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
          if (!S.missing) ctx.lineTo(sx(0), y);
          ctx.stroke();
        }
      }
      for (const d of S.bits) capsule(d.x, d.y, d.w, d.h, flavor, d.rot);
      // the stream
      if (S.flowing && S.streamY) {
        const bottom = S.missing ? S.camY - 20 : S.streamY;
        for (const [lw, col] of [[ICE_ROPE * 0.7 + 8, INK_HEX], [ICE_ROPE * 0.7, flavor]] as const) {
          ctx.strokeStyle = col; ctx.lineWidth = lw * unit;
          ctx.beginPath(); ctx.moveTo(sx(0), sy(nozzleY)); ctx.lineTo(sx(0), sy(bottom)); ctx.stroke();
        }
      }
      // the machine, fixed above the middle
      ctx.save(); ctx.translate(sx(0), sy(nozzleY)); ctx.scale(unit, unit);
      ctx.fillStyle = '#FAF6EE'; ctx.strokeStyle = INK_HEX; ctx.lineWidth = 6;
      roundRect(ctx, -90, -150, 180, 110, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#F7B7C8'; roundRect(ctx, -70, -132, 140, 40, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#C9CED6'; ctx.beginPath(); ctx.moveTo(-26, -40); ctx.lineTo(26, -40); ctx.lineTo(14, -6); ctx.lineTo(-14, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = S.flowing ? '#3DDC84' : '#E63946'; ctx.beginPath(); ctx.arc(62, -64, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const drag = (e: React.PointerEvent) => {
    const S = sim.current;
    if (!S || S.fallen || S.over) return;
    const r = cvs.current!.getBoundingClientRect();
    S.coneX = Math.max(-FIELD + 66, Math.min(FIELD - 66, (e.clientX - r.left) / S.unit - FIELD));
  };
  const start = () => {
    const S = sim.current;
    if (!S || S.flowing || S.fallen || S.over) return;
    S.flowing = true; S.streamY = 0;
    haptics.tap();
    setPhase('flowing'); setMsg('左右拖曳甜筒，把冰淇淋繞成一圈一圈');
  };

  return (
    <>
      <PaperCard className="p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg">已疊 <span className="num-tab text-fs-xl font-black">{rings}</span> 圈</span>
          <Secs endsAt={state.endsAt} />
        </div>
        <p className="mt-1 text-fs-base font-black" role="status" style={{ color: warn || phase === 'fallen' ? 'var(--c-wolf)' : undefined }}>
          {warn && phase === 'flowing' ? '這一圈太歪或太窄，會倒！' : msg}
        </p>
      </PaperCard>
      <div ref={box} className="paper relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={cvs} className="absolute inset-0 h-full w-full touch-none" aria-label="冰淇淋機與甜筒，左右拖曳甜筒"
          onPointerDown={e => { try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic */ } drag(e); start(); }}
          onPointerMove={e => { if (e.buttons || e.pointerType === 'touch') drag(e); }} />
        {phase === 'ready' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[18%] text-center text-fs-2xl font-black" style={{ animation: 'breathe 1.6s infinite' }}>點一下開始擠</div>
        )}
        {phase === 'fallen' && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-paper/60 text-center">
            <div className="px-4">
              <p className="text-fs-2xl font-black" style={{ color: 'var(--c-wolf)' }}>倒了！</p>
              <p className="text-fs-xl font-black">倒下前疊到 {rings} 圈</p>
              <p className="mt-2 text-fs-base">{msg}</p>
            </div>
          </div>
        )}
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
