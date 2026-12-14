import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HeaderNav } from './components/HeaderNav';
import { HomeDashboard } from './components/HomeDashboard';
import { MistakesView } from './components/MistakesView';
import { AssessmentsView } from './components/AssessmentsView';
import { TeacherStudio } from './components/TeacherStudio';
import { TestRunner } from './components/TestRunner';
import {
  addAssignment,
  addQuestionsToBank,
  recordAssessmentSubmission,
  recordMistakeRetry,
  removeAssignment,
  removeQuestionFromBank,
  resetSeenHistory,
  updateReminderSettings,
} from './domain/actions';
import {
  buildMistakeReminders,
  computeAssignmentStatuses,
  computeSkillLevels,
} from './domain/levels';
import { buildThreeSectionAssessment, type BuiltAssessment } from './domain/picker';
import {
  broadcastWorkspaceUpdate,
  createSyncChannel,
  loadWorkspaceState,
  saveWorkspaceState,
} from './domain/storage';
import { useCopyPasteGuard } from './hooks/useCopyPasteGuard';
import { useTheme } from './hooks/useTheme';
import type {
  ActiveSkill,
  AppRole,
  Assignment,
  LanguaLabState,
  MistakeRecord,
  Question,
  ReminderSettings,
  SectionNumber,
  StudentTab,
} from './types/domain';

type ActiveRunner =
  | { kind: 'assessment'; sessionKey: number; built: BuiltAssessment; submitted: boolean }
  | { kind: 'clearance'; sessionKey: number; mistakes: MistakeRecord[] }
  | null;

interface ClearanceRequest {
  assignmentId?: string;
  sectionNumber?: SectionNumber;
}

export function App() {
  const [{ state, storageWarning }, setWorkspace] = useState(() => loadWorkspaceState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const runnerSeqRef = useRef(1);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [role, setRole] = useState<AppRole>('student');
  const [activeTab, setActiveTab] = useState<StudentTab>('home');
  const [runner, setRunner] = useState<ActiveRunner>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [activeReminderToast, setActiveReminderToast] = useState<string | null>(null);
  const [pendingClearancePrompt, setPendingClearancePrompt] = useState<{
    open: boolean;
    filter?: ClearanceRequest;
  }>({ open: false });

  const { preference: themePreference, setPreference: setThemePreference } = useTheme();

  const commitState = useCallback((nextState: LanguaLabState) => {
    stateRef.current = nextState;
    const err = saveWorkspaceState(nextState);
    setSaveError(err);
    broadcastWorkspaceUpdate();
    setWorkspace((prevWrap) => ({ ...prevWrap, state: nextState }));
  }, []);

  const updateState = useCallback(
    (updater: (prev: LanguaLabState) => LanguaLabState) => {
      setWorkspace((prevWrap) => {
        const nextState = updater(prevWrap.state);
        stateRef.current = nextState;
        const err = saveWorkspaceState(nextState);
        setSaveError(err);
        broadcastWorkspaceUpdate();
        return { ...prevWrap, state: nextState };
      });
    },
    [],
  );

  const handleBlockedIntegrityAttempt = useCallback(() => {
    setWorkspace((prevWrap) => {
      const nextState = {
        ...prevWrap.state,
        integrityBlockedCount: prevWrap.state.integrityBlockedCount + 1,
      };
      stateRef.current = nextState;
      saveWorkspaceState(nextState);
      return { ...prevWrap, state: nextState };
    });
  }, []);

  const copyGuard = useCopyPasteGuard(role, handleBlockedIntegrityAttempt);

  useEffect(() => {
    return createSyncChannel(() => {
      setWorkspace(loadWorkspaceState());
    });
  }, []);

  const skillLevels = useMemo(() => computeSkillLevels(state), [state]);
  const assignmentStatuses = useMemo(
    () => computeAssignmentStatuses(state.assignments, state.attempts, state.mistakes),
    [state.assignments, state.attempts, state.mistakes],
  );
  const unresolvedMistakes = useMemo(
    () => state.mistakes.filter((m) => m.status === 'unresolved'),
    [state.mistakes],
  );
  const reminders = useMemo(() => buildMistakeReminders(state.mistakes), [state.mistakes]);

  const emitReminderNudge = useCallback(() => {
    const current = stateRef.current;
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
    state.reminderSettings.enabled,
    state.reminderSettings.cadenceMinutes,
    state.reminderSettings.browserNotifications,
    state.reminderSettings.snoozedUntil,
    unresolvedMistakes.length,
    emitReminderNudge,
  ]);

  useEffect(() => {
    if (runner) {
      document.title =
        runner.kind === 'clearance'
          ? 'Mistake Clearance | LanguaLab'
          : `${runner.built.assignmentTitle} | LanguaLab`;
    } else if (role === 'teacher') {
      document.title = 'Teacher Classroom | LanguaLab';
    } else if (activeTab === 'mistakes') {
      document.title = `Mistakes (${unresolvedMistakes.length}) | LanguaLab`;
    } else if (activeTab === 'assessments') {
      document.title = 'Assessments | LanguaLab';
    } else {
      document.title = 'LanguaLab | Language Mastery & Mistake Clearance Studio';
    }
  }, [runner, role, activeTab, unresolvedMistakes.length]);

  const isAssessmentInProgress =
    runner?.kind === 'assessment' && !runner.submitted && runner.built.allQuestions.length > 0;

  const handleStartAssignment = (assignment: Assignment) => {
    const built = buildThreeSectionAssessment(stateRef.current.bank, assignment, stateRef.current.seenQuestionIds);
    const sessionKey = ++runnerSeqRef.current;
    setPendingClearancePrompt({ open: false });
    setRole('student');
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
    const matching = stateRef.current.mistakes.filter((m) => {
      if (m.status !== 'unresolved') return false;
      if (filter?.assignmentId && m.assignmentId !== filter.assignmentId) return false;
      if (filter?.sectionNumber && m.sectionNumber !== filter.sectionNumber) return false;
      return true;
    });
    setActiveReminderToast(null);
    if (matching.length === 0) {
      setRunner(null);
      setActiveTab('mistakes');
      return;
    }
    const sessionKey = ++runnerSeqRef.current;
    setRole('student');
    setRunner({ kind: 'clearance', sessionKey, mistakes: matching });
  };

  const handleStartMistakeClearance = (filter?: ClearanceRequest) => {
    if (isAssessmentInProgress) {
      setPendingClearancePrompt({ open: true, filter });
      return;
    }
    launchMistakeClearance(filter);
  };

  const handleSubmitAssessment = (answers: Record<string, number>, startedAt: string) => {
    if (!runner || runner.kind !== 'assessment') {
      throw new Error('No active assessment session.');
    }
    const res = recordAssessmentSubmission(stateRef.current, {
      assignmentId: runner.built.assignmentId,
      assignmentTitle: runner.built.assignmentTitle,
      startedAt,
      items: runner.built.allQuestions,
      answers,
    });
    commitState(res.nextState);
    setPendingClearancePrompt({ open: false });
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
    updateState((prev) => resetSeenHistory(prev, skills));
  };

  const handleUpdateReminderSettings = (patch: Partial<ReminderSettings>) => {
    updateState((prev) => updateReminderSettings(prev, patch));
  };

  return (
    <div className={`app-shell ${role === 'student' ? 'student-protected' : ''}`}>
      <HeaderNav
        role={role}
        activeTab={activeTab}
        unresolvedMistakeCount={unresolvedMistakes.length}
        reminderCount={reminders.length}
        isTesting={runner !== null}
        themePreference={themePreference}
        onChangeRole={(nextRole) => {
          setPendingClearancePrompt({ open: false });
          setRunner(null);
          setRole(nextRole);
        }}
        onSelectTab={(tab) => {
          setPendingClearancePrompt({ open: false });
          setRunner(null);
          setActiveTab(tab);
        }}
        onOpenReminders={() => setRemindersOpen(true)}
        onChangeTheme={setThemePreference}
      />

      <main id="main-content" className="main-container" tabIndex={-1}>
        {(storageWarning || saveError) && (
          <div
            role="alert"
            style={{
              marginBottom: '1rem',
              padding: '0.8rem 1rem',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-mistake-soft)',
              border: '1px solid var(--accent-mistake)',
              color: 'var(--accent-mistake-text)',
              fontWeight: 600,
            }}
          >
            {saveError ?? storageWarning}
          </div>
        )}

        {runner ? (
          runner.kind === 'assessment' ? (
            <TestRunner
              key={runner.sessionKey}
              mode="assessment"
              assessment={runner.built}
              onSubmitAssessment={handleSubmitAssessment}
              onExit={() => {
                setPendingClearancePrompt({ open: false });
                setRunner(null);
              }}
              onGoToClearMistakes={(assignmentId) => {
                const pending = stateRef.current.mistakes.filter(
                  (m) => m.status === 'unresolved' && m.assignmentId === assignmentId,
                );
                if (pending.length > 0) {
                  setRunner({ kind: 'clearance', sessionKey: ++runnerSeqRef.current, mistakes: pending });
                } else {
                  setRunner(null);
                  setActiveTab('mistakes');
                }
              }}
            />
          ) : (
            <TestRunner
              key={runner.sessionKey}
              mode="clearance"
              mistakes={runner.mistakes}
              onRetryMistake={handleRetrySingleMistake}
              onExit={() => {
                setRunner(null);
                setActiveTab('mistakes');
              }}
            />
          )
        ) : role === 'teacher' ? (
          <TeacherStudio
            state={state}
            onAddQuestions={handleAddQuestions}
            onDeleteQuestion={handleDeleteQuestion}
            onPublishAssignment={handlePublishAssignment}
            onDeleteAssignment={handleDeleteAssignment}
          />
        ) : activeTab === 'home' ? (
          <HomeDashboard
            state={state}
            skillLevels={skillLevels}
            assignmentStatuses={assignmentStatuses}
            onStartAssignment={handleStartAssignment}
            onQuickPracticeSkill={handleQuickPracticeSkill}
            onStartMistakeClearance={handleStartMistakeClearance}
            onNavigateTab={setActiveTab}
          />
        ) : activeTab === 'mistakes' ? (
          <MistakesView
            mistakes={state.mistakes}
            reminderSettings={state.reminderSettings}
            onRetrySingleMistake={handleRetrySingleMistake}
            onStartMistakeQuiz={(filtered) =>
              setRunner({ kind: 'clearance', sessionKey: ++runnerSeqRef.current, mistakes: filtered })
            }
            onUpdateReminderSettings={handleUpdateReminderSettings}
            onTriggerReminderNow={emitReminderNudge}
          />
        ) : (
          <AssessmentsView
            state={state}
            assignmentStatuses={assignmentStatuses}
            onStartAssignment={handleStartAssignment}
            onStartMistakeClearance={(assignmentId) =>
              handleStartMistakeClearance({ assignmentId })
            }
            onResetSeenCycle={handleResetSeenCycle}
          />
        )}
      </main>

      {(copyGuard.lastNotice || activeReminderToast) && (
        <div className="toast-stack" aria-live="polite">
          {activeReminderToast && (
            <div className="reminder-toast" role="status">
              <div>
                <div className="integrity-toast-title" style={{ color: 'var(--brand-navy-text)' }}>
                  Mistake Clearance Reminder
                </div>
                <div className="integrity-toast-body">{activeReminderToast}</div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {isAssessmentInProgress && (
              <p
                role="note"
                style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-mistake-soft)',
                  border: '1px solid var(--accent-mistake)',
                  color: 'var(--accent-mistake-text)',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                }}
              >
                Assessment in progress: submit your current attempt first, or confirm abandoning unsaved answers before switching to Mistake Clearance.
              </p>
            )}
            <p className="muted-copy">
              To earn a Passed status on blocked sections, clear each pending mistake in the Mistakes tab:
            </p>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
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
    </div>
  );
}

export default App;
