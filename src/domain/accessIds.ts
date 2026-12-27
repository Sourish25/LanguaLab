import type { AccessCredential, AppRole, InstituteRecord } from '../types/domain';

export const DEMO_ADMIN_ID = 'ADM-ECLSL-1';
// Strip offline demo passwords from cloud production bundles (Supabase Auth verifies live logins).
export const DEMO_ADMIN_PASSWORD =
  import.meta.env.PROD && import.meta.env.VITE_SUPABASE_URL ? '' : '123456';
export const DEFAULT_INSTITUTE_ID = '00001';
export const INDIVIDUAL_INSTITUTE_ID = '00000';
export const INDIVIDUAL_TEACHER_CODE = '0';
export const DEMO_TEACHER_ID = 'TCH-00001-1';
export const DEMO_STUDENT_ID = 'STU-00001-1-1';
export const DEMO_TEACHER_PASSWORD =
  import.meta.env.PROD && import.meta.env.VITE_SUPABASE_URL ? '' : '123456';
export const DEMO_STUDENT_PASSWORD =
  import.meta.env.PROD && import.meta.env.VITE_SUPABASE_URL ? '' : '123456';
const OFFLINE_TEACHER_2_PASSWORD =
  import.meta.env.PROD && import.meta.env.VITE_SUPABASE_URL ? '' : '123456';
const OFFLINE_STUDENT_2_PASSWORD =
  import.meta.env.PROD && import.meta.env.VITE_SUPABASE_URL ? '' : '123456';

export const DEFAULT_TEACHER_COUNT = 10;
export const DEFAULT_STUDENTS_PER_TEACHER = 100;
export const DEFAULT_INDIVIDUAL_STUDENT_COUNT = 100;

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function utf8ToBytes(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input);
  }
  const encoded = unescape(encodeURIComponent(input));
  const out = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    out[i] = encoded.charCodeAt(i);
  }
  return out;
}

export function sha256Hex(input: string): string {
  const bytes = utf8ToBytes(input);
  const bitLen = bytes.length * 8;
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLength - 8, highBits, false);
  view.setUint32(paddedLength - 4, lowBits, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return Array.from(h)
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

export function hashPassword(password: string, salt: string): string {
  const cleanSalt = salt.replace(/:/g, '').trim() || 'langualab';
  return `sha256:${cleanSalt}:${sha256Hex(`${cleanSalt}:${password}`)}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'sha256') return false;
  const [, salt, expectedHex] = parts;
  const actualHex = sha256Hex(`${salt}:${password}`);
  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i++) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

export function validatePasswordStrength(password: string): string | null {
  if (!password || password.trim().length === 0) {
    return 'Password cannot be empty or whitespace only.';
  }
  if (password.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  return null;
}

export function generateTemporaryPassword(length = 10): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
  const out: string[] = [];
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(length);
    crypto.getRandomValues(buf);
    for (let i = 0; i < length; i++) {
      out.push(charset[buf[i] % charset.length]);
    }
    return out.join('');
  }
  for (let i = 0; i < length; i++) {
    out.push(charset[Math.floor(Math.random() * charset.length)]);
  }
  return out.join('');
}

export interface ParsedAccessId {
  role: AppRole;
  id: string;
  instituteId: string;
  teacherCode: string;
  studentCode?: string;
  assignedTeacherId?: string;
}

export function normalizeAccessId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function normalizeInstituteCode(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (/^\d{1,5}$/.test(clean)) {
    return clean.padStart(5, '0');
  }
  return clean;
}

export function parseAccessId(rawId: string): ParsedAccessId | null {
  const id = normalizeAccessId(rawId);
  if (!id) return null;

  const adminMatch = /^ADM-([A-Z0-9]{2,12})-([A-Z0-9]{1,8})$/.exec(id);
  if (adminMatch) {
    const [, instituteId, teacherCode] = adminMatch;
    return {
      role: 'admin',
      id,
      instituteId,
      teacherCode,
    };
  }

  const teacherMatch = /^TCH-([A-Z0-9]{3,10})-([A-Z0-9]{1,8})$/.exec(id);
  if (teacherMatch) {
    const [, instituteId, teacherCode] = teacherMatch;
    return {
      role: 'teacher',
      id,
      instituteId,
      teacherCode,
    };
  }

  const studentMatch = /^STU-([A-Z0-9]{3,10})-([A-Z0-9]{1,8})-([A-Z0-9]{1,8})$/.exec(id);
  if (studentMatch) {
    const [, instituteId, teacherCode, studentCode] = studentMatch;
    const isIndividual =
      instituteId === INDIVIDUAL_INSTITUTE_ID && teacherCode === INDIVIDUAL_TEACHER_CODE;
    return {
      role: 'student',
      id,
      instituteId,
      teacherCode,
      studentCode,
      ...(isIndividual ? {} : { assignedTeacherId: `TCH-${instituteId}-${teacherCode}` }),
    };
  }

  return null;
}

export const DEFAULT_INSTITUTE_NAME = 'National Institute of Technology Srinagar';
export const LEGACY_DEFAULT_INSTITUTE_NAME = 'LanguaLab Flagship Institute';

export const DEFAULT_INSTITUTES: readonly InstituteRecord[] = [
  {
    id: DEFAULT_INSTITUTE_ID,
    name: DEFAULT_INSTITUTE_NAME,
    purchasedTeacherSeats: DEFAULT_TEACHER_COUNT,
    purchasedStudentSeats: DEFAULT_TEACHER_COUNT * DEFAULT_STUDENTS_PER_TEACHER,
    createdAt: '2026-01-15T09:00:00.000Z',
  },
];

function buildDefaultAccessIds(): AccessCredential[] {
  const createdAt = '2026-01-15T09:00:00.000Z';
  const records: AccessCredential[] = [
    {
      id: DEMO_ADMIN_ID,
      role: 'admin',
      instituteId: 'ECLSL',
      teacherCode: '1',
      label: 'Startup Admin',
      passwordHash: DEMO_ADMIN_PASSWORD ? hashPassword(DEMO_ADMIN_PASSWORD, DEMO_ADMIN_ID) : '',
      isDemo: true,
      createdAt: '2026-01-15T08:55:00.000Z',
    },
  ];

  // 10 classroom teachers: TCH-00001-1 through TCH-00001-10
  for (let t = 1; t <= DEFAULT_TEACHER_COUNT; t += 1) {
    const teacherId = `TCH-${DEFAULT_INSTITUTE_ID}-${t}`;
    const teacherPassword = t === 2 ? OFFLINE_TEACHER_2_PASSWORD : DEMO_TEACHER_PASSWORD;
    records.push({
      id: teacherId,
      role: 'teacher',
      instituteId: DEFAULT_INSTITUTE_ID,
      teacherCode: String(t),
      studentSeatLimit: DEFAULT_STUDENTS_PER_TEACHER,
      label: t === 1 ? 'Demo Teacher' : `Teacher ${DEFAULT_INSTITUTE_ID}-${t}`,
      passwordHash: teacherPassword ? hashPassword(teacherPassword, teacherId) : '',
      ...(t === 1 ? { isDemo: true } : {}),
      createdAt,
    });
  }

  // 100 classroom students allotted to each teacher (1000 total)
  for (let t = 1; t <= DEFAULT_TEACHER_COUNT; t += 1) {
    const teacherId = `TCH-${DEFAULT_INSTITUTE_ID}-${t}`;
    for (let s = 1; s <= DEFAULT_STUDENTS_PER_TEACHER; s += 1) {
      const studentId = `STU-${DEFAULT_INSTITUTE_ID}-${t}-${s}`;
      const studentPassword =
        t === 2 && s === 1 ? OFFLINE_STUDENT_2_PASSWORD : DEMO_STUDENT_PASSWORD;
      records.push({
        id: studentId,
        role: 'student',
        instituteId: DEFAULT_INSTITUTE_ID,
        teacherCode: String(t),
        studentCode: String(s),
        assignedTeacherId: teacherId,
        label: t === 1 && s === 1 ? 'Demo Student' : `Student ${t}-${s}`,
        passwordHash: studentPassword ? hashPassword(studentPassword, studentId) : '',
        ...(t === 1 && s === 1 ? { isDemo: true } : {}),
        createdAt,
      });
    }
  }

  // 100 individual students (STU-00000-0-1 through STU-00000-0-100) with no assigned teacher
  for (let n = 1; n <= DEFAULT_INDIVIDUAL_STUDENT_COUNT; n += 1) {
    const individualId = `STU-${INDIVIDUAL_INSTITUTE_ID}-${INDIVIDUAL_TEACHER_CODE}-${n}`;
    records.push({
      id: individualId,
      role: 'student',
      instituteId: INDIVIDUAL_INSTITUTE_ID,
      teacherCode: INDIVIDUAL_TEACHER_CODE,
      studentCode: String(n),
      label: `Individual Student ${n}`,
      passwordHash: DEMO_STUDENT_PASSWORD ? hashPassword(DEMO_STUDENT_PASSWORD, individualId) : '',
      createdAt,
    });
  }

  return records;
}

export const DEFAULT_ACCESS_IDS: readonly AccessCredential[] = buildDefaultAccessIds();

export function resolveAccessCredential(
  accessIds: readonly AccessCredential[],
  rawId: string,
): AccessCredential | null {
  const normalized = normalizeAccessId(rawId);
  if (!normalized) return null;
  return accessIds.find((cred) => normalizeAccessId(cred.id) === normalized) ?? null;
}

export function authenticateAccessCredential(
  accessIds: readonly AccessCredential[],
  rawId: string,
  password: string,
): { ok: true; credential: AccessCredential } | { ok: false; error: string } {
  const normalized = normalizeAccessId(rawId);
  if (!normalized) {
    return { ok: false, error: 'Enter your Access ID before signing in.' };
  }
  if (!password || password.length === 0) {
    return { ok: false, error: 'Enter your password before signing in.' };
  }

  const credential = resolveAccessCredential(accessIds, normalized);
  if (!credential) {
    return {
      ok: false,
      error: `Invalid ID or password. Teacher IDs follow TCH-INSTITUTE-TEACHER (e.g., TCH-00001-1) and Student IDs follow STU-INSTITUTE-TEACHER-STUDENT (e.g., STU-00001-1-1).`,
    };
  }

  if (!verifyPassword(password, credential.passwordHash)) {
    return {
      ok: false,
      error: 'Invalid ID or password. Verify your assigned credentials and try again.',
    };
  }

  return { ok: true, credential };
}

export function isIndividualStudentId(rawId?: string): boolean {
  const parsed = parseAccessId(rawId ?? '');
  return (
    parsed?.role === 'student' &&
    parsed.instituteId === INDIVIDUAL_INSTITUTE_ID &&
    parsed.teacherCode === INDIVIDUAL_TEACHER_CODE
  );
}

export function isIndividualStudentCredential(
  cred: Pick<AccessCredential, 'role' | 'id' | 'instituteId' | 'teacherCode' | 'assignedTeacherId'>,
): boolean {
  if (cred.role !== 'student') return false;
  if (isIndividualStudentId(cred.id)) return true;
  return (
    cred.instituteId === INDIVIDUAL_INSTITUTE_ID &&
    cred.teacherCode === INDIVIDUAL_TEACHER_CODE
  );
}

export function getIndividualStudents(
  accessIds: readonly AccessCredential[],
): AccessCredential[] {
  return accessIds.filter((cred) => isIndividualStudentCredential(cred));
}

export function generateNextIndividualStudentId(
  accessIds: readonly AccessCredential[],
): string {
  const existing = new Set(accessIds.map((c) => normalizeAccessId(c.id)));
  let num = 1;
  while (existing.has(`STU-${INDIVIDUAL_INSTITUTE_ID}-${INDIVIDUAL_TEACHER_CODE}-${num}`)) {
    num += 1;
  }
  return `STU-${INDIVIDUAL_INSTITUTE_ID}-${INDIVIDUAL_TEACHER_CODE}-${num}`;
}

export function getStudentsForTeacher(
  accessIds: readonly AccessCredential[],
  teacherId: string,
): AccessCredential[] {
  const parsedTeacher = parseAccessId(teacherId);
  if (!parsedTeacher || parsedTeacher.role !== 'teacher') return [];

  return accessIds.filter((cred) => {
    if (cred.role !== 'student') return false;
    if (isIndividualStudentCredential(cred)) return false;
    if (cred.assignedTeacherId && normalizeAccessId(cred.assignedTeacherId) === parsedTeacher.id) {
      return true;
    }
    const parsedStudent = parseAccessId(cred.id);
    return (
      parsedStudent?.instituteId === parsedTeacher.instituteId &&
      parsedStudent.teacherCode === parsedTeacher.teacherCode
    );
  });
}

export function getTeacherSeatUsage(
  accessIds: readonly AccessCredential[],
  teacherId: string,
): { used: number; limit: number; remaining: number } {
  const teacherCred = resolveAccessCredential(accessIds, teacherId);
  const assigned = getStudentsForTeacher(accessIds, teacherId);
  const limit = teacherCred?.studentSeatLimit ?? Math.max(25, assigned.length);
  return {
    used: assigned.length,
    limit,
    remaining: Math.max(0, limit - assigned.length),
  };
}

export function generateNextTeacherId(
  accessIds: readonly AccessCredential[],
  instituteId: string,
): string {
  const inst = normalizeInstituteCode(instituteId) || DEFAULT_INSTITUTE_ID;
  const existing = new Set(accessIds.map((c) => normalizeAccessId(c.id)));
  let num = 1;
  while (existing.has(`TCH-${inst}-${num}`)) {
    num += 1;
  }
  return `TCH-${inst}-${num}`;
}

export function generateNextStudentId(
  accessIds: readonly AccessCredential[],
  teacherId: string,
): string {
  const parsed = parseAccessId(teacherId);
  const inst = parsed?.instituteId ?? DEFAULT_INSTITUTE_ID;
  const tch = parsed?.teacherCode ?? '1';
  const existing = new Set(accessIds.map((c) => normalizeAccessId(c.id)));
  let num = 1;
  while (existing.has(`STU-${inst}-${tch}-${num}`)) {
    num += 1;
  }
  return `STU-${inst}-${tch}-${num}`;
}

export function generateNextAccessId(
  accessIds: readonly AccessCredential[],
  role: AppRole,
  options?: { instituteId?: string; teacherId?: string },
): string {
  if (role === 'teacher') {
    return generateNextTeacherId(accessIds, options?.instituteId ?? DEFAULT_INSTITUTE_ID);
  }
  return generateNextStudentId(accessIds, options?.teacherId ?? DEMO_TEACHER_ID);
}

export function buildAccessCredential(
  accessIds: readonly AccessCredential[],
  role: AppRole,
  options?: {
    customId?: string;
    label?: string;
    password?: string;
    instituteId?: string;
    teacherId?: string;
    studentSeatLimit?: number;
  },
): { credential: AccessCredential; plainPassword: string } | { error: string } {
  const rawCustom = options?.customId ? normalizeAccessId(options.customId) : '';
  const targetTeacherId = options?.teacherId
    ? normalizeAccessId(options.teacherId)
    : DEMO_TEACHER_ID;
  const parsedTeacher = parseAccessId(targetTeacherId);
  const targetInst = options?.instituteId
    ? normalizeInstituteCode(options.instituteId)
    : parsedTeacher?.instituteId ?? DEFAULT_INSTITUTE_ID;

  const id =
    rawCustom ||
    generateNextAccessId(accessIds, role, {
      instituteId: targetInst,
      teacherId: targetTeacherId,
    });

  const parsed = parseAccessId(id);
  if (!parsed || parsed.role !== role) {
    return {
      error:
        role === 'teacher'
          ? 'Teacher IDs must follow TCH-INSTITUTE-TEACHER (for example, TCH-00001-1).'
          : `Student IDs must follow STU-INSTITUTE-TEACHER-STUDENT (for example, STU-${targetInst}-${parsedTeacher?.teacherCode ?? '1'}-1).`,
    };
  }

  if (role === 'teacher' && options?.instituteId) {
    if (parsed.instituteId !== targetInst) {
      return {
        error: `Teacher ID "${id}" must belong to institute ${targetInst} (prefix TCH-${targetInst}-...).`,
      };
    }
  }

  if (role === 'student' && parsedTeacher && parsedTeacher.role === 'teacher') {
    if (
      parsed.instituteId !== parsedTeacher.instituteId ||
      parsed.teacherCode !== parsedTeacher.teacherCode
    ) {
      return {
        error: `Student ID "${id}" must belong to teacher ${parsedTeacher.id} (prefix STU-${parsedTeacher.instituteId}-${parsedTeacher.teacherCode}-...).`,
      };
    }
    const seats = getTeacherSeatUsage(accessIds, parsedTeacher.id);
    if (seats.remaining <= 0) {
      return {
        error: `All ${seats.limit} purchased Student ID seats assigned to ${parsedTeacher.id} are in use. Provision additional seats or revoke an unused ID.`,
      };
    }
  }

  if (accessIds.some((c) => normalizeAccessId(c.id) === id)) {
    return { error: `ID "${id}" already exists. Choose a different ID.` };
  }

  const plainPassword =
    options?.password && options.password.length > 0
      ? options.password
      : generateTemporaryPassword(10);
  const pwError = validatePasswordStrength(plainPassword);
  if (pwError) {
    return { error: pwError };
  }

  const cleanLabel =
    options?.label?.trim() ||
    (role === 'teacher'
      ? `Teacher ${parsed.instituteId}-${parsed.teacherCode}`
      : `Student ${parsed.teacherCode}-${parsed.studentCode}`);

  const credential: AccessCredential = {
    id,
    role,
    instituteId: parsed.instituteId,
    teacherCode: parsed.teacherCode,
    ...(parsed.studentCode ? { studentCode: parsed.studentCode } : {}),
    ...(parsed.assignedTeacherId ? { assignedTeacherId: parsed.assignedTeacherId } : {}),
    ...(role === 'teacher' ? { studentSeatLimit: options?.studentSeatLimit ?? 25 } : {}),
    label: cleanLabel,
    passwordHash: hashPassword(plainPassword, id),
    createdAt: new Date().toISOString(),
  };

  return { credential, plainPassword };
}

export interface ProvisionedAccountReceipt {
  id: string;
  role: AppRole;
  label: string;
  password: string;
  assignedTeacherId?: string;
}

export interface ProvisionInstituteInput {
  instituteId: string;
  instituteName: string;
  teacherCount: number;
  studentsPerTeacher: number;
  teacherPassword?: string;
  studentPassword?: string;
}

export function provisionInstituteAccounts(
  existingAccessIds: readonly AccessCredential[],
  existingInstitutes: readonly InstituteRecord[],
  input: ProvisionInstituteInput,
):
  | {
      accessIds: AccessCredential[];
      institutes: InstituteRecord[];
      receipts: ProvisionedAccountReceipt[];
      institute: InstituteRecord;
    }
  | { error: string } {
  const instCode = normalizeInstituteCode(input.instituteId);
  if (!/^[A-Z0-9]{3,10}$/.test(instCode)) {
    return { error: 'Institute Code must be 3 to 10 letters or numbers (for example, 00001).' };
  }
  const cleanName = input.instituteName.trim();
  if (cleanName.length < 2) {
    return { error: 'Enter an institution or organization name (at least 2 characters).' };
  }
  if (!Number.isInteger(input.teacherCount) || input.teacherCount < 1 || input.teacherCount > 20) {
    return { error: 'Number of Teacher IDs must be between 1 and 20.' };
  }
  if (
    !Number.isInteger(input.studentsPerTeacher) ||
    input.studentsPerTeacher < 1 ||
    input.studentsPerTeacher > 50
  ) {
    return { error: 'Student IDs per Teacher must be between 1 and 50.' };
  }

  if (input.teacherPassword) {
    const err = validatePasswordStrength(input.teacherPassword);
    if (err) return { error: `Teacher password: ${err}` };
  }
  if (input.studentPassword) {
    const err = validatePasswordStrength(input.studentPassword);
    if (err) return { error: `Student password: ${err}` };
  }

  const existingInst = existingInstitutes.find((inst) => inst.id === instCode);
  if (existingInst && existingInst.name.trim().toLowerCase() !== cleanName.toLowerCase()) {
    return {
      error: `Institute code "${instCode}" is already registered to "${existingInst.name}". Use a different institute code or enter the matching institution name to add seats.`,
    };
  }

  let workingAccessIds = [...existingAccessIds];
  const receipts: ProvisionedAccountReceipt[] = [];

  for (let t = 0; t < input.teacherCount; t++) {
    const builtTeacher = buildAccessCredential(workingAccessIds, 'teacher', {
      instituteId: instCode,
      password: input.teacherPassword || undefined,
      studentSeatLimit: Math.max(input.studentsPerTeacher, 10),
    });
    if ('error' in builtTeacher) {
      return { error: builtTeacher.error };
    }
    workingAccessIds = [...workingAccessIds, builtTeacher.credential];
    receipts.push({
      id: builtTeacher.credential.id,
      role: 'teacher',
      label: builtTeacher.credential.label,
      password: builtTeacher.plainPassword,
    });

    for (let s = 0; s < input.studentsPerTeacher; s++) {
      const builtStudent = buildAccessCredential(workingAccessIds, 'student', {
        instituteId: instCode,
        teacherId: builtTeacher.credential.id,
        password: input.studentPassword || undefined,
      });
      if ('error' in builtStudent) {
        return { error: builtStudent.error };
      }
      workingAccessIds = [...workingAccessIds, builtStudent.credential];
      receipts.push({
        id: builtStudent.credential.id,
        role: 'student',
        label: builtStudent.credential.label,
        password: builtStudent.plainPassword,
        assignedTeacherId: builtTeacher.credential.id,
      });
    }
  }

  const totalAddedStudents = input.teacherCount * input.studentsPerTeacher;
  const updatedInstitute: InstituteRecord = existingInst
    ? {
        ...existingInst,
        name: cleanName,
        purchasedTeacherSeats: existingInst.purchasedTeacherSeats + input.teacherCount,
        purchasedStudentSeats: existingInst.purchasedStudentSeats + totalAddedStudents,
      }
    : {
        id: instCode,
        name: cleanName,
        purchasedTeacherSeats: input.teacherCount,
        purchasedStudentSeats: totalAddedStudents,
        createdAt: new Date().toISOString(),
      };

  const nextInstitutes = existingInst
    ? existingInstitutes.map((inst) => (inst.id === instCode ? updatedInstitute : inst))
    : [...existingInstitutes, updatedInstitute];

  return {
    accessIds: workingAccessIds,
    institutes: nextInstitutes,
    receipts,
    institute: updatedInstitute,
  };
}

export interface RegisterInstituteInput {
  instituteId: string;
  instituteName: string;
  purchasedTeacherSeats: number;
  purchasedStudentSeats: number;
}

export function registerInstituteRecord(
  existingInstitutes: readonly InstituteRecord[],
  input: RegisterInstituteInput,
): { institutes: InstituteRecord[]; institute: InstituteRecord } | { error: string } {
  const instCode = normalizeInstituteCode(input.instituteId);
  if (!/^[A-Z0-9]{3,10}$/.test(instCode)) {
    return { error: 'Institute Code must be 3 to 10 letters or numbers (for example, 00002).' };
  }
  const cleanName = input.instituteName.trim();
  if (cleanName.length < 2) {
    return { error: 'Enter an institution or organization name (at least 2 characters).' };
  }
  if (!Number.isInteger(input.purchasedTeacherSeats) || input.purchasedTeacherSeats < 1 || input.purchasedTeacherSeats > 200) {
    return { error: 'Purchased teacher seats must be between 1 and 200.' };
  }
  if (!Number.isInteger(input.purchasedStudentSeats) || input.purchasedStudentSeats < 1 || input.purchasedStudentSeats > 5000) {
    return { error: 'Purchased student seats must be between 1 and 5000.' };
  }
  if (existingInstitutes.some((inst) => inst.id === instCode)) {
    return { error: `Institute code "${instCode}" is already registered.` };
  }

  const institute: InstituteRecord = {
    id: instCode,
    name: cleanName,
    purchasedTeacherSeats: input.purchasedTeacherSeats,
    purchasedStudentSeats: input.purchasedStudentSeats,
    createdAt: new Date().toISOString(),
  };

  return {
    institutes: [...existingInstitutes, institute],
    institute,
  };
}

export interface IssueTeacherInput {
  instituteId: string;
  customId?: string;
  label?: string;
  password?: string;
  studentSeatLimit?: number;
}

export function issueTeacherAccount(
  existingAccessIds: readonly AccessCredential[],
  existingInstitutes: readonly InstituteRecord[],
  input: IssueTeacherInput,
):
  | {
      accessIds: AccessCredential[];
      institutes: InstituteRecord[];
      receipt: ProvisionedAccountReceipt;
    }
  | { error: string } {
  const instCode = normalizeInstituteCode(input.instituteId);
  const institute = existingInstitutes.find((inst) => inst.id === instCode);
  if (!institute) {
    return { error: `Institute "${instCode}" is not registered. Register the institute first.` };
  }

  const seatLimit = input.studentSeatLimit ?? 25;
  if (!Number.isInteger(seatLimit) || seatLimit < 1 || seatLimit > 500) {
    return { error: 'Student seat quota must be between 1 and 500.' };
  }

  const built = buildAccessCredential(existingAccessIds, 'teacher', {
    instituteId: instCode,
    customId: input.customId,
    label: input.label,
    password: input.password,
    studentSeatLimit: seatLimit,
  });
  if ('error' in built) {
    return built;
  }

  const nextTeachersInInst =
    existingAccessIds.filter((c) => c.role === 'teacher' && c.instituteId === instCode).length + 1;
  const nextInstitutes = existingInstitutes.map((inst) =>
    inst.id === instCode
      ? {
          ...inst,
          purchasedTeacherSeats: Math.max(inst.purchasedTeacherSeats, nextTeachersInInst),
        }
      : inst,
  );

  return {
    accessIds: [...existingAccessIds, built.credential],
    institutes: nextInstitutes,
    receipt: {
      id: built.credential.id,
      role: 'teacher',
      label: built.credential.label,
      password: built.plainPassword,
    },
  };
}

export interface AllocateStudentsInput {
  teacherId: string;
  count: number;
  studentPassword?: string;
  labelPrefix?: string;
}

export function allocateStudentsToTeacher(
  existingAccessIds: readonly AccessCredential[],
  existingInstitutes: readonly InstituteRecord[],
  input: AllocateStudentsInput,
):
  | {
      accessIds: AccessCredential[];
      institutes: InstituteRecord[];
      receipts: ProvisionedAccountReceipt[];
    }
  | { error: string } {
  const normTeacherId = normalizeAccessId(input.teacherId);
  const teacherCred = resolveAccessCredential(existingAccessIds, normTeacherId);
  if (!teacherCred || teacherCred.role !== 'teacher') {
    return { error: `Teacher ID "${normTeacherId || input.teacherId}" was not found.` };
  }
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > 50) {
    return { error: 'Number of student seats to allocate must be between 1 and 50.' };
  }
  if (input.studentPassword) {
    const pwErr = validatePasswordStrength(input.studentPassword);
    if (pwErr) return { error: pwErr };
  }

  const existingAssigned = getStudentsForTeacher(existingAccessIds, teacherCred.id).length;
  const nextSeatLimit = Math.max(teacherCred.studentSeatLimit ?? 25, existingAssigned + input.count);

  let workingAccessIds = existingAccessIds.map((c) =>
    normalizeAccessId(c.id) === teacherCred.id
      ? { ...c, studentSeatLimit: nextSeatLimit }
      : c,
  );

  const receipts: ProvisionedAccountReceipt[] = [];
  const prefix = input.labelPrefix?.trim();

  for (let i = 0; i < input.count; i++) {
    const nextId = generateNextStudentId(workingAccessIds, teacherCred.id);
    const parsed = parseAccessId(nextId);
    const label = prefix
      ? `${prefix} ${parsed?.studentCode ?? i + 1}`
      : `Student ${teacherCred.teacherCode}-${parsed?.studentCode ?? i + 1}`;
    const built = buildAccessCredential(workingAccessIds, 'student', {
      instituteId: teacherCred.instituteId,
      teacherId: teacherCred.id,
      customId: nextId,
      label,
      password: input.studentPassword || undefined,
    });
    if ('error' in built) {
      return { error: built.error };
    }
    workingAccessIds = [...workingAccessIds, built.credential];
    receipts.push({
      id: built.credential.id,
      role: 'student',
      label: built.credential.label,
      password: built.plainPassword,
      assignedTeacherId: teacherCred.id,
    });
  }

  const totalStudentsInInst = workingAccessIds.filter(
    (c) => c.role === 'student' && c.instituteId === teacherCred.instituteId,
  ).length;
  const nextInstitutes = existingInstitutes.map((inst) =>
    inst.id === teacherCred.instituteId
      ? {
          ...inst,
          purchasedStudentSeats: Math.max(inst.purchasedStudentSeats, totalStudentsInInst),
        }
      : inst,
  );

  return {
    accessIds: workingAccessIds,
    institutes: nextInstitutes,
    receipts,
  };
}

export interface AllocateIndividualStudentsInput {
  count: number;
  studentPassword?: string;
  labelPrefix?: string;
}

export function allocateIndividualStudents(
  existingAccessIds: readonly AccessCredential[],
  input: AllocateIndividualStudentsInput,
): { accessIds: AccessCredential[]; receipts: ProvisionedAccountReceipt[] } | { error: string } {
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > 50) {
    return { error: 'Number of individual student IDs must be between 1 and 50.' };
  }
  if (input.studentPassword) {
    const pwErr = validatePasswordStrength(input.studentPassword);
    if (pwErr) return { error: pwErr };
  }

  let workingAccessIds = [...existingAccessIds];
  const receipts: ProvisionedAccountReceipt[] = [];
  const prefix = input.labelPrefix?.trim();

  for (let i = 0; i < input.count; i++) {
    const nextId = generateNextIndividualStudentId(workingAccessIds);
    const parsed = parseAccessId(nextId);
    const studentNum = parsed?.studentCode ?? String(i + 1);
    const label = prefix ? `${prefix} ${studentNum}` : `Individual Learner ${studentNum}`;
    const plainPassword =
      input.studentPassword && input.studentPassword.length > 0
        ? input.studentPassword
        : generateTemporaryPassword(10);
    const credential: AccessCredential = {
      id: nextId,
      role: 'student',
      instituteId: INDIVIDUAL_INSTITUTE_ID,
      teacherCode: INDIVIDUAL_TEACHER_CODE,
      studentCode: studentNum,
      label,
      passwordHash: hashPassword(plainPassword, nextId),
      createdAt: new Date().toISOString(),
    };
    workingAccessIds = [...workingAccessIds, credential];
    receipts.push({
      id: credential.id,
      role: 'student',
      label: credential.label,
      password: plainPassword,
    });
  }

  return {
    accessIds: workingAccessIds,
    receipts,
  };
}
