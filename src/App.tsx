import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AssessmentsView } from './components/AssessmentsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HeaderNav } from './components/HeaderNav';
import { HomeDashboard } from './components/HomeDashboard';
import { LoginScreen } from './components/LoginScreen';
import { MistakesView } from './components/MistakesView';
import { SpeakingView } from './components/SpeakingView';
import { TeacherStudio } from './components/TeacherStudio';
import { TestRunner } from './components/TestRunner';
import { WorkspaceRail } from './components/WorkspaceRail';
import { WritingView } from './components/WritingView';
import {
  addAccessCredential,
  addAssignment,
  addQuestionsToBank,
  addSpeakingParagraph,
  addTopicQuestionSet,
  addWritingPrompt,
  markTeacherMessageRead,
  recordAssessmentSubmission,
  recordMistakeRetry,
  recordSpeakingAttempt,
  recordWritingSubmission,
  removeAccessCredential,
  removeAssignment,
  removeQuestionFromBank,
  removeSpeakingParagraph,
  removeTeacherMessage,
  removeWritingPrompt,
  resetSeenHistory,
  reviewSpeakingAttempt,
  reviewWritingSubmission,
  scopeStateForStudent,
  sendTeacherMessage,
  type SendTeacherMessagePayload,
  updateQuestionInBank,
  updateReminderSettings,
  upsertTopicMaterial,
} from './domain/actions';
import { normalizeAccessId } from './domain/accessIds';
import {
  buildMistakeReminders,
  computeAssignmentStatuses,
  computeSkillLevels,
} from './domain/levels';
import {
  buildThreeSectionAssessment,
  buildTopicPracticeAssessment,
  type BuiltAssessment,
} from './domain/picker';
import {
  broadcastWorkspaceUpdate,
  createSyncChannel,
  loadSession,
  loadWorkspaceState,
  saveSession,
  saveWorkspaceState,
} from './domain/storage';
import { useCopyPasteGuard } from './hooks/useCopyPasteGuard';
import type {
  AccessCredential,
  ActiveSkill,
  Assignment,
  LanguaLabState,
  MistakeRecord,
  Question,
  ReminderSettings,
  SectionNumber,
  SpeakingParagraph,
  StudentTab,
  TeacherTab,
  TopicMaterial,
  UserSession,
  WritingPrompt,
} from './types/domain';

type ActiveRunner =
  | { kind: 'assessment'; sessionKey: number; built: BuiltAssessment; submitted: boolean }
  | { kind: 'clearance'; sessionKey: number; mistakes: MistakeRecord[] }
  | null;

interface ClearanceRequest {
  assignmentId?: string;
  sectionNumber?: SectionNumber;
}

type PendingExitAction = 'exit-test' | 'sign-out' | null;

export function App() {
  const [{ state, storageWarning }, setWorkspace] = useState(() => loadWorkspaceState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const runnerSeqRef = useRef(1);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [session, setSession] = useState<UserSession | null>(() => loadSession());
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const sessionRoleRef = useRef(session?.role ?? null);
  sessionRoleRef.current = session?.role ?? null;

  const [studentTab, setStudentTab] = useState<StudentTab>('home');
  const [teacherTab, setTeacherTab] = useState<TeacherTab>('distribute');
  const [searchQuery, setSearchQuery] = useState('');
  const [runner, setRunner] = useState<ActiveRunner>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [activeReminderToast, setActiveReminderToast] = useState<string | null>(null);
  const [pendingClearancePrompt, setPendingClearancePrompt] = useState<{
    open: boolean;
    filter?: ClearanceRequest;
  }>({ open: false });
  const [pendingExitAction, setPendingExitAction] = useState<PendingExitAction>(null);

  const commitState = useCallback((nextState: LanguaLabState) => {
    stateRef.current = nextState;
    const err = saveWorkspaceState(nextState);
    setSaveError(err);
    broadcastWorkspaceUpdate();
    setWorkspace((prevWrap) => ({ ...prevWrap, state: nextState }));
  }, []);

  const updateState = useCallback(
    (updater: (prev: LanguaLabState) => LanguaLabState) => {
      const nextState = updater(stateRef.current);
      stateRef.current = nextState;
      const err = saveWorkspaceState(nextState);
      setSaveError(err);
      broadcastWorkspaceUpdate();
      setWorkspace((prevWrap) => ({ ...prevWrap, state: nextState }));
    },
    [],
  );

  const handleBlockedIntegrityAttempt = useCallback(() => {
    const currentSession = sessionRef.current;
    const studentKey =
      currentSession?.role === 'student' && currentSession.accessId
        ? normalizeAccessId(currentSession.accessId)
        : '';
    const prev = stateRef.current;
    const prevByStudent = prev.integrityBlockedByStudent ?? {};
    const nextByStudent = studentKey
      ? { ...prevByStudent, [studentKey]: (prevByStudent[studentKey] ?? 0) + 1 }
      : prevByStudent;
    const nextState: LanguaLabState = {
      ...prev,
      integrityBlockedCount: prev.integrityBlockedCount + 1,
      integrityBlockedByStudent: nextByStudent,
    };
    commitState(nextState);
  }, [commitState]);

  const copyGuard = useCopyPasteGuard(session?.role ?? null, handleBlockedIntegrityAttempt);

  useEffect(() => {
    return createSyncChannel(() => {
      const reloaded = loadWorkspaceState();
      stateRef.current = reloaded.state;
      setWorkspace(reloaded);
    });
  }, []);

  const studentScopedState = useMemo(
    () =>
      session?.role === 'student'
        ? scopeStateForStudent(state, session.accessId)
        : state,
    [state, session?.role, session?.accessId],
  );

  const skillLevels = useMemo(() => computeSkillLevels(studentScopedState), [studentScopedState]);
  const assignmentStatuses = useMemo(
    () =>
      computeAssignmentStatuses(
        studentScopedState.assignments,
        studentScopedState.attempts,
        studentScopedState.mistakes,
      ),
    [studentScopedState.assignments, studentScopedState.attempts, studentScopedState.mistakes],
  );
  const unresolvedMistakes = useMemo(
    () => studentScopedState.mistakes.filter((m) => m.status === 'unresolved'),
    [studentScopedState.mistakes],
  );
  const reminders = useMemo(
    () => buildMistakeReminders(studentScopedState.mistakes),
    [studentScopedState.mistakes],
  );
  const studentTeacherMessages = useMemo(() => {
    if (session?.role !== 'student' || !session.accessId) return [];
    const targetId = normalizeAccessId(session.accessId);
    return (state.teacherMessages ?? []).filter(
      (msg) => normalizeAccessId(msg.studentId) === targetId,
    );
  }, [session?.role, session?.accessId, state.teacherMessages]);
  const unreadStudentMessages = useMemo(
    () => studentTeacherMessages.filter((m) => !m.readAt),
    [studentTeacherMessages],
  );
  const featuredUnreadMessage = useMemo(
    () => unreadStudentMessages.find((m) => m.kind === 'warning') ?? unreadStudentMessages[0],
    [unreadStudentMessages],
  );

  const emitReminderNudge = useCallback(() => {
    if (sessionRoleRef.current !== 'student') return;
    const current = scopeStateForStudent(stateRef.current, sessionRef.current?.accessId);
    const pending = current.mistakes.filter((m) => m.status === 'unresolved');
    if (pending.length === 0) return;

    const currentReminders = buildMistakeReminders(current.mistakes);
    const body =
      currentReminders[0]?.message ??
      `You have ${pending.length} unresolved mistake(s) blocking section pass status.`;
    setActiveReminderToast(body);

    if (
      current.reminderSettings.browserNotifications &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      new Notification('LanguaLab Mistake Reminder', { body });
    }
  }, []);

  useEffect(() => {
    if (session?.role !== 'student') {
      setActiveReminderToast(null);
      setRemindersOpen(false);
      setPendingClearancePrompt({ open: false });
      return;
    }
    if (unresolvedMistakes.length === 0) {
      setActiveReminderToast(null);
      return;
    }
    if (!state.reminderSettings.enabled) return;

    const snoozedMs = state.reminderSettings.snoozedUntil
      ? new Date(state.reminderSettings.snoozedUntil).getTime() - Date.now()
      : 0;
    if (snoozedMs > 0) {
      const wakeTimer = window.setTimeout(emitReminderNudge, snoozedMs);
      return () => window.clearTimeout(wakeTimer);
    }

    const ms = state.reminderSettings.cadenceMinutes * 60 * 1000;
    const timer = window.setInterval(emitReminderNudge, ms);
    return () => window.clearInterval(timer);
  }, [
    session?.role,
    state.reminderSettings.enabled,
    state.reminderSettings.cadenceMinutes,
    state.reminderSettings.browserNotifications,
    state.reminderSettings.snoozedUntil,
    unresolvedMistakes.length,
    emitReminderNudge,
  ]);

  useEffect(() => {
    if (!session) {
      document.title = 'Sign In | LanguaLab';
    } else if (runner) {
      document.title =
        runner.kind === 'clearance'
          ? 'Mistake Clearance | LanguaLab'
          : `${runner.built.assignmentTitle} | LanguaLab`;
    } else if (session.role === 'teacher') {
      document.title = 'Teacher Studio | LanguaLab';
    } else if (studentTab === 'mistakes') {
      document.title = `Mistakes (${unresolvedMistakes.length}) | LanguaLab`;
    } else if (studentTab === 'assessments') {
      document.title = 'Assessments | LanguaLab';
    } else if (studentTab === 'writing') {
      document.title = 'Writing Practice | LanguaLab';
    } else if (studentTab === 'speaking') {
      document.title = 'Speaking Practice | LanguaLab';
    } else {
      document.title = 'LanguaLab | Language Mastery & Mistake Clearance Studio';
    }
  }, [session, runner, studentTab, unresolvedMistakes.length]);

  const isAssessmentInProgress =
    runner?.kind === 'assessment' && !runner.submitted && runner.built.allQuestions.length > 0;

  const handleSignIn = (nextSession: UserSession) => {
    const err = saveSession(nextSession);
    setSaveError(err);
    setSession(nextSession);
    setSearchQuery('');
    setRunner(null);
    setStudentTab('home');
    setTeacherTab('distribute');
    setRemindersOpen(false);
    setActiveReminderToast(null);
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
  };

  const performSignOut = () => {
    const err = saveSession(null);
    setSaveError(err);
    setSession(null);
    setSearchQuery('');
    setRunner(null);
    setStudentTab('home');
    setTeacherTab('distribute');
    setRemindersOpen(false);
    setActiveReminderToast(null);
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
  };

  const handleRequestSignOut = () => {
    if (isAssessmentInProgress) {
      setPendingExitAction('sign-out');
      return;
    }
    performSignOut();
  };

  const handleRequestExitTest = () => {
    if (isAssessmentInProgress) {
      setPendingExitAction('exit-test');
      return;
    }
    setPendingClearancePrompt({ open: false });
    setRunner(null);
  };

  const handleSelectStudentTab = (tab: StudentTab) => {
    setPendingClearancePrompt({ open: false });
    setRunner(null);
    setStudentTab(tab);
  };

  const handleSelectTeacherTab = (tab: TeacherTab) => {
    setPendingClearancePrompt({ open: false });
    setRunner(null);
    setTeacherTab(tab);
  };

  const handleQuickAction = () => {
    if (!session || runner !== null) return;
    if (session.role === 'student') {
      setPendingClearancePrompt({ open: false });
      setStudentTab('assessments');
      window.requestAnimationFrame(() => {
        document.getElementById('custom-builder-heading')?.focus();
      });
    } else {
      setTeacherTab('author');
      window.requestAnimationFrame(() => {
        document.getElementById('author-question-prompt')?.focus();
      });
    }
  };

  const handleStartAssignment = (assignment: Assignment) => {
    if (session?.role !== 'student') return;
    const scoped = scopeStateForStudent(stateRef.current, session.accessId);
    const built = buildThreeSectionAssessment(
      scoped.bank,
      assignment,
      scoped.seenQuestionIds,
    );
    const sessionKey = ++runnerSeqRef.current;
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
    setRunner({ kind: 'assessment', sessionKey, built, submitted: false });
  };

  const handleQuickPracticeSkill = (skill: ActiveSkill) => {
    const quickAssignment: Assignment = {
      id: `skill-${skill}-${Date.now()}`,
      title: `${skill.charAt(0).toUpperCase() + skill.slice(1)} 3-Section Drill`,
      description: `Targeted ${skill} questions distributed across Easy, Medium, and Hard sections.`,
      skills: [skill],
      sections: [
        { sectionNumber: 1, label: 'Section 1: Foundation', difficulty: 'easy', questionCount: 2 },
        { sectionNumber: 2, label: 'Section 2: Core Proficiency', difficulty: 'medium', questionCount: 2 },
        { sectionNumber: 3, label: 'Section 3: Mastery Challenge', difficulty: 'hard', questionCount: 2 },
      ],
      createdBy: 'curriculum',
      createdAt: new Date().toISOString(),
      preventRepeat: true,
    };
    handleStartAssignment(quickAssignment);
  };

  const launchMistakeClearance = (filter?: ClearanceRequest) => {
    if (sessionRoleRef.current !== 'student') return;
    const scoped = scopeStateForStudent(stateRef.current, sessionRef.current?.accessId);
    const matching = scoped.mistakes.filter((m) => {
      if (m.status !== 'unresolved') return false;
      if (filter?.assignmentId && m.assignmentId !== filter.assignmentId) return false;
      if (filter?.sectionNumber && m.sectionNumber !== filter.sectionNumber) return false;
      return true;
    });
    setActiveReminderToast(null);
    setPendingExitAction(null);
    if (matching.length === 0) {
      setRunner(null);
      setStudentTab('mistakes');
      return;
    }
    const sessionKey = ++runnerSeqRef.current;
    setRunner({ kind: 'clearance', sessionKey, mistakes: matching });
  };

  const handleStartMistakeClearance = (filter?: ClearanceRequest) => {
    if (session?.role !== 'student') return;
    if (isAssessmentInProgress) {
      setPendingClearancePrompt({ open: true, filter });
      return;
    }
    launchMistakeClearance(filter);
  };

  const handleSubmitAssessment = (
    answers: Record<string, number>,
    startedAt: string,
    timing?: { questionTimingsMs: Record<string, number>; totalDurationMs: number },
  ) => {
    if (!runner || runner.kind !== 'assessment') {
      throw new Error('No active assessment session.');
    }
    const res = recordAssessmentSubmission(stateRef.current, {
      assignmentId: runner.built.assignmentId,
      assignmentTitle: runner.built.assignmentTitle,
      startedAt,
      items: runner.built.allQuestions,
      answers,
      questionTimingsMs: timing?.questionTimingsMs,
      totalDurationMs: timing?.totalDurationMs,
      student: session
        ? {
            accessId: session.accessId,
            displayName: session.displayName,
            handle: session.handle,
          }
        : undefined,
    });
    commitState(res.nextState);
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
    setRunner((prev) =>
      prev && prev.kind === 'assessment' && prev.sessionKey === runner.sessionKey
        ? { ...prev, submitted: true }
        : prev,
    );
    return { attempt: res.attempt, newMistakes: res.newMistakes };
  };

  const handleRetrySingleMistake = (mistakeId: string, chosenIndex: 0 | 1 | 2 | 3) => {
    const res = recordMistakeRetry(stateRef.current, mistakeId, chosenIndex);
    commitState(res.nextState);
    return { cleared: res.cleared };
  };

  const handleAddQuestions = (questions: Question[]) => {
    updateState((prev) => addQuestionsToBank(prev, questions));
  };

  const handleUpdateQuestion = (question: Question) => {
    updateState((prev) => updateQuestionInBank(prev, question));
  };

  const handleDeleteQuestion = (questionId: string) => {
    updateState((prev) => removeQuestionFromBank(prev, questionId));
  };

  const handlePublishAssignment = (assignment: Assignment) => {
    updateState((prev) => addAssignment(prev, assignment));
  };

  const handleDeleteAssignment = (assignmentId: string) => {
    updateState((prev) => removeAssignment(prev, assignmentId));
  };

  const handleResetSeenCycle = (skills?: ActiveSkill[]) => {
    const studentId = sessionRef.current?.role === 'student' ? sessionRef.current.accessId : undefined;
    updateState((prev) => resetSeenHistory(prev, skills, studentId));
  };

  const handleUpdateReminderSettings = (patch: Partial<ReminderSettings>) => {
    updateState((prev) => updateReminderSettings(prev, patch));
  };

  const handleAddAccessId = (credential: AccessCredential) => {
    updateState((prev) => addAccessCredential(prev, credential));
  };

  const handleRemoveAccessId = (credentialId: string) => {
    updateState((prev) => removeAccessCredential(prev, credentialId));
  };

  const handleUpsertTopicMaterial = (material: TopicMaterial) => {
    updateState((prev) => upsertTopicMaterial(prev, material));
  };

  const handleAddTopicQuestionSet = (payload: {
    material?: TopicMaterial;
    questions: Question[];
  }) => {
    updateState((prev) => addTopicQuestionSet(prev, payload));
  };

  const handleSendTeacherMessage = (payload: SendTeacherMessagePayload) => {
    updateState((prev) => sendTeacherMessage(prev, payload));
  };

  const handleMarkMessageRead = (messageId: string) => {
    updateState((prev) => markTeacherMessageRead(prev, messageId));
  };

  const handleRemoveTeacherMessage = (messageId: string) => {
    updateState((prev) => removeTeacherMessage(prev, messageId));
  };

  const handleAddWritingPrompt = (prompt: WritingPrompt) => {
    updateState((prev) => addWritingPrompt(prev, prompt));
  };

  const handleRemoveWritingPrompt = (promptId: string) => {
    updateState((prev) => removeWritingPrompt(prev, promptId));
  };

  const handleSubmitWriting = (payload: {
    prompt: WritingPrompt;
    responseText: string;
    timeSpentMs: number;
  }) => {
    const res = recordWritingSubmission(stateRef.current, {
      ...payload,
      student: session
        ? {
            accessId: session.accessId,
            displayName: session.displayName,
            handle: session.handle,
          }
        : undefined,
    });
    commitState(res.nextState);
    return res.submission;
  };

  const handleReviewWritingSubmission = (submissionId: string, feedback: string) => {
    updateState((prev) => reviewWritingSubmission(prev, submissionId, feedback));
  };

  const handleAddSpeakingParagraph = (paragraph: SpeakingParagraph) => {
    updateState((prev) => addSpeakingParagraph(prev, paragraph));
  };

  const handleRemoveSpeakingParagraph = (paragraphId: string) => {
    updateState((prev) => removeSpeakingParagraph(prev, paragraphId));
  };

  const handleSubmitSpeaking = (payload: {
    paragraph: SpeakingParagraph;
    spokenTranscript: string;
    durationMs: number;
    recognitionUsed: boolean;
  }) => {
    const res = recordSpeakingAttempt(stateRef.current, {
      ...payload,
      student: session
        ? {
            accessId: session.accessId,
            displayName: session.displayName,
            handle: session.handle,
          }
        : undefined,
    });
    commitState(res.nextState);
    return res.attempt;
  };

  const handleReviewSpeakingAttempt = (attemptId: string, feedback: string) => {
    updateState((prev) => reviewSpeakingAttempt(prev, attemptId, feedback));
  };

  const handlePracticeTopic = (topicName: string) => {
    if (session?.role !== 'student') return;
    const scoped = scopeStateForStudent(stateRef.current, session.accessId);
    const built = buildTopicPracticeAssessment(
      scoped.bank,
      topicName,
      scoped.seenQuestionIds,
    );
    const sessionKey = ++runnerSeqRef.current;
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
    setRunner({ kind: 'assessment', sessionKey, built, submitted: false });
  };

  if (session === null) {
    return <LoginScreen state={state} onSignIn={handleSignIn} />;
  }

  return (
    <div className={`app-shell ${session.role === 'student' ? 'student-protected' : ''}`}>
      <HeaderNav
        session={session}
        studentTab={studentTab}
        teacherTab={teacherTab}
        unresolvedMistakeCount={unresolvedMistakes.length}
        reminderCount={reminders.length}
        teacherBankCount={state.bank.length}
        studentAttemptCount={state.attempts.length}
        writingPromptCount={(state.writingPrompts ?? []).length}
        speakingParagraphCount={(state.speakingParagraphs ?? []).length}
        isTesting={runner !== null}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectStudentTab={handleSelectStudentTab}
        onSelectTeacherTab={handleSelectTeacherTab}
        onOpenReminders={() => setRemindersOpen(true)}
        onExitTest={handleRequestExitTest}
        onSignOut={handleRequestSignOut}
      />

      <div className="shell-workspace-body">
        <WorkspaceRail
          role={session.role}
          studentTab={studentTab}
          teacherTab={teacherTab}
          isTesting={runner !== null}
          onSelectStudentTab={handleSelectStudentTab}
          onSelectTeacherTab={handleSelectTeacherTab}
          onOpenReminders={() => setRemindersOpen(true)}
          onQuickAction={handleQuickAction}
        />

        <main id="main-content" className="main-container" tabIndex={-1}>
          {(storageWarning || saveError) && (
            <div role="alert" className="alert-inline-error">
              {saveError ?? storageWarning}
            </div>
          )}

          {session.role === 'student' &&
            !runner &&
            studentTab !== 'home' &&
            featuredUnreadMessage && (
              <div
                role="status"
                className={
                  featuredUnreadMessage.kind === 'warning'
                    ? 'alert-inline-error'
                    : 'alert-inline-pass'
                }
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <span>
                  <strong>
                    {featuredUnreadMessage.kind === 'warning'
                      ? 'Teacher Warning'
                      : 'Teacher Remark'}
                    :
                  </strong>{' '}
                  {featuredUnreadMessage.message}
                </span>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleMarkMessageRead(featuredUnreadMessage.id)}
                  >
                    Acknowledge
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setStudentTab('home')}
                  >
                    View All ({unreadStudentMessages.length})
                  </button>
                </div>
              </div>
            )}

          {session.role === 'teacher' ? (
            <TeacherStudio
              state={state}
              session={session}
              activeTab={teacherTab}
              searchQuery={searchQuery}
              onChangeTab={handleSelectTeacherTab}
              onAddQuestions={handleAddQuestions}
              onUpdateQuestion={handleUpdateQuestion}
              onDeleteQuestion={handleDeleteQuestion}
              onUpsertTopicMaterial={handleUpsertTopicMaterial}
              onAddTopicQuestionSet={handleAddTopicQuestionSet}
              onPublishAssignment={handlePublishAssignment}
              onDeleteAssignment={handleDeleteAssignment}
              onAddAccessId={handleAddAccessId}
              onRemoveAccessId={handleRemoveAccessId}
              onSendTeacherMessage={handleSendTeacherMessage}
              onRemoveTeacherMessage={handleRemoveTeacherMessage}
              onAddWritingPrompt={handleAddWritingPrompt}
              onRemoveWritingPrompt={handleRemoveWritingPrompt}
              onReviewWritingSubmission={handleReviewWritingSubmission}
              onAddSpeakingParagraph={handleAddSpeakingParagraph}
              onRemoveSpeakingParagraph={handleRemoveSpeakingParagraph}
              onReviewSpeakingAttempt={handleReviewSpeakingAttempt}
            />
          ) : runner ? (
            runner.kind === 'assessment' ? (
              <TestRunner
                key={runner.sessionKey}
                mode="assessment"
                assessment={runner.built}
                bank={state.bank}
                topicMaterials={state.topicMaterials}
                onSubmitAssessment={handleSubmitAssessment}
                onExit={() => {
                  setPendingClearancePrompt({ open: false });
                  setPendingExitAction(null);
                  setRunner(null);
                }}
                onGoToClearMistakes={(assignmentId) => {
                  const scoped = scopeStateForStudent(stateRef.current, sessionRef.current?.accessId);
                  const pending = scoped.mistakes.filter(
                    (m) => m.status === 'unresolved' && m.assignmentId === assignmentId,
                  );
                  if (pending.length > 0) {
                    setRunner({
                      kind: 'clearance',
                      sessionKey: ++runnerSeqRef.current,
                      mistakes: pending,
                    });
                  } else {
                    setRunner(null);
                    setStudentTab('mistakes');
                  }
                }}
              />
            ) : (
              <TestRunner
                key={runner.sessionKey}
                mode="clearance"
                mistakes={runner.mistakes}
                bank={state.bank}
                topicMaterials={state.topicMaterials}
                onRetryMistake={handleRetrySingleMistake}
                onExit={() => {
                  setPendingExitAction(null);
                  setRunner(null);
                  setStudentTab('mistakes');
                }}
              />
            )
          ) : studentTab === 'home' ? (
            <HomeDashboard
              state={studentScopedState}
              skillLevels={skillLevels}
              teacherMessages={studentTeacherMessages}
              searchQuery={searchQuery}
              onQuickPracticeSkill={handleQuickPracticeSkill}
              onStartMistakeClearance={handleStartMistakeClearance}
              onNavigateTab={setStudentTab}
              onMarkMessageRead={handleMarkMessageRead}
            />
          ) : studentTab === 'mistakes' ? (
            <MistakesView
              mistakes={studentScopedState.mistakes}
              bank={studentScopedState.bank}
              topicMaterials={studentScopedState.topicMaterials}
              reminderSettings={studentScopedState.reminderSettings}
              searchQuery={searchQuery}
              onRetrySingleMistake={handleRetrySingleMistake}
              onStartMistakeQuiz={(filtered) =>
                setRunner({
                  kind: 'clearance',
                  sessionKey: ++runnerSeqRef.current,
                  mistakes: filtered,
                })
              }
              onPracticeTopic={handlePracticeTopic}
              onUpdateReminderSettings={handleUpdateReminderSettings}
              onTriggerReminderNow={emitReminderNudge}
            />
          ) : studentTab === 'writing' ? (
            <WritingView
              prompts={studentScopedState.writingPrompts ?? []}
              submissions={studentScopedState.writingSubmissions ?? []}
              classroomName={studentScopedState.classroomName}
              searchQuery={searchQuery}
              onSubmitWriting={handleSubmitWriting}
            />
          ) : studentTab === 'speaking' ? (
            <SpeakingView
              paragraphs={studentScopedState.speakingParagraphs ?? []}
              attempts={studentScopedState.speakingAttempts ?? []}
              classroomName={studentScopedState.classroomName}
              searchQuery={searchQuery}
              onSubmitSpeaking={handleSubmitSpeaking}
            />
          ) : (
            <AssessmentsView
              state={studentScopedState}
              assignmentStatuses={assignmentStatuses}
              searchQuery={searchQuery}
              onStartAssignment={handleStartAssignment}
              onStartMistakeClearance={(assignmentId) =>
                handleStartMistakeClearance({ assignmentId })
              }
              onResetSeenCycle={handleResetSeenCycle}
            />
          )}
        </main>
      </div>

      {session.role === 'student' &&
        (copyGuard.lastNotice || activeReminderToast || (runner !== null && featuredUnreadMessage)) && (
        <div className="toast-stack" aria-live="polite">
          {runner !== null && featuredUnreadMessage && (
            <div
              className={featuredUnreadMessage.kind === 'warning' ? 'integrity-toast' : 'reminder-toast'}
              role="status"
            >
              <div>
                <div
                  className="integrity-toast-title"
                  style={
                    featuredUnreadMessage.kind === 'warning'
                      ? undefined
                      : { color: 'var(--accent-lime-text)' }
                  }
                >
                  {featuredUnreadMessage.kind === 'warning' ? 'Teacher Warning' : 'Teacher Remark'}
                </div>
                <div className="integrity-toast-body">{featuredUnreadMessage.message}</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleMarkMessageRead(featuredUnreadMessage.id)}
              >
                Acknowledge
              </button>
            </div>
          )}
          {activeReminderToast && (
            <div className="reminder-toast" role="status">
              <div>
                <div className="integrity-toast-title" style={{ color: 'var(--accent-lime-text)' }}>
                  Mistake Clearance Reminder
                </div>
                <div className="integrity-toast-body">{activeReminderToast}</div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-mistake btn-sm"
                  onClick={() => handleStartMistakeClearance()}
                >
                  Clear Mistakes Now
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setActiveReminderToast(null)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {copyGuard.lastNotice && (
            <div className="integrity-toast" role="status">
              <div>
                <div className="integrity-toast-title">Copy-Paste Guard Active</div>
                <div className="integrity-toast-body">{copyGuard.lastNotice}</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={copyGuard.clearNotice}
                aria-label="Dismiss integrity notice"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}

      {session.role === 'student' && (
        <>
          <ConfirmDialog
            open={remindersOpen}
            title="Mistake Clearance Reminders"
            confirmLabel={unresolvedMistakes.length > 0 ? 'Clear Pending Mistakes' : 'Close'}
            cancelLabel="Close"
            showCancel={unresolvedMistakes.length > 0}
            confirmTone={unresolvedMistakes.length > 0 ? 'mistake' : 'primary'}
            onConfirm={() => {
              setRemindersOpen(false);
              if (unresolvedMistakes.length > 0) {
                handleStartMistakeClearance();
              }
            }}
            onCancel={() => setRemindersOpen(false)}
          >
            {reminders.length === 0 ? (
              <p className="muted-copy">
                No active section blockers. You have zero pending mistakes across all sections and tests.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {isAssessmentInProgress && (
                  <p role="note" className="alert-inline-error">
                    Assessment in progress: submit your current attempt first, or confirm abandoning unsaved answers before switching to Mistake Clearance.
                  </p>
                )}
                <p className="muted-copy">
                  To earn a Passed status on blocked sections, clear each pending mistake in the Mistakes tab:
                </p>
                <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {reminders.map((rem) => (
                    <li key={rem.key} style={{ fontSize: '0.9rem' }}>
                      {rem.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </ConfirmDialog>

          <ConfirmDialog
            open={pendingClearancePrompt.open}
            title="Leave active assessment to clear mistakes?"
            confirmLabel="Discard Answers & Clear Mistakes"
            cancelLabel="Return to Assessment"
            confirmTone="mistake"
            onConfirm={() => {
              const filter = pendingClearancePrompt.filter;
              setPendingClearancePrompt({ open: false });
              launchMistakeClearance(filter);
            }}
            onCancel={() => setPendingClearancePrompt({ open: false })}
          >
            <p className="muted-copy">
              Your current assessment answers have not been submitted yet. Switching to Mistake Clearance now will discard your in-progress answers.
            </p>
          </ConfirmDialog>
        </>
      )}

      <ConfirmDialog
        open={pendingExitAction !== null}
        title={
          pendingExitAction === 'sign-out'
            ? 'Leave active assessment and sign out?'
            : 'Leave active assessment?'
        }
        confirmLabel={
          pendingExitAction === 'sign-out'
            ? 'Discard Answers & Sign Out'
            : 'Discard Answers & Exit'
        }
        cancelLabel="Return to Assessment"
        confirmTone="mistake"
        onConfirm={() => {
          const action = pendingExitAction;
          setPendingExitAction(null);
          if (action === 'sign-out') {
            performSignOut();
          } else {
            setPendingClearancePrompt({ open: false });
            setRunner(null);
          }
        }}
        onCancel={() => setPendingExitAction(null)}
      >
        <p className="muted-copy">
          Your current assessment answers have not been submitted yet. Leaving now will discard your in-progress answers.
        </p>
      </ConfirmDialog>
    </div>
  );
}

export default App;
