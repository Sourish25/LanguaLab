import type { DictationSentence } from '../data/listeningDictation';
import type { DictationAccent, DictationSpeed } from './listeningDictation';

export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export interface SpeakerVoiceAssignment<V extends VoiceLike = VoiceLike> {
  voice: V | null;
  pitch: number;
  rateFactor: number;
}

const NATURAL_VOICE_HINTS = [
  'natural',
  'neural',
  'online',
  'enhanced',
  'premium',
  'wavenet',
  'studio',
  'multilingual',
  'aria',
  'jenny',
  'guy',
  'libby',
  'ryan',
  'sonia',
  'natasha',
  'william',
  'neerja',
  'prabhat',
  'samantha',
  'daniel',
  'serena',
  'oliver',
  'moira',
  'karen',
  'tessa',
  'rishi',
  'veena',
  'ava',
  'allison',
  'kate',
  'hazel',
  'george',
  'google',
];

const ROBOTIC_VOICE_HINTS = ['espeak', 'compact', 'festival', 'pico'];

const SPEAKER_PITCH_PRESETS = [1.02, 0.89, 1.09, 0.94];
const SPEAKER_RATE_PRESETS = [0.98, 1.01, 0.96, 1.02];

function clamp(num: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, num));
}

export function scoreVoiceNaturalness(voice: VoiceLike, accent: DictationAccent): number {
  const lang = (voice.lang || '').toLowerCase().replace('_', '-');
  const name = (voice.name || '').toLowerCase();
  const target = accent.toLowerCase();
  const targetPrefix = target.split('-')[0];

  if (!lang.startsWith(targetPrefix)) return -1000;

  let score = 0;
  if (lang === target) {
    score += 120;
  } else if (lang.startsWith(`${target}-`)) {
    score += 105;
  } else {
    score += 25;
  }

  for (const hint of NATURAL_VOICE_HINTS) {
    if (name.includes(hint)) {
      score += hint === 'natural' || hint === 'neural' || hint === 'online' ? 35 : 16;
    }
  }

  // Slight preference for non-local neural/cloud browser voices when matched to accent.
  if (voice.localService === false && lang === target) {
    score += 12;
  }

  for (const bad of ROBOTIC_VOICE_HINTS) {
    if (name.includes(bad)) {
      score -= 40;
    }
  }

  if (voice.default && lang === target) {
    score += 5;
  }

  return score;
}

export function getRankedVoicesForAccent<V extends VoiceLike>(
  accent: DictationAccent,
  voices: readonly V[],
): V[] {
  return [...voices]
    .map((voice) => ({ voice, score: scoreVoiceNaturalness(voice, accent) }))
    .filter((entry) => entry.score > -500)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.voice);
}

export function assignSpeakerVoices<V extends VoiceLike>(
  sentences: readonly Pick<DictationSentence, 'speaker'>[],
  accent: DictationAccent,
  voices: readonly V[],
): Map<string, SpeakerVoiceAssignment<V>> {
  const ranked = getRankedVoicesForAccent(accent, voices);
  const exactPrefix = accent.toLowerCase();
  const exactRanked = ranked.filter((v) =>
    (v.lang || '').toLowerCase().replace('_', '-').startsWith(exactPrefix),
  );
  const pool = exactRanked.length > 0 ? exactRanked : ranked;

  const uniqueSpeakers: string[] = [];
  for (const s of sentences) {
    const key = (s.speaker ?? 'Narrator').trim() || 'Narrator';
    if (!uniqueSpeakers.includes(key)) {
      uniqueSpeakers.push(key);
    }
  }

  const map = new Map<string, SpeakerVoiceAssignment<V>>();
  uniqueSpeakers.forEach((speaker, idx) => {
    const voice = pool.length > 0 ? pool[idx % pool.length] : null;
    const sameVoiceAsFirst =
      idx > 0 && voice !== null && pool.length === 1;
    const pitch = sameVoiceAsFirst
      ? SPEAKER_PITCH_PRESETS[idx % SPEAKER_PITCH_PRESETS.length]
      : uniqueSpeakers.length > 1
        ? idx === 0
          ? 1.01
          : 0.94
        : 1.0;
    const rateFactor = uniqueSpeakers.length > 1
      ? SPEAKER_RATE_PRESETS[idx % SPEAKER_RATE_PRESETS.length]
      : 0.97;
    map.set(speaker, { voice, pitch, rateFactor });
  });

  return map;
}

export function getTurnProsody(
  text: string,
  assignment: Pick<SpeakerVoiceAssignment, 'pitch' | 'rateFactor'>,
  baseSpeed: DictationSpeed,
  isFinalTurn: boolean,
): { rate: number; pitch: number } {
  const trimmed = text.trim();
  let pitchDelta = 0;
  let rateDelta = 0;

  if (trimmed.endsWith('?')) {
    pitchDelta = 0.05;
  } else if (trimmed.endsWith('!')) {
    pitchDelta = 0.04;
    rateDelta = 0.02;
  } else if (isFinalTurn) {
    pitchDelta = -0.02;
    rateDelta = -0.02;
  }

  return {
    rate: clamp(Number((baseSpeed * assignment.rateFactor + rateDelta).toFixed(2)), 0.65, 1.35),
    pitch: clamp(Number((assignment.pitch + pitchDelta).toFixed(2)), 0.78, 1.24),
  };
}

export function getPauseAfterTurnMs(
  currentSpeaker?: string,
  nextSpeaker?: string,
): number {
  const curr = (currentSpeaker ?? 'Narrator').trim().toLowerCase();
  const next = (nextSpeaker ?? 'Narrator').trim().toLowerCase();
  return curr !== next ? 460 : 270;
}

export function estimateTurnDurationSeconds(
  text: string,
  speed: DictationSpeed,
): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const effectiveWps = 2.45 * speed;
  return Math.max(1.8, words / effectiveWps);
}

export function estimateLessonDurationSeconds(
  sentences: readonly Pick<DictationSentence, 'text' | 'speaker'>[],
  speed: DictationSpeed,
): number {
  let total = 0;
  for (let i = 0; i < sentences.length; i += 1) {
    total += estimateTurnDurationSeconds(sentences[i].text, speed);
    if (i < sentences.length - 1) {
      total += getPauseAfterTurnMs(sentences[i].speaker, sentences[i + 1].speaker) / 1000;
    }
  }
  return Math.max(1, Math.round(total));
}

export function formatPlaybackTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
