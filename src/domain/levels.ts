import type {
  ActiveSkill,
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
    formatLabel: 'YouTube Video + MCQ',
    shortDescription: 'Audio-visual comprehension from curated YouTube English lessons.',
  },
  reading: {
    label: 'Reading',
    formatLabel: 'Paragraphs + MCQ',
    shortDescription: 'Multi-paragraph passage analysis, inference, and main idea.',
  },
};

export const DIFFICULTY_WEIGHT: Record<Difficulty, number> = {
  easy: 1,
  medium: 2,
  hard: 3,
};

const TIER_NAMES = ['Unassessed', 'Foundation', 'Developing', 'Proficient', 'Mastery'] as const;

export function computeSkillLevels(state: LanguaLabState): SkillLevelReport[] {
  const questionById = new Map<string, Question>(state.bank.map((q) => [q.id, q]));

  return ACTIVE_SKILLS.map((skill) => {
    const stat = state.skillStats[skill];
    const meta = SKILL_META[skill];
    const unresolvedMistakes = state.mistakes.filter(
      (m) => m.skill === skill && m.status === 'unresolved',
    ).length;

    const answeredIds = Array.from(new Set(stat.answeredIds));
    const correctIds = new Set(stat.correctIds);
    const answeredCount = answeredIds.length;

    if (answeredCount === 0) {
      return {
        skill,
        label: meta.label,
        formatLabel: meta.formatLabel,
        level: 0,
        maxLevel: 4,
        tierName: TIER_NAMES[0],
        answeredCount: 0,
        accuracyPercent: null,
        unresolvedMistakes,
        statusNote: 'Complete an assessment or skill practice to set your starting level.',
      };
    }

    let correctCount = 0;
    let earnedWeight = 0;
    let possibleWeight = 0;
    let mediumCorrect = 0;
    let hardCorrect = 0;
    let hardAttempted = 0;

    for (const id of answeredIds) {
      const q = questionById.get(id);
      const diff: Difficulty = q?.difficulty ?? 'easy';
      const weight = DIFFICULTY_WEIGHT[diff];
      possibleWeight += weight;

      if (diff === 'hard') hardAttempted += 1;

      if (correctIds.has(id)) {
        correctCount += 1;
        earnedWeight += weight;
        if (diff === 'medium') mediumCorrect += 1;
        if (diff === 'hard') hardCorrect += 1;
      }
    }

    const accuracyPercent = Math.round((correctCount / answeredCount) * 100);
    const weightedRatio = possibleWeight > 0 ? earnedWeight / possibleWeight : 0;

    let level = 0;
    if (correctCount >= 1 || accuracyPercent >= 40) {
      level = 1;
    }
    if (weightedRatio >= 0.6 && answeredCount >= 2 && (mediumCorrect >= 1 || hardCorrect >= 1 || correctCount >= 3)) {
      level = 2;
    }
    if (weightedRatio >= 0.75 && answeredCount >= 3 && (mediumCorrect >= 1 || hardCorrect >= 1) && (hardAttempted >= 1 || answeredCount >= 4)) {
      level = 3;
    }
    if (weightedRatio >= 0.88 && answeredCount >= 4 && hardCorrect >= 1 && unresolvedMistakes === 0) {
      level = 4;
    }

    let statusNote = '';
    if (unresolvedMistakes > 0 && weightedRatio >= 0.88 && hardCorrect >= 1 && level < 4) {
      statusNote = `Clear ${unresolvedMistakes} pending mistake(s) in ${meta.label} to unlock Level 4 Mastery.`;
    } else if (unresolvedMistakes > 0) {
      statusNote = `${unresolvedMistakes} unresolved mistake(s) pending clearance.`;
    } else if (level < 4) {
      statusNote = 'Advance through Medium and Hard sections with high accuracy to reach Level 4.';
    } else {
      statusNote = 'Level 4 Mastery achieved with zero pending mistakes.';
    }

    return {
      skill,
      label: meta.label,
      formatLabel: meta.formatLabel,
      level,
      maxLevel: 4,
      tierName: level === 0 && answeredCount > 0 ? 'Needs Review' : TIER_NAMES[level],
      answeredCount,
      accuracyPercent,
      unresolvedMistakes,
      statusNote,
    };
  });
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
      message: `Clear ${group.length} ${noun} in Section ${sample.sectionNumber} (${sample.difficulty}) of "${sample.assignmentTitle}" to pass this section.`,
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
    difficulty: Difficulty;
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
