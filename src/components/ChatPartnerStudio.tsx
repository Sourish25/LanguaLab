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
  buildPartnerTurn,
  createInitialConversationMemory,
  type ConversationMemory,
} from '../domain/chatConversationEngine';
import {
  analyzeChatTurn,
  computeSessionSummary,
  evaluateEchoPronunciation,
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

function getPersonaInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CP';
  return parts
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [openOverviewIds, setOpenOverviewIds] = useState<Set<string>>(() => new Set());
  const [simplerOpenIds, setSimplerOpenIds] = useState<Set<string>>(() => new Set());
  const [exampleOpenIds, setExampleOpenIds] = useState<Set<string>>(() => new Set());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memory, setMemory] = useState<ConversationMemory>(() =>
    createInitialConversationMemory('', 'Independent', 'everyday-chat'),
  );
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
  const [echoTarget, setEchoTarget] = useState<{
    msgId: string;
    word: string;
    syllables: string;
    cue: string;
    tip: string;
  } | null>(null);
  const [echoInput, setEchoInput] = useState('');
  const [echoListening, setEchoListening] = useState(false);
  const [echoNotice, setEchoNotice] = useState<string | null>(null);
  const [echoResult, setEchoResult] = useState<{ score: number; feedback: string } | null>(null);

  const mountedRef = useRef(true);
  const phaseRef = useRef<StudioPhase>('lobby');
  const sessionTokenRef = useRef(0);
  const ttsUtteranceIdRef = useRef(0);
  const echoTokenRef = useRef(0);
  const accentTouchedRef = useRef(false);
  const isAnalyzingRef = useRef(false);
  const echoListeningRef = useRef(false);
  const memoryRef = useRef<ConversationMemory>(memory);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const echoRecognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const listenStartRef = useRef<number>(0);
  const listenTimerRef = useRef<number | null>(null);
  const finalTranscriptRef = useRef('');
  const confidenceRef = useRef<number[]>([]);
  const userStoppedMicRef = useRef(false);
  const autoListenRef = useRef(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const echoInputRef = useRef<HTMLInputElement | null>(null);
  const lobbyHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const startListeningRef = useRef<() => void>(() => {});
  const submitTurnRef = useRef<
    (text: string, viaVoice: boolean, durationMs?: number, confidence?: number | null) => void
  >(() => {});

  phaseRef.current = phase;
  autoListenRef.current = autoListen;
  memoryRef.current = memory;
  isAnalyzingRef.current = isAnalyzing;
  echoListeningRef.current = echoListening;

  const scenario = useMemo(() => getChatScenario(scenarioId), [scenarioId]);
  const levelConfig = CHAT_LEVEL_CONFIG[selectedLevel];
  const speedFactor = SPEED_STEPS[speedIdx];
  const speechSupported = getSpeechRecognitionCtor() !== null;
  const focusTip = useMemo(() => getPersonalizedFocusTip(profile), [profile]);
  const userMessages = useMemo(
    () => messages.filter((m) => m.role === 'user'),
    [messages],
  );
  const latestPartnerId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'partner') return messages[i].id;
    }
    return null;
  }, [messages]);
  const latestUserId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') return messages[i].id;
    }
    return null;
  }, [messages]);
  const adaptSuggestion = useMemo(
    () =>
      dismissedAdaptCount === userMessages.length
        ? null
        : getAdaptiveLevelSuggestion(selectedLevel, userMessages),
    [dismissedAdaptCount, selectedLevel, userMessages],
  );
  const summary = useMemo(() => computeSessionSummary(messages), [messages]);
  const activeHints = memory.lastHints.length > 0 ? memory.lastHints : [...scenario.hints[selectedLevel]];

  useEffect(() => {
    const loaded = loadChatPartnerProfile(studentKey);
    setProfile(loaded);
    if (loaded.lastLevel) setSelectedLevel(loaded.lastLevel);
    if (loaded.lastScenarioId) setScenarioId(loaded.lastScenarioId);
  }, [studentKey]);

  // Focus management on phase changes
  useEffect(() => {
    if (phase === 'room') {
      inputRef.current?.focus();
    } else if (phase === 'summary') {
      summaryHeadingRef.current?.focus();
    } else if (phase === 'lobby') {
      lobbyHeadingRef.current?.focus();
    }
  }, [phase]);

  // Focus Echo input when Echo Check opens
  useEffect(() => {
    if (echoTarget) {
      echoInputRef.current?.focus();
    }
  }, [echoTarget]);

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
    ttsUtteranceIdRef.current += 1;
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
    echoTokenRef.current += 1;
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
    userStoppedMicRef.current = false;
    finalTranscriptRef.current = '';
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
      const myUtteranceId = ++ttsUtteranceIdRef.current;
      try {
        window.speechSynthesis.cancel();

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
          if (!mountedRef.current || ttsUtteranceIdRef.current !== myUtteranceId) return;
          setIsSpeakingPartner(false);
          if (
            options?.triggerAutoListen &&
            autoListenRef.current &&
            phaseRef.current === 'room' &&
            !isAnalyzingRef.current &&
            !echoListeningRef.current
          ) {
            startListeningRef.current();
          }
        };
        utterance.onerror = () => {
          if (!mountedRef.current || ttsUtteranceIdRef.current !== myUtteranceId) return;
          setIsSpeakingPartner(false);
        };
        setIsSpeakingPartner(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        if (ttsUtteranceIdRef.current === myUtteranceId) {
          setIsSpeakingPartner(false);
        }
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
      if (!clean || isAnalyzingRef.current) return;
      const activeToken = sessionTokenRef.current;
      const activeScenarioId = scenarioId;
      const activeLevel = selectedLevel;
      const userMsgId = makeMsgId('u');

      playSound('click');
      setDraft('');
      setVoiceNotice(null);
      setIsAnalyzing(true);
      isAnalyzingRef.current = true;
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
          scenarioId: activeScenarioId,
          lastPartnerText: memoryRef.current.lastPartnerText,
          activeTopicId: memoryRef.current.activeTopicId,
          turnCount: memoryRef.current.turnCount,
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

        const turn = buildPartnerTurn({
          scenarioId: activeScenarioId,
          level: activeLevel,
          userText: clean,
          memory: memoryRef.current,
          contextStatus: feedback.contextCheck.status,
        });
        memoryRef.current = turn.nextMemory;
        setMemory(turn.nextMemory);

        const partnerMsg: ChatMessage = {
          id: makeMsgId('p'),
          role: 'partner',
          text: turn.text,
          simplerText: turn.simplerText,
          exampleReply: turn.exampleReply,
          timestamp: nowTimeLabel(),
        };
        setMessages((prev) => [...prev, partnerMsg]);
        setIsAnalyzing(false);
        isAnalyzingRef.current = false;
        playSound(feedback.corrections.length === 0 ? 'success' : 'click');
        speakUtterance(turn.text, { triggerAutoListen: true });
      } catch {
        if (!mountedRef.current || sessionTokenRef.current !== activeToken) return;
        setIsAnalyzing(false);
        isAnalyzingRef.current = false;
        setVoiceNotice('Could not finish analyzing that turn. Please try again.');
      }
    },
    [scenarioId, selectedLevel, speakUtterance],
  );

  submitTurnRef.current = (text, viaVoice, durationMs, confidence) => {
    void handleSubmitTurn(text, viaVoice, durationMs, confidence);
  };

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNotice(
        'Live microphone speech recognition is unavailable in this browser. Type your reply below for full coaching and partner replies.',
      );
      return;
    }
    stopPartnerSpeech();
    stopEchoRecognition();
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
        if (code !== 'aborted') {
          finalTranscriptRef.current = '';
        }
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceNotice('Microphone permission was denied. Allow mic access or type your reply below.');
        } else if (code === 'no-speech') {
          setVoiceNotice('No speech heard. Tap Start Speaking to try again or type your reply below.');
        } else if (code !== 'aborted') {
          setVoiceNotice(`Voice capture paused (${code}). Retry or type your reply below.`);
        }
      };

      rec.onend = () => {
        if (!mountedRef.current) return;
        stopListenTimer();
        recognitionRef.current = null;
        setIsListening(false);
        const captured = finalTranscriptRef.current.trim();
        const shouldSubmit = userStoppedMicRef.current && captured.length > 0;
        const elapsed = Math.max(0, Date.now() - listenStartRef.current);
        const avgConf =
          confidenceRef.current.length > 0
            ? confidenceRef.current.reduce((s, v) => s + v, 0) / confidenceRef.current.length
            : null;
        userStoppedMicRef.current = false;
        finalTranscriptRef.current = '';
        setInterimText('');
        setListenElapsedMs(0);
        if (shouldSubmit && phaseRef.current === 'room') {
          submitTurnRef.current(captured, true, elapsed, avgConf);
        } else if (captured && phaseRef.current === 'room') {
          // Put unexpected cut-off transcript safely into input box so nothing is lost or prematurely submitted.
          setDraft(captured);
          setVoiceNotice('Mic paused automatically. Review your captured words below and press Send.');
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      stopListenTimer();
      setIsListening(false);
      setVoiceNotice('Could not start microphone capture. Type your reply below instead.');
    }
  }, [accent, stopEchoRecognition, stopListenTimer, stopListeningSilently, stopPartnerSpeech]);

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

  const handleLevelChange = (nextLevel: ChatProficiencyLevel) => {
    setSelectedLevel(nextLevel);
    const meta = getChatScenario(scenarioId);
    setMemory((prev) => {
      const updated = { ...prev, lastHints: [...meta.hints[nextLevel]] };
      memoryRef.current = updated;
      return updated;
    });
  };

  const handleAccentChange = (nextAccent: AccentCode) => {
    accentTouchedRef.current = true;
    stopPartnerSpeech();
    stopEchoRecognition();
    if (isListening) {
      stopListeningSilently();
      setVoiceNotice('Accent updated. Tap Start Speaking to resume with the new accent.');
    }
    setAccent(nextAccent);
  };

  const handleStartScenario = (nextId: ChatScenarioId) => {
    const meta = getChatScenario(nextId);
    sessionTokenRef.current += 1;
    stopPartnerSpeech();
    stopListeningSilently();
    stopEchoRecognition();

    const chosenAccent = accentTouchedRef.current ? accent : meta.accentDefault;
    const openerText = meta.openers[selectedLevel];
    const initialMem = createInitialConversationMemory(openerText, selectedLevel, nextId);
    memoryRef.current = initialMem;
    setMemory(initialMem);

    setIsAnalyzing(false);
    isAnalyzingRef.current = false;
    setScenarioId(nextId);
    setAccent(chosenAccent);
    setSettingsOpen(false);
    setRevealedIds(new Set());
    setOpenOverviewIds(new Set());
    setSimplerOpenIds(new Set());
    setExampleOpenIds(new Set());
    setDraft('');
    setVoiceNotice(null);
    setEchoTarget(null);
    setEchoInput('');
    setEchoNotice(null);
    setEchoResult(null);
    setDismissedAdaptCount(-1);
    setSummarySavedForSession(false);

    setMessages([
      {
        id: makeMsgId('p'),
        role: 'partner',
        text: openerText,
        simplerText: initialMem.lastSimplerText,
        exampleReply: initialMem.lastExampleReply,
        timestamp: nowTimeLabel(),
      },
    ]);
    setPhase('room');
    playSound('click');
    speakUtterance(openerText, {
      accentOverride: chosenAccent,
      triggerAutoListen: true,
    });
  };

  const handleEndSession = () => {
    sessionTokenRef.current += 1;
    stopPartnerSpeech();
    stopListeningSilently();
    stopEchoRecognition();
    setIsAnalyzing(false);
    isAnalyzingRef.current = false;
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
    setIsAnalyzing(false);
    isAnalyzingRef.current = false;
    setEchoTarget(null);
    setEchoInput('');
    setEchoNotice(null);
    setEchoResult(null);
    setPhase('lobby');
  };

  const handleRunEchoCheck = (spokenText: string) => {
    if (!echoTarget) return;
    const clean = spokenText.trim();
    if (!clean) return;
    setEchoNotice(null);
    const evalResult = evaluateEchoPronunciation(echoTarget.word, clean, 1200);
    const score = evalResult.pronunciationScore ?? evalResult.accuracyPercent ?? 0;
    const feedback =
      score >= 85
        ? `Clear match (${score}%). Sounds natural.`
        : score >= 60
          ? `Close (${score}%). Aim for: ${echoTarget.cue}.`
          : `Try once more (${score}%). Break it down: ${echoTarget.cue}.`;
    setEchoResult({ score, feedback });
    playSound(score >= 85 ? 'success' : 'click');
  };

  const handleStartEchoMic = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setEchoNotice('Mic check unavailable in this browser. Type what you said below.');
      return;
    }
    stopPartnerSpeech();
    stopListeningSilently();
    stopEchoRecognition();
    setEchoNotice(null);
    const myEchoToken = ++echoTokenRef.current;
    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = accent;
      setEchoListening(true);
      rec.onresult = (evt) => {
        if (!mountedRef.current || echoTokenRef.current !== myEchoToken) return;
        const said = evt.results[0]?.[0]?.transcript ?? '';
        setEchoInput(said);
        handleRunEchoCheck(said);
      };
      rec.onerror = (evt) => {
        if (!mountedRef.current || echoTokenRef.current !== myEchoToken) return;
        setEchoListening(false);
        const code = evt?.error ?? '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setEchoNotice('Microphone access denied. Type what you said instead.');
        } else if (code !== 'aborted') {
          setEchoNotice('Could not hear that clearly. Try again or type below.');
        }
      };
      rec.onend = () => {
        if (!mountedRef.current || echoTokenRef.current !== myEchoToken) return;
        echoRecognitionRef.current = null;
        setEchoListening(false);
      };
      echoRecognitionRef.current = rec;
      rec.start();
    } catch {
      if (echoTokenRef.current === myEchoToken) {
        setEchoListening(false);
        setEchoNotice('Could not start Echo Check mic. Type the word below.');
      }
    }
  };

  const toggleInSet = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string,
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const statusText = isAnalyzing
    ? 'Thinking...'
    : isListening
      ? 'Listening...'
      : isSpeakingPartner
        ? 'Speaking...'
        : 'Ready';

  const statusClass = isListening
    ? 'chatp-status-pill is-live'
    : isSpeakingPartner
      ? 'chatp-status-pill is-speaking'
      : 'chatp-status-pill';

  if (phase === 'lobby') {
    return (
      <section className="panel-card scroll-reveal" aria-labelledby="chat-partner-heading">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
          <div className="skill-identity">
            <div className="skill-icon-box">
              <SpeakingIcon size={18} />
            </div>
            <div>
              <h2
                id="chat-partner-heading"
                ref={lobbyHeadingRef}
                tabIndex={-1}
                style={{ margin: 0 }}
              >
                Chat Partner
              </h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Context-aware speaking sessions with live grammar edits, phonetic stress cues, adaptive levels, and personal focus goals.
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

        <div className="chatp-focus-banner" role="status" style={{ marginBottom: '12px' }}>
          <strong className="chatp-focus-title">{focusTip.headline}</strong>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>{focusTip.detail}</span>
        </div>

        <div className="chatp-stats-strip" style={{ marginBottom: '14px' }}>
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
            <span>Voice Clarity</span>
          </div>
          <div className="chatp-stat-tile">
            <strong>{profile.cleanTurnStreak}</strong>
            <span>Clean Streak</span>
          </div>
        </div>

        <div style={{ marginBottom: '14px' }}>
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
            <h3 style={{ fontSize: '0.94rem', margin: 0 }}>Proficiency Level</h3>
            <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
              {levelConfig.description} Target pace: {levelConfig.targetWpm[0]}-{levelConfig.targetWpm[1]} WPM.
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
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <span className="chatp-avatar" aria-hidden="true">
                      {getPersonaInitials(item.personaName)}
                    </span>
                    <div>
                      <h3 style={{ fontSize: '1.02rem', margin: 0 }}>{item.title}</h3>
                      <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                        {item.personaName} · {item.personaRole}
                      </span>
                    </div>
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
          <div style={{ marginTop: '14px' }}>
            <h3 style={{ fontSize: '0.88rem', marginBottom: '6px' }}>Saved Phrasing Upgrades</h3>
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
    const isEmptySession = summary.turnCount === 0;
    return (
      <section className="panel-card scroll-reveal" aria-labelledby="chat-summary-heading">
        <div className={`chatp-summary-hero${isEmptySession ? ' is-empty' : ''}`} style={{ marginBottom: '16px' }}>
          <div>
            <span
              className={`status-tag ${isEmptySession ? 'status-tag-neutral' : 'status-tag-passed'}`}
              style={{ marginBottom: '6px', display: 'inline-block' }}
            >
              {isEmptySession ? 'No Turns Recorded' : `Session Complete · ${scenario.title}`}
            </span>
            <h2
              id="chat-summary-heading"
              ref={summaryHeadingRef}
              tabIndex={-1}
              style={{ margin: 0 }}
            >
              {isEmptySession ? 'Ready When You Are' : 'Session Coaching Summary'}
            </h2>
            <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
              {isEmptySession
                ? 'Send at least one spoken or typed reply to unlock your grammar review, Before vs After polish, and personalized drill.'
                : `Practiced at ${selectedLevel} level with ${scenario.personaName} (${scenario.personaRole}).`}
            </p>
          </div>
          {!isEmptySession && (
            <div className="chatp-score-badge" aria-label="Overall session score">
              {summary.overallScore}%
            </div>
          )}
        </div>

        {!isEmptySession && (
          <>
            <div className="chatp-stats-strip" style={{ marginBottom: '16px' }}>
              <div className="chatp-stat-tile">
                <strong>{summary.grammarAvg}%</strong>
                <span>Grammar Avg</span>
              </div>
              <div className="chatp-stat-tile">
                <strong>{summary.clarityAvg !== null ? `${summary.clarityAvg}%` : 'Typed'}</strong>
                <span>Voice Clarity</span>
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

            {summary.beforeAfterPairs.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <h3 style={{ fontSize: '0.94rem', marginBottom: '8px' }}>Before vs After Polish</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {summary.beforeAfterPairs.map((pair, idx) => (
                    <div key={`${pair.focus}-${idx}`} className="chatp-polish-card">
                      <div className="chatp-polish-col">
                        <span className="chatp-polish-label">You said ({pair.focus})</span>
                        <span>{pair.original}</span>
                      </div>
                      <div className="chatp-polish-col">
                        <div className="row-between" style={{ gap: '8px', alignItems: 'center' }}>
                          <span className="chatp-polish-label is-lime">More natural</span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            aria-label={`Listen to polished version ${idx + 1}`}
                            onClick={() => speakUtterance(pair.improved, { rateOverride: 0.9 })}
                          >
                            <SoundOnIcon size={13} />
                            <span>Listen</span>
                          </button>
                        </div>
                        <strong style={{ color: 'var(--text-primary)' }}>{pair.improved}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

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

            {summary.vocabUpgrades.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <h3 style={{ fontSize: '0.94rem', marginBottom: '8px' }}>Phrasing Upgrades to Keep</h3>
                <div className="row-wrap" style={{ gap: '8px' }}>
                  {summary.vocabUpgrades.map((up) => (
                    <span key={up.basic} className="status-tag status-tag-passed">
                      {up.basic} → {up.stronger}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="chatp-drill-grid" style={{ marginBottom: '18px' }}>
              <div className="chatp-focus-banner">
                <strong className="chatp-focus-title">
                  Recommended Next Study Topic: {summary.recommendedStudyTopic.label}
                </strong>
                <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
                  {summary.recommendedStudyTopic.reason}
                </span>
              </div>
              <div className="chatp-focus-banner is-orange">
                <strong className="chatp-focus-title">
                  1-Minute Drill: {summary.nextDrill.title}
                </strong>
                <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
                  {summary.nextDrill.instruction}
                </span>
              </div>
            </div>
          </>
        )}

        <div className="row-wrap" style={{ gap: '10px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleStartScenario(scenarioId)}
          >
            {isEmptySession ? 'Return to Chat' : 'Start New Session'}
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
            <span className="chatp-avatar is-sm" aria-hidden="true">
              {getPersonaInitials(scenario.personaName)}
            </span>
            <div>
              <h2 id="chat-room-heading" style={{ fontSize: '1.05rem', margin: 0 }}>
                {scenario.title}
              </h2>
              <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                {scenario.personaName} · {scenario.personaRole}
              </span>
            </div>
            <span className={statusClass} role="status" aria-live="polite">{statusText}</span>
          </div>

          <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
            <select
              aria-label="Proficiency level"
              className="chatp-select"
              value={selectedLevel}
              onChange={(e) => handleLevelChange(e.target.value as ChatProficiencyLevel)}
            >
              {CHAT_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>

            <button
              type="button"
              className={`chatp-toggle-btn${settingsOpen ? ' is-on' : ''}`}
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((prev) => !prev)}
            >
              Voice &amp; Display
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

        {settingsOpen && (
          <div className="chatp-settings-drawer" role="region" aria-label="Voice and display settings">
            <select
              aria-label="Partner accent"
              className="chatp-select"
              value={accent}
              onChange={(e) => handleAccentChange(e.target.value as AccentCode)}
            >
              {ACCENTS.map((a) => (
                <option key={a.code} value={a.code}>{a.label}</option>
              ))}
            </select>

            <button
              type="button"
              className="chatp-toggle-btn"
              onClick={() => setSpeedIdx((prev) => (prev + 1) % SPEED_STEPS.length)}
              aria-label={`Cycle playback speed, currently ${speedFactor}x`}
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
          </div>
        )}

        {adaptSuggestion && (
          <div className="chatp-adapt-banner" role="status">
            <span>{adaptSuggestion.reason}</span>
            <div className="row-wrap" style={{ gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  playSound('success');
                  handleLevelChange(adaptSuggestion.suggestedLevel);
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

        <div className="chatp-transcript" role="log" aria-label="Conversation transcript">
          {messages.map((msg) => {
            if (msg.role === 'partner') {
              const hidden = hidePartnerText && !revealedIds.has(msg.id);
              const isLatest = msg.id === latestPartnerId;
              const isSimplerOpen = simplerOpenIds.has(msg.id) && Boolean(msg.simplerText);
              const isExampleOpen = exampleOpenIds.has(msg.id) && Boolean(msg.exampleReply);

              return (
                <div key={msg.id} className="chatp-msg-wrap is-partner">
                  <div className="chatp-bubble is-partner">
                    {hidden
                      ? 'Audio message hidden for listening practice. Replay or tap Reveal to read.'
                      : msg.text}
                  </div>
                  <div className="chatp-msg-meta">
                    <span>{scenario.personaName} · {msg.timestamp}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      aria-label={`Replay ${scenario.personaName}'s message`}
                      onClick={() => speakUtterance(msg.text)}
                    >
                      <SoundOnIcon size={13} />
                      <span>Replay</span>
                    </button>
                    {isLatest && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        aria-label={`Play ${scenario.personaName}'s message slower`}
                        onClick={() => speakUtterance(msg.text, { rateOverride: 0.78 })}
                      >
                        Slower
                      </button>
                    )}
                    {!hidden && (isLatest || isSimplerOpen) && msg.simplerText && msg.simplerText !== msg.text && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        aria-expanded={isSimplerOpen}
                        aria-label={`${isSimplerOpen ? 'Hide' : 'Show'} simpler version of ${scenario.personaName}'s message`}
                        onClick={() => toggleInSet(setSimplerOpenIds, msg.id)}
                      >
                        {isSimplerOpen ? 'Hide Simpler' : 'Simpler'}
                      </button>
                    )}
                    {!hidden && (isLatest || isExampleOpen) && msg.exampleReply && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        aria-expanded={isExampleOpen}
                        aria-label={`${isExampleOpen ? 'Hide' : 'Show'} example reply`}
                        onClick={() => toggleInSet(setExampleOpenIds, msg.id)}
                      >
                        {isExampleOpen ? 'Hide Example' : 'Example Reply'}
                      </button>
                    )}
                    {hidePartnerText && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        aria-label={`${hidden ? 'Reveal' : 'Hide'} ${scenario.personaName}'s message text`}
                        onClick={() => toggleInSet(setRevealedIds, msg.id)}
                      >
                        {hidden ? 'Reveal' : 'Hide'}
                      </button>
                    )}
                  </div>
                  {!hidden && isSimplerOpen && (
                    <div className="chatp-helper-box">
                      <span className="chatp-polish-label">Simpler version</span>
                      <span>{msg.simplerText}</span>
                    </div>
                  )}
                  {!hidden && isExampleOpen && (
                    <div className="chatp-helper-box is-lime">
                      <div className="row-between" style={{ gap: '8px', alignItems: 'center' }}>
                        <span className="chatp-polish-label is-lime">Model answer you can adapt</span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          aria-label="Listen to model answer"
                          onClick={() => speakUtterance(msg.exampleReply!, { rateOverride: 0.9 })}
                        >
                          <SoundOnIcon size={13} />
                          <span>Listen</span>
                        </button>
                      </div>
                      <span>{msg.exampleReply}</span>
                    </div>
                  )}
                </div>
              );
            }

            const fb = msg.feedback;
            const isOverviewOpen = openOverviewIds.has(msg.id);
            const hasContextIssue = Boolean(fb && fb.contextCheck.status !== 'on-topic');
            const totalTipCount = fb
              ? fb.corrections.length +
                fb.minorTips.length +
                (fb.vocabUpgrade ? 1 : 0) +
                (hasContextIssue ? 1 : 0)
              : 0;
            const isTurnClean = Boolean(fb && fb.corrections.length === 0 && !hasContextIssue);
            const statusTextForTurn = fb
              ? hasContextIssue
                ? `${fb.contextCheck.label} · ${fb.grammarScore}%`
                : fb.corrections.length === 0
                  ? fb.minorTips.length > 0
                    ? `Clean · ${fb.minorTips.length} polish`
                    : 'Clean'
                  : `${fb.corrections.length} edit${fb.corrections.length === 1 ? '' : 's'} · ${fb.grammarScore}%`
              : '';
            const overviewPanelId = `chatp-overview-${msg.id}`;
            const turnWordCount = msg.text.trim().split(/\s+/).filter(Boolean).length;

            return (
              <div
                key={msg.id}
                className={`chatp-msg-wrap is-user${isOverviewOpen ? ' has-overview-open' : ''}`}
              >
                <div className="chatp-bubble is-user">{msg.text}</div>
                {fb && hasContextIssue && !isOverviewOpen && fb.contextCheck.issue && (
                  <div
                    className="chatp-context-alert"
                    role={msg.id === latestUserId ? 'status' : undefined}
                  >
                    <strong>{fb.contextCheck.label}:</strong> {fb.contextCheck.issue}
                  </div>
                )}
                <div className="chatp-msg-meta">
                  <span>{msg.viaVoice ? 'Voice' : 'Typed'} · {msg.timestamp}</span>
                  {fb && (
                    <>
                      <span
                        className={`status-tag ${isTurnClean ? 'status-tag-passed' : 'status-tag-blocked'}`}
                      >
                        {statusTextForTurn}
                      </span>
                      {fb.pronunciation.score !== null && (
                        <span className="status-tag status-tag-neutral">
                          Clarity {fb.pronunciation.score}%
                        </span>
                      )}
                      {fb.pronunciation.wpm !== null && (
                        <span className="status-tag status-tag-neutral">
                          {fb.pronunciation.wpm} WPM · {fb.pronunciation.paceLabel}
                        </span>
                      )}
                      {fb.pronunciation.score !== null && fb.pronunciation.fillerCount > 0 && (
                        <span className="status-tag status-tag-blocked">
                          Fillers: {fb.pronunciation.fillerCount}
                        </span>
                      )}
                      <button
                        type="button"
                        className="chatp-overview-toggle"
                        aria-expanded={isOverviewOpen}
                        aria-controls={overviewPanelId}
                        aria-label={
                          isOverviewOpen
                            ? 'Hide detailed overview for this answer'
                            : totalTipCount > 0
                              ? `Open detailed overview for this answer, ${totalTipCount} item${totalTipCount === 1 ? '' : 's'}`
                              : 'Open detailed overview for this answer'
                        }
                        onClick={() => {
                          if (isOverviewOpen && echoTarget?.msgId === msg.id) {
                            stopEchoRecognition();
                            setEchoTarget(null);
                            setEchoNotice(null);
                            setEchoResult(null);
                          }
                          toggleInSet(setOpenOverviewIds, msg.id);
                        }}
                      >
                        <span>{totalTipCount > 0 ? `Overview (${totalTipCount})` : 'Overview'}</span>
                        <span aria-hidden="true">{isOverviewOpen ? '▴' : '▾'}</span>
                      </button>
                    </>
                  )}
                </div>

                {fb && isOverviewOpen && (
                  <div
                    id={overviewPanelId}
                    className="chatp-coach-card"
                    aria-label="Detailed answer overview"
                  >
                    <div className="chatp-overview-stats">
                      <div className="chatp-overview-stat">
                        <strong>
                          {hasContextIssue
                            ? fb.contextCheck.label
                            : fb.corrections.length === 0
                              ? fb.minorTips.length > 0
                                ? 'Clean (polish)'
                                : 'Clean'
                              : 'Worth a Tweak'}
                        </strong>
                        <span>Status</span>
                      </div>
                      <div className="chatp-overview-stat">
                        <strong>
                          {fb.contextCheck.status === 'on-topic' ? 'Pass' : 'Review'}
                        </strong>
                        <span>Context</span>
                      </div>
                      <div className="chatp-overview-stat">
                        <strong>{fb.grammarScore}%</strong>
                        <span>Grammar</span>
                      </div>
                      <div className="chatp-overview-stat">
                        <strong>{fb.corrections.length}</strong>
                        <span>Major Fixes</span>
                      </div>
                      <div className="chatp-overview-stat">
                        <strong>{fb.minorTips.length}</strong>
                        <span>Little Polish</span>
                      </div>
                      <div className="chatp-overview-stat">
                        <strong>{turnWordCount}</strong>
                        <span>Words</span>
                      </div>
                      {fb.pronunciation.score !== null && (
                        <div className="chatp-overview-stat">
                          <strong>{fb.pronunciation.score}%</strong>
                          <span>Clarity</span>
                        </div>
                      )}
                    </div>

                    {hasContextIssue && fb.contextCheck.issue && (
                      <div className="chatp-coach-fix">
                        <div>
                          <span className="status-tag status-tag-blocked" style={{ marginRight: '6px' }}>
                            Context
                          </span>
                          <strong>{fb.contextCheck.label}:</strong> {fb.contextCheck.issue}
                        </div>
                        {fb.contextCheck.tip && (
                          <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                            {fb.contextCheck.tip}
                          </span>
                        )}
                      </div>
                    )}

                    {fb.spokenPunctuation && (
                      <div className="chatp-autopunct-box">
                        <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                          <span className="chatp-polish-label is-lime">
                            Auto-Punctuated Speech ({fb.spokenPunctuation.score}%)
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            aria-label="Play auto-punctuated speech"
                            onClick={() => speakUtterance(fb.spokenPunctuation!.autoPunctuated, { rateOverride: 0.9 })}
                          >
                            <SoundOnIcon size={13} />
                            <span>Listen</span>
                          </button>
                        </div>
                        <strong>{fb.spokenPunctuation.autoPunctuated}</strong>
                        <span className="muted-copy" style={{ fontSize: '0.75rem' }}>
                          {fb.spokenPunctuation.summary}
                        </span>
                        {fb.spokenPunctuation.notes.length > 0 && (
                          <span className="muted-copy" style={{ fontSize: '0.72rem' }}>
                            {fb.spokenPunctuation.notes.join(' · ')}
                          </span>
                        )}
                      </div>
                    )}

                    {fb.corrections.length > 0 && (
                      <>
                        <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '0.8rem', color: 'var(--accent-orange-text)' }}>
                            Grammar &amp; Phrasing Coach ({fb.corrections.length})
                          </strong>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            aria-label="Play corrected sentence"
                            onClick={() => speakUtterance(fb.correctedText, { rateOverride: 0.9 })}
                          >
                            <SoundOnIcon size={13} />
                            <span>Say Corrected</span>
                          </button>
                        </div>
                        {fb.corrections.map((fix, idx) => (
                          <div key={`${fix.original}-${idx}`} className="chatp-coach-fix">
                            <div>
                              <span className="status-tag status-tag-neutral" style={{ marginRight: '6px' }}>
                                {fix.category ?? 'Grammar'}
                              </span>
                              <del>{fix.original}</del> {'→'} <strong>{fix.suggestion}</strong>
                            </div>
                            <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                              {fix.reason}
                            </span>
                          </div>
                        ))}
                      </>
                    )}

                    {fb.minorTips.length > 0 && (
                      <>
                        <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                          <strong className="chatp-focus-title" style={{ fontSize: '0.8rem' }}>
                            Little Polish Tips ({fb.minorTips.length}) · Counted as Clean
                          </strong>
                          {msg.viaVoice && (
                            <span className="muted-copy" style={{ fontSize: '0.72rem' }}>
                              Transcript polish
                            </span>
                          )}
                        </div>
                        {fb.minorTips.map((tip, idx) => (
                          <div key={`${tip.original}-${tip.offset ?? idx}`} className="chatp-minor-fix">
                            <div>
                              <span className="status-tag status-tag-neutral" style={{ marginRight: '6px' }}>
                                {tip.category ?? 'Capitalization'}
                              </span>
                              <del>{tip.original}</del> {'→'} <strong>{tip.suggestion}</strong>
                            </div>
                            <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                              {tip.reason}
                            </span>
                          </div>
                        ))}
                      </>
                    )}

                    {fb.vocabUpgrade && (
                      <div className="chatp-vocab-tip">
                        <div className="row-between" style={{ gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <span>
                            <strong>Vocabulary upgrade:</strong> &quot;{fb.vocabUpgrade.basic}&quot; {'→'}{' '}
                            <strong>&quot;{fb.vocabUpgrade.stronger}&quot;</strong>
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            aria-label={`Listen to ${fb.vocabUpgrade.stronger}`}
                            onClick={() => speakUtterance(fb.vocabUpgrade!.stronger, { rateOverride: 0.85 })}
                          >
                            <SoundOnIcon size={13} />
                            <span>Listen</span>
                          </button>
                        </div>
                        <div className="muted-copy" style={{ fontSize: '0.75rem', marginTop: '2px' }}>
                          {fb.vocabUpgrade.reason}
                        </div>
                      </div>
                    )}

                    {fb.polishedText &&
                      !hasContextIssue &&
                      fb.polishedText !== msg.text.trim() &&
                      fb.polishedText !== fb.spokenPunctuation?.autoPunctuated &&
                      (fb.corrections.length === 0 || fb.polishedText !== fb.correctedText) && (
                      <div className="chatp-polished-box">
                        <div className="row-between" style={{ gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <span className="chatp-polish-label is-lime">Polished version</span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            aria-label="Play polished sentence"
                            onClick={() => speakUtterance(fb.polishedText, { rateOverride: 0.9 })}
                          >
                            <SoundOnIcon size={13} />
                            <span>Say Polished</span>
                          </button>
                        </div>
                        <span style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                          {fb.polishedText}
                        </span>
                      </div>
                    )}

                    {!hasContextIssue && fb.corrections.length === 0 && fb.minorTips.length === 0 && !fb.coachingNote && (
                      <div className="chatp-coach-note is-clean">
                        <CheckIcon size={13} />
                        <span>
                          {fb.vocabUpgrade
                            ? 'Clean turn! Try the optional upgrade above for extra range.'
                            : 'Clean grammar, capitalization, and punctuation on this turn.'}
                        </span>
                      </div>
                    )}

                    {fb.coachingNote && (() => {
                      const isDeliveryWarning = /Caught \d+ filler|Delivery ran fast|Brief turn/.test(fb.coachingNote);
                      const showCleanStyle = !hasContextIssue && fb.corrections.length === 0 && !isDeliveryWarning;
                      return (
                        <div className={`chatp-coach-note${showCleanStyle ? ' is-clean' : ''}`}>
                          {showCleanStyle && <CheckIcon size={13} />}
                          <span>{fb.coachingNote}</span>
                        </div>
                      );
                    })()}

                    {fb.pronunciation.trickyWords.length > 0 && (
                      <div className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
                        <span className="muted-copy" style={{ fontSize: '0.75rem' }}>
                          {msg.viaVoice ? 'Pronunciation cues:' : 'Prep cues:'}
                        </span>
                        {fb.pronunciation.trickyWords.map((tw) => (
                          <span key={tw.word} className="chatp-cue-row">
                            <span className="chatp-tricky-chip">
                              <strong>{tw.word}</strong>
                              <span className="muted-copy">{tw.cue}</span>
                            </span>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              aria-label={`Listen to ${tw.word}`}
                              onClick={() => speakUtterance(tw.word, { rateOverride: 0.72 })}
                            >
                              Listen
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              aria-label={`Echo check ${tw.word}`}
                              onClick={() => {
                                stopEchoRecognition();
                                setEchoTarget({
                                  msgId: msg.id,
                                  word: tw.word,
                                  syllables: tw.syllables,
                                  cue: tw.cue,
                                  tip: tw.tip,
                                });
                                setEchoInput('');
                                setEchoNotice(null);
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
                      <div
                        className="chatp-echo-box"
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            stopEchoRecognition();
                            setEchoTarget(null);
                            setEchoNotice(null);
                            setEchoResult(null);
                          }
                        }}
                      >
                        <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                          <span>
                            Echo Check: <strong>{echoTarget.word}</strong> · {echoTarget.syllables} ·{' '}
                            <span className="chatp-focus-title">{echoTarget.cue}</span>
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              stopEchoRecognition();
                              setEchoTarget(null);
                              setEchoNotice(null);
                              setEchoResult(null);
                            }}
                          >
                            Close
                          </button>
                        </div>
                        <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                          Tip: {echoTarget.tip}
                        </span>
                        {echoNotice && (
                          <span role="status" className="chatp-notice-text">{echoNotice}</span>
                        )}
                        <div className="row-wrap" style={{ gap: '8px' }}>
                          {echoListening ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={stopEchoRecognition}
                            >
                              Cancel Mic
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={handleStartEchoMic}
                            >
                              <SpeakingIcon size={14} />
                              <span>Speak Word</span>
                            </button>
                          )}
                          <input
                            ref={echoInputRef}
                            type="text"
                            className="chatp-text-input"
                            style={{ minWidth: '140px', padding: '6px 10px' }}
                            value={echoInput}
                            onChange={(e) => setEchoInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && echoInput.trim()) {
                                e.preventDefault();
                                handleRunEchoCheck(echoInput);
                              }
                            }}
                            placeholder="Or type word heard..."
                            aria-label="Echo check word input"
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={!echoInput.trim()}
                            onClick={() => handleRunEchoCheck(echoInput)}
                          >
                            Check
                          </button>
                        </div>
                        {echoResult && (
                          <span
                            role="status"
                            className={`chatp-coach-note${echoResult.score >= 85 ? ' is-clean' : ''}`}
                            style={{ fontWeight: 600 }}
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
            <div className="chatp-thinking-row">
              {scenario.personaName} is replying...
            </div>
          )}
          <div ref={transcriptEndRef} />
        </div>

        <div className="chatp-composer">
          {voiceNotice && (
            <p role="status" className="chatp-notice-text">
              {voiceNotice}
            </p>
          )}

          {isListening && (
            <div className="chatp-listening-bar">
              <span>
                <span className="chatp-live-label">Mic Live</span> ·{' '}
                <span style={{ fontFamily: 'var(--font-mono)' }}>{formatTimerClock(listenElapsedMs)}</span> ·{' '}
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
              placeholder={`Reply to ${scenario.personaName}...`}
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
            <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
              Sentence starters:
            </span>
            {activeHints.map((hint) => (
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
