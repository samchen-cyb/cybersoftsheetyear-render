import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize, Minimize, Music, Volume2, VolumeX } from 'lucide-react';
import { useGame } from '../../hooks/useGame';
import { GrassLayers, EarTag } from '../../components/svg/Props';
import { StatusLight } from '../../components/ui';
import { isTrial, stageOf, type Phase } from '../../services/IGameClient';
import { musicPref, soundPref } from '../../lib/storage';
import { mute, unlock } from './sound';
import { isPreviewFrame, unlockAudio } from './audio';
import { music, sceneFor } from './music';
import { LobbyView } from './Lobby';
import { CountdownView, LeaderboardView, RoundResultView, RulesView } from './Transitions';
import { CountStage } from './games/CountStage';
import { QuizStage } from './games/QuizStage';
import { RaceStage } from './games/RaceStage';
import { ShearStage } from './games/ShearStage';
import { WolfStage } from './games/WolfStage';
import { LotteryStage } from './games/LotteryStage';
import { IcecreamStage } from './games/IcecreamStage';
import { CircleStage } from './games/CircleStage';
import { DuelStage } from './games/DuelStage';
import { HerdStage } from './games/HerdStage';
import { FlashStage } from './games/FlashStage';

/**
 * Stage view. The forest-green stage fills the whole screen at any aspect ratio; the content box is
 * as wide as the screen but no taller than 16:9 allows, so cqh-based type never overflows,
 * and the main stage is capped in width and centred on ultra-wide walls.
 */
export default function HostPage() {
  const { snapshot, status } = useGame();
  useEffect(() => { document.body.style.background = '#11261A'; }, []);
  const scene = sceneFor(snapshot);
  useEffect(() => { music.scene(scene); }, [scene]);
  return (
    <div className="theme-host relative h-dvh w-screen overflow-hidden text-on-canvas" style={{ background: 'var(--canvas)' }}>
      <div className="absolute left-0 top-1/2 w-full -translate-y-1/2" style={{ height: 'min(100dvh, 56.25vw)', containerType: 'size' }}>
        <TopRail phase={snapshot?.phase} stage={stageOf(snapshot)} />
        {isTrial(snapshot?.phase) && (
          <div className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 rounded-full border-[3px] border-line px-[3cqh] font-black text-ink"
            style={{ top: 'calc(var(--host-rail) * 0.18)', background: 'var(--c-caution)', fontSize: 'var(--fs-host-body)', boxShadow: 'var(--shadow-hard)' }}>
            試玩局・不計分
          </div>
        )}
        <div className="absolute inset-x-0" style={{ top: 'var(--host-rail)', bottom: 'var(--host-safe-b)' }}>
          <div className="mx-auto h-full w-full" style={{ maxWidth: '200cqh' }}>
            {snapshot ? <Stage /> : <Center><span style={{ fontSize: 'var(--fs-host-h2)' }}>連線到牧場中…</span></Center>}
          </div>
        </div>
        {/* bottom 8% safe margin: decoration only, may be hidden behind the lectern */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 opacity-70" style={{ height: 'var(--host-safe-b)' }}>
          <GrassLayers className="h-full w-full" />
        </div>
        {status !== 'online' && (
          <div className="absolute left-[2%] top-[9%] z-30 rounded-full border-[3px] border-line bg-surface px-4 py-1 text-on" style={{ fontSize: 'var(--fs-host-meta)' }}>
            <StatusLight status={status} />
          </div>
        )}
      </div>
    </div>
  );
}

export function Center({ children }: { children: ReactNode }) {
  return <div className="flex h-full w-full flex-col items-center justify-center">{children}</div>;
}

function TopRail({ phase, stage }: { phase?: Phase; stage: ReturnType<typeof stageOf> }) {
  const [sound, setSound] = useState(false);
  const [bgm, setBgm] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef(0);
  const [full, setFull] = useState(!!document.fullscreenElement);
  const say = (text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1400);
  };
  const toggleMusic = async () => {
    if (bgm) { music.setEnabled(false); setBgm(false); say('配樂 關'); return; }
    music.setEnabled(true);
    const ok = await unlockAudio();
    setBgm(ok);
    say(ok ? `配樂 開　音量 ${Math.round(music.volume() * 100)}%` : '瀏覽器尚未允許播放，請再點一次');
  };
  const nudgeVolume = (d: number) => say(`配樂音量 ${Math.round(music.setVolume(music.volume() + d) * 100)}%`);

  useEffect(() => {
    const h = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', h);
    if (isPreviewFrame) return () => document.removeEventListener('fullscreenchange', h);
    // Re-arm audio after a reload. Browsers still want one click or key press first, so the
    // first gesture anywhere on the page also unlocks it.
    const rearm = async () => {
      const wantSfx = soundPref.get();
      if (!wantSfx && !musicPref.get()) return;
      const ok = wantSfx ? await unlock() : await unlockAudio();
      if (wantSfx) setSound(ok);
      setBgm(ok && music.enabled());
    };
    void rearm();
    const gesture = () => { void rearm(); window.removeEventListener('pointerdown', gesture, true); window.removeEventListener('keydown', gesture, true); };
    window.addEventListener('pointerdown', gesture, true);
    window.addEventListener('keydown', gesture, true);
    return () => {
      document.removeEventListener('fullscreenchange', h);
      window.removeEventListener('pointerdown', gesture, true);
      window.removeEventListener('keydown', gesture, true);
    };
  }, []);

  // Keyboard on the stage PC: M music on/off, [ ] music volume.
  useEffect(() => {
    if (isPreviewFrame) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest?.('input,textarea')) return;
      if (e.key === 'm' || e.key === 'M') void toggleMusic();
      else if (e.key === '[') nudgeVolume(-0.1);
      else if (e.key === ']') nudgeVolume(0.1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const step = phase && phase.kind !== 'lobby' && phase.kind !== 'leaderboard' ? stage?.no ?? 0 : 0;
  const title = !phase ? '' : phase.kind === 'lobby' ? '進場大廳' : phase.kind === 'leaderboard' ? '累積總分榜' : stage?.name ?? '';
  const btn = 'btn-toy relative flex items-center justify-center';
  const sq = { aspectRatio: 1, height: '100%', borderRadius: 12 } as const;
  return (
    <div className="absolute inset-x-0 top-0 flex items-center gap-[1.5%] px-[2%]" style={{ height: 'var(--host-rail)', fontSize: 'var(--fs-host-meta)' }}>
      <EarTag color={8} className="h-[60%]" />
      <span className="font-display">喜氣羊羊 2027 經貿牧場</span>
      <span className="ml-auto font-black text-gold">{step ? `第 ${step} 關　` : ''}{title}</span>
      <div className="relative ml-[2%] flex h-[62%] gap-[0.8cqh]">
        <button type="button" className={btn} style={sq} title="音效"
          aria-label={sound ? '關閉音效' : '開啟音效'}
          onClick={async () => { if (sound) { mute(); setSound(false); soundPref.set(false); } else { const ok = await unlock(); setSound(ok); soundPref.set(ok); setBgm(ok && music.enabled()); } }}>
          {sound ? <Volume2 strokeWidth={2.5} className="h-[60%] w-[60%]" /> : <VolumeX strokeWidth={2.5} className="h-[60%] w-[60%]" />}
        </button>
        <button type="button" className={btn} style={sq} title="配樂（M 開關，[ ] 調音量）"
          aria-label={bgm ? '關閉配樂' : '開啟配樂'} aria-pressed={bgm} onClick={() => void toggleMusic()}>
          <Music strokeWidth={2.5} className="h-[56%] w-[56%]" style={{ opacity: bgm ? 1 : 0.45 }} />
          {!bgm && <span aria-hidden className="absolute h-[6%] w-[78%] rotate-45 rounded-full bg-current" />}
        </button>
        <button type="button" className={btn} style={sq}
          aria-label={full ? '離開全螢幕' : '全螢幕'}
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>
          {full ? <Minimize strokeWidth={2.5} className="h-[60%] w-[60%]" /> : <Maximize strokeWidth={2.5} className="h-[60%] w-[60%]" />}
        </button>
        {toast && (
          <div role="status" className="absolute right-0 top-[115%] z-40 whitespace-nowrap rounded-full border-[3px] border-line bg-surface px-[1.2em] py-[0.25em] font-black text-on"
            style={{ fontSize: '0.8em' }}>
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

function Stage() {
  const { snapshot } = useGame();
  const p = snapshot!.phase;
  const key = `${p.kind}:${'game' in p ? p.game : ''}`;
  let view: ReactNode;
  switch (p.kind) {
    case 'lobby': view = <LobbyView />; break;
    case 'rules': view = <RulesView game={p.game} />; break;
    case 'countdown': view = <CountdownView endsAt={p.endsAt} game={p.game} />; break;
    case 'roundResult': view = <RoundResultView game={p.game} rows={p.top10} />; break;
    case 'leaderboard': view = <LeaderboardView rows={p.top10} movers={p.movers} />; break;
    case 'playing': {
      const g = snapshot!.game;
      view = !g ? null
        : g.game === 'count' ? <CountStage state={g} />
        : g.game === 'quiz' ? <QuizStage state={g} />
        : g.game === 'race' ? <RaceStage state={g} />
        : g.game === 'shear' ? <ShearStage state={g} />
        : g.game === 'wolf' ? <WolfStage state={g} />
        : g.game === 'icecream' ? <IcecreamStage state={g} />
        : g.game === 'circle' ? <CircleStage state={g} />
        : g.game === 'duel' ? <DuelStage state={g} />
        : g.game === 'herd' ? <HerdStage state={g} />
        : g.game === 'flash' ? <FlashStage state={g} />
        : <LotteryStage state={g} />;
      break;
    }
  }
  return <div key={key} className="h-full w-full" style={{ animation: 'card-in var(--t-scene) var(--ease-pop)' }}>{view}</div>;
}
