import type { WritingAiFeedback } from '../types/domain';
import { isSupabaseConfigured, supabase } from './supabase';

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
