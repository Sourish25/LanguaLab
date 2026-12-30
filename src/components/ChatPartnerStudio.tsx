import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CHAT_LEVEL_CONFIG,
  CHAT_LEVELS,
  CHAT_SCENARIOS,
  getChatScenario,
  type ChatProficiencyLevel,
  type ChatScenarioId,
} from '../data/chatPartnerScenarios';
import {
  analyzeChatTurn,
  computeSessionSummary,
  evaluateEchoPronunciation,
  generatePartnerReply,
  getAdaptiveLevelSuggestion,
  getPersonalizedFocusTip,
  loadChatPartnerProfile,
  recordChatTurnToProfile,
  saveChatPartnerProfile,
  type ChatMessage,
  type ChatPartnerProfile,
} from '../domain/chatPartner';
import { getRankedVoicesForAccent } from '../domain/listeningAudio';
import { playSound } from '../domain/soundFx';
import { formatTimerClock } from '../domain/time';
import { ArrowLeftIcon, CheckIcon, SoundOnIcon, SpeakingIcon, StopIcon } from './Icons';
import '../styles/chat-partner.css';

type AccentCode = 'en-US' | 'en-GB' | 'en-IN' | 'en-AU';
type StudioPhase = 'lobby' | 'room' | 'summary';

const ACCENTS: readonly { code: AccentCode; label: string }[] = [
  { code: 'en-US', label: 'US English' },
  { code: 'en-GB', label: 'UK English' },
  { code: 'en-IN', label: 'Indian English' },
  { code: 'en-AU', label: 'Australian English' },
];

const SPEED_STEPS = [0.85, 1, 1.15] as const;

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

function makeMsgId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function nowTimeLabel(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export interface ChatPartnerStudioProps {
  studentKey: string;
  onBack: () => void;
}

export function ChatPartnerStudio({ studentKey, onBack }: ChatPartnerStudioProps) {
  const [profile, setProfile] = useState<ChatPartnerProfile>(() =>
    loadChatPartnerProfile(studentKey),
  );
  const [phase, setPhase] = useState<StudioPhase>('lobby');
  const [selectedLevel, setSelectedLevel] = useState<ChatProficiencyLevel>(
    () => loadChatPartnerProfile(studentKey).lastLevel ?? 'Independent',
  );
  const [scenarioId, setScenarioId] = useState<ChatScenarioId>(
    () => loadChatPartnerProfile(studentKey).lastScenarioId ?? 'everyday-chat',
  );
  const [accent, setAccent] = useState<AccentCode>('en-GB');
  const [speedIdx, setSpeedIdx] = useState<number>(1);
  const [autoListen, setAutoListen] = useState(false);
  const [hidePartnerText, setHidePartnerText] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [usedFollowUps, setUsedFollowUps] = useState<number[]>([]);
  const [draft, setDraft] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSpeakingPartner, setIsSpeakingPartner] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [listenElapsedMs, setListenElapsedMs] = useState(0);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [dismissedAdaptCount, setDismissedAdaptCount] = useState<number>(-1);
  const [summarySavedForSession, setSummarySavedForSession] = useState(false);

  // Echo Check mini-drill state
  const [echoTarget, setEchoTarget] = useState<{ msgId: string; word: string; syllables: string } | null>(null);
  const [echoInput, setEchoInput] = useState('');
  const [echoListening, setEchoListening] = useState(false);
  const [echoResult, setEchoResult] = useState<{ score: number; feedback: string } | null>(null);

  const mountedRef = useRef(true);
  const phaseRef = useRef<StudioPhase>('lobby');
  const sessionTokenRef = useRef(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const echoRecognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const listenStartRef = useRef<number>(0);
  const listenTimerRef = useRef<number | null>(null);
  const finalTranscriptRef = useRef('');
  const confidenceRef = useRef<number[]>([]);
  const userStoppedMicRef = useRef(false);
  const autoListenRef = useRef(false);
  const ttsCancelExpectedRef = useRef(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const startListeningRef = useRef<() => void>(() => {});
  const submitTurnRef = useRef<(text: string, viaVoice: boolean, durationMs?: number, confidence?: number | null) => void>(() => {});

  phaseRef.current = phase;
  autoListenRef.current = autoListen;

  const scenario = useMemo(() => getChatScenario(scenarioId), [scenarioId]);
  const levelConfig = CHAT_LEVEL_CONFIG[selectedLevel];
  const speedFactor = SPEED_STEPS[speedIdx];
  const speechSupported = getSpeechRecognitionCtor() !== null;
  const focusTip = useMemo(() => getPersonalizedFocusTip(profile), [profile]);
  const userMessages = useMemo(
    () => messages.filter((m) => m.role === 'user'),
    [messages],
  );
  const adaptSuggestion = useMemo(
    () =>
      dismissedAdaptCount === userMessages.length
        ? null
        : getAdaptiveLevelSuggestion(selectedLevel, userMessages),
    [dismissedAdaptCount, selectedLevel, userMessages],
  );
  const summary = useMemo(() => computeSessionSummary(messages), [messages]);

  useEffect(() => {
    const loaded = loadChatPartnerProfile(studentKey);
    setProfile(loaded);
    if (loaded.lastLevel) setSelectedLevel(loaded.lastLevel);
    if (loaded.lastScenarioId) setScenarioId(loaded.lastScenarioId);
  }, [studentKey]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
    const syncVoices = () => {
      try {
        setAvailableVoices(window.speechSynthesis.getVoices());
      } catch {
        // Ignore browser voice enumeration errors.
      }
    };
    syncVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', syncVoices);
      return () => synth.removeEventListener('voiceschanged', syncVoices);
    }
    return undefined;
  }, []);

  const stopPartnerSpeech = useCallback(() => {
    ttsCancelExpectedRef.current = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancellation errors in restricted browsers.
      }
    }
    setIsSpeakingPartner(false);
  }, []);

  const stopListenTimer = useCallback(() => {
    if (listenTimerRef.current !== null) {
      window.clearInterval(listenTimerRef.current);
      listenTimerRef.current = null;
    }
  }, []);

  const stopEchoRecognition = useCallback(() => {
    const rec = echoRecognitionRef.current;
    echoRecognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort?.();
      } catch {
        // Ignore abort errors.
      }
    }
    setEchoListening(false);
  }, []);

  const stopListeningSilently = useCallback(() => {
    stopListenTimer();
    userStoppedMicRef.current = true;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort?.();
      } catch {
        // Ignore abort errors.
      }
    }
    setIsListening(false);
    setInterimText('');
    setListenElapsedMs(0);
  }, [stopListenTimer]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionTokenRef.current += 1;
      stopPartnerSpeech();
      stopListeningSilently();
      stopEchoRecognition();
    };
  }, [stopEchoRecognition, stopListeningSilently, stopPartnerSpeech]);

  useEffect(() => {
    if (phase === 'room' && typeof transcriptEndRef.current?.scrollIntoView === 'function') {
      transcriptEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, isAnalyzing, phase]);

  const speakUtterance = useCallback(
    (
      text: string,
      options?: { accentOverride?: AccentCode; rateOverride?: number; triggerAutoListen?: boolean },
    ) => {
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        return;
      }
      const targetAccent = options?.accentOverride ?? accent;
      try {
        ttsCancelExpectedRef.current = true;
        window.speechSynthesis.cancel();
        ttsCancelExpectedRef.current = false;

        const utterance = new SpeechSynthesisUtterance(text);
        const voices =
          availableVoices.length > 0 ? availableVoices : window.speechSynthesis.getVoices();
        const ranked = getRankedVoicesForAccent(targetAccent, voices);
        if (ranked[0]) {
          utterance.voice = ranked[0];
          utterance.lang = ranked[0].lang;
        } else {
          utterance.lang = targetAccent;
        }
        const computedRate =
          options?.rateOverride ??
          Math.max(0.68, Math.min(1.28, CHAT_LEVEL_CONFIG[selectedLevel].speechRate * speedFactor));
        utterance.rate = Number(computedRate.toFixed(2));
        utterance.onend = () => {
          if (!mountedRef.current) return;
          setIsSpeakingPartner(false);
          if (
            options?.triggerAutoListen &&
            !ttsCancelExpectedRef.current &&
            autoListenRef.current &&
            phaseRef.current === 'room'
          ) {
            startListeningRef.current();
          }
        };
        utterance.onerror = () => {
          if (!mountedRef.current) return;
          setIsSpeakingPartner(false);
        };
        setIsSpeakingPartner(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeakingPartner(false);
      }
    },
    [accent, availableVoices, selectedLevel, speedFactor],
  );

  const handleSubmitTurn = useCallback(
    async (
      rawText: string,
      viaVoice: boolean,
      durationMs?: number,
      recognitionConfidence?: number | null,
    ) => {
      const clean = rawText.trim();
      if (!clean || isAnalyzing) return;
      const activeToken = sessionTokenRef.current;
      const activeScenarioId = scenarioId;
      const activeLevel = selectedLevel;
      const turnIdx = messages.filter((m) => m.role === 'user').length;
      const userMsgId = makeMsgId('u');

      playSound('click');
      setDraft('');
      setVoiceNotice(null);
      setIsAnalyzing(true);
      setMessages((prev) => [
        ...prev,
        {
          id: userMsgId,
          role: 'user',
          text: clean,
          timestamp: nowTimeLabel(),
          viaVoice,
          durationMs,
        },
      ]);

      try {
        const feedback = await analyzeChatTurn(clean, activeLevel, {
          viaVoice,
          durationMs,
          recognitionConfidence,
        });
        if (!mountedRef.current || sessionTokenRef.current !== activeToken) return;

        setMessages((prev) =>
          prev.map((m) => (m.id === userMsgId ? { ...m, feedback } : m)),
        );

        setProfile((prev) =>
          recordChatTurnToProfile(prev, {
            text: clean,
            feedback,
            scenarioId: activeScenarioId,
            level: activeLevel,
          }),
        );

        const reply = generatePartnerReply({
          scenarioId: activeScenarioId,
          level: activeLevel,
          userText: clean,
          feedback,
          turnIndex: turnIdx,
          usedFollowUpIndices: usedFollowUps,
        });
        setUsedFollowUps((prev) => [...prev, reply.followUpIndex].slice(-6));

        const partnerMsg: ChatMessage = {
          id: makeMsgId('p'),
          role: 'partner',
          text: reply.text,
          timestamp: nowTimeLabel(),
        };
        setMessages((prev) => [...prev, partnerMsg]);
        setIsAnalyzing(false);
        playSound(feedback.corrections.length === 0 ? 'success' : 'click');
        speakUtterance(reply.text, { triggerAutoListen: true });
      } catch {
        if (!mountedRef.current || sessionTokenRef.current !== activeToken) return;
        setIsAnalyzing(false);
        setVoiceNotice('Could not finish analyzing that turn. Please try again.');
      }
    },
    [isAnalyzing, messages, scenarioId, selectedLevel, speakUtterance, usedFollowUps],
  );

  submitTurnRef.current = (text, viaVoice, durationMs, confidence) => {
    void handleSubmitTurn(text, viaVoice, durationMs, confidence);
  };

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNotice(
        'Live microphone speech recognition is unavailable in this browser. Type your reply below to get instant grammar and coaching feedback.',
      );
      return;
    }
    stopPartnerSpeech();
    stopListeningSilently();
    setVoiceNotice(null);

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      rec.lang = accent;
      finalTranscriptRef.current = '';
      confidenceRef.current = [];
      userStoppedMicRef.current = false;
      listenStartRef.current = Date.now();
      setListenElapsedMs(0);
      setInterimText('');
      setIsListening(true);

      listenTimerRef.current = window.setInterval(() => {
        if (!mountedRef.current) return;
        setListenElapsedMs(Math.max(0, Date.now() - listenStartRef.current));
      }, 250);

      rec.onresult = (event) => {
        let finalized = '';
        let interim = '';
        const confSamples: number[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const alt = result?.[0];
          const piece = (alt?.transcript ?? '').trim();
          if (!piece) continue;
          if (result.isFinal) {
            finalized = finalized ? `${finalized} ${piece}` : piece;
            if (typeof alt?.confidence === 'number' && alt.confidence > 0) {
              confSamples.push(alt.confidence);
            }
          } else {
            interim = interim ? `${interim} ${piece}` : piece;
          }
        }
        finalTranscriptRef.current = finalized;
        if (confSamples.length > 0) confidenceRef.current = confSamples;
        setInterimText([finalized, interim].filter(Boolean).join(' '));
      };

      rec.onerror = (event) => {
        if (!mountedRef.current) return;
        stopListenTimer();
        setIsListening(false);
        const code = event?.error ?? '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceNotice('Microphone permission was denied. Allow mic access or type your reply below.');
        } else if (code !== 'aborted' && code !== 'no-speech') {
          setVoiceNotice(`Voice capture paused (${code}). You can retry or type your reply below.`);
        }
      };

      rec.onend = () => {
        if (!mountedRef.current) return;
        stopListenTimer();
        recognitionRef.current = null;
        setIsListening(false);
        const captured = finalTranscriptRef.current.trim();
        const elapsed = Math.max(0, Date.now() - listenStartRef.current);
        const avgConf =
          confidenceRef.current.length > 0
            ? confidenceRef.current.reduce((s, v) => s + v, 0) / confidenceRef.current.length
            : null;
        setInterimText('');
        setListenElapsedMs(0);
        if (captured && (userStoppedMicRef.current || phaseRef.current === 'room')) {
          submitTurnRef.current(captured, true, elapsed, avgConf);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      stopListenTimer();
      setIsListening(false);
      setVoiceNotice('Could not start microphone capture. Type your reply below instead.');
    }
  }, [accent, stopListenTimer, stopListeningSilently, stopPartnerSpeech]);

  startListeningRef.current = startListening;

  const handleStopAndSendMic = () => {
    userStoppedMicRef.current = true;
    const capturedFallback = interimText.trim();
    const rec = recognitionRef.current;
    if (rec) {
      if (!finalTranscriptRef.current.trim() && capturedFallback) {
        finalTranscriptRef.current = capturedFallback;
      }
      try {
        rec.stop();
      } catch {
        stopListeningSilently();
        if (capturedFallback) {
          const elapsed = Math.max(0, Date.now() - listenStartRef.current);
          submitTurnRef.current(capturedFallback, true, elapsed, null);
        }
      }
    } else if (capturedFallback) {
      stopListeningSilently();
      const elapsed = Math.max(0, Date.now() - listenStartRef.current);
      submitTurnRef.current(capturedFallback, true, elapsed, null);
    }
  };

  const handleStartScenario = (nextId: ChatScenarioId) => {
    const meta = getChatScenario(nextId);
    sessionTokenRef.current += 1;
    stopPartnerSpeech();
    stopListeningSilently();
    stopEchoRecognition();

    setScenarioId(nextId);
    setAccent(meta.accentDefault);
    setUsedFollowUps([]);
    setRevealedIds(new Set());
    setDraft('');
    setVoiceNotice(null);
    setEchoTarget(null);
    setEchoResult(null);
    setDismissedAdaptCount(-1);
    setSummarySavedForSession(false);

    const openerText = meta.openers[selectedLevel];
    setMessages([
      {
        id: makeMsgId('p'),
        role: 'partner',
        text: openerText,
        timestamp: nowTimeLabel(),
      },
    ]);
    setPhase('room');
    playSound('click');
    speakUtterance(openerText, {
      accentOverride: meta.accentDefault,
      triggerAutoListen: true,
    });
  };

  const handleEndSession = () => {
    stopPartnerSpeech();
    stopListeningSilently();
    stopEchoRecognition();
    playSound('click');
    if (!summarySavedForSession && userMessages.length > 0) {
      setProfile((prev) => {
        const next: ChatPartnerProfile = {
          ...prev,
          sessionsCompleted: prev.sessionsCompleted + 1,
          lastScenarioId: scenarioId,
          lastLevel: selectedLevel,
          updatedAt: new Date().toISOString(),
        };
        saveChatPartnerProfile(next);
        return next;
      });
      setSummarySavedForSession(true);
    }
    setPhase('summary');
  };

  const handleBackToLobby = () => {
    sessionTokenRef.current += 1;
    stopPartnerSpeech();
    stopListeningSilently();
    stopEchoRecognition();
    setPhase('lobby');
  };

  const handleRunEchoCheck = (spokenText: string) => {
    if (!echoTarget) return;
    const clean = spokenText.trim();
    if (!clean) return;
    const evalResult = evaluateEchoPronunciation(echoTarget.word, clean, 1200);
    const score = evalResult.pronunciationScore ?? evalResult.accuracyPercent ?? 0;
    const feedback =
      score >= 85
        ? `Strong match (${score}%). Sounds clear and natural.`
        : score >= 60
          ? `Close (${score}%). Listen slowly and repeat each syllable: ${echoTarget.syllables}.`
          : `Needs another try (${score}%). Focus on the syllable beats: ${echoTarget.syllables}.`;
    setEchoResult({ score, feedback });
    playSound(score >= 85 ? 'success' : 'click');
  };

  const handleStartEchoMic = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNotice('Mic check unavailable in this browser. Type what you said in the Echo Check box.');
      return;
    }
    stopPartnerSpeech();
    stopEchoRecognition();
    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = accent;
      setEchoListening(true);
      rec.onresult = (evt) => {
        const said = evt.results[0]?.[0]?.transcript ?? '';
        setEchoInput(said);
        handleRunEchoCheck(said);
      };
      rec.onerror = () => {
        setEchoListening(false);
      };
      rec.onend = () => {
        echoRecognitionRef.current = null;
        setEchoListening(false);
      };
      echoRecognitionRef.current = rec;
      rec.start();
    } catch {
      setEchoListening(false);
    }
  };

  const toggleRevealPartnerText = (msgId: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  const statusText = isAnalyzing
    ? 'Analyzing Turn...'
    : isListening
      ? 'Listening...'
      : isSpeakingPartner
        ? 'Partner Speaking...'
        : 'Ready';

  const statusClass = isListening
    ? 'chatp-status-pill is-live'
    : isSpeakingPartner
      ? 'chatp-status-pill is-speaking'
      : 'chatp-status-pill';

  if (phase === 'lobby') {
    return (
      <section className="panel-card scroll-reveal" aria-labelledby="chat-partner-heading">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div className="skill-identity">
            <div className="skill-icon-box">
              <SpeakingIcon size={18} />
            </div>
            <div>
              <h2 id="chat-partner-heading" style={{ margin: 0 }}>Chat Partner</h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Real-time voice conversations with live grammar coaching, pronunciation checks, adaptive levels, and personal focus goals.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              playSound('click');
              onBack();
            }}
          >
            <ArrowLeftIcon size={16} />
            <span>Back to Speaking Sections</span>
          </button>
        </div>

        <div className="chatp-focus-banner" role="status" style={{ marginBottom: '14px' }}>
          <strong style={{ color: 'var(--accent-lime)', fontSize: '0.88rem' }}>
            {focusTip.headline}
          </strong>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>{focusTip.detail}</span>
        </div>

        <div className="chatp-stats-strip" style={{ marginBottom: '16px' }}>
          <div className="chatp-stat-tile">
            <strong>{profile.sessionsCompleted}</strong>
            <span>Sessions</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{profile.totalTurns}</strong>
            <span>Turns</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{profile.avgGrammarScore !== null ? `${profile.avgGrammarScore}%` : '--'}</strong>
            <span>Avg Grammar</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{profile.avgClarityScore !== null ? `${profile.avgClarityScore}%` : '--'}</strong>
            <span>Avg Clarity</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{profile.cleanTurnStreak}</strong>
            <span>Clean Streak</span>
          </div>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
            <h3 style={{ fontSize: '0.96rem', margin: 0 }}>Choose Your Proficiency Level</h3>
            <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
              Target pace: {levelConfig.targetWpm[0]}-{levelConfig.targetWpm[1]} WPM
            </span>
          </div>
          <div className="chatp-level-pills" role="group" aria-label="Proficiency level selector">
            {CHAT_LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                aria-pressed={selectedLevel === lvl}
                className={`chatp-level-btn${selectedLevel === lvl ? ' is-active' : ''}`}
                onClick={() => {
                  playSound('click');
                  setSelectedLevel(lvl);
                }}
              >
                {lvl}
              </button>
            ))}
          </div>
          <p className="muted-copy" style={{ fontSize: '0.82rem', marginTop: '6px' }}>
            {levelConfig.description}
          </p>
        </div>

        <div className="chatp-scenario-grid" aria-label="Conversation scenarios">
          {CHAT_SCENARIOS.map((item) => {
            const isRecent = profile.lastScenarioId === item.id;
            return (
              <article
                key={item.id}
                className={`chatp-scenario-card${isRecent ? ' is-recent' : ''}`}
              >
                <div className="row-between" style={{ gap: '8px', alignItems: 'flex-start' }}>
                  <div>
                    <h3 style={{ fontSize: '1.02rem', margin: 0 }}>{item.title}</h3>
                    <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                      {item.personaName} · {item.personaRole}
                    </span>
                  </div>
                  {isRecent && (
                    <span className="status-tag status-tag-passed">Recent</span>
                  )}
                </div>
                <p className="muted-copy" style={{ fontSize: '0.82rem', margin: 0 }}>
                  {item.tagline}
                </p>
                <p style={{ fontSize: '0.78rem', margin: 0, color: 'var(--text-primary)' }}>
                  <strong>Goal:</strong> {item.goal}
                </p>
                <div className="row-wrap" style={{ gap: '6px' }}>
                  {item.focusAreas.map((area) => (
                    <span key={area} className="status-tag status-tag-neutral">
                      {area}
                    </span>
                  ))}
                </div>
                <div style={{ marginTop: 'auto', paddingTop: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleStartScenario(item.id)}
                  >
                    Start Chat
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {profile.learnedUpgrades.length > 0 && (
          <div style={{ marginTop: '16px' }}>
            <h3 style={{ fontSize: '0.88rem', marginBottom: '6px' }}>Saved Vocabulary Upgrades</h3>
            <div className="row-wrap" style={{ gap: '6px' }}>
              {profile.learnedUpgrades.slice(0, 6).map((up) => (
                <span key={up} className="status-tag status-tag-passed">{up}</span>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }

  if (phase === 'summary') {
    return (
      <section className="panel-card scroll-reveal" aria-labelledby="chat-summary-heading">
        <div className="chatp-summary-hero" style={{ marginBottom: '16px' }}>
          <div>
            <span className="status-tag status-tag-passed" style={{ marginBottom: '6px', display: 'inline-block' }}>
              Session Complete · {scenario.title}
            </span>
            <h2 id="chat-summary-heading" style={{ margin: 0 }}>Session Coaching Summary</h2>
            <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
              Practiced at {selectedLevel} level with {scenario.personaName} ({scenario.personaRole}).
            </p>
          </div>
          <div className="chatp-score-badge" aria-label="Overall session score">
            {summary.overallScore}%
          </div>
        </div>

        <div className="chatp-stats-strip" style={{ marginBottom: '16px' }}>
          <div className="chatp-stat-tile">
            <strong>{summary.grammarAvg}%</strong>
            <span>Grammar Avg</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{summary.clarityAvg}%</strong>
            <span>Clarity Avg</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{summary.avgWpm !== null ? `${summary.avgWpm}` : '--'}</strong>
            <span>Avg WPM</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{summary.turnCount}</strong>
            <span>Turns</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{summary.totalWords}</strong>
            <span>Words</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{summary.totalFillers}</strong>
            <span>Fillers</span>
          </div>
        </div>

        {summary.topErrors.length > 0 && (
          <div style={{ marginBottom: '16px' }}>
            <h3 style={{ fontSize: '0.94rem', marginBottom: '8px' }}>Top Error Patterns</h3>
            <div className="row-wrap" style={{ gap: '8px' }}>
              {summary.topErrors.map((err) => (
                <span key={err.category} className="status-tag status-tag-blocked">
                  {err.category}: {err.count}
                </span>
              ))}
            </div>
          </div>
        )}

        {summary.keyCorrections.length > 0 && (
          <div style={{ marginBottom: '16px' }}>
            <h3 style={{ fontSize: '0.94rem', marginBottom: '8px' }}>Key Corrections to Practice</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {summary.keyCorrections.map((fix, idx) => (
                <div key={`${fix.original}-${idx}`} className="chatp-coach-fix">
                  <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                    <span>
                      <span className="status-tag status-tag-neutral" style={{ marginRight: '6px' }}>
                        {fix.category ?? 'Grammar'}
                      </span>
                      <del>{fix.original}</del> {'->'} <strong>{fix.suggestion}</strong>
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => speakUtterance(fix.suggestion, { rateOverride: 0.88 })}
                    >
                      <SoundOnIcon size={14} />
                      <span>Listen</span>
                    </button>
                  </div>
                  <span className="muted-copy" style={{ fontSize: '0.78rem' }}>{fix.reason}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {summary.vocabUpgrades.length > 0 && (
          <div style={{ marginBottom: '16px' }}>
            <h3 style={{ fontSize: '0.94rem', marginBottom: '8px' }}>Vocabulary Upgrades</h3>
            <div className="row-wrap" style={{ gap: '8px' }}>
              {summary.vocabUpgrades.map((up) => (
                <span key={up.basic} className="status-tag status-tag-passed">
                  {up.basic} {'->'} {up.stronger}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="chatp-focus-banner" style={{ marginBottom: '18px' }}>
          <strong style={{ color: 'var(--accent-lime)', fontSize: '0.88rem' }}>
            Recommended Next Study Topic: {summary.recommendedStudyTopic.label}
          </strong>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
            {summary.recommendedStudyTopic.reason}
          </span>
        </div>

        <div className="row-wrap" style={{ gap: '10px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleStartScenario(scenarioId)}
          >
            Start New Session
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleBackToLobby}
          >
            <ArrowLeftIcon size={16} />
            <span>Back to Scenarios</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="panel-card scroll-reveal" aria-labelledby="chat-room-heading">
      <div className="chatp-room-shell">
        <div className="chatp-toolbar">
          <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleBackToLobby}
            >
              <ArrowLeftIcon size={15} />
              <span>Scenarios</span>
            </button>
            <div>
              <h2 id="chat-room-heading" style={{ fontSize: '1.05rem', margin: 0 }}>
                {scenario.title}
              </h2>
              <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                {scenario.personaName} · {scenario.personaRole}
              </span>
            </div>
            <span className={statusClass} aria-live="polite">{statusText}</span>
          </div>

          <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
            <select
              aria-label="Proficiency level"
              className="chatp-select"
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value as ChatProficiencyLevel)}
            >
              {CHAT_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>

            <select
              aria-label="Partner accent"
              className="chatp-select"
              value={accent}
              onChange={(e) => setAccent(e.target.value as AccentCode)}
            >
              {ACCENTS.map((a) => (
                <option key={a.code} value={a.code}>{a.label}</option>
              ))}
            </select>

            <button
              type="button"
              className="chatp-toggle-btn"
              onClick={() => setSpeedIdx((prev) => (prev + 1) % SPEED_STEPS.length)}
              aria-label="Cycle playback speed"
            >
              Speed: {speedFactor}x
            </button>

            <button
              type="button"
              aria-pressed={autoListen}
              className={`chatp-toggle-btn${autoListen ? ' is-on' : ''}`}
              onClick={() => setAutoListen((prev) => !prev)}
            >
              Auto-Listen
            </button>

            <button
              type="button"
              aria-pressed={hidePartnerText}
              className={`chatp-toggle-btn${hidePartnerText ? ' is-on' : ''}`}
              onClick={() => setHidePartnerText((prev) => !prev)}
            >
              Hide Partner Text
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleEndSession}
            >
              End &amp; Review Session
            </button>
          </div>
        </div>

        {adaptSuggestion && (
          <div className="chatp-adapt-banner" role="status">
            <span>{adaptSuggestion.reason}</span>
            <div className="row-wrap" style={{ gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  playSound('success');
                  setSelectedLevel(adaptSuggestion.suggestedLevel);
                  setDismissedAdaptCount(userMessages.length);
                }}
              >
                Switch to {adaptSuggestion.suggestedLevel}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDismissedAdaptCount(userMessages.length)}
              >
                Keep Current
              </button>
            </div>
          </div>
        )}

        <div className="chatp-transcript" role="log" aria-live="polite" aria-label="Conversation transcript">
          {messages.map((msg) => {
            if (msg.role === 'partner') {
              const hidden = hidePartnerText && !revealedIds.has(msg.id);
              return (
                <div key={msg.id} className="chatp-msg-wrap is-partner">
                  <div className="chatp-bubble is-partner">
                    {hidden
                      ? 'Audio message hidden for listening immersion. Replay or tap Reveal to inspect.'
                      : msg.text}
                  </div>
                  <div className="chatp-msg-meta">
                    <span>{scenario.personaName} · {msg.timestamp}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => speakUtterance(msg.text)}
                    >
                      <SoundOnIcon size={14} />
                      <span>Replay</span>
                    </button>
                    {hidePartnerText && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => toggleRevealPartnerText(msg.id)}
                      >
                        {hidden ? 'Reveal' : 'Hide'}
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const fb = msg.feedback;
            return (
              <div key={msg.id} className="chatp-msg-wrap is-user">
                <div className="chatp-bubble is-user">{msg.text}</div>
                <div className="chatp-msg-meta">
                  <span>{msg.viaVoice ? 'Voice' : 'Typed'} · {msg.timestamp}</span>
                  {fb && (
                    <>
                      <span
                        className={`status-tag ${fb.corrections.length === 0 ? 'status-tag-passed' : 'status-tag-blocked'}`}
                      >
                        Grammar {fb.grammarScore}% ·{' '}
                        {fb.corrections.length === 0
                          ? 'Clean'
                          : `${fb.corrections.length} edit${fb.corrections.length === 1 ? '' : 's'}`}
                      </span>
                      <span className="status-tag status-tag-neutral">
                        Clarity {fb.pronunciation.score}% ({fb.pronunciation.confidenceLabel})
                      </span>
                      {fb.pronunciation.wpm !== null && (
                        <span className="status-tag status-tag-neutral">
                          {fb.pronunciation.wpm} WPM · {fb.pronunciation.paceLabel}
                        </span>
                      )}
                      {fb.pronunciation.fillerCount > 0 && (
                        <span className="status-tag status-tag-blocked">
                          Fillers: {fb.pronunciation.fillerCount}
                        </span>
                      )}
                    </>
                  )}
                </div>

                {fb && (
                  <div className="chatp-coach-card" aria-label="Turn coaching feedback">
                    {fb.corrections.length === 0 ? (
                      <div className="row-wrap" style={{ gap: '6px', color: 'var(--accent-lime)', fontWeight: 600 }}>
                        <CheckIcon size={14} />
                        <span>Clean grammar on this turn.</span>
                      </div>
                    ) : (
                      <>
                        <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '0.8rem', color: 'var(--accent-orange-text)' }}>
                            Live Grammar Coach ({fb.corrections.length})
                          </strong>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => speakUtterance(fb.correctedText, { rateOverride: 0.9 })}
                          >
                            <SoundOnIcon size={14} />
                            <span>Say Corrected</span>
                          </button>
                        </div>
                        {fb.corrections.map((fix, idx) => (
                          <div key={`${fix.original}-${idx}`} className="chatp-coach-fix">
                            <div>
                              <span className="status-tag status-tag-neutral" style={{ marginRight: '6px' }}>
                                {fix.category ?? 'Grammar'}
                              </span>
                              <del>{fix.original}</del> {'->'} <strong>{fix.suggestion}</strong>
                            </div>
                            <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                              {fix.reason}
                            </span>
                          </div>
                        ))}
                        {fb.recastHint && (
                          <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                            {fb.recastHint}
                          </span>
                        )}
                      </>
                    )}

                    {fb.vocabUpgrade && (
                      <div className="chatp-vocab-tip">
                        Vocabulary upgrade: replace &quot;{fb.vocabUpgrade.basic}&quot; with{' '}
                        <strong>&quot;{fb.vocabUpgrade.stronger}&quot;</strong>.
                      </div>
                    )}

                    {fb.pronunciation.trickyWords.length > 0 && (
                      <div className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
                        <span className="muted-copy" style={{ fontSize: '0.75rem' }}>
                          Pronunciation practice:
                        </span>
                        {fb.pronunciation.trickyWords.map((tw) => (
                          <span key={tw.word} className="chatp-tricky-chip">
                            <strong>{tw.word}</strong>
                            <span className="muted-copy">({tw.syllables})</span>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => speakUtterance(tw.word, { rateOverride: 0.72 })}
                            >
                              Listen
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEchoTarget({ msgId: msg.id, word: tw.word, syllables: tw.syllables });
                                setEchoInput('');
                                setEchoResult(null);
                              }}
                            >
                              Echo Check
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {echoTarget && echoTarget.msgId === msg.id && (
                      <div className="chatp-echo-box">
                        <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                          <span>
                            Echo Check: <strong>{echoTarget.word}</strong> ({echoTarget.syllables})
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              stopEchoRecognition();
                              setEchoTarget(null);
                              setEchoResult(null);
                            }}
                          >
                            Close
                          </button>
                        </div>
                        <div className="row-wrap" style={{ gap: '8px' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={handleStartEchoMic}
                            disabled={echoListening}
                          >
                            <SpeakingIcon size={14} />
                            <span>{echoListening ? 'Listening...' : 'Speak Word'}</span>
                          </button>
                          <input
                            type="text"
                            className="chatp-text-input"
                            style={{ minWidth: '140px', padding: '6px 10px' }}
                            value={echoInput}
                            onChange={(e) => setEchoInput(e.target.value)}
                            placeholder="Or type word heard..."
                            aria-label="Echo check word input"
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleRunEchoCheck(echoInput)}
                          >
                            Check
                          </button>
                        </div>
                        {echoResult && (
                          <span
                            role="status"
                            style={{
                              color: echoResult.score >= 85 ? 'var(--accent-lime)' : 'var(--accent-orange-text)',
                              fontWeight: 600,
                            }}
                          >
                            {echoResult.feedback}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {isAnalyzing && (
            <div className="muted-copy" style={{ fontSize: '0.82rem' }}>
              Reviewing grammar, pronunciation cues, and preparing {scenario.personaName}&apos;s reply...
            </div>
          )}
          <div ref={transcriptEndRef} />
        </div>

        <div className="chatp-composer">
          {voiceNotice && (
            <p role="status" className="muted-copy" style={{ fontSize: '0.8rem', margin: 0, color: 'var(--accent-orange-text)' }}>
              {voiceNotice}
            </p>
          )}

          {isListening && (
            <div className="chatp-listening-bar" role="status">
              <span>
                <strong style={{ color: '#FF8A1E' }}>Mic Live</strong> · {formatTimerClock(listenElapsedMs)} ·{' '}
                {interimText || 'Speak naturally, then tap Stop & Send.'}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleStopAndSendMic}
              >
                <StopIcon size={14} />
                <span>Stop &amp; Send</span>
              </button>
            </div>
          )}

          <div className="chatp-composer-row">
            {isListening ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={stopListeningSilently}
              >
                Cancel Mic
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={isAnalyzing}
                onClick={startListening}
              >
                <SpeakingIcon size={16} />
                <span>{speechSupported ? 'Start Speaking' : 'Voice Mic'}</span>
              </button>
            )}

            <input
              ref={inputRef}
              type="text"
              className="chatp-text-input"
              aria-label="Type your response"
              placeholder={`Reply to ${scenario.personaName} or tap a hint below...`}
              value={draft}
              disabled={isAnalyzing}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmitTurn(draft, false);
                }
              }}
            />

            <button
              type="button"
              className="btn btn-secondary"
              disabled={isAnalyzing || draft.trim().length === 0}
              onClick={() => void handleSubmitTurn(draft, false)}
            >
              Send
            </button>
          </div>

          <div className="chatp-hint-row" aria-label="Reply hints">
            <span className="muted-copy" style={{ fontSize: '0.76rem', alignSelf: 'center' }}>
              Reply hints:
            </span>
            {scenario.hints[selectedLevel].map((hint) => (
              <button
                key={hint}
                type="button"
                className="chatp-hint-chip"
                onClick={() => {
                  setDraft(hint);
                  inputRef.current?.focus();
                }}
              >
                {hint}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
