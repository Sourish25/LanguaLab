import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DICTATION_LEVELS,
  DICTATION_TRACKS,
  getVoiceProfileMeta,
  LISTENING_VOICE_PROFILES,
  type DictationLesson,
  type DictationLevel,
  type DictationTrackId,
  type ListeningComprehensionQuestion,
  type VoiceProfileId,
} from '../data/listeningDictation';
import {
  createCustomListeningLesson,
  getAuthorableCustomListeningLessons,
  removeCustomListeningLesson,
} from '../domain/customListeningLessons';
import {
  assignSpeakerVoices,
  estimateLessonDurationSeconds,
  formatDurationLabel,
  getPauseAfterTurnMs,
  getTurnProsody,
  parseWrittenScriptToSentences,
  resolveLessonDefaultAccent,
} from '../domain/listeningAudio';
import { playSound } from '../domain/soundFx';
import { SoundOnIcon, StopIcon } from './Icons';

export interface ListeningAudioAuthorPanelProps {
  isAdminMode: boolean;
  teacherId: string;
  teacherName: string;
}

interface DraftMcq {
  key: string;
  prompt: string;
  optA: string;
  optB: string;
  optC: string;
  optD: string;
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

function emptyDraftMcq(): DraftMcq {
  return {
    key: `mcq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    prompt: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    correctIndex: 0,
    explanation: '',
  };
}

function getVoicesSafe(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

export function ListeningAudioAuthorPanel({
  isAdminMode,
  teacherId,
  teacherName,
}: ListeningAudioAuthorPanelProps) {
  const [title, setTitle] = useState('');
  const [trackId, setTrackId] = useState<DictationTrackId>('conversations');
  const [level, setLevel] = useState<DictationLevel>('Independent');
  const [scenario, setScenario] = useState('');
  const [summary, setSummary] = useState('');
  const [voiceProfileId, setVoiceProfileId] = useState<VoiceProfileId>('auto');
  const [audioUrl, setAudioUrl] = useState('');
  const [rawScript, setRawScript] = useState('');
  const [rawKeyPhrases, setRawKeyPhrases] = useState('');
  const [mcqs, setMcqs] = useState<DraftMcq[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const runIdRef = useRef(0);
  const pauseTimerRef = useRef<number | null>(null);

  const publishedLessons = useMemo(
    () =>
      getAuthorableCustomListeningLessons({
        isAdmin: isAdminMode,
        teacherId,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdminMode, teacherId, refreshTick],
  );

  const parsedPreviewSentences = useMemo(
    () => parseWrittenScriptToSentences(rawScript, 'preview'),
    [rawScript],
  );

  const wordCount = useMemo(
    () => rawScript.trim().split(/\s+/).filter(Boolean).length,
    [rawScript],
  );

  const speakerCount = useMemo(() => {
    const names = new Set(
      parsedPreviewSentences.map((s) => (s.speaker ?? 'Narrator').trim() || 'Narrator'),
    );
    return parsedPreviewSentences.length > 0 ? names.size : 0;
  }, [parsedPreviewSentences]);

  const estimatedSec = useMemo(
    () =>
      parsedPreviewSentences.length > 0
        ? estimateLessonDurationSeconds(parsedPreviewSentences, 1)
        : 0,
    [parsedPreviewSentences],
  );

  const stopPreview = useCallback(() => {
    runIdRef.current += 1;
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore cancel errors.
    }
    setPreviewingId(null);
  }, []);

  useEffect(() => () => stopPreview(), [stopPreview]);

  const playScriptPreview = useCallback(
    (
      previewKey: string,
      sentences: DictationLesson['sentences'],
      profileId: VoiceProfileId,
    ) => {
      if (sentences.length === 0) return;
      if (previewingId === previewKey) {
        stopPreview();
        return;
      }
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        setFeedback({
          ok: false,
          text: 'Audio preview is unavailable in this browser. Your script can still be published.',
        });
        return;
      }

      stopPreview();
      const runId = runIdRef.current;
      const accent = resolveLessonDefaultAccent(profileId, 'en-GB', previewKey);
      const voiceMap = assignSpeakerVoices(sentences, accent, getVoicesSafe(), {
        voiceProfileId: profileId,
        lessonId: previewKey,
      });

      setPreviewingId(previewKey);

      const speakIdx = (idx: number) => {
        if (runIdRef.current !== runId) return;
        const turn = sentences[idx];
        if (!turn) {
          setPreviewingId(null);
          return;
        }
        const spkKey = (turn.speaker ?? 'Narrator').trim() || 'Narrator';
        const assignment = voiceMap.get(spkKey) ?? { voice: null, pitch: 1, rateFactor: 0.96 };
        const prosody = getTurnProsody(turn.text, assignment, 1, idx === sentences.length - 1);
        try {
          const utter = new SpeechSynthesisUtterance(turn.text);
          if (assignment.voice) {
            utter.voice = assignment.voice;
            utter.lang = assignment.voice.lang;
          } else {
            utter.lang = accent;
          }
          utter.rate = prosody.rate;
          utter.pitch = prosody.pitch;
          utter.onend = () => {
            if (runIdRef.current !== runId) return;
            if (idx + 1 >= sentences.length) {
              setPreviewingId(null);
              return;
            }
            const pause = getPauseAfterTurnMs(turn.speaker, sentences[idx + 1].speaker);
            pauseTimerRef.current = window.setTimeout(() => speakIdx(idx + 1), pause);
          };
          utter.onerror = () => {
            if (runIdRef.current !== runId) return;
            setPreviewingId(null);
          };
          window.speechSynthesis.speak(utter);
        } catch {
          setPreviewingId(null);
        }
      };

      speakIdx(0);
    },
    [previewingId, stopPreview],
  );

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    stopPreview();

    const chosenProfile: VoiceProfileId =
      voiceProfileId === 'auto'
        ? LISTENING_VOICE_PROFILES[publishedLessons.length % LISTENING_VOICE_PROFILES.length].id
        : voiceProfileId;

    const comprehension: ListeningComprehensionQuestion[] = mcqs
      .filter((m) => m.prompt.trim() && m.optA.trim() && m.optB.trim() && m.optC.trim() && m.optD.trim())
      .map((m, idx) => ({
        id: `custom-mcq-${Date.now()}-${idx + 1}`,
        prompt: m.prompt.trim(),
        options: [m.optA.trim(), m.optB.trim(), m.optC.trim(), m.optD.trim()],
        correctIndex: m.correctIndex,
        explanation: m.explanation.trim() || 'Review the matching line inside the audio transcript.',
      }));

    const result = createCustomListeningLesson({
      title,
      trackId,
      level,
      scenario,
      summary,
      rawScript,
      rawKeyPhrases,
      audioUrl,
      voiceProfileId: chosenProfile,
      comprehension,
      isAdmin: isAdminMode,
      teacherId,
      authorLabel: isAdminMode ? 'CLSL' : teacherName,
    });

    if (!result.ok) {
      playSound('error');
      setFeedback({ ok: false, text: result.error });
      return;
    }

    playSound('success');
    const profileLabel = getVoiceProfileMeta(chosenProfile)?.label ?? 'Natural Voice';
    setFeedback({
      ok: true,
      text: `Published "${result.lesson.title}" (${result.lesson.durationLabel}, ${profileLabel}). ${
        isAdminMode ? 'Visible to all students.' : 'Visible to your assigned students.'
      }`,
    });
    setTitle('');
    setScenario('');
    setSummary('');
    setAudioUrl('');
    setRawScript('');
    setRawKeyPhrases('');
    setMcqs([]);
    setRefreshTick((t) => t + 1);
  };

  return (
    <section
      aria-label="Create Listening Audio from Written Script"
      className="stack-md"
      style={{
        padding: '20px',
        borderRadius: 'var(--radius-card)',
        background: 'var(--bg-card-hover)',
        border: '1px solid var(--border-control)',
        maxWidth: '860px',
        marginBottom: '22px',
      }}
    >
      <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <span className="status-tag status-tag-passed" style={{ marginBottom: '6px' }}>
            Script to Human-Like Audio
          </span>
          <h2 style={{ margin: 0 }}>Create Listening Audio Lesson</h2>
          <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
            Paste any story, radio report, or dialogue (Name: line). CLSL automatically converts it into continuous multi-speaker audio with Comprehension, Echo Gap, Dictation Type, Shadow Read, and Transcript modes.
          </p>
        </div>
        <span className="status-tag status-tag-neutral">
          Target: 1 to 5 min (~140 to 700 words)
        </span>
      </div>

      <form onSubmit={handlePublish} data-teacher-editor="true" className="stack-sm">
        <div className="responsive-two-col">
          <div className="field-group">
            <label htmlFor="audio-lesson-title">Audio Lesson Title (Required)</label>
            <input
              id="audio-lesson-title"
              type="text"
              className="field-control"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Booking a Clinic Appointment"
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="audio-lesson-scenario">Scenario / Context</label>
            <input
              id="audio-lesson-scenario"
              type="text"
              className="field-control"
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              placeholder="e.g., Reception Phone Call"
            />
          </div>
        </div>

        <div className="responsive-two-col">
          <div className="field-group">
            <label htmlFor="audio-lesson-track">Listening Track</label>
            <select
              id="audio-lesson-track"
              className="field-control"
              value={trackId}
              onChange={(e) => setTrackId(e.target.value as DictationTrackId)}
            >
              {DICTATION_TRACKS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="audio-lesson-level">Level</label>
            <select
              id="audio-lesson-level"
              className="field-control"
              value={level}
              onChange={(e) => setLevel(e.target.value as DictationLevel)}
            >
              {DICTATION_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-group">
          <label htmlFor="audio-voice-profile">Voice Style (uses distinct voices per lesson)</label>
          <select
            id="audio-voice-profile"
            className="field-control"
            value={voiceProfileId}
            onChange={(e) => setVoiceProfileId(e.target.value as VoiceProfileId)}
          >
            <option value="auto">Auto-Rotate Unique Voice Profile Per Lesson</option>
            {LISTENING_VOICE_PROFILES.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.label} ({profile.accent})
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="audio-lesson-url">Optional Direct Free-to-Use Audio URL (.mp3 / .wav / .ogg)</label>
          <input
            id="audio-lesson-url"
            type="url"
            className="field-control"
            value={audioUrl}
            onChange={(e) => setAudioUrl(e.target.value)}
            placeholder="https://archive.org/download/.../story.mp3"
          />
          <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.78rem' }}>
            Attach only royalty-free or public-domain audio (for example: LibriVox / Internet Archive Public Domain MP3s, or locally rendered Kokoro-82M Apache-2.0 files). Leave blank to convert the script automatically into multi-speaker speech.
          </p>
        </div>

        <div className="field-group">
          <label htmlFor="audio-lesson-summary">Short Summary</label>
          <input
            id="audio-lesson-summary"
            type="text"
            className="field-control"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Brief description shown on the student lesson card."
          />
        </div>

        <div className="field-group">
          <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
            <label htmlFor="audio-lesson-script">Written Script (Required)</label>
            <span className="meta-label">
              {wordCount} words · {speakerCount || 1} {speakerCount === 1 || speakerCount === 0 ? 'speaker' : 'speakers'} · Est.{' '}
              {estimatedSec > 0 ? formatDurationLabel(estimatedSec) : '0 sec'}
            </span>
          </div>
          <textarea
            id="audio-lesson-script"
            className="field-control"
            style={{ minBlockSize: '150px' }}
            value={rawScript}
            onChange={(e) => setRawScript(e.target.value)}
            placeholder={
              'For a conversation, put each turn on its own line:\nMaya: Good morning, could I book a check-up for Friday?\nClerk: Sure, we have an opening at ten fifteen or two thirty...'
            }
            required
          />
          <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.78rem' }}>
            Conversion uses your browser&apos;s best neural/natural voices locally so it works offline without cloud API keys. Different voice profiles rotate automatically across lessons.
          </p>
        </div>

        <div className="field-group">
          <label htmlFor="audio-lesson-phrases">Optional Key Phrases (one per line: phrase - meaning)</label>
          <textarea
            id="audio-lesson-phrases"
            className="field-control"
            style={{ minBlockSize: '74px' }}
            value={rawKeyPhrases}
            onChange={(e) => setRawKeyPhrases(e.target.value)}
            placeholder={'check-up - a routine health visit\nreschedule - move an appointment to another time'}
          />
        </div>

        {/* Optional Comprehension MCQs */}
        <div className="stack-sm">
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <strong style={{ fontSize: '0.9rem' }}>
              Optional Comprehension Questions ({mcqs.length})
            </strong>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setMcqs((prev) => [...prev, emptyDraftMcq()])}
            >
              + Add Comprehension MCQ
            </button>
          </div>

          {mcqs.map((m, idx) => (
            <div
              key={m.key}
              className="stack-sm"
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-control)',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="row-between" style={{ gap: '8px' }}>
                <strong style={{ fontSize: '0.86rem' }}>Question {idx + 1}</strong>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setMcqs((prev) => prev.filter((item) => item.key !== m.key))}
                >
                  Remove
                </button>
              </div>
              <input
                type="text"
                className="field-control"
                aria-label={`Audio question ${idx + 1} prompt`}
                placeholder="Question prompt..."
                value={m.prompt}
                onChange={(e) =>
                  setMcqs((prev) =>
                    prev.map((item) => (item.key === m.key ? { ...item, prompt: e.target.value } : item)),
                  )
                }
              />
              <div className="responsive-two-col">
                <input
                  type="text"
                  className="field-control"
                  aria-label={`Audio question ${idx + 1} option A`}
                  placeholder="Option A"
                  value={m.optA}
                  onChange={(e) =>
                    setMcqs((prev) =>
                      prev.map((item) => (item.key === m.key ? { ...item, optA: e.target.value } : item)),
                    )
                  }
                />
                <input
                  type="text"
                  className="field-control"
                  aria-label={`Audio question ${idx + 1} option B`}
                  placeholder="Option B"
                  value={m.optB}
                  onChange={(e) =>
                    setMcqs((prev) =>
                      prev.map((item) => (item.key === m.key ? { ...item, optB: e.target.value } : item)),
                    )
                  }
                />
                <input
                  type="text"
                  className="field-control"
                  aria-label={`Audio question ${idx + 1} option C`}
                  placeholder="Option C"
                  value={m.optC}
                  onChange={(e) =>
                    setMcqs((prev) =>
                      prev.map((item) => (item.key === m.key ? { ...item, optC: e.target.value } : item)),
                    )
                  }
                />
                <input
                  type="text"
                  className="field-control"
                  aria-label={`Audio question ${idx + 1} option D`}
                  placeholder="Option D"
                  value={m.optD}
                  onChange={(e) =>
                    setMcqs((prev) =>
                      prev.map((item) => (item.key === m.key ? { ...item, optD: e.target.value } : item)),
                    )
                  }
                />
              </div>
              <div className="responsive-two-col">
                <select
                  className="field-control"
                  aria-label={`Audio question ${idx + 1} correct option`}
                  value={m.correctIndex}
                  onChange={(e) =>
                    setMcqs((prev) =>
                      prev.map((item) =>
                        item.key === m.key
                          ? { ...item, correctIndex: Number(e.target.value) as 0 | 1 | 2 | 3 }
                          : item,
                      ),
                    )
                  }
                >
                  <option value={0}>Correct: Option A</option>
                  <option value={1}>Correct: Option B</option>
                  <option value={2}>Correct: Option C</option>
                  <option value={3}>Correct: Option D</option>
                </select>
                <input
                  type="text"
                  className="field-control"
                  placeholder="Brief explanation (optional)"
                  value={m.explanation}
                  onChange={(e) =>
                    setMcqs((prev) =>
                      prev.map((item) =>
                        item.key === m.key ? { ...item, explanation: e.target.value } : item,
                      ),
                    )
                  }
                />
              </div>
            </div>
          ))}
        </div>

        {feedback && (
          <p role="status" className={feedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
            {feedback.text}
          </p>
        )}

        <div className="row-wrap" style={{ gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={parsedPreviewSentences.length === 0}
            onClick={() =>
              playScriptPreview('draft-preview', parsedPreviewSentences, voiceProfileId)
            }
          >
            {previewingId === 'draft-preview' ? <StopIcon size={16} /> : <SoundOnIcon size={16} />}
            <span>{previewingId === 'draft-preview' ? 'Stop Preview' : 'Preview Audio'}</span>
          </button>
          <button type="submit" className="btn btn-primary">
            Publish Audio Lesson
          </button>
        </div>
      </form>

      {publishedLessons.length > 0 && (
        <div className="stack-sm" style={{ paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
          <strong style={{ fontSize: '0.92rem' }}>
            Published Custom Audio Lessons ({publishedLessons.length})
          </strong>
          {publishedLessons.map((lesson) => {
            const voiceMeta = getVoiceProfileMeta(lesson.voiceProfileId);
            return (
              <div
                key={lesson.id}
                className="row-between"
                style={{
                  gap: '10px',
                  flexWrap: 'wrap',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-control)',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <strong style={{ fontSize: '0.9rem' }}>{lesson.title}</strong>
                  <p className="muted-copy" style={{ margin: '2px 0 0', fontSize: '0.78rem' }}>
                    {lesson.level} · {lesson.durationLabel} · {voiceMeta?.label ?? 'Natural Voice'} ·{' '}
                    {lesson.authorLabel ?? (isAdminMode ? 'CLSL' : teacherName)}
                  </p>
                </div>
                <div className="row-wrap" style={{ gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      playScriptPreview(lesson.id, lesson.sentences, lesson.voiceProfileId ?? 'auto')
                    }
                  >
                    {previewingId === lesson.id ? 'Stop' : 'Preview'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      stopPreview();
                      removeCustomListeningLesson(lesson.id);
                      setRefreshTick((t) => t + 1);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
