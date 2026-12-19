import { createInitialState } from '../data/seedBank';
import { DEFAULT_ACCESS_IDS, normalizeAccessId } from '../domain/accessIds';
import type {
  AccessCredential,
  AppRole,
  LanguaLabState,
  UserSession,
  WritingAiFeedback,
} from '../types/domain';
import { isSupabaseConfigured, supabase } from './supabase';

const DEMO_ACCOUNT_IDS = new Set(DEFAULT_ACCESS_IDS.map((c) => normalizeAccessId(c.id)));
const DEFAULT_SNAPSHOT_INSTITUTE_ID = '00001';

let demoBootstrapPromise: Promise<boolean> | null = null;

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
}

export async function ensureDemoAccountsBootstrapped(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  if (!demoBootstrapPromise) {
    demoBootstrapPromise = fetch('/api/bootstrap-demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .then((ok) => {
        if (!ok) demoBootstrapPromise = null;
        return ok;
      });
  }
  return demoBootstrapPromise;
}

export async function fetchCurrentSupabaseProfile(): Promise<SupabaseProfileRow | null> {
  if (!supabase) return null;
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'user_id, access_id, role, institute_id, teacher_code, student_code, assigned_teacher_id, student_seat_limit, display_name, handle, avatar_url, is_demo, created_at',
    )
    .eq('user_id', userData.user.id)
    .single();
  if (error || !data) return null;
  return data as SupabaseProfileRow;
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
): Promise<{ ok: true; session: UserSession } | { ok: false; error: string }> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const normalized = normalizeAccessId(accessId);
  let attempt = await signInSupabaseByAccessId(normalized, password);

  const isInvalidCreds =
    attempt.error !== null &&
    /invalid login credentials|invalid credentials/i.test(attempt.error);

  if (!attempt.session && isInvalidCreds && DEMO_ACCOUNT_IDS.has(normalized)) {
    const bootstrapped = await ensureDemoAccountsBootstrapped();
    if (bootstrapped) {
      attempt = await signInSupabaseByAccessId(normalized, password);
    }
  }

  if (!attempt.session) {
    const message =
      attempt.error && /invalid login credentials|invalid credentials/i.test(attempt.error)
        ? 'Invalid ID or password. Verify your assigned credentials and try again.'
        : attempt.error ?? 'Could not sign in.';
    return { ok: false, error: message };
  }

  const profile = await fetchCurrentSupabaseProfile();
  if (!profile) {
    return {
      ok: false,
      error: `Signed in, but no profile record exists for ${normalized} in Supabase.`,
    };
  }

  return { ok: true, session: profileRowToSession(profile) };
}

export async function verifyCurrentPasswordViaSupabase(
  accessId: string,
  currentPassword: string,
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  const email = accessIdToAuthEmail(accessId);
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  return Boolean(!error && data.session);
}

export async function updatePasswordViaSupabase(
  targetAccessId: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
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
    const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (res.ok && data?.ok) {
      return { ok: true };
    }
    return {
      ok: false,
      error: data?.error ?? `Password update failed (${res.status}).`,
    };
  } catch {
    // Only allow direct Auth self-update fallback when updating the signed-in user offline from API.
    const current = await fetchCurrentSupabaseProfile();
    if (current && normalizeAccessId(current.access_id) === normalizedTarget) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (!error) return { ok: true };
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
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
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase || !isSupabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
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
    const data = (await res.json().catch(() => null)) as { accessId?: string; error?: string } | null;
    if (res.ok && data?.accessId) {
      return { ok: true };
    }
    return { ok: false, error: data?.error ?? `Could not provision ${payload.accessId} (${res.status}).` };
  } catch {
    return {
      ok: false,
      error: 'Could not reach /api/provision-user. Check your connection and retry.',
    };
  }
}

function stripSecretsForSnapshot(state: LanguaLabState): LanguaLabState {
  return {
    ...state,
    accessIds: state.accessIds.map((cred) => ({
      ...cred,
      passwordHash: '',
    })),
  };
}

function mergeProfileRowsIntoAccessIds(
  baseIds: AccessCredential[],
  profiles: SupabaseProfileRow[],
): AccessCredential[] {
  const byId = new Map<string, AccessCredential>();
  for (const cred of baseIds) {
    byId.set(normalizeAccessId(cred.id), { ...cred });
  }
  for (const p of profiles) {
    const id = normalizeAccessId(p.access_id);
    const prev = byId.get(id);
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
      label: prev?.label || p.display_name || id,
      passwordHash: '',
      ...(p.is_demo ?? prev?.isDemo ? { isDemo: true } : {}),
      createdAt: p.created_at ?? prev?.createdAt ?? new Date().toISOString(),
    });
  }
  return Array.from(byId.values());
}

export async function pullWorkspaceSnapshotFromSupabase(
  instituteId = DEFAULT_SNAPSHOT_INSTITUTE_ID,
): Promise<{ state: LanguaLabState | null; hasSnapshot: boolean; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { state: null, hasSnapshot: false, error: null };
  }

  const [{ data: snapRow, error: snapErr }, { data: profileRows }] = await Promise.all([
    supabase
      .from('workspace_snapshots')
      .select('state_json, updated_at')
      .eq('institute_id', instituteId)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select(
        'user_id, access_id, role, institute_id, teacher_code, student_code, assigned_teacher_id, student_seat_limit, display_name, handle, avatar_url, is_demo, created_at',
      ),
  ]);

  if (snapErr) {
    return { state: null, hasSnapshot: false, error: snapErr.message };
  }

  const profiles = Array.isArray(profileRows) ? (profileRows as SupabaseProfileRow[]) : [];

  if (!snapRow || !snapRow.state_json || typeof snapRow.state_json !== 'object') {
    return { state: null, hasSnapshot: false, error: null };
  }

  const fallback = createInitialState();
  const raw = snapRow.state_json as Partial<LanguaLabState>;
  const rawIds = Array.isArray(raw.accessIds) ? raw.accessIds : fallback.accessIds;
  const mergedIds = mergeProfileRowsIntoAccessIds(rawIds, profiles);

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
        ? raw.institutes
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

  return { state: hydrated, hasSnapshot: true, error: null };
}

export async function pushWorkspaceSnapshotToSupabase(
  state: LanguaLabState,
  instituteId = DEFAULT_SNAPSHOT_INSTITUTE_ID,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase || !isSupabaseConfigured) return { ok: false };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { ok: false };

  const sanitized = stripSecretsForSnapshot(state);
  const { error } = await supabase.from('workspace_snapshots').upsert(
    {
      institute_id: instituteId,
      state_json: sanitized,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'institute_id' },
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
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
  if (!file.type.startsWith('image/')) {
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
  const ext = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(extRaw) ? extRaw : 'png';
  const path = `${userId}/avatar.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(path, file, { upsert: true, contentType: file.type });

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

export async function searchQuestionsInSupabase(query: string, skill?: string, limit = 50) {
  if (!supabase) return { rows: null, error: null };
  const clean = query.trim();
  let req = supabase.from('questions').select('*').limit(limit);
  if (skill && skill !== 'all') {
    req = req.eq('skill', skill);
  }
  if (clean.length > 0) {
    const pattern = `%${clean.replace(/[%_,]/g, '')}%`;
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
  const clean = query.trim();
  let req = supabase
    .from('profiles')
    .select('access_id, display_name, handle, avatar_url, institute_id, created_at')
    .eq('role', 'student')
    .eq('assigned_teacher_id', teacherAccessId.toUpperCase())
    .limit(limit);
  if (clean.length > 0) {
    const pattern = `%${clean.replace(/[%_,]/g, '')}%`;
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

    const data = (await res.json().catch(() => null)) as
      | { feedback?: WritingAiFeedback; error?: string }
      | null;

    if (!res.ok || !data?.feedback) {
      return {
        feedback: null,
        error: data?.error ?? `AI essay check unavailable (${res.status}).`,
      };
    }

    return { feedback: data.feedback, error: null };
  } catch {
    return {
      feedback: null,
      error: 'Could not reach /api/check-writing. Deploy to Vercel or run vercel dev.',
    };
  }
}
