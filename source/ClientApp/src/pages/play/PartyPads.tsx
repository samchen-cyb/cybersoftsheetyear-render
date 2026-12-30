// Phone pad for 羊群心理學 (majority vote).
import { useState } from 'react';
import { useGame } from '../../hooks/useGame';
import { QuizShape } from '../../components/svg/Props';
import { Sheep } from '../../components/svg/Sheep';
import { PaperCard, ToyButton } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { isTrial, type HerdState, type PlayerSelf } from '../../services/IGameClient';
import { Secs } from './FunPads';

const OPT_TONE = ['tri', 'dia', 'cir', 'sqr'] as const;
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
