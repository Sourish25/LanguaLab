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
          <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
            <div className="skill-icon-box" style={{ color: 'var(--accent-lime)' }}>
              <TrophyIcon size={19} />
            </div>
            <h1>Leaderboard</h1>
            <span className="status-tag status-tag-neutral">
              {cycleMode === 'current'
                ? `Week: ${activeWeek.label} · Resets ${currentWeek.resetLabel}`
                : `Completed Cycle: ${activeWeek.label}`}
            </span>
          </div>
          <p className="page-subtitle">
            Resets every Monday at 12:00 AM. Top 10 active students receive a winning notification after each cycle.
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
          {currentEntry && (
            <span className="status-tag status-tag-passed">
              Your Rank: #{currentEntry.rank}
            </span>
          )}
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
        <section className="leaderboard-podium-grid" aria-label="Top streak leaders">
          {topThree.map((entry) => {
            const isSelf = normCurrentId && normalizeAccessId(entry.studentId) === normCurrentId;
            return (
              <article
                key={entry.studentId}
                className={`leaderboard-podium-card rank-${entry.rank} ${isSelf ? 'is-self' : ''}`}
              >
                <div className="row-between" style={{ gap: '8px' }}>
                  <span className={`leaderboard-rank-badge rank-${entry.rank}`}>
                    #{entry.rank}
                  </span>
                  {isSelf && <span className="status-tag status-tag-passed">You</span>}
                </div>
                <div style={{ minWidth: 0 }}>
                  <h2 className="leaderboard-podium-name">{entry.displayName}</h2>
                  <span className="leaderboard-student-id">{entry.studentId}</span>
                </div>
                <div className="leaderboard-podium-stats">
                  <div className="leaderboard-stat-chip is-daily">
                    <FlameIcon size={14} />
                    <span>{entry.dailyStreakDays}d daily</span>
                  </div>
                  <div className="leaderboard-stat-chip is-correct">
                    <span>{entry.currentCorrectStreak} correct</span>
                  </div>
                </div>
              </article>
            );
          })}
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
