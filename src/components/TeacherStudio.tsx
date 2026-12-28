import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_TEACHER_ID,
  getStudentsForTeacher,
  normalizeAccessId,
} from '../domain/accessIds';
import {
  getPromptAuthorLabel,
  getQuestionAuthorLabel,
  isDefaultClslPrompt,
  isDefaultClslQuestion,
  type SendTeacherAnnouncementPayload,
  type SendTeacherMessagePayload,
} from '../domain/actions';
import {
  exportQuestionsToJson,
  parseTeacherUpload,
  SAMPLE_CSV_TEMPLATE,
  type ImportParseResult,
} from '../domain/importer';
import { ACTIVE_SKILLS, ALL_SKILLS, difficultyDisplayLabel, getSkillLabel, SKILL_META } from '../domain/levels';
import { getSkillSections, hasStructuredSections, resolveCanonicalSection } from '../domain/skillSections';
import { playSound } from '../domain/soundFx';
import {
  dedupeStudyLinks,
  getQuestionTopic,
  listKnownTopics,
  normalizeTopicName,
  resolveTopicResources,
  validateStudyUrl,
} from '../domain/topics';
import {
  extendDueDateByDays,
  formatDueDateLabel,
  formatDurationLabel,
  formatLiveStartLabel,
  formatTimerClock,
  getLiveAssignmentWindow,
  isDueDateOverdue,
} from '../domain/time';
import {
  countWords,
  validateWordLimitRange,
} from '../domain/writingSpeaking';
import { parseYouTubeUrl } from '../domain/youtube';
import type {
  ActiveSkill,
  AllSkill,
  Assignment,
  Difficulty,
  LanguaLabState,
  Question,
  SpeakingParagraph,
  StudyLink,
  TeacherTab,
  TopicMaterial,
  UserSession,
  WritingPrompt,
} from '../types/domain';
import { ConfirmDialog } from './ConfirmDialog';
import {
  getLifeSkillCategoryForSection,
  getLifeSkillSectionsByCategory,
  LIFE_SKILL_CATEGORIES,
  LIFE_SKILL_SECTIONS,
  loadCustomLifeSkillsQuestions,
  removeCustomLifeSkillsQuestion,
  type LifeSkillCategoryId,
} from '../data/lifeSkills';
import {
  ArrowLeftIcon,
  BankIcon,
  CloseIcon,
  LifeSkillCategoryIcon,
  LifeSkillsIcon,
  SkillIcon,
  UploadIcon,
} from './Icons';
import { LifeSkillsQuestionAuthorForm } from './LifeSkillsQuestionAuthorForm';
import { ListeningAudioAuthorPanel } from './ListeningAudioAuthorPanel';
import { LeaderboardView } from './LeaderboardView';
import { TeacherHomeDashboard } from './TeacherHomeDashboard';
import { TeacherStudentReportsPanel } from './TeacherStudentReportsPanel';

export interface TeacherStudioProps {
  mode?: 'teacher' | 'admin';
  state: LanguaLabState;
  session: UserSession;
  avatarsByAccessId?: Record<string, string>;
  activeTab: TeacherTab;
  searchQuery: string;
  onChangeTab: (tab: TeacherTab) => void;
  onAddQuestions: (questions: Question[]) => void;
  onUpdateQuestion: (question: Question) => void;
  onDeleteQuestion: (questionId: string) => void;
  onUpsertTopicMaterial: (material: TopicMaterial) => void;
  onAddTopicQuestionSet: (payload: { material?: TopicMaterial; questions: Question[] }) => void;
  onPublishAssignment: (assignment: Assignment) => void;
  onPublishAssignmentResults?: (assignmentId: string) => void;
  onDeleteAssignment: (assignmentId: string) => void;
  onUpdateAssignmentDueDate: (assignmentId: string, dueDate?: string) => void;
  onUpsertProgressionDeadline: (payload: {
    teacherId: string;
    skill: AllSkill;
    difficulty?: Difficulty;
    dueDate?: string;
  }) => void;
  onRemoveProgressionDeadline: (deadlineId: string) => void;
  onAddWritingPrompt: (prompt: WritingPrompt) => void;
  onRemoveWritingPrompt: (promptId: string) => void;
  onReviewWritingSubmission: (submissionId: string, feedback: string) => void;
  onAddSpeakingParagraph: (paragraph: SpeakingParagraph) => void;
  onRemoveSpeakingParagraph: (paragraphId: string) => void;
  onReviewSpeakingAttempt: (attemptId: string, feedback: string) => void;
  onSendTeacherMessage: (payload: SendTeacherMessagePayload) => void;
  onSendTeacherAnnouncement: (payload: SendTeacherAnnouncementPayload) => number;
  onRemoveTeacherMessage: (messageId: string) => void;
  onResetStudentPassword?: (
    studentId: string,
    newPassword: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onUpdateClassName?: (teacherId: string, className: string) => void;
}

interface DraftSetQuestion {
  key: string;
  skill: ActiveSkill;
  difficulty: Difficulty;
  prompt: string;
  optA: string;
  optB: string;
  optC: string;
  optD: string;
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  passageTitle: string;
  passageText: string;
}

function createEmptySetQuestion(): DraftSetQuestion {
  return {
    key: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    skill: 'listening',
    difficulty: 'medium',
    prompt: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    correctIndex: 0,
    explanation: '',
    passageTitle: '',
    passageText: '',
  };
}

const STAGE_LEVEL_LABELS: Record<Difficulty, string> = {
  easy: 'Foundational',
  medium: 'Independent',
  hard: 'Proficient',
};

const ALL_SKILL_DESCRIPTIONS: Record<AllSkill, { label: string; desc: string }> = {
  grammar: {
    label: 'Grammar',
    desc: 'Add MCQ grammar questions with Foundational, Independent, or Proficient level.',
  },
  vocabulary: {
    label: 'Vocabulary',
    desc: 'Add MCQ vocabulary questions with Foundational, Independent, or Proficient level.',
  },
  listening: {
    label: 'Listening',
    desc: 'Attach YouTube lessons and comprehension MCQs paired with Echo Dictation.',
  },
  reading: {
    label: 'Reading',
    desc: 'Add multi-paragraph reading passages and MCQs by difficulty.',
  },
  writing: {
    label: 'Writing',
    desc: 'Set writing topics, word limits, and difficulty category.',
  },
  speaking: {
    label: 'Speaking',
    desc: 'Set read-aloud paragraphs, cues, and difficulty category.',
  },
};

export function TeacherStudio({
  mode = 'teacher',
  state,
  session,
  avatarsByAccessId,
  activeTab,
  searchQuery,
  onChangeTab,
  onAddQuestions,
  onUpdateQuestion,
  onDeleteQuestion,
  onUpsertTopicMaterial,
  onAddTopicQuestionSet,
  onPublishAssignment,
  onPublishAssignmentResults,
  onDeleteAssignment,
  onUpdateAssignmentDueDate,
  onUpsertProgressionDeadline,
  onRemoveProgressionDeadline,
  onAddWritingPrompt,
  onRemoveWritingPrompt,
  onReviewWritingSubmission,
  onAddSpeakingParagraph,
  onRemoveSpeakingParagraph,
  onReviewSpeakingAttempt,
  onSendTeacherMessage,
  onSendTeacherAnnouncement,
  onRemoveTeacherMessage,
  onResetStudentPassword,
  onUpdateClassName,
}: TeacherStudioProps) {
  const isAdminMode = mode === 'admin';
  const [authoringLifeSkills, setAuthoringLifeSkills] = useState(false);
  const [lsRefreshKey, setLsRefreshKey] = useState(0);
  const [skillFilter, setSkillFilter] = useState<'all' | AllSkill>('all');
  const [lifeCategoryFilter, setLifeCategoryFilter] = useState<'none' | LifeSkillCategoryId>('none');
  const [bankSectionFilter, setBankSectionFilter] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | Difficulty>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'seed' | 'teacher'>('all');

  const [assignTitle, setAssignTitle] = useState('');
  const [assignTopic, setAssignTopic] = useState('');
  const [assignDueDate, setAssignDueDate] = useState('');
  const [assignDescription, setAssignDescription] = useState('');
  const [assignSkills, setAssignSkills] = useState<AllSkill[]>([...ACTIVE_SKILLS]);
  const [assignLifeCategories, setAssignLifeCategories] = useState<LifeSkillCategoryId[]>([]);
  const [assignSkillSections, setAssignSkillSections] = useState<Record<string, string>>({});
  const [assignTargetAudience, setAssignTargetAudience] = useState<'all' | 'individual' | 'institute' | 'class'>('all');
  const [assignTargetInstituteId, setAssignTargetInstituteId] = useState('');
  const [assignTargetTeacherId, setAssignTargetTeacherId] = useState('');
  const [editingClassName, setEditingClassName] = useState(false);
  const [classNameDraft, setClassNameDraft] = useState('');
  const [assignIsLive, setAssignIsLive] = useState(false);
  const [assignLiveStart, setAssignLiveStart] = useState('');
  const [assignLiveDuration, setAssignLiveDuration] = useState('30');
  const [assignFeedback, setAssignFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [assignmentView, setAssignmentView] = useState<'overview' | 'create'>('overview');
  const [assignmentCustomQuestions, setAssignmentCustomQuestions] = useState<Question[]>([]);
  const [assignManualOpen, setAssignManualOpen] = useState(false);
  const [assignBulkOpen, setAssignBulkOpen] = useState(false);
  const [authorBulkOpen, setAuthorBulkOpen] = useState(false);
  const [amSkill, setAmSkill] = useState<string>('grammar');
  const [amSection, setAmSection] = useState<string>('');
  const [amDifficulty, setAmDifficulty] = useState<Difficulty>('easy');
  const [amTopic, setAmTopic] = useState('');
  const [amPrompt, setAmPrompt] = useState('');
  const [amOptA, setAmOptA] = useState('');
  const [amOptB, setAmOptB] = useState('');
  const [amOptC, setAmOptC] = useState('');
  const [amOptD, setAmOptD] = useState('');
  const [amCorrectIdx, setAmCorrectIdx] = useState<0 | 1 | 2 | 3>(0);
  const [amExplanation, setAmExplanation] = useState('');
  const [amYtUrl, setAmYtUrl] = useState('');
  const [amYtTitle, setAmYtTitle] = useState('');
  const [amPassageTitle, setAmPassageTitle] = useState('');
  const [amPassageText, setAmPassageText] = useState('');
  const [amFeedback, setAmFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [assignmentDueDrafts, setAssignmentDueDrafts] = useState<Record<string, string>>({});
  const [assignmentDueNotice, setAssignmentDueNotice] = useState<Record<string, string>>({});

  const [progSkill, setProgSkill] = useState<AllSkill>('grammar');
  const [progLevel, setProgLevel] = useState<'overall' | Difficulty>('overall');
  const [progDueDate, setProgDueDate] = useState('');
  const [progFeedback, setProgFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [progDraftDates, setProgDraftDates] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<Assignment | null>(null);
  const [deleteQuestionTarget, setDeleteQuestionTarget] = useState<Question | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [authorSkill, setAuthorSkill] = useState<AllSkill>('grammar');
  const [authorLifeCategory, setAuthorLifeCategory] = useState<LifeSkillCategoryId | null>(null);
  const qSkill: ActiveSkill =
    authorSkill === 'writing' || authorSkill === 'speaking' ? 'grammar' : authorSkill;
  const [qDifficulty, setQDifficulty] = useState<Difficulty>('easy');
  const [qTopic, setQTopic] = useState('');
  const [qStudyNote, setQStudyNote] = useState('');
  const [qTopicYtUrl, setQTopicYtUrl] = useState('');
  const [qTopicYtTitle, setQTopicYtTitle] = useState('');
  const [qStudyLinkUrl, setQStudyLinkUrl] = useState('');
  const [qStudyLinkTitle, setQStudyLinkTitle] = useState('');
  const [qExtraTopicLinks, setQExtraTopicLinks] = useState<StudyLink[]>([]);
  const [qPrompt, setQPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIdx, setCorrectIdx] = useState<0 | 1 | 2 | 3>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [ytUrl, setYtUrl] = useState('');
  const [ytTitle, setYtTitle] = useState('');
  const [ytChannel, setYtChannel] = useState('');
  const [qYtCueNote, setQYtCueNote] = useState('');
  const [passageTitle, setPassageTitle] = useState('');
  const [passageTopic, setPassageTopic] = useState('');
  const [passageText, setPassageText] = useState('');
  const [authorFeedback, setAuthorFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [setTopicName, setSetTopicName] = useState('');
  const [setStudyNotes, setSetStudyNotes] = useState('');
  const [setLinks, setSetLinks] = useState<StudyLink[]>([]);
  const [loadedTopicKey, setLoadedTopicKey] = useState<string | null>(null);
  const [topicSetYtUrl, setTopicSetYtUrl] = useState('');
  const [topicSetYtTitle, setTopicSetYtTitle] = useState('');
  const [topicSetYtChannel, setTopicSetYtChannel] = useState('');
  const [setArticleUrl, setSetArticleUrl] = useState('');
  const [setArticleTitle, setSetArticleTitle] = useState('');
  const [setQuestions, setSetQuestions] = useState<DraftSetQuestion[]>(() => [createEmptySetQuestion()]);
  const [setFeedback, setSetFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [uploadFilename, setUploadFilename] = useState('');
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadPreview, setUploadPreview] = useState<ImportParseResult | null>(null);
  const [uploadDoneMsg, setUploadDoneMsg] = useState<string | null>(null);
  const uploadRequestSeqRef = useRef(0);
  const prevTabRef = useRef<TeacherTab>(activeTab);

  const [writingSection, setWritingSection] = useState('');
  const [writingTopic, setWritingTopic] = useState('');
  const [writingInstructions, setWritingInstructions] = useState('');
  const [writingDifficulty, setWritingDifficulty] = useState<Difficulty>('medium');
  const [writingMinWords, setWritingMinWords] = useState('50');
  const [writingMaxWords, setWritingMaxWords] = useState('150');
  const [writingFeedbackMsg, setWritingFeedbackMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [writingReviewDrafts, setWritingReviewDrafts] = useState<Record<string, string>>({});
  const [writingReviewNotice, setWritingReviewNotice] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [deleteWritingTarget, setDeleteWritingTarget] = useState<WritingPrompt | null>(null);

  const [speakingSection, setSpeakingSection] = useState('');
  const [speakingTitle, setSpeakingTitle] = useState('');
  const [speakingTopic, setSpeakingTopic] = useState('');
  const [speakingDifficulty, setSpeakingDifficulty] = useState<Difficulty>('medium');
  const [speakingParagraphText, setSpeakingParagraphText] = useState('');
  const [speakingCueNote, setSpeakingCueNote] = useState('');
  const [speakingFeedbackMsg, setSpeakingFeedbackMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [speakingReviewDrafts, setSpeakingReviewDrafts] = useState<Record<string, string>>({});
  const [speakingReviewNotice, setSpeakingReviewNotice] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [deleteSpeakingTarget, setDeleteSpeakingTarget] = useState<SpeakingParagraph | null>(null);

  const resetAuthorForm = (preserveSkill = false) => {
    if (!preserveSkill) setAuthorSkill('grammar');
    setQDifficulty('easy');
    setQTopic('');
    setQStudyNote('');
    setQTopicYtUrl('');
    setQTopicYtTitle('');
    setQStudyLinkUrl('');
    setQStudyLinkTitle('');
    setQExtraTopicLinks([]);
    setQPrompt('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectIdx(0);
    setQExplanation('');
    setYtUrl('');
    setYtTitle('');
    setYtChannel('');
    setQYtCueNote('');
    setPassageTitle('');
    setPassageTopic('');
    setPassageText('');
  };

  const resetTopicSetForm = () => {
    setSetTopicName('');
    setSetStudyNotes('');
    setSetLinks([]);
    setLoadedTopicKey(null);
    setTopicSetYtUrl('');
    setTopicSetYtTitle('');
    setTopicSetYtChannel('');
    setSetArticleUrl('');
    setSetArticleTitle('');
    setSetQuestions([createEmptySetQuestion()]);
  };

  useEffect(() => {
    // Clear edit state only when leaving the author tab so bank -> Edit transitions survive.
    if (prevTabRef.current === 'author' && activeTab !== 'author') {
      setEditingQuestionId(null);
      resetAuthorForm();
      resetTopicSetForm();
      setAuthorFeedback(null);
      setSetFeedback(null);
    }
    if (prevTabRef.current === 'distribute' && activeTab !== 'distribute') {
      setAssignmentView('overview');
    }
    prevTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    setEditingQuestionId(null);
    resetAuthorForm();
    resetTopicSetForm();
    setAuthorFeedback(null);
    setSetFeedback(null);
  }, [session.role, session.accessId, session.signedInAt]);

  const currentTeacherId = session.accessId || DEMO_TEACHER_ID;
  const assignedStudents = useMemo(
    () =>
      isAdminMode
        ? state.accessIds.filter((c) => c.role === 'student')
        : getStudentsForTeacher(state.accessIds, currentTeacherId),
    [isAdminMode, state.accessIds, currentTeacherId],
  );
  const assignedStudentIdSet = useMemo(
    () => new Set(assignedStudents.map((s) => normalizeAccessId(s.id))),
    [assignedStudents],
  );

  const resetFilters = () => {
    setSkillFilter('all');
    setLifeCategoryFilter('none');
    setBankSectionFilter('all');
    setDifficultyFilter('all');
    setSourceFilter('all');
  };

  const hasActiveFilters =
    skillFilter !== 'all' ||
    lifeCategoryFilter !== 'none' ||
    bankSectionFilter !== 'all' ||
    difficultyFilter !== 'all' ||
    sourceFilter !== 'all';
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const selectedMcqSkills = useMemo(
    () => assignSkills.filter((s): s is ActiveSkill => s !== 'writing' && s !== 'speaking'),
    [assignSkills],
  );

  const knownTopics = useMemo(
    () => listKnownTopics({ topicMaterials: state.topicMaterials, bank: state.bank }),
    [state.topicMaterials, state.bank],
  );

  const matchedSetTopicMaterial = useMemo(() => {
    const clean = normalizeTopicName(setTopicName).toLowerCase();
    if (!clean) return undefined;
    return state.topicMaterials.find((m) => m.topic.toLowerCase() === clean);
  }, [setTopicName, state.topicMaterials]);

  const filteredBank = useMemo(() => {
    if (lifeCategoryFilter !== 'none') return [];
    if (skillFilter === 'writing' || skillFilter === 'speaking') return [];
    const normTeacher = normalizeAccessId(currentTeacherId);
    return state.bank.filter((q) => {
      if (isAdminMode) {
        if (!isDefaultClslQuestion(q)) return false;
      } else {
        // Teachers only see questions they authored themselves (never global CLSL defaults or other teachers' questions).
        if (q.source !== 'teacher') return false;
        if (q.teacherId && normalizeAccessId(q.teacherId) !== normTeacher) return false;
      }
      if (skillFilter !== 'all' && q.skill !== skillFilter) return false;
      if (bankSectionFilter !== 'all') {
        const canonical = hasStructuredSections(q.skill)
          ? resolveCanonicalSection(q.skill, getQuestionTopic(q))
          : getQuestionTopic(q);
        if (canonical.toLowerCase() !== bankSectionFilter.toLowerCase()) return false;
      }
      if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
      if (sourceFilter !== 'all' && q.source !== sourceFilter) return false;
      if (normalizedQuery) {
        const haystack = [
          q.prompt,
          q.skill,
          q.difficulty,
          getQuestionTopic(q),
          getQuestionAuthorLabel(q),
          q.studyNote ?? '',
          q.source,
          q.explanation,
          q.youtube?.title ?? '',
          q.youtube?.channel ?? '',
          q.passage?.title ?? '',
          q.passage?.topic ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [state.bank, isAdminMode, currentTeacherId, skillFilter, lifeCategoryFilter, bankSectionFilter, difficultyFilter, sourceFilter, normalizedQuery]);

  const filteredAssignments = useMemo(() => {
    const normTeacher = normalizeAccessId(currentTeacherId);
    return state.assignments.filter((a) => {
      if (a.createdBy !== 'teacher') return false;
      if (isAdminMode) {
        if (!a.teacherId || !/^ADM-/i.test(normalizeAccessId(a.teacherId))) return false;
      } else if (a.teacherId && normalizeAccessId(a.teacherId) !== normTeacher) {
        return false;
      }
      if (skillFilter !== 'all' && !a.skills.includes(skillFilter)) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = `${a.title} ${a.description} ${a.topic ?? ''} ${a.skills.join(' ')}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [state.assignments, currentTeacherId, skillFilter, normalizedQuery]);

  const teacherProgressionDeadlines = useMemo(() => {
    const normTeacher = normalizeAccessId(currentTeacherId);
    return (state.progressionDeadlines ?? []).filter(
      (d) => !d.teacherId || normalizeAccessId(d.teacherId) === normTeacher,
    );
  }, [state.progressionDeadlines, currentTeacherId]);

  const hasLiveTeacherAssignments = useMemo(
    () => activeTab === 'distribute' && filteredAssignments.some((a) => Boolean(a.liveSchedule)),
    [activeTab, filteredAssignments],
  );
  const [liveNowMs, setLiveNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!hasLiveTeacherAssignments) return;
    setLiveNowMs(Date.now());
    const id = window.setInterval(() => setLiveNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasLiveTeacherAssignments]);

  const parsedPreviewYt = authorSkill === 'listening' ? parseYouTubeUrl(ytUrl) : null;
  const parsedTopicSetYt =
    authorSkill === 'listening' && topicSetYtUrl.trim() ? parseYouTubeUrl(topicSetYtUrl) : null;

  const handleAuthorSkillChange = (nextSkill: AllSkill) => {
    setAuthorSkill(nextSkill);
    setAuthorFeedback(null);
    setWritingFeedbackMsg(null);
    setSpeakingFeedbackMsg(null);
    setSetFeedback(null);
    if (nextSkill !== 'listening') {
      setYtUrl('');
      setYtTitle('');
      setYtChannel('');
      setQYtCueNote('');
    }
    if (nextSkill !== 'reading') {
      setPassageTitle('');
      setPassageTopic('');
      setPassageText('');
    }
    if (!isEditing) {
      setQTopic('');
    }
  };

  const handleStartEditQuestion = (question: Question) => {
    setEditingQuestionId(question.id);
    setAuthorSkill(question.skill);
    setQDifficulty(question.difficulty);
    setQTopic(
      hasStructuredSections(question.skill)
        ? resolveCanonicalSection(question.skill, question.topic ?? question.passage?.topic ?? '')
        : (question.topic ?? question.passage?.topic ?? ''),
    );
    setQStudyNote(question.studyNote ?? '');
    const firstYtLink = question.topicLinks?.find((l) => l.kind === 'youtube');
    const firstArtLink = question.topicLinks?.find((l) => l.kind === 'article');
    const remainingLinks = (question.topicLinks ?? []).filter(
      (l) => l !== firstYtLink && l !== firstArtLink,
    );
    setQTopicYtUrl(firstYtLink?.url ?? '');
    setQTopicYtTitle(firstYtLink?.title ?? '');
    setQStudyLinkUrl(firstArtLink?.url ?? '');
    setQStudyLinkTitle(firstArtLink?.title ?? '');
    setQExtraTopicLinks(remainingLinks.map((l) => ({ ...l })));
    setQPrompt(question.prompt);
    setOptA(question.options[0]);
    setOptB(question.options[1]);
    setOptC(question.options[2]);
    setOptD(question.options[3]);
    setCorrectIdx(question.correctIndex);
    setQExplanation(question.explanation);

    if (question.skill === 'listening' && question.youtube) {
      setYtUrl(question.youtube.url);
      setYtTitle(question.youtube.title);
      setYtChannel(question.youtube.channel);
      setQYtCueNote(question.youtube.cueNote ?? '');
    } else {
      setYtUrl('');
      setYtTitle('');
      setYtChannel('');
      setQYtCueNote('');
    }

    if (question.skill === 'reading' && question.passage) {
      setPassageTitle(question.passage.title);
      setPassageTopic(question.passage.topic);
      setPassageText(question.passage.paragraphs.join('\n\n'));
    } else {
      setPassageTitle('');
      setPassageTopic('');
      setPassageText('');
    }

    setAuthorFeedback(null);
    onChangeTab('author');
  };

  const handleCancelEdit = () => {
    setEditingQuestionId(null);
    resetAuthorForm(true);
    setAuthorFeedback(null);
  };

  const handlePublishAssignment = (event: React.FormEvent) => {
    event.preventDefault();
    if (!assignTitle.trim()) {
      setAssignFeedback({ ok: false, text: 'Enter an assignment title before publishing.' });
      return;
    }
    if (assignSkills.length === 0 && assignLifeCategories.length === 0) {
      setAssignFeedback({ ok: false, text: 'Select at least one skill to include.' });
      return;
    }
    if (isAdminMode) {
      if (assignTargetAudience === 'institute' && !assignTargetInstituteId.trim()) {
        setAssignFeedback({ ok: false, text: 'Select an institute to receive this assignment.' });
        return;
      }
      if (assignTargetAudience === 'class' && !assignTargetTeacherId.trim()) {
        setAssignFeedback({ ok: false, text: 'Select a class/teacher to receive this assignment.' });
        return;
      }
    }
    const hasMcq = selectedMcqSkills.length > 0;
    const customCount = assignmentCustomQuestions.length;
    const effectiveQuestionCount = customCount > 0 ? customCount : 12;

    let liveSchedulePayload: Assignment['liveSchedule'];
    if (assignIsLive) {
      const startMs = new Date(assignLiveStart.trim()).getTime();
      if (!assignLiveStart.trim() || !Number.isFinite(startMs)) {
        setAssignFeedback({
          ok: false,
          text: 'Enter a valid start date and time for the live assignment.',
        });
        return;
      }
      const parsedDuration = Math.floor(Number(assignLiveDuration));
      if (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 480) {
        setAssignFeedback({
          ok: false,
          text: 'Live assignment duration must be between 1 and 480 minutes.',
        });
        return;
      }
      liveSchedulePayload = {
        startsAt: new Date(startMs).toISOString(),
        durationMinutes: parsedDuration,
      };
    }

    const selectedSubSectionSummary = [
      ...assignSkills
        .filter((sk) => assignSkillSections[sk]?.trim())
        .map((sk) => `${getSkillLabel(sk)}: ${assignSkillSections[sk]}`),
      ...assignLifeCategories
        .filter((catId) => assignSkillSections[`life:${catId}`]?.trim())
        .map((catId) => {
          const catLabel = LIFE_SKILL_CATEGORIES.find((c) => c.id === catId)?.label ?? catId;
          return `${catLabel}: ${assignSkillSections[`life:${catId}`]}`;
        }),
    ].join(', ');
    const cleanTopic = normalizeTopicName(assignTopic || selectedSubSectionSummary);
    const cleanDue = liveSchedulePayload ? '' : assignDueDate.trim();
    const skillSummary = [
      ...assignSkills.map((s) => getSkillLabel(s)),
      ...assignLifeCategories.map(
        (catId) => LIFE_SKILL_CATEGORIES.find((c) => c.id === catId)?.label ?? catId,
      ),
    ].join(', ');
    const newAssignment: Assignment = {
      id: `teacher-assign-${Date.now()}`,
      title: assignTitle.trim(),
      description:
        assignDescription.trim() ||
        (customCount > 0
          ? `${isAdminMode ? 'CLSL Admin' : 'Teacher'}-uploaded assignment (${customCount} Qs).`
          : `${isAdminMode ? 'CLSL Admin' : 'Teacher'}-published assignment (${skillSummary}).`),
      ...(cleanTopic ? { topic: cleanTopic } : {}),
      ...(cleanDue ? { dueDate: cleanDue } : {}),
      ...(liveSchedulePayload ? { liveSchedule: liveSchedulePayload } : {}),
      skills: assignSkills,
      sections:
        hasMcq || customCount > 0
          ? [
              {
                sectionNumber: 1,
                label: 'Assignment Questions',
                difficulty: 'mixed',
                questionCount: effectiveQuestionCount,
              },
            ]
          : [],
      ...(customCount > 0 ? { customQuestions: assignmentCustomQuestions } : {}),
      createdBy: 'teacher',
      teacherId: currentTeacherId,
      teacherName: isAdminMode ? 'CLSL Admin' : session.displayName,
      ...(isAdminMode
        ? {
            targetAudience: assignTargetAudience,
            ...(assignTargetAudience === 'institute' && assignTargetInstituteId
              ? { targetInstituteId: assignTargetInstituteId }
              : {}),
            ...(assignTargetAudience === 'class' && assignTargetTeacherId
              ? { targetTeacherId: assignTargetTeacherId }
              : {}),
          }
        : {}),
      createdAt: new Date().toISOString(),
      preventRepeat: true,
    };

    onPublishAssignment(newAssignment);
    playSound('success');
    setAssignTitle('');
    setAssignTopic('');
    setAssignDueDate('');
    setAssignDescription('');
    setAssignIsLive(false);
    setAssignLiveStart('');
    setAssignLiveDuration('30');
    setAssignmentCustomQuestions([]);
    setAssignLifeCategories([]);
    setAssignSkillSections({});
    setAssignTargetAudience('all');
    setAssignTargetInstituteId('');
    setAssignTargetTeacherId('');
    setAssignManualOpen(false);
    setAssignBulkOpen(false);
    setAmFeedback(null);
    setAssignmentView('overview');
    setAssignFeedback({
      ok: true,
      text: liveSchedulePayload
        ? `Published live assignment "${newAssignment.title}" (${formatLiveStartLabel(liveSchedulePayload.startsAt)}, ${liveSchedulePayload.durationMinutes} min).`
        : `Published "${newAssignment.title}" to Student Assignments.`,
    });
  };

  const resetAssignManualDraft = () => {
    setAmSection('');
    setAmTopic('');
    setAmPrompt('');
    setAmOptA('');
    setAmOptB('');
    setAmOptC('');
    setAmOptD('');
    setAmCorrectIdx(0);
    setAmExplanation('');
    setAmYtUrl('');
    setAmYtTitle('');
    setAmPassageTitle('');
    setAmPassageText('');
  };

  const handleAddManualAssignmentQuestion = () => {
    setAmFeedback(null);
    const isLifeSkill = amSkill.startsWith('life:');
    const lifeCatId = isLifeSkill ? (amSkill.slice(5) as LifeSkillCategoryId) : null;
    const skillHasSections = isLifeSkill || hasStructuredSections(amSkill as AllSkill);
    const resolvedSection = amSection.trim();
    if (skillHasSections && !resolvedSection) {
      setAmFeedback({ ok: false, text: 'Please select a sub-section for this question.' });
      return;
    }
    const cleanPrompt = amPrompt.trim();
    if (cleanPrompt.length < 5) {
      setAmFeedback({ ok: false, text: 'Enter a question prompt (at least 5 characters).' });
      return;
    }
    const opts = [amOptA.trim(), amOptB.trim(), amOptC.trim(), amOptD.trim()];
    if (opts.some((o) => !o)) {
      setAmFeedback({ ok: false, text: 'Fill in all four MCQ options (A, B, C, D).' });
      return;
    }
    const effectiveSkill: ActiveSkill =
      amSkill === 'vocabulary' ||
      amSkill === 'grammar' ||
      amSkill === 'listening' ||
      amSkill === 'reading'
        ? amSkill
        : 'grammar';
    let ytPayload: Question['youtube'];
    if (amSkill === 'listening') {
      const parsed = parseYouTubeUrl(amYtUrl);
      if (!parsed) {
        setAmFeedback({ ok: false, text: 'Enter a valid YouTube URL for Listening questions.' });
        return;
      }
      ytPayload = {
        url: parsed.watchUrl,
        videoId: parsed.videoId,
        title: amYtTitle.trim() || 'Listening Clip',
        channel: 'YouTube Lesson',
      };
    }
    let readingFields: Pick<Question, 'passageId' | 'passage'> = {};
    if (amSkill === 'reading') {
      const paragraphs = amPassageText
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (paragraphs.length === 0) {
        setAmFeedback({ ok: false, text: 'Enter at least one paragraph for Reading questions.' });
        return;
      }
      const pid = `assign-pass-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      readingFields = {
        passageId: pid,
        passage: {
          id: pid,
          title: amPassageTitle.trim() || 'Reading Passage',
          topic: resolvedSection || amTopic.trim() || 'Reading Comprehension',
          paragraphs,
        },
      };
    }
    const displaySkillLabel = isLifeSkill
      ? LIFE_SKILL_CATEGORIES.find((c) => c.id === lifeCatId)?.label ?? 'Life Skills'
      : getSkillLabel(amSkill as AllSkill);
    const newQ: Question = {
      id: `assign-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      skill: effectiveSkill,
      difficulty: amDifficulty,
      topic: resolvedSection || amTopic.trim() || displaySkillLabel,
      prompt: cleanPrompt,
      options: [opts[0], opts[1], opts[2], opts[3]],
      correctIndex: amCorrectIdx,
      explanation: amExplanation.trim() || 'Review the question and options carefully.',
      source: isAdminMode ? 'seed' : 'teacher',
      ...(isAdminMode
        ? { teacherName: 'CLSL' }
        : { teacherId: normalizeAccessId(currentTeacherId), teacherName: session.displayName }),
      createdAt: new Date().toISOString(),
      ...(ytPayload ? { youtube: ytPayload } : {}),
      ...readingFields,
    };
    setAssignmentCustomQuestions((prev) => [...prev, newQ]);
    if (isLifeSkill && lifeCatId) {
      if (!assignLifeCategories.includes(lifeCatId)) {
        setAssignLifeCategories((prev) => [...prev, lifeCatId]);
      }
      if (resolvedSection) {
        setAssignSkillSections((prev) => ({ ...prev, [`life:${lifeCatId}`]: resolvedSection }));
      }
    } else {
      const sk = amSkill as AllSkill;
      if (!assignSkills.includes(sk)) {
        setAssignSkills((prev) => [...prev, sk]);
      }
      if (resolvedSection) {
        setAssignSkillSections((prev) => ({ ...prev, [sk]: resolvedSection }));
      }
    }
    resetAssignManualDraft();
    setAmFeedback({ ok: true, text: `Added ${displaySkillLabel} question to this assignment.` });
  };

  const handleSaveProgressionDeadline = (event: React.FormEvent) => {
    event.preventDefault();
    setProgFeedback(null);
    const difficultyArg =
      progSkill === 'writing' || progSkill === 'speaking' || progLevel === 'overall'
        ? undefined
        : progLevel;
    const cleanDate = progDueDate.trim();
    if (!cleanDate) {
      onUpsertProgressionDeadline({
        teacherId: currentTeacherId,
        skill: progSkill,
        difficulty: difficultyArg,
        dueDate: undefined,
      });
      setProgFeedback({
        ok: true,
        text: `Cleared deadline for ${ALL_SKILL_DESCRIPTIONS[progSkill].label}${
          difficultyArg ? ` (${STAGE_LEVEL_LABELS[difficultyArg]})` : ''
        }. Students will see no due date.`,
      });
      return;
    }
    onUpsertProgressionDeadline({
      teacherId: currentTeacherId,
      skill: progSkill,
      difficulty: difficultyArg,
      dueDate: cleanDate,
    });
    playSound('success');
    setProgFeedback({
      ok: true,
      text: `Deadline set for ${ALL_SKILL_DESCRIPTIONS[progSkill].label}${
        difficultyArg ? ` (${STAGE_LEVEL_LABELS[difficultyArg]})` : ''
      }: ${formatDueDateLabel(cleanDate)}.`,
    });
  };

  const handleSaveQuestion = (event: React.FormEvent) => {
    event.preventDefault();
    setAuthorFeedback(null);

    if (qPrompt.trim().length < 5) {
      setAuthorFeedback({ ok: false, text: 'Question prompt must be at least 5 characters.' });
      return;
    }

    const options = [optA.trim(), optB.trim(), optC.trim(), optD.trim()];
    if (options.some((o) => !o)) {
      setAuthorFeedback({ ok: false, text: 'Fill in all four MCQ options (A, B, C, D).' });
      return;
    }

    let youtubePayload: Question['youtube'];
    if (qSkill === 'listening') {
      const parsed = parseYouTubeUrl(ytUrl);
      if (!parsed) {
        setAuthorFeedback({
          ok: false,
          text: 'Listening questions require a valid YouTube watch or share URL (youtube.com or youtu.be).',
        });
        return;
      }
      youtubePayload = {
        url: parsed.watchUrl,
        videoId: parsed.videoId,
        title: ytTitle.trim() || 'Teacher Listening Video',
        channel: ytChannel.trim() || 'YouTube Lesson',
        ...(qYtCueNote.trim() ? { cueNote: qYtCueNote.trim() } : {}),
      };
    }

    let readingPayload: { passageId: string; passage: NonNullable<Question['passage']> } | undefined;
    if (qSkill === 'reading') {
      const paragraphs = passageText
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (paragraphs.length === 0) {
        setAuthorFeedback({
          ok: false,
          text: 'Reading questions require at least one paragraph in the reading passage field.',
        });
        return;
      }
      const existingEditing = editingQuestionId
        ? state.bank.find((q) => q.id === editingQuestionId)
        : undefined;
      const pid = existingEditing?.passageId || `teacher-pass-${Date.now()}`;
      readingPayload = {
        passageId: pid,
        passage: {
          id: pid,
          title: passageTitle.trim() || 'Teacher Reading Passage',
          topic: normalizeTopicName(qTopic) || passageTopic.trim() || 'Classroom Reading',
          paragraphs,
        },
      };
    }

    const extraLinks: StudyLink[] = [...qExtraTopicLinks.map((l) => ({ ...l }))];
    if (qTopicYtUrl.trim()) {
      const parsedExtraYt = parseYouTubeUrl(qTopicYtUrl);
      if (!parsedExtraYt) {
        setAuthorFeedback({
          ok: false,
          text: 'Related Topic YouTube Link must be a valid youtube.com or youtu.be URL.',
        });
        return;
      }
      extraLinks.push({
        title: qTopicYtTitle.trim() || 'Topic YouTube Lesson',
        url: parsedExtraYt.watchUrl,
        kind: 'youtube',
      });
    }
    if (qStudyLinkUrl.trim()) {
      const checkedLink = validateStudyUrl(qStudyLinkUrl);
      if (!checkedLink.valid) {
        setAuthorFeedback({ ok: false, text: checkedLink.reason });
        return;
      }
      extraLinks.push({
        title: qStudyLinkTitle.trim() || (checkedLink.kind === 'youtube' ? 'Topic Video' : 'Topic Study Material'),
        url: checkedLink.normalizedUrl,
        kind: checkedLink.kind,
      });
    }

    const cleanTopic =
      hasStructuredSections(qSkill)
        ? resolveCanonicalSection(qSkill, qTopic)
        : normalizeTopicName(qTopic) || SKILL_META[qSkill].label;
    if (hasStructuredSections(qSkill) && !getSkillSections(qSkill).includes(cleanTopic)) {
      setAuthorFeedback({
        ok: false,
        text: `Select a required ${ALL_SKILL_DESCRIPTIONS[qSkill].label} section before saving this question.`,
      });
      return;
    }
    const cleanStudyNote = normalizeTopicName(qStudyNote);
    const dedupedExtraLinks = dedupeStudyLinks(extraLinks);

    const syncTopicMaterialIfNeeded = () => {
      const combinedLinks = dedupeStudyLinks([
        ...dedupedExtraLinks,
        ...(youtubePayload
          ? [
              {
                title: youtubePayload.title,
                url: youtubePayload.url,
                kind: 'youtube' as const,
                channelOrSource: youtubePayload.channel,
              },
            ]
          : []),
      ]);
      if (cleanStudyNote || combinedLinks.length > 0) {
        const existingMat = resolveTopicResources(cleanTopic, {
          bank: state.bank,
          topicMaterials: state.topicMaterials,
        });
        const mergedLinks = dedupeStudyLinks([...combinedLinks, ...existingMat.links]);
        const existingMatRecord = state.topicMaterials.find(
          (m) => m.topic.toLowerCase() === cleanTopic.toLowerCase(),
        );
        onUpsertTopicMaterial({
          topic: cleanTopic,
          summary: existingMatRecord?.summary || `Study material and practice links for ${cleanTopic}.`,
          studyNotes: cleanStudyNote || existingMatRecord?.studyNotes,
          links: mergedLinks,
          updatedAt: new Date().toISOString(),
        });
      }
    };

    if (editingQuestionId !== null) {
      const existing = state.bank.find((q) => q.id === editingQuestionId);
      if (!existing) {
        setEditingQuestionId(null);
        resetAuthorForm();
        setAuthorFeedback({
          ok: false,
          text: 'The selected question could not be found in the bank.',
        });
        return;
      }

      const updated: Question = {
        id: existing.id,
        skill: qSkill,
        difficulty: qDifficulty,
        topic: cleanTopic,
        prompt: qPrompt.trim(),
        options: [options[0], options[1], options[2], options[3]],
        correctIndex: correctIdx,
        explanation: qExplanation.trim() || 'Review the core concept covered by this question.',
        ...(cleanStudyNote ? { studyNote: cleanStudyNote } : {}),
        ...(dedupedExtraLinks.length > 0 ? { topicLinks: dedupedExtraLinks } : {}),
        source: existing.source,
        createdAt: existing.createdAt,
        ...(youtubePayload ? { youtube: youtubePayload } : {}),
        ...(readingPayload ? readingPayload : {}),
      };

      onUpdateQuestion(updated);
      syncTopicMaterialIfNeeded();
      setEditingQuestionId(null);
      resetAuthorForm();
      setAuthorFeedback({
        ok: true,
        text: `Updated ${qSkill} (${qDifficulty}) question in the bank (topic: ${cleanTopic}).`,
      });
      return;
    }

    const question: Question = {
      id: `teacher-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      skill: qSkill,
      difficulty: qDifficulty,
      topic: cleanTopic,
      prompt: qPrompt.trim(),
      options: [options[0], options[1], options[2], options[3]],
      correctIndex: correctIdx,
      explanation: qExplanation.trim() || 'Review the core concept covered by this question.',
      ...(cleanStudyNote ? { studyNote: cleanStudyNote } : {}),
      ...(dedupedExtraLinks.length > 0 ? { topicLinks: dedupedExtraLinks } : {}),
      source: isAdminMode ? 'seed' : 'teacher',
      ...(isAdminMode
        ? { teacherName: 'CLSL' }
        : { teacherId: normalizeAccessId(currentTeacherId), teacherName: session.displayName }),
      createdAt: new Date().toISOString(),
      ...(youtubePayload ? { youtube: youtubePayload } : {}),
      ...(readingPayload ? readingPayload : {}),
    };

    onAddQuestions([question]);
    syncTopicMaterialIfNeeded();
    resetAuthorForm();
    setAuthorFeedback({
      ok: true,
      text: `Added ${qSkill} (${qDifficulty}) question to the bank (topic: ${cleanTopic}). It is ready for assignments and skill practice.`,
    });
  };

  const collectPendingSetLinks = (): { links?: StudyLink[]; error?: string } => {
    const nextLinks = [...setLinks];
    if (topicSetYtUrl.trim()) {
      const parsed = parseYouTubeUrl(topicSetYtUrl);
      if (!parsed) {
        return { error: 'YouTube Video URL must be a valid youtube.com or youtu.be link.' };
      }
      nextLinks.push({
        title: topicSetYtTitle.trim() || 'Topic YouTube Lesson',
        url: parsed.watchUrl,
        kind: 'youtube',
        ...(topicSetYtChannel.trim() ? { channelOrSource: topicSetYtChannel.trim() } : {}),
      });
    }
    if (setArticleUrl.trim()) {
      const checked = validateStudyUrl(setArticleUrl);
      if (!checked.valid) {
        return { error: checked.reason };
      }
      nextLinks.push({
        title: setArticleTitle.trim() || (checked.kind === 'youtube' ? 'Topic YouTube Video' : 'Topic Study Material'),
        url: checked.normalizedUrl,
        kind: checked.kind,
      });
    }
    return { links: dedupeStudyLinks(nextLinks) };
  };

  const handleAddSetYoutubeLink = () => {
    setSetFeedback(null);
    const parsed = parseYouTubeUrl(topicSetYtUrl);
    if (!parsed) {
      setSetFeedback({ ok: false, text: 'Enter a valid YouTube URL (youtube.com or youtu.be) to add.' });
      return;
    }
    const added: StudyLink = {
      title: topicSetYtTitle.trim() || 'Topic YouTube Lesson',
      url: parsed.watchUrl,
      kind: 'youtube',
      ...(topicSetYtChannel.trim() ? { channelOrSource: topicSetYtChannel.trim() } : {}),
    };
    setSetLinks((prev) => dedupeStudyLinks([...prev, added]));
    setTopicSetYtUrl('');
    setTopicSetYtTitle('');
    setTopicSetYtChannel('');
  };

  const handleAddSetArticleLink = () => {
    setSetFeedback(null);
    const checked = validateStudyUrl(setArticleUrl);
    if (!checked.valid) {
      setSetFeedback({ ok: false, text: checked.reason });
      return;
    }
    const added: StudyLink = {
      title: setArticleTitle.trim() || (checked.kind === 'youtube' ? 'Topic Video' : 'Topic Study Material'),
      url: checked.normalizedUrl,
      kind: checked.kind,
    };
    setSetLinks((prev) => dedupeStudyLinks([...prev, added]));
    setSetArticleUrl('');
    setSetArticleTitle('');
  };

  const handleLoadMatchedTopicMaterial = () => {
    if (!matchedSetTopicMaterial) return;
    setSetTopicName(matchedSetTopicMaterial.topic);
    setSetStudyNotes(matchedSetTopicMaterial.studyNotes ?? '');
    setSetLinks(matchedSetTopicMaterial.links.map((l) => ({ ...l })));
    setLoadedTopicKey(matchedSetTopicMaterial.topic.toLowerCase());
    setSetFeedback({
      ok: true,
      text: `Loaded ${matchedSetTopicMaterial.links.length} link(s) and notes for "${matchedSetTopicMaterial.topic}". Remove or add links below and save.`,
    });
  };

  const handleSaveTopicMaterialOnly = () => {
    setSetFeedback(null);
    const cleanTopic = normalizeTopicName(setTopicName);
    if (!cleanTopic) {
      setSetFeedback({ ok: false, text: 'Enter a Topic Name before saving study links or material.' });
      return;
    }
    const { links, error } = collectPendingSetLinks();
    if (error || !links) {
      setSetFeedback({ ok: false, text: error ?? 'Invalid link.' });
      return;
    }
    const cleanTopicLower = cleanTopic.toLowerCase();
    const isAuthoritativeEdit = loadedTopicKey === cleanTopicLower;
    const cleanNotes = normalizeTopicName(setStudyNotes);
    if (!isAuthoritativeEdit && !cleanNotes && links.length === 0) {
      setSetFeedback({ ok: false, text: 'Add at least a YouTube link, study material link, or study notes.' });
      return;
    }

    const existing = state.topicMaterials.find((m) => m.topic.toLowerCase() === cleanTopicLower);
    const mergedLinks = isAuthoritativeEdit
      ? dedupeStudyLinks(links)
      : dedupeStudyLinks([...links, ...(existing?.links ?? [])]);
    onUpsertTopicMaterial({
      topic: cleanTopic,
      summary: existing?.summary || `Study material and video links for ${cleanTopic}.`,
      studyNotes: isAuthoritativeEdit ? (cleanNotes || undefined) : (cleanNotes || existing?.studyNotes),
      links: mergedLinks,
      updatedAt: new Date().toISOString(),
    });
    setSetLinks(mergedLinks);
    setLoadedTopicKey(cleanTopicLower);
    setTopicSetYtUrl('');
    setTopicSetYtTitle('');
    setTopicSetYtChannel('');
    setSetArticleUrl('');
    setSetArticleTitle('');
    setSetFeedback({
      ok: true,
      text: `Saved study material & ${mergedLinks.length} link(s) for topic "${cleanTopic}". Students who miss questions in this topic will see these in the Mistakes tab.`,
    });
  };

  const handleSaveQuestionSet = (event: React.FormEvent) => {
    event.preventDefault();
    setSetFeedback(null);
    const cleanTopic = normalizeTopicName(setTopicName);
    if (!cleanTopic) {
      setSetFeedback({ ok: false, text: 'Enter a Topic Name for this question set.' });
      return;
    }

    const { links, error } = collectPendingSetLinks();
    if (error || !links) {
      setSetFeedback({ ok: false, text: error ?? 'Invalid link.' });
      return;
    }

    const primaryYtLink = links.find((l) => l.kind === 'youtube');
    const primaryYtParsed = primaryYtLink ? parseYouTubeUrl(primaryYtLink.url) : null;
    const cleanNotes = normalizeTopicName(setStudyNotes);
    const now = new Date().toISOString();
    const builtQuestions: Question[] = [];

    for (let i = 0; i < setQuestions.length; i++) {
      const draft = setQuestions[i];
      if (draft.prompt.trim().length < 5) {
        setSetFeedback({ ok: false, text: `Question ${i + 1}: Prompt must be at least 5 characters.` });
        return;
      }
      const opts = [draft.optA.trim(), draft.optB.trim(), draft.optC.trim(), draft.optD.trim()];
      if (opts.some((o) => !o)) {
        setSetFeedback({ ok: false, text: `Question ${i + 1}: Fill in all four MCQ options (A, B, C, D).` });
        return;
      }
      if (!primaryYtLink || !primaryYtParsed) {
        setSetFeedback({
          ok: false,
          text: `Question ${i + 1}: attach at least one valid YouTube Video URL above for Listening questions.`,
        });
        return;
      }

      builtQuestions.push({
        id: `teacher-q-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        skill: 'listening',
        difficulty: draft.difficulty,
        topic: cleanTopic,
        prompt: draft.prompt.trim(),
        options: [opts[0], opts[1], opts[2], opts[3]],
        correctIndex: draft.correctIndex,
        explanation: draft.explanation.trim() || `Review the core rules for ${cleanTopic}.`,
        ...(cleanNotes ? { studyNote: cleanNotes } : {}),
        ...(links.length > 0 ? { topicLinks: links.map((l) => ({ ...l })) } : {}),
        source: isAdminMode ? 'seed' : 'teacher',
        ...(isAdminMode
          ? { teacherName: 'CLSL' }
          : { teacherId: normalizeAccessId(currentTeacherId), teacherName: session.displayName }),
        createdAt: now,
        youtube: {
          url: primaryYtParsed.watchUrl,
          videoId: primaryYtParsed.videoId,
          title: primaryYtLink.title,
          channel: primaryYtLink.channelOrSource || 'YouTube Lesson',
        },
      });
    }

    const cleanTopicLower = cleanTopic.toLowerCase();
    const isAuthoritativeEdit = loadedTopicKey === cleanTopicLower;
    const existingMat = state.topicMaterials.find(
      (m) => m.topic.toLowerCase() === cleanTopicLower,
    );
    const mergedLinks = isAuthoritativeEdit
      ? dedupeStudyLinks(links)
      : dedupeStudyLinks([...links, ...(existingMat?.links ?? [])]);
    const material: TopicMaterial | undefined =
      isAuthoritativeEdit || cleanNotes || mergedLinks.length > 0
        ? {
            topic: cleanTopic,
            summary: existingMat?.summary || `Study material and video links for ${cleanTopic}.`,
            studyNotes: isAuthoritativeEdit ? (cleanNotes || undefined) : (cleanNotes || existingMat?.studyNotes),
            links: mergedLinks,
            updatedAt: now,
          }
        : undefined;

    onAddTopicQuestionSet({ material, questions: builtQuestions });
    resetTopicSetForm();
    setSetFeedback({
      ok: true,
      text: `Inserted ${builtQuestions.length} question(s) for topic "${cleanTopic}"${
        mergedLinks.length > 0 ? ` with ${mergedLinks.length} attached link(s)` : ''
      }.`,
    });
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = event.currentTarget;
    const file = inputEl.files?.[0];
    setUploadDoneMsg(null);
    setUploadError(null);
    if (!file) return;

    const requestId = ++uploadRequestSeqRef.current;
    setUploadFilename(file.name);
    setUploadPreview(null);
    setUploadLoading(true);

    try {
      const content = await file.text();
      if (uploadRequestSeqRef.current !== requestId) return;
      const parsed = parseTeacherUpload(file.name, content);
      setUploadPreview(parsed);
      if (parsed.validQuestions.length === 0) {
        setUploadError(
          parsed.errors[0]?.reason
            ? `No valid questions were found in "${file.name}" (${parsed.errors[0].reason}).`
            : `No valid questions were found in "${file.name}".`,
        );
      }
    } catch (err) {
      if (uploadRequestSeqRef.current !== requestId) return;
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setUploadError(
        `Could not read "${file.name}"${detail}. Check that it is an accessible UTF-8 CSV or JSON file and try again.`,
      );
      setUploadPreview(null);
    } finally {
      if (uploadRequestSeqRef.current === requestId) {
        setUploadLoading(false);
      }
      inputEl.value = '';
    }
  };

  const handleCommitUpload = (target: 'bank' | 'assignment' = 'bank') => {
    if (!uploadPreview || uploadPreview.validQuestions.length === 0) return;
    const count = uploadPreview.validQuestions.length;
    if (target === 'assignment') {
      setAssignmentCustomQuestions((prev) => [...prev, ...uploadPreview.validQuestions]);
      const addedSkills = new Set(uploadPreview.validQuestions.map((q) => q.skill));
      setAssignSkills((prev) => {
        const next = [...prev];
        for (const sk of addedSkills) {
          if (!next.includes(sk)) next.push(sk);
        }
        return next;
      });
      setUploadDoneMsg(`Attached ${count} valid question(s) to this assignment.`);
    } else {
      const tagged = uploadPreview.validQuestions.map((q) =>
        isAdminMode
          ? { ...q, source: 'seed' as const, teacherId: undefined, teacherName: 'CLSL' }
          : {
              ...q,
              source: 'teacher' as const,
              teacherId: normalizeAccessId(currentTeacherId),
              teacherName: session.displayName,
            },
      );
      onAddQuestions(tagged);
      setUploadDoneMsg(
        isAdminMode
          ? `Imported ${count} default CLSL question(s) visible to all students.`
          : `Imported ${count} valid question(s) for your students.`,
      );
    }
    setUploadError(null);
    setUploadPreview(null);
    setUploadFilename('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const renderBulkUploadPanel = (target: 'bank' | 'assignment') => (
    <div
      data-teacher-editor="true"
      style={{
        padding: '16px',
        borderRadius: 'var(--radius-tile)',
        background: 'var(--bg-card-hover)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <div>
        <h3>
          {target === 'assignment'
            ? 'Bulk Upload Assignment Questions (CSV or JSON)'
            : 'Bulk Upload Questions (CSV or JSON)'}
        </h3>
        <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
          {target === 'assignment'
            ? 'Upload a CSV or JSON file to attach your own questions directly to this assignment.'
            : 'Upload spreadsheet packs exported as CSV or JSON to expand your question bank at any time.'}
        </p>
      </div>

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => downloadTextFile('clsl-template.csv', SAMPLE_CSV_TEMPLATE, 'text/csv')}
        >
          Download CSV Template
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() =>
            downloadTextFile(
              'clsl-bank-export.json',
              exportQuestionsToJson(state.bank),
              'application/json',
            )
          }
        >
          Export Current Bank ({state.bank.length} Qs)
        </button>
      </div>

      <div className="field-group" style={{ width: '100%', maxWidth: '460px' }}>
        <label htmlFor={`bulk-file-input-${target}`}>Select CSV or JSON Question File</label>
        <input
          ref={fileInputRef}
          id={`bulk-file-input-${target}`}
          type="file"
          accept=".csv,.json"
          className="field-control"
          disabled={uploadLoading}
          onChange={handleFileUpload}
        />
      </div>

      {uploadLoading && (
        <div role="status" aria-live="polite" aria-busy="true" className="empty-state-box">
          <strong>Reading and validating {uploadFilename}...</strong>
          <p className="muted-copy">
            Parsing rows and verifying skills, difficulty tiers, options, and YouTube or reading payloads.
          </p>
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="alert-inline-error"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <span>
            <strong>Upload Error:</strong> {uploadError}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setUploadError(null);
              setUploadPreview(null);
              setUploadFilename('');
            }}
          >
            Clear
          </button>
        </div>
      )}

      {uploadDoneMsg && (
        <p role="status" className="alert-inline-pass">
          {uploadDoneMsg}
        </p>
      )}

      {!uploadLoading && !uploadError && !uploadPreview && !uploadDoneMsg && (
        <div className="empty-state-box">
          <h4>No Question File Queued</h4>
          <p className="muted-copy">
            Select a CSV or JSON file above to preview and validate rows before adding them.
          </p>
        </div>
      )}

      {uploadPreview && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h4>Import Validation Summary: {uploadFilename}</h4>
          <p>
            Valid questions ready: <strong>{uploadPreview.validQuestions.length}</strong> · Rows with errors:{' '}
            <strong
              style={{
                color: uploadPreview.errors.length > 0 ? 'var(--accent-orange-text)' : 'inherit',
              }}
            >
              {uploadPreview.errors.length}
            </strong>
          </p>

          {uploadPreview.errors.length > 0 && (
            <ul
              style={{
                margin: 0,
                paddingLeft: '1.2rem',
                color: 'var(--accent-orange-text)',
                fontSize: '0.88rem',
              }}
            >
              {uploadPreview.errors.map((err, i) => (
                <li key={i}>
                  Row {err.rowNumber}: {err.reason}
                </li>
              ))}
            </ul>
          )}

          {uploadPreview.validQuestions.length > 0 && (
            <>
              <div className="data-table-wrap" tabIndex={0} role="region" aria-label="Upload preview table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Skill</th>
                      <th scope="col">Topic</th>
                      <th scope="col">Difficulty</th>
                      <th scope="col">Prompt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uploadPreview.validQuestions.slice(0, 5).map((q) => (
                      <tr key={q.id}>
                        <td>{SKILL_META[q.skill].label}</td>
                        <td>{getQuestionTopic(q)}</td>
                        <td>{difficultyDisplayLabel(q.difficulty)}</td>
                        <td>{q.prompt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleCommitUpload(target)}
                >
                  {target === 'assignment'
                    ? `Attach ${uploadPreview.validQuestions.length} Valid Question(s)`
                    : `Import ${uploadPreview.validQuestions.length} Valid Question(s)`}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setUploadError(null);
                    setUploadPreview(null);
                    setUploadFilename('');
                  }}
                >
                  Clear
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );

  const downloadTextFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleOpenSkillAuthor = (skill: AllSkill) => {
    playSound('click');
    setEditingQuestionId(null);
    setAuthoringLifeSkills(false);
    setAuthorLifeCategory(null);
    handleAuthorSkillChange(skill);
    onChangeTab('author');
  };

  const handleOpenLifeSkillsAuthor = (category?: LifeSkillCategoryId) => {
    playSound('click');
    setEditingQuestionId(null);
    setAuthorLifeCategory(category ?? null);
    setAuthoringLifeSkills(true);
    onChangeTab('author');
  };

  const customLifeSkillsForRole = useMemo(() => {
    const normTeacher = normalizeAccessId(currentTeacherId);
    return loadCustomLifeSkillsQuestions().filter((q) => {
      if (isAdminMode) return q.source === 'clsl' || !q.teacherId;
      return q.source === 'teacher' && (!q.teacherId || normalizeAccessId(q.teacherId) === normTeacher);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminMode, currentTeacherId, lsRefreshKey]);

  const handlePublishWritingPrompt = (event: React.FormEvent) => {
    event.preventDefault();
    setWritingFeedbackMsg(null);
    const cleanSection = resolveCanonicalSection('writing', writingSection);
    if (!getSkillSections('writing').includes(cleanSection)) {
      setWritingFeedbackMsg({ ok: false, text: 'Select a Writing section before publishing.' });
      return;
    }
    const cleanTopic = writingTopic.trim();
    const cleanInstructions = writingInstructions.trim();
    if (cleanTopic.length < 3) {
      setWritingFeedbackMsg({ ok: false, text: 'Enter a writing topic (at least 3 characters).' });
      return;
    }
    if (cleanInstructions.length < 5) {
      setWritingFeedbackMsg({
        ok: false,
        text: 'Enter clear writing instructions or prompt guidance (at least 5 characters).',
      });
      return;
    }
    if (writingMinWords.trim() === '' || writingMaxWords.trim() === '') {
      setWritingFeedbackMsg({ ok: false, text: 'Enter both minimum and maximum word limits.' });
      return;
    }
    const minVal = Number(writingMinWords);
    const maxVal = Number(writingMaxWords);
    if (!Number.isInteger(minVal) || !Number.isInteger(maxVal)) {
      setWritingFeedbackMsg({ ok: false, text: 'Word limits must be whole numbers.' });
      return;
    }
    const rangeError = validateWordLimitRange(minVal, maxVal);
    if (rangeError) {
      setWritingFeedbackMsg({ ok: false, text: rangeError });
      return;
    }
    if (maxVal > 2000) {
      setWritingFeedbackMsg({ ok: false, text: 'Maximum word limit cannot exceed 2000 words.' });
      return;
    }

    const prompt: WritingPrompt = {
      id: `write-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      section: cleanSection,
      topic: cleanTopic,
      instructions: cleanInstructions,
      difficulty: writingDifficulty,
      minWords: minVal,
      maxWords: maxVal,
      createdBy: isAdminMode ? 'curriculum' : 'teacher',
      ...(isAdminMode
        ? { teacherName: 'CLSL' }
        : { teacherId: normalizeAccessId(currentTeacherId), teacherName: session.displayName }),
      createdAt: new Date().toISOString(),
    };
    onAddWritingPrompt(prompt);
    playSound('success');
    setWritingSection('');
    setWritingTopic('');
    setWritingInstructions('');
    setWritingFeedbackMsg({
      ok: true,
      text: `Published writing topic "${prompt.topic}" (${prompt.minWords}-${prompt.maxWords} words) to Student Writing Practice.`,
    });
  };

  const handlePublishSpeakingParagraph = (event: React.FormEvent) => {
    event.preventDefault();
    setSpeakingFeedbackMsg(null);
    const cleanSection = resolveCanonicalSection('speaking', speakingSection);
    if (!getSkillSections('speaking').includes(cleanSection)) {
      setSpeakingFeedbackMsg({ ok: false, text: 'Select a Speaking section before publishing.' });
      return;
    }
    const cleanTitle = speakingTitle.trim();
    const cleanTopic = speakingTopic.trim() || cleanSection;
    const cleanParagraph = speakingParagraphText.trim();
    if (cleanTitle.length < 3) {
      setSpeakingFeedbackMsg({ ok: false, text: 'Enter a paragraph title (at least 3 characters).' });
      return;
    }
    if (cleanParagraph.length < 15) {
      setSpeakingFeedbackMsg({
        ok: false,
        text: 'Enter a full paragraph for students to read out loud (at least 15 characters).',
      });
      return;
    }

    const paragraph: SpeakingParagraph = {
      id: `speak-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      section: cleanSection,
      title: cleanTitle,
      topic: cleanTopic,
      paragraph: cleanParagraph,
      difficulty: speakingDifficulty,
      ...(speakingCueNote.trim() ? { cueNote: speakingCueNote.trim() } : {}),
      createdBy: isAdminMode ? 'curriculum' : 'teacher',
      ...(isAdminMode
        ? { teacherName: 'CLSL' }
        : { teacherId: normalizeAccessId(currentTeacherId), teacherName: session.displayName }),
      createdAt: new Date().toISOString(),
    };
    onAddSpeakingParagraph(paragraph);
    playSound('success');
    setSpeakingSection('');
    setSpeakingTitle('');
    setSpeakingTopic('');
    setSpeakingParagraphText('');
    setSpeakingCueNote('');
    setSpeakingFeedbackMsg({
      ok: true,
      text: `Published speaking paragraph "${paragraph.title}" (${countWords(paragraph.paragraph)} words) to Student Speaking Practice.`,
    });
  };

  const filteredWritingPrompts = useMemo(() => {
    if (lifeCategoryFilter !== 'none') return [];
    if (skillFilter !== 'all' && skillFilter !== 'writing') return [];
    const normTeacher = normalizeAccessId(currentTeacherId);
    return (state.writingPrompts ?? []).filter((p) => {
      if (isAdminMode) {
        if (!isDefaultClslPrompt(p)) return false;
      } else {
        if (p.createdBy !== 'teacher') return false;
        if (p.teacherId && normalizeAccessId(p.teacherId) !== normTeacher) return false;
      }
      if (bankSectionFilter !== 'all') {
        const canonical = resolveCanonicalSection('writing', p.section ?? p.topic);
        if (canonical.toLowerCase() !== bankSectionFilter.toLowerCase()) return false;
      }
      const effDiff: Difficulty = p.difficulty ?? 'medium';
      const effSrc = p.createdBy === 'teacher' ? 'teacher' : 'seed';
      if (difficultyFilter !== 'all' && effDiff !== difficultyFilter) return false;
      if (sourceFilter !== 'all' && effSrc !== sourceFilter) return false;
      if (normalizedQuery) {
        const haystack = `${p.topic} ${p.instructions} ${getPromptAuthorLabel(p)} writing ${effDiff}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [state.writingPrompts, isAdminMode, currentTeacherId, skillFilter, lifeCategoryFilter, bankSectionFilter, difficultyFilter, sourceFilter, normalizedQuery]);

  const filteredWritingSubmissions = useMemo(() => {
    const list = (state.writingSubmissions ?? []).filter(
      (s) => !s.studentId || assignedStudentIdSet.has(normalizeAccessId(s.studentId)),
    );
    if (!normalizedQuery) return list;
    return list.filter((s) =>
      `${s.topic} ${s.studentName} ${s.studentId ?? ''} ${s.responseText}`.toLowerCase().includes(normalizedQuery),
    );
  }, [state.writingSubmissions, assignedStudentIdSet, normalizedQuery]);

  const filteredSpeakingParagraphs = useMemo(() => {
    if (lifeCategoryFilter !== 'none') return [];
    if (skillFilter !== 'all' && skillFilter !== 'speaking') return [];
    const normTeacher = normalizeAccessId(currentTeacherId);
    return (state.speakingParagraphs ?? []).filter((p) => {
      if (isAdminMode) {
        if (!isDefaultClslPrompt(p)) return false;
      } else {
        if (p.createdBy !== 'teacher') return false;
        if (p.teacherId && normalizeAccessId(p.teacherId) !== normTeacher) return false;
      }
      if (bankSectionFilter !== 'all') {
        const canonical = resolveCanonicalSection('speaking', p.section ?? p.topic);
        if (canonical.toLowerCase() !== bankSectionFilter.toLowerCase()) return false;
      }
      const effDiff: Difficulty = p.difficulty ?? 'medium';
      const effSrc = p.createdBy === 'teacher' ? 'teacher' : 'seed';
      if (difficultyFilter !== 'all' && effDiff !== difficultyFilter) return false;
      if (sourceFilter !== 'all' && effSrc !== sourceFilter) return false;
      if (normalizedQuery) {
        const haystack = `${p.title} ${p.topic} ${p.paragraph} ${getPromptAuthorLabel(p)} ${p.cueNote ?? ''} speaking ${effDiff}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [state.speakingParagraphs, isAdminMode, currentTeacherId, skillFilter, lifeCategoryFilter, bankSectionFilter, difficultyFilter, sourceFilter, normalizedQuery]);

  const filteredLifeSkillBankItems = useMemo(() => {
    if (skillFilter !== 'all' && lifeCategoryFilter === 'none') return [];
    const builtIn = isAdminMode
      ? LIFE_SKILL_SECTIONS.flatMap((sec) => {
          const cat = getLifeSkillCategoryForSection(sec.id);
          return sec.questions.map((q) => ({
            id: q.id,
            categoryId: cat.id,
            categoryLabel: cat.label,
            sectionId: sec.id,
            sectionLabel: sec.label,
            prompt: q.prompt,
            scenario: q.scenario,
            difficulty: (q.difficulty ?? 'easy') as Difficulty,
            source: 'clsl' as const,
            authorLabel: 'CLSL',
            isBuiltIn: true,
          }));
        })
      : [];
    const custom = customLifeSkillsForRole.map((item) => {
      const cat = getLifeSkillCategoryForSection(item.sectionId);
      const secLabel =
        LIFE_SKILL_SECTIONS.find((s) => s.id === item.sectionId)?.label ?? item.sectionId;
      return {
        id: item.id,
        categoryId: cat.id,
        categoryLabel: cat.label,
        sectionId: item.sectionId,
        sectionLabel: secLabel,
        prompt: item.prompt,
        scenario: item.scenario,
        difficulty: item.difficulty,
        source: item.source,
        authorLabel: item.source === 'clsl' ? 'CLSL' : item.teacherName || 'Teacher',
        isBuiltIn: false,
      };
    });
    return [...builtIn, ...custom].filter((item) => {
      if (lifeCategoryFilter !== 'none' && item.categoryId !== lifeCategoryFilter) return false;
      if (bankSectionFilter !== 'all' && item.sectionLabel !== bankSectionFilter) return false;
      if (difficultyFilter !== 'all' && item.difficulty !== difficultyFilter) return false;
      if (normalizedQuery) {
        const hay = `${item.categoryLabel} ${item.sectionLabel} ${item.prompt} ${item.scenario} ${item.difficulty} life skills`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [isAdminMode, customLifeSkillsForRole, skillFilter, lifeCategoryFilter, bankSectionFilter, difficultyFilter, normalizedQuery]);

  const bankSectionOptions = useMemo(() => {
    if (lifeCategoryFilter !== 'none') {
      return getLifeSkillSectionsByCategory(lifeCategoryFilter).map((sec) => sec.label);
    }
    if (skillFilter !== 'all' && hasStructuredSections(skillFilter)) {
      return [...getSkillSections(skillFilter)];
    }
    return [];
  }, [skillFilter, lifeCategoryFilter]);

  const filteredSpeakingAttempts = useMemo(() => {
    const list = (state.speakingAttempts ?? []).filter(
      (a) => !a.studentId || assignedStudentIdSet.has(normalizeAccessId(a.studentId)),
    );
    if (!normalizedQuery) return list;
    return list.filter((a) =>
      `${a.title} ${a.topic} ${a.studentName} ${a.studentId ?? ''} ${a.spokenTranscript}`.toLowerCase().includes(normalizedQuery),
    );
  }, [state.speakingAttempts, assignedStudentIdSet, normalizedQuery]);

  const isEditing = editingQuestionId !== null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>
            {isAdminMode
              ? activeTab === 'bank'
                ? 'CLSL Default Question Bank'
                : activeTab === 'distribute'
                  ? 'Set CLSL Assignment'
                  : 'Set Default CLSL Questions'
              : 'Teacher Studio'}
          </h1>
          {!isAdminMode && onUpdateClassName && (() => {
            const teacherCred = state.accessIds.find(
              (c) => normalizeAccessId(c.id) === normalizeAccessId(currentTeacherId),
            );
            const currentClassName = teacherCred?.className?.trim() ?? '';
            return editingClassName ? (
              <form
                className="row-wrap"
                style={{ gap: '6px', marginTop: '6px', alignItems: 'center' }}
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateClassName(currentTeacherId, classNameDraft.trim());
                  setEditingClassName(false);
                  playSound('success');
                }}
              >
                <input
                  type="text"
                  className="field-control"
                  aria-label="Class name"
                  placeholder="e.g., Grade 10-A"
                  value={classNameDraft}
                  onChange={(e) => setClassNameDraft(e.target.value)}
                  style={{ minBlockSize: '34px', maxWidth: '220px' }}
                  autoFocus
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Save Class
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingClassName(false)}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="row-wrap" style={{ gap: '8px', marginTop: '6px', alignItems: 'center' }}>
                <span className="status-tag status-tag-neutral">
                  Class: {currentClassName || 'Not set'}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    setClassNameDraft(currentClassName);
                    setEditingClassName(true);
                  }}
                >
                  {currentClassName ? 'Edit Class Name' : 'Set Class Name'}
                </button>
              </div>
            );
          })()}
        </div>

        {(activeTab === 'bank' || activeTab === 'distribute') && (
          <div className="page-filters" role="group" aria-label="Filter teacher studio">
          <label className="filter-pill-wrap" htmlFor="teacher-filter-skill">
            <span className="filter-pill-prefix">Skill:</span>
            <select
              id="teacher-filter-skill"
              className="filter-pill-select"
              value={lifeCategoryFilter !== 'none' ? `life:${lifeCategoryFilter}` : skillFilter}
              onChange={(e) => {
                const val = e.target.value;
                setBankSectionFilter('all');
                if (val.startsWith('life:')) {
                  setSkillFilter('all');
                  setLifeCategoryFilter(val.slice(5) as LifeSkillCategoryId);
                } else {
                  setLifeCategoryFilter('none');
                  setSkillFilter(val as 'all' | AllSkill);
                }
              }}
            >
              <option value="all">All 9 Skills</option>
              <optgroup label="English Communication Skills">
                <option value="vocabulary">Vocabulary</option>
                <option value="grammar">Grammar</option>
                <option value="listening">Listening</option>
                <option value="speaking">Speaking</option>
                <option value="reading">Reading</option>
                <option value="writing">Writing</option>
              </optgroup>
              <optgroup label="Life Skills">
                <option value="life:thinking">Thinking</option>
                <option value="life:feeling">Feeling</option>
                <option value="life:collaboration">Collaborating</option>
              </optgroup>
            </select>
          </label>

          {activeTab === 'bank' && (
            <>
              <label className="filter-pill-wrap" htmlFor="teacher-filter-section">
                <span className="filter-pill-prefix">Sub-Section:</span>
                <select
                  id="teacher-filter-section"
                  className="filter-pill-select"
                  value={bankSectionFilter}
                  disabled={bankSectionOptions.length === 0}
                  onChange={(e) => setBankSectionFilter(e.target.value)}
                >
                  <option value="all">
                    {bankSectionOptions.length === 0 ? 'Select a skill' : 'All Sub-Sections'}
                  </option>
                  {bankSectionOptions.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </label>
              <label className="filter-pill-wrap" htmlFor="teacher-filter-difficulty">
                <span className="filter-pill-prefix">Difficulty:</span>
                <select
                  id="teacher-filter-difficulty"
                  className="filter-pill-select"
                  value={difficultyFilter}
                  onChange={(e) => setDifficultyFilter(e.target.value as 'all' | Difficulty)}
                >
                  <option value="all">All</option>
                  <option value="easy">Foundational</option>
                  <option value="medium">Independent</option>
                  <option value="hard">Proficient</option>
                </select>
              </label>
            </>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              className="filter-reset-btn"
              aria-label="Reset teacher filters"
              title="Reset filters"
              onClick={resetFilters}
            >
              <CloseIcon size={16} />
            </button>
          )}
          </div>
        )}
      </div>

      <section className="stack-lg" aria-label="Teacher Classroom Studio Workspace">
        {activeTab === 'home' && (
          <TeacherHomeDashboard
            state={state}
            session={session}
            avatarsByAccessId={avatarsByAccessId}
            onNavigateTab={onChangeTab}
          />
        )}

        {activeTab === 'questions' && (() => {
          const normTeacher = normalizeAccessId(currentTeacherId);
          const roleScopedBank = state.bank.filter((q) => {
            if (isAdminMode) return isDefaultClslQuestion(q);
            if (q.source !== 'teacher') return false;
            return !q.teacherId || normalizeAccessId(q.teacherId) === normTeacher;
          });
          const roleScopedWriting = (state.writingPrompts ?? []).filter((i) => {
            if (isAdminMode) return i.createdBy !== 'teacher';
            if (i.createdBy !== 'teacher') return false;
            return !i.teacherId || normalizeAccessId(i.teacherId) === normTeacher;
          });
          const roleScopedSpeaking = (state.speakingParagraphs ?? []).filter((i) => {
            if (isAdminMode) return i.createdBy !== 'teacher';
            if (i.createdBy !== 'teacher') return false;
            return !i.teacherId || normalizeAccessId(i.teacherId) === normTeacher;
          });

          const skillStats = ALL_SKILLS.map((sk) => {
            if (sk === 'writing') {
              const items = roleScopedWriting;
              return {
                skill: sk,
                total: items.length,
                unit: items.length === 1 ? 'topic' : 'topics',
                easy: items.filter((i) => i.difficulty === 'easy').length,
                medium: items.filter((i) => i.difficulty === 'medium').length,
                hard: items.filter((i) => i.difficulty === 'hard').length,
              };
            }
            if (sk === 'speaking') {
              const items = roleScopedSpeaking;
              return {
                skill: sk,
                total: items.length,
                unit: items.length === 1 ? 'paragraph' : 'paragraphs',
                easy: items.filter((i) => i.difficulty === 'easy').length,
                medium: items.filter((i) => i.difficulty === 'medium').length,
                hard: items.filter((i) => i.difficulty === 'hard').length,
              };
            }
            const items = roleScopedBank.filter((q) => q.skill === sk);
            return {
              skill: sk,
              total: items.length,
              unit: items.length === 1 ? 'question' : 'questions',
              easy: items.filter((q) => q.difficulty === 'easy').length,
              medium: items.filter((q) => q.difficulty === 'medium').length,
              hard: items.filter((q) => q.difficulty === 'hard').length,
            };
          });
          const lifeSkillsTotalCount = isAdminMode
            ? LIFE_SKILL_SECTIONS.reduce((sum, s) => sum + s.questions.length, 0) +
              customLifeSkillsForRole.length
            : customLifeSkillsForRole.length;

          return (
            <div
              id="t-panel-questions"
              role="region"
              aria-label="Set Questions"
              className="stack-lg teacher-questions-layout"
            >
              <section className="bento-card scroll-reveal" aria-label="Add questions separately for all 9 skills">
                <div className="teacher-questions-header">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <h2 className="bento-card-title" style={{ fontSize: '1.25rem' }}>
                      Add Questions by Skill &amp; Difficulty
                    </h2>
                    <p className="muted-copy" style={{ fontSize: '0.88rem' }}>
                      Choose any of the 9 skills below to create questions and assign their difficulty category (Foundational, Independent, or Proficient).
                    </p>
                  </div>
                  <div className="teacher-questions-quick-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onChangeTab('upload')}
                    >
                      <UploadIcon size={14} />
                      <span>Bulk Upload (CSV / JSON)</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onChangeTab('bank')}
                    >
                      <BankIcon size={14} />
                      <span>View Bank ({roleScopedBank.length})</span>
                    </button>
                  </div>
                </div>

                <div className="home-skills-split">
                  <section className="panel-card" aria-labelledby="set-q-comm-skills-heading">
                    <div className="section-header-row">
                      <div>
                        <h3 id="set-q-comm-skills-heading" style={{ fontSize: '1.1rem', margin: 0 }}>
                          English Communication Skills
                        </h3>
                        <p className="muted-copy" style={{ fontSize: '0.82rem', marginTop: '4px' }}>
                          Paired communication skills matching Student Home.
                        </p>
                      </div>
                      <span className="meta-label">
                        {skillStats.length} Skills
                      </span>
                    </div>

                    <div className="skills-grid skills-grid-pairs">
                      {skillStats.map((entry) => {
                        const sk = entry.skill;
                        return (
                          <article key={sk} className="skill-card">
                            <div className="skill-card-head">
                              <div className="skill-identity">
                                <div className="skill-icon-box">
                                  <SkillIcon skill={sk} size={18} />
                                </div>
                                <div>
                                  <h4 style={{ fontSize: '1.04rem', margin: 0 }}>
                                    {ALL_SKILL_DESCRIPTIONS[sk].label}
                                  </h4>
                                  <span className="skill-format-tag">
                                    {entry.total} {entry.unit}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <p className="muted-copy" style={{ fontSize: '0.82rem', margin: 0 }}>
                              {ALL_SKILL_DESCRIPTIONS[sk].desc}
                            </p>

                            <div className="teacher-skill-diff-row" aria-label={`${ALL_SKILL_DESCRIPTIONS[sk].label} difficulty counts`}>
                              <span className="teacher-diff-chip is-easy">Foundational: {entry.easy}</span>
                              <span className="teacher-diff-chip is-medium">Independent: {entry.medium}</span>
                              <span className="teacher-diff-chip is-hard">Proficient: {entry.hard}</span>
                            </div>

                            <div style={{ marginTop: 'auto', paddingTop: '4px' }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm teacher-skill-add-btn"
                                onClick={() => handleOpenSkillAuthor(sk)}
                              >
                                Add {ALL_SKILL_DESCRIPTIONS[sk].label} Question
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>

                  <section className="panel-card" aria-labelledby="set-q-life-skills-heading">
                    <div className="section-header-row">
                      <div>
                        <h3 id="set-q-life-skills-heading" style={{ fontSize: '1.1rem', margin: 0 }}>
                          Life Skills
                        </h3>
                        <p className="muted-copy" style={{ fontSize: '0.82rem', marginTop: '4px' }}>
                          {lifeSkillsTotalCount} {isAdminMode ? 'default CLSL ' : ''}scenario {lifeSkillsTotalCount === 1 ? 'question' : 'questions'} across Thinking, Feeling, and Collaborating.
                        </p>
                      </div>
                    </div>

                    <div className="home-life-skills-stack">
                      {LIFE_SKILL_CATEGORIES.map((cat) => {
                        const catSections = getLifeSkillSectionsByCategory(cat.id);
                        const catBuiltInCount = isAdminMode
                          ? catSections.reduce((sum, sec) => sum + sec.questions.length, 0)
                          : 0;
                        const catSectionIdSet = new Set(cat.sectionIds);
                        const catCustomCount = customLifeSkillsForRole.filter((q) =>
                          catSectionIdSet.has(q.sectionId),
                        ).length;
                        const catTotal = catBuiltInCount + catCustomCount;

                        return (
                          <article key={cat.id} className="skill-card">
                            <div className="skill-card-head">
                              <div className="skill-identity">
                                <div className="skill-icon-box">
                                  <LifeSkillCategoryIcon category={cat.id} size={18} />
                                </div>
                                <div>
                                  <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                                    <h4 style={{ fontSize: '1.04rem', margin: 0 }}>{cat.label}</h4>
                                    <span className="status-tag status-tag-neutral">
                                      {catSections.length} Sections
                                    </span>
                                  </div>
                                  <span className="skill-format-tag">
                                    {catTotal} {catTotal === 1 ? 'scenario' : 'scenarios'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <p className="skill-status-note">
                              {catSections.map((s) => s.label).join(' · ')}
                            </p>

                            <div style={{ marginTop: 'auto', paddingTop: '4px' }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm teacher-skill-add-btn"
                                onClick={() => handleOpenLifeSkillsAuthor(cat.id)}
                              >
                                Add {cat.label} Question
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                </div>
              </section>
            </div>
          );
        })()}

        {activeTab === 'distribute' && (
          <div id="t-panel-distribute" role="region" aria-label="Assignment" className="stack-lg">
            {assignmentView === 'create' ? (
              <div className="stack-md" style={{ width: '100%', maxWidth: '920px', marginInline: 'auto' }}>
                <div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      playSound('click');
                      setAssignmentView('overview');
                    }}
                  >
                    <ArrowLeftIcon size={16} />
                    <span>Back to Assignments</span>
                  </button>
                </div>
                <form
                  onSubmit={handlePublishAssignment}
                  data-teacher-editor="true"
                  className="bento-card scroll-reveal"
                  style={{ width: '100%' }}
                >
                  <h2 className="bento-card-title" style={{ fontSize: '1.25rem' }}>Set Assignment</h2>

                <div className="field-group">
                  <label htmlFor="teacher-assign-title">Assignment Title</label>
                  <input
                    id="teacher-assign-title"
                    type="text"
                    className="field-control"
                    value={assignTitle}
                    onChange={(e) => setAssignTitle(e.target.value)}
                    placeholder="e.g., Week 4 Grammar & Reading Check"
                    required
                  />
                </div>

                <div className={assignIsLive ? 'field-group' : 'responsive-two-col'}>
                  <div className="field-group">
                    <label htmlFor="teacher-assign-topic">Topic (Optional)</label>
                    <input
                      id="teacher-assign-topic"
                      type="text"
                      list="teacher-topic-datalist"
                      className="field-control"
                      value={assignTopic}
                      onChange={(e) => setAssignTopic(e.target.value)}
                      placeholder="e.g., Verb Tenses & Aspect"
                    />
                  </div>
                  {!assignIsLive && (
                    <div className="field-group">
                      <label htmlFor="teacher-assign-due-date">Due Date (Optional)</label>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <input
                          id="teacher-assign-due-date"
                          type="date"
                          className="field-control"
                          style={{ flex: 1 }}
                          value={assignDueDate}
                          onChange={(e) => setAssignDueDate(e.target.value)}
                        />
                        {assignDueDate && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setAssignDueDate('')}
                          >
                            No Due Date
                          </button>
                        )}
                      </div>
                      <span className="field-hint">
                        Leave blank to keep no due date (nothing will be shown to students).
                      </span>
                    </div>
                  )}
                </div>

                <div className="field-group">
                  <label htmlFor="teacher-assign-desc">Instructions for Students</label>
                  <textarea
                    id="teacher-assign-desc"
                    className="field-control"
                    style={{ minBlockSize: '80px' }}
                    value={assignDescription}
                    onChange={(e) => setAssignDescription(e.target.value)}
                    placeholder="Optional guidance or grading expectations"
                  />
                </div>

                <fieldset
                  style={{
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-control)',
                    padding: '14px',
                  }}
                >
                  <legend style={{ fontWeight: 700, padding: '0 6px' }}>Skills Included (All 9 Skills)</legend>
                  <div className="stack-sm">
                    <span className="meta-label">English Communication Skills</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                      {ALL_SKILLS.map((skill) => (
                        <label
                          key={skill}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            minBlockSize: '40px',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={assignSkills.includes(skill)}
                            onChange={() => {
                              setAssignFeedback(null);
                              setAssignSkills((prev) => {
                                const next = prev.includes(skill)
                                  ? prev.filter((s) => s !== skill)
                                  : [...prev, skill];
                                return ALL_SKILLS.filter((s) => next.includes(s));
                              });
                            }}
                            style={{ inlineSize: '1.05rem', blockSize: '1.05rem', accentColor: 'var(--accent-lime)' }}
                          />
                          <span>{getSkillLabel(skill)}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="stack-sm" style={{ marginTop: '10px' }}>
                    <span className="meta-label">Life Skills</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                      {LIFE_SKILL_CATEGORIES.map((cat) => (
                        <label
                          key={cat.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            minBlockSize: '40px',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={assignLifeCategories.includes(cat.id)}
                            onChange={() => {
                              setAssignFeedback(null);
                              setAssignLifeCategories((prev) =>
                                prev.includes(cat.id)
                                  ? prev.filter((c) => c !== cat.id)
                                  : [...prev, cat.id],
                              );
                            }}
                            style={{ inlineSize: '1.05rem', blockSize: '1.05rem', accentColor: 'var(--accent-lime)' }}
                          />
                          <span>{cat.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </fieldset>

                {isAdminMode && (
                  <fieldset
                    style={{
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-control)',
                      padding: '14px',
                    }}
                  >
                    <legend style={{ fontWeight: 700, padding: '0 6px' }}>Target Audience</legend>
                    <div className="responsive-two-col" style={{ gap: '12px' }}>
                      <div className="field-group">
                        <label htmlFor="admin-assign-audience">Who can see this assignment?</label>
                        <select
                          id="admin-assign-audience"
                          className="field-control"
                          value={assignTargetAudience}
                          onChange={(e) => {
                            setAssignFeedback(null);
                            setAssignTargetAudience(
                              e.target.value as 'all' | 'individual' | 'institute' | 'class',
                            );
                          }}
                        >
                          <option value="all">All Students</option>
                          <option value="individual">Individual Students Only (STU-00000-0-N)</option>
                          <option value="institute">Specific Institute</option>
                          <option value="class">Specific Class / Teacher</option>
                        </select>
                      </div>

                      {assignTargetAudience === 'institute' && (
                        <div className="field-group">
                          <label htmlFor="admin-assign-institute">Select Institute *</label>
                          <select
                            id="admin-assign-institute"
                            className="field-control"
                            required
                            value={assignTargetInstituteId}
                            onChange={(e) => {
                              setAssignFeedback(null);
                              setAssignTargetInstituteId(e.target.value);
                            }}
                          >
                            <option value="">Choose institute...</option>
                            {(state.institutes ?? [])
                              .filter((inst) => inst.id !== '00000')
                              .map((inst) => (
                                <option key={inst.id} value={inst.id}>
                                  {inst.name} ({inst.id})
                                </option>
                              ))}
                          </select>
                        </div>
                      )}

                      {assignTargetAudience === 'class' && (
                        <div className="field-group">
                          <label htmlFor="admin-assign-class">Select Class / Teacher *</label>
                          <select
                            id="admin-assign-class"
                            className="field-control"
                            required
                            value={assignTargetTeacherId}
                            onChange={(e) => {
                              setAssignFeedback(null);
                              setAssignTargetTeacherId(e.target.value);
                            }}
                          >
                            <option value="">Choose class / teacher...</option>
                            {state.accessIds
                              .filter((c) => c.role === 'teacher')
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.className ? `${t.className} · ` : ''}
                                  {t.label} ({t.id})
                                </option>
                              ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </fieldset>
                )}

                <div
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-tile)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-card-hover)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <strong style={{ fontSize: '0.96rem' }}>
                        Assignment Questions ({assignmentCustomQuestions.length})
                      </strong>
                      <p className="muted-copy" style={{ fontSize: '0.82rem' }}>
                        Add your own questions manually one by one or bulk upload a CSV/JSON file.
                      </p>
                    </div>
                    <div className="row-wrap" style={{ gap: '8px' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${assignManualOpen ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => {
                          setAssignManualOpen((v) => !v);
                          setAssignBulkOpen(false);
                          setAmFeedback(null);
                        }}
                      >
                        + Add Question Manually
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${assignBulkOpen ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => {
                          setAssignBulkOpen((v) => !v);
                          setAssignManualOpen(false);
                          setUploadDoneMsg(null);
                        }}
                      >
                        Bulk Upload (CSV / JSON)
                      </button>
                    </div>
                  </div>

                  {assignManualOpen && (
                    <div
                      data-teacher-editor="true"
                      style={{
                        padding: '14px',
                        borderRadius: 'var(--radius-control)',
                        border: '1px solid var(--border-control)',
                        background: 'var(--bg-card)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      <div className="responsive-split-col">
                        <div className="field-group">
                          <label htmlFor="am-skill">Question Skill</label>
                          <select
                            id="am-skill"
                            className="field-control"
                            value={amSkill}
                            onChange={(e) => {
                              setAmSkill(e.target.value);
                              setAmSection('');
                              setAmFeedback(null);
                            }}
                          >
                            <optgroup label="English Communication Skills">
                              <option value="vocabulary">Vocabulary</option>
                              <option value="grammar">Grammar</option>
                              <option value="listening">Listening</option>
                              <option value="speaking">Speaking</option>
                              <option value="reading">Reading</option>
                              <option value="writing">Writing</option>
                            </optgroup>
                            <optgroup label="Life Skills">
                              <option value="life:thinking">Thinking</option>
                              <option value="life:feeling">Feeling</option>
                              <option value="life:collaboration">Collaborating</option>
                            </optgroup>
                          </select>
                        </div>
                        <div className="field-group">
                          <label htmlFor="am-diff">Difficulty</label>
                          <select
                            id="am-diff"
                            className="field-control"
                            value={amDifficulty}
                            onChange={(e) => setAmDifficulty(e.target.value as Difficulty)}
                          >
                            <option value="easy">Foundational</option>
                            <option value="medium">Independent</option>
                            <option value="hard">Proficient</option>
                          </select>
                        </div>
                        {amSkill.startsWith('life:') || hasStructuredSections(amSkill as AllSkill) ? (
                          <div className="field-group">
                            <label htmlFor="am-subsection">Sub-Section *</label>
                            <select
                              id="am-subsection"
                              className="field-control"
                              required
                              value={amSection}
                              onChange={(e) => {
                                setAmSection(e.target.value);
                                setAmFeedback(null);
                              }}
                            >
                              <option value="">Select sub-section...</option>
                              {amSkill.startsWith('life:')
                                ? getLifeSkillSectionsByCategory(amSkill.slice(5) as LifeSkillCategoryId).map((sec) => (
                                    <option key={sec.id} value={sec.label}>
                                      {sec.label}
                                    </option>
                                  ))
                                : getSkillSections(amSkill as AllSkill).map((sec) => (
                                    <option key={sec} value={sec}>
                                      {sec}
                                    </option>
                                  ))}
                            </select>
                          </div>
                        ) : (
                          <div className="field-group">
                            <label htmlFor="am-topic">Topic</label>
                            <input
                              id="am-topic"
                              type="text"
                              className="field-control"
                              value={amTopic}
                              onChange={(e) => setAmTopic(e.target.value)}
                              placeholder="Optional topic label"
                            />
                          </div>
                        )}
                      </div>

                      {amSkill === 'listening' && (
                        <div className="responsive-two-col">
                          <div className="field-group">
                            <label htmlFor="am-yt-url">YouTube Video URL</label>
                            <input
                              id="am-yt-url"
                              type="url"
                              className="field-control"
                              value={amYtUrl}
                              onChange={(e) => setAmYtUrl(e.target.value)}
                              placeholder="https://www.youtube.com/watch?v=..."
                            />
                          </div>
                          <div className="field-group">
                            <label htmlFor="am-yt-title">Video Title</label>
                            <input
                              id="am-yt-title"
                              type="text"
                              className="field-control"
                              value={amYtTitle}
                              onChange={(e) => setAmYtTitle(e.target.value)}
                              placeholder="e.g., Unit 3 Listening Clip"
                            />
                          </div>
                        </div>
                      )}

                      {amSkill === 'reading' && (
                        <div className="stack-sm">
                          <div className="field-group">
                            <label htmlFor="am-pass-title">Passage Title</label>
                            <input
                              id="am-pass-title"
                              type="text"
                              className="field-control"
                              value={amPassageTitle}
                              onChange={(e) => setAmPassageTitle(e.target.value)}
                              placeholder="e.g., Renewable Cities"
                            />
                          </div>
                          <div className="field-group">
                            <label htmlFor="am-pass-text">Reading Passage</label>
                            <textarea
                              id="am-pass-text"
                              className="field-control"
                              style={{ minBlockSize: '84px' }}
                              value={amPassageText}
                              onChange={(e) => setAmPassageText(e.target.value)}
                              placeholder="Separate paragraphs with a blank line"
                            />
                          </div>
                        </div>
                      )}

                      <div className="field-group">
                        <label htmlFor="am-prompt">Question Prompt</label>
                        <textarea
                          id="am-prompt"
                          className="field-control"
                          style={{ minBlockSize: '68px' }}
                          value={amPrompt}
                          onChange={(e) => setAmPrompt(e.target.value)}
                          placeholder="Type the question..."
                        />
                      </div>

                      <div className="responsive-two-col">
                        <div className="field-group">
                          <label htmlFor="am-opt-a">Option A</label>
                          <input id="am-opt-a" type="text" className="field-control" value={amOptA} onChange={(e) => setAmOptA(e.target.value)} />
                        </div>
                        <div className="field-group">
                          <label htmlFor="am-opt-b">Option B</label>
                          <input id="am-opt-b" type="text" className="field-control" value={amOptB} onChange={(e) => setAmOptB(e.target.value)} />
                        </div>
                        <div className="field-group">
                          <label htmlFor="am-opt-c">Option C</label>
                          <input id="am-opt-c" type="text" className="field-control" value={amOptC} onChange={(e) => setAmOptC(e.target.value)} />
                        </div>
                        <div className="field-group">
                          <label htmlFor="am-opt-d">Option D</label>
                          <input id="am-opt-d" type="text" className="field-control" value={amOptD} onChange={(e) => setAmOptD(e.target.value)} />
                        </div>
                      </div>

                      <div className="responsive-two-col">
                        <div className="field-group">
                          <label htmlFor="am-correct">Correct Option</label>
                          <select
                            id="am-correct"
                            className="field-control"
                            value={amCorrectIdx}
                            onChange={(e) => setAmCorrectIdx(Number(e.target.value) as 0 | 1 | 2 | 3)}
                          >
                            <option value={0}>Option A</option>
                            <option value={1}>Option B</option>
                            <option value={2}>Option C</option>
                            <option value={3}>Option D</option>
                          </select>
                        </div>
                        <div className="field-group">
                          <label htmlFor="am-expl">Explanation (Optional)</label>
                          <input
                            id="am-expl"
                            type="text"
                            className="field-control"
                            value={amExplanation}
                            onChange={(e) => setAmExplanation(e.target.value)}
                            placeholder="Short rationale for the correct answer"
                          />
                        </div>
                      </div>

                      {amFeedback && (
                        <p role="status" className={amFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
                          {amFeedback.text}
                        </p>
                      )}

                      <div className="row-wrap" style={{ gap: '8px' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={handleAddManualAssignmentQuestion}
                        >
                          Add Question to Assignment
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setAssignManualOpen(false);
                            setAmFeedback(null);
                          }}
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  )}

                  {assignBulkOpen && renderBulkUploadPanel('assignment')}

                  {assignmentCustomQuestions.length > 0 && (
                    <ul className="section-breakdown-list" aria-label="Attached assignment questions">
                      {assignmentCustomQuestions.map((q, idx) => (
                        <li key={q.id} className="section-pill-row" style={{ gap: '10px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0, flex: '1 1 240px' }}>
                            <div className="row-wrap" style={{ gap: '6px' }}>
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                                Q{idx + 1}
                              </span>
                              <span className="status-tag status-tag-neutral">{SKILL_META[q.skill].label}</span>
                              <span className="status-tag status-tag-neutral">{difficultyDisplayLabel(q.difficulty)}</span>
                            </div>
                            <span style={{ fontSize: '0.88rem' }}>{q.prompt}</span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              setAssignmentCustomQuestions((prev) => prev.filter((item) => item.id !== q.id))
                            }
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div
                  style={{
                    padding: '14px',
                    borderRadius: 'var(--radius-control)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      minBlockSize: '36px',
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={assignIsLive}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAssignFeedback(null);
                        setAssignIsLive(checked);
                        if (checked) {
                          setAssignDueDate('');
                        }
                      }}
                      style={{ inlineSize: '1.1rem', blockSize: '1.1rem', accentColor: 'var(--accent-lime)' }}
                    />
                    <span>Set as Live Assignment (specific start time &amp; duration)</span>
                  </label>

                  {assignIsLive && (
                    <div className="responsive-two-col">
                      <div className="field-group">
                        <label htmlFor="teacher-assign-live-start">Live Start Date &amp; Time</label>
                        <input
                          id="teacher-assign-live-start"
                          type="datetime-local"
                          className="field-control"
                          value={assignLiveStart}
                          onChange={(e) => {
                            setAssignFeedback(null);
                            setAssignLiveStart(e.target.value);
                          }}
                          required
                        />
                      </div>
                      <div className="field-group">
                        <label htmlFor="teacher-assign-live-duration">Duration (Minutes)</label>
                        <input
                          id="teacher-assign-live-duration"
                          type="number"
                          min={1}
                          max={480}
                          className="field-control"
                          value={assignLiveDuration}
                          onChange={(e) => {
                            setAssignFeedback(null);
                            setAssignLiveDuration(e.target.value);
                          }}
                          required
                        />
                        <span className="field-hint">
                          Students can only start during the live window; responses auto-submit when time ends.
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {assignFeedback && (
                  <p
                    role="status"
                    className={assignFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}
                  >
                    {assignFeedback.text}
                  </p>
                )}

                <div>
                  <button type="submit" className="btn btn-primary">
                    {assignmentCustomQuestions.length > 0
                      ? `Publish Assignment (${assignmentCustomQuestions.length} Qs)`
                      : 'Publish Assignment'}
                  </button>
                </div>
              </form>
              </div>
            ) : (
              (() => {
                const normCurTeacher = normalizeAccessId(currentTeacherId);
                const teacherAssignments = state.assignments.filter((a) => {
                  if (a.createdBy !== 'teacher') return false;
                  if (isAdminMode) {
                    return Boolean(a.teacherId && /^ADM-/i.test(normalizeAccessId(a.teacherId)));
                  }
                  return !a.teacherId || normalizeAccessId(a.teacherId) === normCurTeacher;
                });
                const cohortStudents = isAdminMode
                  ? state.accessIds.filter((c) => c.role === 'student')
                  : getStudentsForTeacher(state.accessIds, currentTeacherId);
                const cohortIdSet = new Set(cohortStudents.map((s) => normalizeAccessId(s.id)));
                const assignmentStats = new Map<
                  string,
                  { done: number; correct: number; total: number }
                >();
                for (const att of state.attempts) {
                  const sid = att.studentId ? normalizeAccessId(att.studentId) : '';
                  if (!sid || !cohortIdSet.has(sid)) continue;
                  const existing = assignmentStats.get(att.assignmentId) ?? {
                    done: 0,
                    correct: 0,
                    total: 0,
                  };
                  existing.done += 1;
                  existing.correct += att.correctCount;
                  existing.total += att.totalQuestions;
                  assignmentStats.set(att.assignmentId, existing);
                }
                const liveOrUpcomingCount = teacherAssignments.filter((a) => {
                  const win = getLiveAssignmentWindow(a.liveSchedule, liveNowMs);
                  return win && (win.phase === 'live' || win.phase === 'upcoming');
                }).length;
                const overdueCount = teacherAssignments.filter(
                  (a) => Boolean(a.dueDate) && isDueDateOverdue(a.dueDate),
                ).length;
                const totalPairs = teacherAssignments.length * cohortStudents.length;
                const donePairs = teacherAssignments.reduce((sum, a) => {
                  const distinct = new Set(
                    state.attempts
                      .filter(
                        (att) =>
                          att.assignmentId === a.id &&
                          att.studentId &&
                          cohortIdSet.has(normalizeAccessId(att.studentId)),
                      )
                      .map((att) => normalizeAccessId(att.studentId!)),
                  );
                  return sum + distinct.size;
                }, 0);
                const avgCompletionPct =
                  totalPairs > 0 ? Math.round((donePairs / totalPairs) * 100) : null;

                return (
                  <div className="stack-lg">
                    <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
                      <div>
                        <h2 style={{ fontFamily: 'var(--font-display)', textTransform: 'uppercase', letterSpacing: '0.02em', fontSize: 'clamp(1.35rem, 1.1rem + 0.9vw, 1.85rem)' }}>Assignments</h2>
                        <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                          Track current and upcoming assignments, completion rates, and deadlines.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          playSound('click');
                          setAssignFeedback(null);
                          setAssignmentView('create');
                        }}
                      >
                        Set Assignment
                      </button>
                    </div>

                    {assignFeedback && (
                      <p
                        role="status"
                        className={assignFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}
                      >
                        {assignFeedback.text}
                      </p>
                    )}

                    <div className="teacher-kpi-grid">
                      <article className="bento-card scroll-reveal">
                        <span className="bento-card-title">Active</span>
                        <div className="kpi-item">
                          <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                          <span className="kpi-value">{teacherAssignments.length}</span>
                          <span className="kpi-label">Published to {cohortStudents.length} student{cohortStudents.length === 1 ? '' : 's'}</span>
                        </div>
                      </article>
                      <article className="bento-card scroll-reveal">
                        <span className="bento-card-title">Live / Upcoming</span>
                        <div className="kpi-item">
                          <span className="kpi-triangle-up" style={{ color: liveOrUpcomingCount > 0 ? 'var(--accent-lime)' : 'var(--text-muted)' }} aria-hidden="true">●</span>
                          <span className="kpi-value">{liveOrUpcomingCount}</span>
                          <span className="kpi-label">Scheduled timed sessions</span>
                        </div>
                      </article>
                      <article className="bento-card scroll-reveal">
                        <span className="bento-card-title">Avg Completion</span>
                        <div className="kpi-item">
                          <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                          <span className="kpi-value">{avgCompletionPct !== null ? `${avgCompletionPct}%` : '--'}</span>
                          <span className="kpi-label">
                            {totalPairs > 0 ? `${donePairs}/${totalPairs} submissions` : 'No submissions yet'}
                          </span>
                        </div>
                      </article>
                      <article className="bento-card scroll-reveal">
                        <span className="bento-card-title">Overdue</span>
                        <div className="kpi-item">
                          <span className={overdueCount > 0 ? 'kpi-triangle-down' : 'kpi-triangle-up'} aria-hidden="true">
                            {overdueCount > 0 ? '▼' : '▲'}
                          </span>
                          <span className="kpi-value">{overdueCount}</span>
                          <span className="kpi-label">Past due date</span>
                        </div>
                      </article>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <h3>Active Classroom Assignments ({filteredAssignments.length})</h3>
                      <p className="muted-copy">
                        Assigned students see your published assignments immediately in their Assignments tab.
                      </p>

                      {filteredAssignments.length === 0 ? (
                        <div className="empty-state-box">
                          <h3>No Assignments Published Yet</h3>
                          <p className="muted-copy">
                            {skillFilter !== 'all' || normalizedQuery
                              ? 'Adjust your search query or skill filter pill to view distributed assignments.'
                              : 'Click "Set Assignment" above to publish your first assignment.'}
                          </p>
                          {skillFilter !== 'all' && (
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSkillFilter('all')}>
                              Reset Filters
                            </button>
                          )}
                        </div>
                      ) : (
                        filteredAssignments.map((a) => {
                          const dueDraft = assignmentDueDrafts[a.id] ?? a.dueDate ?? '';
                          const dueLabel = formatDueDateLabel(a.dueDate);
                          const overdue = Boolean(dueLabel) && isDueDateOverdue(a.dueDate);
                          const liveWin = getLiveAssignmentWindow(a.liveSchedule, liveNowMs);
                          const liveStartLabel = formatLiveStartLabel(a.liveSchedule?.startsAt);
                          const doneStudents = new Set(
                            state.attempts
                              .filter(
                                (att) =>
                                  att.assignmentId === a.id &&
                                  att.studentId &&
                                  cohortIdSet.has(normalizeAccessId(att.studentId)),
                              )
                              .map((att) => normalizeAccessId(att.studentId!)),
                          ).size;
                          const compPct =
                            cohortStudents.length > 0
                              ? Math.round((doneStudents / cohortStudents.length) * 100)
                              : 0;
                          const stat = assignmentStats.get(a.id);
                          const avgAcc =
                            stat && stat.total > 0
                              ? Math.round((stat.correct / stat.total) * 100)
                              : null;
                          return (
                            <article
                              key={a.id}
                              className="bento-card scroll-reveal"
                              style={{ gap: '12px' }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'flex-start',
                                  flexWrap: 'wrap',
                                  gap: '8px',
                                }}
                              >
                                <strong>{a.title}</strong>
                                <div className="row-wrap">
                                  <span className="status-tag status-tag-neutral">
                                    {doneStudents}/{cohortStudents.length} Done ({compPct}%)
                                  </span>
                                  {avgAcc !== null && (
                                    <span className={`status-tag ${avgAcc >= 80 ? 'status-tag-passed' : avgAcc < 50 ? 'status-tag-blocked' : 'status-tag-neutral'}`}>
                                      Avg {avgAcc}%
                                    </span>
                                  )}
                                  {liveWin && (
                                    <span
                                      className={`status-tag ${
                                        liveWin.phase === 'live'
                                          ? 'status-tag-passed'
                                          : liveWin.phase === 'upcoming'
                                            ? 'status-tag-neutral'
                                            : 'status-tag-blocked'
                                      }`}
                                    >
                                      {liveWin.phase === 'live'
                                        ? `Live Now · ${formatTimerClock(liveWin.msRemaining)} left`
                                        : liveWin.phase === 'upcoming'
                                          ? `Live: ${liveStartLabel ?? 'Scheduled'} (${liveWin.durationMinutes} min)`
                                          : `Live Ended (${liveWin.durationMinutes} min)`}
                                    </span>
                                  )}
                                  {a.liveSchedule && (
                                    <span
                                      className={`status-tag ${
                                        a.resultsPublishedAt ? 'status-tag-passed' : 'status-tag-neutral'
                                      }`}
                                    >
                                      {a.resultsPublishedAt ? 'Results Published' : 'Results Hidden'}
                                    </span>
                                  )}
                                  {!a.liveSchedule &&
                                    (dueLabel ? (
                                      <span className={`status-tag ${overdue ? 'status-tag-blocked' : 'status-tag-passed'}`}>
                                        Due: {dueLabel}
                                        {overdue ? ' (Overdue)' : ''}
                                      </span>
                                    ) : (
                                      <span className="status-tag status-tag-neutral">No due date</span>
                                    ))}
                                  <span className="meta-label">
                                    {a.createdBy === 'teacher'
                                      ? a.teacherId && /^ADM-/i.test(normalizeAccessId(a.teacherId))
                                        ? 'CLSL Admin'
                                        : 'Teacher Created'
                                      : 'Core Lab'}
                                  </span>
                                </div>
                              </div>
                              <progress
                                className="skill-progress-bar"
                                value={compPct}
                                max={100}
                                aria-label={`${a.title} student completion ${compPct}%`}
                              />
                        <div className="mistake-meta-strip">
                          <span className="meta-label">
                            Skills: {a.skills.map((s) => getSkillLabel(s)).join(', ')}
                          </span>
                          {a.topic && <span className="meta-label">Topic: {a.topic}</span>}
                        </div>
                        {(() => {
                          const totalQs = a.sections.reduce((acc, s) => acc + s.questionCount, 0);
                          const isMultiSection =
                            a.sections.length > 1 && a.sections.every((s) => s.difficulty !== 'mixed');
                          if (isMultiSection) {
                            return (
                              <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                                {a.sections.map((s) => `Sec ${s.sectionNumber}: ${s.questionCount} ${difficultyDisplayLabel(s.difficulty)}`).join(' | ')}
                              </p>
                            );
                          }
                          if (totalQs > 0) {
                            return (
                              <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                                {totalQs} Question{totalQs === 1 ? '' : 's'}
                              </p>
                            );
                          }
                          return null;
                        })()}
                        {a.createdBy === 'teacher' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                              {!a.liveSchedule && (
                                <>
                                  <label className="visually-hidden" htmlFor={`assign-due-edit-${a.id}`}>
                                    Due date for {a.title}
                                  </label>
                                  <input
                                    id={`assign-due-edit-${a.id}`}
                                    type="date"
                                    className="field-control"
                                    style={{ flex: '1 1 150px' }}
                                    value={dueDraft}
                                    onChange={(e) =>
                                      setAssignmentDueDrafts((prev) => ({
                                        ...prev,
                                        [a.id]: e.target.value,
                                      }))
                                    }
                                  />
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      const nextDue = dueDraft.trim();
                                      onUpdateAssignmentDueDate(a.id, nextDue || undefined);
                                      playSound('success');
                                      setAssignmentDueNotice((prev) => ({
                                        ...prev,
                                        [a.id]: nextDue
                                          ? `Due date updated to ${formatDueDateLabel(nextDue)}.`
                                          : 'Cleared due date (no due date shown to students).',
                                      }));
                                    }}
                                  >
                                    {a.dueDate ? 'Extend / Update Due Date' : 'Set Due Date'}
                                  </button>
                                  {a.dueDate && (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => {
                                        onUpdateAssignmentDueDate(a.id, undefined);
                                        setAssignmentDueDrafts((prev) => ({ ...prev, [a.id]: '' }));
                                        setAssignmentDueNotice((prev) => ({
                                          ...prev,
                                          [a.id]: 'Removed due date (no due date shown to students).',
                                        }));
                                      }}
                                    >
                                      Remove Due Date
                                    </button>
                                  )}
                                </>
                              )}
                              {a.liveSchedule && !a.resultsPublishedAt && onPublishAssignmentResults && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => {
                                    onPublishAssignmentResults(a.id);
                                    playSound('success');
                                    setAssignmentDueNotice((prev) => ({
                                      ...prev,
                                      [a.id]: 'Results published. Students can now view their scores, correct answers, and mistakes.',
                                    }));
                                  }}
                                >
                                  Publish Results
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setDeleteTarget(a)}
                              >
                                Remove Assignment
                              </button>
                            </div>
                            {assignmentDueNotice[a.id] && (
                              <span role="status" className="muted-copy" style={{ fontSize: '0.8rem', color: 'var(--accent-lime-text)' }}>
                                {assignmentDueNotice[a.id]}
                              </span>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
                  </div>
                );
              })()
            )}

            <section
              className="bento-card scroll-reveal"
              aria-labelledby="progression-deadlines-heading"
            >
              <div>
                <h2 id="progression-deadlines-heading">Normal Progression Level Deadlines</h2>
                <p className="muted-copy">
                  Optionally set or extend deadlines for normal skill progression levels. Leave unset or remove a deadline to keep no due date (nothing is shown to students).
                </p>
              </div>

              <form
                onSubmit={handleSaveProgressionDeadline}
                data-teacher-editor="true"
                className="responsive-split-col"
                style={{ alignItems: 'end' }}
              >
                <div className="field-group">
                  <label htmlFor="prog-deadline-skill">Progression Skill</label>
                  <select
                    id="prog-deadline-skill"
                    className="field-control"
                    value={progSkill}
                    onChange={(e) => {
                      const next = e.target.value as AllSkill;
                      setProgSkill(next);
                      if (next === 'writing' || next === 'speaking') {
                        setProgLevel('overall');
                      }
                      setProgFeedback(null);
                    }}
                  >
                    {ALL_SKILLS.map((sk) => (
                      <option key={sk} value={sk}>
                        {ALL_SKILL_DESCRIPTIONS[sk].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="prog-deadline-level">Progression Level</label>
                  <select
                    id="prog-deadline-level"
                    className="field-control"
                    value={progSkill === 'writing' || progSkill === 'speaking' ? 'overall' : progLevel}
                    onChange={(e) => setProgLevel(e.target.value as 'overall' | Difficulty)}
                    disabled={progSkill === 'writing' || progSkill === 'speaking'}
                  >
                    <option value="overall">Overall Skill</option>
                    {progSkill !== 'writing' && progSkill !== 'speaking' && (
                      <>
                        <option value="easy">Foundational</option>
                        <option value="medium">Independent</option>
                        <option value="hard">Proficient</option>
                      </>
                    )}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="prog-deadline-date">Deadline Date (Optional)</label>
                  <input
                    id="prog-deadline-date"
                    type="date"
                    className="field-control"
                    value={progDueDate}
                    onChange={(e) => setProgDueDate(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Set / Extend Level Deadline
                  </button>
                  {progDueDate && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setProgDueDate('')}
                    >
                      Clear Date
                    </button>
                  )}
                </div>
              </form>

              {progFeedback && (
                <p role="status" className={progFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
                  {progFeedback.text}
                </p>
              )}

              {teacherProgressionDeadlines.length === 0 ? (
                <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                  No progression level deadlines set. Students currently have no due dates on normal progression levels.
                </p>
              ) : (
                <ul className="section-breakdown-list" aria-label="Active progression level deadlines">
                  {teacherProgressionDeadlines.map((dl) => {
                    const draftDate = progDraftDates[dl.id] ?? dl.dueDate;
                    const label = formatDueDateLabel(dl.dueDate) ?? dl.dueDate;
                    const overdue = isDueDateOverdue(dl.dueDate);
                    const levelLabel = dl.difficulty ? STAGE_LEVEL_LABELS[dl.difficulty] : 'Overall Skill';
                    return (
                      <li
                        key={dl.id}
                        className="section-pill-row"
                        style={{ padding: '12px', gap: '10px' }}
                      >
                        <div className="row-wrap">
                          <strong>
                            {ALL_SKILL_DESCRIPTIONS[dl.skill].label} · {levelLabel}
                          </strong>
                          <span className={`status-tag ${overdue ? 'status-tag-blocked' : 'status-tag-passed'}`}>
                            Due: {label}
                            {overdue ? ' (Overdue)' : ''}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                          <label className="visually-hidden" htmlFor={`prog-edit-${dl.id}`}>
                            Extend deadline for {ALL_SKILL_DESCRIPTIONS[dl.skill].label} {levelLabel}
                          </label>
                          <input
                            id={`prog-edit-${dl.id}`}
                            type="date"
                            className="field-control"
                            style={{ minInlineSize: '150px' }}
                            value={draftDate}
                            onChange={(e) =>
                              setProgDraftDates((prev) => ({
                                ...prev,
                                [dl.id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              const nextDate = draftDate.trim();
                              if (!nextDate) {
                                onRemoveProgressionDeadline(dl.id);
                                return;
                              }
                              onUpsertProgressionDeadline({
                                teacherId: currentTeacherId,
                                skill: dl.skill,
                                difficulty: dl.difficulty,
                                dueDate: nextDate,
                              });
                              playSound('success');
                              setProgFeedback({
                                ok: true,
                                text: `Updated deadline for ${ALL_SKILL_DESCRIPTIONS[dl.skill].label} (${levelLabel}) to ${formatDueDateLabel(nextDate)}.`,
                              });
                            }}
                          >
                            Extend / Save
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              const extended = extendDueDateByDays(dl.dueDate, 7);
                              setProgDraftDates((prev) => ({ ...prev, [dl.id]: extended }));
                              onUpsertProgressionDeadline({
                                teacherId: currentTeacherId,
                                skill: dl.skill,
                                difficulty: dl.difficulty,
                                dueDate: extended,
                              });
                              playSound('success');
                              setProgFeedback({
                                ok: true,
                                text: `Extended deadline for ${ALL_SKILL_DESCRIPTIONS[dl.skill].label} (${levelLabel}) by 7 days to ${formatDueDateLabel(extended)}.`,
                              });
                            }}
                          >
                            +7 Days
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              onRemoveProgressionDeadline(dl.id);
                              setProgFeedback({
                                ok: true,
                                text: `Removed deadline for ${ALL_SKILL_DESCRIPTIONS[dl.skill].label} (${levelLabel}).`,
                              });
                            }}
                          >
                            Remove Due Date
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}

        {activeTab === 'author' && (
          <div id="t-panel-author" role="region" aria-label="Set Question" className="bento-card scroll-reveal stack-md">
            <div className="row-wrap" style={{ gap: '10px', justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  onChangeTab('questions');
                }}
              >
                <ArrowLeftIcon size={16} />
                <span>Back to Set Questions</span>
              </button>
              <button
                type="button"
                className={`btn btn-sm ${authorBulkOpen ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  playSound('click');
                  setAuthorBulkOpen((v) => !v);
                  setUploadDoneMsg(null);
                }}
              >
                Bulk Upload (CSV / JSON)
              </button>
            </div>

            {authorBulkOpen && renderBulkUploadPanel('bank')}

            <datalist id="teacher-topic-datalist">
              {knownTopics.map((topicItem) => (
                <option key={topicItem} value={topicItem} />
              ))}
            </datalist>

            {!isEditing && authoringLifeSkills ? (
              <LifeSkillsQuestionAuthorForm
                isAdminMode={isAdminMode}
                teacherId={normalizeAccessId(currentTeacherId)}
                teacherName={session.displayName}
                initialCategory={authorLifeCategory}
                onCreated={() => setLsRefreshKey((k) => k + 1)}
              />
            ) : !isEditing && authorSkill === 'writing' ? (
              <form
                onSubmit={handlePublishWritingPrompt}
                data-teacher-editor="true"
                style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '760px' }}
              >
                <h2>Set Writing Topic &amp; Word Limit</h2>
                <p className="muted-copy">
                  Create one writing prompt with minimum and maximum word limits for students.
                </p>

                <div className="responsive-two-col">
                  <div className="field-group">
                    <label htmlFor="teacher-writing-section">Writing Section (Required)</label>
                    <select
                      id="teacher-writing-section"
                      className="field-control"
                      value={writingSection}
                      onChange={(e) => setWritingSection(e.target.value)}
                      required
                    >
                      <option value="">Select a Writing section...</option>
                      {getSkillSections('writing').map((sec) => (
                        <option key={sec} value={sec}>
                          {sec}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-group">
                    <label htmlFor="teacher-writing-difficulty">Difficulty Category</label>
                    <select
                      id="teacher-writing-difficulty"
                      className="field-control"
                      value={writingDifficulty}
                      onChange={(e) => setWritingDifficulty(e.target.value as Difficulty)}
                    >
                      <option value="easy">Foundational</option>
                      <option value="medium">Independent</option>
                      <option value="hard">Proficient</option>
                    </select>
                  </div>
                </div>

                <div className="field-group">
                  <label htmlFor="teacher-writing-topic">Writing Topic / Title</label>
                  <input
                    id="teacher-writing-topic"
                    type="text"
                    className="field-control"
                    value={writingTopic}
                    onChange={(e) => setWritingTopic(e.target.value)}
                    placeholder="e.g., Requesting Project Feedback from a Mentor"
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="teacher-writing-instructions">Writing Instructions / Prompt</label>
                  <textarea
                    id="teacher-writing-instructions"
                    className="field-control"
                    style={{ minBlockSize: '96px' }}
                    value={writingInstructions}
                    onChange={(e) => setWritingInstructions(e.target.value)}
                    placeholder="Explain what students should argue, compare, or describe..."
                    required
                  />
                </div>

                <div className="responsive-two-col">
                  <div className="field-group">
                    <label htmlFor="teacher-writing-min">Minimum Words</label>
                    <input
                      id="teacher-writing-min"
                      type="number"
                      min={0}
                      max={2000}
                      className="field-control"
                      value={writingMinWords}
                      onChange={(e) => setWritingMinWords(e.target.value)}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="teacher-writing-max">Maximum Words</label>
                    <input
                      id="teacher-writing-max"
                      type="number"
                      min={1}
                      max={2000}
                      className="field-control"
                      value={writingMaxWords}
                      onChange={(e) => setWritingMaxWords(e.target.value)}
                    />
                  </div>
                </div>

                {writingFeedbackMsg && (
                  <p
                    role="status"
                    className={writingFeedbackMsg.ok ? 'alert-inline-pass' : 'alert-inline-error'}
                  >
                    {writingFeedbackMsg.text}
                  </p>
                )}

                <div>
                  <button type="submit" className="btn btn-primary">
                    Publish Writing Topic
                  </button>
                </div>
              </form>
            ) : !isEditing && authorSkill === 'speaking' ? (
              <form
                onSubmit={handlePublishSpeakingParagraph}
                data-teacher-editor="true"
                style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '760px' }}
              >
                <h2>Set Speaking Read-Aloud Paragraph</h2>
                <p className="muted-copy">
                  Provide a paragraph for students to practice reading out loud with word accuracy and pace feedback.
                </p>

                <div className="responsive-two-col">
                  <div className="field-group">
                    <label htmlFor="teacher-speaking-section">Speaking Section (Required)</label>
                    <select
                      id="teacher-speaking-section"
                      className="field-control"
                      value={speakingSection}
                      onChange={(e) => setSpeakingSection(e.target.value)}
                      required
                    >
                      <option value="">Select a Speaking section...</option>
                      {getSkillSections('speaking').map((sec) => (
                        <option key={sec} value={sec}>
                          {sec}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-group">
                    <label htmlFor="teacher-speaking-difficulty">Difficulty Category</label>
                    <select
                      id="teacher-speaking-difficulty"
                      className="field-control"
                      value={speakingDifficulty}
                      onChange={(e) => setSpeakingDifficulty(e.target.value as Difficulty)}
                    >
                      <option value="easy">Foundational</option>
                      <option value="medium">Independent</option>
                      <option value="hard">Proficient</option>
                    </select>
                  </div>
                </div>

                <div className="responsive-two-col">
                  <div className="field-group">
                    <label htmlFor="teacher-speaking-title">Paragraph Title</label>
                    <input
                      id="teacher-speaking-title"
                      type="text"
                      className="field-control"
                      value={speakingTitle}
                      onChange={(e) => setSpeakingTitle(e.target.value)}
                      placeholder="e.g., Pronunciation: Renewable Energy"
                      required
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="teacher-speaking-topic">Topic</label>
                    <input
                      id="teacher-speaking-topic"
                      type="text"
                      className="field-control"
                      value={speakingTopic}
                      onChange={(e) => setSpeakingTopic(e.target.value)}
                      placeholder="e.g., Environment & Science"
                    />
                  </div>
                </div>

                <div className="field-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <label htmlFor="teacher-speaking-paragraph">Paragraph to Read Out Loud</label>
                    <span className="meta-label" style={{ fontSize: '0.74rem' }}>
                      {countWords(speakingParagraphText)} words
                    </span>
                  </div>
                  <textarea
                    id="teacher-speaking-paragraph"
                    className="field-control"
                    style={{ minBlockSize: '120px' }}
                    value={speakingParagraphText}
                    onChange={(e) => setSpeakingParagraphText(e.target.value)}
                    placeholder="Enter the paragraph students will read out loud..."
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="teacher-speaking-cue">Pronunciation / Delivery Cue (Optional)</label>
                  <input
                    id="teacher-speaking-cue"
                    type="text"
                    className="field-control"
                    value={speakingCueNote}
                    onChange={(e) => setSpeakingCueNote(e.target.value)}
                    placeholder="e.g., Pause at commas and stress multi-syllable nouns."
                  />
                </div>

                {speakingFeedbackMsg && (
                  <p
                    role="status"
                    className={speakingFeedbackMsg.ok ? 'alert-inline-pass' : 'alert-inline-error'}
                  >
                    {speakingFeedbackMsg.text}
                  </p>
                )}

                <div>
                  <button type="submit" className="btn btn-primary">
                    Publish Speaking Paragraph
                  </button>
                </div>
              </form>
            ) : (isEditing || authorSkill !== 'listening') ? (
              <form
                onSubmit={handleSaveQuestion}
                data-teacher-editor="true"
                style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '760px' }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <h2>
                    {isEditing
                      ? `Edit ${ALL_SKILL_DESCRIPTIONS[qSkill].label} Question`
                      : qSkill === 'reading'
                        ? 'Add Reading Passage & Question'
                        : `Add ${ALL_SKILL_DESCRIPTIONS[qSkill].label} Question`}
                  </h2>
                  {isEditing && (
                    <span className="status-tag status-tag-neutral">Editing {editingQuestionId}</span>
                  )}
                </div>
                <p className="muted-copy">
                  {qSkill === 'grammar'
                    ? 'Create a multiple-choice grammar question with difficulty, topic, and optional study notes.'
                    : qSkill === 'vocabulary'
                      ? 'Create a multiple-choice vocabulary question covering meaning, usage, or context.'
                      : qSkill === 'reading'
                        ? 'Enter the reading passage paragraphs first, then add the comprehension question tied to it.'
                        : 'Attach a YouTube lesson video and edit the comprehension question based on that video.'}
                </p>

                <div className="responsive-two-col">
                  <div className="field-group">
                    <label htmlFor="author-diff">Difficulty &amp; Target Section</label>
                    <select
                      id="author-diff"
                      className="field-control"
                      value={qDifficulty}
                      onChange={(e) => setQDifficulty(e.target.value as Difficulty)}
                    >
                      <option value="easy">Foundational (Section 1)</option>
                      <option value="medium">Independent (Section 2)</option>
                      <option value="hard">Proficient (Section 3)</option>
                    </select>
                  </div>

                  <div className="field-group">
                    <label htmlFor="author-topic">
                      {hasStructuredSections(qSkill)
                        ? `${ALL_SKILL_DESCRIPTIONS[qSkill].label} Section (Required)`
                        : 'Question Topic'}
                    </label>
                    {hasStructuredSections(qSkill) ? (
                      <select
                        id="author-topic"
                        className="field-control"
                        value={qTopic}
                        onChange={(e) => setQTopic(e.target.value)}
                        required
                      >
                        <option value="">Select a {ALL_SKILL_DESCRIPTIONS[qSkill].label} section...</option>
                        {getSkillSections(qSkill).map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="author-topic"
                        type="text"
                        list="teacher-topic-datalist"
                        className="field-control"
                        value={qTopic}
                        onChange={(e) => setQTopic(e.target.value)}
                        placeholder="e.g., Main Idea & Inference"
                      />
                    )}
                  </div>
                </div>

              {qSkill === 'listening' && (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-tile)',
                    background: 'var(--bg-card-hover)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  <h3>YouTube Video Source</h3>
                  <div className="field-group">
                    <label htmlFor="author-yt-url">YouTube Video URL</label>
                    <span className="field-hint">Example: https://www.youtube.com/watch?v=XakoA2D0Okw or youtu.be/XakoA2D0Okw</span>
                    <input
                      id="author-yt-url"
                      type="text"
                      inputMode="url"
                      className="field-control"
                      value={ytUrl}
                      onChange={(e) => setYtUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      required
                    />
                  </div>
                  <div className="responsive-two-col">
                    <div className="field-group">
                      <label htmlFor="author-yt-title">Video Title</label>
                      <input
                        id="author-yt-title"
                        type="text"
                        className="field-control"
                        value={ytTitle}
                        onChange={(e) => setYtTitle(e.target.value)}
                        placeholder="e.g., TED-Ed Pronoun Lesson"
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="author-yt-channel">Channel Name</label>
                      <input
                        id="author-yt-channel"
                        type="text"
                        className="field-control"
                        value={ytChannel}
                        onChange={(e) => setYtChannel(e.target.value)}
                        placeholder="e.g., TED-Ed"
                      />
                    </div>
                  </div>
                  {ytUrl.trim() && !parsedPreviewYt && (
                    <p role="status" className="alert-inline-error" style={{ fontSize: '0.84rem' }}>
                      Enter a valid YouTube link (youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/...).
                    </p>
                  )}
                  {parsedPreviewYt && (
                    <div className="stack-sm">
                      <p className="muted-copy" style={{ color: 'var(--accent-lime-text)', fontWeight: 600 }}>
                        Verified YouTube ID: {parsedPreviewYt.videoId}
                      </p>
                      <div className="youtube-frame-wrap">
                        <iframe
                          key={parsedPreviewYt.videoId}
                          src={parsedPreviewYt.embedUrl}
                          title={`Preview: ${ytTitle || parsedPreviewYt.videoId}`}
                          referrerPolicy="strict-origin-when-cross-origin"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {qSkill === 'reading' && (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-tile)',
                    background: 'var(--bg-card-hover)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  <h3>Reading Passage Paragraphs</h3>
                  <div className="responsive-two-col">
                    <div className="field-group">
                      <label htmlFor="author-pass-title">Passage Title</label>
                      <input
                        id="author-pass-title"
                        type="text"
                        className="field-control"
                        value={passageTitle}
                        onChange={(e) => setPassageTitle(e.target.value)}
                        placeholder="e.g., History of Printing"
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="author-pass-topic">Topic Label</label>
                      <input
                        id="author-pass-topic"
                        type="text"
                        className="field-control"
                        value={passageTopic}
                        onChange={(e) => setPassageTopic(e.target.value)}
                        placeholder="e.g., Cultural History"
                      />
                    </div>
                  </div>
                  <div className="field-group">
                    <label htmlFor="author-pass-text">Paragraphs (separate paragraphs with a blank line)</label>
                    <textarea
                      id="author-pass-text"
                      className="field-control"
                      value={passageText}
                      onChange={(e) => setPassageText(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              <div className="field-group">
                <label htmlFor="author-question-prompt">
                  {qSkill === 'vocabulary'
                    ? 'Word / Question Prompt'
                    : qSkill === 'reading'
                      ? 'Comprehension Question Prompt'
                      : 'Question Prompt'}
                </label>
                <textarea
                  id="author-question-prompt"
                  className="field-control"
                  style={{ minBlockSize: '84px' }}
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  placeholder={
                    qSkill === 'vocabulary'
                      ? 'e.g., Choose the word closest in meaning to "pragmatic".'
                      : qSkill === 'reading'
                        ? 'e.g., According to the second paragraph, why did the policy change?'
                        : undefined
                  }
                  required
                />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))',
                  gap: '14px',
                }}
              >
                <div className="field-group">
                  <label htmlFor="author-opt-a">Option A</label>
                  <input
                    id="author-opt-a"
                    type="text"
                    className="field-control"
                    value={optA}
                    onChange={(e) => setOptA(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="author-opt-b">Option B</label>
                  <input
                    id="author-opt-b"
                    type="text"
                    className="field-control"
                    value={optB}
                    onChange={(e) => setOptB(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="author-opt-c">Option C</label>
                  <input
                    id="author-opt-c"
                    type="text"
                    className="field-control"
                    value={optC}
                    onChange={(e) => setOptC(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="author-opt-d">Option D</label>
                  <input
                    id="author-opt-d"
                    type="text"
                    className="field-control"
                    value={optD}
                    onChange={(e) => setOptD(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="responsive-split-col">
                <div className="field-group">
                  <label htmlFor="author-correct">Correct Option</label>
                  <select
                    id="author-correct"
                    className="field-control"
                    value={correctIdx}
                    onChange={(e) => setCorrectIdx(Number(e.target.value) as 0 | 1 | 2 | 3)}
                  >
                    <option value={0}>Option A</option>
                    <option value={1}>Option B</option>
                    <option value={2}>Option C</option>
                    <option value={3}>Option D</option>
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="author-expl">Explanation (shown in Mistake Vault)</label>
                  <input
                    id="author-expl"
                    type="text"
                    className="field-control"
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    placeholder="Concise explanation why the correct choice works"
                  />
                </div>
              </div>

              <div
                style={{
                  padding: '16px',
                  borderRadius: 'var(--radius-tile)',
                  background: 'var(--bg-card-hover)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <h3>Topic Study Material &amp; Links (Optional)</h3>
                <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                  Students who miss this question see these study notes and reference links in the Mistakes tab.
                </p>
                <div className="field-group">
                  <label htmlFor="author-study-note">Topic Study Notes</label>
                  <textarea
                    id="author-study-note"
                    className="field-control"
                    style={{ minBlockSize: '72px' }}
                    value={qStudyNote}
                    onChange={(e) => setQStudyNote(e.target.value)}
                    placeholder="Key rule or practice tip for this topic"
                  />
                </div>
                {qSkill === 'listening' && (
                  <div className="responsive-two-col">
                    <div className="field-group">
                      <label htmlFor="author-topic-yt-url">Study Clip Link (YouTube)</label>
                      <input
                        id="author-topic-yt-url"
                        type="url"
                        className="field-control"
                        value={qTopicYtUrl}
                        onChange={(e) => setQTopicYtUrl(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=..."
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="author-topic-yt-title">Study Clip Label</label>
                      <input
                        id="author-topic-yt-title"
                        type="text"
                        className="field-control"
                        value={qTopicYtTitle}
                        onChange={(e) => setQTopicYtTitle(e.target.value)}
                        placeholder="e.g., Listening Walkthrough"
                      />
                    </div>
                  </div>
                )}
                <div className="responsive-two-col">
                  <div className="field-group">
                    <label htmlFor="author-study-link-url">Study Material / Article URL</label>
                    <input
                      id="author-study-link-url"
                      type="url"
                      className="field-control"
                      value={qStudyLinkUrl}
                      onChange={(e) => setQStudyLinkUrl(e.target.value)}
                      placeholder="https://learnenglish.britishcouncil.org/..."
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="author-study-link-title">Material Title</label>
                    <input
                      id="author-study-link-title"
                      type="text"
                      className="field-control"
                      value={qStudyLinkTitle}
                      onChange={(e) => setQStudyLinkTitle(e.target.value)}
                      placeholder="e.g., British Council Grammar Guide"
                    />
                  </div>
                </div>
                {qExtraTopicLinks.length > 0 && (
                  <ul className="section-breakdown-list" aria-label="Additional attached topic links">
                    {qExtraTopicLinks.map((extraLink) => (
                      <li key={extraLink.url} className="section-pill-row">
                        <span>
                          <strong>{extraLink.kind === 'youtube' ? 'YouTube:' : 'Material:'}</strong>{' '}
                          {extraLink.title} ({extraLink.url})
                        </span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setQExtraTopicLinks((prev) =>
                              prev.filter((item) => item.url !== extraLink.url),
                            )
                          }
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {authorFeedback && (
                <p
                  role="status"
                  className={authorFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}
                >
                  {authorFeedback.text}
                </p>
              )}

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary">
                  {isEditing ? 'Save Question Changes' : 'Save Question to Bank'}
                </button>
                {isEditing && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleCancelEdit}
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>
            ) : (
              <>
              <ListeningAudioAuthorPanel
                isAdminMode={isAdminMode}
                teacherId={normalizeAccessId(currentTeacherId)}
                teacherName={session.displayName}
              />
              <form
                onSubmit={handleSaveQuestionSet}
                data-teacher-editor="true"
                style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '860px' }}
              >
                <div>
                  <h2>Add Listening Video &amp; Questions</h2>
                  <p className="muted-copy">
                    Attach a YouTube lesson video and optional study notes, then add one or more comprehension MCQs based on that video.
                  </p>
                </div>

                <div
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-tile)',
                    background: 'var(--bg-card-hover)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  <h3>1. YouTube Video Source &amp; Notes</h3>
                  <div className="field-group">
                    <label htmlFor="set-topic-name">Topic Name</label>
                    <input
                      id="set-topic-name"
                      type="text"
                      list="teacher-topic-datalist"
                      className="field-control"
                      value={setTopicName}
                      onChange={(e) => {
                        const nextName = e.target.value;
                        const nextKey = normalizeTopicName(nextName).toLowerCase();
                        setSetTopicName(nextName);
                        if (loadedTopicKey !== null && nextKey !== loadedTopicKey) {
                          setLoadedTopicKey(null);
                          setSetLinks([]);
                          setSetStudyNotes('');
                        }
                      }}
                      placeholder="e.g., Modal Verbs & Polite Requests"
                      required
                    />
                    {matchedSetTopicMaterial && loadedTopicKey !== matchedSetTopicMaterial.topic.toLowerCase() && (
                      <div
                        className="section-pill-row"
                        style={{ marginTop: '6px', background: 'var(--bg-pill)' }}
                      >
                        <span className="field-hint" style={{ color: 'var(--text-primary)' }}>
                          Existing topic material found ({matchedSetTopicMaterial.links.length} link(s)).
                        </span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleLoadMatchedTopicMaterial}
                        >
                          Load Existing Links &amp; Notes
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="field-group">
                    <label htmlFor="set-study-notes">Study Material &amp; Notes</label>
                    <textarea
                      id="set-study-notes"
                      className="field-control"
                      style={{ minBlockSize: '76px' }}
                      value={setStudyNotes}
                      onChange={(e) => setSetStudyNotes(e.target.value)}
                      placeholder="Summarize key rules, examples, or listening cues for this topic"
                    />
                  </div>

                  <div className="responsive-split-col">
                    <div className="field-group">
                      <label htmlFor="set-yt-url">YouTube Video Link</label>
                      <input
                        id="set-yt-url"
                        type="url"
                        className="field-control"
                        value={topicSetYtUrl}
                        onChange={(e) => setTopicSetYtUrl(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=..."
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="set-yt-title">Video Title</label>
                      <input
                        id="set-yt-title"
                        type="text"
                        className="field-control"
                        value={topicSetYtTitle}
                        onChange={(e) => setTopicSetYtTitle(e.target.value)}
                        placeholder="e.g., Modal Verbs Explained"
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="set-yt-channel">Channel Name</label>
                      <input
                        id="set-yt-channel"
                        type="text"
                        className="field-control"
                        value={topicSetYtChannel}
                        onChange={(e) => setTopicSetYtChannel(e.target.value)}
                        placeholder="e.g., BBC Learning English"
                      />
                    </div>
                  </div>
                  <div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleAddSetYoutubeLink}
                    >
                      + Add YouTube Link
                    </button>
                  </div>

                  {topicSetYtUrl.trim() && !parsedTopicSetYt && (
                    <p role="status" className="alert-inline-error" style={{ fontSize: '0.84rem' }}>
                      Enter a valid YouTube link (youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/...).
                    </p>
                  )}
                  {parsedTopicSetYt && (
                    <div className="stack-sm">
                      <p className="muted-copy" style={{ color: 'var(--accent-lime-text)', fontWeight: 600 }}>
                        Verified YouTube ID: {parsedTopicSetYt.videoId}
                      </p>
                      <div className="youtube-frame-wrap">
                        <iframe
                          key={parsedTopicSetYt.videoId}
                          src={parsedTopicSetYt.embedUrl}
                          title={`Preview: ${topicSetYtTitle || parsedTopicSetYt.videoId}`}
                          referrerPolicy="strict-origin-when-cross-origin"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  )}

                  <div className="responsive-two-col">
                    <div className="field-group">
                      <label htmlFor="set-article-url">Study Material / Reference Link</label>
                      <input
                        id="set-article-url"
                        type="url"
                        className="field-control"
                        value={setArticleUrl}
                        onChange={(e) => setSetArticleUrl(e.target.value)}
                        placeholder="https://..."
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="set-article-title">Material Link Title</label>
                      <input
                        id="set-article-title"
                        type="text"
                        className="field-control"
                        value={setArticleTitle}
                        onChange={(e) => setSetArticleTitle(e.target.value)}
                        placeholder="e.g., Topic Grammar Guide"
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleAddSetArticleLink}
                    >
                      + Add Material Link
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleSaveTopicMaterialOnly}
                    >
                      Save Topic Material &amp; Links Only
                    </button>
                    {(setTopicName || setStudyNotes || setLinks.length > 0 || loadedTopicKey) && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          resetTopicSetForm();
                          setSetFeedback(null);
                        }}
                      >
                        Clear / New Topic
                      </button>
                    )}
                  </div>

                  {setLinks.length > 0 && (
                    <ul className="section-breakdown-list" aria-label="Attached topic links">
                      {setLinks.map((link) => (
                        <li key={link.url} className="section-pill-row">
                          <span>
                            <strong>{link.kind === 'youtube' ? 'YouTube:' : 'Material:'}</strong>{' '}
                            {link.title} ({link.url})
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              setSetLinks((prev) => prev.filter((item) => item.url !== link.url))
                            }
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <h3>2. Questions Based on This Video ({setQuestions.length})</h3>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSetQuestions((prev) => [...prev, createEmptySetQuestion()])}
                    >
                      + Add Question to Set
                    </button>
                  </div>

                  {setQuestions.map((draft, idx) => (
                    <div key={draft.key} className="question-set-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong>Question {idx + 1}</strong>
                        {setQuestions.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              setSetQuestions((prev) => prev.filter((q) => q.key !== draft.key))
                            }
                          >
                            Remove Question
                          </button>
                        )}
                      </div>

                      <div className="field-group" style={{ maxWidth: '280px' }}>
                        <label htmlFor={`set-q-diff-${draft.key}`}>Difficulty</label>
                        <select
                          id={`set-q-diff-${draft.key}`}
                          className="field-control"
                          value={draft.difficulty}
                          onChange={(e) => {
                            const val = e.target.value as Difficulty;
                            setSetQuestions((prev) =>
                              prev.map((q) => (q.key === draft.key ? { ...q, difficulty: val } : q)),
                            );
                          }}
                        >
                          <option value="easy">Foundational</option>
                          <option value="medium">Independent</option>
                          <option value="hard">Proficient</option>
                        </select>
                      </div>

                      <div className="field-group">
                        <label htmlFor={`set-q-prompt-${draft.key}`}>Question Prompt</label>
                        <input
                          id={`set-q-prompt-${draft.key}`}
                          type="text"
                          className="field-control"
                          value={draft.prompt}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSetQuestions((prev) =>
                              prev.map((q) => (q.key === draft.key ? { ...q, prompt: val } : q)),
                            );
                          }}
                          required
                        />
                      </div>

                      <div className="responsive-two-col">
                        <div className="field-group">
                          <label htmlFor={`set-q-a-${draft.key}`}>Option A</label>
                          <input
                            id={`set-q-a-${draft.key}`}
                            type="text"
                            className="field-control"
                            value={draft.optA}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSetQuestions((prev) =>
                                prev.map((q) => (q.key === draft.key ? { ...q, optA: val } : q)),
                              );
                            }}
                            required
                          />
                        </div>
                        <div className="field-group">
                          <label htmlFor={`set-q-b-${draft.key}`}>Option B</label>
                          <input
                            id={`set-q-b-${draft.key}`}
                            type="text"
                            className="field-control"
                            value={draft.optB}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSetQuestions((prev) =>
                                prev.map((q) => (q.key === draft.key ? { ...q, optB: val } : q)),
                              );
                            }}
                            required
                          />
                        </div>
                        <div className="field-group">
                          <label htmlFor={`set-q-c-${draft.key}`}>Option C</label>
                          <input
                            id={`set-q-c-${draft.key}`}
                            type="text"
                            className="field-control"
                            value={draft.optC}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSetQuestions((prev) =>
                                prev.map((q) => (q.key === draft.key ? { ...q, optC: val } : q)),
                              );
                            }}
                            required
                          />
                        </div>
                        <div className="field-group">
                          <label htmlFor={`set-q-d-${draft.key}`}>Option D</label>
                          <input
                            id={`set-q-d-${draft.key}`}
                            type="text"
                            className="field-control"
                            value={draft.optD}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSetQuestions((prev) =>
                                prev.map((q) => (q.key === draft.key ? { ...q, optD: val } : q)),
                              );
                            }}
                            required
                          />
                        </div>
                      </div>

                      <div className="responsive-two-col">
                        <div className="field-group">
                          <label htmlFor={`set-q-correct-${draft.key}`}>Correct Option</label>
                          <select
                            id={`set-q-correct-${draft.key}`}
                            className="field-control"
                            value={draft.correctIndex}
                            onChange={(e) => {
                              const val = Number(e.target.value) as 0 | 1 | 2 | 3;
                              setSetQuestions((prev) =>
                                prev.map((q) => (q.key === draft.key ? { ...q, correctIndex: val } : q)),
                              );
                            }}
                          >
                            <option value={0}>Option A</option>
                            <option value={1}>Option B</option>
                            <option value={2}>Option C</option>
                            <option value={3}>Option D</option>
                          </select>
                        </div>
                        <div className="field-group">
                          <label htmlFor={`set-q-expl-${draft.key}`}>Answer Explanation</label>
                          <input
                            id={`set-q-expl-${draft.key}`}
                            type="text"
                            className="field-control"
                            value={draft.explanation}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSetQuestions((prev) =>
                                prev.map((q) => (q.key === draft.key ? { ...q, explanation: val } : q)),
                              );
                            }}
                            placeholder="Shown after student retry in Mistakes tab"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {setFeedback && (
                  <p role="status" className={setFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
                    {setFeedback.text}
                  </p>
                )}

                <div>
                  <button type="submit" className="btn btn-primary">
                    Insert Question Set to Bank ({setQuestions.length} Qs)
                  </button>
                </div>
              </form>
              </>
            )}
          </div>
        )}

        {activeTab === 'upload' && (
          <div
            id="t-panel-upload"
            role="region"
            aria-label="Bulk Upload"
            data-teacher-editor="true"
            className="bento-card scroll-reveal stack-md"
          >
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  onChangeTab('questions');
                }}
              >
                <ArrowLeftIcon size={16} />
                <span>Back to Set Questions</span>
              </button>
            </div>
            {renderBulkUploadPanel('bank')}
          </div>
        )}

        {activeTab === 'bank' && (
          <div
            id="t-panel-bank"
            role="region"
            aria-label="Question Bank"
            className="bento-card scroll-reveal"
            style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}
          >
            {filteredBank.length + filteredWritingPrompts.length + filteredSpeakingParagraphs.length + filteredLifeSkillBankItems.length === 0 ? (
              <div className="empty-state-box">
                <h3>No Questions Match Current Filters</h3>
                <p className="muted-copy">
                  Switch the search or header filters above, or add new questions from Home or Bulk Upload.
                </p>
                {hasActiveFilters && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div
                className="bank-list-wrap"
                tabIndex={0}
                role="region"
                aria-label="Classroom question bank table"
              >
                <div className="bento-card-head" style={{ paddingBottom: '12px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                  <h2 className="bento-card-title" style={{ fontSize: '1.2rem' }}>
                    {isAdminMode ? 'CLSL Default Question Bank' : 'My Question Bank'}
                  </h2>
                  <span className="bento-total-readout">
                    <strong>{filteredBank.length + filteredWritingPrompts.length + filteredSpeakingParagraphs.length + filteredLifeSkillBankItems.length}</strong> Question{filteredBank.length + filteredWritingPrompts.length + filteredSpeakingParagraphs.length + filteredLifeSkillBankItems.length === 1 ? '' : 's'}
                  </span>
                </div>
                <table className="bank-clean-table">
                  <tbody>
                    {filteredBank.map((q) => {
                      const diffLabel = q.difficulty.charAt(0).toUpperCase() + q.difficulty.slice(1);
                      return (
                        <tr key={q.id} className="bank-clean-row">
                          <td className="bank-clean-main">
                            <div className="bank-clean-meta">
                              <span className={`status-tag ${isDefaultClslQuestion(q) ? 'status-tag-neutral' : 'status-tag-passed'}`} style={{ fontSize: '0.7rem' }}>
                                {getQuestionAuthorLabel(q)}
                              </span>
                              <span className="bank-skill-chip">
                                <SkillIcon skill={q.skill} size={12} />
                                <span>{SKILL_META[q.skill].label}</span>
                              </span>
                              <span className="bank-meta-text">{getQuestionTopic(q)}</span>
                              <span className="bank-meta-dot" aria-hidden="true">·</span>
                              <span className="bank-meta-text">{diffLabel}</span>
                              {q.youtube && (
                                <>
                                  <span className="bank-meta-dot" aria-hidden="true">·</span>
                                  <span className="bank-meta-text">YouTube</span>
                                </>
                              )}
                              {q.passage && (
                                <>
                                  <span className="bank-meta-dot" aria-hidden="true">·</span>
                                  <span className="bank-meta-text">{q.passage.paragraphs.length} paragraphs</span>
                                </>
                              )}
                              {q.topicLinks && q.topicLinks.length > 0 && (
                                <>
                                  <span className="bank-meta-dot" aria-hidden="true">·</span>
                                  <span className="bank-meta-text">{q.topicLinks.length} link{q.topicLinks.length === 1 ? '' : 's'}</span>
                                </>
                              )}
                            </div>
                            <div className="bank-clean-prompt">{q.prompt}</div>
                          </td>
                          <td className="bank-clean-actions">
                            <button
                              type="button"
                              className="topic-clean-btn"
                              onClick={() => handleStartEditQuestion(q)}
                            >
                              Edit
                            </button>
                            {(q.source === 'teacher' || isAdminMode) && (
                              <button
                                type="button"
                                className="topic-clean-btn bank-btn-danger"
                                onClick={() => setDeleteQuestionTarget(q)}
                              >
                                Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}

                    {filteredWritingPrompts.map((prompt) => {
                      const effDiff: Difficulty = prompt.difficulty ?? 'medium';
                      const diffLabel = effDiff.charAt(0).toUpperCase() + effDiff.slice(1);
                      return (
                        <tr key={prompt.id} className="bank-clean-row">
                          <td className="bank-clean-main">
                            <div className="bank-clean-meta">
                              <span className={`status-tag ${isDefaultClslPrompt(prompt) ? 'status-tag-neutral' : 'status-tag-passed'}`} style={{ fontSize: '0.7rem' }}>
                                {getPromptAuthorLabel(prompt)}
                              </span>
                              <span className="bank-skill-chip">
                                <SkillIcon skill="writing" size={12} />
                                <span>Writing</span>
                              </span>
                              <span className="bank-meta-text">{prompt.topic}</span>
                              <span className="bank-meta-dot" aria-hidden="true">·</span>
                              <span className="bank-meta-text">{diffLabel}</span>
                              <span className="bank-meta-dot" aria-hidden="true">·</span>
                              <span className="bank-meta-text">{prompt.minWords}-{prompt.maxWords} words</span>
                            </div>
                            <div className="bank-clean-prompt">{prompt.instructions}</div>
                          </td>
                          <td className="bank-clean-actions">
                            <button
                              type="button"
                              className="topic-clean-btn bank-btn-danger"
                              onClick={() => setDeleteWritingTarget(prompt)}
                            >
                              Remove Topic
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredSpeakingParagraphs.map((item) => {
                      const effDiff: Difficulty = item.difficulty ?? 'medium';
                      const diffLabel = effDiff.charAt(0).toUpperCase() + effDiff.slice(1);
                      return (
                        <tr key={item.id} className="bank-clean-row">
                          <td className="bank-clean-main">
                            <div className="bank-clean-meta">
                              <span className={`status-tag ${isDefaultClslPrompt(item) ? 'status-tag-neutral' : 'status-tag-passed'}`} style={{ fontSize: '0.7rem' }}>
                                {getPromptAuthorLabel(item)}
                              </span>
                              <span className="bank-skill-chip">
                                <SkillIcon skill="speaking" size={12} />
                                <span>Speaking</span>
                              </span>
                              <span className="bank-meta-text">{item.topic}</span>
                              <span className="bank-meta-dot" aria-hidden="true">·</span>
                              <span className="bank-meta-text">{diffLabel}</span>
                              <span className="bank-meta-dot" aria-hidden="true">·</span>
                              <span className="bank-meta-text">{countWords(item.paragraph)} words</span>
                            </div>
                            <div className="bank-clean-prompt">
                              <strong>{item.title}</strong>
                            </div>
                            <div className="muted-copy" style={{ fontSize: '0.82rem', marginTop: '2px' }}>
                              {item.paragraph}
                            </div>
                          </td>
                          <td className="bank-clean-actions">
                            <button
                              type="button"
                              className="topic-clean-btn bank-btn-danger"
                              onClick={() => setDeleteSpeakingTarget(item)}
                            >
                              Remove Paragraph
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredLifeSkillBankItems.map((item) => {
                      const diffLabel =
                        item.difficulty === 'easy'
                          ? 'Foundational'
                          : item.difficulty === 'medium'
                            ? 'Independent'
                            : 'Proficient';
                      return (
                        <tr key={item.id} className="bank-clean-row">
                          <td className="bank-clean-main">
                            <div className="bank-clean-meta">
                              <span className={`status-tag ${item.source === 'clsl' ? 'status-tag-neutral' : 'status-tag-passed'}`} style={{ fontSize: '0.7rem' }}>
                                {item.authorLabel}
                              </span>
                              <span className="bank-skill-chip">
                                <LifeSkillsIcon size={12} />
                                <span>{item.categoryLabel}</span>
                              </span>
                              <span className="bank-meta-text">{item.sectionLabel}</span>
                              <span className="bank-meta-dot" aria-hidden="true">·</span>
                              <span className="bank-meta-text">{diffLabel}</span>
                            </div>
                            <div className="bank-clean-prompt">
                              <strong>{item.prompt}</strong>
                            </div>
                            <div className="muted-copy" style={{ fontSize: '0.82rem', marginTop: '2px' }}>
                              {item.scenario}
                            </div>
                          </td>
                          <td className="bank-clean-actions">
                            {item.isBuiltIn ? (
                              <span className="status-tag status-tag-neutral" style={{ fontSize: '0.72rem' }}>
                                Built-in
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="topic-clean-btn bank-btn-danger"
                                onClick={() => {
                                  removeCustomLifeSkillsQuestion(item.id);
                                  setLsRefreshKey((k) => k + 1);
                                }}
                              >
                                Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {(skillFilter === 'all' || skillFilter === 'writing') &&
              (filteredWritingSubmissions.length > 0 || skillFilter === 'writing') && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <h3>Student Writing Submissions ({filteredWritingSubmissions.length})</h3>
                {filteredWritingSubmissions.length === 0 ? (
                  <div className="empty-state-box">
                    <h4>No Student Writing Submissions Yet</h4>
                    <p className="muted-copy">
                      Student responses and word counts will appear here once submitted.
                    </p>
                  </div>
                ) : (
                  filteredWritingSubmissions.map((sub) => {
                    const draftFb = writingReviewDrafts[sub.id] ?? sub.teacherFeedback ?? '';
                    return (
                      <article
                        key={sub.id}
                        style={{
                          padding: '16px',
                          borderRadius: 'var(--radius-tile)',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-card-hover)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: '8px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <strong>{sub.topic}</strong>
                            <div className="muted-copy" style={{ fontSize: '0.8rem' }}>
                              {sub.studentName} ({sub.studentId || 'Student'}) ·{' '}
                              {formatDurationLabel(sub.timeSpentMs)} ·{' '}
                              {new Date(sub.submittedAt).toLocaleString()}
                            </div>
                          </div>
                          <span className="status-tag status-tag-passed">
                            {sub.wordCount} words ({sub.minWords}-{sub.maxWords})
                          </span>
                        </div>
                        {sub.authorship && (
                          <div className="row-wrap">
                            <span
                              className={`status-tag ${sub.authorship.flagged ? 'status-tag-blocked' : 'status-tag-passed'}`}
                            >
                              {sub.authorship.flagged ? 'Integrity Flagged' : 'Original Typing Verified'}
                            </span>
                            <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                              {sub.authorship.summary}
                            </span>
                          </div>
                        )}
                        <p
                          style={{
                            fontSize: '0.88rem',
                            color: 'var(--text-primary)',
                            whiteSpace: 'pre-wrap',
                            background: 'var(--bg-pill)',
                            padding: '10px 12px',
                            borderRadius: 'var(--radius-control)',
                          }}
                        >
                          {sub.responseText}
                        </p>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <label className="visually-hidden" htmlFor={`writing-fb-${sub.id}`}>
                            Feedback for {sub.studentName} on {sub.topic}
                          </label>
                          <input
                            id={`writing-fb-${sub.id}`}
                            type="text"
                            className="field-control"
                            style={{ flex: '1 1 220px' }}
                            value={draftFb}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setWritingReviewDrafts((prev) => ({ ...prev, [sub.id]: nextVal }));
                              if (writingReviewNotice[sub.id]) {
                                setWritingReviewNotice((prev) => {
                                  const copy = { ...prev };
                                  delete copy[sub.id];
                                  return copy;
                                });
                              }
                            }}
                            placeholder="Add teacher feedback on structure, grammar, or vocabulary..."
                          />
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              const trimmed = draftFb.trim();
                              if (!trimmed) {
                                setWritingReviewNotice((prev) => ({
                                  ...prev,
                                  [sub.id]: { ok: false, text: 'Enter feedback before saving.' },
                                }));
                                return;
                              }
                              onReviewWritingSubmission(sub.id, trimmed);
                              setWritingReviewNotice((prev) => ({
                                ...prev,
                                [sub.id]: { ok: true, text: 'Feedback saved for student.' },
                              }));
                            }}
                          >
                            Save Feedback
                          </button>
                        </div>
                        {writingReviewNotice[sub.id] ? (
                          <p
                            role="status"
                            className={
                              writingReviewNotice[sub.id].ok ? 'alert-inline-pass' : 'alert-inline-error'
                            }
                            style={{ fontSize: '0.82rem' }}
                          >
                            {writingReviewNotice[sub.id].text}
                          </p>
                        ) : (
                          sub.reviewedAt && (
                            <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                              Reviewed {new Date(sub.reviewedAt).toLocaleString()}
                            </span>
                          )
                        )}
                      </article>
                    );
                  })
                )}
              </section>
            )}

            {(skillFilter === 'all' || skillFilter === 'speaking') &&
              (filteredSpeakingAttempts.length > 0 || skillFilter === 'speaking') && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <h3>Student Speaking Practice Logs ({filteredSpeakingAttempts.length})</h3>
                {filteredSpeakingAttempts.length === 0 ? (
                  <div className="empty-state-box">
                    <h4>No Speaking Sessions Recorded Yet</h4>
                    <p className="muted-copy">
                      Student read-aloud logs, pace, and spoken transcripts appear here.
                    </p>
                  </div>
                ) : (
                  filteredSpeakingAttempts.map((att) => {
                    const draftFb = speakingReviewDrafts[att.id] ?? att.teacherFeedback ?? '';
                    return (
                      <article
                        key={att.id}
                        style={{
                          padding: '16px',
                          borderRadius: 'var(--radius-tile)',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-card-hover)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: '8px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <strong>{att.title}</strong>
                            <div className="muted-copy" style={{ fontSize: '0.8rem' }}>
                              {att.studentName} ({att.studentId || 'Student'}) ·{' '}
                              {formatDurationLabel(att.durationMs)}
                              {att.wordsPerMinute !== null ? ` · ${att.wordsPerMinute} WPM` : ''} ·{' '}
                              {new Date(att.submittedAt).toLocaleString()}
                            </div>
                          </div>
                          <span
                            className={`status-tag ${
                              att.accuracyPercent === null
                                ? 'status-tag-neutral'
                                : att.accuracyPercent >= 60
                                  ? 'status-tag-passed'
                                  : 'status-tag-blocked'
                            }`}
                          >
                            {att.accuracyPercent !== null
                              ? `${att.accuracyPercent}% Match (${att.matchedWordCount}/${att.targetWordCount})`
                              : 'Timed Read-Aloud'}
                          </span>
                        </div>
                        {att.authorship && (
                          <div className="row-wrap">
                            <span
                              className={`status-tag ${att.authorship.flagged ? 'status-tag-blocked' : 'status-tag-passed'}`}
                            >
                              {att.authorship.flagged ? 'Integrity Flagged' : 'Transcript Verified'}
                            </span>
                            <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                              {att.authorship.summary}
                            </span>
                          </div>
                        )}
                        {att.spokenTranscript && (
                          <p
                            style={{
                              fontSize: '0.86rem',
                              color: 'var(--text-primary)',
                              background: 'var(--bg-pill)',
                              padding: '10px 12px',
                              borderRadius: 'var(--radius-control)',
                            }}
                          >
                            <strong>Spoken transcript:</strong> {att.spokenTranscript}
                          </p>
                        )}
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <label className="visually-hidden" htmlFor={`speaking-fb-${att.id}`}>
                            Feedback for {att.studentName} on {att.title}
                          </label>
                          <input
                            id={`speaking-fb-${att.id}`}
                            type="text"
                            className="field-control"
                            style={{ flex: '1 1 220px' }}
                            value={draftFb}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setSpeakingReviewDrafts((prev) => ({ ...prev, [att.id]: nextVal }));
                              if (speakingReviewNotice[att.id]) {
                                setSpeakingReviewNotice((prev) => {
                                  const copy = { ...prev };
                                  delete copy[att.id];
                                  return copy;
                                });
                              }
                            }}
                            placeholder="Add teacher feedback on pronunciation, pacing, or clarity..."
                          />
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              const trimmed = draftFb.trim();
                              if (!trimmed) {
                                setSpeakingReviewNotice((prev) => ({
                                  ...prev,
                                  [att.id]: { ok: false, text: 'Enter feedback before saving.' },
                                }));
                                return;
                              }
                              onReviewSpeakingAttempt(att.id, trimmed);
                              setSpeakingReviewNotice((prev) => ({
                                ...prev,
                                [att.id]: { ok: true, text: 'Feedback saved for student.' },
                              }));
                            }}
                          >
                            Save Feedback
                          </button>
                        </div>
                        {speakingReviewNotice[att.id] ? (
                          <p
                            role="status"
                            className={
                              speakingReviewNotice[att.id].ok ? 'alert-inline-pass' : 'alert-inline-error'
                            }
                            style={{ fontSize: '0.82rem' }}
                          >
                            {speakingReviewNotice[att.id].text}
                          </p>
                        ) : (
                          att.reviewedAt && (
                            <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                              Reviewed {new Date(att.reviewedAt).toLocaleString()}
                            </span>
                          )
                        )}
                      </article>
                    );
                  })
                )}
              </section>
            )}
          </div>
        )}

        {activeTab === 'students' && (
          <div className="bento-card scroll-reveal stack-md">
            <TeacherStudentReportsPanel
              state={state}
              session={session}
              avatarsByAccessId={avatarsByAccessId}
              searchQuery={searchQuery}
              onSendTeacherMessage={onSendTeacherMessage}
              onSendTeacherAnnouncement={onSendTeacherAnnouncement}
              onRemoveTeacherMessage={onRemoveTeacherMessage}
              onResetStudentPassword={onResetStudentPassword}
            />
          </div>
        )}

        {activeTab === 'leaderboard' && (
          <LeaderboardView
            state={state}
            teacherId={currentTeacherId}
            avatarsByAccessId={avatarsByAccessId}
            searchQuery={searchQuery}
            onBackToHome={() => onChangeTab('home')}
          />
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove teacher assignment?"
        confirmLabel="Remove Assignment"
        cancelLabel="Keep Assignment"
        confirmTone="mistake"
        onConfirm={() => {
          if (deleteTarget) onDeleteAssignment(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      >
        <p className="muted-copy">
          Are you sure you want to remove <strong>{deleteTarget?.title}</strong>? Past mistake records remain saved in the Mistake Vault.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(deleteQuestionTarget)}
        title="Delete teacher question from bank?"
        confirmLabel="Delete Question"
        cancelLabel="Keep Question"
        confirmTone="mistake"
        onConfirm={() => {
          if (deleteQuestionTarget) onDeleteQuestion(deleteQuestionTarget.id);
          setDeleteQuestionTarget(null);
        }}
        onCancel={() => setDeleteQuestionTarget(null)}
      >
        <p className="muted-copy">
          Remove "{deleteQuestionTarget?.prompt.slice(0, 90)}" from the question bank? Existing past mistake records stay preserved.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(deleteWritingTarget)}
        title="Remove writing topic?"
        confirmLabel="Remove Topic"
        cancelLabel="Keep Topic"
        confirmTone="mistake"
        onConfirm={() => {
          if (deleteWritingTarget) onRemoveWritingPrompt(deleteWritingTarget.id);
          setDeleteWritingTarget(null);
        }}
        onCancel={() => setDeleteWritingTarget(null)}
      >
        <p className="muted-copy">
          Remove <strong>{deleteWritingTarget?.topic}</strong> from assigned writing topics? Existing student submissions stay preserved.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(deleteSpeakingTarget)}
        title="Remove speaking paragraph?"
        confirmLabel="Remove Paragraph"
        cancelLabel="Keep Paragraph"
        confirmTone="mistake"
        onConfirm={() => {
          if (deleteSpeakingTarget) onRemoveSpeakingParagraph(deleteSpeakingTarget.id);
          setDeleteSpeakingTarget(null);
        }}
        onCancel={() => setDeleteSpeakingTarget(null)}
      >
        <p className="muted-copy">
          Remove <strong>{deleteSpeakingTarget?.title}</strong> from speaking practice? Existing student practice logs stay preserved.
        </p>
      </ConfirmDialog>
    </div>
  );
}
