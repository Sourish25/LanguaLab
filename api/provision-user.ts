import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const MAX_PASSWORD_LENGTH = 128;
const MAX_DISPLAY_NAME_LENGTH = 80;
const MAX_SEAT_LIMIT = 500;
const DEFAULT_TEACHER_SEAT_LIMIT = 25;

function accessIdToAuthEmail(accessId: string): string {
  const slug = accessId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  return `${slug}@auth.langualab.internal`;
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

interface ParsedProvisionAccessId {
  role: 'teacher' | 'student';
  id: string;
  instituteId: string;
  teacherCode: string;
  studentCode: string | null;
  assignedTeacherId: string | null;
  isIndividualStudent: boolean;
}

function parseProvisionAccessId(rawId: string): ParsedProvisionAccessId | null {
  const id = normalizeAccessId(rawId);
  if (!id) return null;

  const teacherMatch = /^TCH-([A-Z0-9]{3,10})-([A-Z0-9]{1,8})$/.exec(id);
  if (teacherMatch) {
    const [, instituteId, teacherCode] = teacherMatch;
    return {
      role: 'teacher',
      id,
      instituteId,
      teacherCode,
      studentCode: null,
      assignedTeacherId: null,
      isIndividualStudent: false,
    };
  }

  const studentMatch = /^STU-([A-Z0-9]{3,10})-([A-Z0-9]{1,8})-([A-Z0-9]{1,8})$/.exec(id);
  if (studentMatch) {
    const [, instituteId, teacherCode, studentCode] = studentMatch;
    const isIndividualStudent = instituteId === '00000' && teacherCode === '0';
    return {
      role: 'student',
      id,
      instituteId,
      teacherCode,
      studentCode,
      assignedTeacherId: isIndividualStudent ? null : `TCH-${instituteId}-${teacherCode}`,
      isIndividualStudent,
    };
  }

  return null;
}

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

function isAlreadyExistsError(message: string, status?: number): boolean {
  if (status === 422 || status === 409) {
    return /already|exist|duplicate|registered/i.test(message) || status === 422;
  }
  return /already.*registered|already.*exists|duplicate/i.test(message);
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
      error: 'Server provisioning requires SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.',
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

  const body = parsedBody.data;
  const rawAccessId = typeof body.accessId === 'string' ? body.accessId : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const displayName =
    typeof body.displayName === 'string'
      ? body.displayName.replace(/\s+/g, ' ').trim().slice(0, MAX_DISPLAY_NAME_LENGTH)
      : '';
  const role = body.role === 'teacher' || body.role === 'student' ? body.role : null;

  const parsedId = parseProvisionAccessId(rawAccessId);
  if (!role || !parsedId || parsedId.role !== role) {
    return res.status(400).json({
      ok: false,
      error:
        'Provide a valid role (teacher|student) and matching accessId (TCH-INSTITUTE-CODE or STU-INSTITUTE-TEACHER-CODE).',
    });
  }

  if (!displayName) {
    return res.status(400).json({ ok: false, error: 'Provide a non-empty displayName.' });
  }
  if (!password || password.trim().length === 0) {
    return res.status(400).json({ ok: false, error: 'Password cannot be empty or whitespace only.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters long.' });
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return res.status(400).json({
      ok: false,
      error: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
    });
  }

  // Validate payload fields stay consistent with parsed Access ID.
  if (body.instituteId !== undefined && body.instituteId !== null && body.instituteId !== '') {
    if (
      typeof body.instituteId !== 'string' ||
      normalizeInstituteCode(body.instituteId) !== parsedId.instituteId
    ) {
      return res.status(400).json({
        ok: false,
        error: `instituteId must match Access ID institute (${parsedId.instituteId}).`,
      });
    }
  }

  if (body.teacherCode !== undefined && body.teacherCode !== null && body.teacherCode !== '') {
    if (
      typeof body.teacherCode !== 'string' ||
      normalizeAccessId(body.teacherCode) !== parsedId.teacherCode
    ) {
      return res.status(400).json({
        ok: false,
        error: `teacherCode must match Access ID teacher code (${parsedId.teacherCode}).`,
      });
    }
  }

  if (role === 'student') {
    if (body.studentCode !== undefined && body.studentCode !== null && body.studentCode !== '') {
      if (
        typeof body.studentCode !== 'string' ||
        normalizeAccessId(body.studentCode) !== parsedId.studentCode
      ) {
        return res.status(400).json({
          ok: false,
          error: `studentCode must match Access ID student code (${parsedId.studentCode}).`,
        });
      }
    }
    if (
      body.assignedTeacherId !== undefined &&
      body.assignedTeacherId !== null &&
      body.assignedTeacherId !== ''
    ) {
      if (parsedId.isIndividualStudent) {
        return res.status(400).json({
          ok: false,
          error: 'Individual student accounts (STU-00000-0-N) cannot specify assignedTeacherId.',
        });
      }
      if (
        typeof body.assignedTeacherId !== 'string' ||
        normalizeAccessId(body.assignedTeacherId) !== parsedId.assignedTeacherId
      ) {
        return res.status(400).json({
          ok: false,
          error: `assignedTeacherId must match ${parsedId.assignedTeacherId}.`,
        });
      }
    }
  } else if (
    body.assignedTeacherId !== undefined &&
    body.assignedTeacherId !== null &&
    body.assignedTeacherId !== ''
  ) {
    return res.status(400).json({
      ok: false,
      error: 'Teacher accounts cannot specify assignedTeacherId.',
    });
  }

  let studentSeatLimit: number | null = null;
  if (role === 'teacher') {
    if (body.studentSeatLimit === undefined || body.studentSeatLimit === null) {
      studentSeatLimit = DEFAULT_TEACHER_SEAT_LIMIT;
    } else {
      const num = Number(body.studentSeatLimit);
      if (!Number.isInteger(num) || num < 1 || num > MAX_SEAT_LIMIT) {
        return res.status(400).json({
          ok: false,
          error: `studentSeatLimit must be an integer between 1 and ${MAX_SEAT_LIMIT}.`,
        });
      }
      studentSeatLimit = num;
    }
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
      .select('role, access_id, institute_id, teacher_code')
      .eq('user_id', callerAuth.user.id)
      .maybeSingle();

    if (callerProfileErr) {
      return res.status(500).json({ ok: false, error: 'Could not verify caller profile.' });
    }
    if (!callerProfile || (callerProfile.role !== 'admin' && callerProfile.role !== 'teacher')) {
      return res.status(403).json({ ok: false, error: 'Only admins and teachers can provision accounts.' });
    }

    const callerAccessId = normalizeAccessId(String(callerProfile.access_id ?? ''));
    const callerParsed = parseProvisionAccessId(callerAccessId);
    const callerInstitute = normalizeInstituteCode(
      String(callerProfile.institute_id ?? callerParsed?.instituteId ?? ''),
    );
    const callerTeacherCode = normalizeAccessId(
      String(callerProfile.teacher_code ?? callerParsed?.teacherCode ?? ''),
    );

    if (callerProfile.role === 'teacher') {
      if (role !== 'student') {
        return res.status(403).json({ ok: false, error: 'Teachers can only provision student accounts.' });
      }
      if (
        parsedId.isIndividualStudent ||
        parsedId.assignedTeacherId !== callerAccessId ||
        parsedId.instituteId !== callerInstitute ||
        parsedId.teacherCode !== callerTeacherCode
      ) {
        return res.status(403).json({
          ok: false,
          error: 'Teachers can only provision students under their own institute and teacher code.',
        });
      }
    }

    // Check duplicate Access ID before Auth creation for a crisp 409.
    const { data: existingProfile, error: existingProfileErr } = await adminClient
      .from('profiles')
      .select('access_id')
      .eq('access_id', parsedId.id)
      .maybeSingle();

    if (existingProfileErr) {
      return res.status(500).json({ ok: false, error: 'Could not check existing accounts.' });
    }
    if (existingProfile) {
      return res.status(409).json({
        ok: false,
        error: `Account ${parsedId.id} already exists.`,
      });
    }

    // Verify institute existence and seat limits.
    const { data: instituteRow, error: instErr } = await adminClient
      .from('institutes')
      .select('id, purchased_teacher_seats, purchased_student_seats')
      .eq('id', parsedId.instituteId)
      .maybeSingle();

    if (instErr) {
      return res.status(500).json({ ok: false, error: 'Could not verify institute record.' });
    }

    let resolvedInstitute = instituteRow;
    if (!resolvedInstitute) {
      if (callerProfile.role === 'admin' && (role === 'teacher' || parsedId.isIndividualStudent)) {
        const { error: createInstErr } = await adminClient.from('institutes').upsert(
          {
            id: parsedId.instituteId,
            name: parsedId.isIndividualStudent
              ? 'CLSL Individual Learners'
              : `Institute ${parsedId.instituteId}`,
            purchased_teacher_seats: parsedId.isIndividualStudent ? 0 : 10,
            purchased_student_seats: 1000,
          },
          { onConflict: 'id', ignoreDuplicates: true },
        );
        if (createInstErr) {
          return res.status(500).json({ ok: false, error: 'Could not initialize institute record.' });
        }
        const { data: reloadedInst } = await adminClient
          .from('institutes')
          .select('id, purchased_teacher_seats, purchased_student_seats')
          .eq('id', parsedId.instituteId)
          .maybeSingle();
        resolvedInstitute = reloadedInst;
      } else {
        return res.status(404).json({
          ok: false,
          error: `Institute ${parsedId.instituteId} was not found.`,
        });
      }
    }

    if (role === 'teacher') {
      const teacherSeatCap = resolvedInstitute?.purchased_teacher_seats;
      if (typeof teacherSeatCap === 'number' && teacherSeatCap >= 0) {
        const { count: currentTeachers, error: countErr } = await adminClient
          .from('profiles')
          .select('user_id', { count: 'exact', head: true })
          .eq('role', 'teacher')
          .eq('institute_id', parsedId.instituteId);
        if (countErr) {
          return res.status(500).json({ ok: false, error: 'Could not verify teacher seat usage.' });
        }
        if ((currentTeachers ?? 0) >= teacherSeatCap) {
          return res.status(409).json({
            ok: false,
            error: `All ${teacherSeatCap} purchased teacher seats for institute ${parsedId.instituteId} are in use.`,
          });
        }
      }
    } else if (!parsedId.isIndividualStudent) {
      const { data: parentTeacher, error: parentErr } = await adminClient
        .from('profiles')
        .select('access_id, role, institute_id, teacher_code, student_seat_limit')
        .eq('access_id', parsedId.assignedTeacherId!)
        .maybeSingle();

      if (parentErr) {
        return res.status(500).json({ ok: false, error: 'Could not verify assigned teacher.' });
      }
      if (!parentTeacher || parentTeacher.role !== 'teacher') {
        return res.status(404).json({
          ok: false,
          error: `Assigned teacher ${parsedId.assignedTeacherId} was not found.`,
        });
      }

      const parentSeatCap = parentTeacher.student_seat_limit;
      if (typeof parentSeatCap === 'number' && parentSeatCap >= 0) {
        const { count: teacherStudents, error: teacherCountErr } = await adminClient
          .from('profiles')
          .select('user_id', { count: 'exact', head: true })
          .eq('role', 'student')
          .eq('assigned_teacher_id', parsedId.assignedTeacherId!);
        if (teacherCountErr) {
          return res.status(500).json({ ok: false, error: 'Could not verify teacher student seats.' });
        }
        if ((teacherStudents ?? 0) >= parentSeatCap) {
          return res.status(409).json({
            ok: false,
            error: `All ${parentSeatCap} student seats assigned to ${parsedId.assignedTeacherId} are in use.`,
          });
        }
      }

      const instStudentCap = resolvedInstitute?.purchased_student_seats;
      if (typeof instStudentCap === 'number' && instStudentCap >= 0) {
        const { count: instStudents, error: instCountErr } = await adminClient
          .from('profiles')
          .select('user_id', { count: 'exact', head: true })
          .eq('role', 'student')
          .eq('institute_id', parsedId.instituteId);
        if (instCountErr) {
          return res.status(500).json({ ok: false, error: 'Could not verify institute student seats.' });
        }
        if ((instStudents ?? 0) >= instStudentCap) {
          return res.status(409).json({
            ok: false,
            error: `All ${instStudentCap} purchased student seats for institute ${parsedId.instituteId} are in use.`,
          });
        }
      }
    }

    const email = accessIdToAuthEmail(parsedId.id);
    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { access_id: parsedId.id, role, display_name: displayName },
    });

    if (createErr || !created.user) {
      if (createErr && isAlreadyExistsError(createErr.message, createErr.status)) {
        return res.status(409).json({
          ok: false,
          error: `Account ${parsedId.id} already exists.`,
        });
      }
      const isUpstream = typeof createErr?.status === 'number' && createErr.status >= 500;
      return res.status(isUpstream ? 502 : 400).json({
        ok: false,
        error: sanitizeErrorMessage(createErr?.message, 'Could not create Auth user.'),
      });
    }

    const { error: profileErr } = await adminClient.from('profiles').insert({
      user_id: created.user.id,
      access_id: parsedId.id,
      role,
      institute_id: parsedId.instituteId,
      teacher_code: parsedId.teacherCode,
      student_code: parsedId.studentCode,
      assigned_teacher_id: parsedId.assignedTeacherId,
      student_seat_limit: studentSeatLimit,
      display_name: displayName,
      is_demo: false,
      updated_at: new Date().toISOString(),
    });

    if (profileErr) {
      // Roll back the Auth user so no orphaned auth.users row remains.
      await adminClient.auth.admin.deleteUser(created.user.id).catch(() => undefined);
      if (profileErr.code === '23505') {
        return res.status(409).json({
          ok: false,
          error: `Account ${parsedId.id} already exists.`,
        });
      }
      return res.status(500).json({
        ok: false,
        error: 'Could not create profile record. Auth account creation was rolled back.',
      });
    }

    return res.status(201).json({
      ok: true,
      userId: created.user.id,
      accessId: parsedId.id,
      role,
      instituteId: parsedId.instituteId,
      teacherCode: parsedId.teacherCode,
      ...(parsedId.studentCode ? { studentCode: parsedId.studentCode } : {}),
      ...(parsedId.assignedTeacherId ? { assignedTeacherId: parsedId.assignedTeacherId } : {}),
      ...(studentSeatLimit !== null ? { studentSeatLimit } : {}),
    });
  } catch {
    return res.status(500).json({ ok: false, error: 'Could not provision account.' });
  }
}
