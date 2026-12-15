export type ActiveSkill = 'grammar' | 'vocabulary' | 'listening' | 'reading';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type SectionNumber = 1 | 2 | 3;

export type AppRole = 'student' | 'teacher';

export type StudentTab = 'home' | 'mistakes' | 'assessments';

export type TeacherTab = 'distribute' | 'author' | 'upload' | 'bank';

export type HomeFocusTab = 'overview' | 'mistakes';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface AccessCredential {
  id: string;
  role: AppRole;
  label: string;
  defaultHandle: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface UserSession {
  role: AppRole;
  accessId?: string;
  displayName: string;
  handle: string;
  signedInAt: string;
}

export interface StudyLink {
  title: string;
  url: string;
  kind: 'youtube' | 'article';
  channelOrSource?: string;
}

export interface TopicMaterial {
  topic: string;
  summary: string;
  studyNotes?: string;
  links: StudyLink[];
  updatedAt: string;
}

export interface WorkspaceFilters {
  skill: 'all' | ActiveSkill;
  difficulty: 'all' | Difficulty;
  status: 'all' | 'blocked' | 'passed' | 'not-started' | 'unresolved' | 'cleared';
  source: 'all' | 'seed' | 'teacher';
  searchQuery: string;
}

export interface YouTubeListeningSource {
  url: string;
  videoId: string;
  title: string;
  channel: string;
  cueNote?: string;
}

export interface ReadingPassage {
  id: string;
  title: string;
  topic: string;
  paragraphs: string[];
}

export interface Question {
  id: string;
  skill: ActiveSkill;
  difficulty: Difficulty;
  topic?: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  studyNote?: string;
  topicLinks?: StudyLink[];
  source: 'seed' | 'teacher';
  createdAt: string;
  youtube?: YouTubeListeningSource;
  passageId?: string;
  passage?: ReadingPassage;
}

export interface SectionPlan {
  sectionNumber: SectionNumber;
  label: string;
  difficulty: Difficulty;
  questionCount: number;
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  skills: ActiveSkill[];
  sections: [SectionPlan, SectionPlan, SectionPlan];
  createdBy: 'curriculum' | 'teacher';
  createdAt: string;
  preventRepeat: boolean;
}

export interface MistakeRecord {
  id: string;
  questionId: string;
  skill: ActiveSkill;
  difficulty: Difficulty;
  topic?: string;
  sectionNumber: SectionNumber;
  assignmentId: string;
  assignmentTitle: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  lastWrongIndex: -1 | 0 | 1 | 2 | 3;
  explanation: string;
  studyNote?: string;
  topicLinks?: StudyLink[];
  youtube?: YouTubeListeningSource;
  passage?: ReadingPassage;
  attemptCount: number;
  status: 'unresolved' | 'cleared';
  createdAt: string;
  updatedAt: string;
  clearedAt?: string;
}

export interface SectionResultSummary {
  sectionNumber: SectionNumber;
  difficulty: Difficulty;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  blockingMistakeCount: number;
  passed: boolean;
}

export interface TestAttempt {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  startedAt: string;
  completedAt: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  questionIds: string[];
  wrongQuestionIds: string[];
  sectionSummaries: SectionResultSummary[];
}

export interface SkillProgressRecord {
  answeredIds: string[];
  correctIds: string[];
  weightedPointsEarned: number;
  weightedPointsPossible: number;
}

export interface ReminderSettings {
  enabled: boolean;
  cadenceMinutes: 15 | 30 | 60;
  browserNotifications: boolean;
  snoozedUntil?: string;
}

export interface LanguaLabState {
  schemaVersion: number;
  classroomName: string;
  accessIds: AccessCredential[];
  bank: Question[];
  topicMaterials: TopicMaterial[];
  assignments: Assignment[];
  mistakes: MistakeRecord[];
  attempts: TestAttempt[];
  seenQuestionIds: string[];
  skillStats: Record<ActiveSkill, SkillProgressRecord>;
  reminderSettings: ReminderSettings;
  integrityBlockedCount: number;
}

export interface SkillLevelReport {
  skill: ActiveSkill;
  label: string;
  formatLabel: string;
  level: number;
  maxLevel: 4;
  tierName: string;
  answeredCount: number;
  accuracyPercent: number | null;
  unresolvedMistakes: number;
  statusNote: string;
}

export interface AssignmentStatusReport {
  assignmentId: string;
  hasAttempt: boolean;
  latestAttempt?: TestAttempt;
  blockingMistakes: number;
  status: 'not-started' | 'blocked' | 'passed';
  sectionStatuses: Array<{
    sectionNumber: SectionNumber;
    difficulty: Difficulty;
    blockingMistakes: number;
    status: 'not-started' | 'blocked' | 'passed';
  }>;
}
