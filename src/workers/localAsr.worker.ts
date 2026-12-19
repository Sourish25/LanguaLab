import { env, pipeline, type ProgressInfo } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL_ID = 'onnx-community/moonshine-base-ONNX';

type AsrCallable = (
  audio: Float32Array,
  options?: Record<string, unknown>,
) => Promise<{ text: string } | Array<{ text: string }>>;

let asrPipeline: AsrCallable | null = null;
let loadPromise: Promise<AsrCallable> | null = null;
let activeDevice: 'webgpu' | 'wasm' = 'wasm';

const fileProgress = new Map<string, { loaded: number; total: number }>();

function emit(payload: Record<string, unknown>) {
  self.postMessage(payload);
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

async function detectWebGpu(): Promise<boolean> {
  try {
    const nav = self.navigator as unknown as {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav?.gpu || typeof nav.gpu.requestAdapter !== 'function') return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function loadModel(): Promise<AsrCallable> {
  if (asrPipeline) return asrPipeline;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    emit({ type: 'progress', status: 'loading', percent: 0 });
    const hasGpu = await detectWebGpu();

    const tryInit = async (device: 'webgpu' | 'wasm'): Promise<AsrCallable> => {
      activeDevice = device;
      const pipe = await pipeline('automatic-speech-recognition', MODEL_ID, {
        device,
        dtype: 'q8',
        progress_callback: handleProgress,
      });
      return pipe as unknown as AsrCallable;
    };

    try {
      asrPipeline = hasGpu ? await tryInit('webgpu') : await tryInit('wasm');
    } catch {
      // Fallback cleanly to WASM if WebGPU compilation or execution fails on this driver.
      if (hasGpu) {
        fileProgress.clear();
        asrPipeline = await tryInit('wasm');
      } else {
        throw new Error('Could not initialize local speech model in this browser.');
      }
    }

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

self.addEventListener('message', async (event: MessageEvent) => {
  const data = event.data as
    | { type: 'preload' }
    | { type: 'transcribe'; id: string; audio: Float32Array };

  if (!data) return;

  if (data.type === 'preload') {
    try {
      await loadModel();
    } catch {
      // Error already emitted via progress event.
    }
    return;
  }

  if (data.type === 'transcribe') {
    try {
      const transcriber = await loadModel();
      const output = await transcriber(data.audio);
      const rawText = Array.isArray(output) ? output[0]?.text ?? '' : output?.text ?? '';
      emit({ type: 'result', id: data.id, text: rawText.trim(), device: activeDevice });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Transcription failed.';
      emit({ type: 'error', id: data.id, message });
    }
  }
});
