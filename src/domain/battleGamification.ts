import type { BattleSkill, LiveBattleRecord } from '../types/domain';

export type ArenaFormat = 'classic' | 'blitz' | 'double-stakes';
export type PowerUpType = 'fiftyFifty' | 'timeBoost' | 'doublePoints';
export type ReactionCode = 'gl' | 'nice' | 'hurry' | 'gg' | 'whoa';

export interface ArenaFormatMeta {
  id: ArenaFormat;
  label: string;
  badge: string;
  description: string;
  shotClockSec: number | null;
  doubleFinalRound: boolean;
}

export const ARENA_FORMATS: readonly ArenaFormatMeta[] = [
  {
    id: 'classic',
    label: 'Classic Duel',
    badge: 'Standard',
    description: 'Balanced 5-MCQ race with power-ups, speed bonuses, and live reactions.',
    shotClockSec: null,
    doubleFinalRound: false,
  },
  {
    id: 'blitz',
    label: 'Speed Blitz',
    badge: '15s Clock',
    description: '15-second shot clock per question. Fast locks stack huge Speed Bonus XP.',
    shotClockSec: 15,
    doubleFinalRound: false,
  },
  {
    id: 'double-stakes',
    label: 'Double Stakes',
    badge: 'Q5 = 2X',
    description: 'Standard pace, but Question 5 is a 2X Final Round worth double Arena Points.',
    shotClockSec: null,
    doubleFinalRound: true,
  },
] as const;

export function getArenaFormatMeta(format?: ArenaFormat): ArenaFormatMeta {
  return ARENA_FORMATS.find((item) => item.id === format) ?? ARENA_FORMATS[0];
}

export interface SkillArenaTheme {
  tagline: string;
  modeName: string;
  accent: 'lime' | 'orange';
}

export function getSkillArenaTheme(skill: BattleSkill): SkillArenaTheme {
  switch (skill) {
    case 'vocabulary':
      return { modeName: 'Word Blitz', tagline: 'Rapid synonym & precision sprint', accent: 'lime' };
    case 'grammar':
      return { modeName: 'Syntax Duel', tagline: 'Sharp tense & usage showdown', accent: 'lime' };
    case 'reading':
      return { modeName: 'Speed Reader', tagline: '1 paragraph rapid insight race', accent: 'orange' };
    case 'listening':
      return { modeName: 'Echo Clash', tagline: 'Ear-training comprehension race', accent: 'lime' };
    case 'writing':
      return { modeName: 'Craft Arena', tagline: 'Tone, structure & rhetoric clash', accent: 'orange' };
    case 'life-skills':
      return { modeName: 'Decision Room', tagline: 'Tactical scenario duel', accent: 'orange' };
    case 'speaking':
      return { modeName: 'Speaking Hub', tagline: 'Speed game, Role Play, Debates & GD', accent: 'lime' };
  }
}

export interface ReactionMeta {
  code: ReactionCode;
  label: string;
  callout: string;
}

export const BATTLE_REACTIONS: readonly ReactionMeta[] = [
  { code: 'gl', label: 'GL!', callout: 'Good luck!' },
  { code: 'nice', label: 'NICE', callout: 'Nice pace!' },
  { code: 'hurry', label: 'HURRY', callout: 'Clock is ticking!' },
  { code: 'whoa', label: 'WHOA', callout: 'So close!' },
  { code: 'gg', label: 'GG', callout: 'Good game!' },
] as const;

export function getReactionMeta(code: ReactionCode): ReactionMeta {
  return BATTLE_REACTIONS.find((r) => r.code === code) ?? BATTLE_REACTIONS[0];
}

export interface BattleFeedEvent {
  id: string;
  senderId: string;
  senderName: string;
  kind: 'reaction' | 'powerup';
  code: ReactionCode | PowerUpType;
  createdAt: number;
}

export function getPowerUpLabel(type: PowerUpType): string {
  switch (type) {
    case 'fiftyFifty': return '50/50';
    case 'timeBoost': return '+10s Freeze';
    case 'doublePoints': return '2X Boost';
  }
}

export function getPowerUpDescription(type: PowerUpType): string {
  switch (type) {
    case 'fiftyFifty': return 'Eliminates 2 wrong choices';
    case 'timeBoost': return 'Adds +10s or pauses speed decay';
    case 'doublePoints': return 'Doubles Arena Points on this question';
  }
}

export interface ArenaRankTier {
  id: string;
  name: string;
  minXp: number;
  tone: 'neutral' | 'lime' | 'orange';
}

export const ARENA_RANK_TIERS: readonly ArenaRankTier[] = [
  { id: 'rookie', name: 'Rookie', minXp: 0, tone: 'neutral' },
  { id: 'challenger', name: 'Challenger', minXp: 200, tone: 'neutral' },
  { id: 'contender', name: 'Contender', minXp: 500, tone: 'lime' },
  { id: 'tactician', name: 'Tactician', minXp: 900, tone: 'lime' },
  { id: 'ace', name: 'Ace', minXp: 1450, tone: 'orange' },
  { id: 'champion', name: 'Champion', minXp: 2100, tone: 'orange' },
  { id: 'grandmaster', name: 'Grandmaster', minXp: 3000, tone: 'lime' },
] as const;

export function getRankForXp(xp: number): {
  current: ArenaRankTier;
  next: ArenaRankTier | null;
  progressPercent: number;
  xpToNext: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let idx = 0;
  for (let i = 0; i < ARENA_RANK_TIERS.length; i += 1) {
    if (safeXp >= ARENA_RANK_TIERS[i].minXp) idx = i;
  }
  const current = ARENA_RANK_TIERS[idx];
  const next = ARENA_RANK_TIERS[idx + 1] ?? null;
  if (!next) {
    return { current, next: null, progressPercent: 100, xpToNext: 0 };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  const progressPercent = Math.min(100, Math.round(((safeXp - current.minXp) / span) * 100));
  return { current, next, progressPercent, xpToNext: Math.max(0, next.minXp - safeXp) };
}

export type ArenaBadgeId =
  | 'first-win'
  | 'hot-streak'
  | 'speed-demon'
  | 'perfectionist'
  | 'double-down'
  | 'all-rounder'
  | 'veteran'
  | 'blitz-runner';

export interface ArenaBadgeDef {
  id: ArenaBadgeId;
  label: string;
  desc: string;
  shortCode: string;
}

export const ARENA_BADGES: readonly ArenaBadgeDef[] = [
  { id: 'first-win', label: 'First Blood', desc: 'Win your first Live Battle duel.', shortCode: '1ST' },
  { id: 'hot-streak', label: 'On Fire', desc: 'Reach a 3-win battle streak.', shortCode: '3X' },
  { id: 'speed-demon', label: 'Lightning Lock', desc: 'Finish a 5-MCQ duel in under 25s.', shortCode: 'FAST' },
  { id: 'perfectionist', label: 'Perfectionist', desc: 'Score 5/5 in any duel.', shortCode: '5/5' },
  { id: 'double-down', label: 'High Roller', desc: 'Win a Double Stakes duel.', shortCode: '2X' },
  { id: 'all-rounder', label: 'All-Rounder', desc: 'Win duels in 3 different skills.', shortCode: '3SK' },
  { id: 'veteran', label: 'Arena Regular', desc: 'Complete 5 Live Battle duels.', shortCode: '5B' },
  { id: 'blitz-runner', label: 'Blitz Runner', desc: 'Finish a Speed Blitz duel.', shortCode: 'BLZ' },
] as const;

export interface ArenaPlayerProfile {
  xp: number;
  currentWinStreak: number;
  bestWinStreak: number;
  winsBySkill: Partial<Record<BattleSkill, number>>;
  unlockedBadges: ArenaBadgeId[];
  dailyClaims: Record<string, boolean>;
  dailyProgress: Record<string, { matches: number; wins: number; skillWins: Partial<Record<BattleSkill, number>> }>;
  totalBattlesRewarded: number;
}

const ARENA_PROFILE_PREFIX = 'clsl:arena-profile:v1:';
const NON_SPEAKING_SKILLS: readonly BattleSkill[] = [
  'vocabulary',
  'grammar',
  'reading',
  'listening',
  'writing',
  'life-skills',
] as const;

export function createEmptyArenaProfile(): ArenaPlayerProfile {
  return {
    xp: 0,
    currentWinStreak: 0,
    bestWinStreak: 0,
    winsBySkill: {},
    unlockedBadges: [],
    dailyClaims: {},
    dailyProgress: {},
    totalBattlesRewarded: 0,
  };
}

function getProfileKey(playerId: string): string {
  const safeId = (playerId || 'GUEST').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return `${ARENA_PROFILE_PREFIX}${safeId}`;
}

export function loadArenaProfile(playerId: string): ArenaPlayerProfile {
  try {
    const raw = window.localStorage.getItem(getProfileKey(playerId));
    if (!raw) return createEmptyArenaProfile();
    const parsed = JSON.parse(raw) as Partial<ArenaPlayerProfile>;
    return {
      xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, parsed.xp) : 0,
      currentWinStreak: typeof parsed.currentWinStreak === 'number' ? Math.max(0, parsed.currentWinStreak) : 0,
      bestWinStreak: typeof parsed.bestWinStreak === 'number' ? Math.max(0, parsed.bestWinStreak) : 0,
      winsBySkill: parsed.winsBySkill && typeof parsed.winsBySkill === 'object' ? parsed.winsBySkill : {},
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : [],
      dailyClaims: parsed.dailyClaims && typeof parsed.dailyClaims === 'object' ? parsed.dailyClaims : {},
      dailyProgress: parsed.dailyProgress && typeof parsed.dailyProgress === 'object' ? parsed.dailyProgress : {},
      totalBattlesRewarded: typeof parsed.totalBattlesRewarded === 'number' ? Math.max(0, parsed.totalBattlesRewarded) : 0,
    };
  } catch {
    return createEmptyArenaProfile();
  }
}

export function saveArenaProfile(playerId: string, profile: ArenaPlayerProfile): void {
  try {
    window.localStorage.setItem(getProfileKey(playerId), JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors.
  }
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface DailyArenaChallenge {
  dayKey: string;
  skill: BattleSkill;
  title: string;
  goalType: 'matches' | 'skill-win';
  target: number;
  bonusXp: number;
}

export function getDailyArenaChallenge(date = new Date()): DailyArenaChallenge {
  const dayKey = getTodayKey(date);
  let hash = 0;
  for (let i = 0; i < dayKey.length; i += 1) {
    hash = (hash * 31 + dayKey.charCodeAt(i)) >>> 0;
  }
  const skill = NON_SPEAKING_SKILLS[hash % NON_SPEAKING_SKILLS.length];
  const label =
    skill === 'life-skills'
      ? 'Life Skills'
      : skill.charAt(0).toUpperCase() + skill.slice(1);
  if (hash % 2 === 0) {
    return {
      dayKey,
      skill,
      title: `Play 2 Live Battles today`,
      goalType: 'matches',
      target: 2,
      bonusXp: 120,
    };
  }
  return {
    dayKey,
    skill,
    title: `Win 1 ${label} duel today`,
    goalType: 'skill-win',
    target: 1,
    bonusXp: 120,
  };
}

export function getDailyChallengeProgress(
  profile: ArenaPlayerProfile,
  challenge: DailyArenaChallenge,
): { current: number; target: number; completed: boolean; claimed: boolean } {
  const bucket = profile.dailyProgress[challenge.dayKey] ?? { matches: 0, wins: 0, skillWins: {} };
  const current =
    challenge.goalType === 'matches'
      ? bucket.matches
      : bucket.skillWins[challenge.skill] ?? 0;
  const claimed = Boolean(profile.dailyClaims[challenge.dayKey]);
  return {
    current: Math.min(challenge.target, current),
    target: challenge.target,
    completed: current >= challenge.target,
    claimed,
  };
}

export const FAST_LOCK_THRESHOLD_MS = 8000;

export function countFastLocks(questionMs: number[], frozenIndices?: number[]): number {
  const frozenSet = new Set(frozenIndices ?? []);
  return questionMs.reduce(
    (sum, ms, idx) => sum + (ms <= FAST_LOCK_THRESHOLD_MS || frozenSet.has(idx) ? 1 : 0),
    0,
  );
}

export function computeArenaPoints(params: {
  answers: Array<-1 | 0 | 1 | 2 | 3>;
  correctIndices: number[];
  questionMs: number[];
  arenaFormat: ArenaFormat;
  doubleStakes?: boolean;
  doubleBoostIndex: number | null;
  frozenIndices?: number[];
}): { totalPoints: number; perQuestion: number[] } {
  const frozenSet = new Set(params.frozenIndices ?? []);
  const hasDoubleStakes = Boolean(params.doubleStakes || params.arenaFormat === 'double-stakes');
  const perQuestion = params.correctIndices.map((correctIdx, idx) => {
    const picked = params.answers[idx] ?? -1;
    if (picked !== correctIdx) return 0;
    let base = 100;
    const ms = params.questionMs[idx] ?? 12000;
    const speedBonus = ms <= FAST_LOCK_THRESHOLD_MS || frozenSet.has(idx) ? 50 : Math.max(0, Math.round((12000 - ms) / 240));
    base += speedBonus;
    const isFinalBoss = hasDoubleStakes && idx === params.correctIndices.length - 1;
    if (isFinalBoss) base *= 2;
    if (params.doubleBoostIndex === idx) base *= 2;
    return base;
  });
  return {
    totalPoints: perQuestion.reduce((a, b) => a + b, 0),
    perQuestion,
  };
}

export interface BattleXpBreakdown {
  baseXp: number;
  accuracyXp: number;
  outcomeXp: number;
  speedXp: number;
  streakXp: number;
  powerUpXp: number;
  dailyChallengeXp: number;
  totalXp: number;
  previousRank: ArenaRankTier;
  newRank: ArenaRankTier;
  rankedUp: boolean;
  newlyUnlockedBadges: ArenaBadgeDef[];
  nextStreak: number;
  arenaPoints: number;
}

export function applyCompletedBattleToProfile(params: {
  playerId: string;
  skill: BattleSkill;
  outcome: 'win' | 'loss' | 'draw';
  score: number;
  totalQuestions: number;
  playerTotalMs: number;
  fastLockCount: number;
  arenaFormat: ArenaFormat;
  doubleStakes?: boolean;
  usedDoubleHit: boolean;
  totalBattlesAfter: number;
  now?: Date;
}): { profile: ArenaPlayerProfile; breakdown: BattleXpBreakdown } {
  const prev = loadArenaProfile(params.playerId);
  const prevRank = getRankForXp(prev.xp).current;
  const challenge = getDailyArenaChallenge(params.now);
  const dayKey = challenge.dayKey;
  const hasDoubleStakes = Boolean(params.doubleStakes || params.arenaFormat === 'double-stakes');

  const baseXp = 40;
  const accuracyXp = Math.max(0, params.score) * 20;
  const outcomeXp = params.outcome === 'win' ? 60 : params.outcome === 'draw' ? 25 : 0;
  const speedXp = Math.max(0, params.fastLockCount) * 10;
  const nextStreak = params.outcome === 'win' ? prev.currentWinStreak + 1 : 0;
  const streakXp = params.outcome === 'win' && nextStreak >= 2 ? Math.min(100, (nextStreak - 1) * 25) : 0;
  const powerUpXp = (params.usedDoubleHit ? 30 : 0) + (hasDoubleStakes && params.outcome === 'win' ? 30 : 0);

  const prevDay = prev.dailyProgress[dayKey] ?? { matches: 0, wins: 0, skillWins: {} };
  const nextDay = {
    matches: prevDay.matches + 1,
    wins: prevDay.wins + (params.outcome === 'win' ? 1 : 0),
    skillWins: {
      ...prevDay.skillWins,
      ...(params.outcome === 'win'
        ? { [params.skill]: (prevDay.skillWins[params.skill] ?? 0) + 1 }
        : {}),
    },
  };

  const nextWinsBySkill = {
    ...prev.winsBySkill,
    ...(params.outcome === 'win'
      ? { [params.skill]: (prev.winsBySkill[params.skill] ?? 0) + 1 }
      : {}),
  };

  const nextProfile: ArenaPlayerProfile = {
    ...prev,
    currentWinStreak: nextStreak,
    bestWinStreak: Math.max(prev.bestWinStreak, nextStreak),
    winsBySkill: nextWinsBySkill,
    dailyProgress: { ...prev.dailyProgress, [dayKey]: nextDay },
    totalBattlesRewarded: Math.max(prev.totalBattlesRewarded + 1, params.totalBattlesAfter),
  };

  const challengeState = getDailyChallengeProgress(nextProfile, challenge);
  let dailyChallengeXp = 0;
  if (challengeState.completed && !challengeState.claimed) {
    dailyChallengeXp = challenge.bonusXp;
    nextProfile.dailyClaims = { ...nextProfile.dailyClaims, [dayKey]: true };
  }

  const totalXp = baseXp + accuracyXp + outcomeXp + speedXp + streakXp + powerUpXp + dailyChallengeXp;
  nextProfile.xp = prev.xp + totalXp;

  // Evaluate newly unlocked badges
  const badgeSet = new Set<ArenaBadgeId>(prev.unlockedBadges);
  const unlock = (id: ArenaBadgeId) => {
    badgeSet.add(id);
  };

  if (params.outcome === 'win') unlock('first-win');
  if (nextStreak >= 3) unlock('hot-streak');
  if (params.totalQuestions >= 5 && params.playerTotalMs > 0 && params.playerTotalMs < 25_000) {
    unlock('speed-demon');
  }
  if (params.totalQuestions >= 5 && params.score === params.totalQuestions) {
    unlock('perfectionist');
  }
  if (hasDoubleStakes && params.outcome === 'win') {
    unlock('double-down');
  }
  if (Object.values(nextWinsBySkill).filter((v) => (v ?? 0) > 0).length >= 3) {
    unlock('all-rounder');
  }
  if (nextProfile.totalBattlesRewarded >= 5) {
    unlock('veteran');
  }
  if (params.arenaFormat === 'blitz') {
    unlock('blitz-runner');
  }

  const newlyUnlockedIds = Array.from(badgeSet).filter((id) => !prev.unlockedBadges.includes(id));
  nextProfile.unlockedBadges = Array.from(badgeSet);

  const newRank = getRankForXp(nextProfile.xp).current;
  saveArenaProfile(params.playerId, nextProfile);

  return {
    profile: nextProfile,
    breakdown: {
      baseXp,
      accuracyXp,
      outcomeXp,
      speedXp,
      streakXp,
      powerUpXp,
      dailyChallengeXp,
      totalXp,
      previousRank: prevRank,
      newRank,
      rankedUp: newRank.id !== prevRank.id,
      newlyUnlockedBadges: ARENA_BADGES.filter((b) => newlyUnlockedIds.includes(b.id)),
      nextStreak,
      arenaPoints: 0,
    },
  };
}

/**
 * Picks 2 wrong MCQ option indices deterministically (never eliminates the correct answer!).
 */
export function pickFiftyFiftyEliminations(
  correctIndex: 0 | 1 | 2 | 3,
  seed: number,
  questionIndex: number,
): number[] {
  const wrong = ([0, 1, 2, 3] as const).filter((i) => i !== correctIndex);
  const rot = Math.abs(seed + questionIndex * 37) % wrong.length;
  return [wrong[rot], wrong[(rot + 1) % wrong.length]].sort((a, b) => a - b);
}

export function computeHeadToHeadRecord(
  history: LiveBattleRecord[],
  opponentId?: string,
  opponentName?: string,
): { wins: number; losses: number; ties: number; total: number } {
  let wins = 0;
  let losses = 0;
  let ties = 0;
  const targetName = (opponentName ?? '').trim().toLowerCase();
  for (const item of history) {
    const idMatch = Boolean(opponentId && item.opponentId && item.opponentId === opponentId);
    const nameMatch = Boolean(targetName && item.opponentName.trim().toLowerCase() === targetName);
    if (!idMatch && !nameMatch) continue;
    const effective = item.playerScore === item.opponentScore ? 'draw' : item.outcome;
    if (effective === 'win') wins += 1;
    else if (effective === 'loss') losses += 1;
    else ties += 1;
  }
  return { wins, losses, ties, total: wins + losses + ties };
}
