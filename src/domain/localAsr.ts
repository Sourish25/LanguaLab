export type LocalAsrStatus = 'idle' | 'loading' | 'downloading' | 'ready' | 'error' | 'unavailable';

export interface LocalAsrProgressState {
  status: LocalAsrStatus;
  percent: number;
  device?: 'webgpu' | 'wasm';
  message?: string;
}

type ProgressListener = (state: LocalAsrProgressState) => void;

interface PendingJob {
  resolve: (text: string) => void;
  reject: (err: Error) => void;
}

let worker: Worker | null = null;
let jobSeq = 0;
let lastState: LocalAsrProgressState = { status: 'idle', percent: 0 };
const listeners = new Set<ProgressListener>();
const pendingJobs = new Map<string, PendingJob>();

function notify(next: LocalAsrProgressState) {
  lastState = next;
  for (const listener of listeners) {
    listener(next);
  }
}

function ensureWorker(): Worker | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    if (lastState.status !== 'unavailable') {
      notify({ status: 'unavailable', percent: 0 });
    }
    return null;
  }
  if (worker) return worker;

  try {
    const instance = new Worker(
      new URL('../workers/localAsr.worker.ts', import.meta.url),
      { type: 'module' },
    );

    instance.onmessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        id?: string;
        status?: LocalAsrStatus;
        percent?: number;
        device?: 'webgpu' | 'wasm';
        message?: string;
        text?: string;
      };
      if (!data?.type) return;

      if (data.type === 'progress' && data.status) {
        notify({
          status: data.status,
          percent: typeof data.percent === 'number' ? data.percent : 0,
          device: data.device,
          message: data.message,
        });
        return;
      }

      if (data.type === 'result' && data.id) {
        const job = pendingJobs.get(data.id);
        if (job) {
          pendingJobs.delete(data.id);
          job.resolve(data.text ?? '');
        }
        return;
      }

      if (data.type === 'error' && data.id) {
        const job = pendingJobs.get(data.id);
        if (job) {
          pendingJobs.delete(data.id);
          job.reject(new Error(data.message ?? 'Local transcription failed.'));
        }
      }
    };

    instance.onerror = (err) => {
      notify({
        status: 'error',
        percent: 0,
        message: err.message || 'Local speech worker failed to start.',
      });
      for (const [, job] of pendingJobs) {
        job.reject(new Error('Local speech worker encountered an error.'));
      }
      pendingJobs.clear();
    };

    worker = instance;
    return worker;
  } catch {
    notify({ status: 'unavailable', percent: 0 });
    return null;
  }
}

export function subscribeLocalAsr(listener: ProgressListener): () => void {
  listeners.add(listener);
  listener(lastState);
  return () => {
    listeners.delete(listener);
  };
}

export function preloadLocalAsr(): void {
  const w = ensureWorker();
  if (!w) return;
  if (lastState.status === 'ready' || lastState.status === 'downloading' || lastState.status === 'loading') {
    return;
  }
  w.postMessage({ type: 'preload' });
}

export function isLocalAsrAvailable(): boolean {
  return typeof window !== 'undefined' && typeof Worker !== 'undefined';
}

export async function decodeBlobToMono16k(blob: Blob): Promise<Float32Array> {
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: new () => AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('AudioContext is not available in this browser.');
  }

  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
    if (typeof OfflineAudioContext !== 'undefined') {
      const offline = new OfflineAudioContext(1, frameCount, targetRate);
      const source = offline.createBufferSource();
      source.buffer = decoded;
      source.connect(offline.destination);
      source.start(0);
      const resampled = await offline.startRendering();
      return resampled.getChannelData(0).slice();
    }

    // Fallback linear resampler if OfflineAudioContext is unavailable.
    const ch0 = decoded.getChannelData(0);
    const ratio = decoded.sampleRate / targetRate;
    const out = new Float32Array(Math.floor(ch0.length / ratio));
    for (let i = 0; i < out.length; i++) {
      out[i] = ch0[Math.min(ch0.length - 1, Math.floor(i * ratio))];
    }
    return out;
  } finally {
    void ctx.close();
  }
}

export async function transcribeAudioBlobLocally(blob: Blob): Promise<string> {
  const w = ensureWorker();
  if (!w) {
    throw new Error('Local transcription worker is not available in this browser.');
  }
  const audio = await decodeBlobToMono16k(blob);
  const id = `asr-${Date.now()}-${(jobSeq += 1)}`;
  return new Promise<string>((resolve, reject) => {
    pendingJobs.set(id, { resolve, reject });
    w.postMessage({ type: 'transcribe', id, audio }, [audio.buffer]);
  });
}
