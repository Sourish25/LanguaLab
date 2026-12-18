import { useMemo } from 'react';
import { normalizeAccessId } from '../domain/accessIds';
import { computeAttemptStatuses, SKILL_META } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { formatDueDateLabel, isDueDateOverdue } from '../domain/time';
import type {
  ActiveSkill,
  Assignment,
  AssignmentStatusReport,
  LanguaLabState,
} from '../types/domain';

export interface AssessmentsViewProps {
  state: LanguaLabState;
  assignmentStatuses: Map<string, AssignmentStatusReport>;
  studentTeacherId?: string;
  searchQuery?: string;
  onStartAssignment: (assignment: Assignment) => void;
  onStartCustomProgressive?: (payload: {
    title: string;
    skills: ActiveSkill[];
    questionCount: number;
  }) => void;
  onStartMistakeClearance: (assignmentId: string) => void;
  onResetSeenCycle?: (skills?: ActiveSkill[]) => void;
}

export function AssessmentsView({
  state,
  assignmentStatuses,
  studentTeacherId,
  searchQuery = '',
  onStartAssignment,
  onStartMistakeClearance,
}: AssessmentsViewProps) {
  const teacherAssignments = useMemo(() => {
    const normStudentTeacher = studentTeacherId ? normalizeAccessId(studentTeacherId) : '';
    return state.assignments.filter((a) => {
      if (a.createdBy !== 'teacher') return false;
      if (a.teacherId) {
        return Boolean(normStudentTeacher) && normalizeAccessId(a.teacherId) === normStudentTeacher;
      }
      return true;
    });
  }, [state.assignments, studentTeacherId]);

  const teacherAssignmentIds = useMemo(
    () => new Set(teacherAssignments.map((a) => a.id)),
    [teacherAssignments],
  );

  const attemptReports = useMemo(() => {
    const teacherAttempts = state.attempts.filter((att) =>
      teacherAssignmentIds.has(att.assignmentId),
    );
    return computeAttemptStatuses(teacherAttempts, state.mistakes);
  }, [state.attempts, state.mistakes, teacherAssignmentIds]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleAssignments = useMemo(() => {
    return teacherAssignments.filter((assignment) => {
      if (normalizedQuery) {
        const haystack = `${assignment.title} ${assignment.description} ${assignment.topic ?? ''} ${assignment.skills.join(' ')} ${assignment.teacherName ?? ''}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [teacherAssignments, normalizedQuery]);

  const visibleAttemptReports = useMemo(() => {
    return attemptReports.filter((report) => {
      const { attempt, status, sectionStatuses } = report;
      if (normalizedQuery) {
        const sectionText = sectionStatuses.map((s) => `section ${s.sectionNumber}`).join(' ');
        const haystack = `${attempt.assignmentTitle} ${status} ${sectionText}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [attemptReports, normalizedQuery]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>Assignments</h1>
        </div>
      </div>

      <section aria-labelledby="published-assessments-heading">
        <div className="section-header-row">
          <div>
            <h2 id="published-assessments-heading" style={{ textTransform: 'uppercase' }}>
              Teacher Assignments
            </h2>
            <p className="muted-copy">
              Assignments shared by your teacher across sequential sections.
            </p>
          </div>
        </div>

        {teacherAssignments.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Assignments Shared Yet</h3>
            <p className="muted-copy">
              Assignments published by your teacher will appear here once shared.
            </p>
          </div>
        ) : visibleAssignments.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Assignments Match Current Filters</h3>
            <p className="muted-copy">
              Adjust your search query to view available teacher assignments.
            </p>
          </div>
        ) : (
          <div className="assignments-stack">
            {visibleAssignments.map((assignment) => {
              const report = assignmentStatuses.get(assignment.id);
              const total = assignment.sections.reduce((acc, s) => acc + s.questionCount, 0);
              const dueLabel = formatDueDateLabel(assignment.dueDate);
              const overdue =
                Boolean(dueLabel) &&
                report?.status !== 'passed' &&
                isDueDateOverdue(assignment.dueDate);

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
                      <div className="row-wrap">
                        {dueLabel && (
                          <span className={`status-tag ${overdue ? 'status-tag-blocked' : 'status-tag-neutral'}`}>
                            Due: {dueLabel}
                            {overdue ? ' (Overdue)' : ''}
                          </span>
                        )}
                        {report?.status === 'blocked' && (
                          <span className="status-tag status-tag-blocked">
                            Pending ({report.blockingMistakes})
                          </span>
                        )}
                        {report?.status === 'passed' && (
                          <span className="status-tag status-tag-passed">Passed</span>
                        )}
                        {(!report || report.status === 'not-started') && (
                          <span className="status-tag status-tag-neutral">{total} Qs</span>
                        )}
                      </div>
                    </div>
                    <p className="muted-copy" style={{ fontSize: '0.88rem' }}>
                      {assignment.description}
                    </p>
                    <div className="mistake-meta-strip">
                      <span className="meta-label">
                        Skills: {assignment.skills.map((s) => SKILL_META[s].label).join(', ')}
                      </span>
                      {assignment.topic && (
                        <span className="meta-label">Topic: {assignment.topic}</span>
                      )}
                      {assignment.teacherName && (
                        <span className="meta-label">Shared by {assignment.teacherName}</span>
                      )}
                    </div>
                    <ul
                      className="section-breakdown-list"
                      aria-label={`Section distribution for ${assignment.title}`}
                    >
                      {assignment.sections.map((sec) => {
                        const secStat = report?.sectionStatuses.find(
                          (s) => s.sectionNumber === sec.sectionNumber,
                        );
                        const diffLabel =
                          sec.difficulty.charAt(0).toUpperCase() + sec.difficulty.slice(1);
                        return (
                          <li key={sec.sectionNumber} className="section-pill-row">
                            <span>
                              Section {sec.sectionNumber} ({diffLabel})
                            </span>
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
                      Start Assignment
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
                        Clear Pending Mistakes ({report.blockingMistakes})
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {attemptReports.length > 0 && (
        <section aria-labelledby="attempt-history-heading">
          <div className="section-header-row">
            <div>
              <h2 id="attempt-history-heading" style={{ textTransform: 'uppercase' }}>
                Completed Assignments &amp; Section Pass Status
              </h2>
              <p className="muted-copy">
                Tracks your submitted teacher assignment attempts and mistake clearance status.
              </p>
            </div>
          </div>

          {visibleAttemptReports.length === 0 ? (
            <div className="empty-state-box">
              <h3>No Attempt History Matches Current Filters</h3>
              <p className="muted-copy">
                Adjust your search query to inspect recorded assignment attempts.
              </p>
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
                        {status === 'blocked' ? `Pending (${blockingMistakes})` : 'Passed'}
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
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
