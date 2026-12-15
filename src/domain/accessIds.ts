import type { AccessCredential, AppRole } from '../types/domain';

export const DEMO_STUDENT_ID = 'STU-1001';
export const DEMO_TEACHER_ID = 'TCH-1001';

export const DEFAULT_ACCESS_IDS: readonly AccessCredential[] = [
  {
    id: DEMO_STUDENT_ID,
    role: 'student',
    label: 'Demo Student',
    defaultHandle: '@student',
    isDemo: true,
    createdAt: '2026-01-15T09:00:00.000Z',
  },
  {
    id: 'STU-1002',
    role: 'student',
    label: 'Student 1002',
    defaultHandle: '@stu1002',
    createdAt: '2026-01-15T09:01:00.000Z',
  },
  {
    id: 'STU-1003',
    role: 'student',
    label: 'Student 1003',
    defaultHandle: '@stu1003',
    createdAt: '2026-01-15T09:02:00.000Z',
  },
  {
    id: DEMO_TEACHER_ID,
    role: 'teacher',
    label: 'Demo Teacher',
    defaultHandle: '@teacher',
    isDemo: true,
    createdAt: '2026-01-15T09:00:00.000Z',
  },
  {
    id: 'TCH-1002',
    role: 'teacher',
    label: 'Teacher 1002',
    defaultHandle: '@tch1002',
    createdAt: '2026-01-15T09:01:00.000Z',
  },
];

export function normalizeAccessId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function resolveAccessCredential(
  accessIds: readonly AccessCredential[],
  rawId: string,
): AccessCredential | null {
  const normalized = normalizeAccessId(rawId);
  if (!normalized) return null;
  return accessIds.find((cred) => normalizeAccessId(cred.id) === normalized) ?? null;
}

export function generateNextAccessId(
  accessIds: readonly AccessCredential[],
  role: AppRole,
): string {
  const prefix = role === 'student' ? 'STU' : 'TCH';
  const existing = new Set(accessIds.map((c) => normalizeAccessId(c.id)));
  let num = 1001;
  while (existing.has(`${prefix}-${num}`)) {
    num += 1;
  }
  return `${prefix}-${num}`;
}

export function buildAccessCredential(
  accessIds: readonly AccessCredential[],
  role: AppRole,
  options?: { customId?: string; label?: string },
): { credential: AccessCredential } | { error: string } {
  const prefix = role === 'student' ? 'STU' : 'TCH';
  const rawCustom = options?.customId ? normalizeAccessId(options.customId) : '';
  const id = rawCustom || generateNextAccessId(accessIds, role);

  if (!/^[A-Z0-9-]{4,24}$/.test(id)) {
    return { error: 'ID must be 4 to 24 characters using letters, numbers, or hyphens.' };
  }
  if (!id.startsWith(`${prefix}-`)) {
    return {
      error: `${role === 'student' ? 'Student' : 'Teacher'} IDs must start with "${prefix}-" (for example, ${prefix}-1004).`,
    };
  }
  if (accessIds.some((c) => normalizeAccessId(c.id) === id)) {
    return { error: `ID "${id}" already exists. Choose a different ID.` };
  }

  const cleanLabel = options?.label?.trim() || `${role === 'student' ? 'Student' : 'Teacher'} ${id}`;
  const slug = id.toLowerCase().replace(/[^a-z0-9]/g, '');
  return {
    credential: {
      id,
      role,
      label: cleanLabel,
      defaultHandle: `@${slug}`,
      createdAt: new Date().toISOString(),
    },
  };
}
