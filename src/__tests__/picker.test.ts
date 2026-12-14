import { describe, expect, it } from 'vitest';
import { createInitialState, SEED_ASSIGNMENTS, SEED_QUESTIONS } from '../data/seedBank';
import { buildThreeSectionAssessment } from '../domain/picker';
import { parseYouTubeUrl } from '../domain/youtube';

describe('Question Bank & 3-Section Non-Repetition Picker', () => {
  it('ships 100 unique seed questions without em dashes and with valid skill payloads', () => {
    expect(SEED_QUESTIONS).toHaveLength(100);
    const uniqueIds = new Set(SEED_QUESTIONS.map((q) => q.id));
    expect(uniqueIds.size).toBe(100);

    for (const q of SEED_QUESTIONS) {
      expect(q.prompt).not.toContain('—');
      expect(q.explanation).not.toContain('—');
      for (const opt of q.options) {
        expect(opt).not.toContain('—');
        expect(opt.trim().length).toBeGreaterThan(0);
      }

      if (q.skill === 'listening') {
        expect(q.youtube).toBeDefined();
        expect(parseYouTubeUrl(q.youtube!.url)).not.toBeNull();
      }
      if (q.skill === 'reading') {
        expect(q.passage).toBeDefined();
        expect(q.passage!.paragraphs.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('picks a full 100-question 3-section exam distributed by difficulty with zero repetition', () => {
    const exam100 = SEED_ASSIGNMENTS.find((a) => a.id === 'assign-mastery-100')!;
    const built = buildThreeSectionAssessment(SEED_QUESTIONS, exam100, []);

    expect(built.totalRequested).toBe(100);
    expect(built.totalSelected).toBe(100);
    expect(built.shortages).toHaveLength(0);

    expect(built.sections[0].difficulty).toBe('easy');
    expect(built.sections[0].questions).toHaveLength(34);
    expect(built.sections[0].questions.every((q) => q.difficulty === 'easy')).toBe(true);

    expect(built.sections[1].difficulty).toBe('medium');
    expect(built.sections[1].questions).toHaveLength(34);
    expect(built.sections[1].questions.every((q) => q.difficulty === 'medium')).toBe(true);

    expect(built.sections[2].difficulty).toBe('hard');
    expect(built.sections[2].questions).toHaveLength(32);
    expect(built.sections[2].questions.every((q) => q.difficulty === 'hard')).toBe(true);

    const pickedIds = new Set(built.allQuestions.map((item) => item.question.id));
    expect(pickedIds.size).toBe(100);
  });

  it('guarantees zero repetition across consecutive tests and reports shortages cleanly when exhausted', () => {
    const state = createInitialState();
    const diag = SEED_ASSIGNMENTS.find((a) => a.id === 'assign-diagnostic-12')!;

    const run1 = buildThreeSectionAssessment(state.bank, diag, []);
    expect(run1.totalSelected).toBe(12);
    const seenAfter1 = run1.allQuestions.map((i) => i.question.id);

    const run2 = buildThreeSectionAssessment(state.bank, diag, seenAfter1);
    expect(run2.totalSelected).toBe(12);
    const run2Ids = run2.allQuestions.map((i) => i.question.id);

    for (const id of run2Ids) {
      expect(seenAfter1).not.toContain(id);
    }

    const allIdsExceptTwoHard = state.bank
      .filter((q) => q.id !== 'gram-h-01' && q.id !== 'vocab-h-01')
      .map((q) => q.id);

    const run3 = buildThreeSectionAssessment(state.bank, diag, allIdsExceptTwoHard);
    expect(run3.totalSelected).toBe(2);
    expect(run3.shortages.length).toBeGreaterThan(0);
    expect(run3.sections[2].questions.map((q) => q.id).sort()).toEqual(['gram-h-01', 'vocab-h-01']);
  });
});
