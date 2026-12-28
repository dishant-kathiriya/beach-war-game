export const AUDIO_CONFIG = {
  masterVolume: 0.42,
  surfVolume: 0.06,
  surfLfoFreq: 0.14,
  defaultMuted: false,
  shotProfiles: {
    light_mg: { freq: 920, q: 1.2, thumpFreq: 145, duration: 0.085, gain: 0.34 },
    heavy_mg: { freq: 640, q: 1.0, thumpFreq: 110, duration: 0.125, gain: 0.44 },
    minigun: { freq: 1150, q: 1.5, thumpFreq: 185, duration: 0.055, gain: 0.24 },
    twin_mg: { freq: 780, q: 1.1, thumpFreq: 128, duration: 0.105, gain: 0.4 },
    autocannon: { freq: 420, q: 0.85, thumpFreq: 78, duration: 0.22, gain: 0.56 },
    default: { freq: 860, q: 1.1, thumpFreq: 140, duration: 0.09, gain: 0.32 },
  },
  explosion: {
    minDuration: 0.38,
    maxDuration: 0.85,
    baseFreq: 240,
    gain: 0.52,
  },
  rocket: {
    duration: 0.34,
    startFreq: 260,
    endFreq: 980,
    gain: 0.24,
  },
  kill: {
    soldierFreq: 740,
    bigFreq: 520,
    duration: 0.11,
    gain: 0.16,
  },
  reload: {
    freq: 1450,
    duration: 0.06,
    gain: 0.18,
  },
  uiClick: {
    freq: 680,
    duration: 0.04,
    gain: 0.1,
  },
  victoryChord: [392.0, 493.88, 587.33, 783.99],
};
