#!/usr/bin/env node
// 尾牙牧場壓力測試：放一群機器羊連進遊戲，跟真人一起玩後台正在進行的關卡。
//
//   npm install
//   node play-bots.mjs --url https://你的網址 --count 200
//   node play-bots.mjs --url https://你的網址 --remove --pin 後台PIN   # 測完把機器羊從玩家名單移除
//
// 主持人照常在 /admin 操作；機器羊只會進場和作答，不會碰後台。
// 機器羊的身分存在 bots-<主機>.json，再跑一次會用同一批羊重新連線，不會一直多出新玩家。
import * as signalR from '@microsoft/signalr';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

// ───────────────────────────── options ─────────────────────────────
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i < 0 ? def : args[i + 1]; };
const flag = name => args.includes('--' + name);
if (flag('help') || !opt('url')) {
  console.log(`用法：
  node play-bots.mjs --url <網址> [--count 200] [--rate 20] [--prefix BOT]
  node play-bots.mjs --url <網址> --remove --pin <後台PIN> [--prefix BOT]

  --count   機器羊數量（預設 200）
  --rate    每秒進場幾隻（預設 20，避免一次湧入）
  --prefix  員工編號前綴（預設 BOT），移除時只會移除這個前綴的玩家
  --remove  測完後用後台 PIN 把機器羊從玩家名單移除`);
  process.exit(opt('url') ? 0 : 1);
}
const BASE = opt('url').replace(/\/+$/, '').replace(/\/play$/, '');
const COUNT = Math.max(1, Number(opt('count', 200)));
const RATE = Math.max(1, Number(opt('rate', 20)));
const PREFIX = String(opt('prefix', 'BOT')).toUpperCase();
const SAVE = `bots-${new URL(BASE).host.replace(/[^a-z0-9.-]/gi, '_')}.json`;

// ───────────────────────────── stats ─────────────────────────────
const stats = { calls: 0, errors: 0, rejected: 0, totalMs: 0, maxMs: 0, joinFail: 0, lastError: '', lastReject: '' };
function track(promise) {
  const t = performance.now();
  stats.calls++;
  return promise.then(r => {
    const ms = performance.now() - t;
    stats.totalMs += ms; stats.maxMs = Math.max(stats.maxMs, ms);
    if (r && r.ok === false) { stats.rejected++; stats.lastReject = r.error ?? ''; }
    return r;
  }, e => { stats.errors++; stats.lastError = e?.message ?? String(e); return null; });
}

// ───────────────────────────── game helpers ─────────────────────────────
const rand = (a, b) => a + Math.random() * (b - a);
const pick = n => Math.floor(Math.random() * n);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/** Same rule as iceStands() in IGameClient.ts (soft-serve swirl, rings as [c0, w0, c1, w1, …]). */
function swirlStands(r) {
  const n = r.length / 2, sw = new Array(n + 1).fill(0), swc = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) { sw[i] = sw[i + 1] + r[2 * i + 1]; swc[i] = swc[i + 1] + r[2 * i + 1] * r[2 * i]; }
  for (let k = -1; k < n - 1; k++) {
    const com = swc[k + 1] / sw[k + 1], c = k < 0 ? 0 : r[2 * k], half = k < 0 ? 62 : r[2 * k + 1] / 2;
    if (Math.abs(com - c) > half) return false;
    if (k >= 0 && (n - 1 - k) * 18 > 4 * r[2 * k + 1]) return false;
  }
  return true;
}

/** Same as botNextRing() in ClientApp/src/services/swirlBot.ts. */
function nextRing(rings, skill) {
  const n = rings.length / 2;
  const supC = n ? rings[2 * n - 2] : 0, supHalf = n ? rings[2 * n - 1] / 2 : 62, prevW = n ? rings[2 * n - 1] : 0;
  const wantW = n === 0 ? 120 + Math.random() * 40 : prevW - (2 + Math.random() * 7) * (1.4 - skill) * 1.6;
  const w = Math.round(Math.max(22, Math.min(wantW, 2 * supHalf + 44)));
  const c = Math.round(Math.max(supC - supHalf, Math.min(supC + supHalf, supC + gauss() * (1.3 - skill) * 14)));
  const next = [...rings, c, w];
  const ms = (Math.max(0.8 * (w - 22), 26.4) / 70) * 1000 * (1.15 + Math.random() * 0.4);
  return swirlStands(next) ? { rings: next, ms, fallen: false } : { rings, ms, fallen: true };
}

/**
 * Beads (× 1000, [x, y, z, …]) of a soft-serve piped for t seconds: a spiral narrowing as it climbs,
 * no faster than the real machine (one bead every 45 ms, about 1 cm a second).
 */
function spiralBeads(from, upto, skill, seed) {
  const out = [];
  // fills the cone first, then a wide base that narrows towards a curl on top (cone wall: r = 1 + y / 2.35)
  const climb = 0.075 + skill * 0.03;
  for (let i = from; i < upto; i++) {
    const t = i * 0.045, y = -0.45 + t * climb;
    const r = Math.min(0.82 * (1 + Math.min(0, y) / 2.35), Math.max(0.06, 0.8 - Math.max(0, y) * 0.24 - t * 0.004 * (1 - skill)));
    const a = t * 2.6 + seed;
    out.push(Math.round(r * Math.cos(a) * 1000), Math.round(y * 1000), Math.round(r * Math.sin(a) * 1000));
  }
  return out;
}

function circlePoints(skill) {
  const wob = (1.15 - skill) * 60, sq = 1 + (Math.random() - 0.5) * 0.5 * (1.2 - skill), pts = [];
  for (let i = 0; i < 64; i++) {
    const t = (i / 63) * 2 * Math.PI * (0.92 + Math.random() * 0.15);
    const r = 300 + Math.sin(t * 3) * wob + (Math.random() - 0.5) * wob * 0.5;
    pts.push(Math.round(500 + r * Math.cos(t) * sq), Math.round(500 + r * Math.sin(t)));
  }
  return pts;
}

// ───────────────────────────── a bot ─────────────────────────────
class Bot {
  constructor(no, saved) {
    this.no = no;
    this.empNo = saved?.empNo ?? `${PREFIX}${String(no).padStart(3, '0')}`;
    this.nickname = saved?.nickname ?? `機器羊${String(no).padStart(3, '0')}`;
    this.token = saved?.token;
    this.skill = rand(0.55, 1);
    this.react = Math.random() < 0.8 ? rand(150, 500) : rand(700, 1600);
    this.snap = null; this.self = null; this.online = false; this.offset = 0;
    this.mem = new Map();      // per-run plans: what to do and when
    this.runKey = '';
    this.acc = 0; this.lastSend = 0; this.batchSeq = 0; this.holding = false;
  }

  async start() {
    const c = new signalR.HubConnectionBuilder()
      .withUrl(`${BASE}/gamehub?role=player`)
      .withAutomaticReconnect({ nextRetryDelayInMilliseconds: ctx => Math.min(8000, 500 + ctx.previousRetryCount * 1000 + Math.random() * 500) })
      .configureLogging(signalR.LogLevel.None)
      .build();
    c.serverTimeoutInMilliseconds = 40_000;
    c.keepAliveIntervalInMilliseconds = 10_000;
    c.on('Snapshot', s => { this.snap = s; this.offset = s.serverTime - Date.now(); });
    c.on('Self', s => { this.self = s; });
    c.on('Kicked', () => { this.online = false; this.token = undefined; void c.stop(); });
    for (const e of ['Live', 'PlayersJoined', 'WolfCaught', 'AdminState']) c.on(e, () => {});
    c.onreconnecting(() => { this.online = false; });
    c.onreconnected(() => void this.join());
    this.c = c;
    await c.start();
    await this.join();
  }

  async join() {
    if (this.token) {
      const r = await track(this.c.invoke('Resume', this.token));
      if (r?.ok) { this.snap = r.snapshot; this.offset = r.snapshot.serverTime - Date.now(); this.self = r.self; this.online = true; return; }
      this.token = undefined; // server restarted or the bot was removed: register again
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await track(this.c.invoke('Register', this.empNo, this.nickname));
      if (r?.ok) {
        this.token = r.token;
        const res = await track(this.c.invoke('Resume', r.token));
        if (res?.ok) { this.snap = res.snapshot; this.offset = res.snapshot.serverTime - Date.now(); this.self = res.self; this.online = true; }
        return;
      }
      // the employee number is taken (an earlier run whose save file is gone): pick another
      this.empNo = `${PREFIX}${String(this.no).padStart(3, '0')}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    }
    stats.joinFail++;
  }

  invoke(method, ...a) { return track(this.c.invoke(method, ...a)); }
  send(method, ...a) { return track(this.c.send(method, ...a)); }

  /** Called every 100 ms. Plays whatever is on screen. */
  tick(now) {
    const s = this.snap;
    if (!this.online || !s) return;
    const p = s.phase, g = s.game;
    if (p.kind !== 'playing' || !g) {
      if (this.holding) { this.holding = false; this.send('WolfHold', false, Date.now()); }
      this.runKey = '';
      return;
    }
    // a new round of a game starts with empty plans
    const key = `${s.current}:${g.game}`;
    if (key !== this.runKey) { this.runKey = key; this.mem.clear(); this.acc = 0; }
    const once = (k, delay, fn) => {
      if (!this.mem.has(k)) this.mem.set(k, now + delay);
      const at = this.mem.get(k);
      if (at !== -1 && now >= at) { this.mem.set(k, -1); fn(); }
    };
    const mine = this.self?.game;

    switch (g.game) {
      case 'count':
        if (g.sub === 'answer') once('count', rand(800, 9000), () => this.invoke('SubmitCount', Math.round(rand(35, 65))));
        break;
      case 'quiz':
        if (g.sub === 'question') once('q' + g.index, rand(900, 7500), () => this.invoke('AnswerQuiz', g.index, pick(4)));
        break;
      case 'herd':
        if (g.sub === 'question' && g.question) {
          const n = g.question.options.length, fav = (g.index * 7 + 1) % n;
          once('h' + g.index, rand(900, 7000), () => this.invoke('AnswerHerd', g.index, Math.random() < 0.45 + 0.2 * this.skill ? fav : pick(n)));
        }
        break;
      case 'flash':
        if (g.sub === 'wait' && Math.random() < 0.0015) once('f' + g.round, 0, () => this.invoke('SubmitFlash', g.round, -1)); // a jumpy one
        if (g.sub === 'go') {
          const ms = Math.round(190 + (1.1 - this.skill) * 320 + rand(0, 140));
          once('f' + g.round, ms, () => this.invoke('SubmitFlash', g.round, ms));
        }
        break;
      case 'race': case 'shear': case 'duel': {
        const rate = (g.game === 'race' ? 5.2 : g.game === 'duel' ? 7 : 8.5) * this.skill;
        this.acc += rate * 0.1 * rand(0.6, 1.4);
        if (now - this.lastSend >= 175 && this.acc >= 1) {
          const d = Math.floor(this.acc);
          this.acc -= d; this.lastSend = now;
          this.invoke('SendTaps', g.game, ++this.batchSeq, d);
        }
        break;
      }
      case 'wolf': {
        if (mine?.game === 'wolf' && (!mine.participant || !mine.alive)) break;
        if (g.sub === 'green' && !this.holding && Math.random() < 0.25) { this.holding = true; this.send('WolfHold', true, Date.now()); }
        else if (g.sub === 'yellow' && this.holding && Math.random() < 0.08 * this.skill) { this.holding = false; this.send('WolfHold', false, Date.now()); }
        else if (g.sub === 'red' && this.holding) once('red' + g.round, this.react, () => { this.holding = false; this.send('WolfHold', false, Date.now()); });
        if (g.sub !== 'red') this.mem.delete('red' + g.round);
        break;
      }
      case 'icecream':
        if (g.swirl) {
          // soft-serve swirl: pipe a ring at a time until it falls or time runs out
          if (this.mem.get('fallen') || now + this.offset >= g.endsAt) break;
          once('sw' + (this.mem.get('swN') ?? 0), this.mem.get('swWait') ?? rand(1500, 4000), () => {
            const rings = this.mem.get('rings') ?? [];
            const r = nextRing(rings, this.skill);
            this.mem.set('swN', (this.mem.get('swN') ?? 0) + 1);
            this.mem.set('swWait', r.ms);
            if (r.fallen) this.mem.set('fallen', true); else this.mem.set('rings', r.rings);
            this.invoke('SubmitIcecream', r.rings, r.fallen);
          });
        } else if (typeof g.target === 'number') {
          // older build: squeeze to the target line and hand it in
          once('ice', rand(3000, 15000), () => this.invoke('SubmitIcecream', Math.max(5, g.target + (Math.random() - 0.45) * 30 * (1.2 - this.skill)), true));
        } else {
          // 3D soft-serve: one piece at a time, beads sent about once a second, then finish (or fall)
          let p = this.mem.get('piece');
          const left = g.endsAt - (now + this.offset);
          if (!p || (p.over && now - p.over > 2500 && left > 15_000)) {
            if (left < 3000) break;
            if (!p && !this.mem.has('iceAt')) this.mem.set('iceAt', now + rand(500, 3000));
            if (!p && now < this.mem.get('iceAt')) break;
            p = { no: (p?.no ?? 0) + 1, start: now, sent: 0, last: 0, stop: now + rand(12, 40) * 1000, fall: Math.random() < 0.15, seed: rand(0, 6), flavor: pick(3), over: 0 };
            this.mem.set('piece', p);
          }
          if (p.over || p.busy || now - p.last < 1000) break;
          const due = Math.min(1000, Math.floor((now - p.start) / 45));
          const end = now >= p.stop || left < 400;
          const status = end ? (p.fall ? 2 : 1) : 0;
          const from = p.sent;
          p.last = now; p.busy = true;
          // only move on once the server took the beads; a slow or rejected batch is sent again next second
          void this.invoke('SubmitIcecream', p.no, from, spiralBeads(from, due, this.skill, p.seed), p.flavor, status).then(r => {
            p.busy = false;
            if (r?.ok) { p.sent = due; if (status) p.over = Date.now(); return; }
            const m = /^resync:(\d+)$/.exec(r?.error ?? '');
            if (m) p.sent = Number(m[1]);
            else if (r?.error === '這一份已經結束了' || r?.error === '現在不能擠冰淇淋') p.over = Date.now();
          });
        }
        break;
      case 'circle': {
        const tries = this.mem.get('tries') ?? 0;
        if (tries < 4) once('c' + tries, rand(2500, 8000), () => { this.mem.set('tries', tries + 1); this.invoke('SubmitCircle', circlePoints(this.skill)); });
        break;
      }
      // lottery: the wolf picks, nothing to do
    }
  }
}

// ───────────────────────────── remove mode ─────────────────────────────
async function removeBots() {
  const pin = opt('pin');
  if (!pin) { console.error('移除機器羊需要 --pin 後台PIN'); process.exit(1); }
  const c = new signalR.HubConnectionBuilder().withUrl(`${BASE}/gamehub?role=admin`).configureLogging(signalR.LogLevel.Warning).build();
  let admin = null;
  c.on('AdminState', a => { admin = a; });
  for (const e of ['Snapshot', 'Live']) c.on(e, () => {});
  await c.start();
  const login = await c.invoke('AdminLogin', pin);
  if (!login.ok) { console.error('後台登入失敗：' + login.error); process.exit(1); }
  const t = Date.now();
  while (!admin && Date.now() - t < 10_000) await new Promise(r => setTimeout(r, 200));
  if (!admin) { console.error('拿不到玩家名單'); process.exit(1); }
  const bots = admin.players.filter(p => p.player.empNo.startsWith(PREFIX));
  console.log(`找到 ${bots.length} 隻員工編號以 ${PREFIX} 開頭的機器羊，開始移除…`);
  let n = 0;
  for (const b of bots) {
    const r = await c.invoke('AdminCommand', { type: 'playerRemove', id: b.player.id });
    if (r.ok) n++; else console.log(`  ${b.player.empNo} 移除失敗：${r.error}`);
  }
  console.log(`已移除 ${n} 隻。`);
  if (existsSync(SAVE)) unlinkSync(SAVE);
  await c.stop();
  process.exit(0);
}

// ───────────────────────────── main ─────────────────────────────
if (flag('remove')) await removeBots();

const saved = existsSync(SAVE) ? JSON.parse(readFileSync(SAVE, 'utf8')) : [];
const bots = Array.from({ length: COUNT }, (_, i) => new Bot(i + 1, saved[i]));
const save = () => writeFileSync(SAVE, JSON.stringify(bots.map(b => ({ empNo: b.empNo, nickname: b.nickname, token: b.token })), null, 1));

console.log(`連線到 ${BASE}，放 ${COUNT} 隻機器羊（每秒 ${RATE} 隻）。Ctrl+C 結束。`);
console.log('Render 免費方案閒置後會休眠，第一次連線可能要等 30～60 秒喚醒。');
try {
  const t = performance.now();
  const r = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(90_000) });
  console.log(`伺服器回應 ${r.status}，${Math.round(performance.now() - t)} ms：${(await r.text()).slice(0, 120)}`);
} catch (e) { console.log('健康檢查失敗：' + e.message + '（仍會繼續嘗試連線）'); }

const loop = setInterval(() => { const now = Date.now(); for (const b of bots) b.tick(now); }, 100);

let started = 0;
for (const b of bots) {
  b.start().catch(e => { stats.joinFail++; stats.lastError = e.message; }).finally(() => { started++; if (started % 20 === 0 || started === COUNT) save(); });
  await new Promise(r => setTimeout(r, 1000 / RATE));
}

const report = setInterval(() => {
  const online = bots.filter(b => b.online).length;
  const s = bots.find(b => b.snap)?.snap;
  const phase = !s ? '—' : s.phase.kind === 'playing' ? `進行中：${s.game?.game}${s.game?.sub ? ' ' + s.game.sub : ''}` : s.phase.kind;
  const avg = stats.calls ? Math.round(stats.totalMs / Math.max(1, stats.calls - stats.errors)) : 0;
  console.log(`[${new Date().toLocaleTimeString('zh-TW', { hour12: false })}] 在線 ${online}/${COUNT}｜進場失敗 ${stats.joinFail}｜呼叫 ${stats.calls} 次，平均 ${avg} ms，最慢 ${Math.round(stats.maxMs)} ms，錯誤 ${stats.errors}｜被拒 ${stats.rejected}｜${phase}${stats.lastError ? `｜最後錯誤：${stats.lastError.slice(0, 60)}` : ''}${stats.lastReject ? `｜最後被拒：${stats.lastReject.slice(0, 30)}` : ''}`);
  stats.maxMs = 0; stats.lastError = ''; stats.lastReject = '';
}, 5000);

process.on('SIGINT', async () => {
  console.log('\n結束中，機器羊離線…');
  clearInterval(loop); clearInterval(report);
  save();
  await Promise.allSettled(bots.map(b => b.c?.stop()));
  console.log(`身分已存在 ${SAVE}，下次會用同一批羊。測完要移除：node play-bots.mjs --url ${BASE} --remove --pin 你的PIN`);
  process.exit(0);
});
