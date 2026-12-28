import { memo } from 'react';
import { cloudPath, TAG_VAR } from './shapes';

export type SheepPose = 'still' | 'idle' | 'walk' | 'run' | 'jump' | 'startled';

interface Props {
  tagColor?: number;      // 1..8 → --tag-n ; 0 = no ear tag
  tagNo?: number;
  pose?: SheepPose;
  /** 0..1 — how much wool is left (shrinks the fleece) */
  wool?: number;
  caged?: boolean;
  /** golden fleece: worth 2 in 數羊大挑戰 */
  gold?: boolean;
  className?: string;
  title?: string;
}

const WOOL = cloudPath(95, 88, 66, 44, 13, 11, 0.14);
const TUFT = cloudPath(166, 50, 15, 10, 6, 5, 0.1);

/**
 * Paper-cut sheep, facing right. Two stacked layers (ink offset + cream fleece) give the cut-paper depth;
 * the player identity lives on the ear tag, so the fleece always stays wool-cream.
 */
export const Sheep = memo(function Sheep({ tagColor = 0, tagNo, pose = 'still', wool = 1, caged, gold, className, title }: Props) {
  const s = 0.62 + 0.38 * Math.max(0, Math.min(1, wool));
  const fleece = gold ? 'var(--c-gold)' : 'var(--c-paper)';
  const eyeR = pose === 'startled' ? 7 : 5;
  return (
    <svg viewBox="0 0 210 170" className={`sheep sheep--${pose} ${caged ? 'sheep--caged' : ''} ${className ?? ''}`}
      role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      {/* legs: back pair / front pair animate in opposite phase */}
      <g className="sheep-legs-a" fill="var(--c-ink)">
        <rect x="58" y="108" width="15" height="44" rx="7" />
        <rect x="124" y="108" width="15" height="44" rx="7" />
      </g>
      <g className="sheep-legs-b" fill="var(--c-ink)">
        <rect x="80" y="110" width="15" height="42" rx="7" />
        <rect x="144" y="108" width="15" height="44" rx="7" />
      </g>
      {/* fleece: ink shadow layer + cream layer */}
      <g className="sheep-body" style={{ transform: `scale(${s})`, transformOrigin: '95px 92px' }}>
        <path d={WOOL} transform="translate(6 6)" fill="var(--c-ink)" />
        <path d={WOOL} fill={fleece} stroke="var(--c-ink)" strokeWidth="3" strokeLinejoin="round" />
        <path d="M60 78 q10 -10 22 -2 M100 70 q12 -9 24 0 M78 104 q12 -8 24 0" fill="none" stroke={gold ? 'var(--c-paper)' : 'var(--c-paper-2)'} strokeWidth="4" strokeLinecap="round" />
      </g>
      {/* head */}
      <g className="sheep-head">
        <ellipse cx="170" cy="80" rx="25" ry="31" transform="rotate(-14 170 80)" fill="var(--c-ink)" />
        <ellipse cx="148" cy="62" rx="17" ry="7.5" transform="rotate(-28 148 62)" fill="var(--c-ink)" />
        <path d={TUFT} fill={fleece} stroke="var(--c-ink)" strokeWidth="3" />
        <circle cx="177" cy="76" r={eyeR} fill="var(--c-paper)" />
        <circle cx={pose === 'startled' ? 178 : 179} cy="76" r={pose === 'startled' ? 2.4 : 2.6} fill="var(--c-ink)" />
        <path d="M184 98 q5 3 9 -1" fill="none" stroke="var(--c-paper-2)" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      {gold && [[28, 26, 13], [196, 22, 10], [150, 18, 7]].map(([x, y, r]) => (
        <path key={x} d={`M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`}
          fill="var(--c-paper)" stroke="var(--c-gold)" strokeWidth="2.5" strokeLinejoin="round" />
      ))}
      {tagColor > 0 && (
        <g className="sheep-tag">
          <rect x="128" y="62" width="22" height="18" rx="4" fill={TAG_VAR(tagColor)} stroke="var(--c-ink)" strokeWidth="3" />
          <circle cx="139" cy="66" r="1.8" fill="var(--c-ink)" />
          {tagNo !== undefined && (
            <text x="139" y="78" textAnchor="middle" fontSize="9" fontFamily="var(--f-mono)" fontWeight="700" fill="var(--c-ink)">
              {tagNo > 999 ? '' : tagNo}
            </text>
          )}
        </g>
      )}
      {caged && (
        <g className="sheep-cage" stroke="var(--c-ink)" strokeWidth="4">
          <rect x="22" y="14" width="184" height="148" rx="10" fill="none" />
          {[52, 82, 112, 142, 172].map(x => <line key={x} x1={x} y1="14" x2={x} y2="162" stroke="var(--c-cage)" strokeWidth="6" />)}
          {[52, 82, 112, 142, 172].map(x => <line key={'o' + x} x1={x} y1="14" x2={x} y2="162" strokeWidth="2" />)}
        </g>
      )}
    </svg>
  );
});
