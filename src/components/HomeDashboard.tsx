import { useMemo, useState } from 'react';
import { buildMistakeReminders, computeAllSkillCards } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { getMistakeTopic } from '../domain/topics';
import type {
  AllSkill,
  LanguaLabState,
  MistakeRecord,
  StudentTeacherMessage,
} from '../types/domain';
import { MistakeIcon, ResetFiltersIcon, SkillIcon } from './Icons';

export interface HomeDashboardProps {
  state: LanguaLabState;
  teacherMessages?: StudentTeacherMessage[];
  searchQuery: string;
  onOpenSkill: (skill: AllSkill) => void;
  onStartMistakeClearance: (filter?: { assignmentId?: string; sectionNumber?: 1 | 2 | 3 }) => void;
  onMarkMessageRead?: (messageId: string) => void;
}

export function HomeDashboard({
  state,
  teacherMessages = [],
  searchQuery,
  onOpenSkill,
  onStartMistakeClearance,
  onMarkMessageRead,
}: HomeDashboardProps) {
  const [skillFilter, setSkillFilter] = useState<'all' | AllSkill>('all');

  const resetFilters = () => {
    playSound('click');
    setSkillFilter('all');
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const unresolvedMistakes = state.mistakes.filter((m) => m.status === 'unresolved');
  const clearedMistakes = state.mistakes.filter((m) => m.status === 'cleared');
  const reminders = buildMistakeReminders(state.mistakes);

  const allSkillCards = useMemo(() => computeAllSkillCards(state), [state]);

  const visibleSkillCards = useMemo(() => {
    return allSkillCards.filter((card) => {
      if (skillFilter !== 'all' && card.skill !== skillFilter) return false;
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
  }, [allSkillCards, skillFilter, normalizedQuery, state.writingPrompts, state.speakingParagraphs]);

  const overallCompletionPercent = useMemo(() => {
    if (allSkillCards.length === 0) return 0;
    const sum = allSkillCards.reduce((acc, card) => acc + card.completionPercent, 0);
    return Math.round(sum / allSkillCards.length);
  }, [allSkillCards]);

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>Skill Lab</h1>
          <p className="page-subtitle">
            {state.classroomName} · {overallCompletionPercent}% overall completion across 6 skills
          </p>
        </div>

        <div className="page-filters" role="group" aria-label="Filter dashboard">
          <label className="filter-pill-wrap" htmlFor="home-filter-skill">
            <span className="filter-pill-prefix">Skill:</span>
            <select
              id="home-filter-skill"
              className="filter-pill-select"
              value={skillFilter}
              onChange={(e) => {
                playSound('click');
                setSkillFilter(e.target.value as 'all' | AllSkill);
              }}
            >
              <option value="all">All</option>
              <option value="grammar">Grammar</option>
              <option value="vocabulary">Vocabulary</option>
              <option value="listening">Listening</option>
              <option value="reading">Reading</option>
              <option value="writing">Writing</option>
              <option value="speaking">Speaking</option>
            </select>
          </label>

          <button
            type="button"
            className="filter-reset-btn"
            aria-label="Reset dashboard filters"
            title="Reset filters"
            onClick={resetFilters}
          >
            <ResetFiltersIcon size={17} />
          </button>
        </div>
      </div>

      {teacherMessages.length > 0 && (
        <section
          className="panel-card panel-card-emphasis scroll-reveal"
          aria-label="Teacher remarks and warnings"
        >
          <div className="section-header-row" style={{ marginBottom: '12px' }}>
            <h2>Teacher Remarks &amp; Warnings ({teacherMessages.length})</h2>
          </div>

          <ul className="section-breakdown-list">
            {teacherMessages.map((msg) => {
              const isWarning = msg.kind === 'warning';
              return (
                <li
                  key={msg.id}
                  className="section-pill-row"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    padding: '12px 14px',
                    background: isWarning ? 'var(--accent-orange-soft)' : 'var(--bg-card-hover)',
                    border: `1px solid ${isWarning ? 'var(--accent-orange)' : 'var(--border-control)'}`,
                  }}
                >
                  <div className="row-between">
                    <div className="row-wrap">
                      <span
                        className={`status-tag ${isWarning ? 'status-tag-blocked' : 'status-tag-passed'}`}
                      >
                        {isWarning ? 'Teacher Warning' : 'Teacher Remark'}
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

      {unresolvedMistakes.length > 0 && (
        <section className="reminder-banner scroll-reveal" aria-label="Pending mistake reminder">
          <div className="reminder-banner-text">
            <div className="reminder-banner-title">
              <MistakeIcon size={18} />
              <span>
                Reminder: Clear {unresolvedMistakes.length}{' '}
                {unresolvedMistakes.length === 1 ? 'mistake' : 'mistakes'} to pass blocked sections
              </span>
            </div>
            <p className="reminder-banner-sub">
              {reminders[0]?.message ??
                'Pending mistakes block completion until answered accurately.'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-mistake"
            onClick={() => {
              playSound('start');
              onStartMistakeClearance();
            }}
          >
            Clear {unresolvedMistakes.length} Mistake{unresolvedMistakes.length === 1 ? '' : 's'} Now
          </button>
        </section>
      )}

      <div className="home-hero-grid">
        <section className="panel-card scroll-reveal" aria-labelledby="skills-heading">
          <div className="section-header-row">
            <div>
              <h2 id="skills-heading">Skill Progression</h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Open any skill to view accuracy analytics and continue progressive practice.
              </p>
            </div>
            <span className="meta-label">
              {visibleSkillCards.length} {visibleSkillCards.length === 1 ? 'Skill' : 'Skills'}
            </span>
          </div>

          {visibleSkillCards.length === 0 ? (
            <div className="empty-state-box">
              <h3>No Skills Match Current Filter</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                Reset Filters
              </button>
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
                        <h3 style={{ fontSize: '1.08rem' }}>{item.label}</h3>
                        <span className="skill-format-tag">{item.formatLabel}</span>
                      </div>
                    </div>
                    <div className="skill-level-readout">
                      <span
                        className="level-fraction"
                        aria-label={`${item.label} completion ${item.completionPercent}%`}
                      >
                        {item.completionPercent}%
                      </span>
                      <span className="level-tier-label">Completed</span>
                    </div>
                  </div>

                  <progress
                    className="skill-progress-bar"
                    value={item.completionPercent}
                    max={100}
                    aria-label={`${item.label} completion progress ${item.completionPercent}%`}
                  />

                  <p className={`skill-status-note ${item.unresolvedMistakes > 0 ? 'has-warning' : ''}`}>
                    {item.statusNote}
                  </p>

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
            </div>
          )}
        </section>

        <aside className="panel-card panel-card-emphasis scroll-reveal" aria-label="Home Mistake Vault">
          <div className="section-header-row" style={{ marginBottom: '12px' }}>
            <div className="row-wrap">
              <MistakeIcon size={18} />
              <h2>Mistakes</h2>
            </div>
            <span
              className={`count-chip ${unresolvedMistakes.length === 0 ? 'count-chip-clear' : ''}`}
            >
              {unresolvedMistakes.length}
            </span>
          </div>

          {unresolvedMistakes.length === 0 ? (
            <div className="empty-state-box">
              <MistakeIcon size={24} />
              <h3>No Pending Mistakes</h3>
              <p className="muted-copy">
                Missed questions appear here automatically until cleared.
              </p>
              {clearedMistakes.length > 0 && (
                <p className="muted-copy">
                  Cleared history: {clearedMistakes.length} resolved mistake
                  {clearedMistakes.length === 1 ? '' : 's'}.
                </p>
              )}
            </div>
          ) : (
            <div className="stack-sm">
              <div className="stack-xs">
                <h3 style={{ fontSize: '0.96rem' }}>Blocked Sections</h3>
                {reminders.map((rem) => (
                  <div key={rem.key} className="section-pill-row">
                    <span style={{ fontSize: '0.84rem' }}>
                      Sec {rem.sectionNumber} · {rem.assignmentTitle}
                    </span>
                    <button
                      type="button"
                      className="btn btn-mistake btn-sm"
                      onClick={() => {
                        playSound('start');
                        onStartMistakeClearance({
                          assignmentId: rem.assignmentId,
                          sectionNumber: rem.sectionNumber,
                        });
                      }}
                    >
                      Clear ({rem.pendingCount})
                    </button>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem' }}>
                <h3 style={{ fontSize: '0.96rem', marginBottom: '0.45rem' }}>Recent Missed Items</h3>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: '1.1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.4rem',
                    fontSize: '0.86rem',
                  }}
                >
                  {unresolvedMistakes.slice(0, 3).map((m: MistakeRecord) => (
                    <li key={m.id}>
                      <strong>[{m.skill} · {getMistakeTopic(m)}]</strong> {m.prompt.slice(0, 72)}
                      {m.prompt.length > 72 ? '...' : ''}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
