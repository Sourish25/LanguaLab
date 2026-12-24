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
      'Balanced placement test distributing 12 unique questions across Section 1, Section 2, and Section 3. Clear every mistake to pass each section.',
    skills: ['grammar', 'vocabulary', 'listening', 'reading'],
    sections: [
      { sectionNumber: 1, label: 'Section 1', difficulty: 'easy', questionCount: 4 },
      { sectionNumber: 2, label: 'Section 2', difficulty: 'medium', questionCount: 4 },
      { sectionNumber: 3, label: 'Section 3', difficulty: 'hard', questionCount: 4 },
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
      { sectionNumber: 1, label: 'Section 1', difficulty: 'easy', questionCount: 10 },
      { sectionNumber: 2, label: 'Section 2', difficulty: 'medium', questionCount: 10 },
      { sectionNumber: 3, label: 'Section 3', difficulty: 'hard', questionCount: 10 },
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
      { sectionNumber: 1, label: 'Section 1', difficulty: 'easy', questionCount: 34 },
      { sectionNumber: 2, label: 'Section 2', difficulty: 'medium', questionCount: 34 },
      { sectionNumber: 3, label: 'Section 3', difficulty: 'hard', questionCount: 32 },
    ],
    createdBy: 'curriculum',
    createdAt: '2026-01-17T09:00:00.000Z',
    preventRepeat: true,
  },
];

export const SEED_WRITING_PROMPTS: WritingPrompt[] = [
  {
    id: 'write-seed-01',
    section: 'Essay Writing',
    topic: 'Technology and Deep Focus in Study',
    instructions:
      'Discuss how digital notifications affect student concentration and propose two practical habits that help learners stay focused during study sessions.',
    difficulty: 'medium',
    minWords: 60,
    maxWords: 150,
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-18T09:00:00.000Z',
  },
  {
    id: 'write-seed-02',
    section: 'Paragraph Writing',
    topic: 'Benefits of Daily Reading Habits',
    instructions:
      'Explain why reading articles or short essays for 20 minutes a day improves vocabulary and sentence clarity in academic writing.',
    difficulty: 'easy',
    minWords: 50,
    maxWords: 120,
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-19T09:00:00.000Z',
  },
  {
    id: 'write-seed-03',
    section: 'Email Writing',
    topic: 'Requesting Project Feedback from a Mentor',
    instructions:
      'Write a polite, clear email to your faculty mentor requesting a 15-minute review of your project draft and sharing two specific questions.',
    difficulty: 'easy',
    minWords: 50,
    maxWords: 130,
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-20T09:00:00.000Z',
  },
  {
    id: 'write-seed-04',
    section: 'Article Writing',
    topic: 'Sustainable Habits on Campus',
    instructions:
      'Write an engaging short article highlighting three realistic steps students can take to reduce waste and energy use on campus.',
    difficulty: 'medium',
    minWords: 80,
    maxWords: 180,
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-21T09:00:00.000Z',
  },
  {
    id: 'write-seed-05',
    section: 'Report Writing',
    topic: 'Monthly Library Usage Summary',
    instructions:
      'Draft a concise factual report summarizing peak study hours, popular book categories, and one recommendation to improve seating availability.',
    difficulty: 'hard',
    minWords: 90,
    maxWords: 200,
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-22T09:00:00.000Z',
  },
  {
    id: 'write-seed-06',
    section: 'Application Writing',
    topic: 'Applying for a Summer Research Internship',
    instructions:
      'Write a formal application highlighting your academic strengths, one relevant project, and why you want to join the research team.',
    difficulty: 'hard',
    minWords: 80,
    maxWords: 180,
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-23T09:00:00.000Z',
  },
];

export const SEED_SPEAKING_PARAGRAPHS: SpeakingParagraph[] = [
  {
    id: 'speak-seed-01',
    section: 'Speaking Practice',
    title: 'Clear Articulation: The Science of Sleep',
    topic: 'Health & Science',
    difficulty: 'easy',
    paragraph:
      'Consistent sleep schedules strengthen memory retention and sharpen morning focus. When students rest for seven to eight hours each night, the brain organizes newly learned vocabulary and prepares for complex problem solving.',
    cueNote: 'Pause briefly after commas and stress key nouns like "schedules", "retention", and "vocabulary".',
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-18T09:00:00.000Z',
  },
  {
    id: 'speak-seed-02',
    section: 'Speaking Practice',
    title: 'Confident Pacing: Public Speaking Clarity',
    topic: 'Communication Skills',
    difficulty: 'medium',
    paragraph:
      'Effective speakers guide their listeners with steady pacing and clear pronunciation. By slowing down before an important point, a presenter gives the audience time to absorb each idea with confidence.',
    cueNote: 'Keep a steady pace and clearly pronounce ending consonants on "speakers", "steady", and "confidence".',
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-19T09:00:00.000Z',
  },
  {
    id: 'speak-seed-03',
    section: 'Dialogues',
    title: 'Team Stand-Up Check-In',
    topic: 'Workplace Dialogue',
    difficulty: 'easy',
    paragraph:
      'Good morning, Priya. Yesterday I finished drafting the introduction slides, and today I will verify the chart numbers. Could you review the summary section before our afternoon meeting so we stay on schedule?',
    cueNote: 'Use a warm, conversational tone and rise slightly in intonation on the final question.',
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-20T09:00:00.000Z',
  },
  {
    id: 'speak-seed-04',
    section: 'Monologue',
    title: 'One-Minute Personal Reflection',
    topic: 'Growth Mindset',
    difficulty: 'medium',
    paragraph:
      'Learning a new skill rarely moves in a straight line. Early mistakes often feel frustrating, yet each correction narrows the gap between confusion and fluency. With deliberate practice and honest feedback, steady progress becomes inevitable.',
    cueNote: 'Pause slightly after "straight line" and "fluency" to give the monologue clear rhythm.',
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-21T09:00:00.000Z',
  },
  {
    id: 'speak-seed-05',
    section: 'Group Discussions',
    title: 'Balancing AI Tools in Education',
    topic: 'Academic Ethics',
    difficulty: 'hard',
    paragraph:
      'I appreciate the point that digital tools accelerate research, and I agree they save time during brainstorming. However, we must also ensure students practice drafting and verifying arguments independently so critical thinking remains sharp.',
    cueNote: 'Emphasize transition markers like "However" and "independently" to sound structured in a discussion.',
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-22T09:00:00.000Z',
  },
  {
    id: 'speak-seed-06',
    section: 'Debates',
    title: 'Opening Statement: Flexible Work Weeks',
    topic: 'Workplace Policy',
    difficulty: 'hard',
    paragraph:
      'Honorable judges, we strongly support flexible work schedules because outcomes matter more than hours spent at a desk. When teams coordinate core overlap hours while retaining autonomy, productivity rises and burnout falls significantly.',
    cueNote: 'Project clearly on "strongly support" and finish "significantly" with calm authority.',
    createdBy: 'curriculum',
    teacherName: 'CLSL Curriculum',
    createdAt: '2026-01-23T09:00:00.000Z',
  },
];

export function createInitialState(): LanguaLabState {
  return {
    schemaVersion: 1,
    classroomName: 'English Proficiency Lab',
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
    progressionDeadlines: [],
  };
}
