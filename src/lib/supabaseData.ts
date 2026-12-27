import { createInitialState } from '../data/seedBank';
import {
  DEFAULT_ACCESS_IDS,
  DEFAULT_INSTITUTE_ID,
  DEFAULT_INSTITUTE_NAME,
  LEGACY_DEFAULT_INSTITUTE_NAME,
  normalizeAccessId,
} from '../domain/accessIds';
import type {
  AccessCredential,
  AppRole,
  LanguaLabState,
  UserSession,
  WritingAiFeedback,
} from '../types/domain';
import { createEphemeralSupabaseClient, isSupabaseConfigured, supabase } from './supabase';
import {
  diffAddedWorkspaceIds,
  diffDeletedWorkspaceIds,
  mergeTombstones,
  mergeWorkspaceStates,
  normalizeTombstones,
  packWorkspaceSnapshotEnvelope,
  stripWorkspaceSecrets,
  subtractTombstones,
  unpackWorkspaceSnapshot,
  type WorkspaceSnapshotMeta,
  type WorkspaceTombstones,
} from './syncMerge';

const DEMO_ACCOUNT_IDS = new Set(DEFAULT_ACCESS_IDS.map((c) => normalizeAccessId(c.id)));
const DEMO_BOOTSTRAP_READY_KEY = 'langualab:demo-ready:v1';
const DEMO_BOOTSTRAP_CACHE_MS = 30 * 60 * 1000;

function isDemoBootstrapRecentlyConfirmed(): boolean {
  try {
    const raw = window.sessionStorage.getItem(DEMO_BOOTSTRAP_READY_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DEMO_BOOTSTRAP_CACHE_MS;
  } catch {
    return false;
  }
}

function markDemoBootstrapConfirmed(): void {
  try {
    window.sessionStorage.setItem(DEMO_BOOTSTRAP_READY_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors.
  }
}
// All accounts currently share snapshot '00001'. Passing a custom instituteId requires matching RLS.
const DEFAULT_SNAPSHOT_INSTITUTE_ID = '00001';
const MAX_PUSH_CONFLICT_RETRIES = 3;
const DEFAULT_DEBOUNCE_PUSH_MS = 450;

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const ALLOWED_AVATAR_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

export interface SupabaseProfileRow {
  user_id: string;
  access_id: string;
  role: AppRole;
  institute_id: string | null;
  teacher_code: string | null;
  student_code: string | null;
  assigned_teacher_id: string | null;
  student_seat_limit: number | null;
  display_name: string;
  handle: string | null;
  avatar_url: string | null;
  is_demo: boolean | null;
  created_at?: string;
  updated_at?: string;
}

export type SupabaseProfileStatusResult =
  | { status: 'ok'; profile: SupabaseProfileRow; error: null }
  | { status: 'revoked'; profile: null; error: string }
  | { status: 'error'; profile: null; error: string }
  | { status: 'unconfigured'; profile: null; error: null };

export interface BootstrapDemoResult {
  ok: boolean;
  createdCount?: number;
  error?: string;
  unreachable?: boolean;
}

export interface PullWorkspaceSnapshotResult {
  state: LanguaLabState | null;
  hasSnapshot: boolean;
  error: string | null;
  updatedAt?: string | null;
  version?: number;
  tombstones?: WorkspaceTombstones;
  profileError?: string | null;
  profiles?: SupabaseProfileRow[];
}

export interface PushWorkspaceOptions {
  instituteId?: string;
  deletedIds?: WorkspaceTombstones;
  clearedDeletedIds?: WorkspaceTombstones;
  baseState?: LanguaLabState;
}

export interface PushWorkspaceResult {
  ok: boolean;
  mergedState?: LanguaLabState;
  tombstones?: WorkspaceTombstones;
  updatedAt?: string | null;
  version?: number;
  error?: string;
  revoked?: boolean;
  conflictRetries?: number;
}

export type RealtimeSyncStatus = 'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR';

export interface WorkspaceRealtimeCallbacks {
  instituteId?: string;
  onSnapshotChange?: (payload: {
    updatedAt: string | null;
    updatedBy: string | null;
    eventType: string;
  }) => void;
  onProfileChange?: (payload: {
    accessId: string | null;
    userId: string | null;
    eventType: string;
  }) => void;
  onStatusChange?: (status: RealtimeSyncStatus, err?: Error) => void;
}

export type SupabaseAuthEvent =
  | 'INITIAL_SESSION'
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'TOKEN_REFRESHED'
  | 'USER_UPDATED'
  | 'PASSWORD_RECOVERY'
  | string;

interface InstituteSyncTracker {
  lastSeenUpdatedAt: string | null;
  lastKnownMeta: WorkspaceSnapshotMeta;
  lastSyncedState: LanguaLabState | null;
  pendingTombstones: WorkspaceTombstones;
  pendingClearedTombstones: WorkspaceTombstones;
  pushChain: Promise<unknown>;
}

const syncTrackers = new Map<string, InstituteSyncTracker>();

function getSyncTracker(instituteId: string): InstituteSyncTracker {
  let tracker = syncTrackers.get(instituteId);
  if (!tracker) {
    tracker = {
      lastSeenUpdatedAt: null,
      lastKnownMeta: { version: 0 },
      lastSyncedState: null,
      pendingTombstones: {},
      pendingClearedTombstones: {},
      pushChain: Promise.resolve(),
    };
    syncTrackers.set(instituteId, tracker);
  }
  return tracker;
}

export function resetWorkspaceSyncState(instituteId?: string): void {
  cancelPendingWorkspacePush();
  if (instituteId) {
    syncTrackers.delete(instituteId);
    return;
  }
  syncTrackers.clear();
}

export function recordWorkspaceDeletions(
  deletedIds: WorkspaceTombstones,
  instituteId = DEFAULT_SNAPSHOT_INSTITUTE_ID,
): void {
  const normalized = normalizeTombstones(deletedIds);
  if (Object.keys(normalized).length === 0) return;
  const tracker = getSyncTracker(instituteId);
  tracker.pendingTombstones = mergeTombstones(tracker.pendingTombstones, normalized);
  tracker.pendingClearedTombstones = subtractTombstones(
    tracker.pendingClearedTombstones,
    normalized,
  );
}

export function clearWorkspaceDeletions(
  ids: WorkspaceTombstones,
  instituteId = DEFAULT_SNAPSHOT_INSTITUTE_ID,
): void {
  const normalized = normalizeTombstones(ids);
  if (Object.keys(normalized).length === 0) return;
  const tracker = getSyncTracker(instituteId);
  tracker.pendingClearedTombstones = mergeTombstones(tracker.pendingClearedTombstones, normalized);
  tracker.pendingTombstones = subtractTombstones(tracker.pendingTombstones, normalized);
}

export function getPendingWorkspaceDeletions(
  instituteId = DEFAULT_SNAPSHOT_INSTITUTE_ID,
): WorkspaceTombstones {
  return normalizeTombstones(getSyncTracker(instituteId).pendingTombstones);
}

let pendingPushTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPushPayload: {
  state: LanguaLabState;
  options: PushWorkspaceOptions;
  onResult?: (res: PushWorkspaceResult) => void;
} | null = null;

export function cancelPendingWorkspacePush(): void {
  if (pendingPushTimer !== null) {
    globalThis.clearTimeout(pendingPushTimer);
    pendingPushTimer = null;
  }
  pendingPushPayload = null;
}

export function scheduleWorkspacePush(
  state: LanguaLabState,
  options?: PushWorkspaceOptions & {
    delayMs?: number;
    onResult?: (res: PushWorkspaceResult) => void;
  },
): void {
  if (!supabase || !isSupabaseConfigured) return;
  const delayMs = options?.delayMs ?? DEFAULT_DEBOUNCE_PUSH_MS;
  const instituteId = options?.instituteId ?? DEFAULT_SNAPSHOT_INSTITUTE_ID;
  const tracker = getSyncTracker(instituteId);

  if (options?.deletedIds) {
    recordWorkspaceDeletions(options.deletedIds, instituteId);
  }
  if (options?.clearedDeletedIds) {
    clearWorkspaceDeletions(options.clearedDeletedIds, instituteId);
  }

  const pushOpts: PushWorkspaceOptions = {
    instituteId,
    baseState:
      options?.baseState ??
      pendingPushPayload?.options.baseState ??
      tracker.lastSyncedState ??
      undefined,
  };

  if (pendingPushTimer !== null) {
    globalThis.clearTimeout(pendingPushTimer);
  }

  pendingPushPayload = {
    state,
    options: pushOpts,
    onResult: options?.onResult,
  };

  pendingPushTimer = globalThis.setTimeout(() => {
    const payload = pendingPushPayload;
    pendingPushTimer = null;
    pendingPushPayload = null;
    if (!payload) return;
    void pushWorkspaceSnapshotToSupabase(payload.state, payload.options).then((res) => {
      payload.onResult?.(res);
    });
  }, delayMs);
}

export async function flushWorkspacePush(
  state?: LanguaLabState,
  options?: PushWorkspaceOptions,
): Promise<PushWorkspaceResult | null> {
  if (!supabase || !isSupabaseConfigured) {
    cancelPendingWorkspacePush();
    return null;
  }
  const queued = pendingPushPayload;
  cancelPendingWorkspacePush();

  const targetState = state ?? queued?.state;
  if (!targetState) return null;

  const mergedOptions: PushWorkspaceOptions = {
    instituteId: options?.instituteId ?? queued?.options.instituteId ?? DEFAULT_SNAPSHOT_INSTITUTE_ID,
    deletedIds: mergeTombstones(queued?.options.deletedIds, options?.deletedIds),
    clearedDeletedIds: mergeTombstones(
      queued?.options.clearedDeletedIds,
      options?.clearedDeletedIds,
    ),
    baseState: options?.baseState ?? queued?.options.baseState,
  };

  const res = await pushWorkspaceSnapshotToSupabase(targetState, mergedOptions);
  queued?.onResult?.(res);
  return res;
}

let demoBootstrapPromise: Promise<BootstrapDemoResult> | null = null;

function isJsonResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') ?? '').toLowerCase();
  return ct.includes('application/json') || ct.includes('+json');
}

async function readApiJson<T>(
  res: Response,
  routeLabel: string,
): Promise<{ data: T | null; unreachable: boolean; error?: string }> {
  if (!isJsonResponse(res)) {
    return {
      data: null,
      unreachable: true,
      error: `API route ${routeLabel} is unavailable in this environment (expected JSON, received ${res.status}).`,
    };
  }
  try {
    const data = (await res.json()) as T;
    return { data, unreachable: false };
  } catch {
    return {
      data: null,
      unreachable: true,
      error: `API route ${routeLabel} returned malformed JSON (${res.status}).`,
    };
  }
}

export async function bootstrapDemoAccountsDetailed(): Promise<BootstrapDemoResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, unreachable: true, error: 'Supabase is not configured.' };
  }
  if (!demoBootstrapPromise) {
    demoBootstrapPromise = (async (): Promise<BootstrapDemoResult> => {
      try {
        const res = await fetch('/api/bootstrap-demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        const parsed = await readApiJson<{ ok?: boolean; createdCount?: number; error?: string }>(
          res,
          '/api/bootstrap-demo',
        );
        if (parsed.unreachable) {
          return { ok: false, unreachable: true, error: parsed.error };
        }
        if (!res.ok || parsed.data?.ok === false) {
          return {
            ok: false,
            error: parsed.data?.error ?? `Demo bootstrap failed (${res.status}).`,
          };
        }
        return {
          ok: true,
          ...(typeof parsed.data?.createdCount === 'number'
            ? { createdCount: parsed.data.createdCount }
            : {}),
        };
      } catch {
        return {
          ok: false,
          unreachable: true,
          error: 'Could not reach /api/bootstrap-demo.',
        };
      }
    })().then((result) => {
      if (!result.ok) {
        demoBootstrapPromise = null;
      }
      return result;
    });
  }
  return demoBootstrapPromise;
}

export async function ensureDemoAccountsBootstrapped(): Promise<boolean> {
  const result = await bootstrapDemoAccountsDetailed();
  return result.ok;
}

function isLikelyAuthRevocationError(err: { status?: number; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.status === 401 || err.status === 403 || err.status === 404) return true;
  const msg = err.message ?? '';
  return /user from sub claim.*does not exist|invalid jwt|jwt expired|session.*not found|user not found|invalid claim|token.*expired|bad jwt/i.test(
    msg,
  );
}

async function fetchProfileStatusByUserId(userId: string): Promise<SupabaseProfileStatusResult> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: 'unconfigured', profile: null, error: null };
  }

  const { data, error } = await supabase
    .from('profiles')
    .select(
      'user_id, access_id, role, institute_id, teacher_code, student_code, assigned_teacher_id, student_seat_limit, display_name, handle, avatar_url, is_demo, created_at, updated_at',
    )
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (error.code === 'PGRST116') {
      return {
        status: 'revoked',
        profile: null,
        error: 'Your account profile was removed or revoked.',
      };
    }
    return { status: 'error', profile: null, error: error.message };
  }

  if (!data) {
    return {
      status: 'revoked',
      profile: null,
      error: 'Your account profile was removed or revoked.',
    };
  }

  return { status: 'ok', profile: data as SupabaseProfileRow, error: null };
}

export async function fetchCurrentSupabaseProfileStatus(): Promise<SupabaseProfileStatusResult> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: 'unconfigured', profile: null, error: null };
  }

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    if (isLikelyAuthRevocationError(userErr) || (!userErr && !userData.user)) {
      return {
        status: 'revoked',
        profile: null,
        error: userErr?.message ?? 'Your session is no longer valid. Please sign in again.',
      };
    }
    return {
      status: 'error',
      profile: null,
      error: userErr?.message ?? 'Could not verify your session right now.',
    };
  }

  return fetchProfileStatusByUserId(userData.user.id);
}

export async function fetchCurrentSupabaseProfile(): Promise<SupabaseProfileRow | null> {
  const result = await fetchCurrentSupabaseProfileStatus();
  return result.status === 'ok' ? result.profile : null;
}

function profileRowToSession(profile: SupabaseProfileRow): UserSession {
  return {
    role: profile.role,
    accessId: normalizeAccessId(profile.access_id),
    ...(profile.institute_id ? { instituteId: profile.institute_id } : {}),
    ...(profile.teacher_code ? { teacherCode: profile.teacher_code } : {}),
    displayName: profile.display_name,
    ...(profile.handle ? { handle: profile.handle } : {}),
    ...(profile.avatar_url ? { avatarUrl: profile.avatar_url } : {}),
    signedInAt: new Date().toISOString(),
  };
}

export function accessIdToAuthEmail(accessId: string): string {
  const slug = accessId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  return `${slug}@auth.langualab.internal`;
}

export async function signInSupabaseByAccessId(accessId: string, password: string) {
  if (!supabase) return { session: null, error: 'Supabase is not configured.' };
  const email = accessIdToAuthEmail(accessId);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    return { session: null, error: error?.message ?? 'Invalid credentials.' };
  }
  return { session: data.session, error: null };
}

export async function signInSupabaseAccessIdWithBootstrap(
  accessId: string,
  password: string,
): Promise<
  | { ok: true; session: UserSession }
  | { ok: false; error: string; revoked?: boolean; unreachable?: boolean }
> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.', unreachable: true };
  }

  const normalized = normalizeAccessId(accessId);
  let attempt = await signInSupabaseByAccessId(normalized, password);
  let bootstrapNotice: string | null = null;
  let bootstrapUnreachable = false;

  const isInvalidCreds =
    attempt.error !== null &&
    /invalid login credentials|invalid credentials/i.test(attempt.error);

  if (
    !attempt.session &&
    isInvalidCreds &&
    DEMO_ACCOUNT_IDS.has(normalized) &&
    !isDemoBootstrapRecentlyConfirmed()
  ) {
    const bootstrapped = await bootstrapDemoAccountsDetailed();
    if (bootstrapped.ok) {
      markDemoBootstrapConfirmed();
      // Skip redundant second sign-in when server confirmed zero demo accounts were newly created.
      if (bootstrapped.createdCount !== 0) {
        attempt = await signInSupabaseByAccessId(normalized, password);
      }
    } else if (bootstrapped.unreachable) {
      bootstrapUnreachable = true;
      bootstrapNotice =
        'If this demo account is not seeded yet, start via Vercel Dev or use the deployed site.';
    } else if (bootstrapped.error) {
      bootstrapNotice = bootstrapped.error;
    }
  }

  if (!attempt.session) {
    const stillInvalid =
      attempt.error !== null &&
      /invalid login credentials|invalid credentials/i.test(attempt.error);
    const baseMessage = stillInvalid
      ? 'Invalid ID or password. Verify your assigned credentials and try again.'
      : attempt.error ?? 'Could not sign in.';
    return {
      ok: false,
      error: bootstrapNotice && stillInvalid ? `${baseMessage} ${bootstrapNotice}` : baseMessage,
      ...(bootstrapUnreachable ? { unreachable: true } : {}),
    };
  }

  // Skip redundant auth.getUser() RTT by reading the profile directly with the fresh session user id.
  const profileStatus = await fetchProfileStatusByUserId(attempt.session.user.id);
  if (profileStatus.status === 'revoked') {
    await signOutSupabase();
    return {
      ok: false,
      revoked: true,
      error: `Signed in, but no active profile record exists for ${normalized}. This account may have been revoked.`,
    };
  }
  if (profileStatus.status !== 'ok') {
    return {
      ok: false,
      error: profileStatus.error ?? `Could not load profile for ${normalized}.`,
    };
  }

  markDemoBootstrapConfirmed();
  return { ok: true, session: profileRowToSession(profileStatus.profile) };
}

export async function verifyCurrentPasswordViaSupabase(
  accessId: string,
  currentPassword: string,
): Promise<boolean> {
  if (!accessId.trim() || !currentPassword) return false;
  const ephemeral = createEphemeralSupabaseClient();
  if (!ephemeral || !isSupabaseConfigured) return false;
  const email = accessIdToAuthEmail(accessId);
  const { data, error } = await ephemeral.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  return Boolean(!error && data.session);
}

export async function updatePasswordViaSupabase(
  targetAccessId: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string; unreachable?: boolean }> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.', unreachable: true };
  }
  const normalizedTarget = normalizeAccessId(targetAccessId);
  const token = await getSupabaseAccessToken();
  if (!token) {
    return { ok: false, error: 'Sign in session expired. Sign in again and retry.' };
  }

  try {
    const res = await fetch('/api/update-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ accessId: normalizedTarget, newPassword }),
    });
    const parsed = await readApiJson<{ ok?: boolean; error?: string }>(res, '/api/update-password');
    if (parsed.unreachable) {
      // Allow direct Auth self-update fallback when /api routes aren't mounted (e.g. plain vite dev).
      const current = await fetchCurrentSupabaseProfile();
      if (current && normalizeAccessId(current.access_id) === normalizedTarget) {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (!error) return { ok: true };
        return { ok: false, error: error.message };
      }
      return { ok: false, unreachable: true, error: parsed.error };
    }
    if (res.ok && parsed.data?.ok) {
      return { ok: true };
    }
    return {
      ok: false,
      error: parsed.data?.error ?? `Password update failed (${res.status}).`,
    };
  } catch {
    const current = await fetchCurrentSupabaseProfile();
    if (current && normalizeAccessId(current.access_id) === normalizedTarget) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (!error) return { ok: true };
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      unreachable: true,
      error: 'Could not reach /api/update-password. Check your connection and retry.',
    };
  }
}

export interface ProvisionUserPayload {
  accessId: string;
  password: string;
  displayName: string;
  role: 'teacher' | 'student';
  instituteId: string;
  teacherCode: string;
  studentCode?: string;
  assignedTeacherId?: string;
  studentSeatLimit?: number;
}

export async function provisionUserViaSupabase(
  payload: ProvisionUserPayload,
): Promise<{ ok: boolean; error?: string; status?: number; unreachable?: boolean }> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.', unreachable: true };
  }
  const token = await getSupabaseAccessToken();
  if (!token) {
    return { ok: false, error: 'Sign in session expired. Sign in again and retry.' };
  }
  try {
    const res = await fetch('/api/provision-user', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const parsed = await readApiJson<{ ok?: boolean; accessId?: string; error?: string }>(
      res,
      '/api/provision-user',
    );
    if (parsed.unreachable) {
      return { ok: false, status: res.status, unreachable: true, error: parsed.error };
    }
    if (res.ok && (parsed.data?.accessId || parsed.data?.ok)) {
      return { ok: true, status: res.status };
    }
    return {
      ok: false,
      status: res.status,
      error:
        parsed.data?.error ?? `Could not provision ${payload.accessId} (${res.status}).`,
    };
  } catch {
    return {
      ok: false,
      unreachable: true,
      error: 'Could not reach /api/provision-user. Check your connection and retry.',
    };
  }
}

export async function revokeUserViaSupabase(
  accessId: string,
): Promise<{ ok: boolean; error?: string; status?: number; unreachable?: boolean }> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.', unreachable: true };
  }
  const normalized = normalizeAccessId(accessId);
  if (!normalized) {
    return { ok: false, error: 'Provide a valid Access ID to revoke.' };
  }
  const token = await getSupabaseAccessToken();
  if (!token) {
    return { ok: false, error: 'Sign in session expired. Sign in again and retry.' };
  }
  try {
    const res = await fetch('/api/revoke-user', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ accessId: normalized }),
    });
    const parsed = await readApiJson<{ ok?: boolean; accessId?: string; error?: string }>(
      res,
      '/api/revoke-user',
    );
    if (parsed.unreachable) {
      return { ok: false, status: res.status, unreachable: true, error: parsed.error };
    }
    if (res.ok && parsed.data?.ok) {
      return { ok: true, status: res.status };
    }
    return {
      ok: false,
      status: res.status,
      error: parsed.data?.error ?? `Could not revoke ${normalized} (${res.status}).`,
    };
  } catch {
    return {
      ok: false,
      unreachable: true,
      error: 'Could not reach /api/revoke-user. Check your connection and retry.',
    };
  }
}

export async function updateProfileDisplayNameInSupabase(
  accessId: string,
  displayName: string,
): Promise<{ ok: boolean; error?: string; rlsBlocked?: boolean }> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  const normalized = normalizeAccessId(accessId);
  const cleanName = displayName.trim();
  if (!normalized || !cleanName) {
    return { ok: false, error: 'Display name cannot be blank.' };
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ display_name: cleanName, updated_at: new Date().toISOString() })
    .eq('access_id', normalized)
    .select('access_id, display_name')
    .maybeSingle();

  if (error) {
    const isRls = /permission|policy|rls|not authorized/i.test(error.message);
    return { ok: false, error: error.message, ...(isRls ? { rlsBlocked: true } : {}) };
  }
  if (!data) {
    return {
      ok: false,
      rlsBlocked: true,
      error: `Could not update profile display name for ${normalized} via RLS; snapshot label updated instead.`,
    };
  }
  return { ok: true };
}

function mergeProfileRowsIntoAccessIds(
  baseIds: AccessCredential[],
  profiles: SupabaseProfileRow[],
  deletedAccessIds: Set<string>,
  snapshotUpdatedAt?: string | null,
): AccessCredential[] {
  const byId = new Map<string, AccessCredential>();
  for (const cred of baseIds) {
    const id = normalizeAccessId(cred.id);
    if (!id || deletedAccessIds.has(id)) continue;
    byId.set(id, { ...cred, id, passwordHash: '' });
  }

  const snapMs = snapshotUpdatedAt ? Date.parse(snapshotUpdatedAt) || 0 : 0;

  for (const p of profiles) {
    const id = normalizeAccessId(p.access_id);
    if (!id || deletedAccessIds.has(id)) continue;
    const prev = byId.get(id);
    const profileName = (p.display_name ?? '').trim();
    const prevLabel = (prev?.label ?? '').trim();
    const profileUpdatedMs = p.updated_at ? Date.parse(p.updated_at) || 0 : 0;

    // Prefer live profiles.display_name unless snapshot is strictly newer (e.g. RLS-blocked admin rename).
    const prevIsPlaceholder =
      !prevLabel ||
      prevLabel.toUpperCase() === id ||
      /^Student\s+\d+(?:-\d+)+$/i.test(prevLabel) ||
      /^Teacher\s+\d+(?:-\d+)+$/i.test(prevLabel);
    let label = prevLabel || profileName || id;
    if (profileName) {
      if (prevIsPlaceholder || profileUpdatedMs === 0 || profileUpdatedMs >= snapMs) {
        label = profileName;
      }
    }

    byId.set(id, {
      id,
      role: p.role,
      instituteId: p.institute_id ?? prev?.instituteId ?? '00001',
      teacherCode: p.teacher_code ?? prev?.teacherCode ?? '1',
      ...(p.student_code ?? prev?.studentCode
        ? { studentCode: p.student_code ?? prev?.studentCode }
        : {}),
      ...(p.assigned_teacher_id ?? prev?.assignedTeacherId
        ? { assignedTeacherId: p.assigned_teacher_id ?? prev?.assignedTeacherId }
        : {}),
      ...(p.student_seat_limit !== null && p.student_seat_limit !== undefined
        ? { studentSeatLimit: p.student_seat_limit }
        : prev?.studentSeatLimit !== undefined
          ? { studentSeatLimit: prev.studentSeatLimit }
          : {}),
      label,
      passwordHash: '',
      ...(p.is_demo ?? prev?.isDemo ? { isDemo: true } : {}),
      createdAt: p.created_at ?? prev?.createdAt ?? new Date().toISOString(),
    });
  }
  return Array.from(byId.values());
}

function hydrateSnapshotState(
  raw: Partial<LanguaLabState>,
  profiles: SupabaseProfileRow[],
  tombstones: WorkspaceTombstones,
  snapshotUpdatedAt?: string | null,
): LanguaLabState {
  const fallback = createInitialState();
  const rawIds = Array.isArray(raw.accessIds) ? raw.accessIds : fallback.accessIds;
  const deletedAccessIds = new Set(
    (tombstones.accessIds ?? []).map((id) => normalizeAccessId(id)),
  );
  const mergedIds = mergeProfileRowsIntoAccessIds(
    rawIds,
    profiles,
    deletedAccessIds,
    snapshotUpdatedAt,
  );

  const hydrated: LanguaLabState = {
    ...fallback,
    ...raw,
    schemaVersion: 1,
    accessIds: mergedIds,
    bank: Array.isArray(raw.bank) && raw.bank.length > 0 ? raw.bank : fallback.bank,
    assignments: Array.isArray(raw.assignments) ? raw.assignments : fallback.assignments,
    mistakes: Array.isArray(raw.mistakes) ? raw.mistakes : fallback.mistakes,
    skillStats: raw.skillStats ?? fallback.skillStats,
    institutes:
      Array.isArray(raw.institutes) && raw.institutes.length > 0
        ? raw.institutes.map((inst) =>
            inst.id === DEFAULT_INSTITUTE_ID && inst.name === LEGACY_DEFAULT_INSTITUTE_NAME
              ? { ...inst, name: DEFAULT_INSTITUTE_NAME }
              : inst,
          )
        : fallback.institutes,
    topicMaterials:
      Array.isArray(raw.topicMaterials) && raw.topicMaterials.length > 0
        ? raw.topicMaterials
        : fallback.topicMaterials,
    writingPrompts: Array.isArray(raw.writingPrompts)
      ? raw.writingPrompts
      : fallback.writingPrompts,
    writingSubmissions: Array.isArray(raw.writingSubmissions)
      ? raw.writingSubmissions
      : fallback.writingSubmissions,
    speakingParagraphs: Array.isArray(raw.speakingParagraphs)
      ? raw.speakingParagraphs
      : fallback.speakingParagraphs,
    speakingAttempts: Array.isArray(raw.speakingAttempts)
      ? raw.speakingAttempts
      : fallback.speakingAttempts,
    teacherMessages: Array.isArray(raw.teacherMessages)
      ? raw.teacherMessages
      : fallback.teacherMessages,
  };

  return stripWorkspaceSecrets(hydrated);
}

function advanceLastSeenUpdatedAt(tracker: InstituteSyncTracker, updatedAt: string | null): void {
  if (!updatedAt) return;
  if (!tracker.lastSeenUpdatedAt) {
    tracker.lastSeenUpdatedAt = updatedAt;
    return;
  }
  const incomingMs = Date.parse(updatedAt);
  const existingMs = Date.parse(tracker.lastSeenUpdatedAt);
  if (!Number.isFinite(existingMs) || (Number.isFinite(incomingMs) && incomingMs >= existingMs)) {
    tracker.lastSeenUpdatedAt = updatedAt;
  }
}

function nextMonotonicIso(previousIso: string | null): string {
  const nowMs = Date.now();
  const prevMs = previousIso ? Date.parse(previousIso) : 0;
  const targetMs = Number.isFinite(prevMs) && nowMs <= prevMs ? prevMs + 1 : nowMs;
  return new Date(targetMs).toISOString();
}

export async function pullWorkspaceSnapshotFromSupabase(
  instituteId = DEFAULT_SNAPSHOT_INSTITUTE_ID,
): Promise<PullWorkspaceSnapshotResult> {
  if (!supabase || !isSupabaseConfigured) {
    return { state: null, hasSnapshot: false, error: null };
  }

  const [{ data: snapRow, error: snapErr }, { data: profileRows, error: profilesErr }] =
    await Promise.all([
      supabase
        .from('workspace_snapshots')
        .select('state_json, updated_at')
        .eq('institute_id', instituteId)
        .maybeSingle(),
      supabase
        .from('profiles')
        .select(
          'user_id, access_id, role, institute_id, teacher_code, student_code, assigned_teacher_id, student_seat_limit, display_name, handle, avatar_url, is_demo, created_at, updated_at',
        ),
    ]);

  if (snapErr) {
    return {
      state: null,
      hasSnapshot: false,
      error: snapErr.message,
      profileError: profilesErr?.message ?? null,
    };
  }

  const profiles =
    !profilesErr && Array.isArray(profileRows) ? (profileRows as SupabaseProfileRow[]) : [];
  const profileError = profilesErr?.message ?? null;

  if (!snapRow || !snapRow.state_json || typeof snapRow.state_json !== 'object') {
    return {
      state: null,
      hasSnapshot: false,
      error: null,
      updatedAt: null,
      version: 0,
      tombstones: {},
      profileError,
      profiles,
    };
  }

  const { state: rawState, meta } = unpackWorkspaceSnapshot(snapRow.state_json);
  if (!rawState) {
    return {
      state: null,
      hasSnapshot: false,
      error: null,
      updatedAt: snapRow.updated_at ?? null,
      version: meta.version,
      tombstones: meta.tombstones ?? {},
      profileError,
      profiles,
    };
  }

  const tracker = getSyncTracker(instituteId);
  const effectiveTombstones = subtractTombstones(
    mergeTombstones(meta.tombstones, tracker.pendingTombstones),
    tracker.pendingClearedTombstones,
  );
  const hydrated = hydrateSnapshotState(rawState, profiles, effectiveTombstones, snapRow.updated_at);

  advanceLastSeenUpdatedAt(tracker, snapRow.updated_at ?? null);
  if (meta.version >= tracker.lastKnownMeta.version) {
    tracker.lastKnownMeta = {
      ...meta,
      ...(Object.keys(effectiveTombstones).length > 0 ? { tombstones: effectiveTombstones } : {}),
    };
  }
  tracker.lastSyncedState = hydrated;

  return {
    state: hydrated,
    hasSnapshot: true,
    error: null,
    updatedAt: snapRow.updated_at ?? null,
    version: meta.version,
    tombstones: effectiveTombstones,
    profileError,
    profiles,
  };
}

function parsePushArgs(
  instituteIdOrOptions?: string | PushWorkspaceOptions,
  maybeOptions?: PushWorkspaceOptions,
): { instituteId: string; options: PushWorkspaceOptions } {
  if (typeof instituteIdOrOptions === 'string') {
    return {
      instituteId: instituteIdOrOptions || DEFAULT_SNAPSHOT_INSTITUTE_ID,
      options: maybeOptions ?? {},
    };
  }
  const opts = instituteIdOrOptions ?? {};
  return {
    instituteId: opts.instituteId ?? DEFAULT_SNAPSHOT_INSTITUTE_ID,
    options: opts,
  };
}

async function executePushAttempt(
  localState: LanguaLabState,
  instituteId: string,
  options: PushWorkspaceOptions,
): Promise<PushWorkspaceResult> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (userErr || !userId) {
    const revoked = isLikelyAuthRevocationError(userErr) || (!userErr && !userId);
    return {
      ok: false,
      ...(revoked ? { revoked: true } : {}),
      error: userErr?.message ?? 'Sign in session expired. Sign in again to sync changes.',
    };
  }

  const tracker = getSyncTracker(instituteId);
  const baseForDiff = options.baseState ?? tracker.lastSyncedState ?? undefined;
  const inferredDeleted = baseForDiff ? diffDeletedWorkspaceIds(baseForDiff, localState) : {};
  const inferredAdded = baseForDiff ? diffAddedWorkspaceIds(baseForDiff, localState) : {};

  if (options.deletedIds || Object.keys(inferredDeleted).length > 0) {
    recordWorkspaceDeletions(mergeTombstones(inferredDeleted, options.deletedIds), instituteId);
  }
  if (options.clearedDeletedIds || Object.keys(inferredAdded).length > 0) {
    clearWorkspaceDeletions(mergeTombstones(inferredAdded, options.clearedDeletedIds), instituteId);
  }

  const localDeletedSnapshot = normalizeTombstones(tracker.pendingTombstones);
  const localClearedSnapshot = normalizeTombstones(tracker.pendingClearedTombstones);
  const sanitizedLocal = stripWorkspaceSecrets(localState);

  for (let attempt = 0; attempt < MAX_PUSH_CONFLICT_RETRIES; attempt++) {
    let expectedUpdatedAt = tracker.lastSeenUpdatedAt;
    let remoteState: LanguaLabState | null = null;
    let remoteMeta: WorkspaceSnapshotMeta = tracker.lastKnownMeta;

    if (!expectedUpdatedAt || attempt > 0) {
      const { data: remoteRow, error: fetchErr } = await supabase
        .from('workspace_snapshots')
        .select('state_json, updated_at')
        .eq('institute_id', instituteId)
        .maybeSingle();

      if (fetchErr) {
        return { ok: false, error: fetchErr.message, conflictRetries: attempt };
      }

      if (remoteRow && remoteRow.state_json && typeof remoteRow.state_json === 'object') {
        const unpacked = unpackWorkspaceSnapshot(remoteRow.state_json);
        expectedUpdatedAt = remoteRow.updated_at ?? null;
        remoteMeta = unpacked.meta;
        if (unpacked.state) {
          const combinedTombstones = subtractTombstones(
            mergeTombstones(remoteMeta.tombstones, tracker.pendingTombstones),
            tracker.pendingClearedTombstones,
          );
          remoteState = hydrateSnapshotState(unpacked.state, [], combinedTombstones, expectedUpdatedAt);
        }
      } else {
        expectedUpdatedAt = null;
        remoteMeta = { version: 0 };
        remoteState = null;
      }
    }

    const effectiveTombstones = subtractTombstones(
      mergeTombstones(remoteMeta.tombstones, tracker.pendingTombstones),
      tracker.pendingClearedTombstones,
    );

    const candidateState = remoteState
      ? mergeWorkspaceStates(sanitizedLocal, remoteState, {
          deletedIds: effectiveTombstones,
          base: baseForDiff,
        })
      : Object.keys(effectiveTombstones).length > 0
        ? mergeWorkspaceStates(sanitizedLocal, sanitizedLocal, {
            deletedIds: effectiveTombstones,
          })
        : stripWorkspaceSecrets(sanitizedLocal);

    const nextVersion = (remoteMeta.version || 0) + 1;
    const nextUpdatedAt = nextMonotonicIso(expectedUpdatedAt);
    const envelope = packWorkspaceSnapshotEnvelope(candidateState, {
      version: nextVersion,
      tombstones: effectiveTombstones,
      updatedAt: nextUpdatedAt,
    });

    if (expectedUpdatedAt) {
      const { data: updatedRows, error: updateErr } = await supabase
        .from('workspace_snapshots')
        .update({
          state_json: envelope,
          updated_by: userId,
          updated_at: nextUpdatedAt,
        })
        .eq('institute_id', instituteId)
        .eq('updated_at', expectedUpdatedAt)
        .select('updated_at');

      if (updateErr) {
        return { ok: false, error: updateErr.message, conflictRetries: attempt };
      }

      if (Array.isArray(updatedRows) && updatedRows.length > 0) {
        const confirmedUpdatedAt = (updatedRows[0] as { updated_at?: string }).updated_at ?? nextUpdatedAt;
        tracker.lastSeenUpdatedAt = confirmedUpdatedAt;
        tracker.lastKnownMeta = envelope.meta;
        tracker.lastSyncedState = envelope.state;
        tracker.pendingTombstones = subtractTombstones(tracker.pendingTombstones, localDeletedSnapshot);
        tracker.pendingClearedTombstones = subtractTombstones(
          tracker.pendingClearedTombstones,
          localClearedSnapshot,
        );
        return {
          ok: true,
          mergedState: envelope.state,
          tombstones: effectiveTombstones,
          updatedAt: confirmedUpdatedAt,
          version: nextVersion,
          conflictRetries: attempt,
        };
      }

      // Row changed or vanished concurrently; re-read and merge on next attempt.
      continue;
    }

    const { data: insertedRows, error: insertErr } = await supabase
      .from('workspace_snapshots')
      .insert({
        institute_id: instituteId,
        state_json: envelope,
        updated_by: userId,
        updated_at: nextUpdatedAt,
      })
      .select('updated_at');

    if (!insertErr) {
      const confirmedUpdatedAt =
        Array.isArray(insertedRows) && insertedRows[0]
          ? ((insertedRows[0] as { updated_at?: string }).updated_at ?? nextUpdatedAt)
          : nextUpdatedAt;
      tracker.lastSeenUpdatedAt = confirmedUpdatedAt;
      tracker.lastKnownMeta = envelope.meta;
      tracker.lastSyncedState = envelope.state;
      tracker.pendingTombstones = subtractTombstones(tracker.pendingTombstones, localDeletedSnapshot);
      tracker.pendingClearedTombstones = subtractTombstones(
        tracker.pendingClearedTombstones,
        localClearedSnapshot,
      );
      return {
        ok: true,
        mergedState: envelope.state,
        tombstones: effectiveTombstones,
        updatedAt: confirmedUpdatedAt,
        version: nextVersion,
        conflictRetries: attempt,
      };
    }

    if (insertErr.code === '23505') {
      // Another device inserted the initial snapshot row first; loop and merge.
      continue;
    }

    return { ok: false, error: insertErr.message, conflictRetries: attempt };
  }

  return {
    ok: false,
    error: 'Cloud sync conflicted with another active device. Please retry.',
    conflictRetries: MAX_PUSH_CONFLICT_RETRIES,
  };
}

export async function pushWorkspaceSnapshotToSupabase(
  state: LanguaLabState,
  instituteIdOrOptions?: string | PushWorkspaceOptions,
  maybeOptions?: PushWorkspaceOptions,
): Promise<PushWorkspaceResult> {
  if (!supabase || !isSupabaseConfigured) return { ok: false };
  const { instituteId, options } = parsePushArgs(instituteIdOrOptions, maybeOptions);
  const tracker = getSyncTracker(instituteId);

  const run = async () => executePushAttempt(state, instituteId, options);
  const queued = tracker.pushChain.then(run, run);
  tracker.pushChain = queued.catch(() => undefined);
  return queued;
}

export function subscribeWorkspaceRealtime(callbacks: WorkspaceRealtimeCallbacks): () => void {
  if (!supabase || !isSupabaseConfigured) {
    return () => {};
  }

  const instituteId = callbacks.instituteId ?? DEFAULT_SNAPSHOT_INSTITUTE_ID;
  const channelName = `langualab-workspace-${instituteId}-${Math.random().toString(36).slice(2, 8)}`;
  let disposed = false;

  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'workspace_snapshots',
        filter: `institute_id=eq.${instituteId}`,
      },
      (payload) => {
        if (disposed || !callbacks.onSnapshotChange) return;
        const row = (payload.new ?? payload.old ?? {}) as {
          updated_at?: string | null;
          updated_by?: string | null;
        };
        callbacks.onSnapshotChange({
          updatedAt: row.updated_at ?? null,
          updatedBy: row.updated_by ?? null,
          eventType: payload.eventType,
        });
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'profiles',
      },
      (payload) => {
        if (disposed || !callbacks.onProfileChange) return;
        const row = (payload.new ?? payload.old ?? {}) as {
          access_id?: string | null;
          user_id?: string | null;
        };
        callbacks.onProfileChange({
          accessId: row.access_id ? normalizeAccessId(row.access_id) : null,
          userId: row.user_id ?? null,
          eventType: payload.eventType,
        });
      },
    )
    .subscribe((status, err) => {
      if (disposed || !callbacks.onStatusChange) return;
      callbacks.onStatusChange(status as RealtimeSyncStatus, err);
    });

  return () => {
    disposed = true;
    void supabase?.removeChannel(channel);
  };
}

export function subscribeSupabaseAuthState(
  cb: (event: SupabaseAuthEvent, info: { hasSession: boolean; userId: string | null }) => void,
): () => void {
  if (!supabase || !isSupabaseConfigured) {
    return () => {};
  }

  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    cb(event, {
      hasSession: Boolean(session),
      userId: session?.user?.id ?? null,
    });
  });

  return () => {
    data.subscription.unsubscribe();
  };
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Ignore network sign-out errors.
  }
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function uploadProfileAvatar(
  file: File,
): Promise<{ url: string | null; error: string | null }> {
  const mimeType = file.type.trim().toLowerCase();
  if (!ALLOWED_AVATAR_MIME_TYPES.has(mimeType)) {
    return { url: null, error: 'Select a valid image file (PNG, JPG, WebP, or GIF).' };
  }
  if (file.size > 2 * 1024 * 1024) {
    return { url: null, error: 'Profile picture must be 2 MB or smaller.' };
  }

  if (!supabase || !isSupabaseConfigured) {
    return { url: null, error: 'Connect your Supabase account to upload profile pictures.' };
  }

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) {
    return {
      url: null,
      error: 'Sign in with a provisioned Supabase account to persist avatars to Storage.',
    };
  }

  const extRaw = file.name.split('.').pop()?.toLowerCase() ?? 'png';
  const ext = ALLOWED_AVATAR_EXTENSIONS.has(extRaw) ? extRaw : 'png';
  const path = `${userId}/avatar.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(path, file, { upsert: true, contentType: mimeType });

  if (uploadError) {
    return { url: null, error: uploadError.message };
  }

  const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
  const bustedUrl = `${pub.publicUrl}?v=${Date.now()}`;

  const { error: profileErr } = await supabase
    .from('profiles')
    .update({ avatar_url: bustedUrl, updated_at: new Date().toISOString() })
    .eq('user_id', userId);

  if (profileErr) {
    return { url: null, error: profileErr.message };
  }

  return { url: bustedUrl, error: null };
}

function sanitizePostgrestLikeTerm(raw: string): string {
  return raw.trim().replace(/[%_,().\\"'`]/g, '');
}

export async function searchQuestionsInSupabase(query: string, skill?: string, limit = 50) {
  if (!supabase) return { rows: null, error: null };
  const clean = sanitizePostgrestLikeTerm(query);
  let req = supabase.from('questions').select('*').limit(limit);
  if (skill && skill !== 'all') {
    req = req.eq('skill', skill);
  }
  if (clean.length > 0) {
    const pattern = `%${clean}%`;
    req = req.or(`prompt.ilike.${pattern},topic.ilike.${pattern}`);
  }
  const { data, error } = await req;
  return { rows: error ? null : data, error: error?.message ?? null };
}

export async function searchAssignedStudentsInSupabase(
  teacherAccessId: string,
  query: string,
  limit = 50,
) {
  if (!supabase) return { rows: null, error: null };
  const clean = sanitizePostgrestLikeTerm(query);
  let req = supabase
    .from('profiles')
    .select('access_id, display_name, handle, avatar_url, institute_id, created_at')
    .eq('role', 'student')
    .eq('assigned_teacher_id', normalizeAccessId(teacherAccessId))
    .limit(limit);
  if (clean.length > 0) {
    const pattern = `%${clean}%`;
    req = req.or(`display_name.ilike.${pattern},access_id.ilike.${pattern}`);
  }
  const { data, error } = await req;
  return { rows: error ? null : data, error: error?.message ?? null };
}

export interface CheckWritingRequest {
  topic: string;
  instructions: string;
  responseText: string;
  minWords: number;
  maxWords: number;
  submissionId?: string;
}

export async function checkWritingWithAi(
  payload: CheckWritingRequest,
): Promise<{ feedback: WritingAiFeedback | null; error: string | null }> {
  try {
    const token = await getSupabaseAccessToken();
    const res = await fetch('/api/check-writing', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    const parsed = await readApiJson<{ feedback?: WritingAiFeedback; error?: string }>(
      res,
      '/api/check-writing',
    );
    if (parsed.unreachable) {
      return {
        feedback: null,
        error: 'Could not reach /api/check-writing. Deploy to Vercel or run vercel dev.',
      };
    }

    if (!res.ok || !parsed.data?.feedback) {
      return {
        feedback: null,
        error: parsed.data?.error ?? `AI essay check unavailable (${res.status}).`,
      };
    }

    return { feedback: parsed.data.feedback, error: null };
  } catch {
    return {
      feedback: null,
      error: 'Could not reach /api/check-writing. Deploy to Vercel or run vercel dev.',
    };
  }
}
