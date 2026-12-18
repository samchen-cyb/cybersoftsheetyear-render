// A 3D soft-serve rendered off-screen to a still picture (see lib/swirl3d), lazily loading three.js.
import { memo, useEffect, useState } from 'react';

type Draw = typeof import('../lib/swirl3d');
let mod: Draw | null = null;
let loading: Promise<Draw> | null = null;
const load = () => (loading ??= import('../lib/swirl3d').then(m => (mod = m)));

/** art = [flavour, x0, y0, z0, …]; minTop keeps several pictures at the same scale (world units). */
export const SwirlImage = memo(function SwirlImage({ art, minTop = 1.8, className = '', alt = '霜淇淋作品', w = 300, h = 400 }: {
  art?: number[]; minTop?: number; className?: string; alt?: string; w?: number; h?: number;
}) {
  const pic = (m: Draw | null) => {
    if (!m) return '';
    try { return m.swirlPicture(art && art.length > 3 ? art : m.demoArt(), w, h, minTop); } catch { return ''; }
  };
  const [src, setSrc] = useState(() => pic(mod));
  useEffect(() => {
    let live = true;
    if (mod) setSrc(pic(mod));
    else void load().then(m => { if (live) setSrc(pic(m)); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, minTop, w, h]);
  return src
    ? <img src={src} alt={alt} className={`object-contain ${className}`} draggable={false} />
    : <div className={className} aria-label={alt} />;
});

/** Top of the tallest picture in a set, in world units, so they share one scale. */
export function artTop(arts: (number[] | undefined)[]) {
  let top = 1.8;
  for (const a of arts) if (a) for (let i = 2; i < a.length; i += 3) top = Math.max(top, a[i] / 1000 + 0.3);
  return top;
}
