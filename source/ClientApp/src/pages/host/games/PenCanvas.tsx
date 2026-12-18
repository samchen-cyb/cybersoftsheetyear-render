import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { PlayerTag } from '../../../services/IGameClient';

/**
 * Canvas flock for the lottery pen: every pool member is drawn (300+ sheep at 60 fps) from
 * pre-rasterised sprites, so the DOM stays tiny no matter how many people joined.
 */
export interface PenHandle {
  /** position of a sheep in % of the canvas box */
  pos(id: string): { x: number; y: number } | null;
  hide(id: string): void;
  showAll(): void;
}

const TAG = ['#FF7A45', '#3A86FF', '#8E5CF7', '#2EC4B6', '#F15BB5', '#9BC53D', '#00BBF9', '#FF9F1C'];

function spriteSvg(tag: string, frame: 0 | 1) {
  const legs = frame === 0
    ? '<rect x="22" y="44" width="7" height="18" rx="3"/><rect x="52" y="44" width="7" height="18" rx="3"/>'
    : '<rect x="30" y="44" width="7" height="18" rx="3"/><rect x="60" y="44" width="7" height="18" rx="3"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 66" width="180" height="132">
<g fill="#18181B">${legs}</g>
<path d="M14 34 a12 12 0 0 1 10-16 a13 13 0 0 1 22-6 a13 13 0 0 1 22 6 a11 11 0 0 1 6 18 a11 11 0 0 1 -12 12 a13 13 0 0 1 -22 2 a12 12 0 0 1 -18 -4 a10 10 0 0 1 -8 -12z" transform="translate(3 3)" fill="#18181B"/>
<path d="M14 34 a12 12 0 0 1 10-16 a13 13 0 0 1 22-6 a13 13 0 0 1 22 6 a11 11 0 0 1 6 18 a11 11 0 0 1 -12 12 a13 13 0 0 1 -22 2 a12 12 0 0 1 -18 -4 a10 10 0 0 1 -8 -12z" fill="#FAF6EE" stroke="#18181B" stroke-width="3.5"/>
<ellipse cx="76" cy="30" rx="10" ry="13" fill="#18181B" transform="rotate(-12 76 30)"/>
<circle cx="79" cy="27" r="2.6" fill="#FAF6EE"/>
<rect x="62" y="20" width="10" height="8" rx="2" fill="${tag}" stroke="#18181B" stroke-width="2"/>
</svg>`;
}

function loadSprite(svg: string) {
  return new Promise<HTMLImageElement>(res => {
    const img = new Image();
    img.onload = () => res(img);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

interface Mover { id: string; c: number; u: number; v: number; tu: number; tv: number; speed: number; flip: boolean; phase: number; hidden: boolean }

export const PenCanvas = forwardRef<PenHandle, { players: PlayerTag[]; frozen?: Set<string> }>(function PenCanvas({ players, frozen }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const movers = useRef(new Map<string, Mover>());
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;

  // keep the flock in sync with the pool without resetting existing sheep
  useEffect(() => {
    const m = movers.current;
    const ids = new Set(players.map(p => p.id));
    for (const id of m.keys()) if (!ids.has(id)) m.delete(id);
    for (const p of players) {
      if (m.has(p.id)) continue;
      const [u, v] = randomInPen();
      m.set(p.id, { id: p.id, c: p.tagColor - 1, u, v, tu: u, tv: v, speed: 0.04 + Math.random() * 0.05, flip: Math.random() < 0.5, phase: Math.random() * 10, hidden: false });
    }
  }, [players]);

  useImperativeHandle(ref, () => ({
    pos(id) {
      const s = movers.current.get(id);
      if (!s) return null;
      return { x: 50 + s.u * 40, y: 54 + s.v * 30 };
    },
    hide(id) { const s = movers.current.get(id); if (s) s.hidden = true; },
    showAll() { for (const s of movers.current.values()) s.hidden = false; },
  }), []);

  useEffect(() => {
    let raf = 0, alive = true;
    const cv = canvas.current!;
    const ctx = cv.getContext('2d')!;
    let images: HTMLImageElement[][] = [];
    void Promise.all(TAG.map(t => Promise.all([loadSprite(spriteSvg(t, 0)), loadSprite(spriteSvg(t, 1))]))).then(s => { images = s; bakedFor = ''; });
    // SVG images are re-rasterised on every drawImage; bake them once per size into bitmaps
    // (8 colours × 2 walk frames × 2 facings) so each frame is just cheap bitmap blits.
    let baked: HTMLCanvasElement[] = [];
    let bakedFor = '';
    const bake = (w: number, h: number, dpr: number) => {
      const key = `${w}x${h}@${dpr}`;
      if (key === bakedFor || !images.length) return;
      bakedFor = key;
      baked = [];
      for (let c = 0; c < 8; c++) for (let f = 0; f < 2; f++) for (let flip = 0; flip < 2; flip++) {
        const b = document.createElement('canvas');
        b.width = Math.ceil(w * dpr); b.height = Math.ceil(h * dpr);
        const bx = b.getContext('2d')!;
        if (flip) { bx.translate(b.width, 0); bx.scale(-1, 1); }
        bx.drawImage(images[c][f], 0, 0, b.width, b.height);
        baked[(c * 2 + f) * 2 + flip] = b;
      }
    };
    let last = performance.now();
    let order: Mover[] = [];
    let frame = 0;
    const loop = (t: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const W = cv.clientWidth, H = cv.clientHeight;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      const n = movers.current.size;
      const sw = Math.round(Math.max(34, Math.min(90, W / Math.sqrt(n + 4) * 0.62)));
      const sh = Math.round(sw * (66 / 90));
      bake(sw, sh, dpr);
      if (frame++ % 15 === 0 || order.length !== n) order = [...movers.current.values()].sort((a, b) => a.v - b.v); // depth order
      const frozenSet = frozenRef.current;
      const bw = sw * dpr, bh = sh * dpr;
      for (const s of order) {
        if (!frozenSet?.has(s.id)) {
          const du = s.tu - s.u, dv = s.tv - s.v, d = Math.hypot(du, dv);
          if (d < 0.02) { [s.tu, s.tv] = randomNear(s.u, s.v); } else {
            const step = Math.min(d, s.speed * dt);
            s.u += (du / d) * step; s.v += (dv / d) * step;
            s.flip = du < 0;
          }
          s.phase += dt * 6;
        }
        if (s.hidden || !baked.length) continue;
        const x = (W * (0.5 + s.u * 0.4)) * dpr - bw / 2, y = (H * (0.54 + s.v * 0.3)) * dpr - bh / 2;
        const img = baked[((s.c % 8) * 2 + (Math.floor(s.phase) % 2)) * 2 + (s.flip ? 1 : 0)];
        ctx.drawImage(img, x | 0, y | 0);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, []);

  return <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />;
});

function randomInPen(): [number, number] {
  for (;;) {
    const u = Math.random() * 2 - 1, v = Math.random() * 2 - 1;
    if (u * u + v * v < 0.85) return [u, v];
  }
}
function randomNear(u: number, v: number): [number, number] {
  for (let i = 0; i < 10; i++) {
    const nu = u + (Math.random() - 0.5) * 0.5, nv = v + (Math.random() - 0.5) * 0.4;
    if (nu * nu + nv * nv < 0.85) return [nu, nv];
  }
  return randomInPen();
}
