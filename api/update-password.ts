import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

interface UpdatePasswordBody {
  accessId?: unknown;
  newPassword?: unknown;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({
      error: 'SUPABASE_SERVICE_ROLE_KEY is not configured in Vercel Environment Variables.',
    });
  }

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearerToken) {
    return res.status(401).json({ error: 'Sign in required to change passwords.' });
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerAuth, error: callerAuthErr } = await adminClient.auth.getUser(bearerToken);
  if (callerAuthErr || !callerAuth.user) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }

  const { data: callerProfile } = await adminClient
    .from('profiles')
    .select('user_id, access_id, role')
    .eq('user_id', callerAuth.user.id)
    .single();

  if (!callerProfile) {
    return res.status(403).json({ error: 'Caller profile not found.' });
  }

  const body = (req.body ?? {}) as UpdatePasswordBody;
  const targetAccessId =
    typeof body.accessId === 'string' ? body.accessId.trim().toUpperCase() : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (!targetAccessId || newPassword.length < 6) {
    return res.status(400).json({ error: 'Provide a valid accessId and password (6+ chars).' });
  }

  const { data: targetProfile } = await adminClient
    .from('profiles')
    .select('user_id, access_id, role, assigned_teacher_id')
    .eq('access_id', targetAccessId)
    .single();

  if (!targetProfile) {
    return res.status(404).json({ error: `Account ${targetAccessId} was not found in Supabase.` });
  }

  const isSelf = targetProfile.user_id === callerProfile.user_id;
  const isAdmin = callerProfile.role === 'admin';
  const isOwnStudent =
    callerProfile.role === 'teacher' &&
    targetProfile.role === 'student' &&
    targetProfile.assigned_teacher_id === callerProfile.access_id;

  if (!isSelf && !isAdmin && !isOwnStudent) {
    return res.status(403).json({ error: 'Not authorized to change this password.' });
  }

  const { error: updateErr } = await adminClient.auth.admin.updateUserById(targetProfile.user_id, {
    password: newPassword,
  });

  if (updateErr) {
    return res.status(400).json({ error: updateErr.message });
  }

  return res.status(200).json({ ok: true, accessId: targetAccessId });
}
