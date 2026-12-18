import { useEffect, useRef, useState } from 'react';

export type MotionState = 'unknown' | 'granted' | 'denied' | 'unsupported';

// Shared across views so a permission granted on the rules screen still applies during the race.
let motionState: MotionState = 'unknown';
let gotEvent = false;
const listeners = new Set<(s: MotionState) => void>();
const setMotion = (s: MotionState) => { motionState = s; listeners.forEach(l => l(s)); };

type IOSMotion = typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Must be called from a tap (iOS only allows the permission prompt from a user gesture). */
export async function requestMotion(): Promise<MotionState> {
  if (!window.isSecureContext || typeof DeviceMotionEvent === 'undefined') { setMotion('unsupported'); return motionState; }
  try {
    const DME = DeviceMotionEvent as IOSMotion;
    if (typeof DME.requestPermission === 'function') {
      const r = await DME.requestPermission();
      if (r !== 'granted') { setMotion('denied'); return motionState; }
    }
    setMotion('granted');
    // a device without an accelerometer never fires events: fall back to tapping
    const probe = () => { gotEvent = true; };
    window.addEventListener('devicemotion', probe, { once: true });
    setTimeout(() => { if (!gotEvent && motionState === 'granted') setMotion('unsupported'); }, 1500);
  } catch {
    setMotion('denied');
  }
  return motionState;
}

export function useMotionState() {
  const [s, setS] = useState(motionState);
  useEffect(() => { listeners.add(setS); return () => { listeners.delete(setS); }; }, []);
  return s;
}

/** Calls onShake for each vigorous shake, debounced to at most one per 200 ms. */
export function useShake(enabled: boolean, onShake: () => void) {
  const cb = useRef(onShake);
  cb.current = onShake;
  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    const h = (e: DeviceMotionEvent) => {
      let mag: number;
      const a = e.acceleration;
      if (a && a.x != null && a.y != null && a.z != null) mag = Math.hypot(a.x, a.y, a.z);
      else {
        const g = e.accelerationIncludingGravity;
        if (!g || g.x == null || g.y == null || g.z == null) return;
        mag = Math.abs(Math.hypot(g.x, g.y, g.z) - 9.81);
      }
      const t = performance.now();
      if (mag > 11 && t - last > 200) { last = t; cb.current(); }
    };
    window.addEventListener('devicemotion', h);
    return () => window.removeEventListener('devicemotion', h);
  }, [enabled]);
}
