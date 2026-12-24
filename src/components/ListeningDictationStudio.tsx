import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DICTATION_LESSONS,
  DICTATION_TRACKS,
  getLessonsForTrack,
  getTrackMeta,
  type DictationCefr,
  type DictationLesson,
  type DictationTrackId,
} from '../data/listeningDictation';
import {
  buildEchoGapPrompt,
  buildHintSentence,
  evaluateDictation,
  evaluateEchoGaps,
  loadDictationPrefs,
  loadDictationProgress,
  recordDictationCompletion,
  saveDictationPrefs,
  type DictationAccent,
  type DictationEvalResult,
  type DictationMode,
  type DictationPrefs,
  type DictationProgressState,
  type DictationSpeed,
} from '../domain/listeningDictation';
import { playSound } from '../domain/soundFx';
import { evaluateSpeakingReadAloud } from '../domain/writingSpeaking';
import { ArrowLeftIcon, SoundOnIcon, SpeakingIcon, SkillIcon } from './Icons';

interface SpeechRecLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex?: number; results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechCtor(): (new () => SpeechRecLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const ACCENT_OPTIONS: readonly { code: DictationAccent; short: string; label: string }[] = [
  { code: 'en-US', short: 'US', label: 'US English' },
  { code: 'en-GB', short: 'UK', label: 'UK English' },
  { code: 'en-IN', short: 'IN', label: 'Indian English' },
  { code: 'en-AU', short: 'AU', label: 'Australian English' },
];

const SPEED_OPTIONS: readonly DictationSpeed[] = [0.75, 0.9, 1, 1.15];
const CEFR_FILTERS: readonly ('all' | DictationCefr)[] = ['all', 'A1-A2', 'B1-B2', 'C1-C2'];

const MODE_OPTIONS: readonly { id: DictationMode; label: string; hint: string }[] = [
  { id: 'type', label: 'Type Mode', hint: 'Listen and type the full sentence' },
  { id: 'gap', label: 'Echo Gap', hint: 'Fill in key connected-speech words' },
  { id: 'shadow', label: 'Shadow Read', hint: 'Listen and echo the sentence aloud' },
];

function findVoice(accent: DictationAccent): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    const norm = accent.toLowerCase();
    const exact = voices.find((v) => v.lang.toLowerCase() === norm);
    if (exact) return exact;
    const prefix = norm.split('-')[0];
    return voices.find((v) => v.lang.toLowerCase().startsWith(`${prefix}-`)) ?? null;
  } catch {
    return null;
  }
}

export interface ListeningDictationStudioProps {
  studentKey: string;
  videoQuestionCount: number;
  searchQuery?: string;
  onStartVideoMcq: () => void;
}

export function ListeningDictationStudio({
  studentKey,
  videoQuestionCount,
  searchQuery = '',
  onStartVideoMcq,
}: ListeningDictationStudioProps) {
  const [progress, setProgress] = useState<DictationProgressState>(() =>
    loadDictationProgress(studentKey),
  );
  const [prefs, setPrefs] = useState<DictationPrefs>(() => loadDictationPrefs());
  const [cefrFilter, setCefrFilter] = useState<'all' | DictationCefr>('all');
  const [selectedTrackId, setSelectedTrackId] = useState<DictationTrackId | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [lessonFinished, setLessonFinished] = useState(false);

  // Per-sentence interactive state
  const [typedInput, setTypedInput] = useState('');
  const [revealedHintWords, setRevealedHintWords] = useState(0);
  const [revealedFull, setRevealedFull] = useState(false);
  const [typeResult, setTypeResult] = useState<DictationEvalResult | null>(null);

  const [gapInputs, setGapInputs] = useState<string[]>([]);
  const [gapResult, setGapResult] = useState<ReturnType<typeof evaluateEchoGaps> | null>(null);

  const [shadowTranscript, setShadowTranscript] = useState('');
  const [shadowSubmitted, setShadowSubmitted] = useState(false);
  const [isMicListening, setIsMicListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [sessionScores, setSessionScores] = useState<Record<string, number>>({});

  const recRef = useRef<SpeechRecLike | null>(null);
  const shadowStartRef = useRef<number>(Date.now());
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setProgress(loadDictationProgress(studentKey));
  }, [studentKey]);

  const updatePrefs = useCallback((patch: Partial<DictationPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveDictationPrefs(next);
      return next;
    });
  }, []);

  const activeLesson: DictationLesson | null = useMemo(
    () => (activeLessonId ? DICTATION_LESSONS.find((l) => l.id === activeLessonId) ?? null : null),
    [activeLessonId],
  );
  const activeSentence = activeLesson ? activeLesson.sentences[sentenceIdx] ?? null : null;

  const echoGapData = useMemo(
    () =>
      activeSentence
        ? buildEchoGapPrompt(activeSentence.text, activeSentence.focusWords)
        : { parts: [], answers: [] },
    [activeSentence],
  );

  const stopAudio = useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore synthesis cancel errors.
    }
    setIsPlayingAudio(false);
  }, []);

  const stopMic = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      // Ignore mic stop errors.
    }
    recRef.current = null;
    setIsMicListening(false);
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
      stopMic();
    };
  }, [stopAudio, stopMic]);

  const resetSentenceInputs = useCallback(() => {
    stopMic();
    setTypedInput('');
    setRevealedHintWords(0);
    setRevealedFull(false);
    setTypeResult(null);
    setGapInputs([]);
    setGapResult(null);
    setShadowTranscript('');
    setShadowSubmitted(false);
    setPasteNotice(null);
    setSpeechNotice(null);
  }, [stopMic]);

  const playSentenceAudio = useCallback(
    (overrideRate?: number) => {
      if (!activeSentence) return;
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        setSpeechNotice(
          'Audio playback is unavailable in this browser. Use Hint or Reveal to practice the sentence text.',
        );
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(activeSentence.text);
        const voice = findVoice(prefs.accent);
        if (voice) {
          utter.voice = voice;
          utter.lang = voice.lang;
        } else {
          utter.lang = prefs.accent;
        }
        utter.rate = overrideRate ?? prefs.speed;
        utter.onstart = () => setIsPlayingAudio(true);
        utter.onend = () => setIsPlayingAudio(false);
        utter.onerror = () => setIsPlayingAudio(false);
        setSpeechNotice(null);
        setIsPlayingAudio(true);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsPlayingAudio(false);
        setSpeechNotice('Could not play audio clip. Try clicking Play again.');
      }
    },
    [activeSentence, prefs.accent, prefs.speed],
  );

  // Auto-play on sentence change when enabled
  useEffect(() => {
    if (activeLesson && activeSentence && !lessonFinished && prefs.autoPlay) {
      const id = window.setTimeout(() => playSentenceAudio(), 120);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [activeLesson, activeSentence, lessonFinished, prefs.autoPlay, playSentenceAudio]);

  // Keyboard shortcut: Alt+R to replay audio inside lesson player
  useEffect(() => {
    if (!activeLesson || lessonFinished) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && (event.key === 'r' || event.key === 'R')) {
        event.preventDefault();
        playSentenceAudio();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeLesson, lessonFinished, playSentenceAudio]);

  const recordSentenceResult = useCallback(
    (accuracyPercent: number, wordsDecoded: number) => {
      if (!activeLesson || !activeSentence) return;
      const next = recordDictationCompletion(studentKey, {
        sentenceId: activeSentence.id,
        lessonId: activeLesson.id,
        lessonSentenceIds: activeLesson.sentences.map((s) => s.id),
        accuracyPercent,
        wordsDecoded,
      });
      setProgress(next);
      setSessionScores((prev) => ({
        ...prev,
        [activeSentence.id]: Math.max(prev[activeSentence.id] ?? 0, accuracyPercent),
      }));
    },
    [activeLesson, activeSentence, studentKey],
  );

  const handleCheckType = () => {
    if (!activeSentence) return;
    const result = evaluateDictation(activeSentence.text, typedInput);
    setTypeResult(result);
    if (result.accuracyPercent >= 80) {
      playSound('success');
    } else {
      playSound('error');
    }
    recordSentenceResult(result.accuracyPercent, result.matchedCount);
  };

  const handleRevealNextWord = () => {
    if (!activeSentence) return;
    const wordCount = activeSentence.text.trim().split(/\s+/).filter(Boolean).length;
    setRevealedHintWords((prev) => Math.min(wordCount, prev + 1));
    playSound('click');
  };

  const handleRevealFullSentence = () => {
    if (!activeSentence) return;
    setRevealedFull(true);
    setTypedInput(activeSentence.text);
    const wordCount = activeSentence.text.trim().split(/\s+/).filter(Boolean).length;
    setRevealedHintWords(wordCount);
    playSound('click');
  };

  const handleCheckGaps = () => {
    if (!activeSentence) return;
    const result = evaluateEchoGaps(echoGapData.answers, gapInputs);
    setGapResult(result);
    if (result.allCorrect) {
      playSound('success');
    } else {
      playSound('error');
    }
    recordSentenceResult(result.accuracyPercent, result.correctCount);
  };

  const handleRevealGaps = () => {
    setGapInputs([...echoGapData.answers]);
    setRevealedFull(true);
    playSound('click');
  };

  const handleToggleShadowMic = () => {
    if (isMicListening) {
      stopMic();
      return;
    }
    const SpeechCtor = getSpeechCtor();
    if (!SpeechCtor) {
      setSpeechNotice(
        'Live microphone recognition is unavailable in this browser. Type what you heard and click Score Echo.',
      );
      return;
    }
    try {
      stopMic();
      const rec = new SpeechCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = prefs.accent;
      shadowStartRef.current = Date.now();
      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          combined += ` ${event.results[i]?.[0]?.transcript ?? ''}`;
        }
        setShadowTranscript(combined.trim());
      };
      rec.onerror = () => {
        setIsMicListening(false);
        setSpeechNotice('Microphone blocked or unavailable. You can type your response below.');
      };
      rec.onend = () => {
        setIsMicListening(false);
      };
      rec.start();
      recRef.current = rec;
      setIsMicListening(true);
      setSpeechNotice(null);
      playSound('start');
    } catch {
      setIsMicListening(false);
      setSpeechNotice('Could not start microphone. Type what you heard below instead.');
    }
  };

  const shadowEval = useMemo(() => {
    if (!activeSentence || !shadowSubmitted || !shadowTranscript.trim()) return null;
    const elapsed = Math.max(1000, Date.now() - shadowStartRef.current);
    return evaluateSpeakingReadAloud(activeSentence.text, shadowTranscript, elapsed);
  }, [activeSentence, shadowSubmitted, shadowTranscript]);

  const handleScoreShadow = () => {
    if (!activeSentence || !shadowTranscript.trim()) return;
    stopMic();
    setShadowSubmitted(true);
    const elapsed = Math.max(1000, Date.now() - shadowStartRef.current);
    const res = evaluateSpeakingReadAloud(activeSentence.text, shadowTranscript, elapsed);
    const score = res.accuracyPercent ?? 0;
    playSound(score >= 80 ? 'success' : 'error');
    recordSentenceResult(score, res.matchedWordCount ?? 0);
  };

  const openLesson = (lesson: DictationLesson) => {
    playSound('start');
    stopAudio();
    resetSentenceInputs();
    setActiveLessonId(lesson.id);
    setSelectedTrackId(lesson.trackId);
    setSentenceIdx(0);
    setLessonFinished(false);
    setSessionScores({});
  };

  const handleNextSentence = () => {
    if (!activeLesson) return;
    stopAudio();
    if (sentenceIdx + 1 >= activeLesson.sentences.length) {
      setLessonFinished(true);
      playSound('success');
      return;
    }
    resetSentenceInputs();
    setSentenceIdx((prev) => prev + 1);
    playSound('click');
    window.setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handlePasteGuard = (event: React.ClipboardEvent) => {
    event.preventDefault();
    setPasteNotice('Paste is disabled for Echo Dictation so your ear does the work.');
    playSound('error');
  };

  const completedSet = useMemo(
    () => new Set(progress.completedSentenceIds),
    [progress.completedSentenceIds],
  );
  const completedLessonSet = useMemo(
    () => new Set(progress.completedLessonIds),
    [progress.completedLessonIds],
  );

  const avgAccuracy = useMemo(() => {
    const values = Object.values(progress.bestAccuracyBySentence);
    if (values.length === 0) return null;
    return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
  }, [progress.bestAccuracyBySentence]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // ---- ACTIVE LESSON PLAYER ----
  if (activeLesson && activeSentence) {
    const track = getTrackMeta(activeLesson.trackId);
    const hintSlots = buildHintSentence(activeSentence.text, revealedHintWords);
    const showEarNote = Boolean(typeResult || gapResult || shadowSubmitted || revealedFull);
    const lessonAverage =
      activeLesson.sentences.length > 0
        ? Math.round(
            activeLesson.sentences.reduce((sum, s) => sum + (sessionScores[s.id] ?? 0), 0) /
              activeLesson.sentences.length,
          )
        : 0;

    if (lessonFinished) {
      return (
        <section className="panel-card stack-md" aria-label="Echo lesson summary">
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <span className="status-tag status-tag-passed">Lesson Complete</span>
              <h2 style={{ fontSize: '1.45rem', margin: '6px 0 0' }}>{activeLesson.title}</h2>
              <p className="muted-copy" style={{ fontSize: '0.88rem', marginTop: '4px' }}>
                {track.label} · {activeLesson.cefr} · Session Avg: {lessonAverage}% · Daily Echo Streak: {progress.streakDays}d
              </p>
            </div>
            <div className="row-wrap" style={{ gap: '8px' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openLesson(activeLesson)}>
                Repeat Lesson
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  stopAudio();
                  stopMic();
                  setActiveLessonId(null);
                  setLessonFinished(false);
                }}
              >
                <ArrowLeftIcon size={16} />
                <span>Back to {track.label}</span>
              </button>
            </div>
          </div>

          <div className="stack-sm">
            {activeLesson.sentences.map((s, idx) => {
              const best = sessionScores[s.id] ?? progress.bestAccuracyBySentence[s.id] ?? 0;
              return (
                <div
                  key={s.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-control)',
                    background: 'var(--bg-pill)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.9rem' }}>
                      #{idx + 1}: {s.text}
                    </strong>
                    <span className={`status-tag ${best >= 80 ? 'status-tag-passed' : 'status-tag-blocked'}`}>
                      {best}%
                    </span>
                  </div>
                  <p className="muted-copy" style={{ fontSize: '0.82rem', margin: '4px 0 0' }}>
                    Ear Note: {s.earNote}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    return (
      <section className="panel-card stack-md" aria-label={`Echo Dictation player: ${activeLesson.title}`}>
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="row-wrap" style={{ gap: '8px', marginBottom: '4px' }}>
              <span className="status-tag status-tag-passed">{track.label}</span>
              <span className="status-tag status-tag-neutral">{activeLesson.cefr}</span>
              <span className="meta-label">
                Sentence {sentenceIdx + 1} of {activeLesson.sentences.length}
              </span>
            </div>
            <h2 style={{ fontSize: '1.35rem', margin: 0 }}>{activeLesson.title}</h2>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              stopAudio();
              stopMic();
              setActiveLessonId(null);
            }}
          >
            <ArrowLeftIcon size={16} />
            <span>Back to {track.label}</span>
          </button>
        </div>

        {/* Sentence stepper pills */}
        <div className="row-wrap" style={{ gap: '6px' }} role="navigation" aria-label="Lesson sentences">
          {activeLesson.sentences.map((s, idx) => {
            const isCurrent = idx === sentenceIdx;
            const isMastered = completedSet.has(s.id);
            return (
              <button
                key={s.id}
                type="button"
                className="btn btn-sm"
                aria-current={isCurrent ? 'step' : undefined}
                style={{
                  background: isCurrent
                    ? 'var(--accent-lime)'
                    : isMastered
                      ? 'var(--accent-lime-soft)'
                      : 'var(--bg-pill)',
                  color: isCurrent
                    ? 'var(--text-on-accent)'
                    : isMastered
                      ? 'var(--accent-lime-text)'
                      : 'var(--text-primary)',
                  border: `1px solid ${
                    isCurrent || isMastered ? 'var(--accent-lime)' : 'var(--border-subtle)'
                  }`,
                }}
                onClick={() => {
                  stopAudio();
                  resetSentenceInputs();
                  setSentenceIdx(idx);
                }}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Unique CLSL 3-mode switcher */}
        <div className="row-wrap" style={{ gap: '8px' }} role="tablist" aria-label="Echo listening mode">
          {MODE_OPTIONS.map((m) => {
            const active = prefs.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                title={m.hint}
                onClick={() => {
                  playSound('select');
                  updatePrefs({ mode: m.id });
                  resetSentenceInputs();
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Audio control strip */}
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 'var(--radius-tile)',
            background: 'var(--bg-pill)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '10px',
            justifyContent: 'space-between',
          }}
        >
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => playSentenceAudio()}
            >
              <SoundOnIcon size={16} />
              <span>{isPlayingAudio ? 'Replay Clip' : 'Play Clip'}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => playSentenceAudio(0.7)}
            >
              Slow 0.7x
            </button>
          </div>

          <div className="row-wrap" style={{ gap: '8px' }}>
            <div className="row-wrap" style={{ gap: '4px' }} role="group" aria-label="Playback speed">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className="btn btn-sm"
                  aria-pressed={prefs.speed === spd}
                  style={{
                    padding: '4px 9px',
                    background: prefs.speed === spd ? 'var(--accent-lime-soft)' : 'transparent',
                    color: prefs.speed === spd ? 'var(--accent-lime-text)' : 'var(--text-muted)',
                    border: `1px solid ${prefs.speed === spd ? 'var(--accent-lime)' : 'var(--border-subtle)'}`,
                  }}
                  onClick={() => updatePrefs({ speed: spd })}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <label className="visually-hidden" htmlFor="echo-accent-select">
              Select speaker accent
            </label>
            <select
              id="echo-accent-select"
              className="field-control"
              style={{ width: 'auto', minHeight: '34px', padding: '4px 10px', fontSize: '0.84rem' }}
              value={prefs.accent}
              onChange={(e) => updatePrefs({ accent: e.target.value as DictationAccent })}
            >
              {ACCENT_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.short} · {opt.label}
                </option>
              ))}
            </select>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.82rem',
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={prefs.autoPlay}
                onChange={(e) => updatePrefs({ autoPlay: e.target.checked })}
              />
              Auto-play
            </label>
            <span className="status-tag status-tag-passed">UK &amp; US Accepted</span>
          </div>
        </div>

        <p className="muted-copy" style={{ fontSize: '0.8rem', margin: 0 }}>
          {activeSentence.speaker ? `Speaker: ${activeSentence.speaker} · ` : ''}
          Shortcut: Alt+R to replay clip
        </p>

        {speechNotice && (
          <p role="status" className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
            {speechNotice}
          </p>
        )}

        {/* TYPE MODE */}
        {prefs.mode === 'type' && (
          <div className="stack-sm">
            <div
              aria-label="Word slot hints"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
                padding: '12px 14px',
                borderRadius: 'var(--radius-control)',
                border: '1px solid var(--border-subtle)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.94rem',
                color: 'var(--text-muted)',
              }}
            >
              {hintSlots.map((slot, idx) => (
                <span
                  key={`${activeSentence.id}-slot-${idx}`}
                  style={{
                    color: idx < revealedHintWords ? 'var(--accent-lime-text)' : 'var(--text-muted)',
                  }}
                >
                  {slot}
                </span>
              ))}
            </div>

            <div className="field-group">
              <label htmlFor="echo-dictation-input">Type exactly what you hear</label>
              <textarea
                ref={inputRef}
                id="echo-dictation-input"
                className="field-control"
                style={{ minBlockSize: '92px' }}
                value={typedInput}
                onPaste={handlePasteGuard}
                onChange={(e) => {
                  setTypedInput(e.target.value);
                  if (pasteNotice) setPasteNotice(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (typeResult?.exactMatch) {
                      handleNextSentence();
                    } else if (typedInput.trim()) {
                      handleCheckType();
                    }
                  }
                }}
                placeholder="Click Play Clip above, then type the sentence here..."
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            {pasteNotice && (
              <p role="alert" className="alert-inline-error">
                {pasteNotice}
              </p>
            )}

            <div className="row-wrap" style={{ gap: '8px', justifyContent: 'space-between' }}>
              <div className="row-wrap" style={{ gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!typedInput.trim()}
                  onClick={handleCheckType}
                >
                  Check Answer
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleRevealNextWord}>
                  Hint (Next Word)
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleRevealFullSentence}>
                  Reveal Sentence
                </button>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleNextSentence}>
                {sentenceIdx + 1 >= activeLesson.sentences.length ? 'Finish Lesson' : 'Next Sentence'}
              </button>
            </div>

            {typeResult && (
              <div
                role="status"
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-control)',
                  background: typeResult.exactMatch ? 'var(--accent-lime-soft)' : 'var(--accent-orange-soft)',
                  border: `1px solid ${typeResult.exactMatch ? 'var(--accent-lime)' : 'var(--accent-orange)'}`,
                }}
              >
                <div className="row-between" style={{ marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                  <strong>
                    {typeResult.exactMatch
                      ? 'Exact match! Great ear.'
                      : `${typeResult.matchedCount}/${typeResult.totalWords} words matched (${typeResult.accuracyPercent}%)`}
                  </strong>
                  <span className="meta-label">
                    {typeResult.accuracyPercent >= 80 ? 'Passed (80%+)' : 'Try again or check Ear Note'}
                  </span>
                </div>
                <div className="row-wrap" style={{ gap: '6px' }}>
                  {typeResult.diff.map((d, idx) => (
                    <span
                      key={`${d.expected}-${idx}`}
                      className="status-tag"
                      style={{
                        background:
                          d.status === 'match' ? 'var(--accent-lime-soft)' : 'var(--accent-orange-soft)',
                        color:
                          d.status === 'match' ? 'var(--accent-lime-text)' : 'var(--accent-orange-text)',
                        border: `1px solid ${
                          d.status === 'match' ? 'var(--accent-lime)' : 'var(--accent-orange)'
                        }`,
                      }}
                    >
                      {d.status === 'match'
                        ? d.expected
                        : d.status === 'missing'
                          ? `[${d.expected}]`
                          : `${d.actual} -> ${d.expected}`}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ECHO GAP MODE */}
        {prefs.mode === 'gap' && (
          <div className="stack-sm">
            <div
              aria-label="Echo Gap sentence blanks"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '8px',
                padding: '18px 16px',
                borderRadius: 'var(--radius-control)',
                border: '1px solid var(--border-subtle)',
                fontSize: '1.05rem',
                lineHeight: 1.8,
              }}
            >
              {echoGapData.parts.map((part, idx) => {
                if (part.kind === 'text') {
                  return <span key={`txt-${idx}`}>{part.value}</span>;
                }
                const gIdx = part.gapIndex ?? 0;
                const val = gapInputs[gIdx] ?? '';
                const isChecked = gapResult !== null;
                const isRight = isChecked ? gapResult.results[gIdx] : null;
                return (
                  <input
                    key={`gap-${gIdx}`}
                    type="text"
                    aria-label={`Missing word ${gIdx + 1}`}
                    value={val}
                    onPaste={handlePasteGuard}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setGapInputs((prev) => {
                        const copy = [...prev];
                        copy[gIdx] = nextVal;
                        return copy;
                      });
                    }}
                    placeholder={`(${part.value.length})`}
                    autoComplete="off"
                    spellCheck={false}
                    style={{
                      width: `${Math.max(6, part.value.length + 2)}ch`,
                      padding: '4px 8px',
                      borderRadius: 'var(--radius-control)',
                      background: 'var(--bg-pill)',
                      color: 'var(--text-primary)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.94rem',
                      border: `1px solid ${
                        isRight === true
                          ? 'var(--accent-lime)'
                          : isRight === false
                            ? 'var(--accent-orange)'
                            : 'var(--border-control)'
                      }`,
                    }}
                  />
                );
              })}
            </div>

            {pasteNotice && (
              <p role="alert" className="alert-inline-error">
                {pasteNotice}
              </p>
            )}

            <div className="row-wrap" style={{ gap: '8px', justifyContent: 'space-between' }}>
              <div className="row-wrap" style={{ gap: '8px' }}>
                <button type="button" className="btn btn-primary" onClick={handleCheckGaps}>
                  Check Gaps
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleRevealGaps}>
                  Reveal Gaps
                </button>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleNextSentence}>
                {sentenceIdx + 1 >= activeLesson.sentences.length ? 'Finish Lesson' : 'Next Sentence'}
              </button>
            </div>

            {gapResult && (
              <p
                role="status"
                className={gapResult.allCorrect ? 'alert-inline-pass' : 'alert-inline-error'}
              >
                {gapResult.allCorrect
                  ? `All ${gapResult.correctCount} focus words correct (100%).`
                  : `${gapResult.correctCount}/${echoGapData.answers.length} focus words matched (${gapResult.accuracyPercent}%).`}
              </p>
            )}
          </div>
        )}

        {/* SHADOW READ MODE */}
        {prefs.mode === 'shadow' && (
          <div className="stack-sm">
            <div className="row-wrap" style={{ gap: '8px' }}>
              <button
                type="button"
                className={isMicListening ? 'btn btn-mistake' : 'btn btn-primary'}
                onClick={handleToggleShadowMic}
              >
                <SpeakingIcon size={16} />
                <span>{isMicListening ? 'Stop Listening' : 'Speak Sentence'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setRevealedFull((v) => !v)}
              >
                {revealedFull ? 'Hide Script' : 'Show Script'}
              </button>
            </div>

            {revealedFull && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-control)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-pill)',
                  fontSize: '0.96rem',
                }}
              >
                {activeSentence.text}
              </div>
            )}

            <div className="field-group">
              <label htmlFor="echo-shadow-input">Your spoken echo (or type fallback)</label>
              <textarea
                id="echo-shadow-input"
                className="field-control"
                style={{ minBlockSize: '84px' }}
                value={shadowTranscript}
                onPaste={handlePasteGuard}
                onChange={(e) => setShadowTranscript(e.target.value)}
                placeholder="Click Speak Sentence above and repeat what you heard..."
              />
            </div>

            <div className="row-wrap" style={{ gap: '8px', justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!shadowTranscript.trim()}
                onClick={handleScoreShadow}
              >
                Score Echo
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleNextSentence}>
                {sentenceIdx + 1 >= activeLesson.sentences.length ? 'Finish Lesson' : 'Next Sentence'}
              </button>
            </div>

            {shadowEval && (
              <div
                role="status"
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-control)',
                  background:
                    (shadowEval.accuracyPercent ?? 0) >= 80
                      ? 'var(--accent-lime-soft)'
                      : 'var(--accent-orange-soft)',
                  border: `1px solid ${
                    (shadowEval.accuracyPercent ?? 0) >= 80
                      ? 'var(--accent-lime)'
                      : 'var(--accent-orange)'
                  }`,
                }}
              >
                <strong>
                  Echo Accuracy: {shadowEval.accuracyPercent ?? 0}% · Fluency:{' '}
                  {shadowEval.fluencyScore ?? 0}% · Clarity: {shadowEval.clarityScore ?? 0}%
                </strong>
              </div>
            )}
          </div>
        )}

        {/* Unique CLSL Ear Note Coach */}
        {showEarNote && (
          <div
            aria-label="CLSL Ear Note"
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--radius-control)',
              background: 'var(--bg-pill)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
              <strong style={{ fontSize: '0.88rem', color: 'var(--accent-lime-text)' }}>
                CLSL Ear Note
              </strong>
              <span className="status-tag status-tag-neutral">{activeSentence.ipaFocus}</span>
            </div>
            <p className="muted-copy" style={{ fontSize: '0.85rem', margin: 0 }}>
              {activeSentence.earNote}
            </p>
          </div>
        )}
      </section>
    );
  }

  // ---- TRACK LESSON LIST ----
  if (selectedTrackId) {
    const track = getTrackMeta(selectedTrackId);
    const trackLessons = getLessonsForTrack(selectedTrackId).filter((l) => {
      if (cefrFilter !== 'all' && l.cefr !== cefrFilter) return false;
      if (!normalizedQuery) return true;
      return `${l.title} ${l.summary} ${l.cefr}`.toLowerCase().includes(normalizedQuery);
    });

    return (
      <section className="panel-card stack-md" aria-label={`${track.label} dictation lessons`}>
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span className="status-tag status-tag-passed" style={{ marginBottom: '6px' }}>
              {track.badge}
            </span>
            <h2 style={{ fontSize: '1.35rem', margin: 0 }}>{track.label}</h2>
            <p className="muted-copy" style={{ fontSize: '0.85rem', marginTop: '4px' }}>
              {track.tagline}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              playSound('click');
              setSelectedTrackId(null);
            }}
          >
            <ArrowLeftIcon size={16} />
            <span>All Listening Tracks</span>
          </button>
        </div>

        {trackLessons.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Lessons Match Current Filter</h3>
            <p className="muted-copy">Switch CEFR level back to All Levels to view every lesson.</p>
          </div>
        ) : (
          <div className="skills-grid">
            {trackLessons.map((lesson) => {
              const doneCount = lesson.sentences.filter((s) => completedSet.has(s.id)).length;
              const pct = Math.round((doneCount / lesson.sentences.length) * 100);
              const done = completedLessonSet.has(lesson.id);
              return (
                <article key={lesson.id} className="skill-card">
                  <div className="skill-card-head">
                    <div className="skill-identity">
                      <div className="skill-icon-box">
                        <SoundOnIcon size={18} />
                      </div>
                      <div>
                        <h3 style={{ fontSize: '1.04rem', margin: 0 }}>{lesson.title}</h3>
                        <span className="skill-format-tag">
                          {lesson.cefr} · {lesson.sentences.length} sentences · {lesson.durationLabel}
                        </span>
                      </div>
                    </div>
                    <span className={`status-tag ${done ? 'status-tag-passed' : 'status-tag-neutral'}`}>
                      {pct}%
                    </span>
                  </div>
                  <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                    {lesson.summary}
                  </p>
                  <progress
                    className="skill-progress-bar"
                    value={pct}
                    max={100}
                    aria-label={`${lesson.title} completion ${pct}%`}
                  />
                  <div style={{ marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openLesson(lesson)}
                    >
                      {doneCount > 0 && doneCount < lesson.sentences.length ? 'Continue Lesson' : 'Start Lesson'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  // ---- TRACK HUB ----
  const visibleTracks = DICTATION_TRACKS.filter((track) => {
    if (cefrFilter !== 'all' && !track.levels.includes(cefrFilter)) return false;
    if (!normalizedQuery) return true;
    return `${track.label} ${track.tagline} ${track.badge}`.toLowerCase().includes(normalizedQuery);
  });

  return (
    <section className="panel-card stack-md" aria-labelledby="echo-studio-heading">
      <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span className="status-tag status-tag-passed" style={{ marginBottom: '6px' }}>
            CLSL Echo Studio · Type, Gap-Fill &amp; Shadow
          </span>
          <h2 id="echo-studio-heading" style={{ fontSize: '1.35rem', margin: 0 }}>
            Active Dictation Tracks
          </h2>
          <p className="muted-copy" style={{ fontSize: '0.85rem', marginTop: '4px' }}>
            Listen sentence by sentence, type or fill key words, shadow-read aloud, and unlock Ear Notes for connected speech.
          </p>
        </div>
        <div className="row-wrap" style={{ gap: '6px' }}>
          <span className="status-tag status-tag-neutral">Streak: {progress.streakDays}d</span>
          <span className="status-tag status-tag-neutral">
            Decoded: {progress.completedSentenceIds.length}/{DICTATION_LESSONS.reduce((s, l) => s + l.sentences.length, 0)}
          </span>
          <span className="status-tag status-tag-neutral">
            Avg: {avgAccuracy !== null ? `${avgAccuracy}%` : '--'}
          </span>
        </div>
      </div>

      {/* CEFR Level Filter */}
      <div className="row-wrap" style={{ gap: '6px' }} role="group" aria-label="Filter listening tracks by CEFR level">
        {CEFR_FILTERS.map((lvl) => {
          const active = cefrFilter === lvl;
          return (
            <button
              key={lvl}
              type="button"
              aria-pressed={active}
              className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                playSound('select');
                setCefrFilter(lvl);
              }}
            >
              {lvl === 'all' ? 'All Levels' : lvl}
            </button>
          );
        })}
      </div>

      <div className="skills-grid">
        {visibleTracks.map((track) => {
          const lessons = getLessonsForTrack(track.id);
          const allSentences = lessons.flatMap((l) => l.sentences);
          const doneCount = allSentences.filter((s) => completedSet.has(s.id)).length;
          const pct = allSentences.length > 0 ? Math.round((doneCount / allSentences.length) * 100) : 0;
          return (
            <article key={track.id} className="skill-card">
              <div className="skill-card-head">
                <div className="skill-identity">
                  <div className="skill-icon-box">
                    <SoundOnIcon size={18} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.04rem', margin: 0 }}>{track.label}</h3>
                    <span className="skill-format-tag">
                      {lessons.length} Lessons · {track.levels.join(' / ')}
                    </span>
                  </div>
                </div>
                <div className="skill-level-readout">
                  <span className="level-fraction">{pct}%</span>
                  <span className="level-tier-label">
                    {doneCount}/{allSentences.length}
                  </span>
                </div>
              </div>
              <progress
                className="skill-progress-bar"
                value={pct}
                max={100}
                aria-label={`${track.label} completion ${pct}%`}
              />
              <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                {track.tagline}
              </p>
              <div style={{ marginTop: 'auto' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    playSound('click');
                    setSelectedTrackId(track.id);
                  }}
                >
                  Open {track.label}
                </button>
              </div>
            </article>
          );
        })}

        {/* Unified YouTube Video MCQ Track */}
        <article className="skill-card">
          <div className="skill-card-head">
            <div className="skill-identity">
              <div className="skill-icon-box">
                <SkillIcon skill="listening" size={18} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.04rem', margin: 0 }}>Video MCQ Lessons</h3>
                <span className="skill-format-tag">
                  YouTube · {videoQuestionCount} Questions
                </span>
              </div>
            </div>
            <span className="status-tag status-tag-passed">Interactive</span>
          </div>
          <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
            Inline BBC Learning English, TED-Ed, and teacher-assigned YouTube lessons with MCQ comprehension checks.
          </p>
          <div style={{ marginTop: 'auto' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={videoQuestionCount === 0}
              onClick={() => {
                playSound('start');
                onStartVideoMcq();
              }}
            >
              Start Video Lessons
            </button>
          </div>
        </article>
      </div>
    </section>
  );
}
