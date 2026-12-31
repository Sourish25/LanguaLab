import { describe, expect, it, vi } from 'vitest';
import { TINYASR_MODEL_LABEL } from '../domain/localAsr';
import { isTinyAsrMicSupported, startTinyAsrMic } from '../domain/tinyAsrMic';
import pkg from '../../package.json';
import workerSource from '../workers/localAsr.worker.ts?raw';

describe('TelegramMessenger/TinyASR global voice transcription migration', () => {
  it('uses TelegramMessenger/TinyASR and removes @huggingface/transformers completely', () => {
    expect(TINYASR_MODEL_LABEL).toBe('TelegramMessenger/TinyASR');
    expect(Object.keys(pkg.dependencies)).not.toContain('@huggingface/transformers');
    expect(workerSource).toContain('TelegramMessenger/TinyASR');
    expect(workerSource).toContain('en-ru-uk.tzf.gz');
    expect(workerSource).toContain('silero_vad.onnx.gz');
    expect(workerSource).toContain('tinyasr-relaxed.wasm');
    expect(workerSource).toContain('tinyasr.wasm');
    expect(workerSource).not.toContain('moonshine');
    expect(workerSource).not.toContain('@huggingface/transformers');
    expect(workerSource).not.toContain('SharedArrayBuffer');
  });

  it('reports unsupported cleanly when Worker or getUserMedia is unavailable', async () => {
    expect(isTinyAsrMicSupported()).toBe(false);
    const onError = vi.fn();
    await expect(startTinyAsrMic({ onError })).rejects.toThrow(/TinyASR/i);
    expect(onError).toHaveBeenCalledWith('unsupported', expect.stringMatching(/TinyASR/i));
  });
});
