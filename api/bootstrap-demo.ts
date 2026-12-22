import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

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

function isAlreadyExistsError(message: string, status?: number): boolean {
  if (status === 422 || status === 409) {
    return /already|exist|duplicate|registered/i.test(message) || status === 422;
  }
  return /already.*registered|already.*exists|duplicate/i.test(message);
}

interface DemoSeedSpec {
  id: string;
  role: 'admin' | 'teacher' | 'student';
  instituteId: string;
  teacherCode: string;
  studentCode: string | null;
  assignedTeacherId: string | null;
  studentSeatLimit: number | null;
  label: string;
  password: string;
  isDemo: boolean;
}

const IS_PROD_CLOUD = process.env.VERCEL_ENV === 'production';
const RATE_LIMIT_WINDOW_MS = 60000;
const RATE_LIMIT_MAX_REQUESTS = 15;
const MAX_RATE_BUCKETS = 500;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(key: string, now = Date.now()): boolean {
  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    for (const [bucketKey, timestamps] of rateBuckets) {
      const fresh = timestamps.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) {
        rateBuckets.delete(bucketKey);
      } else {
        rateBuckets.set(bucketKey, fresh);
      }
    }
  }
  const active = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (active.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateBuckets.set(key, active);
    return true;
  }
  active.push(now);
  rateBuckets.set(key, active);
  return false;
}

function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return 'unknown';
}

function resolveDemoPassword(role: DemoSeedSpec['role'], id: string): string {
  if (role === 'admin') {
    const fromEnv = (process.env.DEMO_ADMIN_PASSWORD ?? '').trim();
    if (fromEnv) return fromEnv;
    // Never recreate a missing production admin account from a hardcoded source password.
    return IS_PROD_CLOUD ? '' : 'Admin#LanguaLab1';
  }
  if (id === 'TCH-00001-2') {
    return (process.env.DEMO_TEACHER_2_PASSWORD ?? '').trim() || (IS_PROD_CLOUD ? '' : 'Teacher#00002');
  }
  if (role === 'teacher') {
    return (process.env.DEMO_TEACHER_PASSWORD ?? '').trim() || (IS_PROD_CLOUD ? '' : 'Teacher#00001');
  }
  if (id === 'STU-00001-2-1') {
    return (process.env.DEMO_STUDENT_2_PASSWORD ?? '').trim() || (IS_PROD_CLOUD ? '' : 'Student#00002');
  }
  return (process.env.DEMO_STUDENT_PASSWORD ?? '').trim() || (IS_PROD_CLOUD ? '' : 'Student#00001');
}

const DEMO_ACCOUNTS: readonly DemoSeedSpec[] = [
  {
    id: 'ADM-LANGUALAB-1',
    role: 'admin',
    instituteId: '00001',
    teacherCode: '1',
    studentCode: null,
    assignedTeacherId: null,
    studentSeatLimit: null,
    label: 'Startup Admin',
    password: resolveDemoPassword('admin', 'ADM-LANGUALAB-1'),
    isDemo: true,
  },
  {
    id: 'TCH-00001-1',
    role: 'teacher',
    instituteId: '00001',
    teacherCode: '1',
    studentCode: null,
    assignedTeacherId: null,
    studentSeatLimit: 25,
    label: 'Demo Teacher',
    password: resolveDemoPassword('teacher', 'TCH-00001-1'),
    isDemo: true,
  },
  {
    id: 'TCH-00001-2',
    role: 'teacher',
    instituteId: '00001',
    teacherCode: '2',
    studentCode: null,
    assignedTeacherId: null,
    studentSeatLimit: 25,
    label: 'Teacher 00001-2',
    password: resolveDemoPassword('teacher', 'TCH-00001-2'),
    isDemo: false,
  },
  {
    id: 'STU-00001-1-1',
    role: 'student',
    instituteId: '00001',
    teacherCode: '1',
    studentCode: '1',
    assignedTeacherId: 'TCH-00001-1',
    studentSeatLimit: null,
    label: 'Demo Student',
    password: resolveDemoPassword('student', 'STU-00001-1-1'),
    isDemo: true,
  },
  {
    id: 'STU-00001-1-2',
    role: 'student',
    instituteId: '00001',
    teacherCode: '1',
    studentCode: '2',
    assignedTeacherId: 'TCH-00001-1',
    studentSeatLimit: null,
    label: 'Student 1-2',
    password: resolveDemoPassword('student', 'STU-00001-1-2'),
    isDemo: false,
  },
  {
    id: 'STU-00001-1-3',
    role: 'student',
    instituteId: '00001',
    teacherCode: '1',
    studentCode: '3',
    assignedTeacherId: 'TCH-00001-1',
    studentSeatLimit: null,
    label: 'Student 1-3',
    password: resolveDemoPassword('student', 'STU-00001-1-3'),
    isDemo: false,
  },
  {
    id: 'STU-00001-2-1',
    role: 'student',
    instituteId: '00001',
    teacherCode: '2',
    studentCode: '1',
    assignedTeacherId: 'TCH-00001-2',
    studentSeatLimit: null,
    label: 'Student 2-1',
    password: resolveDemoPassword('student', 'STU-00001-2-1'),
    isDemo: false,
  },
];

const DEMO_IDS = DEMO_ACCOUNTS.map((spec) => spec.id);
const LIST_USERS_PER_PAGE = 200;
const MAX_LIST_PAGES = 25;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  if (process.env.DISABLE_DEMO_BOOTSTRAP === 'true') {
    return res.status(403).json({ ok: false, error: 'Demo bootstrap is disabled.' });
  }

  if (isRateLimited(`ip:${getClientIp(req)}`)) {
    return res.status(429).json({ ok: false, error: 'Too many bootstrap attempts. Wait a minute and retry.' });
  }

  const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({
      ok: false,
      error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.',
    });
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Fast path: check all 7 demo profiles in a single query.
    // Never overwrites customized profiles, institutes, or changed passwords.
    const { data: existingProfiles, error: profilesErr } = await adminClient
      .from('profiles')
      .select('access_id')
      .in('access_id', DEMO_IDS);

    if (profilesErr) {
      return res.status(500).json({ ok: false, error: 'Could not verify demo account profiles.' });
    }

    const existingAccessIds = new Set<string>();
    for (const row of existingProfiles ?? []) {
      if (typeof row.access_id === 'string') {
        existingAccessIds.add(normalizeAccessId(row.access_id));
      }
    }

    const missingSpecs = DEMO_ACCOUNTS.filter((spec) => !existingAccessIds.has(normalizeAccessId(spec.id)));
    if (missingSpecs.length === 0) {
      return res.status(200).json({ ok: true, createdCount: 0, alreadyReady: true });
    }

    // Respect explicit accessIds tombstones in workspace_snapshots so revoked non-demo
    // seeded accounts (TCH-00001-2, STU-00001-1-2, etc.) are never resurrected.
    const tombstonedAccessIds = new Set<string>();
    const hasMissingNonDemo = missingSpecs.some((spec) => !spec.isDemo);
    if (hasMissingNonDemo) {
      const { data: snapRow } = await adminClient
        .from('workspace_snapshots')
        .select('state_json')
        .eq('institute_id', '00001')
        .maybeSingle();
      const rawJson = snapRow?.state_json as
        | { meta?: { tombstones?: { accessIds?: unknown } } }
        | null
        | undefined;
      const tombList = rawJson?.meta?.tombstones?.accessIds;
      if (Array.isArray(tombList)) {
        for (const id of tombList) {
          if (typeof id === 'string') {
            tombstonedAccessIds.add(normalizeAccessId(id));
          }
        }
      }
    }

    const specsToEnsure = missingSpecs.filter(
      (spec) => spec.isDemo || !tombstonedAccessIds.has(normalizeAccessId(spec.id)),
    );
    if (specsToEnsure.length === 0) {
      return res.status(200).json({ ok: true, createdCount: 0, alreadyReady: true });
    }

    const creatableSpecs = specsToEnsure.filter((spec) => spec.password.length >= 6);
    if (creatableSpecs.length === 0) {
      return res.status(503).json({
        ok: false,
        error: 'Demo bootstrap passwords are not configured in server environment variables.',
      });
    }

    // Ensure flagship institute exists without overwriting customized name or seat counts.
    const { error: instErr } = await adminClient.from('institutes').upsert(
      {
        id: '00001',
        name: 'LanguaLab Flagship Institute',
        purchased_teacher_seats: 5,
        purchased_student_seats: 100,
      },
      { onConflict: 'id', ignoreDuplicates: true },
    );

    if (instErr) {
      return res.status(500).json({ ok: false, error: 'Could not initialize default institute.' });
    }

    // Paginate Auth users only for missing profiles, stopping early once all targets are located.
    const neededEmails = new Set(creatableSpecs.map((spec) => accessIdToAuthEmail(spec.id).toLowerCase()));
    const existingByEmail = new Map<string, string>();

    for (let page = 1; page <= MAX_LIST_PAGES && existingByEmail.size < neededEmails.size; page += 1) {
      const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({
        page,
        perPage: LIST_USERS_PER_PAGE,
      });

      if (listErr) {
        return res.status(502).json({ ok: false, error: 'Could not verify existing Auth accounts.' });
      }

      const users = listData?.users ?? [];
      for (const user of users) {
        const email = user.email?.toLowerCase();
        if (email && neededEmails.has(email)) {
          existingByEmail.set(email, user.id);
        }
      }

      if (users.length < LIST_USERS_PER_PAGE) {
        break;
      }
    }

    let createdCount = 0;
    let repairedCount = 0;
    let failedCount = 0;

    for (const spec of creatableSpecs) {
      const email = accessIdToAuthEmail(spec.id).toLowerCase();
      let userId = existingByEmail.get(email);
      let newlyCreated = false;

      if (!userId) {
        const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
          email,
          password: spec.password,
          email_confirm: true,
          user_metadata: {
            access_id: spec.id,
            role: spec.role,
            display_name: spec.label,
          },
        });

        if (createErr || !created.user) {
          if (createErr && !isAlreadyExistsError(createErr.message, createErr.status)) {
            failedCount += 1;
          }
          continue;
        }

        userId = created.user.id;
        newlyCreated = true;
      }

      // Insert missing profile without overwriting customized display_name/avatar_url.
      const { error: upsertErr } = await adminClient.from('profiles').upsert(
        {
          user_id: userId,
          access_id: spec.id,
          role: spec.role,
          institute_id: spec.instituteId,
          teacher_code: spec.teacherCode,
          student_code: spec.studentCode,
          assigned_teacher_id: spec.assignedTeacherId,
          student_seat_limit: spec.studentSeatLimit,
          display_name: spec.label,
          is_demo: spec.isDemo,
        },
        { onConflict: 'access_id', ignoreDuplicates: true },
      );

      if (upsertErr) {
        if (newlyCreated) {
          await adminClient.auth.admin.deleteUser(userId).catch(() => undefined);
        }
        failedCount += 1;
        continue;
      }

      if (newlyCreated) {
        createdCount += 1;
      } else {
        repairedCount += 1;
      }
    }

    if (createdCount === 0 && repairedCount === 0 && failedCount > 0) {
      return res.status(502).json({ ok: false, error: 'Could not seed missing demo accounts.' });
    }

    return res.status(200).json({
      ok: true,
      createdCount,
      ...(repairedCount > 0 ? { repairedCount } : {}),
    });
  } catch {
    return res.status(500).json({ ok: false, error: 'Could not bootstrap demo accounts.' });
  }
}
