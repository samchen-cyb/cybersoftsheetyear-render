// 擠冰淇淋大賽 on the phone: a soft-serve machine pipes a rope from a fixed nozzle; the player holds the
// round pad and steers the cone under it in circles. Let go to finish the piece; a piece that spills,
// topples or slides off doesn't count. Several pieces fit in a round; the best finished one is scored.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGame, useRemaining } from '../../hooks/useGame';
import { PaperCard, ToyButton } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { BG, CreamTube, creamMaterial, frame, lights, makeCone, makeNozzle, makeRenderer } from '../../lib/swirl3d';
import { BEAD_MS, CONE_DEPTH, FALL_REASON, FLAVORS, MAX_BEADS, PAD_RANGE, PIECE_MS, ROPE_R, Swirl, packBeads, restingHeight, type BeadResult } from '../../services/softServe';
import type { IcecreamState, PlayerSelf } from '../../services/IGameClient';
import { Secs } from './FunPads';

const PAD_PX = 64;           // the dot moved this far = the cone moved one cone-radius
const SEND_MS = 600;
const NOZZLE_UP = 0.85;      // nozzle tip sits this far above the top of the swirl
// screen right / screen up mapped onto the ground, for a camera looking from (5.5, ·, 8)
const RIGHT = new THREE.Vector3(8, 0, -5.5).normalize();
const AWAY = new THREE.Vector3(-5.5, 0, -8).normalize();

type Phase = 'ready' | 'pouring' | 'done' | 'fell' | 'over';
interface Bit { mesh: THREE.Object3D; vy: number; vx: number; vz: number; spin: THREE.Vector3 }
interface Sim {
  sw: Swirl; no: number; flavor: number; phase: Phase; startAt: number; sent: number; lastSend: number; sending: boolean;
  target: THREE.Vector2; cone: THREE.Vector2; result?: BeadResult; dirtyFrom: number; nozzleY: number; top: number;
  bits: Bit[];
}

export function IcecreamPad({ state, self }: { state: IcecreamState; self: PlayerSelf }) {
  const { client } = useGame();
  const mine = self.game?.game === 'icecream' ? self.game : undefined;
  const box = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const pad = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const endsAt = useRef(state.endsAt);
  endsAt.current = state.endsAt;
  const left = useRemaining(state.endsAt);
  const [flavor, setFlavor] = useState(Math.abs(self.player.tagColor) % FLAVORS.length);
  const [phase, setPhase] = useState<Phase>('ready');
  const [cm, setCm] = useState(0);
  const [sag, setSag] = useState(false);
  const [why, setWhy] = useState('');
  const [made, setMade] = useState(mine?.piece ?? 0);
  const sim = useRef<Sim>({
    sw: new Swirl(), no: mine?.piece ?? 0, flavor, phase: 'ready', startAt: 0, sent: 0, lastSend: 0, sending: false,
    target: new THREE.Vector2(), cone: new THREE.Vector2(), dirtyFrom: 0, nozzleY: 1.1, top: 1.6, bits: [],
  });
  const api = useRef<{ finish: (status: 1 | 2, r?: BeadResult) => void; reset: (flavor: number) => void }>({ finish: () => {}, reset: () => {} });
  // the server may know of later pieces (after a reload): never reuse a number
  sim.current.no = Math.max(sim.current.no, mine?.piece ?? 0);

  // ── the scene
  useEffect(() => {
    const S = sim.current;
    const renderer = makeRenderer(cvs.current!);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(BG);
    lights(scene);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    const coneG = new THREE.Group(); coneG.add(makeCone()); scene.add(coneG);
    const mats = FLAVORS.map((_, i) => creamMaterial(i));
    const tube = new CreamTube(MAX_BEADS, ROPE_R, mats[S.flavor]); coneG.add(tube.mesh);
    const nozzle = makeNozzle(); scene.add(nozzle);
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(ROPE_R * 0.8, ROPE_R * 0.8, 1, 14), mats[S.flavor]);
    stream.geometry.translate(0, -0.5, 0);
    scene.add(stream);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.08 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -CONE_DEPTH - 0.02; coneG.add(shadow);
    let aspect = 1;
    const ro = new ResizeObserver(() => {
      if (!box.current) return;
      const r = box.current.getBoundingClientRect();
      renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
      aspect = r.width / Math.max(1, r.height);
    });
    ro.observe(box.current!);

    const send = (status: 0 | 1 | 2) => {
      if (S.sending && !status) return;
      const from = S.sent, upto = S.sw.beads.length, no = S.no;
      S.sending = true; S.lastSend = performance.now();
      void client.submitIcecream(no, from, packBeads(S.sw.beads.slice(from, upto)), S.flavor, status).then(r => {
        S.sending = false;
        if (no !== S.no) return;
        if (r.ok) { S.sent = Math.max(S.sent, upto); return; }
        const m = /^resync:(\d+)$/.exec(r.error ?? '');
        if (m) { S.sent = Math.min(Number(m[1]), S.sw.beads.length); if (status) send(status); }
      });
    };

    // split off the top of the swirl and let it tumble away
    const topple = (from: number, side: THREE.Vector2) => {
      const fallen = S.sw.beads.splice(from);
      if (fallen.length < 2) return;
      const t = new CreamTube(fallen.length, ROPE_R, mats[S.flavor]);
      t.update(fallen, 0, true);
      const g = new THREE.Group();
      const piv = fallen[0];
      g.position.set(piv.x + S.cone.x, piv.y, piv.z + S.cone.y);
      t.mesh.position.set(-piv.x, -piv.y, -piv.z);
      g.add(t.mesh); scene.add(g);
      const d = side.lengthSq() > 1e-4 ? side.clone().normalize() : new THREE.Vector2(1, 0);
      S.bits.push({ mesh: g, vy: 0.5, vx: d.x * 1.2, vz: d.y * 1.2, spin: new THREE.Vector3(d.y * 2.4, 0, -d.x * 2.4) });
      S.dirtyFrom = 0;
    };
    const drip = () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(ROPE_R * 1.1, 12, 10), mats[S.flavor]);
      m.position.set(0, S.nozzleY - 0.5, 0); scene.add(m);
      S.bits.push({ mesh: m, vy: -1, vx: 0, vz: 0, spin: new THREE.Vector3() });
    };

    api.current.finish = (status, result) => {
      if (S.phase !== 'pouring') return;
      S.phase = status === 1 ? 'done' : 'fell'; S.result = result;
      if (status === 2 && result) {
        if (result === 'spill') drip();
        else {
          // the part above where the column broke (or the outer top layer for a slide) falls off
          const pivotY = result === 'collapse' ? S.sw.pivot : Math.max(0, S.sw.peak - 1.1);
          let i = S.sw.beads.findIndex(b => b.y > pivotY + 0.05);
          if (i < 0) i = Math.max(0, S.sw.beads.length - 60);
          const last = S.sw.beads[S.sw.beads.length - 1];
          topple(i, new THREE.Vector2(last?.x ?? 1, last?.z ?? 0));
        }
        haptics.warn();
        setWhy(FALL_REASON[result as keyof typeof FALL_REASON] ?? '');
      } else haptics.tap();
      send(status);
      setPhase(S.phase); setCm(S.sw.cm); setSag(false);
    };

    let raf = 0, last = performance.now(), shownCm = -1, shownSag = false;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const k = 1 - Math.exp(-dt * 11);
      if (S.phase === 'pouring') {
        S.cone.x += (S.target.x - S.cone.x) * k; S.cone.y += (S.target.y - S.cone.y) * k;
        const due = Math.min(MAX_BEADS, Math.floor((now - S.startAt) / BEAD_MS));
        // after the phone slept, don't pile everything on one spot
        if (due - S.sw.beads.length > 6) S.startAt = now - S.sw.beads.length * BEAD_MS;
        while (S.phase === 'pouring' && S.sw.beads.length < Math.floor((now - S.startAt) / BEAD_MS)) {
          const before = S.sw.beads.length, wasSag = S.sw.sagging;
          const r = S.sw.lay(-S.cone.x, -S.cone.y);
          if (wasSag || S.sw.sagging) S.dirtyFrom = 0; else S.dirtyFrom = Math.min(S.dirtyFrom, before);
          if (r === 'full') api.current.finish(1, r);
          else if (r !== 'ok') api.current.finish(2, r);
        }
        if (S.phase === 'pouring' && (now - S.startAt >= PIECE_MS || Date.now() >= endsAtRef() - 250)) api.current.finish(1, 'full');
        if (S.phase === 'pouring' && now - S.lastSend >= SEND_MS) send(0);
        if (S.sw.cm !== shownCm) { shownCm = S.sw.cm; setCm(shownCm); }
        if (S.sw.sagging !== shownSag) { shownSag = S.sw.sagging; setSag(shownSag); if (shownSag) haptics.tap(); }
      }
      if (S.dirtyFrom < S.sw.beads.length + 1) { tube.update(S.sw.beads, S.dirtyFrom, S.phase === 'done'); S.dirtyFrom = S.sw.beads.length + 1; }
      coneG.position.set(S.cone.x, 0, S.cone.y);
      // the nozzle rides up with the swirl; the camera backs off to keep it all in view
      const under = restingHeight(S.sw.beads, -S.cone.x, -S.cone.y);
      const goalY = Math.max(1.1, S.sw.peak + NOZZLE_UP);
      S.nozzleY += (goalY - S.nozzleY) * (1 - Math.exp(-dt * 3));
      nozzle.position.set(0, S.nozzleY, 0);
      const tipY = S.nozzleY - 0.41;
      stream.visible = S.phase === 'pouring';
      const bottom = Number.isFinite(under) ? under + ROPE_R * 0.5 : -CONE_DEPTH - 1.5;
      stream.scale.y = Math.max(0.01, tipY - bottom); stream.position.y = tipY;
      S.top += (Math.max(1.6, S.nozzleY + 0.6) - S.top) * (1 - Math.exp(-dt * 2.5));
      frame(cam, aspect, S.top);
      for (const b of S.bits) {
        b.vy -= 9 * dt;
        b.mesh.position.x += b.vx * dt; b.mesh.position.y += b.vy * dt; b.mesh.position.z += b.vz * dt;
        b.mesh.rotation.x += b.spin.x * dt; b.mesh.rotation.z += b.spin.z * dt;
      }
      S.bits = S.bits.filter(b => {
        if (b.mesh.position.y > -CONE_DEPTH - 8) return true;
        scene.remove(b.mesh); return false;
      });
      renderer.render(scene, cam);
      raf = requestAnimationFrame(step);
    };
    const endsAtRef = () => endsAt.current;
    raf = requestAnimationFrame(step);

    api.current.reset = (fl: number) => {
      for (const b of S.bits) scene.remove(b.mesh);
      Object.assign(S, { sw: new Swirl(), sent: 0, bits: [], dirtyFrom: 0, result: undefined, flavor: fl });
      tube.mesh.material = mats[fl]; stream.material = mats[fl];
      tube.update([], 0);
    };
    if (import.meta.env.DEV) (window as unknown as { __swirl?: unknown }).__swirl = { S, press, move, release };
    return () => { cancelAnimationFrame(raf); ro.disconnect(); tube.dispose(); renderer.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // round over: a piece still being piped counts as finished
  useEffect(() => {
    if (left > 0) return;
    if (sim.current.phase === 'pouring') api.current.finish(1);
    sim.current.phase = 'over'; setPhase('over');
  }, [left]);

  function aimFrom(clientX: number, clientY: number) {
    if (!pad.current) return;
    const r = pad.current.getBoundingClientRect();
    let dx = (clientX - r.left - r.width / 2) / PAD_PX, dy = -(clientY - r.top - r.height / 2) / PAD_PX;
    const len = Math.hypot(dx, dy);
    if (len > PAD_RANGE) { dx *= PAD_RANGE / len; dy *= PAD_RANGE / len; }
    const S = sim.current;
    S.target.set(RIGHT.x * dx + AWAY.x * dy, RIGHT.z * dx + AWAY.z * dy);
    if (dot.current) dot.current.style.transform = `translate(${dx * PAD_PX}px, ${-dy * PAD_PX}px)`;
  }
  function press() {
    const S = sim.current;
    if (S.phase !== 'ready' || Date.now() >= endsAt.current - 1500) return;
    api.current.reset(flavor);
    S.no += 1; S.phase = 'pouring'; S.startAt = performance.now(); S.lastSend = 0;
    setMade(S.no); setPhase('pouring'); setCm(0); setWhy('');
    haptics.tap();
    void client.submitIcecream(S.no, 0, [], S.flavor, 0); // tells the stage this piece is on the go
    S.lastSend = performance.now();
  }
  function move(x: number, z: number) { sim.current.target.set(x, z); }
  function release() {
    if (dot.current) dot.current.style.transform = '';
    if (sim.current.phase === 'pouring') api.current.finish(1);
  }
  const again = () => {
    if (sim.current.phase === 'over') return; sim.current.phase = 'ready'; setPhase('ready'); setSag(false); };

  const best = mine?.best;
  const canAgain = left > 8000;
  const tip = phase === 'pouring'
    ? (sag ? '奶油柱快撐不住了，往旁邊繞！' : cm < 8 ? '先繞大圈打底，再慢慢往中心收' : '放開圓點就完成這一份')
    : phase === 'ready' ? '按住下方圓點，慢慢繞圈擠霜淇淋' : phase === 'over' ? '這一局結束了' : '可以換個口味再做一份';

  return (
    <>
      <PaperCard className="p-3">
        <div className="flex items-baseline justify-between">
          <span className="text-fs-lg">高度 <span className="num-tab text-fs-xl font-black">{cm.toFixed(1)}</span> cm</span>
          <Secs endsAt={state.endsAt} />
        </div>
        <p className="mt-0.5 text-fs-sm opacity-70">第 {Math.max(1, made)} 份・最佳 {best ? `${best.toFixed(1)} cm` : '—'}</p>
        <p className="mt-1 text-fs-base font-black" role="status" style={{ color: sag ? 'var(--c-wolf)' : undefined }}>{tip}</p>
      </PaperCard>
      <div ref={box} className="paper relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={cvs} className="absolute inset-0 h-full w-full" aria-label="霜淇淋機與甜筒" />
        {(phase === 'done' || phase === 'fell' || phase === 'over') && (
          <div className="absolute inset-x-3 top-3 rounded-2xl border-[3px] border-ink bg-paper/95 p-3 text-center">
            {phase === 'fell' ? <>
              <p className="text-fs-xl font-black" style={{ color: 'var(--c-wolf)' }}>倒了！這份不算</p>
              <p className="text-fs-base">{why}</p>
            </> : phase === 'done' ? <p className="text-fs-xl font-black">完成！{cm.toFixed(1)} cm</p>
              : <p className="text-fs-xl font-black">時間到，看大螢幕排名</p>}
            {phase !== 'over' && (canAgain
              ? <ToyButton className="mt-2 w-full" onClick={again}>再做一份</ToyButton>
              : <p className="mt-1 text-fs-sm opacity-70">時間不夠再做一份了</p>)}
          </div>
        )}
      </div>
      <div className="flex items-center gap-3">
        <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="口味">
          {FLAVORS.map((f, i) => (
            <button key={f.name} type="button" role="radio" aria-checked={flavor === i} disabled={phase === 'pouring'}
              onClick={() => setFlavor(i)}
              className="flex items-center gap-1.5 rounded-full border-[3px] border-ink px-2.5 py-1 text-fs-sm font-black disabled:opacity-50"
              style={{ background: flavor === i ? f.color : 'var(--c-paper)' }}>
              <span className="inline-block size-3 rounded-full border-2 border-ink" style={{ background: f.color }} />{f.name}
            </button>
          ))}
        </div>
        <div ref={pad} className="relative mx-auto grid size-[150px] shrink-0 touch-none place-items-center rounded-full border-[3px] border-ink bg-paper"
          style={{ opacity: phase === 'ready' || phase === 'pouring' ? 1 : 0.45 }}
          onPointerDown={e => { try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic */ } aimFrom(e.clientX, e.clientY); press(); }}
          onPointerMove={e => { if (sim.current.phase === 'pouring') aimFrom(e.clientX, e.clientY); }}
          onPointerUp={release} onPointerCancel={release}
          aria-label="按住並繞圈移動甜筒，放開完成">
          <div className="pointer-events-none absolute inset-[22%] rounded-full border-2 border-dashed border-ink/30" />
          <div ref={dot} className="pointer-events-none size-14 rounded-full border-[3px] border-ink"
            style={{ background: FLAVORS[flavor].color, animation: phase === 'ready' ? 'breathe 1.6s infinite' : undefined }} />
        </div>
      </div>
    </>
  );
}
