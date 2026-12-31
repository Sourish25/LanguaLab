import {
  createLocalAsrStreamer,
  getLocalAsrStatus,
  isLocalAsrAvailable,
  isLocalAsrCancelledError,
  isLocalAsrReady,
  preloadLocalAsr,
  subscribeLocalAsr,
  transcribeAudioBlobLocally,
  type LocalAsrStreamer,
} from './localAsr';

export type TinyAsrMicErrorCode =
  | 'unsupported'
  | 'not-allowed'
  | 'no-speech'
  | 'audio-capture'
  | 'failed';

export interface TinyAsrMicOptions {
  /** Called whenever TinyASR produces updated live or finalized transcript text. */
  onTranscript?: (transcript: string, meta: { isFinal: boolean; elapsedMs: number }) => void;
  /** Called when microphone capture or TinyASR fails. */
  onError?: (code: TinyAsrMicErrorCode, message: string) => void;
  /** Optional raw MediaRecorder blob emitted after stop() when recordAudio is true. */
  onAudioBlob?: (blob: Blob) => void;
  /** Capture a MediaRecorder blob alongside PCM streaming for self-review playback. */
  recordAudio?: boolean;
  /** Pause duration (ms) to commit a natural phrase segment. Default: 480. */
  pauseCommitMs?: number;
  /** Hard ceiling (ms) per active segment. Default: 8500. */
  maxSegmentMs?: number;
  /** Minimum new audio (ms) between live previews. Default: 550. */
  previewIntervalMs?: number;
  /** RMS threshold separating speech from background noise. Default: 0.011. */
  speechRmsThreshold?: number;
}

export interface TinyAsrMicSession {
  /** Stop mic capture, flush TinyASR, emit final transcript, and resolve final text. */
  stop: () => Promise<string>;
  /** Cancel mic capture and discard buffered audio + queued inference. */
  abort: () => void;
  /** Current merged transcript synchronously. */
  getTranscript: () => string;
  /** Elapsed recording time in ms. */
  getElapsedMs: () => number;
}

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export function isTinyAsrMicSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    isLocalAsrAvailable() &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

/**
 * Starts a local microphone capture session routed exclusively through TelegramMessenger/TinyASR.
 * Zero dependency on browser cloud SpeechRecognition APIs.
 */
export async function startTinyAsrMic(options: TinyAsrMicOptions = {}): Promise<TinyAsrMicSession> {
  if (!isTinyAsrMicSupported()) {
    const msg = 'Microphone capture with TinyASR is unavailable in this browser.';
    options.onError?.('unsupported', msg);
    throw new Error(msg);
  }

  preloadLocalAsr();

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch (err: unknown) {
    const domName = err instanceof Error ? err.name : '';
    const isDenied = domName === 'NotAllowedError' || domName === 'PermissionDeniedError';
    const code: TinyAsrMicErrorCode = isDenied ? 'not-allowed' : 'audio-capture';
    const msg = isDenied
      ? 'Microphone permission was denied. Allow mic access to use TinyASR.'
      : 'Could not access your microphone. Check your input device and try again.';
    options.onError?.(code, msg);
    throw err instanceof Error ? err : new Error(msg);
  }

  const startedAt = Date.now();
  let stopped = false;
  let aborted = false;
  let latestTranscript = '';
  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let muteGain: GainNode | null = null;
  let mediaRecorder: MediaRecorder | null = null;
  const audioChunks: Blob[] = [];
  let blobReadyPromise: Promise<Blob | null> = Promise.resolve(null);

  const getElapsedMs = () => Math.max(0, Date.now() - startedAt);

  const streamer: LocalAsrStreamer = createLocalAsrStreamer({
    pauseCommitMs: options.pauseCommitMs ?? 480,
    maxSegmentMs: options.maxSegmentMs ?? 8500,
    previewIntervalMs: options.previewIntervalMs ?? 550,
    speechRmsThreshold: options.speechRmsThreshold ?? 0.011,
    onUpdate: (update) => {
      if (aborted) return;
      const clean = update.transcript.trim();
      if (clean) {
        latestTranscript = clean;
        options.onTranscript?.(clean, { isFinal: false, elapsedMs: getElapsedMs() });
      }
    },
  });

  const releaseMediaGraph = () => {
    if (scriptNode) {
      try {
        scriptNode.onaudioprocess = null;
        scriptNode.disconnect();
      } catch {
        // ignore
      }
      scriptNode = null;
    }
    if (muteGain) {
      try {
        muteGain.disconnect();
      } catch {
        // ignore
      }
      muteGain = null;
    }
    if (sourceNode) {
      try {
        sourceNode.disconnect();
      } catch {
        // ignore
      }
      sourceNode = null;
    }
    if (audioCtx) {
      try {
        void audioCtx.close();
      } catch {
        // ignore
      }
      audioCtx = null;
    }
    stream.getTracks().forEach((track) => track.stop());
  };

  // Optional MediaRecorder for playback review or blob fallback if AudioContext ScriptProcessor is absent.
  const needsBlob = Boolean(options.recordAudio);
  const AudioCtx = getAudioContextCtor();
  let pcmActive = false;

  if (AudioCtx) {
    try {
      const ctx = new AudioCtx();
      if (typeof ctx.createScriptProcessor === 'function') {
        const src = ctx.createMediaStreamSource(stream);
        const proc = ctx.createScriptProcessor(4096, 1, 1);
        const gain = ctx.createGain();
        gain.gain.value = 0;
        proc.onaudioprocess = (evt) => {
          if (stopped || aborted) return;
          const ch = evt.inputBuffer.getChannelData(0);
          if (ch && ch.length > 0) {
            streamer.pushAudio(new Float32Array(ch), ctx.sampleRate);
          }
        };
        src.connect(proc);
        proc.connect(gain);
        gain.connect(ctx.destination);
        audioCtx = ctx;
        sourceNode = src;
        scriptNode = proc;
        muteGain = gain;
        pcmActive = true;
      } else {
        void ctx.close();
      }
    } catch {
      pcmActive = false;
    }
  }

  if ((needsBlob || !pcmActive) && typeof MediaRecorder !== 'undefined') {
    try {
      const recorder = new MediaRecorder(stream);
      let resolveBlob: (blob: Blob | null) => void = () => undefined;
      blobReadyPromise = new Promise<Blob | null>((resolve) => {
        resolveBlob = resolve;
      });
      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          audioChunks.push(evt.data);
        }
      };
      recorder.onstop = () => {
        if (aborted || audioChunks.length === 0) {
          resolveBlob(null);
          return;
        }
        const blob = new Blob(audioChunks, { type: recorder.mimeType || 'audio/webm' });
        options.onAudioBlob?.(blob);
        resolveBlob(blob);
      };
      recorder.start();
      mediaRecorder = recorder;
    } catch {
      blobReadyPromise = Promise.resolve(null);
    }
  }

  const stopRecorder = () => {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try {
        mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorder = null;
  };

  const waitForReadyOrFail = (): Promise<boolean> => {
    const status = getLocalAsrStatus().status;
    if (status === 'ready') return Promise.resolve(true);
    if (status === 'error' || status === 'unavailable') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        unsub();
        resolve(isLocalAsrReady());
      }, 60_000);
      const unsub = subscribeLocalAsr((next) => {
        if (settled) return;
        if (next.status === 'ready') {
          settled = true;
          window.clearTimeout(timer);
          unsub();
          resolve(true);
        } else if (next.status === 'error' || next.status === 'unavailable') {
          settled = true;
          window.clearTimeout(timer);
          unsub();
          resolve(false);
        }
      });
    });
  };

  return {
    async stop(): Promise<string> {
      if (aborted) return '';
      if (stopped) return latestTranscript;
      stopped = true;
      stopRecorder();
      releaseMediaGraph();

      try {
        const blob = await blobReadyPromise;
        const ready = await waitForReadyOrFail();
        if (aborted) return '';
        if (!ready) {
          streamer.abort();
          if (!latestTranscript) {
            options.onError?.('failed', 'TinyASR model could not load. Please retry when online.');
          }
          return latestTranscript;
        }

        let finalText = '';
        if (pcmActive) {
          finalText = (await streamer.flush()).trim();
        } else if (blob) {
          streamer.abort();
          finalText = (await transcribeAudioBlobLocally(blob)).trim();
        } else {
          streamer.abort();
        }

        if (aborted) return '';
        if (finalText) {
          latestTranscript = finalText;
          options.onTranscript?.(finalText, { isFinal: true, elapsedMs: getElapsedMs() });
        } else if (!latestTranscript && !streamer.hasSpeech()) {
          options.onError?.('no-speech', 'No speech detected. Try speaking closer to the microphone.');
        }
        return latestTranscript;
      } catch (err: unknown) {
        if (aborted || isLocalAsrCancelledError(err)) return latestTranscript;
        const msg = err instanceof Error ? err.message : 'TinyASR transcription failed.';
        options.onError?.('failed', msg);
        return latestTranscript;
      }
    },
    abort() {
      if (aborted) return;
      aborted = true;
      stopped = true;
      stopRecorder();
      releaseMediaGraph();
      streamer.abort();
    },
    getTranscript: () => latestTranscript,
    getElapsedMs,
  };
}
