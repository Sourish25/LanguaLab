import { difficultyToLevelNumber, SKILL_META } from './levels';
import { getQuestionTopic, normalizeTopicName, topicKey } from './topics';
import type {
  ActiveSkill,
  Assignment,
  Difficulty,
  MistakeRecord,
  Question,
  SectionNumber,
  SkillProgressRecord,
} from '../types/domain';

export interface PickedSection {
  sectionNumber: SectionNumber;
  label: string;
  difficulty: Difficulty | 'mixed';
  requestedCount: number;
  questions: Question[];
}

export interface PickShortage {
  sectionNumber: SectionNumber;
  difficulty: Difficulty | 'mixed';
  requested: number;
  selected: number;
  totalMatchingBank: number;
}

export interface BuiltAssessment {
  assignmentId: string;
  assignmentTitle: string;
  liveEndsAt?: string;
  sections: PickedSection[];
  allQuestions: Array<{ sectionNumber: SectionNumber; question: Question }>;
  shortages: PickShortage[];
  totalRequested: number;
  totalSelected: number;
}

export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickQuestionsFromPools(
  candidates: readonly Question[],
  skills: readonly ActiveSkill[],
  difficulty: Difficulty | 'mixed',
  count: number,
  seenIds: ReadonlySet<string>,
  usedInTestIds: Set<string>,
  preventRepeat: boolean,
  rng: () => number = Math.random,
): { selected: Question[]; totalMatchingBank: number } {
  const uniqueSkills = Array.from(new Set(skills));
  const allowedSkills = new Set(uniqueSkills);
  const matching = candidates.filter(
    (q) =>
      (difficulty === 'mixed' || q.difficulty === difficulty) &&
      allowedSkills.has(q.skill) &&
      !usedInTestIds.has(q.id),
  );

  if (!Number.isFinite(count) || count <= 0) {
    return { selected: [], totalMatchingBank: matching.length };
  }

  const unseen = matching.filter((q) => !seenIds.has(q.id));
  const pool = preventRepeat
    ? unseen
    : [...unseen, ...matching.filter((q) => seenIds.has(q.id))];

  // Group into per-skill shuffled queues so multi-skill sections mix skills evenly without repetition.
  const skillOrder = shuffleArray(uniqueSkills, rng);
  const queues = new Map<ActiveSkill, Question[]>();

  for (const skill of skillOrder) {
    const unseenForSkill = shuffleArray(
      pool.filter((q) => q.skill === skill && !seenIds.has(q.id)),
      rng,
    );
    const seenForSkill = preventRepeat
      ? []
      : shuffleArray(
          pool.filter((q) => q.skill === skill && seenIds.has(q.id)),
          rng,
        );
    queues.set(skill, [...unseenForSkill, ...seenForSkill]);
  }

  const selected: Question[] = [];
  let progressed = true;

  while (selected.length < count && progressed) {
    progressed = false;
    for (const skill of skillOrder) {
      if (selected.length >= count) break;
      const queue = queues.get(skill);
      if (!queue || queue.length === 0) continue;
      const next = queue.shift();
      if (next && !usedInTestIds.has(next.id)) {
        usedInTestIds.add(next.id);
        selected.push(next);
        progressed = true;
      }
    }
  }

  return { selected, totalMatchingBank: matching.length };
}

export function buildThreeSectionAssessment(
  bank: readonly Question[],
  assignment: Assignment,
  seenQuestionIds: readonly string[],
  rng: () => number = Math.random,
): BuiltAssessment {
  let liveEndsAt: string | undefined;
  if (assignment.liveSchedule) {
    const startMs = new Date(assignment.liveSchedule.startsAt).getTime();
    const durMins = Math.max(1, Math.round(assignment.liveSchedule.durationMinutes));
    if (Number.isFinite(startMs) && Number.isFinite(durMins)) {
      liveEndsAt = new Date(startMs + durMins * 60_000).toISOString();
    }
  }

  if (assignment.customQuestions && assignment.customQuestions.length > 0) {
    const custom = assignment.customQuestions;
    return {
      assignmentId: assignment.id,
      assignmentTitle: assignment.title,
      ...(liveEndsAt ? { liveEndsAt } : {}),
      sections: [
        {
          sectionNumber: 1,
          label: 'Assignment Questions',
          difficulty: 'mixed',
          requestedCount: custom.length,
          questions: custom,
        },
      ],
      allQuestions: custom.map((question) => ({ sectionNumber: 1 as SectionNumber, question })),
      shortages: [],
      totalRequested: custom.length,
      totalSelected: custom.length,
    };
  }

  const seenSet = new Set(seenQuestionIds);
  const usedInTestIds = new Set<string>();
  const pickedSections: PickedSection[] = [];
  const allQuestions: Array<{ sectionNumber: SectionNumber; question: Question }> = [];
  const shortages: PickShortage[] = [];

  const mcqSkills = assignment.skills.filter(
    (s): s is ActiveSkill => s !== 'writing' && s !== 'speaking',
  );

  for (const sectionPlan of assignment.sections) {
    const { selected, totalMatchingBank } = pickQuestionsFromPools(
      bank,
      mcqSkills,
      sectionPlan.difficulty,
      sectionPlan.questionCount,
      seenSet,
      usedInTestIds,
      assignment.preventRepeat,
      rng,
    );

    pickedSections.push({
      sectionNumber: sectionPlan.sectionNumber,
      label: sectionPlan.label,
      difficulty: sectionPlan.difficulty,
      requestedCount: sectionPlan.questionCount,
      questions: selected,
    });

    for (const question of selected) {
      allQuestions.push({ sectionNumber: sectionPlan.sectionNumber, question });
    }

    if (selected.length < sectionPlan.questionCount) {
      shortages.push({
        sectionNumber: sectionPlan.sectionNumber,
        difficulty: sectionPlan.difficulty,
        requested: sectionPlan.questionCount,
        selected: selected.length,
        totalMatchingBank,
      });
    }
  }

  const totalRequested = assignment.sections.reduce((acc, s) => acc + s.questionCount, 0);

  return {
    assignmentId: assignment.id,
    assignmentTitle: assignment.title,
    ...(liveEndsAt ? { liveEndsAt } : {}),
    sections: pickedSections,
    allQuestions,
    shortages,
    totalRequested,
    totalSelected: allQuestions.length,
  };
}

export function countAvailableByDifficulty(
  bank: readonly Question[],
  skills: readonly ActiveSkill[],
  seenQuestionIds: readonly string[],
  preventRepeat: boolean,
): Record<Difficulty, { total: number; unseen: number }> {
  const skillSet = new Set(skills);
  const seenSet = new Set(seenQuestionIds);

  const counts: Record<Difficulty, { total: number; unseen: number }> = {
    easy: { total: 0, unseen: 0 },
    medium: { total: 0, unseen: 0 },
    hard: { total: 0, unseen: 0 },
  };

  for (const q of bank) {
    if (!skillSet.has(q.skill)) continue;
    counts[q.difficulty].total += 1;
    if (!seenSet.has(q.id) || !preventRepeat) {
      counts[q.difficulty].unseen += 1;
    }
  }

  return counts;
}

export interface TopicPracticeProgress {
  correctIds?: readonly string[];
  mistakes?: readonly MistakeRecord[];
  skillStats?: Record<ActiveSkill, SkillProgressRecord>;
  skill?: ActiveSkill;
  maxLevel?: 1 | 2 | 3;
}

export function buildTopicPracticeAssessment(
  bank: readonly Question[],
  topicName: string,
  seenQuestionIds: readonly string[],
  progressOrRng?: TopicPracticeProgress | (() => number),
  rngArg: () => number = Math.random,
): BuiltAssessment {
  const progress = typeof progressOrRng === 'function' ? undefined : progressOrRng;
  const rng = typeof progressOrRng === 'function' ? progressOrRng : rngArg;
  const cleanTopic = normalizeTopicName(topicName);
  const key = topicKey(cleanTopic);
  const matching = bank.filter((q) => {
    if (topicKey(getQuestionTopic(q)) !== key) return false;
    if (progress?.skill && q.skill !== progress.skill) return false;
    if (progress?.maxLevel !== undefined && difficultyToLevelNumber(q.difficulty) > progress.maxLevel) {
      return false;
    }
    return true;
  });
  const seenSet = new Set(seenQuestionIds);

  const correctSet = new Set<string>(progress?.correctIds ?? []);
  if (progress?.skillStats) {
    for (const stat of Object.values(progress.skillStats)) {
      for (const id of stat.correctIds) {
        correctSet.add(id);
      }
    }
  }
  const unresolvedSet = new Set<string>(
    (progress?.mistakes ?? [])
      .filter((m) => m.status === 'unresolved')
      .map((m) => m.questionId),
  );

  // Pick strictly from the lowest populated incomplete tier so learners progress sequentially per topic.
  let activeDiff: Difficulty | null = null;
  let activePool: Question[] = [];
  for (const diff of PROGRESSIVE_TIERS) {
    const tierPool = matching.filter((q) => q.difficulty === diff);
    if (tierPool.length === 0) continue;
    const uncompleted = tierPool.filter(
      (q) => !correctSet.has(q.id) || unresolvedSet.has(q.id),
    );
    if (uncompleted.length > 0) {
      activeDiff = diff;
      activePool = uncompleted;
      break;
    }
  }

  // Once all populated tiers for this topic are completed, serve review from the highest available bank.
  if (activeDiff === null && matching.length > 0) {
    for (const reviewDiff of ['hard', 'medium', 'easy'] as const) {
      const reviewPool = matching.filter((q) => q.difficulty === reviewDiff);
      if (reviewPool.length > 0) {
        activeDiff = reviewDiff;
        activePool = reviewPool;
        break;
      }
    }
  }

  const unseen = shuffleArray(
    activePool.filter((q) => !seenSet.has(q.id)),
    rng,
  );
  const seen = shuffleArray(
    activePool.filter((q) => seenSet.has(q.id)),
    rng,
  );
  const ordered = [...unseen, ...seen];

  const sections: PickedSection[] = ordered.length > 0
    ? [
        {
          sectionNumber: 1,
          label: cleanTopic || 'Topic Practice',
          difficulty: activeDiff ?? 'easy',
          requestedCount: ordered.length,
          questions: ordered,
        },
      ]
    : [];

  const allQuestions: Array<{ sectionNumber: SectionNumber; question: Question }> = ordered.map(
    (question) => ({
      sectionNumber: 1,
      question,
    }),
  );

  const slug = cleanTopic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'general';
  return {
    assignmentId: `topic-practice-${slug}`,
    assignmentTitle: `Topic Practice: ${cleanTopic}`,
    sections,
    allQuestions,
    shortages: [],
    totalRequested: allQuestions.length,
    totalSelected: allQuestions.length,
  };
}

const PROGRESSIVE_TIERS: readonly Difficulty[] = ['easy', 'medium', 'hard'];

const STAGE_SECTION_META: Record<Difficulty, { sectionNumber: SectionNumber; label: string }> = {
  easy: { sectionNumber: 1, label: 'Section 1' },
  medium: { sectionNumber: 2, label: 'Section 2' },
  hard: { sectionNumber: 3, label: 'Section 3' },
};

export function getActiveProgressiveDifficulty(
  bank: readonly Question[],
  skill: ActiveSkill,
  skillStat: SkillProgressRecord,
  mistakes: readonly MistakeRecord[],
): Difficulty | null {
  const correctSet = new Set(skillStat.correctIds);
  const unresolvedSet = new Set(
    mistakes
      .filter((m) => m.skill === skill && m.status === 'unresolved')
      .map((m) => m.questionId),
  );

  for (const diff of PROGRESSIVE_TIERS) {
    const tierPool = bank.filter((q) => q.skill === skill && q.difficulty === diff);
    if (tierPool.length === 0) continue;
    const allCompleted = tierPool.every(
      (q) => correctSet.has(q.id) && !unresolvedSet.has(q.id),
    );
    if (!allCompleted) return diff;
  }

  return null;
}

function getProgressiveQueueForSkill(
  bank: readonly Question[],
  skill: ActiveSkill,
  skillStat: SkillProgressRecord,
  mistakes: readonly MistakeRecord[],
  seenSet: ReadonlySet<string>,
  rng: () => number,
): { difficulty: Difficulty; queue: Question[]; totalMatchingBank: number } {
  const activeDiff = getActiveProgressiveDifficulty(bank, skill, skillStat, mistakes);
  const correctSet = new Set(skillStat.correctIds);
  const unresolvedSet = new Set(
    mistakes
      .filter((m) => m.skill === skill && m.status === 'unresolved')
      .map((m) => m.questionId),
  );

  if (activeDiff !== null) {
    const tierPool = bank.filter((q) => q.skill === skill && q.difficulty === activeDiff);
    const uncompleted = tierPool.filter(
      (q) => !correctSet.has(q.id) || unresolvedSet.has(q.id),
    );
    const unseen = shuffleArray(
      uncompleted.filter((q) => !seenSet.has(q.id)),
      rng,
    );
    const seenUncompleted = shuffleArray(
      uncompleted.filter((q) => seenSet.has(q.id)),
      rng,
    );
    return {
      difficulty: activeDiff,
      queue: [...unseen, ...seenUncompleted],
      totalMatchingBank: tierPool.length,
    };
  }

  // All populated tiers are 100% mastered; offer review from the highest available bank.
  for (const reviewDiff of ['hard', 'medium', 'easy'] as const) {
    const reviewPool = bank.filter((q) => q.skill === skill && q.difficulty === reviewDiff);
    if (reviewPool.length > 0) {
      return {
        difficulty: reviewDiff,
        queue: shuffleArray(reviewPool, rng),
        totalMatchingBank: reviewPool.length,
      };
    }
  }

  return { difficulty: 'easy', queue: [], totalMatchingBank: 0 };
}

export function buildProgressiveSkillAssessment(
  bank: readonly Question[],
  skill: ActiveSkill,
  skillStat: SkillProgressRecord,
  mistakes: readonly MistakeRecord[],
  seenQuestionIds: readonly string[],
  maxQuestions = 6,
  rng: () => number = Math.random,
): BuiltAssessment {
  const seenSet = new Set(seenQuestionIds);
  const { difficulty, queue } = getProgressiveQueueForSkill(
    bank,
    skill,
    skillStat,
    mistakes,
    seenSet,
    rng,
  );
  const selected = queue.slice(0, Math.max(0, maxQuestions));

  const allQuestions = selected.map((question) => ({
    sectionNumber: 1 as SectionNumber,
    question,
  }));

  return {
    assignmentId: `skill-${skill}-${Date.now()}`,
    assignmentTitle: `${SKILL_META[skill].label} Progressive Practice`,
    sections: [
      {
        sectionNumber: 1,
        label: `${SKILL_META[skill].label} Practice`,
        difficulty,
        requestedCount: selected.length,
        questions: selected,
      },
    ],
    allQuestions,
    shortages: [],
    totalRequested: selected.length,
    totalSelected: selected.length,
  };
}

export function buildProgressiveCustomAssessment(
  bank: readonly Question[],
  skills: readonly ActiveSkill[],
  skillStats: Record<ActiveSkill, SkillProgressRecord>,
  mistakes: readonly MistakeRecord[],
  seenQuestionIds: readonly string[],
  totalCount: number,
  title = 'Progressive Custom Practice',
  rng: () => number = Math.random,
): BuiltAssessment {
  const seenSet = new Set(seenQuestionIds);
  const skillOrder = shuffleArray(skills, rng);
  const perSkillQueues = new Map<ActiveSkill, Question[]>();
  const usedIds = new Set<string>();

  for (const skill of skillOrder) {
    const { queue } = getProgressiveQueueForSkill(
      bank,
      skill,
      skillStats[skill],
      mistakes,
      seenSet,
      rng,
    );
    perSkillQueues.set(skill, queue);
  }

  const pickedBySection = new Map<SectionNumber, Question[]>([
    [1, []],
    [2, []],
    [3, []],
  ]);

  let totalPicked = 0;
  let progressed = true;
  while (totalPicked < totalCount && progressed) {
    progressed = false;
    for (const skill of skillOrder) {
      if (totalPicked >= totalCount) break;
      const queue = perSkillQueues.get(skill);
      if (!queue || queue.length === 0) continue;
      const next = queue.shift();
      if (next && !usedIds.has(next.id)) {
        usedIds.add(next.id);
        const secNum = STAGE_SECTION_META[next.difficulty].sectionNumber;
        pickedBySection.get(secNum)!.push(next);
        totalPicked += 1;
        progressed = true;
      }
    }
  }

  const sections: PickedSection[] = [];
  const allQuestions: Array<{ sectionNumber: SectionNumber; question: Question }> = [];
  for (const diff of PROGRESSIVE_TIERS) {
    const meta = STAGE_SECTION_META[diff];
    const qs = pickedBySection.get(meta.sectionNumber) ?? [];
    if (qs.length === 0) continue;
    sections.push({
      sectionNumber: meta.sectionNumber,
      label: meta.label,
      difficulty: diff,
      requestedCount: qs.length,
      questions: qs,
    });
    for (const q of qs) {
      allQuestions.push({ sectionNumber: meta.sectionNumber, question: q });
    }
  }

  const shortages: PickShortage[] =
    totalPicked < totalCount
      ? [
          {
            sectionNumber: 1,
            difficulty: 'easy',
            requested: totalCount,
            selected: totalPicked,
            totalMatchingBank: totalPicked,
          },
        ]
      : [];

  return {
    assignmentId: `custom-progressive-${Date.now()}`,
    assignmentTitle: title.trim() || 'Progressive Custom Practice',
    sections,
    allQuestions,
    shortages,
    totalRequested: totalCount,
    totalSelected: totalPicked,
  };
}
