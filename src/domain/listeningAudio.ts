import {
  getVoiceProfileMeta,
  type DictationSentence,
  type VoiceProfileId,
} from '../data/listeningDictation';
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
const SPEAKER_RATE_PRESETS = [0.96, 1.0, 0.94, 1.01];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'her', 'was', 'one',
  'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now', 'old',
  'see', 'two', 'who', 'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use', 'that',
  'with', 'have', 'this', 'will', 'your', 'from', 'they', 'been', 'good', 'just', 'like',
  'more', 'only', 'some', 'than', 'them', 'then', 'very', 'when', 'what', 'were', 'also',
  'into', 'about', 'there', 'their', 'would', 'could', 'should', 'because', 'after',
  'before', 'while', 'which', 'where', 'these', 'those', 'really', 'still', 'going',
]);

function clamp(num: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, num));
}

export function hashLessonSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function resolveLessonDefaultAccent(
  voiceProfileId?: VoiceProfileId,
  fallback: DictationAccent = 'en-US',
  lessonId = '',
): DictationAccent {
  const meta = getVoiceProfileMeta(voiceProfileId);
  if (meta) return meta.accent;
  const accents: DictationAccent[] = ['en-GB', 'en-US', 'en-IN', 'en-AU'];
  if (lessonId) return accents[hashLessonSeed(lessonId) % accents.length];
  return fallback;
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
  options?: { voiceProfileId?: VoiceProfileId; lessonId?: string },
): Map<string, SpeakerVoiceAssignment<V>> {
  const ranked = getRankedVoicesForAccent(accent, voices);
  const exactPrefix = accent.toLowerCase();
  const exactRanked = ranked.filter((v) =>
    (v.lang || '').toLowerCase().replace('_', '-').startsWith(exactPrefix),
  );
  const pool = exactRanked.length > 0 ? exactRanked : ranked;
  const profile = getVoiceProfileMeta(options?.voiceProfileId);
  const seedOffset = profile
    ? profile.voiceSlotOffset
    : options?.lessonId
      ? hashLessonSeed(options.lessonId)
      : 0;
  const basePitch = profile?.basePitch ?? 1.0;
  const baseRate = profile?.baseRate ?? 0.96;

  const uniqueSpeakers: string[] = [];
  for (const s of sentences) {
    const key = (s.speaker ?? 'Narrator').trim() || 'Narrator';
    if (!uniqueSpeakers.includes(key)) {
      uniqueSpeakers.push(key);
    }
  }

  const map = new Map<string, SpeakerVoiceAssignment<V>>();
  uniqueSpeakers.forEach((speaker, idx) => {
    const voiceIndex = pool.length > 0 ? (seedOffset + idx) % pool.length : 0;
    const voice = pool.length > 0 ? pool[voiceIndex] : null;
    const sameVoiceOnly = idx > 0 && voice !== null && pool.length === 1;
    const pitch = sameVoiceOnly
      ? clamp(Number((SPEAKER_PITCH_PRESETS[idx % SPEAKER_PITCH_PRESETS.length] * basePitch).toFixed(2)), 0.82, 1.2)
      : uniqueSpeakers.length > 1
        ? clamp(Number(((idx === 0 ? 1.02 : 0.93) * basePitch).toFixed(2)), 0.82, 1.2)
        : clamp(Number(basePitch.toFixed(2)), 0.82, 1.2);
    const rateFactor = uniqueSpeakers.length > 1
      ? clamp(Number(((SPEAKER_RATE_PRESETS[idx % SPEAKER_RATE_PRESETS.length]) * (baseRate / 0.96)).toFixed(2)), 0.85, 1.08)
      : clamp(Number(baseRate.toFixed(2)), 0.85, 1.08);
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
  return curr !== next ? 520 : 320;
}

export function estimateTurnDurationSeconds(
  text: string,
  speed: DictationSpeed,
): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // Natural conversational pace (~137 words per minute) including gentle punctuation breathing.
  const effectiveWps = 2.28 * speed;
  return Math.max(2.0, words / effectiveWps);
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

export function formatDurationLabel(seconds: number): string {
  const safe = Math.max(1, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} sec`;
  if (secs === 0) return `${mins} min`;
  return `${mins} min ${secs} sec`;
}

function pickFocusWords(text: string): string[] {
  const rawTokens = text
    .replace(/[\u2018\u2019]/g, "'")
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, ''))
    .filter((w) => w.length >= 5 && /^[a-zA-Z]+$/.test(w));

  const seen = new Set<string>();
  const picked: string[] = [];
  const sorted = [...rawTokens].sort((a, b) => b.length - a.length);
  for (const w of sorted) {
    const low = w.toLowerCase();
    if (STOP_WORDS.has(low) || seen.has(low)) continue;
    seen.add(low);
    picked.push(low);
    if (picked.length >= 2) break;
  }
  return picked;
}

export function parseWrittenScriptToSentences(
  rawScript: string,
  idPrefix = 'custom',
): DictationSentence[] {
  const cleaned = rawScript
    .replace(/\r\n/g, '\n')
    .replace(/\u2014/g, ', ')
    .trim();
  if (!cleaned) return [];

  const rawBlocks = cleaned
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const turns: Array<{ speaker?: string; text: string }> = [];

  for (const block of rawBlocks) {
    const speakerMatch = block.match(/^([A-Za-z][A-Za-z0-9 .'-]{0,24}):\s+(.+)$/);
    if (speakerMatch) {
      const speaker = speakerMatch[1].trim();
      const body = speakerMatch[2].trim();
      const subSentences = body.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [body];
      for (const s of subSentences) {
        const trimmed = s.trim();
        if (trimmed) turns.push({ speaker, text: trimmed });
      }
    } else {
      const subSentences = block.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [block];
      for (const s of subSentences) {
        const trimmed = s.trim();
        if (trimmed) turns.push({ text: trimmed });
      }
    }
  }

  return turns.map((turn, idx) => {
    const focusWords = pickFocusWords(turn.text);
    return {
      id: `${idPrefix}-s-${idx + 1}`,
      text: turn.text,
      ...(turn.speaker ? { speaker: turn.speaker } : {}),
      focusWords,
      ipaFocus: turn.speaker ? `${turn.speaker} turn` : 'Connected speech',
      earNote:
        focusWords.length > 0
          ? `Listen closely for stress and clear endings on "${focusWords.join('" and "')}".`
          : 'Focus on natural phrasing, linking words, and pausing at punctuation.',
    };
  });
}

export function parseKeyPhrasesText(rawText: string): Array<{ phrase: string; meaning: string }> {
  return rawText
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const sepMatch = line.match(/^(.+?)\s*(?:-|:|=)\s*(.+)$/);
      if (sepMatch) {
        return { phrase: sepMatch[1].trim(), meaning: sepMatch[2].trim() };
      }
      return { phrase: line, meaning: 'Key expression from the audio script' };
    })
    .slice(0, 6);
}
