import { useMemo } from 'react';
import { normalizeAccessId } from '../domain/accessIds';
import { computeAllSkillCards, computeSkillDetailAnalytics } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { computeStudentStreaks } from '../domain/streaks';
import { formatDueDateLabel, isDueDateOverdue } from '../domain/time';
import type {
  ActiveSkill,
  AllSkill,
  LanguaLabState,
  ProgressionDeadline,
  StudentTeacherMessage,
} from '../types/domain';
import {
  computeLifeSkillsCompletionPercent,
  LIFE_SKILL_SECTIONS,
  loadLifeSkillsProgress,
} from '../data/lifeSkills';
import { FlameIcon, LifeSkillsIcon, SkillIcon, TrophyIcon } from './Icons';

export interface HomeDashboardProps {
  state: LanguaLabState;
  studentId?: string;
  teacherMessages?: StudentTeacherMessage[];
  studentTeacherId?: string;
  searchQuery: string;
  onOpenSkill: (skill: AllSkill) => void;
  onOpenLifeSkills?: () => void;
  onOpenLeaderboard?: () => void;
  onMarkMessageRead?: (messageId: string) => void;
}

export function HomeDashboard({
  state,
  studentId,
  teacherMessages = [],
  studentTeacherId,
  searchQuery,
  onOpenSkill,
  onOpenLifeSkills,
  onOpenLeaderboard,
  onMarkMessageRead,
}: HomeDashboardProps) {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const allSkillCards = useMemo(() => computeAllSkillCards(state), [state]);

  const teacherDeadlines = useMemo(() => {
    const all = state.progressionDeadlines ?? [];
    if (!studentTeacherId) return all;
    const normTeacher = normalizeAccessId(studentTeacherId);
    return all.filter((d) => !d.teacherId || normalizeAccessId(d.teacherId) === normTeacher);
  }, [state.progressionDeadlines, studentTeacherId]);

  const deadlineBySkill = useMemo(() => {
    const map = new Map<AllSkill, { label: string; overdue: boolean }>();
    for (const card of allSkillCards) {
      if (card.completionPercent >= 100) continue;
      const skillDeadlines = teacherDeadlines.filter((d) => d.skill === card.skill);
      if (skillDeadlines.length === 0) continue;

      let chosen: ProgressionDeadline | undefined = skillDeadlines.find((d) => !d.difficulty);
      let prefix = 'Due';

      if (!chosen && card.skill !== 'writing' && card.skill !== 'speaking') {
        const detail = computeSkillDetailAnalytics(state, card.skill as ActiveSkill);
        const activeTier = detail.activeTier;
        if (activeTier) {
          chosen = skillDeadlines.find((d) => d.difficulty === activeTier.difficulty);
          if (chosen) {
            prefix = `Due (Level ${activeTier.stageNumber})`;
          }
        }
        if (!chosen) {
          const incompleteTiers = detail.tiers.filter((t) => t.total > 0 && !t.isComplete);
          for (const t of incompleteTiers) {
            const match = skillDeadlines.find((d) => d.difficulty === t.difficulty);
            if (match) {
              chosen = match;
              prefix = `Due (Level ${t.stageNumber})`;
              break;
            }
          }
        }
      }

      if (chosen) {
        const dateText = formatDueDateLabel(chosen.dueDate);
        if (dateText) {
          map.set(card.skill, {
            label: `${prefix}: ${dateText}`,
            overdue: isDueDateOverdue(chosen.dueDate),
          });
        }
      }
    }
    return map;
  }, [allSkillCards, teacherDeadlines, state]);

  const visibleSkillCards = useMemo(() => {
    return allSkillCards.filter((card) => {
      if (normalizedQuery) {
        const extra =
          card.skill === 'writing'
            ? (state.writingPrompts ?? []).map((p) => p.topic).join(' ')
            : card.skill === 'speaking'
              ? (state.speakingParagraphs ?? []).map((p) => `${p.title} ${p.topic}`).join(' ')
              : '';
        const haystack = `${card.label} ${card.formatLabel} ${card.statusNote} ${extra}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [allSkillCards, normalizedQuery, state.writingPrompts, state.speakingParagraphs]);

  const lifeSkillsSummary = useMemo(
    () => computeLifeSkillsCompletionPercent(loadLifeSkillsProgress(studentId)),
    [studentId],
  );

  const showLifeSkillsCard = useMemo(() => {
    if (!onOpenLifeSkills) return false;
    if (!normalizedQuery) return true;
    const sectionNames = LIFE_SKILL_SECTIONS.map((s) => `${s.label} ${s.description}`).join(' ');
    return `life skills communication scenario ${sectionNames}`.toLowerCase().includes(normalizedQuery);
  }, [normalizedQuery, onOpenLifeSkills]);

  const totalVisibleSkills = visibleSkillCards.length + (showLifeSkillsCard ? 1 : 0);

  const overallCompletionPercent = useMemo(() => {
    const count = allSkillCards.length + (onOpenLifeSkills ? 1 : 0);
    if (count === 0) return 0;
    const sum =
      allSkillCards.reduce((acc, card) => acc + card.completionPercent, 0) +
      (onOpenLifeSkills ? lifeSkillsSummary.percent : 0);
    return Math.round(sum / count);
  }, [allSkillCards, lifeSkillsSummary.percent, onOpenLifeSkills]);

  const streaks = useMemo(
    () =>
      computeStudentStreaks({
        attempts: state.attempts,
        writingSubmissions: state.writingSubmissions ?? [],
        speakingAttempts: state.speakingAttempts ?? [],
        mistakes: state.mistakes,
      }),
    [state.attempts, state.writingSubmissions, state.speakingAttempts, state.mistakes],
  );

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>Skill Lab</h1>
          <p className="page-subtitle">
            {state.classroomName} · {overallCompletionPercent}% overall completion across {onOpenLifeSkills ? 7 : 6} skills
          </p>
        </div>
      </div>

      <section className="streak-strip-grid scroll-reveal" aria-label="Your practice and correctness streaks">
        <article className="bento-card streak-bento-card is-daily">
          <div className="bento-card-head">
            <span className="streak-bento-title">
              <span className="streak-bento-icon is-daily" aria-hidden="true">
                <FlameIcon size={15} />
              </span>
              <span className="bento-card-title">Daily Practice Streak</span>
            </span>
            {(streaks.practicedToday || streaks.dailyStreakDays > 0) && (
              <span className={`streak-status-caption ${streaks.practicedToday ? 'is-active' : ''}`}>
                {streaks.practicedToday ? 'Active today' : 'Practice today'}
              </span>
            )}
          </div>

          <div className="kpi-pair">
            <div className="kpi-item">
              <span className={streaks.dailyStreakDays > 0 ? 'kpi-triangle-down' : 'kpi-dot-muted'} aria-hidden="true">
                {streaks.dailyStreakDays > 0 ? '▲' : '•'}
              </span>
              <strong className="kpi-value">
                {streaks.dailyStreakDays}
                <span className="kpi-unit"> day{streaks.dailyStreakDays === 1 ? '' : 's'}</span>
              </strong>
              <span className="kpi-label">Current Streak</span>
            </div>
            <div className="kpi-item">
              <span className="kpi-dot-muted" aria-hidden="true">•</span>
              <strong className="kpi-value">
                {streaks.bestDailyStreakDays}
                <span className="kpi-unit">d</span>
              </strong>
              <span className="kpi-label">Best Streak</span>
            </div>
          </div>

          <div className="streak-cadence-strip" aria-label="Last 7 days practice activity">
            {streaks.recentDays.map((day) => (
              <div key={day.key} className="streak-day-cell">
                <span
                  className={`streak-day-pill ${day.active ? 'is-active' : ''} ${day.isToday ? 'is-today' : ''}`}
                  title={`${day.key}${day.active ? ' · Practiced' : ' · No activity'}`}
                />
                <span className={`streak-day-label ${day.isToday ? 'is-today' : ''}`}>
                  {day.label}
                </span>
              </div>
            ))}
          </div>
        </article>

        <article className="bento-card streak-bento-card is-correct">
          <div className="bento-card-head">
            <span className="streak-bento-title">
              <span className="streak-bento-icon is-correct" aria-hidden="true">
                <TrophyIcon size={15} />
              </span>
              <span className="bento-card-title">Correctness Streak</span>
            </span>
            {onOpenLeaderboard && (
              <button
                type="button"
                className="btn btn-secondary btn-sm streak-action-btn"
                onClick={() => {
                  playSound('click');
                  onOpenLeaderboard();
                }}
              >
                View Leaderboard
              </button>
            )}
          </div>

          <div className="kpi-pair">
            <div className="kpi-item">
              <span className={streaks.currentCorrectStreak > 0 ? 'kpi-triangle-up' : 'kpi-dot-muted'} aria-hidden="true">
                {streaks.currentCorrectStreak > 0 ? '▲' : '•'}
              </span>
              <strong className="kpi-value">
                {streaks.currentCorrectStreak}
                <span className="kpi-unit"> in a row</span>
              </strong>
              <span className="kpi-label">Best: {streaks.bestCorrectStreak}</span>
            </div>
            <div className="kpi-item">
              <span className="kpi-dot-muted" aria-hidden="true">•</span>
              <strong className="kpi-value">
                {streaks.accuracyPercent !== null ? `${streaks.accuracyPercent}%` : '--'}
              </strong>
              <span className="kpi-label">
                {streaks.totalAnswered > 0
                  ? `${streaks.totalCorrect}/${streaks.totalAnswered} correct`
                  : 'No answers yet'}
              </span>
            </div>
          </div>

          <div className="streak-outcomes-row" aria-label="Recent answer streak">
            <div className="streak-outcomes-bars">
              {Array.from({ length: 12 }, (_, idx) => {
                const pad = 12 - streaks.recentOutcomes.length;
                const val = idx < pad ? null : streaks.recentOutcomes[idx - pad];
                return (
                  <span
                    key={idx}
                    className={`streak-outcome-bar ${
                      val === true ? 'is-hit' : val === false ? 'is-miss' : 'is-empty'
                    }`}
                    title={val === true ? 'Correct' : val === false ? 'Incorrect' : 'No data'}
                  />
                );
              })}
            </div>
            <span className="streak-outcomes-caption">
              {streaks.recentOutcomes.length > 0 ? `Last ${streaks.recentOutcomes.length}` : 'Last 12'}
            </span>
          </div>
        </article>
      </section>

      {teacherMessages.length > 0 && (
        <section
          className="panel-card panel-card-emphasis scroll-reveal"
          aria-label="Teacher remarks and warnings"
        >
          <div className="section-header-row" style={{ marginBottom: '12px' }}>
            <h2>Teacher Remarks, Warnings &amp; Announcements ({teacherMessages.length})</h2>
          </div>

          <ul className="section-breakdown-list">
            {teacherMessages.map((msg) => {
              const isWarning = msg.kind === 'warning';
              const isAnnouncement = msg.kind === 'announcement';
              return (
                <li
                  key={msg.id}
                  className="section-pill-row"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    padding: '12px 14px',
                    background: isWarning
                      ? 'var(--accent-orange-soft)'
                      : isAnnouncement
                        ? 'var(--accent-lime-soft)'
                        : 'var(--bg-card-hover)',
                    border: `1px solid ${
                      isWarning
                        ? 'var(--accent-orange)'
                        : isAnnouncement
                          ? 'var(--accent-lime)'
                          : 'var(--border-control)'
                    }`,
                  }}
                >
                  <div className="row-between">
                    <div className="row-wrap">
                      <span
                        className={`status-tag ${isWarning ? 'status-tag-blocked' : 'status-tag-passed'}`}
                      >
                        {isWarning
                          ? 'Teacher Warning'
                          : isAnnouncement
                            ? 'Teacher Announcement'
                            : 'Teacher Remark'}
                      </span>
                      <strong>{msg.teacherName}</strong>
                      {msg.assignmentTitle && (
                        <span className="meta-label">{msg.assignmentTitle}</span>
                      )}
                    </div>
                    <div className="row-wrap">
                      <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                        {new Date(msg.createdAt).toLocaleString()}
                      </span>
                      {!msg.readAt && onMarkMessageRead ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            playSound('click');
                            onMarkMessageRead(msg.id);
                          }}
                        >
                          Acknowledge
                        </button>
                      ) : (
                        <span className="meta-label">Read</span>
                      )}
                    </div>
                  </div>
                  <p style={{ color: 'var(--text-primary)', fontSize: '0.92rem' }}>
                    {msg.message}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="panel-card scroll-reveal" aria-labelledby="skills-heading">
        <div className="section-header-row">
          <div>
            <h2 id="skills-heading">Skill Progression</h2>
            <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
              Open any skill to view accuracy analytics and continue progressive practice.
            </p>
          </div>
          <span className="meta-label">
            {totalVisibleSkills} {totalVisibleSkills === 1 ? 'Skill' : 'Skills'}
          </span>
        </div>

        {totalVisibleSkills === 0 ? (
          <div className="empty-state-box">
            <h3>No Skills Match Search</h3>
            <p className="muted-copy">
              Clear your search filter in the top bar to view all {onOpenLifeSkills ? 7 : 6} skills.
            </p>
          </div>
        ) : (
          <div className="skills-grid">
            {visibleSkillCards.map((item) => (
              <article key={item.skill} className="skill-card scroll-reveal">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <SkillIcon skill={item.skill} size={18} />
                    </div>
                    <div>
                      <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                        <h3 style={{ fontSize: '1.08rem' }}>{item.label}</h3>
                        <span className="status-tag status-tag-neutral">
                          Level {item.level}/{item.maxLevel}
                        </span>
                      </div>
                      <span className="skill-format-tag">{item.formatLabel}</span>
                    </div>
                  </div>
                  <div className="skill-level-readout">
                    <span
                      className="level-fraction"
                      aria-label={`${item.label} Level ${item.level} progress ${item.levelCompletionPercent}%`}
                    >
                      {item.levelCompletionPercent}%
                    </span>
                    <span className="level-tier-label">Level {item.level}</span>
                  </div>
                </div>

                <progress
                  className="skill-progress-bar"
                  value={item.levelCompletionPercent}
                  max={100}
                  aria-label={`${item.label} completion ${item.levelCompletionPercent}% (Level ${item.level} of ${item.maxLevel})`}
                />

                <p className={`skill-status-note ${item.unresolvedMistakes > 0 ? 'has-warning' : ''}`}>
                  {item.statusNote}
                </p>

                {(() => {
                  const dueInfo = deadlineBySkill.get(item.skill);
                  if (!dueInfo) return null;
                  return (
                    <span
                      className={`status-tag ${dueInfo.overdue ? 'status-tag-blocked' : 'status-tag-neutral'}`}
                      style={{ width: 'fit-content' }}
                    >
                      {dueInfo.label}
                      {dueInfo.overdue ? ' (Overdue)' : ''}
                    </span>
                  );
                })()}

                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      playSound('click');
                      onOpenSkill(item.skill);
                    }}
                  >
                    {item.actionLabel}
                  </button>
                </div>
              </article>
            ))}
            {showLifeSkillsCard && onOpenLifeSkills && (
              <article key="life-skills" className="skill-card scroll-reveal">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <LifeSkillsIcon size={18} />
                    </div>
                    <div>
                      <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                        <h3 style={{ fontSize: '1.08rem' }}>Life Skills</h3>
                        <span className="status-tag status-tag-neutral">
                          6 Sections
                        </span>
                      </div>
                      <span className="skill-format-tag">Scenario Practice</span>
                    </div>
                  </div>
                  <div className="skill-level-readout">
                    <span
                      className="level-fraction"
                      aria-label={`Life Skills progress ${lifeSkillsSummary.percent}%`}
                    >
                      {lifeSkillsSummary.percent}%
                    </span>
                    <span className="level-tier-label">
                      {lifeSkillsSummary.completedSections}/{lifeSkillsSummary.totalSections}
                    </span>
                  </div>
                </div>

                <progress
                  className="skill-progress-bar"
                  value={lifeSkillsSummary.percent}
                  max={100}
                  aria-label={`Life Skills completion ${lifeSkillsSummary.percent}%`}
                />

                <p className="skill-status-note">
                  Problem Solving, Decision Making, Critical Thinking, Leadership Skills, Collaboration &amp; Emotional Awareness.
                </p>

                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      playSound('click');
                      onOpenLifeSkills();
                    }}
                  >
                    {lifeSkillsSummary.completedSections > 0 ? 'Continue Life Skills' : 'Open Life Skills'}
                  </button>
                </div>
              </article>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
