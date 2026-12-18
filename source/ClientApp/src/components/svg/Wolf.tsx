import { memo } from 'react';

export type WolfView = 'back' | 'side' | 'front';
export type WolfEyes = 'closed' | 'open' | 'red';

const HEAD = 'M34 98 L58 64 L120 50 L182 64 L206 98 L198 146 L156 182 L120 204 L84 182 L42 146 Z';
const MUZZLE = 'M84 122 L156 122 L150 168 L120 194 L90 168 Z';
const CHEEK_L = 'M42 146 L28 132 L40 128 L30 112 L46 114';
const CHEEK_R = 'M198 146 L212 132 L200 128 L210 112 L194 114';

/**
 * Big bad wolf head in cut paper.
 * back = sleeping (green light), side = turning (yellow), front + red eyes = scanning (red light).
 */
export const WolfHead = memo(function WolfHead({ view, eyes = 'open', jaw = false, className }: { view: WolfView; eyes?: WolfEyes; jaw?: boolean; className?: string }) {
  if (view === 'back') {
    return (
      <svg viewBox="0 0 260 230" className={className} aria-hidden>
        <path d="M44 96 L64 12 L108 62 Z" transform="translate(6 6)" fill="var(--c-ink)" />
        <path d="M44 96 L64 12 L108 62 Z M196 96 L176 12 L132 62 Z" fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
        <path d={HEAD} transform="translate(6 6)" fill="var(--c-ink)" />
        <path d={HEAD} fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
        {/* back of the head: fur stripes, no face */}
        <path d="M98 74 L106 104 M120 70 L120 106 M142 74 L134 104 M84 126 L96 150 M156 126 L144 150 M120 130 L120 168" fill="none" stroke="#47506A" strokeWidth="6" strokeLinecap="round" />
        {/* paper "Z" cut-outs drifting up */}
        <g className="wolf-zzz" fill="var(--c-paper)" stroke="var(--c-ink)" strokeWidth="2.5" strokeLinejoin="round">
          <path d="M206 40 h22 l-16 18 h18 v7 h-30 l16 -18 h-10 z" />
          <path d="M228 8 h15 l-11 12 h12 v5 h-20 l11 -12 h-7 z" transform="translate(4 0)" />
        </g>
      </svg>
    );
  }
  if (view === 'side') {
    return (
      <svg viewBox="0 0 260 230" className={className} aria-hidden>
        <path d="M120 90 L132 10 L170 70 Z" fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M70 96 L118 58 L188 66 L222 104 L212 156 L168 190 L110 186 L72 150 Z" transform="translate(6 6)" fill="var(--c-ink)" />
        <path d="M70 96 L118 58 L188 66 L222 104 L212 156 L168 190 L110 186 L72 150 Z" fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M72 120 L8 132 L4 150 L60 162 L82 152 Z" fill="var(--c-wolf-belly)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
        <ellipse cx="10" cy="136" rx="9" ry="7" fill="var(--c-ink)" />
        <path d="M96 100 L128 94 L120 110 Z" fill="var(--c-caution)" stroke="var(--c-ink)" strokeWidth="3" />
        <circle cx="116" cy="102" r="3.5" fill="var(--c-ink)" />
        <path d="M92 88 L130 82" stroke="var(--c-ink)" strokeWidth="5" strokeLinecap="round" />
      </svg>
    );
  }
  const red = eyes === 'red';
  return (
    <svg viewBox="0 0 260 230" className={className} aria-hidden>
      <defs>
        <radialGradient id="wolf-glow">
          <stop offset="0" stopColor="#FF6B6B" stopOpacity=".9" />
          <stop offset="1" stopColor="#E63946" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M40 98 L60 8 L108 60 Z M200 98 L180 8 L132 60 Z" fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M58 82 L64 32 L92 62 Z M182 82 L176 32 L148 62 Z" fill="var(--c-skin)" />
      <path d={HEAD} transform="translate(6 6)" fill="var(--c-ink)" />
      <path d={HEAD} fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      <path d={CHEEK_L} fill="none" stroke="var(--c-ink)" strokeWidth="3" strokeLinejoin="round" />
      <path d={CHEEK_R} fill="none" stroke="var(--c-ink)" strokeWidth="3" strokeLinejoin="round" />
      <path d={MUZZLE} fill="var(--c-wolf-belly)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      {red && <><circle cx="88" cy="106" r="30" fill="url(#wolf-glow)" /><circle cx="152" cy="106" r="30" fill="url(#wolf-glow)" /></>}
      <g className={eyes === 'open' ? 'wolf-eyes-blink' : undefined} style={{ transformOrigin: '120px 106px' }}>
        {eyes === 'closed' ? (
          <path d="M74 108 q14 8 28 0 M138 108 q14 8 28 0" fill="none" stroke="var(--c-ink)" strokeWidth="4.5" strokeLinecap="round" />
        ) : (
          <>
            <path d="M70 108 L104 98 L98 116 Z M170 108 L136 98 L142 116 Z" fill={red ? 'var(--c-wolf)' : 'var(--c-caution)'} stroke="var(--c-ink)" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="92" cy="106" r="3.5" fill="var(--c-ink)" /><circle cx="148" cy="106" r="3.5" fill="var(--c-ink)" />
          </>
        )}
      </g>
      <path d="M66 92 L106 100 M174 92 L134 100" stroke="var(--c-ink)" strokeWidth="6" strokeLinecap="round" />
      <path d="M106 140 L134 140 L120 154 Z" fill="var(--c-ink)" />
      {jaw ? (
        <g>
          <path d="M92 164 L148 164 L140 192 L100 192 Z" fill="#8B1A2B" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M96 164 L104 178 L112 164 L120 178 L128 164 L136 178 L144 164" fill="var(--c-paper)" stroke="var(--c-ink)" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      ) : (
        <path d="M100 168 L110 174 L120 168 L130 174 L140 168" fill="none" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      )}
    </svg>
  );
});

/** Running wolf (side view, facing left) for the lottery charge. */
export const WolfRunner = memo(function WolfRunner({ className, carrying }: { className?: string; carrying?: boolean }) {
  const body = 'M70 70 L118 52 L196 58 L236 78 L226 112 L188 120 L120 118 L82 104 Z';
  return (
    <svg viewBox="0 0 280 170" className={`wolf-runner ${className ?? ''}`} aria-hidden>
      <path d="M232 76 L276 52 L268 86 Z" fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      <g className="wolf-legs-a" fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round">
        <path d="M100 104 L84 150 L100 152 L118 112 Z" /><path d="M200 112 L218 154 L232 150 L216 108 Z" />
      </g>
      <g className="wolf-legs-b" fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round">
        <path d="M124 112 L134 156 L148 154 L140 110 Z" /><path d="M178 116 L170 158 L184 160 L194 114 Z" />
      </g>
      <path d={body} transform="translate(5 5)" fill="var(--c-ink)" />
      <path d={body} fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M96 100 L150 112 L196 110" fill="none" stroke="var(--c-wolf-belly)" strokeWidth="6" strokeLinecap="round" />
      {/* head */}
      <path d="M80 30 L92 2 L108 34 Z" fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M66 48 L96 28 L122 48 L118 74 L78 90 Z" fill="var(--c-wolf-fur)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M70 58 L14 66 L10 80 L34 82 L76 86 Z" fill="var(--c-wolf-belly)" stroke="var(--c-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      <ellipse cx="14" cy="70" rx="7" ry="6" fill="var(--c-ink)" />
      <path d="M78 50 L98 46 L92 58 Z" fill="var(--c-wolf)" stroke="var(--c-ink)" strokeWidth="2.5" />
      {carrying && <path d="M16 82 L30 92 L44 84 L58 94 L72 86" fill="none" stroke="var(--c-paper)" strokeWidth="4" />}
      {/* speed strips */}
      <g className="wolf-speed" fill="var(--c-paper)" stroke="var(--c-ink)" strokeWidth="2.5">
        <rect x="244" y="96" width="34" height="8" rx="3" /><rect x="236" y="120" width="40" height="8" rx="3" /><rect x="250" y="140" width="26" height="7" rx="3" />
      </g>
    </svg>
  );
});
