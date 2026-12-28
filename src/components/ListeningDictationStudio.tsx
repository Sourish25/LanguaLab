import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DICTATION_LESSONS,
  DICTATION_LEVELS,
  DICTATION_TRACKS,
  getTrackMeta,
  getVoiceProfileMeta,
  type DictationLesson,
  type DictationLevel,
  type DictationTrackId,
} from '../data/listeningDictation';
import { getVisibleCustomListeningLessons } from '../domain/customListeningLessons';
import {
  assignSpeakerVoices,
  estimateLessonDurationSeconds,
  estimateTurnDurationSeconds,
  formatPlaybackTime,
  getPauseAfterTurnMs,
  getTurnProsody,
  resolveLessonDefaultAccent,
} from '../domain/listeningAudio';
import {
  buildEchoGapPrompt,
  buildHintSentence,
  evaluateComprehensionAnswers,
  evaluateDictation,
  evaluateEchoGaps,
  getNextPlaybackSpeed,
  loadDictationPrefs,
  loadDictationProgress,
  recordFullLessonCompletion,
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
import { ArrowLeftIcon, SkillIcon, SoundOnIcon, SpeakingIcon } from './Icons';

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

const LEVEL_FILTERS: readonly ('all' | DictationLevel)[] = ['all', ...DICTATION_LEVELS];
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const MODE_OPTIONS: readonly { id: DictationMode; label: string; hint: string }[] = [
  { id: 'quiz', label: 'Comprehension', hint: 'Answer questions about the full audio' },
  { id: 'gap', label: 'Echo Gap', hint: 'Fill in key words across the whole audio' },
  { id: 'type', label: 'Dictation Type', hint: 'Type the full passage you hear' },
  { id: 'shadow', label: 'Shadow Read', hint: 'Repeat the full passage aloud' },
];

type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'ended';

function getBrowserVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

function getFullLessonText(lesson: DictationLesson): string {
  return lesson.sentences.map((s) => s.text).join(' ');
}

function countLessonSpeakers(lesson: DictationLesson): number {
  const unique = new Set(lesson.sentences.map((s) => (s.speaker ?? 'Narrator').trim() || 'Narrator'));
  return unique.size;
}

export interface ListeningDictationStudioProps {
  studentKey: string;
  studentTeacherId?: string;
  videoQuestionCount: number;
  searchQuery?: string;
  onStartVideoMcq: () => void;
}

export function ListeningDictationStudio({
  studentKey,
  studentTeacherId,
  videoQuestionCount,
  searchQuery = '',
  onStartVideoMcq,
}: ListeningDictationStudioProps) {
  const allLessons = useMemo(
    () => [
      ...getVisibleCustomListeningLessons({ assignedTeacherId: studentTeacherId }),
      ...DICTATION_LESSONS,
    ],
    [studentTeacherId],
  );
  const [progress, setProgress] = useState<DictationProgressState>(() =>
    loadDictationProgress(studentKey),
  );
  const [prefs, setPrefs] = useState<DictationPrefs>(() => loadDictationPrefs());
  const [accentOverride, setAccentOverride] = useState<DictationAccent | null>(null);
  const [levelFilter, setLevelFilter] = useState<'all' | DictationLevel>('all');
  const [selectedTrackId, setSelectedTrackId] = useState<DictationTrackId | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);

  // Full-audio continuous playback state
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getBrowserVoices(),
  );
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [activeTurnIdx, setActiveTurnIdx] = useState(0);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  // Lesson task UI state
  const [showWarmup, setShowWarmup] = useState(true);
  const [showTranscript, setShowTranscript] = useState(false);

  // Comprehension Quiz state
  const [quizSelections, setQuizSelections] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Full-passage Dictation Type state
  const [typedInput, setTypedInput] = useState('');
  const [revealedHintWords, setRevealedHintWords] = useState(0);
  const [revealedFullType, setRevealedFullType] = useState(false);
  const [typeResult, setTypeResult] = useState<DictationEvalResult | null>(null);

  // Full-passage Echo Gap state
  const [gapInputs, setGapInputs] = useState<string[]>([]);
  const [gapResult, setGapResult] = useState<ReturnType<typeof evaluateEchoGaps> | null>(null);

  // Full-passage Shadow Read state
  const [shadowTranscript, setShadowTranscript] = useState('');
  const [shadowSubmitted, setShadowSubmitted] = useState(false);
  const [showShadowScript, setShowShadowScript] = useState(false);
  const [isMicListening, setIsMicListening] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const recRef = useRef<SpeechRecLike | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const shadowStartRef = useRef<number>(Date.now());
  const playbackRunIdRef = useRef(0);
  const pauseTimerRef = useRef<number | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const activeTurnIdxRef = useRef(0);
  const playbackStatusRef = useRef<PlaybackStatus>('idle');
  const [studioDurationSec, setStudioDurationSec] = useState<number>(0);
  const [audioErrorUrl, setAudioErrorUrl] = useState<string | null>(null);

  useEffect(() => {
    playbackStatusRef.current = playbackStatus;
  }, [playbackStatus]);

  useEffect(() => {
    setProgress(loadDictationProgress(studentKey));
  }, [studentKey]);

  // Keep voice list updated when browsers load neural/online voices asynchronously.
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
    const synth = window.speechSynthesis;
    const refreshVoices = () => setAvailableVoices(getBrowserVoices());
    refreshVoices();
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', refreshVoices);
      return () => synth.removeEventListener('voiceschanged', refreshVoices);
    }
    const prev = synth.onvoiceschanged;
    synth.onvoiceschanged = refreshVoices;
    return () => {
      synth.onvoiceschanged = prev;
    };
  }, []);

  const updatePrefs = useCallback((patch: Partial<DictationPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveDictationPrefs(next);
      return next;
    });
  }, []);

  const activeLesson: DictationLesson | null = useMemo(
    () => (activeLessonId ? allLessons.find((l) => l.id === activeLessonId) ?? null : null),
    [activeLessonId, allLessons],
  );

  const effectiveAccent: DictationAccent = useMemo(() => {
    if (accentOverride) return accentOverride;
    if (activeLesson?.audioAccent) return activeLesson.audioAccent;
    if (activeLesson) {
      return resolveLessonDefaultAccent(activeLesson.voiceProfileId, prefs.accent, activeLesson.id);
    }
    return prefs.accent;
  }, [accentOverride, activeLesson, prefs.accent]);

  const useStudioAudioFile = useMemo(() => {
    if (!activeLesson?.audioUrl) return false;
    if (audioErrorUrl === activeLesson.audioUrl) return false;
    if (!activeLesson.audioAccent) return true;
    return effectiveAccent === activeLesson.audioAccent;
  }, [activeLesson, audioErrorUrl, effectiveAccent]);

  const activeVoiceProfile = useMemo(
    () => getVoiceProfileMeta(activeLesson?.voiceProfileId),
    [activeLesson?.voiceProfileId],
  );

  const fullLessonText = useMemo(
    () => (activeLesson ? getFullLessonText(activeLesson) : ''),
    [activeLesson],
  );

  const fullEchoGapLines = useMemo(() => {
    if (!activeLesson) {
      return {
        lines: [] as Array<{
          sentenceId: string;
          speaker?: string;
          parts: ReturnType<typeof buildEchoGapPrompt>['parts'];
          offset: number;
        }>,
        allAnswers: [] as string[],
      };
    }
    const allAnswers: string[] = [];
    const lines = activeLesson.sentences.map((s) => {
      const built = buildEchoGapPrompt(s.text, s.focusWords);
      const offset = allAnswers.length;
      allAnswers.push(...built.answers);
      return {
        sentenceId: s.id,
        speaker: s.speaker,
        parts: built.parts,
        offset,
      };
    });
    return { lines, allAnswers };
  }, [activeLesson]);

  const speakerVoiceMap = useMemo(
    () =>
      activeLesson
        ? assignSpeakerVoices(activeLesson.sentences, effectiveAccent, availableVoices, {
            voiceProfileId: activeLesson.voiceProfileId,
            lessonId: activeLesson.id,
          })
        : new Map(),
    [activeLesson, effectiveAccent, availableVoices],
  );

  const estimatedDurationSec = useMemo(
    () =>
      activeLesson ? estimateLessonDurationSeconds(activeLesson.sentences, prefs.speed) : 0,
    [activeLesson, prefs.speed],
  );

  const activeVoiceSummary = useMemo(() => {
    if (!activeLesson) return 'Natural Voice';
    if (useStudioAudioFile) {
      const cast = activeLesson.audioVoices?.join(' & ');
      return cast ? `Studio Neural MP3 · ${cast}` : 'Studio Neural MP3';
    }
    const uniqueNames = new Set<string>();
    speakerVoiceMap.forEach((assignment) => {
      if (assignment.voice?.name) uniqueNames.add(assignment.voice.name);
    });
    const speakerCount = countLessonSpeakers(activeLesson);
    const profileLabel = activeVoiceProfile ? `${activeVoiceProfile.label} · ` : '';
    if (uniqueNames.size >= 2) {
      return `${profileLabel}${speakerCount} distinct voices`;
    }
    if (uniqueNames.size === 1) {
      const first = [...uniqueNames][0];
      return speakerCount > 1 ? `${profileLabel}${first} (multi-pitch dialogue)` : `${profileLabel}${first}`;
    }
    return speakerCount > 1 ? `${profileLabel}${speakerCount} speakers` : `${profileLabel}Continuous natural pacing`;
  }, [activeLesson, activeVoiceProfile, speakerVoiceMap, useStudioAudioFile]);

  const clearTimers = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    playbackRunIdRef.current += 1;
    clearTimers();
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.currentTime = 0;
      } catch {
        // Ignore media reset errors.
      }
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore synthesis cancel errors.
    }
    activeTurnIdxRef.current = 0;
    setActiveTurnIdx(0);
    setElapsedSec(0);
    setPlaybackStatus('idle');
  }, [clearTimers]);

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

  const startProgressTicker = useCallback(
    (runId: number, maxSeconds: number) => {
      if (tickTimerRef.current !== null) {
        window.clearInterval(tickTimerRef.current);
      }
      tickTimerRef.current = window.setInterval(() => {
        if (playbackRunIdRef.current !== runId) return;
        setElapsedSec((prev) => Math.min(maxSeconds, prev + 0.25));
      }, 250);
    },
    [],
  );

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = prefs.speed;
      if ('preservesPitch' in audioElRef.current) {
        audioElRef.current.preservesPitch = true;
      }
    }
  }, [prefs.speed, activeLesson?.id]);

  const playFullAudio = useCallback(
    (opts?: { startIndex?: number; accent?: DictationAccent; speed?: DictationSpeed; restartFile?: boolean }) => {
      if (!activeLesson || activeLesson.sentences.length === 0) return;

      const useAccent = opts?.accent ?? effectiveAccent;
      const useSpeed = opts?.speed ?? prefs.speed;
      const shouldUseFile =
        Boolean(activeLesson.audioUrl) &&
        audioErrorUrl !== activeLesson.audioUrl &&
        (!activeLesson.audioAccent || useAccent === activeLesson.audioAccent);

      if (shouldUseFile && audioElRef.current) {
        playbackRunIdRef.current += 1;
        clearTimers();
        try {
          window.speechSynthesis?.cancel();
        } catch {
          // Ignore synthesis cancel errors.
        }
        const el = audioElRef.current;
        el.playbackRate = useSpeed;
        if ('preservesPitch' in el) el.preservesPitch = true;
        if (opts?.restartFile) {
          try {
            el.currentTime = 0;
          } catch {
            // Ignore seek errors before metadata loads.
          }
          setElapsedSec(0);
        }
        setSpeechNotice(null);
        setPlaybackStatus('playing');
        const playPromise = el.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            setPlaybackStatus('idle');
            setSpeechNotice('Click Play Full Audio to start studio playback in this browser.');
          });
        }
        return;
      }

      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        setSpeechNotice(
          'Audio playback is unavailable in this browser. You can open the Transcript panel below to study the scenario.',
        );
        return;
      }

      const startIndex = Math.max(0, Math.min(activeLesson.sentences.length - 1, opts?.startIndex ?? 0));

      const voicesNow = availableVoices.length > 0 ? availableVoices : getBrowserVoices();
      const voiceMap = assignSpeakerVoices(activeLesson.sentences, useAccent, voicesNow, {
        voiceProfileId: activeLesson.voiceProfileId,
        lessonId: activeLesson.id,
      });
      const totalEstimated = estimateLessonDurationSeconds(activeLesson.sentences, useSpeed);

      let initialElapsed = 0;
      for (let i = 0; i < startIndex; i += 1) {
        initialElapsed += estimateTurnDurationSeconds(activeLesson.sentences[i].text, useSpeed);
        initialElapsed +=
          getPauseAfterTurnMs(
            activeLesson.sentences[i].speaker,
            activeLesson.sentences[i + 1]?.speaker,
          ) / 1000;
      }

      playbackRunIdRef.current += 1;
      const runId = playbackRunIdRef.current;
      clearTimers();

      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors.
      }

      setSpeechNotice(null);
      setElapsedSec(initialElapsed);
      activeTurnIdxRef.current = startIndex;
      setActiveTurnIdx(startIndex);
      setPlaybackStatus('playing');
      startProgressTicker(runId, totalEstimated);

      const speakTurn = (idx: number) => {
        if (playbackRunIdRef.current !== runId) return;
        const turn = activeLesson.sentences[idx];
        if (!turn) {
          clearTimers();
          setElapsedSec(totalEstimated);
          setPlaybackStatus('ended');
          return;
        }

        activeTurnIdxRef.current = idx;
        setActiveTurnIdx(idx);

        const speakerKey = (turn.speaker ?? 'Narrator').trim() || 'Narrator';
        const assignment = voiceMap.get(speakerKey) ?? { voice: null, pitch: 1, rateFactor: 0.97 };
        const prosody = getTurnProsody(
          turn.text,
          assignment,
          useSpeed,
          idx === activeLesson.sentences.length - 1,
        );

        try {
          const utter = new SpeechSynthesisUtterance(turn.text);
          if (assignment.voice) {
            utter.voice = assignment.voice;
            utter.lang = assignment.voice.lang;
          } else {
            utter.lang = useAccent;
          }
          utter.rate = prosody.rate;
          utter.pitch = prosody.pitch;

          utter.onend = () => {
            if (playbackRunIdRef.current !== runId) return;
            if (idx + 1 >= activeLesson.sentences.length) {
              clearTimers();
              setElapsedSec(totalEstimated);
              setPlaybackStatus('ended');
              return;
            }
            const pauseMs = getPauseAfterTurnMs(turn.speaker, activeLesson.sentences[idx + 1].speaker);
            pauseTimerRef.current = window.setTimeout(() => {
              speakTurn(idx + 1);
            }, pauseMs);
          };

          utter.onerror = (event) => {
            if (playbackRunIdRef.current !== runId) return;
            if (event?.error === 'canceled' || event?.error === 'interrupted') return;
            clearTimers();
            setPlaybackStatus('idle');
            setSpeechNotice('Audio playback stopped unexpectedly. Click Play Audio to try again.');
          };

          window.speechSynthesis.speak(utter);
        } catch {
          clearTimers();
          setPlaybackStatus('idle');
          setSpeechNotice('Could not start audio playback in this browser.');
        }
      };

      speakTurn(startIndex);
    },
    [activeLesson, audioErrorUrl, availableVoices, clearTimers, effectiveAccent, prefs.speed, startProgressTicker],
  );

  const handlePauseOrResume = useCallback(() => {
    if (playbackStatus === 'playing') {
      if (useStudioAudioFile && audioElRef.current) {
        audioElRef.current.pause();
      } else {
        playbackRunIdRef.current += 1;
        clearTimers();
        try {
          window.speechSynthesis?.cancel();
        } catch {
          // Ignore cancel errors.
        }
      }
      setPlaybackStatus('paused');
      playSound('click');
      return;
    }

    if (playbackStatus === 'paused') {
      playSound('click');
      if (useStudioAudioFile && audioElRef.current) {
        playFullAudio({ restartFile: false });
      } else {
        playFullAudio({ startIndex: activeTurnIdxRef.current });
      }
      return;
    }

    playSound('start');
    playFullAudio({ startIndex: 0, restartFile: true });
  }, [clearTimers, playbackStatus, playFullAudio, useStudioAudioFile]);

  const handleCycleSpeed = useCallback(() => {
    const nextSpeed = getNextPlaybackSpeed(prefs.speed);
    playSound('select');
    updatePrefs({ speed: nextSpeed });
    if (useStudioAudioFile && audioElRef.current) {
      audioElRef.current.playbackRate = nextSpeed;
      return;
    }
    if (playbackStatusRef.current === 'playing') {
      playFullAudio({ startIndex: activeTurnIdxRef.current, speed: nextSpeed });
    }
  }, [playFullAudio, prefs.speed, updatePrefs, useStudioAudioFile]);

  const handleAccentChange = useCallback(
    (nextAccent: DictationAccent) => {
      const wasPlaying = playbackStatusRef.current === 'playing';
      stopAudio();
      setAccentOverride(nextAccent);
      updatePrefs({ accent: nextAccent });
      if (wasPlaying) {
        playFullAudio({ startIndex: 0, accent: nextAccent, restartFile: true });
      }
    },
    [playFullAudio, stopAudio, updatePrefs],
  );

  // Keyboard shortcut: Alt+R replays the full audio from the start
  useEffect(() => {
    if (!activeLesson) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && (event.key === 'r' || event.key === 'R')) {
        event.preventDefault();
        playFullAudio({ startIndex: 0 });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeLesson, playFullAudio]);

  const resetLessonTaskState = useCallback(() => {
    stopMic();
    setQuizSelections({});
    setQuizSubmitted(false);
    setTypedInput('');
    setRevealedHintWords(0);
    setRevealedFullType(false);
    setTypeResult(null);
    setGapInputs([]);
    setGapResult(null);
    setShadowTranscript('');
    setShadowSubmitted(false);
    setShowShadowScript(false);
    setPasteNotice(null);
    setSpeechNotice(null);
  }, [stopMic]);

  const recordLessonResult = useCallback(
    (accuracyPercent: number, wordsDecoded: number) => {
      if (!activeLesson) return;
      const next = recordFullLessonCompletion(studentKey, {
        lessonId: activeLesson.id,
        lessonSentenceIds: activeLesson.sentences.map((s) => s.id),
        accuracyPercent,
        wordsDecoded,
      });
      setProgress(next);
    },
    [activeLesson, studentKey],
  );

  const openLesson = (lesson: DictationLesson) => {
    playSound('start');
    stopAudio();
    resetLessonTaskState();
    setAccentOverride(null);
    setStudioDurationSec(0);
    setAudioErrorUrl(null);
    setShowWarmup(lesson.keyPhrases.length > 0);
    setShowTranscript(false);
    if (lesson.comprehension.length === 0 && prefs.mode === 'quiz') {
      updatePrefs({ mode: 'gap' });
    }
    setActiveLessonId(lesson.id);
    setSelectedTrackId(lesson.trackId);
  };

  // Optional auto-play when opening a lesson if user enabled Auto-play
  useEffect(() => {
    if (activeLesson && prefs.autoPlay && playbackStatus === 'idle' && !speechNotice) {
      const id = window.setTimeout(() => playFullAudio({ startIndex: 0 }), 180);
      return () => window.clearTimeout(id);
    }
    return undefined;
    // Only run on lesson open or autoPlay toggle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLesson?.id, prefs.autoPlay]);

  const handlePasteGuard = (event: React.ClipboardEvent) => {
    event.preventDefault();
    setPasteNotice('Paste is disabled in Listening exercises so your ear does the work.');
    playSound('error');
  };

  // Handlers: Comprehension Quiz
  const quizEval = useMemo(
    () =>
      activeLesson
        ? evaluateComprehensionAnswers(activeLesson.comprehension, quizSelections)
        : null,
    [activeLesson, quizSelections],
  );

  const handleCheckQuiz = () => {
    if (!activeLesson || !quizEval || !quizEval.allAnswered) return;
    setQuizSubmitted(true);
    playSound(quizEval.accuracyPercent >= 70 ? 'success' : 'error');
    const totalWords = fullLessonText.trim().split(/\s+/).filter(Boolean).length;
    recordLessonResult(quizEval.accuracyPercent, Math.round((totalWords * quizEval.accuracyPercent) / 100));
  };

  // Handlers: Full Echo Gap
  const handleCheckGaps = () => {
    const result = evaluateEchoGaps(fullEchoGapLines.allAnswers, gapInputs);
    setGapResult(result);
    playSound(result.allCorrect || result.accuracyPercent >= 70 ? 'success' : 'error');
    recordLessonResult(result.accuracyPercent, result.correctCount);
  };

  const handleRevealGaps = () => {
    setGapInputs([...fullEchoGapLines.allAnswers]);
    setShowTranscript(true);
    playSound('click');
  };

  // Handlers: Full Dictation Type
  const handleCheckType = () => {
    if (!fullLessonText) return;
    const result = evaluateDictation(fullLessonText, typedInput);
    setTypeResult(result);
    playSound(result.accuracyPercent >= 70 ? 'success' : 'error');
    recordLessonResult(result.accuracyPercent, result.matchedCount);
  };

  const handleRevealNextWord = () => {
    const wordCount = fullLessonText.trim().split(/\s+/).filter(Boolean).length;
    setRevealedHintWords((prev) => Math.min(wordCount, prev + 3));
    playSound('click');
  };

  const handleRevealFullType = () => {
    setRevealedFullType(true);
    setTypedInput(fullLessonText);
    const wordCount = fullLessonText.trim().split(/\s+/).filter(Boolean).length;
    setRevealedHintWords(wordCount);
    setShowTranscript(true);
    playSound('click');
  };

  // Handlers: Full Shadow Read
  const handleToggleShadowMic = () => {
    if (isMicListening) {
      stopMic();
      return;
    }
    const SpeechCtor = getSpeechCtor();
    if (!SpeechCtor) {
      setSpeechNotice(
        'Live microphone recognition is unavailable in this browser. Type what you heard below and click Score Echo.',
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
    if (!activeLesson || !shadowSubmitted || !shadowTranscript.trim()) return null;
    const elapsed = Math.max(1500, Date.now() - shadowStartRef.current);
    return evaluateSpeakingReadAloud(fullLessonText, shadowTranscript, elapsed);
  }, [activeLesson, fullLessonText, shadowSubmitted, shadowTranscript]);

  const handleScoreShadow = () => {
    if (!activeLesson || !shadowTranscript.trim()) return;
    stopMic();
    setShadowSubmitted(true);
    const elapsed = Math.max(1500, Date.now() - shadowStartRef.current);
    const res = evaluateSpeakingReadAloud(fullLessonText, shadowTranscript, elapsed);
    const score = res.accuracyPercent ?? 0;
    playSound(score >= 70 ? 'success' : 'error');
    recordLessonResult(score, res.matchedWordCount ?? 0);
  };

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

  // ---- ACTIVE FULL-AUDIO LESSON PLAYER ----
  if (activeLesson) {
    const track = getTrackMeta(activeLesson.trackId);
    const totalDisplayDurationSec =
      useStudioAudioFile && studioDurationSec > 0 ? studioDurationSec : estimatedDurationSec;
    const progressPct =
      totalDisplayDurationSec > 0
        ? Math.min(100, Math.round((elapsedSec / totalDisplayDurationSec) * 100))
        : 0;
    const hintSlots = buildHintSentence(fullLessonText, revealedHintWords);
    const hasAttempted = Boolean(quizSubmitted || gapResult || typeResult || shadowSubmitted || revealedFullType);
    const lessonCompleted = completedLessonSet.has(activeLesson.id);
    const speakerCount = countLessonSpeakers(activeLesson);
    const primaryPlayLabel =
      playbackStatus === 'playing'
        ? 'Pause Audio'
        : playbackStatus === 'paused'
          ? 'Resume Audio'
          : playbackStatus === 'ended'
            ? 'Play Again'
            : 'Play Full Audio';

    return (
      <section className="panel-card stack-md" aria-label={`Listening lesson: ${activeLesson.title}`}>
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="row-wrap" style={{ gap: '8px', marginBottom: '4px' }}>
              <span className="status-tag status-tag-passed">{track.label}</span>
              <span className="status-tag status-tag-neutral">{activeLesson.level}</span>
              <span className="status-tag status-tag-neutral">{activeLesson.scenario}</span>
              <span className="status-tag status-tag-neutral">
                {activeLesson.authorLabel ?? 'CLSL'}
              </span>
              {lessonCompleted && <span className="status-tag status-tag-passed">Completed</span>}
            </div>
            <h2 style={{ fontSize: '1.38rem', margin: 0 }}>{activeLesson.title}</h2>
            <p className="muted-copy" style={{ fontSize: '0.86rem', margin: '4px 0 0' }}>
              {activeLesson.summary}
            </p>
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

        {/* Before You Listen: Scenario Key Phrases */}
        {activeLesson.keyPhrases.length > 0 && (
        <div className="listen-warmup-box">
          <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '0.88rem' }}>Before You Listen: Key Phrases</strong>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowWarmup((v) => !v)}
            >
              {showWarmup ? 'Hide Phrases' : 'Show Phrases'}
            </button>
          </div>
          {showWarmup && (
            <div className="listen-phrase-grid">
              {activeLesson.keyPhrases.map((item) => (
                <div key={item.phrase} className="listen-phrase-card">
                  <span className="listen-phrase-term">{item.phrase}</span>
                  <span className="listen-phrase-meaning">{item.meaning}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Unified Continuous Full-Audio Player */}
        <div className="listen-player-shell" aria-label="Full audio player">
          {activeLesson.audioUrl && (
            <audio
              ref={audioElRef}
              key={activeLesson.audioUrl}
              src={activeLesson.audioUrl}
              preload="metadata"
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) {
                  setStudioDurationSec(dur);
                }
              }}
              onTimeUpdate={(e) => {
                if (useStudioAudioFile) {
                  setElapsedSec(e.currentTarget.currentTime);
                }
              }}
              onEnded={() => {
                if (useStudioAudioFile) {
                  setPlaybackStatus('ended');
                  if (audioElRef.current && Number.isFinite(audioElRef.current.duration)) {
                    setElapsedSec(audioElRef.current.duration);
                  }
                }
              }}
              onError={() => {
                setAudioErrorUrl(activeLesson.audioUrl ?? null);
                setPlaybackStatus('idle');
                setSpeechNotice(
                  'Studio MP3 could not load. Press Play Full Audio to use live browser speech, or switch accents.',
                );
              }}
            />
          )}
          <div className="listen-player-top">
            <div className="listen-transport-group">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handlePauseOrResume}
              >
                <SoundOnIcon size={16} />
                <span>{primaryPlayLabel}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  playFullAudio({ startIndex: 0, restartFile: true });
                }}
              >
                Replay
              </button>
              {(playbackStatus === 'playing' || playbackStatus === 'paused') && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    stopAudio();
                  }}
                >
                  Stop
                </button>
              )}
            </div>

            <div className="listen-settings-group">
              <button
                type="button"
                className="listen-speed-btn"
                aria-label={`Change playback speed (currently ${prefs.speed}x)`}
                title="Click to cycle playback speed (0.75x, 0.9x, 1x, 1.15x)"
                onClick={handleCycleSpeed}
              >
                Speed: {prefs.speed}x
              </button>

              <label className="visually-hidden" htmlFor="echo-accent-select">
                Select speaker accent
              </label>
              <select
                id="echo-accent-select"
                className="field-control listen-accent-select"
                value={effectiveAccent}
                onChange={(e) => handleAccentChange(e.target.value as DictationAccent)}
              >
                {ACCENT_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.short} · {opt.label}
                  </option>
                ))}
              </select>

              <span className="status-tag status-tag-passed">UK &amp; US Accepted</span>
            </div>
          </div>

          <div className="listen-timeline-row">
            <div
              className={`listen-eq-bars${playbackStatus === 'playing' ? ' is-playing' : ''}`}
              aria-hidden="true"
            >
              <span className="listen-eq-bar" />
              <span className="listen-eq-bar" />
              <span className="listen-eq-bar" />
              <span className="listen-eq-bar" />
            </div>
            {useStudioAudioFile ? (
              <input
                type="range"
                className="listen-seek-slider"
                aria-label="Audio playback progress"
                min={0}
                max={Math.max(1, Math.round(totalDisplayDurationSec))}
                step={0.5}
                value={Math.min(Math.round(totalDisplayDurationSec), elapsedSec)}
                onChange={(e) => {
                  const nextTime = Number(e.target.value);
                  setElapsedSec(nextTime);
                  if (audioElRef.current) {
                    try {
                      audioElRef.current.currentTime = nextTime;
                    } catch {
                      // Ignore seek errors before readyState.
                    }
                  }
                }}
              />
            ) : (
              <div
                className="listen-progress-track"
                role="progressbar"
                aria-label="Audio playback progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPct}
              >
                <div className="listen-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            )}
            <span className="listen-time-readout">
              {formatPlaybackTime(elapsedSec)} / {formatPlaybackTime(totalDisplayDurationSec)}
            </span>
          </div>

          <div className="listen-player-meta">
            <span>
              {playbackStatus === 'playing'
                ? useStudioAudioFile
                  ? `Playing studio audio · ${activeVoiceSummary}`
                  : `Playing full recording (${activeTurnIdx + 1}/${activeLesson.sentences.length}) · ${activeVoiceSummary}`
                : playbackStatus === 'paused'
                  ? `Paused · ${activeVoiceSummary}`
                  : playbackStatus === 'ended'
                    ? `Finished · ${speakerCount > 1 ? `${speakerCount} speakers` : 'Full clip ready to replay'}`
                    : `Full continuous audio · ${activeLesson.durationLabel} · ${activeVoiceSummary}`}
              {activeLesson.audioLicense && useStudioAudioFile ? (
                <span className="listen-license-note"> · {activeLesson.audioLicense}</span>
              ) : null}
            </span>
            <div className="row-wrap" style={{ gap: '12px' }}>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.8rem',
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
              <span>Shortcut: Alt+R to replay</span>
            </div>
          </div>
        </div>

        {speechNotice && (
          <p role="status" className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
            {speechNotice}
          </p>
        )}

        {/* Full-audio Practice Modes */}
        <div className="row-wrap" style={{ gap: '8px' }} role="tablist" aria-label="Listening exercise mode">
          {MODE_OPTIONS.filter((m) => m.id !== 'quiz' || activeLesson.comprehension.length > 0).map((m) => {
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
                  setPasteNotice(null);
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* COMPREHENSION QUIZ MODE */}
        {prefs.mode === 'quiz' && quizEval && (
          <div className="stack-sm">
            <div className="listen-quiz-list">
              {activeLesson.comprehension.map((q, qIdx) => {
                const picked = quizSelections[q.id];
                const isRight = quizSubmitted && picked === q.correctIndex;
                const isWrong = quizSubmitted && picked !== q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className={`listen-quiz-card${isRight ? ' is-correct' : isWrong ? ' is-wrong' : ''}`}
                  >
                    <strong style={{ fontSize: '0.94rem' }}>
                      {qIdx + 1}. {q.prompt}
                    </strong>
                    <div className="listen-quiz-options">
                      {q.options.map((optText, optIdx) => {
                        const selected = picked === optIdx;
                        const classes = ['listen-option-btn'];
                        if (!quizSubmitted && selected) classes.push('is-selected');
                        if (quizSubmitted && optIdx === q.correctIndex) classes.push('is-right');
                        if (quizSubmitted && selected && optIdx !== q.correctIndex) classes.push('is-wrong');
                        return (
                          <button
                            key={optText}
                            type="button"
                            className={classes.join(' ')}
                            disabled={quizSubmitted}
                            aria-pressed={selected}
                            onClick={() => {
                              playSound('select');
                              setQuizSelections((prev) => ({ ...prev, [q.id]: optIdx }));
                            }}
                          >
                            <span className="listen-option-letter">{OPTION_LETTERS[optIdx]}</span>
                            <span>{optText}</span>
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && (
                      <p className="muted-copy" style={{ fontSize: '0.83rem', margin: 0 }}>
                        <strong style={{ color: isRight ? 'var(--accent-lime-text)' : 'var(--accent-orange-text)' }}>
                          {isRight ? 'Correct.' : 'Check detail.'}
                        </strong>{' '}
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="row-wrap" style={{ gap: '8px' }}>
              {!quizSubmitted ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!quizEval.allAnswered}
                  onClick={handleCheckQuiz}
                >
                  Check Answers ({quizEval.answeredCount}/{quizEval.totalQuestions})
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    setQuizSelections({});
                    setQuizSubmitted(false);
                  }}
                >
                  Retry Questions
                </button>
              )}
            </div>

            {quizSubmitted && (
              <div
                role="status"
                className={`listen-summary-score ${quizEval.accuracyPercent >= 70 ? 'is-pass' : 'is-retry'}`}
              >
                <strong>
                  Comprehension Score: {quizEval.correctCount}/{quizEval.totalQuestions} ({quizEval.accuracyPercent}%)
                </strong>
                <span className="meta-label">
                  {quizEval.accuracyPercent >= 70
                    ? 'Lesson passed! Open the Transcript below to review connected speech.'
                    : 'Replay the full audio once more and compare with the Transcript below.'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* FULL-PASSAGE ECHO GAP MODE */}
        {prefs.mode === 'gap' && (
          <div className="stack-sm">
            <div className="listen-passage-lines" aria-label="Echo Gap full passage blanks">
              {fullEchoGapLines.lines.map((line) => (
                <div key={line.sentenceId} className="listen-passage-line">
                  {line.speaker && <span className="listen-speaker-tag">{line.speaker}</span>}
                  {line.parts.map((part, pIdx) => {
                    if (part.kind === 'text') {
                      return <span key={`${line.sentenceId}-t-${pIdx}`}>{part.value}</span>;
                    }
                    const globalIdx = line.offset + (part.gapIndex ?? 0);
                    const val = gapInputs[globalIdx] ?? '';
                    const isChecked = gapResult !== null;
                    const isRight = isChecked ? gapResult.results[globalIdx] : null;
                    return (
                      <input
                        key={`${line.sentenceId}-g-${globalIdx}`}
                        type="text"
                        aria-label={`Missing word ${globalIdx + 1}`}
                        value={val}
                        onPaste={handlePasteGuard}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setGapInputs((prev) => {
                            const copy = [...prev];
                            copy[globalIdx] = nextVal;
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
                          background: 'var(--bg-card)',
                          color: 'var(--text-primary)',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.92rem',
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
              ))}
            </div>

            {pasteNotice && (
              <p role="alert" className="alert-inline-error">
                {pasteNotice}
              </p>
            )}

            <div className="row-wrap" style={{ gap: '8px' }}>
              <button type="button" className="btn btn-primary" onClick={handleCheckGaps}>
                Check Gaps
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleRevealGaps}>
                Reveal Gaps
              </button>
            </div>

            {gapResult && (
              <p
                role="status"
                className={gapResult.allCorrect ? 'alert-inline-pass' : 'alert-inline-error'}
              >
                {gapResult.allCorrect
                  ? `All ${gapResult.correctCount} focus words correct (100%).`
                  : `${gapResult.correctCount}/${fullEchoGapLines.allAnswers.length} focus words matched (${gapResult.accuracyPercent}%).`}
              </p>
            )}
          </div>
        )}

        {/* FULL-PASSAGE DICTATION TYPE MODE */}
        {prefs.mode === 'type' && (
          <div className="stack-sm">
            <div
              aria-label="Word slot hints"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                padding: '12px 14px',
                borderRadius: 'var(--radius-control)',
                border: '1px solid var(--border-subtle)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.86rem',
                color: 'var(--text-muted)',
              }}
            >
              {hintSlots.map((slot, idx) => (
                <span
                  key={`${activeLesson.id}-slot-${idx}`}
                  style={{
                    color: idx < revealedHintWords ? 'var(--accent-lime-text)' : 'var(--text-muted)',
                  }}
                >
                  {slot}
                </span>
              ))}
            </div>

            <div className="field-group">
              <label htmlFor="echo-dictation-input">Listen to the full audio and type what you hear</label>
              <textarea
                id="echo-dictation-input"
                className="field-control"
                style={{ minBlockSize: '126px' }}
                value={typedInput}
                onPaste={handlePasteGuard}
                onChange={(e) => {
                  setTypedInput(e.target.value);
                  if (pasteNotice) setPasteNotice(null);
                }}
                placeholder="Click Play Full Audio above, then type the full recording here..."
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            {pasteNotice && (
              <p role="alert" className="alert-inline-error">
                {pasteNotice}
              </p>
            )}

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
                Hint (+3 Words)
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleRevealFullType}>
                Reveal Passage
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
                    {typeResult.accuracyPercent >= 70 ? 'Passed (70%+)' : 'Replay and compare below'}
                  </span>
                </div>
                <div className="row-wrap" style={{ gap: '5px' }}>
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

        {/* FULL-PASSAGE SHADOW READ MODE */}
        {prefs.mode === 'shadow' && (
          <div className="stack-sm">
            <div className="row-wrap" style={{ gap: '8px' }}>
              <button
                type="button"
                className={isMicListening ? 'btn btn-mistake' : 'btn btn-primary'}
                onClick={handleToggleShadowMic}
              >
                <SpeakingIcon size={16} />
                <span>{isMicListening ? 'Stop Listening' : 'Speak Full Passage'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowShadowScript((v) => !v)}
              >
                {showShadowScript ? 'Hide Script' : 'Show Script'}
              </button>
            </div>

            {showShadowScript && (
              <div className="listen-passage-lines">
                {activeLesson.sentences.map((s) => (
                  <p key={s.id} style={{ margin: 0, fontSize: '0.94rem', lineHeight: 1.65 }}>
                    {s.speaker && <span className="listen-speaker-tag">{s.speaker}</span>}
                    {s.text}
                  </p>
                ))}
              </div>
            )}

            <div className="field-group">
              <label htmlFor="echo-shadow-input">Your spoken echo (or type fallback)</label>
              <textarea
                id="echo-shadow-input"
                className="field-control"
                style={{ minBlockSize: '110px' }}
                value={shadowTranscript}
                onPaste={handlePasteGuard}
                onChange={(e) => setShadowTranscript(e.target.value)}
                placeholder="Listen to the full audio, then shadow-read aloud or type your recall..."
              />
            </div>

            {pasteNotice && (
              <p role="alert" className="alert-inline-error">
                {pasteNotice}
              </p>
            )}

            <div className="row-wrap" style={{ gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!shadowTranscript.trim()}
                onClick={handleScoreShadow}
              >
                Score Echo
              </button>
            </div>

            {shadowEval && (
              <div
                role="status"
                className={`listen-summary-score ${(shadowEval.accuracyPercent ?? 0) >= 70 ? 'is-pass' : 'is-retry'}`}
              >
                <strong>
                  Echo Accuracy: {shadowEval.accuracyPercent ?? 0}% · Fluency:{' '}
                  {shadowEval.fluencyScore ?? 0}% · Clarity: {shadowEval.clarityScore ?? 0}%
                </strong>
              </div>
            )}
          </div>
        )}

        {/* Full Transcript & Ear Notes Accordion */}
        <div className="listen-transcript-panel stack-sm">
          <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <strong style={{ fontSize: '0.9rem' }}>Full Transcript &amp; Ear Notes</strong>
              <p className="muted-copy" style={{ fontSize: '0.8rem', margin: '2px 0 0' }}>
                {hasAttempted
                  ? 'Review connected speech cues, stress patterns, and speaker lines.'
                  : 'Try listening first, or open anytime to follow along.'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                setShowTranscript((v) => !v);
              }}
            >
              {showTranscript ? 'Hide Transcript' : 'Show Transcript'}
            </button>
          </div>

          {showTranscript && (
            <div className="stack-sm">
              {activeLesson.sentences.map((s) => (
                <div key={s.id} className="listen-transcript-item">
                  <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.92rem', lineHeight: 1.55 }}>
                      {s.speaker && <span className="listen-speaker-tag">{s.speaker}</span>}
                      {s.text}
                    </span>
                    <span className="status-tag status-tag-neutral">{s.ipaFocus}</span>
                  </div>
                  <p className="muted-copy" style={{ fontSize: '0.8rem', margin: 0 }}>
                    Ear Note: {s.earNote}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  // ---- TRACK LESSON LIST ----
  if (selectedTrackId) {
    const track = getTrackMeta(selectedTrackId);
    const trackLessons = allLessons
      .filter((l) => l.trackId === selectedTrackId)
      .filter((l) => {
        if (levelFilter !== 'all' && l.level !== levelFilter) return false;
        if (!normalizedQuery) return true;
        return `${l.title} ${l.summary} ${l.level} ${l.scenario} ${l.authorLabel ?? 'CLSL'}`
          .toLowerCase()
          .includes(normalizedQuery);
      });

    return (
      <section className="panel-card stack-md" aria-label={`${track.label} listening lessons`}>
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
            <p className="muted-copy">Switch level back to All Levels to view every scenario.</p>
          </div>
        ) : (
          <div className="skills-grid">
            {trackLessons.map((lesson) => {
              const done = completedLessonSet.has(lesson.id);
              const speakers = countLessonSpeakers(lesson);
              const pct = done ? 100 : 0;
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
                          {lesson.authorLabel ?? 'CLSL'} · {lesson.level} · {lesson.scenario} · {lesson.durationLabel}
                        </span>
                      </div>
                    </div>
                    <span className={`status-tag ${done ? 'status-tag-passed' : 'status-tag-neutral'}`}>
                      {done ? 'Done' : speakers > 1 ? `${speakers} Speakers` : 'Audio'}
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
                      {done ? 'Listen Again' : 'Start Listening'}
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
    if (levelFilter !== 'all' && !track.levels.includes(levelFilter)) return false;
    if (!normalizedQuery) return true;
    return `${track.label} ${track.tagline} ${track.badge}`.toLowerCase().includes(normalizedQuery);
  });

  return (
    <section className="panel-card stack-md" aria-labelledby="echo-studio-heading">
      <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span className="status-tag status-tag-passed" style={{ marginBottom: '6px' }}>
            CLSL Listening Studio · Full Audio, Tasks &amp; Transcript
          </span>
          <h2 id="echo-studio-heading" style={{ fontSize: '1.35rem', margin: 0 }}>
            Active Listening Tracks
          </h2>
          <p className="muted-copy" style={{ fontSize: '0.85rem', marginTop: '4px' }}>
            Listen to complete everyday recordings in one flow, answer comprehension checks, tackle Echo Gap or dictation, and unlock Ear Notes.
          </p>
        </div>
        <div className="row-wrap" style={{ gap: '6px' }}>
          <span className="status-tag status-tag-neutral">Streak: {progress.streakDays}d</span>
          <span className="status-tag status-tag-neutral">
            Lessons: {progress.completedLessonIds.length}/{allLessons.length}
          </span>
          <span className="status-tag status-tag-neutral">
            Avg: {avgAccuracy !== null ? `${avgAccuracy}%` : '--'}
          </span>
        </div>
      </div>

      {/* Level Filter */}
      <div className="row-wrap" style={{ gap: '6px' }} role="group" aria-label="Filter listening tracks by level">
        {LEVEL_FILTERS.map((lvl) => {
          const active = levelFilter === lvl;
          return (
            <button
              key={lvl}
              type="button"
              aria-pressed={active}
              className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                playSound('select');
                setLevelFilter(lvl);
              }}
            >
              {lvl === 'all' ? 'All Levels' : lvl}
            </button>
          );
        })}
      </div>

      <div className="skills-grid">
        {visibleTracks.map((track) => {
          const lessons = allLessons.filter((l) => l.trackId === track.id);
          const doneCount = lessons.filter((l) => completedLessonSet.has(l.id)).length;
          const pct = lessons.length > 0 ? Math.round((doneCount / lessons.length) * 100) : 0;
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
                    {doneCount}/{lessons.length}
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
