import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const MAX_PASSWORD_LENGTH = 128;

function parseJsonBody(
  raw: unknown,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, data: {} };
  }
  if (typeof raw === 'string' || Buffer.isBuffer(raw)) {
    const text = typeof raw === 'string' ? raw : raw.toString('utf8');
    if (!text.trim()) {
      return { ok: true, data: {} };
    }
    try {
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'Request body must be a JSON object.' };
      }
      return { ok: true, data: parsed as Record<string, unknown> };
    } catch {
      return { ok: false, error: 'Invalid JSON request body.' };
    }
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return { ok: true, data: raw as Record<string, unknown> };
  }
  return { ok: false, error: 'Request body must be a JSON object.' };
}

function getBearerToken(req: VercelRequest): string {
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : '';
}

function normalizeAccessId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function normalizeInstituteCode(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (/^\d{1,5}$/.test(clean)) {
    return clean.padStart(5, '0');
  }
  return clean;
}

function sanitizeErrorMessage(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned || /AIza|sb_secret_|service_role|Bearer\s+/i.test(cleaned)) {
    return fallback;
  }
  return cleaned.slice(0, 180);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({
      ok: false,
      error: 'SUPABASE_SERVICE_ROLE_KEY is not configured in Vercel Environment Variables.',
    });
  }

  const bearerToken = getBearerToken(req);
  if (!bearerToken) {
    return res.status(401).json({ ok: false, error: 'Sign in required to change passwords.' });
  }

  const parsedBody = parseJsonBody(req.body);
  if (!parsedBody.ok) {
    return res.status(400).json({ ok: false, error: parsedBody.error });
  }

  const body = parsedBody.data;
  const targetAccessId =
    typeof body.accessId === 'string' ? normalizeAccessId(body.accessId) : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (!targetAccessId || targetAccessId.length > 64 || !/^[A-Z0-9-]+$/.test(targetAccessId)) {
    return res.status(400).json({ ok: false, error: 'Provide a valid accessId.' });
  }
  if (!newPassword || newPassword.trim().length === 0) {
    return res.status(400).json({ ok: false, error: 'Password cannot be empty or whitespace only.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters long.' });
  }
  if (newPassword.length > MAX_PASSWORD_LENGTH) {
    return res.status(400).json({
      ok: false,
      error: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
    });
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: callerAuth, error: callerAuthErr } = await adminClient.auth.getUser(bearerToken);
    if (callerAuthErr || !callerAuth.user) {
      return res.status(401).json({ ok: false, error: 'Invalid or expired session token.' });
    }

    const { data: callerProfile, error: callerProfileErr } = await adminClient
      .from('profiles')
      .select('user_id, access_id, role, institute_id')
      .eq('user_id', callerAuth.user.id)
      .maybeSingle();

    if (callerProfileErr) {
      return res.status(500).json({ ok: false, error: 'Could not verify caller profile.' });
    }
    if (!callerProfile) {
      return res.status(403).json({ ok: false, error: 'Caller profile not found.' });
    }

    const { data: targetProfile, error: targetProfileErr } = await adminClient
      .from('profiles')
      .select('user_id, access_id, role, institute_id, assigned_teacher_id')
      .eq('access_id', targetAccessId)
      .maybeSingle();

    if (targetProfileErr) {
      return res.status(500).json({ ok: false, error: 'Could not look up target account.' });
    }
    if (!targetProfile) {
      return res
        .status(404)
        .json({ ok: false, error: `Account ${targetAccessId} was not found in Supabase.` });
    }

    const callerAccessId = normalizeAccessId(String(callerProfile.access_id ?? ''));
    const targetAssignedTeacherId =
      typeof targetProfile.assigned_teacher_id === 'string'
        ? normalizeAccessId(targetProfile.assigned_teacher_id)
        : '';
    const callerInstitute =
      typeof callerProfile.institute_id === 'string'
        ? normalizeInstituteCode(callerProfile.institute_id)
        : '';
    const targetInstitute =
      typeof targetProfile.institute_id === 'string'
        ? normalizeInstituteCode(targetProfile.institute_id)
        : '';
    const sameInstitute = Boolean(callerInstitute && targetInstitute && callerInstitute === targetInstitute);

    const isSelf = targetProfile.user_id === callerProfile.user_id;
    const isAdmin = callerProfile.role === 'admin';
    const isOwnStudent =
      callerProfile.role === 'teacher' &&
      targetProfile.role === 'student' &&
      targetAssignedTeacherId !== '' &&
      targetAssignedTeacherId === callerAccessId &&
      sameInstitute;

    if (!isSelf && !isAdmin && !isOwnStudent) {
      return res.status(403).json({ ok: false, error: 'Not authorized to change this password.' });
    }

    const { error: updateErr } = await adminClient.auth.admin.updateUserById(targetProfile.user_id, {
      password: newPassword,
    });

    if (updateErr) {
      const isUpstream = typeof updateErr.status === 'number' && updateErr.status >= 500;
      return res.status(isUpstream ? 502 : 400).json({
        ok: false,
        error: sanitizeErrorMessage(updateErr.message, 'Could not update password.'),
      });
    }

    return res.status(200).json({
      ok: true,
      accessId: normalizeAccessId(String(targetProfile.access_id)),
    });
  } catch {
    return res.status(500).json({ ok: false, error: 'Could not update password.' });
  }
}
