import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const DEMO_PROTECTED_IDS = new Set([
  'ADM-LANGUALAB-1',
  'TCH-00001-1',
  'STU-00001-1-1',
]);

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
    return res.status(401).json({ ok: false, error: 'Authorization Bearer token required.' });
  }

  const parsedBody = parseJsonBody(req.body);
  if (!parsedBody.ok) {
    return res.status(400).json({ ok: false, error: parsedBody.error });
  }

  const targetAccessId =
    typeof parsedBody.data.accessId === 'string'
      ? normalizeAccessId(parsedBody.data.accessId)
      : '';

  if (!targetAccessId || targetAccessId.length > 64 || !/^[A-Z0-9-]+$/.test(targetAccessId)) {
    return res.status(400).json({ ok: false, error: 'Provide a valid accessId to revoke.' });
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: callerAuth, error: callerAuthErr } = await adminClient.auth.getUser(bearerToken);
    if (callerAuthErr || !callerAuth.user) {
      return res.status(401).json({ ok: false, error: 'Invalid or expired caller session.' });
    }

    const { data: callerProfile, error: callerProfileErr } = await adminClient
      .from('profiles')
      .select('user_id, access_id, role, institute_id')
      .eq('user_id', callerAuth.user.id)
      .maybeSingle();

    if (callerProfileErr) {
      return res.status(500).json({ ok: false, error: 'Could not verify caller profile.' });
    }
    if (!callerProfile || (callerProfile.role !== 'admin' && callerProfile.role !== 'teacher')) {
      return res.status(403).json({ ok: false, error: 'Only admins and teachers can revoke accounts.' });
    }

    const { data: targetProfile, error: targetProfileErr } = await adminClient
      .from('profiles')
      .select('user_id, access_id, role, institute_id, assigned_teacher_id, is_demo')
      .eq('access_id', targetAccessId)
      .maybeSingle();

    if (targetProfileErr) {
      return res.status(500).json({ ok: false, error: 'Could not look up target account.' });
    }
    if (!targetProfile) {
      return res.status(404).json({ ok: false, error: `Account ${targetAccessId} was not found.` });
    }

    const targetNormId = normalizeAccessId(String(targetProfile.access_id));

    if (targetProfile.user_id === callerProfile.user_id) {
      return res.status(403).json({ ok: false, error: 'You cannot revoke your own active account.' });
    }
    if (targetProfile.role === 'admin') {
      return res.status(403).json({ ok: false, error: 'Admin accounts cannot be revoked.' });
    }
    if (targetProfile.is_demo === true || DEMO_PROTECTED_IDS.has(targetNormId)) {
      return res.status(403).json({ ok: false, error: 'Demo accounts are protected and cannot be revoked.' });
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

    const isAdmin = callerProfile.role === 'admin';
    const isOwnStudent =
      callerProfile.role === 'teacher' &&
      targetProfile.role === 'student' &&
      targetAssignedTeacherId !== '' &&
      targetAssignedTeacherId === callerAccessId &&
      sameInstitute;

    if (!isAdmin && !isOwnStudent) {
      return res.status(403).json({ ok: false, error: 'Not authorized to revoke this account.' });
    }

    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(targetProfile.user_id);
    if (deleteErr) {
      const isUpstream = typeof deleteErr.status === 'number' && deleteErr.status >= 500;
      return res.status(isUpstream ? 502 : 400).json({
        ok: false,
        error: sanitizeErrorMessage(deleteErr.message, 'Could not revoke account.'),
      });
    }

    // Defensive cleanup in case FK cascade is not configured on profiles.user_id.
    await adminClient
      .from('profiles')
      .delete()
      .eq('user_id', targetProfile.user_id);

    return res.status(200).json({
      ok: true,
      accessId: targetNormId,
      role: targetProfile.role,
    });
  } catch {
    return res.status(500).json({ ok: false, error: 'Could not revoke account.' });
  }
}
