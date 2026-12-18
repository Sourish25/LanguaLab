import type { LiveSchedule } from '../types/domain';

export function formatTimerClock(ms: number): string {
  const safeMs = Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatDurationLabel(ms: number | undefined): string {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return '0s';
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  return `${minutes}m ${seconds}s`;
}

export function parseDueDateLocalEnd(dueDate?: string): Date | null {
  const clean = (dueDate ?? '').trim();
  if (!clean) return null;
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const d = new Date(year, month - 1, day, 23, 59, 59, 999);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return d;
    }
    return null;
  }
  const parsed = new Date(clean);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDueDateLabel(dueDate?: string): string | null {
  const parsed = parseDueDateLocalEnd(dueDate);
  if (!parsed) return null;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function isDueDateOverdue(dueDate?: string, nowMs = Date.now()): boolean {
  const end = parseDueDateLocalEnd(dueDate);
  if (!end) return false;
  return end.getTime() < nowMs;
}

export function extendDueDateByDays(dueDate: string | undefined, days: number): string {
  const base = parseDueDateLocalEnd(dueDate) ?? new Date();
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  const y = next.getFullYear();
  const m = String(next.getMonth() + 1).padStart(2, '0');
  const d = String(next.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type LiveAssignmentPhase = 'upcoming' | 'live' | 'ended';

export interface LiveAssignmentWindow {
  startMs: number;
  endMs: number;
  durationMs: number;
  durationMinutes: number;
  phase: LiveAssignmentPhase;
  msUntilStart: number;
  msRemaining: number;
}

export function getLiveAssignmentWindow(
  liveSchedule?: LiveSchedule,
  nowMs = Date.now(),
): LiveAssignmentWindow | null {
  if (!liveSchedule) return null;
  const startMs = new Date(liveSchedule.startsAt).getTime();
  if (!Number.isFinite(startMs)) return null;
  const rawMinutes = Number(liveSchedule.durationMinutes);
  if (!Number.isFinite(rawMinutes) || rawMinutes <= 0) return null;
  const durationMinutes = Math.max(1, Math.round(rawMinutes));
  const durationMs = durationMinutes * 60_000;
  const endMs = startMs + durationMs;
  const phase: LiveAssignmentPhase =
    nowMs < startMs ? 'upcoming' : nowMs < endMs ? 'live' : 'ended';
  return {
    startMs,
    endMs,
    durationMs,
    durationMinutes,
    phase,
    msUntilStart: Math.max(0, startMs - nowMs),
    msRemaining: Math.max(0, endMs - nowMs),
  };
}

export function formatLiveStartLabel(startsAt?: string): string | null {
  const clean = (startsAt ?? '').trim();
  if (!clean) return null;
  const parsed = new Date(clean);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
