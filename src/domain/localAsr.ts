import { mergeTranscriptOverlap } from './writingSpeaking';

export type LocalAsrStatus = 'idle' | 'loading' | 'downloading' | 'ready' | 'error' | 'unavailable';

export interface LocalAsrProgressState {
  status: LocalAsrStatus;
  percent: number;
  device?: 'webgpu' | 'wasm';
  message?: string;
}

export interface TranscribeOptions {
  sessionId?: number;
  priority?: 'commit' | 'preview';
  maxNewTokens?: number;
}

export interface LocalAsrStreamUpdate {
  /** Full merged transcript (committed segments + pending commits + live tail). */
  transcript: string;
  /** Finalized segment text only. */
  committedTranscript: string;
  /** Uncommitted live tail text for the active utterance. */
  liveTailTranscript: string;
  /** True while a final commit or flush transcription is in flight. */
  isCommitting: boolean;
  /** True while any preview or commit inference is active. */
  isBusy: boolean;
  /** Number of committed segments completed so far. */
  committedSegmentCount: number;
  /** Duration of buffered active (uncommitted) audio in milliseconds. */
  pendingAudioMs: number;
}

export interface LocalAsrStreamerOptions {
  /** Called whenever transcript or busy state changes during live reading. */
  onUpdate?: (update: LocalAsrStreamUpdate) => void;
  /** Minimum trailing silence (ms) to commit a natural phrase boundary. Default: 520. */
  pauseCommitMs?: number;
  /** Hard segment ceiling (ms) for continuous reading without pauses. Default: 8500. */
  maxSegmentMs?: number;
  /** Minimum new audio (ms) before triggering another live preview. Default: 700. */
  previewIntervalMs?: number;
  /** Base silence RMS threshold (0..1) separating speech from background noise. Default: 0.012. */
  speechRmsThreshold?: number;
  /** Optional transcript overlap merger (defaults to mergeTranscriptOverlap). */
  mergeOverlap?: (existing: string, incoming: string) => string;
  /** Optional custom transcribe runner (used for tests or alternate backends). */
  transcribeFn?: (audio: Float32Array, options: Required<Pick<TranscribeOptions, 'sessionId' | 'priority' | 'maxNewTokens'>>) => Promise<string>;
  /** Optional readiness override (used with custom transcribeFn in tests). */
  isReadyFn?: () => boolean;
}

export interface LocalAsrStreamer {
  readonly sessionId: number;
  /** Feed raw mono mic PCM chunk (any sample rate, e.g. 48000 / 44100 / 16000). */
  pushAudio: (samples: Float32Array, sourceRate: number) => void;
  /** Returns true if non-trivial speech energy has been detected in this session. */
  hasSpeech: () => boolean;
  /** Returns the current merged transcript synchronously. */
  getTranscript: () => string;
  /** Stop accepting new audio, commit the final tail, wait for all commits, and return final transcript. */
  flush: () => Promise<string>;
  /** Cancel all queued work for this session and discard buffers (keeps model cached). */
  abort: () => void;
}

type ProgressListener = (state: LocalAsrProgressState) => void;

interface PendingJob {
  resolve: (text: string) => void;
  reject: (err: Error) => void;
}

const TARGET_SAMPLE_RATE = 16000;
const FRAME_SAMPLES = 320; // 20ms at 16kHz
const MAX_QUEUED_COMMITS = 24;

export class LocalAsrCancelledError extends Error {
  constructor(message = 'Local transcription cancelled.') {
    super(message);
    this.name = 'LocalAsrCancelledError';
  }
}

export function isLocalAsrCancelledError(err: unknown): boolean {
  return err instanceof LocalAsrCancelledError;
}

let worker: Worker | null = null;
let jobSeq = 0;
let sessionSeq = 0;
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

      if (data.type === 'cancelled' && data.id) {
        const job = pendingJobs.get(data.id);
        if (job) {
          pendingJobs.delete(data.id);
          job.reject(new LocalAsrCancelledError());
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

export function isLocalAsrReady(): boolean {
  return lastState.status === 'ready';
}

export function getLocalAsrStatus(): LocalAsrProgressState {
  return lastState;
}

export function cancelLocalAsrSession(sessionId: number): void {
  if (!worker) return;
  worker.postMessage({ type: 'cancelSession', sessionId });
}

function cancelLocalAsrPreviews(sessionId: number): void {
  if (!worker) return;
  worker.postMessage({ type: 'cancelPreviews', sessionId });
}

function sinc(x: number): number {
  if (Math.abs(x) < 1e-8) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

function blackmanWindow(distance: number, halfWidth: number): number {
  const norm = distance / halfWidth;
  if (Math.abs(norm) >= 1) return 0;
  return 0.42 + 0.5 * Math.cos(Math.PI * norm) + 0.08 * Math.cos(2 * Math.PI * norm);
}

/**
 * Bandlimited Blackman-windowed sinc resampler to 16kHz mono.
 * Attenuates frequencies above 7kHz before decimation so sibilants (s, t, sh, f)
 * do not alias back into the speech band and degrade ASR accuracy.
 */
export function resampleTo16k(samples: Float32Array, sourceRate: number): Float32Array {
  if (samples.length === 0) return new Float32Array(0);
  if (!Number.isFinite(sourceRate) || sourceRate <= 0) return new Float32Array(0);
  if (Math.abs(sourceRate - TARGET_SAMPLE_RATE) < 1) {
    return samples.slice();
  }

  const ratio = sourceRate / TARGET_SAMPLE_RATE;
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLen);

  // Upsampling cannot alias; linear interpolation is clean and exact.
  if (ratio < 1) {
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = samples[idx] ?? 0;
      const s1 = samples[Math.min(samples.length - 1, idx + 1)] ?? s0;
      out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
  }

  const cutoffHz = Math.min(6800, sourceRate * 0.42);
  const fc = cutoffHz / sourceRate;
  const halfTaps = Math.max(12, Math.min(24, Math.ceil(ratio * 6)));
  const lastIdx = samples.length - 1;

  for (let i = 0; i < outLen; i++) {
    const center = i * ratio;
    const start = Math.max(0, Math.floor(center - halfTaps));
    const end = Math.min(lastIdx, Math.ceil(center + halfTaps));
    let acc = 0;
    let weightSum = 0;
    for (let k = start; k <= end; k++) {
      const d = k - center;
      const w = blackmanWindow(d, halfTaps) * (2 * fc * sinc(2 * fc * d));
      acc += samples[k] * w;
      weightSum += w;
    }
    out[i] = weightSum !== 0 ? acc / weightSum : samples[Math.min(lastIdx, Math.round(center))];
  }

  return out;
}

class StreamingResampler16k {
  private readonly sourceRate: number;
  private readonly ratio: number;
  private readonly halfTaps: number;
  private readonly fc: number;
  private readonly dcR: number;
  private dcPrevX = 0;
  private dcPrevY = 0;
  private carry = new Float32Array(0);
  private nextPos = 0;

  constructor(sourceRate: number) {
    this.sourceRate = sourceRate;
    this.ratio = sourceRate / TARGET_SAMPLE_RATE;
    this.fc = Math.min(6800, sourceRate * 0.42) / sourceRate;
    this.halfTaps = this.ratio > 1 ? Math.max(12, Math.min(24, Math.ceil(this.ratio * 6))) : 1;
    // Gentle ~35Hz DC blocker removes microphone DC bias without distorting speech.
    this.dcR = Math.exp((-2 * Math.PI * 35) / sourceRate);
  }

  push(chunk: Float32Array): Float32Array {
    if (chunk.length === 0) return new Float32Array(0);

    // Apply DC-blocking filter sequentially to keep chunk boundaries continuous.
    const filtered = new Float32Array(chunk.length);
    let px = this.dcPrevX;
    let py = this.dcPrevY;
    const r = this.dcR;
    for (let i = 0; i < chunk.length; i++) {
      const x = chunk[i];
      const y = x - px + r * py;
      px = x;
      py = y;
      filtered[i] = y;
    }
    this.dcPrevX = px;
    this.dcPrevY = py;

    if (Math.abs(this.sourceRate - TARGET_SAMPLE_RATE) < 1) {
      return filtered;
    }

    const work = new Float32Array(this.carry.length + filtered.length);
    work.set(this.carry, 0);
    work.set(filtered, this.carry.length);

    const maxCenter = work.length - 1 - this.halfTaps;
    if (maxCenter < this.nextPos) {
      this.carry = work;
      return new Float32Array(0);
    }

    const estOut = Math.floor((maxCenter - this.nextPos) / this.ratio) + 1;
    const out = new Float32Array(estOut);
    let pos = this.nextPos;
    let outIdx = 0;

    if (this.ratio < 1) {
      while (pos <= maxCenter && outIdx < estOut) {
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const s0 = work[idx] ?? 0;
        const s1 = work[idx + 1] ?? s0;
        out[outIdx++] = s0 + (s1 - s0) * frac;
        pos += this.ratio;
      }
    } else {
      const ht = this.halfTaps;
      const fc = this.fc;
      const twoFc = 2 * fc;
      while (pos <= maxCenter && outIdx < estOut) {
        const start = Math.max(0, Math.floor(pos - ht));
        const end = Math.min(work.length - 1, Math.ceil(pos + ht));
        let acc = 0;
        let weightSum = 0;
        for (let k = start; k <= end; k++) {
          const d = k - pos;
          const w = blackmanWindow(d, ht) * (twoFc * sinc(twoFc * d));
          acc += work[k] * w;
          weightSum += w;
        }
        out[outIdx++] = weightSum !== 0 ? acc / weightSum : work[Math.round(pos)];
        pos += this.ratio;
      }
    }

    const drop = Math.max(0, Math.floor(pos - this.halfTaps) - 1);
    this.carry = work.slice(drop);
    this.nextPos = pos - drop;
    return outIdx === out.length ? out : out.slice(0, outIdx);
  }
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
    const frameCount = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
    if (typeof OfflineAudioContext !== 'undefined') {
      const offline = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);
      const source = offline.createBufferSource();
      source.buffer = decoded;
      source.connect(offline.destination);
      source.start(0);
      const resampled = await offline.startRendering();
      return resampled.getChannelData(0).slice();
    }

    // Mix all channels to mono before anti-aliased resampling.
    const numChannels = Math.max(1, decoded.numberOfChannels);
    const mono = new Float32Array(decoded.length);
    for (let ch = 0; ch < numChannels; ch++) {
      const data = decoded.getChannelData(ch);
      for (let i = 0; i < decoded.length; i++) {
        mono[i] += data[i];
      }
    }
    if (numChannels > 1) {
      const inv = 1 / numChannels;
      for (let i = 0; i < mono.length; i++) mono[i] *= inv;
    }
    return resampleTo16k(mono, decoded.sampleRate);
  } finally {
    void ctx.close();
  }
}

export function concatAndResampleTo16k(
  chunks: readonly Float32Array[],
  sourceRate: number,
  maxTailSeconds?: number,
): Float32Array {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  if (totalLen === 0) return new Float32Array(0);

  const maxSrcSamples =
    maxTailSeconds && maxTailSeconds > 0
      ? Math.floor(maxTailSeconds * sourceRate)
      : totalLen;
  const skipSamples = Math.max(0, totalLen - maxSrcSamples);
  const sliceLen = totalLen - skipSamples;

  const merged = new Float32Array(sliceLen);
  let srcOffset = 0;
  let dstOffset = 0;
  for (const chunk of chunks) {
    const chunkEnd = srcOffset + chunk.length;
    if (chunkEnd <= skipSamples) {
      srcOffset = chunkEnd;
      continue;
    }
    const startInChunk = Math.max(0, skipSamples - srcOffset);
    merged.set(chunk.subarray(startInChunk), dstOffset);
    dstOffset += chunk.length - startInChunk;
    srcOffset = chunkEnd;
  }

  return resampleTo16k(merged, sourceRate);
}

export function transcribePcm16kLocally(
  pcm16k: Float32Array,
  options?: TranscribeOptions,
): Promise<string> {
  const w = ensureWorker();
  if (!w) {
    return Promise.reject(new Error('Local transcription worker is not available in this browser.'));
  }
  const copy = new Float32Array(pcm16k);
  const id = `asr-${Date.now()}-${(jobSeq += 1)}`;
  return new Promise<string>((resolve, reject) => {
    pendingJobs.set(id, { resolve, reject });
    w.postMessage(
      {
        type: 'transcribe',
        id,
        audio: copy,
        sessionId: options?.sessionId,
        priority: options?.priority ?? 'commit',
        maxNewTokens: options?.maxNewTokens,
      },
      [copy.buffer],
    );
  });
}

export async function transcribeAudioBlobLocally(blob: Blob): Promise<string> {
  const audio = await decodeBlobToMono16k(blob);
  return transcribePcm16kLocally(audio);
}

function estimateMaxNewTokens(sampleCount: number): number {
  const durationSec = sampleCount / TARGET_SAMPLE_RATE;
  return Math.max(24, Math.min(160, Math.ceil(durationSec * 7.5)));
}

function computeFrameRms(buf: Float32Array, start: number, len: number): number {
  let sumSq = 0;
  const end = start + len;
  for (let i = start; i < end; i++) {
    const v = buf[i];
    sumSq += v * v;
  }
  return Math.sqrt(sumSq / len);
}

function trimDeadSilence(
  pcm: Float32Array,
  frameRms: readonly number[],
  frameVoiced: readonly boolean[],
  prePadFrames = 10,
  postPadFrames = 11,
): Float32Array {
  let firstVoiced = -1;
  let lastVoiced = -1;
  for (let i = 0; i < frameVoiced.length; i++) {
    if (frameVoiced[i]) {
      if (firstVoiced < 0) firstVoiced = i;
      lastVoiced = i;
    }
  }
  if (firstVoiced < 0 || lastVoiced < 0) {
    // Fallback to checking raw RMS just in case a very brief word ended right on the edge.
    const maxRms = frameRms.reduce((m, r) => (r > m ? r : m), 0);
    return maxRms > 0.008 ? pcm.slice() : new Float32Array(0);
  }
  const startFrame = Math.max(0, firstVoiced - prePadFrames);
  const endFrame = Math.min(frameVoiced.length, lastVoiced + 1 + postPadFrames);
  const startSample = startFrame * FRAME_SAMPLES;
  const endSample = Math.min(pcm.length, endFrame * FRAME_SAMPLES);
  if (endSample <= startSample) return new Float32Array(0);
  return pcm.slice(startSample, endSample);
}

export const TINYASR_MODEL_LABEL = 'TelegramMessenger/TinyASR';

/**
 * Stateful VAD-gated committed-segment + live-tail streaming engine for local TinyASR.
 * Keeps every inference within a short 1.5s-8.5s active speech window so CPU latency stays low
 * and accuracy stays consistent across 30s-120s+ read-aloud passages.
 */
export function createLocalAsrStreamer(options?: LocalAsrStreamerOptions): LocalAsrStreamer {
  const sessionId = (sessionSeq += 1);
  const pauseCommitMs = options?.pauseCommitMs ?? 520;
  const maxSegmentMs = options?.maxSegmentMs ?? 8500;
  const previewIntervalMs = options?.previewIntervalMs ?? 700;
  const baseThreshold = options?.speechRmsThreshold ?? 0.012;
  const mergeOverlap = options?.mergeOverlap ?? mergeTranscriptOverlap;
  const isReady = options?.isReadyFn ?? isLocalAsrReady;
  const runTranscribe =
    options?.transcribeFn ??
    ((audio: Float32Array, meta: Required<Pick<TranscribeOptions, 'sessionId' | 'priority' | 'maxNewTokens'>>) =>
      transcribePcm16kLocally(audio, meta));

  const pauseCommitFrames = Math.max(8, Math.round(pauseCommitMs / 20));
  const minPauseSegmentFrames = Math.max(40, Math.round(1600 / 20)); // >= 1.6s audio before pause split
  const maxSegmentFrames = Math.max(120, Math.round(maxSegmentMs / 20));
  const minSplitSearchFrames = Math.floor(maxSegmentFrames * 0.62);
  const minPreviewFrames = Math.round(800 / 20); // >= 0.8s active audio
  const previewIntervalFrames = Math.max(15, Math.round(previewIntervalMs / 20));
  const minVoicedFrames = 5; // >= 100ms voiced audio prevents hallucination on clicks/breaths
  const pausePreRollFrames = 8; // 160ms
  const maxSplitOverlapFrames = 13; // 260ms seam overlap stitched by mergeTranscriptOverlap

  let resampler: StreamingResampler16k | null = null;
  let activeResamplerRate = 0;

  let activeBuf = new Float32Array(TARGET_SAMPLE_RATE * 10);
  let activeLen = 0;
  let pendingFrameCount = 0;
  const frameRms: number[] = [];
  const frameVoiced: boolean[] = [];

  let noiseFloor = baseThreshold * 0.45;
  let sessionHasSpeech = false;
  let nextSegId = 0;
  let aborted = false;
  let flushed = false;
  let lastPreviewTotalFrames = 0;
  let previewBusy = false;
  let committedSegmentCount = 0;

  const commitMap = new Map<number, string>();
  const previewMap = new Map<number, string>();
  const queuedCommits: Array<{ segId: number; audio: Float32Array }> = [];
  const inFlightCommits = new Set<number>();
  const commitPromises: Promise<void>[] = [];
  let unsubscribeReady: (() => void) | null = null;

  function effectiveThreshold(): number {
    return Math.max(0.009, Math.min(0.028, Math.max(baseThreshold, noiseFloor * 2.4)));
  }

  function ensureCapacity(extra: number) {
    const needed = activeLen + extra;
    if (needed <= activeBuf.length) return;
    let nextCap = activeBuf.length * 2;
    while (nextCap < needed) nextCap *= 2;
    const next = new Float32Array(nextCap);
    next.set(activeBuf.subarray(0, activeLen), 0);
    activeBuf = next;
  }

  function buildTexts(): { transcript: string; committedTranscript: string; liveTailTranscript: string } {
    let committed = '';
    let combined = '';
    for (let id = 0; id <= nextSegId; id++) {
      const fin = commitMap.get(id);
      if (fin !== undefined) {
        if (fin) {
          committed = mergeOverlap(committed, fin);
          combined = mergeOverlap(combined, fin);
        }
        continue;
      }
      const prev = previewMap.get(id);
      if (prev) {
        combined = mergeOverlap(combined, prev);
      }
    }
    const activeTail = commitMap.has(nextSegId) ? '' : (previewMap.get(nextSegId) ?? '');
    return {
      transcript: combined,
      committedTranscript: committed,
      liveTailTranscript: activeTail,
    };
  }

  function emitUpdate() {
    if (aborted || !options?.onUpdate) return;
    const texts = buildTexts();
    options.onUpdate({
      ...texts,
      isCommitting: inFlightCommits.size > 0 || queuedCommits.length > 0,
      isBusy: previewBusy || inFlightCommits.size > 0 || queuedCommits.length > 0,
      committedSegmentCount,
      pendingAudioMs: Math.round((activeLen / TARGET_SAMPLE_RATE) * 1000),
    });
  }

  function dispatchCommit(segId: number, audio: Float32Array) {
    if (aborted || audio.length < 2400) {
      commitMap.set(segId, '');
      previewMap.delete(segId);
      return;
    }

    inFlightCommits.add(segId);
    emitUpdate();
    const task = runTranscribe(audio, {
      sessionId,
      priority: 'commit',
      maxNewTokens: estimateMaxNewTokens(audio.length),
    })
      .then((text) => {
        if (aborted) return;
        const clean = text.trim();
        commitMap.set(segId, clean);
        previewMap.delete(segId);
        committedSegmentCount += 1;
      })
      .catch((err: unknown) => {
        if (aborted || isLocalAsrCancelledError(err)) return;
        // Keep any last preview text for this segment instead of wiping it on transient error.
        if (!commitMap.has(segId)) {
          commitMap.set(segId, previewMap.get(segId) ?? '');
          previewMap.delete(segId);
        }
      })
      .finally(() => {
        inFlightCommits.delete(segId);
        emitUpdate();
      });

    commitPromises.push(task);
  }

  function drainQueuedCommits() {
    if (aborted || !isReady()) return;
    while (queuedCommits.length > 0) {
      const next = queuedCommits.shift();
      if (next) dispatchCommit(next.segId, next.audio);
    }
  }

  function queueCommitSegment(segId: number, audio: Float32Array) {
    if (audio.length < 2400) {
      commitMap.set(segId, '');
      previewMap.delete(segId);
      return;
    }
    if (isReady()) {
      dispatchCommit(segId, audio);
    } else if (queuedCommits.length < MAX_QUEUED_COMMITS) {
      queuedCommits.push({ segId, audio });
      emitUpdate();
    } else {
      // Extreme offline backlog (>3 min without model ready): drop oldest preview to bound RAM.
      queuedCommits.shift();
      queuedCommits.push({ segId, audio });
    }
  }

  function maybeRunPreview() {
    if (aborted || flushed || previewBusy || !isReady()) return;
    if (inFlightCommits.size > 0 || queuedCommits.length > 0) return;

    const totalFrames = frameVoiced.length;
    if (totalFrames < minPreviewFrames) return;
    if (totalFrames - lastPreviewTotalFrames < previewIntervalFrames) return;

    let voicedCount = 0;
    for (let i = 0; i < frameVoiced.length; i++) {
      if (frameVoiced[i]) voicedCount += 1;
    }
    if (voicedCount < minVoicedFrames) return;

    const previewAudio = trimDeadSilence(activeBuf.subarray(0, activeLen), frameRms, frameVoiced, 10, 11);
    if (previewAudio.length < 4000) return;

    const segId = nextSegId;
    previewBusy = true;
    lastPreviewTotalFrames = totalFrames;
    emitUpdate();

    void runTranscribe(previewAudio, {
      sessionId,
      priority: 'preview',
      maxNewTokens: estimateMaxNewTokens(previewAudio.length),
    })
      .then((text) => {
        if (aborted || commitMap.has(segId)) return;
        const clean = text.trim();
        if (clean) {
          previewMap.set(segId, clean);
        }
      })
      .catch(() => {
        // Preview errors and cancellations are non-fatal; commit pass handles final accuracy.
      })
      .finally(() => {
        previewBusy = false;
        emitUpdate();
        if (!aborted && !flushed && frameVoiced.length - lastPreviewTotalFrames >= previewIntervalFrames) {
          maybeRunPreview();
        }
      });
  }

  function cutActiveSegment(cutFrame: number, keepOverlapFrames: number) {
    const clampedCut = Math.max(1, Math.min(frameVoiced.length, cutFrame));
    const segFramesRms = frameRms.slice(0, clampedCut);
    const segFramesVoiced = frameVoiced.slice(0, clampedCut);
    const segSamples = Math.min(activeLen, clampedCut * FRAME_SAMPLES);

    let voicedCount = 0;
    for (let i = 0; i < segFramesVoiced.length; i++) {
      if (segFramesVoiced[i]) voicedCount += 1;
    }

    const segId = nextSegId;
    nextSegId += 1;
    if (voicedCount >= minVoicedFrames) {
      const trimmed = trimDeadSilence(
        activeBuf.subarray(0, segSamples),
        segFramesRms,
        segFramesVoiced,
        10,
        11,
      );
      if (trimmed.length >= 2400) {
        if (!options?.transcribeFn) cancelLocalAsrPreviews(sessionId);
        queueCommitSegment(segId, trimmed);
      } else {
        commitMap.set(segId, '');
      }
    } else {
      commitMap.set(segId, '');
    }

    const keepStartFrame = Math.max(0, clampedCut - keepOverlapFrames);
    const keepStartSample = Math.min(activeLen, keepStartFrame * FRAME_SAMPLES);
    const remainLen = activeLen - keepStartSample;
    if (remainLen > 0) {
      activeBuf.copyWithin(0, keepStartSample, activeLen);
    }
    activeLen = remainLen;
    frameRms.splice(0, keepStartFrame);
    frameVoiced.splice(0, keepStartFrame);
    pendingFrameCount = Math.floor(activeLen / FRAME_SAMPLES);
    lastPreviewTotalFrames = 0;
  }

  function findLowestEnergySplitFrame(): number {
    const windowSize = 5; // 100ms
    const endFrame = Math.max(minSplitSearchFrames + windowSize, frameRms.length - windowSize);
    let bestFrame = Math.max(minSplitSearchFrames, frameRms.length - 10);
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = minSplitSearchFrames; i <= endFrame - windowSize; i++) {
      let sum = 0;
      for (let k = 0; k < windowSize; k++) {
        sum += frameRms[i + k] ?? 0;
      }
      if (sum < bestScore) {
        bestScore = sum;
        bestFrame = i + Math.floor(windowSize / 2);
      }
    }
    return bestFrame;
  }

  function inspectSegmentation() {
    if (aborted || flushed) return;

    const totalFrames = frameVoiced.length;
    if (totalFrames === 0) return;

    let voicedCount = 0;
    let lastVoicedIdx = -1;
    for (let i = 0; i < totalFrames; i++) {
      if (frameVoiced[i]) {
        voicedCount += 1;
        lastVoicedIdx = i;
      }
    }

    // Discard pure silence older than 0.6s so active buffer stays tiny while idle.
    if (voicedCount === 0) {
      if (totalFrames > 60) {
        const keepFrames = 20; // 400ms pre-roll
        const dropFrames = totalFrames - keepFrames;
        const dropSamples = Math.min(activeLen, dropFrames * FRAME_SAMPLES);
        activeBuf.copyWithin(0, dropSamples, activeLen);
        activeLen -= dropSamples;
        frameRms.splice(0, dropFrames);
        frameVoiced.splice(0, dropFrames);
        pendingFrameCount = Math.floor(activeLen / FRAME_SAMPLES);
        lastPreviewTotalFrames = 0;
      }
      return;
    }

    const trailingSilenceFrames = totalFrames - 1 - lastVoicedIdx;

    // 1. Natural pause boundary commit (prevents chopping words and keeps segments short).
    if (totalFrames >= minPauseSegmentFrames && trailingSilenceFrames >= pauseCommitFrames) {
      const cutFrame = Math.min(totalFrames, lastVoicedIdx + 10); // keep ~200ms trailing decay
      cutActiveSegment(cutFrame, pausePreRollFrames);
      return;
    }

    // 2. Hard ceiling for continuous reading without long pauses: split at quietest dip with overlap.
    if (totalFrames >= maxSegmentFrames) {
      const splitFrame = findLowestEnergySplitFrame();
      cutActiveSegment(splitFrame, maxSplitOverlapFrames);
      return;
    }

    // 3. Otherwise schedule a lightweight live preview of the current open segment.
    maybeRunPreview();
  }

  if (!options?.transcribeFn && isLocalAsrAvailable()) {
    unsubscribeReady = subscribeLocalAsr((state) => {
      if (state.status === 'ready') {
        drainQueuedCommits();
        maybeRunPreview();
      }
    });
  }

  return {
    sessionId,
    pushAudio(samples: Float32Array, sourceRate: number) {
      if (aborted || flushed || samples.length === 0 || !Number.isFinite(sourceRate) || sourceRate <= 0) {
        return;
      }
      if (!resampler || Math.abs(activeResamplerRate - sourceRate) > 1) {
        resampler = new StreamingResampler16k(sourceRate);
        activeResamplerRate = sourceRate;
      }

      const resampled = resampler.push(samples);
      if (resampled.length === 0) return;

      ensureCapacity(resampled.length);
      activeBuf.set(resampled, activeLen);
      activeLen += resampled.length;

      const availableFrames = Math.floor(activeLen / FRAME_SAMPLES);
      while (pendingFrameCount < availableFrames) {
        const start = pendingFrameCount * FRAME_SAMPLES;
        const rms = computeFrameRms(activeBuf, start, FRAME_SAMPLES);
        if (rms < baseThreshold * 1.55) {
          noiseFloor = Math.min(0.015, Math.max(0.002, noiseFloor * 0.96 + rms * 0.04));
        }
        const voiced = rms >= effectiveThreshold();
        if (voiced) sessionHasSpeech = true;
        frameRms.push(rms);
        frameVoiced.push(voiced);
        pendingFrameCount += 1;
      }

      inspectSegmentation();
    },
    hasSpeech() {
      return sessionHasSpeech;
    },
    getTranscript() {
      return buildTexts().transcript;
    },
    async flush(): Promise<string> {
      if (aborted) return '';
      if (flushed) {
        await Promise.allSettled(commitPromises);
        return buildTexts().transcript;
      }
      flushed = true;
      if (!options?.transcribeFn) cancelLocalAsrPreviews(sessionId);

      // Process any trailing sub-frame audio (<20ms) and commit remaining voiced utterance.
      if (activeLen >= 2400) {
        let voicedCount = 0;
        for (let i = 0; i < frameVoiced.length; i++) {
          if (frameVoiced[i]) voicedCount += 1;
        }
        if (voicedCount >= Math.min(minVoicedFrames, 3)) {
          const finalAudio = trimDeadSilence(activeBuf.subarray(0, activeLen), frameRms, frameVoiced, 10, 11);
          const segId = nextSegId;
          nextSegId += 1;
          if (finalAudio.length >= 2400) {
            queueCommitSegment(segId, finalAudio);
          } else {
            commitMap.set(segId, '');
          }
        }
      }

      activeLen = 0;
      frameRms.length = 0;
      frameVoiced.length = 0;
      pendingFrameCount = 0;
      drainQueuedCommits();
      emitUpdate();

      await Promise.allSettled(commitPromises);
      if (unsubscribeReady) {
        unsubscribeReady();
        unsubscribeReady = null;
      }
      emitUpdate();
      return buildTexts().transcript;
    },
    abort() {
      if (aborted) return;
      aborted = true;
      if (unsubscribeReady) {
        unsubscribeReady();
        unsubscribeReady = null;
      }
      if (!options?.transcribeFn) cancelLocalAsrSession(sessionId);
      activeLen = 0;
      frameRms.length = 0;
      frameVoiced.length = 0;
      queuedCommits.length = 0;
      commitMap.clear();
      previewMap.clear();
      inFlightCommits.clear();
    },
  };
}
