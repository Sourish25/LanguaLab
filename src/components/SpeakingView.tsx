import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDurationLabel, formatTimerClock } from '../domain/time';
import { countWords, evaluateSpeakingReadAloud } from '../domain/writingSpeaking';
import type { SpeakingAttempt, SpeakingParagraph } from '../types/domain';
import { SpeakingIcon, TimerIcon } from './Icons';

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
  searchQuery?: string;
  onSubmitSpeaking: (payload: {
    paragraph: SpeakingParagraph;
    spokenTranscript: string;
    durationMs: number;
    recognitionUsed: boolean;
  }) => SpeakingAttempt;
}

export function SpeakingView({
  paragraphs,
  attempts,
  classroomName,
  searchQuery = '',
  onSubmitSpeaking,
}: SpeakingViewProps) {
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
      paragraphs.find((p) => p.id === selectedId) ??
      visibleParagraphs[0] ??
      paragraphs[0] ??
      null,
    [visibleParagraphs, paragraphs, selectedId],
  );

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

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      sessionSeqRef.current += 1;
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
    resetCurrentSession();
    setLastSaved(null);
    setSelectedId(id);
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

  const handleSaveAttempt = () => {
    if (!selectedParagraph) return;
    const saved = onSubmitSpeaking({
      paragraph: selectedParagraph,
      spokenTranscript: transcript,
      durationMs: elapsedMs,
      recognitionUsed,
    });
    setLastSaved(saved);
    setHasCompletedSession(false);
  };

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>Speaking Practice</h1>
          <p className="page-subtitle">
            {classroomName} · Read teacher-assigned paragraphs out loud with live word coverage &amp; pace tracking
          </p>
        </div>
      </div>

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
          <section className="panel-card" aria-labelledby="speaking-stage-heading">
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
                        readOnly={(recognitionUsed && isReading) || !hasCompletedSession}
                        onChange={(e) => setTranscript(e.target.value)}
                        placeholder={
                          isReading
                            ? 'Listening as you read the paragraph out loud...'
                            : 'Captured speech transcript appears here, or type what you read aloud to check word accuracy.'
                        }
                      />
                    </div>

                    {audioUrl && (
                      <div className="field-group">
                        <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Playback Your Recording</span>
                        <audio controls src={audioUrl} style={{ width: '100%' }} />
                      </div>
                    )}

                    {hasCompletedSession && !isReading && (
                      <div>
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleSaveAttempt}
                        >
                          Save Speaking Practice
                        </button>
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

          <aside className="panel-card panel-card-emphasis" aria-labelledby="speaking-list-heading">
            <div className="section-header-row" style={{ marginBottom: '12px' }}>
              <div>
                <h2 id="speaking-list-heading">Assigned Paragraphs ({visibleParagraphs.length})</h2>
                <p className="muted-copy">Choose a teacher-provided paragraph to read aloud.</p>
              </div>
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

      <section className="panel-card" aria-labelledby="speaking-history-heading">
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
              <article key={att.id} className="assignment-card">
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
    </div>
  );
}
