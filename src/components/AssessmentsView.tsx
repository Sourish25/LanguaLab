import { useMemo, useState } from 'react';
import { ACTIVE_SKILLS, computeAttemptStatuses, SKILL_META } from '../domain/levels';
import { countAvailableByDifficulty } from '../domain/picker';
import type {
  ActiveSkill,
  Assignment,
  AssignmentStatusReport,
  LanguaLabState,
} from '../types/domain';

interface AssessmentsViewProps {
  state: LanguaLabState;
  assignmentStatuses: Map<string, AssignmentStatusReport>;
  onStartAssignment: (assignment: Assignment) => void;
  onStartMistakeClearance: (assignmentId: string) => void;
  onResetSeenCycle: (skills?: ActiveSkill[]) => void;
}

export function AssessmentsView({
  state,
  assignmentStatuses,
  onStartAssignment,
  onStartMistakeClearance,
  onResetSeenCycle,
}: AssessmentsViewProps) {
  const [selectedSkills, setSelectedSkills] = useState<ActiveSkill[]>([...ACTIVE_SKILLS]);
  const [sec1Count, setSec1Count] = useState(4);
  const [sec2Count, setSec2Count] = useState(4);
  const [sec3Count, setSec3Count] = useState(4);
  const [customTitle, setCustomTitle] = useState('Custom 3-Section Practice');
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [cycleNotice, setCycleNotice] = useState<string | null>(null);

  const available = countAvailableByDifficulty(
    state.bank,
    selectedSkills,
    state.seenQuestionIds,
    true,
  );
  const attemptReports = useMemo(
    () => computeAttemptStatuses(state.attempts, state.mistakes),
    [state.attempts, state.mistakes],
  );

  const toggleSkill = (skill: ActiveSkill) => {
    setValidationMsg(null);
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill],
    );
  };

  const applyPreset = (eCount: number, mCount: number, hCount: number, label: string) => {
    setSec1Count(eCount);
    setSec2Count(mCount);
    setSec3Count(hCount);
    setCustomTitle(label);
    setValidationMsg(null);
  };

  const handleLaunchCustom = (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedSkills.length === 0) {
      setValidationMsg('Select at least one skill (Grammar, Vocabulary, Listening, or Reading).');
      return;
    }
    const total = sec1Count + sec2Count + sec3Count;
    if (total <= 0) {
      setValidationMsg('Distribute at least 1 question across the 3 sections.');
      return;
    }

    const customAssignment: Assignment = {
      id: `custom-${Date.now()}`,
      title: customTitle.trim() || 'Custom 3-Section Practice',
      description: `Student-configured 3-section test (${sec1Count} Easy / ${sec2Count} Medium / ${sec3Count} Hard) drawn without repetition.`,
      skills: selectedSkills,
      sections: [
        { sectionNumber: 1, label: 'Section 1: Foundation', difficulty: 'easy', questionCount: sec1Count },
        { sectionNumber: 2, label: 'Section 2: Core Proficiency', difficulty: 'medium', questionCount: sec2Count },
        { sectionNumber: 3, label: 'Section 3: Mastery Challenge', difficulty: 'hard', questionCount: sec3Count },
      ],
      createdBy: 'curriculum',
      createdAt: new Date().toISOString(),
      preventRepeat: true,
    };

    onStartAssignment(customAssignment);
  };

  const handleResetHistory = () => {
    onResetSeenCycle(selectedSkills.length > 0 ? selectedSkills : undefined);
    setCycleNotice('Question history cleared for selected skills. Fresh unseen pool is ready.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
      <section className="panel-card" aria-labelledby="custom-builder-heading">
        <div className="section-header-row">
          <div>
            <h1 id="custom-builder-heading">3-Section Assessment Builder</h1>
            <p className="muted-copy">
              Distribute questions across Section 1 (Easy), Section 2 (Medium), and Section 3 (Hard). Questions are picked from the bank with zero repetition.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => applyPreset(4, 4, 4, 'Quick 12-Problem 3-Section Mix')}
            >
              Preset: 12 Qs (4 / 4 / 4)
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => applyPreset(10, 10, 10, 'Standard 30-Problem Assessment')}
            >
              Preset: 30 Qs (10 / 10 / 10)
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => applyPreset(34, 34, 32, 'Full 100-Problem Challenge')}
            >
              Preset: 100 Qs (34 / 34 / 32)
            </button>
          </div>
        </div>

        <form onSubmit={handleLaunchCustom} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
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

          <fieldset style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.9rem' }}>
            <legend style={{ fontWeight: 700, padding: '0 0.4rem' }}>
              Active Skills Included (Speaking &amp; Writing excluded for now)
            </legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', marginTop: '0.35rem' }}>
              {ACTIVE_SKILLS.map((skill) => (
                <label
                  key={skill}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', minBlockSize: '44px', cursor: 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={selectedSkills.includes(skill)}
                    onChange={() => toggleSkill(skill)}
                    style={{ inlineSize: '1.1rem', blockSize: '1.1rem', accentColor: 'var(--brand-primary)' }}
                  />
                  <span>
                    <strong>{SKILL_META[skill].label}</strong> ({SKILL_META[skill].formatLabel})
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(210px, 100%), 1fr))',
              gap: '1rem',
            }}
          >
            <div className="field-group">
              <label htmlFor="sec1-count">Section 1 (Easy) Count</label>
              <span className="field-hint">
                Unseen available: {available.easy.unseen} / {available.easy.total}
              </span>
              <input
                id="sec1-count"
                type="number"
                min={0}
                max={200}
                className="field-control"
                value={sec1Count}
                onChange={(e) => setSec1Count(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="field-group">
              <label htmlFor="sec2-count">Section 2 (Medium) Count</label>
              <span className="field-hint">
                Unseen available: {available.medium.unseen} / {available.medium.total}
              </span>
              <input
                id="sec2-count"
                type="number"
                min={0}
                max={200}
                className="field-control"
                value={sec2Count}
                onChange={(e) => setSec2Count(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>

            <div className="field-group">
              <label htmlFor="sec3-count">Section 3 (Hard) Count</label>
              <span className="field-hint">
                Unseen available: {available.hard.unseen} / {available.hard.total}
              </span>
              <input
                id="sec3-count"
                type="number"
                min={0}
                max={200}
                className="field-control"
                value={sec3Count}
                onChange={(e) => setSec3Count(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>

          {validationMsg && (
            <p role="alert" className="field-error field-error-visible">
              {validationMsg}
            </p>
          )}
          {cycleNotice && (
            <p role="status" className="muted-copy" style={{ color: 'var(--status-pass-text)', fontWeight: 600 }}>
              {cycleNotice}
            </p>
          )}

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="submit" className="btn btn-primary">
              Launch 3-Section Practice ({sec1Count + sec2Count + sec3Count} Requested)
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
            <h2 id="published-assessments-heading">Published Classroom Tests</h2>
            <p className="muted-copy">
              Teacher-assigned and curriculum tests distributed across 3 difficulty tiers.
            </p>
          </div>
        </div>

        <div className="assignments-stack">
          {state.assignments.map((assignment) => {
            const report = assignmentStatuses.get(assignment.id);
            const total = assignment.sections.reduce((acc, s) => acc + s.questionCount, 0);

            return (
              <article key={assignment.id} className="assignment-card">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <h3 style={{ fontSize: '1.1rem' }}>{assignment.title}</h3>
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
                  <ul className="section-breakdown-list">
                    {assignment.sections.map((sec) => (
                      <li key={sec.sectionNumber} className="section-pill-row">
                        <span>{sec.label}</span>
                        <strong>
                          {sec.questionCount} {sec.difficulty} Qs
                        </strong>
                      </li>
                    ))}
                  </ul>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onStartAssignment(assignment)}
                  >
                    Start Assessment
                  </button>
                  {report && report.blockingMistakes > 0 && (
                    <button
                      type="button"
                      className="btn btn-mistake"
                      onClick={() => onStartMistakeClearance(assignment.id)}
                    >
                      Clear Blocking Mistakes ({report.blockingMistakes})
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="attempt-history-heading">
        <div className="section-header-row">
          <div>
            <h2 id="attempt-history-heading">Completed Tests &amp; Section Pass Status</h2>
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
        ) : (
          <div className="assignments-stack">
            {attemptReports.map(({ attempt, blockingMistakes, status, sectionStatuses }) => (
              <article key={attempt.id} className="assignment-card">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <h3 style={{ fontSize: '1.05rem' }}>{attempt.assignmentTitle}</h3>
                    <span className={`status-tag ${status === 'blocked' ? 'status-tag-blocked' : 'status-tag-passed'}`}>
                      {status === 'blocked' ? `Blocked (${blockingMistakes})` : 'Passed'}
                    </span>
                  </div>
                  <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                    Score: {attempt.correctCount} / {attempt.totalQuestions} (
                    {Math.round((attempt.correctCount / Math.max(1, attempt.totalQuestions)) * 100)}%)
                  </p>
                  <ul className="section-breakdown-list">
                    {sectionStatuses.map((sec) => (
                      <li key={sec.sectionNumber} className="section-pill-row">
                        <span>
                          Sec {sec.sectionNumber} ({sec.difficulty}): {sec.correctCount}/{sec.totalQuestions}
                        </span>
                        <span
                          style={{
                            fontWeight: 700,
                            color: sec.status === 'blocked' ? 'var(--accent-mistake-text)' : 'var(--status-pass-text)',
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
