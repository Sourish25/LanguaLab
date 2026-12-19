import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

function accessIdToAuthEmail(accessId: string): string {
  const slug = accessId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  return `${slug}@auth.langualab.internal`;
}

interface ProvisionBody {
  accessId?: unknown;
  password?: unknown;
  displayName?: unknown;
  role?: unknown;
  instituteId?: unknown;
  teacherCode?: unknown;
  studentCode?: unknown;
  assignedTeacherId?: unknown;
  studentSeatLimit?: unknown;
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
      error: 'Server provisioning requires SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.',
    });
  }

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearerToken) {
    return res.status(401).json({ error: 'Authorization Bearer token required.' });
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerAuth, error: callerAuthErr } = await adminClient.auth.getUser(bearerToken);
  if (callerAuthErr || !callerAuth.user) {
    return res.status(401).json({ error: 'Invalid or expired caller session.' });
  }

  const { data: callerProfile } = await adminClient
    .from('profiles')
    .select('role, access_id, institute_id')
    .eq('user_id', callerAuth.user.id)
    .single();

  if (!callerProfile || (callerProfile.role !== 'admin' && callerProfile.role !== 'teacher')) {
    return res.status(403).json({ error: 'Only admins and teachers can provision accounts.' });
  }

  const body = (req.body ?? {}) as ProvisionBody;
  const accessId = typeof body.accessId === 'string' ? body.accessId.trim().toUpperCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  const role = body.role === 'teacher' || body.role === 'student' ? body.role : null;
  const instituteId = typeof body.instituteId === 'string' ? body.instituteId.trim().toUpperCase() : '';
  const teacherCode = typeof body.teacherCode === 'string' ? body.teacherCode.trim().toUpperCase() : '';
  const studentCode = typeof body.studentCode === 'string' ? body.studentCode.trim().toUpperCase() : null;
  const assignedTeacherId =
    typeof body.assignedTeacherId === 'string' ? body.assignedTeacherId.trim().toUpperCase() : null;
  const studentSeatLimit = Number.isFinite(Number(body.studentSeatLimit))
    ? Math.max(0, Math.floor(Number(body.studentSeatLimit)))
    : null;

  if (!accessId || !password || password.length < 6 || !displayName || !role || !instituteId) {
    return res.status(400).json({
      error: 'Provide accessId, displayName, role (teacher|student), instituteId, and password (6+ chars).',
    });
  }

  if (callerProfile.role === 'teacher' && role !== 'student') {
    return res.status(403).json({ error: 'Teachers can only provision student accounts.' });
  }
  if (callerProfile.role === 'teacher' && assignedTeacherId !== callerProfile.access_id) {
    return res.status(403).json({ error: 'Teachers can only provision students under their own ID.' });
  }

  await adminClient.from('institutes').upsert(
    {
      id: instituteId,
      name: `Institute ${instituteId}`,
      purchased_teacher_seats: 5,
      purchased_student_seats: 100,
    },
    { onConflict: 'id', ignoreDuplicates: true },
  );

  const email = accessIdToAuthEmail(accessId);
  const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { access_id: accessId, role, display_name: displayName },
  });

  if (createErr || !created.user) {
    return res.status(400).json({ error: createErr?.message ?? 'Could not create Auth user.' });
  }

  const { error: profileErr } = await adminClient.from('profiles').upsert({
    user_id: created.user.id,
    access_id: accessId,
    role,
    institute_id: instituteId,
    teacher_code: teacherCode,
    student_code: studentCode,
    assigned_teacher_id: assignedTeacherId,
    student_seat_limit: studentSeatLimit,
    display_name: displayName,
    updated_at: new Date().toISOString(),
  });

  if (profileErr) {
    return res.status(500).json({ error: profileErr.message });
  }

  return res.status(201).json({ userId: created.user.id, accessId, role });
}
