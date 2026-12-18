// Safe vibration helpers. iOS Safari has no Vibration API, so every call is a silent no-op there.
function buzz(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* not allowed (no user gesture yet, or unsupported) */ }
}

export const haptics = {
  /** every press of a big button */
  tap: () => buzz(15),
  /** red light just came on */
  warn: () => buzz([40, 50, 40]),
  /** caught by the wolf: long–short–long */
  caught: () => buzz([180, 80, 60, 80, 180]),
  /** lottery win: a quick drum roll then a long buzz */
  win: () => buzz([40, 40, 40, 40, 40, 40, 400]),
};
