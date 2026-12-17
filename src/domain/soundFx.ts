export type SoundEffectName =
  | 'click'
  | 'select'
  | 'success'
  | 'error'
  | 'start'
  | 'signin'
  | 'signout';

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
    type: OscillatorType;
    startOffset: number;
    duration: number;
    gain: number;
  },
): void {
  const startAt = ctx.currentTime + opts.startOffset;
  const endAt = startAt + opts.duration;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freq, startAt);
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), endAt);
  }

  amp.gain.setValueAtTime(0.0001, startAt);
  amp.gain.linearRampToValueAtTime(opts.gain, startAt + Math.min(0.012, opts.duration * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, endAt);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(endAt + 0.01);
}

export function playSound(effect: SoundEffectName): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (effect) {
      case 'click':
        scheduleTone(ctx, {
          freq: 480,
          endFreq: 320,
          type: 'sine',
          startOffset: 0,
          duration: 0.04,
          gain: 0.032,
        });
        break;
      case 'select':
        scheduleTone(ctx, {
          freq: 523.25,
          endFreq: 659.25,
          type: 'triangle',
          startOffset: 0,
          duration: 0.06,
          gain: 0.042,
        });
        break;
      case 'start':
        scheduleTone(ctx, {
          freq: 392,
          type: 'sine',
          startOffset: 0,
          duration: 0.085,
          gain: 0.048,
        });
        scheduleTone(ctx, {
          freq: 523.25,
          type: 'triangle',
          startOffset: 0.06,
          duration: 0.14,
          gain: 0.052,
        });
        break;
      case 'success':
        scheduleTone(ctx, {
          freq: 523.25,
          type: 'sine',
          startOffset: 0,
          duration: 0.085,
          gain: 0.05,
        });
        scheduleTone(ctx, {
          freq: 659.25,
          type: 'sine',
          startOffset: 0.06,
          duration: 0.095,
          gain: 0.05,
        });
        scheduleTone(ctx, {
          freq: 783.99,
          type: 'triangle',
          startOffset: 0.12,
          duration: 0.17,
          gain: 0.055,
        });
        scheduleTone(ctx, {
          freq: 1046.5,
          type: 'sine',
          startOffset: 0.14,
          duration: 0.16,
          gain: 0.024,
        });
        break;
      case 'error':
        scheduleTone(ctx, {
          freq: 220,
          endFreq: 168,
          type: 'triangle',
          startOffset: 0,
          duration: 0.085,
          gain: 0.055,
        });
        scheduleTone(ctx, {
          freq: 168,
          endFreq: 130,
          type: 'triangle',
          startOffset: 0.085,
          duration: 0.12,
          gain: 0.05,
        });
        break;
      case 'signin':
        scheduleTone(ctx, {
          freq: 440,
          type: 'sine',
          startOffset: 0,
          duration: 0.08,
          gain: 0.045,
        });
        scheduleTone(ctx, {
          freq: 554.37,
          type: 'sine',
          startOffset: 0.055,
          duration: 0.11,
          gain: 0.045,
        });
        scheduleTone(ctx, {
          freq: 659.25,
          type: 'triangle',
          startOffset: 0.11,
          duration: 0.18,
          gain: 0.05,
        });
        break;
      case 'signout':
        scheduleTone(ctx, {
          freq: 523.25,
          type: 'sine',
          startOffset: 0,
          duration: 0.08,
          gain: 0.042,
        });
        scheduleTone(ctx, {
          freq: 392,
          type: 'sine',
          startOffset: 0.065,
          duration: 0.13,
          gain: 0.042,
        });
        break;
    }
  } catch {
    // Ignore audio scheduling errors on restricted contexts.
  }
}
