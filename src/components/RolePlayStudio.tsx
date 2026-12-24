import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ROLE_PLAY_SCENARIOS,
  type RolePlayScenario,
} from '../data/rolePlayScenarios';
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

export interface RolePlayStudioProps {
  session: UserSession;
  onRecordSession?: (record: LiveArenaSessionRecord) => void;
  onPhaseChange?: (inSession: boolean) => void;
  onBackToHome: () => void;
}

interface RolePlayMessage {
  turnIndex: number;
  speaker: 'A' | 'B';
  senderName: string;
  text: string;
  isAi?: boolean;
  audioUrl?: string;
  timestamp: number;
}

interface RolePlayRoom {
  code: string;
  kind: 'roleplay';
  mode: 'code' | 'random';
  scenarioId: string;
  hostId: string;
  hostName: string;
  hostRole: 'A' | 'B';
  host: ArenaParticipant;
  guestId?: string;
  guestName?: string;
  guestRole?: 'A' | 'B';
  guest?: ArenaParticipant;
  status: 'waiting' | 'active' | 'finished';
  messages: RolePlayMessage[];
  updatedAt: number;
}

const RP_ROOMS_KEY = 'langualab:roleplay:rooms:v1';
const RP_CHANNEL = 'langualab:roleplay:v1';
const RP_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

type RolePlayPhase = 'lobby' | 'waiting' | 'booth' | 'summary';

function generateRolePlayCode(): string {
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += RP_CODE_CHARS[Math.floor(Math.random() * RP_CODE_CHARS.length)];
  }
  return `RP-${suffix}`;
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

function loadRooms(): Record<string, RolePlayRoom> {
  try {
    const raw = window.localStorage.getItem(RP_ROOMS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, RolePlayRoom>)
      : {};
  } catch {
    return {};
  }
}

function saveRoom(room: RolePlayRoom, options?: { isCreate?: boolean }): void {
  const rooms = loadRooms();
  rooms[room.code] = room;
  try {
    window.localStorage.setItem(RP_ROOMS_KEY, JSON.stringify(rooms));
  } catch {
    // ignore quota errors
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(RP_CHANNEL);
      ch.postMessage({ type: 'rp-room-updated', room });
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
      window.localStorage.setItem(RP_ROOMS_KEY, JSON.stringify(rooms));
    } catch {
      // ignore
    }
  }
  deleteArenaCloudRoom(code);
}

function findLocalRandomRolePlayRoom(excludeHostId: string): RolePlayRoom | null {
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

export function RolePlayStudio({
  session,
  onRecordSession,
  onPhaseChange,
  onBackToHome,
}: RolePlayStudioProps) {
  const playerId = session.accessId ?? `GUEST-${session.displayName}`;
  const playerName = session.displayName;

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(ROLE_PLAY_SCENARIOS[0].id);
  const [myRole, setMyRole] = useState<'A' | 'B'>('A');
  const [phase, setPhase] = useState<RolePlayPhase>('lobby');
  const [mode, setMode] = useState<'ai' | 'peer'>('ai');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [aiPromptVisible, setAiPromptVisible] = useState(false);

  const [room, setRoom] = useState<RolePlayRoom | null>(null);
  const [messages, setMessages] = useState<RolePlayMessage[]>([]);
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
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const sessionRecordedRef = useRef<string | null>(null);
  const sessionIdRef = useRef<string>(`rp-${Date.now()}`);

  activeCodeRef.current = room?.code ?? null;

  const scenario: RolePlayScenario = useMemo(
    () => ROLE_PLAY_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? ROLE_PLAY_SCENARIOS[0],
    [selectedScenarioId],
  );

  const partnerRole: 'A' | 'B' = myRole === 'A' ? 'B' : 'A';
  const myRoleInfo = myRole === 'A' ? scenario.roleA : scenario.roleB;
  const partnerRoleInfo = partnerRole === 'A' ? scenario.roleA : scenario.roleB;

  const currentTurnIndex = messages.length;
  const currentTurn = scenario.turns[currentTurnIndex] ?? null;
  const isMyTurn = Boolean(currentTurn && currentTurn.speaker === myRole);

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

  // Cross-tab & Supabase Realtime live sync for paired student Role Play booths
  useEffect(() => {
    const handleIncoming = (incoming: RolePlayRoom) => {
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
            setSelectedScenarioId(incoming.scenarioId);
            startedAtRef.current = Date.now();
            setElapsedMs(0);
            playSound('start');
            return 'booth';
          }
          return prev;
        });
      }
      if (incoming.messages.length >= scenario.turns.length) {
        setPhase((prev) => (prev === 'booth' ? 'summary' : prev));
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key !== RP_ROOMS_KEY) return;
      const rooms = loadRooms();
      const target = activeCodeRef.current ? rooms[activeCodeRef.current] : null;
      if (target) handleIncoming(target);
    };
    window.addEventListener('storage', onStorage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(RP_CHANNEL);
        channel.onmessage = (evt: MessageEvent<{ type?: string; room?: RolePlayRoom }>) => {
          if (evt.data?.type === 'rp-room-updated' && evt.data.room) {
            handleIncoming(evt.data.room);
          }
        };
      } catch {
        channel = null;
      }
    }

    const unsubscribeCloud = subscribeArenaCloudRooms<RolePlayRoom>('roleplay', handleIncoming);

    return () => {
      window.removeEventListener('storage', onStorage);
      channel?.close();
      unsubscribeCloud();
    };
  }, [scenario.turns.length]);

  // Cloud polling fallback so Role Play booths never stall on mobile WebSocket hiccups.
  useEffect(() => {
    if (!isSupabaseConfigured || !room?.code || mode !== 'peer') return;
    if (phase !== 'waiting' && phase !== 'booth') return;
    const code = room.code;
    const intervalId = window.setInterval(() => {
      void (async () => {
        const latest = await fetchArenaCloudRoom<RolePlayRoom>(code, 'roleplay');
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
            setPhase('booth');
            return;
          }
          if (latest.messages.length >= scenario.turns.length && phase === 'booth') {
            setPhase('summary');
            return;
          }
        }
        if (phase === 'waiting' && room.mode === 'random' && !latest?.guestId) {
          const candidate = await findRandomArenaRoomInCloud<RolePlayRoom>('roleplay', playerId);
          if (
            candidate &&
            candidate.code !== code &&
            activeCodeRef.current === code &&
            code > candidate.code
          ) {
            clearRandomTimer();
            removeLocalRoom(code);
            enterPeerRoomAsGuest(candidate);
          }
        }
      })();
    }, 1800);
    return () => window.clearInterval(intervalId);
  }, [phase, room?.code, room?.mode, mode, playerId, scenario.turns.length]);

  useEffect(() => {
    if (phase !== 'booth') return;
    const id = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startedAtRef.current));
    }, 500);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (typeof transcriptEndRef.current?.scrollIntoView === 'function') {
      transcriptEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length]);

  // Automatic AI Partner turn delivery in AI mode
  useEffect(() => {
    if (phase !== 'booth' || mode !== 'ai') return;
    const nextTurn = scenario.turns[messages.length];
    if (!nextTurn || nextTurn.speaker !== partnerRole) return;

    if (aiTimerRef.current !== null) window.clearTimeout(aiTimerRef.current);
    aiTimerRef.current = window.setTimeout(() => {
      const aiMsg: RolePlayMessage = {
        turnIndex: messages.length,
        speaker: partnerRole,
        senderName: `${partnerRoleInfo.name} (AI)`,
        text: nextTurn.sampleLine,
        isAi: true,
        timestamp: Date.now(),
      };
      setMessages((prev) => {
        if (prev.length !== aiMsg.turnIndex) return prev;
        const next = [...prev, aiMsg];
        if (next.length >= scenario.turns.length) {
          setPhase('summary');
        }
        return next;
      });
      playSound('select');
    }, 900);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [phase, mode, messages.length, partnerRole, partnerRoleInfo.name, scenario.turns]);

  const startAiSession = (overrideRole?: 'A' | 'B') => {
    playSound('start');
    clearRandomTimer();
    setAiPromptVisible(false);
    if (room && room.status === 'waiting') {
      removeLocalRoom(room.code);
    }
    setErrorMsg(null);
    if (overrideRole) setMyRole(overrideRole);
    setMode('ai');
    setRoom(null);
    setMessages([]);
    setDraftText('');
    setLatestAudioUrl(null);
    setMicNotice(null);
    startedAtRef.current = Date.now();
    sessionRecordedRef.current = null;
    sessionIdRef.current = `rp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setElapsedMs(0);
    setPhase('booth');
  };

  const enterPeerRoomAsGuest = (found: RolePlayRoom) => {
    if (room && room.status === 'waiting' && room.code !== found.code) {
      removeLocalRoom(room.code);
    }
    const assignedRole: 'A' | 'B' = found.hostRole === 'A' ? 'B' : 'A';
    const activeRoom: RolePlayRoom = {
      ...found,
      kind: 'roleplay',
      host: found.host ?? { id: found.hostId, name: found.hostName },
      guestId: playerId,
      guestName: playerName,
      guestRole: assignedRole,
      guest: { id: playerId, name: playerName },
      status: 'active',
      updatedAt: Date.now(),
    };
    saveRoom(activeRoom);

    clearRandomTimer();
    setAiPromptVisible(false);
    setSelectedScenarioId(found.scenarioId);
    setMyRole(assignedRole);
    setMode('peer');
    setRoom(activeRoom);
    setMessages(activeRoom.messages);
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    playSound('start');
    setPhase('booth');
  };

  const applyJoinFoundRoom = (code: string, found: RolePlayRoom | null) => {
    if (!found) {
      setErrorMsg(`No active Role Play room found for code "${code}".`);
      return;
    }
    if (found.status !== 'waiting') {
      setErrorMsg(`Room "${code}" is already active or finished.`);
      return;
    }
    if (found.hostId === playerId) {
      setErrorMsg('You created this room. Share the code with a classmate, or click Practice With AI Partner.');
      return;
    }
    enterPeerRoomAsGuest(found);
  };

  const handleCreatePeerRoom = () => {
    playSound('click');
    setErrorMsg(null);
    setCopyStatus('idle');
    setAiPromptVisible(false);
    const code = generateRolePlayCode();
    const newRoom: RolePlayRoom = {
      code,
      kind: 'roleplay',
      mode: 'code',
      scenarioId: scenario.id,
      hostId: playerId,
      hostName: playerName,
      hostRole: myRole,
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

  const queueRandomRolePlay = () => {
    const code = generateRolePlayCode();
    const newRoom: RolePlayRoom = {
      code,
      kind: 'roleplay',
      mode: 'random',
      scenarioId: scenario.id,
      hostId: playerId,
      hostName: playerName,
      hostRole: myRole,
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

  const handleGoRandomRolePlay = () => {
    playSound('click');
    setErrorMsg(null);
    clearRandomTimer();
    const localMatch = findLocalRandomRolePlayRoom(playerId);
    if (localMatch) {
      enterPeerRoomAsGuest(localMatch);
      return;
    }
    if (!isSupabaseConfigured) {
      queueRandomRolePlay();
      return;
    }
    void findRandomArenaRoomInCloud<RolePlayRoom>('roleplay', playerId).then((cloudMatch) => {
      if (cloudMatch) {
        enterPeerRoomAsGuest(cloudMatch);
      } else {
        queueRandomRolePlay();
      }
    });
  };

  const handleJoinPeerRoom = (event: React.FormEvent) => {
    event.preventDefault();
    playSound('click');
    setErrorMsg(null);
    const code = normalizeCode(joinCodeInput);
    if (!code) {
      setErrorMsg('Enter a valid Role Play code (for example, RP-4K9M).');
      return;
    }
    const localFound = loadRooms()[code] ?? null;
    if (!isSupabaseConfigured) {
      applyJoinFoundRoom(code, localFound);
      return;
    }
    void fetchArenaCloudRoom<RolePlayRoom>(code, 'roleplay').then((cloudFound) => {
      applyJoinFoundRoom(code, cloudFound ?? localFound);
    });
  };

  const handleStartRecording = async () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    setMicNotice(null);
    const SpeechCtor = getSpeechCtor();

    // Try capturing audio for Sanako-style self-review playback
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
        setMicNotice('Microphone access unavailable — you can still type your spoken turn below.');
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
        rec.onerror = () => {
          setIsRecording(false);
        };
        rec.onend = () => {
          setIsRecording(false);
        };
        rec.start();
        recRef.current = rec;
        setIsRecording(true);
        playSound('click');
        return;
      } catch {
        // Fall through to notice
      }
    }

    if (mediaRecRef.current) {
      setIsRecording(true);
      setMicNotice('Recording audio! Live speech-to-text is not supported in this browser, so type a quick note of your response before sending.');
    } else {
      setMicNotice('Voice recording is not available in this browser — type your response to complete this turn.');
    }
  };

  const handleSendTurn = () => {
    if (!currentTurn || !isMyTurn) return;
    stopRecording();
    const cleanText = draftText.trim();
    if (!cleanText) return;

    const msg: RolePlayMessage = {
      turnIndex: currentTurnIndex,
      speaker: myRole,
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
      const isFinished = nextMessages.length >= scenario.turns.length;
      const updated: RolePlayRoom = {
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

    if (nextMessages.length >= scenario.turns.length) {
      setPhase('summary');
    }
  };

  // Persist completed Role Play session for Teacher monitoring
  useEffect(() => {
    if (phase !== 'summary' || !onRecordSession) return;
    if (sessionRecordedRef.current === sessionIdRef.current) return;
    sessionRecordedRef.current = sessionIdRef.current;

    const myMsgs = messages.filter((m) => m.speaker === myRole && !m.isAi);
    const wordsSpoken = myMsgs.reduce(
      (sum, m) => sum + m.text.trim().split(/\s+/).filter(Boolean).length,
      0,
    );
    const oppName =
      mode === 'ai'
        ? `${partnerRoleInfo.name} (AI)`
        : room?.hostId === playerId
          ? room?.guestName ?? partnerRoleInfo.name
          : room?.hostName ?? partnerRoleInfo.name;

    onRecordSession({
      id: sessionIdRef.current,
      section: 'roleplay',
      ...(room?.code ? { roomCode: room.code } : {}),
      title: scenario.title,
      detailLabel: `Role: ${myRoleInfo.name}`,
      studentId: session.accessId,
      studentName: playerName,
      opponentName: oppName,
      opponentIsLivePeer: mode === 'peer',
      durationMs: Math.max(1000, Date.now() - startedAtRef.current),
      turnsCompleted: myMsgs.length,
      wordsSpoken,
      completed: true,
      completedAt: new Date().toISOString(),
    });
  }, [
    phase,
    onRecordSession,
    messages,
    myRole,
    mode,
    partnerRoleInfo.name,
    room,
    playerId,
    scenario.title,
    myRoleInfo.name,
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
    if (phase === 'booth' && onRecordSession && sessionRecordedRef.current !== sessionIdRef.current) {
      const myMsgs = messages.filter((m) => m.speaker === myRole && !m.isAi);
      if (myMsgs.length > 0) {
        sessionRecordedRef.current = sessionIdRef.current;
        const wordsSpoken = myMsgs.reduce(
          (sum, m) => sum + m.text.trim().split(/\s+/).filter(Boolean).length,
          0,
        );
        const oppName =
          mode === 'ai'
            ? `${partnerRoleInfo.name} (AI)`
            : room?.hostId === playerId
              ? room?.guestName ?? partnerRoleInfo.name
              : room?.hostName ?? partnerRoleInfo.name;
        onRecordSession({
          id: sessionIdRef.current,
          section: 'roleplay',
          ...(room?.code ? { roomCode: room.code } : {}),
          title: scenario.title,
          detailLabel: `Role: ${myRoleInfo.name}`,
          studentId: session.accessId,
          studentName: playerName,
          opponentName: oppName,
          opponentIsLivePeer: mode === 'peer',
          durationMs: Math.max(1000, Date.now() - startedAtRef.current),
          turnsCompleted: myMsgs.length,
          wordsSpoken,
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

  const myWordsSpoken = useMemo(
    () =>
      messages
        .filter((m) => m.speaker === myRole && !m.isAi)
        .reduce((sum, m) => sum + m.text.trim().split(/\s+/).filter(Boolean).length, 0),
    [messages, myRole],
  );

  if (phase === 'lobby') {
    return (
      <div className="roleplay-studio" aria-label="Sanako-style Role Play Studio">
        <div className="panel-card battle-skill-panel">
          <div className="battle-step-header">
            <span className="battle-step-pill">1</span>
            <h2>Choose a Role-Play Scenario</h2>
          </div>
          <div className="rp-scenario-grid" role="radiogroup" aria-label="Role-play scenario selection">
            {ROLE_PLAY_SCENARIOS.map((sc) => {
              const active = sc.id === selectedScenarioId;
              return (
                <button
                  key={sc.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`rp-scenario-card${active ? ' is-selected' : ''}`}
                  onClick={() => {
                    playSound('select');
                    setSelectedScenarioId(sc.id);
                    setErrorMsg(null);
                  }}
                >
                  <div className="battle-skill-card-top">
                    <span className="battle-format-badge">{sc.category}</span>
                    <span className={`teacher-diff-chip is-${sc.difficulty}`}>
                      {difficultyDisplayLabel(sc.difficulty).toUpperCase()}
                    </span>
                  </div>
                  <strong>{sc.title}</strong>
                  <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                    {sc.setting}
                  </p>
                  <span className="battle-pool-meta">
                    {sc.roleA.name} ↔ {sc.roleB.name} · {sc.turns.length} turns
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
              <h2>Pick Your Role</h2>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('select');
                setMyRole((prev) => (prev === 'A' ? 'B' : 'A'));
              }}
            >
              Swap Roles ({myRoleInfo.name} ↔ {partnerRoleInfo.name})
            </button>
          </div>
          <div className="rp-role-grid">
            {([scenario.roleA, scenario.roleB] as const).map((r) => {
              const selected = myRole === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`rp-role-card${selected ? ' is-selected' : ''}`}
                  onClick={() => {
                    playSound('select');
                    setMyRole(r.id);
                  }}
                >
                  <div className="battle-skill-card-top">
                    <span className="battle-step-pill is-lime">{r.id}</span>
                    {selected && <span className="status-tag status-tag-passed">Your Role</span>}
                  </div>
                  <strong>{r.name}</strong>
                  <span className="muted-copy" style={{ fontSize: '0.84rem' }}>{r.goal}</span>
                </button>
              );
            })}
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
              <h2>Pair With a Classmate (Code)</h2>
            </div>
            <p className="muted-copy">
              Open a paired speaking booth just like Sanako — share the code with a friend so you each take one role and exchange turns live across tabs.
            </p>
            <div className="battle-code-actions">
              <button type="button" className="btn btn-primary" onClick={handleCreatePeerRoom}>
                <SpeakingIcon size={15} /> Create Role-Play Code
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleGoRandomRolePlay}>
                Go Random
              </button>
            </div>
            <form className="battle-join-form" onSubmit={handleJoinPeerRoom}>
              <label htmlFor="rp-join-code-input" className="visually-hidden">
                Enter role-play room code
              </label>
              <input
                id="rp-join-code-input"
                type="text"
                className="text-input battle-code-input"
                placeholder="Enter code (e.g. RP-4K9M)"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                maxLength={10}
              />
              <button type="submit" className="btn btn-secondary">
                Join Booth
              </button>
            </form>
          </div>

          <div className="panel-card battle-mode-card is-highlight">
            <div className="battle-step-header">
              <span className="battle-step-pill is-lime">3B</span>
              <h2>Practice With AI Partner</h2>
            </div>
            <p className="muted-copy">
              Run the full {scenario.turns.length}-turn dialogue right now as <strong>{myRoleInfo.name}</strong> against an AI <strong>{partnerRoleInfo.name}</strong> with audio playback and voice recording.
            </p>
            <div className="battle-code-actions">
              <button type="button" className="btn btn-primary" onClick={() => startAiSession()}>
                <SpeakingIcon size={15} /> Start Role Play (AI Partner)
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
          {room.mode === 'random' ? 'Random Role Play' : 'Role Play'} · {scenario.title}
        </span>
        <h1>
          {room.mode === 'random'
            ? aiPromptVisible
              ? 'No Live Partner Found'
              : 'Finding a Random Partner...'
            : 'Share Your Booth Code'}
        </h1>
        <p className="muted-copy battle-waiting-sub">
          {room.mode === 'random'
            ? aiPromptVisible
              ? 'No other student is waiting right now. Keep waiting or practice with an AI partner instead.'
              : `Matching you with another student for ${scenario.title}.`
            : (
              <>
                You are playing <strong>{myRoleInfo.name}</strong>. Share this code with another student to pair them as <strong>{partnerRoleInfo.name}</strong> live.
              </>
            )}
        </p>
        {room.mode !== 'random' && (
          <div className="battle-share-code-box" data-testid="roleplay-room-code">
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
            onClick={() => startAiSession()}
          >
            Practice With AI Partner Instead
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExitToLobby}>
            {room.mode === 'random' ? 'Cancel Search' : 'Cancel Booth'}
          </button>
        </div>
        <div className="battle-radar-status">
          <span className="battle-pulse-dot" aria-hidden="true" />
          <span>Waiting for partner to join {room.code}...</span>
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
              htmlFor="rp-waiting-join-code-input"
              className="muted-copy"
              style={{ fontSize: '0.84rem', fontWeight: 600, textAlign: 'center' }}
            >
              Have a friend&apos;s code? Join their booth instead
            </label>
            <form
              className="battle-join-form"
              style={{ justifyContent: 'center' }}
              onSubmit={handleJoinPeerRoom}
            >
              <input
                id="rp-waiting-join-code-input"
                type="text"
                className="text-input battle-code-input"
                placeholder="Enter code (e.g. RP-4K9M)"
                value={joinCodeInput}
                onChange={(e) => {
                  setErrorMsg(null);
                  setJoinCodeInput(e.target.value.toUpperCase());
                }}
                maxLength={10}
              />
              <button type="submit" className="btn btn-secondary">
                Join Booth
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

  if (phase === 'booth') {
    const partnerNameDisplay =
      mode === 'ai'
        ? `${partnerRoleInfo.name} (AI)`
        : room?.hostId === playerId
          ? room.guestName ?? partnerRoleInfo.name
          : room?.hostName ?? partnerRoleInfo.name;

    return (
      <div className="roleplay-studio" aria-label="Active Role-Play Booth">
        <div className="panel-card battle-vs-bar">
          <div className="battle-fighter is-you">
            <div className="battle-fighter-top">
              <strong>{playerName}</strong>
              <span className="battle-fighter-tag">Role {myRole}: {myRoleInfo.name}</span>
            </div>
            <div className="battle-progress-track">
              <div
                className="battle-progress-fill is-lime"
                style={{ width: `${(messages.length / scenario.turns.length) * 100}%` }}
              />
            </div>
          </div>
          <div className="battle-center-meta">
            <span className="battle-vs-badge">TURN {Math.min(messages.length + 1, scenario.turns.length)}/{scenario.turns.length}</span>
            <span className="battle-timer-pill">
              <TimerIcon size={14} /> {formatClock(elapsedMs)}
            </span>
            {room && <span className="battle-mini-code">{room.code}</span>}
          </div>
          <div className="battle-fighter is-opponent">
            <div className="battle-fighter-top">
              <span className="battle-fighter-tag">Role {partnerRole}: {partnerRoleInfo.name}</span>
              <strong>{partnerNameDisplay}</strong>
            </div>
            <div className="battle-progress-track">
              <div
                className="battle-progress-fill is-orange"
                style={{ width: `${(messages.length / scenario.turns.length) * 100}%` }}
              />
            </div>
          </div>
        </div>

        <div className="panel-card rp-booth-card">
          <div className="rp-booth-head">
            <div>
              <h2 style={{ margin: 0 }}>{scenario.title}</h2>
              <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.84rem' }}>
                Your goal: {myRoleInfo.goal}
              </p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExitToLobby}>
              Exit Booth
            </button>
          </div>

          <div className="rp-transcript" role="log" aria-label="Role-play dialogue transcript">
            {messages.length === 0 ? (
              <p className="muted-copy" style={{ textAlign: 'center', margin: '18px 0' }}>
                {isMyTurn
                  ? 'You open the conversation! Use the cue below to record or type your first line.'
                  : `${partnerNameDisplay} is preparing the opening line...`}
              </p>
            ) : (
              messages.map((m) => {
                const isMine = m.speaker === myRole && !m.isAi;
                return (
                  <div key={m.turnIndex} className={`rp-bubble${isMine ? ' is-mine' : ' is-partner'}`}>
                    <div className="rp-bubble-meta">
                      <strong>{m.senderName}</strong>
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
                      <audio controls src={m.audioUrl} className="rp-audio-player" aria-label={`Replay turn ${m.turnIndex + 1}`} />
                    )}
                  </div>
                );
              })
            )}
            <div ref={transcriptEndRef} />
          </div>

          {currentTurn && (
            <div className={`rp-turn-composer${isMyTurn ? ' is-active' : ''}`}>
              {isMyTurn ? (
                <>
                  <div className="rp-cue-header">
                    <span className="status-tag status-tag-passed">Your Turn · {myRoleInfo.name}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => speakLine(currentTurn.sampleLine)}
                    >
                      Hear Sample Line
                    </button>
                  </div>
                  <p className="rp-cue-text">{currentTurn.cue}</p>
                  <div className="rp-phrase-row">
                    {currentTurn.phrases.map((phrase) => (
                      <button
                        key={phrase}
                        type="button"
                        className="rp-phrase-chip"
                        onClick={() => {
                          playSound('select');
                          setDraftText((prev) => (prev ? `${prev} ${phrase}` : phrase));
                        }}
                      >
                        + {phrase}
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
                    placeholder="Speak using the Record button or type your spoken response..."
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    aria-label="Your role-play response"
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
                      onClick={handleSendTurn}
                    >
                      {currentTurnIndex >= scenario.turns.length - 1 ? 'Finish Role Play' : 'Send Turn'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="battle-radar-status" style={{ justifyContent: 'center', padding: '10px 0' }}>
                  <span className="battle-pulse-dot" aria-hidden="true" />
                  <span>
                    Waiting for {partnerNameDisplay} to deliver Turn {currentTurnIndex + 1}...
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Summary screen with full transcript + swap roles drill
  return (
    <div className="roleplay-studio" aria-labelledby="rp-summary-heading">
      <div className="panel-card battle-result-hero is-win">
        <span className="status-tag status-tag-passed">Role Play Completed</span>
        <h1 id="rp-summary-heading">{scenario.title}</h1>
        <p className="muted-copy">
          Finished {messages.length} turns in {formatClock(elapsedMs)} · {myWordsSpoken} words delivered as <strong>{myRoleInfo.name}</strong>.
        </p>
        <div className="battle-waiting-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => startAiSession(partnerRole)}
          >
            Swap Roles &amp; Practice as {partnerRoleInfo.name}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExitToLobby}>
            Choose Another Scenario
          </button>
        </div>
      </div>

      <div className="panel-card battle-review-panel">
        <h2>Full Dialogue Transcript</h2>
        <div className="rp-transcript is-summary">
          {messages.map((m) => {
            const isMine = m.speaker === myRole && !m.isAi;
            return (
              <div key={m.turnIndex} className={`rp-bubble${isMine ? ' is-mine' : ' is-partner'}`}>
                <div className="rp-bubble-meta">
                  <strong>
                    Turn {m.turnIndex + 1} · {m.senderName}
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
                  <audio controls src={m.audioUrl} className="rp-audio-player" aria-label={`Replay turn ${m.turnIndex + 1}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
