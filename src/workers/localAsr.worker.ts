import { env, pipeline, type ProgressInfo } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.useWasmCache = true;

// Explicitly enable WASM SIMD and avoid multi-thread warnings when crossOriginIsolated is false.
const wasmEnv = env.backends?.onnx?.wasm;
if (wasmEnv) {
  wasmEnv.simd = true;
  wasmEnv.proxy = false;
  const hw = typeof self.navigator?.hardwareConcurrency === 'number'
    ? self.navigator.hardwareConcurrency
    : 2;
  wasmEnv.numThreads = self.crossOriginIsolated
    ? Math.max(1, Math.min(4, Math.ceil(hw / 2)))
    : 1;
}

const MODEL_ID = 'onnx-community/moonshine-base-ONNX';
const SAMPLE_RATE = 16000;
const MIN_AUDIO_SAMPLES = 2400; // 150ms at 16kHz
const MAX_CANCELLED_SESSIONS = 64;

type JobPriority = 'commit' | 'preview';

type AsrCallable = (
  audio: Float32Array,
  options?: Record<string, unknown>,
) => Promise<{ text: string } | Array<{ text: string }>>;

interface TranscribeJob {
  id: string;
  audio: Float32Array;
  sessionId?: number;
  priority: JobPriority;
  maxNewTokens?: number;
}

type WorkerCommand =
  | { type: 'preload' }
  | {
      type: 'transcribe';
      id: string;
      audio: Float32Array;
      sessionId?: number;
      priority?: JobPriority;
      maxNewTokens?: number;
    }
  | { type: 'cancelSession'; sessionId: number }
  | { type: 'cancelPreviews'; sessionId: number };

let asrPipeline: AsrCallable | null = null;
let loadPromise: Promise<AsrCallable> | null = null;
const activeDevice: 'wasm' = 'wasm';

const fileProgress = new Map<string, { loaded: number; total: number }>();
const jobQueue: TranscribeJob[] = [];
const cancelledSessions = new Set<number>();
let isProcessing = false;

function emit(payload: Record<string, unknown>) {
  self.postMessage(payload);
}

function rememberCancelledSession(sessionId: number) {
  cancelledSessions.add(sessionId);
  if (cancelledSessions.size > MAX_CANCELLED_SESSIONS) {
    const oldest = cancelledSessions.values().next().value;
    if (typeof oldest === 'number') {
      cancelledSessions.delete(oldest);
    }
  }
}

function handleProgress(info: ProgressInfo) {
  if (info.status === 'progress' && 'file' in info && info.file) {
    const loaded = typeof info.loaded === 'number' ? info.loaded : 0;
    const total = typeof info.total === 'number' ? info.total : 0;
    if (total > 0) {
      fileProgress.set(info.file, { loaded, total });
      let sumLoaded = 0;
      let sumTotal = 0;
      for (const entry of fileProgress.values()) {
        sumLoaded += entry.loaded;
        sumTotal += entry.total;
      }
      const percent = sumTotal > 0 ? Math.min(99, Math.round((sumLoaded / sumTotal) * 100)) : 0;
      emit({ type: 'progress', status: 'downloading', percent, file: info.file });
    }
  } else if (info.status === 'ready') {
    emit({ type: 'progress', status: 'ready', percent: 100, device: activeDevice });
  }
}

async function loadModel(): Promise<AsrCallable> {
  if (asrPipeline) return asrPipeline;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    emit({ type: 'progress', status: 'loading', percent: 0 });
    fileProgress.clear();
    // Keep moonshine-base-ONNX q8 on WASM SIMD: single ~63MB cached artifact,
    // no WebGPU DynamicQuantizeLinear/MatMulInteger fallback stalls, and rock-solid accuracy.
    const pipe = await pipeline('automatic-speech-recognition', MODEL_ID, {
      device: activeDevice,
      dtype: 'q8',
      progress_callback: handleProgress,
    });
    asrPipeline = pipe as unknown as AsrCallable;
    emit({ type: 'progress', status: 'ready', percent: 100, device: activeDevice });
    return asrPipeline;
  })().catch((err: unknown) => {
    loadPromise = null;
    const message = err instanceof Error ? err.message : 'Local speech model failed to load.';
    emit({ type: 'progress', status: 'error', percent: 0, message });
    throw err;
  });

  return loadPromise;
}

function dropQueuedJobs(predicate: (job: TranscribeJob) => boolean) {
  for (let i = jobQueue.length - 1; i >= 0; i--) {
    if (predicate(jobQueue[i])) {
      const [removed] = jobQueue.splice(i, 1);
      emit({ type: 'cancelled', id: removed.id });
    }
  }
}

function enqueueJob(job: TranscribeJob) {
  if (job.sessionId !== undefined && cancelledSessions.has(job.sessionId)) {
    emit({ type: 'cancelled', id: job.id });
    return;
  }

  // Latest preview for a session supersedes any unstarted preview for the same session.
  if (job.priority === 'preview') {
    dropQueuedJobs(
      (queued) => queued.priority === 'preview' && queued.sessionId === job.sessionId,
    );
    jobQueue.push(job);
  } else {
    // Commit jobs run ahead of preview jobs while staying FIFO among commits.
    const firstPreviewIdx = jobQueue.findIndex((queued) => queued.priority === 'preview');
    if (firstPreviewIdx >= 0) {
      jobQueue.splice(firstPreviewIdx, 0, job);
    } else {
      jobQueue.push(job);
    }
  }

  void drainQueue();
}

async function drainQueue() {
  if (isProcessing) return;
  isProcessing = true;

  try {
    while (jobQueue.length > 0) {
      const job = jobQueue.shift();
      if (!job) continue;

      if (job.sessionId !== undefined && cancelledSessions.has(job.sessionId)) {
        emit({ type: 'cancelled', id: job.id });
        continue;
      }

      if (job.audio.length < MIN_AUDIO_SAMPLES) {
        emit({ type: 'result', id: job.id, text: '', device: activeDevice, durationMs: 0 });
        continue;
      }

      try {
        const transcriber = await loadModel();
        if (job.sessionId !== undefined && cancelledSessions.has(job.sessionId)) {
          emit({ type: 'cancelled', id: job.id });
          continue;
        }

        const durationSec = job.audio.length / SAMPLE_RATE;
        const maxNewTokens =
          typeof job.maxNewTokens === 'number' && job.maxNewTokens > 0
            ? Math.floor(job.maxNewTokens)
            : Math.max(24, Math.min(160, Math.ceil(durationSec * 7.5)));

        const startedAt = performance.now();
        const output = await transcriber(job.audio, { max_new_tokens: maxNewTokens });
        const elapsedMs = Math.max(0, Math.round(performance.now() - startedAt));

        if (job.sessionId !== undefined && cancelledSessions.has(job.sessionId)) {
          emit({ type: 'cancelled', id: job.id });
          continue;
        }

        const rawText = Array.isArray(output) ? output[0]?.text ?? '' : output?.text ?? '';
        emit({
          type: 'result',
          id: job.id,
          text: rawText.trim(),
          device: activeDevice,
          durationMs: elapsedMs,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Transcription failed.';
        emit({ type: 'error', id: job.id, message });
      }
    }
  } finally {
    isProcessing = false;
  }
}

self.addEventListener('message', (event: MessageEvent) => {
  const data = event.data as WorkerCommand | undefined;
  if (!data?.type) return;

  if (data.type === 'preload') {
    void loadModel().catch(() => {
      // Progress error event already emitted.
    });
    return;
  }

  if (data.type === 'cancelSession') {
    rememberCancelledSession(data.sessionId);
    dropQueuedJobs((queued) => queued.sessionId === data.sessionId);
    return;
  }

  if (data.type === 'cancelPreviews') {
    dropQueuedJobs(
      (queued) => queued.priority === 'preview' && queued.sessionId === data.sessionId,
    );
    return;
  }

  if (data.type === 'transcribe') {
    enqueueJob({
      id: data.id,
      audio: data.audio,
      sessionId: data.sessionId,
      priority: data.priority ?? 'commit',
      maxNewTokens: data.maxNewTokens,
    });
  }
});
