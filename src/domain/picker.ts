import { SKILL_META } from './levels';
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
  difficulty: Difficulty;
  requestedCount: number;
  questions: Question[];
}

export interface PickShortage {
  sectionNumber: SectionNumber;
  difficulty: Difficulty;
  requested: number;
  selected: number;
  totalMatchingBank: number;
}

export interface BuiltAssessment {
  assignmentId: string;
  assignmentTitle: string;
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
  difficulty: Difficulty,
  count: number,
  seenIds: ReadonlySet<string>,
  usedInTestIds: Set<string>,
  preventRepeat: boolean,
  rng: () => number = Math.random,
): { selected: Question[]; totalMatchingBank: number } {
  const allowedSkills = new Set(skills);
  const matching = candidates.filter(
    (q) => q.difficulty === difficulty && allowedSkills.has(q.skill) && !usedInTestIds.has(q.id),
  );

  if (count <= 0) {
    return { selected: [], totalMatchingBank: matching.length };
  }

  const unseen = matching.filter((q) => !seenIds.has(q.id));
  const pool = preventRepeat
    ? unseen
    : [...unseen, ...matching.filter((q) => seenIds.has(q.id))];

  // Group into per-skill shuffled queues so multi-skill sections mix skills evenly without repetition.
  const skillOrder = shuffleArray(skills, rng);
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
  const seenSet = new Set(seenQuestionIds);
  const usedInTestIds = new Set<string>();
  const pickedSections: PickedSection[] = [];
  const allQuestions: Array<{ sectionNumber: SectionNumber; question: Question }> = [];
  const shortages: PickShortage[] = [];

  for (const sectionPlan of assignment.sections) {
    const { selected, totalMatchingBank } = pickQuestionsFromPools(
      bank,
      assignment.skills,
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

export function buildTopicPracticeAssessment(
  bank: readonly Question[],
  topicName: string,
  seenQuestionIds: readonly string[],
  rng: () => number = Math.random,
): BuiltAssessment {
  const cleanTopic = normalizeTopicName(topicName);
  const key = topicKey(cleanTopic);
  const matching = bank.filter((q) => topicKey(getQuestionTopic(q)) === key);
  const seenSet = new Set(seenQuestionIds);

  const sectionSpecs: Array<{
    sectionNumber: SectionNumber;
    label: string;
    difficulty: Difficulty;
  }> = [
    { sectionNumber: 1, label: 'Section 1: Foundation', difficulty: 'easy' },
    { sectionNumber: 2, label: 'Section 2: Core Proficiency', difficulty: 'medium' },
    { sectionNumber: 3, label: 'Section 3: Mastery Challenge', difficulty: 'hard' },
  ];

  const sections: PickedSection[] = [];
  const allQuestions: Array<{ sectionNumber: SectionNumber; question: Question }> = [];

  for (const spec of sectionSpecs) {
    const tierPool = matching.filter((q) => q.difficulty === spec.difficulty);
    const unseen = shuffleArray(
      tierPool.filter((q) => !seenSet.has(q.id)),
      rng,
    );
    const seen = shuffleArray(
      tierPool.filter((q) => seenSet.has(q.id)),
      rng,
    );
    const ordered = [...unseen, ...seen];

    sections.push({
      sectionNumber: spec.sectionNumber,
      label: spec.label,
      difficulty: spec.difficulty,
      requestedCount: ordered.length,
      questions: ordered,
    });

    for (const q of ordered) {
      allQuestions.push({ sectionNumber: spec.sectionNumber, question: q });
    }
  }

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
  easy: { sectionNumber: 1, label: 'Stage 1: Foundation' },
  medium: { sectionNumber: 2, label: 'Stage 2: Core Proficiency' },
  hard: { sectionNumber: 3, label: 'Stage 3: Mastery Challenge' },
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
  const stageMeta = STAGE_SECTION_META[difficulty];

  const allQuestions = selected.map((question) => ({
    sectionNumber: stageMeta.sectionNumber,
    question,
  }));

  return {
    assignmentId: `skill-${skill}-${Date.now()}`,
    assignmentTitle: `${SKILL_META[skill].label} Progressive Practice`,
    sections: [
      {
        sectionNumber: stageMeta.sectionNumber,
        label: stageMeta.label,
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
