// Three.js pieces for 擠冰淇淋大賽: waffle cone, piped-cream tube, nozzle, camera framing, and a
// shared off-screen renderer that turns a finished ice cream into a picture for the stage.
import * as THREE from 'three';
import { CONE_DEPTH, FLAVORS, ROPE_R, unpackBeads, type Bead } from '../services/softServe';

const SIDES = 18;            // around the rope; six ridges give the piped-star look
const RIDGES = 6;
export const BG = '#F8F1E3';

// ───────────────────────────── cone ─────────────────────────────
let waffleTex: THREE.CanvasTexture | null = null;
/** A diagonal waffle grid painted once and wrapped round the cone. */
function waffle() {
  if (waffleTex) return waffleTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#C98E4E'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#E4B877'; g.lineWidth = 7;
  for (let i = -256; i <= 512; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke();
    g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 256, 0); g.stroke();
  }
  waffleTex = new THREE.CanvasTexture(c);
  waffleTex.wrapS = waffleTex.wrapT = THREE.RepeatWrapping;
  waffleTex.repeat.set(5, 3);
  waffleTex.colorSpace = THREE.SRGBColorSpace;
  return waffleTex;
}

export function makeCone() {
  const group = new THREE.Group();
  const outer = new THREE.ConeGeometry(1, CONE_DEPTH, 48, 1, true);
  outer.rotateZ(Math.PI); outer.translate(0, -CONE_DEPTH / 2, 0);
  group.add(new THREE.Mesh(outer, new THREE.MeshStandardMaterial({ map: waffle(), roughness: 0.8, side: THREE.DoubleSide })));
  const inner = new THREE.CylinderGeometry(0.96, 0.02, CONE_DEPTH - 0.06, 48, 1, true);
  inner.translate(0, -CONE_DEPTH / 2 + 0.02, 0);
  group.add(new THREE.Mesh(inner, new THREE.MeshStandardMaterial({ color: '#8E5E30', roughness: 0.9, side: THREE.BackSide })));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.99, 0.06, 10, 64), new THREE.MeshStandardMaterial({ color: '#DDAA62', roughness: 0.7 }));
  rim.rotation.x = Math.PI / 2;
  group.add(rim);
  return group;
}

// ───────────────────────────── cream tube ─────────────────────────────
/** A rope with a star-shaped cross-section running through the beads; grows in place without reallocating. */
export class CreamTube {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array; private nrm: Float32Array;
  private n = 0;
  constructor(private max: number, private radius: number, material: THREE.Material) {
    this.pos = new Float32Array(max * SIDES * 3); this.nrm = new Float32Array(max * SIDES * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i < max - 1; i++) for (let j = 0; j < SIDES; j++) {
      const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES);
      idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
    this.geo.setIndex(idx);
    this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, material);
    this.mesh.frustumCulled = false;
  }
  /**
   * Rebuild the rings from bead `from` on (earlier rings stay as they are). `taper` narrows the last
   * few beads into the curl a finished soft-serve ends with.
   */
  update(path: Bead[], from = 0, taper = false) {
    const n = Math.min(path.length, this.max);
    if (n < 2) { this.n = 0; this.geo.setDrawRange(0, 0); return; }
    const t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), ref = new THREE.Vector3(), d = new THREE.Vector3(), nn = new THREE.Vector3();
    for (let i = Math.max(0, Math.min(from, this.n) - 1); i < n; i++) {
      const p = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
      t.set(b.x - a.x, b.y - a.y, b.z - a.z);
      if (t.lengthSq() < 1e-8) t.set(0, 1, 0);
      t.normalize();
      ref.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0);
      u.crossVectors(t, ref).normalize(); v.crossVectors(t, u).normalize();
      const r = this.radius * (taper && i > n - 8 ? Math.max(0.1, (n - i) / 8) : 1);
      for (let j = 0; j < SIDES; j++) {
        const ang = (j / SIDES) * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang);
        const star = 1 + 0.18 * Math.cos(ang * RIDGES);
        d.copy(u).multiplyScalar(c).addScaledVector(v, s);
        const q = (i * SIDES + j) * 3;
        this.pos[q] = p.x + d.x * r * star; this.pos[q + 1] = p.y + d.y * r * star; this.pos[q + 2] = p.z + d.z * r * star;
        // tilt the normal with the ridge so each groove catches the light
        nn.copy(u).multiplyScalar(-s).addScaledVector(v, c);
        d.addScaledVector(nn, (1.1 * Math.sin(ang * RIDGES)) / star).normalize();
        this.nrm[q] = d.x; this.nrm[q + 1] = d.y; this.nrm[q + 2] = d.z;
      }
    }
    this.n = n;
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
    this.geo.setDrawRange(0, (n - 1) * SIDES * 6);
  }
  dispose() { this.geo.dispose(); }
}

export const creamMaterial = (flavor: number) =>
  new THREE.MeshStandardMaterial({ color: FLAVORS[flavor]?.color ?? FLAVORS[0].color, roughness: 0.55 });

// ───────────────────────────── machine ─────────────────────────────
export function makeNozzle() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#6C8B7E', metalness: 0.25, roughness: 0.35 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.5, 24), metal); g.add(body);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.18, 8), new THREE.MeshStandardMaterial({ color: '#C8C6A6', metalness: 0.5, roughness: 0.4 }));
  tip.position.y = -0.32; g.add(tip);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 12, 20), metal); pipe.position.y = 6.2; g.add(pipe);
  return g;
}

export function lights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight('#FFFAF0', '#8D795D', 2.6));
  const key = new THREE.DirectionalLight('#FFF3D7', 3.2); key.position.set(-4, 7, 5); scene.add(key);
  const fill = new THREE.DirectionalLight('#DCE9EF', 0.8); fill.position.set(4, 3, -4); scene.add(fill);
}

/** Orthographic camera looking down a little from the front-right; keeps cone tip to `top` in view. */
export function frame(cam: THREE.OrthographicCamera, aspect: number, top: number, focusX = 0, focusZ = 0, margin = 1.12) {
  const low = -CONE_DEPTH - 0.35, high = Math.max(1, top);
  const half = Math.max(2.4, ((high - low) / 2) * 0.86 * margin, (1.6 / aspect) * margin);
  const cy = (low + high) / 2;
  cam.left = -half * aspect; cam.right = half * aspect; cam.top = half; cam.bottom = -half;
  cam.position.set(focusX + 5.5, cy + 4.2, focusZ + 8);
  cam.lookAt(focusX, cy, focusZ);
  cam.updateProjectionMatrix();
}

export function makeRenderer(canvas?: HTMLCanvasElement) {
  // off-screen pictures are transparent so they sit on any card colour
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !canvas, preserveDrawingBuffer: !canvas, powerPreference: 'low-power' });
  if (!canvas) r.setClearColor(0x000000, 0);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
  return r;
}

// ───────────────────────────── pictures for the stage ─────────────────────────────
let shot: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.OrthographicCamera; tube: CreamTube; mats: THREE.MeshStandardMaterial[] } | null = null;
const cache = new Map<string, string>();

/** A finished (or in-progress) ice cream as a PNG data URL. art = [flavour, x0, y0, z0, …] (see artOf). */
export function swirlPicture(art: number[], w = 300, h = 400, minTop = 1.8): string {
  const key = `${w}x${h}:${minTop}:${art.length}:${art.slice(0, 4).join(',')}:${art.slice(-3).join(',')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (!shot) {
    const r = makeRenderer();
    const scene = new THREE.Scene();
    lights(scene); scene.add(makeCone());
    const mats = FLAVORS.map((_, i) => creamMaterial(i));
    const tube = new CreamTube(400, ROPE_R, mats[0]); scene.add(tube.mesh);
    shot = { r, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100), tube, mats };
  }
  const beads = unpackBeads(art, 1);
  const top = Math.max(minTop, ...beads.map(b => b.y + ROPE_R)) + 0.3;
  shot.tube.mesh.material = shot.mats[art[0]] ?? shot.mats[0];
  shot.tube.update(beads, 0, true);
  shot.r.setSize(w, h, false);
  frame(shot.cam, w / h, top, 0, 0, 1.04);
  shot.r.render(shot.scene, shot.cam);
  const url = shot.r.domElement.toDataURL('image/png');
  if (cache.size > 80) cache.delete(cache.keys().next().value!);
  cache.set(key, url);
  return url;
}

/** A tidy demo swirl for the rules card and empty states. */
export function demoArt(flavor = 0, laps = 7) {
  const out = [flavor];
  let y = 0;
  const n = laps * 36;
  for (let i = 0; i < n; i++) {
    const k = i / n, r = 0.7 * (1 - k) + 0.05, a = i * 0.175;
    y += 0.0115 + (k > 0.92 ? 0.02 : 0);
    out.push(Math.round(r * Math.cos(a) * 1000), Math.round(y * 1000), Math.round(r * Math.sin(a) * 1000));
  }
  return out;
}
