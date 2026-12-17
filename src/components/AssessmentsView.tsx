import { useMemo, useState } from 'react';
import { ACTIVE_SKILLS, computeAttemptStatuses, SKILL_META } from '../domain/levels';
import {
  countAvailableByDifficulty,
  getActiveProgressiveDifficulty,
} from '../domain/picker';
import { playSound } from '../domain/soundFx';
import type {
  ActiveSkill,
  Assignment,
  AssignmentStatusReport,
  LanguaLabState,
} from '../types/domain';
import { ResetFiltersIcon } from './Icons';

export interface AssessmentsViewProps {
  state: LanguaLabState;
  assignmentStatuses: Map<string, AssignmentStatusReport>;
  searchQuery?: string;
  onStartAssignment: (assignment: Assignment) => void;
  onStartCustomProgressive: (payload: {
    title: string;
    skills: ActiveSkill[];
    questionCount: number;
  }) => void;
  onStartMistakeClearance: (assignmentId: string) => void;
  onResetSeenCycle: (skills?: ActiveSkill[]) => void;
}

export function AssessmentsView({
  state,
  assignmentStatuses,
  searchQuery = '',
  onStartAssignment,
  onStartCustomProgressive,
  onStartMistakeClearance,
  onResetSeenCycle,
}: AssessmentsViewProps) {
  const [selectedSkills, setSelectedSkills] = useState<ActiveSkill[]>([...ACTIVE_SKILLS]);
  const [questionCount, setQuestionCount] = useState(12);
  const [customTitle, setCustomTitle] = useState('Progressive Custom Practice');
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [cycleNotice, setCycleNotice] = useState<string | null>(null);

  const [skillFilter, setSkillFilter] = useState<'all' | ActiveSkill>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'blocked' | 'passed' | 'not-started'>('all');

  const available = countAvailableByDifficulty(
    state.bank,
    selectedSkills,
    state.seenQuestionIds,
    true,
  );
  const availableTotalBank =
    available.easy.total + available.medium.total + available.hard.total;
  const unlockedForSelectedSkills = useMemo(() => {
    let count = 0;
    for (const skill of selectedSkills) {
      const activeDiff = getActiveProgressiveDifficulty(
        state.bank,
        skill,
        state.skillStats[skill],
        state.mistakes,
      );
      if (activeDiff !== null) {
        const correctSet = new Set(state.skillStats[skill].correctIds);
        const unresolvedSet = new Set(
          state.mistakes
            .filter((m) => m.skill === skill && m.status === 'unresolved')
            .map((m) => m.questionId),
        );
        count += state.bank.filter(
          (q) =>
            q.skill === skill &&
            q.difficulty === activeDiff &&
            (!correctSet.has(q.id) || unresolvedSet.has(q.id)),
        ).length;
      } else {
        for (const reviewDiff of ['hard', 'medium', 'easy'] as const) {
          const reviewCount = state.bank.filter(
            (q) => q.skill === skill && q.difficulty === reviewDiff,
          ).length;
          if (reviewCount > 0) {
            count += reviewCount;
            break;
          }
        }
      }
    }
    return count;
  }, [selectedSkills, state.bank, state.skillStats, state.mistakes]);
  const attemptReports = useMemo(
    () => computeAttemptStatuses(state.attempts, state.mistakes),
    [state.attempts, state.mistakes],
  );

  const questionSkillById = useMemo(() => {
    const map = new Map<string, ActiveSkill>();
    for (const q of state.bank) {
      map.set(q.id, q.skill);
    }
    return map;
  }, [state.bank]);

  const assignmentById = useMemo(() => {
    const map = new Map<string, Assignment>();
    for (const assignment of state.assignments) {
      map.set(assignment.id, assignment);
    }
    return map;
  }, [state.assignments]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasActiveFilters = skillFilter !== 'all' || statusFilter !== 'all';

  const resetFilters = () => {
    playSound('click');
    setSkillFilter('all');
    setStatusFilter('all');
  };

  const visibleAssignments = useMemo(() => {
    return state.assignments.filter((assignment) => {
      if (skillFilter !== 'all' && !assignment.skills.includes(skillFilter)) {
        return false;
      }
      if (statusFilter !== 'all') {
        const status = assignmentStatuses.get(assignment.id)?.status ?? 'not-started';
        if (status !== statusFilter) return false;
      }
      if (normalizedQuery) {
        const haystack = `${assignment.title} ${assignment.description} ${assignment.skills.join(' ')}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [state.assignments, skillFilter, statusFilter, assignmentStatuses, normalizedQuery]);

  const visibleAttemptReports = useMemo(() => {
    return attemptReports.filter((report) => {
      const { attempt, status, sectionStatuses } = report;
      if (skillFilter !== 'all') {
        const hasSkillInQuestions = attempt.questionIds.some(
          (id) => questionSkillById.get(id) === skillFilter,
        );
        const linkedAssignment = assignmentById.get(attempt.assignmentId);
        const hasSkillInAssignment = linkedAssignment?.skills.includes(skillFilter) ?? false;
        const matchesTitle = attempt.assignmentTitle.toLowerCase().includes(skillFilter);
        if (!hasSkillInQuestions && !hasSkillInAssignment && !matchesTitle) return false;
      }
      if (statusFilter !== 'all') {
        if (statusFilter === 'not-started') return false;
        if (status !== statusFilter) return false;
      }
      if (normalizedQuery) {
        const sectionText = sectionStatuses.map((s) => `section ${s.sectionNumber}`).join(' ');
        const haystack = `${attempt.assignmentTitle} ${status} ${sectionText}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [attemptReports, skillFilter, statusFilter, normalizedQuery, questionSkillById, assignmentById]);

  const toggleSkill = (skill: ActiveSkill) => {
    playSound('select');
    setValidationMsg(null);
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill],
    );
  };

  const applyPreset = (count: number, label: string) => {
    playSound('select');
    setQuestionCount(count);
    setCustomTitle(label);
    setValidationMsg(null);
  };

  const handleLaunchCustom = (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedSkills.length === 0) {
      playSound('error');
      setValidationMsg('Select at least one skill (Grammar, Vocabulary, Listening, or Reading).');
      return;
    }
    if (questionCount <= 0) {
      playSound('error');
      setValidationMsg('Select at least 1 question for your custom practice.');
      return;
    }
    playSound('start');

    onStartCustomProgressive({
      title: customTitle.trim() || 'Progressive Custom Practice',
      skills: selectedSkills,
      questionCount,
    });
  };

  const handleResetHistory = () => {
    onResetSeenCycle(selectedSkills.length > 0 ? selectedSkills : undefined);
    setCycleNotice('Question history cleared for selected skills. Fresh unseen pool is ready.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>Assessments</h1>
          <p className="page-subtitle">
            {state.classroomName} · Progressive practice, classroom tests, and pass history
          </p>
        </div>

        <div className="page-filters" role="group" aria-label="Filter assessments">
          <label className="filter-pill-wrap" htmlFor="assessments-filter-skill">
            <span className="filter-pill-prefix">Skill:</span>
            <select
              id="assessments-filter-skill"
              className="filter-pill-select"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value as 'all' | ActiveSkill)}
            >
              <option value="all">All</option>
              <option value="grammar">Grammar</option>
              <option value="vocabulary">Vocabulary</option>
              <option value="listening">Listening</option>
              <option value="reading">Reading</option>
            </select>
          </label>

          <label className="filter-pill-wrap" htmlFor="assessments-filter-status">
            <span className="filter-pill-prefix">Status:</span>
            <select
              id="assessments-filter-status"
              className="filter-pill-select"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'blocked' | 'passed' | 'not-started')
              }
            >
              <option value="all">All</option>
              <option value="blocked">Blocked</option>
              <option value="passed">Passed</option>
              <option value="not-started">Not Started</option>
            </select>
          </label>

          <button
            type="button"
            className="filter-reset-btn"
            aria-label="Reset assessment filters"
            title="Reset filters"
            onClick={resetFilters}
          >
            <ResetFiltersIcon size={17} />
          </button>
        </div>
      </div>

      <section className="panel-card scroll-reveal" aria-labelledby="custom-builder-heading">
        <div className="section-header-row">
          <div>
            <h2 id="custom-builder-heading" tabIndex={-1} style={{ textTransform: 'uppercase' }}>
              Progressive Practice Builder
            </h2>
            <p className="muted-copy">
              Questions advance automatically based on your skill progression, unlocking higher banks after lower banks are completed.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => applyPreset(12, 'Quick 12-Problem Practice')}
            >
              Preset: 12 Qs
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => applyPreset(30, 'Standard 30-Problem Assessment')}
            >
              Preset: 30 Qs
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => applyPreset(60, 'Extended 60-Problem Challenge')}
            >
              Preset: 60 Qs
            </button>
          </div>
        </div>

        <form onSubmit={handleLaunchCustom} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          <div className="responsive-two-col">
            <div className="field-group">
              <label htmlFor="custom-test-title">Session Title</label>
              <input
                id="custom-test-title"
                type="text"
                className="field-control"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="custom-question-count">Question Count</label>
              <input
                id="custom-question-count"
                type="number"
                min={1}
                max={200}
                className="field-control"
                style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}
                value={questionCount}
                onChange={(e) => setQuestionCount(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
              />
            </div>
          </div>

          <span
            className="field-hint"
            style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}
          >
            Unlocked in current stage(s): {unlockedForSelectedSkills} · Total bank: {availableTotalBank}
          </span>

          <fieldset
            style={{
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-tile)',
              background: 'var(--bg-card-hover)',
              padding: '14px 16px',
              margin: 0,
            }}
          >
            <legend
              style={{
                fontWeight: 700,
                fontSize: '0.88rem',
                color: 'var(--text-primary)',
                padding: '0 6px',
              }}
            >
              MCQ Skills Included
            </legend>
            <div className="responsive-two-col" style={{ marginTop: '6px' }}>
              {ACTIVE_SKILLS.map((skill) => {
                const isSelected = selectedSkills.includes(skill);
                return (
                  <label
                    key={skill}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      minBlockSize: '44px',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-control)',
                      background: isSelected ? 'var(--accent-lime-soft)' : 'var(--bg-pill)',
                      border: `1px solid ${isSelected ? 'var(--accent-lime)' : 'var(--border-control)'}`,
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSkill(skill)}
                      style={{
                        inlineSize: '1.1rem',
                        blockSize: '1.1rem',
                        accentColor: 'var(--accent-lime)',
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ fontSize: '0.9rem' }}>
                      <strong>{SKILL_META[skill].label}</strong>{' '}
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                        ({SKILL_META[skill].formatLabel})
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {validationMsg && (
            <p role="alert" className="alert-inline-error">
              {validationMsg}
            </p>
          )}
          {cycleNotice && (
            <p role="status" className="alert-inline-pass">
              {cycleNotice}
            </p>
          )}

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="submit" className="btn btn-primary">
              Launch Progressive Practice ({questionCount} Requested)
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleResetHistory}>
              Start New Question Cycle ({state.seenQuestionIds.length} seen)
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="published-assessments-heading">
        <div className="section-header-row">
          <div>
            <h2 id="published-assessments-heading" style={{ textTransform: 'uppercase' }}>
              Published Classroom Tests
            </h2>
            <p className="muted-copy">
              Teacher-assigned and curriculum tests organized across sequential progression sections.
            </p>
          </div>
        </div>

        {state.assignments.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Assignments Published Yet</h3>
            <p className="muted-copy">
              Sign in with a Teacher ID to publish a 3-section test, or launch a custom practice session above.
            </p>
          </div>
        ) : visibleAssignments.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Assessments Match Current Filters</h3>
            <p className="muted-copy">
              Adjust your search query or filter dropdowns to view available classroom assessments.
            </p>
            {hasActiveFilters && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="assignments-stack">
            {visibleAssignments.map((assignment) => {
              const report = assignmentStatuses.get(assignment.id);
              const total = assignment.sections.reduce((acc, s) => acc + s.questionCount, 0);

              return (
                <article key={assignment.id} className="assignment-card scroll-reveal">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                      }}
                    >
                      <h3 style={{ fontSize: '1.12rem' }}>{assignment.title}</h3>
                      {report?.status === 'blocked' && (
                        <span className="status-tag status-tag-blocked">
                          Blocked ({report.blockingMistakes})
                        </span>
                      )}
                      {report?.status === 'passed' && (
                        <span className="status-tag status-tag-passed">Passed</span>
                      )}
                      {(!report || report.status === 'not-started') && (
                        <span className="status-tag status-tag-neutral">{total} Qs</span>
                      )}
                    </div>
                    <p className="muted-copy" style={{ fontSize: '0.88rem' }}>
                      {assignment.description}
                    </p>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Skills: {assignment.skills.map((s) => SKILL_META[s].label).join(', ')}
                    </p>
                    <ul
                      className="section-breakdown-list"
                      aria-label={`Section distribution for ${assignment.title}`}
                    >
                      {assignment.sections.map((sec) => {
                        const secStat = report?.sectionStatuses.find(
                          (s) => s.sectionNumber === sec.sectionNumber,
                        );
                        return (
                          <li key={sec.sectionNumber} className="section-pill-row">
                            <span>{sec.label}</span>
                            <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                              <strong>{sec.questionCount} Qs</strong>
                              {secStat?.status === 'blocked' && (
                                <span
                                  style={{
                                    color: 'var(--accent-orange-text)',
                                    marginLeft: '0.45rem',
                                    fontWeight: 700,
                                  }}
                                >
                                  ({secStat.blockingMistakes} to clear)
                                </span>
                              )}
                              {secStat?.status === 'passed' && (
                                <span
                                  style={{
                                    color: 'var(--accent-lime-text)',
                                    marginLeft: '0.45rem',
                                    fontWeight: 700,
                                  }}
                                >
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
                      onClick={() => {
                        playSound('start');
                        onStartAssignment(assignment);
                      }}
                    >
                      Start Assessment
                    </button>
                    {report && report.blockingMistakes > 0 && (
                      <button
                        type="button"
                        className="btn btn-mistake"
                        onClick={() => {
                          playSound('start');
                          onStartMistakeClearance(assignment.id);
                        }}
                      >
                        Clear Blocking Mistakes ({report.blockingMistakes})
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="attempt-history-heading">
        <div className="section-header-row">
          <div>
            <h2 id="attempt-history-heading" style={{ textTransform: 'uppercase' }}>
              Completed Tests &amp; Section Pass Status
            </h2>
            <p className="muted-copy">
              Tracks every classroom, custom 3-section, and skill practice attempt. Clearing pending mistakes turns blocked sections to Passed.
            </p>
          </div>
        </div>

        {attemptReports.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Completed Assessments Yet</h3>
            <p className="muted-copy">
              Launch a custom 3-section practice or classroom test above to record section scores and mistake clearance status.
            </p>
          </div>
        ) : visibleAttemptReports.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Attempt History Matches Current Filters</h3>
            <p className="muted-copy">
              Adjust your search query or filter dropdowns to inspect recorded assessment attempts.
            </p>
            {hasActiveFilters && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="assignments-stack">
            {visibleAttemptReports.map(({ attempt, blockingMistakes, status, sectionStatuses }) => (
              <article key={attempt.id} className="assignment-card scroll-reveal">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                    }}
                  >
                    <h3 style={{ fontSize: '1.08rem' }}>{attempt.assignmentTitle}</h3>
                    <span className={`status-tag ${status === 'blocked' ? 'status-tag-blocked' : 'status-tag-passed'}`}>
                      {status === 'blocked' ? `Blocked (${blockingMistakes})` : 'Passed'}
                    </span>
                  </div>
                  <p
                    className="muted-copy"
                    style={{
                      fontSize: '0.86rem',
                      fontFamily: 'var(--font-mono)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    Score: {attempt.correctCount} / {attempt.totalQuestions} (
                    {Math.round((attempt.correctCount / Math.max(1, attempt.totalQuestions)) * 100)}%)
                  </p>
                  <ul className="section-breakdown-list">
                    {sectionStatuses.map((sec) => (
                      <li key={sec.sectionNumber} className="section-pill-row">
                        <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                          Sec {sec.sectionNumber}: {sec.correctCount}/{sec.totalQuestions}
                        </span>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 700,
                            color: sec.status === 'blocked' ? 'var(--accent-orange-text)' : 'var(--accent-lime-text)',
                          }}
                        >
                          {sec.status === 'blocked' ? `${sec.blockingMistakes} to clear` : 'Passed'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {blockingMistakes > 0 && (
                  <div>
                    <button
                      type="button"
                      className="btn btn-mistake btn-sm"
                      onClick={() => onStartMistakeClearance(attempt.assignmentId)}
                    >
                      Clear {blockingMistakes} Blocking Mistake{blockingMistakes === 1 ? '' : 's'}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
