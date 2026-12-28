# CLSL Listening Studio Audio Attribution & Licensing

All built-in MP3 recordings in this directory are **100% free to use with zero copyright restrictions**:

- **Scripts / Text**: 100% original content authored specifically for CLSL (Communication and Life Skills Lab).
- **Voice Synthesis Engine**: Generated locally using **Kokoro-82M ONNX** (`kokoro-v1.0.int8.onnx` + `voices-v1.0.bin`), released under the permissive **Apache 2.0 License** (free for personal, educational, and commercial use and redistribution).
  - Model repository: https://huggingface.co/hexgrad/Kokoro-82M
  - ONNX runtime packaging: https://github.com/thewh1teagle/kokoro-onnx
- **Format**: 24 kHz mono, 48 kbps CBR MP3 (normalized to -1.1 dBFS peak) for fast loading and consistent playback across desktop, Android, and iOS browsers.

## Regenerating Audio Files

See `scripts/generate-listening-audio.py` to regenerate or render new scripts with distinct multi-speaker Kokoro voices.
