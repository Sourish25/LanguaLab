export type ActiveSkill = 'grammar' | 'vocabulary' | 'listening' | 'reading';

export type AllSkill = ActiveSkill | 'writing' | 'speaking';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type SectionNumber = 1 | 2 | 3;

export type AppRole = 'admin' | 'student' | 'teacher';

export type StudentTab =
  | 'home'
  | 'mistakes'
  | 'practice-again'
  | 'assessments'
  | 'study'
  | 'live-battle'
  | 'leaderboard'
  | 'life-skills'
  | 'skill'
  | 'writing'
  | 'speaking';

export type BattleSkill =
  | 'vocabulary'
  | 'grammar'
  | 'reading'
  | 'listening'
  | 'writing'
  | 'speaking'
  | 'life-skills';

export type LiveArenaSection = 'duel' | 'roleplay' | 'debate';

export interface LiveArenaSessionRecord {
  id: string;
  section: LiveArenaSection;
  roomCode?: string;
  title: string;
  detailLabel: string;
  studentId?: string;
  studentName: string;
  opponentName: string;
  opponentIsLivePeer: boolean;
  durationMs: number;
  turnsCompleted: number;
  wordsSpoken?: number;
  discourseMarkersCount?: number;
  completed: boolean;
  completedAt: string;
}

export interface LiveBattleRecord {
  id: string;
  roomCode: string;
  mode: 'code' | 'random';
  skill: BattleSkill;
  studentId?: string;
  studentName: string;
  opponentId?: string;
  opponentName: string;
  opponentIsLivePeer: boolean;
  playerScore: number;
  opponentScore: number;
  totalQuestions: number;
  playerTotalMs: number;
  opponentTotalMs: number;
  outcome: 'win' | 'loss' | 'draw';
  completedAt: string;
}

export type TeacherTab =
  | 'home'
  | 'questions'
  | 'distribute'
  | 'author'
  | 'upload'
  | 'bank'
  | 'students'
  | 'leaderboard'
  | 'community';

export type TeacherMessageKind = 'remark' | 'warning' | 'announcement';

export interface StudentTeacherMessage {
  id: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  kind: TeacherMessageKind;
  message: string;
  assignmentId?: string;
  assignmentTitle?: string;
  createdAt: string;
  readAt?: string;
}

export type HomeFocusTab = 'overview' | 'mistakes';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface InstituteRecord {
  id: string;
  name: string;
  purchasedTeacherSeats: number;
  purchasedStudentSeats: number;
  createdAt: string;
}

export interface AccessCredential {
  id: string;
  role: AppRole;
  instituteId: string;
  teacherCode: string;
  studentCode?: string;
  assignedTeacherId?: string;
  studentSeatLimit?: number;
  label: string;
  className?: string;
  passwordHash: string;
  defaultHandle?: string;
  isCr?: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export interface UserSession {
  role: AppRole;
  accessId?: string;
  instituteId?: string;
  teacherCode?: string;
  displayName: string;
  handle?: string;
  avatarUrl?: string;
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
  teacherId?: string;
  teacherName?: string;
  targetAudience?: 'all' | 'individual' | 'institute' | 'class';
  targetInstituteId?: string;
  targetTeacherId?: string;
  createdAt: string;
  youtube?: YouTubeListeningSource;
  passageId?: string;
  passage?: ReadingPassage;
}

export interface SectionPlan {
  sectionNumber: SectionNumber;
  label: string;
  difficulty: Difficulty | 'mixed';
  questionCount: number;
}

export interface LiveSchedule {
  startsAt: string;
  durationMinutes: number;
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  topic?: string;
  dueDate?: string;
  liveSchedule?: LiveSchedule;
  resultsPublishedAt?: string;
  skills: AllSkill[];
  sections: SectionPlan[];
  customQuestions?: Question[];
  createdBy: 'curriculum' | 'teacher';
  teacherId?: string;
  teacherName?: string;
  targetAudience?: 'all' | 'individual' | 'institute' | 'class';
  targetInstituteId?: string;
  targetTeacherId?: string;
  createdAt: string;
  preventRepeat: boolean;
}

export interface ProgressionDeadline {
  id: string;
  teacherId: string;
  skill: AllSkill;
  difficulty?: Difficulty;
  dueDate: string;
  updatedAt: string;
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
  studentId?: string;
  studentName?: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  lastWrongIndex: -1 | 0 | 1 | 2 | 3;
  wrongSelections?: Array<-1 | 0 | 1 | 2 | 3>;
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

export interface QuestionAttemptDetail {
  questionId: string;
  sectionNumber: SectionNumber;
  skill: ActiveSkill;
  difficulty: Difficulty;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  selectedIndex: -1 | 0 | 1 | 2 | 3;
  correctIndex: 0 | 1 | 2 | 3;
  isCorrect: boolean;
  timeSpentMs: number;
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
  studentId?: string;
  studentName?: string;
  studentHandle?: string;
  startedAt: string;
  completedAt: string;
  totalDurationMs?: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  questionIds: string[];
  wrongQuestionIds: string[];
  questionDetails?: QuestionAttemptDetail[];
  sectionSummaries: SectionResultSummary[];
  integrityFlags?: string[];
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

export interface WritingPrompt {
  id: string;
  section?: string;
  topic: string;
  instructions: string;
  difficulty?: Difficulty;
  minWords: number;
  maxWords: number;
  createdBy: 'curriculum' | 'teacher';
  teacherId?: string;
  teacherName?: string;
  targetAudience?: 'all' | 'individual' | 'institute' | 'class';
  targetInstituteId?: string;
  targetTeacherId?: string;
  createdAt: string;
}

export type WritingErrorCategory =
  | 'Spelling'
  | 'Grammar'
  | 'Tense'
  | 'Word Form'
  | 'Punctuation'
  | 'Capitalization'
  | 'Style';

export interface WritingAiCorrection {
  original: string;
  suggestion: string;
  reason: string;
  category?: WritingErrorCategory;
  sentence?: string;
  offset?: number;
  length?: number;
}

export interface WritingAiReadability {
  wordCount: number;
  sentenceCount: number;
  avgWordsPerSentence: number;
  uniqueWordPercent: number;
  paragraphCount: number;
  transitionCount: number;
}

export interface WritingWordUpgrade {
  word: string;
  count: number;
  alternatives: string[];
}

export interface WritingAiFeedback {
  overallScore: number;
  grammarScore: number;
  vocabularyScore: number;
  coherenceScore: number;
  relevanceScore: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  corrections: WritingAiCorrection[];
  model?: string;
  providerLabel?: string;
  readinessBand?: 'Foundational' | 'Independent' | 'Proficient';
  readability?: WritingAiReadability;
  wordUpgrades?: WritingWordUpgrade[];
  sectionTips?: string[];
  checkedAt: string;
}

export interface WritingSubmission {
  id: string;
  promptId: string;
  section?: string;
  topic: string;
  minWords: number;
  maxWords: number;
  studentId?: string;
  studentName: string;
  studentHandle?: string;
  responseText: string;
  wordCount: number;
  timeSpentMs: number;
  submittedAt: string;
  authorship?: {
    typedKeystrokes: number;
    burstInsertions: number;
    blockedPasteAttempts: number;
    flagged: boolean;
    summary: string;
  };
  aiScore?: number;
  aiFeedback?: WritingAiFeedback;
  teacherFeedback?: string;
  reviewedAt?: string;
}

export interface SpeakingParagraph {
  id: string;
  section?: string;
  title: string;
  topic: string;
  paragraph: string;
  difficulty?: Difficulty;
  cueNote?: string;
  createdBy: 'curriculum' | 'teacher';
  teacherId?: string;
  teacherName?: string;
  targetAudience?: 'all' | 'individual' | 'institute' | 'class';
  targetInstituteId?: string;
  targetTeacherId?: string;
  createdAt: string;
}

export interface SpeakingWordIssue {
  index: number;
  word: string;
  status: 'approx' | 'missed';
  heard?: string;
  syllables: string;
}

export interface SpeakingAttempt {
  id: string;
  paragraphId: string;
  section?: string;
  title: string;
  topic: string;
  targetParagraph: string;
  spokenTranscript: string;
  targetWordCount: number;
  matchedWordCount: number;
  accuracyPercent: number | null;
  pronunciationScore?: number | null;
  fluencyScore?: number | null;
  clarityScore?: number | null;
  paceStatus?: 'slow' | 'ideal' | 'fast' | 'none';
  approxWordCount?: number;
  missedWordCount?: number;
  fillerCount?: number;
  repeatCount?: number;
  pauseCount?: number;
  longestPauseMs?: number;
  recognitionConfidence?: number | null;
  speechLang?: string;
  audioRecordingId?: string;
  audioExpiresAt?: string;
  audioMimeType?: string;
  stuckWords?: SpeakingWordIssue[];
  durationMs: number;
  wordsPerMinute: number | null;
  recognitionUsed: boolean;
  studentId?: string;
  studentName: string;
  studentHandle?: string;
  submittedAt: string;
  authorship?: {
    typedKeystrokes: number;
    burstInsertions: number;
    blockedPasteAttempts: number;
    flagged: boolean;
    summary: string;
  };
  teacherFeedback?: string;
  reviewedAt?: string;
}

export interface LanguaLabState {
  schemaVersion: number;
  classroomName: string;
  institutes?: InstituteRecord[];
  accessIds: AccessCredential[];
  bank: Question[];
  topicMaterials: TopicMaterial[];
  assignments: Assignment[];
  mistakes: MistakeRecord[];
  attempts: TestAttempt[];
  seenQuestionIds: string[];
  skillStats: Record<ActiveSkill, SkillProgressRecord>;
  skillStatsByStudent?: Record<string, Record<ActiveSkill, SkillProgressRecord>>;
  seenQuestionIdsByStudent?: Record<string, string[]>;
  reminderSettings: ReminderSettings;
  integrityBlockedCount: number;
  integrityBlockedByStudent?: Record<string, number>;
  focusLossByStudent?: Record<string, number>;
  teacherMessages: StudentTeacherMessage[];
  writingPrompts: WritingPrompt[];
  writingSubmissions: WritingSubmission[];
  speakingParagraphs: SpeakingParagraph[];
  speakingAttempts: SpeakingAttempt[];
  progressionDeadlines?: ProgressionDeadline[];
  rewardedLeaderboardCycles?: string[];
  liveBattleHistory?: LiveBattleRecord[];
  liveArenaSessions?: LiveArenaSessionRecord[];
}

export interface SkillLevelReport {
  skill: ActiveSkill;
  label: string;
  formatLabel: string;
  level: 1 | 2 | 3;
  maxLevel: 3;
  tierName: string;
  levelCompletionPercent: number;
  levelCompletedCount: number;
  levelTotalCount: number;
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
    difficulty: Difficulty | 'mixed';
    blockingMistakes: number;
    status: 'not-started' | 'blocked' | 'passed';
  }>;
}
