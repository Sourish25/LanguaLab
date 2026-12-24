import { getQuestionTopic, topicKey } from './topics';
import type {
  ActiveSkill,
  AllSkill,
  Assignment,
  AssignmentStatusReport,
  Difficulty,
  LanguaLabState,
  MistakeRecord,
  Question,
  SectionNumber,
  SkillLevelReport,
} from '../types/domain';

export const ACTIVE_SKILLS: readonly ActiveSkill[] = [
  'grammar',
  'vocabulary',
  'listening',
  'reading',
];

export const ALL_SKILLS: readonly AllSkill[] = [
  'vocabulary',
  'grammar',
  'listening',
  'speaking',
  'reading',
  'writing',
];

export function difficultyDisplayLabel(difficulty: Difficulty | 'mixed'): string {
  switch (difficulty) {
    case 'easy': return 'Foundational';
    case 'medium': return 'Independent';
    case 'hard': return 'Proficient';
    case 'mixed': return 'Mixed';
  }
}

export const SKILL_META: Record<
  ActiveSkill,
  { label: string; formatLabel: string; shortDescription: string }
> = {
  grammar: {
    label: 'Grammar',
    formatLabel: 'MCQ Questions',
    shortDescription: 'Sentence structure, verb tense, agreement, and clause precision.',
  },
  vocabulary: {
    label: 'Vocabulary',
    formatLabel: 'MCQ Questions',
    shortDescription: 'Contextual nuance, academic collocations, and lexical accuracy.',
  },
  listening: {
    label: 'Listening',
    formatLabel: 'Echo Dictation + Video MCQ',
    shortDescription: 'Sentence dictation, Echo Gap cloze, Shadow Read, and YouTube lessons.',
  },
  reading: {
    label: 'Reading',
    formatLabel: 'Chronicle Digest + MCQ',
    shortDescription: 'Curated essays, articles, case studies, Margin Lens, and MCQs.',
  },
};

export const ALL_SKILL_LABELS: Record<AllSkill, string> = {
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  listening: 'Listening',
  reading: 'Reading',
  writing: 'Writing',
  speaking: 'Speaking',
};

export function getSkillLabel(skill: AllSkill): string {
  return ALL_SKILL_LABELS[skill];
}

export const DIFFICULTY_WEIGHT: Record<Difficulty, number> = {
  easy: 1,
  medium: 2,
  hard: 3,
};

const LEVEL_TIER_NAMES: Record<1 | 2 | 3, string> = {
  1: 'Foundation',
  2: 'Core',
  3: 'Mastery',
};

export interface ThreeLevelStatus {
  level: 1 | 2 | 3;
  maxLevel: 3;
  tierName: string;
  levelCompletionPercent: number;
  levelCompletedCount: number;
  levelTotalCount: number;
}

export function computeThreeLevelStatus(
  easyCompleted: number,
  easyTotal: number,
  medCompleted: number,
  medTotal: number,
  hardCompleted: number,
  hardTotal: number,
): ThreeLevelStatus {
  const total = easyTotal + medTotal + hardTotal;
  if (total === 0) {
    return {
      level: 1,
      maxLevel: 3,
      tierName: LEVEL_TIER_NAMES[1],
      levelCompletionPercent: 0,
      levelCompletedCount: 0,
      levelTotalCount: 0,
    };
  }

  if (easyTotal > 0 && easyCompleted < easyTotal) {
    return {
      level: 1,
      maxLevel: 3,
      tierName: LEVEL_TIER_NAMES[1],
      levelCompletionPercent: Math.round((easyCompleted / easyTotal) * 100),
      levelCompletedCount: easyCompleted,
      levelTotalCount: easyTotal,
    };
  }

  if (medTotal > 0 && medCompleted < medTotal) {
    return {
      level: 2,
      maxLevel: 3,
      tierName: LEVEL_TIER_NAMES[2],
      levelCompletionPercent: Math.round((medCompleted / medTotal) * 100),
      levelCompletedCount: medCompleted,
      levelTotalCount: medTotal,
    };
  }

  if (hardTotal > 0) {
    return {
      level: 3,
      maxLevel: 3,
      tierName: LEVEL_TIER_NAMES[3],
      levelCompletionPercent: Math.round((hardCompleted / hardTotal) * 100),
      levelCompletedCount: hardCompleted,
      levelTotalCount: hardTotal,
    };
  }

  const doneCount = medTotal > 0 ? medCompleted : easyCompleted;
  const doneTotal = medTotal > 0 ? medTotal : easyTotal;
  return {
    level: 3,
    maxLevel: 3,
    tierName: LEVEL_TIER_NAMES[3],
    levelCompletionPercent: 100,
    levelCompletedCount: doneCount,
    levelTotalCount: doneTotal,
  };
}

export function difficultyToLevelNumber(difficulty: Difficulty): 1 | 2 | 3 {
  return difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3;
}

export function computeSkillLevels(state: LanguaLabState): SkillLevelReport[] {
  return ACTIVE_SKILLS.map((skill) => {
    const stat = state.skillStats[skill];
    const meta = SKILL_META[skill];
    const pool = state.bank.filter((q) => q.skill === skill);
    const skillMistakes = state.mistakes.filter((m) => m.skill === skill);
    const unresolvedIds = new Set(
      skillMistakes.filter((m) => m.status === 'unresolved').map((m) => m.questionId),
    );
    const unresolvedMistakes = skillMistakes.filter((m) => m.status === 'unresolved').length;

    const answeredIds = Array.from(new Set(stat.answeredIds));
    const correctIds = new Set(stat.correctIds);
    const answeredCount = answeredIds.length;
    const isCompleted = (q: Question) => correctIds.has(q.id) && !unresolvedIds.has(q.id);

    const easyPool = pool.filter((q) => q.difficulty === 'easy');
    const medPool = pool.filter((q) => q.difficulty === 'medium');
    const hardPool = pool.filter((q) => q.difficulty === 'hard');

    const threeLevel = computeThreeLevelStatus(
      easyPool.filter(isCompleted).length,
      easyPool.length,
      medPool.filter(isCompleted).length,
      medPool.length,
      hardPool.filter(isCompleted).length,
      hardPool.length,
    );

    let correctCount = 0;
    for (const id of answeredIds) {
      if (correctIds.has(id)) correctCount += 1;
    }
    const accuracyPercent =
      answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : null;

    let statusNote = '';
    if (unresolvedMistakes > 0) {
      statusNote = `${unresolvedMistakes} unresolved mistake(s) pending clearance.`;
    } else if (answeredCount === 0 && threeLevel.level === 1) {
      statusNote = `Start Level 1 (${threeLevel.levelCompletedCount}/${threeLevel.levelTotalCount} completed).`;
    } else if (threeLevel.level === 1) {
      statusNote = `Complete Level 1 to reach Level 2 (${threeLevel.levelCompletedCount}/${threeLevel.levelTotalCount}).`;
    } else if (threeLevel.level === 2) {
      statusNote = `Complete Level 2 to reach Level 3 (${threeLevel.levelCompletedCount}/${threeLevel.levelTotalCount}).`;
    } else if (threeLevel.levelCompletionPercent < 100) {
      statusNote = `Level 3 in progress (${threeLevel.levelCompletedCount}/${threeLevel.levelTotalCount} completed).`;
    } else {
      statusNote = 'Level 3 completed with zero pending mistakes.';
    }

    return {
      skill,
      label: meta.label,
      formatLabel: meta.formatLabel,
      level: threeLevel.level,
      maxLevel: threeLevel.maxLevel,
      tierName: threeLevel.tierName,
      levelCompletionPercent: threeLevel.levelCompletionPercent,
      levelCompletedCount: threeLevel.levelCompletedCount,
      levelTotalCount: threeLevel.levelTotalCount,
      answeredCount,
      accuracyPercent,
      unresolvedMistakes,
      statusNote,
    };
  });
}

export interface UnifiedSkillCardReport {
  skill: AllSkill;
  label: string;
  formatLabel: string;
  level: 1 | 2 | 3;
  maxLevel: 3;
  tierName: string;
  levelCompletionPercent: number;
  levelCompletedCount: number;
  levelTotalCount: number;
  completionPercent: number;
  completedCount: number;
  totalCount: number;
  stageSummary: string;
  metrics: string[];
  unresolvedMistakes: number;
  statusNote: string;
  actionLabel: string;
  metaSummary: string;
}

export interface ProgressiveTierProgress {
  difficulty: Difficulty;
  stageNumber: 1 | 2 | 3;
  stageLabel: string;
  total: number;
  completed: number;
  unseen: number;
  unresolved: number;
  unlocked: boolean;
  isComplete: boolean;
}

export interface SkillTopicBreakdown {
  topic: string;
  total: number;
  completed: number;
  completionPercent: number;
  answered: number;
  correct: number;
  accuracyPercent: number | null;
  unresolvedMistakes: number;
  unlockedTotal: number;
  unlockedCompleted: number;
  unlockedCompletionPercent: number;
  unlockedAnswered: number;
  unlockedCorrect: number;
  unlockedAccuracyPercent: number | null;
  unlockedUnresolvedMistakes: number;
  lockedHigherCount: number;
}

export interface SkillDetailAnalytics {
  skill: ActiveSkill;
  label: string;
  formatLabel: string;
  shortDescription: string;
  level: 1 | 2 | 3;
  maxLevel: 3;
  tierName: string;
  levelCompletionPercent: number;
  levelCompletedCount: number;
  levelTotalCount: number;
  completionPercent: number;
  completedCount: number;
  totalCount: number;
  answeredCount: number;
  correctCount: number;
  accuracyPercent: number | null;
  unresolvedMistakes: number;
  clearedMistakes: number;
  blockedSectionsCount: number;
  tiers: [ProgressiveTierProgress, ProgressiveTierProgress, ProgressiveTierProgress];
  activeTier: ProgressiveTierProgress | null;
  topicBreakdowns: SkillTopicBreakdown[];
  attemptTrend: Array<{
    attemptId: string;
    title: string;
    accuracyRatio: number;
    missRatio: number;
    hits: number;
    total: number;
    avgTimeMs: number;
  }>;
}

export interface WritingSkillAnalytics {
  level: 1 | 2 | 3;
  maxLevel: 3;
  tierName: string;
  levelCompletionPercent: number;
  levelCompletedCount: number;
  levelTotalCount: number;
  completionPercent: number;
  completedTopics: number;
  totalTopics: number;
  totalSubmissions: number;
  verifiedSubmissions: number;
  flaggedSubmissions: number;
  reviewedSubmissions: number;
  originalRatePercent: number | null;
  averageWords: number | null;
}

export interface SpeakingSkillAnalytics {
  level: 1 | 2 | 3;
  maxLevel: 3;
  tierName: string;
  levelCompletionPercent: number;
  levelCompletedCount: number;
  levelTotalCount: number;
  completionPercent: number;
  completedParagraphs: number;
  totalParagraphs: number;
  totalSessions: number;
  verifiedSessions: number;
  flaggedSessions: number;
  reviewedSessions: number;
  avgMatchPercent: number | null;
  avgWpm: number | null;
}

const STAGE_META: Record<Difficulty, { stageNumber: 1 | 2 | 3; stageLabel: string }> = {
  easy: { stageNumber: 1, stageLabel: 'Foundational' },
  medium: { stageNumber: 2, stageLabel: 'Independent' },
  hard: { stageNumber: 3, stageLabel: 'Proficient' },
};

export function computeSkillDetailAnalytics(
  state: LanguaLabState,
  skill: ActiveSkill,
): SkillDetailAnalytics {
  const meta = SKILL_META[skill];
  const pool = state.bank.filter((q) => q.skill === skill);
  const stat = state.skillStats[skill];
  const answeredSet = new Set(stat.answeredIds);
  const correctSet = new Set(stat.correctIds);
  const seenSet = new Set(state.seenQuestionIds);
  const skillMistakes = state.mistakes.filter((m) => m.skill === skill);
  const unresolvedMistakeIds = new Set(
    skillMistakes.filter((m) => m.status === 'unresolved').map((m) => m.questionId),
  );
  const unresolvedMistakes = skillMistakes.filter((m) => m.status === 'unresolved').length;
  const clearedMistakes = skillMistakes.filter((m) => m.status === 'cleared').length;
  const blockedSectionsCount = buildMistakeReminders(skillMistakes).length;

  const isCompletedQuestion = (q: Question) =>
    correctSet.has(q.id) && !unresolvedMistakeIds.has(q.id);

  let completedCount = 0;
  let answeredCount = 0;
  let correctCount = 0;

  for (const q of pool) {
    if (isCompletedQuestion(q)) completedCount += 1;
    if (answeredSet.has(q.id)) {
      answeredCount += 1;
      if (correctSet.has(q.id)) correctCount += 1;
    }
  }

  const completionPercent =
    pool.length > 0 ? Math.round((completedCount / pool.length) * 100) : 0;
  const accuracyPercent =
    answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : null;

  let priorTiersComplete = true;
  const tierList = (['easy', 'medium', 'hard'] as const).map((diff) => {
    const tierPool = pool.filter((q) => q.difficulty === diff);
    const tierCompleted = tierPool.filter(isCompletedQuestion).length;
    const tierUnseen = tierPool.filter((q) => !seenSet.has(q.id)).length;
    const tierUnresolved = tierPool.filter((q) => unresolvedMistakeIds.has(q.id)).length;
    const isComplete = tierPool.length === 0 || tierCompleted >= tierPool.length;
    const unlocked = priorTiersComplete;
    if (!isComplete) {
      priorTiersComplete = false;
    }
    return {
      difficulty: diff,
      stageNumber: STAGE_META[diff].stageNumber,
      stageLabel: STAGE_META[diff].stageLabel,
      total: tierPool.length,
      completed: tierCompleted,
      unseen: tierUnseen,
      unresolved: tierUnresolved,
      unlocked,
      isComplete,
    };
  }) as [ProgressiveTierProgress, ProgressiveTierProgress, ProgressiveTierProgress];

  const activeTier = tierList.find((t) => t.total > 0 && !t.isComplete) ?? null;

  const threeLevel = computeThreeLevelStatus(
    tierList[0].completed,
    tierList[0].total,
    tierList[1].completed,
    tierList[1].total,
    tierList[2].completed,
    tierList[2].total,
  );

  const unlockedDifficultySet = new Set<Difficulty>(
    tierList.filter((t) => t.unlocked).map((t) => t.difficulty),
  );

  const topicMap = new Map<
    string,
    {
      topic: string;
      total: number;
      completed: number;
      answered: number;
      correct: number;
      unresolvedMistakes: number;
      unlockedTotal: number;
      unlockedCompleted: number;
      unlockedAnswered: number;
      unlockedCorrect: number;
      unlockedUnresolvedMistakes: number;
      lockedHigherCount: number;
    }
  >();

  for (const q of pool) {
    const topicName = getQuestionTopic(q);
    const key = topicKey(topicName);
    const bucket = topicMap.get(key) ?? {
      topic: topicName,
      total: 0,
      completed: 0,
      answered: 0,
      correct: 0,
      unresolvedMistakes: 0,
      unlockedTotal: 0,
      unlockedCompleted: 0,
      unlockedAnswered: 0,
      unlockedCorrect: 0,
      unlockedUnresolvedMistakes: 0,
      lockedHigherCount: 0,
    };
    const qUnlocked = unlockedDifficultySet.has(q.difficulty);
    bucket.total += 1;
    if (isCompletedQuestion(q)) bucket.completed += 1;
    if (answeredSet.has(q.id)) {
      bucket.answered += 1;
      if (correctSet.has(q.id)) bucket.correct += 1;
    }
    if (unresolvedMistakeIds.has(q.id)) bucket.unresolvedMistakes += 1;

    if (qUnlocked) {
      bucket.unlockedTotal += 1;
      if (isCompletedQuestion(q)) bucket.unlockedCompleted += 1;
      if (answeredSet.has(q.id)) {
        bucket.unlockedAnswered += 1;
        if (correctSet.has(q.id)) bucket.unlockedCorrect += 1;
      }
      if (unresolvedMistakeIds.has(q.id)) bucket.unlockedUnresolvedMistakes += 1;
    } else {
      bucket.lockedHigherCount += 1;
    }
    topicMap.set(key, bucket);
  }

  const topicBreakdowns: SkillTopicBreakdown[] = Array.from(topicMap.values())
    .map((b) => ({
      topic: b.topic,
      total: b.total,
      completed: b.completed,
      completionPercent: b.total > 0 ? Math.round((b.completed / b.total) * 100) : 0,
      answered: b.answered,
      correct: b.correct,
      accuracyPercent: b.answered > 0 ? Math.round((b.correct / b.answered) * 100) : null,
      unresolvedMistakes: b.unresolvedMistakes,
      unlockedTotal: b.unlockedTotal,
      unlockedCompleted: b.unlockedCompleted,
      unlockedCompletionPercent:
        b.unlockedTotal > 0 ? Math.round((b.unlockedCompleted / b.unlockedTotal) * 100) : 0,
      unlockedAnswered: b.unlockedAnswered,
      unlockedCorrect: b.unlockedCorrect,
      unlockedAccuracyPercent:
        b.unlockedAnswered > 0 ? Math.round((b.unlockedCorrect / b.unlockedAnswered) * 100) : null,
      unlockedUnresolvedMistakes: b.unlockedUnresolvedMistakes,
      lockedHigherCount: b.lockedHigherCount,
    }))
    .sort((a, b) => b.unresolvedMistakes - a.unresolvedMistakes || a.topic.localeCompare(b.topic));

  const poolIdSet = new Set(pool.map((q) => q.id));
  const attemptTrend = state.attempts
    .map((att) => {
      const details = (att.questionDetails ?? []).filter((d) => d.skill === skill);
      if (details.length > 0) {
        const hits = details.filter((d) => d.isCorrect).length;
        const totalTimeMs = details.reduce(
          (sum, d) => sum + (Number.isFinite(d.timeSpentMs) && d.timeSpentMs > 0 ? d.timeSpentMs : 0),
          0,
        );
        return {
          attemptId: att.id,
          title: att.assignmentTitle,
          accuracyRatio: hits / details.length,
          missRatio: (details.length - hits) / details.length,
          hits,
          total: details.length,
          avgTimeMs: Math.round(totalTimeMs / details.length),
        };
      }
      const matchingIds = att.questionIds.filter((id) => poolIdSet.has(id));
      if (matchingIds.length === 0) return null;
      const wrongSet = new Set(att.wrongQuestionIds);
      const misses = matchingIds.filter((id) => wrongSet.has(id)).length;
      const hits = matchingIds.length - misses;
      const dur = att.totalDurationMs ?? 0;
      const avgPerQ =
        att.totalQuestions > 0 && Number.isFinite(dur) && dur > 0
          ? Math.round(dur / att.totalQuestions)
          : 0;
      return {
        attemptId: att.id,
        title: att.assignmentTitle,
        accuracyRatio: hits / matchingIds.length,
        missRatio: misses / matchingIds.length,
        hits,
        total: matchingIds.length,
        avgTimeMs: avgPerQ,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .slice(-8);

  return {
    skill,
    label: meta.label,
    formatLabel: meta.formatLabel,
    shortDescription: meta.shortDescription,
    level: threeLevel.level,
    maxLevel: threeLevel.maxLevel,
    tierName: threeLevel.tierName,
    levelCompletionPercent: threeLevel.levelCompletionPercent,
    levelCompletedCount: threeLevel.levelCompletedCount,
    levelTotalCount: threeLevel.levelTotalCount,
    completionPercent,
    completedCount,
    totalCount: pool.length,
    answeredCount,
    correctCount,
    accuracyPercent,
    unresolvedMistakes,
    clearedMistakes,
    blockedSectionsCount,
    tiers: tierList,
    activeTier,
    topicBreakdowns,
    attemptTrend,
  };
}

export function computeWritingAnalytics(state: LanguaLabState): WritingSkillAnalytics {
  const prompts = state.writingPrompts ?? [];
  const subs = state.writingSubmissions ?? [];
  const validSubs = subs.filter((s) => !s.authorship?.flagged);
  const flaggedSubmissions = subs.length - validSubs.length;
  const completedPromptIds = new Set(validSubs.map((s) => s.promptId));
  const completedTopics = prompts.filter((p) => completedPromptIds.has(p.id)).length;
  const completionPercent =
    prompts.length > 0 ? Math.round((completedTopics / prompts.length) * 100) : 0;
  const reviewedSubmissions = validSubs.filter((s) => Boolean(s.teacherFeedback)).length;
  const originalRatePercent =
    subs.length > 0 ? Math.round((validSubs.length / subs.length) * 100) : null;
  const averageWords =
    validSubs.length > 0
      ? Math.round(validSubs.reduce((sum, s) => sum + s.wordCount, 0) / validSubs.length)
      : null;

  const easyPrompts = prompts.filter((p) => (p.difficulty ?? 'easy') === 'easy');
  const medPrompts = prompts.filter((p) => p.difficulty === 'medium');
  const hardPrompts = prompts.filter((p) => p.difficulty === 'hard');
  const threeLevel = computeThreeLevelStatus(
    easyPrompts.filter((p) => completedPromptIds.has(p.id)).length,
    easyPrompts.length,
    medPrompts.filter((p) => completedPromptIds.has(p.id)).length,
    medPrompts.length,
    hardPrompts.filter((p) => completedPromptIds.has(p.id)).length,
    hardPrompts.length,
  );

  return {
    level: threeLevel.level,
    maxLevel: threeLevel.maxLevel,
    tierName: threeLevel.tierName,
    levelCompletionPercent: threeLevel.levelCompletionPercent,
    levelCompletedCount: threeLevel.levelCompletedCount,
    levelTotalCount: threeLevel.levelTotalCount,
    completionPercent,
    completedTopics,
    totalTopics: prompts.length,
    totalSubmissions: subs.length,
    verifiedSubmissions: validSubs.length,
    flaggedSubmissions,
    reviewedSubmissions,
    originalRatePercent,
    averageWords,
  };
}

export function computeSpeakingAnalytics(state: LanguaLabState): SpeakingSkillAnalytics {
  const paragraphs = state.speakingParagraphs ?? [];
  const attempts = state.speakingAttempts ?? [];
  const validSessions = attempts.filter((a) => !a.authorship?.flagged);
  const flaggedSessions = attempts.length - validSessions.length;
  const qualifiedIds = new Set(
    validSessions
      .filter((a) => a.accuracyPercent === null || a.accuracyPercent >= 50)
      .map((a) => a.paragraphId),
  );
  const completedParagraphs = paragraphs.filter((p) => qualifiedIds.has(p.id)).length;
  const completionPercent =
    paragraphs.length > 0 ? Math.round((completedParagraphs / paragraphs.length) * 100) : 0;
  const scored = validSessions.filter((a) => a.accuracyPercent !== null);
  const avgMatchPercent =
    scored.length > 0
      ? Math.round(scored.reduce((sum, a) => sum + (a.accuracyPercent ?? 0), 0) / scored.length)
      : null;
  const withWpm = validSessions.filter((a) => a.wordsPerMinute !== null);
  const avgWpm =
    withWpm.length > 0
      ? Math.round(withWpm.reduce((sum, a) => sum + (a.wordsPerMinute ?? 0), 0) / withWpm.length)
      : null;
  const reviewedSessions = validSessions.filter((a) => Boolean(a.teacherFeedback)).length;

  const easyParas = paragraphs.filter((p) => (p.difficulty ?? 'easy') === 'easy');
  const medParas = paragraphs.filter((p) => p.difficulty === 'medium');
  const hardParas = paragraphs.filter((p) => p.difficulty === 'hard');
  const threeLevel = computeThreeLevelStatus(
    easyParas.filter((p) => qualifiedIds.has(p.id)).length,
    easyParas.length,
    medParas.filter((p) => qualifiedIds.has(p.id)).length,
    medParas.length,
    hardParas.filter((p) => qualifiedIds.has(p.id)).length,
    hardParas.length,
  );

  return {
    level: threeLevel.level,
    maxLevel: threeLevel.maxLevel,
    tierName: threeLevel.tierName,
    levelCompletionPercent: threeLevel.levelCompletionPercent,
    levelCompletedCount: threeLevel.levelCompletedCount,
    levelTotalCount: threeLevel.levelTotalCount,
    completionPercent,
    completedParagraphs,
    totalParagraphs: paragraphs.length,
    totalSessions: attempts.length,
    verifiedSessions: validSessions.length,
    flaggedSessions,
    reviewedSessions,
    avgMatchPercent,
    avgWpm,
  };
}

export function computeAllSkillCards(state: LanguaLabState): UnifiedSkillCardReport[] {
  const mcqReports = computeSkillLevels(state);
  const mcqCards: UnifiedSkillCardReport[] = mcqReports.map((item) => {
    const detail = computeSkillDetailAnalytics(state, item.skill);
    const stageText = detail.activeTier
      ? `${detail.activeTier.completed} / ${detail.activeTier.total} in Level ${detail.level}`
      : detail.totalCount > 0
        ? '100% completed'
        : 'No questions yet';

    return {
      skill: item.skill,
      label: item.label,
      formatLabel: item.formatLabel,
      level: detail.level,
      maxLevel: detail.maxLevel,
      tierName: detail.tierName,
      levelCompletionPercent: detail.levelCompletionPercent,
      levelCompletedCount: detail.levelCompletedCount,
      levelTotalCount: detail.levelTotalCount,
      completionPercent: detail.completionPercent,
      completedCount: detail.completedCount,
      totalCount: detail.totalCount,
      stageSummary: stageText,
      metrics: [
        `Level ${detail.level}/${detail.maxLevel}: ${detail.levelCompletedCount}/${detail.levelTotalCount} (${detail.levelCompletionPercent}%)`,
        `${detail.completedCount} / ${detail.totalCount} total`,
      ],
      unresolvedMistakes: detail.unresolvedMistakes,
      statusNote:
        detail.unresolvedMistakes > 0
          ? `${detail.unresolvedMistakes} mistake(s) pending clearance.`
          : detail.completionPercent === 100
            ? 'All 3 levels mastered.'
            : `${detail.levelCompletedCount} of ${detail.levelTotalCount} Level ${detail.level} questions completed.`,
      actionLabel: `Open ${item.label}`,
      metaSummary: `Level ${detail.level}/3 · ${detail.levelCompletionPercent}%`,
    };
  });

  const writingSubs = state.writingSubmissions ?? [];
  const validWritingSubs = writingSubs.filter((s) => !s.authorship?.flagged);
  const flaggedWritingCount = writingSubs.length - validWritingSubs.length;
  const writingAnalytics = computeWritingAnalytics(state);

  const writingCard: UnifiedSkillCardReport = {
    skill: 'writing',
    label: 'Writing',
    formatLabel: 'Topics & Word Limits',
    level: writingAnalytics.level,
    maxLevel: writingAnalytics.maxLevel,
    tierName: writingAnalytics.tierName,
    levelCompletionPercent: writingAnalytics.levelCompletionPercent,
    levelCompletedCount: writingAnalytics.levelCompletedCount,
    levelTotalCount: writingAnalytics.levelTotalCount,
    completionPercent: writingAnalytics.completionPercent,
    completedCount: writingAnalytics.completedTopics,
    totalCount: writingAnalytics.totalTopics,
    stageSummary: `${writingAnalytics.levelCompletedCount} / ${writingAnalytics.levelTotalCount} in Level ${writingAnalytics.level}`,
    metrics: [
      `Level ${writingAnalytics.level}/3: ${writingAnalytics.levelCompletedCount}/${writingAnalytics.levelTotalCount} (${writingAnalytics.levelCompletionPercent}%)`,
      `${writingAnalytics.verifiedSubmissions} verified`,
    ],
    unresolvedMistakes: flaggedWritingCount,
    statusNote:
      flaggedWritingCount > 0 && validWritingSubs.length === 0
        ? `${flaggedWritingCount} flagged submission(s) excluded. Type original responses to progress.`
        : validWritingSubs.length === 0
          ? 'Open Writing to view topics, analytics, and submit responses.'
          : writingAnalytics.completionPercent === 100
            ? 'All assigned writing topics completed.'
            : `${writingAnalytics.levelCompletedCount} of ${writingAnalytics.levelTotalCount} Level ${writingAnalytics.level} topics completed.`,
    actionLabel: 'Open Writing',
    metaSummary: `Level ${writingAnalytics.level}/3 · ${writingAnalytics.levelCompletionPercent}%`,
  };

  const speakingAttempts = state.speakingAttempts ?? [];
  const validSpeakingAttempts = speakingAttempts.filter((a) => !a.authorship?.flagged);
  const flaggedSpeakingCount = speakingAttempts.length - validSpeakingAttempts.length;
  const speakingAnalytics = computeSpeakingAnalytics(state);

  const speakingCard: UnifiedSkillCardReport = {
    skill: 'speaking',
    label: 'Speaking',
    formatLabel: 'Read-Aloud Studio',
    level: speakingAnalytics.level,
    maxLevel: speakingAnalytics.maxLevel,
    tierName: speakingAnalytics.tierName,
    levelCompletionPercent: speakingAnalytics.levelCompletionPercent,
    levelCompletedCount: speakingAnalytics.levelCompletedCount,
    levelTotalCount: speakingAnalytics.levelTotalCount,
    completionPercent: speakingAnalytics.completionPercent,
    completedCount: speakingAnalytics.completedParagraphs,
    totalCount: speakingAnalytics.totalParagraphs,
    stageSummary: `${speakingAnalytics.levelCompletedCount} / ${speakingAnalytics.levelTotalCount} in Level ${speakingAnalytics.level}`,
    metrics: [
      `Level ${speakingAnalytics.level}/3: ${speakingAnalytics.levelCompletedCount}/${speakingAnalytics.levelTotalCount} (${speakingAnalytics.levelCompletionPercent}%)`,
      `${speakingAnalytics.verifiedSessions} sessions`,
    ],
    unresolvedMistakes: flaggedSpeakingCount,
    statusNote:
      validSpeakingAttempts.length === 0
        ? 'Open Speaking to practice paragraphs and track word match analytics.'
        : speakingAnalytics.completionPercent === 100
          ? 'All assigned speaking paragraphs practiced.'
          : `${speakingAnalytics.levelCompletedCount} of ${speakingAnalytics.levelTotalCount} Level ${speakingAnalytics.level} paragraphs practiced.`,
    actionLabel: 'Open Speaking',
    metaSummary: `Level ${speakingAnalytics.level}/3 · ${speakingAnalytics.levelCompletionPercent}%`,
  };

  return [...mcqCards, writingCard, speakingCard].sort(
    (a, b) => ALL_SKILLS.indexOf(a.skill) - ALL_SKILLS.indexOf(b.skill),
  );
}

export function computeAssignmentStatuses(
  assignments: readonly Assignment[],
  attempts: readonly LanguaLabState['attempts'][number][],
  mistakes: readonly MistakeRecord[],
): Map<string, AssignmentStatusReport> {
  const reports = new Map<string, AssignmentStatusReport>();

  for (const assignment of assignments) {
    const matchingAttempts = attempts.filter((a) => a.assignmentId === assignment.id);
    const latestAttempt = matchingAttempts[matchingAttempts.length - 1];
    const unresolvedForAssignment = mistakes.filter(
      (m) => m.assignmentId === assignment.id && m.status === 'unresolved',
    );

    const sectionStatuses = assignment.sections.map((section) => {
      const blockingMistakes = unresolvedForAssignment.filter(
        (m) => m.sectionNumber === section.sectionNumber,
      ).length;
      const sectionSummary = latestAttempt?.sectionSummaries.find(
        (s) => s.sectionNumber === section.sectionNumber,
      );

      let status: 'not-started' | 'blocked' | 'passed' = 'not-started';
      if (latestAttempt && sectionSummary && sectionSummary.totalQuestions > 0) {
        status = blockingMistakes > 0 ? 'blocked' : 'passed';
      } else if (blockingMistakes > 0) {
        status = 'blocked';
      }

      return {
        sectionNumber: section.sectionNumber,
        difficulty: section.difficulty,
        blockingMistakes,
        status,
      };
    });

    const blockingMistakes = unresolvedForAssignment.length;
    let status: 'not-started' | 'blocked' | 'passed' = 'not-started';
    if (latestAttempt) {
      status = blockingMistakes > 0 ? 'blocked' : 'passed';
    } else if (blockingMistakes > 0) {
      status = 'blocked';
    }

    reports.set(assignment.id, {
      assignmentId: assignment.id,
      hasAttempt: Boolean(latestAttempt),
      latestAttempt,
      blockingMistakes,
      status,
      sectionStatuses,
    });
  }

  return reports;
}

export interface MistakeReminderItem {
  key: string;
  assignmentId: string;
  assignmentTitle: string;
  sectionNumber: SectionNumber;
  difficulty: Difficulty;
  pendingCount: number;
  message: string;
}

export function buildMistakeReminders(mistakes: readonly MistakeRecord[]): MistakeReminderItem[] {
  const groups = new Map<string, MistakeRecord[]>();

  for (const mistake of mistakes) {
    if (mistake.status !== 'unresolved') continue;
    const key = `${mistake.assignmentId}::sec-${mistake.sectionNumber}`;
    const list = groups.get(key) ?? [];
    list.push(mistake);
    groups.set(key, list);
  }

  const reminders: MistakeReminderItem[] = [];
  for (const [key, group] of groups.entries()) {
    const sample = group[0];
    const noun = group.length === 1 ? 'mistake' : 'mistakes';
    reminders.push({
      key,
      assignmentId: sample.assignmentId,
      assignmentTitle: sample.assignmentTitle,
      sectionNumber: sample.sectionNumber,
      difficulty: sample.difficulty,
      pendingCount: group.length,
      message: `Clear ${group.length} ${noun} in "${sample.assignmentTitle}" to pass.`,
    });
  }

  return reminders.sort((a, b) => b.pendingCount - a.pendingCount || a.sectionNumber - b.sectionNumber);
}

export interface AttemptStatusReport {
  attempt: LanguaLabState['attempts'][number];
  blockingMistakes: number;
  status: 'blocked' | 'passed';
  sectionStatuses: Array<{
    sectionNumber: SectionNumber;
    difficulty: Difficulty | 'mixed';
    totalQuestions: number;
    correctCount: number;
    blockingMistakes: number;
    status: 'blocked' | 'passed';
  }>;
}

export function computeAttemptStatuses(
  attempts: readonly LanguaLabState['attempts'][number][],
  mistakes: readonly MistakeRecord[],
): AttemptStatusReport[] {
  return [...attempts]
    .reverse()
    .map((attempt) => {
      const unresolvedForAssignment = mistakes.filter(
        (m) => m.assignmentId === attempt.assignmentId && m.status === 'unresolved',
      );
      const sectionStatuses = attempt.sectionSummaries.map((sec) => {
        const blockingMistakes = unresolvedForAssignment.filter(
          (m) => m.sectionNumber === sec.sectionNumber,
        ).length;
        return {
          sectionNumber: sec.sectionNumber,
          difficulty: sec.difficulty,
          totalQuestions: sec.totalQuestions,
          correctCount: sec.correctCount,
          blockingMistakes,
          status: (blockingMistakes > 0 ? 'blocked' : 'passed') as 'blocked' | 'passed',
        };
      });
      const blockingMistakes = unresolvedForAssignment.length;
      return {
        attempt,
        blockingMistakes,
        status: (blockingMistakes > 0 ? 'blocked' : 'passed') as 'blocked' | 'passed',
        sectionStatuses,
      };
    });
}
