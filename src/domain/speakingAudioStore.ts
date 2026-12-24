export const SPEAKING_AUDIO_RETENTION_DAYS = 90;
export const SPEAKING_AUDIO_RETENTION_MS = SPEAKING_AUDIO_RETENTION_DAYS * 24 * 60 * 60 * 1000;

const DB_NAME = 'clsl_speaking_audio_v1';
const STORE_NAME = 'recordings';
const DB_VERSION = 1;

export interface StoredSpeakingAudio {
  audioId: string;
  blob: Blob;
  mimeType: string;
  savedAt: string;
  expiresAt: string;
}

const memoryFallback = new Map<string, StoredSpeakingAudio>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openAudioDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'audioId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function buildSpeakingAudioExpiry(fromIso?: string): {
  savedAt: string;
  expiresAt: string;
} {
  const baseMs = fromIso ? Date.parse(fromIso) : Date.now();
  const safeBase = Number.isFinite(baseMs) ? baseMs : Date.now();
  return {
    savedAt: new Date(safeBase).toISOString(),
    expiresAt: new Date(safeBase + SPEAKING_AUDIO_RETENTION_MS).toISOString(),
  };
}

export function computeAudioExpiryLabel(
  expiresAt?: string,
  nowMs: number = Date.now(),
): { expired: boolean; remainingMs: number; label: string } {
  if (!expiresAt) {
    return {
      expired: true,
      remainingMs: 0,
      label: 'No audio expiry recorded',
    };
  }
  const expMs = Date.parse(expiresAt);
  if (!Number.isFinite(expMs)) {
    return {
      expired: true,
      remainingMs: 0,
      label: 'No audio expiry recorded',
    };
  }
  const remainingMs = expMs - nowMs;
  if (remainingMs <= 0) {
    return {
      expired: true,
      remainingMs: 0,
      label: 'Expired (3-month retention ended)',
    };
  }
  const totalMinutes = Math.max(1, Math.floor(remainingMs / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days >= 1) {
    return {
      expired: false,
      remainingMs,
      label: `Expires in ${days}d ${hours}h`,
    };
  }
  if (hours >= 1) {
    return {
      expired: false,
      remainingMs,
      label: `Expires in ${hours}h ${mins}m`,
    };
  }
  return {
    expired: false,
    remainingMs,
    label: `Expires in ${mins}m`,
  };
}

export async function saveSpeakingAudioRecording(
  audioId: string,
  blob: Blob,
  savedAtIso?: string,
): Promise<{ audioId: string; savedAt: string; expiresAt: string; mimeType: string }> {
  const { savedAt, expiresAt } = buildSpeakingAudioExpiry(savedAtIso);
  const mimeType = blob.type || 'audio/webm';
  const record: StoredSpeakingAudio = {
    audioId,
    blob,
    mimeType,
    savedAt,
    expiresAt,
  };

  memoryFallback.set(audioId, record);

  const db = await openAudioDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    db.close();
  }

  return { audioId, savedAt, expiresAt, mimeType };
}

export async function deleteSpeakingAudioRecording(audioId: string): Promise<void> {
  memoryFallback.delete(audioId);
  const db = await openAudioDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(audioId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

export async function loadSpeakingAudioRecording(
  audioId: string,
): Promise<StoredSpeakingAudio | null> {
  const now = Date.now();
  const mem = memoryFallback.get(audioId);
  if (mem) {
    const expMs = Date.parse(mem.expiresAt);
    if (Number.isFinite(expMs) && now >= expMs) {
      await deleteSpeakingAudioRecording(audioId);
      return null;
    }
    return mem;
  }

  const db = await openAudioDb();
  if (!db) return null;

  const found = await new Promise<StoredSpeakingAudio | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(audioId);
      req.onsuccess = () => resolve((req.result as StoredSpeakingAudio | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  db.close();

  if (!found) return null;
  const expMs = Date.parse(found.expiresAt);
  if (Number.isFinite(expMs) && now >= expMs) {
    await deleteSpeakingAudioRecording(audioId);
    return null;
  }
  return found;
}

export async function pruneExpiredSpeakingAudio(): Promise<number> {
  const now = Date.now();
  let removed = 0;

  for (const [id, rec] of memoryFallback.entries()) {
    const expMs = Date.parse(rec.expiresAt);
    if (Number.isFinite(expMs) && now >= expMs) {
      memoryFallback.delete(id);
      removed += 1;
    }
  }

  const db = await openAudioDb();
  if (!db) return removed;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const rec = cursor.value as StoredSpeakingAudio | undefined;
        const expMs = rec ? Date.parse(rec.expiresAt) : NaN;
        if (rec && Number.isFinite(expMs) && now >= expMs) {
          cursor.delete();
          removed += 1;
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
  return removed;
}
