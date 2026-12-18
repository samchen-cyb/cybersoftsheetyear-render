// Safe vibration helpers. iOS Safari has no Vibration API, so every call is a silent no-op there.
function buzz(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* not allowed (no user gesture yet, or unsupported) */ }
}

export const haptics = {
  /** every press of a big button */
  tap: () => buzz(15),
  /** red light just came on */
  warn: () => buzz([40, 50, 40]),
  /** win: a quick drum roll then a long buzz */
  win: () => buzz([40, 40, 40, 40, 40, 40, 400]),
};
