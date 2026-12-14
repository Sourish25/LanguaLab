import type {
  ActiveSkill,
  Assignment,
  Difficulty,
  Question,
  SectionNumber,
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
