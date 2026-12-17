import { DEFAULT_ACCESS_IDS, DEFAULT_INSTITUTES } from '../domain/accessIds';
import type {
  Assignment,
  LanguaLabState,
  Question,
  SpeakingParagraph,
  WritingPrompt,
} from '../types/domain';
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

export const SEED_WRITING_PROMPTS: WritingPrompt[] = [
  {
    id: 'write-seed-01',
    topic: 'Technology and Deep Focus in Study',
    instructions:
      'Discuss how digital notifications affect student concentration and propose two practical habits that help learners stay focused during study sessions.',
    minWords: 60,
    maxWords: 150,
    createdBy: 'curriculum',
    teacherName: 'LanguaLab Curriculum',
    createdAt: '2026-01-18T09:00:00.000Z',
  },
  {
    id: 'write-seed-02',
    topic: 'Benefits of Daily Reading Habits',
    instructions:
      'Explain why reading articles or short essays for 20 minutes a day improves vocabulary and sentence clarity in academic writing.',
    minWords: 50,
    maxWords: 120,
    createdBy: 'curriculum',
    teacherName: 'LanguaLab Curriculum',
    createdAt: '2026-01-19T09:00:00.000Z',
  },
];

export const SEED_SPEAKING_PARAGRAPHS: SpeakingParagraph[] = [
  {
    id: 'speak-seed-01',
    title: 'Clear Articulation: The Science of Sleep',
    topic: 'Health & Science',
    paragraph:
      'Consistent sleep schedules strengthen memory retention and sharpen morning focus. When students rest for seven to eight hours each night, the brain organizes newly learned vocabulary and prepares for complex problem solving.',
    cueNote: 'Pause briefly after commas and stress key nouns like "schedules", "retention", and "vocabulary".',
    createdBy: 'curriculum',
    teacherName: 'LanguaLab Curriculum',
    createdAt: '2026-01-18T09:00:00.000Z',
  },
  {
    id: 'speak-seed-02',
    title: 'Confident Pacing: Public Speaking Clarity',
    topic: 'Communication Skills',
    paragraph:
      'Effective speakers guide their listeners with steady pacing and clear pronunciation. By slowing down before an important point, a presenter gives the audience time to absorb each idea with confidence.',
    cueNote: 'Keep a steady pace and clearly pronounce ending consonants on "speakers", "steady", and "confidence".',
    createdBy: 'curriculum',
    teacherName: 'LanguaLab Curriculum',
    createdAt: '2026-01-19T09:00:00.000Z',
  },
];

export function createInitialState(): LanguaLabState {
  return {
    schemaVersion: 1,
    classroomName: 'English Proficiency Lab (Cohort A)',
    institutes: DEFAULT_INSTITUTES.map((inst) => ({ ...inst })),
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
    integrityBlockedByStudent: {},
    teacherMessages: [],
    writingPrompts: SEED_WRITING_PROMPTS.map((p) => ({ ...p })),
    writingSubmissions: [],
    speakingParagraphs: SEED_SPEAKING_PARAGRAPHS.map((p) => ({ ...p })),
    speakingAttempts: [],
  };
}
