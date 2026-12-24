import { normalizeAccessId } from './accessIds';

export const MAX_CRS_PER_TEACHER = 2;
const CR_STORAGE_KEY = 'langualab:cr-students:v1';

type CrMap = Record<string, string[]>;

function readCrMap(): CrMap {
  try {
    const raw = window.localStorage.getItem(CR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as CrMap;
  } catch {
    return {};
  }
}

function writeCrMap(map: CrMap): void {
  try {
    window.localStorage.setItem(CR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadTeacherCrIds(teacherId?: string): string[] {
  const normTeacher = normalizeAccessId(teacherId ?? '');
  if (!normTeacher) return [];
  const list = readCrMap()[normTeacher];
  if (!Array.isArray(list)) return [];
  return list.map((id) => normalizeAccessId(id)).filter(Boolean).slice(0, MAX_CRS_PER_TEACHER);
}

export function isStudentCr(teacherId: string | undefined, studentId: string | undefined): boolean {
  const normStudent = normalizeAccessId(studentId ?? '');
  if (!normStudent) return false;
  return loadTeacherCrIds(teacherId).includes(normStudent);
}

export function toggleTeacherCr(
  teacherId: string,
  studentId: string,
): { ok: true; crIds: string[]; isNowCr: boolean } | { ok: false; crIds: string[]; error: string } {
  const normTeacher = normalizeAccessId(teacherId);
  const normStudent = normalizeAccessId(studentId);
  if (!normTeacher || !normStudent) {
    return { ok: false, crIds: [], error: 'Invalid teacher or student ID.' };
  }
  const map = readCrMap();
  const current = (map[normTeacher] ?? []).map((id) => normalizeAccessId(id)).filter(Boolean);
  if (current.includes(normStudent)) {
    const next = current.filter((id) => id !== normStudent);
    map[normTeacher] = next;
    writeCrMap(map);
    return { ok: true, crIds: next, isNowCr: false };
  }
  if (current.length >= MAX_CRS_PER_TEACHER) {
    return {
      ok: false,
      crIds: current,
      error: `You can assign up to ${MAX_CRS_PER_TEACHER} Class Representatives (CR). Remove one first.`,
    };
  }
  const next = [...current, normStudent];
  map[normTeacher] = next;
  writeCrMap(map);
  return { ok: true, crIds: next, isNowCr: true };
}
