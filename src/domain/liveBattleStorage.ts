import { normalizeAccessId } from './accessIds';
import type {
  LanguaLabState,
  LiveArenaSection,
  LiveArenaSessionRecord,
  LiveBattleRecord,
} from '../types/domain';

export const LOCAL_LIVE_BATTLE_HISTORY_KEY = 'langualab:live-battle:history:v1';
export const LOCAL_LIVE_ARENA_SESSIONS_KEY = 'langualab:live-arena:history:v1';
export const TIME_ONLY_RECORD_PREFIX = 'time:';

export function isTimeOnlyArenaRecord(rec: LiveArenaSessionRecord): boolean {
  return typeof rec.id === 'string' && rec.id.startsWith(TIME_ONLY_RECORD_PREFIX);
}

export function makeTimeOnlyArenaId(studentId: string, section: LiveArenaSection): string {
  const norm = normalizeAccessId(studentId) || 'UNKNOWN';
  return `${TIME_ONLY_RECORD_PREFIX}${norm}:${section}`;
}

export function buildTimeOnlyRecord(
  studentId: string,
  section: LiveArenaSection,
  durationMs: number,
  completedAt: string,
): LiveArenaSessionRecord {
  const norm = normalizeAccessId(studentId) || 'UNKNOWN';
  return {
    id: makeTimeOnlyArenaId(norm, section),
    section,
    title: '',
    detailLabel: '',
    studentId: norm,
    studentName: '',
    opponentName: '',
    opponentIsLivePeer: false,
    durationMs: Math.max(0, Math.round(durationMs)),
    turnsCompleted: 0,
    completed: true,
    completedAt,
  };
}

export function loadLocalLiveBattleHistory(): LiveBattleRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_LIVE_BATTLE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LiveBattleRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalLiveBattleHistory(records: LiveBattleRecord[]): void {
  try {
    window.localStorage.setItem(
      LOCAL_LIVE_BATTLE_HISTORY_KEY,
      JSON.stringify(records.slice(0, 100)),
    );
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadLocalLiveArenaSessions(): LiveArenaSessionRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_LIVE_ARENA_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as LiveArenaSessionRecord[]).filter((r) => !isTimeOnlyArenaRecord(r));
  } catch {
    return [];
  }
}

export function saveLocalLiveArenaSessions(records: LiveArenaSessionRecord[]): void {
  try {
    const fullOnly = records.filter((r) => !isTimeOnlyArenaRecord(r)).slice(0, 200);
    window.localStorage.setItem(LOCAL_LIVE_ARENA_SESSIONS_KEY, JSON.stringify(fullOnly));
  } catch {
    // Ignore storage quota errors.
  }
}

/**
 * Produces minimal, privacy-safe time-only records for cloud sync so teachers
 * only receive total time spent per student in Duel, Role Play, and Debate.
 * Scores, answers, transcripts, motions, room codes, and opponent names stay
 * strictly in browser localStorage.
 */
export function extractTimeOnlyArenaRecords(state: LanguaLabState): LiveArenaSessionRecord[] {
  const existingTimeMs = new Map<string, { studentId: string; section: LiveArenaSection; ms: number; latestAt: string }>();
  const summedFullMs = new Map<string, { studentId: string; section: LiveArenaSection; ms: number; latestAt: string }>();

  const bump = (
    target: Map<string, { studentId: string; section: LiveArenaSection; ms: number; latestAt: string }>,
    rawStudentId: string | undefined,
    section: LiveArenaSection,
    durationMs: number,
    completedAt: string,
    mode: 'max' | 'sum',
  ) => {
    const sid = normalizeAccessId(rawStudentId ?? '');
    if (!sid) return;
    const key = `${sid}:${section}`;
    const safeMs = Math.max(0, Math.round(Number.isFinite(durationMs) ? durationMs : 0));
    const prev = target.get(key);
    const prevAt = prev ? Date.parse(prev.latestAt) || 0 : 0;
    const nextAt = Date.parse(completedAt) || 0;
    const latestAt = nextAt >= prevAt ? completedAt : prev!.latestAt;
    target.set(key, {
      studentId: sid,
      section,
      ms: prev ? (mode === 'max' ? Math.max(prev.ms, safeMs) : prev.ms + safeMs) : safeMs,
      latestAt,
    });
  };

  for (const battle of state.liveBattleHistory ?? []) {
    bump(summedFullMs, battle.studentId, 'duel', battle.playerTotalMs, battle.completedAt, 'sum');
  }

  for (const session of state.liveArenaSessions ?? []) {
    if (isTimeOnlyArenaRecord(session)) {
      bump(existingTimeMs, session.studentId, session.section, session.durationMs, session.completedAt, 'max');
    } else {
      bump(summedFullMs, session.studentId, session.section, session.durationMs, session.completedAt, 'sum');
    }
  }

  const allKeys = new Set<string>([...existingTimeMs.keys(), ...summedFullMs.keys()]);
  const out: LiveArenaSessionRecord[] = [];

  for (const key of allKeys) {
    const t = existingTimeMs.get(key);
    const s = summedFullMs.get(key);
    const studentId = t?.studentId ?? s?.studentId ?? '';
    const section = t?.section ?? s?.section ?? 'duel';
    const ms = Math.max(t?.ms ?? 0, s?.ms ?? 0);
    const tAt = t ? Date.parse(t.latestAt) || 0 : 0;
    const sAt = s ? Date.parse(s.latestAt) || 0 : 0;
    const latestAt = (tAt >= sAt ? t?.latestAt : s?.latestAt) || new Date().toISOString();
    if (!studentId || ms <= 0) continue;
    out.push(buildTimeOnlyRecord(studentId, section, ms, latestAt));
  }

  return out.sort((a, b) => (Date.parse(b.completedAt) || 0) - (Date.parse(a.completedAt) || 0));
}

/**
 * Returns a copy of state safe to push to Supabase: zero full Live Battle,
 * Role Play, or Debate payloads, only time-spent totals per student/section.
 */
export function sanitizeStateForCloud(state: LanguaLabState): LanguaLabState {
  return {
    ...state,
    liveBattleHistory: [],
    liveArenaSessions: extractTimeOnlyArenaRecords(state),
  };
}

/**
 * Re-attaches browser-local Live Battle / Role Play / Debate history onto an
 * incoming cloud state while retaining cloud-synced time-only totals.
 */
export function mergeBrowserLiveDataIntoState(incoming: LanguaLabState): LanguaLabState {
  const localBattles = loadLocalLiveBattleHistory();
  const localArena = loadLocalLiveArenaSessions();

  const battleMap = new Map<string, LiveBattleRecord>();
  for (const rec of localBattles) {
    if (rec?.id) battleMap.set(rec.id, rec);
  }
  const mergedBattles = Array.from(battleMap.values())
    .sort((a, b) => (Date.parse(b.completedAt) || 0) - (Date.parse(a.completedAt) || 0))
    .slice(0, 100);

  const arenaMap = new Map<string, LiveArenaSessionRecord>();
  for (const rec of incoming.liveArenaSessions ?? []) {
    if (rec?.id && isTimeOnlyArenaRecord(rec)) {
      arenaMap.set(rec.id, rec);
    }
  }
  for (const rec of localArena) {
    if (rec?.id && !isTimeOnlyArenaRecord(rec)) {
      arenaMap.set(rec.id, rec);
    }
  }
  const mergedArena = Array.from(arenaMap.values()).sort(
    (a, b) => (Date.parse(b.completedAt) || 0) - (Date.parse(a.completedAt) || 0),
  );

  return {
    ...incoming,
    liveBattleHistory: mergedBattles,
    liveArenaSessions: mergedArena,
  };
}

export function computeLiveBattleTimeTotals(
  studentId: string,
  liveBattleHistory?: LiveBattleRecord[],
  liveArenaSessions?: LiveArenaSessionRecord[],
): { duelMs: number; roleplayMs: number; debateMs: number; totalMs: number } {
  const sid = normalizeAccessId(studentId);
  const fullMs = { duel: 0, roleplay: 0, debate: 0 };
  const timeMs = { duel: 0, roleplay: 0, debate: 0 };

  for (const b of liveBattleHistory ?? []) {
    if (b.studentId && normalizeAccessId(b.studentId) !== sid) continue;
    fullMs.duel += Math.max(0, Math.round(b.playerTotalMs || 0));
  }

  for (const s of liveArenaSessions ?? []) {
    if (s.studentId && normalizeAccessId(s.studentId) !== sid) continue;
    const ms = Math.max(0, Math.round(s.durationMs || 0));
    if (isTimeOnlyArenaRecord(s)) {
      timeMs[s.section] = Math.max(timeMs[s.section], ms);
    } else {
      fullMs[s.section] += ms;
    }
  }

  const duelMs = Math.max(timeMs.duel, fullMs.duel);
  const roleplayMs = Math.max(timeMs.roleplay, fullMs.roleplay);
  const debateMs = Math.max(timeMs.debate, fullMs.debate);
  return {
    duelMs,
    roleplayMs,
    debateMs,
    totalMs: duelMs + roleplayMs + debateMs,
  };
}
