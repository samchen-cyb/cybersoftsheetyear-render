import { useGame } from '../../../hooks/useGame';
import { Sheep } from '../../../components/svg/Sheep';
import { Spark, Wand, WizardHat } from '../../../components/svg/Fun';
import { EarTag } from '../../../components/svg/Props';
import type { DuelState } from '../../../services/IGameClient';
import { TimerBar } from './common';

const TEAM_COLOR = ['var(--c-gold)', 'var(--c-q-dia)'] as const;
const TEAM_INK = ['#9A6500', 'var(--c-q-dia)'] as const;

/** A sheep in a wizard hat, wand pointing at the middle of the arena. */
function Wizard({ team }: { team: 0 | 1 }) {
  return (
    <div className="relative w-full" style={{ transform: team ? 'scaleX(-1)' : undefined }}>
      <Sheep pose="idle" tagColor={team ? 2 : 8} className="min-stroke w-full" />
      <WizardHat color={team ? 'var(--c-q-dia)' : 'var(--c-q-cir)'} className="absolute left-[48%] top-[-36%] w-[46%] rotate-12" />
      <Wand glow={TEAM_COLOR[team]} className="absolute right-[-38%] top-[38%] w-[60%]" />
    </div>
  );
}

export function DuelStage({ state }: { state: DuelState }) {
  const { live } = useGame();
  const pos = live?.game === 'duel' ? live.pos : state.pos;
  const taps = live?.game === 'duel' ? live.taps : [state.teams[0].taps, state.teams[1].taps];
  const mvp = live?.game === 'duel' ? live.mvp : state.mvp;
  const x = 50 + pos * 50; // where the two spells meet, % of the beam lane
  return (
    <div className="flex h-full flex-col gap-[1.5cqh] px-[3%]">
      <TimerBar endsAt={state.endsAt} total={25_000} />
      {/* team scoreboard */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-[2%]">
        {([0, 1] as const).map(k => (
          <div key={k} className="paper flex flex-col px-[2cqh] py-[1cqh] text-on" style={{ order: k ? 3 : 1, borderColor: TEAM_COLOR[k], borderWidth: 5, textAlign: k ? 'right' : 'left' }}>
            <span className="font-display" style={{ fontSize: 'var(--fs-host-h2)', color: TEAM_INK[k] }}>{state.teams[k].name}</span>
            <span style={{ fontSize: 'var(--fs-host-body)' }}>
              <span className="num-tab">{state.teams[k].members}</span> 人・施咒 <span className="num-big">{taps[k]}</span> 次
            </span>
          </div>
        ))}
        <div className="order-2 flex flex-col items-center gap-[0.4cqh]" style={{ fontSize: 'var(--fs-host-meta)' }}>
          <span className="font-black">施咒最多</span>
          {mvp.slice(0, 3).map(r => (
            <span key={r.player.id} className="paper flex items-center gap-[0.8cqh] px-[1.2cqh] text-on">
              <EarTag color={r.player.tagColor} className="min-stroke h-[2.8cqh]" />{r.player.nickname}<span className="num-tab">{r.value}</span>
            </span>
          ))}
        </div>
      </div>
      {/* arena: wizard | beam lane | wizard */}
      <div className="flex min-h-0 flex-1 items-center">
        <div className="w-[19%] shrink-0"><Wizard team={0} /></div>
        <div className="relative mx-[3%] h-[9cqh] flex-1">
          <div className="absolute inset-y-[22%] left-0 rounded-l-full border-[3px] border-line"
            style={{ width: `${x}%`, background: 'linear-gradient(90deg, #FFE08A, var(--c-gold))', transition: 'width 150ms linear' }} />
          <div className="absolute inset-y-[22%] right-0 rounded-r-full border-[3px] border-line"
            style={{ left: `${x}%`, background: 'linear-gradient(90deg, var(--c-q-dia), #9CC3FF)', transition: 'left 150ms linear' }} />
          <div className="absolute top-1/2 h-[18cqh] w-[18cqh] -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, transition: 'left 150ms linear' }}>
            <div className="h-full w-full" style={{ animation: 'spin-slow 1.6s linear infinite' }}><Spark className="h-full w-full" color="#FFF4C2" /></div>
          </div>
        </div>
        <div className="w-[19%] shrink-0"><Wizard team={1} /></div>
      </div>
    </div>
  );
}
