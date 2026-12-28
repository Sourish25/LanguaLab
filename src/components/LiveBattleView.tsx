import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BATTLE_QUESTION_COUNT,
  BATTLE_SKILLS,
  battleSkillBlurb,
  battleSkillLabel,
  BLITZ_READING_PREVIEW_SEC,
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
  ONE_V_ONE_MAX_MS,
  pickRandomOpponent,
  saveLiveBattleRoom,
  saveRandomQueue,
  subscribeToBattleEvents,
  type BattlePacket,
  type BattlePlayerSnapshot,
  type LiveBattleRoom,
} from '../domain/liveBattle';
import {
  applyCompletedBattleToProfile,
  computeArenaPoints,
  computeHeadToHeadRecord,
  countFastLocks,
  FAST_LOCK_THRESHOLD_MS,
  getArenaFormatMeta,
  getRankForXp,
  getSkillArenaTheme,
  loadArenaProfile,
  pickFiftyFiftyEliminations,
  type ArenaFormat,
  type ArenaPlayerProfile,
  type BattleFeedEvent,
  type BattleXpBreakdown,
  type PowerUpType,
  type ReactionCode,
} from '../domain/battleGamification';
import {
  ArenaProfileBanner,
  BattlePowerUpBar,
  BattleProgressPips,
  BattleReactionStrip,
  BattleResultsXpCard,
  BattleShotClock,
  VictoryConfetti,
} from './BattleArenaWidgets';
import { ArenaWheelMenu, type ArenaWheelModeId } from './ArenaWheelMenu';
import { WritingCommonsView } from './WritingCommonsView';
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
  ArrowLeftIcon,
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
  onOpenWritingCommons?: () => void;
  onBackToHome: () => void;
}

type BattlePhase = 'lobby' | 'waiting-code' | 'matching-random' | 'battle' | 'results';
type MenuPage = 'hub' | 'duel-skills' | 'duel-setup' | 'speaking-menu' | 'writing-commons' | 'profile';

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
  onOpenWritingCommons,
  onBackToHome,
}: LiveBattleViewProps) {
  const playerId = session.accessId ?? `GUEST-${session.displayName}`;
  const playerName = session.displayName;

  const [menuPage, setMenuPage] = useState<MenuPage>('hub');
  const [speakingMode, setSpeakingMode] = useState<'menu' | 'speed-game' | 'roleplay' | 'debates' | 'gd'>('menu');
  const [arenaInSession, setArenaInSession] = useState(false);
  const [selectedSkill, setSelectedSkill] = useState<BattleSkill>('vocabulary');
  const [selectedLifeCategory, setSelectedLifeCategory] = useState<LifeSkillCategoryId>('thinking');
  const [arenaFormat, setArenaFormat] = useState<ArenaFormat>('classic');
  const [doubleStakes, setDoubleStakes] = useState(false);
  const [wheelMode, setWheelMode] = useState<ArenaWheelModeId>('duel');
  const [rematchSkill, setRematchSkill] = useState<BattleSkill>('vocabulary');
  const [phase, setPhase] = useState<BattlePhase>('lobby');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  const [arenaProfile, setArenaProfile] = useState<ArenaPlayerProfile>(() => loadArenaProfile(playerId));
  const [powerUpsUsed, setPowerUpsUsed] = useState<Record<PowerUpType, boolean>>({
    fiftyFifty: false,
    timeBoost: false,
    doublePoints: false,
  });
  const [eliminatedByQ, setEliminatedByQ] = useState<Record<number, number[]>>({});
  const [doubleBoostIndex, setDoubleBoostIndex] = useState<number | null>(null);
  const [frozenIndices, setFrozenIndices] = useState<number[]>([]);
  const [reactionCooldown, setReactionCooldown] = useState(false);
  const [blitzRemainingSec, setBlitzRemainingSec] = useState(15);
  const [blitzTotalSec, setBlitzTotalSec] = useState(15);
  const [readingPreviewActive, setReadingPreviewActive] = useState(false);
  const [readingPreviewRemainingSec, setReadingPreviewRemainingSec] = useState(BLITZ_READING_PREVIEW_SEC);
  const [lastMatchBreakdown, setLastMatchBreakdown] = useState<BattleXpBreakdown | null>(null);
  const [lastFeedSeenId, setLastFeedSeenId] = useState<string | null>(null);
  const [localFeedEvent, setLocalFeedEvent] = useState<BattleFeedEvent | null>(null);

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
  const blitzDeadlineRef = useRef<number>(0);
  const readingPreviewDeadlineRef = useRef<number>(0);
  const readingPreviewActiveRef = useRef<boolean>(false);
  const matchTimeoutFiredRef = useRef<boolean>(false);
  const finishByTimeoutRef = useRef<() => void>(() => undefined);
  const botTimersRef = useRef<number[]>([]);
  const recordedRoomRef = useRef<string | null>(null);
  const rewardedRoomRef = useRef<string | null>(null);
  const randomTimerRef = useRef<number | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);
  const activeRoomCodeRef = useRef<string | null>(null);
  const activeRoomRef = useRef<LiveBattleRoom | null>(null);
  const opponentSnapshotRef = useRef<BattlePlayerSnapshot | null>(null);
  const myRoleRef = useRef<'host' | 'guest'>('host');
  const launchedRematchCodeRef = useRef<string | null>(null);
  const applyIncomingRoomRef = useRef<(incoming: LiveBattleRoom) => void>(() => undefined);
  const autoAdvanceRef = useRef<() => void>(() => undefined);

  const resetArenaRoundState = (nextFormat: ArenaFormat = arenaFormat, hasPassage = false) => {
    setPowerUpsUsed({ fiftyFifty: false, timeBoost: false, doublePoints: false });
    setEliminatedByQ({});
    setDoubleBoostIndex(null);
    setFrozenIndices([]);
    setReactionCooldown(false);
    setLastMatchBreakdown(null);
    setLastFeedSeenId(null);
    setLocalFeedEvent(null);
    rewardedRoomRef.current = null;
    matchTimeoutFiredRef.current = false;
    const shotSec = getArenaFormatMeta(nextFormat).shotClockSec ?? 15;
    setBlitzTotalSec(shotSec);
    setBlitzRemainingSec(shotSec);
    if (nextFormat === 'blitz' && hasPassage) {
      readingPreviewActiveRef.current = true;
      setReadingPreviewActive(true);
      setReadingPreviewRemainingSec(BLITZ_READING_PREVIEW_SEC);
      readingPreviewDeadlineRef.current = Date.now() + BLITZ_READING_PREVIEW_SEC * 1000;
      blitzDeadlineRef.current = Date.now() + (BLITZ_READING_PREVIEW_SEC + shotSec) * 1000;
    } else {
      readingPreviewActiveRef.current = false;
      setReadingPreviewActive(false);
      setReadingPreviewRemainingSec(BLITZ_READING_PREVIEW_SEC);
      blitzDeadlineRef.current = Date.now() + shotSec * 1000;
    }
  };

  const endReadingPreview = () => {
    if (!readingPreviewActiveRef.current) return;
    readingPreviewActiveRef.current = false;
    setReadingPreviewActive(false);
    const shotSec = getArenaFormatMeta(room?.arenaFormat ?? arenaFormat).shotClockSec ?? 15;
    const now = Date.now();
    questionStartRef.current = now;
    setBlitzTotalSec(shotSec);
    setBlitzRemainingSec(shotSec);
    blitzDeadlineRef.current = now + shotSec * 1000;
  };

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
      if (cooldownTimerRef.current !== null) {
        window.clearTimeout(cooldownTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setArenaProfile(loadArenaProfile(playerId));
  }, [playerId]);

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
      arenaFormat: merged.arenaFormat ?? arenaFormat,
      doubleStakes: Boolean(merged.doubleStakes || merged.arenaFormat === 'double-stakes'),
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
    if (nextRoom.arenaFormat) setArenaFormat(nextRoom.arenaFormat);
    setDoubleStakes(Boolean(nextRoom.doubleStakes));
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
    resetArenaRoundState(nextRoom.arenaFormat ?? arenaFormat, Boolean(built.passage));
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

    const latestFeed = merged.feed && merged.feed.length > 0 ? merged.feed[merged.feed.length - 1] : null;
    if (latestFeed && latestFeed.id !== lastFeedSeenId) {
      setLastFeedSeenId(latestFeed.id);
      if (latestFeed.senderId !== playerId) {
        playSound(latestFeed.kind === 'powerup' ? 'powerup' : 'react');
      }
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
          if (merged.arenaFormat) setArenaFormat(merged.arenaFormat);
          if (typeof merged.doubleStakes === 'boolean') setDoubleStakes(merged.doubleStakes);
          resetArenaRoundState(merged.arenaFormat ?? arenaFormat, Boolean(built.passage));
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

  // Live timer: Blitz shot clock (+15s Reading preview) or 1v1 5-minute max match countdown
  useEffect(() => {
    if (phase !== 'battle') return;
    const activeFmt = room?.arenaFormat ?? arenaFormat;
    const interval = window.setInterval(() => {
      const elapsed = Math.max(0, Date.now() - battleStartRef.current);
      setElapsedMs(elapsed);
      if (activeFmt === 'blitz') {
        if (readingPreviewActiveRef.current) {
          const leftReadMs = Math.max(0, readingPreviewDeadlineRef.current - Date.now());
          setReadingPreviewRemainingSec(leftReadMs / 1000);
          if (leftReadMs <= 0) {
            readingPreviewActiveRef.current = false;
            setReadingPreviewActive(false);
            const shotSec = getArenaFormatMeta(activeFmt).shotClockSec ?? 15;
            const now = Date.now();
            questionStartRef.current = now;
            setBlitzTotalSec(shotSec);
            setBlitzRemainingSec(shotSec);
            blitzDeadlineRef.current = now + shotSec * 1000;
          }
        } else {
          const leftMs = Math.max(0, blitzDeadlineRef.current - Date.now());
          setBlitzRemainingSec(leftMs / 1000);
          if (leftMs <= 0) {
            autoAdvanceRef.current();
          }
        }
      } else if (elapsed >= ONE_V_ONE_MAX_MS && !matchTimeoutFiredRef.current) {
        matchTimeoutFiredRef.current = true;
        finishByTimeoutRef.current();
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [phase, room?.arenaFormat, arenaFormat]);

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
        if (idx === 0) {
          setLocalFeedEvent({
            id: `ai-gl-${Date.now()}`,
            senderId: opponent.id,
            senderName: opponent.name,
            kind: 'reaction',
            code: 'gl',
            createdAt: Date.now(),
          });
        } else if (idx === 2) {
          setLocalFeedEvent({
            id: `ai-whoa-${Date.now()}`,
            senderId: opponent.id,
            senderName: opponent.name,
            kind: 'reaction',
            code: 'whoa',
            createdAt: Date.now(),
          });
        } else if (idx === plan.length - 1) {
          setLocalFeedEvent({
            id: `ai-gg-${Date.now()}`,
            senderId: opponent.id,
            senderName: opponent.name,
            kind: 'reaction',
            code: 'gg',
            createdAt: Date.now(),
          });
        }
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
    const effectiveFmt = activeRoom.arenaFormat ?? arenaFormat;
    const effectiveDoubleStakes = Boolean(
      activeRoom.doubleStakes ?? (doubleStakes || effectiveFmt === 'double-stakes'),
    );
    const updatedRoom: LiveBattleRoom = {
      ...activeRoom,
      status: 'active',
      startedAt: Date.now(),
      arenaFormat: effectiveFmt,
      doubleStakes: effectiveDoubleStakes,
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
    resetArenaRoundState(effectiveFmt, Boolean(built.passage));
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
      arenaFormat,
      doubleStakes,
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

    const effectiveFmt = activeRoom.arenaFormat ?? arenaFormat;
    setSelectedSkill(activeRoom.skill);
    setArenaFormat(effectiveFmt);
    setDoubleStakes(Boolean(activeRoom.doubleStakes || effectiveFmt === 'double-stakes'));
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
    resetArenaRoundState(effectiveFmt, Boolean(built.passage));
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
      arenaFormat,
      doubleStakes,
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

  const pushFeedEvent = (kind: BattleFeedEvent['kind'], code: BattleFeedEvent['code']) => {
    if (!room) return;
    const event: BattleFeedEvent = {
      id: `evt-${playerId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderId: playerId,
      senderName: playerName,
      kind,
      code,
      createdAt: Date.now(),
    };
    setLocalFeedEvent(event);
    setLastFeedSeenId(event.id);
    if (!opponentSnapshotRef.current?.isBot) {
      const latestBase = activeRoomRef.current?.code === room.code ? activeRoomRef.current : room;
      const nextFeed = [...(latestBase.feed ?? []), event].slice(-16);
      const updatedRoom: LiveBattleRoom = { ...latestBase, feed: nextFeed };
      activeRoomRef.current = updatedRoom;
      setRoom(updatedRoom);
      saveLiveBattleRoom(updatedRoom);
    }
  };

  const handleSendReaction = (code: ReactionCode) => {
    if (reactionCooldown || !room) return;
    playSound('react');
    pushFeedEvent('reaction', code);
    setReactionCooldown(true);
    if (cooldownTimerRef.current !== null) window.clearTimeout(cooldownTimerRef.current);
    cooldownTimerRef.current = window.setTimeout(() => {
      setReactionCooldown(false);
    }, 1200);
  };

  const handleUsePowerUp = (type: PowerUpType) => {
    if (!packet || !room || powerUpsUsed[type]) return;
    const currentQuestion = packet.questions[currentIndex];
    if (!currentQuestion) return;

    playSound('powerup');
    setPowerUpsUsed((prev) => ({ ...prev, [type]: true }));

    if (type === 'fiftyFifty') {
      const eliminated = pickFiftyFiftyEliminations(currentQuestion.correctIndex, room.seed, currentIndex);
      setEliminatedByQ((prev) => ({ ...prev, [currentIndex]: eliminated }));
      if (selectedOption !== null && eliminated.includes(selectedOption)) {
        setSelectedOption(null);
      }
    } else if (type === 'timeBoost') {
      setFrozenIndices((prev) => (prev.includes(currentIndex) ? prev : [...prev, currentIndex]));
      if ((room.arenaFormat ?? arenaFormat) === 'blitz') {
        if (readingPreviewActiveRef.current) {
          readingPreviewDeadlineRef.current = readingPreviewDeadlineRef.current + 10_000;
          setReadingPreviewRemainingSec(
            Math.max(0, (readingPreviewDeadlineRef.current - Date.now()) / 1000),
          );
        } else {
          blitzDeadlineRef.current = blitzDeadlineRef.current + 10_000;
          setBlitzTotalSec((prev) => prev + 10);
          setBlitzRemainingSec(Math.max(0, (blitzDeadlineRef.current - Date.now()) / 1000));
        }
      }
    } else if (type === 'doublePoints') {
      setDoubleBoostIndex(currentIndex);
    }

    pushFeedEvent('powerup', type);
  };

  const commitAnswer = (picked: -1 | 0 | 1 | 2 | 3) => {
    if (!packet || !room) return;
    const question = packet.questions[currentIndex];
    if (!question) return;

    const spentMs = Math.max(200, Date.now() - questionStartRef.current);
    const nextAnswers = [...playerAnswers, picked];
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
      readingPreviewActiveRef.current = false;
      setReadingPreviewActive(false);
      setRematchSkill(mergedRoom.skill);
      setElapsedMs(totalMsSoFar);
      setPhase('results');
    } else {
      playSound('click');
      readingPreviewActiveRef.current = false;
      setReadingPreviewActive(false);
      questionStartRef.current = Date.now();
      const shotSec = getArenaFormatMeta(mergedRoom.arenaFormat ?? arenaFormat).shotClockSec ?? 15;
      setBlitzTotalSec(shotSec);
      setBlitzRemainingSec(shotSec);
      blitzDeadlineRef.current = Date.now() + shotSec * 1000;
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const handleConfirmAnswer = () => {
    if (selectedOption === null) return;
    commitAnswer(selectedOption);
  };

  autoAdvanceRef.current = () => {
    if (phase !== 'battle') return;
    commitAnswer(selectedOption ?? -1);
  };

  finishByTimeoutRef.current = () => {
    if (phase !== 'battle' || !packet || !room) return;
    const nextAnswers = [...playerAnswers];
    const nextTimes = [...playerQuestionMs];
    const currentSpent = Math.max(200, Date.now() - questionStartRef.current);
    while (nextAnswers.length < packet.questions.length) {
      const idx = nextAnswers.length;
      nextAnswers.push(idx === currentIndex && selectedOption !== null ? selectedOption : -1);
      nextTimes.push(idx === currentIndex ? currentSpent : 0);
    }
    const correctSoFar = nextAnswers.reduce<number>(
      (sum, ans, idx) => sum + (ans === packet.questions[idx]?.correctIndex ? 1 : 0),
      0,
    );
    const totalMsSoFar = Math.min(ONE_V_ONE_MAX_MS, nextTimes.reduce((sum, t) => sum + t, 0));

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
      finished: true,
      updatedAt: Date.now(),
    };
    const latestBase = activeRoomRef.current?.code === room.code ? activeRoomRef.current : room;
    const latestOpp = opponentSnapshotRef.current;
    const nextRoom: LiveBattleRoom = {
      ...latestBase,
      status: latestOpp?.finished ? 'finished' : latestBase.status,
      ...(myRole === 'host'
        ? { host: updatedSelf, ...(latestOpp ? { guest: latestOpp } : {}) }
        : { guest: updatedSelf, ...(latestOpp ? { host: latestOpp } : {}) }),
    };
    const mergedRoom = mergeLiveBattleRooms(getLiveBattleRoom(nextRoom.code), nextRoom);
    activeRoomRef.current = mergedRoom;
    setRoom(mergedRoom);
    saveLiveBattleRoom(mergedRoom);
    playSound('success');
    setRematchSkill(mergedRoom.skill);
    setElapsedMs(ONE_V_ONE_MAX_MS);
    setPhase('results');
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

    const resolvedOutcome = determineBattleOutcome(
      playerSummary.score,
      opponentSnapshot.correctCount,
      playerSummary.totalMs,
      opponentSnapshot.totalMs,
    );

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
      outcome: resolvedOutcome,
      completedAt: new Date().toISOString(),
    };
    onRecordBattle(record);

    if (rewardedRoomRef.current !== room.code) {
      rewardedRoomRef.current = room.code;
      const fastLocks = countFastLocks(playerQuestionMs, frozenIndices);
      const usedDoubleHit =
        doubleBoostIndex !== null &&
        playerAnswers[doubleBoostIndex] === packet.questions[doubleBoostIndex]?.correctIndex;
      const { profile: updatedProfile, breakdown } = applyCompletedBattleToProfile({
        playerId,
        skill: room.skill,
        outcome: resolvedOutcome,
        score: playerSummary.score,
        totalQuestions: packet.questions.length,
        playerTotalMs: playerSummary.totalMs,
        fastLockCount: fastLocks,
        arenaFormat: room.arenaFormat ?? arenaFormat,
        doubleStakes: Boolean(room.doubleStakes || (room.arenaFormat ?? arenaFormat) === 'double-stakes'),
        usedDoubleHit,
        totalBattlesAfter: battleHistory.length + 1,
      });
      setArenaProfile(updatedProfile);
      setLastMatchBreakdown(breakdown);
      if (breakdown.rankedUp) {
        playSound('rankup');
      }
    }
  }, [
    phase,
    room,
    packet,
    opponentSnapshot,
    opponentFinished,
    playerId,
    playerName,
    playerSummary,
    playerAnswers,
    playerQuestionMs,
    frozenIndices,
    doubleBoostIndex,
    arenaFormat,
    battleHistory.length,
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
    setArenaProfile(loadArenaProfile(playerId));
    setMenuPage('hub');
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
        arenaFormat: room?.arenaFormat ?? arenaFormat,
        doubleStakes: Boolean(room?.doubleStakes ?? doubleStakes),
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
    const rankSummary = getRankForXp(arenaProfile.xp);
    const activeSkillLabel =
      selectedSkill === 'life-skills'
        ? `Life Skills · ${LIFE_SKILL_CATEGORIES.find((c) => c.id === selectedLifeCategory)?.label ?? 'Thinking'}`
        : battleSkillLabel(selectedSkill);
    const eligiblePoolCount =
      selectedSkill === 'reading'
        ? 5
        : selectedSkill === 'writing' || selectedSkill === 'speaking'
          ? 6
          : bank.filter((q) => q.skill === selectedSkill).length;

    const renderMenuBreadcrumb = (parentLabel: string, currentLabel: string, onBack: () => void) => (
      <div className="game-breadcrumb-bar">
        <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              playSound('click');
              setLobbyError(null);
              onBack();
            }}
          >
            <ArrowLeftIcon size={15} />
            <span>Back to {parentLabel}</span>
          </button>
          <span className="game-breadcrumb-trail" aria-label="Menu location">
            <span>Game Menu</span>
            <span>/</span>
            <strong>{currentLabel}</strong>
          </span>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToHome}>
          Exit Arena
        </button>
      </div>
    );

    // SUB-PAGE: MAIN GAME MENU HUB (Rotating 4-Mode Wheel)
    if (menuPage === 'hub') {
      const handleEnterWheelMode = (mode: ArenaWheelModeId) => {
        setWheelMode(mode);
        setLobbyError(null);
        if (mode === 'duel') {
          if (arenaFormat === 'blitz' || arenaFormat === 'double-stakes') setArenaFormat('classic');
          setMenuPage('duel-skills');
        } else if (mode === 'blitz') {
          setArenaFormat('blitz');
          setMenuPage('duel-skills');
        } else if (mode === 'speaking') {
          setSelectedSkill('speaking');
          setSpeakingMode('menu');
          setArenaInSession(false);
          setMenuPage('speaking-menu');
        } else {
          if (onOpenWritingCommons) {
            onOpenWritingCommons();
          } else {
            setMenuPage('writing-commons');
          }
        }
      };

      return (
        <section className="live-battle-view" aria-labelledby="live-battle-heading">
          <div className="game-menu-header">
            <div>
              <div className="battle-eyebrow-row">
                <span className="status-tag status-tag-passed">
                  <BattleIcon size={13} /> Live Arena
                </span>
                <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                  Duels, sprints, voice booths &amp; writing commons
                </span>
              </div>
              <h1 id="live-battle-heading" className="page-title" style={{ marginTop: '4px' }}>
                Choose Your Game
              </h1>
            </div>
            <div className="game-menu-header-actions">
              <button
                type="button"
                className="game-rank-pill-btn"
                onClick={() => {
                  playSound('click');
                  setMenuPage('profile');
                }}
              >
                <TrophyIcon size={15} />
                <span>{rankSummary.current.name}</span>
                <span className="game-rank-pill-xp">{arenaProfile.xp.toLocaleString('en-IN')} XP</span>
              </button>
              <button type="button" className="btn btn-secondary" onClick={onBackToHome}>
                Back to Home
              </button>
            </div>
          </div>

          <ArenaWheelMenu
            initialMode={wheelMode}
            onSelectMode={setWheelMode}
            onEnterMode={handleEnterWheelMode}
            joinCodeInput={joinCodeInput}
            onJoinCodeChange={(next) => {
              setLobbyError(null);
              setJoinCodeInput(next);
            }}
            onJoinSubmit={handleJoinByCode}
            lobbyError={lobbyError}
          />
        </section>
      );
    }

    // SUB-PAGE: SELECT SKILL FOR 1v1 DUEL / BLITZ RUSH
    if (menuPage === 'duel-skills') {
      const modeTitle = arenaFormat === 'blitz' ? 'Blitz Rush' : '1v1 Skill Duel';
      return (
        <section className="live-battle-view" aria-labelledby="battle-skills-heading">
          {renderMenuBreadcrumb('Game Menu', modeTitle, () => setMenuPage('hub'))}

          <div className="panel-card battle-skill-panel">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h1 id="battle-skills-heading" className="page-title" style={{ margin: 0, fontSize: '1.55rem' }}>
                  Pick Your {modeTitle} Arena
                </h1>
                <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
                  Select any skill or Life Skills category to jump into match setup.
                </p>
              </div>
              <span className={`arena-tier-chip${arenaFormat === 'blitz' ? ' is-orange' : ' is-lime'}`}>
                {arenaFormat === 'blitz' ? '15s Shot Clock' : '5 Min Limit'}
              </span>
            </div>

            <div className="home-skills-split" role="radiogroup" aria-label="Battle skill selection">
              <div className="stack-sm">
                <div className="row-between" style={{ gap: '8px', alignItems: 'center' }}>
                  <strong style={{ fontSize: '0.96rem' }}>English Communication Skills</strong>
                  <span className="meta-label">5 Duel Arenas</span>
                </div>
                <div className="skills-grid skills-grid-pairs">
                  {(['vocabulary', 'grammar', 'listening', 'reading', 'writing'] as const).map((skill) => {
                    const active = selectedSkill === skill;
                    const eligibleCount =
                      skill === 'reading'
                        ? 5
                        : skill === 'writing'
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
                          setMenuPage('duel-setup');
                        }}
                      >
                        <div className="battle-skill-card-top">
                          <span className="battle-skill-icon">
                            <SkillIcon skill={skill} size={20} />
                          </span>
                          <span className="battle-format-badge">
                            {skill === 'reading' ? '1 Para · 5 MCQs' : '5 MCQs'}
                          </span>
                        </div>
                        <strong>{battleSkillLabel(skill)}</strong>
                        <span
                          className={`arena-mode-tag${getSkillArenaTheme(skill).accent === 'orange' ? ' is-orange' : ''}`}
                        >
                          {getSkillArenaTheme(skill).modeName}
                        </span>
                        <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                          {battleSkillBlurb(skill)}
                        </span>
                        {skill !== 'reading' && (
                          <span className="battle-pool-meta">{eligibleCount} MCQs in bank</span>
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
                          setMenuPage('duel-setup');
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

            <div className="row-between" style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap', gap: '8px' }}>
              <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                Looking for Speed Pronunciation, Role Play, Debates, or 2v2 / 3v3 GD?
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  setSelectedSkill('speaking');
                  setSpeakingMode('menu');
                  setMenuPage('speaking-menu');
                }}
              >
                Open Speaking Arcade
              </button>
            </div>
          </div>
        </section>
      );
    }

    // SUB-PAGE: FOCUSED MATCH SETUP FOR CHOSEN SKILL
    if (menuPage === 'duel-setup') {
      const skillTheme = getSkillArenaTheme(selectedSkill);
      return (
        <section className="live-battle-view" aria-labelledby="battle-setup-heading">
          {renderMenuBreadcrumb('Choose Skill', activeSkillLabel, () => setMenuPage('duel-skills'))}

          <div className="game-setup-hero">
            <div className="game-setup-hero-id">
              <span className="game-portal-icon" aria-hidden="true">
                {selectedSkill === 'life-skills' ? (
                  <LifeSkillCategoryIcon category={selectedLifeCategory} size={22} />
                ) : (
                  <SkillIcon skill={selectedSkill} size={22} />
                )}
              </span>
              <div>
                <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                  <h1 id="battle-setup-heading" style={{ margin: 0, fontSize: '1.42rem' }}>
                    {activeSkillLabel}
                  </h1>
                  <span className={`arena-tier-chip${skillTheme.accent === 'orange' ? ' is-orange' : ' is-lime'}`}>
                    {skillTheme.modeName}
                  </span>
                </div>
                <p className="muted-copy" style={{ margin: '3px 0 0', fontSize: '0.84rem' }}>
                  {arenaFormat === 'blitz'
                    ? selectedSkill === 'reading'
                      ? 'Blitz Rush · 1 paragraph · 15s read + 15s clock'
                      : `Blitz Rush · 5 MCQs · 15s clock · ${eligiblePoolCount} questions available`
                    : selectedSkill === 'reading'
                      ? '1v1 Duel · 1 paragraph · 5 MCQs · 5 min limit'
                      : `1v1 Duel · 5 MCQs · 5 min limit · ${eligiblePoolCount} questions available`}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                setMenuPage('duel-skills');
              }}
            >
              Change Skill
            </button>
          </div>

          {lobbyError && (
            <div className="status-banner status-banner-warn" role="alert">
              {lobbyError}
            </div>
          )}

          <label className={`arena-double-stakes-toggle${doubleStakes ? ' is-checked' : ''}`}>
            <input
              type="checkbox"
              checked={doubleStakes}
              onChange={(e) => {
                playSound('select');
                setDoubleStakes(e.target.checked);
              }}
            />
            <span className="arena-double-stakes-copy">
              <strong>Double Stakes</strong>
              <span>Question 5 counts as a 2X Final Round worth double Arena Points.</span>
            </span>
            <span className={`arena-tier-chip${doubleStakes ? ' is-lime' : ''}`}>Q5 = 2X</span>
          </label>

          <div className="battle-mode-grid">
            <div className="panel-card battle-mode-card">
              <div className="battle-step-header">
                <span className="battle-step-pill">A</span>
                <h2>Share Room Code</h2>
              </div>
              <p className="muted-copy">
                Create a private {activeSkillLabel} room to share with a friend, or join with their code.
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
                <span className="battle-step-pill is-lime">B</span>
                <h2>Go Random</h2>
              </div>
              <p className="muted-copy">
                Match instantly for a 5-MCQ {activeSkillLabel} duel
                {selectedSkill === 'reading' ? ' on 1 paragraph' : ''}. Highest score wins, equal scores end in a tie.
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
        </section>
      );
    }

    // SUB-PAGE: SPEAKING ARCADE (4 VOICE & TEAM GAMES)
    if (menuPage === 'speaking-menu') {
      return (
        <section className="live-battle-view" aria-labelledby="speaking-arcade-heading">
          {renderMenuBreadcrumb('Game Menu', 'Speaking Arcade', () => {
            setSpeakingMode('menu');
            setArenaInSession(false);
            setMenuPage('hub');
          })}

          <div>
            <h1 id="speaking-arcade-heading" className="page-title" style={{ margin: 0, fontSize: '1.6rem' }}>
              Speaking Arcade
            </h1>
            <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
              Four live voice and team games: solo speed tiles, paired booths, timed debates, and group discussions.
            </p>
          </div>

          <div className="game-speaking-grid" aria-label="Speaking battle modes">
            <article className="game-portal-card is-orange">
              <div className="game-portal-top">
                <span className="game-portal-icon" aria-hidden="true">
                  <SpeakingIcon size={20} />
                </span>
                <span className="arena-tier-chip is-orange">Falling Tiles</span>
              </div>
              <h2 className="game-portal-title">Speed Pronunciation</h2>
              <p className="game-portal-desc">
                Pronounce falling words before they drop to build streak multipliers and beat your personal best.
              </p>
              <div className="game-portal-footer">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    playSound('select');
                    setSelectedSkill('speaking');
                    setArenaInSession(false);
                    setSpeakingMode('speed-game');
                  }}
                >
                  Play Speed Pronunciation
                </button>
              </div>
            </article>

            <article className="game-portal-card is-lime">
              <div className="game-portal-top">
                <span className="game-portal-icon" aria-hidden="true">
                  <SpeakingIcon size={20} />
                </span>
                <span className="arena-tier-chip is-lime">1v1 Paired Booth</span>
              </div>
              <h2 className="game-portal-title">Role Play</h2>
              <p className="game-portal-desc">
                Sanako-style paired dialogue booths. Match by room code, Go Random, or practice with an AI partner.
              </p>
              <div className="game-portal-footer">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    playSound('select');
                    setSelectedSkill('speaking');
                    setArenaInSession(false);
                    setSpeakingMode('roleplay');
                  }}
                >
                  Open Role Play
                </button>
              </div>
            </article>

            <article className="game-portal-card is-orange">
              <div className="game-portal-top">
                <span className="game-portal-icon" aria-hidden="true">
                  <TrophyIcon size={20} />
                </span>
                <span className="arena-tier-chip is-orange">For vs Against</span>
              </div>
              <h2 className="game-portal-title">Debates</h2>
              <p className="game-portal-desc">
                Timed For vs Against rounds with discourse marker tracking. Match by code, Go Random, or face AI.
              </p>
              <div className="game-portal-footer">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    playSound('select');
                    setSelectedSkill('speaking');
                    setArenaInSession(false);
                    setSpeakingMode('debates');
                  }}
                >
                  Open Debates
                </button>
              </div>
            </article>

            <article className="game-portal-card is-lime">
              <div className="game-portal-top">
                <span className="game-portal-icon" aria-hidden="true">
                  <SpeakingIcon size={20} />
                </span>
                <span className="arena-tier-chip is-lime">2v2 / 3v3 Teams</span>
              </div>
              <h2 className="game-portal-title">Group Discussions</h2>
              <p className="game-portal-desc">
                Structured 2v2 (4 students) or 3v3 (6 students) team discussions with room codes and AI seat fill.
              </p>
              <div className="game-portal-footer">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    playSound('select');
                    setSelectedSkill('speaking');
                    setArenaInSession(false);
                    setSpeakingMode('gd');
                  }}
                >
                  Open Group Discussions
                </button>
              </div>
            </article>
          </div>
        </section>
      );
    }

    // SUB-PAGE: WRITING COMMONS (7-DAY COMMUNITY FEED)
    if (menuPage === 'writing-commons') {
      return (
        <WritingCommonsView
          session={session}
          mode="student"
          onBack={() => {
            setWheelMode('commons');
            setMenuPage('hub');
          }}
        />
      );
    }

    // SUB-PAGE: PROFILE, BADGES & MATCH HISTORY
    return (
      <section className="live-battle-view" aria-labelledby="arena-profile-heading">
        {renderMenuBreadcrumb('Game Menu', 'Profile & Record', () => setMenuPage('hub'))}
        <h1 id="arena-profile-heading" className="page-title" style={{ margin: 0, fontSize: '1.55rem' }}>
          Arena Profile &amp; Match History
        </h1>

        <ArenaProfileBanner profile={arenaProfile} />

        <div className="panel-card battle-history-panel">
          <div className="battle-history-header">
            <div>
              <h2>Your Battle Record</h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                Recent Live Battle results saved locally for {playerName}.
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
              No battles completed yet. Jump into 1v1 Skill Duel or Blitz Rush from the Game Menu!
            </p>
          ) : (
            <div className="battle-history-list">
              {myHistory.slice(0, 8).map((item) => {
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
                        {item.playerScore}/{item.totalQuestions} - {item.opponentScore}/{item.totalQuestions}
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
    const activeFmt = room.arenaFormat ?? arenaFormat;
    const skillTheme = getSkillArenaTheme(room.skill);
    const hasDoubleStakes = Boolean(room.doubleStakes || activeFmt === 'double-stakes');
    const isFinalBossRound = hasDoubleStakes && currentIndex === totalQ - 1;
    const oneVOneRemainingMs = Math.max(0, ONE_V_ONE_MAX_MS - elapsedMs);
    const oneVOneUrgent = activeFmt !== 'blitz' && oneVOneRemainingMs <= 60_000;
    const currentEliminated = eliminatedByQ[currentIndex] ?? [];
    const feedFromRoom = room.feed && room.feed.length > 0 ? room.feed[room.feed.length - 1] : null;
    const latestFeedEvent =
      localFeedEvent && (!feedFromRoom || localFeedEvent.createdAt >= feedFromRoom.createdAt)
        ? localFeedEvent
        : feedFromRoom;
    const paceLabel =
      playerAnswers.length > oppAnswered
        ? 'LEADING'
        : playerAnswers.length < oppAnswered
          ? 'BEHIND'
          : 'TIED';

    return (
      <section className="live-battle-view" aria-label="Live battle match">
        {/* Live VS Scoreboard Bar */}
        <div className="panel-card battle-vs-bar">
          <div className="battle-fighter is-you">
            <div className="battle-fighter-top">
              <strong>{playerName}</strong>
              <span className="battle-fighter-tag">You · {playerAnswers.length}/{totalQ}</span>
            </div>
            <BattleProgressPips total={totalQ} answered={playerAnswers.length} tone="lime" />
          </div>

          <div className="battle-center-meta">
            <span className="battle-vs-badge">VS</span>
            <span
              className={`arena-pace-chip${paceLabel === 'LEADING' ? ' is-leading' : paceLabel === 'BEHIND' ? ' is-behind' : ''}`}
            >
              {paceLabel}
            </span>
            <span
              className={`battle-timer-pill${oneVOneUrgent ? ' is-urgent' : ''}`}
              aria-label={activeFmt === 'blitz' ? 'Elapsed time' : 'Time remaining'}
            >
              <TimerIcon size={14} />{' '}
              {formatClock(activeFmt === 'blitz' ? elapsedMs : oneVOneRemainingMs)}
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
            <BattleProgressPips total={totalQ} answered={oppAnswered} tone="orange" />
          </div>
        </div>

        {/* Live reaction bar & opponent power-up/emote feed */}
        <BattleReactionStrip
          onSend={handleSendReaction}
          cooldownActive={reactionCooldown}
          latestEvent={latestFeedEvent}
          selfId={playerId}
        />

        {isFinalBossRound && (
          <div className="arena-final-round-banner" role="status">
            Final Round · 2X Arena Points Active
          </div>
        )}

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
              <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                <span className="status-tag status-tag-passed">
                  {battleSkillLabel(room.skill)}
                </span>
                <span className={`arena-tier-chip${skillTheme.accent === 'orange' ? ' is-orange' : ' is-lime'}`}>
                  {skillTheme.modeName}
                </span>
                {doubleBoostIndex === currentIndex && (
                  <span className="arena-tier-chip is-lime">2X Boost Active</span>
                )}
                {frozenIndices.includes(currentIndex) && activeFmt !== 'blitz' && (
                  <span className="arena-tier-chip is-lime">Speed Bonus Locked</span>
                )}
              </div>
              <span className="battle-q-counter">
                Question {currentIndex + 1} of {totalQ}
              </span>
            </div>

            {activeFmt === 'blitz' && packet.passage && readingPreviewActive && (
              <div className="arena-reading-preview-bar" role="status">
                <div className="arena-reading-preview-copy">
                  <strong>
                    <TimerIcon size={14} /> Reading Time · {Math.ceil(readingPreviewRemainingSec)}s
                  </strong>
                  <span>Read the paragraph first. The 15s shot clock starts right after.</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    endReadingPreview();
                  }}
                >
                  Start Answering Now
                </button>
              </div>
            )}

            {activeFmt === 'blitz' && !(packet.passage && readingPreviewActive) && (
              <BattleShotClock
                remainingSec={blitzRemainingSec}
                totalSec={blitzTotalSec}
                isBoosted={frozenIndices.includes(currentIndex)}
              />
            )}

            {currentQuestion && (
              <>
                <h2 className="battle-question-prompt">{currentQuestion.prompt}</h2>
                <fieldset className="mcq-fieldset battle-mcq-fieldset">
                  <legend className="visually-hidden">Select your answer</legend>
                  {currentQuestion.options.map((opt, idx) => {
                    const optIndex = idx as 0 | 1 | 2 | 3;
                    const checked = selectedOption === optIndex;
                    const isEliminated = currentEliminated.includes(optIndex);
                    return (
                      <label
                        key={optIndex}
                        className={`mcq-option-label battle-mcq-option${checked ? ' is-selected' : ''}${isEliminated ? ' is-eliminated' : ''}`}
                      >
                        <input
                          type="radio"
                          name={`battle-q-${currentIndex}`}
                          checked={checked}
                          disabled={isEliminated}
                          onChange={() => {
                            if (isEliminated) return;
                            if (readingPreviewActiveRef.current) endReadingPreview();
                            playSound('select');
                            setSelectedOption(optIndex);
                          }}
                        />
                        <span className="battle-option-badge">{OPTION_LETTERS[optIndex]}</span>
                        <span className="battle-option-text">
                          {opt}
                          {isEliminated ? ' (Eliminated)' : ''}
                        </span>
                      </label>
                    );
                  })}
                </fieldset>

                <BattlePowerUpBar
                  used={powerUpsUsed}
                  activeDoubleOnThisQ={doubleBoostIndex === currentIndex}
                  activeFreezeOnThisQ={frozenIndices.includes(currentIndex)}
                  hasEliminationsOnThisQ={currentEliminated.length > 0}
                  disabled={false}
                  onUse={handleUsePowerUp}
                />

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
                      {selectedOption !== null
                        ? 'Press Enter or click Next'
                        : 'Lock in under 8s for +SPEED bonus'}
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
              {outcome === 'win' && <VictoryConfetti />}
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

            {(() => {
              const activeFmt = room.arenaFormat ?? arenaFormat;
              const matchDoubleStakes = Boolean(room.doubleStakes || activeFmt === 'double-stakes');
              const myPoints = computeArenaPoints({
                answers: playerAnswers,
                correctIndices: packet.questions.map((q) => q.correctIndex),
                questionMs: playerQuestionMs,
                arenaFormat: activeFmt,
                doubleStakes: matchDoubleStakes,
                doubleBoostIndex,
                frozenIndices,
              });
              const oppAvgMs = Math.max(
                2000,
                Math.round((opponentSnapshot?.totalMs ?? 30000) / Math.max(1, packet.questions.length)),
              );
              const oppPoints = computeArenaPoints({
                answers: opponentSnapshot?.answers ?? [],
                correctIndices: packet.questions.map((q) => q.correctIndex),
                questionMs: packet.questions.map(() => oppAvgMs),
                arenaFormat: activeFmt,
                doubleStakes: matchDoubleStakes,
                doubleBoostIndex: null,
              });
              const h2h = computeHeadToHeadRecord(
                myHistory,
                opponentSnapshot?.id,
                opponentSnapshot?.name,
              );
              if (!lastMatchBreakdown) return null;
              return (
                <BattleResultsXpCard
                  breakdown={lastMatchBreakdown}
                  arenaPoints={myPoints.totalPoints}
                  opponentArenaPoints={oppPoints.totalPoints}
                  opponentName={opponentSnapshot?.name ?? 'Opponent'}
                  h2h={h2h}
                  profile={arenaProfile}
                />
              );
            })()}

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
                  const wasFast = (playerQuestionMs[idx] ?? 99999) <= FAST_LOCK_THRESHOLD_MS || frozenIndices.includes(idx);
                  const wasDoubled = doubleBoostIndex === idx;
                  const wasFifty = Boolean(eliminatedByQ[idx]?.length);
                  const wasFinalBoss =
                    Boolean(room.doubleStakes || (room.arenaFormat ?? arenaFormat) === 'double-stakes') &&
                    idx === packet.questions.length - 1;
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
                        {wasFast && isCorrect && <span className="arena-tier-chip is-lime">FAST</span>}
                        {wasDoubled && <span className="arena-tier-chip is-orange">2X Boost</span>}
                        {wasFinalBoss && <span className="arena-tier-chip is-orange">Final 2X</span>}
                        {wasFifty && <span className="arena-tier-chip">50/50</span>}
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
