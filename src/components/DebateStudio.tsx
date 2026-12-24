import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEBATE_DISCOURSE_MARKERS,
  DEBATE_TOPICS,
  type DebateTopic,
} from '../data/debateTopics';
import {
  deleteArenaCloudRoom,
  fetchArenaCloudRoom,
  findRandomArenaRoomInCloud,
  saveArenaCloudRoom,
  subscribeArenaCloudRooms,
  type ArenaParticipant,
} from '../domain/arenaCloudSync';
import { difficultyDisplayLabel } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { isSupabaseConfigured } from '../lib/supabase';
import type { LiveArenaSessionRecord, UserSession } from '../types/domain';
import {
  CopyIcon,
  SpeakingIcon,
  TimerIcon,
} from './Icons';

export interface DebateStudioProps {
  session: UserSession;
  onRecordSession?: (record: LiveArenaSessionRecord) => void;
  onPhaseChange?: (inSession: boolean) => void;
  onBackToHome: () => void;
}

type Stance = 'for' | 'against';
type DebatePhase = 'lobby' | 'waiting' | 'stage' | 'summary';

interface DebateMessage {
  roundIndex: number;
  label: string;
  speaker: Stance;
  senderName: string;
  text: string;
  isAi?: boolean;
  audioUrl?: string;
  timestamp: number;
}

interface DebateRoom {
  code: string;
  kind: 'debate';
  mode: 'code' | 'random';
  topicId: string;
  hostId: string;
  hostName: string;
  hostStance: Stance;
  host: ArenaParticipant;
  guestId?: string;
  guestName?: string;
  guestStance?: Stance;
  guest?: ArenaParticipant;
  status: 'waiting' | 'active' | 'finished';
  messages: DebateMessage[];
  updatedAt: number;
}

const DB_ROOMS_KEY = 'langualab:debates:rooms:v1';
const DB_CHANNEL = 'langualab:debates:v1';
const DB_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateDebateCode(): string {
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += DB_CODE_CHARS[Math.floor(Math.random() * DB_CODE_CHARS.length)];
  }
  return `DB-${suffix}`;
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).filter(Boolean).length : 0;
}

function loadRooms(): Record<string, DebateRoom> {
  try {
    const raw = window.localStorage.getItem(DB_ROOMS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, DebateRoom>)
      : {};
  } catch {
    return {};
  }
}

function saveRoom(room: DebateRoom, options?: { isCreate?: boolean }): void {
  const rooms = loadRooms();
  rooms[room.code] = room;
  try {
    window.localStorage.setItem(DB_ROOMS_KEY, JSON.stringify(rooms));
  } catch {
    // ignore quota errors
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(DB_CHANNEL);
      ch.postMessage({ type: 'db-room-updated', room });
      ch.close();
    }
  } catch {
    // ignore broadcast errors
  }
  saveArenaCloudRoom(room, options);
}

function removeLocalRoom(code: string): void {
  const rooms = loadRooms();
  if (code in rooms) {
    delete rooms[code];
    try {
      window.localStorage.setItem(DB_ROOMS_KEY, JSON.stringify(rooms));
    } catch {
      // ignore
    }
  }
  deleteArenaCloudRoom(code);
}

function findLocalRandomDebateRoom(excludeHostId: string): DebateRoom | null {
  const now = Date.now();
  const rooms = loadRooms();
  for (const candidate of Object.values(rooms)) {
    if (!candidate || candidate.status !== 'waiting' || candidate.guestId) continue;
    if (candidate.mode !== 'random') continue;
    if (candidate.hostId === excludeHostId) continue;
    if (now - candidate.updatedAt > 90_000) continue;
    return candidate;
  }
  return null;
}

interface SpeechRecLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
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

function speakLine(text: string): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
    }
  } catch {
    // ignore TTS errors
  }
}

export function DebateStudio({
  session,
  onRecordSession,
  onPhaseChange,
  onBackToHome,
}: DebateStudioProps) {
  const playerId = session.accessId ?? `GUEST-${session.displayName}`;
  const playerName = session.displayName;

  const [selectedTopicId, setSelectedTopicId] = useState<string>(DEBATE_TOPICS[0].id);
  const [myStance, setMyStance] = useState<Stance>('for');
  const [phase, setPhase] = useState<DebatePhase>('lobby');
  const [mode, setMode] = useState<'ai' | 'peer'>('ai');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [aiPromptVisible, setAiPromptVisible] = useState(false);

  const [room, setRoom] = useState<DebateRoom | null>(null);
  const [messages, setMessages] = useState<DebateMessage[]>([]);
  const [draftText, setDraftText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [latestAudioUrl, setLatestAudioUrl] = useState<string | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);

  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef<number>(Date.now());
  const aiTimerRef = useRef<number | null>(null);
  const randomTimerRef = useRef<number | null>(null);
  const recRef = useRef<SpeechRecLike | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const activeCodeRef = useRef<string | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const sessionRecordedRef = useRef<string | null>(null);
  const sessionIdRef = useRef<string>(`db-${Date.now()}`);

  activeCodeRef.current = room?.code ?? null;

  const topic: DebateTopic = useMemo(
    () => DEBATE_TOPICS.find((t) => t.id === selectedTopicId) ?? DEBATE_TOPICS[0],
    [selectedTopicId],
  );

  const opponentStance: Stance = myStance === 'for' ? 'against' : 'for';
  const myStanceLabel = myStance === 'for' ? topic.forLabel : topic.againstLabel;
  const oppStanceLabel = opponentStance === 'for' ? topic.forLabel : topic.againstLabel;

  const currentRoundIndex = messages.length;
  const currentRound = topic.rounds[currentRoundIndex] ?? null;
  const isMyTurn = Boolean(currentRound && currentRound.speaker === myStance);

  const stopRecording = () => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    recRef.current = null;
    try {
      if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
        mediaRecRef.current.stop();
      }
    } catch {
      // ignore
    }
    mediaRecRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  };

  useEffect(() => {
    onPhaseChange?.(phase !== 'lobby');
  }, [phase, onPhaseChange]);

  useEffect(() => {
    return () => {
      onPhaseChange?.(false);
    };
  }, [onPhaseChange]);

  useEffect(() => {
    return () => {
      if (aiTimerRef.current !== null) window.clearTimeout(aiTimerRef.current);
      if (randomTimerRef.current !== null) window.clearTimeout(randomTimerRef.current);
      stopRecording();
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  const clearRandomTimer = () => {
    if (randomTimerRef.current !== null) {
      window.clearTimeout(randomTimerRef.current);
      randomTimerRef.current = null;
    }
  };

  // Cross-tab & Supabase Realtime live sync for paired Debate rooms
  useEffect(() => {
    const handleIncoming = (incoming: DebateRoom) => {
      if (incoming.code !== activeCodeRef.current) return;
      setRoom((prev) => {
        if (prev && prev.code === incoming.code && prev.messages.length > incoming.messages.length) {
          return prev;
        }
        return incoming;
      });
      setMessages((prev) =>
        incoming.messages.length >= prev.length ? incoming.messages : prev,
      );
      if (incoming.status === 'active') {
        clearRandomTimer();
        setAiPromptVisible(false);
        setPhase((prev) => {
          if (prev === 'waiting') {
            setSelectedTopicId(incoming.topicId);
            startedAtRef.current = Date.now();
            setElapsedMs(0);
            playSound('start');
            return 'stage';
          }
          return prev;
        });
      }
      if (incoming.messages.length >= topic.rounds.length) {
        setPhase((prev) => (prev === 'stage' ? 'summary' : prev));
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key !== DB_ROOMS_KEY) return;
      const rooms = loadRooms();
      const target = activeCodeRef.current ? rooms[activeCodeRef.current] : null;
      if (target) handleIncoming(target);
    };
    window.addEventListener('storage', onStorage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(DB_CHANNEL);
        channel.onmessage = (evt: MessageEvent<{ type?: string; room?: DebateRoom }>) => {
          if (evt.data?.type === 'db-room-updated' && evt.data.room) {
            handleIncoming(evt.data.room);
          }
        };
      } catch {
        channel = null;
      }
    }

    const unsubscribeCloud = subscribeArenaCloudRooms<DebateRoom>('debate', handleIncoming);

    return () => {
      window.removeEventListener('storage', onStorage);
      channel?.close();
      unsubscribeCloud();
    };
  }, [topic.rounds.length]);

  // Cloud polling fallback so paired Debates never stall on mobile WebSocket hiccups.
  useEffect(() => {
    if (!isSupabaseConfigured || !room?.code || mode !== 'peer') return;
    if (phase !== 'waiting' && phase !== 'stage') return;
    const code = room.code;
    const intervalId = window.setInterval(() => {
      void (async () => {
        const latest = await fetchArenaCloudRoom<DebateRoom>(code, 'debate');
        if (activeCodeRef.current !== code) return;
        if (latest) {
          setRoom((prev) =>
            prev && prev.code === latest.code && prev.messages.length > latest.messages.length
              ? prev
              : latest,
          );
          setMessages((prev) => (latest.messages.length >= prev.length ? latest.messages : prev));
          if (latest.status === 'active' && phase === 'waiting') {
            clearRandomTimer();
            setAiPromptVisible(false);
            startedAtRef.current = Date.now();
            setElapsedMs(0);
            playSound('start');
            setPhase('stage');
            return;
          }
          if (latest.messages.length >= topic.rounds.length && phase === 'stage') {
            setPhase('summary');
            return;
          }
        }
        if (phase === 'waiting' && room.mode === 'random' && !latest?.guestId) {
          const candidate = await findRandomArenaRoomInCloud<DebateRoom>('debate', playerId);
          if (
            candidate &&
            candidate.code !== code &&
            activeCodeRef.current === code &&
            code > candidate.code
          ) {
            clearRandomTimer();
            removeLocalRoom(code);
            enterPeerDebateAsGuest(candidate);
          }
        }
      })();
    }, 1800);
    return () => window.clearInterval(intervalId);
  }, [phase, room?.code, room?.mode, mode, playerId, topic.rounds.length]);

  useEffect(() => {
    if (phase !== 'stage') return;
    const id = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startedAtRef.current));
    }, 500);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (typeof feedEndRef.current?.scrollIntoView === 'function') {
      feedEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length]);

  // Automatic AI Opponent argument delivery in AI mode
  useEffect(() => {
    if (phase !== 'stage' || mode !== 'ai') return;
    const nextRound = topic.rounds[messages.length];
    if (!nextRound || nextRound.speaker !== opponentStance) return;

    if (aiTimerRef.current !== null) window.clearTimeout(aiTimerRef.current);
    aiTimerRef.current = window.setTimeout(() => {
      const aiMsg: DebateMessage = {
        roundIndex: messages.length,
        label: nextRound.label,
        speaker: opponentStance,
        senderName: `${opponentStance === 'for' ? 'Proposition' : 'Opposition'} (AI)`,
        text: nextRound.sampleLine,
        isAi: true,
        timestamp: Date.now(),
      };
      setMessages((prev) => {
        if (prev.length !== aiMsg.roundIndex) return prev;
        const next = [...prev, aiMsg];
        if (next.length >= topic.rounds.length) {
          setPhase('summary');
        }
        return next;
      });
      playSound('select');
    }, 950);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [phase, mode, messages.length, opponentStance, topic.rounds]);

  const startAiDebate = (overrideStance?: Stance) => {
    playSound('start');
    clearRandomTimer();
    setAiPromptVisible(false);
    if (room && room.status === 'waiting') {
      removeLocalRoom(room.code);
    }
    setErrorMsg(null);
    if (overrideStance) setMyStance(overrideStance);
    setMode('ai');
    setRoom(null);
    setMessages([]);
    setDraftText('');
    setLatestAudioUrl(null);
    setMicNotice(null);
    startedAtRef.current = Date.now();
    sessionRecordedRef.current = null;
    sessionIdRef.current = `db-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setElapsedMs(0);
    setPhase('stage');
  };

  const enterPeerDebateAsGuest = (found: DebateRoom) => {
    if (room && room.status === 'waiting' && room.code !== found.code) {
      removeLocalRoom(room.code);
    }
    const assignedStance: Stance = found.hostStance === 'for' ? 'against' : 'for';
    const activeRoom: DebateRoom = {
      ...found,
      kind: 'debate',
      host: found.host ?? { id: found.hostId, name: found.hostName },
      guestId: playerId,
      guestName: playerName,
      guestStance: assignedStance,
      guest: { id: playerId, name: playerName },
      status: 'active',
      updatedAt: Date.now(),
    };
    saveRoom(activeRoom);

    clearRandomTimer();
    setAiPromptVisible(false);
    setSelectedTopicId(found.topicId);
    setMyStance(assignedStance);
    setMode('peer');
    setRoom(activeRoom);
    setMessages(activeRoom.messages);
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    playSound('start');
    setPhase('stage');
  };

  const applyJoinFoundDebate = (code: string, found: DebateRoom | null) => {
    if (!found) {
      setErrorMsg(`No active debate room found for code "${code}".`);
      return;
    }
    if (found.status !== 'waiting') {
      setErrorMsg(`Room "${code}" is already active or finished.`);
      return;
    }
    if (found.hostId === playerId) {
      setErrorMsg('You created this room. Share the code with a classmate, or click Debate AI Opponent.');
      return;
    }
    enterPeerDebateAsGuest(found);
  };

  const handleCreatePeerDebate = () => {
    playSound('click');
    setErrorMsg(null);
    setCopyStatus('idle');
    setAiPromptVisible(false);
    const code = generateDebateCode();
    const newRoom: DebateRoom = {
      code,
      kind: 'debate',
      mode: 'code',
      topicId: topic.id,
      hostId: playerId,
      hostName: playerName,
      hostStance: myStance,
      host: { id: playerId, name: playerName },
      status: 'waiting',
      messages: [],
      updatedAt: Date.now(),
    };
    saveRoom(newRoom, { isCreate: true });
    setMode('peer');
    setRoom(newRoom);
    setMessages([]);
    setPhase('waiting');
  };

  const queueRandomDebate = () => {
    const code = generateDebateCode();
    const newRoom: DebateRoom = {
      code,
      kind: 'debate',
      mode: 'random',
      topicId: topic.id,
      hostId: playerId,
      hostName: playerName,
      hostStance: myStance,
      host: { id: playerId, name: playerName },
      status: 'waiting',
      messages: [],
      updatedAt: Date.now(),
    };
    saveRoom(newRoom, { isCreate: true });
    setMode('peer');
    setRoom(newRoom);
    setMessages([]);
    setAiPromptVisible(false);
    setPhase('waiting');
    randomTimerRef.current = window.setTimeout(() => {
      const latest = activeCodeRef.current === code ? loadRooms()[code] : null;
      if (latest && latest.status === 'active') return;
      setAiPromptVisible(true);
    }, 2800);
  };

  const handleGoRandomDebate = () => {
    playSound('click');
    setErrorMsg(null);
    clearRandomTimer();
    const localMatch = findLocalRandomDebateRoom(playerId);
    if (localMatch) {
      enterPeerDebateAsGuest(localMatch);
      return;
    }
    if (!isSupabaseConfigured) {
      queueRandomDebate();
      return;
    }
    void findRandomArenaRoomInCloud<DebateRoom>('debate', playerId).then((cloudMatch) => {
      if (cloudMatch) {
        enterPeerDebateAsGuest(cloudMatch);
      } else {
        queueRandomDebate();
      }
    });
  };

  const handleJoinPeerDebate = (event: React.FormEvent) => {
    event.preventDefault();
    playSound('click');
    setErrorMsg(null);
    const code = normalizeCode(joinCodeInput);
    if (!code) {
      setErrorMsg('Enter a valid debate code (for example, DB-4K9M).');
      return;
    }
    const localFound = loadRooms()[code] ?? null;
    if (!isSupabaseConfigured) {
      applyJoinFoundDebate(code, localFound);
      return;
    }
    void fetchArenaCloudRoom<DebateRoom>(code, 'debate').then((cloudFound) => {
      applyJoinFoundDebate(code, cloudFound ?? localFound);
    });
  };

  const handleStartRecording = async () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    setMicNotice(null);
    const SpeechCtor = getSpeechCtor();

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        audioChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          if (audioChunksRef.current.length > 0) {
            const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
            setLatestAudioUrl(URL.createObjectURL(blob));
          }
        };
        recorder.start();
        mediaRecRef.current = recorder;
      } catch {
        setMicNotice('Microphone access unavailable — you can still type your argument below.');
      }
    }

    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (event) => {
          let text = '';
          for (let i = 0; i < event.results.length; i += 1) {
            text += `${event.results[i]?.[0]?.transcript ?? ''} `;
          }
          setDraftText(text.trim());
        };
        rec.onerror = () => setIsRecording(false);
        rec.onend = () => setIsRecording(false);
        rec.start();
        recRef.current = rec;
        setIsRecording(true);
        playSound('click');
        return;
      } catch {
        // fallback below
      }
    }

    if (mediaRecRef.current) {
      setIsRecording(true);
      setMicNotice('Recording audio! Live speech-to-text is not supported here, so type your argument summary before submitting.');
    } else {
      setMicNotice('Voice recording is unavailable in this browser — type your argument to submit this round.');
    }
  };

  const handleSubmitArgument = () => {
    if (!currentRound || !isMyTurn) return;
    stopRecording();
    const cleanText = draftText.trim();
    if (!cleanText) return;

    const msg: DebateMessage = {
      roundIndex: currentRoundIndex,
      label: currentRound.label,
      speaker: myStance,
      senderName: playerName,
      text: cleanText,
      ...(latestAudioUrl ? { audioUrl: latestAudioUrl } : {}),
      timestamp: Date.now(),
    };

    const nextMessages = [...messages, msg];
    setMessages(nextMessages);
    setDraftText('');
    setLatestAudioUrl(null);
    setMicNotice(null);
    playSound('success');

    if (mode === 'peer' && room) {
      const isFinished = nextMessages.length >= topic.rounds.length;
      const updated: DebateRoom = {
        ...room,
        messages: nextMessages.map(({ audioUrl: _omit, ...rest }) => rest),
        status: isFinished ? 'finished' : 'active',
        updatedAt: Date.now(),
      };
      setRoom(updated);
      saveRoom(updated);
      if (isFinished) {
        window.setTimeout(() => deleteArenaCloudRoom(room.code), 15000);
      }
    }

    if (nextMessages.length >= topic.rounds.length) {
      setPhase('summary');
    }
  };

  // Persist completed Debate session for Teacher monitoring
  useEffect(() => {
    if (phase !== 'summary' || !onRecordSession) return;
    if (sessionRecordedRef.current === sessionIdRef.current) return;
    sessionRecordedRef.current = sessionIdRef.current;

    const mine = messages.filter((m) => m.speaker === myStance && !m.isAi);
    const wordsSpoken = mine.reduce((sum, m) => sum + countWords(m.text), 0);
    const combinedLower = mine.map((m) => m.text.toLowerCase()).join(' ');
    const discourseMarkersCount = DEBATE_DISCOURSE_MARKERS.filter((mk) =>
      combinedLower.includes(mk),
    ).length;
    const oppName =
      mode === 'ai'
        ? `${opponentStance === 'for' ? 'Proposition' : 'Opposition'} (AI)`
        : room?.hostId === playerId
          ? room?.guestName ?? oppStanceLabel
          : room?.hostName ?? oppStanceLabel;

    onRecordSession({
      id: sessionIdRef.current,
      section: 'debate',
      ...(room?.code ? { roomCode: room.code } : {}),
      title: topic.motion,
      detailLabel: `${myStance.toUpperCase()} (${myStanceLabel})`,
      studentId: session.accessId,
      studentName: playerName,
      opponentName: oppName,
      opponentIsLivePeer: mode === 'peer',
      durationMs: Math.max(1000, Date.now() - startedAtRef.current),
      turnsCompleted: mine.length,
      wordsSpoken,
      discourseMarkersCount,
      completed: true,
      completedAt: new Date().toISOString(),
    });
  }, [
    phase,
    onRecordSession,
    messages,
    myStance,
    mode,
    opponentStance,
    oppStanceLabel,
    room,
    playerId,
    topic.motion,
    myStanceLabel,
    session.accessId,
    playerName,
  ]);

  const handleCopyCode = async () => {
    if (!room) return;
    playSound('click');
    try {
      await navigator.clipboard.writeText(room.code);
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2000);
    } catch {
      setCopyStatus('failed');
    }
  };

  const handleExitToLobby = () => {
    playSound('click');
    if (phase === 'stage' && onRecordSession && sessionRecordedRef.current !== sessionIdRef.current) {
      const mine = messages.filter((m) => m.speaker === myStance && !m.isAi);
      if (mine.length > 0) {
        sessionRecordedRef.current = sessionIdRef.current;
        const wordsSpoken = mine.reduce((sum, m) => sum + countWords(m.text), 0);
        const combinedLower = mine.map((m) => m.text.toLowerCase()).join(' ');
        const discourseMarkersCount = DEBATE_DISCOURSE_MARKERS.filter((mk) =>
          combinedLower.includes(mk),
        ).length;
        const oppName =
          mode === 'ai'
            ? `${opponentStance === 'for' ? 'Proposition' : 'Opposition'} (AI)`
            : room?.hostId === playerId
              ? room?.guestName ?? oppStanceLabel
              : room?.hostName ?? oppStanceLabel;
        onRecordSession({
          id: sessionIdRef.current,
          section: 'debate',
          ...(room?.code ? { roomCode: room.code } : {}),
          title: topic.motion,
          detailLabel: `${myStance.toUpperCase()} (${myStanceLabel})`,
          studentId: session.accessId,
          studentName: playerName,
          opponentName: oppName,
          opponentIsLivePeer: mode === 'peer',
          durationMs: Math.max(1000, Date.now() - startedAtRef.current),
          turnsCompleted: mine.length,
          wordsSpoken,
          discourseMarkersCount,
          completed: false,
          completedAt: new Date().toISOString(),
        });
      }
    }
    stopRecording();
    clearRandomTimer();
    setAiPromptVisible(false);
    if (aiTimerRef.current !== null) window.clearTimeout(aiTimerRef.current);
    if (room && room.status === 'waiting') {
      removeLocalRoom(room.code);
    }
    setRoom(null);
    setMessages([]);
    setDraftText('');
    setLatestAudioUrl(null);
    setMicNotice(null);
    setPhase('lobby');
  };

  const performance = useMemo(() => {
    const mine = messages.filter((m) => m.speaker === myStance && !m.isAi);
    const words = mine.reduce((sum, m) => sum + countWords(m.text), 0);
    const combinedLower = mine.map((m) => m.text.toLowerCase()).join(' ');
    const markersFound = DEBATE_DISCOURSE_MARKERS.filter((mk) => combinedLower.includes(mk));
    return {
      turns: mine.length,
      words,
      avgWords: mine.length > 0 ? Math.round(words / mine.length) : 0,
      markersFound,
    };
  }, [messages, myStance]);

  if (phase === 'lobby') {
    return (
      <div className="roleplay-studio" aria-label="Structured Debate Arena">
        <div className="panel-card battle-skill-panel">
          <div className="battle-step-header">
            <span className="battle-step-pill">1</span>
            <h2>Select a Debate Motion</h2>
          </div>
          <div className="rp-scenario-grid" role="radiogroup" aria-label="Debate motion selection">
            {DEBATE_TOPICS.map((item) => {
              const active = item.id === selectedTopicId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`rp-scenario-card${active ? ' is-selected' : ''}`}
                  onClick={() => {
                    playSound('select');
                    setSelectedTopicId(item.id);
                    setErrorMsg(null);
                  }}
                >
                  <div className="battle-skill-card-top">
                    <span className="battle-format-badge">{item.category}</span>
                    <span className={`teacher-diff-chip is-${item.difficulty}`}>
                      {difficultyDisplayLabel(item.difficulty).toUpperCase()}
                    </span>
                  </div>
                  <strong>“{item.motion}”</strong>
                  <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                    {item.summary}
                  </p>
                  <span className="battle-pool-meta">
                    {item.forLabel} vs {item.againstLabel} · {item.rounds.length} rounds
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="panel-card battle-skill-panel">
          <div className="rp-role-head">
            <div className="battle-step-header" style={{ marginBottom: 0 }}>
              <span className="battle-step-pill">2</span>
              <h2>Choose Your Stance</h2>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('select');
                setMyStance((prev) => (prev === 'for' ? 'against' : 'for'));
              }}
            >
              Flip Stance ({myStance === 'for' ? 'For ↔ Against' : 'Against ↔ For'})
            </button>
          </div>
          <div className="rp-role-grid">
            <button
              type="button"
              className={`rp-role-card${myStance === 'for' ? ' is-selected' : ''}`}
              onClick={() => {
                playSound('select');
                setMyStance('for');
              }}
            >
              <div className="battle-skill-card-top">
                <span className="battle-step-pill is-lime">FOR</span>
                {myStance === 'for' && <span className="status-tag status-tag-passed">Your Side</span>}
              </div>
              <strong>Proposition — {topic.forLabel}</strong>
              <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                Argue in favor of the motion across Opening, Rebuttal, and Closing rounds.
              </span>
            </button>

            <button
              type="button"
              className={`rp-role-card debate-against-card${myStance === 'against' ? ' is-selected' : ''}`}
              onClick={() => {
                playSound('select');
                setMyStance('against');
              }}
            >
              <div className="battle-skill-card-top">
                <span className="battle-step-pill debate-orange-pill">AGAINST</span>
                {myStance === 'against' && <span className="status-tag status-tag-passed">Your Side</span>}
              </div>
              <strong>Opposition — {topic.againstLabel}</strong>
              <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                Challenge the motion, rebut claims directly, and close persuasively.
              </span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="status-banner status-banner-warn" role="alert">
            {errorMsg}
          </div>
        )}

        <div className="battle-mode-grid">
          <div className="panel-card battle-mode-card">
            <div className="battle-step-header">
              <span className="battle-step-pill">3A</span>
              <h2>Challenge a Classmate (Code)</h2>
            </div>
            <p className="muted-copy">
              Generate a debate room code so another student can take the opposite stance live across tabs (Opening → Rebuttal → Closing).
            </p>
            <div className="battle-code-actions">
              <button type="button" className="btn btn-primary" onClick={handleCreatePeerDebate}>
                <SpeakingIcon size={15} /> Create Debate Code
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleGoRandomDebate}>
                Go Random
              </button>
            </div>
            <form className="battle-join-form" onSubmit={handleJoinPeerDebate}>
              <label htmlFor="db-join-code-input" className="visually-hidden">
                Enter debate room code
              </label>
              <input
                id="db-join-code-input"
                type="text"
                className="text-input battle-code-input"
                placeholder="Enter code (e.g. DB-4K9M)"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                maxLength={10}
              />
              <button type="submit" className="btn btn-secondary">
                Join Debate
              </button>
            </form>
          </div>

          <div className="panel-card battle-mode-card is-highlight">
            <div className="battle-step-header">
              <span className="battle-step-pill is-lime">3B</span>
              <h2>Debate AI Opponent</h2>
            </div>
            <p className="muted-copy">
              Start an immediate 6-round structured debate defending <strong>{myStanceLabel}</strong> against an AI opposing speaker arguing <strong>{oppStanceLabel}</strong>.
            </p>
            <div className="battle-code-actions">
              <button type="button" className="btn btn-primary" onClick={() => startAiDebate()}>
                <SpeakingIcon size={15} /> Start Debate (AI Opponent)
              </button>
              <button type="button" className="btn btn-secondary" onClick={onBackToHome}>
                Back to Home
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'waiting' && room) {
    return (
      <div className="panel-card battle-waiting-card" aria-live="polite">
        <span className="status-tag status-tag-passed">
          {room.mode === 'random' ? 'Random Debate' : 'Debate'} · {myStance === 'for' ? 'Proposition (For)' : 'Opposition (Against)'}
        </span>
        <h1>
          {room.mode === 'random'
            ? aiPromptVisible
              ? 'No Live Opponent Found'
              : 'Finding a Random Opponent...'
            : 'Share Your Debate Code'}
        </h1>
        <p className="muted-copy battle-waiting-sub">
          {room.mode === 'random'
            ? aiPromptVisible
              ? 'No other student is waiting right now. Keep waiting or debate an AI opponent instead.'
              : `Motion: "${topic.motion}" - matching you with another student.`
            : `Motion: "${topic.motion}" - the student who joins takes the opposite stance automatically.`}
        </p>
        {room.mode !== 'random' && (
          <div className="battle-share-code-box" data-testid="debate-room-code">
            {room.code}
          </div>
        )}
        <div className="battle-waiting-actions">
          {room.mode !== 'random' && (
            <button type="button" className="btn btn-primary" onClick={handleCopyCode}>
              <CopyIcon size={15} />
              <span>{copyStatus === 'copied' ? 'Code Copied!' : copyStatus === 'failed' ? 'Copy Manually' : 'Copy Code'}</span>
            </button>
          )}
          <button
            type="button"
            className={room.mode === 'random' ? 'btn btn-primary' : 'btn btn-secondary'}
            onClick={() => startAiDebate()}
          >
            Debate AI Opponent Instead
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExitToLobby}>
            {room.mode === 'random' ? 'Cancel Search' : 'Cancel Room'}
          </button>
        </div>
        <div className="battle-radar-status">
          <span className="battle-pulse-dot" aria-hidden="true" />
          <span>Waiting for opponent to join {room.code}...</span>
        </div>
        {room.mode !== 'random' && (
          <div
            style={{
              width: '100%',
              paddingTop: '16px',
              marginTop: '4px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <label
              htmlFor="db-waiting-join-code-input"
              className="muted-copy"
              style={{ fontSize: '0.84rem', fontWeight: 600, textAlign: 'center' }}
            >
              Have a friend&apos;s code? Join their debate instead
            </label>
            <form
              className="battle-join-form"
              style={{ justifyContent: 'center' }}
              onSubmit={handleJoinPeerDebate}
            >
              <input
                id="db-waiting-join-code-input"
                type="text"
                className="text-input battle-code-input"
                placeholder="Enter code (e.g. DB-4K9M)"
                value={joinCodeInput}
                onChange={(e) => {
                  setErrorMsg(null);
                  setJoinCodeInput(e.target.value.toUpperCase());
                }}
                maxLength={10}
              />
              <button type="submit" className="btn btn-secondary">
                Join Debate
              </button>
            </form>
            {errorMsg && (
              <p role="alert" className="alert-inline-error" style={{ textAlign: 'center' }}>
                {errorMsg}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  if (phase === 'stage') {
    const oppNameDisplay =
      mode === 'ai'
        ? `${opponentStance === 'for' ? 'Proposition' : 'Opposition'} (AI)`
        : room?.hostId === playerId
          ? room.guestName ?? oppStanceLabel
          : room?.hostName ?? oppStanceLabel;

    return (
      <div className="roleplay-studio" aria-label="Active Debate Stage">
        <div className="panel-card battle-vs-bar">
          <div className="battle-fighter is-you">
            <div className="battle-fighter-top">
              <strong>{playerName}</strong>
              <span className="battle-fighter-tag">
                {myStance.toUpperCase()} · {myStanceLabel}
              </span>
            </div>
            <div className="battle-progress-track">
              <div
                className="battle-progress-fill is-lime"
                style={{ width: `${(messages.length / topic.rounds.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="battle-center-meta">
            <span className="battle-vs-badge">
              {currentRound ? currentRound.label.toUpperCase() : 'DONE'}
            </span>
            <span className="battle-timer-pill">
              <TimerIcon size={14} /> {formatClock(elapsedMs)}
            </span>
            {room && <span className="battle-mini-code">{room.code}</span>}
          </div>

          <div className="battle-fighter is-opponent">
            <div className="battle-fighter-top">
              <span className="battle-fighter-tag">
                {opponentStance.toUpperCase()} · {oppStanceLabel}
              </span>
              <strong>{oppNameDisplay}</strong>
            </div>
            <div className="battle-progress-track">
              <div
                className="battle-progress-fill is-orange"
                style={{ width: `${(messages.length / topic.rounds.length) * 100}%` }}
              />
            </div>
          </div>
        </div>

        <div className="panel-card rp-booth-card">
          <div className="rp-booth-head">
            <div>
              <span className="battle-format-badge">Motion</span>
              <h2 style={{ margin: '6px 0 0', fontSize: '1.15rem' }}>“{topic.motion}”</h2>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExitToLobby}>
              Exit Debate
            </button>
          </div>

          <div className="rp-transcript" role="log" aria-label="Debate argument feed">
            {messages.length === 0 ? (
              <p className="muted-copy" style={{ textAlign: 'center', margin: '18px 0' }}>
                {isMyTurn
                  ? 'You deliver the Opening Statement! Speak or type your opening argument below.'
                  : `${oppNameDisplay} is preparing the Opening Statement...`}
              </p>
            ) : (
              messages.map((m) => {
                const isMine = m.speaker === myStance && !m.isAi;
                return (
                  <div key={m.roundIndex} className={`rp-bubble${isMine ? ' is-mine' : ' is-partner'}`}>
                    <div className="rp-bubble-meta">
                      <strong>
                        {m.label} · {m.senderName} ({countWords(m.text)} words)
                      </strong>
                      <button
                        type="button"
                        className="rp-listen-btn"
                        onClick={() => speakLine(m.text)}
                      >
                        Listen
                      </button>
                    </div>
                    <p style={{ margin: 0 }}>{m.text}</p>
                    {m.audioUrl && (
                      <audio controls src={m.audioUrl} className="rp-audio-player" aria-label={`Replay round ${m.roundIndex + 1}`} />
                    )}
                  </div>
                );
              })
            )}
            <div ref={feedEndRef} />
          </div>

          {currentRound && (
            <div className={`rp-turn-composer${isMyTurn ? ' is-active' : ''}`}>
              {isMyTurn ? (
                <>
                  <div className="rp-cue-header">
                    <span className="status-tag status-tag-passed">
                      Your Turn · {currentRound.label} ({myStance.toUpperCase()})
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => speakLine(currentRound.sampleLine)}
                    >
                      Hear Example Argument
                    </button>
                  </div>
                  <p className="rp-cue-text">
                    {myStance === 'for' ? currentRound.cueFor : currentRound.cueAgainst}
                  </p>
                  <div className="rp-phrase-row">
                    {currentRound.starters.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        className="rp-phrase-chip"
                        onClick={() => {
                          playSound('select');
                          setDraftText((prev) => (prev ? `${prev} ${starter}` : starter));
                        }}
                      >
                        + {starter}
                      </button>
                    ))}
                  </div>
                  {micNotice && (
                    <div className="status-banner status-banner-warn" style={{ fontSize: '0.84rem' }}>
                      {micNotice}
                    </div>
                  )}
                  <textarea
                    className="field-control rp-textarea"
                    rows={3}
                    placeholder="Record your spoken argument or type your statement..."
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    aria-label="Your debate argument"
                  />
                  {latestAudioUrl && (
                    <audio controls src={latestAudioUrl} className="rp-audio-player" aria-label="Preview your recording" />
                  )}
                  <div className="battle-question-footer">
                    <button
                      type="button"
                      className={`btn ${isRecording ? 'btn-danger' : 'btn-secondary'}`}
                      onClick={handleStartRecording}
                    >
                      <SpeakingIcon size={15} />
                      <span>{isRecording ? 'Stop Recording' : 'Record / Speak'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!draftText.trim()}
                      onClick={handleSubmitArgument}
                    >
                      {currentRoundIndex >= topic.rounds.length - 1 ? 'Finish Debate' : 'Submit Argument'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="battle-radar-status" style={{ justifyContent: 'center', padding: '10px 0' }}>
                  <span className="battle-pulse-dot" aria-hidden="true" />
                  <span>
                    Waiting for {oppNameDisplay} to deliver {currentRound.label}...
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Summary scorecard
  return (
    <div className="roleplay-studio" aria-labelledby="debate-summary-heading">
      <div className="panel-card battle-result-hero is-win">
        <span className="status-tag status-tag-passed">Debate Completed</span>
        <h1 id="debate-summary-heading" style={{ fontSize: 'clamp(1.3rem, 2.6vw, 1.8rem)' }}>
          “{topic.motion}”
        </h1>
        <p className="muted-copy">
          Completed {messages.length} rounds in {formatClock(elapsedMs)} arguing <strong>{myStanceLabel}</strong>.
        </p>

        <div className="debate-scorecard-grid">
          <div className="debate-metric-box">
            <span className="muted-copy">Arguments Given</span>
            <strong>{performance.turns}</strong>
          </div>
          <div className="debate-metric-box">
            <span className="muted-copy">Words Delivered</span>
            <strong>{performance.words}</strong>
          </div>
          <div className="debate-metric-box">
            <span className="muted-copy">Avg Words / Round</span>
            <strong>{performance.avgWords}</strong>
          </div>
          <div className="debate-metric-box">
            <span className="muted-copy">Discourse Markers</span>
            <strong>{performance.markersFound.length}</strong>
          </div>
        </div>

        {performance.markersFound.length > 0 && (
          <div className="rp-phrase-row" style={{ justifyContent: 'center' }}>
            {performance.markersFound.map((mk) => (
              <span key={mk} className="battle-format-badge">
                {mk}
              </span>
            ))}
          </div>
        )}

        <div className="battle-waiting-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => startAiDebate(opponentStance)}
          >
            Flip Stance &amp; Argue {oppStanceLabel}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExitToLobby}>
            Choose Another Motion
          </button>
        </div>
      </div>

      <div className="panel-card battle-review-panel">
        <h2>Full Debate Transcript</h2>
        <div className="rp-transcript is-summary">
          {messages.map((m) => {
            const isMine = m.speaker === myStance && !m.isAi;
            return (
              <div key={m.roundIndex} className={`rp-bubble${isMine ? ' is-mine' : ' is-partner'}`}>
                <div className="rp-bubble-meta">
                  <strong>
                    {m.label} · {m.senderName} ({countWords(m.text)} words)
                  </strong>
                  <button
                    type="button"
                    className="rp-listen-btn"
                    onClick={() => speakLine(m.text)}
                  >
                    Listen
                  </button>
                </div>
                <p style={{ margin: 0 }}>{m.text}</p>
                {m.audioUrl && (
                  <audio controls src={m.audioUrl} className="rp-audio-player" aria-label={`Replay round ${m.roundIndex + 1}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
