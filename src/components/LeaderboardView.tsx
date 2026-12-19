import { useMemo, useState } from 'react';
import { normalizeAccessId } from '../domain/accessIds';
import { playSound } from '../domain/soundFx';
import {
  computeLeaderboardEntries,
  getPreviousWeeklyLeaderboardWindow,
  getWeeklyLeaderboardWindow,
  type LeaderboardSortKey,
} from '../domain/streaks';
import type { LanguaLabState } from '../types/domain';
import { FlameIcon, TrophyIcon } from './Icons';

export interface LeaderboardViewProps {
  state: LanguaLabState;
  teacherId?: string;
  currentStudentId?: string;
  searchQuery?: string;
  onBackToHome?: () => void;
}

const SORT_OPTIONS: Array<{ key: LeaderboardSortKey; label: string }> = [
  { key: 'daily', label: 'Daily Streak' },
  { key: 'correct', label: 'Correctness Streak' },
  { key: 'best-daily', label: 'Best Daily' },
  { key: 'best-correct', label: 'Best Correct' },
];

function getInitials(name: string): string {
  const clean = name.trim();
  const numbered = clean.match(/^([A-Za-z]).*\b\d+-(\d+)$/);
  if (numbered) return `${numbered[1].toUpperCase()}${numbered[2]}`;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const last = parts[parts.length - 1];
  if (/^\d+$/.test(last)) return `${parts[0][0] ?? 'S'}${last}`.slice(0, 3).toUpperCase();
  return `${parts[0][0] ?? ''}${last[0] ?? ''}`.toUpperCase();
}

const ROMAN_RANK: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III' };

export function LeaderboardView({
  state,
  teacherId,
  currentStudentId,
  searchQuery = '',
  onBackToHome,
}: LeaderboardViewProps) {
  const [sortBy, setSortBy] = useState<LeaderboardSortKey>('daily');
  const [cycleMode, setCycleMode] = useState<'current' | 'previous'>('current');
  const normCurrentId = currentStudentId ? normalizeAccessId(currentStudentId) : '';
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const currentWeek = useMemo(() => getWeeklyLeaderboardWindow(), []);
  const previousWeek = useMemo(() => getPreviousWeeklyLeaderboardWindow(), []);
  const activeWeek = cycleMode === 'current' ? currentWeek : previousWeek;

  const entries = useMemo(
    () =>
      computeLeaderboardEntries(state, {
        teacherId,
        sortBy,
        weekWindow: activeWeek,
      }),
    [state, teacherId, sortBy, activeWeek],
  );

  const visibleEntries = useMemo(() => {
    if (!normalizedQuery) return entries;
    return entries.filter((entry) =>
      `${entry.studentId} ${entry.displayName}`.toLowerCase().includes(normalizedQuery),
    );
  }, [entries, normalizedQuery]);

  const topThree = entries.slice(0, 3);
  const currentEntry = normCurrentId
    ? entries.find((e) => normalizeAccessId(e.studentId) === normCurrentId)
    : undefined;

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="skill-title-row">
            <div className="skill-icon-box">
              <TrophyIcon size={18} />
            </div>
            <h1>Leaderboard</h1>
          </div>
          <p className="page-subtitle skill-meta-line">
            {cycleMode === 'current'
              ? `Week: ${activeWeek.label} · Resets ${currentWeek.resetLabel}`
              : `Completed Cycle: ${activeWeek.label}`}
            {currentEntry && (
              <>
                {' · '}
                <strong style={{ color: 'var(--accent-lime-text)' }}>
                  Your Rank: #{currentEntry.rank}
                </strong>
              </>
            )}
          </p>
        </div>

        <div className="row-wrap" style={{ gap: '8px' }}>
          <div className="row-wrap" role="group" aria-label="Leaderboard week cycle" style={{ gap: '6px' }}>
            <button
              type="button"
              className={`btn btn-sm ${cycleMode === 'current' ? 'btn-primary' : 'btn-secondary'}`}
              aria-pressed={cycleMode === 'current'}
              onClick={() => {
                playSound('click');
                setCycleMode('current');
              }}
            >
              This Week
            </button>
            <button
              type="button"
              className={`btn btn-sm ${cycleMode === 'previous' ? 'btn-primary' : 'btn-secondary'}`}
              aria-pressed={cycleMode === 'previous'}
              onClick={() => {
                playSound('click');
                setCycleMode('previous');
              }}
            >
              Last Week
            </button>
          </div>
          {onBackToHome && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onBackToHome();
              }}
            >
              Back to Home
            </button>
          )}
        </div>
      </div>

      {topThree.length > 0 && !normalizedQuery && (
        <section className="greek-podium-stage" aria-label="Top streak leaders">
          <div className="greek-podium-cluster">
            {[topThree[1], topThree[0], topThree[2]].map((entry, slotIdx) => {
              if (!entry) return <div key={`empty-${slotIdx}`} className="greek-pillar-spacer" aria-hidden="true" />;
              const isSelf = normCurrentId && normalizeAccessId(entry.studentId) === normCurrentId;
              const rankClass = `rank-${entry.rank}`;
              return (
                <article
                  key={entry.studentId}
                  className={`greek-pillar-slot ${rankClass} ${isSelf ? 'is-self' : ''}`}
                >
                  <div className="greek-athlete-head">
                    <div className={`greek-avatar ${rankClass}`}>
                      {getInitials(entry.displayName)}
                    </div>
                    <h2 className="greek-athlete-name">{entry.displayName}</h2>
                    <span className="greek-athlete-id">
                      {entry.studentId}
                      {isSelf && <span className="greek-you-inline"> · You</span>}
                    </span>
                    <div className="greek-athlete-stats">
                      <span className="greek-stat-inline is-daily">
                        <FlameIcon size={12} />
                        <span>{entry.dailyStreakDays}d</span>
                      </span>
                      <span className="greek-stat-dot" aria-hidden="true">·</span>
                      <span className="greek-stat-inline is-correct">
                        {entry.currentCorrectStreak} streak
                      </span>
                    </div>
                  </div>

                  <div className={`greek-column ${rankClass}`} aria-label={`Rank ${entry.rank} podium pillar`}>
                    <div className="greek-abacus" />
                    <div className="greek-echinus" />
                    <div className="greek-shaft">
                      <div className="greek-flutes" aria-hidden="true">
                        <span className="greek-flute" />
                        <span className="greek-flute" />
                        <span className="greek-flute" />
                        <span className="greek-flute" />
                      </div>
                      <span className={`greek-rank-numeral ${rankClass}`}>
                        {ROMAN_RANK[entry.rank] ?? entry.rank}
                      </span>
                    </div>
                    <div className="greek-base-step" />
                    <div className="greek-base-plinth" />
                  </div>
                </article>
              );
            })}
          </div>
          <div className="greek-temple-floor" aria-hidden="true" />
        </section>
      )}

      <section className="panel-card scroll-reveal stack-md" aria-labelledby="leaderboard-table-heading">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 id="leaderboard-table-heading">Student Streak Rankings ({visibleEntries.length})</h2>
            <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
              Keep practicing daily and answer accurately in a row to climb the board.
            </p>
          </div>
          <div className="row-wrap" role="group" aria-label="Sort leaderboard by" style={{ gap: '6px' }}>
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={`btn btn-sm ${sortBy === opt.key ? 'btn-primary' : 'btn-secondary'}`}
                aria-pressed={sortBy === opt.key}
                onClick={() => {
                  playSound('click');
                  setSortBy(opt.key);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {visibleEntries.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Students Found</h3>
            <p className="muted-copy">
              {entries.length === 0
                ? 'Assigned students will appear here once provisioned.'
                : 'Clear your search query to view all students on the leaderboard.'}
            </p>
          </div>
        ) : (
          <div
            className="data-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Student streak leaderboard"
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col">Student ID</th>
                  <th scope="col">Student Name</th>
                  <th scope="col">Daily Streak</th>
                  <th scope="col">Best Daily</th>
                  <th scope="col">Correctness Streak</th>
                  <th scope="col">Best Correct</th>
                  <th scope="col">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {visibleEntries.map((entry) => {
                  const isSelf = normCurrentId && normalizeAccessId(entry.studentId) === normCurrentId;
                  return (
                    <tr
                      key={entry.studentId}
                      className={isSelf ? 'leaderboard-row-self' : undefined}
                    >
                      <td
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 700,
                          color: entry.rank === 1 ? 'var(--accent-lime-text)' : 'var(--text-primary)',
                        }}
                      >
                        #{entry.rank}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.86rem' }}>
                        {entry.studentId}
                      </td>
                      <td>
                        <span className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                          <strong>{entry.displayName}</strong>
                          {isSelf && (
                            <span className="status-tag status-tag-passed" style={{ fontSize: '0.7rem' }}>
                              You
                            </span>
                          )}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 700,
                            color: entry.dailyStreakDays > 0 ? 'var(--accent-orange-text)' : 'var(--text-muted)',
                          }}
                        >
                          {entry.dailyStreakDays} day{entry.dailyStreakDays === 1 ? '' : 's'}
                        </span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>
                        {entry.bestDailyStreakDays}d
                      </td>
                      <td>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 700,
                            color: entry.currentCorrectStreak > 0 ? 'var(--accent-lime-text)' : 'var(--text-muted)',
                          }}
                        >
                          {entry.currentCorrectStreak}
                        </span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>
                        {entry.bestCorrectStreak}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>
                        {entry.accuracyPercent !== null
                          ? `${entry.accuracyPercent}%`
                          : 'No attempts'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
