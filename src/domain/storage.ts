import {
  DEFAULT_ACCESS_IDS,
  DEFAULT_INSTITUTES,
  DEFAULT_INSTITUTE_ID,
  DEFAULT_INSTITUTE_NAME,
  DEFAULT_STUDENTS_PER_TEACHER,
  DEFAULT_TEACHER_COUNT,
  DEMO_ADMIN_PASSWORD,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_PASSWORD,
  LEGACY_DEFAULT_INSTITUTE_NAME,
  hashPassword,
  parseAccessId,
} from '../domain/accessIds';
import { createInitialState, SEED_QUESTIONS } from '../data/seedBank';
import type { AccessCredential, LanguaLabState, UserSession } from '../types/domain';

const STORAGE_KEY = 'langualab:workspace:v1';
const CHANNEL_NAME = 'langualab:sync:v1';
const TAB_SYNC_ID = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
export const SESSION_STORAGE_KEY = 'langualab:session:v1';

export function loadSession(): UserSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserSession>;
    if (typeof parsed !== 'object' || parsed === null) return null;
    if (parsed.role !== 'admin' && parsed.role !== 'student' && parsed.role !== 'teacher') {
      return null;
    }
    if (typeof parsed.displayName !== 'string' || parsed.displayName.trim().length === 0) {
      return null;
    }

    const signedInAt =
      typeof parsed.signedInAt === 'string' && parsed.signedInAt.trim().length > 0
        ? parsed.signedInAt
        : new Date().toISOString();

    const accessId =
      typeof parsed.accessId === 'string' && parsed.accessId.trim().length > 0
        ? parsed.accessId.trim().toUpperCase()
        : undefined;

    const parsedId = accessId ? parseAccessId(accessId) : null;
    if (accessId && (!parsedId || parsedId.role !== parsed.role)) {
      return null;
    }
    if (parsed.role === 'admin' && !parsedId) {
      return null;
    }

    const handle =
      typeof parsed.handle === 'string' && parsed.handle.trim().length > 0
        ? parsed.handle.trim()
        : undefined;
    const avatarUrl =
      typeof parsed.avatarUrl === 'string' && parsed.avatarUrl.trim().length > 0
        ? parsed.avatarUrl.trim()
        : undefined;
    const instituteId =
      typeof parsed.instituteId === 'string' && parsed.instituteId.trim().length > 0
        ? parsed.instituteId.trim().toUpperCase()
        : parsedId?.instituteId;
    const teacherCode =
      typeof parsed.teacherCode === 'string' && parsed.teacherCode.trim().length > 0
        ? parsed.teacherCode.trim().toUpperCase()
        : parsedId?.teacherCode;

    return {
      role: parsed.role,
      ...(accessId ? { accessId } : {}),
      ...(instituteId ? { instituteId } : {}),
      ...(teacherCode ? { teacherCode } : {}),
      displayName: parsed.displayName.trim(),
      ...(handle ? { handle } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
      signedInAt,
    };
  } catch {
    return null;
  }
}

export function saveSession(session: UserSession | null): string | null {
  try {
    if (session === null) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
    return null;
  } catch {
    return 'Unable to persist sign-in session to browser storage (quota or privacy restriction).';
  }
}

export interface LoadStateResult {
  state: LanguaLabState;
  storageWarning: string | null;
}

export function loadWorkspaceState(): LoadStateResult {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { state: createInitialState(), storageWarning: null };
    }
    const parsed = JSON.parse(raw) as Partial<LanguaLabState>;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      parsed.schemaVersion !== 1 ||
      !Array.isArray(parsed.bank) ||
      !Array.isArray(parsed.assignments) ||
      !Array.isArray(parsed.mistakes) ||
      !parsed.skillStats
    ) {
      return {
        state: createInitialState(),
        storageWarning: 'Saved workspace data was corrupted and safely reset to the default question bank.',
      };
    }

    const fallback = createInitialState();
    const seedTopicById = new Map(SEED_QUESTIONS.map((q) => [q.id, q.topic]));
    const hydratedBank = parsed.bank.map((q) => {
      if (q.topic && q.topic.trim().length > 0) return q;
      const fallbackTopic = seedTopicById.get(q.id) ?? q.passage?.topic;
      return fallbackTopic ? { ...q, topic: fallbackTopic } : q;
    });
    const hydratedMistakes = parsed.mistakes.map((m) => {
      if (m.topic && m.topic.trim().length > 0) return m;
      const fallbackTopic = seedTopicById.get(m.questionId) ?? m.passage?.topic;
      return fallbackTopic ? { ...m, topic: fallbackTopic } : m;
    });
    const loadedTopicMaterials =
      Array.isArray(parsed.topicMaterials) && parsed.topicMaterials.length > 0
        ? parsed.topicMaterials
        : fallback.topicMaterials;
    const rawLoadedAccessIds =
      Array.isArray(parsed.accessIds) && parsed.accessIds.length > 0
        ? parsed.accessIds
        : fallback.accessIds;

    // Upgrade legacy credentials missing hierarchical institute/teacher codes or password hashes.
    const validHierarchicalIds: AccessCredential[] = [];
    for (const item of rawLoadedAccessIds) {
      const parsedCred = parseAccessId(item.id);
      if (!parsedCred || parsedCred.role !== item.role) continue;
      // Migrate legacy default admin ID ADM-LANGUALAB-1 to ADM-ECLSL-1.
      if (parsedCred.role === 'admin' && parsedCred.id === 'ADM-LANGUALAB-1') continue;
      const passwordHash =
        typeof item.passwordHash === 'string' && item.passwordHash.startsWith('sha256:')
          ? item.passwordHash
          : hashPassword(
              item.role === 'admin'
                ? DEMO_ADMIN_PASSWORD
                : item.role === 'teacher'
                  ? DEMO_TEACHER_PASSWORD
                  : DEMO_STUDENT_PASSWORD,
              parsedCred.id,
            );
      const isDefaultTeacher =
        parsedCred.role === 'teacher' && parsedCred.instituteId === DEFAULT_INSTITUTE_ID;
      validHierarchicalIds.push({
        ...item,
        id: parsedCred.id,
        instituteId: item.instituteId || parsedCred.instituteId,
        teacherCode: item.teacherCode || parsedCred.teacherCode,
        ...(isDefaultTeacher
          ? {
              studentSeatLimit: Math.max(
                item.studentSeatLimit ?? 0,
                DEFAULT_STUDENTS_PER_TEACHER,
              ),
            }
          : {}),
        ...(parsedCred.studentCode ? { studentCode: item.studentCode || parsedCred.studentCode } : {}),
        ...(parsedCred.assignedTeacherId
          ? { assignedTeacherId: item.assignedTeacherId || parsedCred.assignedTeacherId }
          : {}),
        passwordHash,
      });
    }
    const existingIdsSet = new Set(validHierarchicalIds.map((c) => c.id));
    const loadedAccessIds = [
      ...validHierarchicalIds,
      ...DEFAULT_ACCESS_IDS.filter((def) => !existingIdsSet.has(def.id)).map((def) => ({ ...def })),
    ];

    const loadedInstitutes =
      Array.isArray(parsed.institutes) && parsed.institutes.length > 0
        ? parsed.institutes.map((inst) =>
            inst.id === DEFAULT_INSTITUTE_ID
              ? {
                  ...inst,
                  ...(inst.name === LEGACY_DEFAULT_INSTITUTE_NAME
                    ? { name: DEFAULT_INSTITUTE_NAME }
                    : {}),
                  purchasedTeacherSeats: Math.max(
                    inst.purchasedTeacherSeats,
                    DEFAULT_TEACHER_COUNT,
                  ),
                  purchasedStudentSeats: Math.max(
                    inst.purchasedStudentSeats,
                    DEFAULT_TEACHER_COUNT * DEFAULT_STUDENTS_PER_TEACHER,
                  ),
                }
              : inst,
          )
        : DEFAULT_INSTITUTES.map((i) => ({ ...i }));
    const loadedTeacherMessages = Array.isArray(parsed.teacherMessages)
      ? parsed.teacherMessages
      : fallback.teacherMessages;
    const loadedIntegrityByStudent =
      parsed.integrityBlockedByStudent && typeof parsed.integrityBlockedByStudent === 'object'
        ? parsed.integrityBlockedByStudent
        : {};
    const loadedFocusLossByStudent =
      parsed.focusLossByStudent && typeof parsed.focusLossByStudent === 'object'
        ? parsed.focusLossByStudent
        : {};
    const loadedSkillStatsByStudent =
      parsed.skillStatsByStudent && typeof parsed.skillStatsByStudent === 'object'
        ? parsed.skillStatsByStudent
        : {};
    const loadedSeenByStudent =
      parsed.seenQuestionIdsByStudent && typeof parsed.seenQuestionIdsByStudent === 'object'
        ? parsed.seenQuestionIdsByStudent
        : {};
    const loadedWritingPrompts = Array.isArray(parsed.writingPrompts)
      ? parsed.writingPrompts
      : fallback.writingPrompts;
    const loadedWritingSubmissions = Array.isArray(parsed.writingSubmissions)
      ? parsed.writingSubmissions
      : fallback.writingSubmissions;
    const loadedSpeakingParagraphs = Array.isArray(parsed.speakingParagraphs)
      ? parsed.speakingParagraphs
      : fallback.speakingParagraphs;
    const loadedSpeakingAttempts = Array.isArray(parsed.speakingAttempts)
      ? parsed.speakingAttempts
      : fallback.speakingAttempts;
    const loadedProgressionDeadlines = Array.isArray(parsed.progressionDeadlines)
      ? parsed.progressionDeadlines
      : (fallback.progressionDeadlines ?? []);
    const loadedRewardedLeaderboardCycles = Array.isArray(parsed.rewardedLeaderboardCycles)
      ? parsed.rewardedLeaderboardCycles.filter((k): k is string => typeof k === 'string')
      : [];
    const loadedLiveBattleHistory = Array.isArray(parsed.liveBattleHistory)
      ? parsed.liveBattleHistory
      : [];
    const loadedLiveArenaSessions = Array.isArray(parsed.liveArenaSessions)
      ? parsed.liveArenaSessions
      : [];
    return {
      state: {
        ...fallback,
        ...parsed,
        institutes: loadedInstitutes,
        bank: hydratedBank,
        mistakes: hydratedMistakes,
        topicMaterials: loadedTopicMaterials,
        accessIds: loadedAccessIds,
        teacherMessages: loadedTeacherMessages,
        integrityBlockedByStudent: loadedIntegrityByStudent,
        focusLossByStudent: loadedFocusLossByStudent,
        skillStatsByStudent: loadedSkillStatsByStudent,
        seenQuestionIdsByStudent: loadedSeenByStudent,
        writingPrompts: loadedWritingPrompts,
        writingSubmissions: loadedWritingSubmissions,
        speakingParagraphs: loadedSpeakingParagraphs,
        speakingAttempts: loadedSpeakingAttempts,
        progressionDeadlines: loadedProgressionDeadlines,
        rewardedLeaderboardCycles: loadedRewardedLeaderboardCycles,
        liveBattleHistory: loadedLiveBattleHistory,
        liveArenaSessions: loadedLiveArenaSessions,
        skillStats: {
          grammar: parsed.skillStats.grammar ?? fallback.skillStats.grammar,
          vocabulary: parsed.skillStats.vocabulary ?? fallback.skillStats.vocabulary,
          listening: parsed.skillStats.listening ?? fallback.skillStats.listening,
          reading: parsed.skillStats.reading ?? fallback.skillStats.reading,
        },
        reminderSettings: {
          ...fallback.reminderSettings,
          ...(parsed.reminderSettings ?? {}),
        },
      },
      storageWarning: null,
    };
  } catch {
    return {
      state: createInitialState(),
      storageWarning: 'Browser storage is unavailable right now. Progress will stay in memory for this session.',
    };
  }
}

export function saveWorkspaceState(state: LanguaLabState): string | null {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return null;
  } catch {
    return 'Unable to persist progress to browser storage (quota or privacy restriction).';
  }
}

export function createSyncChannel(onExternalUpdate: () => void): (() => void) {
  if (typeof BroadcastChannel === 'undefined') {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) onExternalUpdate();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }

  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent) => {
    const data = event.data as { senderId?: string } | null | undefined;
    if (data && data.senderId === TAB_SYNC_ID) return;
    onExternalUpdate();
  };
  return () => channel.close();
}

export function broadcastWorkspaceUpdate(): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage({ updatedAt: Date.now(), senderId: TAB_SYNC_ID });
      channel.close();
    }
  } catch {
    // Ignore broadcast failures in restricted environments.
  }
}
