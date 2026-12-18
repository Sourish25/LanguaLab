import { describe, expect, it } from 'vitest';
import { createInitialState, SEED_ASSIGNMENTS, SEED_QUESTIONS } from '../data/seedBank';
import {
  buildProgressiveCustomAssessment,
  buildProgressiveSkillAssessment,
  buildThreeSectionAssessment,
  buildTopicPracticeAssessment,
  getActiveProgressiveDifficulty,
  pickQuestionsFromPools,
} from '../domain/picker';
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

  it('strictly unlocks higher difficulty banks only after the lower bank is 100% completed', () => {
    const state = createInitialState();
    const easyGrammar = state.bank.filter((q) => q.skill === 'grammar' && q.difficulty === 'easy');
    const medGrammar = state.bank.filter((q) => q.skill === 'grammar' && q.difficulty === 'medium');
    const hardGrammar = state.bank.filter((q) => q.skill === 'grammar' && q.difficulty === 'hard');

    expect(easyGrammar).toHaveLength(9);
    expect(medGrammar).toHaveLength(9);
    expect(hardGrammar).toHaveLength(8);

    // Initially active tier is easy.
    expect(
      getActiveProgressiveDifficulty(state.bank, 'grammar', state.skillStats.grammar, state.mistakes),
    ).toBe('easy');
    const batch1 = buildProgressiveSkillAssessment(
      state.bank,
      'grammar',
      state.skillStats.grammar,
      state.mistakes,
      [],
      6,
    );
    expect(batch1.allQuestions).toHaveLength(6);
    expect(batch1.allQuestions.every((i) => i.question.difficulty === 'easy')).toBe(true);

    // Even when 8 of 9 easy questions are completed, the next batch must pick ONLY the 1 remaining easy question (not spill into medium).
    const partialEasyIds = easyGrammar.slice(0, 8).map((q) => q.id);
    const stat8Easy = {
      answeredIds: [...partialEasyIds],
      correctIds: [...partialEasyIds],
      weightedPointsEarned: 8,
      weightedPointsPossible: 8,
    };
    const batch2 = buildProgressiveSkillAssessment(
      state.bank,
      'grammar',
      stat8Easy,
      [],
      partialEasyIds,
      6,
    );
    expect(batch2.allQuestions).toHaveLength(1);
    expect(batch2.allQuestions[0].question.id).toBe(easyGrammar[8].id);
    expect(batch2.allQuestions[0].question.difficulty).toBe('easy');

    // If all 9 easy are seen/correct EXCEPT 1 has an unresolved mistake, easy remains active.
    const allEasyIds = easyGrammar.map((q) => q.id);
    const statAllEasy = {
      answeredIds: [...allEasyIds],
      correctIds: [...allEasyIds],
      weightedPointsEarned: 9,
      weightedPointsPossible: 9,
    };
    const unresolvedEasyMistake = [
      {
        id: 'm-easy-block',
        questionId: easyGrammar[0].id,
        skill: 'grammar' as const,
        difficulty: 'easy' as const,
        sectionNumber: 1 as const,
        assignmentId: 'a1',
        assignmentTitle: 'Test',
        prompt: easyGrammar[0].prompt,
        options: easyGrammar[0].options,
        correctIndex: easyGrammar[0].correctIndex,
        lastWrongIndex: 0 as const,
        explanation: easyGrammar[0].explanation,
        attemptCount: 1,
        status: 'unresolved' as const,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    expect(
      getActiveProgressiveDifficulty(state.bank, 'grammar', statAllEasy, unresolvedEasyMistake),
    ).toBe('easy');

    // Once all 9 easy questions are mastered with zero unresolved mistakes, medium unlocks.
    expect(getActiveProgressiveDifficulty(state.bank, 'grammar', statAllEasy, [])).toBe('medium');
    const medBatch = buildProgressiveSkillAssessment(
      state.bank,
      'grammar',
      statAllEasy,
      [],
      allEasyIds,
      6,
    );
    expect(medBatch.allQuestions).toHaveLength(6);
    expect(medBatch.allQuestions.every((i) => i.question.difficulty === 'medium')).toBe(true);

    // Once medium is also completed, hard unlocks.
    const easyAndMedIds = [...allEasyIds, ...medGrammar.map((q) => q.id)];
    const statEasyMed = {
      answeredIds: easyAndMedIds,
      correctIds: easyAndMedIds,
      weightedPointsEarned: 27,
      weightedPointsPossible: 27,
    };
    expect(getActiveProgressiveDifficulty(state.bank, 'grammar', statEasyMed, [])).toBe('hard');
    const hardBatch = buildProgressiveSkillAssessment(
      state.bank,
      'grammar',
      statEasyMed,
      [],
      easyAndMedIds,
      6,
    );
    expect(hardBatch.allQuestions).toHaveLength(6);
    expect(hardBatch.allQuestions.every((i) => i.question.difficulty === 'hard')).toBe(true);

    // Multi-skill progressive custom assessment draws each skill from its active progressive tier.
    const mixedProgressive = buildProgressiveCustomAssessment(
      state.bank,
      ['grammar', 'vocabulary'],
      { ...state.skillStats, grammar: statEasyMed },
      [],
      easyAndMedIds,
      8,
    );
    const gramQs = mixedProgressive.allQuestions.filter((i) => i.question.skill === 'grammar');
    const vocabQs = mixedProgressive.allQuestions.filter((i) => i.question.skill === 'vocabulary');
    expect(gramQs.length).toBeGreaterThan(0);
    expect(vocabQs.length).toBeGreaterThan(0);
    expect(gramQs.every((i) => i.question.difficulty === 'hard')).toBe(true);
    expect(vocabQs.every((i) => i.question.difficulty === 'easy')).toBe(true);
  });

  it('unlocks topic practice progressively as one continuous practice set and handles topics without easy items', () => {
    const state = createInitialState();
    const svEasy = state.bank.filter(
      (q) => q.topic === 'Subject-Verb Agreement' && q.difficulty === 'easy',
    );
    const svMed = state.bank.filter(
      (q) => q.topic === 'Subject-Verb Agreement' && q.difficulty === 'medium',
    );
    const svHard = state.bank.filter(
      (q) => q.topic === 'Subject-Verb Agreement' && q.difficulty === 'hard',
    );

    const runEasy = buildTopicPracticeAssessment(
      state.bank,
      'Subject-Verb Agreement',
      [],
      { skillStats: state.skillStats, mistakes: [] },
    );
    expect(runEasy.sections).toHaveLength(1);
    expect(runEasy.sections[0].label).not.toMatch(/Foundation|Core|Mastery/i);
    expect(runEasy.allQuestions.every((item) => item.question.difficulty === 'easy')).toBe(true);
    expect(runEasy.totalSelected).toBe(svEasy.length);

    // Master all easy questions in that topic -> medium unlocks cleanly as continuous practice set
    const easyMasteredStats = {
      ...state.skillStats,
      grammar: {
        answeredIds: svEasy.map((q) => q.id),
        correctIds: svEasy.map((q) => q.id),
        weightedPointsEarned: svEasy.length,
        weightedPointsPossible: svEasy.length,
      },
    };
    const runMed = buildTopicPracticeAssessment(
      state.bank,
      'Subject-Verb Agreement',
      svEasy.map((q) => q.id),
      { skillStats: easyMasteredStats, mistakes: [] },
    );
    expect(runMed.sections).toHaveLength(1);
    expect(runMed.allQuestions.every((item) => item.question.difficulty === 'medium')).toBe(true);
    expect(runMed.totalSelected).toBe(svMed.length);

    // Master medium -> hard unlocks
    const medMasteredStats = {
      ...state.skillStats,
      grammar: {
        answeredIds: [...svEasy, ...svMed].map((q) => q.id),
        correctIds: [...svEasy, ...svMed].map((q) => q.id),
        weightedPointsEarned: svEasy.length + svMed.length * 2,
        weightedPointsPossible: svEasy.length + svMed.length * 2,
      },
    };
    const runHard = buildTopicPracticeAssessment(
      state.bank,
      'Subject-Verb Agreement',
      [...svEasy, ...svMed].map((q) => q.id),
      { skillStats: medMasteredStats, mistakes: [] },
    );
    expect(runHard.sections).toHaveLength(1);
    expect(runHard.allQuestions.every((item) => item.question.difficulty === 'hard')).toBe(true);
    expect(runHard.totalSelected).toBe(svHard.length);

    // Topic with 0 easy questions starts cleanly at medium
    const customOnlyMedHard = [
      { ...svMed[0], id: 'cust-m-1', topic: 'Custom Med Topic', difficulty: 'medium' as const },
      { ...svHard[0], id: 'cust-h-1', topic: 'Custom Med Topic', difficulty: 'hard' as const },
    ];
    const runCustom = buildTopicPracticeAssessment(
      customOnlyMedHard,
      'Custom Med Topic',
      [],
      { skillStats: state.skillStats, mistakes: [] },
    );
    expect(runCustom.sections).toHaveLength(1);
    expect(runCustom.allQuestions.map((i) => i.question.id)).toEqual(['cust-m-1']);
  });

  it('picks mixed-difficulty assignments across selected skills including writing/speaking safely', () => {
    const state = createInitialState();
    const builtMixed = buildThreeSectionAssessment(
      state.bank,
      {
        id: 'assign-mixed-1',
        title: 'Mixed Skill Boost',
        description: 'Mixed assignment',
        skills: ['grammar', 'vocabulary', 'writing', 'speaking'],
        sections: [
          {
            sectionNumber: 1,
            label: 'Assignment Questions',
            difficulty: 'mixed',
            questionCount: 10,
          },
        ],
        createdBy: 'teacher',
        createdAt: '2026-06-01T00:00:00.000Z',
        preventRepeat: true,
      },
      [],
      () => 0.25,
    );

    expect(builtMixed.totalRequested).toBe(10);
    expect(builtMixed.totalSelected).toBe(10);
    expect(builtMixed.shortages).toHaveLength(0);
    expect(
      builtMixed.allQuestions.every(
        (item) => item.question.skill === 'grammar' || item.question.skill === 'vocabulary',
      ),
    ).toBe(true);
    const uniqueMixedIds = new Set(builtMixed.allQuestions.map((i) => i.question.id));
    expect(uniqueMixedIds.size).toBe(10);

    const expressiveOnly = buildThreeSectionAssessment(
      state.bank,
      {
        id: 'assign-expressive-only',
        title: 'Writing & Speaking Only',
        description: 'Expressive only',
        skills: ['writing', 'speaking'],
        sections: [],
        createdBy: 'teacher',
        createdAt: '2026-06-01T00:00:00.000Z',
        preventRepeat: true,
      },
      [],
    );
    expect(expressiveOnly.totalRequested).toBe(0);
    expect(expressiveOnly.totalSelected).toBe(0);
    expect(expressiveOnly.allQuestions).toHaveLength(0);

    // Duplicate skill entries in skills array must still balance evenly across unique skills
    const dedupedMixed = pickQuestionsFromPools(
      state.bank,
      ['grammar', 'grammar', 'vocabulary'],
      'mixed',
      6,
      new Set(),
      new Set(),
      true,
      () => 0.1,
    );
    expect(dedupedMixed.selected).toHaveLength(6);
    const grammarCount = dedupedMixed.selected.filter((q) => q.skill === 'grammar').length;
    const vocabCount = dedupedMixed.selected.filter((q) => q.skill === 'vocabulary').length;
    expect(grammarCount).toBe(3);
    expect(vocabCount).toBe(3);

    // NaN count returns empty safely
    const nanCount = pickQuestionsFromPools(
      state.bank,
      ['grammar'],
      'mixed',
      Number.NaN,
      new Set(),
      new Set(),
      true,
    );
    expect(nanCount.selected).toHaveLength(0);
  });
});
