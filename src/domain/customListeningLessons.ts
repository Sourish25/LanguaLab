import type {
  DictationLesson,
  DictationLevel,
  DictationTrackId,
  ListeningComprehensionQuestion,
  VoiceProfileId,
} from '../data/listeningDictation';
import { normalizeAccessId } from './accessIds';
import {
  estimateLessonDurationSeconds,
  formatDurationLabel,
  parseKeyPhrasesText,
  parseWrittenScriptToSentences,
} from './listeningAudio';

const CUSTOM_LISTENING_KEY = 'clsl:custom-listening-lessons:v1';

export function loadCustomListeningLessons(): DictationLesson[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_LISTENING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DictationLesson[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomListeningLessons(items: readonly DictationLesson[]): void {
  try {
    window.localStorage.setItem(CUSTOM_LISTENING_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors.
  }
}

export interface CreateCustomAudioLessonInput {
  title: string;
  trackId: DictationTrackId;
  level: DictationLevel;
  scenario: string;
  summary: string;
  rawScript: string;
  rawKeyPhrases?: string;
  audioUrl?: string;
  voiceProfileId: VoiceProfileId;
  comprehension?: ListeningComprehensionQuestion[];
  isAdmin: boolean;
  teacherId?: string;
  authorLabel: string;
}

export function createCustomListeningLesson(
  input: CreateCustomAudioLessonInput,
): { ok: true; lesson: DictationLesson } | { ok: false; error: string } {
  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: 'Enter a lesson title before publishing.' };
  }
  const id = `listen-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const sentences = parseWrittenScriptToSentences(input.rawScript, id);
  if (sentences.length === 0) {
    return { ok: false, error: 'Paste or write the audio script before publishing.' };
  }

  const parsedPhrases = parseKeyPhrasesText(input.rawKeyPhrases ?? '');
  const durationSec = estimateLessonDurationSeconds(sentences, 1);
  const cleanAudioUrl = (input.audioUrl ?? '').trim();
  if (cleanAudioUrl && !/^(\/audio\/|https?:\/\/)/i.test(cleanAudioUrl)) {
    return {
      ok: false,
      error: 'Audio URL must start with https://, http://, or /audio/ (MP3/WAV/OGG).',
    };
  }

  const lesson: DictationLesson = {
    id,
    trackId: input.trackId,
    title,
    level: input.level,
    scenario: input.scenario.trim() || 'Everyday Listening',
    summary:
      input.summary.trim() ||
      `Teacher-written audio script converted into natural multi-speaker playback (${formatDurationLabel(durationSec)}).`,
    durationLabel: formatDurationLabel(durationSec),
    ...(cleanAudioUrl
      ? {
          audioUrl: cleanAudioUrl,
          audioLicense: 'Direct Audio URL (Teacher Verified Free/Public Domain)',
        }
      : {}),
    voiceProfileId: input.voiceProfileId,
    source: input.isAdmin ? 'clsl' : 'teacher',
    ...(input.isAdmin || !input.teacherId
      ? {}
      : { teacherId: normalizeAccessId(input.teacherId) }),
    authorLabel: input.isAdmin ? 'CLSL' : input.authorLabel.trim() || 'Teacher',
    createdAt: new Date().toISOString(),
    keyPhrases: parsedPhrases,
    sentences,
    comprehension: (input.comprehension ?? []).filter(
      (q) => q.prompt.trim() && q.options.every((o) => o.trim()),
    ),
  };

  const next = [lesson, ...loadCustomListeningLessons()];
  saveCustomListeningLessons(next);
  return { ok: true, lesson };
}

export function removeCustomListeningLesson(id: string): void {
  const next = loadCustomListeningLessons().filter((l) => l.id !== id);
  saveCustomListeningLessons(next);
}

export function getVisibleCustomListeningLessons(options?: {
  assignedTeacherId?: string;
}): DictationLesson[] {
  const normTeacher = options?.assignedTeacherId
    ? normalizeAccessId(options.assignedTeacherId)
    : '';
  return loadCustomListeningLessons().filter((lesson) => {
    if (lesson.source === 'clsl' || !lesson.teacherId) return true;
    if (!normTeacher) return false;
    return normalizeAccessId(lesson.teacherId) === normTeacher;
  });
}

export function getAuthorableCustomListeningLessons(options: {
  isAdmin: boolean;
  teacherId?: string;
}): DictationLesson[] {
  const all = loadCustomListeningLessons();
  if (options.isAdmin) {
    return all.filter((l) => l.source === 'clsl' || !l.teacherId);
  }
  const normTeacher = options.teacherId ? normalizeAccessId(options.teacherId) : '';
  if (!normTeacher) return [];
  return all.filter((l) => l.teacherId && normalizeAccessId(l.teacherId) === normTeacher);
}
