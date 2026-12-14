import { createInitialState } from '../data/seedBank';
import type { LanguaLabState, UserSession } from '../types/domain';

const STORAGE_KEY = 'langualab:workspace:v1';
const CHANNEL_NAME = 'langualab:sync:v1';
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

    const classroomCode =
      typeof parsed.classroomCode === 'string' && parsed.classroomCode.trim().length > 0
        ? parsed.classroomCode.trim()
        : 'LL-ENG-204';
    const signedInAt =
      typeof parsed.signedInAt === 'string' && parsed.signedInAt.trim().length > 0
        ? parsed.signedInAt
        : new Date().toISOString();

    return {
      role: parsed.role,
      displayName: parsed.displayName.trim(),
      handle: parsed.handle.trim(),
      classroomCode,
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
    return {
      state: {
        ...fallback,
        ...parsed,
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
  channel.onmessage = () => onExternalUpdate();
  return () => channel.close();
}

export function broadcastWorkspaceUpdate(): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage({ updatedAt: Date.now() });
      channel.close();
    }
  } catch {
    // Ignore broadcast failures in restricted environments.
  }
}
