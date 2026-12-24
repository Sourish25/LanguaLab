import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  detectAutomationSignals,
  evaluateWritingAuthorship,
  isBurstInsertion,
  isUntrustedBrowserEvent,
} from '../domain/antiAi';
import {
  createLocalAsrStreamer,
  isLocalAsrAvailable,
  isLocalAsrCancelledError,
  isLocalAsrReady,
  preloadLocalAsr,
  subscribeLocalAsr,
  transcribeAudioBlobLocally,
  type LocalAsrProgressState,
  type LocalAsrStreamer,
} from '../domain/localAsr';
import { getPromptAuthorLabel, isDefaultClslPrompt } from '../domain/actions';
import { computeSpeakingAnalytics } from '../domain/levels';
import { getSkillSections, getSpeakingSection } from '../domain/skillSections';
import { playSound } from '../domain/soundFx';
import {
  buildSpeakingAudioExpiry,
  saveSpeakingAudioRecording,
} from '../domain/speakingAudioStore';
import { formatDueDateLabel, formatDurationLabel, formatTimerClock, isDueDateOverdue } from '../domain/time';
import {
  countWords,
  evaluateSpeakingReadAloud,
  mergeTranscriptOverlap,
} from '../domain/writingSpeaking';
import type { LiveArenaSessionRecord, SpeakingAttempt, SpeakingParagraph, UserSession } from '../types/domain';
import { ArrowLeftIcon, SkillIcon, SpeakingIcon, StopIcon, TimerIcon } from './Icons';
import { DebateStudio } from './DebateStudio';
import { GroupDiscussionStudio } from './GroupDiscussionStudio';
import { PhoneticsPracticePanel } from './PhoneticsPracticePanel';
import { PronunciationCoachPanel } from './PronunciationCoachPanel';
import { RolePlayStudio } from './RolePlayStudio';
import { SpeakingAudioPlayer } from './SpeakingAudioPlayer';

const ACCENT_OPTIONS = [
  { code: 'en-US', label: 'US English' },
  { code: 'en-GB', label: 'UK English' },
  { code: 'en-IN', label: 'Indian English' },
  { code: 'en-AU', label: 'Australian English' },
] as const;

function normalizeBcp47(tag: string): string {
  return tag.trim().toLowerCase().replace(/_/g, '-');
}

function findVoiceForLocale(
  voices: readonly SpeechSynthesisVoice[],
  targetLocale: string,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const target = normalizeBcp47(targetLocale);
  const nameHints: Record<string, string[]> = {
    'en-in': ['india', 'indian', 'neerja', 'prabhat', 'heera', 'ravi', 'veena', 'rishi'],
    'en-gb': ['uk', 'british', 'great britain', 'england', 'libby', 'sonia', 'ryan', 'hazel', 'george', 'susan', 'serena', 'daniel', 'martha'],
    'en-au': ['australia', 'australian', 'natasha', 'william', 'karen', 'catherine', 'gordon', 'lee'],
    'en-us': ['us', 'united states', 'american', 'aria', 'guy', 'jenny', 'david', 'zira', 'mark', 'samantha', 'alex'],
  };

  // 1. Exact locale match (prefer Google/Natural/Online neural voices when available).
  const exactMatches = voices.filter((v) => normalizeBcp47(v.lang) === target);
  if (exactMatches.length > 0) {
    const preferred = exactMatches.find((v) => /google|natural|neural|online/i.test(v.name));
    return preferred ?? exactMatches[0];
  }

  // 2. Name-hint match for browsers that tag regional voices loosely (e.g. "en").
  const hints = nameHints[target] ?? [];
  const hinted = voices.find((v) => {
    const lowerName = v.name.toLowerCase();
    return /^en\b/i.test(v.lang) && hints.some((h) => lowerName.includes(h));
  });
  return hinted ?? null;
}

const WAVE_BAR_COUNT = 28;
const SILENCE_THRESHOLD = 0.032;
const PAUSE_MIN_MS = 1200;

interface BrowserSpeechAlternative {
  transcript?: string;
  confidence?: number;
}

interface BrowserSpeechResult {
  isFinal?: boolean;
  length?: number;
  [index: number]: BrowserSpeechAlternative | undefined;
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<BrowserSpeechResult>;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function paceStatusLabel(status?: 'slow' | 'ideal' | 'fast' | 'none'): string {
  if (status === 'ideal') return 'Steady Pace';
  if (status === 'slow') return 'Slow Pace';
  if (status === 'fast') return 'Fast Pace';
  return 'Measuring';
}

function scoreToneClass(score: number | null | undefined): string {
  if (score === null || score === undefined) return 'tone-neutral';
  if (score >= 80) return 'tone-lime';
  if (score >= 55) return 'tone-amber';
  return 'tone-orange';
}

export interface SpeakingViewProps {
  session?: UserSession;
  paragraphs: SpeakingParagraph[];
  attempts: SpeakingAttempt[];
  classroomName: string;
  deadlineDueDate?: string;
  liveAssignment?: {
    assignmentId: string;
    title: string;
    liveEndsAt: string;
  } | null;
  searchQuery?: string;
  initialPracticing?: boolean;
  onBackToHome?: () => void;
  onPracticeModeChange?: (practicing: boolean) => void;
  onRecordArenaSession?: (record: LiveArenaSessionRecord) => void;
  onSubmitSpeaking: (payload: {
    paragraph: SpeakingParagraph;
    spokenTranscript: string;
    alternativeTranscripts?: string[];
    recognitionConfidence?: number | null;
    pauseCount?: number;
    longestPauseMs?: number;
    speechLang?: string;
    audioRecordingId?: string;
    audioExpiresAt?: string;
    audioMimeType?: string;
    durationMs: number;
    recognitionUsed: boolean;
    authorship?: SpeakingAttempt['authorship'];
  }) => SpeakingAttempt;
}

export function SpeakingView({
  session,
  paragraphs,
  attempts,
  deadlineDueDate,
  liveAssignment = null,
  searchQuery = '',
  initialPracticing = false,
  onBackToHome,
  onPracticeModeChange,
  onRecordArenaSession,
  onSubmitSpeaking,
}: SpeakingViewProps) {
  const [isPracticing, setIsPracticing] = useState(initialPracticing);
  const [selectedSection, setSelectedSection] = useState<string | null>(
    initialPracticing ? 'All' : null,
  );
  const [pronunciationOpen, setPronunciationOpen] = useState(false);
  const [phoneticsOpen, setPhoneticsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(() => paragraphs[0]?.id ?? '');
  const [speechLang, setSpeechLang] = useState<string>('en-US');
  const [isReading, setIsReading] = useState(false);
  const [hasCompletedSession, setHasCompletedSession] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [altTranscripts, setAltTranscripts] = useState<string[]>([]);
  const [recognitionConfidence, setRecognitionConfidence] = useState<number | null>(null);
  const [pauseCount, setPauseCount] = useState(0);
  const [longestPauseMs, setLongestPauseMs] = useState(0);
  const [recognitionUsed, setRecognitionUsed] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isSpeakingModel, setIsSpeakingModel] = useState(false);
  const [speakingWordKey, setSpeakingWordKey] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [localAsr, setLocalAsr] = useState<LocalAsrProgressState>({ status: 'idle', percent: 0 });
  const [isTranscribingLocal, setIsTranscribingLocal] = useState(false);
  const [selectedWordIdx, setSelectedWordIdx] = useState<number | null>(null);
  const [modelWordIdx, setModelWordIdx] = useState<number | null>(null);
  const [hasLiveMeter, setHasLiveMeter] = useState(false);
  const [lastSaved, setLastSaved] = useState<SpeakingAttempt | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [integrityNotice, setIntegrityNotice] = useState<string | null>(null);
  const [humanHoldRequired, setHumanHoldRequired] = useState(false);
  const [humanHoldProgress, setHumanHoldProgress] = useState(0);
  const [liveNowMs, setLiveNowMs] = useState<number>(() => Date.now());
  const [liveAutoNotice, setLiveAutoNotice] = useState<string | null>(null);
  const [waveLevels, setWaveLevels] = useState<number[]>(() =>
    Array.from({ length: WAVE_BAR_COUNT }, () => 0.14),
  );
  const [scoreAnimated, setScoreAnimated] = useState(false);

  const startMsRef = useRef<number>(Date.now());
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordedBlobRef = useRef<Blob | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const hasHeardVoiceRef = useRef(false);
  const silenceStartRef = useRef<number | null>(null);
  const pauseCountRef = useRef(0);
  const longestPauseRef = useRef(0);
  const streamerRef = useRef<LocalAsrStreamer | null>(null);
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const webSpeechCapturedRef = useRef(false);
  const localTranscriptRef = useRef('');
  const isMountedRef = useRef(true);
  const isReadingRef = useRef(false);
  const sessionSeqRef = useRef(0);
  const committedTranscriptRef = useRef('');
  const latestSessionTranscriptRef = useRef('');
  const committedAltsRef = useRef<string[]>([]);
  const latestSessionAltsRef = useRef<string[]>([]);
  const confidenceSamplesRef = useRef<number[]>([]);
  const fatalRecognitionErrorRef = useRef(false);
  const recognitionRestartCountRef = useRef(0);
  const keystrokesRef = useRef(0);
  const burstInsertionsRef = useRef(0);
  const blockedPasteRef = useRef(0);
  const untrustedEventRef = useRef(false);
  const isComposingRef = useRef(false);
  const humanHoldTimerRef = useRef<number | null>(null);
  const humanHoldStartRef = useRef(0);
  const liveAutoHandledRef = useRef(false);

  const liveEndMs = useMemo(() => {
    if (!liveAssignment?.liveEndsAt) return null;
    const parsed = new Date(liveAssignment.liveEndsAt).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }, [liveAssignment?.liveEndsAt]);
  const liveExpired = liveEndMs !== null && liveNowMs >= liveEndMs;
  const liveRemainingMs = liveEndMs !== null ? Math.max(0, liveEndMs - liveNowMs) : null;

  useEffect(() => {
    liveAutoHandledRef.current = false;
    setLiveAutoNotice(null);
    setLiveNowMs(Date.now());
  }, [liveAssignment?.assignmentId, liveAssignment?.liveEndsAt]);

  useEffect(() => {
    if (liveEndMs === null || liveNowMs >= liveEndMs) return;
    const id = window.setInterval(() => setLiveNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [liveEndMs, liveNowMs]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const refreshVoices = () => {
      try {
        setAvailableVoices(synth.getVoices());
      } catch {
        // Ignore browser voice query errors.
      }
    };
    refreshVoices();
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', refreshVoices);
      return () => synth.removeEventListener('voiceschanged', refreshVoices);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!hasCompletedSession) {
      setScoreAnimated(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => setScoreAnimated(true));
    return () => window.cancelAnimationFrame(raf);
  }, [hasCompletedSession]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const speakingSections = useMemo(() => getSkillSections('speaking'), []);

  const sectionCards = useMemo(() => {
    const practicedIds = new Set(attempts.map((a) => a.paragraphId));
    return speakingSections.map((sec) => {
      const items = paragraphs.filter((p) => getSpeakingSection(p) === sec);
      const done = items.filter((p) => practicedIds.has(p.id)).length;
      return {
        section: sec,
        total: items.length,
        done,
        easy: items.filter((p) => (p.difficulty ?? 'easy') === 'easy').length,
        medium: items.filter((p) => p.difficulty === 'medium').length,
        hard: items.filter((p) => p.difficulty === 'hard').length,
      };
    });
  }, [speakingSections, paragraphs, attempts]);

  const visibleParagraphs = useMemo(() => {
    return paragraphs.filter((p) => {
      if (selectedSection && selectedSection !== 'All' && getSpeakingSection(p) !== selectedSection) {
        return false;
      }
      if (!normalizedQuery) return true;
      const sec = getSpeakingSection(p);
      const haystack = `${sec} ${p.title} ${p.topic} ${p.paragraph} ${p.cueNote ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [paragraphs, selectedSection, normalizedQuery]);

  const visibleAttempts = useMemo(() => {
    if (!normalizedQuery) return attempts;
    return attempts.filter((a) => {
      const haystack = `${a.title} ${a.topic} ${a.spokenTranscript} ${a.teacherFeedback ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [attempts, normalizedQuery]);

  const selectedParagraph = useMemo(
    () =>
      visibleParagraphs.find((p) => p.id === selectedId) ??
      visibleParagraphs[0] ??
      paragraphs.find((p) => p.id === selectedId) ??
      paragraphs[0] ??
      null,
    [visibleParagraphs, paragraphs, selectedId],
  );

  useEffect(() => {
    onPracticeModeChange?.(isPracticing);
  }, [isPracticing, onPracticeModeChange]);

  useEffect(() => {
    if (!isLocalAsrAvailable()) return undefined;
    const unsubscribe = subscribeLocalAsr(setLocalAsr);
    if (isPracticing) {
      preloadLocalAsr();
    }
    return unsubscribe;
  }, [isPracticing]);

  useEffect(() => {
    return () => {
      onPracticeModeChange?.(false);
    };
  }, [onPracticeModeChange]);

  useEffect(() => {
    if (selectedParagraph && selectedParagraph.id !== selectedId) {
      setSelectedId(selectedParagraph.id);
    }
  }, [selectedParagraph, selectedId]);

  const stopAudioMeter = useCallback(() => {
    if (scriptNodeRef.current) {
      try {
        scriptNodeRef.current.onaudioprocess = null;
        scriptNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      scriptNodeRef.current = null;
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      silentGainRef.current = null;
    }
    if (analyserRafRef.current !== null) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore close errors.
      }
      audioCtxRef.current = null;
    }
    setHasLiveMeter(false);
    setWaveLevels(Array.from({ length: WAVE_BAR_COUNT }, () => 0.14));
  }, []);

  const cleanupCaptureResources = useCallback(() => {
    isReadingRef.current = false;
    stopAudioMeter();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if recognition already ended.
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore recorder stop errors.
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, [stopAudioMeter]);

  const stopModelAudio = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speechSynthesis cancel errors.
      }
    }
    setIsSpeakingModel(false);
    setSpeakingWordKey(null);
    setModelWordIdx(null);
  }, []);

  const stopSpeakingHold = (reset = true) => {
    if (humanHoldTimerRef.current !== null) {
      window.clearInterval(humanHoldTimerRef.current);
      humanHoldTimerRef.current = null;
    }
    if (reset) setHumanHoldProgress(0);
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      sessionSeqRef.current += 1;
      stopSpeakingHold(false);
      streamerRef.current?.abort();
      streamerRef.current = null;
      cleanupCaptureResources();
      stopModelAudio();
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, [cleanupCaptureResources, stopModelAudio]);

  useEffect(() => {
    if (!isReading) return;
    const timerId = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startMsRef.current));
    }, 200);
    return () => window.clearInterval(timerId);
  }, [isReading]);

  const resetCurrentSession = () => {
    sessionSeqRef.current += 1;
    streamerRef.current?.abort();
    streamerRef.current = null;
    cleanupCaptureResources();
    stopModelAudio();
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    committedTranscriptRef.current = '';
    latestSessionTranscriptRef.current = '';
    committedAltsRef.current = [];
    latestSessionAltsRef.current = [];
    confidenceSamplesRef.current = [];
    hasHeardVoiceRef.current = false;
    silenceStartRef.current = null;
    pauseCountRef.current = 0;
    longestPauseRef.current = 0;
    webSpeechCapturedRef.current = false;
    localTranscriptRef.current = '';
    fatalRecognitionErrorRef.current = false;
    recognitionRestartCountRef.current = 0;
    keystrokesRef.current = 0;
    burstInsertionsRef.current = 0;
    blockedPasteRef.current = 0;
    untrustedEventRef.current = false;
    stopSpeakingHold(true);
    setHumanHoldRequired(false);
    setIntegrityNotice(null);
    setAudioUrl(null);
    setIsReading(false);
    setHasCompletedSession(false);
    setTranscript('');
    setAltTranscripts([]);
    setRecognitionConfidence(null);
    setPauseCount(0);
    setLongestPauseMs(0);
    setSelectedWordIdx(null);
    setModelWordIdx(null);
    setElapsedMs(0);
    setRecognitionUsed(false);
    setIsTranscribingLocal(false);
    setSpeechNotice(null);
    setScoreAnimated(false);
  };

  const handleSelectParagraph = (id: string) => {
    if (id === selectedId) return;
    playSound('click');
    resetCurrentSession();
    setLastSaved(null);
    setSelectedId(id);
  };

  const handleStartPractice = (paragraphId?: string) => {
    playSound('start');
    resetCurrentSession();
    setLastSaved(null);
    if (paragraphId) {
      setSelectedId(paragraphId);
    }
    setIsPracticing(true);
    document.querySelector('.main-container')?.scrollTo?.({ top: 0 });
  };

  const handleExitPractice = () => {
    playSound('click');
    resetCurrentSession();
    setLastSaved(null);
    setIsPracticing(false);
    document.querySelector('.main-container')?.scrollTo?.({ top: 0 });
  };

  const attachAudioMeter = (stream: MediaStream, sessionSeq: number) => {
    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      audioCtxRef.current = ctx;

      // Capture raw mono PCM samples via serialized segment streamer for real-time local Moonshine ASR.
      if (typeof ctx.createScriptProcessor === 'function' && isLocalAsrAvailable()) {
        try {
          const streamer = createLocalAsrStreamer({
            onUpdate: (update) => {
              if (
                !isMountedRef.current ||
                sessionSeqRef.current !== sessionSeq ||
                webSpeechCapturedRef.current
              ) {
                return;
              }
              const clean = update.transcript.trim();
              if (clean) {
                localTranscriptRef.current = clean;
                setTranscript(clean);
                setRecognitionUsed(true);
                setSpeechNotice(null);
              }
            },
          });
          streamerRef.current = streamer;
          const proc = ctx.createScriptProcessor(4096, 1, 1);
          const muteGain = ctx.createGain();
          muteGain.gain.value = 0;
          proc.onaudioprocess = (evt) => {
            if (!isReadingRef.current || sessionSeqRef.current !== sessionSeq) return;
            const channel = evt.inputBuffer.getChannelData(0);
            if (channel && channel.length > 0) {
              streamer.pushAudio(new Float32Array(channel), ctx.sampleRate);
            }
          };
          source.connect(proc);
          proc.connect(muteGain);
          muteGain.connect(ctx.destination);
          scriptNodeRef.current = proc;
          silentGainRef.current = muteGain;
        } catch {
          streamerRef.current?.abort();
          streamerRef.current = null;
          // Optional live PCM tap; MediaRecorder fallback still runs on stop.
        }
      }

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      setHasLiveMeter(true);

      let lastUiUpdate = 0;
      const tick = (ts: number) => {
        if (!isMountedRef.current || !isReadingRef.current || sessionSeqRef.current !== sessionSeq) {
          return;
        }
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        // Compute real RMS loudness for hesitation/pause detection.
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const centered = (timeData[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const now = Date.now();

        if (rms >= SILENCE_THRESHOLD) {
          hasHeardVoiceRef.current = true;
          if (silenceStartRef.current !== null) {
            const gap = now - silenceStartRef.current;
            if (gap >= PAUSE_MIN_MS) {
              pauseCountRef.current += 1;
              if (gap > longestPauseRef.current) {
                longestPauseRef.current = gap;
              }
              setPauseCount(pauseCountRef.current);
              setLongestPauseMs(longestPauseRef.current);
            }
            silenceStartRef.current = null;
          }
        } else if (hasHeardVoiceRef.current && silenceStartRef.current === null) {
          silenceStartRef.current = now;
        }

        // Throttle React bar updates to ~24fps and mirror active voice bands symmetrically from center.
        if (ts - lastUiUpdate >= 42) {
          lastUiUpdate = ts;
          const half = WAVE_BAR_COUNT / 2;
          const voiceBins = Math.max(half, Math.floor(freqData.length * 0.58));
          const mirrored: number[] = new Array<number>(WAVE_BAR_COUNT);
          for (let dist = 0; dist < half; dist++) {
            const binStart = Math.floor((dist / half) * voiceBins);
            const binEnd = Math.max(binStart + 1, Math.floor(((dist + 1) / half) * voiceBins));
            let sum = 0;
            for (let k = binStart; k < binEnd; k++) {
              sum += freqData[k];
            }
            const norm = sum / ((binEnd - binStart) * 255);
            const envelope = 1 - (dist / half) * 0.42;
            const boost = Math.min(1, Math.max(0.14, (norm * 1.4 + rms * 1.15) * envelope));
            const rounded = Number(boost.toFixed(3));
            mirrored[half - 1 - dist] = rounded;
            mirrored[half + dist] = rounded;
          }
          setWaveLevels(mirrored);
        }

        analyserRafRef.current = window.requestAnimationFrame(tick);
      };

      analyserRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Audio meter is optional enhancement.
    }
  };

  const attachSpeechRecognition = (
    RecognitionCtor: SpeechRecognitionCtor,
    sessionSeq: number,
  ): boolean => {
    try {
      const rec = new RecognitionCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      rec.lang = speechLang;
      rec.onresult = (event) => {
        if (!isMountedRef.current || sessionSeqRef.current !== sessionSeq) return;
        const primaryParts: string[] = [];
        const alt1Parts: string[] = [];
        const alt2Parts: string[] = [];
        const confs: number[] = [];

        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const primaryAlt = result?.[0];
          const chunk = primaryAlt?.transcript?.trim();
          if (chunk) primaryParts.push(chunk);
          if (typeof primaryAlt?.confidence === 'number' && primaryAlt.confidence > 0 && result?.isFinal) {
            confs.push(primaryAlt.confidence);
          }
          const a1 = result?.[1]?.transcript?.trim();
          const a2 = result?.[2]?.transcript?.trim();
          if (a1) alt1Parts.push(a1);
          else if (chunk) alt1Parts.push(chunk);
          if (a2) alt2Parts.push(a2);
          else if (a1) alt2Parts.push(a1);
          else if (chunk) alt2Parts.push(chunk);
        }

        const sessionText = primaryParts.join(' ');
        if (sessionText) {
          webSpeechCapturedRef.current = true;
          if (streamerRef.current) {
            streamerRef.current.abort();
            streamerRef.current = null;
          }
        }
        latestSessionTranscriptRef.current = sessionText;
        const combined = mergeTranscriptOverlap(committedTranscriptRef.current, sessionText);
        setTranscript(combined);

        const nextSessionAlts = [alt1Parts.join(' '), alt2Parts.join(' ')].filter(Boolean);
        latestSessionAltsRef.current = nextSessionAlts;
        const combinedAlts = Array.from(
          new Set(
            [...committedAltsRef.current, ...nextSessionAlts].filter(
              (s) => s && s !== sessionText,
            ),
          ),
        );
        setAltTranscripts(combinedAlts);

        if (confs.length > 0) {
          confidenceSamplesRef.current = confs;
          const avg = confs.reduce((sum, v) => sum + v, 0) / confs.length;
          setRecognitionConfidence(Number(avg.toFixed(3)));
        }
      };
      rec.onerror = (err) => {
        if (!isMountedRef.current || sessionSeqRef.current !== sessionSeq) return;
        const code = err?.error || 'unavailable';
        const isFatal =
          code === 'not-allowed' ||
          code === 'service-not-allowed' ||
          code === 'audio-capture' ||
          code === 'network';
        if (isFatal) {
          fatalRecognitionErrorRef.current = true;
          const hasCapturedText =
            committedTranscriptRef.current.trim().length > 0 ||
            latestSessionTranscriptRef.current.trim().length > 0;
          if (!hasCapturedText) {
            setRecognitionUsed(false);
          }
          try {
            rec.onend = null;
            rec.stop();
          } catch {
            // Ignore stop errors on failed recognition instance.
          }
          recognitionRef.current = null;
        }
        setSpeechNotice(
          code === 'network'
            ? isLocalAsrAvailable()
              ? isLocalAsrReady()
                ? 'Live local Moonshine highlighting is active.'
                : 'Loading local Moonshine voice model for live highlighting...'
              : 'Live speech-to-text is blocked in this browser ("network"). Official Google Chrome or Microsoft Edge with internet access is needed for live transcription. Your voice recording, waveform, and pause timer are still running, and you can type what you read after stopping to score it.'
            : `Speech recognition reported "${code}". Your read-aloud timer is still running so you can finish your practice.`,
        );
      };
      rec.onend = () => {
        recognitionRef.current = null;
        if (!isMountedRef.current || sessionSeqRef.current !== sessionSeq) return;
        if (latestSessionTranscriptRef.current) {
          committedTranscriptRef.current = mergeTranscriptOverlap(
            committedTranscriptRef.current,
            latestSessionTranscriptRef.current,
          );
          latestSessionTranscriptRef.current = '';
        }
        if (latestSessionAltsRef.current.length > 0) {
          committedAltsRef.current = [...committedAltsRef.current, ...latestSessionAltsRef.current].slice(-6);
          latestSessionAltsRef.current = [];
        }
        if (
          isReadingRef.current &&
          !fatalRecognitionErrorRef.current &&
          recognitionRestartCountRef.current < 8
        ) {
          recognitionRestartCountRef.current += 1;
          attachSpeechRecognition(RecognitionCtor, sessionSeq);
        }
      };
      rec.start();
      recognitionRef.current = rec;
      return true;
    } catch {
      return false;
    }
  };

  const handleStartReading = async () => {
    if (!selectedParagraph) return;
    playSound('start');
    resetCurrentSession();
    setLastSaved(null);

    const activeSeq = sessionSeqRef.current;
    const now = Date.now();
    startMsRef.current = now;
    isReadingRef.current = true;
    setElapsedMs(0);
    setIsReading(true);

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (RecognitionCtor) {
      const started = attachSpeechRecognition(RecognitionCtor, activeSeq);
      if (started) {
        setRecognitionUsed(true);
      } else {
        setRecognitionUsed(false);
        setSpeechNotice(
          'Live speech recognition could not start in this browser. Your timer is active so you can read aloud and finish below.',
        );
      }
    } else {
      setRecognitionUsed(false);
      setSpeechNotice(
        'Live speech recognition is not supported in this browser. Read the paragraph out loud while the timer runs, then click Stop & Review.',
      );
    }

    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!isMountedRef.current || !isReadingRef.current || sessionSeqRef.current !== activeSeq) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        mediaStreamRef.current = stream;
        attachAudioMeter(stream, activeSeq);
        const recorder = new MediaRecorder(stream);
        audioChunksRef.current = [];
        recorder.ondataavailable = (evt) => {
          if (evt.data && evt.data.size > 0) {
            audioChunksRef.current.push(evt.data);
          }
        };
        recorder.onstop = () => {
          if (!isMountedRef.current || sessionSeqRef.current !== activeSeq) {
            audioChunksRef.current = [];
            return;
          }
          if (audioChunksRef.current.length > 0 && typeof URL.createObjectURL === 'function') {
            const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
            recordedBlobRef.current = blob;
            const nextUrl = URL.createObjectURL(blob);
            if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
            audioUrlRef.current = nextUrl;
            setAudioUrl(nextUrl);

            const hasWebSpeechText =
              webSpeechCapturedRef.current ||
              committedTranscriptRef.current.trim().length > 0 ||
              latestSessionTranscriptRef.current.trim().length > 0;
            const activeStreamer = streamerRef.current;
            streamerRef.current = null;
            if (hasWebSpeechText || !isLocalAsrAvailable()) {
              activeStreamer?.abort();
            } else {
              const job =
                activeStreamer && activeStreamer.hasSpeech() && isLocalAsrReady()
                  ? activeStreamer.flush()
                  : (() => {
                      activeStreamer?.abort();
                      return transcribeAudioBlobLocally(blob);
                    })();
              setIsTranscribingLocal(true);
              if (!localTranscriptRef.current) {
                setSpeechNotice('Finalizing local transcript with Moonshine...');
              }
              void job
                .then((text) => {
                  if (!isMountedRef.current || sessionSeqRef.current !== activeSeq) return;
                  const clean = text.trim();
                  if (clean) {
                    committedTranscriptRef.current = clean;
                    localTranscriptRef.current = clean;
                    setTranscript(clean);
                    setRecognitionUsed(true);
                    setSpeechNotice(null);
                    playSound('click');
                  } else if (!localTranscriptRef.current) {
                    setSpeechNotice('No speech detected in the recording. Try reading closer to the mic or type what you read below.');
                  }
                })
                .catch((err: unknown) => {
                  if (!isMountedRef.current || sessionSeqRef.current !== activeSeq) return;
                  if (isLocalAsrCancelledError(err)) return;
                  if (!localTranscriptRef.current) {
                    const msg = err instanceof Error ? err.message : 'Local transcription failed.';
                    setSpeechNotice(`Offline transcription failed (${msg}). You can type what you read below to score it.`);
                  }
                })
                .finally(() => {
                  if (isMountedRef.current && sessionSeqRef.current === activeSeq) {
                    setIsTranscribingLocal(false);
                  }
                });
            }
          } else {
            streamerRef.current?.abort();
            streamerRef.current = null;
          }
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      } catch {
        streamerRef.current?.abort();
        streamerRef.current = null;
        // Microphone recording is optional; keep read-aloud practice working without blocking.
      }
    }
  };

  const handleStopReading = () => {
    playSound('click');
    const finalElapsed = Math.max(0, Date.now() - startMsRef.current);
    setElapsedMs(finalElapsed);
    if (silenceStartRef.current !== null && hasHeardVoiceRef.current) {
      const trailingGap = Date.now() - silenceStartRef.current;
      if (trailingGap >= PAUSE_MIN_MS && trailingGap < finalElapsed * 0.8) {
        pauseCountRef.current += 1;
        if (trailingGap > longestPauseRef.current) {
          longestPauseRef.current = trailingGap;
        }
        setPauseCount(pauseCountRef.current);
        setLongestPauseMs(longestPauseRef.current);
      }
      silenceStartRef.current = null;
    }
    cleanupCaptureResources();
    setIsReading(false);
    setHasCompletedSession(true);
  };

  const speakText = (text: string, options?: { rate?: number; wordKey?: string }) => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      setSpeechNotice('Browser text-to-speech playback is not available in this environment.');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = availableVoices.length > 0 ? availableVoices : window.speechSynthesis.getVoices();
      const matchedVoice = findVoiceForLocale(voices, speechLang);
      if (matchedVoice) {
        utterance.voice = matchedVoice;
        utterance.lang = matchedVoice.lang;
      } else {
        utterance.lang = speechLang;
        const selectedLabel = ACCENT_OPTIONS.find((o) => o.code === speechLang)?.label ?? speechLang;
        setSpeechNotice(
          `No ${selectedLabel} voice is installed in this browser for audio playback. Using the system default voice.`,
        );
      }
      utterance.rate = options?.rate ?? 0.92;
      if (!options?.wordKey) {
        const wordOffsets: Array<{ start: number; end: number }> = [];
        const wordRe = /\S+/g;
        let match: RegExpExecArray | null = wordRe.exec(text);
        while (match) {
          wordOffsets.push({ start: match.index, end: match.index + match[0].length });
          match = wordRe.exec(text);
        }
        utterance.onboundary = (evt) => {
          if (typeof evt.charIndex !== 'number') return;
          const idx = wordOffsets.findIndex(
            (w) => evt.charIndex >= w.start && evt.charIndex < w.end,
          );
          if (idx >= 0) {
            setModelWordIdx(idx);
          }
        };
      }
      utterance.onend = () => {
        setIsSpeakingModel(false);
        setSpeakingWordKey(null);
        setModelWordIdx(null);
      };
      utterance.onerror = () => {
        setIsSpeakingModel(false);
        setSpeakingWordKey(null);
        setModelWordIdx(null);
      };
      if (options?.wordKey) {
        setIsSpeakingModel(false);
        setModelWordIdx(null);
        setSpeakingWordKey(options.wordKey);
      } else {
        setSpeakingWordKey(null);
        setModelWordIdx(0);
        setIsSpeakingModel(true);
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeakingModel(false);
      setSpeakingWordKey(null);
    }
  };

  const handleToggleModelAudio = () => {
    if (!selectedParagraph) return;
    if (isSpeakingModel) {
      stopModelAudio();
      return;
    }
    speakText(selectedParagraph.paragraph, { rate: 0.92 });
  };

  const handleHearWordSlow = (word: string, key: string) => {
    if (isReading) return;
    playSound('click');
    const clean = word.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '') || word;
    speakText(clean, { rate: 0.7, wordKey: key });
  };

  const commitSpeakingAttempt = () => {
    if (!selectedParagraph) return;
    const manualWords = countWords(transcript);
    const liveAutomation = detectAutomationSignals();
    const extraFlags: string[] = [];
    if (liveAutomation.detected) extraFlags.push('automated browser signal');
    if (untrustedEventRef.current) extraFlags.push('untrusted event');

    const authorship =
      !recognitionUsed && (manualWords > 0 || extraFlags.length > 0)
        ? (() => {
            const report = evaluateWritingAuthorship(
              {
                typedKeystrokes: keystrokesRef.current,
                burstInsertions: burstInsertionsRef.current,
                blockedPasteAttempts: blockedPasteRef.current,
              },
              manualWords,
            );
            return {
              typedKeystrokes: keystrokesRef.current,
              burstInsertions: burstInsertionsRef.current,
              blockedPasteAttempts: blockedPasteRef.current,
              flagged: report.flagged || extraFlags.length > 0,
              summary:
                extraFlags.length > 0
                  ? `${report.summary} (${extraFlags.join(', ')})`
                  : report.summary,
            };
          })()
        : undefined;

    const blobToSave = recordedBlobRef.current;
    let audioMeta: { audioRecordingId?: string; audioExpiresAt?: string; audioMimeType?: string } = {};
    if (blobToSave) {
      const audioId = `saudio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const { expiresAt } = buildSpeakingAudioExpiry();
      audioMeta = {
        audioRecordingId: audioId,
        audioExpiresAt: expiresAt,
        audioMimeType: blobToSave.type || 'audio/webm',
      };
      void saveSpeakingAudioRecording(audioId, blobToSave);
    }

    const saved = onSubmitSpeaking({
      paragraph: selectedParagraph,
      spokenTranscript: transcript,
      alternativeTranscripts: altTranscripts,
      recognitionConfidence,
      pauseCount: pauseCountRef.current,
      longestPauseMs: longestPauseRef.current,
      speechLang,
      ...audioMeta,
      durationMs: elapsedMs,
      recognitionUsed,
      ...(authorship ? { authorship } : {}),
    });
    playSound('success');
    setLastSaved(saved);
    setHasCompletedSession(false);
    setHumanHoldRequired(false);
    setHumanHoldProgress(0);
    untrustedEventRef.current = false;
  };

  const startSpeakingHold = (nativeEvt?: Event) => {
    if (isUntrustedBrowserEvent(nativeEvt)) {
      untrustedEventRef.current = true;
      return;
    }
    stopSpeakingHold(false);
    humanHoldStartRef.current = Date.now();
    humanHoldTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - humanHoldStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / 1000) * 100));
      setHumanHoldProgress(pct);
      if (elapsed >= 1000) {
        stopSpeakingHold(false);
        commitSpeakingAttempt();
      }
    }, 40);
  };

  const handleSaveAttempt = (nativeEvt?: Event) => {
    if (!selectedParagraph) return;
    if (liveEndMs !== null && Date.now() >= liveEndMs) return;
    if (isUntrustedBrowserEvent(nativeEvt)) {
      untrustedEventRef.current = true;
    }
    const liveAutomation = detectAutomationSignals();
    if (liveAutomation.detected || untrustedEventRef.current) {
      playSound('error');
      setHumanHoldRequired(true);
      setHumanHoldProgress(0);
      setIntegrityNotice(
        liveAutomation.reasons[0] ??
          'Automated or untrusted event detected. Hold for 1 second to verify human practice.',
      );
      return;
    }
    commitSpeakingAttempt();
  };

  const latestLiveSpeakingRef = useRef({
    isPracticing,
    selectedParagraph,
    isReading,
    hasCompletedSession,
    transcript,
    commitSpeakingAttempt,
    liveAssignment,
  });
  latestLiveSpeakingRef.current = {
    isPracticing,
    selectedParagraph,
    isReading,
    hasCompletedSession,
    transcript,
    commitSpeakingAttempt,
    liveAssignment,
  };

  useEffect(() => {
    if (liveEndMs === null || liveNowMs < liveEndMs || liveAutoHandledRef.current) return;
    liveAutoHandledRef.current = true;
    const latest = latestLiveSpeakingRef.current;
    const titleLabel = latest.liveAssignment?.title ? ` "${latest.liveAssignment.title}"` : '';
    const hadActivity =
      latest.isReading || latest.hasCompletedSession || latest.transcript.trim().length > 0;
    cleanupCaptureResources();
    setIsReading(false);
    if (latest.isPracticing && latest.selectedParagraph && hadActivity) {
      latest.commitSpeakingAttempt();
      setIsPracticing(false);
      setLiveAutoNotice(
        `Live assignment${titleLabel} time ended. Your speaking attempt was automatically submitted.`,
      );
    } else {
      setIsPracticing(false);
      setLiveAutoNotice(`Live assignment${titleLabel} time ended.`);
    }
  }, [liveEndMs, liveNowMs, cleanupCaptureResources]);

  const evaluation = useMemo(() => {
    if (!selectedParagraph) return null;
    return evaluateSpeakingReadAloud(selectedParagraph.paragraph, transcript, elapsedMs, {
      alternativeTranscripts: altTranscripts,
      recognitionConfidence,
      pauseCount,
      longestPauseMs,
      isReading,
    });
  }, [selectedParagraph, transcript, elapsedMs, altTranscripts, recognitionConfidence, pauseCount, longestPauseMs, isReading]);

  const latestAttemptByParagraph = useMemo(() => {
    const map = new Map<string, SpeakingAttempt>();
    for (const att of attempts) {
      const existing = map.get(att.paragraphId);
      if (
        !existing ||
        new Date(att.submittedAt).getTime() >= new Date(existing.submittedAt).getTime()
      ) {
        map.set(att.paragraphId, att);
      }
    }
    return map;
  }, [attempts]);

  const attemptsByParagraph = useMemo(() => {
    const map = new Map<string, number>();
    for (const att of attempts) {
      map.set(att.paragraphId, (map.get(att.paragraphId) ?? 0) + 1);
    }
    return map;
  }, [attempts]);

  const canSpeakModel =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const speakingAnalytics = useMemo(() => {
    const scopedParagraphs =
      selectedSection && selectedSection !== 'All'
        ? paragraphs.filter((p) => getSpeakingSection(p) === selectedSection)
        : paragraphs;
    const scopedAttempts =
      selectedSection && selectedSection !== 'All'
        ? attempts.filter((a) => getSpeakingSection(a) === selectedSection)
        : attempts;
    return computeSpeakingAnalytics({
      speakingParagraphs: scopedParagraphs,
      speakingAttempts: scopedAttempts,
    } as Parameters<typeof computeSpeakingAnalytics>[0]);
  }, [paragraphs, attempts, selectedSection]);

  const overviewStats = useMemo(() => {
    const pronVals = attempts
      .map((a) => a.pronunciationScore)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const clarityVals = attempts
      .map((a) => a.clarityScore)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const fluencyVals = attempts
      .map((a) => a.fluencyScore)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const avg = (list: number[]) =>
      list.length > 0 ? Math.round(list.reduce((s, n) => s + n, 0) / list.length) : null;
    const avgPron = avg(pronVals) ?? speakingAnalytics.avgMatchPercent;
    const avgClarity = avg(clarityVals) ?? speakingAnalytics.avgMatchPercent;
    const avgFluency = avg(fluencyVals);
    const totalStuck = attempts.reduce((sum, a) => sum + (a.stuckWords?.length ?? 0), 0);
    const recent = [...attempts]
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
      .slice(0, 4);
    const recentPace = [...recent].reverse();
    return {
      avgPron,
      avgClarity,
      avgFluency,
      totalStuck,
      recent,
      recentPace,
    };
  }, [attempts, speakingAnalytics.avgMatchPercent]);

  const activeWordEval =
    evaluation && selectedWordIdx !== null ? evaluation.wordEvaluations[selectedWordIdx] ?? null : null;

  const showReviewPanel = hasCompletedSession && !isReading && evaluation !== null;
  const mainPronScore = evaluation?.pronunciationScore ?? evaluation?.accuracyPercent ?? null;
  const selectedWords = useMemo(
    () => (selectedParagraph ? selectedParagraph.paragraph.trim().split(/\s+/).filter(Boolean) : []),
    [selectedParagraph],
  );

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="skill-title-row">
            <div className="skill-icon-box">
              <SkillIcon skill="speaking" size={18} />
            </div>
            <h1>Speaking Practice</h1>
          </div>
          <p className="page-subtitle skill-meta-line">
            Level {speakingAnalytics.level}/{speakingAnalytics.maxLevel} · {speakingAnalytics.levelCompletionPercent}% of Level {speakingAnalytics.level} Complete
          </p>
        </div>
        <div className="row-wrap">
          {liveAssignment && liveRemainingMs !== null && !liveExpired && (
            <span
              data-testid="live-speaking-timer"
              className="status-tag status-tag-blocked"
              style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}
            >
              Live Time Left: {formatTimerClock(liveRemainingMs)}
            </span>
          )}
          {!isPracticing ? (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  playSound('click');
                  setPhoneticsOpen((prev) => !prev);
                  setPronunciationOpen(false);
                }}
              >
                <span>{phoneticsOpen ? 'Hide Phonetics' : 'Practice Phonetics'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  playSound('click');
                  setPronunciationOpen((prev) => !prev);
                  setPhoneticsOpen(false);
                }}
              >
                <SpeakingIcon size={15} />
                <span>{pronunciationOpen ? 'Hide Pronunciation Coach' : 'Improve Pronunciation'}</span>
              </button>
              {selectedSection && selectedSection !== 'All' && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    playSound('click');
                    setSelectedSection(null);
                  }}
                >
                  <ArrowLeftIcon size={16} />
                  <span>All Sections</span>
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExitPractice}
            >
              <ArrowLeftIcon size={16} />
              <span>Back to Speaking</span>
            </button>
          )}
          {onBackToHome && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                playSound('click');
                onBackToHome();
              }}
            >
              <ArrowLeftIcon size={16} />
              <span>Back to Skill Lab</span>
            </button>
          )}
        </div>
      </div>

      {!isPracticing && phoneticsOpen && (
        <PhoneticsPracticePanel onClose={() => setPhoneticsOpen(false)} />
      )}

      {!isPracticing && pronunciationOpen && (
        <PronunciationCoachPanel onClose={() => setPronunciationOpen(false)} />
      )}

      {liveAutoNotice && (
        <p role="status" className="alert-inline-pass">
          {liveAutoNotice}
        </p>
      )}

      {!isPracticing ? (
        <>
          {!selectedSection && (
          <section className="panel-card scroll-reveal" aria-labelledby="speaking-sections-heading">
            <div className="section-header-row" style={{ marginBottom: '12px' }}>
              <div>
                <h2 id="speaking-sections-heading">Choose a Speaking Section</h2>
                <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                  Open any of the 5 speaking sections, including Role Play, Debates, and 2v2 / 3v3 Group Discussions. Recorded audio sent to teachers is saved for 3 months.
                </p>
              </div>
            </div>

            <div className="skills-grid">
              {sectionCards.map((card) => {
                const pct = card.total > 0 ? Math.round((card.done / card.total) * 100) : 0;
                return (
                  <article key={card.section} className="skill-card">
                    <div className="skill-card-head">
                      <div className="skill-identity">
                        <div className="skill-icon-box">
                          <SpeakingIcon size={18} />
                        </div>
                        <div>
                          <h3 style={{ fontSize: '1.02rem', margin: 0 }}>{card.section}</h3>
                          <span className="skill-format-tag">
                            {card.section === 'Group Discussions'
                              ? '2v2 / 3v3 Groups'
                              : card.section === 'Debates'
                                ? 'For vs Against'
                                : card.section === 'Role Play'
                                  ? 'Paired Booths'
                                  : `${card.total} Prompt${card.total === 1 ? '' : 's'}`}
                          </span>
                        </div>
                      </div>
                      <div className="skill-level-readout">
                        <span className="level-fraction">{pct}%</span>
                        <span className="level-tier-label">{card.done}/{card.total}</span>
                      </div>
                    </div>
                    <div className="row-wrap" style={{ gap: '6px', fontSize: '0.76rem' }}>
                      <span className="status-tag status-tag-neutral">Easy {card.easy}</span>
                      <span className="status-tag status-tag-neutral">Med {card.medium}</span>
                      <span className="status-tag status-tag-neutral">Hard {card.hard}</span>
                    </div>
                    <div style={{ marginTop: 'auto' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          playSound('click');
                          setSelectedSection(card.section);
                          const first = paragraphs.find((p) => getSpeakingSection(p) === card.section);
                          if (first) setSelectedId(first.id);
                        }}
                      >
                        Open {card.section}
                      </button>
                    </div>
                  </article>
                );
              })}
              <article key="role-play-studio" className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <SpeakingIcon size={18} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.02rem', margin: 0 }}>Role Play</h3>
                      <span className="skill-format-tag">Paired Booths · AI or Peer</span>
                    </div>
                  </div>
                </div>
                <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                  Practice live paired dialogues with classmates or an AI partner inside Speaking.
                </p>
                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('click');
                      setSelectedSection('Role Play');
                    }}
                  >
                    Open Role Play
                  </button>
                </div>
              </article>
            </div>
          </section>
          )}

          {selectedSection === 'Role Play' && (
            <div className="stack-md">
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    setSelectedSection(null);
                  }}
                >
                  <ArrowLeftIcon size={16} />
                  <span>Back to Speaking Sections</span>
                </button>
              </div>
              <RolePlayStudio
                session={session ?? { role: 'student', displayName: 'Student', signedInAt: new Date().toISOString() }}
                onRecordSession={onRecordArenaSession}
                onBackToHome={onBackToHome ?? (() => undefined)}
              />
            </div>
          )}

          {selectedSection === 'Debates' && (
            <div className="stack-md">
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    setSelectedSection(null);
                  }}
                >
                  <ArrowLeftIcon size={16} />
                  <span>Back to Speaking Sections</span>
                </button>
              </div>
              <DebateStudio
                session={session ?? { role: 'student', displayName: 'Student', signedInAt: new Date().toISOString() }}
                onRecordSession={onRecordArenaSession}
                onBackToHome={onBackToHome ?? (() => undefined)}
              />
            </div>
          )}

          {selectedSection === 'Group Discussions' && (
            <GroupDiscussionStudio
              session={session ?? { role: 'student', displayName: 'Student', signedInAt: new Date().toISOString() }}
              onRecordSession={onRecordArenaSession}
              onBack={() => {
                playSound('click');
                setSelectedSection(null);
              }}
            />
          )}

          {selectedSection && selectedSection !== 'Role Play' && selectedSection !== 'Debates' && selectedSection !== 'Group Discussions' && (
            <>
              <section className="panel-card panel-card-emphasis scroll-reveal" aria-label={`${selectedSection} controls`}>
                <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                  <div>
                    <h2 style={{ fontSize: '1.35rem', margin: 0 }}>{selectedSection}</h2>
                    <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                      {visibleParagraphs.length} passage{visibleParagraphs.length === 1 ? '' : 's'} available in this section.
                    </p>
                  </div>
                  <div className="row-wrap" style={{ gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={visibleParagraphs.length === 0 || liveExpired}
                      onClick={() => handleStartPractice(visibleParagraphs[0]?.id)}
                    >
                      {liveExpired
                        ? 'Live Window Ended'
                        : visibleParagraphs.length === 0
                          ? 'No Prompts Yet'
                          : 'Practice Now'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        playSound('click');
                        setSelectedSection(null);
                      }}
                    >
                      <ArrowLeftIcon size={16} />
                      <span>Back to Speaking Sections</span>
                    </button>
                  </div>
                </div>
              </section>

          <section className="panel-card scroll-reveal" aria-labelledby="speaking-progress-heading">
            <div className="section-header-row" style={{ marginBottom: '12px' }}>
              <div>
                <h2 id="speaking-progress-heading">
                  {selectedSection && selectedSection !== 'All'
                    ? `${selectedSection} Analytics & Progression`
                    : 'Skill Progression'}
                </h2>
                <p className="muted-copy">
                  {speakingAnalytics.completedParagraphs} of {speakingAnalytics.totalParagraphs} read-aloud
                  passage{speakingAnalytics.totalParagraphs === 1 ? '' : 's'} practiced ·{' '}
                  {speakingAnalytics.reviewedSessions} teacher reviewed
                </p>
              </div>
              <div className="row-wrap">
                {deadlineDueDate && speakingAnalytics.completionPercent < 100 && (() => {
                  const label = formatDueDateLabel(deadlineDueDate);
                  if (!label) return null;
                  const overdue = isDueDateOverdue(deadlineDueDate);
                  return (
                    <span className={`status-tag ${overdue ? 'status-tag-blocked' : 'status-tag-neutral'}`}>
                      Due: {label}
                      {overdue ? ' (Overdue)' : ''}
                    </span>
                  );
                })()}
                <span className="bento-total-readout">
                  <strong>Level {speakingAnalytics.level}/{speakingAnalytics.maxLevel}: {speakingAnalytics.levelCompletedCount}/{speakingAnalytics.levelTotalCount}</strong> ({speakingAnalytics.levelCompletionPercent}%) · Overall {speakingAnalytics.completedParagraphs}/{speakingAnalytics.totalParagraphs}
                </span>
              </div>
            </div>

            <progress
              className="skill-progress-bar skill-progress-bar-lg"
              value={speakingAnalytics.levelCompletionPercent}
              max={100}
              aria-label={`Speaking Level ${speakingAnalytics.level} completion ${speakingAnalytics.levelCompletionPercent}%`}
            />
          </section>

          <section className="bento-charts-grid" aria-label="Speaking analytics">
            <div className="bento-left-column">
              <div className="bento-top-pair">
                <article className="bento-card scroll-reveal">
                  <div className="bento-card-head">
                    <h2 className="bento-card-title">Pronunciation &amp; Match</h2>
                    <span className="bento-total-readout">
                      {speakingAnalytics.totalSessions} Session{speakingAnalytics.totalSessions === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="kpi-pair">
                    <div className="kpi-item">
                      <span className={overviewStats.avgPron !== null && overviewStats.avgPron >= 70 ? 'kpi-triangle-up' : 'kpi-dot-muted'} aria-hidden="true">
                        {overviewStats.avgPron !== null && overviewStats.avgPron >= 70 ? '▲' : '•'}
                      </span>
                      <span className="kpi-value">
                        {overviewStats.avgPron !== null ? `${overviewStats.avgPron}%` : '--'}
                      </span>
                      <span className="kpi-label">Pronunciation</span>
                    </div>
                    <div className="kpi-item">
                      <span className="kpi-dot-muted" aria-hidden="true">•</span>
                      <span className="kpi-value">
                        {speakingAnalytics.avgMatchPercent !== null
                          ? `${speakingAnalytics.avgMatchPercent}%`
                          : '--'}
                      </span>
                      <span className="kpi-label">Word Match</span>
                    </div>
                  </div>

                  <div className="sparkline-wrap">
                    {speakingAnalytics.totalSessions === 0 ? (
                      <p className="sparkline-empty">Complete a read-aloud session to score pronunciation</p>
                    ) : (
                      <div className="single-attempt-bars">
                        <div className="single-bar-row">
                          <span className="single-bar-label">Pron</span>
                          <div className="single-bar-track">
                            <span
                              className="single-bar-fill fill-lime spk-bar-anim"
                              style={{ width: `${overviewStats.avgPron ?? 0}%` }}
                            />
                          </div>
                          <span className="single-bar-val">{overviewStats.avgPron ?? 0}%</span>
                        </div>
                        <div className="single-bar-row">
                          <span className="single-bar-label">Clear</span>
                          <div className="single-bar-track">
                            <span
                              className="single-bar-fill fill-orange spk-bar-anim"
                              style={{ width: `${overviewStats.avgClarity ?? 0}%` }}
                            />
                          </div>
                          <span className="single-bar-val">{overviewStats.avgClarity ?? 0}%</span>
                        </div>
                      </div>
                    )}
                  </div>
                </article>

                <article className="bento-card scroll-reveal">
                  <div className="bento-card-head">
                    <h2 className="bento-card-title">Fluency &amp; Pace</h2>
                    <span className="bento-total-readout">Ideal 95 to 175</span>
                  </div>

                  <div className="kpi-pair">
                    <div className="kpi-item">
                      <span className={speakingAnalytics.avgWpm !== null ? 'kpi-triangle-up' : 'kpi-dot-muted'} aria-hidden="true">
                        {speakingAnalytics.avgWpm !== null ? '▲' : '•'}
                      </span>
                      <span className="kpi-value">
                        {speakingAnalytics.avgWpm !== null ? `${speakingAnalytics.avgWpm}` : '--'}
                        {speakingAnalytics.avgWpm !== null && <span className="kpi-unit"> WPM</span>}
                      </span>
                      <span className="kpi-label">Avg Pace</span>
                    </div>
                    <div className="kpi-item">
                      <span className="kpi-dot-muted" aria-hidden="true">•</span>
                      <span className="kpi-value">
                        {overviewStats.avgFluency !== null ? `${overviewStats.avgFluency}%` : '--'}
                      </span>
                      <span className="kpi-label">Fluency</span>
                    </div>
                  </div>

                  <div className="spk-pace-stage">
                    {overviewStats.recentPace.length === 0 ? (
                      <p className="sparkline-empty">Pace bars appear after your first session</p>
                    ) : (
                      <>
                        <div className="spk-pace-capsules">
                          {overviewStats.recentPace.map((att) => {
                            const wpm = att.wordsPerMinute ?? 0;
                            const pct = Math.min(100, Math.max(18, Math.round((wpm / 190) * 100)));
                            const isGood = wpm >= 95 && wpm <= 175;
                            return (
                              <div key={att.id} className="spk-pace-col" title={`${att.title}: ${wpm} WPM`}>
                                <span className="spk-pace-val">{wpm > 0 ? `${wpm}` : '--'}</span>
                                <div className="spk-pace-track">
                                  <span
                                    className={`spk-pace-fill ${isGood ? 'is-ideal' : 'is-warn'}`}
                                    style={{ height: `${wpm > 0 ? pct : 14}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="spk-pace-floor" aria-hidden="true" />
                        <div className="spk-pace-labels" aria-hidden="true">
                          {overviewStats.recentPace.map((att, idx) => (
                            <span key={`lbl-${att.id}`} className="spk-pace-label">S{idx + 1}</span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </article>
              </div>

              <article className="bento-card scroll-reveal">
                <div className="bento-card-head">
                  <h2 className="bento-card-title">Coaching Summary</h2>
                  <span className="bento-total-readout">
                    Passages: <strong>{paragraphs.length}</strong>
                  </span>
                </div>

                <div className="spk-summary-kpis">
                  <div className="spk-mini-kpi">
                    <strong className="tone-lime">{speakingAnalytics.verifiedSessions}</strong>
                    <span>Verified</span>
                  </div>
                  <div className="spk-mini-kpi">
                    <strong>{speakingAnalytics.reviewedSessions}</strong>
                    <span>Reviewed</span>
                  </div>
                  <div className="spk-mini-kpi">
                    <strong className={overviewStats.totalStuck > 0 ? 'tone-orange' : ''}>
                      {overviewStats.totalStuck}
                    </strong>
                    <span>Focus Words</span>
                  </div>
                </div>

                {overviewStats.recent.length > 0 ? (
                  <ul className="spk-recent-list">
                    {overviewStats.recent.map((att) => {
                      const mainScore = att.pronunciationScore ?? att.accuracyPercent;
                      return (
                        <li key={att.id} className="spk-recent-row">
                          <div className="spk-recent-main">
                            <strong>{att.title}</strong>
                            <span className="muted-copy">
                              {formatDurationLabel(att.durationMs)}
                              {att.wordsPerMinute !== null ? ` · ${att.wordsPerMinute} WPM` : ''}
                              {att.stuckWords && att.stuckWords.length > 0
                                ? ` · ${att.stuckWords.length} focus word${att.stuckWords.length === 1 ? '' : 's'}`
                                : ''}
                            </span>
                          </div>
                          <span className={`spk-score-chip ${scoreToneClass(mainScore)}`}>
                            {mainScore !== null && mainScore !== undefined ? `${mainScore}%` : 'Done'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                    Record your first read-aloud session to unlock pronunciation scores and tricky-word coaching.
                  </p>
                )}
              </article>
            </div>

            <article className="bento-card bento-card-tall scroll-reveal">
              <div className="bento-card-head">
                <h2 className="bento-card-title">Paragraph Overview</h2>
                <span className="bento-total-readout">
                  <strong>{visibleParagraphs.length}</strong> Passage{visibleParagraphs.length === 1 ? '' : 's'}
                </span>
              </div>

              {visibleParagraphs.length === 0 ? (
                <div className="empty-state-box">
                  <h3>{paragraphs.length === 0 ? 'No Passages Active' : 'No Passages Match Search'}</h3>
                  <p className="muted-copy">
                    {paragraphs.length === 0
                      ? 'Published speaking passages appear here once assigned by your teacher.'
                      : 'Clear your search filter to view speaking passages.'}
                  </p>
                </div>
              ) : (
                <ul className="topic-clean-list">
                  {visibleParagraphs.map((p) => {
                    const count = attemptsByParagraph.get(p.id) ?? 0;
                    const latestAtt = latestAttemptByParagraph.get(p.id);
                    const lastScore = latestAtt
                      ? (latestAtt.pronunciationScore ?? latestAtt.accuracyPercent)
                      : null;
                    return (
                      <li key={p.id} className="topic-clean-row">
                        <div className="topic-clean-head">
                          <div className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
                            <span
                              className={`status-tag ${isDefaultClslPrompt(p) ? 'status-tag-neutral' : 'status-tag-passed'}`}
                              style={{ fontSize: '0.7rem' }}
                            >
                              {getPromptAuthorLabel(p)}
                            </span>
                            <strong className="topic-clean-name">{p.title}</strong>
                          </div>
                          {lastScore !== null && lastScore !== undefined && (
                            <span className={`topic-clean-pct ${lastScore >= 80 ? 'is-done' : ''}`}>
                              {lastScore}%
                            </span>
                          )}
                        </div>
                        <progress
                          className="skill-progress-bar topic-clean-bar"
                          value={lastScore ?? 0}
                          max={100}
                          aria-label={`${p.title} progress ${lastScore ?? 0}%`}
                        />
                        <div className="topic-clean-foot">
                          <span>
                            {p.topic} · {countWords(p.paragraph)}w · {count} session{count === 1 ? '' : 's'}
                          </span>
                          <button
                            type="button"
                            className="topic-clean-btn"
                            disabled={liveExpired || (!selectedSection && !initialPracticing)}
                            onClick={() => {
                              if (!selectedSection) setSelectedSection(getSpeakingSection(p));
                              handleStartPractice(p.id);
                            }}
                          >
                            {!selectedSection && !initialPracticing ? 'Select Section Above' : 'Practice Passage'}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          </section>
            </>
          )}
        </>
      ) : (
        <>
          {paragraphs.length === 0 ? (
            <div className="empty-state-box">
              <SpeakingIcon size={24} />
              <h2>No Speaking Paragraphs Published Yet</h2>
              <p className="muted-copy">
                Ask your teacher to add a read-aloud paragraph in Teacher Studio under the Speaking tab.
              </p>
            </div>
          ) : (
            <div className="home-hero-grid">
              <section className="bento-card spk-studio-card scroll-reveal" aria-labelledby="speaking-stage-heading">
                {selectedParagraph ? (
                  <div className="spk-studio-stack">
                    <div className="section-header-row" style={{ marginBottom: 0 }}>
                      <div>
                        <div className="row-wrap" style={{ gap: '8px', marginBottom: '8px' }}>
                          <span className="status-tag status-tag-neutral">{selectedParagraph.topic}</span>
                          {isReading && (
                            <span className="spk-live-pill">
                              <span className="spk-live-dot" aria-hidden="true" />
                              Listening
                            </span>
                          )}
                          {(localAsr.status === 'downloading' || localAsr.status === 'loading') && (
                            <span className="spk-meta-chip">
                              {localAsr.status === 'downloading'
                                ? `Voice model ${localAsr.percent}%`
                                : 'Loading voice model'}
                            </span>
                          )}
                          {isTranscribingLocal && (
                            <span className="spk-meta-chip">Transcribing...</span>
                          )}
                        </div>
                        <h2 id="speaking-stage-heading">{selectedParagraph.title}</h2>
                      </div>

                      <div className="row-wrap" style={{ gap: '8px' }}>
                        <label className="filter-pill-wrap" title="Choose speech recognition accent">
                          <span className="filter-pill-prefix">Accent:</span>
                          <select
                            className="filter-pill-select"
                            aria-label="Speech accent"
                            value={speechLang}
                            disabled={isReading}
                            onChange={(e) => {
                              playSound('click');
                              setSpeechLang(e.target.value);
                            }}
                          >
                            {ACCENT_OPTIONS.map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <span
                          className={`question-timer-pill ${isReading ? 'is-live' : ''}`}
                          data-testid="speaking-timer"
                          aria-label={`Speaking timer: ${formatTimerClock(elapsedMs)}`}
                        >
                          <TimerIcon size={15} />
                          <span>Timer: {formatTimerClock(elapsedMs)}</span>
                        </span>
                      </div>
                    </div>

                    {/* Architectural Studio Acoustic Console */}
                    <div className={`spk-wave-stage ${isReading ? 'is-recording' : ''} ${isSpeakingModel ? 'is-model' : ''}`}>
                      <div className="spk-console-cap" aria-hidden="true" />
                      <div className="spk-console-body">
                        <div className="spk-mic-bay">
                          <button
                            type="button"
                            className={`spk-mic-orb ${isReading ? 'is-recording' : ''}`}
                            disabled={liveExpired}
                            aria-label={isReading ? 'Stop recording and review' : 'Start microphone reading'}
                            onClick={isReading ? handleStopReading : handleStartReading}
                          >
                            {isReading ? <StopIcon size={18} /> : <SpeakingIcon size={21} />}
                          </button>
                        </div>

                        <div className="spk-meter-deck" aria-hidden="true">
                          <div
                            className={`spk-eq-bars ${isReading && !hasLiveMeter ? 'is-fallback-wave' : ''} ${isSpeakingModel ? 'is-model-wave' : ''}`}
                          >
                            {waveLevels.map((lvl, idx) => (
                              <span
                                key={idx}
                                className="spk-eq-bar"
                                style={{
                                  transform: `scaleY(${isReading ? lvl : isSpeakingModel ? 0.48 : 0.12})`,
                                  animationDelay: `${(idx % 7) * 85}ms`,
                                }}
                              />
                            ))}
                          </div>
                          <div className="spk-meter-plinth" />
                        </div>

                        <div className="spk-wave-meta">
                          <span className="spk-console-state">
                            {isReading ? 'Live' : isSpeakingModel ? 'Model' : 'Ready'}
                          </span>
                          <span className="spk-console-sub">
                            {isReading
                              ? `Pauses: ${pauseCount}${longestPauseMs > 0 ? ` · ${(longestPauseMs / 1000).toFixed(1)}s` : ''}`
                              : isSpeakingModel
                                ? 'Playing audio'
                                : `${selectedWords.length} words`}
                          </span>
                        </div>
                      </div>
                      <div className="spk-console-base" aria-hidden="true" />
                    </div>

                    {/* Flat Obsidian Teleprompter Deck */}
                    {(() => {
                      const hasSpoken = Boolean(transcript.trim());
                      const lastMatchedIdx = evaluation?.lastMatchedTargetIndex ?? -1;
                      const activeCursorIdx = isReading
                        ? hasSpoken
                          ? lastMatchedIdx < 0
                            ? 0
                            : (evaluation?.activeWordIndex ?? -1)
                          : 0
                        : isSpeakingModel
                          ? modelWordIdx
                          : null;
                      const totalCount = selectedWords.length;
                      const railPercent = isSpeakingModel
                        ? totalCount > 0 && modelWordIdx !== null
                          ? Math.min(100, Math.round(((modelWordIdx + 1) / totalCount) * 100))
                          : 0
                        : isReading
                          ? hasSpoken
                            ? (evaluation?.progressPercent ?? 0)
                            : 0
                          : hasSpoken
                            ? evaluation?.accuracyPercent ?? 0
                            : 0;
                      const headModeLabel = isReading
                        ? 'Live Tracking'
                        : isSpeakingModel
                          ? 'Model Playback'
                          : hasSpoken
                            ? 'Session Review'
                            : 'Read Aloud';

                      return (
                        <article
                          className={`spk-passage-box ${isReading ? 'is-live' : ''}`}
                          aria-label={`Read-aloud paragraph: ${selectedParagraph.title}`}
                        >
                          <div className="spk-teleprompter-rail" aria-hidden="true">
                            <span
                              className="spk-teleprompter-fill"
                              style={{ width: `${railPercent}%` }}
                            />
                          </div>
                          <div className="spk-teleprompter-head">
                            <span>{headModeLabel}</span>
                            <span>
                              {isSpeakingModel && modelWordIdx !== null ? (
                                <>
                                  <strong>{modelWordIdx + 1}</strong>/{totalCount}
                                </>
                              ) : hasSpoken ? (
                                <>
                                  <strong>{evaluation?.matchedWordCount ?? 0}</strong>/{totalCount} Matched
                                </>
                              ) : (
                                `${totalCount} Words`
                              )}
                            </span>
                          </div>
                          <div className="spk-passage-body">
                            <p className="passage-paragraph spk-passage-text">
                              {selectedWords.map((word, idx, arr) => {
                                const we = evaluation?.wordEvaluations[idx];
                                const rawStatus = hasSpoken && we ? we.status : 'idle';
                                const status =
                                  isReading && idx > lastMatchedIdx && (rawStatus === 'missed' || rawStatus === 'approx')
                                    ? 'idle'
                                    : rawStatus;
                                const isSelected = selectedWordIdx === idx;
                                const isHearingThis = speakingWordKey === `passage-${idx}`;
                                const isModelActive = isSpeakingModel && modelWordIdx === idx;
                                const isCursor = isReading && activeCursorIdx === idx && status !== 'exact';
                                const isAhead =
                                  isReading &&
                                  activeCursorIdx !== null &&
                                  activeCursorIdx >= 0 &&
                                  idx > activeCursorIdx &&
                                  status === 'idle';
                                return (
                                  <span key={`${idx}-${word}`}>
                                    <button
                                      type="button"
                                      className={`spk-word-token is-${status} ${isAhead ? 'is-ahead' : ''} ${isCursor ? 'is-cursor' : ''} ${isModelActive ? 'is-model-word' : ''} ${isSelected ? 'is-selected' : ''} ${isHearingThis ? 'is-hearing' : ''}`}
                                      title={
                                        status === 'approx' && we?.heard
                                          ? `Heard "${we.heard}" · Click to hear slow (${we.syllables})`
                                          : status === 'missed'
                                            ? `Not detected · Click to hear slow (${we?.syllables ?? word})`
                                            : 'Click to hear word slowly'
                                      }
                                      onClick={() => {
                                        setSelectedWordIdx(idx);
                                        if (!isReading && canSpeakModel) {
                                          handleHearWordSlow(word, `passage-${idx}`);
                                        }
                                      }}
                                    >
                                      {word}
                                    </button>
                                    {idx < arr.length - 1 ? ' ' : ''}
                                  </span>
                                );
                              })}
                            </p>

                            {activeWordEval && !isReading && (
                              <div className="spk-word-popover" role="status">
                                <div className="row-wrap" style={{ gap: '8px' }}>
                                  <strong>{activeWordEval.raw}</strong>
                                  <span className="spk-syllable-chip">{activeWordEval.syllables}</span>
                                  {transcript.trim().length > 0 && (
                                    <span className={`spk-status-mini is-${activeWordEval.status}`}>
                                      {activeWordEval.status === 'exact'
                                        ? 'Clear'
                                        : activeWordEval.status === 'approx'
                                          ? `Almost (heard "${activeWordEval.heard}")`
                                          : 'Not detected'}
                                    </span>
                                  )}
                                </div>
                                {canSpeakModel && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleHearWordSlow(activeWordEval.raw, `pop-${activeWordEval.index}`)}
                                  >
                                    Hear Slow
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })()}

                    <div className="row-wrap" style={{ gap: '10px' }}>
                      {!isReading ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={liveExpired}
                          onClick={handleStartReading}
                        >
                          {hasCompletedSession || lastSaved ? 'Read Aloud Again' : 'Start Reading Aloud'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-mistake"
                          onClick={handleStopReading}
                        >
                          Stop &amp; Review
                        </button>
                      )}

                      {canSpeakModel && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={isReading}
                          title={isReading ? 'Stop reading aloud before playing model audio' : undefined}
                          onClick={handleToggleModelAudio}
                        >
                          {isSpeakingModel ? 'Stop Model Audio' : 'Hear Model Pronunciation'}
                        </button>
                      )}
                    </div>

                    {speechNotice && (
                      <p role="status" className="spk-notice-bar">
                        {speechNotice}
                      </p>
                    )}

                    {/* Sculpted Pronunciation & Fluency Scorecard Pillars */}
                    {showReviewPanel && transcript.trim().length > 0 && (
                      <div className="spk-scorecard" aria-label="Pronunciation and fluency evaluation">
                        <div className="spk-scorecard-grid">
                          <div className="spk-monument">
                            <div className={`spk-monument-cap ${scoreToneClass(mainPronScore)}`} aria-hidden="true" />
                            <div className="spk-monument-body">
                              <strong className={`spk-monument-score ${scoreToneClass(mainPronScore)}`}>
                                {evaluation.pronunciationScore !== null
                                  ? evaluation.pronunciationScore
                                  : '--'}
                              </strong>
                              <span className="spk-monument-label">Score</span>
                              <span className="spk-monument-sub">Pronunciation</span>
                            </div>
                          </div>

                          <div className="spk-pillar-stage">
                            <div className="spk-pillars-row">
                              <div className="spk-pillar-col">
                                <span className="spk-pillar-val">
                                  {evaluation.accuracyPercent !== null
                                    ? `${evaluation.accuracyPercent}% (${evaluation.matchedWordCount}/${evaluation.targetWords.length})`
                                    : '--'}
                                </span>
                                <div className="spk-pillar-shaft" aria-hidden="true">
                                  <span className="spk-pillar-tick" style={{ bottom: '25%' }} />
                                  <span className="spk-pillar-tick" style={{ bottom: '50%' }} />
                                  <span className="spk-pillar-tick" style={{ bottom: '75%' }} />
                                  <span
                                    className="spk-pillar-fill"
                                    style={{ height: scoreAnimated ? `${evaluation.accuracyPercent ?? 0}%` : '0%' }}
                                  />
                                </div>
                              </div>

                              <div className="spk-pillar-col">
                                <span className="spk-pillar-val">
                                  {evaluation.clarityScore !== null ? `${evaluation.clarityScore}%` : '--'}
                                </span>
                                <div className="spk-pillar-shaft" aria-hidden="true">
                                  <span className="spk-pillar-tick" style={{ bottom: '25%' }} />
                                  <span className="spk-pillar-tick" style={{ bottom: '50%' }} />
                                  <span className="spk-pillar-tick" style={{ bottom: '75%' }} />
                                  <span
                                    className="spk-pillar-fill fill-white"
                                    style={{ height: scoreAnimated ? `${evaluation.clarityScore ?? 0}%` : '0%' }}
                                  />
                                </div>
                              </div>

                              <div className="spk-pillar-col">
                                <span className="spk-pillar-val">
                                  {evaluation.fluencyScore !== null ? `${evaluation.fluencyScore}%` : '--'}
                                </span>
                                <div className="spk-pillar-shaft" aria-hidden="true">
                                  <span className="spk-pillar-tick" style={{ bottom: '25%' }} />
                                  <span className="spk-pillar-tick" style={{ bottom: '50%' }} />
                                  <span className="spk-pillar-tick" style={{ bottom: '75%' }} />
                                  <span
                                    className="spk-pillar-fill fill-orange"
                                    style={{ height: scoreAnimated ? `${evaluation.fluencyScore ?? 0}%` : '0%' }}
                                  />
                                </div>
                              </div>
                            </div>
                            <div className="spk-pillar-floor" aria-hidden="true" />
                            <div className="spk-pillar-labels" aria-hidden="true">
                              <span className="spk-pillar-label">Word Match</span>
                              <span className="spk-pillar-label">Clarity</span>
                              <span className="spk-pillar-label">Fluency</span>
                            </div>
                          </div>
                        </div>

                        <div className="spk-metric-strip">
                          <span className="spk-meta-chip">
                            {evaluation.wordsPerMinute !== null
                              ? `${evaluation.wordsPerMinute} WPM · ${paceStatusLabel(evaluation.paceStatus)}`
                              : paceStatusLabel(evaluation.paceStatus)}
                          </span>
                          {evaluation.fillerWords.length > 0 && (
                            <span className="spk-meta-chip is-warn">
                              Fillers: {evaluation.fillerWords.length} ({Array.from(new Set(evaluation.fillerWords)).slice(0, 3).join(', ')})
                            </span>
                          )}
                          {evaluation.repeatedWords.length > 0 && (
                            <span className="spk-meta-chip is-warn">
                              Repeats: {evaluation.repeatedWords.length} ({Array.from(new Set(evaluation.repeatedWords)).slice(0, 2).join(', ')})
                            </span>
                          )}
                          {pauseCount > 0 && (
                            <span className="spk-meta-chip is-warn">
                              Pauses: {pauseCount} (max {(longestPauseMs / 1000).toFixed(1)}s)
                            </span>
                          )}
                        </div>

                        <div className="spk-coach-box">
                          <div className="row-between" style={{ marginBottom: '10px' }}>
                            <strong className="spk-coach-title">
                              {evaluation.stuckWords.length > 0
                                ? `Where You Got Stuck (${evaluation.stuckWords.length})`
                                : 'Clean Delivery'}
                            </strong>
                            <span className="muted-copy" style={{ fontSize: '0.76rem', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                              {evaluation.approxWordCount} almost · {evaluation.missedWordCount} missed
                            </span>
                          </div>

                          {evaluation.stuckWords.length === 0 ? (
                            <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                              Every word matched cleanly.
                            </p>
                          ) : (
                            <div className="spk-stuck-grid">
                              {evaluation.stuckWords.slice(0, 8).map((item) => {
                                const isPlaying = speakingWordKey === `stuck-${item.index}`;
                                return (
                                  <div key={item.index} className={`spk-stuck-card is-${item.status}`}>
                                    <div className="spk-stuck-text">
                                      <strong>{item.word}</strong>
                                      <span className="spk-syllable-chip">{item.syllables}</span>
                                      <span className="muted-copy" style={{ fontSize: '0.72rem' }}>
                                        {item.status === 'approx' && item.heard
                                          ? `Heard "${item.heard}"`
                                          : 'Skipped / unclear'}
                                      </span>
                                    </div>
                                    {canSpeakModel && (
                                      <button
                                        type="button"
                                        className={`btn btn-secondary btn-sm ${isPlaying ? 'is-hearing' : ''}`}
                                        onClick={() => handleHearWordSlow(item.word, `stuck-${item.index}`)}
                                      >
                                        {isPlaying ? 'Playing' : 'Hear'}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {(isReading || hasCompletedSession || transcript.length > 0) && (
                      <div className="spk-transcript-panel">
                        <div className="field-group">
                          <label htmlFor="speaking-transcript-box">
                            {recognitionUsed
                              ? 'Captured Spoken Transcript'
                              : 'Spoken Transcript Check (Optional if mic speech recognition is unavailable)'}
                          </label>
                          <textarea
                            id="speaking-transcript-box"
                            className="field-control"
                            style={{ minBlockSize: '84px' }}
                            value={transcript}
                            readOnly={recognitionUsed || !hasCompletedSession}
                            spellCheck={false}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="off"
                            translate="no"
                            data-gramm="false"
                            data-gramm_editor="false"
                            data-enable-grammarly="false"
                            data-ms-editor="false"
                            onCompositionStart={() => {
                              isComposingRef.current = true;
                            }}
                            onCompositionEnd={() => {
                              isComposingRef.current = false;
                            }}
                            onKeyDown={(e) => {
                              if (recognitionUsed || !hasCompletedSession) return;
                              if (isUntrustedBrowserEvent(e.nativeEvent)) {
                                untrustedEventRef.current = true;
                                return;
                              }
                              if (e.ctrlKey || e.metaKey || e.altKey) return;
                              if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter' || e.key === 'Delete') {
                                keystrokesRef.current += 1;
                              }
                            }}
                            onBeforeInput={(e) => {
                              if (recognitionUsed || !hasCompletedSession) return;
                              const native = e.nativeEvent as InputEvent;
                              if (
                                native.inputType === 'insertFromPaste' ||
                                native.inputType === 'insertFromDrop' ||
                                native.inputType === 'insertFromPasteAsQuotation'
                              ) {
                                e.preventDefault();
                                blockedPasteRef.current += 1;
                                playSound('error');
                                setIntegrityNotice('Paste or drop insertion is blocked in Speaking transcript verification.');
                              }
                            }}
                            onChange={(e) => {
                              if (recognitionUsed || !hasCompletedSession) return;
                              const nextVal = e.target.value;
                              if (isBurstInsertion(transcript, nextVal, isComposingRef.current)) {
                                burstInsertionsRef.current += 1;
                                setIntegrityNotice('Bulk transcript insertion without keystrokes was flagged for your teacher.');
                              }
                              setTranscript(nextVal);
                            }}
                            placeholder={
                              isReading
                                ? recognitionUsed
                                  ? 'Listening as you read the paragraph out loud...'
                                  : 'Live transcription unavailable here. Keep reading; stop when done to type your transcript or play back your recording.'
                                : 'Captured speech transcript appears here, or type what you read aloud to check pronunciation.'
                            }
                          />
                        </div>

                        {integrityNotice && (
                          <p role="status" className="alert-inline-error">
                            {integrityNotice}
                          </p>
                        )}

                        {audioUrl && (
                          <div className="field-group">
                            <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Playback Your Recording</span>
                            <audio controls src={audioUrl} style={{ width: '100%' }} />
                          </div>
                        )}

                        {hasCompletedSession && !isReading && (
                          <div className="stack-sm">
                            {humanHoldRequired && (
                              <div className="human-gate-card" role="region" aria-label="Speaking human presence verification">
                                <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                                  Press and hold the button for 1 second to verify human speaking practice before saving.
                                </p>
                                <button
                                  type="button"
                                  className="hold-verify-btn"
                                  onPointerDown={(e) => startSpeakingHold(e.nativeEvent)}
                                  onPointerUp={() => stopSpeakingHold(true)}
                                  onPointerLeave={() => stopSpeakingHold(true)}
                                  onPointerCancel={() => stopSpeakingHold(true)}
                                  onKeyDown={(e) => {
                                    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                                      e.preventDefault();
                                      startSpeakingHold(e.nativeEvent);
                                    }
                                  }}
                                  onKeyUp={(e) => {
                                    if (e.key === ' ' || e.key === 'Enter') {
                                      stopSpeakingHold(true);
                                    }
                                  }}
                                >
                                  {humanHoldProgress > 0 && (
                                    <span
                                      className="hold-verify-fill"
                                      style={{ width: `${humanHoldProgress}%` }}
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className="hold-verify-label">
                                    {humanHoldProgress > 0
                                      ? `Verifying (${humanHoldProgress}%)...`
                                      : 'Hold to Verify Human Practice'}
                                  </span>
                                </button>
                              </div>
                            )}
                            <div>
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={liveExpired || isTranscribingLocal}
                                onClick={(e) => handleSaveAttempt(e.nativeEvent)}
                              >
                                {isTranscribingLocal ? 'Transcribing...' : 'Save Speaking Practice'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {lastSaved && lastSaved.paragraphId === selectedParagraph.id && (
                      <div className="stack-sm">
                        <div role="status" className="alert-inline-pass">
                          Saved speaking practice for "{lastSaved.title}" ({formatDurationLabel(lastSaved.durationMs)}
                          {lastSaved.accuracyPercent !== null ? `, ${lastSaved.accuracyPercent}% word match` : ''}
                          {lastSaved.pronunciationScore !== null && lastSaved.pronunciationScore !== undefined
                            ? `, ${lastSaved.pronunciationScore} pronunciation score`
                            : ''}).
                        </div>
                        <SpeakingAudioPlayer
                          audioRecordingId={lastSaved.audioRecordingId}
                          audioExpiresAt={lastSaved.audioExpiresAt}
                          label="Sent to teacher"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="empty-state-box">
                    <h2>Select a Speaking Paragraph</h2>
                    <p className="muted-copy">Choose a paragraph from the list to begin reading aloud.</p>
                  </div>
                )}
              </section>

              <aside className="bento-card scroll-reveal" aria-labelledby="speaking-list-heading">
                <div className="bento-card-head">
                  <h2 id="speaking-list-heading" className="bento-card-title">
                    Assigned Paragraphs ({visibleParagraphs.length})
                  </h2>
                </div>

                {visibleParagraphs.length === 0 ? (
                  <div className="empty-state-box">
                    <h3>No Paragraphs Match Search</h3>
                    <p className="muted-copy">Clear your search filter to view all speaking paragraphs.</p>
                  </div>
                ) : (
                  <ul className="spk-sidebar-list">
                    {visibleParagraphs.map((item) => {
                      const isActive = selectedParagraph?.id === item.id;
                      const latestAtt = latestAttemptByParagraph.get(item.id);
                      const lastScore = latestAtt
                        ? (latestAtt.pronunciationScore ?? latestAtt.accuracyPercent)
                        : null;
                      return (
                        <li
                          key={item.id}
                          className={`spk-sidebar-row ${isActive ? 'is-selected' : ''}`}
                        >
                          <div className="spk-sidebar-top">
                            <strong className="spk-sidebar-title">{item.title}</strong>
                            {latestAtt && (
                              <span
                                className={`spk-score-chip ${scoreToneClass(lastScore)}`}
                                title={
                                  lastScore !== null && lastScore !== undefined
                                    ? `Last score: ${lastScore}%`
                                    : 'Completed without score'
                                }
                              >
                                {lastScore !== null && lastScore !== undefined
                                  ? `${lastScore}%`
                                  : 'Done'}
                              </span>
                            )}
                          </div>
                          <div className="spk-sidebar-foot">
                            <span className="spk-sidebar-meta">
                              {item.topic} · {countWords(item.paragraph)}w
                            </span>
                            <button
                              type="button"
                              className={`btn btn-sm spk-sidebar-btn ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                              onClick={() => handleSelectParagraph(item.id)}
                            >
                              {isActive ? 'Selected' : 'Practice'}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </aside>
            </div>
          )}

          <section className="panel-card scroll-reveal" aria-labelledby="speaking-history-heading">
            <div className="section-header-row" style={{ marginBottom: '12px' }}>
              <div>
                <h2 id="speaking-history-heading">Your Speaking Practice History ({visibleAttempts.length})</h2>
                <p className="muted-copy">
                  Tracks pronunciation scores, fluency, stuck words, pace, and teacher feedback.
                </p>
              </div>
            </div>

            {visibleAttempts.length === 0 ? (
              <div className="empty-state-box">
                <h3>No Speaking Practice Recorded Yet</h3>
                <p className="muted-copy">
                  Read any paragraph aloud above and save your session to build your speaking log.
                </p>
              </div>
            ) : (
              <div className="assignments-stack">
                {visibleAttempts.map((att) => (
                  <article key={att.id} className="assignment-card scroll-reveal">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div className="row-between" style={{ alignItems: 'flex-start' }}>
                        <h3>{att.title}</h3>
                        <div className="row-wrap">
                          {att.authorship?.flagged && (
                            <span className="status-tag status-tag-blocked">Integrity Flagged</span>
                          )}
                          {att.pronunciationScore !== null && att.pronunciationScore !== undefined && (
                            <span className={`spk-score-chip ${scoreToneClass(att.pronunciationScore)}`}>
                              Pronunciation {att.pronunciationScore}
                            </span>
                          )}
                          <span
                            className={`status-tag ${
                              att.accuracyPercent === null
                                ? 'status-tag-neutral'
                                : att.accuracyPercent >= 60
                                  ? 'status-tag-passed'
                                  : 'status-tag-blocked'
                            }`}
                          >
                            {att.accuracyPercent !== null
                              ? `${att.accuracyPercent}% Match (${att.matchedWordCount}/${att.targetWordCount})`
                              : `Completed (${formatDurationLabel(att.durationMs)})`}
                          </span>
                        </div>
                      </div>
                      <p className="muted-copy" style={{ fontSize: '0.8rem' }}>
                        {new Date(att.submittedAt).toLocaleString()} · Duration:{' '}
                        {formatDurationLabel(att.durationMs)}
                        {att.wordsPerMinute !== null ? ` · Pace: ${att.wordsPerMinute} WPM` : ''}
                        {att.fluencyScore !== null && att.fluencyScore !== undefined
                          ? ` · Fluency: ${att.fluencyScore}%`
                          : ''}
                        {att.pauseCount ? ` · Pauses: ${att.pauseCount}` : ''}
                      </p>
                      {att.stuckWords && att.stuckWords.length > 0 && (
                        <div className="row-wrap" style={{ gap: '6px' }}>
                          <span className="muted-copy" style={{ fontSize: '0.76rem' }}>Focus words:</span>
                          {att.stuckWords.slice(0, 6).map((sw) => (
                            <span key={`${att.id}-${sw.index}`} className={`spk-stuck-pill is-${sw.status}`}>
                              {sw.word} ({sw.syllables})
                            </span>
                          ))}
                        </div>
                      )}
                      {att.spokenTranscript && (
                        <p className="spk-history-transcript">
                          <strong>Spoken:</strong> {att.spokenTranscript}
                        </p>
                      )}
                      {att.teacherFeedback && (
                        <div className="alert-inline-pass" style={{ fontSize: '0.86rem' }}>
                          <strong>Teacher Feedback:</strong> {att.teacherFeedback}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
