import { AUDIO_CONFIG } from '../data/audio.js';

export function createAudioSystem({ initialMuted = AUDIO_CONFIG.defaultMuted } = {}) {
  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let surfGain = null;
  let surfStarted = false;
  let muted = Boolean(initialMuted);
  let paused = false;
  let backgroundHidden = false;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended' && !backgroundHidden && !muted) {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted || backgroundHidden ? 0 : AUDIO_CONFIG.masterVolume;
      masterGain.connect(ctx.destination);

      // Shared 2-second white noise buffer (zero per-shot allocations!)
      const len = ctx.sampleRate * 2;
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      startOceanSurf();
      return ctx;
    } catch {
      return null;
    }
  }

  function startOceanSurf() {
    if (!ctx || !noiseBuffer || surfStarted) return;
    surfStarted = true;
    try {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.7;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = AUDIO_CONFIG.surfLfoFreq;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      surfGain = ctx.createGain();
      surfGain.gain.value = paused || muted || backgroundHidden ? 0 : AUDIO_CONFIG.surfVolume;

      src.connect(filter);
      filter.connect(surfGain);
      surfGain.connect(masterGain);
      src.start();
    } catch {
      // Ignore Web Audio errors
    }
  }

  function unlock() {
    ensureContext();
  }

  function updateMasterGain() {
    if (!masterGain || !ctx) return;
    masterGain.gain.setTargetAtTime(muted || backgroundHidden ? 0 : AUDIO_CONFIG.masterVolume, ctx.currentTime, 0.02);
    if (surfGain) {
      surfGain.gain.setTargetAtTime(paused || muted || backgroundHidden ? 0 : AUDIO_CONFIG.surfVolume, ctx.currentTime, 0.08);
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    updateMasterGain();
    if (!muted && !backgroundHidden && ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function toggleMute() {
    setMuted(!muted);
    return muted;
  }

  function setPaused(value) {
    paused = Boolean(value);
    updateMasterGain();
  }

  function setBackgroundHidden(hidden) {
    backgroundHidden = Boolean(hidden);
    updateMasterGain();
    if (ctx) {
      if (backgroundHidden) {
        if (ctx.state === 'running') {
          ctx.suspend().catch(() => {});
        }
      } else if (!muted && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    }
  }

  function playShot(weaponId = 'light_mg') {
    if (muted || paused) return;
    const ac = ensureContext();
    if (!ac || !noiseBuffer) return;
    const profile = AUDIO_CONFIG.shotProfiles[weaponId] || AUDIO_CONFIG.shotProfiles.default;
    const t = ac.currentTime;

    // Transient noise crack
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = profile.freq * (0.94 + Math.random() * 0.12);
    filter.Q.value = profile.q;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(profile.gain, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + profile.duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(t, Math.random() * 1.2, profile.duration);

    // Subtle sub-bass mechanical thump
    const osc = ac.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(profile.thumpFreq, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + profile.duration * 0.8);
    const oGain = ac.createGain();
    oGain.gain.setValueAtTime(profile.gain * 0.55, t);
    oGain.gain.exponentialRampToValueAtTime(0.001, t + profile.duration);
    osc.connect(oGain);
    oGain.connect(masterGain);
    osc.start(t);
    osc.stop(t + profile.duration);
  }

  function playExplosion(scale = 1) {
    if (muted || paused) return;
    const ac = ensureContext();
    if (!ac || !noiseBuffer) return;
    const cfg = AUDIO_CONFIG.explosion;
    const dur = Math.min(cfg.maxDuration, Math.max(cfg.minDuration, cfg.minDuration * scale));
    const t = ac.currentTime;

    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cfg.baseFreq * 2.1, t);
    filter.frequency.exponentialRampToValueAtTime(65, t + dur);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(cfg.gain * Math.min(1.25, 0.7 + scale * 0.25), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(t, Math.random() * 0.8, dur);
  }

  function playRocket() {
    if (muted || paused) return;
    const ac = ensureContext();
    if (!ac || !noiseBuffer) return;
    const cfg = AUDIO_CONFIG.rocket;
    const t = ac.currentTime;

    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cfg.startFreq, t);
    filter.frequency.exponentialRampToValueAtTime(cfg.endFreq, t + cfg.duration);
    filter.Q.value = 1.6;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.linearRampToValueAtTime(cfg.gain, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, t + cfg.duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(t, Math.random(), cfg.duration);
  }

  function playKill(isBig = false) {
    if (muted || paused) return;
    const ac = ensureContext();
    if (!ac) return;
    const cfg = AUDIO_CONFIG.kill;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isBig ? cfg.bigFreq : cfg.soldierFreq, t);
    osc.frequency.exponentialRampToValueAtTime(isBig ? cfg.bigFreq * 1.45 : cfg.soldierFreq * 1.35, t + cfg.duration);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(cfg.gain, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + cfg.duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + cfg.duration);
  }

  function playReload() {
    if (muted || paused) return;
    const ac = ensureContext();
    if (!ac) return;
    const cfg = AUDIO_CONFIG.reload;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(cfg.freq, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + cfg.duration);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(cfg.gain * 0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + cfg.duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + cfg.duration);
  }

  function playClick() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const cfg = AUDIO_CONFIG.uiClick;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(cfg.freq, t);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(cfg.gain, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + cfg.duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + cfg.duration);
  }

  function playVictory() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const baseT = ac.currentTime;
    AUDIO_CONFIG.victoryChord.forEach((freq, idx) => {
      const t = baseT + idx * 0.09;
      const osc = ac.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    isMuted: () => muted,
    setPaused,
    setBackgroundHidden,
    playShot,
    playExplosion,
    playRocket,
    playKill,
    playReload,
    playClick,
    playVictory,
  };
}
