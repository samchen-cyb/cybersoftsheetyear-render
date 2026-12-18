import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { ConnectionStatus } from '../../services/IGameClient';

type Tone = 'paper' | 'gold' | 'wolf' | 'kraft' | 'ink' | 'tri' | 'dia' | 'cir' | 'sqr' | 'grass';
const TONE: Record<Tone, string> = {
  paper: 'bg-surface text-on',
  gold: 'bg-gold text-ink',
  wolf: 'bg-wolf text-paper',
  kraft: 'bg-kraft text-on',
  ink: 'bg-ink text-paper',
  tri: 'bg-q-tri text-ink',
  dia: 'bg-q-dia text-paper',
  cir: 'bg-q-cir text-paper',
  sqr: 'bg-q-sqr text-ink',
  grass: 'bg-grass-3 text-paper',
};

/** Physical toy key: 3px ink outline, hard shadow, sinks 4px when pressed. */
export function ToyButton({ tone = 'paper', className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return (
    <button type="button" {...rest} className={`btn-toy ${TONE[tone]} ${className}`}>
      {children}
    </button>
  );
}

export function PaperCard({ className = '', children, kraft }: { className?: string; children: ReactNode; kraft?: boolean }) {
  return <div className={`${kraft ? 'paper-kraft' : 'paper'} ${className}`}>{children}</div>;
}

const STATUS: Record<ConnectionStatus, { color: string; label: string }> = {
  online: { color: '#3DDC84', label: '已連線' },
  connecting: { color: 'var(--c-gold)', label: '連線中' },
  reconnecting: { color: 'var(--c-gold)', label: '重新連線中' },
  offline: { color: 'var(--c-wolf)', label: '連線中斷' },
};

export function StatusLight({ status, showLabel = true, className = '' }: { status: ConnectionStatus; showLabel?: boolean; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`} role="status" aria-live="polite">
      <span className="inline-block size-3 rounded-full" style={{ background: s.color, border: '2px solid var(--c-ink)' }} />
      {showLabel && <span>{s.label}</span>}
    </span>
  );
}

/**
 * Two-step button for risky actions: the first press arms it (turns wolf red, 5 s window),
 * the second press runs the action.
 */
export function ArmButton({ label, armedLabel, onConfirm, className = '' }: { label: string; armedLabel?: string; onConfirm: () => void; className?: string }) {
  const [armedUntil, setArmedUntil] = useState(0);
  const [, force] = useState(0);
  useEffect(() => {
    if (!armedUntil) return;
    const t = setInterval(() => { if (Date.now() > armedUntil) setArmedUntil(0); else force(x => x + 1); }, 200);
    return () => clearInterval(t);
  }, [armedUntil]);
  const armed = armedUntil > Date.now();
  const left = Math.ceil((armedUntil - Date.now()) / 1000);
  return (
    <ToyButton tone={armed ? 'wolf' : 'paper'} className={`px-4 py-2 ${className}`}
      onClick={() => { if (armed) { setArmedUntil(0); onConfirm(); } else setArmedUntil(Date.now() + 5000); }}>
      {armed ? `${armedLabel ?? '再按一次確認'}（${left}）` : label}
    </ToyButton>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} className="paper m-auto w-[min(92vw,520px)] p-6 backdrop:bg-ink/60">
      <h2 className="mb-4 text-2xl font-black">{title}</h2>
      {children}
    </dialog>
  );
}

/** Animated integer that counts up/down towards `value`. */
export function Ticker({ value, className = '' }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now(), a = from.current, b = value;
    if (a === b) return;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 500);
      const v = Math.round(a + (b - a) * (1 - Math.pow(1 - k, 3)));
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step); else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = b; };
  }, [value]);
  return <span className={`num-tab ${className}`}>{shown.toLocaleString('zh-TW')}</span>;
}
