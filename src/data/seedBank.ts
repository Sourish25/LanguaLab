import { DEFAULT_ACCESS_IDS } from '../domain/accessIds';
import type { Assignment, LanguaLabState, Question } from '../types/domain';
import { GRAMMAR_QUESTIONS } from './grammarQuestions';
import { LISTENING_QUESTIONS } from './listeningQuestions';
import { READING_QUESTIONS } from './readingQuestions';
import { SEED_TOPIC_MATERIALS } from './topicMaterials';
import { VOCAB_QUESTIONS } from './vocabQuestions';

export const SEED_QUESTIONS: Question[] = [
  ...GRAMMAR_QUESTIONS,
  ...VOCAB_QUESTIONS,
  ...LISTENING_QUESTIONS,
  ...READING_QUESTIONS,
];

export const SEED_ASSIGNMENTS: Assignment[] = [
  {
    id: 'assign-diagnostic-12',
    title: 'Core Diagnostic (3-Section Mixed)',
    description:
      'Balanced placement test distributing 12 unique questions across Foundation (Section 1), Core (Section 2), and Mastery (Section 3). Clear every mistake to pass each section.',
    skills: ['grammar', 'vocabulary', 'listening', 'reading'],
    sections: [
      { sectionNumber: 1, label: 'Section 1: Foundation', difficulty: 'easy', questionCount: 4 },
      { sectionNumber: 2, label: 'Section 2: Core Proficiency', difficulty: 'medium', questionCount: 4 },
      { sectionNumber: 3, label: 'Section 3: Mastery Challenge', difficulty: 'hard', questionCount: 4 },
    ],
    createdBy: 'curriculum',
    createdAt: '2026-01-15T09:00:00.000Z',
    preventRepeat: true,
  },
  {
    id: 'assign-midterm-30',
    title: 'Unit Fluency Check (30 Questions)',
    description:
      'Progressive 30-problem assessment spanning Grammar MCQs, Vocabulary, YouTube Listening, and Paragraph Reading.',
    skills: ['grammar', 'vocabulary', 'listening', 'reading'],
    sections: [
      { sectionNumber: 1, label: 'Section 1: Foundation', difficulty: 'easy', questionCount: 10 },
      { sectionNumber: 2, label: 'Section 2: Core Proficiency', difficulty: 'medium', questionCount: 10 },
      { sectionNumber: 3, label: 'Section 3: Mastery Challenge', difficulty: 'hard', questionCount: 10 },
    ],
    createdBy: 'curriculum',
    createdAt: '2026-01-16T09:00:00.000Z',
    preventRepeat: true,
  },
  {
    id: 'assign-mastery-100',
    title: 'Full 100-Problem Mastery Exam',
    description:
      'Complete 100-question 3-section exam drawn without repetition from the bank. Any missed problem enters your Mistake Vault until cleared.',
    skills: ['grammar', 'vocabulary', 'listening', 'reading'],
    sections: [
      { sectionNumber: 1, label: 'Section 1: Foundation', difficulty: 'easy', questionCount: 34 },
      { sectionNumber: 2, label: 'Section 2: Core Proficiency', difficulty: 'medium', questionCount: 34 },
      { sectionNumber: 3, label: 'Section 3: Mastery Challenge', difficulty: 'hard', questionCount: 32 },
    ],
    createdBy: 'curriculum',
    createdAt: '2026-01-17T09:00:00.000Z',
    preventRepeat: true,
  },
];

export function createInitialState(): LanguaLabState {
  return {
    schemaVersion: 1,
    classroomName: 'English Proficiency Lab (Cohort A)',
    accessIds: DEFAULT_ACCESS_IDS.map((c) => ({ ...c })),
    bank: [...SEED_QUESTIONS],
    topicMaterials: SEED_TOPIC_MATERIALS.map((m) => ({
      ...m,
      links: m.links.map((l) => ({ ...l })),
    })),
    assignments: [...SEED_ASSIGNMENTS],
    mistakes: [],
    attempts: [],
    seenQuestionIds: [],
    skillStats: {
      grammar: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
      vocabulary: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
      listening: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
      reading: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
    },
    reminderSettings: {
      enabled: true,
      cadenceMinutes: 30,
      browserNotifications: false,
    },
    integrityBlockedCount: 0,
  };
}
