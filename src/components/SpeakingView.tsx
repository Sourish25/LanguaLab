import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  detectAutomationSignals,
  evaluateWritingAuthorship,
  isBurstInsertion,
  isUntrustedBrowserEvent,
} from '../domain/antiAi';
import { computeSpeakingAnalytics } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { formatDueDateLabel, formatDurationLabel, formatTimerClock, isDueDateOverdue } from '../domain/time';
import { countWords, evaluateSpeakingReadAloud } from '../domain/writingSpeaking';
import type { SpeakingAttempt, SpeakingParagraph } from '../types/domain';
import { ArrowLeftIcon, SkillIcon, SpeakingIcon, TimerIcon } from './Icons';

function shortParagraphHeader(label: string, fallbackIndex: number): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return `S${fallbackIndex + 1}`;
  if (words.length === 1) return words[0].slice(0, 5).toUpperCase();
  const initials = words.map((w) => w[0] ?? '').join('').slice(0, 4).toUpperCase();
  return initials.length >= 2 ? initials : label.slice(0, 5).toUpperCase();
}

function shortParagraphCapsule(label: string): string {
  const clean = label.trim();
  return clean.length <= 12 ? clean : `${clean.slice(0, 10).trimEnd()}..`;
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<{
    isFinal?: boolean;
    0?: { transcript?: string };
  }>;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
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

export interface SpeakingViewProps {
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
  onSubmitSpeaking: (payload: {
    paragraph: SpeakingParagraph;
    spokenTranscript: string;
    durationMs: number;
    recognitionUsed: boolean;
    authorship?: SpeakingAttempt['authorship'];
  }) => SpeakingAttempt;
}

export function SpeakingView({
  paragraphs,
  attempts,
  classroomName,
  deadlineDueDate,
  liveAssignment = null,
  searchQuery = '',
  initialPracticing = false,
  onBackToHome,
  onPracticeModeChange,
  onSubmitSpeaking,
}: SpeakingViewProps) {
  const [isPracticing, setIsPracticing] = useState(initialPracticing);
  const [selectedId, setSelectedId] = useState<string>(() => paragraphs[0]?.id ?? '');
  const [isReading, setIsReading] = useState(false);
  const [hasCompletedSession, setHasCompletedSession] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [recognitionUsed, setRecognitionUsed] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isSpeakingModel, setIsSpeakingModel] = useState(false);
  const [lastSaved, setLastSaved] = useState<SpeakingAttempt | null>(null);

  const startMsRef = useRef<number>(Date.now());
  const [elapsedMs, setElapsedMs] = useState(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioUrlRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const isReadingRef = useRef(false);
  const sessionSeqRef = useRef(0);
  const committedTranscriptRef = useRef('');
  const latestSessionTranscriptRef = useRef('');
  const fatalRecognitionErrorRef = useRef(false);
  const recognitionRestartCountRef = useRef(0);
  const keystrokesRef = useRef(0);
  const burstInsertionsRef = useRef(0);
  const blockedPasteRef = useRef(0);
  const untrustedEventRef = useRef(false);
  const isComposingRef = useRef(false);
  const [integrityNotice, setIntegrityNotice] = useState<string | null>(null);
  const [humanHoldRequired, setHumanHoldRequired] = useState(false);
  const [humanHoldProgress, setHumanHoldProgress] = useState(0);
  const humanHoldTimerRef = useRef<number | null>(null);
  const humanHoldStartRef = useRef(0);
  const [liveNowMs, setLiveNowMs] = useState<number>(() => Date.now());
  const [liveAutoNotice, setLiveAutoNotice] = useState<string | null>(null);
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

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleParagraphs = useMemo(() => {
    if (!normalizedQuery) return paragraphs;
    return paragraphs.filter((p) => {
      const haystack = `${p.title} ${p.topic} ${p.paragraph} ${p.cueNote ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [paragraphs, normalizedQuery]);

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
    return () => {
      onPracticeModeChange?.(false);
    };
  }, [onPracticeModeChange]);

  useEffect(() => {
    if (selectedParagraph && selectedParagraph.id !== selectedId) {
      setSelectedId(selectedParagraph.id);
    }
  }, [selectedParagraph, selectedId]);

  const cleanupCaptureResources = useCallback(() => {
    isReadingRef.current = false;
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
  }, []);

  const stopModelAudio = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speechSynthesis cancel errors.
      }
    }
    setIsSpeakingModel(false);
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
    }, 250);
    return () => window.clearInterval(timerId);
  }, [isReading]);

  const resetCurrentSession = () => {
    sessionSeqRef.current += 1;
    cleanupCaptureResources();
    stopModelAudio();
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    committedTranscriptRef.current = '';
    latestSessionTranscriptRef.current = '';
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
    setElapsedMs(0);
    setRecognitionUsed(false);
    setSpeechNotice(null);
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

  const attachSpeechRecognition = (
    RecognitionCtor: SpeechRecognitionCtor,
    sessionSeq: number,
  ): boolean => {
    try {
      const rec = new RecognitionCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        if (!isMountedRef.current || sessionSeqRef.current !== sessionSeq) return;
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const chunk = event.results[i]?.[0]?.transcript?.trim();
          if (chunk) parts.push(chunk);
        }
        const sessionText = parts.join(' ');
        latestSessionTranscriptRef.current = sessionText;
        const combined = [committedTranscriptRef.current, sessionText].filter(Boolean).join(' ');
        setTranscript(combined);
      };
      rec.onerror = (err) => {
        if (!isMountedRef.current || sessionSeqRef.current !== sessionSeq) return;
        const code = err?.error || 'unavailable';
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          fatalRecognitionErrorRef.current = true;
        }
        setSpeechNotice(
          `Speech recognition reported "${code}". Your read-aloud timer is still running so you can finish your practice.`,
        );
      };
      rec.onend = () => {
        recognitionRef.current = null;
        if (!isMountedRef.current || sessionSeqRef.current !== sessionSeq) return;
        if (latestSessionTranscriptRef.current) {
          committedTranscriptRef.current = [
            committedTranscriptRef.current,
            latestSessionTranscriptRef.current,
          ]
            .filter(Boolean)
            .join(' ');
          latestSessionTranscriptRef.current = '';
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
            const nextUrl = URL.createObjectURL(blob);
            if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
            audioUrlRef.current = nextUrl;
            setAudioUrl(nextUrl);
          }
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      } catch {
        // Microphone recording is optional; keep read-aloud practice working without blocking.
      }
    }
  };

  const handleStopReading = () => {
    playSound('click');
    const finalElapsed = Math.max(0, Date.now() - startMsRef.current);
    setElapsedMs(finalElapsed);
    cleanupCaptureResources();
    setIsReading(false);
    setHasCompletedSession(true);
  };

  const handleToggleModelAudio = () => {
    if (!selectedParagraph) return;
    if (isSpeakingModel) {
      stopModelAudio();
      return;
    }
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
      const utterance = new SpeechSynthesisUtterance(selectedParagraph.paragraph);
      utterance.lang = 'en-US';
      utterance.rate = 0.95;
      utterance.onend = () => setIsSpeakingModel(false);
      utterance.onerror = () => setIsSpeakingModel(false);
      setIsSpeakingModel(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeakingModel(false);
    }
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

    const saved = onSubmitSpeaking({
      paragraph: selectedParagraph,
      spokenTranscript: transcript,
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
    if (liveEndMs !== null && Date.now() >= liveEndMs) {
      return;
    }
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
    return evaluateSpeakingReadAloud(selectedParagraph.paragraph, transcript, elapsedMs);
  }, [selectedParagraph, transcript, elapsedMs]);

  const matchedIndexSet = useMemo(
    () => new Set(evaluation?.matchedTargetIndices ?? []),
    [evaluation],
  );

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

  const speakingAnalytics = useMemo(
    () =>
      computeSpeakingAnalytics({
        speakingParagraphs: paragraphs,
        speakingAttempts: attempts,
      } as Parameters<typeof computeSpeakingAnalytics>[0]),
    [paragraphs, attempts],
  );

  const paragraphBuckets = useMemo(() => {
    if (paragraphs.length === 0) {
      return [
        {
          key: 'empty-speaking',
          label: 'Passages',
          headerLabel: 'SPK',
          capsuleLabel: 'Passages',
          unpracticed: 0,
          verified: 0,
          flagged: 0,
        },
      ];
    }
    const head = paragraphs.length <= 6 ? paragraphs : paragraphs.slice(0, 5);
    const tail = paragraphs.length > 6 ? paragraphs.slice(5) : [];

    const summarize = (list: SpeakingParagraph[]) => {
      let unpracticed = 0;
      let verified = 0;
      let flagged = 0;
      for (const p of list) {
        const pAttempts = attempts.filter((a) => a.paragraphId === p.id);
        if (pAttempts.length === 0) {
          unpracticed += 1;
        } else {
          for (const a of pAttempts) {
            if (a.authorship?.flagged) flagged += 1;
            else verified += 1;
          }
        }
      }
      return { unpracticed, verified, flagged };
    };

    const items = head.map((p, idx) => ({
      key: p.id,
      label: p.title,
      headerLabel: shortParagraphHeader(p.topic || p.title, idx),
      capsuleLabel: shortParagraphCapsule(p.title),
      ...summarize([p]),
    }));

    if (tail.length > 0) {
      items.push({
        key: '__other_paragraphs__',
        label: `Other (${tail.length} passages)`,
        headerLabel: 'OTHER',
        capsuleLabel: 'Other',
        ...summarize(tail),
      });
    }
    return items;
  }, [paragraphs, attempts]);

  type DotTone = 'dot-orange' | 'dot-lime' | 'dot-white' | 'dot-empty';
  const matrixCols: DotTone[][] = paragraphBuckets.map((bucket) => {
    const total = Math.max(1, bucket.unpracticed + bucket.verified + bucket.flagged);
    const scaleUnit = Math.max(1, Math.ceil(total / 5));
    const orangeDots =
      bucket.flagged > 0 ? Math.min(5, Math.max(1, Math.ceil(bucket.flagged / scaleUnit))) : 0;
    const limeDots =
      bucket.verified > 0
        ? Math.min(5 - orangeDots, Math.max(1, Math.ceil(bucket.verified / scaleUnit)))
        : 0;
    const whiteDots =
      bucket.unpracticed > 0
        ? Math.min(5 - orangeDots - limeDots, Math.ceil(bucket.unpracticed / scaleUnit))
        : 0;

    const col: DotTone[] = [];
    for (let r = 0; r < 5; r++) {
      if (r < orangeDots) col.push('dot-orange');
      else if (r < orangeDots + limeDots) col.push('dot-lime');
      else if (r < orangeDots + limeDots + whiteDots) col.push('dot-white');
      else col.push('dot-empty');
    }
    return col;
  });

  const matrixGridDots: Array<{ key: string; tone: DotTone }> = [];
  for (let rowFromTop = 4; rowFromTop >= 0; rowFromTop--) {
    for (let col = 0; col < matrixCols.length; col++) {
      matrixGridDots.push({
        key: `s-r${rowFromTop}-c${col}`,
        tone: matrixCols[col]?.[rowFromTop] ?? 'dot-empty',
      });
    }
  }

  const avgMatchPct = speakingAnalytics.avgMatchPercent ?? 0;
  const gapPct =
    speakingAnalytics.avgMatchPercent !== null ? Math.max(0, 100 - avgMatchPct) : 0;

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="row-wrap">
            <div className="skill-icon-box">
              <SkillIcon skill="speaking" size={19} />
            </div>
            <h1>Speaking Practice</h1>
            <span className="status-tag status-tag-neutral">
              Level {speakingAnalytics.level}/{speakingAnalytics.maxLevel}
            </span>
            <span className="status-tag status-tag-passed">
              {speakingAnalytics.levelCompletionPercent}% of Level {speakingAnalytics.level} Complete
            </span>
          </div>
          <p className="page-subtitle">
            {classroomName} · Read-aloud word coverage and pace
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
            <button
              type="button"
              className="btn btn-primary"
              disabled={paragraphs.length === 0 || liveExpired}
              onClick={() => handleStartPractice()}
            >
              {liveExpired ? 'Live Window Ended' : 'Practice Speaking'}
            </button>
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

      {liveAutoNotice && (
        <p role="status" className="alert-inline-pass">
          {liveAutoNotice}
        </p>
      )}

      {!isPracticing ? (
        <>
          <section className="panel-card scroll-reveal" aria-labelledby="speaking-progress-heading">
        <div className="section-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h2 id="speaking-progress-heading">Skill Progression</h2>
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
                <h2 className="bento-card-title">Word Match & Pace</h2>
                <div className="legend-inline" aria-hidden="true">
                  <span className="legend-item">
                    <span className="legend-ring ring-lime" />
                    <span>Match</span>
                  </span>
                  <span className="legend-item">
                    <span className="legend-ring ring-orange" />
                    <span>Gap</span>
                  </span>
                </div>
              </div>

              <div className="kpi-pair">
                <div className="kpi-item">
                  <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                  <span className="kpi-value">
                    {speakingAnalytics.avgMatchPercent !== null
                      ? `${speakingAnalytics.avgMatchPercent}%`
                      : '--'}
                  </span>
                  <span className="kpi-label">Avg Word Match</span>
                </div>
                <div className="kpi-item">
                  <span className="kpi-triangle-down" aria-hidden="true">▼</span>
                  <span className="kpi-value">
                    {speakingAnalytics.avgWpm !== null ? `${speakingAnalytics.avgWpm} WPM` : '--'}
                  </span>
                  <span className="kpi-label">Average Pace</span>
                </div>
              </div>

              <div className="sparkline-wrap">
                {speakingAnalytics.totalSessions === 0 ? (
                  <p className="sparkline-empty">Complete a read-aloud attempt to plot word match bars</p>
                ) : (
                  <div
                    className="single-attempt-bars"
                    role="img"
                    aria-label={`Average word match ${avgMatchPct}%, missed gap ${gapPct}%`}
                  >
                    <div className="single-bar-row">
                      <span className="single-bar-label">Match</span>
                      <div className="single-bar-track">
                        <span
                          className="single-bar-fill fill-lime"
                          style={{ width: `${avgMatchPct > 0 ? Math.max(6, avgMatchPct) : 0}%` }}
                        />
                      </div>
                      <span className="single-bar-val">{avgMatchPct}%</span>
                    </div>
                    <div className="single-bar-row">
                      <span className="single-bar-label">Gap</span>
                      <div className="single-bar-track">
                        <span
                          className="single-bar-fill fill-orange"
                          style={{ width: `${gapPct > 0 ? Math.max(6, gapPct) : 0}%` }}
                        />
                      </div>
                      <span className="single-bar-val">{gapPct}%</span>
                    </div>
                  </div>
                )}
              </div>
            </article>

            <article className="bento-card scroll-reveal">
              <div className="bento-card-head">
                <h2 className="bento-card-title">Session Matrix</h2>
                <div className="legend-inline" aria-hidden="true">
                  <span className="legend-item">
                    <span className="legend-ring ring-lime" />
                    <span>OK</span>
                  </span>
                  <span className="legend-item">
                    <span className="legend-ring ring-orange" />
                    <span>Flag</span>
                  </span>
                </div>
              </div>

              <div className="kpi-pair">
                <div className="kpi-item">
                  <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                  <span className="kpi-value">{speakingAnalytics.verifiedSessions}</span>
                  <span className="kpi-label">Verified</span>
                </div>
                <div className="kpi-item">
                  <span className="kpi-triangle-down" aria-hidden="true">▼</span>
                  <span className="kpi-value">{speakingAnalytics.reviewedSessions}</span>
                  <span className="kpi-label">Reviewed</span>
                </div>
              </div>

              <div>
                <div
                  className="dot-matrix-grid"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, paragraphBuckets.length)}, minmax(0, 1fr))`,
                  }}
                  role="img"
                  aria-label={`Speaking session matrix: ${speakingAnalytics.verifiedSessions} verified, ${speakingAnalytics.flaggedSessions} flagged`}
                >
                  {matrixGridDots.map((dot) => (
                    <span key={dot.key} className={`matrix-dot ${dot.tone}`} />
                  ))}
                </div>
                <div
                  className="matrix-col-headers"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, paragraphBuckets.length)}, minmax(0, 1fr))`,
                  }}
                  aria-hidden="true"
                >
                  {paragraphBuckets.map((bucket) => (
                    <span key={bucket.key} title={bucket.label}>
                      {bucket.headerLabel}
                    </span>
                  ))}
                </div>
              </div>
            </article>
          </div>

          <article className="bento-card scroll-reveal">
            <div className="bento-card-head">
              <h2 className="bento-card-title">Paragraph Mix</h2>
              <span className="bento-total-readout">
                Passages: <strong>{paragraphs.length}</strong>
              </span>
            </div>

            <div className="capsule-chart-cols" role="img" aria-label="Speaking paragraph practice mix">
              {paragraphBuckets.map((col) => (
                <div key={col.key} className="capsule-col" title={col.label}>
                  <div className="capsule-track">
                    {col.unpracticed > 0 && (
                      <span className="capsule-pill capsule-white" title={`${col.unpracticed} open`}>
                        {col.unpracticed}
                      </span>
                    )}
                    {col.verified > 0 && (
                      <span className="capsule-pill capsule-lime" title={`${col.verified} verified`}>
                        {col.verified}
                      </span>
                    )}
                    {col.flagged > 0 && (
                      <>
                        <span className="capsule-dot-sep" aria-hidden="true" />
                        <span className="capsule-pill capsule-orange" title={`${col.flagged} flagged`}>
                          {col.flagged}
                        </span>
                      </>
                    )}
                    {col.unpracticed === 0 && col.verified === 0 && col.flagged === 0 && (
                      <span className="capsule-pill capsule-white">0</span>
                    )}
                  </div>
                  <span className="capsule-col-label" title={col.label}>{col.capsuleLabel}</span>
                </div>
              ))}
            </div>

            <div className="bento-legend-row">
              <div className="legend-items">
                <span className="legend-item">
                  <span className="legend-ring ring-white" aria-hidden="true" />
                  <span>Open</span>
                </span>
                <span className="legend-item">
                  <span className="legend-ring ring-lime" aria-hidden="true" />
                  <span>Verified</span>
                </span>
                <span className="legend-item">
                  <span className="legend-ring ring-orange" aria-hidden="true" />
                  <span>Flagged</span>
                </span>
              </div>
              <span className="bento-total-readout">
                Sessions: <strong>{speakingAnalytics.totalSessions}</strong>
              </span>
            </div>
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
            <ul className="section-breakdown-list">
              {visibleParagraphs.map((p) => {
                const count = attemptsByParagraph.get(p.id) ?? 0;
                const latestAttempt = attempts.find((a) => a.paragraphId === p.id);
                return (
                  <li
                    key={p.id}
                    className="section-pill-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', padding: '12px' }}
                  >
                    <div className="row-between">
                      <strong>{p.title}</strong>
                      <span className={`status-tag ${count > 0 ? 'status-tag-passed' : 'status-tag-neutral'}`}>
                        {latestAttempt
                          ? latestAttempt.accuracyPercent !== null
                            ? `${latestAttempt.accuracyPercent}% Match`
                            : 'Completed'
                          : 'Not Practiced'}
                      </span>
                    </div>
                    <div className="row-between" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      <span>
                        {p.topic} · {count} session{count === 1 ? '' : 's'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={liveExpired}
                        onClick={() => handleStartPractice(p.id)}
                      >
                        Practice Passage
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
          <section className="panel-card scroll-reveal" aria-labelledby="speaking-stage-heading">
            {selectedParagraph ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="section-header-row" style={{ marginBottom: 0 }}>
                  <div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                      <span className="status-tag status-tag-neutral">{selectedParagraph.topic}</span>
                      <span className="meta-label" style={{ fontSize: '0.76rem' }}>
                        {countWords(selectedParagraph.paragraph)} words
                      </span>
                    </div>
                    <h2 id="speaking-stage-heading">{selectedParagraph.title}</h2>
                  </div>

                  <span
                    className="question-timer-pill"
                    data-testid="speaking-timer"
                    aria-label={`Speaking timer: ${formatTimerClock(elapsedMs)}`}
                  >
                    <TimerIcon size={15} />
                    <span>Timer: {formatTimerClock(elapsedMs)}</span>
                  </span>
                </div>

                <article
                  className="reading-passage-box"
                  aria-label={`Read-aloud paragraph: ${selectedParagraph.title}`}
                >
                  <p className="passage-paragraph" style={{ fontSize: '1.08rem', lineHeight: 1.8 }}>
                    {selectedParagraph.paragraph
                      .trim()
                      .split(/\s+/)
                      .map((word, idx, arr) => {
                        const isMatched = matchedIndexSet.has(idx);
                        return (
                          <span key={`${idx}-${word}`}>
                            <span
                              style={
                                isMatched
                                  ? {
                                      background: 'var(--accent-lime-soft)',
                                      color: 'var(--accent-lime-text)',
                                      borderRadius: '4px',
                                      padding: '1px 3px',
                                      fontWeight: 600,
                                    }
                                  : undefined
                              }
                            >
                              {word}
                            </span>
                            {idx < arr.length - 1 ? ' ' : ''}
                          </span>
                        );
                      })}
                  </p>
                </article>

                {selectedParagraph.cueNote && (
                  <div className="topic-notes-box">
                    <strong>Delivery &amp; Pronunciation Tip:</strong> {selectedParagraph.cueNote}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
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
                  <p role="status" className="alert-inline-pass" style={{ borderColor: 'var(--border-control)', background: 'var(--bg-card-hover)', color: 'var(--text-primary)' }}>
                    {speechNotice}
                  </p>
                )}

                {(isReading || hasCompletedSession || transcript.length > 0) && (
                  <div
                    style={{
                      padding: '16px',
                      borderRadius: 'var(--radius-tile)',
                      background: 'var(--bg-card-hover)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div className="responsive-two-col">
                      <div className="section-pill-row">
                        <span>Word Coverage</span>
                        <strong>
                          {evaluation && evaluation.accuracyPercent !== null
                            ? `${evaluation.accuracyPercent}% (${evaluation.matchedWordCount}/${evaluation.targetWords.length})`
                            : 'Awaiting speech match'}
                        </strong>
                      </div>
                      <div className="section-pill-row">
                        <span>Speaking Pace</span>
                        <strong>
                          {evaluation?.wordsPerMinute !== null && evaluation?.wordsPerMinute !== undefined
                            ? `${evaluation.wordsPerMinute} WPM`
                            : formatDurationLabel(elapsedMs)}
                        </strong>
                      </div>
                    </div>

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
                            ? 'Listening as you read the paragraph out loud...'
                            : 'Captured speech transcript appears here, or type what you read aloud to check word accuracy.'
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
                            disabled={liveExpired}
                            onClick={(e) => handleSaveAttempt(e.nativeEvent)}
                          >
                            Save Speaking Practice
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {lastSaved && lastSaved.paragraphId === selectedParagraph.id && (
                  <div role="status" className="alert-inline-pass">
                    Saved speaking practice for "{lastSaved.title}" ({formatDurationLabel(lastSaved.durationMs)}
                    {lastSaved.accuracyPercent !== null ? `, ${lastSaved.accuracyPercent}% word match` : ''}).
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

          <aside className="panel-card panel-card-emphasis scroll-reveal" aria-labelledby="speaking-list-heading">
            <div className="section-header-row" style={{ marginBottom: '12px' }}>
              <h2 id="speaking-list-heading">Assigned Paragraphs ({visibleParagraphs.length})</h2>
            </div>

            {visibleParagraphs.length === 0 ? (
              <div className="empty-state-box">
                <h3>No Paragraphs Match Search</h3>
                <p className="muted-copy">Clear your search filter to view all speaking paragraphs.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {visibleParagraphs.map((item) => {
                  const isActive = selectedParagraph?.id === item.id;
                  const count = attemptsByParagraph.get(item.id) ?? 0;
                  return (
                    <article
                      key={item.id}
                      style={{
                        padding: '14px',
                        borderRadius: 'var(--radius-tile)',
                        background: isActive ? 'var(--accent-lime-soft)' : 'var(--bg-card-hover)',
                        border: isActive
                          ? '2px solid var(--accent-lime)'
                          : '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <strong style={{ fontSize: '0.98rem' }}>{item.title}</strong>
                        <span className={`status-tag ${count > 0 ? 'status-tag-passed' : 'status-tag-neutral'}`}>
                          {count > 0 ? `Practiced (${count})` : 'New'}
                        </span>
                      </div>
                      <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                        {item.paragraph.slice(0, 110)}
                        {item.paragraph.length > 110 ? '...' : ''}
                      </p>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span className="meta-label" style={{ fontSize: '0.74rem' }}>
                          {item.topic} · {countWords(item.paragraph)} words
                        </span>
                        <button
                          type="button"
                          className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => handleSelectParagraph(item.id)}
                        >
                          {isActive ? 'Currently Selected' : 'Practice Reading'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      )}

      <section className="panel-card scroll-reveal" aria-labelledby="speaking-history-heading">
        <div className="section-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h2 id="speaking-history-heading">Your Speaking Practice History ({visibleAttempts.length})</h2>
            <p className="muted-copy">
              Tracks your read-aloud sessions, speaking pace, word accuracy, and teacher feedback.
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
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <h3>{att.title}</h3>
                    <div className="row-wrap">
                      {att.authorship?.flagged && (
                        <span className="status-tag status-tag-blocked">Integrity Flagged</span>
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
                  </p>
                  {att.spokenTranscript && (
                    <p
                      style={{
                        fontSize: '0.88rem',
                        color: 'var(--text-primary)',
                        background: 'var(--bg-card-hover)',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-control)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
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
