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
const stats = { calls: 0, errors: 0, totalMs: 0, maxMs: 0, joinFail: 0, lastError: '' };
function track(promise) {
  const t = performance.now();
  stats.calls++;
  return promise.then(r => {
    const ms = performance.now() - t;
    stats.totalMs += ms; stats.maxMs = Math.max(stats.maxMs, ms);
    return r;
  }, e => { stats.errors++; stats.lastError = e?.message ?? String(e); return null; });
}

// ───────────────────────────── game helpers ─────────────────────────────
const rand = (a, b) => a + Math.random() * (b - a);
const pick = n => Math.floor(Math.random() * n);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/** Same rule as iceTopple() in ClientApp/src/services/IGameClient.ts. */
function iceTopple(offs) {
  const n = offs.length, x = [];
  let acc = 0;
  for (const d of offs) { acc += d; x.push(acc); }
  const suf = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) suf[i] = suf[i + 1] + x[i];
  for (let k = 0; k < n; k++) {
    const com = suf[k] / (n - k), support = k === 0 ? 0 : x[k - 1], half = k === 0 ? 55 : 50;
    if (Math.abs(com - support) > half) return k;
  }
  return -1;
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
        if (typeof g.target === 'number') {
          // older build: squeeze to the target line and hand it in
          once('ice', rand(3000, 15000), () => this.invoke('SubmitIcecream', Math.max(5, g.target + (Math.random() - 0.45) * 30 * (1.2 - this.skill)), true));
        } else if (now + this.offset < g.endsAt) {
          // tower build: a scoop every ~1.1 s, wobble shrinks with skill, topples like the phone does
          once('ice' + (this.mem.get('iceN') ?? 0), rand(950, 1500), () => {
            const offs = this.mem.get('stack') ?? [];
            this.mem.set('iceN', (this.mem.get('iceN') ?? 0) + 1);
            const dx = Math.round(gauss() * (1.2 - this.skill) * 38);
            if (Math.abs(dx) > 70) return; // missed the cone
            offs.push(dx);
            const k = iceTopple(offs);
            if (k >= 0) offs.splice(k);
            this.mem.set('stack', offs);
            this.invoke('SubmitIcecream', [...offs]);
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
  console.log(`[${new Date().toLocaleTimeString('zh-TW', { hour12: false })}] 在線 ${online}/${COUNT}｜進場失敗 ${stats.joinFail}｜呼叫 ${stats.calls} 次，平均 ${avg} ms，最慢 ${Math.round(stats.maxMs)} ms，錯誤 ${stats.errors}｜${phase}${stats.lastError ? `｜最後錯誤：${stats.lastError.slice(0, 60)}` : ''}`);
  stats.maxMs = 0; stats.lastError = '';
}, 5000);

process.on('SIGINT', async () => {
  console.log('\n結束中，機器羊離線…');
  clearInterval(loop); clearInterval(report);
  save();
  await Promise.allSettled(bots.map(b => b.c?.stop()));
  console.log(`身分已存在 ${SAVE}，下次會用同一批羊。測完要移除：node play-bots.mjs --url ${BASE} --remove --pin 你的PIN`);
  process.exit(0);
});
