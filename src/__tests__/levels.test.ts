import { describe, expect, it } from 'vitest';
import { createInitialState, SEED_ASSIGNMENTS } from '../data/seedBank';
import { recordAssessmentSubmission, recordMistakeRetry } from '../domain/actions';
import {
  ACTIVE_SKILLS,
  buildMistakeReminders,
  computeAllSkillCards,
  computeAssignmentStatuses,
  computeAttemptStatuses,
  computeSkillDetailAnalytics,
  computeSkillLevels,
} from '../domain/levels';
import { buildThreeSectionAssessment } from '../domain/picker';

describe('Skill Levels (out of 4), Mistake Vault & Pass Gate', () => {
  it('starts all 4 active skills at 0 / 4 and excludes speaking and writing', () => {
    const state = createInitialState();
    const levels = computeSkillLevels(state);

    expect(levels).toHaveLength(4);
    expect(levels.map((l) => l.skill)).toEqual([...ACTIVE_SKILLS]);
    for (const level of levels) {
      expect(level.maxLevel).toBe(4);
      expect(level.level).toBe(0);
      expect(level.accuracyPercent).toBeNull();
    }
  });

  it('records missed items into Mistake Vault, blocks section passing with reminders, and unlocks pass after clearance', () => {
    const initial = createInitialState();
    const grammarQs = [
      initial.bank.find((q) => q.id === 'gram-e-01')!,
      initial.bank.find((q) => q.id === 'gram-e-02')!,
      initial.bank.find((q) => q.id === 'gram-m-01')!,
      initial.bank.find((q) => q.id === 'gram-m-02')!,
      initial.bank.find((q) => q.id === 'gram-h-01')!,
      initial.bank.find((q) => q.id === 'gram-h-02')!,
    ];

    const items = [
      { sectionNumber: 1 as const, question: grammarQs[0] },
      { sectionNumber: 1 as const, question: grammarQs[1] },
      { sectionNumber: 2 as const, question: grammarQs[2] },
      { sectionNumber: 2 as const, question: grammarQs[3] },
      { sectionNumber: 3 as const, question: grammarQs[4] },
      { sectionNumber: 3 as const, question: grammarQs[5] },
    ];

    const answers: Record<string, number> = {};
    for (const item of items) {
      answers[item.question.id] = item.question.correctIndex;
    }
    answers['gram-h-02'] = (grammarQs[5].correctIndex + 1) % 4;

    const assign = SEED_ASSIGNMENTS[0];
    const sub = recordAssessmentSubmission(initial, {
      assignmentId: assign.id,
      assignmentTitle: assign.title,
      startedAt: '2026-02-01T10:00:00.000Z',
      items,
      answers,
    });

    expect(sub.newMistakes).toHaveLength(1);
    expect(sub.attempt.wrongCount).toBe(1);
    expect(sub.attempt.sectionSummaries.find((s) => s.sectionNumber === 3)?.passed).toBe(false);

    const reminders = buildMistakeReminders(sub.nextState.mistakes);
    expect(reminders).toHaveLength(1);
    expect(reminders[0].sectionNumber).toBe(3);
    expect(reminders[0].message).not.toMatch(/easy|medium|hard/i);

    const statusBeforeClear = computeAssignmentStatuses(
      sub.nextState.assignments,
      sub.nextState.attempts,
      sub.nextState.mistakes,
    ).get(assign.id)!;
    expect(statusBeforeClear.status).toBe('blocked');
    expect(statusBeforeClear.blockingMistakes).toBe(1);

    const gramBefore = computeSkillLevels(sub.nextState).find((s) => s.skill === 'grammar')!;
    expect(gramBefore.level).toBe(3);
    expect(gramBefore.unresolvedMistakes).toBe(1);

    const wrongRetry = recordMistakeRetry(
      sub.nextState,
      sub.newMistakes[0].id,
      ((grammarQs[5].correctIndex + 2) % 4) as 0 | 1 | 2 | 3,
    );
    expect(wrongRetry.cleared).toBe(false);
    expect(wrongRetry.nextState.mistakes[0].attemptCount).toBe(2);
    expect(wrongRetry.nextState.mistakes[0].status).toBe('unresolved');

    const goodRetry = recordMistakeRetry(
      wrongRetry.nextState,
      sub.newMistakes[0].id,
      grammarQs[5].correctIndex,
    );
    expect(goodRetry.cleared).toBe(true);
    expect(buildMistakeReminders(goodRetry.nextState.mistakes)).toHaveLength(0);

    const statusAfterClear = computeAssignmentStatuses(
      goodRetry.nextState.assignments,
      goodRetry.nextState.attempts,
      goodRetry.nextState.mistakes,
    ).get(assign.id)!;
    expect(statusAfterClear.status).toBe('passed');
    expect(statusAfterClear.blockingMistakes).toBe(0);

    const gramAfter = computeSkillLevels(goodRetry.nextState).find((s) => s.skill === 'grammar')!;
    expect(gramAfter.level).toBe(4);
    expect(gramAfter.unresolvedMistakes).toBe(0);
  });

  it('handles blank answers as mistakes (-1) and marks questions seen', () => {
    const state = createInitialState();
    const built = buildThreeSectionAssessment(state.bank, SEED_ASSIGNMENTS[0], []);
    const res = recordAssessmentSubmission(state, {
      assignmentId: built.assignmentId,
      assignmentTitle: built.assignmentTitle,
      startedAt: '2026-02-01T10:00:00.000Z',
      items: built.allQuestions,
      answers: {},
    });

    expect(res.nextState.mistakes).toHaveLength(12);
    expect(res.nextState.mistakes.every((m) => m.lastWrongIndex === -1)).toBe(true);
    expect(res.nextState.seenQuestionIds).toHaveLength(12);
  });

  it('reaches Level 3 cleanly with 3 correct Hard questions and tracks custom attempt pass status', () => {
    const initial = createInitialState();
    const hardVocab = initial.bank.filter((q) => q.skill === 'vocabulary' && q.difficulty === 'hard').slice(0, 3);
    const items = hardVocab.map((q) => ({ sectionNumber: 3 as const, question: q }));
    const answers: Record<string, number> = {};
    for (const item of items) answers[item.question.id] = item.question.correctIndex;

    const cleanSub = recordAssessmentSubmission(initial, {
      assignmentId: 'custom-hard-only',
      assignmentTitle: 'Hard Vocab Check',
      startedAt: '2026-02-01T10:00:00.000Z',
      items,
      answers,
    });
    const vocabLevel = computeSkillLevels(cleanSub.nextState).find((s) => s.skill === 'vocabulary')!;
    expect(vocabLevel.level).toBe(3);

    const missedQ = initial.bank.find((q) => q.id === 'gram-e-01')!;
    const sub2 = recordAssessmentSubmission(cleanSub.nextState, {
      assignmentId: 'custom-drill-99',
      assignmentTitle: 'Custom Drill 99',
      startedAt: '2026-02-01T10:05:00.000Z',
      items: [{ sectionNumber: 1, question: missedQ }],
      answers: { [missedQ.id]: (missedQ.correctIndex + 1) % 4 },
    });

    const beforeAttemptStatus = computeAttemptStatuses(sub2.nextState.attempts, sub2.nextState.mistakes)
      .find((r) => r.attempt.assignmentId === 'custom-drill-99')!;
    expect(beforeAttemptStatus.status).toBe('blocked');
    expect(beforeAttemptStatus.blockingMistakes).toBe(1);

    const cleared = recordMistakeRetry(sub2.nextState, sub2.newMistakes[0].id, missedQ.correctIndex);
    const afterAttemptStatus = computeAttemptStatuses(cleared.nextState.attempts, cleared.nextState.mistakes)
      .find((r) => r.attempt.assignmentId === 'custom-drill-99')!;
    expect(afterAttemptStatus.status).toBe('passed');
    expect(afterAttemptStatus.blockingMistakes).toBe(0);
  });

  it('computes accurate completion percentages and sequential stage analytics per skill', () => {
    const initial = createInitialState();
    const initialCards = computeAllSkillCards(initial);
    expect(initialCards).toHaveLength(6);
    expect(initialCards.every((c) => c.completionPercent === 0)).toBe(true);

    const easyGrammar = initial.bank.filter((q) => q.skill === 'grammar' && q.difficulty === 'easy');
    const items = easyGrammar.map((q) => ({ sectionNumber: 1 as const, question: q }));
    const answers: Record<string, number> = {};
    for (const item of items) answers[item.question.id] = item.question.correctIndex;

    const afterEasy = recordAssessmentSubmission(initial, {
      assignmentId: 'gram-easy-done',
      assignmentTitle: 'Grammar Easy',
      startedAt: '2026-02-01T10:00:00.000Z',
      items,
      answers,
    }).nextState;

    const gramCard = computeAllSkillCards(afterEasy).find((c) => c.skill === 'grammar')!;
    expect(gramCard.completedCount).toBe(9);
    expect(gramCard.totalCount).toBe(26);
    expect(gramCard.completionPercent).toBe(Math.round((9 / 26) * 100));

    const gramDetail = computeSkillDetailAnalytics(afterEasy, 'grammar');
    expect(gramDetail.tiers[0].isComplete).toBe(true);
    expect(gramDetail.tiers[1].unlocked).toBe(true);
    expect(gramDetail.tiers[1].isComplete).toBe(false);
    expect(gramDetail.tiers[2].unlocked).toBe(false);
    expect(gramDetail.activeTier?.difficulty).toBe('medium');
    expect(gramDetail.accuracyPercent).toBe(100);
  });
});
