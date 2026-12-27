export type SoundEffectName =
  | 'click'
  | 'select'
  | 'success'
  | 'error'
  | 'start'
  | 'signin'
  | 'signout'
  | 'powerup'
  | 'react'
  | 'rankup';

const SOUND_PREF_KEY = 'langualab:sound:v1';

let sharedCtx: AudioContext | null = null;
let memoryFallbackEnabled = true;

export function isSoundEnabled(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return memoryFallbackEnabled;
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return memoryFallbackEnabled;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  memoryFallbackEnabled = enabled;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Ignore storage quota or privacy mode errors.
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    type?: OscillatorType;
    filterFreq?: number;
    startOffset: number;
    duration: number;
    attack?: number;
    gain: number;
  },
): void {
  const startAt = ctx.currentTime + opts.startOffset;
  const endAt = startAt + opts.duration;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, startAt);
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), endAt);
  }

  const attack = opts.attack ?? Math.min(0.008, opts.duration * 0.2);
  amp.gain.setValueAtTime(0.0001, startAt);
  amp.gain.linearRampToValueAtTime(opts.gain, startAt + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, endAt);

  osc.connect(amp);
  // Route through a gentle low-pass filter when available so tones feel warm instead of digital.
  if (opts.filterFreq && typeof ctx.createBiquadFilter === 'function') {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(opts.filterFreq, startAt);
    amp.connect(filter);
    filter.connect(ctx.destination);
  } else {
    amp.connect(ctx.destination);
  }

  osc.start(startAt);
  osc.stop(endAt + 0.02);
}

export function playSound(effect: SoundEffectName): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (effect) {
      case 'click':
        scheduleTone(ctx, {
          freq: 310,
          endFreq: 200,
          filterFreq: 1100,
          startOffset: 0,
          duration: 0.032,
          attack: 0.003,
          gain: 0.016,
        });
        break;
      case 'select':
        scheduleTone(ctx, {
          freq: 392,
          endFreq: 440,
          filterFreq: 1400,
          startOffset: 0,
          duration: 0.048,
          attack: 0.004,
          gain: 0.019,
        });
        break;
      case 'start':
        scheduleTone(ctx, {
          freq: 293.66,
          filterFreq: 1200,
          startOffset: 0,
          duration: 0.14,
          attack: 0.01,
          gain: 0.02,
        });
        scheduleTone(ctx, {
          freq: 440,
          filterFreq: 1200,
          startOffset: 0.055,
          duration: 0.22,
          attack: 0.012,
          gain: 0.022,
        });
        break;
      case 'success':
        scheduleTone(ctx, {
          freq: 349.23,
          filterFreq: 1500,
          startOffset: 0,
          duration: 0.22,
          attack: 0.012,
          gain: 0.02,
        });
        scheduleTone(ctx, {
          freq: 440,
          filterFreq: 1500,
          startOffset: 0.055,
          duration: 0.24,
          attack: 0.012,
          gain: 0.02,
        });
        scheduleTone(ctx, {
          freq: 523.25,
          filterFreq: 1500,
          startOffset: 0.11,
          duration: 0.28,
          attack: 0.014,
          gain: 0.022,
        });
        scheduleTone(ctx, {
          freq: 659.25,
          filterFreq: 1500,
          startOffset: 0.15,
          duration: 0.3,
          attack: 0.016,
          gain: 0.014,
        });
        break;
      case 'error':
        scheduleTone(ctx, {
          freq: 196,
          endFreq: 174.61,
          filterFreq: 650,
          startOffset: 0,
          duration: 0.085,
          attack: 0.008,
          gain: 0.024,
        });
        scheduleTone(ctx, {
          freq: 164.81,
          endFreq: 146.83,
          filterFreq: 650,
          startOffset: 0.09,
          duration: 0.12,
          attack: 0.008,
          gain: 0.02,
        });
        break;
      case 'signin':
        scheduleTone(ctx, {
          freq: 329.63,
          filterFreq: 1300,
          startOffset: 0,
          duration: 0.18,
          attack: 0.012,
          gain: 0.018,
        });
        scheduleTone(ctx, {
          freq: 493.88,
          filterFreq: 1300,
          startOffset: 0.07,
          duration: 0.24,
          attack: 0.014,
          gain: 0.02,
        });
        scheduleTone(ctx, {
          freq: 659.25,
          filterFreq: 1300,
          startOffset: 0.12,
          duration: 0.28,
          attack: 0.016,
          gain: 0.013,
        });
        break;
      case 'signout':
        scheduleTone(ctx, {
          freq: 440,
          filterFreq: 1100,
          startOffset: 0,
          duration: 0.12,
          attack: 0.01,
          gain: 0.016,
        });
        scheduleTone(ctx, {
          freq: 329.63,
          filterFreq: 1100,
          startOffset: 0.075,
          duration: 0.18,
          attack: 0.012,
          gain: 0.015,
        });
        break;
      case 'powerup':
        scheduleTone(ctx, {
          freq: 440,
          endFreq: 660,
          filterFreq: 1800,
          startOffset: 0,
          duration: 0.12,
          attack: 0.008,
          gain: 0.022,
        });
        scheduleTone(ctx, {
          freq: 660,
          endFreq: 880,
          filterFreq: 1800,
          startOffset: 0.07,
          duration: 0.16,
          attack: 0.01,
          gain: 0.018,
        });
        break;
      case 'react':
        scheduleTone(ctx, {
          freq: 520,
          endFreq: 620,
          filterFreq: 1600,
          startOffset: 0,
          duration: 0.06,
          attack: 0.005,
          gain: 0.015,
        });
        break;
      case 'rankup':
        scheduleTone(ctx, { freq: 392, filterFreq: 1600, startOffset: 0, duration: 0.16, attack: 0.01, gain: 0.02 });
        scheduleTone(ctx, { freq: 493.88, filterFreq: 1600, startOffset: 0.08, duration: 0.18, attack: 0.01, gain: 0.02 });
        scheduleTone(ctx, { freq: 587.33, filterFreq: 1600, startOffset: 0.16, duration: 0.22, attack: 0.01, gain: 0.022 });
        scheduleTone(ctx, { freq: 783.99, filterFreq: 1800, startOffset: 0.24, duration: 0.36, attack: 0.012, gain: 0.024 });
        break;
    }
  } catch {
    // Ignore audio scheduling errors on restricted contexts.
  }
}
