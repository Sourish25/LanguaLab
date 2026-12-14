import { useState } from 'react';
import { buildMistakeReminders } from '../domain/levels';
import { countAvailableByDifficulty } from '../domain/picker';
import type {
  ActiveSkill,
  Assignment,
  AssignmentStatusReport,
  LanguaLabState,
  MistakeRecord,
  SkillLevelReport,
  StudentTab,
} from '../types/domain';
import { MistakeIcon, SkillIcon } from './Icons';

interface HomeDashboardProps {
  state: LanguaLabState;
  skillLevels: SkillLevelReport[];
  assignmentStatuses: Map<string, AssignmentStatusReport>;
  onStartAssignment: (assignment: Assignment) => void;
  onQuickPracticeSkill: (skill: ActiveSkill) => void;
  onStartMistakeClearance: (filter?: { assignmentId?: string; sectionNumber?: 1 | 2 | 3 }) => void;
  onNavigateTab: (tab: StudentTab) => void;
}

export function HomeDashboard({
  state,
  skillLevels,
  assignmentStatuses,
  onStartAssignment,
  onQuickPracticeSkill,
  onStartMistakeClearance,
  onNavigateTab,
}: HomeDashboardProps) {
  const [homeRightTab, setHomeRightTab] = useState<'mistakes' | 'overview'>('mistakes');

  const handleHomeTabKeyDown = (event: React.KeyboardEvent, current: 'mistakes' | 'overview') => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = current === 'mistakes' ? 'overview' : 'mistakes';
      setHomeRightTab(next);
      document.getElementById(`home-tab-${next}`)?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      setHomeRightTab('mistakes');
      document.getElementById('home-tab-mistakes')?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      setHomeRightTab('overview');
      document.getElementById('home-tab-overview')?.focus();
    }
  };

  const unresolvedMistakes = state.mistakes.filter((m) => m.status === 'unresolved');
  const clearedMistakes = state.mistakes.filter((m) => m.status === 'cleared');
  const reminders = buildMistakeReminders(state.mistakes);

  const unseenCounts = countAvailableByDifficulty(
    state.bank,
    ['grammar', 'vocabulary', 'listening', 'reading'],
    state.seenQuestionIds,
    true,
  );
  const totalUnseen = unseenCounts.easy.unseen + unseenCounts.medium.unseen + unseenCounts.hard.unseen;

  return (
    <div>
      {unresolvedMistakes.length > 0 && (
        <section className="reminder-banner" aria-label="Pending mistake reminder">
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
                'Pending mistakes block completion until answered accurately in the Mistakes tab.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-mistake"
              onClick={() => onStartMistakeClearance()}
            >
              Clear {unresolvedMistakes.length} Mistake{unresolvedMistakes.length === 1 ? '' : 's'} Now
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigateTab('mistakes')}
            >
              Review Mistakes Tab
            </button>
          </div>
        </section>
      )}

      <div className="home-hero-grid">
        <section className="panel-card" aria-labelledby="skills-heading">
          <div className="section-header-row">
            <div>
              <h1 id="skills-heading">Skill Proficiency Levels</h1>
              <p className="muted-copy">
                {state.classroomName} ({state.classroomCode}) · Active modules rated out of 4
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onNavigateTab('assessments')}
            >
              Build Custom 3-Section Test
            </button>
          </div>

          <div className="skills-grid">
            {skillLevels.map((item) => (
              <article key={item.skill} className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <SkillIcon skill={item.skill} size={18} />
                    </div>
                    <div>
                      <h2 style={{ fontSize: '1.08rem' }}>{item.label}</h2>
                      <span className="skill-format-tag">{item.formatLabel}</span>
                    </div>
                  </div>
                  <div className="skill-level-readout">
                    <span
                      className="level-fraction"
                      aria-label={`${item.label} level ${item.level} out of 4`}
                    >
                      {item.level} / {item.maxLevel}
                    </span>
                    <span className="level-tier-label">{item.tierName}</span>
                  </div>
                </div>

                <div
                  className="level-segments"
                  role="progressbar"
                  aria-label={`${item.label} proficiency out of 4`}
                  aria-valuenow={item.level}
                  aria-valuemin={0}
                  aria-valuemax={4}
                >
                  {[1, 2, 3, 4].map((step) => (
                    <span
                      key={step}
                      className={`level-segment ${step <= item.level ? 'filled' : ''}`}
                    />
                  ))}
                </div>

                <div className="skill-metrics-row">
                  <span>Answered: {item.answeredCount}</span>
                  <span>
                    Accuracy: {item.accuracyPercent === null ? 'Not yet rated' : `${item.accuracyPercent}%`}
                  </span>
                  <span>Pending mistakes: {item.unresolvedMistakes}</span>
                </div>

                <p className={`skill-status-note ${item.unresolvedMistakes > 0 ? 'has-warning' : ''}`}>
                  {item.statusNote}
                </p>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onQuickPracticeSkill(item.skill)}
                  >
                    Practice {item.label}
                  </button>
                  {item.unresolvedMistakes > 0 && (
                    <button
                      type="button"
                      className="btn btn-mistake btn-sm"
                      onClick={() => onNavigateTab('mistakes')}
                    >
                      Clear {item.unresolvedMistakes} Mistake{item.unresolvedMistakes === 1 ? '' : 's'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div className="future-skills-note">
            <span>
              <strong>Excluded for now:</strong> Speaking and Writing modules will be added in a later phase. Proficiency totals reflect Grammar, Vocabulary, Listening, and Reading.
            </span>
          </div>
        </section>

        <aside className="panel-card panel-card-emphasis" aria-label="Home Mistake Vault">
          <div className="tablist-bar" role="tablist" aria-label="Home workspace tabs">
            <button
              type="button"
              role="tab"
              id="home-tab-mistakes"
              aria-controls="home-panel-mistakes"
              className="tab-btn"
              aria-selected={homeRightTab === 'mistakes'}
              tabIndex={homeRightTab === 'mistakes' ? 0 : -1}
              onKeyDown={(e) => handleHomeTabKeyDown(e, 'mistakes')}
              onClick={() => setHomeRightTab('mistakes')}
            >
              <MistakeIcon size={16} />
              <span>Mistakes</span>
              <span
                className={`count-chip ${unresolvedMistakes.length === 0 ? 'count-chip-clear' : ''}`}
              >
                {unresolvedMistakes.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              id="home-tab-overview"
              aria-controls="home-panel-overview"
              className="tab-btn"
              aria-selected={homeRightTab === 'overview'}
              tabIndex={homeRightTab === 'overview' ? 0 : -1}
              onKeyDown={(e) => handleHomeTabKeyDown(e, 'overview')}
              onClick={() => setHomeRightTab('overview')}
            >
              <span>Bank &amp; Progress</span>
            </button>
          </div>

          {homeRightTab === 'mistakes' ? (
            <div id="home-panel-mistakes" role="tabpanel" aria-labelledby="home-tab-mistakes" className="tab-panel-body">
              {unresolvedMistakes.length === 0 ? (
                <div className="empty-state-box">
                  <MistakeIcon size={24} />
                  <h3>No Pending Mistakes</h3>
                  <p className="muted-copy">
                    Any question you miss during a test is stored here automatically until you clear it to pass that section.
                  </p>
                  {clearedMistakes.length > 0 && (
                    <p className="muted-copy">
                      Cleared history: {clearedMistakes.length} resolved mistake
                      {clearedMistakes.length === 1 ? '' : 's'}.
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onNavigateTab('mistakes')}
                  >
                    View Mistake History
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <p className="muted-copy">
                    {unresolvedMistakes.length} unresolved{' '}
                    {unresolvedMistakes.length === 1 ? 'problem' : 'problems'} blocking section pass status:
                  </p>

                  {reminders.map((rem) => (
                    <div
                      key={rem.key}
                      style={{
                        padding: '0.85rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--accent-mistake-soft)',
                        border: '1px solid var(--accent-mistake)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem',
                      }}
                    >
                      <strong style={{ color: 'var(--accent-mistake-text)', fontSize: '0.9rem' }}>
                        Section {rem.sectionNumber} ({rem.difficulty}) · {rem.assignmentTitle}
                      </strong>
                      <span style={{ fontSize: '0.85rem' }}>{rem.message}</span>
                      <div>
                        <button
                          type="button"
                          className="btn btn-mistake btn-sm"
                          onClick={() =>
                            onStartMistakeClearance({
                              assignmentId: rem.assignmentId,
                              sectionNumber: rem.sectionNumber,
                            })
                          }
                        >
                          Clear Section {rem.sectionNumber} ({rem.pendingCount})
                        </button>
                      </div>
                    </div>
                  ))}

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem' }}>
                    <h3 style={{ fontSize: '0.96rem', marginBottom: '0.45rem' }}>Recent Missed Items</h3>
                    <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.86rem' }}>
                      {unresolvedMistakes.slice(0, 3).map((m: MistakeRecord) => (
                        <li key={m.id}>
                          <strong>[{m.skill}]</strong> {m.prompt.slice(0, 78)}
                          {m.prompt.length > 78 ? '...' : ''}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onStartMistakeClearance()}
                    >
                      Clear All Pending Mistakes
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onNavigateTab('mistakes')}
                    >
                      Open Mistakes Tab
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div id="home-panel-overview" role="tabpanel" aria-labelledby="home-tab-overview" className="tab-panel-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <p className="muted-copy">
                  Unique unseen questions remaining in bank (zero repetition enforced across tests):
                </p>
                <div className="section-pill-row">
                  <span>Section 1 Pool (Easy)</span>
                  <strong>
                    {unseenCounts.easy.unseen} / {unseenCounts.easy.total} unseen
                  </strong>
                </div>
                <div className="section-pill-row">
                  <span>Section 2 Pool (Medium)</span>
                  <strong>
                    {unseenCounts.medium.unseen} / {unseenCounts.medium.total} unseen
                  </strong>
                </div>
                <div className="section-pill-row">
                  <span>Section 3 Pool (Hard)</span>
                  <strong>
                    {unseenCounts.hard.unseen} / {unseenCounts.hard.total} unseen
                  </strong>
                </div>
                <div className="section-pill-row">
                  <span>Total Unseen Bank Capacity</span>
                  <strong>
                    {totalUnseen} / {state.bank.length}
                  </strong>
                </div>
                <p className="muted-copy">
                  Completed tests: {state.attempts.length} · Resolved mistakes: {clearedMistakes.length}
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>

      <section aria-labelledby="assigned-tests-heading">
        <div className="section-header-row">
          <div>
            <h2 id="assigned-tests-heading">Classroom 3-Section Assessments</h2>
            <p className="muted-copy">
              Questions are distributed across 3 difficulty sections and drawn without repetition from the bank.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigateTab('assessments')}
          >
            All Assessments &amp; Custom Builder
          </button>
        </div>

        {state.assignments.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Assignments Published Yet</h3>
            <p className="muted-copy">
              Switch to Teacher mode to create a 3-section test, or build a custom practice session.
            </p>
          </div>
        ) : (
          <div className="assignments-stack">
            {state.assignments.map((assignment) => {
              const statusReport = assignmentStatuses.get(assignment.id);
              const totalCount = assignment.sections.reduce((acc, s) => acc + s.questionCount, 0);

              return (
                <article key={assignment.id} className="assignment-card">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <h3 style={{ fontSize: '1.12rem' }}>{assignment.title}</h3>
                      {statusReport?.status === 'blocked' && (
                        <span className="status-tag status-tag-blocked">
                          Blocked ({statusReport.blockingMistakes})
                        </span>
                      )}
                      {statusReport?.status === 'passed' && (
                        <span className="status-tag status-tag-passed">Passed</span>
                      )}
                      {(!statusReport || statusReport.status === 'not-started') && (
                        <span className="status-tag status-tag-neutral">{totalCount} Qs</span>
                      )}
                    </div>

                    <p className="muted-copy" style={{ fontSize: '0.88rem' }}>
                      {assignment.description}
                    </p>

                    <ul className="section-breakdown-list" aria-label={`Section distribution for ${assignment.title}`}>
                      {assignment.sections.map((sec) => {
                        const secStat = statusReport?.sectionStatuses.find(
                          (s) => s.sectionNumber === sec.sectionNumber,
                        );
                        return (
                          <li key={sec.sectionNumber} className="section-pill-row">
                            <span>
                              {sec.label} ({sec.difficulty})
                            </span>
                            <span>
                              <strong>{sec.questionCount} Qs</strong>
                              {secStat?.status === 'blocked' && (
                                <span style={{ color: 'var(--accent-mistake-text)', marginLeft: '0.45rem', fontWeight: 700 }}>
                                  ({secStat.blockingMistakes} to clear)
                                </span>
                              )}
                              {secStat?.status === 'passed' && (
                                <span style={{ color: 'var(--status-pass-text)', marginLeft: '0.45rem', fontWeight: 700 }}>
                                  (Passed)
                                </span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onStartAssignment(assignment)}
                    >
                      {statusReport?.hasAttempt ? 'Take New Unique Attempt' : 'Start 3-Section Assessment'}
                    </button>
                    {statusReport && statusReport.blockingMistakes > 0 && (
                      <button
                        type="button"
                        className="btn btn-mistake"
                        onClick={() => onStartMistakeClearance({ assignmentId: assignment.id })}
                      >
                        Clear {statusReport.blockingMistakes} Mistake
                        {statusReport.blockingMistakes === 1 ? '' : 's'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
