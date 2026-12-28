import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { LifeSkillCategoryId } from './data/lifeSkills';
import { AboutUsPage } from './components/AboutUsPage';
import { AssessmentsView } from './components/AssessmentsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ContactUsPage } from './components/ContactUsPage';
import { CoursePlannerPage } from './components/CoursePlannerPage';
import { DictionaryPage } from './components/DictionaryPage';
import { HeaderNav } from './components/HeaderNav';
import { HomeDashboard } from './components/HomeDashboard';
import { IdleLettersPlayground } from './components/IdleLettersPlayground';
import { LeaderboardView } from './components/LeaderboardView';
import { LifeSkillsView } from './components/LifeSkillsView';
import { LiveBattleView } from './components/LiveBattleView';
import { LoginLettersBackdrop } from './components/LoginLettersBackdrop';
import { LoginScreen } from './components/LoginScreen';
import { MistakesView } from './components/MistakesView';
import {
  PasswordChangeDialog,
  type StudentTopicOverviewItem,
} from './components/PasswordChangeDialog';
import { PracticeAgainView } from './components/PracticeAgainView';
import { QuickAnnouncementDialog } from './components/QuickAnnouncementDialog';
import { SiteCornerControls } from './components/SiteCornerControls';
import { SkillDetailView } from './components/SkillDetailView';
import { SpeakingView } from './components/SpeakingView';
import { StartupAdminConsole, type AdminTabId } from './components/StartupAdminConsole';
import { StudyHubView } from './components/StudyHubView';
import { TeacherStudio } from './components/TeacherStudio';
import { WritingCommonsView } from './components/WritingCommonsView';
import { TestRunner } from './components/TestRunner';
import { WorkspaceRail } from './components/WorkspaceRail';
import { WritingView } from './components/WritingView';
import {
  addAssignment,
  addQuestionsToBank,
  addSpeakingParagraph,
  addTopicQuestionSet,
  addWritingPrompt,
  allocateIndividualStudentsInState,
  allocateStudentsInState,
  issueTeacherInState,
  isDefaultClslPrompt,
  isDefaultClslQuestion,
  markAllTeacherMessagesRead,
  markTeacherMessageRead,
  publishAssignmentResults,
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
  renameInstituteInState,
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
  updateTeacherClassName,
  upsertProgressionDeadline,
  upsertTopicMaterial,
} from './domain/actions';
import {
  DEMO_TEACHER_ID,
  getIndividualStudents,
  getStudentsForTeacher,
  isIndividualStudentCredential,
  normalizeAccessId,
  parseAccessId,
  resolveAccessCredential,
  type AllocateIndividualStudentsInput,
  type AllocateStudentsInput,
  type IssueTeacherInput,
  type ProvisionedAccountReceipt,
  type RegisterInstituteInput,
} from './domain/accessIds';
import {
  computeAllSkillCards,
  computeAssignmentStatuses,
  computeSkillDetailAnalytics,
  SKILL_META,
} from './domain/levels';
import { formatDueDateLabel, getLiveAssignmentWindow } from './domain/time';
import { getQuestionTopic } from './domain/topics';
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
  applyTheme,
  loadTheme,
  saveTheme,
  toggleTheme,
  type ThemeMode,
} from './domain/theme';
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
  cancelPendingWorkspacePush,
  clearWorkspaceDeletions,
  fetchCurrentSupabaseProfileStatus,
  flushWorkspacePush,
  getPendingWorkspaceDeletions,
  provisionUserViaSupabase,
  pullWorkspaceSnapshotFromSupabase,
  pushWorkspaceSnapshotToSupabase,
  recordWorkspaceDeletions,
  resetWorkspaceSyncState,
  revokeUserViaSupabase,
  scheduleWorkspacePush,
  signOutSupabase,
  subscribeSupabaseAuthState,
  subscribeWorkspaceRealtime,
  updatePasswordViaSupabase,
  updateProfileDisplayNameInSupabase,
  type PushWorkspaceResult,
} from './lib/supabaseData';
import {
  mergeBrowserLiveDataIntoState,
  sanitizeStateForCloud,
  saveLocalLiveArenaSessions,
  saveLocalLiveBattleHistory,
} from './domain/liveBattleStorage';
import { pruneExpiredSpeakingAudio } from './domain/speakingAudioStore';
import {
  diffAddedWorkspaceIds,
  diffDeletedWorkspaceIds,
  mergeTombstones,
  mergeWorkspaceStates,
  subtractTombstones,
  type WorkspaceTombstones,
} from './lib/syncMerge';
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
  WritingAiFeedback,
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
const LOCAL_TOMBSTONES_KEY = 'langualab:tombstones:v1';
const LOCAL_AVATARS_KEY = 'langualab:local-avatars:v1';

function loadLocalAvatars(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(LOCAL_AVATARS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'string' && val.startsWith('data:image/') && !val.startsWith('data:image/svg')) {
        out[normalizeAccessId(key)] = val;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function getLocalAvatarForAccessId(accessId?: string): string | undefined {
  if (!accessId) return undefined;
  const map = loadLocalAvatars();
  return map[normalizeAccessId(accessId)];
}

function saveLocalAvatarForAccessId(accessId: string, avatarUrl: string | null): void {
  try {
    const norm = normalizeAccessId(accessId);
    if (!norm) return;
    const map = loadLocalAvatars();
    if (!avatarUrl) {
      delete map[norm];
    } else if (avatarUrl.startsWith('data:image/') && !avatarUrl.startsWith('data:image/svg')) {
      map[norm] = avatarUrl;
    } else {
      return;
    }
    window.localStorage.setItem(LOCAL_AVATARS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors for local avatar cache.
  }
}

function loadLocalTombstones(): WorkspaceTombstones {
  try {
    const raw = window.localStorage.getItem(LOCAL_TOMBSTONES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as WorkspaceTombstones;
  } catch {
    return {};
  }
}

function saveLocalTombstones(tombstones: WorkspaceTombstones): void {
  try {
    window.localStorage.setItem(LOCAL_TOMBSTONES_KEY, JSON.stringify(tombstones));
  } catch {
    // Ignore storage quota errors for tombstone cache.
  }
}

function hasAnyTombstones(tombstones: WorkspaceTombstones): boolean {
  return Object.values(tombstones).some((list) => Array.isArray(list) && list.length > 0);
}

function filterStateByTombstones(
  baseState: LanguaLabState,
  tombstones: WorkspaceTombstones,
): LanguaLabState {
  if (!hasAnyTombstones(tombstones)) return baseState;
  const bankSet = new Set(tombstones.bank ?? []);
  const assignSet = new Set(tombstones.assignments ?? []);
  const accessSet = new Set((tombstones.accessIds ?? []).map((id) => normalizeAccessId(id)));
  const writingSet = new Set(tombstones.writingPrompts ?? []);
  const speakingSet = new Set(tombstones.speakingParagraphs ?? []);
  const msgSet = new Set(tombstones.teacherMessages ?? []);
  const deadlineSet = new Set(tombstones.progressionDeadlines ?? []);

  return {
    ...baseState,
    ...(bankSet.size > 0
      ? { bank: baseState.bank.filter((q) => !bankSet.has(q.id)) }
      : {}),
    ...(assignSet.size > 0
      ? { assignments: baseState.assignments.filter((a) => !assignSet.has(a.id)) }
      : {}),
    ...(accessSet.size > 0
      ? {
          accessIds: baseState.accessIds.filter(
            (c) => c.isDemo || c.role === 'admin' || !accessSet.has(normalizeAccessId(c.id)),
          ),
        }
      : {}),
    ...(writingSet.size > 0
      ? { writingPrompts: (baseState.writingPrompts ?? []).filter((w) => !writingSet.has(w.id)) }
      : {}),
    ...(speakingSet.size > 0
      ? {
          speakingParagraphs: (baseState.speakingParagraphs ?? []).filter(
            (p) => !speakingSet.has(p.id),
          ),
        }
      : {}),
    ...(msgSet.size > 0
      ? { teacherMessages: (baseState.teacherMessages ?? []).filter((m) => !msgSet.has(m.id)) }
      : {}),
    ...(deadlineSet.size > 0
      ? {
          progressionDeadlines: (baseState.progressionDeadlines ?? []).filter(
            (d) => !deadlineSet.has(d.id),
          ),
        }
      : {}),
  };
}

function isAboutRoute(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === '/about' || clean === '/about-us';
}

function isContactRoute(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === '/contact' || clean === '/contact-us';
}

function isPlannerRoute(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === '/planner' || clean === '/course-planner';
}

function isDictionaryRoute(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === '/dictionary' || clean === '/lexicon';
}

export function App() {
  const localTombstonesRef = useRef<WorkspaceTombstones>(loadLocalTombstones());
  const [{ state, storageWarning }, setWorkspace] = useState(() => {
    const loaded = loadWorkspaceState();
    return {
      ...loaded,
      state: filterStateByTombstones(loaded.state, localTombstonesRef.current),
    };
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const runnerSeqRef = useRef(1);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [revokedNotice, setRevokedNotice] = useState<string | null>(null);
  const [avatarsByAccessId, setAvatarsByAccessId] = useState<Record<string, string>>(() =>
    isSupabaseConfigured ? {} : loadLocalAvatars(),
  );
  const [session, setSession] = useState<UserSession | null>(() => loadSession());
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const sessionRoleRef = useRef(session?.role ?? null);
  sessionRoleRef.current = session?.role ?? null;

  const [studentTab, setStudentTab] = useState<StudentTab>('home');
  const [selectedSkill, setSelectedSkill] = useState<ActiveSkill>('grammar');
  const [lifeSkillsCategory, setLifeSkillsCategory] = useState<LifeSkillCategoryId | null>(null);
  const [isSkillPracticing, setIsSkillPracticing] = useState(false);
  const [teacherTab, setTeacherTab] = useState<TeacherTab>('home');
  const [adminTab, setAdminTab] = useState<AdminTabId>('provisioning');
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
  const [aboutOpen, setAboutOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && isAboutRoute(window.location.pathname),
  );
  const [supportOpen, setSupportOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && isContactRoute(window.location.pathname),
  );
  const [plannerOpen, setPlannerOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && isPlannerRoute(window.location.pathname),
  );
  const [dictionaryOpen, setDictionaryOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && isDictionaryRoute(window.location.pathname),
  );
  const [commonsOpen, setCommonsOpen] = useState(false);
  const lexiconTransitionSeqRef = useRef(0);

  const runLexiconTransition = useCallback(
    (nextOpen: boolean, origin?: { x: number; y: number }, syncUrl = true) => {
      const update = () => {
        setAboutOpen(false);
        setSupportOpen(false);
        setPlannerOpen(false);
        setDictionaryOpen(nextOpen);
        if (syncUrl && typeof window !== 'undefined') {
          try {
            const targetPath = nextOpen ? '/dictionary' : '/';
            if (window.location.pathname !== targetPath) {
              window.history.pushState({ page: nextOpen ? 'dictionary' : 'app' }, '', targetPath);
            }
          } catch {
            // Ignore history API restrictions.
          }
        }
        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          window.scrollTo({ top: 0 });
        }
      };

      if (typeof document === 'undefined' || typeof window === 'undefined') {
        update();
        return;
      }

      const prefersReduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const startViewTransition = (
        document as Document & {
          startViewTransition?: (cb: () => void) => {
            ready: Promise<void>;
            finished: Promise<void>;
          };
        }
      ).startViewTransition;

      if (!startViewTransition || prefersReduced) {
        update();
        return;
      }

      const x = origin?.x ?? (nextOpen ? 44 : 72);
      const y = origin?.y ?? (nextOpen ? 220 : 40);
      const endRadius =
        Math.ceil(
          Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y),
          ),
        ) + 2;

      const root = document.documentElement;
      const seq = (lexiconTransitionSeqRef.current += 1);
      root.classList.add('is-lexicon-transitioning');

      const transition = startViewTransition.call(document, () => {
        flushSync(() => {
          update();
        });
      });

      transition.ready
        .then(() => {
          if (seq !== lexiconTransitionSeqRef.current) return;
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 580,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            },
          );
        })
        .catch(() => {
          // Ignore aborted transition when toggling rapidly.
        });

      transition.finished
        .catch(() => {
          // Ignore aborted transition rejection.
        })
        .finally(() => {
          if (seq === lexiconTransitionSeqRef.current) {
            root.classList.remove('is-lexicon-transitioning');
          }
        });
    },
    [],
  );

  const openDictionaryPage = useCallback(
    (origin?: { x: number; y: number }) => {
      if (runner !== null) return;
      runLexiconTransition(true, origin, true);
    },
    [runLexiconTransition, runner],
  );

  const closeDictionaryPage = useCallback(
    (origin?: { x: number; y: number }) => {
      runLexiconTransition(false, origin, true);
    },
    [runLexiconTransition],
  );

  const openAboutPage = useCallback(() => {
    setSupportOpen(false);
    setPlannerOpen(false);
    setDictionaryOpen(false);
    setAboutOpen(true);
    try {
      if (typeof window !== 'undefined' && !isAboutRoute(window.location.pathname)) {
        window.history.pushState({ page: 'about' }, '', '/about');
      }
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0 });
      }
    } catch {
      // Ignore history API restrictions.
    }
  }, []);

  const openPlannerPage = useCallback(() => {
    setAboutOpen(false);
    setSupportOpen(false);
    setDictionaryOpen(false);
    setPlannerOpen(true);
    try {
      if (typeof window !== 'undefined' && !isPlannerRoute(window.location.pathname)) {
        window.history.pushState({ page: 'planner' }, '', '/planner');
      }
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0 });
      }
    } catch {
      // Ignore history API restrictions.
    }
  }, []);

  const openContactPage = useCallback(() => {
    setAboutOpen(false);
    setPlannerOpen(false);
    setDictionaryOpen(false);
    setSupportOpen(true);
    try {
      if (typeof window !== 'undefined' && !isContactRoute(window.location.pathname)) {
        window.history.pushState({ page: 'contact' }, '', '/contact');
      }
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0 });
      }
    } catch {
      // Ignore history API restrictions.
    }
  }, []);

  const closePublicPages = useCallback(() => {
    const wasPublic =
      typeof window !== 'undefined' &&
      (isAboutRoute(window.location.pathname) ||
        isContactRoute(window.location.pathname) ||
        isPlannerRoute(window.location.pathname) ||
        isDictionaryRoute(window.location.pathname));
    setAboutOpen(false);
    setSupportOpen(false);
    setPlannerOpen(false);
    setDictionaryOpen(false);
    try {
      if (wasPublic) {
        window.history.pushState({ page: 'app' }, '', '/');
        if (typeof window.scrollTo === 'function') {
          window.scrollTo({ top: 0 });
        }
      }
    } catch {
      // Ignore history API restrictions.
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handlePopState = () => {
      setAboutOpen(isAboutRoute(window.location.pathname));
      setSupportOpen(isContactRoute(window.location.pathname));
      setPlannerOpen(isPlannerRoute(window.location.pathname));
      setDictionaryOpen(isDictionaryRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
  const [idlePlayground, setIdlePlayground] = useState<{ active: boolean; studentLabel?: string }>({
    active: false,
  });
  const [pendingClearancePrompt, setPendingClearancePrompt] = useState<{
    open: boolean;
    filter?: ClearanceRequest;
  }>({ open: false });
  const [pendingExitAction, setPendingExitAction] = useState<PendingExitAction>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const mainContainerRef = useRef<HTMLElement | null>(null);
  const cloudHydratedRef = useRef<boolean>(false);
  const authEpochRef = useRef<number>(0);
  const hydrateInFlightRef = useRef<Promise<void> | null>(null);
  const hydrateQueuedRef = useRef<boolean>(false);
  const localDirtyRef = useRef<boolean>(false);
  const realtimeDebounceRef = useRef<number | null>(null);

  const applyCloudState = useCallback((nextState: LanguaLabState) => {
    stateRef.current = nextState;
    const err = saveWorkspaceState(nextState);
    if (err) setSaveError(err);
    broadcastWorkspaceUpdate();
    setWorkspace((prevWrap) => ({ ...prevWrap, state: nextState }));
  }, []);

  const performSignOut = useCallback(
    (options?: { skipFlush?: boolean; skipRemoteSignOut?: boolean; revokedReason?: string }) => {
      const shouldFlush =
        !options?.skipFlush &&
        isSupabaseConfigured &&
        cloudHydratedRef.current &&
        localDirtyRef.current &&
        Boolean(sessionRef.current);
      const flushState = stateRef.current;
      const flushTombstones = localTombstonesRef.current;

      authEpochRef.current += 1;
      const signOutEpoch = authEpochRef.current;
      cloudHydratedRef.current = false;
      hydrateInFlightRef.current = null;
      hydrateQueuedRef.current = false;
      localDirtyRef.current = false;
      if (realtimeDebounceRef.current !== null) {
        window.clearTimeout(realtimeDebounceRef.current);
        realtimeDebounceRef.current = null;
      }
      setSyncError(null);
      if (options?.revokedReason) {
        setRevokedNotice(options.revokedReason);
      }

      sessionRef.current = null;
      const err = saveSession(null);
      setSaveError(err);
      setSession(null);
      setSearchQuery('');
      setRunner(null);
      setActiveLiveSkillAssignment(null);
      setStudentTab('home');
      setIsSkillPracticing(false);
      setTeacherTab('home');
      setAdminTab('provisioning');
      setNotificationsOpen(false);
      setPasswordModalOpen(false);
      setQuickAnnounceOpen(false);
      setDictionaryOpen(false);
      setPendingClearancePrompt({ open: false });
      setPendingExitAction(null);

      if (shouldFlush) {
        void flushWorkspacePush(sanitizeStateForCloud(flushState), { deletedIds: flushTombstones }).finally(() => {
          if (signOutEpoch !== authEpochRef.current) return;
          resetWorkspaceSyncState();
          if (!options?.skipRemoteSignOut) {
            void signOutSupabase();
          }
        });
      } else {
        cancelPendingWorkspacePush();
        resetWorkspaceSyncState();
        if (!options?.skipRemoteSignOut) {
          void signOutSupabase();
        }
      }
    },
    [],
  );

  const handlePushResult = useCallback(
    (res: PushWorkspaceResult | null, epoch: number, pushedStateSnapshot?: LanguaLabState) => {
      if (!res || epoch !== authEpochRef.current) return;
      if (res.revoked) {
        performSignOut({
          skipFlush: true,
          revokedReason: 'Your account session was revoked or expired. Sign in again to continue.',
        });
        return;
      }
      if (!res.ok) {
        setSyncError(
          res.error ?? 'Cloud sync failed. Changes are saved locally and will retry automatically.',
        );
        return;
      }
      setSyncError(null);
      if (res.tombstones) {
        const mergedTombstones = mergeTombstones(localTombstonesRef.current, res.tombstones);
        localTombstonesRef.current = mergedTombstones;
        saveLocalTombstones(mergedTombstones);
      }
      if (!pushedStateSnapshot || stateRef.current === pushedStateSnapshot) {
        localDirtyRef.current = false;
      }
      if (res.mergedState) {
        const hydratedRemote = mergeBrowserLiveDataIntoState(res.mergedState);
        const nextMerged =
          !pushedStateSnapshot || stateRef.current === pushedStateSnapshot
            ? hydratedRemote
            : mergeWorkspaceStates(stateRef.current, hydratedRemote, {
                deletedIds: localTombstonesRef.current,
              });
        applyCloudState(nextMerged);
      }
    },
    [applyCloudState, performSignOut],
  );

  const syncMutationToCloud = useCallback(
    (prevState: LanguaLabState, nextState: LanguaLabState, immediate = false) => {
      const deletedIds = diffDeletedWorkspaceIds(prevState, nextState);
      const addedIds = diffAddedWorkspaceIds(prevState, nextState);
      if (hasAnyTombstones(deletedIds)) {
        recordWorkspaceDeletions(deletedIds);
        localTombstonesRef.current = mergeTombstones(localTombstonesRef.current, deletedIds);
        saveLocalTombstones(localTombstonesRef.current);
      }
      if (hasAnyTombstones(addedIds)) {
        clearWorkspaceDeletions(addedIds);
        localTombstonesRef.current = subtractTombstones(localTombstonesRef.current, addedIds);
        saveLocalTombstones(localTombstonesRef.current);
      }
      if (!isSupabaseConfigured || !sessionRef.current) return;
      localDirtyRef.current = true;
      if (!cloudHydratedRef.current) return;

      const epoch = authEpochRef.current;
      const cloudPrev = sanitizeStateForCloud(prevState);
      const cloudNext = sanitizeStateForCloud(nextState);
      const options = {
        deletedIds,
        clearedDeletedIds: addedIds,
        baseState: cloudPrev,
      };
      if (immediate) {
        void pushWorkspaceSnapshotToSupabase(cloudNext, options).then((res) =>
          handlePushResult(res, epoch, nextState),
        );
      } else {
        scheduleWorkspacePush(cloudNext, {
          ...options,
          delayMs: 400,
          onResult: (res) => handlePushResult(res, epoch, nextState),
        });
      }
    },
    [handlePushResult],
  );

  const hydrateFromCloud = useCallback(
    async (options?: { background?: boolean; skipProfileCheck?: boolean }) => {
      if (!isSupabaseConfigured || !supabase || !sessionRef.current) return;
      if (hydrateInFlightRef.current) {
        hydrateQueuedRef.current = true;
        return hydrateInFlightRef.current;
      }

      const epoch = authEpochRef.current;
      const isBackground = Boolean(options?.background);
      const skipProfileCheck = Boolean(options?.skipProfileCheck);
      if (!isBackground) {
        cloudHydratedRef.current = false;
      }

      const run = async () => {
        try {
          if (!skipProfileCheck) {
            const { data: authData } = await supabase!.auth.getSession();
            if (epoch !== authEpochRef.current) return;
            if (!authData.session) {
              performSignOut({
                skipFlush: true,
                revokedReason: 'Your sign-in session expired. Sign in again to continue.',
              });
              return;
            }
          }

          const [snapRes, profileStatus] = await Promise.all([
            pullWorkspaceSnapshotFromSupabase(),
            skipProfileCheck ? Promise.resolve(null) : fetchCurrentSupabaseProfileStatus(),
          ]);

          if (epoch !== authEpochRef.current) return;

          if (profileStatus && profileStatus.status === 'revoked') {
            performSignOut({
              skipFlush: true,
              revokedReason:
                profileStatus.error ||
                'Your account has been revoked. Contact your administrator for access.',
            });
            return;
          }

          if (snapRes.error) {
            setSyncError(`Cloud sync unavailable: ${snapRes.error}`);
            return;
          }

          const combinedTombstones = mergeTombstones(
            mergeTombstones(localTombstonesRef.current, getPendingWorkspaceDeletions()),
            snapRes.tombstones ?? {},
          );
          localTombstonesRef.current = combinedTombstones;
          saveLocalTombstones(combinedTombstones);

          const hadPendingDeletions = hasAnyTombstones(getPendingWorkspaceDeletions());
          const hadLocalDirty = localDirtyRef.current;

          if (snapRes.state) {
            const hydratedRemote = mergeBrowserLiveDataIntoState(snapRes.state);
            const nextState =
              !hadLocalDirty && !hadPendingDeletions
                ? filterStateByTombstones(hydratedRemote, combinedTombstones)
                : mergeWorkspaceStates(stateRef.current, hydratedRemote, {
                    deletedIds: combinedTombstones,
                  });
            applyCloudState(nextState);
            if (hadLocalDirty || hadPendingDeletions) {
              const pushRes = await pushWorkspaceSnapshotToSupabase(sanitizeStateForCloud(nextState), {
                deletedIds: getPendingWorkspaceDeletions(),
              });
              handlePushResult(pushRes, epoch, nextState);
            }
          } else if (!snapRes.hasSnapshot) {
            const pushRes = await pushWorkspaceSnapshotToSupabase(sanitizeStateForCloud(stateRef.current), {
              deletedIds: combinedTombstones,
            });
            handlePushResult(pushRes, epoch, stateRef.current);
          }

          if (epoch !== authEpochRef.current) return;

          if (Array.isArray(snapRes.profiles) && snapRes.profiles.length > 0) {
            const nextAvatars: Record<string, string> = {};
            for (const row of snapRes.profiles) {
              const normId = normalizeAccessId(row.access_id);
              const url = (row.avatar_url ?? '').trim();
              if (normId && url && !/^data:image\/svg/i.test(url)) {
                nextAvatars[normId] = url;
              }
            }
            setAvatarsByAccessId(nextAvatars);
          }

          if (profileStatus && profileStatus.status === 'ok' && sessionRef.current) {
            const p = profileStatus.profile;
            const cur = sessionRef.current;
            const profileMatchesSession =
              !cur.accessId ||
              normalizeAccessId(p.access_id) === normalizeAccessId(cur.accessId);
            if (!profileMatchesSession) {
              return;
            }
            const nextDisplayName = p.display_name || cur.displayName;
            const nextAvatarUrl = p.avatar_url ?? undefined;
            const nextInstituteId = p.institute_id || cur.instituteId;
            const nextTeacherCode = p.teacher_code || cur.teacherCode;
            const changed =
              nextDisplayName !== cur.displayName ||
              nextAvatarUrl !== cur.avatarUrl ||
              nextInstituteId !== cur.instituteId ||
              nextTeacherCode !== cur.teacherCode;
            if (changed) {
              const updatedSession: UserSession = {
                ...cur,
                displayName: nextDisplayName,
                ...(nextAvatarUrl ? { avatarUrl: nextAvatarUrl } : {}),
                ...(nextInstituteId ? { instituteId: nextInstituteId } : {}),
                ...(nextTeacherCode ? { teacherCode: nextTeacherCode } : {}),
              };
              if (!nextAvatarUrl) {
                delete updatedSession.avatarUrl;
              }
              sessionRef.current = updatedSession;
              saveSession(updatedSession);
              setSession(updatedSession);
            }
          }

          if (snapRes.profileError) {
            setSyncError(`Profile sync warning: ${snapRes.profileError}`);
          } else if (profileStatus && profileStatus.status === 'error') {
            setSyncError(`Profile check warning: ${profileStatus.error}`);
          } else {
            setSyncError(null);
          }

          cloudHydratedRef.current = true;
        } catch (err) {
          if (epoch !== authEpochRef.current) return;
          const message = err instanceof Error ? err.message : 'Unable to sync with cloud.';
          setSyncError(`Cloud sync unavailable: ${message}`);
        }
      };

      const p = run().finally(() => {
        if (hydrateInFlightRef.current === p) {
          hydrateInFlightRef.current = null;
        }
        if (hydrateQueuedRef.current && epoch === authEpochRef.current && sessionRef.current) {
          hydrateQueuedRef.current = false;
          void hydrateFromCloud({ background: true });
        }
      });
      hydrateInFlightRef.current = p;
      return p;
    },
    [applyCloudState, handlePushResult, performSignOut],
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;
    if (!sessionRef.current) return undefined;
    const epoch = authEpochRef.current;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled || epoch !== authEpochRef.current) return;
      if (!data.session) {
        performSignOut({ skipFlush: true });
        return;
      }
      await hydrateFromCloud({ background: false });
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrateFromCloud, performSignOut]);

  const isAuthenticated = Boolean(session);

  useEffect(() => {
    if (!isSupabaseConfigured || !isAuthenticated) return undefined;
    const triggerBackgroundPull = () => {
      if (realtimeDebounceRef.current !== null) {
        window.clearTimeout(realtimeDebounceRef.current);
      }
      realtimeDebounceRef.current = window.setTimeout(() => {
        realtimeDebounceRef.current = null;
        void hydrateFromCloud({ background: true });
      }, 150);
    };

    const unsubscribeRealtime = subscribeWorkspaceRealtime({
      onSnapshotChange: triggerBackgroundPull,
      onProfileChange: triggerBackgroundPull,
      onStatusChange: (status) => {
        if (status === 'SUBSCRIBED' && cloudHydratedRef.current) {
          setSyncError((prev) => (prev && /unavailable|failed/i.test(prev) ? null : prev));
        }
      },
    });

    const unsubscribeAuth = subscribeSupabaseAuthState((event, info) => {
      if (event === 'INITIAL_SESSION' && !info.hasSession) {
        return;
      }
      if (event === 'SIGNED_OUT' || !info.hasSession) {
        const eventEpoch = authEpochRef.current;
        void (async () => {
          if (!supabase || eventEpoch !== authEpochRef.current || !sessionRef.current) return;
          const { data } = await supabase.auth.getSession();
          if (eventEpoch !== authEpochRef.current || !sessionRef.current) return;
          if (!data.session) {
            performSignOut({
              skipFlush: true,
              skipRemoteSignOut: true,
              revokedReason: 'Your sign-in session ended. Sign in again to continue.',
            });
          }
        })();
      } else if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void hydrateFromCloud({ background: true });
      }
    });

    const handleFocus = () => {
      void hydrateFromCloud({ background: true });
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void hydrateFromCloud({ background: true });
      }
    };
    const handleOnline = () => {
      const epoch = authEpochRef.current;
      if (cloudHydratedRef.current && localDirtyRef.current) {
        void flushWorkspacePush(sanitizeStateForCloud(stateRef.current), {
          deletedIds: localTombstonesRef.current,
        }).then((res) => handlePushResult(res, epoch, stateRef.current));
      }
      void hydrateFromCloud({ background: true });
    };
    const handlePageHide = () => {
      if (cloudHydratedRef.current && localDirtyRef.current) {
        void flushWorkspacePush(sanitizeStateForCloud(stateRef.current), {
          deletedIds: localTombstonesRef.current,
        });
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      if (realtimeDebounceRef.current !== null) {
        window.clearTimeout(realtimeDebounceRef.current);
        realtimeDebounceRef.current = null;
      }
      unsubscribeRealtime();
      unsubscribeAuth();
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [session?.accessId, isAuthenticated, hydrateFromCloud, handlePushResult, performSignOut]);

  const commitState = useCallback(
    (nextState: LanguaLabState, options?: { immediate?: boolean }) => {
      const prevState = stateRef.current;
      stateRef.current = nextState;
      const err = saveWorkspaceState(nextState);
      setSaveError(err);
      broadcastWorkspaceUpdate();
      setWorkspace((prevWrap) => ({ ...prevWrap, state: nextState }));
      syncMutationToCloud(prevState, nextState, Boolean(options?.immediate));
    },
    [syncMutationToCloud],
  );

  const updateState = useCallback(
    (updater: (prev: LanguaLabState) => LanguaLabState, options?: { immediate?: boolean }) => {
      const prevState = stateRef.current;
      const nextState = updater(prevState);
      stateRef.current = nextState;
      const err = saveWorkspaceState(nextState);
      setSaveError(err);
      broadcastWorkspaceUpdate();
      setWorkspace((prevWrap) => ({ ...prevWrap, state: nextState }));
      syncMutationToCloud(prevState, nextState, Boolean(options?.immediate));
    },
    [syncMutationToCloud],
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
      const latestTombstones = loadLocalTombstones();
      localTombstonesRef.current = latestTombstones;
      const reloaded = loadWorkspaceState();
      const filtered = filterStateByTombstones(reloaded.state, latestTombstones);
      stateRef.current = filtered;
      setWorkspace({ ...reloaded, state: filtered });
    });
  }, []);

  const studentScopedState = useMemo(
    () =>
      session?.role === 'student'
        ? scopeStateForStudent(state, session.accessId)
        : state,
    [state, session?.role, session?.accessId],
  );

  const unpublishedLiveAssignmentIds = useMemo(
    () =>
      new Set(
        state.assignments
          .filter((a) => Boolean(a.liveSchedule) && !a.resultsPublishedAt)
          .map((a) => a.id),
      ),
    [state.assignments],
  );

  const studentVisibleMistakes = useMemo(
    () =>
      session?.role === 'student'
        ? studentScopedState.mistakes.filter(
            (m) => !unpublishedLiveAssignmentIds.has(m.assignmentId),
          )
        : studentScopedState.mistakes,
    [session?.role, studentScopedState.mistakes, unpublishedLiveAssignmentIds],
  );

  const studentTopicOverview = useMemo<StudentTopicOverviewItem[]>(() => {
    if (session?.role !== 'student') return [];
    const byKey = new Map<
      string,
      { skill: ActiveSkill; topic: string; answeredIds: Set<string>; correctIds: Set<string>; mistakeCount: number }
    >();
    const questionById = new Map(state.bank.map((q) => [q.id, q]));
    const skills: ActiveSkill[] = ['grammar', 'vocabulary', 'listening', 'reading'];

    // Include correct/answered questions from student attempts, skipping unpublished live assignments
    const visibleQuestionIds = new Set<string>();
    const unpublishedLiveQuestionIds = new Set<string>();
    for (const att of studentScopedState.attempts) {
      if (unpublishedLiveAssignmentIds.has(att.assignmentId)) {
        for (const detail of att.questionDetails ?? []) {
          unpublishedLiveQuestionIds.add(detail.questionId);
        }
        continue;
      }
      for (const detail of att.questionDetails ?? []) {
        visibleQuestionIds.add(detail.questionId);
        const topic = detail.topic || 'General';
        const key = `${detail.skill}::${topic.toLowerCase()}`;
        const bucket = byKey.get(key) ?? {
          skill: detail.skill,
          topic,
          answeredIds: new Set<string>(),
          correctIds: new Set<string>(),
          mistakeCount: 0,
        };
        bucket.answeredIds.add(detail.questionId);
        if (detail.isCorrect) bucket.correctIds.add(detail.questionId);
        byKey.set(key, bucket);
      }
    }

    // Include skillStats progress for any questions not already covered by questionDetails,
    // excluding questions that only appeared in unpublished live assignments
    for (const sk of skills) {
      const stats = studentScopedState.skillStats[sk];
      if (!stats) continue;
      const correctSet = new Set(stats.correctIds);
      for (const qId of stats.answeredIds) {
        if (unpublishedLiveQuestionIds.has(qId) && !visibleQuestionIds.has(qId)) continue;
        const q = questionById.get(qId);
        if (!q) continue;
        const topic = getQuestionTopic(q);
        const key = `${sk}::${topic.toLowerCase()}`;
        if (!byKey.has(key)) {
          byKey.set(key, {
            skill: sk,
            topic,
            answeredIds: new Set<string>([qId]),
            correctIds: correctSet.has(qId) ? new Set<string>([qId]) : new Set<string>(),
            mistakeCount: 0,
          });
        } else {
          const bucket = byKey.get(key)!;
          if (!bucket.answeredIds.has(qId)) {
            bucket.answeredIds.add(qId);
            if (correctSet.has(qId)) bucket.correctIds.add(qId);
          }
        }
      }
    }

    // Overlay visible unresolved mistakes (unpublished live assignments excluded)
    for (const m of studentVisibleMistakes) {
      if (m.status !== 'unresolved') continue;
      const topic = m.topic || 'General';
      const key = `${m.skill}::${topic.toLowerCase()}`;
      const bucket = byKey.get(key) ?? {
        skill: m.skill,
        topic,
        answeredIds: new Set<string>(),
        correctIds: new Set<string>(),
        mistakeCount: 0,
      };
      bucket.mistakeCount += 1;
      byKey.set(key, bucket);
    }

    const items: StudentTopicOverviewItem[] = [];
    for (const bucket of byKey.values()) {
      const answeredCount = bucket.answeredIds.size;
      const correctCount = bucket.correctIds.size;
      const hasUnresolvedMistake = bucket.mistakeCount > 0;
      const isWeak = hasUnresolvedMistake || (answeredCount > 0 && correctCount < answeredCount);
      if (!isWeak && correctCount === 0) continue;
      items.push({
        skill: bucket.skill,
        topic: bucket.topic,
        correctCount,
        answeredCount: Math.max(answeredCount, bucket.mistakeCount),
        mistakeCount: bucket.mistakeCount,
        status: isWeak ? 'needs-attention' : 'mastered',
      });
    }

    return items.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'needs-attention' ? -1 : 1;
      if (a.skill !== b.skill) return a.skill.localeCompare(b.skill);
      return a.topic.localeCompare(b.topic);
    });
  }, [
    session?.role,
    state.bank,
    studentScopedState.attempts,
    studentScopedState.skillStats,
    studentVisibleMistakes,
    unpublishedLiveAssignmentIds,
  ]);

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
    () => studentVisibleMistakes.filter((m) => m.status === 'unresolved'),
    [studentVisibleMistakes],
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
      document.title = 'Sign In | CLSL';
    } else if (runner) {
      document.title =
        runner.kind === 'clearance'
          ? 'Mistake Clearance | CLSL'
          : `${runner.built.assignmentTitle} | CLSL`;
    } else if (session.role === 'admin') {
      document.title = 'Startup Provisioning Console | CLSL';
    } else if (session.role === 'teacher') {
      document.title = 'Teacher Studio | CLSL';
    } else if (studentTab === 'mistakes') {
      document.title = `Mistakes (${unresolvedMistakes.length}) | CLSL`;
    } else if (studentTab === 'practice-again') {
      document.title = `Practice Again (${unresolvedMistakes.length}) | CLSL`;
    } else if (studentTab === 'assessments') {
      document.title = 'Assignments | CLSL';
    } else if (studentTab === 'study') {
      document.title = 'Study | CLSL';
    } else if (studentTab === 'life-skills') {
      document.title = 'Life Skills | CLSL';
    } else if (studentTab === 'skill') {
      document.title = `${SKILL_META[selectedSkill].label} | CLSL`;
    } else if (studentTab === 'writing') {
      document.title = 'Writing Practice | CLSL';
    } else if (studentTab === 'speaking') {
      document.title = 'Speaking Practice | CLSL';
    } else {
      document.title = 'CLSL | Communication and Life Skills Lab';
    }
  }, [session, runner, studentTab, selectedSkill, unresolvedMistakes.length]);

  const isAssessmentInProgress =
    runner?.kind === 'assessment' && !runner.submitted && runner.built.allQuestions.length > 0;

  useEffect(() => {
    if (!session) return undefined;
    const checkWeeklyAwards = () => {
      const res = awardCompletedWeeklyLeaderboardCycle(stateRef.current);
      if (res.awardedCount > 0) {
        commitState(res.nextState, { immediate: true });
      }
    };
    checkWeeklyAwards();
    const intervalId = window.setInterval(checkWeeklyAwards, 60_000);
    return () => window.clearInterval(intervalId);
  }, [session, commitState]);

  const handleSignIn = (nextSession: UserSession) => {
    authEpochRef.current += 1;
    cancelPendingWorkspacePush();
    hydrateInFlightRef.current = null;
    localDirtyRef.current = false;
    hydrateQueuedRef.current = false;
    setSyncError(null);
    setRevokedNotice(null);
    const resolvedAvatar =
      !isSupabaseConfigured && !nextSession.avatarUrl
        ? getLocalAvatarForAccessId(nextSession.accessId)
        : nextSession.avatarUrl;
    const normalizedSession: UserSession = resolvedAvatar
      ? { ...nextSession, avatarUrl: resolvedAvatar }
      : { ...nextSession };
    if (!resolvedAvatar) {
      delete normalizedSession.avatarUrl;
    }
    const err = saveSession(normalizedSession);
    setSaveError(err);
    setSession(normalizedSession);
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
    closePublicPages();
    sessionRef.current = normalizedSession;
    void hydrateFromCloud({ background: false, skipProfileCheck: true });
  };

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
      if (unpublishedLiveAssignmentIds.has(m.assignmentId)) return false;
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

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const themeTransitionSeqRef = useRef(0);

  const handleToggleTheme = (origin?: { x: number; y: number }) => {
    const next = toggleTheme(theme);
    saveTheme(next);

    const root = document.documentElement;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startViewTransition = (
      document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
        };
      }
    ).startViewTransition;

    if (!startViewTransition || prefersReduced || typeof window === 'undefined') {
      applyTheme(next);
      setTheme(next);
      return;
    }

    const x = origin?.x ?? window.innerWidth / 2;
    const y = origin?.y ?? window.innerHeight / 2;
    const endRadius =
      Math.ceil(
        Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y),
        ),
      ) + 2;

    const seq = (themeTransitionSeqRef.current += 1);
    root.classList.add('is-theme-transitioning');

    const transition = startViewTransition.call(document, () => {
      flushSync(() => {
        applyTheme(next);
        setTheme(next);
      });
    });

    transition.ready
      .then(() => {
        if (seq !== themeTransitionSeqRef.current) return;
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 950,
            easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
            fill: 'both',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => {
        // Ignore aborted transition when rapidly toggling theme.
      });

    transition.finished
      .catch(() => {
        // Ignore aborted transition rejection.
      })
      .finally(() => {
        if (seq === themeTransitionSeqRef.current) {
          root.classList.remove('is-theme-transitioning');
        }
      });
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
    const activeSession = sessionRef.current;
    const res = recordAssessmentSubmission(stateRef.current, {
      assignmentId: runner.built.assignmentId,
      assignmentTitle: runner.built.assignmentTitle,
      startedAt,
      items: runner.built.allQuestions,
      answers,
      questionTimingsMs: timing?.questionTimingsMs,
      totalDurationMs: timing?.totalDurationMs,
      integrityFlags: timing?.integrityFlags,
      student: activeSession
        ? {
            accessId: activeSession.accessId,
            displayName: activeSession.displayName,
            handle: activeSession.handle,
          }
        : undefined,
    });
    commitState(res.nextState, { immediate: true });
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
    commitState(res.nextState, { immediate: true });
    return { cleared: res.cleared };
  };

  const handleAddQuestions = (questions: Question[]) => {
    updateState((prev) => addQuestionsToBank(prev, questions), { immediate: true });
  };

  const handleUpdateQuestion = (question: Question) => {
    updateState((prev) => updateQuestionInBank(prev, question), { immediate: true });
  };

  const handleDeleteQuestion = (questionId: string) => {
    updateState((prev) => removeQuestionFromBank(prev, questionId), { immediate: true });
  };

  const handleRenameInstitute = (instituteId: string, newName: string) => {
    updateState((prev) => renameInstituteInState(prev, instituteId, newName), { immediate: true });
  };

  const handleUpdateTeacherClassName = (teacherId: string, className: string) => {
    updateState((prev) => updateTeacherClassName(prev, teacherId, className), { immediate: true });
  };

  const handlePublishAssignment = (assignment: Assignment) => {
    updateState(
      (prev) => {
        const withAssignment = addAssignment(prev, assignment);
        if (
          assignment.createdBy !== 'teacher' ||
          !assignment.teacherId ||
          /^ADM-/i.test(normalizeAccessId(assignment.teacherId))
        ) {
          return withAssignment;
        }
        const dueLabel =
          !assignment.liveSchedule && assignment.dueDate
            ? formatDueDateLabel(assignment.dueDate)
            : null;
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
      },
      { immediate: true },
    );
  };

  const handleDeleteAssignment = (assignmentId: string) => {
    updateState((prev) => removeAssignment(prev, assignmentId), { immediate: true });
  };

  const handlePublishAssignmentResults = (assignmentId: string) => {
    updateState((prev) => publishAssignmentResults(prev, assignmentId), { immediate: true });
  };

  const handleUpdateAssignmentDueDate = (assignmentId: string, dueDate?: string) => {
    updateState((prev) => updateAssignmentDueDate(prev, assignmentId, dueDate), { immediate: true });
  };

  const handleUpsertProgressionDeadline = (payload: {
    teacherId: string;
    skill: AllSkill;
    difficulty?: Difficulty;
    dueDate?: string;
  }) => {
    updateState((prev) => upsertProgressionDeadline(prev, payload), { immediate: true });
  };

  const handleRemoveProgressionDeadline = (deadlineId: string) => {
    updateState((prev) => removeProgressionDeadline(prev, deadlineId), { immediate: true });
  };

  const handleResetSeenCycle = (skills?: ActiveSkill[]) => {
    const studentId = sessionRef.current?.role === 'student' ? sessionRef.current.accessId : undefined;
    updateState((prev) => resetSeenHistory(prev, skills, studentId), { immediate: true });
  };

  const handleRemoveAccessId = async (
    credentialId: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const normId = normalizeAccessId(credentialId);
    const target = stateRef.current.accessIds.find((c) => normalizeAccessId(c.id) === normId);
    if (!target) {
      return { ok: false, error: `ID "${normId}" was not found.` };
    }
    if (target.isDemo || target.role === 'admin') {
      return { ok: false, error: 'Demo and administrator accounts cannot be revoked.' };
    }
    if (
      sessionRef.current?.accessId &&
      normalizeAccessId(sessionRef.current.accessId) === normId
    ) {
      return { ok: false, error: 'You cannot revoke the account you are currently signed in as.' };
    }
    if (isSupabaseConfigured) {
      const cloudRes = await revokeUserViaSupabase(normId);
      if (!cloudRes.ok) {
        return {
          ok: false,
          error: cloudRes.error ?? `Could not revoke ${normId} in Supabase.`,
        };
      }
    }
    updateState((prev) => removeAccessCredential(prev, normId), { immediate: true });
    return { ok: true };
  };

  const handleResetCredentialPassword = async (
    credentialId: string,
    newPassword: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const normId = normalizeAccessId(credentialId);
    const actor = sessionRef.current;
    if (!actor) {
      return { ok: false, error: 'Sign in required before resetting passwords.' };
    }
    const actorId = normalizeAccessId(actor.accessId ?? '');
    if (actor.role === 'student' && actorId !== normId) {
      return { ok: false, error: 'Students can only update their own password.' };
    }
    if (actor.role === 'teacher' && actorId !== normId) {
      const allowedIds = new Set(
        getStudentsForTeacher(stateRef.current.accessIds, actorId || DEMO_TEACHER_ID).map((s) =>
          normalizeAccessId(s.id),
        ),
      );
      if (!allowedIds.has(normId)) {
        return { ok: false, error: 'Teachers can only reset passwords for their own assigned students.' };
      }
    }

    const res = updateCredentialPassword(stateRef.current, normId, newPassword);
    if ('error' in res) {
      return { ok: false, error: res.error };
    }
    if (isSupabaseConfigured) {
      const cloudRes = await updatePasswordViaSupabase(normId, newPassword);
      if (!cloudRes.ok) {
        return { ok: false, error: cloudRes.error ?? 'Could not update password in Supabase.' };
      }
    }
    updateState(
      (prev) => {
        const applied = updateCredentialPassword(prev, normId, newPassword);
        return 'error' in applied ? prev : applied.nextState;
      },
      { immediate: true },
    );
    return { ok: true };
  };

  const handleUpdateCredentialLabel = async (
    credentialId: string,
    newLabel: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const normId = normalizeAccessId(credentialId);
    const cleanLabel = newLabel.trim();
    const res = updateCredentialLabel(stateRef.current, normId, cleanLabel);
    if ('error' in res) {
      return { ok: false, error: res.error };
    }
    if (isSupabaseConfigured) {
      const cloudRes = await updateProfileDisplayNameInSupabase(normId, cleanLabel);
      if (!cloudRes.ok) {
        return {
          ok: false,
          error:
            cloudRes.error ??
            (cloudRes.rlsBlocked
              ? 'Display name update was blocked by database permissions.'
              : 'Could not update display name in Supabase.'),
        };
      }
    }
    updateState(
      (prev) => {
        const applied = updateCredentialLabel(prev, normId, cleanLabel);
        return 'error' in applied ? prev : applied.nextState;
      },
      { immediate: true },
    );
    if (
      sessionRef.current?.accessId &&
      normalizeAccessId(sessionRef.current.accessId) === normId
    ) {
      const updatedSession = { ...sessionRef.current, displayName: cleanLabel };
      sessionRef.current = updatedSession;
      saveSession(updatedSession);
      setSession(updatedSession);
    }
    return { ok: true };
  };

  const handleRegisterInstitute = (
    input: RegisterInstituteInput,
  ): { ok: boolean; error?: string } => {
    const res = registerInstituteInState(stateRef.current, input);
    if ('error' in res) {
      return { ok: false, error: res.error };
    }
    commitState(res.nextState, { immediate: true });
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
    const issuedCred = res.nextState.accessIds.find(
      (c) => normalizeAccessId(c.id) === normalizeAccessId(res.receipt.id),
    );
    if (issuedCred) {
      updateState(
        (prev) =>
          prev.accessIds.some((c) => normalizeAccessId(c.id) === normalizeAccessId(issuedCred.id))
            ? prev
            : { ...prev, accessIds: [...prev.accessIds, issuedCred] },
        { immediate: true },
      );
    }
    return { ok: true as const, receipt: res.receipt };
  };

  const handleAllocateStudents = async (input: AllocateStudentsInput) => {
    const res = allocateStudentsInState(stateRef.current, input);
    if ('error' in res) {
      return { ok: false as const, error: res.error };
    }
    const prevIdSet = new Set(stateRef.current.accessIds.map((c) => normalizeAccessId(c.id)));
    const createdCreds = res.nextState.accessIds.filter(
      (c) => !prevIdSet.has(normalizeAccessId(c.id)),
    );
    const createdById = new Map(createdCreds.map((c) => [normalizeAccessId(c.id), c]));

    if (isSupabaseConfigured) {
      const provisionedReceipts: ProvisionedAccountReceipt[] = [];
      let failedError: string | null = null;
      let failedId: string | null = null;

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
          failedId = receipt.id;
          failedError = cloudRes.error ?? `Could not provision ${receipt.id} in Supabase.`;
          break;
        }
        provisionedReceipts.push(receipt);
      }

      if (provisionedReceipts.length > 0) {
        const toAdd = provisionedReceipts
          .map((r) => createdById.get(normalizeAccessId(r.id)))
          .filter((c): c is NonNullable<typeof c> => Boolean(c));
        updateState(
          (prev) => {
            const existing = new Set(prev.accessIds.map((c) => normalizeAccessId(c.id)));
            const fresh = toAdd.filter((c) => !existing.has(normalizeAccessId(c.id)));
            return fresh.length > 0 ? { ...prev, accessIds: [...prev.accessIds, ...fresh] } : prev;
          },
          { immediate: true },
        );
      }

      if (failedError) {
        const partialMsg =
          provisionedReceipts.length > 0
            ? `Provisioned ${provisionedReceipts.length} account(s) (${provisionedReceipts
                .map((r) => r.id)
                .join(', ')}), then stopped at ${failedId}: ${failedError}`
            : failedError;
        return {
          ok: false as const,
          error: partialMsg,
          ...(provisionedReceipts.length > 0 ? { partialReceipts: provisionedReceipts } : {}),
        };
      }
      return { ok: true as const, receipts: provisionedReceipts };
    }

    if (createdCreds.length > 0) {
      updateState(
        (prev) => {
          const existing = new Set(prev.accessIds.map((c) => normalizeAccessId(c.id)));
          const fresh = createdCreds.filter((c) => !existing.has(normalizeAccessId(c.id)));
          return fresh.length > 0 ? { ...prev, accessIds: [...prev.accessIds, ...fresh] } : prev;
        },
        { immediate: true },
      );
    }
    return { ok: true as const, receipts: res.receipts };
  };

  const handleAllocateIndividualStudents = async (input: AllocateIndividualStudentsInput) => {
    const res = allocateIndividualStudentsInState(stateRef.current, input);
    if ('error' in res) {
      return { ok: false as const, error: res.error };
    }
    const prevIdSet = new Set(stateRef.current.accessIds.map((c) => normalizeAccessId(c.id)));
    const createdCreds = res.nextState.accessIds.filter(
      (c) => !prevIdSet.has(normalizeAccessId(c.id)),
    );
    const createdById = new Map(createdCreds.map((c) => [normalizeAccessId(c.id), c]));

    if (isSupabaseConfigured) {
      const provisionedReceipts: ProvisionedAccountReceipt[] = [];
      let failedError: string | null = null;
      let failedId: string | null = null;

      for (const receipt of res.receipts) {
        const parsed = parseAccessId(receipt.id);
        const cloudRes = await provisionUserViaSupabase({
          accessId: receipt.id,
          password: receipt.password,
          displayName: receipt.label,
          role: 'student',
          instituteId: parsed?.instituteId ?? '00000',
          teacherCode: parsed?.teacherCode ?? '0',
          studentCode: parsed?.studentCode,
        });
        if (!cloudRes.ok) {
          failedId = receipt.id;
          failedError = cloudRes.error ?? `Could not provision ${receipt.id} in Supabase.`;
          break;
        }
        provisionedReceipts.push(receipt);
      }

      if (provisionedReceipts.length > 0) {
        const toAdd = provisionedReceipts
          .map((r) => createdById.get(normalizeAccessId(r.id)))
          .filter((c): c is NonNullable<typeof c> => Boolean(c));
        updateState(
          (prev) => {
            const existing = new Set(prev.accessIds.map((c) => normalizeAccessId(c.id)));
            const fresh = toAdd.filter((c) => !existing.has(normalizeAccessId(c.id)));
            return fresh.length > 0 ? { ...prev, accessIds: [...prev.accessIds, ...fresh] } : prev;
          },
          { immediate: true },
        );
      }

      if (failedError) {
        const partialMsg =
          provisionedReceipts.length > 0
            ? `Provisioned ${provisionedReceipts.length} account(s) (${provisionedReceipts
                .map((r) => r.id)
                .join(', ')}), then stopped at ${failedId}: ${failedError}`
            : failedError;
        return {
          ok: false as const,
          error: partialMsg,
          ...(provisionedReceipts.length > 0 ? { partialReceipts: provisionedReceipts } : {}),
        };
      }
      return { ok: true as const, receipts: provisionedReceipts };
    }

    if (createdCreds.length > 0) {
      updateState(
        (prev) => {
          const existing = new Set(prev.accessIds.map((c) => normalizeAccessId(c.id)));
          const fresh = createdCreds.filter((c) => !existing.has(normalizeAccessId(c.id)));
          return fresh.length > 0 ? { ...prev, accessIds: [...prev.accessIds, ...fresh] } : prev;
        },
        { immediate: true },
      );
    }
    return { ok: true as const, receipts: res.receipts };
  };

  const handleUpsertTopicMaterial = (material: TopicMaterial) => {
    updateState((prev) => upsertTopicMaterial(prev, material), { immediate: true });
  };

  const handleAddTopicQuestionSet = (payload: {
    material?: TopicMaterial;
    questions: Question[];
  }) => {
    updateState((prev) => addTopicQuestionSet(prev, payload), { immediate: true });
  };

  const handleMarkMessageRead = (messageId: string) => {
    updateState((prev) => markTeacherMessageRead(prev, messageId), { immediate: true });
  };

  const handleMarkAllMessagesRead = () => {
    if (!sessionRef.current?.accessId) return;
    const targetId = sessionRef.current.accessId;
    updateState((prev) => markAllTeacherMessagesRead(prev, targetId), { immediate: true });
  };

  const handleSendTeacherMessage = (payload: SendTeacherMessagePayload) => {
    updateState((prev) => sendTeacherMessage(prev, payload), { immediate: true });
  };

  const handleSendTeacherAnnouncement = (payload: SendTeacherAnnouncementPayload): number => {
    const res = sendTeacherAnnouncement(stateRef.current, payload);
    if (res.sentCount > 0) {
      commitState(res.nextState, { immediate: true });
    }
    return res.sentCount;
  };

  const handleRemoveTeacherMessage = (messageId: string) => {
    updateState((prev) => removeTeacherMessage(prev, messageId), { immediate: true });
  };

  const handleAddWritingPrompt = (prompt: WritingPrompt) => {
    updateState((prev) => addWritingPrompt(prev, prompt), { immediate: true });
  };

  const handleRemoveWritingPrompt = (promptId: string) => {
    updateState((prev) => removeWritingPrompt(prev, promptId), { immediate: true });
  };

  const handleSubmitWriting = (payload: {
    prompt: WritingPrompt;
    responseText: string;
    timeSpentMs: number;
    authorship?: WritingSubmission['authorship'];
    aiFeedback?: WritingAiFeedback;
  }) => {
    const activeSession = sessionRef.current;
    const res = recordWritingSubmission(stateRef.current, {
      ...payload,
      student: activeSession
        ? {
            accessId: activeSession.accessId,
            displayName: activeSession.displayName,
            handle: activeSession.handle,
          }
        : undefined,
    });
    commitState(res.nextState, { immediate: true });
    return res.submission;
  };

  const handleReviewWritingSubmission = (submissionId: string, feedback: string) => {
    updateState((prev) => reviewWritingSubmission(prev, submissionId, feedback), {
      immediate: true,
    });
  };

  const handleAddSpeakingParagraph = (paragraph: SpeakingParagraph) => {
    updateState((prev) => addSpeakingParagraph(prev, paragraph), { immediate: true });
  };

  const handleRemoveSpeakingParagraph = (paragraphId: string) => {
    updateState((prev) => removeSpeakingParagraph(prev, paragraphId), { immediate: true });
  };

  const handleSubmitSpeaking = (payload: {
    paragraph: SpeakingParagraph;
    spokenTranscript: string;
    alternativeTranscripts?: string[];
    recognitionConfidence?: number | null;
    pauseCount?: number;
    longestPauseMs?: number;
    speechLang?: string;
    audioRecordingId?: string;
    audioExpiresAt?: string;
    audioMimeType?: string;
    durationMs: number;
    recognitionUsed: boolean;
    authorship?: SpeakingAttempt['authorship'];
  }) => {
    const activeSession = sessionRef.current;
    const res = recordSpeakingAttempt(stateRef.current, {
      ...payload,
      student: activeSession
        ? {
            accessId: activeSession.accessId,
            displayName: activeSession.displayName,
            handle: activeSession.handle,
          }
        : undefined,
    });
    commitState(res.nextState, { immediate: true });
    return res.attempt;
  };

  useEffect(() => {
    void pruneExpiredSpeakingAudio();
  }, []);

  const handleReviewSpeakingAttempt = (attemptId: string, feedback: string) => {
    updateState((prev) => reviewSpeakingAttempt(prev, attemptId, feedback), { immediate: true });
  };

  const handleRecordLiveBattle = useCallback((record: LiveBattleRecord) => {
    updateState((prev) => {
      const next = recordLiveBattle(prev, record);
      saveLocalLiveBattleHistory(next.liveBattleHistory ?? []);
      return next;
    }, { immediate: true });
  }, [updateState]);

  const handleRecordLiveArenaSession = useCallback((record: LiveArenaSessionRecord) => {
    updateState((prev) => {
      const next = recordLiveArenaSession(prev, record);
      saveLocalLiveArenaSessions(next.liveArenaSessions ?? []);
      return next;
    }, { immediate: true });
  }, [updateState]);

  const teacherOwnedBankCount = useMemo(() => {
    if (session?.role !== 'teacher') return 0;
    const normTeacher = normalizeAccessId(session.accessId ?? '');
    const mcq = state.bank.filter(
      (q) => q.source === 'teacher' && (!q.teacherId || normalizeAccessId(q.teacherId) === normTeacher),
    ).length;
    const wr = (state.writingPrompts ?? []).filter(
      (p) => p.createdBy === 'teacher' && (!p.teacherId || normalizeAccessId(p.teacherId) === normTeacher),
    ).length;
    const sp = (state.speakingParagraphs ?? []).filter(
      (p) => p.createdBy === 'teacher' && (!p.teacherId || normalizeAccessId(p.teacherId) === normTeacher),
    ).length;
    return mcq + wr + sp;
  }, [session?.role, session?.accessId, state.bank, state.writingPrompts, state.speakingParagraphs]);

  const adminDefaultBankCount = useMemo(() => {
    if (session?.role !== 'admin') return 0;
    const mcq = state.bank.filter((q) => isDefaultClslQuestion(q)).length;
    const wr = (state.writingPrompts ?? []).filter((p) => isDefaultClslPrompt(p)).length;
    const sp = (state.speakingParagraphs ?? []).filter((p) => isDefaultClslPrompt(p)).length;
    return mcq + wr + sp;
  }, [session?.role, state.bank, state.writingPrompts, state.speakingParagraphs]);

  const handlePracticeTeacherQuestions = (skill: ActiveSkill) => {
    if (session?.role !== 'student') return;
    const scoped = scopeStateForStudent(stateRef.current, session.accessId);
    const teacherQs = scoped.bank.filter((q) => q.skill === skill && !isDefaultClslQuestion(q));
    if (teacherQs.length === 0) return;
    const built = buildTopicPracticeAssessment(
      teacherQs,
      teacherQs[0]?.teacherName ? `Questions by ${teacherQs[0].teacherName}` : 'Teacher Questions',
      scoped.seenQuestionIds,
      {
        skillStats: scoped.skillStats,
        mistakes: scoped.mistakes,
        skill,
        maxLevel: 3,
      },
    );
    // Keep all teacher questions for this skill in one focused quiz even if topics vary
    const items = teacherQs.map((q) => ({
      sectionNumber: (q.difficulty === 'hard' ? 3 : q.difficulty === 'medium' ? 2 : 1) as SectionNumber,
      question: q,
    }));
    const customBuilt: BuiltAssessment = {
      ...built,
      assignmentId: `teacher-qs-${skill}-${Date.now()}`,
      assignmentTitle: `${teacherQs[0]?.teacherName ?? 'Your Teacher'} · ${SKILL_META[skill].label} Questions`,
      totalRequested: items.length,
      totalSelected: items.length,
      allQuestions: items,
      sections: [
        { sectionNumber: 1 as const, label: 'Level 1', difficulty: 'easy' as const, requestedCount: items.filter((i) => i.sectionNumber === 1).length, questions: items.filter((i) => i.sectionNumber === 1).map((i) => i.question) },
        { sectionNumber: 2 as const, label: 'Level 2', difficulty: 'medium' as const, requestedCount: items.filter((i) => i.sectionNumber === 2).length, questions: items.filter((i) => i.sectionNumber === 2).map((i) => i.question) },
        { sectionNumber: 3 as const, label: 'Level 3', difficulty: 'hard' as const, requestedCount: items.filter((i) => i.sectionNumber === 3).length, questions: items.filter((i) => i.sectionNumber === 3).map((i) => i.question) },
      ].filter((s) => s.questions.length > 0),
      shortages: [],
    };
    const sessionKey = ++runnerSeqRef.current;
    setPendingClearancePrompt({ open: false });
    setPendingExitAction(null);
    setRunner({ kind: 'assessment', sessionKey, built: customBuilt, submitted: false });
  };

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
    if (session?.role === 'admin' || !activeCredential?.instituteId) return undefined;
    return (state.institutes ?? []).find(
      (inst) => inst.id === activeCredential.instituteId,
    )?.name;
  }, [session?.role, activeCredential?.instituteId, state.institutes]);

  const teacherAssignedStudentCount = useMemo(() => {
    if (session?.role !== 'teacher') return undefined;
    return getStudentsForTeacher(state.accessIds, session.accessId || DEMO_TEACHER_ID).length;
  }, [session?.role, session?.accessId, state.accessIds]);

  const isIndividualStudent = useMemo(
    () =>
      session?.role === 'student' &&
      Boolean(activeCredential && isIndividualStudentCredential(activeCredential)),
    [session?.role, activeCredential],
  );

  const studentLeaderboardRank = useMemo<1 | 2 | 3 | null>(() => {
    if (session?.role !== 'student' || !session.accessId) return null;
    const normSelf = normalizeAccessId(session.accessId);
    const entries = computeLeaderboardEntries(state, {
      teacherId: isIndividualStudent ? undefined : activeCredential?.assignedTeacherId,
      sortBy: 'daily',
      weekWindow: getWeeklyLeaderboardWindow(),
    });
    const match = entries.find((e) => normalizeAccessId(e.studentId) === normSelf);
    if (!match || match.rank < 1 || match.rank > 3) return null;
    return match.rank as 1 | 2 | 3;
  }, [session?.role, session?.accessId, state, isIndividualStudent, activeCredential?.assignedTeacherId]);

  useEffect(() => {
    if (!session) setCommonsOpen(false);
  }, [session]);

  if (dictionaryOpen && session !== null && runner === null) {
    return <DictionaryPage onGoHome={closeDictionaryPage} />;
  }

  if (
    session !== null &&
    runner === null &&
    (commonsOpen || (session.role === 'teacher' && teacherTab === 'community'))
  ) {
    const isTeacher = session.role === 'teacher' || session.role === 'admin';
    return (
      <WritingCommonsView
        session={session}
        mode={isTeacher ? 'teacher' : 'student'}
        standalone
        onBack={() => {
          setCommonsOpen(false);
          if (session.role === 'teacher') {
            setTeacherTab('home');
          } else {
            setStudentTab('live-battle');
          }
        }}
      />
    );
  }

  if (plannerOpen) {
    return (
      <CoursePlannerPage
        isSignedIn={session !== null}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onReturnToWorkspace={closePublicPages}
        onNavigateToLogin={closePublicPages}
        onOpenAbout={openAboutPage}
        onOpenSupport={openContactPage}
      />
    );
  }

  if (supportOpen) {
    return (
      <ContactUsPage
        session={session}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onNavigateToLogin={closePublicPages}
        onReturnToWorkspace={closePublicPages}
        onOpenAbout={openAboutPage}
      />
    );
  }

  if (aboutOpen) {
    return (
      <AboutUsPage
        isSignedIn={session !== null}
        activeDisplayName={session?.displayName}
        activeAccessId={session?.accessId}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onNavigateToLogin={closePublicPages}
        onReturnToWorkspace={closePublicPages}
        onOpenSupport={openContactPage}
      />
    );
  }

  if (session === null) {
    return (
      <>
        {revokedNotice && !idlePlayground.active && (
          <div
            role="alert"
            className="alert-inline-error"
            style={{
              position: 'fixed',
              top: '16px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 60,
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              maxWidth: 'min(560px, calc(100vw - 32px))',
            }}
          >
            <span>{revokedNotice}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setRevokedNotice(null)}
            >
              Dismiss
            </button>
          </div>
        )}
        {idlePlayground.active ? (
          <IdleLettersPlayground
            studentLabel={idlePlayground.studentLabel}
            onReturnToLogin={() => setIdlePlayground({ active: false })}
          />
        ) : (
          <LoginScreen
            state={state}
            onSignIn={handleSignIn}
            onOpenAbout={openAboutPage}
          />
        )}
        <SiteCornerControls
          onOpenAbout={openAboutPage}
          onOpenSupport={openContactPage}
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
        adminTab={adminTab}
        unresolvedMistakeCount={unresolvedMistakes.length}
        reminderCount={unreadStudentMessages.length}
        teacherBankCount={teacherOwnedBankCount}
        adminBankCount={adminDefaultBankCount}
        adminIndividualCount={getIndividualStudents(state.accessIds).length}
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
        onSelectAdminTab={(tab) => {
          setAdminTab(tab);
          setSearchQuery('');
        }}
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
          theme={theme}
          canScrollTop={isScrolled}
          onToggleSound={handleToggleSound}
          onToggleTheme={handleToggleTheme}
          onOpenPlanner={openPlannerPage}
          onScrollTop={handleScrollToTop}
          onOpenDictionary={openDictionaryPage}
          onQuickAction={handleQuickAction}
        />

        <main ref={mainContainerRef} id="main-content" className="main-container" tabIndex={-1}>
          {(storageWarning || saveError) && (
            <div role="alert" className="alert-inline-error">
              {saveError ?? storageWarning}
            </div>
          )}

          {isSupabaseConfigured && syncError && (
            <div
              role="alert"
              className="alert-inline-error"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <span>{syncError}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSyncError(null)}
              >
                Dismiss
              </button>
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
              avatarsByAccessId={avatarsByAccessId}
              activeTab={adminTab}
              onChangeTab={setAdminTab}
              searchQuery={searchQuery}
              onAddQuestions={handleAddQuestions}
              onUpdateQuestion={handleUpdateQuestion}
              onDeleteQuestion={handleDeleteQuestion}
              onUpsertTopicMaterial={handleUpsertTopicMaterial}
              onAddTopicQuestionSet={handleAddTopicQuestionSet}
              onPublishAssignment={handlePublishAssignment}
              onPublishAssignmentResults={handlePublishAssignmentResults}
              onDeleteAssignment={handleDeleteAssignment}
              onUpdateAssignmentDueDate={handleUpdateAssignmentDueDate}
              onUpsertProgressionDeadline={handleUpsertProgressionDeadline}
              onRemoveProgressionDeadline={handleRemoveProgressionDeadline}
              onAddWritingPrompt={handleAddWritingPrompt}
              onRemoveWritingPrompt={handleRemoveWritingPrompt}
              onAddSpeakingParagraph={handleAddSpeakingParagraph}
              onRemoveSpeakingParagraph={handleRemoveSpeakingParagraph}
              onSendTeacherMessage={handleSendTeacherMessage}
              onSendTeacherAnnouncement={handleSendTeacherAnnouncement}
              onRemoveTeacherMessage={handleRemoveTeacherMessage}
              onRegisterInstitute={handleRegisterInstitute}
              onIssueTeacher={handleIssueTeacher}
              onAllocateStudents={handleAllocateStudents}
              onAllocateIndividualStudents={handleAllocateIndividualStudents}
              onResetPassword={handleResetCredentialPassword}
              onUpdateLabel={handleUpdateCredentialLabel}
              onRevokeCredential={handleRemoveAccessId}
              onRenameInstitute={handleRenameInstitute}
            />
          ) : session.role === 'teacher' ? (
            <TeacherStudio
              state={state}
              session={session}
              avatarsByAccessId={avatarsByAccessId}
              activeTab={teacherTab}
              searchQuery={searchQuery}
              onChangeTab={handleSelectTeacherTab}
              onAddQuestions={handleAddQuestions}
              onUpdateQuestion={handleUpdateQuestion}
              onDeleteQuestion={handleDeleteQuestion}
              onUpsertTopicMaterial={handleUpsertTopicMaterial}
              onAddTopicQuestionSet={handleAddTopicQuestionSet}
              onPublishAssignment={handlePublishAssignment}
              onPublishAssignmentResults={handlePublishAssignmentResults}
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
              onResetStudentPassword={handleResetCredentialPassword}
              onUpdateClassName={handleUpdateTeacherClassName}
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
              studentId={session.accessId}
              teacherMessages={studentTeacherMessages}
              studentTeacherId={activeCredential?.assignedTeacherId}
              isIndividualStudent={isIndividualStudent}
              searchQuery={searchQuery}
              onOpenSkill={handleOpenSkill}
              onOpenLifeSkills={() => {
                setLifeSkillsCategory(null);
                handleSelectStudentTab('life-skills');
              }}
              onOpenLifeSkillsCategory={(cat) => {
                setLifeSkillsCategory(cat);
                handleSelectStudentTab('life-skills');
              }}
              onOpenLeaderboard={() => handleSelectStudentTab('leaderboard')}
              onMarkMessageRead={handleMarkMessageRead}
            />
          ) : studentTab === 'study' ? (
            <StudyHubView
              searchQuery={searchQuery}
              onBackToHome={() => handleSelectStudentTab('home')}
            />
          ) : studentTab === 'life-skills' ? (
            <LifeSkillsView
              studentId={session.accessId}
              assignedTeacherId={activeCredential?.assignedTeacherId}
              initialCategory={lifeSkillsCategory}
              searchQuery={searchQuery}
              onBackToHome={() => handleSelectStudentTab('home')}
            />
          ) : studentTab === 'leaderboard' ? (
            <LeaderboardView
              state={state}
              teacherId={isIndividualStudent ? undefined : activeCredential?.assignedTeacherId}
              isIndividualStudent={isIndividualStudent}
              currentStudentId={session.accessId}
              avatarsByAccessId={avatarsByAccessId}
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
              onOpenWritingCommons={() => setCommonsOpen(true)}
              onBackToHome={() => handleSelectStudentTab('home')}
            />
          ) : studentTab === 'skill' ? (
            <SkillDetailView
              state={studentScopedState}
              skill={selectedSkill}
              studentKey={session.accessId ?? session.displayName}
              studentTeacherId={activeCredential?.assignedTeacherId}
              searchQuery={searchQuery}
              onBackToHome={() => handleSelectStudentTab('home')}
              onStartProgressivePractice={handleStartProgressiveSkillPractice}
              onStartSkillMistakeClearance={() =>
                handleStartMistakeClearance({ skill: selectedSkill })
              }
              onPracticeTopic={(topic) => handlePracticeTopic(topic, { skill: selectedSkill })}
              onPracticeTeacherQuestions={handlePracticeTeacherQuestions}
            />
          ) : studentTab === 'mistakes' ? (
            <MistakesView
              mistakes={studentVisibleMistakes}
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
              mistakes={studentVisibleMistakes}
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
              session={session}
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
              onRecordArenaSession={handleRecordLiveArenaSession}
              onSubmitSpeaking={handleSubmitSpeaking}
            />
          ) : (
            <AssessmentsView
              state={studentScopedState}
              assignmentStatuses={assignmentStatuses}
              studentTeacherId={activeCredential?.assignedTeacherId}
              studentInstituteId={activeCredential?.instituteId}
              isIndividualStudent={isIndividualStudent}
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
        studentOverview={session.role === 'student' ? studentTopicOverview : undefined}
        onUpdatePassword={(newPw) =>
          activeCredential
            ? handleResetCredentialPassword(activeCredential.id, newPw)
            : { ok: false, error: 'Account not found.' }
        }
        onUpdateDisplayName={(newName) =>
          activeCredential
            ? handleUpdateCredentialLabel(activeCredential.id, newName)
            : { ok: false, error: 'Account not found.' }
        }
        onUpdateAvatar={(avatarUrl) => {
          const cur = sessionRef.current;
          if (!cur) return;
          if (cur.accessId) {
            const normId = normalizeAccessId(cur.accessId);
            if (!isSupabaseConfigured) {
              saveLocalAvatarForAccessId(normId, avatarUrl);
            }
            setAvatarsByAccessId((prev) => ({ ...prev, [normId]: avatarUrl }));
          }
          const updated = { ...cur, avatarUrl };
          sessionRef.current = updated;
          const err = saveSession(updated);
          if (err) setSaveError(err);
          setSession(updated);
        }}
        onRemoveAvatar={async () => {
          const cur = sessionRef.current;
          if (!cur) return { ok: false, error: 'No active session.' };
          if (isSupabaseConfigured && supabase) {
            const { data: userData, error: userErr } = await supabase.auth.getUser();
            if (userErr || !userData.user) {
              return { ok: false, error: 'Sign in session expired. Sign in again to remove your photo.' };
            }
            const { error: profileErr } = await supabase
              .from('profiles')
              .update({ avatar_url: null, updated_at: new Date().toISOString() })
              .eq('user_id', userData.user.id);
            if (profileErr) {
              return { ok: false, error: profileErr.message };
            }
          } else if (cur.accessId) {
            saveLocalAvatarForAccessId(cur.accessId, null);
          }
          if (cur.accessId) {
            const normId = normalizeAccessId(cur.accessId);
            setAvatarsByAccessId((prev) => {
              if (!(normId in prev)) return prev;
              const next = { ...prev };
              delete next[normId];
              return next;
            });
          }
          const updated = { ...cur };
          delete updated.avatarUrl;
          sessionRef.current = updated;
          const err = saveSession(updated);
          if (err) setSaveError(err);
          setSession(updated);
          return { ok: true };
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
        onOpenAbout={openAboutPage}
        onOpenSupport={openContactPage}
      />
    </div>
  );
}

export default App;
