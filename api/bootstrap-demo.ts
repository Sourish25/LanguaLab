import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

function accessIdToAuthEmail(accessId: string): string {
  const slug = accessId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  return `${slug}@auth.langualab.internal`;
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
    password: 'Admin#LanguaLab1',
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
    password: 'Teacher#00001',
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
    password: 'Teacher#00002',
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
    password: 'Student#00001',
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
    password: 'Student#00001',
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
    password: 'Student#00001',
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
    password: 'Student#00002',
    isDemo: false,
  },
];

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
    return res.status(503).json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.' });
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  await adminClient.from('institutes').upsert(
    {
      id: '00001',
      name: 'LanguaLab Flagship Institute',
      purchased_teacher_seats: 5,
      purchased_student_seats: 100,
    },
    { onConflict: 'id' },
  );

  // Idempotent: ONLY creates missing demo accounts. Never overwrites existing passwords.
  const { data: existingList } = await adminClient.auth.admin.listUsers({ perPage: 200 });
  const existingByEmail = new Map<string, string>();
  for (const user of existingList?.users ?? []) {
    if (user.email) {
      existingByEmail.set(user.email.toLowerCase(), user.id);
    }
  }

  let createdCount = 0;
  for (const spec of DEMO_ACCOUNTS) {
    const email = accessIdToAuthEmail(spec.id).toLowerCase();
    let userId = existingByEmail.get(email);
    if (!userId) {
      const { data: created, error } = await adminClient.auth.admin.createUser({
        email,
        password: spec.password,
        email_confirm: true,
        user_metadata: {
          access_id: spec.id,
          role: spec.role,
          display_name: spec.label,
        },
      });
      if (error || !created.user) {
        continue;
      }
      userId = created.user.id;
      createdCount += 1;
    }

    // Ensure profile row exists without overwriting customized display_name/avatar_url.
    await adminClient.from('profiles').upsert(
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
  }

  return res.status(200).json({ ok: true, createdCount });
}
