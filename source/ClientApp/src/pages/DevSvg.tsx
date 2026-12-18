import { useEffect, useState } from 'react';
import { Sheep, type SheepPose } from '../components/svg/Sheep';
import { GiantSheep } from '../components/svg/GiantSheep';
import { WolfHead, WolfRunner } from '../components/svg/Wolf';
import { Bush, EarTag, Fence, FinishRibbon, QuizShape, RoundPen, Scissors } from '../components/svg/Props';
import { SoftServe } from '../components/svg/Fun';

/** /dev/svg — every character and prop on one sheet for design review. */
export default function DevSvg() {
  const [shorn, setShorn] = useState(0);
  const [open, setOpen] = useState(1);
  useEffect(() => {
    const t = setInterval(() => { setShorn(s => (s >= 1 ? 0 : s + 0.08)); setOpen(o => (o ? 0 : 1)); }, 600);
    return () => clearInterval(t);
  }, []);
  const poses: SheepPose[] = ['still', 'idle', 'walk', 'run', 'jump', 'startled'];
  return (
    <div className="min-h-screen bg-stage p-8 text-paper">
      <h1 className="mb-6 text-3xl font-black">SVG 角色檢視</h1>
      <section className="paper mb-8 grid grid-cols-6 gap-4 p-6 text-on">
        {poses.map((p, i) => (
          <figure key={p} className="text-center">
            <Sheep pose={p} tagColor={(i % 8) + 1} tagNo={i + 7} className="w-full" />
            <figcaption>{p}</figcaption>
          </figure>
        ))}
        <figure className="text-center"><Sheep caged tagColor={3} tagNo={12} className="w-full" /><figcaption>caged</figcaption></figure>
        <figure className="text-center"><Sheep wool={0.2} tagColor={5} className="w-full" /><figcaption>wool .2</figcaption></figure>
      </section>
      <section className="mb-8 grid grid-cols-4 gap-6">
        <div className="paper p-4"><WolfHead view="back" /></div>
        <div className="paper p-4"><WolfHead view="side" /></div>
        <div className="paper p-4"><WolfHead view="front" eyes="open" /></div>
        <div className="paper bg-night p-4" style={{ background: 'var(--c-night)' }}><WolfHead view="front" eyes="red" jaw /></div>
        <div className="paper col-span-2 p-4"><WolfRunner carrying /></div>
        <div className="paper p-4"><Scissors open={open} /></div>
        <div className="paper p-4"><Bush /></div>
      </section>
      <section className="mb-8 grid grid-cols-3 gap-6">
        <div className="paper p-4"><GiantSheep shorn={shorn} cycle={0} /></div>
        <div className="paper relative p-4"><RoundPen part="back" /><RoundPen part="front" className="absolute inset-4" /></div>
        <div className="paper flex items-end gap-4 p-4">
          <Fence className="h-40" /><FinishRibbon className="h-40 w-8" />
          {[0, 1, 2, 3].map(k => <QuizShape key={k} kind={k as 0 | 1 | 2 | 3} className="w-14" />)}
          <EarTag color={2} no={128} className="w-14" />
        </div>
        <div className="paper col-span-3 flex items-end gap-6 p-4">
          {[[], [0, 140, 4, 120, -2, 100, 6, 80, 2, 60, 0, 40], [10, 150, 18, 120, 30, 90]].map((o, i) => <SoftServe key={i} rings={o} tagColor={i * 2 + 1} className="h-56" />)}
        </div>
      </section>
    </div>
  );
}
