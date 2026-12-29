import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_TEACHER_ID,
  getIndividualStudents,
  getStudentsForTeacher,
  normalizeAccessId,
} from '../domain/accessIds';
import {
  scopeStateForStudent,
  type SendTeacherAnnouncementPayload,
  type SendTeacherMessagePayload,
} from '../domain/actions';
import {
  buildStudentPerformanceWorkbook,
  downloadExcelWorkbook,
  formatStudentPerformanceSummaryText,
  type StudentExcelExportRow,
} from '../domain/excelExport';
import {
  ALL_SKILLS,
  computeAllSkillCards,
  computeAssignmentStatuses,
  computeSkillDetailAnalytics,
  computeSpeakingAnalytics,
  computeWritingAnalytics,
  difficultyDisplayLabel,
  difficultyToLevelNumber,
  SKILL_META,
} from '../domain/levels';
import {
  loadTeacherCrIds,
  MAX_CRS_PER_TEACHER,
  toggleTeacherCr,
} from '../domain/crRegistry';
import {
  computeLiveBattleTimeTotals,
  isTimeOnlyArenaRecord,
} from '../domain/liveBattleStorage';
import {
  getSkillSections,
  getSpeakingSection,
  getWritingSection,
  hasStructuredSections,
  resolveCanonicalSection,
} from '../domain/skillSections';
import { playSound } from '../domain/soundFx';
import {
  formatDueDateLabel,
  formatDurationLabel,
  formatLiveStartLabel,
  formatTimerClock,
  getLiveAssignmentWindow,
  isDueDateOverdue,
} from '../domain/time';
import type {
  ActiveSkill,
  AllSkill,
  Difficulty,
  LanguaLabState,
  QuestionAttemptDetail,
  TeacherMessageKind,
  UserSession,
} from '../types/domain';
import {
  computeLifeSkillCategorySummary,
  computeLifeSkillsCompletionPercent,
  getLifeSkillSectionsByCategory,
  LIFE_SKILL_CATEGORIES,
  loadLifeSkillsProgress,
  type LifeSkillCategoryId,
} from '../data/lifeSkills';
import { ArrowLeftIcon, AssessmentsIcon, BattleIcon, LifeSkillCategoryIcon, SkillIcon } from './Icons';
import { SpeakingAudioPlayer } from './SpeakingAudioPlayer';
import { WritingEvaluationReport } from './WritingEvaluationReport';

export interface TeacherStudentReportsPanelProps {
  state: LanguaLabState;
  session: UserSession;
  scope?: 'teacher' | 'individual';
  hideHeaderTitle?: boolean;
  avatarsByAccessId?: Record<string, string>;
  searchQuery: string;
  onSendTeacherMessage: (payload: SendTeacherMessagePayload) => void;
  onSendTeacherAnnouncement: (payload: SendTeacherAnnouncementPayload) => number;
  onRemoveTeacherMessage: (messageId: string) => void;
  onResetStudentPassword?: (
    studentId: string,
    newPassword: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onUpdateStudentLabel?: (
    studentId: string,
    newLabel: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onRevokeStudent?: (
    studentId: string,
  ) => void | { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

type RosterSortOption = 'id' | 'id-desc' | 'name' | 'mistakes' | 'accuracy';
const ROSTER_PAGE_SIZES = [15, 20, 50, 100] as const;

type DetailSection =
  | 'overview'
  | AllSkill
  | `life:${LifeSkillCategoryId}`
  | 'assignments'
  | 'live-battle';
type QuestionStatusFilter = 'all' | 'correct' | 'wrong' | 'pending' | 'cleared';

const QUESTION_STATUS_LABELS: Record<QuestionStatusFilter, string> = {
  all: 'All Questions',
  correct: 'Correct',
  wrong: 'Wrong',
  pending: 'Pending Mistakes',
  cleared: 'Cleared Mistakes',
};

function matchesQuestionStatusFilter(
  detail: QuestionAttemptDetail,
  mistakeStatus: 'unresolved' | 'cleared' | undefined,
  filter: QuestionStatusFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'correct') return detail.isCorrect;
  if (filter === 'wrong') return !detail.isCorrect;
  if (filter === 'pending') return !detail.isCorrect && mistakeStatus === 'unresolved';
  return !detail.isCorrect && mistakeStatus === 'cleared';
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const SKILL_DISPLAY_LABELS: Record<AllSkill, string> = {
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  listening: 'Listening',
  reading: 'Reading',
  writing: 'Writing',
  speaking: 'Speaking',
};

const DIFFICULTY_STAGE_LABELS = {
  easy: 'Level 1 · Foundational',
  medium: 'Level 2 · Independent',
  hard: 'Level 3 · Proficient',
} as const;

function formatQuestionLevelLabel(difficulty: Difficulty): string {
  const num = difficultyToLevelNumber(difficulty);
  return `Level ${num} (${difficultyDisplayLabel(difficulty)})`;
}

function scopeStrictlyForStudent(
  state: LanguaLabState,
  studentId: string,
): LanguaLabState {
  const normId = normalizeAccessId(studentId);
  const scoped = scopeStateForStudent(state, normId);
  return {
    ...scoped,
    attempts: state.attempts.filter(
      (a) => Boolean(a.studentId) && normalizeAccessId(a.studentId!) === normId,
    ),
    mistakes: state.mistakes.filter(
      (m) => Boolean(m.studentId) && normalizeAccessId(m.studentId!) === normId,
    ),
    writingSubmissions: (state.writingSubmissions ?? []).filter(
      (w) => Boolean(w.studentId) && normalizeAccessId(w.studentId!) === normId,
    ),
    speakingAttempts: (state.speakingAttempts ?? []).filter(
      (s) => Boolean(s.studentId) && normalizeAccessId(s.studentId!) === normId,
    ),
  };
}

export function TeacherStudentReportsPanel({
  state,
  session,
  scope = 'teacher',
  hideHeaderTitle = false,
  avatarsByAccessId,
  searchQuery,
  onSendTeacherMessage,
  onSendTeacherAnnouncement,
  onRemoveTeacherMessage,
  onResetStudentPassword,
  onUpdateStudentLabel,
  onRevokeStudent,
}: TeacherStudentReportsPanelProps) {
  const isIndividualScope = scope === 'individual';
  const teacherId = session.accessId ?? DEMO_TEACHER_ID;
  const normTeacherId = normalizeAccessId(teacherId);

  const assignedStudentList = useMemo(
    () =>
      isIndividualScope
        ? getIndividualStudents(state.accessIds)
        : getStudentsForTeacher(state.accessIds, teacherId),
    [isIndividualScope, state.accessIds, teacherId],
  );
  const assignedIdSet = useMemo(
    () => new Set(assignedStudentList.map((s) => normalizeAccessId(s.id))),
    [assignedStudentList],
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [activeDetailSection, setActiveDetailSection] = useState<DetailSection>('overview');
  const [selectedLifeSectionId, setSelectedLifeSectionId] = useState<string | null>(null);
  const [questionLevelFilter, setQuestionLevelFilter] = useState<'all' | '1' | '2' | '3'>('all');
  const [questionStatusFilter, setQuestionStatusFilter] = useState<QuestionStatusFilter>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [studentIdFilter, setStudentIdFilter] = useState<string>('');
  const [rosterFilter, setRosterFilter] = useState<'all' | 'active' | 'cr' | 'attention'>('all');
  const [rosterSort, setRosterSort] = useState<RosterSortOption>('id');
  const [rosterPageSize, setRosterPageSize] = useState<number>(20);
  const [rosterPage, setRosterPage] = useState<number>(1);
  const [renameStudentId, setRenameStudentId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [renameBusyId, setRenameBusyId] = useState<string | null>(null);
  const [revokeBusyId, setRevokeBusyId] = useState<string | null>(null);
  const [rosterNotice, setRosterNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [crIds, setCrIds] = useState<string[]>(() => loadTeacherCrIds(normTeacherId));
  const [crNotice, setCrNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [activeComposerStudentId, setActiveComposerStudentId] = useState<string | null>(null);
  const [composerKind, setComposerKind] = useState<TeacherMessageKind>('remark');
  const [composerDraft, setComposerDraft] = useState<string>('');
  const [composerNotice, setComposerNotice] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [announcementDraft, setAnnouncementDraft] = useState('');
  const [announcementNotice, setAnnouncementNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [resetOpenStudentId, setResetOpenStudentId] = useState<string | null>(null);
  const [resetPwDraft, setResetPwDraft] = useState('');
  const [resetPwBusy, setResetPwBusy] = useState(false);
  const [resetPwNotice, setResetPwNotice] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});
  const selectedStudentIdRef = useRef<string | null>(null);
  selectedStudentIdRef.current = selectedStudentId;

  useEffect(() => {
    setSelectedStudentId(null);
    setActiveDetailSection('overview');
    setSelectedLifeSectionId(null);
    setQuestionLevelFilter('all');
    setQuestionStatusFilter('all');
    setSectionFilter('all');
    setCrIds(loadTeacherCrIds(normTeacherId));
    setCrNotice(null);
    setActiveComposerStudentId(null);
    setComposerDraft('');
    setAnnouncementOpen(false);
    setAnnouncementDraft('');
    setAnnouncementNotice(null);
    setResetOpenStudentId(null);
    setResetPwDraft('');
    setResetPwBusy(false);
    setResetPwNotice({});
  }, [normTeacherId]);

  const studentRoster = useMemo(() => {
    const map = new Map<string, { studentId: string; displayName: string }>();

    for (const cred of assignedStudentList) {
      const norm = normalizeAccessId(cred.id);
      map.set(norm, {
        studentId: norm,
        displayName: cred.label,
      });
    }

    for (const attempt of state.attempts) {
      if (!attempt.studentId) continue;
      const norm = normalizeAccessId(attempt.studentId);
      if (!assignedIdSet.has(norm)) continue;
      const existing = map.get(norm);
      map.set(norm, {
        studentId: norm,
        displayName: existing?.displayName || attempt.studentName || norm,
      });
    }

    return Array.from(map.values());
  }, [assignedStudentList, assignedIdSet, state.attempts]);

  const studentSummaries: StudentExcelExportRow[] = useMemo(() => {
    const messages = state.teacherMessages ?? [];
    const blockedMap = state.integrityBlockedByStudent ?? {};
    const focusMap = state.focusLossByStudent ?? {};

    return studentRoster.map((student) => {
      const attempts = state.attempts
        .filter((a) => a.studentId && normalizeAccessId(a.studentId) === student.studentId)
        .slice()
        .reverse();

      let totalQuestions = 0;
      let totalCorrect = 0;
      let totalDurationMs = 0;
      let timedQuestionSumMs = 0;
      let timedQuestionCount = 0;

      for (const att of attempts) {
        totalQuestions += att.totalQuestions;
        totalCorrect += att.correctCount;
        totalDurationMs += att.totalDurationMs ?? 0;
        if (att.questionDetails && att.questionDetails.length > 0) {
          for (const qd of att.questionDetails) {
            timedQuestionSumMs += qd.timeSpentMs;
            timedQuestionCount += 1;
          }
        }
      }

      const studentMistakes = state.mistakes.filter(
        (m) => m.studentId && normalizeAccessId(m.studentId) === student.studentId,
      );
      const unresolvedMistakes = studentMistakes.filter((m) => m.status === 'unresolved').length;
      const clearedMistakes = studentMistakes.filter((m) => m.status === 'cleared').length;

      const studentMessages = messages.filter(
        (m) => normalizeAccessId(m.studentId) === student.studentId,
      );

      const accuracyPercent =
        totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : null;
      const avgQuestionMs =
        timedQuestionCount > 0
          ? Math.round(timedQuestionSumMs / timedQuestionCount)
          : totalQuestions > 0 && totalDurationMs > 0
            ? Math.round(totalDurationMs / totalQuestions)
            : null;

      const studentScoped = scopeStrictlyForStudent(state, student.studentId);
      const skillLevels = computeAllSkillCards(studentScoped);
      const flaggedExpressiveCount =
        (studentScoped.writingSubmissions ?? []).filter((w) => w.authorship?.flagged).length +
        (studentScoped.speakingAttempts ?? []).filter((s) => s.authorship?.flagged).length;

      return {
        studentId: student.studentId,
        displayName: student.displayName,
        attempts,
        totalQuestions,
        totalCorrect,
        accuracyPercent,
        totalDurationMs,
        avgQuestionMs,
        unresolvedMistakes,
        clearedMistakes,
        integrityBlockedCount: blockedMap[student.studentId] ?? 0,
        focusLossCount: focusMap[student.studentId] ?? 0,
        flaggedExpressiveCount,
        skillLevels,
        messages: studentMessages,
      };
    });
  }, [
    studentRoster,
    state,
    state.attempts,
    state.mistakes,
    state.teacherMessages,
    state.integrityBlockedByStudent,
    state.focusLossByStudent,
  ]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const normalizedIdFilter = studentIdFilter.trim().toLowerCase();

  const filteredSummaries = useMemo(() => {
    const filtered = studentSummaries.filter((s) => {
      if (normalizedIdFilter) {
        const idMatch =
          s.studentId.toLowerCase().includes(normalizedIdFilter) ||
          s.displayName.toLowerCase().includes(normalizedIdFilter);
        if (!idMatch) return false;
      }
      if (normalizedQuery) {
        const attemptText = s.attempts
          .map((a) => {
            const detailText = (a.questionDetails ?? [])
              .map((d) => `${d.skill} ${d.topic} ${d.prompt}`)
              .join(' ');
            return `${a.assignmentTitle} ${detailText}`;
          })
          .join(' ');
        const writingText = (state.writingSubmissions ?? [])
          .filter((w) => w.studentId && normalizeAccessId(w.studentId) === s.studentId)
          .map((w) => `${w.topic} ${w.responseText}`)
          .join(' ');
        const speakingText = (state.speakingAttempts ?? [])
          .filter((sp) => sp.studentId && normalizeAccessId(sp.studentId) === s.studentId)
          .map((sp) => `${sp.title} ${sp.topic} ${sp.spokenTranscript}`)
          .join(' ');
        const haystack = `${s.studentId} ${s.displayName} ${attemptText} ${writingText} ${speakingText}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      if (rosterFilter === 'active' && s.attempts.length === 0) return false;
      if (rosterFilter === 'cr' && !crIds.includes(normalizeAccessId(s.studentId))) return false;
      if (rosterFilter === 'attention' && s.unresolvedMistakes === 0) return false;
      return true;
    });
    return filtered.slice().sort((a, b) => {
      if (rosterSort === 'name') {
        const byName = a.displayName.localeCompare(b.displayName, undefined, {
          numeric: true,
          sensitivity: 'base',
        });
        if (byName !== 0) return byName;
      }
      if (rosterSort === 'mistakes') {
        const diff = b.unresolvedMistakes - a.unresolvedMistakes;
        if (diff !== 0) return diff;
      }
      if (rosterSort === 'accuracy') {
        const diff = (b.accuracyPercent ?? -1) - (a.accuracyPercent ?? -1);
        if (diff !== 0) return diff;
      }
      const byId = a.studentId.localeCompare(b.studentId, undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      return rosterSort === 'id-desc' ? -byId : byId;
    });
  }, [
    studentSummaries,
    normalizedIdFilter,
    normalizedQuery,
    rosterFilter,
    rosterSort,
    crIds,
    state.writingSubmissions,
    state.speakingAttempts,
  ]);

  useEffect(() => {
    setRosterPage(1);
  }, [normalizedIdFilter, normalizedQuery, rosterFilter, rosterSort, rosterPageSize, normTeacherId]);

  const rosterTotalPages = Math.max(1, Math.ceil(filteredSummaries.length / rosterPageSize));
  const safeRosterPage = Math.min(Math.max(1, rosterPage), rosterTotalPages);
  const rosterStartIdx = (safeRosterPage - 1) * rosterPageSize;
  const paginatedSummaries = filteredSummaries.slice(
    rosterStartIdx,
    rosterStartIdx + rosterPageSize,
  );
  const rosterActiveCount = useMemo(
    () => studentSummaries.filter((s) => s.attempts.length > 0).length,
    [studentSummaries],
  );
  const rosterAttentionCount = useMemo(
    () => studentSummaries.filter((s) => s.unresolvedMistakes > 0).length,
    [studentSummaries],
  );

  const selectedStudent = useMemo(
    () =>
      selectedStudentId
        ? studentSummaries.find((s) => s.studentId === selectedStudentId) ?? null
        : null,
    [studentSummaries, selectedStudentId],
  );

  const selectedStudentScoped = useMemo(
    () => (selectedStudent ? scopeStrictlyForStudent(state, selectedStudent.studentId) : null),
    [state, selectedStudent],
  );

  const teacherAssignments = useMemo(
    () =>
      state.assignments.filter((a) => {
        if (a.createdBy !== 'teacher') return false;
        if (a.teacherId) {
          return normalizeAccessId(a.teacherId) === normTeacherId;
        }
        return true;
      }),
    [state.assignments, normTeacherId],
  );

  const hasLiveDetailAssignments = useMemo(
    () =>
      Boolean(selectedStudentId) &&
      activeDetailSection === 'assignments' &&
      teacherAssignments.some((a) => Boolean(a.liveSchedule)),
    [selectedStudentId, activeDetailSection, teacherAssignments],
  );
  const [liveNowMs, setLiveNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!hasLiveDetailAssignments) return;
    setLiveNowMs(Date.now());
    const id = window.setInterval(() => setLiveNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasLiveDetailAssignments]);

  const selectedAssignmentStatuses = useMemo(() => {
    if (!selectedStudent || !selectedStudentScoped) return new Map();
    return computeAssignmentStatuses(
      teacherAssignments,
      selectedStudentScoped.attempts,
      selectedStudentScoped.mistakes,
    );
  }, [teacherAssignments, selectedStudent, selectedStudentScoped]);

  const handleSelectStudent = (studentId: string, options?: { openResetPassword?: boolean }) => {
    playSound('click');
    setSelectedStudentId(studentId);
    setActiveDetailSection('overview');
    setSelectedLifeSectionId(null);
    setQuestionLevelFilter('all');
    setQuestionStatusFilter('all');
    setSectionFilter('all');
    setCrIds(loadTeacherCrIds(normTeacherId));
    setCrNotice(null);
    setActiveComposerStudentId(null);
    setComposerDraft('');
    setComposerNotice({});
    setResetOpenStudentId(options?.openResetPassword ? studentId : null);
    setResetPwDraft('');
    setResetPwBusy(false);
    setResetPwNotice({});
    setExportNotice(null);
  };

  const handleBackToRoster = () => {
    playSound('click');
    setSelectedStudentId(null);
    setActiveDetailSection('overview');
    setSelectedLifeSectionId(null);
    setQuestionLevelFilter('all');
    setQuestionStatusFilter('all');
    setSectionFilter('all');
    setCrIds(loadTeacherCrIds(normTeacherId));
    setCrNotice(null);
    setActiveComposerStudentId(null);
    setComposerDraft('');
    setComposerNotice({});
    setResetOpenStudentId(null);
    setResetPwDraft('');
    setResetPwBusy(false);
    setResetPwNotice({});
    setExportNotice(null);
  };

  const handleToggleResetPassword = (studentId: string) => {
    if (resetPwBusy) return;
    playSound('click');
    setResetPwNotice((prev) => {
      if (!prev[studentId]) return prev;
      const next = { ...prev };
      delete next[studentId];
      return next;
    });
    if (resetOpenStudentId === studentId) {
      setResetOpenStudentId(null);
      setResetPwDraft('');
      return;
    }
    setActiveComposerStudentId(null);
    setResetOpenStudentId(studentId);
    setResetPwDraft('');
  };

  const handleSubmitResetPassword = async (
    event: React.FormEvent,
    student: StudentExcelExportRow,
  ) => {
    event.preventDefault();
    if (!onResetStudentPassword || resetPwBusy) return;
    const normTarget = normalizeAccessId(student.studentId);
    if (!assignedIdSet.has(normTarget) || normTarget === normTeacherId) {
      playSound('error');
      setResetPwNotice((prev) => ({
        ...prev,
        [normTarget]: {
          ok: false,
          text: 'You can only reset passwords for students assigned to you.',
        },
      }));
      return;
    }
    if (resetPwDraft.trim().length < 6) {
      playSound('error');
      setResetPwNotice((prev) => ({
        ...prev,
        [normTarget]: {
          ok: false,
          text: 'Password must be at least 6 characters (non-whitespace).',
        },
      }));
      return;
    }

    setResetPwBusy(true);
    try {
      const res = await onResetStudentPassword(normTarget, resetPwDraft);
      if (selectedStudentIdRef.current !== normTarget) return;
      if (!res.ok) {
        playSound('error');
        setResetPwNotice((prev) => ({
          ...prev,
          [normTarget]: {
            ok: false,
            text: res.error ?? `Could not reset password for ${normTarget}.`,
          },
        }));
        return;
      }
      playSound('success');
      setResetPwDraft('');
      setResetOpenStudentId(null);
      setResetPwNotice((prev) => ({
        ...prev,
        [normTarget]: {
          ok: true,
          text: `Password updated for ${student.displayName} (${normTarget}).`,
        },
      }));
    } catch {
      if (selectedStudentIdRef.current !== normTarget) return;
      playSound('error');
      setResetPwNotice((prev) => ({
        ...prev,
        [normTarget]: {
          ok: false,
          text: `Could not reset password for ${normTarget}. Check your connection and retry.`,
        },
      }));
    } finally {
      if (selectedStudentIdRef.current === normTarget) {
        setResetPwBusy(false);
      }
    }
  };

  const handleDownloadExcelForStudents = (
    rows: readonly StudentExcelExportRow[],
    filename: string,
    description: string,
  ) => {
    if (rows.length === 0) {
      playSound('error');
      setExportNotice('No matching students to export.');
      return;
    }
    const bytes = buildStudentPerformanceWorkbook(rows);
    downloadExcelWorkbook(filename, bytes);
    playSound('success');
    setExportNotice(`Downloaded Excel report (${filename}) for ${description}.`);
  };

  const handleOpenComposer = (studentId: string) => {
    playSound('click');
    setComposerNotice((prev) => {
      if (!prev[studentId]) return prev;
      const next = { ...prev };
      delete next[studentId];
      return next;
    });
    if (activeComposerStudentId === studentId) {
      setActiveComposerStudentId(null);
      setComposerDraft('');
      return;
    }
    setActiveComposerStudentId(studentId);
    setComposerKind('remark');
    setComposerDraft('');
  };

  const handleSubmitStudentMessage = (
    event: React.FormEvent,
    student: StudentExcelExportRow,
  ) => {
    event.preventDefault();
    const clean = composerDraft.trim();
    if (!clean) {
      playSound('error');
      setComposerNotice((prev) => ({
        ...prev,
        [student.studentId]: {
          ok: false,
          text: 'Enter a remark or warning message before sending.',
        },
      }));
      return;
    }

    onSendTeacherMessage({
      studentId: student.studentId,
      studentName: student.displayName,
      teacherId,
      teacherName: session.displayName,
      kind: composerKind,
      message: clean,
    });
    playSound('success');
    setComposerDraft('');
    setActiveComposerStudentId(null);
    setComposerNotice((prev) => ({
      ...prev,
      [student.studentId]: {
        ok: true,
        text: `${composerKind === 'warning' ? 'Warning' : 'Remark'} sent to ${student.displayName} (${student.studentId}).`,
      },
    }));
  };

  const writingPromptDifficultyMap = useMemo(() => {
    const map = new Map<string, Difficulty>();
    for (const p of state.writingPrompts ?? []) {
      map.set(p.id, p.difficulty ?? 'easy');
    }
    return map;
  }, [state.writingPrompts]);

  const speakingParagraphDifficultyMap = useMemo(() => {
    const map = new Map<string, Difficulty>();
    for (const p of state.speakingParagraphs ?? []) {
      map.set(p.id, p.difficulty ?? 'easy');
    }
    return map;
  }, [state.speakingParagraphs]);

  if (!selectedStudent || !selectedStudentScoped) {
    return (
      <div
        id="t-panel-students"
        role="region"
        aria-label={isIndividualScope ? 'Individual Students' : 'Assigned Students'}
        style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}
      >
        <div className="panel-card stack-sm" style={{ padding: '14px 16px' }}>
          <div className="section-header-row" style={{ marginBottom: 0 }}>
            {!hideHeaderTitle && (
              <div>
                <h2>{isIndividualScope ? 'Individual Students' : 'Assigned Students'}</h2>
                <p className="muted-copy">
                  {isIndividualScope
                    ? 'Independent learners (STU-00000-0-N) with no teacher. All progress, timings, mistakes, writing, speaking audio, and live battle time are shared directly with CLSL Admin.'
                    : 'Click a student to view their progress, performance, time taken, skill details, and assignments.'}
                </p>
              </div>
            )}

            <div className="admin-toolbar-row" style={{ width: hideHeaderTitle ? '100%' : undefined }}>
              <label className="visually-hidden" htmlFor="teacher-filter-student-id">
                Filter student ID or name
              </label>
              <input
                id="teacher-filter-student-id"
                type="search"
                className="field-control admin-search-input"
                value={studentIdFilter}
                onChange={(e) => {
                  setStudentIdFilter(e.target.value);
                  setRosterPage(1);
                }}
                placeholder={isIndividualScope ? 'Search ID or name (e.g., STU-00000-0-1)' : 'Filter ID or name (e.g., STU-00001-1-1)'}
              />

              <label className="filter-pill-wrap" htmlFor="roster-pagesize-select">
                <span className="filter-pill-prefix">Show:</span>
                <select
                  id="roster-pagesize-select"
                  className="filter-pill-select"
                  value={rosterPageSize}
                  onChange={(e) => {
                    setRosterPageSize(Number(e.target.value));
                    setRosterPage(1);
                  }}
                >
                  {ROSTER_PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size} / page
                    </option>
                  ))}
                </select>
              </label>

              {(studentIdFilter.trim() || rosterSort !== 'id' || rosterFilter !== 'all') && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    setStudentIdFilter('');
                    setRosterFilter('all');
                    setRosterSort('id');
                    setRosterPage(1);
                  }}
                >
                  Reset
                </button>
              )}

              <button
                type="button"
                className={`btn btn-sm ${announcementOpen ? 'btn-primary' : 'btn-secondary'}`}
                aria-expanded={announcementOpen}
                onClick={() => {
                  playSound('click');
                  setAnnouncementNotice(null);
                  setAnnouncementOpen((prev) => !prev);
                }}
              >
                {announcementOpen ? 'Close Announcement' : 'Send Announcement to All'}
              </button>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  handleDownloadExcelForStudents(
                    filteredSummaries,
                    `CLSL_All_Students_Report_${teacherId}.xlsx`,
                    `${filteredSummaries.length} student(s)`,
                  )
                }
              >
                Download All Reports (Excel)
              </button>
            </div>
          </div>
        </div>

        {announcementNotice && (
          <p
            role="status"
            className={announcementNotice.ok ? 'alert-inline-pass' : 'alert-inline-error'}
          >
            {announcementNotice.text}
          </p>
        )}

        {announcementOpen && (
          <form
            data-teacher-editor="true"
            onSubmit={(e) => {
              e.preventDefault();
              const clean = announcementDraft.trim();
              if (!clean) {
                playSound('error');
                setAnnouncementNotice({
                  ok: false,
                  text: 'Enter an announcement message before sending.',
                });
                return;
              }
              if (assignedStudentList.length === 0) {
                playSound('error');
                setAnnouncementNotice({
                  ok: false,
                  text: 'No assigned students found to receive this announcement.',
                });
                return;
              }
              const sentCount = onSendTeacherAnnouncement({
                teacherId,
                teacherName: session.displayName,
                message: clean,
              });
              playSound('success');
              setAnnouncementDraft('');
              setAnnouncementOpen(false);
              setAnnouncementNotice({
                ok: true,
                text: `Announcement sent to ${sentCount} assigned student(s).`,
              });
            }}
            style={{
              padding: '14px',
              borderRadius: 'var(--radius-tile)',
              border: '1px solid var(--border-control)',
              background: 'var(--bg-card-hover)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div className="field-group">
              <label htmlFor="teacher-announcement-body">
                Announcement for All Assigned Students ({assignedStudentList.length})
              </label>
              <textarea
                id="teacher-announcement-body"
                className="field-control"
                style={{ minBlockSize: '80px' }}
                value={announcementDraft}
                onChange={(e) => {
                  setAnnouncementNotice(null);
                  setAnnouncementDraft(e.target.value);
                }}
                placeholder="Write an announcement to send to every assigned student at once..."
              />
            </div>
            <div className="row-wrap">
              <button type="submit" className="btn btn-primary btn-sm">
                Send Announcement to All ({assignedStudentList.length})
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  setAnnouncementOpen(false);
                  setAnnouncementDraft('');
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {exportNotice && (
          <p role="status" className="alert-inline-pass">
            {exportNotice}
          </p>
        )}

        <section
          className="panel-card stack-sm"
          aria-labelledby="student-roster-heading"
          style={{ gap: '14px' }}
        >
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
              <h3 id="student-roster-heading" style={{ margin: 0 }}>
                Student List ({filteredSummaries.length}
                {filteredSummaries.length !== studentRoster.length ? ` of ${studentRoster.length}` : ''})
              </h3>
              {!isIndividualScope && (
                <span className="status-tag status-tag-neutral">
                  CRs: {crIds.length}/{MAX_CRS_PER_TEACHER}
                </span>
              )}
            </div>

            <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
              <div className="row-wrap" style={{ gap: '6px' }} role="group" aria-label="Filter students">
                {(
                  [
                    { id: 'all', label: `All (${studentSummaries.length})` },
                    { id: 'active', label: `Active (${rosterActiveCount})` },
                    ...(!isIndividualScope ? [{ id: 'cr', label: `CRs (${crIds.length})` }] : []),
                    { id: 'attention', label: `Needs Attention (${rosterAttentionCount})` },
                  ] as Array<{ id: 'all' | 'active' | 'cr' | 'attention'; label: string }>
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={rosterFilter === pill.id}
                    className={`btn btn-sm ${rosterFilter === pill.id ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      playSound('select');
                      setRosterFilter(pill.id);
                    }}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <label className="filter-pill-wrap" htmlFor="teacher-roster-sort">
                <span className="filter-pill-prefix">Sort:</span>
                <select
                  id="teacher-roster-sort"
                  className="filter-pill-select"
                  value={rosterSort}
                  onChange={(e) => setRosterSort(e.target.value as RosterSortOption)}
                >
                  <option value="id">ID (Low to High)</option>
                  <option value="id-desc">ID (High to Low)</option>
                  <option value="name">Name (A-Z)</option>
                  <option value="mistakes">Most Mistakes</option>
                  <option value="accuracy">Highest Accuracy</option>
                </select>
              </label>
            </div>
          </div>
          {rosterNotice && (
            <p role="status" className={rosterNotice.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
              {rosterNotice.text}
            </p>
          )}
          {crNotice && (
            <p role="status" className={crNotice.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
              {crNotice.text}
            </p>
          )}
          {filteredSummaries.length === 0 ? (
            <div className="empty-state-box">
              <h4>No Students Match Current Filter</h4>
              <p className="muted-copy">
                {studentIdFilter && normalizedQuery
                  ? 'Clear the Student ID filter or top search query to view assigned students.'
                  : studentIdFilter
                    ? 'Clear the Student ID filter to view assigned students.'
                    : 'Try switching the filter tab or clearing the search query.'}
              </p>
              {(studentIdFilter || rosterFilter !== 'all') && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setStudentIdFilter('');
                    setRosterFilter('all');
                    setRosterPage(1);
                  }}
                >
                  Clear Student Filter
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="assigned-students-roster-list">
                {paginatedSummaries.map((student) => {
                  const normSid = normalizeAccessId(student.studentId);
                  const isCr = !isIndividualScope && crIds.includes(normSid);
                  const canResetPw =
                    Boolean(onResetStudentPassword) &&
                    assignedIdSet.has(normSid) &&
                    normSid !== normTeacherId;
                  const canRename =
                    isIndividualScope &&
                    Boolean(onUpdateStudentLabel) &&
                    assignedIdSet.has(normSid);
                  const canRevoke =
                    isIndividualScope &&
                    Boolean(onRevokeStudent) &&
                    assignedIdSet.has(normSid) &&
                    normSid !== normTeacherId;
                  const isRenaming = renameStudentId === student.studentId;
                  const avatarUrl = avatarsByAccessId?.[normSid];
                  const parts = student.displayName.trim().split(/\s+/).filter(Boolean);
                  const initials =
                    parts.length === 0
                      ? 'ST'
                      : parts.length === 1
                        ? parts[0].slice(0, 2).toUpperCase()
                        : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
                  return (
                    <div key={student.studentId} className="assigned-student-roster-row">
                      <div className="assigned-student-roster-row-main">
                        <button
                          type="button"
                          className="assigned-student-roster-btn"
                          onClick={() => handleSelectStudent(student.studentId)}
                        >
                          <span className="assigned-student-main">
                            <span className="leaderboard-row-avatar" aria-hidden="true">
                              {avatarUrl ? (
                                <img src={avatarUrl} alt="" className="leaderboard-row-avatar-img" />
                              ) : (
                                initials
                              )}
                            </span>
                            <span className="assigned-student-identity">
                              <span className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
                                <span className="assigned-student-name">{student.displayName}</span>
                                {isCr && (
                                  <span className="status-tag status-tag-passed" style={{ fontSize: '0.68rem' }}>
                                    CR
                                  </span>
                                )}
                              </span>
                              <span className="assigned-student-id">{student.studentId}</span>
                            </span>
                          </span>

                          <span className="assigned-student-stats" aria-hidden="true">
                            <span
                              className={`status-tag ${
                                student.accuracyPercent !== null && student.accuracyPercent >= 80
                                  ? 'status-tag-passed'
                                  : student.accuracyPercent !== null && student.accuracyPercent < 50
                                    ? 'status-tag-blocked'
                                    : 'status-tag-neutral'
                              }`}
                            >
                              {student.accuracyPercent !== null ? `${student.accuracyPercent}%` : '--'}
                            </span>
                            <span className="status-tag status-tag-neutral">
                              {student.attempts.length} {student.attempts.length === 1 ? 'Attempt' : 'Attempts'}
                            </span>
                            {student.unresolvedMistakes > 0 && (
                              <span className="status-tag status-tag-blocked">
                                {student.unresolvedMistakes} Pending
                              </span>
                            )}
                          </span>

                          <span className="btn btn-secondary btn-sm assigned-student-view-cta" aria-hidden="true">
                            View Progress
                          </span>
                        </button>

                        <div className="assigned-student-actions">
                          {!isIndividualScope && (
                            <button
                              type="button"
                              className={`btn btn-sm ${isCr ? 'btn-primary' : 'btn-secondary'}`}
                              onClick={() => {
                                const res = toggleTeacherCr(normTeacherId, student.studentId);
                                setCrIds(res.crIds);
                                if (!res.ok) {
                                  playSound('error');
                                  setCrNotice({ ok: false, text: res.error });
                                } else {
                                  playSound('success');
                                  setCrNotice({
                                    ok: true,
                                    text: res.isNowCr
                                      ? `${student.displayName} assigned as Class Representative (CR).`
                                      : `${student.displayName} removed from Class Representative (CR).`,
                                  });
                                }
                              }}
                            >
                              {isCr ? 'Remove CR' : 'Make CR'}
                            </button>
                          )}
                          {canRename && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={renameBusyId !== null}
                              onClick={() => {
                                setRenameStudentId((prev) =>
                                  prev === student.studentId ? null : student.studentId,
                                );
                                setRenameDraft(student.displayName);
                              }}
                            >
                              Edit Name
                            </button>
                          )}
                          {canResetPw && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              title={`Reset password for ${student.displayName} (${student.studentId})`}
                              onClick={() =>
                                handleSelectStudent(student.studentId, { openResetPassword: true })
                              }
                            >
                              Reset Password
                            </button>
                          )}
                          {canRevoke && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={revokeBusyId !== null}
                              onClick={async () => {
                                if (!onRevokeStudent || revokeBusyId) return;
                                setRevokeBusyId(normSid);
                                try {
                                  const res = await onRevokeStudent(normSid);
                                  if (res && !res.ok) {
                                    playSound('error');
                                    setRosterNotice({
                                      ok: false,
                                      text: res.error ?? `Could not revoke ${normSid}.`,
                                    });
                                    return;
                                  }
                                  playSound('success');
                                  setRosterNotice({
                                    ok: true,
                                    text: `Revoked account ${normSid}.`,
                                  });
                                } catch {
                                  playSound('error');
                                  setRosterNotice({
                                    ok: false,
                                    text: `Could not revoke ${normSid}. Retry shortly.`,
                                  });
                                } finally {
                                  setRevokeBusyId(null);
                                }
                              }}
                            >
                              {revokeBusyId === normSid ? 'Revoking...' : 'Revoke'}
                            </button>
                          )}
                        </div>
                      </div>

                      {isRenaming && onUpdateStudentLabel && (
                        <div className="row-wrap" style={{ paddingTop: '6px' }}>
                          <label className="visually-hidden" htmlFor={`roster-rename-${student.studentId}`}>
                            Display name for {student.studentId}
                          </label>
                          <input
                            id={`roster-rename-${student.studentId}`}
                            type="text"
                            className="field-control"
                            style={{ flex: '1 1 200px', minBlockSize: '36px' }}
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={renameBusyId !== null}
                            onClick={async () => {
                              if (renameBusyId) return;
                              setRenameBusyId(normSid);
                              try {
                                const res = await onUpdateStudentLabel(normSid, renameDraft);
                                if (!res.ok) {
                                  playSound('error');
                                  setRosterNotice({
                                    ok: false,
                                    text: res.error ?? 'Could not update name.',
                                  });
                                  return;
                                }
                                playSound('success');
                                setRenameStudentId(null);
                                setRosterNotice({
                                  ok: true,
                                  text: `Updated display name for ${normSid}.`,
                                });
                              } catch {
                                playSound('error');
                                setRosterNotice({
                                  ok: false,
                                  text: 'Could not update display name right now.',
                                });
                              } finally {
                                setRenameBusyId(null);
                              }
                            }}
                          >
                            {renameBusyId === normSid ? 'Saving...' : 'Save Name'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {rosterTotalPages > 1 && (
                <div className="assigned-roster-pagination" aria-label="Student list pagination">
                  <span className="admin-pagination-summary">
                    Showing {rosterStartIdx + 1}-
                    {Math.min(rosterStartIdx + rosterPageSize, filteredSummaries.length)} of{' '}
                    {filteredSummaries.length}
                  </span>
                  <div className="admin-pagination-controls">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={safeRosterPage <= 1}
                      onClick={() => {
                        playSound('click');
                        setRosterPage((p) => Math.max(1, p - 1));
                      }}
                    >
                      Previous
                    </button>
                    <label className="filter-pill-wrap admin-page-jump" htmlFor="roster-page-jump">
                      <span className="filter-pill-prefix">Page</span>
                      <select
                        id="roster-page-jump"
                        className="filter-pill-select"
                        value={safeRosterPage}
                        onChange={(e) => setRosterPage(Number(e.target.value))}
                      >
                        {Array.from({ length: rosterTotalPages }, (_, idx) => (
                          <option key={idx + 1} value={idx + 1}>
                            {idx + 1} / {rosterTotalPages}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={safeRosterPage >= rosterTotalPages}
                      onClick={() => {
                        playSound('click');
                        setRosterPage((p) => Math.min(rosterTotalPages, p + 1));
                      }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    );
  }

  // --- Student Detail View ---
  const overallCompletion =
    selectedStudent.skillLevels.length > 0
      ? Math.round(
          selectedStudent.skillLevels.reduce((sum, sk) => sum + sk.completionPercent, 0) /
            selectedStudent.skillLevels.length,
        )
      : 0;

  const studentWritingSubs = (selectedStudentScoped.writingSubmissions ?? [])
    .filter((w) => w.studentId && normalizeAccessId(w.studentId) === selectedStudent.studentId)
    .slice()
    .reverse();
  const studentSpeakingAtts = (selectedStudentScoped.speakingAttempts ?? [])
    .filter((s) => s.studentId && normalizeAccessId(s.studentId) === selectedStudent.studentId)
    .slice()
    .reverse();

  const totalWritingMs = studentWritingSubs.reduce((sum, s) => sum + (s.timeSpentMs ?? 0), 0);
  const totalSpeakingMs = studentSpeakingAtts.reduce((sum, s) => sum + (s.durationMs ?? 0), 0);
  const totalStudyTimeMs = selectedStudent.totalDurationMs + totalWritingMs + totalSpeakingMs;

  const passedAssignmentsCount = teacherAssignments.filter(
    (a) => selectedAssignmentStatuses.get(a.id)?.status === 'passed',
  ).length;
  const pendingAssignmentsCount = teacherAssignments.filter(
    (a) => selectedAssignmentStatuses.get(a.id)?.status === 'blocked',
  ).length;
  const notStartedAssignmentsCount = Math.max(
    0,
    teacherAssignments.length - passedAssignmentsCount - pendingAssignmentsCount,
  );

  const isLifeCategorySection = activeDetailSection.startsWith('life:');
  const activeLifeCategoryId: LifeSkillCategoryId | null = isLifeCategorySection
    ? (activeDetailSection.slice(5) as LifeSkillCategoryId)
    : null;
  const activeLifeCategoryMeta = activeLifeCategoryId
    ? LIFE_SKILL_CATEGORIES.find((c) => c.id === activeLifeCategoryId) ?? null
    : null;

  const isMcqSkill =
    activeDetailSection === 'grammar' ||
    activeDetailSection === 'vocabulary' ||
    activeDetailSection === 'listening' ||
    activeDetailSection === 'reading';

  const activeSkillCard =
    activeDetailSection !== 'overview' &&
    activeDetailSection !== 'assignments' &&
    activeDetailSection !== 'live-battle' &&
    !isLifeCategorySection
      ? selectedStudent.skillLevels.find((sk) => sk.skill === activeDetailSection)
      : undefined;

  const studentLifeSkillsProgress = loadLifeSkillsProgress(selectedStudent.studentId);
  const studentLifeSkillsSummary = computeLifeSkillsCompletionPercent(studentLifeSkillsProgress);

  const orderedStudentSkillCards = ALL_SKILLS.map((skill) =>
    selectedStudent.skillLevels.find((sk) => sk.skill === skill),
  ).filter((card): card is NonNullable<typeof card> => Boolean(card));

  const activeViewLabel =
    activeDetailSection === 'overview'
      ? 'All 9 Skills'
      : activeDetailSection === 'live-battle'
        ? 'Live Battle'
        : activeDetailSection === 'assignments'
          ? 'Assignments'
          : activeLifeCategoryMeta
            ? `${activeLifeCategoryMeta.label} (Life Skills)`
            : SKILL_DISPLAY_LABELS[activeDetailSection as AllSkill];

  const mcqDetail = isMcqSkill
    ? computeSkillDetailAnalytics(selectedStudentScoped, activeDetailSection as ActiveSkill)
    : null;

  const mistakeStatusByAssignmentQuestion = new Map<string, 'unresolved' | 'cleared'>();
  const mistakeStatusByQuestion = new Map<string, 'unresolved' | 'cleared'>();
  for (const m of selectedStudentScoped.mistakes) {
    const exactKey = `${m.assignmentId}::${m.questionId}`;
    const existingExact = mistakeStatusByAssignmentQuestion.get(exactKey);
    if (!existingExact || m.status === 'unresolved') {
      mistakeStatusByAssignmentQuestion.set(exactKey, m.status);
    }
    const existingByQ = mistakeStatusByQuestion.get(m.questionId);
    if (!existingByQ || m.status === 'unresolved') {
      mistakeStatusByQuestion.set(m.questionId, m.status);
    }
  }

  const resolveMistakeStatus = (
    assignmentId: string,
    questionId: string,
  ): 'unresolved' | 'cleared' | undefined =>
    mistakeStatusByAssignmentQuestion.get(`${assignmentId}::${questionId}`) ??
    mistakeStatusByQuestion.get(questionId);

  const allMcqQuestionEntries = isMcqSkill
    ? selectedStudent.attempts.flatMap((att) =>
        (att.questionDetails ?? [])
          .filter((d) => d.skill === activeDetailSection)
          .map((d, idx) => ({
            key: `${att.id}-${d.questionId}-${idx}`,
            assignmentId: att.assignmentId,
            assignmentTitle: att.assignmentTitle,
            completedAt: att.completedAt,
            detail: d,
            mistakeStatus: resolveMistakeStatus(att.assignmentId, d.questionId),
          })),
      )
    : [];

  const mcqLevelCounts: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  for (const entry of allMcqQuestionEntries) {
    mcqLevelCounts[difficultyToLevelNumber(entry.detail.difficulty)] += 1;
  }

  const sectionScopedMcqEntries = allMcqQuestionEntries.filter((entry) => {
    if (sectionFilter === 'all') return true;
    const resolved = hasStructuredSections(entry.detail.skill)
      ? resolveCanonicalSection(entry.detail.skill, entry.detail.topic)
      : entry.detail.topic;
    return resolved.toLowerCase() === sectionFilter.toLowerCase();
  });

  const levelScopedMcqEntries = sectionScopedMcqEntries.filter(
    (entry) =>
      questionLevelFilter === 'all' ||
      String(difficultyToLevelNumber(entry.detail.difficulty)) === questionLevelFilter,
  );

  const mcqStatusCounts: Record<QuestionStatusFilter, number> = {
    all: levelScopedMcqEntries.length,
    correct: 0,
    wrong: 0,
    pending: 0,
    cleared: 0,
  };
  for (const entry of levelScopedMcqEntries) {
    if (entry.detail.isCorrect) {
      mcqStatusCounts.correct += 1;
    } else {
      mcqStatusCounts.wrong += 1;
      if (entry.mistakeStatus === 'unresolved') mcqStatusCounts.pending += 1;
      else if (entry.mistakeStatus === 'cleared') mcqStatusCounts.cleared += 1;
    }
  }

  const visibleMcqQuestionEntries = levelScopedMcqEntries.filter((entry) => {
    const d = entry.detail;
    if (!matchesQuestionStatusFilter(d, entry.mistakeStatus, questionStatusFilter)) {
      return false;
    }
    if (normalizedQuery) {
      const haystack = `${entry.assignmentTitle} ${d.topic} ${d.prompt} ${d.difficulty} level ${difficultyToLevelNumber(d.difficulty)} ${entry.mistakeStatus ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    }
    return true;
  });

  const mcqSkillTotalMs = allMcqQuestionEntries.reduce(
    (sum, item) => sum + item.detail.timeSpentMs,
    0,
  );
  const mcqSkillAvgMs =
    allMcqQuestionEntries.length > 0
      ? Math.round(mcqSkillTotalMs / allMcqQuestionEntries.length)
      : null;

  const visibleTopicBreakdowns =
    mcqDetail && normalizedQuery
      ? mcqDetail.topicBreakdowns.filter((tb) =>
          tb.topic.toLowerCase().includes(normalizedQuery),
        )
      : mcqDetail?.topicBreakdowns ?? [];

  const mcqSkillMistakes = isMcqSkill
    ? selectedStudentScoped.mistakes.filter((m) => {
        if (m.skill !== activeDetailSection) return false;
        if (questionStatusFilter === 'pending') return m.status === 'unresolved';
        if (questionStatusFilter === 'cleared') return m.status === 'cleared';
        return true;
      })
    : [];

  const writingAnalytics =
    activeDetailSection === 'writing'
      ? computeWritingAnalytics(selectedStudentScoped)
      : null;

  const speakingAnalytics =
    activeDetailSection === 'speaking'
      ? computeSpeakingAnalytics(selectedStudentScoped)
      : null;

  // Merge Live Battle Duels (liveBattleHistory) + Role Play & Debates (liveArenaSessions)
  const studentLiveBattleEntries = (() => {
    const sid = normalizeAccessId(selectedStudent.studentId);
    const duels = (state.liveBattleHistory ?? [])
      .filter((b) => !b.studentId || normalizeAccessId(b.studentId) === sid)
      .map((b) => ({
        id: b.id,
        section: 'duel' as const,
        sectionLabel: 'Duel',
        title: `${b.skill.charAt(0).toUpperCase()}${b.skill.slice(1)} (${b.playerScore}/${b.totalQuestions} vs ${b.opponentScore}/${b.totalQuestions})`,
        detailLabel: b.outcome === 'win' ? 'Victory' : b.outcome === 'loss' ? 'Defeat' : 'Draw',
        opponentName: b.opponentName,
        isLivePeer: b.opponentIsLivePeer,
        durationMs: b.playerTotalMs,
        metricsLabel: `${b.playerScore}/${b.totalQuestions} correct`,
        roomCode: b.roomCode,
        completed: true,
        completedAt: b.completedAt,
      }));

    const arena = (state.liveArenaSessions ?? [])
      .filter(
        (s) =>
          !isTimeOnlyArenaRecord(s) &&
          (!s.studentId || normalizeAccessId(s.studentId) === sid),
      )
      .map((s) => ({
        id: s.id,
        section: s.section,
        sectionLabel: s.section === 'roleplay' ? 'Role Play' : s.section === 'debate' ? 'Debate' : 'Duel',
        title: s.title,
        detailLabel: s.detailLabel,
        opponentName: s.opponentName,
        isLivePeer: s.opponentIsLivePeer,
        durationMs: s.durationMs,
        metricsLabel:
          s.section === 'debate'
            ? `${s.turnsCompleted} rounds · ${s.wordsSpoken ?? 0} words · ${s.discourseMarkersCount ?? 0} markers`
            : `${s.turnsCompleted} turns · ${s.wordsSpoken ?? 0} words`,
        roomCode: s.roomCode ?? '-',
        completed: s.completed,
        completedAt: s.completedAt,
      }));

    return [...duels, ...arena].sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime(),
    );
  })();

  const liveBattleSectionTotals = {
    duel: studentLiveBattleEntries.filter((e) => e.section === 'duel'),
    roleplay: studentLiveBattleEntries.filter((e) => e.section === 'roleplay'),
    debate: studentLiveBattleEntries.filter((e) => e.section === 'debate'),
  };
  const liveTimeTotals = computeLiveBattleTimeTotals(
    selectedStudent.studentId,
    state.liveBattleHistory,
    state.liveArenaSessions,
  );
  const liveDuelMs = liveTimeTotals.duelMs;
  const liveRolePlayMs = liveTimeTotals.roleplayMs;
  const liveDebateMs = liveTimeTotals.debateMs;
  const liveBattleTotalMs = liveTimeTotals.totalMs;
  const liveBattleDenom = Math.max(1, liveBattleTotalMs);

  const visibleWritingSubs = studentWritingSubs.filter((s) => {
    if (sectionFilter !== 'all' && getWritingSection(s) !== sectionFilter) {
      return false;
    }
    const diff = writingPromptDifficultyMap.get(s.promptId) ?? 'easy';
    if (
      questionLevelFilter !== 'all' &&
      String(difficultyToLevelNumber(diff)) !== questionLevelFilter
    ) {
      return false;
    }
    if (normalizedQuery) {
      return `${getWritingSection(s)} ${s.topic} ${s.responseText} ${s.teacherFeedback ?? ''}`
        .toLowerCase()
        .includes(normalizedQuery);
    }
    return true;
  });

  const visibleSpeakingAtts = studentSpeakingAtts.filter((a) => {
    if (sectionFilter !== 'all' && getSpeakingSection(a) !== sectionFilter) {
      return false;
    }
    const diff = speakingParagraphDifficultyMap.get(a.paragraphId) ?? 'easy';
    if (
      questionLevelFilter !== 'all' &&
      String(difficultyToLevelNumber(diff)) !== questionLevelFilter
    ) {
      return false;
    }
    if (normalizedQuery) {
      return `${getSpeakingSection(a)} ${a.title} ${a.topic} ${a.spokenTranscript} ${a.teacherFeedback ?? ''}`
        .toLowerCase()
        .includes(normalizedQuery);
    }
    return true;
  });

  const visibleTeacherAssignments = normalizedQuery
    ? teacherAssignments.filter((a) => {
        const haystack = `${a.title} ${a.description} ${a.topic ?? ''} ${a.skills.join(' ')}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      })
    : teacherAssignments;

  const studentVisibleAttempts = normalizedQuery
    ? selectedStudent.attempts.filter((a) => {
        const detailText = (a.questionDetails ?? [])
          .map((d) => `${d.skill} ${d.topic} ${d.prompt}`)
          .join(' ');
        const haystack = `${a.assignmentTitle} ${detailText}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      })
    : selectedStudent.attempts;

  return (
    <div
      id="t-panel-students"
      role="region"
      aria-label={`Student details for ${selectedStudent.displayName} (${selectedStudent.studentId})`}
      style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}
    >
      <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleBackToRoster}
        >
          <ArrowLeftIcon size={16} />
          <span>{isIndividualScope ? 'Back to Individual Students' : 'Back to Assigned Students'}</span>
        </button>

        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              handleDownloadExcelForStudents(
                [selectedStudent],
                `CLSL_Report_${selectedStudent.studentId}.xlsx`,
                `${selectedStudent.displayName} (${selectedStudent.studentId})`,
              )
            }
          >
            Download Excel
          </button>
          <button
            type="button"
            className={`btn btn-sm ${
              activeComposerStudentId === selectedStudent.studentId
                ? 'btn-primary'
                : 'btn-secondary'
            }`}
            aria-expanded={activeComposerStudentId === selectedStudent.studentId}
            onClick={() => {
              setResetOpenStudentId(null);
              handleOpenComposer(selectedStudent.studentId);
            }}
          >
            {activeComposerStudentId === selectedStudent.studentId
              ? 'Close Remark / Warning'
              : 'Send Remark / Warning'}
          </button>
          {onResetStudentPassword &&
            assignedIdSet.has(normalizeAccessId(selectedStudent.studentId)) &&
            normalizeAccessId(selectedStudent.studentId) !== normTeacherId && (
              <button
                type="button"
                className={`btn btn-sm ${
                  resetOpenStudentId === selectedStudent.studentId
                    ? 'btn-primary'
                    : 'btn-secondary'
                }`}
                aria-expanded={resetOpenStudentId === selectedStudent.studentId}
                disabled={resetPwBusy}
                onClick={() => handleToggleResetPassword(selectedStudent.studentId)}
              >
                {resetOpenStudentId === selectedStudent.studentId
                  ? 'Close Password Reset'
                  : 'Reset Password'}
              </button>
            )}
        </div>
      </div>

      {exportNotice && (
        <p role="status" className="alert-inline-pass">
          {exportNotice}
        </p>
      )}

      <article
        style={{
          padding: '18px',
          borderRadius: 'var(--radius-tile)',
          border: '1px solid var(--border-subtle)',
          background: 'var(--bg-card-hover)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <span className="standings-avatar" aria-hidden="true" style={{ inlineSize: '42px', blockSize: '42px', flexShrink: 0 }}>
              {(() => {
                const avatarUrl = avatarsByAccessId?.[normalizeAccessId(selectedStudent.studentId)];
                const parts = selectedStudent.displayName.trim().split(/\s+/).filter(Boolean);
                const initials =
                  parts.length === 0
                    ? 'ST'
                    : parts.length === 1
                      ? parts[0].slice(0, 2).toUpperCase()
                      : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
                return avatarUrl ? (
                  <img src={avatarUrl} alt="" className="standings-avatar-img" />
                ) : (
                  initials
                );
              })()}
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: '1.25rem' }}>{selectedStudent.displayName}</h2>
              <div
                className="muted-copy"
                style={{ fontSize: '0.88rem', fontFamily: 'var(--font-mono)' }}
              >
                {selectedStudent.studentId}
              </div>
            </div>
          </div>
          <div className="row-wrap">
            <span className="status-tag status-tag-passed">
              Overall Progress: {overallCompletion}%
            </span>
            <span
              className={`status-tag ${
                selectedStudent.unresolvedMistakes > 0
                  ? 'status-tag-blocked'
                  : selectedStudent.attempts.length > 0
                    ? 'status-tag-passed'
                    : 'status-tag-neutral'
              }`}
            >
              {selectedStudent.attempts.length} Attempt
              {selectedStudent.attempts.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="teacher-kpi-grid">
          <div className="teacher-kpi-card">
            <span className="teacher-kpi-label">Accuracy</span>
            <span
              className={`teacher-kpi-value ${
                selectedStudent.accuracyPercent !== null && selectedStudent.accuracyPercent >= 80
                  ? 'is-lime'
                  : selectedStudent.accuracyPercent !== null && selectedStudent.accuracyPercent < 50
                    ? 'is-orange'
                    : ''
              }`}
            >
              {selectedStudent.accuracyPercent !== null ? `${selectedStudent.accuracyPercent}%` : '--'}
            </span>
            <span className="teacher-kpi-sub">
              {selectedStudent.totalQuestions > 0
                ? `${selectedStudent.totalCorrect}/${selectedStudent.totalQuestions} correct`
                : 'No attempts yet'}
            </span>
          </div>
          <div className="teacher-kpi-card">
            <span className="teacher-kpi-label">Study Time</span>
            <span className="teacher-kpi-value">
              {totalStudyTimeMs > 0 || selectedStudent.attempts.length > 0
                ? formatDurationLabel(totalStudyTimeMs)
                : '0s'}
            </span>
            <span className="teacher-kpi-sub">
              {selectedStudent.avgQuestionMs !== null
                ? `${formatDurationLabel(selectedStudent.avgQuestionMs)} avg / Q`
                : 'Across all attempts'}
            </span>
          </div>
          <div className="teacher-kpi-card">
            <span className="teacher-kpi-label">Mistakes</span>
            <span
              className={`teacher-kpi-value ${
                selectedStudent.unresolvedMistakes > 0 ? 'is-orange' : ''
              }`}
            >
              {selectedStudent.unresolvedMistakes}
            </span>
            <span className="teacher-kpi-sub">
              {selectedStudent.unresolvedMistakes} pending · {selectedStudent.clearedMistakes} cleared
            </span>
          </div>
          <div className="teacher-kpi-card">
            <span className="teacher-kpi-label">Integrity</span>
            <span
              className={`teacher-kpi-value ${
                selectedStudent.integrityBlockedCount > 0 || selectedStudent.flaggedExpressiveCount > 0
                  ? 'is-orange'
                  : ''
              }`}
            >
              {selectedStudent.focusLossCount}
            </span>
            <span className="teacher-kpi-sub">
              {selectedStudent.focusLossCount} tab switch(es) · {selectedStudent.integrityBlockedCount} paste alert(s)
              {selectedStudent.flaggedExpressiveCount > 0
                ? ` · ${selectedStudent.flaggedExpressiveCount} flagged`
                : ''}
            </span>
          </div>
        </div>

        {composerNotice[selectedStudent.studentId] && (
          <p
            role="status"
            className={
              composerNotice[selectedStudent.studentId].ok
                ? 'alert-inline-pass'
                : 'alert-inline-error'
            }
          >
            {composerNotice[selectedStudent.studentId].text}
          </p>
        )}

        {resetPwNotice[selectedStudent.studentId] && (
          <p
            role="status"
            className={
              resetPwNotice[selectedStudent.studentId].ok
                ? 'alert-inline-pass'
                : 'alert-inline-error'
            }
          >
            {resetPwNotice[selectedStudent.studentId].text}
          </p>
        )}

        {onResetStudentPassword &&
          resetOpenStudentId === selectedStudent.studentId &&
          assignedIdSet.has(normalizeAccessId(selectedStudent.studentId)) &&
          normalizeAccessId(selectedStudent.studentId) !== normTeacherId && (
            <form
              onSubmit={(e) => void handleSubmitResetPassword(e, selectedStudent)}
              data-teacher-editor="true"
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-control)',
                border: '1px solid var(--border-control)',
                background: 'var(--bg-card)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div className="field-group">
                <label htmlFor={`student-reset-pw-${selectedStudent.studentId}`}>
                  New Password for {selectedStudent.displayName} ({selectedStudent.studentId})
                </label>
                <input
                  id={`student-reset-pw-${selectedStudent.studentId}`}
                  type="password"
                  className="field-control"
                  value={resetPwDraft}
                  onChange={(e) => setResetPwDraft(e.target.value)}
                  placeholder="Minimum 6 characters"
                  autoComplete="new-password"
                  disabled={resetPwBusy}
                  required
                />
              </div>
              <div className="row-wrap">
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={resetPwBusy}
                >
                  {resetPwBusy ? 'Updating...' : 'Save Password'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={resetPwBusy}
                  onClick={() => {
                    playSound('click');
                    setResetOpenStudentId(null);
                    setResetPwDraft('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

        {activeComposerStudentId === selectedStudent.studentId && (
          <form
            onSubmit={(e) => handleSubmitStudentMessage(e, selectedStudent)}
            data-teacher-editor="true"
            style={{
              padding: '12px',
              borderRadius: 'var(--radius-control)',
              border: '1px solid var(--border-control)',
              background: 'var(--bg-card)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
              <label
                className="filter-pill-wrap"
                htmlFor={`student-msg-kind-${selectedStudent.studentId}`}
              >
                <span className="filter-pill-prefix">Type:</span>
                <select
                  id={`student-msg-kind-${selectedStudent.studentId}`}
                  aria-label={`Message type for ${selectedStudent.studentId}`}
                  className="filter-pill-select"
                  value={composerKind}
                  onChange={(e) =>
                    setComposerKind(e.target.value as TeacherMessageKind)
                  }
                >
                  <option value="remark">Remark (Feedback)</option>
                  <option value="warning">Warning (Alert)</option>
                </select>
              </label>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  setComposerDraft(formatStudentPerformanceSummaryText(selectedStudent));
                }}
              >
                Insert 6-Skill Summary
              </button>
            </div>

            <div className="field-group">
              <label htmlFor={`student-msg-body-${selectedStudent.studentId}`}>
                Message for {selectedStudent.displayName} ({selectedStudent.studentId})
              </label>
              <textarea
                id={`student-msg-body-${selectedStudent.studentId}`}
                className="field-control"
                style={{ minBlockSize: '76px' }}
                value={composerDraft}
                onChange={(e) => setComposerDraft(e.target.value)}
                placeholder={`Write a ${composerKind} for ${selectedStudent.displayName}...`}
              />
            </div>

            <div className="row-wrap">
              <button
                type="submit"
                className={`btn btn-sm ${
                  composerKind === 'warning' ? 'btn-mistake' : 'btn-primary'
                }`}
              >
                {composerKind === 'warning' ? 'Send Warning' : 'Send Remark'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  setActiveComposerStudentId(null);
                  setComposerDraft('');
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {selectedStudent.messages.length > 0 && (
          <ul
            className="section-breakdown-list"
            aria-label={`Messages for ${selectedStudent.studentId}`}
          >
            {selectedStudent.messages.map((msg) => (
              <li
                key={msg.id}
                className="section-pill-row"
                style={{ flexWrap: 'wrap', gap: '8px' }}
              >
                <div className="row-wrap" style={{ gap: '8px' }}>
                  <span
                    className={`status-tag ${
                      msg.kind === 'warning' ? 'status-tag-blocked' : 'status-tag-passed'
                    }`}
                  >
                    {msg.kind === 'warning'
                      ? 'Warning'
                      : msg.kind === 'announcement'
                        ? 'Announcement'
                        : 'Remark'}
                  </span>
                  <span style={{ fontSize: '0.86rem' }}>{msg.message}</span>
                </div>
                <div className="row-wrap" style={{ gap: '8px' }}>
                  <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                    {msg.readAt ? 'Read' : 'Unread'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      playSound('click');
                      onRemoveTeacherMessage(msg.id);
                    }}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </article>

      {activeDetailSection === 'overview' ? (
        <div
          role="group"
          aria-label={`Skill and assignment views for ${selectedStudent.studentId}`}
          style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
        >
          <div className="home-skills-split">
            <section className="panel-card" aria-labelledby="teacher-student-comm-skills-heading">
              <div className="section-header-row">
                <div>
                  <h2 id="teacher-student-comm-skills-heading">English Communication Skills</h2>
                  <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                    Choose any skill to inspect sub-sections, accuracy, time taken, and mistakes.
                  </p>
                </div>
                <span className="meta-label">
                  {orderedStudentSkillCards.length}{' '}
                  {orderedStudentSkillCards.length === 1 ? 'Skill' : 'Skills'}
                </span>
              </div>

              <div className="skills-grid skills-grid-pairs">
                {orderedStudentSkillCards.map((item) => (
                  <article key={item.skill} className="skill-card">
                    <div className="skill-card-head">
                      <div className="skill-identity">
                        <div className="skill-icon-box">
                          <SkillIcon skill={item.skill} size={18} />
                        </div>
                        <div>
                          <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                            <h3 style={{ fontSize: '1.08rem' }}>{item.label}</h3>
                            <span className="status-tag status-tag-neutral">
                              Level {item.level}/{item.maxLevel}
                            </span>
                          </div>
                          <span className="skill-format-tag">{item.formatLabel}</span>
                        </div>
                      </div>
                      <div className="skill-level-readout">
                        <span
                          className="level-fraction"
                          aria-label={`${item.label} Level ${item.level} progress ${item.levelCompletionPercent}%`}
                        >
                          {item.levelCompletionPercent}%
                        </span>
                        <span className="level-tier-label">Level {item.level}</span>
                      </div>
                    </div>

                    <progress
                      className="skill-progress-bar"
                      value={item.levelCompletionPercent}
                      max={100}
                      aria-label={`${item.label} completion ${item.levelCompletionPercent}% (Level ${item.level} of ${item.maxLevel})`}
                    />

                    <p className={`skill-status-note ${item.unresolvedMistakes > 0 ? 'has-warning' : ''}`}>
                      {item.statusNote}
                    </p>

                    <div style={{ marginTop: 'auto' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          playSound('click');
                          setActiveDetailSection(item.skill);
                          setSectionFilter('all');
                          setQuestionLevelFilter('all');
                          setQuestionStatusFilter('all');
                        }}
                      >
                        Open {item.label}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className="panel-card" aria-labelledby="teacher-student-life-skills-heading">
              <div className="section-header-row">
                <div>
                  <h2 id="teacher-student-life-skills-heading">Life Skills</h2>
                  <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                    {studentLifeSkillsSummary.percent}% complete ({studentLifeSkillsSummary.completedSections}/{studentLifeSkillsSummary.totalSections} sections) across Thinking, Feeling, and Collaborating.
                  </p>
                </div>
              </div>

              <div className="home-life-skills-stack">
                {LIFE_SKILL_CATEGORIES.map((cat) => {
                  const catSections = getLifeSkillSectionsByCategory(cat.id);
                  const catSummary = computeLifeSkillCategorySummary(studentLifeSkillsProgress, cat.id);
                  return (
                    <article key={cat.id} className="skill-card">
                      <div className="skill-card-head">
                        <div className="skill-identity">
                          <div className="skill-icon-box">
                            <LifeSkillCategoryIcon category={cat.id} size={18} />
                          </div>
                          <div>
                            <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                              <h3 style={{ fontSize: '1.08rem' }}>{cat.label}</h3>
                              <span className="status-tag status-tag-neutral">
                                {catSummary.totalSections}{' '}
                                {catSummary.totalSections === 1 ? 'Section' : 'Sections'}
                              </span>
                            </div>
                            <span className="skill-format-tag">Life Skills Category</span>
                          </div>
                        </div>
                        <div className="skill-level-readout">
                          <span
                            className="level-fraction"
                            aria-label={`${cat.label} progress ${catSummary.percent}%`}
                          >
                            {catSummary.percent}%
                          </span>
                          <span className="level-tier-label">
                            {catSummary.completedSections}/{catSummary.totalSections}
                          </span>
                        </div>
                      </div>

                      <progress
                        className="skill-progress-bar"
                        value={catSummary.percent}
                        max={100}
                        aria-label={`${cat.label} completion ${catSummary.percent}%`}
                      />

                      <p className="skill-status-note">
                        {catSections.map((s) => s.label).join(' · ')}
                      </p>

                      <div style={{ marginTop: 'auto' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            playSound('click');
                            setActiveDetailSection(`life:${cat.id}`);
                            setSelectedLifeSectionId(null);
                          }}
                        >
                          Open {cat.label}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>

          <div
            className="row-wrap"
            style={{ gap: '10px', justifyContent: 'flex-end' }}
          >
            <button
              type="button"
              className="student-detail-tab-btn is-assignments-btn"
              onClick={() => {
                playSound('click');
                setActiveDetailSection('live-battle');
              }}
            >
              <BattleIcon size={16} />
              <span>Live Battle</span>
              <span className="student-detail-tab-badge">
                {liveBattleTotalMs > 0 ? formatDurationLabel(liveBattleTotalMs) : '0s'}
              </span>
            </button>
            <button
              type="button"
              className="student-detail-tab-btn is-assignments-btn"
              onClick={() => {
                playSound('click');
                setActiveDetailSection('assignments');
              }}
            >
              <AssessmentsIcon size={16} />
              <span>Assignments</span>
              <span className="student-detail-tab-badge">
                {teacherAssignments.length > 0
                  ? `${passedAssignmentsCount}/${teacherAssignments.length}`
                  : `${selectedStudent.attempts.length}`}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div
          className="row-between"
          role="group"
          aria-label={`Skill and assignment views for ${selectedStudent.studentId}`}
          style={{ flexWrap: 'wrap', gap: '10px' }}
        >
          <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                setActiveDetailSection('overview');
                setSelectedLifeSectionId(null);
                setSectionFilter('all');
                setQuestionLevelFilter('all');
                setQuestionStatusFilter('all');
              }}
            >
              <ArrowLeftIcon size={15} />
              <span>All 9 Skills</span>
            </button>
            <span className="meta-label">
              All 9 Skills / {activeViewLabel}
            </span>
          </div>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button
              type="button"
              className={`student-detail-tab-btn is-assignments-btn ${
                activeDetailSection === 'live-battle' ? 'is-active' : ''
              }`}
              aria-pressed={activeDetailSection === 'live-battle'}
              onClick={() => {
                playSound('click');
                setActiveDetailSection('live-battle');
              }}
            >
              <BattleIcon size={15} />
              <span>Live Battle</span>
              <span className="student-detail-tab-badge">
                {liveBattleTotalMs > 0 ? formatDurationLabel(liveBattleTotalMs) : '0s'}
              </span>
            </button>
            <button
              type="button"
              className={`student-detail-tab-btn is-assignments-btn ${
                activeDetailSection === 'assignments' ? 'is-active' : ''
              }`}
              aria-pressed={activeDetailSection === 'assignments'}
              onClick={() => {
                playSound('click');
                setActiveDetailSection('assignments');
              }}
            >
              <AssessmentsIcon size={15} />
              <span>Assignments</span>
              <span className="student-detail-tab-badge">
                {teacherAssignments.length > 0
                  ? `${passedAssignmentsCount}/${teacherAssignments.length}`
                  : `${selectedStudent.attempts.length}`}
              </span>
            </button>
          </div>
        </div>
      )}

      {isLifeCategorySection && activeLifeCategoryMeta && (() => {
        const catSections = getLifeSkillSectionsByCategory(activeLifeCategoryMeta.id);
        const catSummary = computeLifeSkillCategorySummary(
          studentLifeSkillsProgress,
          activeLifeCategoryMeta.id,
        );
        const focusedSection = selectedLifeSectionId
          ? catSections.find((sec) => sec.id === selectedLifeSectionId) ?? null
          : null;
        return (
          <section
            className="panel-card stack-md"
            aria-label={`${activeLifeCategoryMeta.label} Life Skills details for ${selectedStudent.studentId}`}
          >
            <div className="section-header-row" style={{ marginBottom: 0 }}>
              <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
                <div className="skill-icon-box">
                  <LifeSkillCategoryIcon category={activeLifeCategoryMeta.id} size={18} />
                </div>
                <div>
                  <h3>{activeLifeCategoryMeta.label} Progress &amp; Sub-Sections</h3>
                  <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                    {activeLifeCategoryMeta.tagline}
                  </p>
                </div>
              </div>
              <span className="status-tag status-tag-passed">
                {catSummary.completedSections}/{catSummary.totalSections} Completed ({catSummary.percent}%)
              </span>
            </div>

            <div className="teacher-kpi-grid">
              <div className="teacher-kpi-card">
                <span className="teacher-kpi-label">Category Completion</span>
                <span className="teacher-kpi-value is-lime">{catSummary.percent}%</span>
                <span className="teacher-kpi-sub">
                  {catSummary.completedSections} of {catSummary.totalSections} sections completed
                </span>
              </div>
              <div className="teacher-kpi-card">
                <span className="teacher-kpi-label">Total Runs</span>
                <span className="teacher-kpi-value">
                  {catSections.reduce(
                    (sum, sec) => sum + (studentLifeSkillsProgress[sec.id]?.completedCount ?? 0),
                    0,
                  )}
                </span>
                <span className="teacher-kpi-sub">Completed scenario sessions</span>
              </div>
              <div className="teacher-kpi-card">
                <span className="teacher-kpi-label">Best Average</span>
                <span className="teacher-kpi-value">
                  {(() => {
                    const attempted = catSections
                      .map((sec) => studentLifeSkillsProgress[sec.id])
                      .filter((p): p is NonNullable<typeof p> => Boolean(p && p.totalQuestions > 0));
                    if (attempted.length === 0) return '--';
                    const avg = Math.round(
                      attempted.reduce(
                        (sum, p) => sum + Math.round((p.bestScore / p.totalQuestions) * 100),
                        0,
                      ) / attempted.length,
                    );
                    return `${avg}%`;
                  })()}
                </span>
                <span className="teacher-kpi-sub">Across attempted sections</span>
              </div>
            </div>

            <div className="skills-grid">
              {catSections.map((sec) => {
                const prog = studentLifeSkillsProgress[sec.id];
                const bestPct =
                  prog && prog.totalQuestions > 0
                    ? Math.round((prog.bestScore / prog.totalQuestions) * 100)
                    : 0;
                const isSelected = selectedLifeSectionId === sec.id;
                return (
                  <article
                    key={sec.id}
                    className="skill-card"
                    style={{
                      borderColor: isSelected ? 'var(--accent-lime)' : undefined,
                    }}
                  >
                    <div className="skill-card-head">
                      <div>
                        <h4 style={{ margin: 0, fontSize: '1.02rem' }}>{sec.label}</h4>
                        <span className="skill-format-tag">{sec.questions.length} Scenarios</span>
                      </div>
                      <span
                        className={`status-tag ${prog?.completedCount ? 'status-tag-passed' : 'status-tag-neutral'}`}
                      >
                        {prog?.completedCount ? `${bestPct}% Best` : 'Not attempted'}
                      </span>
                    </div>

                    <progress
                      className="skill-progress-bar"
                      value={bestPct}
                      max={100}
                      aria-label={`${sec.label} best score ${bestPct}%`}
                    />

                    <p className="skill-status-note">{sec.tagline}</p>

                    <div className="row-between" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      <span>{prog?.completedCount ? `${prog.completedCount} run(s)` : '0 runs'}</span>
                      <span>
                        {prog?.bestScore !== undefined && prog.totalQuestions > 0
                          ? `${prog.bestScore}/${prog.totalQuestions}`
                          : '--'}
                      </span>
                    </div>

                    <div style={{ marginTop: 'auto' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => {
                          playSound('click');
                          setSelectedLifeSectionId((prev) => (prev === sec.id ? null : sec.id));
                        }}
                      >
                        {isSelected ? 'Hide Section Details' : `Inspect ${sec.label}`}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {focusedSection && (
              <div
                style={{
                  padding: '16px',
                  borderRadius: 'var(--radius-tile)',
                  border: '1px solid var(--border-control)',
                  background: 'var(--bg-card-hover)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                  <h4 style={{ margin: 0 }}>{focusedSection.label} Overview</h4>
                  <span className="status-tag status-tag-neutral">
                    {focusedSection.questions.length} Scenarios
                  </span>
                </div>
                <p className="muted-copy" style={{ fontSize: '0.86rem', margin: 0 }}>
                  {focusedSection.description}
                </p>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {focusedSection.takeaways.map((tip) => (
                    <li key={tip} style={{ marginBottom: '4px' }}>
                      {tip}
                    </li>
                  ))}
                </ul>
                {(() => {
                  const prog = studentLifeSkillsProgress[focusedSection.id];
                  if (!prog || prog.completedCount === 0) {
                    return (
                      <p className="muted-copy" style={{ fontSize: '0.82rem', margin: 0 }}>
                        {selectedStudent.displayName} has not completed {focusedSection.label} yet.
                      </p>
                    );
                  }
                  return (
                    <p className="muted-copy" style={{ fontSize: '0.82rem', margin: 0 }}>
                      Best Score: {prog.bestScore}/{prog.totalQuestions} · Completed {prog.completedCount} time(s) · Last completed {formatDueDateLabel(prog.lastCompletedAt) || prog.lastCompletedAt.slice(0, 10)}.
                    </p>
                  );
                })()}
              </div>
            )}
          </section>
        );
      })()}

      {isMcqSkill && mcqDetail && (
        <section
          aria-label={`${mcqDetail.label} details for ${selectedStudent.studentId}`}
          style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
        >
          <div className="section-header-row" style={{ marginBottom: 0 }}>
            <div className="row-wrap">
              <div className="skill-icon-box">
                <SkillIcon skill={activeDetailSection as ActiveSkill} size={18} />
              </div>
              <div>
                <h3>
                  {mcqDetail.label} Progress &amp; Performance
                </h3>
                <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                  {mcqDetail.formatLabel} · Level {activeSkillCard?.level ?? 1}/3 (
                  {activeSkillCard?.tierName ?? 'Foundation'}) ·{' '}
                  {activeSkillCard?.levelCompletionPercent ?? 0}% of Level {activeSkillCard?.level ?? 1}
                </p>
              </div>
            </div>
            <span className="status-tag status-tag-passed">
              {mcqDetail.levelCompletionPercent}% Level {mcqDetail.level} Complete
            </span>
          </div>

          <div className="teacher-kpi-grid">
            <div className="teacher-kpi-card">
              <span className="teacher-kpi-label">Mastered</span>
              <span className="teacher-kpi-value is-lime">
                {mcqDetail.completedCount}/{mcqDetail.totalCount}
              </span>
              <span className="teacher-kpi-sub">{mcqDetail.completionPercent}% overall completion</span>
            </div>
            <div className="teacher-kpi-card">
              <span className="teacher-kpi-label">Skill Accuracy</span>
              <span
                className={`teacher-kpi-value ${
                  mcqDetail.accuracyPercent !== null && mcqDetail.accuracyPercent >= 80
                    ? 'is-lime'
                    : mcqDetail.accuracyPercent !== null && mcqDetail.accuracyPercent < 50
                      ? 'is-orange'
                      : ''
                }`}
              >
                {mcqDetail.accuracyPercent !== null ? `${mcqDetail.accuracyPercent}%` : '--'}
              </span>
              <span className="teacher-kpi-sub">
                {mcqDetail.answeredCount > 0
                  ? `${mcqDetail.correctCount}/${mcqDetail.answeredCount} correct`
                  : 'No attempts yet'}
              </span>
            </div>
            <div className="teacher-kpi-card">
              <span className="teacher-kpi-label">Time Spent</span>
              <span className="teacher-kpi-value">
                {allMcqQuestionEntries.length > 0 ? formatDurationLabel(mcqSkillTotalMs) : '0s'}
              </span>
              <span className="teacher-kpi-sub">
                {mcqSkillAvgMs !== null ? `${formatDurationLabel(mcqSkillAvgMs)} avg / Q` : 'No timing data'}
              </span>
            </div>
            <div className="teacher-kpi-card">
              <span className="teacher-kpi-label">Mistakes</span>
              <span
                className={`teacher-kpi-value ${
                  mcqDetail.unresolvedMistakes > 0 ? 'is-orange' : ''
                }`}
              >
                {mcqDetail.unresolvedMistakes}
              </span>
              <span className="teacher-kpi-sub">
                {mcqDetail.unresolvedMistakes} pending · {mcqDetail.clearedMistakes} cleared
              </span>
            </div>
          </div>

          <div className="teacher-level-strip">
            {mcqDetail.tiers.map((tier) => {
              const tierPct =
                tier.total > 0 ? Math.round((tier.completed / tier.total) * 100) : 0;
              return (
                <div key={tier.difficulty} className="teacher-level-item">
                  <div className="row-between" style={{ gap: '8px' }}>
                    <strong style={{ fontSize: '0.84rem' }}>
                      {DIFFICULTY_STAGE_LABELS[tier.difficulty]}
                    </strong>
                    <span
                      className={`status-tag ${
                        tier.isComplete && tier.total > 0
                          ? 'status-tag-passed'
                          : tier.unresolved > 0
                            ? 'status-tag-blocked'
                            : 'status-tag-neutral'
                      }`}
                    >
                      {tier.total === 0
                        ? 'Empty'
                        : tier.isComplete
                          ? 'Complete'
                          : tier.unlocked
                            ? 'Active'
                            : 'Locked'}
                    </span>
                  </div>
                  <progress
                    className="skill-progress-bar skill-progress-bar-lg"
                    value={tierPct}
                    max={100}
                    aria-label={`${DIFFICULTY_STAGE_LABELS[tier.difficulty]} ${tierPct}%`}
                  />
                  <div className="muted-copy" style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>
                    {tier.completed}/{tier.total} mastered · {tier.unseen} unseen
                    {tier.unresolved > 0 ? ` · ${tier.unresolved} pending` : ''}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h4>Topic Breakdown ({visibleTopicBreakdowns.length})</h4>
            {mcqDetail.topicBreakdowns.length === 0 ? (
              <p className="muted-copy">No topics available for this skill yet.</p>
            ) : visibleTopicBreakdowns.length === 0 ? (
              <p className="muted-copy">
                No topics match "{searchQuery.trim()}" in {mcqDetail.label}. Clear the top search filter to view all {mcqDetail.topicBreakdowns.length} topic(s).
              </p>
            ) : (
              <div className="teacher-topic-grid">
                {visibleTopicBreakdowns.map((tb) => {
                  const isSelected = sectionFilter !== 'all' && sectionFilter.toLowerCase() === tb.topic.toLowerCase();
                  return (
                    <button
                      type="button"
                      key={tb.topic}
                      className="teacher-topic-card"
                      onClick={() => {
                        playSound('click');
                        setSectionFilter((prev) =>
                          prev.toLowerCase() === tb.topic.toLowerCase() ? 'all' : tb.topic,
                        );
                      }}
                      style={{
                        textAlign: 'left',
                        cursor: 'pointer',
                        borderColor: isSelected ? 'var(--accent-lime)' : undefined,
                      }}
                    >
                      <div className="teacher-topic-head">
                        <span className="teacher-topic-name">{tb.topic}</span>
                        <span className="teacher-topic-pct">{tb.completionPercent}%</span>
                      </div>
                      <progress
                        className="skill-progress-bar"
                        value={tb.completionPercent}
                        max={100}
                        aria-label={`${tb.topic} completion ${tb.completionPercent}%`}
                      />
                      <div className="teacher-topic-meta">
                        <span>{tb.completed}/{tb.total} mastered</span>
                        <span>
                          {tb.accuracyPercent !== null
                            ? `${tb.accuracyPercent}% acc (${tb.correct}/${tb.answered})`
                            : 'Not attempted'}
                        </span>
                        {tb.unresolvedMistakes > 0 && (
                          <span className="teacher-topic-pending">
                            {tb.unresolvedMistakes} pending
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <h4>
                {mcqDetail.label} Question Attempts &amp; Time Taken ({visibleMcqQuestionEntries.length})
              </h4>
              <div className="row-wrap" style={{ gap: '8px' }}>
                {hasStructuredSections(mcqDetail.skill) && (
                  <label className="filter-pill-wrap" htmlFor="teacher-skill-section-filter">
                    <span className="filter-pill-prefix">Section:</span>
                    <select
                      id="teacher-skill-section-filter"
                      aria-label="Filter submitted questions by section"
                      className="filter-pill-select"
                      value={sectionFilter}
                      onChange={(e) => setSectionFilter(e.target.value)}
                    >
                      <option value="all">All Sections</option>
                      {getSkillSections(mcqDetail.skill).map((sec) => (
                        <option key={sec} value={sec}>
                          {sec}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="filter-pill-wrap" htmlFor="teacher-skill-question-status">
                  <span className="filter-pill-prefix">Status:</span>
                  <select
                    id="teacher-skill-question-status"
                    aria-label="Filter submitted questions by status"
                    className="filter-pill-select"
                    value={questionStatusFilter}
                    onChange={(e) => setQuestionStatusFilter(e.target.value as QuestionStatusFilter)}
                  >
                    <option value="all">All Questions ({mcqStatusCounts.all})</option>
                    <option value="correct">Correct ({mcqStatusCounts.correct})</option>
                    <option value="wrong">Wrong ({mcqStatusCounts.wrong})</option>
                    <option value="pending">Pending Mistakes ({mcqStatusCounts.pending})</option>
                    <option value="cleared">Cleared Mistakes ({mcqStatusCounts.cleared})</option>
                  </select>
                </label>
                <label className="filter-pill-wrap" htmlFor="teacher-skill-question-level">
                  <span className="filter-pill-prefix">Level:</span>
                  <select
                    id="teacher-skill-question-level"
                    aria-label="Filter submitted questions by level"
                    className="filter-pill-select"
                    value={questionLevelFilter}
                    onChange={(e) => setQuestionLevelFilter(e.target.value as 'all' | '1' | '2' | '3')}
                  >
                    <option value="all">All Levels ({allMcqQuestionEntries.length})</option>
                    <option value="1">Level 1 · Foundational ({mcqLevelCounts[1]})</option>
                    <option value="2">Level 2 · Independent ({mcqLevelCounts[2]})</option>
                    <option value="3">Level 3 · Proficient ({mcqLevelCounts[3]})</option>
                  </select>
                </label>
              </div>
            </div>
            {allMcqQuestionEntries.length === 0 ? (
              <div className="empty-state-box">
                <h4>No {mcqDetail.label} Questions Attempted Yet</h4>
                <p className="muted-copy">
                  Question-by-question answers and timers for {mcqDetail.label} appear here once submitted.
                </p>
              </div>
            ) : visibleMcqQuestionEntries.length === 0 ? (
              <div className="empty-state-box">
                <h4>
                  {questionStatusFilter !== 'all'
                    ? `No ${QUESTION_STATUS_LABELS[questionStatusFilter]} Found`
                    : questionLevelFilter !== 'all'
                      ? `No ${mcqDetail.label} Attempts Match Level ${questionLevelFilter}`
                      : `No ${mcqDetail.label} Attempts Match Current Search`}
                </h4>
                <p className="muted-copy">
                  {questionStatusFilter !== 'all' || questionLevelFilter !== 'all'
                    ? 'Adjust the Status or Level filter to inspect other submitted questions.'
                    : `Clear the top search filter to view all ${allMcqQuestionEntries.length} question attempt(s).`}
                </p>
              </div>
            ) : (
              <div
                className="data-table-wrap"
                tabIndex={0}
                role="region"
                aria-label={`${mcqDetail.label} question timings for ${selectedStudent.studentId}`}
              >
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Assessment / Practice</th>
                      <th scope="col">Level</th>
                      <th scope="col">Topic</th>
                      <th scope="col">Question</th>
                      <th scope="col">Student Answer</th>
                      <th scope="col">Correct Answer</th>
                      <th scope="col">Result</th>
                      <th scope="col">Time Taken</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleMcqQuestionEntries.map((entry, idx) => {
                      const d = entry.detail;
                      const chosenLabel =
                        d.selectedIndex === -1
                          ? 'Skipped'
                          : `${OPTION_LETTERS[d.selectedIndex]}. ${d.options[d.selectedIndex] ?? ''}`;
                      const correctLabel = `${OPTION_LETTERS[d.correctIndex]}. ${d.options[d.correctIndex] ?? ''}`;
                      return (
                        <tr key={entry.key}>
                          <td style={{ fontFamily: 'var(--font-mono)' }}>{idx + 1}</td>
                          <td>{entry.assignmentTitle}</td>
                          <td>{formatQuestionLevelLabel(d.difficulty)}</td>
                          <td>{d.topic}</td>
                          <td>{d.prompt}</td>
                          <td>{chosenLabel}</td>
                          <td>{correctLabel}</td>
                          <td>
                            <div className="result-badges-cell">
                              <span
                                className={`status-tag ${
                                  d.isCorrect ? 'status-tag-passed' : 'status-tag-blocked'
                                }`}
                              >
                                {d.isCorrect ? 'Correct' : d.selectedIndex === -1 ? 'Blank' : 'Wrong'}
                              </span>
                              {!d.isCorrect && entry.mistakeStatus && (
                                <span
                                  className={`status-tag ${
                                    entry.mistakeStatus === 'cleared'
                                      ? 'status-tag-passed'
                                      : 'status-tag-neutral'
                                  }`}
                                >
                                  {entry.mistakeStatus === 'cleared' ? 'Cleared' : 'Pending'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontVariantNumeric: 'tabular-nums',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {formatTimerClock(d.timeSpentMs)} ({formatDurationLabel(d.timeSpentMs)})
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {mcqSkillMistakes.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h4>
                {mcqDetail.label} Mistakes Log ({mcqSkillMistakes.length})
              </h4>
              <ul className="section-breakdown-list">
                {mcqSkillMistakes.map((m) => (
                  <li
                    key={m.id}
                    className="section-pill-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: '6px' }}
                  >
                    <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                      <strong>{m.prompt}</strong>
                      <span
                        className={`status-tag ${
                          m.status === 'cleared' ? 'status-tag-passed' : 'status-tag-blocked'
                        }`}
                      >
                        {m.status === 'cleared' ? 'Cleared' : 'Pending'}
                      </span>
                    </div>
                    <div className="muted-copy" style={{ fontSize: '0.82rem' }}>
                      Topic: {m.topic || mcqDetail.label} · Level: {difficultyDisplayLabel(m.difficulty)} · Attempts:{' '}
                      {m.attemptCount} · Correct: {OPTION_LETTERS[m.correctIndex]}.{' '}
                      {m.options[m.correctIndex]}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {activeDetailSection === 'writing' && writingAnalytics && (
        <section
          aria-label={`Writing details for ${selectedStudent.studentId}`}
          style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
        >
          <div className="section-header-row" style={{ marginBottom: 0 }}>
            <div className="row-wrap">
              <div className="skill-icon-box">
                <SkillIcon skill="writing" size={18} />
              </div>
              <div>
                <h3>Writing Progress &amp; Submissions</h3>
                <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                  Topics &amp; Word Limits · Level {activeSkillCard?.level ?? 1}/3 (
                  {activeSkillCard?.tierName ?? 'Foundation'}) ·{' '}
                  {writingAnalytics.levelCompletionPercent}% of Level {writingAnalytics.level}
                </p>
              </div>
            </div>
            <span className="status-tag status-tag-passed">
              {writingAnalytics.levelCompletionPercent}% Level {writingAnalytics.level} Complete
            </span>
          </div>

          <div className="responsive-two-col">
            <div className="section-pill-row">
              <span>Topics Completed</span>
              <strong>
                {writingAnalytics.completedTopics} / {writingAnalytics.totalTopics} (
                {writingAnalytics.completionPercent}%)
              </strong>
            </div>
            <div className="section-pill-row">
              <span>Total Time Taken</span>
              <strong
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatDurationLabel(totalWritingMs)} ({studentWritingSubs.length} submission
                {studentWritingSubs.length === 1 ? '' : 's'})
              </strong>
            </div>
            <div className="section-pill-row">
              <span>Average Word Count</span>
              <strong>
                {writingAnalytics.averageWords !== null
                  ? `${writingAnalytics.averageWords} words`
                  : 'No submissions'}
              </strong>
            </div>
            <div className="section-pill-row">
              <span>Authorship &amp; Reviews</span>
              <strong>
                {writingAnalytics.verifiedSubmissions} verified ·{' '}
                {writingAnalytics.flaggedSubmissions} flagged ·{' '}
                {writingAnalytics.reviewedSubmissions} reviewed
              </strong>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <h4>Assigned Writing Topics ({(state.writingPrompts ?? []).length})</h4>
            {(state.writingPrompts ?? []).length === 0 ? (
              <p className="muted-copy">No writing topics assigned yet.</p>
            ) : (
              <ul className="section-breakdown-list">
                {(state.writingPrompts ?? []).map((prompt) => {
                  const matching = studentWritingSubs.filter((s) => s.promptId === prompt.id);
                  const hasVerified = matching.some((s) => !s.authorship?.flagged);
                  const hasFlagged = matching.some((s) => s.authorship?.flagged);
                  return (
                    <li key={prompt.id} className="section-pill-row" style={{ flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <strong>{prompt.topic}</strong>
                        <div className="muted-copy" style={{ fontSize: '0.8rem' }}>
                          {prompt.minWords}-{prompt.maxWords} words
                          {prompt.difficulty ? ` · ${difficultyDisplayLabel(prompt.difficulty)}` : ''}
                        </div>
                      </div>
                      <span
                        className={`status-tag ${
                          hasVerified
                            ? 'status-tag-passed'
                            : hasFlagged
                              ? 'status-tag-blocked'
                              : 'status-tag-neutral'
                        }`}
                      >
                        {hasVerified
                          ? `Completed (${matching.length})`
                          : hasFlagged
                            ? 'Flagged'
                            : 'Not Started'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h4>Writing Section Breakdown (6 Sections)</h4>
            <div className="teacher-topic-grid">
              {getSkillSections('writing').map((sec) => {
                const secPrompts = (selectedStudentScoped.writingPrompts ?? []).filter(
                  (p) => getWritingSection(p) === sec,
                );
                const secSubs = studentWritingSubs.filter((s) => getWritingSection(s) === sec);
                const donePromptIds = new Set(secSubs.map((s) => s.promptId));
                const pct =
                  secPrompts.length > 0
                    ? Math.round((donePromptIds.size / secPrompts.length) * 100)
                    : 0;
                const avgWords =
                  secSubs.length > 0
                    ? Math.round(secSubs.reduce((sum, s) => sum + s.wordCount, 0) / secSubs.length)
                    : null;
                const isSelected = sectionFilter === sec;
                return (
                  <button
                    type="button"
                    key={sec}
                    className="teacher-topic-card"
                    onClick={() => {
                      playSound('click');
                      setSectionFilter((prev) => (prev === sec ? 'all' : sec));
                    }}
                    style={{
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderColor: isSelected ? 'var(--accent-lime)' : undefined,
                    }}
                  >
                    <div className="teacher-topic-head">
                      <span className="teacher-topic-name">{sec}</span>
                      <span className="teacher-topic-pct">{pct}%</span>
                    </div>
                    <progress
                      className="skill-progress-bar"
                      value={pct}
                      max={100}
                      aria-label={`${sec} completion ${pct}%`}
                    />
                    <div className="teacher-topic-meta">
                      <span>{donePromptIds.size}/{secPrompts.length} prompts</span>
                      <span>
                        {avgWords !== null ? `${avgWords} avg words` : 'No submissions'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <h4>Student Writing Submissions ({visibleWritingSubs.length})</h4>
              <div className="row-wrap" style={{ gap: '8px' }}>
                <label className="filter-pill-wrap" htmlFor="teacher-writing-section-filter">
                  <span className="filter-pill-prefix">Section:</span>
                  <select
                    id="teacher-writing-section-filter"
                    aria-label="Filter writing submissions by section"
                    className="filter-pill-select"
                    value={sectionFilter}
                    onChange={(e) => setSectionFilter(e.target.value)}
                  >
                    <option value="all">All 6 Sections</option>
                    {getSkillSections('writing').map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="filter-pill-wrap" htmlFor="teacher-writing-question-level">
                  <span className="filter-pill-prefix">Level:</span>
                  <select
                    id="teacher-writing-question-level"
                    aria-label="Filter writing submissions by level"
                    className="filter-pill-select"
                    value={questionLevelFilter}
                    onChange={(e) => setQuestionLevelFilter(e.target.value as 'all' | '1' | '2' | '3')}
                  >
                    <option value="all">All Levels</option>
                    <option value="1">Level 1 · Foundational</option>
                    <option value="2">Level 2 · Independent</option>
                    <option value="3">Level 3 · Proficient</option>
                  </select>
                </label>
              </div>
            </div>
            {studentWritingSubs.length === 0 ? (
              <div className="empty-state-box">
                <h4>No Writing Submissions Yet</h4>
                <p className="muted-copy">
                  Essays, word counts, authorship verification, and writing timers appear here once submitted.
                </p>
              </div>
            ) : visibleWritingSubs.length === 0 ? (
              <div className="empty-state-box">
                <h4>No Writing Submissions Match Current Search</h4>
                <p className="muted-copy">
                  Clear the top search filter to view all {studentWritingSubs.length} writing submission(s).
                </p>
              </div>
            ) : (
              visibleWritingSubs.map((sub) => (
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
                  <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <strong>{sub.topic}</strong>
                      <div className="muted-copy" style={{ fontSize: '0.82rem' }}>
                        Time Taken: {formatDurationLabel(sub.timeSpentMs)} · Submitted{' '}
                        {new Date(sub.submittedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="row-wrap">
                      <span className="status-tag status-tag-neutral">
                        {formatQuestionLevelLabel(writingPromptDifficultyMap.get(sub.promptId) ?? 'easy')}
                      </span>
                      <span className="status-tag status-tag-passed">
                        {sub.wordCount} words ({sub.minWords}-{sub.maxWords})
                      </span>
                      {sub.authorship && (
                        <span
                          className={`status-tag ${
                            sub.authorship.flagged ? 'status-tag-blocked' : 'status-tag-passed'
                          }`}
                        >
                          {sub.authorship.flagged ? 'Integrity Flagged' : 'Original Typing Verified'}
                        </span>
                      )}
                    </div>
                  </div>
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
                  {sub.aiFeedback && (
                    <WritingEvaluationReport
                      feedback={sub.aiFeedback}
                      responseText={sub.responseText}
                      title="Student Writing Evaluation"
                      compact
                    />
                  )}
                  {sub.teacherFeedback && (
                    <div className="muted-copy" style={{ fontSize: '0.82rem' }}>
                      <strong>Teacher Feedback:</strong> {sub.teacherFeedback}
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {activeDetailSection === 'speaking' && speakingAnalytics && (
        <section
          aria-label={`Speaking details for ${selectedStudent.studentId}`}
          style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
        >
          <div className="section-header-row" style={{ marginBottom: 0 }}>
            <div className="row-wrap">
              <div className="skill-icon-box">
                <SkillIcon skill="speaking" size={18} />
              </div>
              <div>
                <h3>Speaking Progress &amp; Practice Logs</h3>
                <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                  Read-Aloud Studio · Level {activeSkillCard?.level ?? 1}/3 (
                  {activeSkillCard?.tierName ?? 'Foundation'}) ·{' '}
                  {speakingAnalytics.levelCompletionPercent}% of Level {speakingAnalytics.level}
                </p>
              </div>
            </div>
            <span className="status-tag status-tag-passed">
              {speakingAnalytics.levelCompletionPercent}% Level {speakingAnalytics.level} Complete
            </span>
          </div>

          <div className="responsive-two-col">
            <div className="section-pill-row">
              <span>Paragraphs Practiced</span>
              <strong>
                {speakingAnalytics.completedParagraphs} / {speakingAnalytics.totalParagraphs} (
                {speakingAnalytics.completionPercent}%)
              </strong>
            </div>
            <div className="section-pill-row">
              <span>Total Time Taken</span>
              <strong
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatDurationLabel(totalSpeakingMs)} ({studentSpeakingAtts.length} session
                {studentSpeakingAtts.length === 1 ? '' : 's'})
              </strong>
            </div>
            <div className="section-pill-row">
              <span>Avg Word Match &amp; Pace</span>
              <strong>
                {speakingAnalytics.avgMatchPercent !== null
                  ? `${speakingAnalytics.avgMatchPercent}% match`
                  : 'N/A'}{' '}
                ·{' '}
                {speakingAnalytics.avgWpm !== null
                  ? `${speakingAnalytics.avgWpm} WPM`
                  : 'N/A'}
              </strong>
            </div>
            <div className="section-pill-row">
              <span>Authorship &amp; Reviews</span>
              <strong>
                {speakingAnalytics.verifiedSessions} verified ·{' '}
                {speakingAnalytics.flaggedSessions} flagged ·{' '}
                {speakingAnalytics.reviewedSessions} reviewed
              </strong>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <h4>Assigned Speaking Paragraphs ({(state.speakingParagraphs ?? []).length})</h4>
            {(state.speakingParagraphs ?? []).length === 0 ? (
              <p className="muted-copy">No speaking paragraphs assigned yet.</p>
            ) : (
              <ul className="section-breakdown-list">
                {(state.speakingParagraphs ?? []).map((para) => {
                  const matching = studentSpeakingAtts.filter((a) => a.paragraphId === para.id);
                  const valid = matching.filter((a) => !a.authorship?.flagged);
                  const qualified = valid.some(
                    (a) => a.accuracyPercent === null || a.accuracyPercent >= 50,
                  );
                  return (
                    <li key={para.id} className="section-pill-row" style={{ flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <strong>{para.title}</strong>
                        <div className="muted-copy" style={{ fontSize: '0.8rem' }}>
                          Topic: {para.topic}
                          {para.difficulty ? ` · ${difficultyDisplayLabel(para.difficulty)}` : ''}
                        </div>
                      </div>
                      <span
                        className={`status-tag ${
                          qualified
                            ? 'status-tag-passed'
                            : matching.length > 0
                              ? 'status-tag-blocked'
                              : 'status-tag-neutral'
                        }`}
                      >
                        {qualified
                          ? `Completed (${matching.length})`
                          : matching.length > 0
                            ? 'Needs Review'
                            : 'Not Started'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h4>Speaking Section Breakdown (5 Sections)</h4>
            <div className="teacher-topic-grid">
              {getSkillSections('speaking').map((sec) => {
                const secParagraphs = (selectedStudentScoped.speakingParagraphs ?? []).filter(
                  (p) => getSpeakingSection(p) === sec,
                );
                const secAtts = studentSpeakingAtts.filter((a) => getSpeakingSection(a) === sec);
                const practicedIds = new Set(secAtts.map((a) => a.paragraphId));
                const pct =
                  secParagraphs.length > 0
                    ? Math.round((practicedIds.size / secParagraphs.length) * 100)
                    : 0;
                const rated = secAtts.filter((a) => a.accuracyPercent !== null);
                const avgMatch =
                  rated.length > 0
                    ? Math.round(
                        rated.reduce((sum, a) => sum + (a.accuracyPercent ?? 0), 0) / rated.length,
                      )
                    : null;
                const isSelected = sectionFilter === sec;
                return (
                  <button
                    type="button"
                    key={sec}
                    className="teacher-topic-card"
                    onClick={() => {
                      playSound('click');
                      setSectionFilter((prev) => (prev === sec ? 'all' : sec));
                    }}
                    style={{
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderColor: isSelected ? 'var(--accent-lime)' : undefined,
                    }}
                  >
                    <div className="teacher-topic-head">
                      <span className="teacher-topic-name">{sec}</span>
                      <span className="teacher-topic-pct">{pct}%</span>
                    </div>
                    <progress
                      className="skill-progress-bar"
                      value={pct}
                      max={100}
                      aria-label={`${sec} completion ${pct}%`}
                    />
                    <div className="teacher-topic-meta">
                      <span>{practicedIds.size}/{secParagraphs.length} prompts</span>
                      <span>
                        {avgMatch !== null ? `${avgMatch}% avg match` : 'Not practiced'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <h4>Student Speaking Practice Logs ({visibleSpeakingAtts.length})</h4>
              <div className="row-wrap" style={{ gap: '8px' }}>
                <label className="filter-pill-wrap" htmlFor="teacher-speaking-section-filter">
                  <span className="filter-pill-prefix">Section:</span>
                  <select
                    id="teacher-speaking-section-filter"
                    aria-label="Filter speaking logs by section"
                    className="filter-pill-select"
                    value={sectionFilter}
                    onChange={(e) => setSectionFilter(e.target.value)}
                  >
                    <option value="all">All 5 Sections</option>
                    {getSkillSections('speaking').map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="filter-pill-wrap" htmlFor="teacher-speaking-question-level">
                  <span className="filter-pill-prefix">Level:</span>
                  <select
                    id="teacher-speaking-question-level"
                    aria-label="Filter speaking logs by level"
                    className="filter-pill-select"
                    value={questionLevelFilter}
                    onChange={(e) => setQuestionLevelFilter(e.target.value as 'all' | '1' | '2' | '3')}
                  >
                    <option value="all">All Levels</option>
                    <option value="1">Level 1 · Foundational</option>
                    <option value="2">Level 2 · Independent</option>
                    <option value="3">Level 3 · Proficient</option>
                  </select>
                </label>
              </div>
            </div>
            {studentSpeakingAtts.length === 0 ? (
              <div className="empty-state-box">
                <h4>No Speaking Sessions Recorded Yet</h4>
                <p className="muted-copy">
                  Read-aloud durations, WPM pace, match accuracy, and transcripts appear here once recorded.
                </p>
              </div>
            ) : visibleSpeakingAtts.length === 0 ? (
              <div className="empty-state-box">
                <h4>No Speaking Logs Match Current Search</h4>
                <p className="muted-copy">
                  Clear the top search filter to view all {studentSpeakingAtts.length} speaking session(s).
                </p>
              </div>
            ) : (
              visibleSpeakingAtts.map((att) => (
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
                  <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <strong>{att.title}</strong>
                      <div className="muted-copy" style={{ fontSize: '0.82rem' }}>
                        Topic: {att.topic} · Time Taken: {formatDurationLabel(att.durationMs)}
                        {att.wordsPerMinute !== null ? ` · ${att.wordsPerMinute} WPM` : ''} ·{' '}
                        {new Date(att.submittedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="row-wrap">
                      <span className="status-tag status-tag-neutral">
                        {formatQuestionLevelLabel(speakingParagraphDifficultyMap.get(att.paragraphId) ?? 'easy')}
                      </span>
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
                      {att.authorship && (
                        <span
                          className={`status-tag ${
                            att.authorship.flagged ? 'status-tag-blocked' : 'status-tag-passed'
                          }`}
                        >
                          {att.authorship.flagged ? 'Integrity Flagged' : 'Transcript Verified'}
                        </span>
                      )}
                    </div>
                  </div>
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
                  <SpeakingAudioPlayer
                    audioRecordingId={att.audioRecordingId}
                    audioExpiresAt={att.audioExpiresAt}
                    label="Sent to teacher"
                  />
                  {att.teacherFeedback && (
                    <div className="muted-copy" style={{ fontSize: '0.82rem' }}>
                      <strong>Teacher Feedback:</strong> {att.teacherFeedback}
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {activeDetailSection === 'live-battle' && (
        <section
          aria-label={`Live Battle activity for ${selectedStudent.studentId}`}
          style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
        >
          <article className="bento-card" style={{ gap: '16px' }}>
            <div className="section-header-row" style={{ marginBottom: 0 }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', margin: 0 }}>
                  Live Battle Time Breakdown
                </h3>
                <p className="muted-copy" style={{ fontSize: '0.84rem', margin: '4px 0 0' }}>
                  Time spent by {selectedStudent.displayName} across Duels, Role Play, and Debates.
                </p>
              </div>
              <span className="teacher-skill-count-pill">
                Total: {formatDurationLabel(liveBattleTotalMs)}
                {studentLiveBattleEntries.length > 0
                  ? ` (${studentLiveBattleEntries.length} ${studentLiveBattleEntries.length === 1 ? 'session' : 'sessions'})`
                  : ''}
              </span>
            </div>

            <div className="teacher-live-split-grid">
              <div className="teacher-live-stat-card is-duel">
                <span className="muted-copy">Duel (5 MCQs)</span>
                <strong>{formatDurationLabel(liveDuelMs)}</strong>
                <span className="teacher-live-sub">
                  {liveBattleSectionTotals.duel.length}{' '}
                  {liveBattleSectionTotals.duel.length === 1 ? 'duel' : 'duels'}
                </span>
              </div>
              <div className="teacher-live-stat-card is-roleplay">
                <span className="muted-copy">Role Play</span>
                <strong>{formatDurationLabel(liveRolePlayMs)}</strong>
                <span className="teacher-live-sub">
                  {liveBattleSectionTotals.roleplay.length}{' '}
                  {liveBattleSectionTotals.roleplay.length === 1 ? 'session' : 'sessions'}
                </span>
              </div>
              <div className="teacher-live-stat-card is-debate">
                <span className="muted-copy">Debate</span>
                <strong>{formatDurationLabel(liveDebateMs)}</strong>
                <span className="teacher-live-sub">
                  {liveBattleSectionTotals.debate.length}{' '}
                  {liveBattleSectionTotals.debate.length === 1 ? 'debate' : 'debates'}
                </span>
              </div>
            </div>

            {liveBattleTotalMs > 0 && (
              <div className="teacher-live-time-bar" role="presentation">
                <div
                  className="teacher-live-bar-seg is-duel"
                  style={{ width: `${(liveDuelMs / liveBattleDenom) * 100}%` }}
                />
                <div
                  className="teacher-live-bar-seg is-roleplay"
                  style={{ width: `${(liveRolePlayMs / liveBattleDenom) * 100}%` }}
                />
                <div
                  className="teacher-live-bar-seg is-debate"
                  style={{ width: `${(liveDebateMs / liveBattleDenom) * 100}%` }}
                />
              </div>
            )}
          </article>

          <article className="bento-card" style={{ gap: '12px' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0 }}>Session History</h3>
            {studentLiveBattleEntries.length === 0 ? (
              <div className="empty-state-box">
                <p className="muted-copy">
                  {liveBattleTotalMs > 0
                    ? `Only total time spent is synced for ${selectedStudent.displayName}. Detailed match records stay on the student's browser only.`
                    : `No Live Battle duels, role plays, or debates recorded for ${selectedStudent.displayName} yet.`}
                </p>
              </div>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Section</th>
                      <th>Activity / Topic</th>
                      <th>Role / Result</th>
                      <th>Opponent</th>
                      <th>Details</th>
                      <th>Time Spent</th>
                      <th>Room</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentLiveBattleEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td>
                          <span
                            className={`status-tag teacher-section-tag is-${entry.section}`}
                          >
                            {entry.sectionLabel}
                          </span>
                        </td>
                        <td>{entry.title}</td>
                        <td>
                          {entry.detailLabel}
                          {!entry.completed && ' (Partial)'}
                        </td>
                        <td>
                          {entry.opponentName}
                          <span className="muted-copy" style={{ display: 'block', fontSize: '0.76rem' }}>
                            {entry.isLivePeer ? 'Live Peer' : 'AI Opponent'}
                          </span>
                        </td>
                        <td>{entry.metricsLabel}</td>
                        <td
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {formatTimerClock(entry.durationMs)} ({formatDurationLabel(entry.durationMs)})
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{entry.roomCode}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </section>
      )}

      {activeDetailSection === 'assignments' && (
        <section
          aria-label={`Assignments details for ${selectedStudent.studentId}`}
          style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}
        >
          <div className="section-header-row" style={{ marginBottom: 0 }}>
            <div className="row-wrap">
              <div className="skill-icon-box">
                <AssessmentsIcon size={18} />
              </div>
              <div>
                <h3>Assignments &amp; Submissions</h3>
                <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                  Published teacher assignment completion, section statuses, and per-question submission timings.
                </p>
              </div>
            </div>
          </div>

          <div className="responsive-two-col">
            <div className="section-pill-row">
              <span>Teacher Assignments</span>
              <strong>
                {teacherAssignments.length} assigned ({passedAssignmentsCount} passed ·{' '}
                {pendingAssignmentsCount} pending · {notStartedAssignmentsCount} not started)
              </strong>
            </div>
            <div className="section-pill-row">
              <span>Total Submissions</span>
              <strong>{selectedStudent.attempts.length}</strong>
            </div>
            <div className="section-pill-row">
              <span>Assignment &amp; Test Accuracy</span>
              <strong>
                {selectedStudent.accuracyPercent !== null
                  ? `${selectedStudent.accuracyPercent}% (${selectedStudent.totalCorrect}/${selectedStudent.totalQuestions})`
                  : 'No submissions'}
              </strong>
            </div>
            <div className="section-pill-row">
              <span>Total Time / Avg per Q</span>
              <strong
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {selectedStudent.attempts.length > 0
                  ? `${formatDurationLabel(selectedStudent.totalDurationMs)} (${
                      selectedStudent.avgQuestionMs !== null
                        ? `${formatDurationLabel(selectedStudent.avgQuestionMs)}/Q`
                        : 'N/A'
                    })`
                  : '0s'}
              </strong>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h4>Teacher-Published Assignments ({visibleTeacherAssignments.length})</h4>
            {teacherAssignments.length === 0 ? (
              <div className="empty-state-box">
                <h4>No Teacher Assignments Published Yet</h4>
                <p className="muted-copy">
                  Assignments published in Set Assignment appear here with per-student progress.
                </p>
              </div>
            ) : visibleTeacherAssignments.length === 0 ? (
              <div className="empty-state-box">
                <h4>No Assignments Match Current Search</h4>
                <p className="muted-copy">
                  Clear the top search filter to view all {teacherAssignments.length} published assignment(s).
                </p>
              </div>
            ) : (
              visibleTeacherAssignments.map((assignment) => {
                const report = selectedAssignmentStatuses.get(assignment.id);
                const dueLabel = formatDueDateLabel(assignment.dueDate);
                const overdue =
                  Boolean(dueLabel) &&
                  report?.status !== 'passed' &&
                  isDueDateOverdue(assignment.dueDate);
                const liveWin = getLiveAssignmentWindow(assignment.liveSchedule, liveNowMs);
                const liveStartLabel = formatLiveStartLabel(assignment.liveSchedule?.startsAt);
                return (
                  <article
                    key={assignment.id}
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
                    <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <strong>{assignment.title}</strong>
                        <div className="muted-copy" style={{ fontSize: '0.82rem' }}>
                          Skills: {assignment.skills.map((s) => SKILL_DISPLAY_LABELS[s]).join(', ')}
                          {assignment.topic ? ` · Topic: ${assignment.topic}` : ''}
                        </div>
                      </div>
                      <div className="row-wrap">
                        {liveWin && (
                          <span
                            className={`status-tag ${
                              liveWin.phase === 'live'
                                ? 'status-tag-passed'
                                : 'status-tag-neutral'
                            }`}
                          >
                            {liveWin.phase === 'live'
                              ? `Live Now · ${formatTimerClock(liveWin.msRemaining)} left`
                              : liveWin.phase === 'upcoming'
                                ? `Live: ${liveStartLabel ?? 'Scheduled'} (${liveWin.durationMinutes} min)`
                                : `Live Ended (${liveWin.durationMinutes} min)`}
                          </span>
                        )}
                        {dueLabel && (
                          <span
                            className={`status-tag ${
                              overdue ? 'status-tag-blocked' : 'status-tag-neutral'
                            }`}
                          >
                            Due: {dueLabel}
                            {overdue ? ' (Overdue)' : ''}
                          </span>
                        )}
                        {report?.status === 'passed' && (
                          <span className="status-tag status-tag-passed">Passed</span>
                        )}
                        {report?.status === 'blocked' && (
                          <span className="status-tag status-tag-blocked">
                            Pending ({report.blockingMistakes})
                          </span>
                        )}
                        {(!report || report.status === 'not-started') && (
                          <span className="status-tag status-tag-neutral">Not Started</span>
                        )}
                      </div>
                    </div>

                    {report?.latestAttempt && (
                      <div className="muted-copy" style={{ fontSize: '0.82rem' }}>
                        Latest Score: {report.latestAttempt.correctCount}/
                        {report.latestAttempt.totalQuestions} (
                        {Math.round(
                          (report.latestAttempt.correctCount /
                            Math.max(1, report.latestAttempt.totalQuestions)) *
                            100,
                        )}
                        %) · Time Taken: {formatDurationLabel(report.latestAttempt.totalDurationMs)}
                      </div>
                    )}

                    <ul className="section-breakdown-list">
                      {assignment.sections.length > 1 &&
                      assignment.sections.every((s) => s.difficulty !== 'mixed') ? (
                        assignment.sections.map((sec) => {
                          const secStat = report?.sectionStatuses.find(
                            (s: { sectionNumber: number }) => s.sectionNumber === sec.sectionNumber,
                          );
                          return (
                            <li key={sec.sectionNumber} className="section-pill-row">
                              <span>
                                Section {sec.sectionNumber} ({difficultyDisplayLabel(sec.difficulty)}) · {sec.questionCount}{' '}
                                Qs
                              </span>
                              <span
                                style={{
                                  fontFamily: 'var(--font-mono)',
                                  fontWeight: 700,
                                  color:
                                    secStat?.status === 'passed'
                                      ? 'var(--accent-lime-text)'
                                      : secStat?.status === 'blocked'
                                        ? 'var(--accent-orange-text)'
                                        : 'var(--text-muted)',
                                }}
                              >
                                {secStat?.status === 'passed'
                                  ? 'Passed'
                                  : secStat?.status === 'blocked'
                                    ? `${secStat.blockingMistakes} to clear`
                                    : 'Not started'}
                              </span>
                            </li>
                          );
                        })
                      ) : (
                        <li className="section-pill-row">
                          <span>
                            {assignment.sections.reduce((acc, s) => acc + s.questionCount, 0) > 0
                              ? `${assignment.sections.reduce((acc, s) => acc + s.questionCount, 0)} Qs`
                              : assignment.skills.map((s) => SKILL_DISPLAY_LABELS[s]).join(' & ')}
                          </span>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 700,
                              color:
                                report?.status === 'passed'
                                  ? 'var(--accent-lime-text)'
                                  : report?.status === 'blocked'
                                    ? 'var(--accent-orange-text)'
                                    : 'var(--text-muted)',
                            }}
                          >
                            {report?.status === 'passed'
                              ? 'Passed'
                              : report?.status === 'blocked'
                                ? `${report.blockingMistakes} to clear`
                                : 'Not started'}
                          </span>
                        </li>
                      )}
                    </ul>
                  </article>
                );
              })
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h4>
                  Student Submissions &amp; Time Taken Per Question ({studentVisibleAttempts.length})
                </h4>
                <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                  Every submitted assessment and practice session includes level, score, total time, and exact time spent on each question.
                </p>
              </div>
              <div className="row-wrap" style={{ gap: '8px' }}>
                <label className="filter-pill-wrap" htmlFor="teacher-assignment-question-status">
                  <span className="filter-pill-prefix">Status:</span>
                  <select
                    id="teacher-assignment-question-status"
                    aria-label="Filter assignment questions by status"
                    className="filter-pill-select"
                    value={questionStatusFilter}
                    onChange={(e) => setQuestionStatusFilter(e.target.value as QuestionStatusFilter)}
                  >
                    <option value="all">All Questions</option>
                    <option value="correct">Correct</option>
                    <option value="wrong">Wrong</option>
                    <option value="pending">Pending Mistakes</option>
                    <option value="cleared">Cleared Mistakes</option>
                  </select>
                </label>
                <label className="filter-pill-wrap" htmlFor="teacher-assignment-question-level">
                  <span className="filter-pill-prefix">Level:</span>
                  <select
                    id="teacher-assignment-question-level"
                    aria-label="Filter assignment questions by level"
                    className="filter-pill-select"
                    value={questionLevelFilter}
                    onChange={(e) => setQuestionLevelFilter(e.target.value as 'all' | '1' | '2' | '3')}
                  >
                    <option value="all">All Levels</option>
                    <option value="1">Level 1 · Foundational</option>
                    <option value="2">Level 2 · Independent</option>
                    <option value="3">Level 3 · Proficient</option>
                  </select>
                </label>
              </div>
            </div>

            {selectedStudent.attempts.length === 0 ? (
              <div className="empty-state-box">
                <h4>No Student Submissions Yet</h4>
                <p className="muted-copy">
                  When this student completes an assignment or practice test, their full details and per-question timers appear here.
                </p>
              </div>
            ) : studentVisibleAttempts.length === 0 ? (
              <div className="empty-state-box">
                <h4>No Submissions Match Current Search</h4>
                <p className="muted-copy">
                  Clear the top search filter to view all {selectedStudent.attempts.length} submission(s).
                </p>
              </div>
            ) : (
              studentVisibleAttempts.map((attempt) => {
                const scorePct = Math.round(
                  (attempt.correctCount / Math.max(1, attempt.totalQuestions)) * 100,
                );
                const allDetails = attempt.questionDetails ?? [];
                const details = allDetails.filter((d) => {
                  if (
                    questionLevelFilter !== 'all' &&
                    String(difficultyToLevelNumber(d.difficulty)) !== questionLevelFilter
                  ) {
                    return false;
                  }
                  const mStatus = resolveMistakeStatus(attempt.assignmentId, d.questionId);
                  return matchesQuestionStatusFilter(d, mStatus, questionStatusFilter);
                });
                const isTeacherAssignment = teacherAssignments.some(
                  (a) => a.id === attempt.assignmentId,
                );
                return (
                  <article
                    key={attempt.id}
                    style={{
                      padding: '18px',
                      borderRadius: 'var(--radius-tile)',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-card-hover)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: '10px',
                      }}
                    >
                      <div>
                        <h5 style={{ fontSize: '1.05rem' }}>{attempt.assignmentTitle}</h5>
                        <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                          Started {new Date(attempt.startedAt).toLocaleString()} · Submitted{' '}
                          {new Date(attempt.completedAt).toLocaleString()}
                        </p>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          gap: '8px',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                        }}
                      >
                        <span className="status-tag status-tag-neutral">
                          {isTeacherAssignment ? 'Teacher Assignment' : 'Skill / Topic Practice'}
                        </span>
                        <span
                          className={`status-tag ${
                            attempt.wrongCount > 0 ? 'status-tag-blocked' : 'status-tag-passed'
                          }`}
                        >
                          Score: {attempt.correctCount}/{attempt.totalQuestions} ({scorePct}%)
                        </span>
                        <span className="status-tag status-tag-neutral">
                          Total Time: {formatDurationLabel(attempt.totalDurationMs)}
                        </span>
                        {attempt.integrityFlags && attempt.integrityFlags.length > 0 && (
                          <span className="status-tag status-tag-blocked">
                            Integrity Flag: {attempt.integrityFlags.join('; ')}
                          </span>
                        )}
                      </div>
                    </div>

                    {allDetails.length === 0 ? (
                      <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                        Legacy attempt summary: {attempt.questionIds.length} question(s),{' '}
                        {attempt.wrongQuestionIds.length} wrong.
                      </p>
                    ) : details.length === 0 ? (
                      <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                        No matching questions
                        {questionLevelFilter !== 'all' ? ` at Level ${questionLevelFilter}` : ''}
                        {questionStatusFilter !== 'all'
                          ? ` (${QUESTION_STATUS_LABELS[questionStatusFilter]})`
                          : ''}{' '}
                        in this submission.
                      </p>
                    ) : (
                      <div
                        className="data-table-wrap"
                        tabIndex={0}
                        role="region"
                        aria-label={`Per-question timing for ${attempt.assignmentTitle}`}
                      >
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th scope="col">#</th>
                              <th scope="col">Level &amp; Skill</th>
                              <th scope="col">Topic</th>
                              <th scope="col">Question</th>
                              <th scope="col">Student Answer</th>
                              <th scope="col">Correct Answer</th>
                              <th scope="col">Result</th>
                              <th scope="col">Time Taken</th>
                            </tr>
                          </thead>
                          <tbody>
                            {details.map((d, qIdx) => {
                              const chosenLabel =
                                d.selectedIndex === -1
                                  ? 'Skipped'
                                  : `${OPTION_LETTERS[d.selectedIndex]}. ${
                                      d.options[d.selectedIndex] ?? ''
                                    }`;
                              const correctLabel = `${OPTION_LETTERS[d.correctIndex]}. ${
                                d.options[d.correctIndex] ?? ''
                              }`;
                              const mistakeStatus = resolveMistakeStatus(
                                attempt.assignmentId,
                                d.questionId,
                              );
                              return (
                                <tr key={`${attempt.id}-${d.questionId}-${qIdx}`}>
                                  <td style={{ fontFamily: 'var(--font-mono)' }}>{qIdx + 1}</td>
                                  <td>
                                    {formatQuestionLevelLabel(d.difficulty)} · Sec {d.sectionNumber} ·{' '}
                                    {SKILL_META[d.skill].label}
                                  </td>
                                  <td>{d.topic}</td>
                                  <td>{d.prompt}</td>
                                  <td>{chosenLabel}</td>
                                  <td>{correctLabel}</td>
                                  <td>
                                    <div className="result-badges-cell">
                                      <span
                                        className={`status-tag ${
                                          d.isCorrect ? 'status-tag-passed' : 'status-tag-blocked'
                                        }`}
                                      >
                                        {d.isCorrect
                                          ? 'Correct'
                                          : d.selectedIndex === -1
                                            ? 'Blank'
                                            : 'Wrong'}
                                      </span>
                                      {!d.isCorrect && mistakeStatus && (
                                        <span
                                          className={`status-tag ${
                                            mistakeStatus === 'cleared'
                                              ? 'status-tag-passed'
                                              : 'status-tag-neutral'
                                          }`}
                                        >
                                          {mistakeStatus === 'cleared' ? 'Cleared' : 'Pending'}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td
                                    style={{
                                      fontFamily: 'var(--font-mono)',
                                      fontVariantNumeric: 'tabular-nums',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {formatTimerClock(d.timeSpentMs)} (
                                    {formatDurationLabel(d.timeSpentMs)})
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}
    </div>
  );
}
