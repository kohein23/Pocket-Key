let retroCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!retroCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      retroCtx = new Ctx();
    }
  }
  if (retroCtx && retroCtx.state === 'suspended') {
    retroCtx.resume().catch(() => {});
  }
  return retroCtx;
}

function playTone(
  enabled: boolean,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType = 'square',
  volume = 0.045,
  delay = 0
): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  try {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), start + duration);
    }
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.005);
  } catch {
    // Ignore Web Audio autoplay restrictions
  }
}

export function playEatBeep(enabled: boolean): void {
  playTone(enabled, 680, 960, 0.065, 'square', 0.04);
}

export function playBonusChime(enabled: boolean): void {
  playTone(enabled, 784, 784, 0.055, 'square', 0.045, 0);
  playTone(enabled, 1046, 1046, 0.06, 'square', 0.045, 0.055);
  playTone(enabled, 1318, 1318, 0.09, 'square', 0.045, 0.11);
}

export function playLaserBeep(enabled: boolean): void {
  playTone(enabled, 1180, 260, 0.055, 'square', 0.032);
}

export function playExplosionBeep(enabled: boolean): void {
  playTone(enabled, 190, 55, 0.13, 'sawtooth', 0.055);
}

export function playPaddleBounce(enabled: boolean): void {
  playTone(enabled, 480, 540, 0.04, 'triangle', 0.055);
}

export function playBrickHit(enabled: boolean, pitchBoost = 0): void {
  const base = 520 + Math.min(600, pitchBoost * 45);
  playTone(enabled, base, base * 1.18, 0.045, 'square', 0.038);
}

export function playLevelUpChime(enabled: boolean): void {
  playTone(enabled, 523, 523, 0.07, 'square', 0.045, 0);
  playTone(enabled, 659, 659, 0.07, 'square', 0.045, 0.075);
  playTone(enabled, 784, 784, 0.07, 'square', 0.045, 0.15);
  playTone(enabled, 1046, 1046, 0.13, 'square', 0.05, 0.225);
}

export function playGameOverJingle(enabled: boolean): void {
  playTone(enabled, 392, 370, 0.11, 'square', 0.045, 0);
  playTone(enabled, 330, 311, 0.11, 'square', 0.045, 0.115);
  playTone(enabled, 262, 196, 0.22, 'sawtooth', 0.045, 0.23);
}
