import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AboutUsDialog } from './components/AboutUsView';
import { AssessmentsView } from './components/AssessmentsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ContactSupportDialog } from './components/ContactSupportDialog';
import { HeaderNav } from './components/HeaderNav';
import { HomeDashboard } from './components/HomeDashboard';
import { IdleLettersPlayground } from './components/IdleLettersPlayground';
import { LeaderboardView } from './components/LeaderboardView';
import { LiveBattleView } from './components/LiveBattleView';
import { LoginLettersBackdrop } from './components/LoginLettersBackdrop';
import { LoginScreen } from './components/LoginScreen';
import { MistakesView } from './components/MistakesView';
import { PasswordChangeDialog } from './components/PasswordChangeDialog';
import { PracticeAgainView } from './components/PracticeAgainView';
import { QuickAnnouncementDialog } from './components/QuickAnnouncementDialog';
import { SiteCornerControls } from './components/SiteCornerControls';
import { SkillDetailView } from './components/SkillDetailView';
import { SpeakingView } from './components/SpeakingView';
import { StartupAdminConsole } from './components/StartupAdminConsole';
import { TeacherStudio } from './components/TeacherStudio';
import { TestRunner } from './components/TestRunner';
import { WorkspaceRail } from './components/WorkspaceRail';
import { WritingView } from './components/WritingView';
import {
  addAssignment,
  addQuestionsToBank,
  addSpeakingParagraph,
  addTopicQuestionSet,
  addWritingPrompt,
  allocateStudentsInState,
  issueTeacherInState,
  markAllTeacherMessagesRead,
  markTeacherMessageRead,
  recordAssessmentSubmission,
  recordLiveArenaSession,
  recordLiveBattle,
  recordMistakeRetry,
  recordSpeakingAttempt,
  recordWritingSubmission,
  registerInstituteInState,
  removeAccessCredential,
  removeAssignment,
  removeProgressionDeadline,
  removeQuestionFromBank,
  removeSpeakingParagraph,
  removeTeacherMessage,
  removeWritingPrompt,
  resetSeenHistory,
  reviewSpeakingAttempt,
  reviewWritingSubmission,
  scopeStateForStudent,
  sendTeacherAnnouncement,
  sendTeacherMessage,
  type SendTeacherAnnouncementPayload,
  type SendTeacherMessagePayload,
  updateAssignmentDueDate,
  updateCredentialLabel,
  updateCredentialPassword,
  updateQuestionInBank,
  upsertProgressionDeadline,
  upsertTopicMaterial,
} from './domain/actions';
import {
  DEMO_TEACHER_ID,
  getStudentsForTeacher,
  normalizeAccessId,
  parseAccessId,
  resolveAccessCredential,
  type AllocateStudentsInput,
  type IssueTeacherInput,
  type RegisterInstituteInput,
} from './domain/accessIds';
import {
  computeAllSkillCards,
  computeAssignmentStatuses,
  computeSkillDetailAnalytics,
  SKILL_META,
} from './domain/levels';
import { formatDueDateLabel, getLiveAssignmentWindow } from './domain/time';
import {
  buildProgressiveCustomAssessment,
  buildProgressiveSkillAssessment,
  buildThreeSectionAssessment,
  buildTopicPracticeAssessment,
  type BuiltAssessment,
} from './domain/picker';
import {
  isSoundEnabled,
  playSound,
  setSoundEnabled,
} from './domain/soundFx';
import {
  awardCompletedWeeklyLeaderboardCycle,
  computeLeaderboardEntries,
  getWeeklyLeaderboardWindow,
} from './domain/streaks';
import {
  broadcastWorkspaceUpdate,
  createSyncChannel,
  loadSession,
  loadWorkspaceState,
  saveSession,
  saveWorkspaceState,
} from './domain/storage';
import { useCopyPasteGuard } from './hooks/useCopyPasteGuard';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  fetchCurrentSupabaseProfile,
  provisionUserViaSupabase,
  pullWorkspaceSnapshotFromSupabase,
  pushWorkspaceSnapshotToSupabase,
  signOutSupabase,
  updatePasswordViaSupabase,
} from './lib/supabaseData';
import type {
  ActiveSkill,
  AllSkill,
  Assignment,
  Difficulty,
  LanguaLabState,
  LiveArenaSessionRecord,
  LiveBattleRecord,
  MistakeRecord,
  Question,
  SectionNumber,
  SpeakingAttempt,
  SpeakingParagraph,
  StudentTab,
  TeacherTab,
  TopicMaterial,
  UserSession,
  WritingPrompt,
  WritingSubmission,
} from './types/domain';

type ActiveRunner =
  | { kind: 'assessment'; sessionKey: number; built: BuiltAssessment; submitted: boolean }
  | { kind: 'clearance'; sessionKey: number; mistakes: MistakeRecord[] }
  | null;

interface ClearanceRequest {
  assignmentId?: string;
  sectionNumber?: SectionNumber;
  skill?: ActiveSkill;
}

type PendingExitAction = 'exit-test' | 'sign-out' | null;

export const STUDENT_IDLE_TIMEOUT_MS = 10 * 60 * 1000;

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
  const [selectedSkill, setSelectedSkill] = useState<ActiveSkill>('grammar');
  const [isSkillPracticing, setIsSkillPracticing] = useState(false);
  const [teacherTab, setTeacherTab] = useState<TeacherTab>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [runner, setRunner] = useState<ActiveRunner>(null);
  const [activeLiveSkillAssignment, setActiveLiveSkillAssignment] = useState<{
    assignmentId: string;
    title: string;
    liveEndsAt: string;
  } | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [quickAnnounceOpen, setQuickAnnounceOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [idlePlayground, setIdlePlayground] = useState<{ active: boolean; studentLabel?: string }>({
    active: false,
  });
  const [pendingClearancePrompt, setPendingClearancePrompt] = useState<{
    open: boolean;
    filter?: ClearanceRequest;
  }>({ open: false });
  const [pendingExitAction, setPendingExitAction] = useState<PendingExitAction>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const mainContainerRef = useRef<HTMLElement | null>(null);
  const cloudHydratedRef = useRef<boolean>(false);
  const cloudPushTimerRef = useRef<number | null>(null);

  const scheduleCloudPush = useCallback((nextState: LanguaLabState) => {
    if (!isSupabaseConfigured || !sessionRef.current || !cloudHydratedRef.current) return;
    if (cloudPushTimerRef.current !== null) {
      window.clearTimeout(cloudPushTimerRef.current);
    }
    cloudPushTimerRef.current = window.setTimeout(() => {
      cloudPushTimerRef.current = null;
      void pushWorkspaceSnapshotToSupabase(nextState);
    }, 500);
  }, []);

  const hydrateFromCloud = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    cloudHydratedRef.current = false;
    const { data: authData } = await supabase.auth.getSession();
    if (!authData.session) {
      return;
    }
    const [snapRes, profile] = await Promise.all([
      pullWorkspaceSnapshotFromSupabase(),
      fetchCurrentSupabaseProfile(),
    ]);

    if (snapRes.state) {
      stateRef.current = snapRes.state;
      saveWorkspaceState(snapRes.state);
      setWorkspace((prevWrap) => ({ ...prevWrap, state: snapRes.state! }));
    } else if (!snapRes.hasSnapshot && !snapRes.error) {
      await pushWorkspaceSnapshotToSupabase(stateRef.current);
    }

    if (profile && sessionRef.current) {
      const updatedSession: UserSession = {
        ...sessionRef.current,
        displayName: profile.display_name || sessionRef.current.displayName,
        ...(profile.avatar_url ? { avatarUrl: profile.avatar_url } : {}),
        ...(profile.institute_id ? { instituteId: profile.institute_id } : {}),
        ...(profile.teacher_code ? { teacherCode: profile.teacher_code } : {}),
      };
      saveSession(updatedSession);
      setSession(updatedSession);
    }

    cloudHydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;
    if (!sessionRef.current) return undefined;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (!data.session) {
        saveSession(null);
        setSession(null);
        return;
      }
      await hydrateFromCloud();
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrateFromCloud]);

  useEffect(() => {
    return () => {
      if (cloudPushTimerRef.current !== null) {
        window.clearTimeout(cloudPushTimerRef.current);
        cloudPushTimerRef.current = null;
      }
    };
  }, []);

  const commitState = useCallback(
    (nextState: LanguaLabState) => {
      stateRef.current = nextState;
      const err = saveWorkspaceState(nextState);
      setSaveError(err);
      broadcastWorkspaceUpdate();
      setWorkspace((prevWrap) => ({ ...prevWrap, state: nextState }));
      scheduleCloudPush(nextState);
    },
    [scheduleCloudPush],
  );

  const updateState = useCallback(
    (updater: (prev: LanguaLabState) => LanguaLabState) => {
      const nextState = updater(stateRef.current);
      stateRef.current = nextState;
      const err = saveWorkspaceState(nextState);
      setSaveError(err);
      broadcastWorkspaceUpdate();
      setWorkspace((prevWrap) => ({ ...prevWrap, state: nextState }));
      scheduleCloudPush(nextState);
    },
    [scheduleCloudPush],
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

  const handleFocusLossAttempt = useCallback(() => {
    const currentSession = sessionRef.current;
    const studentKey =
      currentSession?.role === 'student' && currentSession.accessId
        ? normalizeAccessId(currentSession.accessId)
        : '';
    if (!studentKey) return;
    const prev = stateRef.current;
    const prevFocus = prev.focusLossByStudent ?? {};
    commitState({
      ...prev,
      focusLossByStudent: {
        ...prevFocus,
        [studentKey]: (prevFocus[studentKey] ?? 0) + 1,
      },
    });
  }, [commitState]);

  const isTaskFocused =
    session?.role === 'student' &&
    ((runner?.kind === 'assessment' && !runner.submitted) ||
      ((studentTab === 'writing' || studentTab === 'speaking') && isSkillPracticing));

  const copyGuard = useCopyPasteGuard(session?.role ?? null, handleBlockedIntegrityAttempt, {
    activeSession: isTaskFocused,
    onFocusLoss: handleFocusLossAttempt,
  });

  const isScrolledRef = useRef(false);

  useEffect(() => {
    const scroller = mainContainerRef.current;
    if (!scroller) return;
    scroller.scrollTop = 0;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const supportsScrollTimeline =
      !prefersReduced &&
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('animation-timeline', 'scroll()') &&
      CSS.supports('timeline-scope', '--workspace-scroll');

    const handleScroll = () => {
      const top = scroller.scrollTop;
      const nextScrolled = top > 8;
      if (nextScrolled !== isScrolledRef.current) {
        isScrolledRef.current = nextScrolled;
        setIsScrolled(nextScrolled);
      }
      if (!supportsScrollTimeline) {
        const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        setScrollProgress(maxScroll > 0 ? Math.min(1, top / maxScroll) : 0);
      }
    };

    handleScroll();
    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', handleScroll);
  }, [session?.role, studentTab, selectedSkill, isSkillPracticing, teacherTab, runner]);

  useEffect(() => {
    const scroller = mainContainerRef.current;
    if (!scroller || typeof window === 'undefined') return;
    if (typeof IntersectionObserver === 'undefined') return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      return;
    }

    const targets = Array.from(scroller.querySelectorAll('.scroll-reveal'));
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.remove('is-reveal-pending');
            entry.target.classList.add('is-in-view');
            observer.unobserve(entry.target);
          }
        }
      },
      { root: scroller, threshold: 0.08 },
    );

    const rootRect = scroller.getBoundingClientRect();
    for (const el of targets) {
      el.classList.remove('is-in-view', 'is-reveal-pending');
      const rect = el.getBoundingClientRect();
      if (rect.top > rootRect.bottom - 10) {
        el.classList.add('is-reveal-pending');
      }
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, [session?.role, studentTab, selectedSkill, isSkillPracticing, teacherTab, runner]);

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
    () =>
      unreadStudentMessages.find((m) => m.kind === 'warning') ??
      unreadStudentMessages.find((m) => m.kind === 'announcement') ??
      unreadStudentMessages[0],
    [unreadStudentMessages],
  );

  useEffect(() => {
    if (session?.role !== 'student') {
      setNotificationsOpen(false);
      setPendingClearancePrompt({ open: false });
    }
  }, [session?.role]);

  useEffect(() => {
    if (!session) {
      document.title = 'Sign In | LanguaLab';
    } else if (runner) {
      document.title =
        runner.kind === 'clearance'
          ? 'Mistake Clearance | LanguaLab'
          : `${runner.built.assignmentTitle} | LanguaLab`;
    } else if (session.role === 'admin') {
      document.title = 'Startup Provisioning Console | LanguaLab';
    } else if (session.role === 'teacher') {
      document.title = 'Teacher Studio | LanguaLab';
    } else if (studentTab === 'mistakes') {
      document.title = `Mistakes (${unresolvedMistakes.length}) | LanguaLab`;
    } else if (studentTab === 'practice-again') {
      document.title = `Practice Again (${unresolvedMistakes.length}) | LanguaLab`;
    } else if (studentTab === 'assessments') {
      document.title = 'Assignments | LanguaLab';
    } else if (studentTab === 'skill') {
      document.title = `${SKILL_META[selectedSkill].label} | LanguaLab`;
    } else if (studentTab === 'writing') {
      document.title = 'Writing Practice | LanguaLab';
    } else if (studentTab === 'speaking') {
      document.title = 'Speaking Practice | LanguaLab';
    } else {
      document.title = 'LanguaLab | Beyond Words, Towards Excellence.';
    }
  }, [session, runner, studentTab, selectedSkill, unresolvedMistakes.length]);

  const isAssessmentInProgress =
    runner?.kind === 'assessment' && !runner.submitted && runner.built.allQuestions.length > 0;

  useEffect(() => {
    const checkWeeklyAwards = () => {
      const res = awardCompletedWeeklyLeaderboardCycle(stateRef.current);
      if (res.awardedCount > 0) {
        commitState(res.nextState);
      }
    };
    checkWeeklyAwards();
    const intervalId = window.setInterval(checkWeeklyAwards, 60_000);
    return () => window.clearInterval(intervalId);
  }, [commitState]);

  const handleSignIn = (nextSession: UserSession) => {
    const err = saveSession(nextSession);
    setSaveError(err);
    setSession(nextSession);
    setSearchQuery('');
    setRunner(null);
    setActiveLiveSkillAssignment(null);
    setStudentTab('home');
    setIsSkillPracticing(false);
    setTeacherTab('home');
    setNotificationsOpen(false);
    setPasswordModalOpen(false);
    setQuickAnnounceOpen(false);
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
    setIdlePlayground({ active: false });
    sessionRef.current = nextSession;
    void hydrateFromCloud();
  };

  const performSignOut = useCallback(() => {
    cloudHydratedRef.current = false;
    if (cloudPushTimerRef.current !== null) {
      window.clearTimeout(cloudPushTimerRef.current);
      cloudPushTimerRef.current = null;
    }
    void signOutSupabase();
    const err = saveSession(null);
    setSaveError(err);
    setSession(null);
    setSearchQuery('');
    setRunner(null);
    setActiveLiveSkillAssignment(null);
    setStudentTab('home');
    setIsSkillPracticing(false);
    setTeacherTab('home');
    setNotificationsOpen(false);
    setPasswordModalOpen(false);
    setQuickAnnounceOpen(false);
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
  }, []);

  // Terminate idle student sessions after 10 minutes and launch the interactive floating letters screen.
  useEffect(() => {
    if (session?.role !== 'student') return undefined;

    let timeoutId: number | null = null;
    const studentLabel = session.displayName;

    const triggerIdleTermination = () => {
      performSignOut();
      setIdlePlayground({ active: true, studentLabel });
    };

    const resetIdleTimer = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      timeoutId = window.setTimeout(triggerIdleTermination, STUDENT_IDLE_TIMEOUT_MS);
    };

    const activityEvents: ReadonlyArray<keyof WindowEventMap> = [
      'pointermove',
      'pointerdown',
      'mousemove',
      'mousedown',
      'keydown',
      'wheel',
      'touchstart',
      'scroll',
    ];

    resetIdleTimer();
    for (const evtName of activityEvents) {
      window.addEventListener(evtName, resetIdleTimer, { passive: true, capture: true });
    }

    return () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      for (const evtName of activityEvents) {
        window.removeEventListener(evtName, resetIdleTimer, { capture: true });
      }
    };
  }, [session?.role, session?.accessId, session?.displayName, performSignOut]);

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
    setActiveLiveSkillAssignment(null);
    setIsSkillPracticing(false);
    setStudentTab(tab);
  };

  const handleSelectTeacherTab = (tab: TeacherTab) => {
    setPendingClearancePrompt({ open: false });
    setRunner(null);
    setActiveLiveSkillAssignment(null);
    setTeacherTab(tab);
  };

  const handleQuickAction = () => {
    if (!session || runner !== null || session.role !== 'teacher') return;
    setQuickAnnounceOpen(true);
  };

  const handleStartAssignment = (assignment: Assignment) => {
    if (session?.role !== 'student') return;
    if (assignment.liveSchedule) {
      const liveWin = getLiveAssignmentWindow(assignment.liveSchedule);
      if (liveWin && liveWin.phase !== 'live') {
        return;
      }
    }
    const scoped = scopeStateForStudent(stateRef.current, session.accessId);
    const built = buildThreeSectionAssessment(
      scoped.bank,
      assignment,
      scoped.seenQuestionIds,
    );
    const sessionKey = ++runnerSeqRef.current;
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
    setActiveLiveSkillAssignment(null);
    setRunner({ kind: 'assessment', sessionKey, built, submitted: false });
  };

  const handleOpenSkill = (skill: AllSkill, assignment?: Assignment) => {
    if (assignment?.liveSchedule) {
      const liveWin = getLiveAssignmentWindow(assignment.liveSchedule);
      if (liveWin && liveWin.phase !== 'live') {
        return;
      }
      if (liveWin && (skill === 'writing' || skill === 'speaking')) {
        setActiveLiveSkillAssignment({
          assignmentId: assignment.id,
          title: assignment.title,
          liveEndsAt: new Date(liveWin.endMs).toISOString(),
        });
      } else {
        setActiveLiveSkillAssignment(null);
      }
    } else {
      setActiveLiveSkillAssignment(null);
    }
    setPendingClearancePrompt({ open: false });
    setRunner(null);
    setIsSkillPracticing(Boolean(assignment?.liveSchedule && (skill === 'writing' || skill === 'speaking')));
    if (skill === 'writing') {
      setStudentTab('writing');
    } else if (skill === 'speaking') {
      setStudentTab('speaking');
    } else {
      setSelectedSkill(skill);
      setStudentTab('skill');
    }
  };

  const handleStartProgressiveSkillPractice = (skill: ActiveSkill) => {
    if (session?.role !== 'student') return;
    const scoped = scopeStateForStudent(stateRef.current, session.accessId);
    const built = buildProgressiveSkillAssessment(
      scoped.bank,
      skill,
      scoped.skillStats[skill],
      scoped.mistakes,
      scoped.seenQuestionIds,
      6,
    );
    const sessionKey = ++runnerSeqRef.current;
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
    setRunner({ kind: 'assessment', sessionKey, built, submitted: false });
  };

  const handleStartCustomProgressive = (payload: {
    title: string;
    skills: ActiveSkill[];
    questionCount: number;
  }) => {
    if (session?.role !== 'student') return;
    const scoped = scopeStateForStudent(stateRef.current, session.accessId);
    const built = buildProgressiveCustomAssessment(
      scoped.bank,
      payload.skills,
      scoped.skillStats,
      scoped.mistakes,
      scoped.seenQuestionIds,
      payload.questionCount,
      payload.title,
    );
    const sessionKey = ++runnerSeqRef.current;
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
    setRunner({ kind: 'assessment', sessionKey, built, submitted: false });
  };

  const launchMistakeClearance = (filter?: ClearanceRequest) => {
    if (sessionRoleRef.current !== 'student') return;
    const scoped = scopeStateForStudent(stateRef.current, sessionRef.current?.accessId);
    const matching = scoped.mistakes.filter((m) => {
      if (m.status !== 'unresolved') return false;
      if (filter?.assignmentId && m.assignmentId !== filter.assignmentId) return false;
      if (filter?.sectionNumber && m.sectionNumber !== filter.sectionNumber) return false;
      if (filter?.skill && m.skill !== filter.skill) return false;
      return true;
    });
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

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) {
      playSound('select');
    }
  };

  const handleScrollToTop = () => {
    const el = mainContainerRef.current;
    if (!el) return;
    if (typeof el.scrollTo === 'function') {
      el.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      el.scrollTop = 0;
    }
  };

  const handleSubmitAssessment = (
    answers: Record<string, number>,
    startedAt: string,
    timing?: { questionTimingsMs: Record<string, number>; totalDurationMs: number; integrityFlags?: string[] },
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
      integrityFlags: timing?.integrityFlags,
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
    updateState((prev) => {
      const withAssignment = addAssignment(prev, assignment);
      if (assignment.createdBy !== 'teacher' || !assignment.teacherId) {
        return withAssignment;
      }
      const dueLabel = assignment.dueDate ? formatDueDateLabel(assignment.dueDate) : null;
      const duePart = dueLabel ? ` · Due ${dueLabel}` : '';
      const livePart = assignment.liveSchedule
        ? ` · Live (${assignment.liveSchedule.durationMinutes} min)`
        : '';
      return sendTeacherAnnouncement(withAssignment, {
        teacherId: assignment.teacherId,
        teacherName: assignment.teacherName ?? 'Teacher',
        assignmentId: assignment.id,
        assignmentTitle: assignment.title,
        message: `New assignment published: "${assignment.title}"${livePart}${duePart}.`,
      }).nextState;
    });
  };

  const handleDeleteAssignment = (assignmentId: string) => {
    updateState((prev) => removeAssignment(prev, assignmentId));
  };

  const handleUpdateAssignmentDueDate = (assignmentId: string, dueDate?: string) => {
    updateState((prev) => updateAssignmentDueDate(prev, assignmentId, dueDate));
  };

  const handleUpsertProgressionDeadline = (payload: {
    teacherId: string;
    skill: AllSkill;
    difficulty?: Difficulty;
    dueDate?: string;
  }) => {
    updateState((prev) => upsertProgressionDeadline(prev, payload));
  };

  const handleRemoveProgressionDeadline = (deadlineId: string) => {
    updateState((prev) => removeProgressionDeadline(prev, deadlineId));
  };

  const handleResetSeenCycle = (skills?: ActiveSkill[]) => {
    const studentId = sessionRef.current?.role === 'student' ? sessionRef.current.accessId : undefined;
    updateState((prev) => resetSeenHistory(prev, skills, studentId));
  };

  const handleRemoveAccessId = (credentialId: string) => {
    updateState((prev) => removeAccessCredential(prev, credentialId));
  };

  const handleResetCredentialPassword = async (
    credentialId: string,
    newPassword: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = updateCredentialPassword(stateRef.current, credentialId, newPassword);
    if ('error' in res) {
      return { ok: false, error: res.error };
    }
    if (isSupabaseConfigured) {
      const cloudRes = await updatePasswordViaSupabase(credentialId, newPassword);
      if (!cloudRes.ok) {
        return { ok: false, error: cloudRes.error ?? 'Could not update password in Supabase.' };
      }
    }
    commitState(res.nextState);
    return { ok: true };
  };

  const handleUpdateCredentialLabel = (
    credentialId: string,
    newLabel: string,
  ): { ok: boolean; error?: string } => {
    const res = updateCredentialLabel(stateRef.current, credentialId, newLabel);
    if ('error' in res) {
      return { ok: false, error: res.error };
    }
    commitState(res.nextState);
    return { ok: true };
  };

  const handleRegisterInstitute = (
    input: RegisterInstituteInput,
  ): { ok: boolean; error?: string } => {
    const res = registerInstituteInState(stateRef.current, input);
    if ('error' in res) {
      return { ok: false, error: res.error };
    }
    commitState(res.nextState);
    return { ok: true };
  };

  const handleIssueTeacher = async (input: IssueTeacherInput) => {
    const res = issueTeacherInState(stateRef.current, input);
    if ('error' in res) {
      return { ok: false as const, error: res.error };
    }
    if (isSupabaseConfigured) {
      const parsed = parseAccessId(res.receipt.id);
      const cloudRes = await provisionUserViaSupabase({
        accessId: res.receipt.id,
        password: res.receipt.password,
        displayName: res.receipt.label,
        role: 'teacher',
        instituteId: parsed?.instituteId ?? input.instituteId,
        teacherCode: parsed?.teacherCode ?? '1',
        studentSeatLimit: input.studentSeatLimit,
      });
      if (!cloudRes.ok) {
        return {
          ok: false as const,
          error: cloudRes.error ?? 'Could not provision teacher in Supabase.',
        };
      }
    }
    commitState(res.nextState);
    return { ok: true as const, receipt: res.receipt };
  };

  const handleAllocateStudents = async (input: AllocateStudentsInput) => {
    const res = allocateStudentsInState(stateRef.current, input);
    if ('error' in res) {
      return { ok: false as const, error: res.error };
    }
    if (isSupabaseConfigured) {
      for (const receipt of res.receipts) {
        const parsed = parseAccessId(receipt.id);
        const cloudRes = await provisionUserViaSupabase({
          accessId: receipt.id,
          password: receipt.password,
          displayName: receipt.label,
          role: 'student',
          instituteId: parsed?.instituteId ?? '00001',
          teacherCode: parsed?.teacherCode ?? '1',
          studentCode: parsed?.studentCode,
          assignedTeacherId: receipt.assignedTeacherId ?? input.teacherId,
        });
        if (!cloudRes.ok) {
          return {
            ok: false as const,
            error: cloudRes.error ?? `Could not provision ${receipt.id} in Supabase.`,
          };
        }
      }
    }
    commitState(res.nextState);
    return { ok: true as const, receipts: res.receipts };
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

  const handleMarkMessageRead = (messageId: string) => {
    updateState((prev) => markTeacherMessageRead(prev, messageId));
  };

  const handleMarkAllMessagesRead = () => {
    if (!sessionRef.current?.accessId) return;
    const targetId = sessionRef.current.accessId;
    updateState((prev) => markAllTeacherMessagesRead(prev, targetId));
  };

  const handleSendTeacherMessage = (payload: SendTeacherMessagePayload) => {
    updateState((prev) => sendTeacherMessage(prev, payload));
  };

  const handleSendTeacherAnnouncement = (payload: SendTeacherAnnouncementPayload): number => {
    const res = sendTeacherAnnouncement(stateRef.current, payload);
    if (res.sentCount > 0) {
      commitState(res.nextState);
    }
    return res.sentCount;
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
    authorship?: WritingSubmission['authorship'];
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
    alternativeTranscripts?: string[];
    recognitionConfidence?: number | null;
    pauseCount?: number;
    longestPauseMs?: number;
    speechLang?: string;
    durationMs: number;
    recognitionUsed: boolean;
    authorship?: SpeakingAttempt['authorship'];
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

  const handleRecordLiveBattle = useCallback((record: LiveBattleRecord) => {
    updateState((prev) => recordLiveBattle(prev, record));
  }, [updateState]);

  const handleRecordLiveArenaSession = useCallback((record: LiveArenaSessionRecord) => {
    updateState((prev) => recordLiveArenaSession(prev, record));
  }, [updateState]);

  const handlePracticeTopic = (
    topicName: string,
    options?: { skill?: ActiveSkill; maxLevel?: 1 | 2 | 3 },
  ) => {
    if (session?.role !== 'student') return;
    const scoped = scopeStateForStudent(stateRef.current, session.accessId);
    const maxLevel =
      options?.maxLevel ??
      (options?.skill
        ? computeSkillDetailAnalytics(scoped, options.skill).level
        : undefined);
    const built = buildTopicPracticeAssessment(
      scoped.bank,
      topicName,
      scoped.seenQuestionIds,
      {
        skillStats: scoped.skillStats,
        mistakes: scoped.mistakes,
        ...(options?.skill ? { skill: options.skill } : {}),
        ...(maxLevel !== undefined ? { maxLevel } : {}),
      },
    );
    const sessionKey = ++runnerSeqRef.current;
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
    setRunner({ kind: 'assessment', sessionKey, built, submitted: false });
  };

  const activeCredential = useMemo(() => {
    if (!session?.accessId) return null;
    return resolveAccessCredential(state.accessIds, session.accessId);
  }, [session?.accessId, state.accessIds]);

  const activeInstituteName = useMemo(() => {
    if (!activeCredential?.instituteId) return undefined;
    return (state.institutes ?? []).find(
      (inst) => inst.id === activeCredential.instituteId,
    )?.name;
  }, [activeCredential?.instituteId, state.institutes]);

  const teacherAssignedStudentCount = useMemo(() => {
    if (session?.role !== 'teacher') return undefined;
    return getStudentsForTeacher(state.accessIds, session.accessId || DEMO_TEACHER_ID).length;
  }, [session?.role, session?.accessId, state.accessIds]);

  const studentLeaderboardRank = useMemo<1 | 2 | 3 | null>(() => {
    if (session?.role !== 'student' || !session.accessId) return null;
    const normSelf = normalizeAccessId(session.accessId);
    const entries = computeLeaderboardEntries(state, {
      teacherId: activeCredential?.assignedTeacherId,
      sortBy: 'daily',
      weekWindow: getWeeklyLeaderboardWindow(),
    });
    const match = entries.find((e) => normalizeAccessId(e.studentId) === normSelf);
    if (!match || match.rank < 1 || match.rank > 3) return null;
    return match.rank as 1 | 2 | 3;
  }, [session?.role, session?.accessId, state, activeCredential?.assignedTeacherId]);

  if (session === null) {
    return (
      <>
        {idlePlayground.active ? (
          <IdleLettersPlayground
            studentLabel={idlePlayground.studentLabel}
            onReturnToLogin={() => setIdlePlayground({ active: false })}
          />
        ) : (
          <LoginScreen
            state={state}
            onSignIn={handleSignIn}
          />
        )}
        <SiteCornerControls
          onOpenAbout={() => setAboutOpen(true)}
          onOpenSupport={() => setSupportOpen(true)}
        />
        <AboutUsDialog
          open={aboutOpen}
          onClose={() => setAboutOpen(false)}
          onOpenSupport={() => setSupportOpen(true)}
        />
        <ContactSupportDialog
          open={supportOpen}
          session={null}
          onClose={() => setSupportOpen(false)}
        />
      </>
    );
  }

  return (
    <div
      className={`app-shell ${session.role === 'student' ? 'student-protected' : ''}`}
      {...(session.role === 'student'
        ? { translate: 'no' as const, 'data-nosnippet': '' }
        : {})}
    >
      <LoginLettersBackdrop
        variant="workspace"
        resetKey={`${session.role}:${studentTab}:${teacherTab}:${selectedSkill}:${runner ? runner.kind : 'idle'}`}
      />
      <HeaderNav
        session={session}
        studentTab={studentTab}
        teacherTab={teacherTab}
        unresolvedMistakeCount={unresolvedMistakes.length}
        reminderCount={unreadStudentMessages.length}
        teacherBankCount={
          state.bank.length +
          (state.writingPrompts ?? []).length +
          (state.speakingParagraphs ?? []).length
        }
        teacherStudentCount={teacherAssignedStudentCount}
        adminInstituteCount={(state.institutes ?? []).length}
        studentLeaderboardRank={studentLeaderboardRank}
        isTesting={runner !== null}
        searchQuery={searchQuery}
        scrollProgress={scrollProgress}
        isScrolled={isScrolled}
        onSearchChange={setSearchQuery}
        onSelectStudentTab={handleSelectStudentTab}
        onSelectTeacherTab={handleSelectTeacherTab}
        onOpenReminders={() => setNotificationsOpen(true)}
        onOpenProfile={() => setPasswordModalOpen(true)}
        onExitTest={handleRequestExitTest}
        onSignOut={handleRequestSignOut}
      />

      <div className="shell-workspace-body">
        <WorkspaceRail
          role={session.role}
          isTesting={runner !== null}
          soundEnabled={soundOn}
          canScrollTop={isScrolled}
          onToggleSound={handleToggleSound}
          onScrollTop={handleScrollToTop}
          onQuickAction={handleQuickAction}
        />

        <main ref={mainContainerRef} id="main-content" className="main-container" tabIndex={-1}>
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
                      : featuredUnreadMessage.kind === 'announcement'
                        ? 'Teacher Announcement'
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

          {session.role === 'admin' ? (
            <StartupAdminConsole
              state={state}
              session={session}
              searchQuery={searchQuery}
              onRegisterInstitute={handleRegisterInstitute}
              onIssueTeacher={handleIssueTeacher}
              onAllocateStudents={handleAllocateStudents}
              onResetPassword={handleResetCredentialPassword}
              onUpdateLabel={handleUpdateCredentialLabel}
              onRevokeCredential={handleRemoveAccessId}
            />
          ) : session.role === 'teacher' ? (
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
              onUpdateAssignmentDueDate={handleUpdateAssignmentDueDate}
              onUpsertProgressionDeadline={handleUpsertProgressionDeadline}
              onRemoveProgressionDeadline={handleRemoveProgressionDeadline}
              onAddWritingPrompt={handleAddWritingPrompt}
              onRemoveWritingPrompt={handleRemoveWritingPrompt}
              onReviewWritingSubmission={handleReviewWritingSubmission}
              onAddSpeakingParagraph={handleAddSpeakingParagraph}
              onRemoveSpeakingParagraph={handleRemoveSpeakingParagraph}
              onReviewSpeakingAttempt={handleReviewSpeakingAttempt}
              onSendTeacherMessage={handleSendTeacherMessage}
              onSendTeacherAnnouncement={handleSendTeacherAnnouncement}
              onRemoveTeacherMessage={handleRemoveTeacherMessage}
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
                  const wasSubmitted = runner.submitted;
                  setPendingClearancePrompt({ open: false });
                  setPendingExitAction(null);
                  setRunner(null);
                  if (wasSubmitted) {
                    setStudentTab('home');
                  }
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
                  setStudentTab((prev) => (prev === 'practice-again' ? 'practice-again' : 'mistakes'));
                }}
              />
            )
          ) : studentTab === 'home' ? (
            <HomeDashboard
              state={studentScopedState}
              teacherMessages={studentTeacherMessages}
              studentTeacherId={activeCredential?.assignedTeacherId}
              searchQuery={searchQuery}
              onOpenSkill={handleOpenSkill}
              onOpenLeaderboard={() => handleSelectStudentTab('leaderboard')}
              onMarkMessageRead={handleMarkMessageRead}
            />
          ) : studentTab === 'leaderboard' ? (
            <LeaderboardView
              state={state}
              teacherId={activeCredential?.assignedTeacherId}
              currentStudentId={session.accessId}
              searchQuery={searchQuery}
              onBackToHome={() => handleSelectStudentTab('home')}
            />
          ) : studentTab === 'live-battle' ? (
            <LiveBattleView
              session={session}
              bank={state.bank}
              accessIds={state.accessIds}
              battleHistory={state.liveBattleHistory ?? []}
              onRecordBattle={handleRecordLiveBattle}
              onRecordArenaSession={handleRecordLiveArenaSession}
              onBackToHome={() => handleSelectStudentTab('home')}
            />
          ) : studentTab === 'skill' ? (
            <SkillDetailView
              state={studentScopedState}
              skill={selectedSkill}
              studentTeacherId={activeCredential?.assignedTeacherId}
              searchQuery={searchQuery}
              onBackToHome={() => handleSelectStudentTab('home')}
              onStartProgressivePractice={handleStartProgressiveSkillPractice}
              onStartSkillMistakeClearance={() =>
                handleStartMistakeClearance({ skill: selectedSkill })
              }
              onPracticeTopic={(topic) => handlePracticeTopic(topic, { skill: selectedSkill })}
            />
          ) : studentTab === 'mistakes' ? (
            <MistakesView
              mistakes={studentScopedState.mistakes}
              bank={studentScopedState.bank}
              topicMaterials={studentScopedState.topicMaterials}
              skillCards={computeAllSkillCards(studentScopedState)}
              writingSubmissions={studentScopedState.writingSubmissions ?? []}
              speakingAttempts={studentScopedState.speakingAttempts ?? []}
              searchQuery={searchQuery}
              onPracticeTopic={(topic) => handlePracticeTopic(topic)}
              onOpenPracticeAgain={() => handleSelectStudentTab('practice-again')}
            />
          ) : studentTab === 'practice-again' ? (
            <PracticeAgainView
              mistakes={studentScopedState.mistakes}
              searchQuery={searchQuery}
              onRetrySingleMistake={handleRetrySingleMistake}
              onStartPracticeQuiz={(filtered) =>
                setRunner({
                  kind: 'clearance',
                  sessionKey: ++runnerSeqRef.current,
                  mistakes: filtered,
                })
              }
            />
          ) : studentTab === 'writing' ? (
            <WritingView
              key={activeLiveSkillAssignment?.assignmentId ?? 'writing-practice'}
              prompts={studentScopedState.writingPrompts ?? []}
              submissions={studentScopedState.writingSubmissions ?? []}
              classroomName={studentScopedState.classroomName}
              liveAssignment={activeLiveSkillAssignment}
              initialPracticing={Boolean(activeLiveSkillAssignment)}
              deadlineDueDate={
                (studentScopedState.progressionDeadlines ?? []).find(
                  (d) =>
                    d.skill === 'writing' &&
                    !d.difficulty &&
                    (!activeCredential?.assignedTeacherId ||
                      !d.teacherId ||
                      normalizeAccessId(d.teacherId) ===
                        normalizeAccessId(activeCredential.assignedTeacherId)),
                )?.dueDate
              }
              searchQuery={searchQuery}
              onBackToHome={() => handleSelectStudentTab('home')}
              onPracticeModeChange={setIsSkillPracticing}
              onSubmitWriting={handleSubmitWriting}
            />
          ) : studentTab === 'speaking' ? (
            <SpeakingView
              key={activeLiveSkillAssignment?.assignmentId ?? 'speaking-practice'}
              paragraphs={studentScopedState.speakingParagraphs ?? []}
              attempts={studentScopedState.speakingAttempts ?? []}
              classroomName={studentScopedState.classroomName}
              liveAssignment={activeLiveSkillAssignment}
              initialPracticing={Boolean(activeLiveSkillAssignment)}
              deadlineDueDate={
                (studentScopedState.progressionDeadlines ?? []).find(
                  (d) =>
                    d.skill === 'speaking' &&
                    !d.difficulty &&
                    (!activeCredential?.assignedTeacherId ||
                      !d.teacherId ||
                      normalizeAccessId(d.teacherId) ===
                        normalizeAccessId(activeCredential.assignedTeacherId)),
                )?.dueDate
              }
              searchQuery={searchQuery}
              onBackToHome={() => handleSelectStudentTab('home')}
              onPracticeModeChange={setIsSkillPracticing}
              onSubmitSpeaking={handleSubmitSpeaking}
            />
          ) : (
            <AssessmentsView
              state={studentScopedState}
              assignmentStatuses={assignmentStatuses}
              studentTeacherId={activeCredential?.assignedTeacherId}
              searchQuery={searchQuery}
              onStartAssignment={handleStartAssignment}
              onOpenSkill={handleOpenSkill}
              onStartCustomProgressive={handleStartCustomProgressive}
              onStartMistakeClearance={(assignmentId) =>
                handleStartMistakeClearance({ assignmentId })
              }
              onResetSeenCycle={handleResetSeenCycle}
              onGoHome={() => handleSelectStudentTab('home')}
            />
          )}
        </main>
      </div>

      {session.role === 'student' &&
        (copyGuard.lastNotice || (runner !== null && featuredUnreadMessage)) && (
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
                  {featuredUnreadMessage.kind === 'warning'
                    ? 'Teacher Warning'
                    : featuredUnreadMessage.kind === 'announcement'
                      ? 'Teacher Announcement'
                      : 'Teacher Remark'}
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
            open={notificationsOpen}
            title="Notifications"
            confirmLabel={unreadStudentMessages.length > 0 ? 'Acknowledge All' : 'Close'}
            cancelLabel="Close"
            showCancel={unreadStudentMessages.length > 0}
            confirmTone="primary"
            onConfirm={() => {
              if (unreadStudentMessages.length > 0) {
                handleMarkAllMessagesRead();
              }
              setNotificationsOpen(false);
            }}
            onCancel={() => setNotificationsOpen(false)}
          >
            {notificationsOpen && (
              studentTeacherMessages.length === 0 ? (
                <p className="muted-copy">
                  No notifications from your teacher yet. Remarks, warnings, and announcements will appear here.
                </p>
              ) : (
                <ul
                  aria-label="Teacher notifications"
                  style={{
                    margin: 0,
                    padding: 0,
                    listStyle: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  {studentTeacherMessages.map((msg) => {
                    const isWarning = msg.kind === 'warning';
                    const isAnnouncement = msg.kind === 'announcement';
                    return (
                      <li
                        key={msg.id}
                        className="section-pill-row"
                        style={{
                          flexDirection: 'column',
                          alignItems: 'stretch',
                          padding: '12px 14px',
                          gap: '8px',
                          background: isWarning
                            ? 'var(--accent-orange-soft)'
                            : isAnnouncement
                              ? 'var(--accent-lime-soft)'
                              : 'var(--bg-card-hover)',
                          border: `1px solid ${
                            isWarning
                              ? 'var(--accent-orange)'
                              : isAnnouncement
                                ? 'var(--accent-lime)'
                                : 'var(--border-control)'
                          }`,
                        }}
                      >
                        <div className="row-between">
                          <div className="row-wrap">
                            <span
                              className={`status-tag ${isWarning ? 'status-tag-blocked' : 'status-tag-passed'}`}
                            >
                              {isWarning
                                ? 'Teacher Warning'
                                : isAnnouncement
                                  ? 'Teacher Announcement'
                                  : 'Teacher Remark'}
                            </span>
                            <strong>{msg.teacherName}</strong>
                            {msg.assignmentTitle && (
                              <span className="meta-label">{msg.assignmentTitle}</span>
                            )}
                          </div>
                          <div className="row-wrap">
                            <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                              {new Date(msg.createdAt).toLocaleString()}
                            </span>
                            {!msg.readAt ? (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleMarkMessageRead(msg.id)}
                              >
                                Acknowledge
                              </button>
                            ) : (
                              <span className="meta-label">Read</span>
                            )}
                          </div>
                        </div>
                        <p style={{ color: 'var(--text-primary)', fontSize: '0.92rem' }}>
                          {msg.message}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )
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

      <PasswordChangeDialog
        open={passwordModalOpen}
        session={session}
        credential={activeCredential}
        instituteName={activeInstituteName}
        allowPasswordChange={!isAssessmentInProgress}
        onUpdatePassword={(newPw) =>
          activeCredential
            ? handleResetCredentialPassword(activeCredential.id, newPw)
            : { ok: false, error: 'Account not found.' }
        }
        onUpdateAvatar={(avatarUrl) => {
          setSession((prev) => {
            if (!prev) return prev;
            const updated = { ...prev, avatarUrl };
            saveSession(updated);
            return updated;
          });
        }}
        onClose={() => setPasswordModalOpen(false)}
      />

      {session.role === 'teacher' && (
        <QuickAnnouncementDialog
          open={quickAnnounceOpen}
          studentCount={teacherAssignedStudentCount ?? 0}
          onSend={(message) =>
            handleSendTeacherAnnouncement({
              teacherId: session.accessId ?? '',
              teacherName: session.displayName,
              message,
            })
          }
          onClose={() => setQuickAnnounceOpen(false)}
        />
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

      <SiteCornerControls
        onOpenAbout={() => setAboutOpen(true)}
        onOpenSupport={() => setSupportOpen(true)}
      />

      <AboutUsDialog
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onOpenSupport={() => setSupportOpen(true)}
      />

      <ContactSupportDialog
        open={supportOpen}
        session={session}
        onClose={() => setSupportOpen(false)}
      />
    </div>
  );
}

export default App;
