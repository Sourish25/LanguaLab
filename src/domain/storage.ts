import { createInitialState, SEED_QUESTIONS } from '../data/seedBank';
import type { LanguaLabState, UserSession } from '../types/domain';

const STORAGE_KEY = 'langualab:workspace:v1';
const CHANNEL_NAME = 'langualab:sync:v1';
const TAB_SYNC_ID = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
export const SESSION_STORAGE_KEY = 'langualab:session:v1';

export function loadSession(): UserSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserSession>;
    if (typeof parsed !== 'object' || parsed === null) return null;
    if (parsed.role !== 'student' && parsed.role !== 'teacher') return null;
    if (typeof parsed.displayName !== 'string' || parsed.displayName.trim().length === 0) {
      return null;
    }
    if (typeof parsed.handle !== 'string' || parsed.handle.trim().length === 0) {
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

    return {
      role: parsed.role,
      ...(accessId ? { accessId } : {}),
      displayName: parsed.displayName.trim(),
      handle: parsed.handle.trim(),
      signedInAt,
    };
  } catch {
    return null;
  }
}

export function saveSession(session: UserSession | null): string | null {
  try {
    if (session === null) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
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
    const loadedAccessIds =
      Array.isArray(parsed.accessIds) && parsed.accessIds.length > 0
        ? parsed.accessIds
        : fallback.accessIds;
    const loadedTeacherMessages = Array.isArray(parsed.teacherMessages)
      ? parsed.teacherMessages
      : fallback.teacherMessages;
    const loadedIntegrityByStudent =
      parsed.integrityBlockedByStudent && typeof parsed.integrityBlockedByStudent === 'object'
        ? parsed.integrityBlockedByStudent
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
    return {
      state: {
        ...fallback,
        ...parsed,
        bank: hydratedBank,
        mistakes: hydratedMistakes,
        topicMaterials: loadedTopicMaterials,
        accessIds: loadedAccessIds,
        teacherMessages: loadedTeacherMessages,
        integrityBlockedByStudent: loadedIntegrityByStudent,
        skillStatsByStudent: loadedSkillStatsByStudent,
        seenQuestionIdsByStudent: loadedSeenByStudent,
        writingPrompts: loadedWritingPrompts,
        writingSubmissions: loadedWritingSubmissions,
        speakingParagraphs: loadedSpeakingParagraphs,
        speakingAttempts: loadedSpeakingAttempts,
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
