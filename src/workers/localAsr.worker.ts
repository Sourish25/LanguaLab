import tinyAsrRelaxedWasmUrl from '../assets/tinyasr/tinyasr-relaxed.wasm?url';
import tinyAsrWasmUrl from '../assets/tinyasr/tinyasr.wasm?url';

const HF_MODEL_BASE = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/';
const CACHE_NAME = 'eclsl-tinyasr-v1';

// Official TelegramMessenger/TinyASR English-capable pack (Apache 2.0).
// One language code per recognition session ("en").
const ENGLISH_MODEL_FILE = 'en-ru-uk.tzf.gz';
const ENGLISH_MODEL_EST_BYTES = 33_400_935;
const SILERO_VAD_FILE = 'silero_vad.onnx.gz';
const SILERO_VAD_EST_BYTES = 1_936_861;
const TINYPAR_FILE = 'tinypar.tpar.gz';
const TINYPAR_EST_BYTES = 714_826;
const TARGET_LANG = 'en';

const SAMPLE_RATE = 16000;
const MIN_AUDIO_SAMPLES = 2400; // 150ms at 16kHz
const FILE_CHUNK_SAMPLES = 80000; // 5s chunks matching official web demo
const MAX_CANCELLED_SESSIONS = 64;

type JobPriority = 'commit' | 'preview';

interface TinyAsrWord {
  text?: string;
  start?: number;
  end?: number;
  join?: boolean;
}

interface TinyAsrExports {
  memory: WebAssembly.Memory;
  tinyasr_alloc: (size: number) => number;
  tinyasr_dealloc: (ptr: number, size: number) => void;
  tinyasr_load: (
    asrPtr: number,
    asrLen: number,
    vadPtr: number,
    vadLen: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_set_para: (
    modelPtr: number,
    paraPtr: number,
    paraLen: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_file_new: (
    modelPtr: number,
    langPtr: number,
    beam: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_file_push: (filePtr: number, pcmPtr: number, len: number) => void;
  tinyasr_file_finish: (filePtr: number) => void;
  tinyasr_file_next: (filePtr: number) => number;
  tinyasr_file_free: (filePtr: number) => void;
}

interface TranscribeJob {
  id: string;
  audio: Float32Array;
  sessionId?: number;
  priority: JobPriority;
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

let exportsRef: TinyAsrExports | null = null;
let modelHandle = 0;
let loadPromise: Promise<void> | null = null;
const activeDevice: 'wasm' = 'wasm';

const fileProgress = new Map<string, { loaded: number; total: number }>();
const jobQueue: TranscribeJob[] = [];
const cancelledSessions = new Set<number>();
let isProcessing = false;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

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

function memU8(ex: TinyAsrExports): Uint8Array {
  return new Uint8Array(ex.memory.buffer);
}

function readCString(ex: TinyAsrExports, ptr: number): string {
  if (!ptr) return '';
  const bytes = memU8(ex);
  let end = ptr;
  while (end < bytes.length && bytes[end] !== 0) end += 1;
  return textDecoder.decode(bytes.subarray(ptr, end));
}

function putBytes(ex: TinyAsrExports, data: Uint8Array): [number, number] {
  const ptr = ex.tinyasr_alloc(data.length);
  if (!ptr) {
    throw new Error('TinyASR WASM memory allocation failed.');
  }
  memU8(ex).set(data, ptr);
  return [ptr, data.length];
}

function putCString(ex: TinyAsrExports, value: string): [number, number] {
  return putBytes(ex, textEncoder.encode(`${value}\0`));
}

function reportFileProgress(file: string, loaded: number, total: number) {
  if (total <= 0) return;
  fileProgress.set(file, { loaded, total });
  let sumLoaded = 0;
  let sumTotal = 0;
  for (const entry of fileProgress.values()) {
    sumLoaded += entry.loaded;
    sumTotal += entry.total;
  }
  const percent = sumTotal > 0 ? Math.min(99, Math.round((sumLoaded / sumTotal) * 100)) : 0;
  emit({ type: 'progress', status: 'downloading', percent, file });
}

function isGzipped(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

async function maybeGunzip(raw: ArrayBuffer): Promise<Uint8Array> {
  const bytes = new Uint8Array(raw);
  if (!isGzipped(bytes)) return bytes;
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser does not support DecompressionStream gzip unpacking required by TinyASR.');
  }
  const stream = new Response(bytes).body?.pipeThrough(new DecompressionStream('gzip'));
  if (!stream) {
    throw new Error('Failed to decompress TinyASR model archive.');
  }
  const unpacked = await new Response(stream).arrayBuffer();
  return new Uint8Array(unpacked);
}

async function readStreamWithProgress(
  response: Response,
  file: string,
  fallbackBytes: number,
): Promise<ArrayBuffer> {
  const headerLen = Number(response.headers.get('content-length') ?? 0);
  const total = headerLen > 0 ? headerLen : fallbackBytes;
  if (!response.body || typeof response.body.getReader !== 'function') {
    const buf = await response.arrayBuffer();
    reportFileProgress(file, buf.byteLength, Math.max(total, buf.byteLength));
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      loaded += value.byteLength;
      reportFileProgress(file, loaded, Math.max(total, loaded));
    }
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  reportFileProgress(file, loaded, Math.max(total, loaded));
  return merged.buffer;
}

async function fetchModelAsset(file: string, fallbackBytes: number): Promise<Uint8Array> {
  const url = `${HF_MODEL_BASE}${file}`;
  let cache: Cache | null = null;
  try {
    if (typeof caches !== 'undefined') {
      cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        const buf = await cached.arrayBuffer();
        reportFileProgress(file, buf.byteLength || fallbackBytes, buf.byteLength || fallbackBytes);
        return maybeGunzip(buf);
      }
    }
  } catch {
    cache = null;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not download TinyASR ${file} (HTTP ${response.status}).`);
  }
  const raw = await readStreamWithProgress(response, file, fallbackBytes);

  if (cache) {
    try {
      await cache.put(
        url,
        new Response(raw.slice(0), {
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(raw.byteLength),
          },
        }),
      );
    } catch {
      // Ignore Cache API quota or restricted-context errors.
    }
  }

  return maybeGunzip(raw);
}

async function loadTinyAsrWasm(): Promise<TinyAsrExports> {
  const tryFetch = async (url: string): Promise<ArrayBuffer | null> => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      return await res.arrayBuffer();
    } catch {
      return null;
    }
  };

  // Prefer Relaxed SIMD when supported by the browser; always single-threaded (no COOP/COEP).
  let wasmBytes = await tryFetch(tinyAsrRelaxedWasmUrl);
  if (!wasmBytes || !WebAssembly.validate(wasmBytes)) {
    wasmBytes = await tryFetch(tinyAsrWasmUrl);
  }
  if (!wasmBytes) {
    throw new Error('Could not load TinyASR WebAssembly binary.');
  }

  const now = () => performance.now() / 1000;
  const compiled = await WebAssembly.compile(wasmBytes);
  const instance = await WebAssembly.instantiate(compiled, { env: { now } });
  return instance.exports as unknown as TinyAsrExports;
}

function joinWords(words: readonly TinyAsrWord[]): string {
  let out = '';
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (!w || typeof w.text !== 'string' || w.text.length === 0) continue;
    if (w.text === '\n' || w.text === '\n\n') {
      if (out.length > 0 && !out.endsWith('\n')) out += ' ';
      continue;
    }
    if (out.length > 0 && !w.join && !out.endsWith(' ')) {
      out += ' ';
    }
    out += w.text;
  }
  return out.replace(/\s+/g, ' ').trim();
}

async function loadModel(): Promise<void> {
  if (exportsRef && modelHandle) return;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    emit({ type: 'progress', status: 'loading', percent: 0 });
    fileProgress.clear();
    fileProgress.set(ENGLISH_MODEL_FILE, { loaded: 0, total: ENGLISH_MODEL_EST_BYTES });
    fileProgress.set(SILERO_VAD_FILE, { loaded: 0, total: SILERO_VAD_EST_BYTES });
    fileProgress.set(TINYPAR_FILE, { loaded: 0, total: TINYPAR_EST_BYTES });

    const [ex, asrBytes, vadBytes, paraBytes] = await Promise.all([
      loadTinyAsrWasm(),
      fetchModelAsset(ENGLISH_MODEL_FILE, ENGLISH_MODEL_EST_BYTES),
      fetchModelAsset(SILERO_VAD_FILE, SILERO_VAD_EST_BYTES),
      fetchModelAsset(TINYPAR_FILE, TINYPAR_EST_BYTES).catch(() => null),
    ]);

    const asrBuf = putBytes(ex, asrBytes);
    const vadBuf = putBytes(ex, vadBytes);
    const errPtr = ex.tinyasr_alloc(256);
    let handle = 0;
    let loadErr = '';
    try {
      memU8(ex)[errPtr] = 0;
      handle = ex.tinyasr_load(asrBuf[0], asrBuf[1], vadBuf[0], vadBuf[1], errPtr, 256);
      if (!handle) {
        loadErr = readCString(ex, errPtr);
      }
    } finally {
      ex.tinyasr_dealloc(asrBuf[0], asrBuf[1]);
      ex.tinyasr_dealloc(vadBuf[0], vadBuf[1]);
      ex.tinyasr_dealloc(errPtr, 256);
    }

    if (!handle) {
      throw new Error(loadErr || 'TinyASR model failed to initialize.');
    }

    if (paraBytes && paraBytes.byteLength > 0) {
      const pBuf = putBytes(ex, paraBytes);
      const pErr = ex.tinyasr_alloc(256);
      try {
        memU8(ex)[pErr] = 0;
        ex.tinyasr_set_para(handle, pBuf[0], pBuf[1], pErr, 256);
      } finally {
        ex.tinyasr_dealloc(pBuf[0], pBuf[1]);
        ex.tinyasr_dealloc(pErr, 256);
      }
    }

    exportsRef = ex;
    modelHandle = handle;
    emit({ type: 'progress', status: 'ready', percent: 100, device: activeDevice });
  })().catch((err: unknown) => {
    loadPromise = null;
    const message = err instanceof Error ? err.message : 'TinyASR speech model failed to load.';
    emit({ type: 'progress', status: 'error', percent: 0, message });
    throw err;
  });

  return loadPromise;
}

function runTinyAsrFilePass(audio: Float32Array, beam: number): string {
  const ex = exportsRef;
  if (!ex || !modelHandle) {
    throw new Error('TinyASR model is not loaded.');
  }

  const langBuf = putCString(ex, TARGET_LANG);
  const errPtr = ex.tinyasr_alloc(512);
  let fileHandle = 0;
  let createErr = '';
  try {
    memU8(ex)[errPtr] = 0;
    fileHandle = ex.tinyasr_file_new(modelHandle, langBuf[0], beam, errPtr, 512);
    if (!fileHandle) {
      createErr = readCString(ex, errPtr);
    }
  } finally {
    ex.tinyasr_dealloc(langBuf[0], langBuf[1]);
    ex.tinyasr_dealloc(errPtr, 512);
  }

  if (!fileHandle) {
    throw new Error(createErr || 'Could not start TinyASR transcription pass.');
  }

  const collectedWords: TinyAsrWord[] = [];
  const drain = () => {
    while (true) {
      const jsonPtr = ex.tinyasr_file_next(fileHandle);
      if (!jsonPtr) break;
      const rawJson = readCString(ex, jsonPtr);
      if (!rawJson) continue;
      try {
        const parsed = JSON.parse(rawJson) as unknown;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && typeof item === 'object') {
              collectedWords.push(item as TinyAsrWord);
            }
          }
        }
      } catch {
        // Ignore malformed chunk JSON; continue draining remaining chunks.
      }
    }
  };

  try {
    for (let off = 0; off < audio.length; off += FILE_CHUNK_SAMPLES) {
      const chunk = audio.subarray(off, Math.min(off + FILE_CHUNK_SAMPLES, audio.length));
      const pcmPtr = ex.tinyasr_alloc(chunk.length * 4);
      if (!pcmPtr) {
        throw new Error('TinyASR PCM buffer allocation failed.');
      }
      try {
        new Float32Array(ex.memory.buffer, pcmPtr, chunk.length).set(chunk);
        ex.tinyasr_file_push(fileHandle, pcmPtr, chunk.length);
      } finally {
        ex.tinyasr_dealloc(pcmPtr, chunk.length * 4);
      }
      drain();
    }
    ex.tinyasr_file_finish(fileHandle);
    drain();
  } finally {
    ex.tinyasr_file_free(fileHandle);
  }

  return joinWords(collectedWords);
}

function dropQueuedJobs(predicate: (job: TranscribeJob) => boolean) {
  for (let i = jobQueue.length - 1; i >= 0; i -= 1) {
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
        await loadModel();
        if (job.sessionId !== undefined && cancelledSessions.has(job.sessionId)) {
          emit({ type: 'cancelled', id: job.id });
          continue;
        }

        const startedAt = performance.now();
        // Fast greedy pass for live previews; full beam-4 context pass for finalized commits.
        const beam = job.priority === 'preview' ? 1 : 4;
        const text = runTinyAsrFilePass(job.audio, beam);
        const elapsedMs = Math.max(0, Math.round(performance.now() - startedAt));

        if (job.sessionId !== undefined && cancelledSessions.has(job.sessionId)) {
          emit({ type: 'cancelled', id: job.id });
          continue;
        }

        emit({
          type: 'result',
          id: job.id,
          text,
          device: activeDevice,
          durationMs: elapsedMs,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'TinyASR transcription failed.';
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
    });
  }
});

// Touch constant so future diagnostics know expected sample rate.
void SAMPLE_RATE;
