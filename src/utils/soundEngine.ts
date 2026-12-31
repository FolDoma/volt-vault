/**
 * VoltVault Synthesized Micro-Sound Engine
 * Zero-dependency Web Audio API synthesizer with lazy gesture unlock,
 * low-volume restrained envelopes, and graceful no-op fallback.
 */

let soundEnabled = true;
let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let unlockListenersAttached = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function detachUnlockListeners(): void {
  if (!unlockListenersAttached || typeof window === 'undefined') return;
  unlockListenersAttached = false;
  window.removeEventListener('pointerdown', handleFirstGesture, true);
  window.removeEventListener('touchstart', handleFirstGesture, true);
  window.removeEventListener('touchend', handleFirstGesture, true);
  window.removeEventListener('click', handleFirstGesture, true);
  window.removeEventListener('keydown', handleFirstGesture, true);
}

function handleFirstGesture(): void {
  try {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) {
      detachUnlockListeners();
      return;
    }
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    if (audioCtx.state === 'running') {
      detachUnlockListeners();
    }
  } catch {
    detachUnlockListeners();
  }
}

function attachUnlockListeners(): void {
  if (unlockListenersAttached || typeof window === 'undefined') return;
  unlockListenersAttached = true;
  window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', handleFirstGesture, { capture: true, passive: true });
  window.addEventListener('touchend', handleFirstGesture, { capture: true, passive: true });
  window.addEventListener('click', handleFirstGesture, { capture: true, passive: true });
  window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
}

attachUnlockListeners();

function getReadyContext(): AudioContext | null {
  if (!soundEnabled) return null;
  try {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    if (audioCtx.state === 'closed') {
      audioCtx = new Ctor();
      noiseBuffer = null;
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

/** Enable or disable all synthesized micro-sounds. */
export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = Boolean(enabled);
}

/** Return whether synthesized micro-sounds are currently enabled (default true). */
export function isSoundEnabled(): boolean {
  return soundEnabled;
}

/**
 * Subtle 12ms mechanical detent tick (high-passed short click, 1400→800Hz)
 * for snapping to a new can in Flow.
 */
export function playDetentTick(): void {
  const ctx = getReadyContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const hp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.012);

    hp.type = 'highpass';
    hp.frequency.setValueAtTime(650, now);
    hp.Q.setValueAtTime(0.8, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);

    osc.connect(hp);
    hp.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.015);
  } catch {
    // Gracefully ignore audio errors
  }
}

/**
 * Crisp, restrained metallic can-tab pop + brief airy fizz shimmer (~180ms bandpass noise burst)
 * on drink unlock.
 */
export function playCanPopUnlock(): void {
  const ctx = getReadyContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // 1. Metallic tab snap (primary ping)
    const metalOsc = ctx.createOscillator();
    const metalGain = ctx.createGain();
    metalOsc.type = 'triangle';
    metalOsc.frequency.setValueAtTime(1880, now);
    metalOsc.frequency.exponentialRampToValueAtTime(920, now + 0.022);

    metalGain.gain.setValueAtTime(0.0001, now);
    metalGain.gain.linearRampToValueAtTime(0.08, now + 0.002);
    metalGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    metalOsc.connect(metalGain);
    metalGain.connect(ctx.destination);
    metalOsc.start(now);
    metalOsc.stop(now + 0.032);

    // 2. Tight can-body pop thump
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(260, now);
    popOsc.frequency.exponentialRampToValueAtTime(96, now + 0.03);

    popGain.gain.setValueAtTime(0.0001, now);
    popGain.gain.linearRampToValueAtTime(0.095, now + 0.003);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

    popOsc.connect(popGain);
    popGain.connect(ctx.destination);
    popOsc.start(now);
    popOsc.stop(now + 0.04);

    // 3. Airy carbonation fizz shimmer (~180ms bandpass noise burst)
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3800, now + 0.014);
    bp.frequency.exponentialRampToValueAtTime(5600, now + 0.195);
    bp.Q.setValueAtTime(1.35, now + 0.014);

    const fizzGain = ctx.createGain();
    fizzGain.gain.setValueAtTime(0.0001, now + 0.014);
    fizzGain.gain.linearRampToValueAtTime(0.068, now + 0.034);
    fizzGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.195);

    noise.connect(bp);
    bp.connect(fizzGain);
    fizzGain.connect(ctx.destination);

    noise.start(now + 0.014);
    noise.stop(now + 0.205);
  } catch {
    // Gracefully ignore audio errors
  }
}

/**
 * Warm ascending harmonic sine/triangle chord pulse (C5–E5–G5–B5) on Level Up.
 */
export function playLevelUpChord(): void {
  const ctx = getReadyContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77]; // C5, E5, G5, B5

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, now);
    lp.Q.setValueAtTime(0.6, now);
    lp.connect(ctx.destination);

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const duration = 0.42 + idx * 0.05;

      // Warm sine fundamental
      const sine = ctx.createOscillator();
      const sineGain = ctx.createGain();
      sine.type = 'sine';
      sine.frequency.setValueAtTime(freq, start);

      sineGain.gain.setValueAtTime(0.0001, start);
      sineGain.gain.linearRampToValueAtTime(0.062, start + 0.014);
      sineGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      sine.connect(sineGain);
      sineGain.connect(lp);
      sine.start(start);
      sine.stop(start + duration + 0.02);

      // Soft triangle harmonic bloom
      const tri = ctx.createOscillator();
      const triGain = ctx.createGain();
      tri.type = 'triangle';
      tri.frequency.setValueAtTime(freq, start);

      triGain.gain.setValueAtTime(0.0001, start);
      triGain.gain.linearRampToValueAtTime(0.024, start + 0.018);
      triGain.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.85);

      tri.connect(triGain);
      triGain.connect(lp);
      tri.start(start);
      tri.stop(start + duration + 0.02);
    });
  } catch {
    // Gracefully ignore audio errors
  }
}

/**
 * Crisp 2-note crystalline bell chime on Achievement unlock.
 */
export function playAchievementChime(): void {
  const ctx = getReadyContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [1046.5, 1567.98]; // C6 → G6

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const duration = idx === 0 ? 0.26 : 0.36;

      // Fundamental bell tone
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.072, start + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);

      // Subtle crystalline overtone
      const overtone = ctx.createOscillator();
      const overtoneGain = ctx.createGain();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, start);

      overtoneGain.gain.setValueAtTime(0.0001, start);
      overtoneGain.gain.linearRampToValueAtTime(0.018, start + 0.003);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.55);

      overtone.connect(overtoneGain);
      overtoneGain.connect(ctx.destination);
      overtone.start(start);
      overtone.stop(start + duration * 0.6 + 0.015);
    });
  } catch {
    // Gracefully ignore audio errors
  }
}

/**
 * Ultra-subtle 10ms soft tap on Quick-Log / filter switch.
 */
export function playSoftTap(): void {
  const ctx = getReadyContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.01);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.052, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.01);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.013);
  } catch {
    // Gracefully ignore audio errors
  }
}
