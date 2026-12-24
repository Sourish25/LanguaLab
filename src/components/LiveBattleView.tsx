import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BATTLE_QUESTION_COUNT,
  BATTLE_SKILLS,
  battleSkillBlurb,
  battleSkillLabel,
  buildLiveBattlePacket,
  buildSimulatedOpponentPlan,
  createSeedNumber,
  deleteLiveBattleRoom,
  dequeueRandomEntry,
  determineBattleOutcome,
  fetchLiveBattleRoomFromCloud,
  findRandomBattleRoomInCloud,
  generateBattleCode,
  getLiveBattleRoom,
  loadRandomQueue,
  mergeLiveBattleRooms,
  normalizeBattleCode,
  pickRandomOpponent,
  saveLiveBattleRoom,
  saveRandomQueue,
  subscribeToBattleEvents,
  type BattlePacket,
  type BattlePlayerSnapshot,
  type LiveBattleRoom,
} from '../domain/liveBattle';
import { isSupabaseConfigured } from '../lib/supabase';
import { playSound } from '../domain/soundFx';
import type {
  AccessCredential,
  BattleSkill,
  LiveArenaSessionRecord,
  LiveBattleRecord,
  Question,
  UserSession,
} from '../types/domain';
import {
  getLifeSkillSectionsByCategory,
  LIFE_SKILL_CATEGORIES,
  type LifeSkillCategoryId,
} from '../data/lifeSkills';
import {
  BattleIcon,
  CopyIcon,
  LifeSkillCategoryIcon,
  SkillIcon,
  SpeakingIcon,
  TimerIcon,
  TrophyIcon,
} from './Icons';
import { DebateStudio } from './DebateStudio';
import { GroupDiscussionStudio } from './GroupDiscussionStudio';
import { RolePlayStudio } from './RolePlayStudio';
import { SpeedPronunciationGame } from './SpeedPronunciationGame';

export interface LiveBattleViewProps {
  session: UserSession;
  bank: Question[];
  accessIds: AccessCredential[];
  battleHistory: LiveBattleRecord[];
  onRecordBattle: (record: LiveBattleRecord) => void;
  onRecordArenaSession?: (record: LiveArenaSessionRecord) => void;
  onBackToHome: () => void;
}

type BattlePhase = 'lobby' | 'waiting-code' | 'matching-random' | 'battle' | 'results';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function makeSnapshot(id: string, name: string, isBot = false): BattlePlayerSnapshot {
  return {
    id,
    name,
    ...(isBot ? { isBot: true } : {}),
    answeredCount: 0,
    correctCount: 0,
    totalMs: 0,
    answers: [],
    finished: false,
    updatedAt: Date.now(),
  };
}

export function LiveBattleView({
  session,
  bank,
  accessIds,
  battleHistory,
  onRecordBattle,
  onRecordArenaSession,
  onBackToHome,
}: LiveBattleViewProps) {
  const playerId = session.accessId ?? `GUEST-${session.displayName}`;
  const playerName = session.displayName;

  const [speakingMode, setSpeakingMode] = useState<'menu' | 'speed-game' | 'roleplay' | 'debates' | 'gd'>('menu');
  const [arenaInSession, setArenaInSession] = useState(false);
  const [selectedSkill, setSelectedSkill] = useState<BattleSkill>('vocabulary');
  const [selectedLifeCategory, setSelectedLifeCategory] = useState<LifeSkillCategoryId>('thinking');
  const [rematchSkill, setRematchSkill] = useState<BattleSkill>('vocabulary');
  const [phase, setPhase] = useState<BattlePhase>('lobby');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  const [room, setRoom] = useState<LiveBattleRoom | null>(null);
  const [myRole, setMyRole] = useState<'host' | 'guest'>('host');
  const [packet, setPacket] = useState<BattlePacket | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<0 | 1 | 2 | 3 | null>(null);
  const [playerAnswers, setPlayerAnswers] = useState<Array<-1 | 0 | 1 | 2 | 3>>([]);
  const [playerQuestionMs, setPlayerQuestionMs] = useState<number[]>([]);
  const [opponentSnapshot, setOpponentSnapshot] = useState<BattlePlayerSnapshot | null>(null);
  const [forceRevealResults, setForceRevealResults] = useState(false);
  const [aiPromptVisible, setAiPromptVisible] = useState(false);

  const [elapsedMs, setElapsedMs] = useState(0);
  const battleStartRef = useRef<number>(0);
  const questionStartRef = useRef<number>(0);
  const botTimersRef = useRef<number[]>([]);
  const recordedRoomRef = useRef<string | null>(null);
  const randomTimerRef = useRef<number | null>(null);
  const activeRoomCodeRef = useRef<string | null>(null);
  const activeRoomRef = useRef<LiveBattleRoom | null>(null);
  const opponentSnapshotRef = useRef<BattlePlayerSnapshot | null>(null);
  const myRoleRef = useRef<'host' | 'guest'>('host');
  const launchedRematchCodeRef = useRef<string | null>(null);
  const applyIncomingRoomRef = useRef<(incoming: LiveBattleRoom) => void>(() => undefined);

  activeRoomCodeRef.current = room?.code ?? null;
  activeRoomRef.current = room;
  opponentSnapshotRef.current = opponentSnapshot;
  myRoleRef.current = myRole;

  const clearBotTimers = () => {
    for (const id of botTimersRef.current) {
      window.clearTimeout(id);
    }
    botTimersRef.current = [];
  };

  const clearRandomTimer = () => {
    if (randomTimerRef.current !== null) {
      window.clearTimeout(randomTimerRef.current);
      randomTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearBotTimers();
      clearRandomTimer();
    };
  }, []);

  const startPeerRematch = (merged: LiveBattleRoom) => {
    const rematch = merged.rematch;
    if (
      !rematch?.hostReady ||
      !rematch?.guestReady ||
      !rematch.nextRoomCode ||
      !rematch.nextSeed ||
      !rematch.nextSkill ||
      !merged.guest
    ) {
      return;
    }
    if (launchedRematchCodeRef.current === rematch.nextRoomCode) return;

    const built = buildLiveBattlePacket(rematch.nextSkill, bank, rematch.nextSeed);
    if (built.questions.length < BATTLE_QUESTION_COUNT) {
      setLobbyError(
        `Need at least ${BATTLE_QUESTION_COUNT} ${battleSkillLabel(rematch.nextSkill)} MCQ questions to start a rematch.`,
      );
      return;
    }

    launchedRematchCodeRef.current = rematch.nextRoomCode;
    clearBotTimers();
    clearRandomTimer();
    const now = Date.now();
    const nextHost = makeSnapshot(merged.host.id, merged.host.name);
    const nextGuest = makeSnapshot(merged.guest.id, merged.guest.name);
    const nextRoom: LiveBattleRoom = {
      code: rematch.nextRoomCode,
      mode: merged.mode,
      skill: rematch.nextSkill,
      seed: rematch.nextSeed,
      status: 'active',
      createdAt: now,
      startedAt: now,
      host: nextHost,
      guest: nextGuest,
    };

    // Only the host creates the cloud row so Supabase RLS host_access_id checks pass cleanly.
    if (myRoleRef.current === 'host') {
      saveLiveBattleRoom(nextRoom, { isCreate: true });
    }

    activeRoomRef.current = nextRoom;
    activeRoomCodeRef.current = nextRoom.code;
    setSelectedSkill(nextRoom.skill);
    setRematchSkill(nextRoom.skill);
    setRoom(nextRoom);
    const nextOpp = myRoleRef.current === 'host' ? nextGuest : nextHost;
    opponentSnapshotRef.current = nextOpp;
    setOpponentSnapshot(nextOpp);
    setPacket(built);
    setCurrentIndex(0);
    setSelectedOption(null);
    setPlayerAnswers([]);
    setPlayerQuestionMs([]);
    setForceRevealResults(false);
    setLobbyError(null);
    recordedRoomRef.current = null;
    battleStartRef.current = now;
    questionStartRef.current = now;
    setElapsedMs(0);
    setPhase('battle');
    playSound('start');
  };

  const applyIncomingRoom = (incoming: LiveBattleRoom) => {
    const merged = mergeLiveBattleRooms(activeRoomRef.current, incoming);
    activeRoomRef.current = merged;
    setRoom(merged);
    const other = myRoleRef.current === 'host' ? merged.guest : merged.host;
    if (other) {
      opponentSnapshotRef.current = other;
      setOpponentSnapshot(other);
    }

    if (
      merged.rematch?.hostReady &&
      merged.rematch?.guestReady &&
      merged.rematch.nextRoomCode &&
      merged.rematch.nextSeed &&
      merged.rematch.nextSkill &&
      merged.guest &&
      !other?.isBot
    ) {
      startPeerRematch(merged);
      return;
    }

    if ((merged.status === 'active' || merged.status === 'finished') && merged.guest) {
      setPhase((prev) => {
        if (prev === 'waiting-code' || prev === 'matching-random') {
          clearRandomTimer();
          dequeueRandomEntry(merged.code);
          const built = buildLiveBattlePacket(merged.skill, bank, merged.seed);
          setPacket(built);
          setCurrentIndex(0);
          setSelectedOption(null);
          setPlayerAnswers([]);
          setPlayerQuestionMs([]);
          setForceRevealResults(false);
          recordedRoomRef.current = null;
          const now = Date.now();
          battleStartRef.current = now;
          questionStartRef.current = now;
          setElapsedMs(0);
          playSound('start');
          return 'battle';
        }
        return prev;
      });
    }
  };
  applyIncomingRoomRef.current = applyIncomingRoom;

  // Cross-tab & Realtime live sync for room code sharing and random queue pairing
  useEffect(() => {
    const unsubscribe = subscribeToBattleEvents((event) => {
      if (event.type !== 'room-updated') return;
      if (event.room.code !== activeRoomCodeRef.current) return;
      applyIncomingRoomRef.current(event.room);
    });
    return unsubscribe;
  }, []);

  // Cloud fallback polling so mobile WebSocket hiccups or simultaneous random searches never stall.
  useEffect(() => {
    if (!isSupabaseConfigured || !room?.code) return;
    if (phase === 'lobby') return;
    if (phase === 'results' && opponentSnapshot?.isBot) return;
    if (phase === 'battle' && opponentSnapshot?.isBot) return;

    const code = room.code;
    const poll = async () => {
      const latest = await fetchLiveBattleRoomFromCloud(code, true);
      if (activeRoomCodeRef.current !== code) return;
      if (latest) {
        applyIncomingRoomRef.current(latest);
        if (latest.status === 'active' && latest.guest) {
          return;
        }
      }

      if (phase === 'matching-random' && !latest?.guest) {
        const candidate = await findRandomBattleRoomInCloud(selectedSkill, playerId);
        if (
          candidate &&
          candidate.code !== code &&
          candidate.status === 'waiting' &&
          !candidate.guest &&
          activeRoomCodeRef.current === code &&
          // Deterministic tie-break so two simultaneous searchers don't cross-join each other.
          code > candidate.code
        ) {
          clearRandomTimer();
          dequeueRandomEntry(code);
          deleteLiveBattleRoom(code);
          enterBattleAsGuest(candidate);
        }
      }
    };

    const intervalId = window.setInterval(() => {
      void poll();
    }, 1800);
    return () => window.clearInterval(intervalId);
  }, [phase, room?.code, selectedSkill, playerId, opponentSnapshot?.finished, opponentSnapshot?.isBot]);

  // Live stopwatch timer during battle
  useEffect(() => {
    if (phase !== 'battle') return;
    const interval = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - battleStartRef.current));
    }, 250);
    return () => window.clearInterval(interval);
  }, [phase]);

  const startSimulatedOpponent = (
    activePacket: BattlePacket,
    targetRoom: LiveBattleRoom,
    opponent: { id: string; name: string },
  ) => {
    clearBotTimers();
    const plan = buildSimulatedOpponentPlan(activePacket.questions, targetRoom.seed);
    let cumulativeDelay = 0;
    let answered = 0;
    let correct = 0;
    const answers: Array<-1 | 0 | 1 | 2 | 3> = [];

    plan.forEach((step, idx) => {
      cumulativeDelay += step.delayMs;
      const delaySnapshot = cumulativeDelay;
      const timerId = window.setTimeout(() => {
        answered += 1;
        if (step.isCorrect) correct += 1;
        answers.push(step.selectedIndex);
        const snap: BattlePlayerSnapshot = {
          id: opponent.id,
          name: opponent.name,
          isBot: true,
          answeredCount: answered,
          correctCount: correct,
          totalMs: delaySnapshot,
          answers: [...answers],
          finished: idx === plan.length - 1,
          updatedAt: Date.now(),
        };
        setOpponentSnapshot(snap);
      }, cumulativeDelay);
      botTimersRef.current.push(timerId);
    });
  };

  const launchBattleWithBot = (activeRoom: LiveBattleRoom) => {
    clearRandomTimer();
    setAiPromptVisible(false);
    dequeueRandomEntry(activeRoom.code);
    const rival = pickRandomOpponent(accessIds, playerId);
    const botSnap = makeSnapshot(rival.id, `${rival.name} (AI)`, true);
    const updatedRoom: LiveBattleRoom = {
      ...activeRoom,
      status: 'active',
      startedAt: Date.now(),
      guest: botSnap,
    };
    saveLiveBattleRoom(updatedRoom);

    const built = buildLiveBattlePacket(updatedRoom.skill, bank, updatedRoom.seed);
    setRoom(updatedRoom);
    setMyRole('host');
    setOpponentSnapshot(botSnap);
    setPacket(built);
    setCurrentIndex(0);
    setSelectedOption(null);
    setPlayerAnswers([]);
    setPlayerQuestionMs([]);
    setForceRevealResults(false);
    recordedRoomRef.current = null;
    const now = Date.now();
    battleStartRef.current = now;
    questionStartRef.current = now;
    setElapsedMs(0);
    setPhase('battle');
    playSound('start');
    startSimulatedOpponent(built, updatedRoom, rival);
  };

  const handleCreateCodeRoom = (overrideSkill?: BattleSkill | React.MouseEvent) => {
    const skill: BattleSkill = typeof overrideSkill === 'string' ? overrideSkill : selectedSkill;
    playSound('click');
    setLobbyError(null);
    setCopyStatus('idle');
    const code = generateBattleCode();
    const seed = createSeedNumber();
    const built = buildLiveBattlePacket(skill, bank, seed);
    if (built.questions.length < BATTLE_QUESTION_COUNT) {
      setLobbyError(`Need at least ${BATTLE_QUESTION_COUNT} ${battleSkillLabel(skill)} MCQ questions to start a battle.`);
      return;
    }
    const newRoom: LiveBattleRoom = {
      code,
      mode: 'code',
      skill,
      seed,
      status: 'waiting',
      createdAt: Date.now(),
      host: makeSnapshot(playerId, playerName),
    };
    saveLiveBattleRoom(newRoom, { isCreate: true });
    setSelectedSkill(skill);
    setRoom(newRoom);
    setMyRole('host');
    setOpponentSnapshot(null);
    setPacket(built);
    setPhase('waiting-code');
  };

  const enterBattleAsGuest = (found: LiveBattleRoom) => {
    const built = buildLiveBattlePacket(found.skill, bank, found.seed);
    if (built.questions.length < BATTLE_QUESTION_COUNT) {
      setLobbyError(`Not enough ${battleSkillLabel(found.skill)} questions are available.`);
      return;
    }

    if (room && room.status === 'waiting' && room.code !== found.code) {
      dequeueRandomEntry(room.code);
      deleteLiveBattleRoom(room.code);
    }

    const guestSnap = makeSnapshot(playerId, playerName);
    const activeRoom: LiveBattleRoom = {
      ...found,
      status: 'active',
      startedAt: Date.now(),
      guest: guestSnap,
    };
    saveLiveBattleRoom(activeRoom);
    dequeueRandomEntry(activeRoom.code);

    setSelectedSkill(activeRoom.skill);
    setRoom(activeRoom);
    setMyRole('guest');
    setOpponentSnapshot(activeRoom.host);
    setPacket(built);
    setCurrentIndex(0);
    setSelectedOption(null);
    setPlayerAnswers([]);
    setPlayerQuestionMs([]);
    setForceRevealResults(false);
    recordedRoomRef.current = null;
    const now = Date.now();
    battleStartRef.current = now;
    questionStartRef.current = now;
    setElapsedMs(0);
    setPhase('battle');
    playSound('start');
  };

  const applyJoinFoundRoom = (code: string, found: LiveBattleRoom | null) => {
    if (!found) {
      setLobbyError(`No active battle room found for code "${code}". Check the code or ask your friend to create a new room.`);
      return;
    }
    if (found.status !== 'waiting') {
      setLobbyError(`Room "${code}" is already in progress or finished.`);
      return;
    }
    if (found.host.id === playerId) {
      setLobbyError('You created this room. Share the code with another student, or click Play Random Opponent Now.');
      return;
    }
    enterBattleAsGuest(found);
  };

  const handleJoinByCode = (event: React.FormEvent) => {
    event.preventDefault();
    playSound('click');
    setLobbyError(null);
    const code = normalizeBattleCode(joinCodeInput);
    if (!code) {
      setLobbyError('Enter a valid battle code (for example, LL-4K9M).');
      return;
    }
    const localFound = getLiveBattleRoom(code);
    if (!isSupabaseConfigured) {
      applyJoinFoundRoom(code, localFound);
      return;
    }
    void fetchLiveBattleRoomFromCloud(code, true).then((cloudFound) => {
      applyJoinFoundRoom(code, cloudFound);
    });
  };

  const queueForRandomOpponent = (overrideSkill?: BattleSkill) => {
    const skill: BattleSkill = typeof overrideSkill === 'string' ? overrideSkill : selectedSkill;
    // Queue ourselves briefly so a second live tab or online peer can pair; otherwise match a random student
    const code = generateBattleCode();
    const seed = createSeedNumber();
    const built = buildLiveBattlePacket(skill, bank, seed);
    if (built.questions.length < BATTLE_QUESTION_COUNT) {
      setLobbyError(`Need at least ${BATTLE_QUESTION_COUNT} ${battleSkillLabel(skill)} MCQ questions to start a battle.`);
      return;
    }

    const queuedRoom: LiveBattleRoom = {
      code,
      mode: 'random',
      skill,
      seed,
      status: 'waiting',
      createdAt: Date.now(),
      host: makeSnapshot(playerId, playerName),
    };
    saveLiveBattleRoom(queuedRoom, { isCreate: true });
    saveRandomQueue([
      ...loadRandomQueue().filter((e) => e.studentId !== playerId),
      {
        roomCode: code,
        studentId: playerId,
        studentName: playerName,
        skill,
        createdAt: Date.now(),
      },
    ]);

    setSelectedSkill(skill);
    setRoom(queuedRoom);
    setMyRole('host');
    setOpponentSnapshot(null);
    setPacket(built);
    setAiPromptVisible(false);
    setPhase('matching-random');

    // Give a real player time to join; if none is found, ask before starting vs AI
    randomTimerRef.current = window.setTimeout(() => {
      const latest = activeRoomRef.current?.code === code ? activeRoomRef.current : getLiveBattleRoom(code);
      if (latest && latest.status === 'active' && latest.guest) {
        return;
      }
      setAiPromptVisible(true);
    }, 2800);
  };

  const handleGoRandom = (overrideSkill?: BattleSkill | React.MouseEvent) => {
    const skill: BattleSkill = typeof overrideSkill === 'string' ? overrideSkill : selectedSkill;
    playSound('click');
    setLobbyError(null);
    clearRandomTimer();
    setSelectedSkill(skill);

    // Check if another student tab is currently queued on the same skill
    const queue = loadRandomQueue();
    const matchEntry = queue.find(
      (entry) => entry.skill === skill && entry.studentId !== playerId,
    );
    if (matchEntry) {
      const targetRoom = getLiveBattleRoom(matchEntry.roomCode);
      if (targetRoom && targetRoom.status === 'waiting') {
        enterBattleAsGuest(targetRoom);
        return;
      }
      dequeueRandomEntry(matchEntry.roomCode);
    }

    if (!isSupabaseConfigured) {
      queueForRandomOpponent(skill);
      return;
    }

    void findRandomBattleRoomInCloud(skill, playerId).then((cloudRoom) => {
      if (cloudRoom && cloudRoom.status === 'waiting') {
        enterBattleAsGuest(cloudRoom);
      } else {
        queueForRandomOpponent(skill);
      }
    });
  };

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

  const handleCancelWaiting = () => {
    playSound('click');
    clearRandomTimer();
    clearBotTimers();
    if (room) {
      dequeueRandomEntry(room.code);
      if (room.status === 'waiting') {
        deleteLiveBattleRoom(room.code);
      }
    }
    setRoom(null);
    setPacket(null);
    setOpponentSnapshot(null);
    setAiPromptVisible(false);
    setPhase('lobby');
  };

  const handleConfirmAnswer = () => {
    if (!packet || !room || selectedOption === null) return;
    const question = packet.questions[currentIndex];
    if (!question) return;

    const spentMs = Math.max(200, Date.now() - questionStartRef.current);
    const nextAnswers = [...playerAnswers, selectedOption];
    const nextTimes = [...playerQuestionMs, spentMs];
    const correctSoFar = nextAnswers.reduce<number>(
      (sum, ans, idx) => sum + (ans === packet.questions[idx]?.correctIndex ? 1 : 0),
      0,
    );
    const totalMsSoFar = nextTimes.reduce((sum, t) => sum + t, 0);
    const isLast = currentIndex >= packet.questions.length - 1;

    setPlayerAnswers(nextAnswers);
    setPlayerQuestionMs(nextTimes);
    setSelectedOption(null);

    const updatedSelf: BattlePlayerSnapshot = {
      id: playerId,
      name: playerName,
      answeredCount: nextAnswers.length,
      correctCount: correctSoFar,
      totalMs: totalMsSoFar,
      answers: nextAnswers,
      finished: isLast,
      updatedAt: Date.now(),
    };

    const latestBase = activeRoomRef.current?.code === room.code ? activeRoomRef.current : room;
    const latestOpp = opponentSnapshotRef.current;
    const nextRoom: LiveBattleRoom = {
      ...latestBase,
      status: isLast && latestOpp?.finished ? 'finished' : latestBase.status,
      ...(myRole === 'host'
        ? { host: updatedSelf, ...(latestOpp ? { guest: latestOpp } : {}) }
        : { guest: updatedSelf, ...(latestOpp ? { host: latestOpp } : {}) }),
    };
    const mergedRoom = mergeLiveBattleRooms(getLiveBattleRoom(nextRoom.code), nextRoom);
    activeRoomRef.current = mergedRoom;
    setRoom(mergedRoom);
    saveLiveBattleRoom(mergedRoom);

    if (isLast) {
      playSound('success');
      setRematchSkill(mergedRoom.skill);
      setElapsedMs(totalMsSoFar);
      setPhase('results');
    } else {
      playSound('click');
      questionStartRef.current = Date.now();
      setCurrentIndex((prev) => prev + 1);
    }
  };

  // Support pressing Enter after selecting an MCQ option
  useEffect(() => {
    if (phase !== 'battle' || selectedOption === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      event.preventDefault();
      handleConfirmAnswer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const playerSummary = useMemo(() => {
    if (!packet) return { score: 0, totalMs: 0 };
    const score = playerAnswers.reduce<number>(
      (sum, ans, idx) => sum + (ans === packet.questions[idx]?.correctIndex ? 1 : 0),
      0,
    );
    const totalMs = playerQuestionMs.reduce((sum, t) => sum + t, 0);
    return { score, totalMs };
  }, [packet, playerAnswers, playerQuestionMs]);

  const opponentFinished = Boolean(opponentSnapshot?.finished);
  const resultsReady = opponentFinished || forceRevealResults;

  const outcome = useMemo(() => {
    if (!opponentSnapshot || !resultsReady) return null;
    return determineBattleOutcome(
      playerSummary.score,
      opponentSnapshot.correctCount,
      playerSummary.totalMs,
      opponentSnapshot.totalMs,
    );
  }, [opponentSnapshot, playerSummary, resultsReady]);

  // Persist completed battle once opponent finishes
  useEffect(() => {
    if (phase !== 'results' || !room || !packet || !opponentSnapshot || !opponentFinished) return;
    if (recordedRoomRef.current === room.code) return;
    recordedRoomRef.current = room.code;

    const record: LiveBattleRecord = {
      id: `btl-${room.code}-${playerId}-${Date.now()}`,
      roomCode: room.code,
      mode: room.mode,
      skill: room.skill,
      studentId: session.accessId,
      studentName: playerName,
      opponentId: opponentSnapshot.id,
      opponentName: opponentSnapshot.name,
      opponentIsLivePeer: !opponentSnapshot.isBot,
      playerScore: playerSummary.score,
      opponentScore: opponentSnapshot.correctCount,
      totalQuestions: packet.questions.length,
      playerTotalMs: playerSummary.totalMs,
      opponentTotalMs: opponentSnapshot.totalMs,
      outcome: determineBattleOutcome(
        playerSummary.score,
        opponentSnapshot.correctCount,
        playerSummary.totalMs,
        opponentSnapshot.totalMs,
      ),
      completedAt: new Date().toISOString(),
    };
    onRecordBattle(record);
  }, [
    phase,
    room,
    packet,
    opponentSnapshot,
    opponentFinished,
    playerId,
    playerName,
    playerSummary,
    session.accessId,
    onRecordBattle,
  ]);

  const myHistory = useMemo(
    () => battleHistory.filter((item) => !item.studentId || item.studentId === session.accessId),
    [battleHistory, session.accessId],
  );

  const historyStats = useMemo(() => {
    let wins = 0;
    let losses = 0;
    let ties = 0;
    for (const b of myHistory) {
      const effective = b.playerScore === b.opponentScore ? 'draw' : b.outcome;
      if (effective === 'win') wins += 1;
      else if (effective === 'loss') losses += 1;
      else ties += 1;
    }
    return { total: myHistory.length, wins, losses, ties };
  }, [myHistory]);

  const handleReturnToLobby = () => {
    playSound('click');
    clearBotTimers();
    clearRandomTimer();
    setRoom(null);
    setPacket(null);
    setOpponentSnapshot(null);
    setPlayerAnswers([]);
    setPlayerQuestionMs([]);
    setCurrentIndex(0);
    setSelectedOption(null);
    setForceRevealResults(false);
    launchedRematchCodeRef.current = null;
    setPhase('lobby');
  };

  const handleRematch = (overrideSkill?: BattleSkill | React.MouseEvent) => {
    const skill: BattleSkill = typeof overrideSkill === 'string' ? overrideSkill : rematchSkill;
    playSound('click');
    clearBotTimers();
    clearRandomTimer();
    setLobbyError(null);
    setSelectedSkill(skill);

    if (opponentSnapshot?.isBot) {
      const seed = createSeedNumber();
      const built = buildLiveBattlePacket(skill, bank, seed);
      if (built.questions.length < BATTLE_QUESTION_COUNT) {
        setLobbyError(`Need at least ${BATTLE_QUESTION_COUNT} ${battleSkillLabel(skill)} MCQ questions to start a rematch.`);
        return;
      }
      const freshRoom: LiveBattleRoom = {
        code: generateBattleCode(),
        mode: room?.mode ?? 'random',
        skill,
        seed,
        status: 'waiting',
        createdAt: Date.now(),
        host: makeSnapshot(playerId, playerName),
      };
      launchBattleWithBot(freshRoom);
      return;
    }

    if (room && room.guest) {
      const built = buildLiveBattlePacket(skill, bank, createSeedNumber());
      if (built.questions.length < BATTLE_QUESTION_COUNT) {
        setLobbyError(`Need at least ${BATTLE_QUESTION_COUNT} ${battleSkillLabel(skill)} MCQ questions to start a rematch.`);
        return;
      }
      const latestBase = mergeLiveBattleRooms(getLiveBattleRoom(room.code), room);
      const prevRematch = latestBase.rematch?.declinedBy ? undefined : latestBase.rematch;
      const requestedNow = Date.now();
      const nextRematch = {
        ...prevRematch,
        ...(myRole === 'host'
          ? { hostReady: true, hostSkill: skill }
          : { guestReady: true, guestSkill: skill }),
        requestedBy: prevRematch?.requestedBy ?? myRole,
        requestedAt: requestedNow,
        nextRoomCode: prevRematch?.nextRoomCode ?? generateBattleCode(),
        nextSeed: prevRematch?.nextSeed ?? createSeedNumber(),
        nextSkill: prevRematch?.nextSkill ?? skill,
      };
      const updatedRoom: LiveBattleRoom = {
        ...latestBase,
        rematch: nextRematch,
      };
      activeRoomRef.current = updatedRoom;
      setRoom(updatedRoom);
      saveLiveBattleRoom(updatedRoom);

      if (updatedRoom.rematch?.hostReady && updatedRoom.rematch?.guestReady) {
        startPeerRematch(updatedRoom);
      }
      return;
    }

    if (room?.mode === 'code') {
      handleCreateCodeRoom(skill);
      return;
    }

    handleGoRandom(skill);
  };

  const handleAcceptRematch = () => {
    if (!room || !room.guest || !room.rematch) return;
    const requestedSkill =
      room.rematch.nextSkill ??
      (myRole === 'host' ? room.rematch.guestSkill : room.rematch.hostSkill) ??
      room.skill;
    handleRematch(requestedSkill);
  };

  const handleDeclineRematch = () => {
    if (!room) return;
    playSound('click');
    const latestBase = mergeLiveBattleRooms(getLiveBattleRoom(room.code), room);
    const updatedRoom: LiveBattleRoom = {
      ...latestBase,
      rematch: {
        declinedBy: myRole,
        requestedAt: Date.now(),
      },
    };
    activeRoomRef.current = updatedRoom;
    setRoom(updatedRoom);
    saveLiveBattleRoom(updatedRoom);
  };

  const handleCancelRematch = () => {
    if (!room) return;
    playSound('click');
    const latestBase = mergeLiveBattleRooms(getLiveBattleRoom(room.code), room);
    const updatedRoom: LiveBattleRoom = {
      ...latestBase,
      rematch: {
        requestedAt: Date.now(),
      },
    };
    activeRoomRef.current = updatedRoom;
    setRoom(updatedRoom);
    saveLiveBattleRoom(updatedRoom);
  };

  const renderHubHeader = () => (
    <div className="section-heading-row">
      <div>
        <div className="battle-eyebrow-row">
          <span className="status-tag status-tag-passed">
            {selectedSkill === 'speaking' && speakingMode !== 'menu' ? (
              <>
                <SpeakingIcon size={13} />{' '}
                {speakingMode === 'speed-game'
                  ? 'Speed Pronunciation'
                  : speakingMode === 'roleplay'
                    ? 'Role Play'
                    : speakingMode === 'debates'
                      ? 'Debates'
                      : 'Group Discussions'}
              </>
            ) : (
              <>
                <BattleIcon size={13} /> Live Battle
              </>
            )}
          </span>
          <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
            {selectedSkill === 'speaking'
              ? 'Speed Pronunciation game, Role Play, Debates & 2v2 / 3v3 GD'
              : '7 skills · 5 MCQ duels · Reading: 1 paragraph only'}
          </span>
        </div>
        <h1 id="live-battle-heading" className="page-title">
          Live Battle Practice
        </h1>
        <p className="muted-copy">
          Pick any of the 7 skills. Under Speaking, play the Speed Pronunciation high-score game or launch Role Play, Debates, and 2v2 / 3v3 Group Discussions.
        </p>
      </div>
      <button type="button" className="btn btn-secondary" onClick={onBackToHome}>
        Back to Home
      </button>
    </div>
  );

  if (phase === 'lobby' && selectedSkill === 'speaking' && speakingMode === 'speed-game') {
    return (
      <section className="live-battle-view" aria-labelledby="live-battle-heading">
        {renderHubHeader()}
        <SpeedPronunciationGame
          session={session}
          onRecordSession={onRecordArenaSession}
          onBack={() => {
            playSound('click');
            setArenaInSession(false);
            setSpeakingMode('menu');
          }}
        />
      </section>
    );
  }

  if (phase === 'lobby' && selectedSkill === 'speaking' && speakingMode === 'roleplay') {
    return (
      <section className="live-battle-view" aria-labelledby="live-battle-heading">
        {!arenaInSession && renderHubHeader()}
        {!arenaInSession && (
          <div className="row-wrap" style={{ marginBottom: '4px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                setArenaInSession(false);
                setSpeakingMode('menu');
              }}
            >
              Back to Speaking Modes
            </button>
          </div>
        )}
        <RolePlayStudio
          session={session}
          onRecordSession={onRecordArenaSession}
          onPhaseChange={setArenaInSession}
          onBackToHome={() => {
            setArenaInSession(false);
            setSpeakingMode('menu');
          }}
        />
      </section>
    );
  }

  if (phase === 'lobby' && selectedSkill === 'speaking' && speakingMode === 'debates') {
    return (
      <section className="live-battle-view" aria-labelledby="live-battle-heading">
        {!arenaInSession && renderHubHeader()}
        {!arenaInSession && (
          <div className="row-wrap" style={{ marginBottom: '4px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                setArenaInSession(false);
                setSpeakingMode('menu');
              }}
            >
              Back to Speaking Modes
            </button>
          </div>
        )}
        <DebateStudio
          session={session}
          onRecordSession={onRecordArenaSession}
          onPhaseChange={setArenaInSession}
          onBackToHome={() => {
            setArenaInSession(false);
            setSpeakingMode('menu');
          }}
        />
      </section>
    );
  }

  if (phase === 'lobby' && selectedSkill === 'speaking' && speakingMode === 'gd') {
    return (
      <section className="live-battle-view" aria-labelledby="live-battle-heading">
        {renderHubHeader()}
        <GroupDiscussionStudio
          session={session}
          onRecordSession={onRecordArenaSession}
          onBack={() => {
            playSound('click');
            setArenaInSession(false);
            setSpeakingMode('menu');
          }}
        />
      </section>
    );
  }

  if (phase === 'lobby') {
    return (
      <section className="live-battle-view" aria-labelledby="live-battle-heading">
        {renderHubHeader()}

        {/* All 7 skills divided side-by-side like Home: English Communication Skills + Life Skills */}
        <div className="panel-card battle-skill-panel">
          <div className="battle-step-header">
            <span className="battle-step-pill">1</span>
            <h2>Select Battle Skill</h2>
          </div>
          <div className="home-skills-split" role="radiogroup" aria-label="Battle skill selection">
            <div className="stack-sm">
              <div className="row-between" style={{ gap: '8px', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.96rem' }}>English Communication Skills</strong>
                <span className="meta-label">6 Skills</span>
              </div>
              <div className="skills-grid skills-grid-pairs">
                {(['vocabulary', 'grammar', 'listening', 'speaking', 'reading', 'writing'] as const).map((skill) => {
                  const active = selectedSkill === skill;
                  const eligibleCount =
                    skill === 'reading'
                      ? 5
                      : skill === 'writing' || skill === 'speaking'
                        ? 6
                        : bank.filter((q) => q.skill === skill).length;
                  return (
                    <button
                      key={skill}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`battle-skill-card${active ? ' is-selected' : ''}`}
                      onClick={() => {
                        playSound('select');
                        setSelectedSkill(skill);
                        setSpeakingMode('menu');
                        setArenaInSession(false);
                        setLobbyError(null);
                      }}
                    >
                      <div className="battle-skill-card-top">
                        <span className="battle-skill-icon">
                          <SkillIcon skill={skill} size={20} />
                        </span>
                        <span className="battle-format-badge">
                          {skill === 'reading'
                            ? '1 Para · 5 MCQs'
                            : skill === 'speaking'
                              ? '4 Modes'
                              : '5 MCQs'}
                        </span>
                      </div>
                      <strong>{battleSkillLabel(skill)}</strong>
                      <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                        {battleSkillBlurb(skill)}
                      </span>
                      {skill !== 'reading' && skill !== 'speaking' && (
                        <span className="battle-pool-meta">{eligibleCount} MCQs in bank</span>
                      )}
                      {skill === 'speaking' && (
                        <span className="battle-pool-meta">Game · Role Play · Debates · GD</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="stack-sm">
              <div className="row-between" style={{ gap: '8px', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.96rem' }}>Life Skills</strong>
                <span className="meta-label">3 Categories · 9 Sections</span>
              </div>
              <div className="home-life-skills-stack">
                {LIFE_SKILL_CATEGORIES.map((cat) => {
                  const active = selectedSkill === 'life-skills' && selectedLifeCategory === cat.id;
                  const catSections = getLifeSkillSectionsByCategory(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={`Life Skills: ${cat.label}`}
                      className={`battle-skill-card${active ? ' is-selected' : ''}`}
                      onClick={() => {
                        playSound('select');
                        setSelectedLifeCategory(cat.id);
                        setSelectedSkill('life-skills');
                        setSpeakingMode('menu');
                        setArenaInSession(false);
                        setLobbyError(null);
                      }}
                    >
                      <div className="battle-skill-card-top">
                        <span className="battle-skill-icon">
                          <LifeSkillCategoryIcon category={cat.id} size={20} />
                        </span>
                        <span className="battle-format-badge">5 MCQs</span>
                      </div>
                      <strong>{cat.label}</strong>
                      <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
                        {catSections.map((s) => s.label).join(' · ')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {lobbyError && (
          <div className="status-banner status-banner-warn" role="alert">
            {lobbyError}
          </div>
        )}

        {/* Speaking sub-modes OR standard MCQ matchmaking */}
        {selectedSkill === 'speaking' ? (
          <div className="panel-card stack-md" aria-label="Speaking battle modes">
            <div className="battle-step-header">
              <span className="battle-step-pill is-lime">2</span>
              <h2>Choose a Speaking Mode</h2>
            </div>
            <div className="skills-grid">
              <article className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <SpeakingIcon size={18} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.06rem', margin: 0 }}>Speed Pronunciation</h3>
                      <span className="skill-format-tag">High-Score Word Blitz</span>
                    </div>
                  </div>
                </div>
                <p className="muted-copy" style={{ fontSize: '0.85rem', margin: 0 }}>
                  Quickly pronounce words flashing on screen to build streak multipliers and set a new high score.
                </p>
                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('select');
                      setArenaInSession(false);
                      setSpeakingMode('speed-game');
                    }}
                  >
                    Play Speed Pronunciation
                  </button>
                </div>
              </article>

              <article className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <SpeakingIcon size={18} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.06rem', margin: 0 }}>Role Play</h3>
                      <span className="skill-format-tag">Paired Booths · AI or Peer</span>
                    </div>
                  </div>
                </div>
                <p className="muted-copy" style={{ fontSize: '0.85rem', margin: 0 }}>
                  Sanako-style paired dialogue booths. Match by room code, Go Random, or practice with an AI partner.
                </p>
                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('select');
                      setArenaInSession(false);
                      setSpeakingMode('roleplay');
                    }}
                  >
                    Open Role Play
                  </button>
                </div>
              </article>

              <article className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <TrophyIcon size={18} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.06rem', margin: 0 }}>Debates</h3>
                      <span className="skill-format-tag">For vs Against · Timed</span>
                    </div>
                  </div>
                </div>
                <p className="muted-copy" style={{ fontSize: '0.85rem', margin: 0 }}>
                  Timed For vs Against rounds with discourse marker tracking. Match by code, Go Random, or face AI.
                </p>
                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('select');
                      setArenaInSession(false);
                      setSpeakingMode('debates');
                    }}
                  >
                    Open Debates
                  </button>
                </div>
              </article>

              <article className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <SpeakingIcon size={18} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.06rem', margin: 0 }}>Group Discussions</h3>
                      <span className="skill-format-tag">2v2 / 3v3 Groups</span>
                    </div>
                  </div>
                </div>
                <p className="muted-copy" style={{ fontSize: '0.85rem', margin: 0 }}>
                  Structured 2v2 (4 students) or 3v3 (6 students) team discussions with room codes and AI seat fill.
                </p>
                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('select');
                      setArenaInSession(false);
                      setSpeakingMode('gd');
                    }}
                  >
                    Open Group Discussions
                  </button>
                </div>
              </article>
            </div>
          </div>
        ) : (
        <div className="battle-mode-grid">
          <div className="panel-card battle-mode-card">
            <div className="battle-step-header">
              <span className="battle-step-pill">2A</span>
              <h2>Share Room Code</h2>
            </div>
            <p className="muted-copy">
              Create a private {battleSkillLabel(selectedSkill)} room to get a shareable code, or enter a friend’s code to battle live across tabs.
            </p>
            <div className="battle-code-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreateCodeRoom}
              >
                <BattleIcon size={15} /> Create Battle Code
              </button>
            </div>
            <form className="battle-join-form" onSubmit={handleJoinByCode}>
              <label htmlFor="battle-join-code-input" className="visually-hidden">
                Enter battle room code
              </label>
              <input
                id="battle-join-code-input"
                type="text"
                className="text-input battle-code-input"
                placeholder="Enter code (e.g. LL-4K9M)"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                maxLength={10}
              />
              <button type="submit" className="btn btn-secondary">
                Join Battle
              </button>
            </form>
          </div>

          <div className="panel-card battle-mode-card is-highlight">
            <div className="battle-step-header">
              <span className="battle-step-pill is-lime">2B</span>
              <h2>Go Random</h2>
            </div>
            <p className="muted-copy">
              Queue up for an instant {battleSkillLabel(selectedSkill)} duel against another student. Same 5 MCQs
              {selectedSkill === 'reading' ? ' on 1 paragraph' : ''} - highest score wins, equal scores end in a tie.
            </p>
            <div className="battle-code-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleGoRandom}
              >
                <TrophyIcon size={15} /> Find Random Opponent
              </button>
            </div>
          </div>
        </div>
        )}

        {/* Recent battle history */}
        <div className="panel-card battle-history-panel">
          <div className="battle-history-header">
            <div>
              <h2>Your Battle Record</h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                Recent Live Battle results saved for {playerName}.
              </p>
            </div>
            <div className="battle-stat-pills">
              <span className="status-tag status-tag-passed">{historyStats.wins}W</span>
              <span className="status-tag status-tag-blocked">{historyStats.losses}L</span>
              <span className="status-tag">{historyStats.ties}T</span>
            </div>
          </div>
          {myHistory.length === 0 ? (
            <p className="muted-copy" style={{ fontSize: '0.9rem' }}>
              No battles completed yet. Pick a skill above and start your first duel!
            </p>
          ) : (
            <div className="battle-history-list">
              {myHistory.slice(0, 6).map((item) => {
                const effectiveOutcome =
                  item.playerScore === item.opponentScore ? 'draw' : item.outcome;
                return (
                <div key={item.id} className="battle-history-row">
                  <div className="battle-history-main">
                    <span
                      className={`status-tag ${
                        effectiveOutcome === 'win'
                          ? 'status-tag-passed'
                          : effectiveOutcome === 'loss'
                            ? 'status-tag-blocked'
                            : ''
                      }`}
                    >
                      {effectiveOutcome === 'win' ? 'Victory' : effectiveOutcome === 'loss' ? 'Defeat' : 'Tie'}
                    </span>
                    <strong>{battleSkillLabel(item.skill)}</strong>
                    <span className="muted-copy">vs {item.opponentName}</span>
                  </div>
                  <div className="battle-history-meta">
                    <span className="battle-score-chip">
                      {item.playerScore}/{item.totalQuestions} — {item.opponentScore}/{item.totalQuestions}
                    </span>
                    <span className="muted-copy">{formatClock(item.playerTotalMs)}</span>
                    <span className="battle-mini-code">{item.roomCode}</span>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    );
  }

  if (phase === 'waiting-code' && room) {
    return (
      <section className="live-battle-view" aria-live="polite">
        <div className="panel-card battle-waiting-card">
          <span className="status-tag status-tag-passed">
            {battleSkillLabel(room.skill)} · {room.skill === 'reading' ? '1 Paragraph + 5 MCQs' : '5 MCQs'}
          </span>
          <h1>Share This Battle Code</h1>
          <p className="muted-copy" style={{ maxWidth: '46ch' }}>
            Send this code to another student so they can join your exact {battleSkillLabel(room.skill)} battle. The duel begins automatically the moment they join.
          </p>

          <div className="battle-share-code-box" data-testid="battle-room-code">
            {room.code}
          </div>

          <div className="battle-waiting-actions">
            <button type="button" className="btn btn-primary" onClick={handleCopyCode}>
              <CopyIcon size={15} />
              <span>
                {copyStatus === 'copied' ? 'Code Copied!' : copyStatus === 'failed' ? 'Copy Manually' : 'Copy Code'}
              </span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => launchBattleWithBot(room)}
            >
              Compete Against AI Instead
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleCancelWaiting}>
              Cancel Room
            </button>
          </div>

          <div className="battle-radar-status">
            <span className="battle-pulse-dot" aria-hidden="true" />
            <span>Waiting for opponent to join {room.code}...</span>
          </div>

          <div
            style={{
              width: '100%',
              paddingTop: '16px',
              marginTop: '4px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              textAlign: 'left',
            }}
          >
            <label
              htmlFor="battle-waiting-join-code-input"
              className="muted-copy"
              style={{ fontSize: '0.84rem', fontWeight: 600, textAlign: 'center' }}
            >
              Have a friend&apos;s code? Join their room instead
            </label>
            <form
              className="battle-join-form"
              style={{ justifyContent: 'center' }}
              onSubmit={handleJoinByCode}
            >
              <input
                id="battle-waiting-join-code-input"
                type="text"
                className="text-input battle-code-input"
                placeholder="Enter code (e.g. LL-4K9M)"
                value={joinCodeInput}
                onChange={(e) => {
                  setLobbyError(null);
                  setJoinCodeInput(e.target.value.toUpperCase());
                }}
                maxLength={10}
              />
              <button type="submit" className="btn btn-secondary">
                Join Room
              </button>
            </form>
            {lobbyError && (
              <p role="alert" className="alert-inline-error" style={{ textAlign: 'center' }}>
                {lobbyError}
              </p>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (phase === 'matching-random' && room) {
    return (
      <section className="live-battle-view" aria-live="polite">
        <div className="panel-card battle-waiting-card">
          <span className="status-tag status-tag-passed">
            Random Match · {battleSkillLabel(room.skill)}
          </span>
          <h1>{aiPromptVisible ? 'No Live Player Found' : 'Finding an Opponent...'}</h1>
          <p className="muted-copy battle-waiting-sub">
            {aiPromptVisible
              ? `No other student is currently waiting for a ${battleSkillLabel(room.skill)} battle. Would you like to compete against an AI opponent instead?`
              : `Matching you with another student for a 5-MCQ ${battleSkillLabel(room.skill)} battle${room.skill === 'reading' ? ' on 1 paragraph' : ''}.`}
          </p>

          {aiPromptVisible ? (
            <div className="battle-ai-prompt-box" role="alert">
              <div className="battle-ai-prompt-copy">
                <strong>Play Against AI Opponent?</strong>
                <span>
                  Same 5 {battleSkillLabel(room.skill)} MCQs
                  {room.skill === 'reading' ? ' on 1 paragraph' : ''}. Results stay hidden until you finish, and you can also keep waiting for a real player to join.
                </span>
              </div>
              <div className="battle-waiting-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => launchBattleWithBot(room)}
                >
                  <BattleIcon size={15} />
                  <span>Compete Against AI</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    playSound('click');
                    setAiPromptVisible(false);
                    clearRandomTimer();
                    randomTimerRef.current = window.setTimeout(() => {
                      const latest = getLiveBattleRoom(room.code);
                      if (latest && latest.status === 'active' && latest.guest) {
                        return;
                      }
                      setAiPromptVisible(true);
                    }, 5000);
                  }}
                >
                  Keep Waiting
                </button>
                <button type="button" className="btn btn-secondary" onClick={handleCancelWaiting}>
                  Cancel Search
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="battle-radar-status">
                <span className="battle-pulse-dot" aria-hidden="true" />
                <span>Searching live student queue...</span>
              </div>
              <div className="battle-waiting-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => launchBattleWithBot(room)}
                >
                  <BattleIcon size={15} />
                  <span>Compete Against AI Now</span>
                </button>
                <button type="button" className="btn btn-secondary" onClick={handleCancelWaiting}>
                  Cancel Search
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    );
  }

  if (phase === 'battle' && room && packet) {
    const currentQuestion = packet.questions[currentIndex];
    const oppAnswered = opponentSnapshot?.answeredCount ?? 0;
    const totalQ = packet.questions.length;

    return (
      <section className="live-battle-view" aria-label="Live battle match">
        {/* Live VS Scoreboard Bar */}
        <div className="panel-card battle-vs-bar">
          <div className="battle-fighter is-you">
            <div className="battle-fighter-top">
              <strong>{playerName}</strong>
              <span className="battle-fighter-tag">You · {playerAnswers.length}/{totalQ}</span>
            </div>
            <div className="battle-progress-track">
              <div
                className="battle-progress-fill is-lime"
                style={{ width: `${(playerAnswers.length / totalQ) * 100}%` }}
              />
            </div>
          </div>

          <div className="battle-center-meta">
            <span className="battle-vs-badge">VS</span>
            <span className="battle-timer-pill">
              <TimerIcon size={14} /> {formatClock(elapsedMs)}
            </span>
            <span className="battle-mini-code">{room.code}</span>
          </div>

          <div className="battle-fighter is-opponent">
            <div className="battle-fighter-top">
              <span className="battle-fighter-tag">
                {oppAnswered}/{totalQ} {opponentSnapshot?.finished ? 'done' : 'answered'}
              </span>
              <strong>{opponentSnapshot?.name ?? 'Opponent'}</strong>
            </div>
            <div className="battle-progress-track">
              <div
                className="battle-progress-fill is-orange"
                style={{ width: `${(oppAnswered / totalQ) * 100}%` }}
              />
            </div>
          </div>
        </div>

        {/* Reading uses strictly 1 paragraph beside/above the 5 MCQs */}
        <div className={`battle-arena-layout${packet.passage ? ' has-passage' : ''}`}>
          {packet.passage && (
            <aside className="panel-card battle-passage-card" aria-label="Reading battle paragraph">
              <div className="battle-passage-head">
                <span className="status-tag">{packet.passage.topic}</span>
                <span className="muted-copy" style={{ fontSize: '0.8rem' }}>1 Paragraph</span>
              </div>
              <h2>{packet.passage.title}</h2>
              <p className="battle-single-paragraph">
                {packet.passage.paragraphs[0]}
              </p>
            </aside>
          )}

          <div className="panel-card battle-question-card">
            <div className="battle-question-head">
              <span className="status-tag status-tag-passed">
                {battleSkillLabel(room.skill)}
              </span>
              <span className="battle-q-counter">
                Question {currentIndex + 1} of {totalQ}
              </span>
            </div>

            {currentQuestion && (
              <>
                <h2 className="battle-question-prompt">{currentQuestion.prompt}</h2>
                <fieldset className="mcq-fieldset battle-mcq-fieldset">
                  <legend className="visually-hidden">Select your answer</legend>
                  {currentQuestion.options.map((opt, idx) => {
                    const optIndex = idx as 0 | 1 | 2 | 3;
                    const checked = selectedOption === optIndex;
                    return (
                      <label
                        key={optIndex}
                        className={`mcq-option-label battle-mcq-option${checked ? ' is-selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name={`battle-q-${currentIndex}`}
                          checked={checked}
                          onChange={() => {
                            playSound('select');
                            setSelectedOption(optIndex);
                          }}
                        />
                        <span className="battle-option-badge">{OPTION_LETTERS[optIndex]}</span>
                        <span className="battle-option-text">{opt}</span>
                      </label>
                    );
                  })}
                </fieldset>

                <div className="battle-question-footer">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleCancelWaiting}
                  >
                    Leave Battle
                  </button>
                  <div className="battle-next-cluster">
                    <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
                      {selectedOption !== null ? 'Press Enter or click Next' : 'Answers reveal after battle'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={selectedOption === null}
                      onClick={handleConfirmAnswer}
                    >
                      {currentIndex >= totalQ - 1 ? 'Finish Battle' : 'Next Question'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  // Results phase (deferred grading revealed only after completion)
  if (phase === 'results' && room && packet) {
    return (
      <section className="live-battle-view" aria-labelledby="battle-results-heading">
        {!resultsReady ? (
          <div className="panel-card battle-waiting-card">
            <span className="status-tag status-tag-passed">Battle Submitted</span>
            <h1 id="battle-results-heading">Waiting for {opponentSnapshot?.name ?? 'Opponent'}</h1>
            <p className="muted-copy">
              You finished all {packet.questions.length} questions in {formatClock(playerSummary.totalMs)}.
              {opponentSnapshot
                ? ` ${opponentSnapshot.name} has answered ${opponentSnapshot.answeredCount}/${packet.questions.length}.`
                : ''}
            </p>
            <div className="battle-radar-status">
              <span className="battle-pulse-dot" aria-hidden="true" />
              <span>Results unlock automatically when both players finish...</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setForceRevealResults(true)}
            >
              Show My Results Now
            </button>
          </div>
        ) : (
          <>
            <div
              className={`panel-card battle-result-hero is-${outcome ?? 'draw'}`}
            >
              <div className="battle-result-badge-row">
                <span className="status-tag status-tag-passed">
                  {battleSkillLabel(room.skill)} · {room.code}
                </span>
                <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                  {opponentSnapshot?.isBot ? 'AI Opponent Match' : 'Live Peer Match'}
                </span>
              </div>
              <h1 id="battle-results-heading">
                {outcome === 'win'
                  ? 'Victory!'
                  : outcome === 'loss'
                    ? 'Defeat - Good Fight!'
                    : 'Tie!'}
              </h1>
              {outcome === 'draw' && (
                <p className="muted-copy">
                  Both players scored {playerSummary.score}/{packet.questions.length}. It is a tie!
                </p>
              )}

              <div className="battle-scoreboard-final">
                <div className="battle-final-side is-you">
                  <span className="muted-copy">{playerName} (You)</span>
                  <strong>
                    {playerSummary.score}/{packet.questions.length}
                  </strong>
                  <span className="battle-time-sub">{formatClock(playerSummary.totalMs)}</span>
                </div>
                <span className="battle-vs-badge">VS</span>
                <div className="battle-final-side is-opponent">
                  <span className="muted-copy">{opponentSnapshot?.name ?? 'Opponent'}</span>
                  <strong>
                    {opponentSnapshot?.correctCount ?? 0}/{packet.questions.length}
                  </strong>
                  <span className="battle-time-sub">
                    {formatClock(opponentSnapshot?.totalMs ?? 0)}
                  </span>
                </div>
              </div>

              {(() => {
                const isBotMatch = Boolean(opponentSnapshot?.isBot);
                const rematch = room.rematch;
                const myReady = !isBotMatch && Boolean(myRole === 'host' ? rematch?.hostReady : rematch?.guestReady);
                const oppReady = !isBotMatch && Boolean(myRole === 'host' ? rematch?.guestReady : rematch?.hostReady);
                const oppName = opponentSnapshot?.name ?? 'Opponent';
                const requestedSkill =
                  rematch?.nextSkill ??
                  (myRole === 'host' ? rematch?.guestSkill : rematch?.hostSkill) ??
                  room.skill;
                const myChosenSkill =
                  (myRole === 'host' ? rematch?.hostSkill : rematch?.guestSkill) ??
                  rematchSkill;
                const oppDeclined = !isBotMatch && rematch?.declinedBy && rematch.declinedBy !== myRole;

                if (myReady && !oppReady) {
                  return (
                    <div
                      style={{
                        width: '100%',
                        maxWidth: '520px',
                        marginInline: 'auto',
                        paddingTop: '14px',
                        borderTop: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '12px',
                      }}
                    >
                      <span className="status-tag status-tag-neutral">
                        Waiting for {oppName}
                      </span>
                      <div className="battle-radar-status">
                        <span className="battle-pulse-dot" aria-hidden="true" />
                        <span>
                          Waiting for {oppName} to accept rematch ({battleSkillLabel(myChosenSkill)})...
                        </span>
                      </div>
                      <div className="battle-waiting-actions">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={handleCancelRematch}
                        >
                          Cancel Rematch
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={handleReturnToLobby}
                        >
                          Back to Lobby
                        </button>
                      </div>
                    </div>
                  );
                }

                if (!myReady && oppReady) {
                  return (
                    <div
                      role="status"
                      style={{
                        width: '100%',
                        maxWidth: '520px',
                        marginInline: 'auto',
                        padding: '16px',
                        borderRadius: 'var(--radius-tile)',
                        border: '1px solid var(--accent-lime)',
                        background: '#19210e',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '12px',
                      }}
                    >
                      <span className="status-tag status-tag-passed">Rematch Request</span>
                      <p style={{ margin: 0, fontWeight: 700, textAlign: 'center' }}>
                        {oppName} wants a rematch in {battleSkillLabel(requestedSkill)}!
                      </p>
                      <div className="battle-waiting-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleAcceptRematch}
                        >
                          <BattleIcon size={15} /> Accept Rematch ({battleSkillLabel(requestedSkill)})
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={handleDeclineRematch}
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={handleReturnToLobby}
                        >
                          Back to Lobby
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    style={{
                      width: '100%',
                      maxWidth: '520px',
                      marginInline: 'auto',
                      paddingTop: '14px',
                      borderTop: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '12px',
                    }}
                  >
                    {oppDeclined && (
                      <p role="status" className="muted-copy" style={{ margin: 0, fontSize: '0.84rem' }}>
                        {oppName} declined the rematch.
                      </p>
                    )}
                    <span className="muted-copy" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                      Rematch Skill (keep {battleSkillLabel(room.skill)} or switch)
                    </span>
                    <div
                      className="row-wrap"
                      role="group"
                      aria-label="Choose skill for rematch"
                      style={{ justifyContent: 'center', gap: '8px' }}
                    >
                      {BATTLE_SKILLS.map((sk) => (
                        <button
                          key={sk}
                          type="button"
                          className={`btn btn-sm ${rematchSkill === sk ? 'btn-primary' : 'btn-secondary'}`}
                          aria-pressed={rematchSkill === sk}
                          onClick={() => {
                            playSound('select');
                            setLobbyError(null);
                            setRematchSkill(sk);
                          }}
                        >
                          {battleSkillLabel(sk)}
                        </button>
                      ))}
                    </div>
                    {lobbyError && (
                      <p role="alert" className="alert-inline-error" style={{ textAlign: 'center' }}>
                        {lobbyError}
                      </p>
                    )}
                    <div className="battle-waiting-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleRematch(rematchSkill)}
                      >
                        <BattleIcon size={15} /> Rematch ({battleSkillLabel(rematchSkill)})
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={handleReturnToLobby}>
                        Back to Lobby
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="panel-card battle-review-panel">
              <h2>Full 5-Question Breakdown</h2>
              <div className="battle-review-list">
                {packet.questions.map((q, idx) => {
                  const myPick = playerAnswers[idx] ?? -1;
                  const oppPick = opponentSnapshot?.answers[idx] ?? -1;
                  const myText =
                    myPick !== -1 ? `${OPTION_LETTERS[myPick]}. ${q.options[myPick]}` : 'Skipped';
                  const oppText =
                    oppPick !== -1 ? `${OPTION_LETTERS[oppPick]}. ${q.options[oppPick]}` : 'Pending';
                  const isCorrect = myPick === q.correctIndex;
                  return (
                    <div
                      key={q.id}
                      className={`battle-review-item ${isCorrect ? 'is-correct' : 'is-wrong'}`}
                    >
                      <div className="battle-review-head">
                        <span className="battle-q-counter">Q{idx + 1}</span>
                        <span
                          className={`status-tag ${isCorrect ? 'status-tag-passed' : 'status-tag-blocked'}`}
                        >
                          {isCorrect ? 'Correct' : 'Incorrect'}
                        </span>
                        <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
                          {formatClock(playerQuestionMs[idx] ?? 0)}
                        </span>
                      </div>
                      <p className="battle-review-prompt">{q.prompt}</p>
                      <div className="battle-review-answers">
                        <div>
                          <span className="muted-copy">Your answer: </span>
                          <strong>{myText}</strong>
                        </div>
                        <div>
                          <span className="muted-copy">{opponentSnapshot?.name ?? 'Opponent'}: </span>
                          <strong>{oppText}</strong>
                        </div>
                        <div>
                          <span className="muted-copy">Correct answer: </span>
                          <strong className="battle-correct-text">
                            {OPTION_LETTERS[q.correctIndex]}. {q.options[q.correctIndex]}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>
    );
  }

  return null;
}
