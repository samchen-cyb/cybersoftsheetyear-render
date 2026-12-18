// Phone pads for 羊群心理學 (majority vote) and 閃電羊反應力 (reaction time).
import { useLayoutEffect, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { useGame } from '../../hooks/useGame';
import { QuizShape } from '../../components/svg/Props';
import { Sheep } from '../../components/svg/Sheep';
import { PaperCard, ToyButton } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { isTrial, type FlashState, type HerdState, type PlayerSelf } from '../../services/IGameClient';
import { Secs } from './FunPads';

const OPT_TONE = ['tri', 'dia', 'cir', 'sqr'] as const;
/** same threshold as the engines: anything faster is a guess, booked as a false start */
const FLASH_MIN_MS = 100;

// ───────────────────────────── herd ─────────────────────────────
export function HerdPad({ state, self }: { state: HerdState; self: PlayerSelf }) {
  const { client, snapshot } = useGame();
  const mine = self.game?.game === 'herd' && self.game.index === state.index ? self.game : undefined;
  const [picked, setPicked] = useState<number | null>(null);
  const choice = mine?.choice ?? picked;
  const reveal = state.sub === 'reveal' ? state.reveal : undefined;
  const opts = state.question?.options ?? [];
  const total = self.game?.game === 'herd' ? self.game.herdTotal : 0;
  return (
    <>
      <PaperCard className="p-4">
        <div className="mb-1 flex justify-between text-fs-sm text-on-soft">
          <span>第 {state.index + 1} / {state.total} 題・已得 {total} 分</span>
          {state.sub === 'question' && state.endsAt ? <Secs endsAt={state.endsAt} /> : null}
        </div>
        <p className="text-fs-lg leading-snug">{state.question?.text}</p>
        {!reveal && <p className="mt-1 text-fs-sm font-black text-on-soft">選你覺得「最多人會選」的</p>}
      </PaperCard>
      {reveal && (
        <div className="paper flex items-center gap-3 p-3" style={{ background: mine?.inHerd ? 'var(--c-gold)' : undefined }}>
          <Sheep pose={mine?.inHerd ? 'jump' : 'still'} tagColor={self.player.tagColor} className="w-20 shrink-0" />
          <p className="text-fs-xl font-black leading-tight">
            {choice == null ? '這題沒有作答' : mine?.inHerd ? (isTrial(snapshot?.phase) ? '跟對羊群了！（試玩不計分）' : `跟對羊群了！+${mine.points ?? 0} 分`) : '你是少數派，這題 0 分'}
          </p>
        </div>
      )}
      <div className={`grid flex-1 gap-3 ${opts.length > 2 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-1 grid-rows-2'}`}>
        {opts.map((o, i) => {
          const herd = reveal?.majority.includes(i);
          const dim = reveal ? !herd : choice != null && choice !== i;
          return (
            <ToyButton key={i} tone={OPT_TONE[i]} disabled={choice != null || state.sub !== 'question'} data-pressed={choice === i}
              aria-label={o} className="relative flex flex-col items-center justify-center gap-2 p-2 text-fs-lg font-black"
              style={{ opacity: dim ? 0.3 : 1, outline: herd ? '4px solid var(--c-ink)' : undefined }}
              onClick={async () => {
                haptics.tap();
                setPicked(i);
                const r = await client.answerHerd(state.index, i);
                if (!r.ok) setPicked(null);
              }}>
              <QuizShape kind={i as 0 | 1 | 2 | 3} className="size-12" mono />
              <span className="line-clamp-2 text-center leading-tight">{o}</span>
              {reveal && <span className="num-tab text-fs-base">{reveal.distribution[i] ?? 0} 人</span>}
              {choice === i && <span className="absolute right-2 top-2 rounded-full bg-ink px-2 text-fs-sm text-paper">你選的</span>}
            </ToyButton>
          );
        })}
      </div>
    </>
  );
}

// ───────────────────────────── flash ─────────────────────────────
/**
 * The phone times the reaction itself: from the frame that first paints green to the finger
 * touching the glass, so the network delay before and after doesn't count.
 */
export function FlashPad({ state, self }: { state: FlashState; self: PlayerSelf }) {
  const { client } = useGame();
  const mine = self.game?.game === 'flash' ? self.game : undefined;
  const r = state.round;
  const [local, setLocal] = useState<{ round: number; v: number } | null>(null);
  const shownAt = useRef(0);
  const times = [...(mine?.times ?? new Array<number>(state.total).fill(0))];
  if (local && local.round === r && times[r - 1] === 0) times[r - 1] = local.v;
  const v = times[r - 1] ?? 0;
  const go = state.sub === 'go';

  // layout effect + rAF: the callback runs in the very frame that paints the green screen
  useLayoutEffect(() => {
    if (!go) return;
    shownAt.current = 0;
    const id = requestAnimationFrame(t => { shownAt.current = t; });
    return () => cancelAnimationFrame(id);
  }, [go, r]);

  const tap = (e: React.PointerEvent) => {
    if (v !== 0 || state.sub === 'between') return;
    if (state.sub === 'wait') {
      haptics.warn();
      setLocal({ round: r, v: -1 });
      void client.submitFlash(r, -1);
      return;
    }
    const ms = Math.max(1, Math.round(e.timeStamp - (shownAt.current || e.timeStamp)));
    // under 0.1 s isn't a reaction, it's a guess: the server books it as a false start, so show it that way now
    const early = ms < FLASH_MIN_MS;
    if (early) haptics.warn(); else haptics.tap();
    setLocal({ round: r, v: early ? -1 : ms });
    void client.submitFlash(r, ms);
  };

  const chips = (
    <div className="flex justify-center gap-2">
      {times.map((t, i) => (
        <span key={i} className="num-tab min-w-14 rounded-full border-2 border-line px-2 py-0.5 text-center text-fs-sm font-black"
          style={{ background: t > 0 ? 'var(--c-gold)' : t < 0 ? 'var(--c-wolf)' : i + 1 === r ? 'var(--surface)' : 'transparent', color: t < 0 ? 'var(--c-paper)' : undefined }}>
          {t > 0 ? t : t < 0 ? '犯規' : i + 1 < r || (i + 1 === r && state.sub === 'between') ? '沒按' : `第${i + 1}輪`}
        </span>
      ))}
    </div>
  );

  let bg = 'var(--c-wolf)', fg = 'var(--c-paper)', body: React.ReactNode;
  if (state.sub === 'between') {
    bg = 'var(--surface)'; fg = 'var(--c-ink)';
    body = (
      <>
        <span className="text-fs-lg">第 {r} 輪</span>
        <span className="num-big text-fs-hero">{v > 0 ? v : v < 0 ? '犯規' : '沒按到'}</span>
        {v > 0 && <span className="text-fs-xl font-black">ms</span>}
        <span className="text-fs-base text-on-soft">{r < state.total ? '下一輪馬上開始' : '最後一輪結束了'}</span>
      </>
    );
  } else if (v < 0) {
    bg = 'var(--c-cage)'; fg = 'var(--c-ink)';
    body = <><span className="text-fs-2xl font-black">太早了！</span><span className="text-fs-lg">紅燈時按、或快過 0.1 秒都算搶按</span><span className="text-fs-lg">這一輪犯規，等下一輪</span></>;
  } else if (v > 0) {
    bg = 'var(--c-gold)'; fg = 'var(--c-ink)';
    body = <><span className="num-big text-fs-hero">{v}</span><span className="text-fs-xl font-black">ms</span></>;
  } else if (go) {
    bg = 'var(--c-grass-3)';
    body = <><Zap className="size-28" strokeWidth={2.5} fill="var(--c-gold)" color="var(--c-ink)" /><span className="text-[22vw] font-black leading-none">按！</span></>;
  } else {
    body = <><span className="text-fs-2xl font-black">等綠燈⋯</span><span className="text-fs-lg">紅燈不要按</span><Sheep pose="still" tagColor={self.player.tagColor} className="w-32" /></>;
  }

  return (
    <>
      <PaperCard className="p-3">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-fs-lg font-black">第 {r} / {state.total} 輪</span>
          {mine?.avg !== undefined && <span className="num-tab">目前最快 {mine.avg} ms{mine.rank ? `・第 ${mine.rank} 名` : ''}</span>}
        </div>
        {chips}
      </PaperCard>
      <button type="button" className="btn-toy flex flex-1 touch-none select-none flex-col items-center justify-center gap-3"
        style={{ background: bg, color: fg, transition: 'none' }} aria-label={go ? '按' : '等綠燈'}
        onPointerDown={tap} onContextMenu={e => e.preventDefault()}>
        {body}
      </button>
    </>
  );
}
