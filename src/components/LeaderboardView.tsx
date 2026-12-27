import { useEffect, useMemo, useState } from 'react';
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
  isIndividualStudent?: boolean;
  currentStudentId?: string;
  avatarsByAccessId?: Record<string, string>;
  searchQuery?: string;
  onBackToHome?: () => void;
}

const LEADERBOARD_PAGE_SIZE = 20;

const SORT_OPTIONS: Array<{ key: LeaderboardSortKey; label: string }> = [
  { key: 'daily', label: 'Daily Streak' },
  { key: 'correct', label: 'Correctness Prizing' },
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
const RANK_ORDINAL: Record<number, string> = { 1: '1ST', 2: '2ND', 3: '3RD' };

export function RankCrown({ rank, size = 'lg' }: { rank: number; size?: 'lg' | 'sm' }) {
  const isSmall = size === 'sm';
  const width = isSmall ? 18 : rank === 1 ? 46 : rank === 2 ? 38 : 34;
  const height = isSmall ? 14 : rank === 1 ? 30 : rank === 2 ? 25 : 22;

  if (rank === 1) {
    // 1st Place: Grand 5-peak Royal Gold Crown with jewels
    return (
      <svg
        width={width}
        height={height}
        viewBox="0 0 48 32"
        fill="none"
        className={`greek-crown greek-crown-gold ${isSmall ? 'is-sm' : ''}`}
        aria-label="Gold crown for 1st place"
      >
        <defs>
          <linearGradient id={`ll-gold-crown-${size}`} x1="6" y1="4" x2="42" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF2AE" />
            <stop offset="45%" stopColor="#F5C542" />
            <stop offset="100%" stopColor="#B87A08" />
          </linearGradient>
        </defs>
        <path
          d="M6 25L4 10L13 16L18 7L24 14L30 7L35 16L44 10L42 25H6Z"
          fill={`url(#ll-gold-crown-${size})`}
          stroke="#FFE89E"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="6" y="24" width="36" height="4.8" rx="2" fill={`url(#ll-gold-crown-${size})`} stroke="#9E6706" strokeWidth="1" />
        <circle cx="4" cy="9" r="2.2" fill="#FFF2AE" />
        <circle cx="18" cy="6" r="2.3" fill="#FFF2AE" />
        <circle cx="24" cy="13" r="1.8" fill="#FFF2AE" />
        <circle cx="30" cy="6" r="2.3" fill="#FFF2AE" />
        <circle cx="44" cy="9" r="2.2" fill="#FFF2AE" />
        <circle cx="24" cy="20.5" r="2.4" fill="#B8F25A" stroke="#60841E" strokeWidth="0.9" />
        <circle cx="14.5" cy="21" r="1.6" fill="#FF8A1E" />
        <circle cx="33.5" cy="21" r="1.6" fill="#FF8A1E" />
      </svg>
    );
  }

  if (rank === 2) {
    // 2nd Place: Refined 3-peak Silver Coronet Tiara
    return (
      <svg
        width={width}
        height={height}
        viewBox="0 0 42 28"
        fill="none"
        className={`greek-crown greek-crown-silver ${isSmall ? 'is-sm' : ''}`}
        aria-label="Silver crown for 2nd place"
      >
        <defs>
          <linearGradient id={`ll-silver-crown-${size}`} x1="5" y1="4" x2="37" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="52%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#6D7A8A" />
          </linearGradient>
        </defs>
        <path
          d="M5 21C7 14 9 10 11 10C13 10 15 15 16.5 16C18.5 12.5 19.5 6 21 5C22.5 6 23.5 12.5 25.5 16C27 15 29 10 31 10C33 10 35 14 37 21H5Z"
          fill={`url(#ll-silver-crown-${size})`}
          stroke="#F1F5F9"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="6" y="20.5" width="30" height="4.4" rx="2.2" fill={`url(#ll-silver-crown-${size})`} stroke="#64748B" strokeWidth="1" />
        <path d="M21 13L23.2 16.4L21 19.5L18.8 16.4L21 13Z" fill="#8DD6FF" stroke="#475569" strokeWidth="0.8" />
        <circle cx="11" cy="9.5" r="1.8" fill="#FFFFFF" />
        <circle cx="21" cy="4.2" r="2.2" fill="#FFFFFF" />
        <circle cx="31" cy="9.5" r="1.8" fill="#FFFFFF" />
      </svg>
    );
  }

  // 3rd Place: Classic Beveled 3-peak Bronze Circlet Crown
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 38 26"
      fill="none"
      className={`greek-crown greek-crown-bronze ${isSmall ? 'is-sm' : ''}`}
      aria-label="Bronze crown for 3rd place"
    >
      <defs>
        <linearGradient id={`ll-bronze-crown-${size}`} x1="4" y1="5" x2="34" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5C08D" />
          <stop offset="50%" stopColor="#CD7F32" />
          <stop offset="100%" stopColor="#7C4415" />
        </linearGradient>
      </defs>
      <path
        d="M5 19L7 8L14 14L19 6L24 14L31 8L33 19H5Z"
        fill={`url(#ll-bronze-crown-${size})`}
        stroke="#F5C08D"
        strokeWidth="1.2"
        strokeLinejoin="miter"
      />
      <rect x="5" y="18.8" width="28" height="4.2" rx="1.4" fill={`url(#ll-bronze-crown-${size})`} stroke="#6B370E" strokeWidth="1" />
      <circle cx="19" cy="16.4" r="1.9" fill="#FFE0B2" stroke="#6B370E" strokeWidth="0.8" />
    </svg>
  );
}

export function LeaderboardView({
  state,
  teacherId,
  isIndividualStudent = false,
  currentStudentId,
  avatarsByAccessId,
  searchQuery = '',
  onBackToHome,
}: LeaderboardViewProps) {
  const hasClassScope = Boolean(teacherId && !isIndividualStudent);
  const [scope, setScope] = useState<'class' | 'global'>(() =>
    hasClassScope ? 'class' : 'global',
  );
  const activeScope: 'class' | 'global' = hasClassScope ? scope : 'global';
  const [sortBy, setSortBy] = useState<LeaderboardSortKey>('daily');
  const [cycleMode, setCycleMode] = useState<'current' | 'previous'>('current');
  const [page, setPage] = useState(1);
  const normCurrentId = currentStudentId ? normalizeAccessId(currentStudentId) : '';
  const normalizedQuery = searchQuery.trim().toLowerCase();

  useEffect(() => {
    setPage(1);
  }, [activeScope, sortBy, cycleMode, normalizedQuery]);

  const currentWeek = useMemo(() => getWeeklyLeaderboardWindow(), []);
  const previousWeek = useMemo(() => getPreviousWeeklyLeaderboardWindow(), []);
  const activeWeek = cycleMode === 'current' ? currentWeek : previousWeek;

  const entries = useMemo(
    () =>
      computeLeaderboardEntries(state, {
        teacherId: activeScope === 'class' ? teacherId : undefined,
        sortBy,
        weekWindow: activeWeek,
      }),
    [state, activeScope, teacherId, sortBy, activeWeek],
  );

  const visibleEntries = useMemo(() => {
    if (!normalizedQuery) return entries;
    return entries.filter((entry) =>
      `${entry.studentId} ${entry.displayName}`.toLowerCase().includes(normalizedQuery),
    );
  }, [entries, normalizedQuery]);

  const totalPages = Math.max(1, Math.ceil(visibleEntries.length / LEADERBOARD_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * LEADERBOARD_PAGE_SIZE;
  const pagedEntries = useMemo(
    () => visibleEntries.slice(pageStart, pageStart + LEADERBOARD_PAGE_SIZE),
    [visibleEntries, pageStart],
  );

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
            <h1>
              {activeScope === 'class' ? 'Class Leaderboard' : 'Global Leaderboard'}
            </h1>
          </div>
          <p className="page-subtitle skill-meta-line">
            {activeScope === 'class' ? 'Classmates only' : 'All eligible CLSL students'}
            {' · '}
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
          {hasClassScope ? (
            <div className="row-wrap" role="group" aria-label="Leaderboard scope" style={{ gap: '6px' }}>
              <button
                type="button"
                className={`btn btn-sm ${activeScope === 'class' ? 'btn-primary' : 'btn-secondary'}`}
                aria-pressed={activeScope === 'class'}
                onClick={() => {
                  playSound('click');
                  setScope('class');
                }}
              >
                Class Leaderboard
              </button>
              <button
                type="button"
                className={`btn btn-sm ${activeScope === 'global' ? 'btn-primary' : 'btn-secondary'}`}
                aria-pressed={activeScope === 'global'}
                onClick={() => {
                  playSound('click');
                  setScope('global');
                }}
              >
                Global Leaderboard
              </button>
            </div>
          ) : (
            <span className="status-tag status-tag-passed">Global Leaderboard</span>
          )}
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
                    <div className={`greek-avatar-stack ${rankClass}`}>
                      <span className="greek-crown-perch" aria-hidden="false">
                        <RankCrown rank={entry.rank} size="lg" />
                      </span>
                      <div className={`greek-avatar ${rankClass}`}>
                        {(() => {
                          const avatarUrl = avatarsByAccessId?.[normalizeAccessId(entry.studentId)];
                          return avatarUrl ? (
                            <img src={avatarUrl} alt="" className="greek-avatar-img" />
                          ) : (
                            getInitials(entry.displayName)
                          );
                        })()}
                      </div>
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
                    {entry.recentDays.length > 0 && (
                      <div
                        className="greek-mini-cadence"
                        aria-label={`${entry.displayName} 7-day activity`}
                      >
                        {entry.recentDays.map((day) => (
                          <span
                            key={day.key}
                            title={`${day.label}: ${day.active ? 'Practiced' : 'No activity'}`}
                            className={`greek-mini-day${day.active ? ' is-active' : ''}${
                              day.isToday ? ' is-today' : ''
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={`greek-column ${rankClass}`} aria-label={`Rank ${entry.rank} podium pillar`}>
                    <div className="greek-abacus" />
                    <div className="greek-frieze" aria-hidden="true">
                      <span className="greek-triglyph" />
                      <span className="greek-triglyph" />
                      <span className="greek-triglyph" />
                      <span className="greek-triglyph" />
                      <span className="greek-triglyph" />
                    </div>
                    <div className="greek-echinus" />
                    <div className="greek-annulets" aria-hidden="true">
                      <span className="greek-annulet" />
                      <span className="greek-annulet" />
                    </div>
                    <div className="greek-shaft">
                      <div className="greek-flutes" aria-hidden="true">
                        <span className="greek-flute" />
                        <span className="greek-flute" />
                        <span className="greek-flute" />
                        <span className="greek-flute" />
                        <span className="greek-flute" />
                        {entry.rank === 1 && <span className="greek-flute" />}
                      </div>
                      <div className={`greek-rank-plaque ${rankClass}`}>
                        <span className={`greek-rank-numeral ${rankClass}`}>
                          {ROMAN_RANK[entry.rank] ?? entry.rank}
                        </span>
                        <span className="greek-rank-caption">
                          {RANK_ORDINAL[entry.rank] ?? `#${entry.rank}`}
                        </span>
                      </div>
                      <div className="greek-pillar-metrics" aria-label={`Rank ${entry.rank} key stats`}>
                        <div className="greek-pillar-metric">
                          <span className="greek-metric-val">
                            {entry.accuracyPercent !== null ? `${entry.accuracyPercent}%` : '--'}
                          </span>
                          <span className="greek-metric-lbl">ACC</span>
                        </div>
                        <span className="greek-metric-divider" aria-hidden="true" />
                        <div className="greek-pillar-metric">
                          <span className="greek-metric-val">
                            {entry.totalCorrect}/{entry.totalAnswered}
                          </span>
                          <span className="greek-metric-lbl">SOLVED</span>
                        </div>
                      </div>
                    </div>
                    <div className="greek-base-torus" aria-hidden="true" />
                    <div className="greek-base-step" />
                    <div className="greek-base-plinth">
                      <span className="greek-plinth-inscription">
                        BEST {entry.bestDailyStreakDays}D · {entry.bestCorrectStreak} HIT
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="greek-temple-step-top" aria-hidden="true" />
          <div className="greek-temple-floor" aria-hidden="true">
            <span className="greek-floor-joint" />
            <span className="greek-floor-joint" />
            <span className="greek-floor-joint" />
            <span className="greek-floor-joint" />
          </div>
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
                  <th scope="col">Correctness Prizing</th>
                  <th scope="col">Best Correct</th>
                  <th scope="col">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {pagedEntries.map((entry) => {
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
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          {entry.rank <= 3 && <RankCrown rank={entry.rank} size="sm" />}
                          <span>#{entry.rank}</span>
                        </span>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.86rem' }}>
                        {entry.studentId}
                      </td>
                      <td>
                        <span className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                          {(() => {
                            const avatarUrl = avatarsByAccessId?.[normalizeAccessId(entry.studentId)];
                            return (
                              <span className="leaderboard-row-avatar" aria-hidden="true">
                                {avatarUrl ? (
                                  <img src={avatarUrl} alt="" className="leaderboard-row-avatar-img" />
                                ) : (
                                  getInitials(entry.displayName)
                                )}
                              </span>
                            );
                          })()}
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
            {totalPages > 1 && (
              <div className="admin-pagination" role="navigation" aria-label="Leaderboard pagination">
                <span className="admin-pagination-summary">
                  Showing {pageStart + 1}-{Math.min(pageStart + LEADERBOARD_PAGE_SIZE, visibleEntries.length)} of{' '}
                  {visibleEntries.length} · Page {safePage} of {totalPages}
                </span>
                <div className="admin-pagination-controls">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={safePage <= 1}
                    onClick={() => {
                      playSound('click');
                      setPage((prev) => Math.max(1, prev - 1));
                    }}
                  >
                    Prev
                  </button>
                  <select
                    className="field-control admin-page-jump"
                    aria-label="Jump to leaderboard page"
                    value={safePage}
                    onChange={(e) => {
                      playSound('click');
                      setPage(Number(e.target.value) || 1);
                    }}
                  >
                    {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                      <option key={pageNum} value={pageNum}>
                        Page {pageNum}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={safePage >= totalPages}
                    onClick={() => {
                      playSound('click');
                      setPage((prev) => Math.min(totalPages, prev + 1));
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
