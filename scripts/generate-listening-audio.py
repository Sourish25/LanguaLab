"""Generate human-like multi-speaker MP3 lessons for CLSL Listening using Kokoro-82M ONNX (Apache-2.0).

Usage:
  1. Export lessons JSON from src/data/listeningDictation.ts (or pass --lessons-json).
  2. Download kokoro-v1.0.int8.onnx + voices-v1.0.bin from:
     https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1
  3. Run:
     python scripts/generate-listening-audio.py \
       --model /path/to/kokoro-v1.0.int8.onnx \
       --voices /path/to/voices-v1.0.bin \
       --lessons-json /path/to/lessons.json \
       --out-dir public/audio/listening
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Dict, List, Tuple

import imageio_ffmpeg
import numpy as np
import onnxruntime as rt
import soundfile as sf
from kokoro_onnx import Kokoro

# Curated distinct Apache-2.0 Kokoro-82M voices per CLSL lesson.
# Format: lesson_id -> (lang, list of (voice_id, speed))
LESSON_VOICE_CAST: Dict[str, Tuple[str, List[Tuple[str, float]]]] = {
    "ss-morning-bus": ("en-gb", [("bm_george", 0.94)]),
    "ss-library-key": ("en-us", [("af_heart", 0.95)]),
    "cv-study-group": ("en-us", [("af_bella", 0.96), ("am_michael", 0.96)]),
    "cv-project-check": ("en-gb", [("bf_emma", 0.96), ("bm_lewis", 0.95)]),
    "nb-urban-trees": ("en-gb", [("bf_alice", 0.98)]),
    "nb-battery-grid": ("en-us", [("af_nicole", 0.97), ("am_fenrir", 0.96)]),
    "ai-campus-tour": ("en-us", [("am_adam", 0.95)]),
    "ai-cognitive-load": ("en-gb", [("bm_fable", 0.95)]),
    "mp-vowels": ("en-us", [("af_sarah", 0.93)]),
    "mp-silent-homophones": ("en-gb", [("bf_isabella", 0.96), ("bm_george", 0.95)]),
    # Movies (10 original CLSL dramatic scenes inspired by Oscar-winning cinema themes)
    "mv-western-front-letter": ("en-gb", [("bm_george", 0.92), ("bm_lewis", 0.94)]),
    "mv-broadway-curtain": ("en-us", [("af_bella", 0.98), ("am_michael", 0.95)]),
    "mv-harbour-farewell": ("en-gb", [("bm_fable", 0.92), ("bf_isabella", 0.93)]),
    "mv-courtroom-conscience": ("en-us", [("af_heart", 0.96), ("am_adam", 0.92)]),
    "mv-dawn-training": ("en-us", [("am_fenrir", 0.98), ("am_michael", 0.97)]),
    "mv-bench-stories": ("en-us", [("am_adam", 0.94), ("af_sarah", 0.96)]),
    "mv-stone-hope": ("en-us", [("bm_george", 0.91), ("am_fenrir", 0.94)]),
    "mv-chalkboard-spark": ("en-us", [("am_michael", 0.93), ("bf_emma", 0.96)]),
    "mv-newsroom-deadline": ("en-gb", [("bf_alice", 1.00), ("bm_lewis", 0.98)]),
    "mv-rehearsal-tempo": ("en-gb", [("bm_fable", 0.94), ("af_nicole", 0.96)]),
}

SAMPLE_RATE = 24000


def normalize_audio(samples: np.ndarray, target_peak: float = 0.88) -> np.ndarray:
    peak = float(np.max(np.abs(samples))) if samples.size else 0.0
    if peak < 1e-4:
        return samples.astype(np.float32)
    return (samples * (target_peak / peak)).astype(np.float32)


def generate_lesson_mp3(
    kokoro: Kokoro,
    ffmpeg_exe: str,
    lesson: dict,
    out_dir: Path,
) -> Tuple[Path, float, int]:
    lesson_id = lesson["id"]
    sentences = lesson["sentences"]
    lang, cast = LESSON_VOICE_CAST.get(lesson_id, ("en-us", [("af_heart", 0.95)]))

    speaker_order: List[str] = []
    for s in sentences:
        spk = (s.get("speaker") or "Narrator").strip() or "Narrator"
        if spk not in speaker_order:
            speaker_order.append(spk)

    speaker_map: Dict[str, Tuple[str, float]] = {}
    for idx, spk in enumerate(speaker_order):
        speaker_map[spk] = cast[idx % len(cast)]

    chunks: List[np.ndarray] = []
    # Gentle 220ms lead-in silence
    chunks.append(np.zeros(int(SAMPLE_RATE * 0.22), dtype=np.float32))

    for i, s in enumerate(sentences):
        text = s["text"].strip()
        spk = (s.get("speaker") or "Narrator").strip() or "Narrator"
        voice_id, speed = speaker_map[spk]
        t0 = time.perf_counter()
        audio, sr = kokoro.create(text, voice=voice_id, speed=speed, lang=lang)
        dt = time.perf_counter() - t0
        if sr != SAMPLE_RATE:
            raise RuntimeError(f"Unexpected sample rate {sr} for {lesson_id}")
        print(
            f"  [{lesson_id} {i + 1}/{len(sentences)}] {voice_id}: {audio.size / sr:.1f}s audio in {dt:.1f}s",
            flush=True,
        )
        chunks.append(audio.astype(np.float32))

        if i < len(sentences) - 1:
            next_spk = (sentences[i + 1].get("speaker") or "Narrator").strip() or "Narrator"
            pause_sec = 0.56 if next_spk != spk else 0.34
            chunks.append(np.zeros(int(SAMPLE_RATE * pause_sec), dtype=np.float32))

    # Gentle 350ms outro silence
    chunks.append(np.zeros(int(SAMPLE_RATE * 0.35), dtype=np.float32))

    combined = normalize_audio(np.concatenate(chunks))
    duration_sec = combined.size / SAMPLE_RATE

    out_path = out_dir / f"{lesson_id}.mp3"
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_wav:
        tmp_wav_path = Path(tmp_wav.name)

    try:
        sf.write(str(tmp_wav_path), combined, SAMPLE_RATE, subtype="PCM_16")
        cmd = [
            ffmpeg_exe,
            "-y",
            "-i",
            str(tmp_wav_path),
            "-ac",
            "1",
            "-ar",
            "24000",
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "48k",
            "-loglevel",
            "error",
            str(out_path),
        ]
        subprocess.run(cmd, check=True)
    finally:
        if tmp_wav_path.exists():
            os.remove(tmp_wav_path)

    return out_path, duration_sec, out_path.stat().st_size


def probe_mp3_duration(ffmpeg_exe: str, mp3_path: Path) -> float:
    proc = subprocess.run(
        [ffmpeg_exe, "-i", str(mp3_path), "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr)
    if not match:
        raise RuntimeError(f"Could not read duration for {mp3_path}")
    hours, mins, secs = int(match.group(1)), int(match.group(2)), float(match.group(3))
    return hours * 3600 + mins * 60 + secs


def build_kokoro_session(model_path: str, voices_path: str, threads: int, disable_spinning: bool) -> Kokoro:
    so = rt.SessionOptions()
    so.intra_op_num_threads = threads
    so.inter_op_num_threads = 1
    so.execution_mode = rt.ExecutionMode.ORT_SEQUENTIAL
    so.graph_optimization_level = rt.GraphOptimizationLevel.ORT_ENABLE_ALL
    if disable_spinning:
        so.add_session_config_entry("session.intra_op.allow_spinning", "0")
    session = rt.InferenceSession(model_path, sess_options=so, providers=["CPUExecutionProvider"])
    return Kokoro.from_session(session, voices_path)


def write_manifest_from_disk(ffmpeg_exe: str, lessons: List[dict], out_dir: Path) -> None:
    manifest: Dict[str, dict] = {}
    for lesson in lessons:
        lid = lesson["id"]
        path = out_dir / f"{lid}.mp3"
        if not path.exists() or path.stat().st_size == 0:
            raise FileNotFoundError(f"Missing MP3 for {lid}: {path}")
        duration_sec = probe_mp3_duration(ffmpeg_exe, path)
        lang, cast = LESSON_VOICE_CAST.get(lid, ("en-us", [("af_heart", 0.95)]))
        manifest[lid] = {
            "url": f"/audio/listening/{path.name}",
            "durationSec": round(duration_sec, 1),
            "bytes": path.stat().st_size,
            "accent": "en-GB" if lang == "en-gb" else "en-US",
            "voices": [v for v, _ in cast],
            "license": "Apache-2.0 (Kokoro-82M) + Original CLSL Script",
        }
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote manifest ({len(manifest)} lessons) to {manifest_path}", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model")
    parser.add_argument("--voices")
    parser.add_argument("--lessons-json", required=True)
    parser.add_argument("--out-dir", default="public/audio/listening")
    parser.add_argument("--only", help="Optional comma-separated lesson ids")
    parser.add_argument("--threads", type=int, default=8, help="ONNX intra-op thread count")
    parser.add_argument("--disable-spinning", action="store_true", help="Disable ORT thread busy-spin")
    parser.add_argument("--skip-existing", action="store_true", help="Skip MP3 files already > 50 KB")
    parser.add_argument("--skip-manifest", action="store_true")
    parser.add_argument("--manifest-only", action="store_true")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()

    all_lessons = json.loads(Path(args.lessons_json).read_text(encoding="utf-8"))
    if args.manifest_only:
        write_manifest_from_disk(ffmpeg_exe, all_lessons, out_dir)
        return

    if not args.model or not args.voices:
        parser.error("--model and --voices are required unless --manifest-only is set")

    lessons = all_lessons
    if args.only:
        allow = {x.strip() for x in args.only.split(",") if x.strip()}
        lessons = [l for l in all_lessons if l["id"] in allow]

    print(
        f"Loading Kokoro model (threads={args.threads}, disable_spinning={args.disable_spinning})...",
        flush=True,
    )
    kokoro = build_kokoro_session(args.model, args.voices, args.threads, args.disable_spinning)

    for lesson in lessons:
        lid = lesson["id"]
        target = out_dir / f"{lid}.mp3"
        if args.skip_existing and target.exists() and target.stat().st_size > 50_000:
            print(f"Skipping existing {target.name} ({target.stat().st_size / 1024:.0f} KB)", flush=True)
            continue
        print(f"Synthesizing {lid} ({len(lesson['sentences'])} turns)...", flush=True)
        path, duration_sec, byte_size = generate_lesson_mp3(kokoro, ffmpeg_exe, lesson, out_dir)
        print(
            f"  -> {path.name}: {duration_sec:.1f}s, {byte_size / 1024:.0f} KB",
            flush=True,
        )

    if args.skip_manifest:
        print("Done (skipped manifest).", flush=True)
        return

    write_manifest_from_disk(ffmpeg_exe, all_lessons, out_dir)


if __name__ == "__main__":
    main()
