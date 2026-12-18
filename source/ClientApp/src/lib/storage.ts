// localStorage keys for the player identity (survives reloads and background kills)
const K = { playerId: 'yeg.playerId', token: 'yeg.token', pin: 'yeg.adminPin', sound: 'yeg.sound', music: 'yeg.music', musicVol: 'yeg.musicVol' } as const;

export const identity = {
  get(): { playerId: string; token: string } | null {
    const playerId = localStorage.getItem(K.playerId);
    const token = localStorage.getItem(K.token);
    return playerId && token ? { playerId, token } : null;
  },
  set(playerId: string, token: string) {
    localStorage.setItem(K.playerId, playerId);
    localStorage.setItem(K.token, token);
  },
  clear() {
    localStorage.removeItem(K.playerId);
    localStorage.removeItem(K.token);
  },
};

export const adminPin = {
  get: () => sessionStorage.getItem(K.pin),
  set: (pin: string) => sessionStorage.setItem(K.pin, pin),
  clear: () => sessionStorage.removeItem(K.pin),
};

export const soundPref = {
  get: () => localStorage.getItem(K.sound) === 'on',
  set: (on: boolean) => localStorage.setItem(K.sound, on ? 'on' : 'off'),
};

/** Background music on the big screen: on unless switched off. */
export const musicPref = {
  get: () => localStorage.getItem(K.music) !== 'off',
  set: (on: boolean) => localStorage.setItem(K.music, on ? 'on' : 'off'),
};

export const musicVol = {
  get: () => { const v = parseFloat(localStorage.getItem(K.musicVol) ?? ''); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5; },
  set: (v: number) => localStorage.setItem(K.musicVol, String(v)),
};
