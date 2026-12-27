import { useEffect, useMemo, useState } from 'react';
import { normalizeAccessId } from '../domain/accessIds';
import { computeAttemptStatuses, getSkillLabel } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import {
  formatDueDateLabel,
  formatDurationLabel,
  formatLiveStartLabel,
  formatTimerClock,
  getLiveAssignmentWindow,
  isDueDateOverdue,
} from '../domain/time';
import type {
  ActiveSkill,
  AllSkill,
  Assignment,
  AssignmentStatusReport,
  LanguaLabState,
  TestAttempt,
} from '../types/domain';
import { ArrowLeftIcon, AssessmentsIcon, SearchIcon } from './Icons';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export interface AssessmentsViewProps {
  state: LanguaLabState;
  assignmentStatuses: Map<string, AssignmentStatusReport>;
  studentTeacherId?: string;
  studentInstituteId?: string;
  isIndividualStudent?: boolean;
  searchQuery?: string;
  onStartAssignment: (assignment: Assignment) => void;
  onOpenSkill?: (skill: AllSkill, assignment?: Assignment) => void;
  onStartCustomProgressive?: (payload: {
    title: string;
    skills: ActiveSkill[];
    questionCount: number;
  }) => void;
  onStartMistakeClearance: (assignmentId: string) => void;
  onResetSeenCycle?: (skills?: ActiveSkill[]) => void;
  onGoHome?: () => void;
}

export function AssessmentsView({
  state,
  assignmentStatuses,
  studentTeacherId,
  studentInstituteId,
  isIndividualStudent = false,
  searchQuery = '',
  onStartAssignment,
  onOpenSkill,
  onStartMistakeClearance,
  onGoHome,
}: AssessmentsViewProps) {
  const teacherAssignments = useMemo(() => {
    const normStudentTeacher = studentTeacherId ? normalizeAccessId(studentTeacherId) : '';
    const normStudentInst = (studentInstituteId ?? '').trim().toUpperCase();
    const treatAsIndividual = isIndividualStudent || !normStudentTeacher;
    return state.assignments.filter((a) => {
      if (a.createdBy !== 'teacher') return false;
      if (a.teacherId) {
        if (/^ADM-/i.test(normalizeAccessId(a.teacherId))) {
          const audience = a.targetAudience ?? 'all';
          if (audience === 'all') return true;
          if (audience === 'individual') return treatAsIndividual;
          if (audience === 'institute') {
            return (
              !treatAsIndividual &&
              Boolean(a.targetInstituteId) &&
              normStudentInst === a.targetInstituteId!.trim().toUpperCase()
            );
          }
          if (audience === 'class') {
            return (
              Boolean(a.targetTeacherId) &&
              normStudentTeacher === normalizeAccessId(a.targetTeacherId!)
            );
          }
          return true;
        }
        return Boolean(normStudentTeacher) && normalizeAccessId(a.teacherId) === normStudentTeacher;
      }
      return true;
    });
  }, [state.assignments, studentTeacherId, studentInstituteId, isIndividualStudent]);

  const teacherAssignmentIds = useMemo(
    () => new Set(teacherAssignments.map((a) => a.id)),
    [teacherAssignments],
  );
  const hasLiveAssignments = useMemo(
    () => teacherAssignments.some((a) => Boolean(a.liveSchedule)),
    [teacherAssignments],
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [liveGuardNotice, setLiveGuardNotice] = useState<string | null>(null);
  const [reviewAttemptId, setReviewAttemptId] = useState<string | null>(null);

  useEffect(() => {
    if (!hasLiveAssignments) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasLiveAssignments]);

  const checkLiveLaunchAllowed = (assignment: Assignment): boolean => {
    if (!assignment.liveSchedule) {
      setLiveGuardNotice(null);
      return true;
    }
    const freshWin = getLiveAssignmentWindow(assignment.liveSchedule, Date.now());
    if (freshWin && freshWin.phase !== 'live') {
      setNowMs(Date.now());
      playSound('error');
      setLiveGuardNotice(
        freshWin.phase === 'upcoming'
          ? `"${assignment.title}" has not started yet.`
          : `"${assignment.title}" live window has ended.`,
      );
      return false;
    }
    setLiveGuardNotice(null);
    return true;
  };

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

  const canReviewAssignment = (
    assignment: Assignment | undefined,
    attempt: TestAttempt | undefined,
  ): boolean => {
    if (!assignment || !attempt) return false;
    if (!attempt.questionDetails || attempt.questionDetails.length === 0) return false;
    if (assignment.liveSchedule) {
      if (!assignment.resultsPublishedAt) return false;
      const win = getLiveAssignmentWindow(assignment.liveSchedule, nowMs);
      return win?.phase === 'ended';
    }
    return Boolean(assignment.dueDate) && isDueDateOverdue(assignment.dueDate, nowMs);
  };

  const latestAttemptByAssignmentId = useMemo(() => {
    const map = new Map<string, TestAttempt>();
    for (const att of state.attempts) {
      if (!teacherAssignmentIds.has(att.assignmentId)) continue;
      const prev = map.get(att.assignmentId);
      const attMs = new Date(att.completedAt || att.startedAt).getTime();
      const prevMs = prev ? new Date(prev.completedAt || prev.startedAt).getTime() : -1;
      if (!prev || attMs >= prevMs) {
        map.set(att.assignmentId, att);
      }
    }
    return map;
  }, [state.attempts, teacherAssignmentIds]);

  const activeReviewAttempt = useMemo(() => {
    if (!reviewAttemptId) return null;
    const att = state.attempts.find((a) => a.id === reviewAttemptId) ?? null;
    if (!att) return null;
    const matched = teacherAssignments.find((a) => a.id === att.assignmentId);
    return canReviewAssignment(matched, att) ? att : null;
  }, [reviewAttemptId, state.attempts, teacherAssignments, nowMs]);

  if (activeReviewAttempt) {
    const details = activeReviewAttempt.questionDetails ?? [];
    const scorePct = Math.round(
      (activeReviewAttempt.correctCount / Math.max(1, activeReviewAttempt.totalQuestions)) * 100,
    );
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div className="page-header-row">
          <div className="page-title-block">
            <h1>Review Assignment</h1>
            <p className="muted-copy" style={{ fontSize: '0.9rem' }}>
              {activeReviewAttempt.assignmentTitle}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              playSound('click');
              setReviewAttemptId(null);
            }}
          >
            <ArrowLeftIcon size={16} />
            <span>Back to Assignments</span>
          </button>
        </div>

        <section
          className="panel-card"
          aria-label={`Assignment review for ${activeReviewAttempt.assignmentTitle}`}
          style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div className="row-wrap" style={{ gap: '8px' }}>
              <span className="status-tag status-tag-passed">
                Score: {activeReviewAttempt.correctCount} / {activeReviewAttempt.totalQuestions} ({scorePct}%)
              </span>
              <span className="status-tag status-tag-neutral">
                Time: {formatDurationLabel(activeReviewAttempt.totalDurationMs ?? 0)}
              </span>
            </div>
            <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
              Submitted {new Date(activeReviewAttempt.completedAt).toLocaleString()}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {details.map((q, idx) => {
              const skipped = q.selectedIndex === -1;
              return (
                <article
                  key={`${q.questionId}-${idx}`}
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-tile)',
                    border: `1px solid ${
                      q.isCorrect
                        ? 'rgba(184, 242, 90, 0.35)'
                        : 'rgba(255, 138, 30, 0.38)'
                    }`,
                    background: '#101010',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                      <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem' }}>
                        Q{idx + 1}
                      </strong>
                      <span className="status-tag status-tag-neutral">
                        {getSkillLabel(q.skill)}
                      </span>
                      {q.topic && (
                        <span className="meta-label">{q.topic}</span>
                      )}
                    </div>
                    <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                      <span
                        className="muted-copy"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}
                      >
                        {formatDurationLabel(q.timeSpentMs)}
                      </span>
                      <span
                        className={`status-tag ${
                          q.isCorrect ? 'status-tag-passed' : 'status-tag-blocked'
                        }`}
                      >
                        {q.isCorrect ? 'Correct' : skipped ? 'Skipped' : 'Incorrect'}
                      </span>
                    </div>
                  </div>

                  <p style={{ margin: 0, fontWeight: 600, lineHeight: 1.45 }}>{q.prompt}</p>

                  <ul
                    style={{
                      listStyle: 'none',
                      margin: 0,
                      padding: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    {q.options.map((opt, optIdx) => {
                      const isSelected = q.selectedIndex === optIdx;
                      const isCorrectOpt = q.correctIndex === optIdx;
                      const borderColor = isCorrectOpt
                        ? 'var(--accent-lime)'
                        : isSelected
                          ? 'var(--accent-orange)'
                          : 'var(--border-subtle)';
                      const bgColor = isCorrectOpt
                        ? '#19210e'
                        : isSelected
                          ? '#23160b'
                          : '#141414';
                      return (
                        <li
                          key={optIdx}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 'var(--radius-control)',
                            border: `1px solid ${borderColor}`,
                            background: bgColor,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '8px',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            <strong
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.82rem',
                                color: isCorrectOpt
                                  ? 'var(--accent-lime-text)'
                                  : isSelected
                                    ? 'var(--accent-orange-text)'
                                    : 'var(--text-muted)',
                              }}
                            >
                              {OPTION_LETTERS[optIdx]}.
                            </strong>
                            <span>{opt}</span>
                          </span>
                          <span className="row-wrap" style={{ gap: '6px' }}>
                            {isSelected && (
                              <span
                                className={`status-tag ${
                                  isCorrectOpt ? 'status-tag-passed' : 'status-tag-blocked'
                                }`}
                              >
                                Your Answer
                              </span>
                            )}
                            {isCorrectOpt && (
                              <span className="status-tag status-tag-passed">
                                Correct Answer
                              </span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  {skipped && (
                    <p
                      className="muted-copy"
                      style={{ margin: 0, fontSize: '0.82rem', color: 'var(--accent-orange-text)' }}
                    >
                      You did not select an option for this question.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>Assignments</h1>
        </div>
      </div>

      <section aria-label="Assignments list">
        {liveGuardNotice && (
          <p role="status" className="alert-inline-error" style={{ marginBottom: '12px' }}>
            {liveGuardNotice}
          </p>
        )}

        {teacherAssignments.length === 0 ? (
          <div className="assignments-empty-card">
            <div className="assignments-empty-orb" aria-hidden="true">
              <AssessmentsIcon size={28} />
            </div>
            <span className="status-tag status-tag-neutral">All Caught Up</span>
            <h3>No Assignments Shared Yet</h3>
            <p className="assignments-empty-desc">
              Assignments published by your teacher will appear here once shared. Keep practicing your 6 skills in the meantime.
            </p>
            {onGoHome && (
              <div className="row-wrap" style={{ justifyContent: 'center', marginTop: '4px' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    playSound('click');
                    onGoHome();
                  }}
                >
                  Explore Skill Lab
                </button>
              </div>
            )}
          </div>
        ) : visibleAssignments.length === 0 ? (
          <div className="assignments-empty-card">
            <div className="assignments-empty-orb is-search" aria-hidden="true">
              <SearchIcon size={26} />
            </div>
            <h3>No Assignments Match Current Filters</h3>
            <p className="assignments-empty-desc">
              Adjust your search query to view available teacher assignments.
            </p>
          </div>
        ) : (
          <div className="assignments-stack">
            {visibleAssignments.map((assignment) => {
              const report = assignmentStatuses.get(assignment.id);
              const total = assignment.sections.reduce((acc, s) => acc + s.questionCount, 0);
              const hasMcq =
                total > 0 &&
                assignment.skills.some((s) => s !== 'writing' && s !== 'speaking');
              const hasWriting = assignment.skills.includes('writing');
              const hasSpeaking = assignment.skills.includes('speaking');
              const dueLabel = assignment.liveSchedule ? null : formatDueDateLabel(assignment.dueDate);
              const overdue =
                Boolean(dueLabel) &&
                report?.status !== 'passed' &&
                isDueDateOverdue(assignment.dueDate);
              const liveWin = getLiveAssignmentWindow(assignment.liveSchedule, nowMs);
              const liveStartLabel = formatLiveStartLabel(assignment.liveSchedule?.startsAt);
              const liveBlocked = Boolean(liveWin && liveWin.phase !== 'live');
              const isLiveResultsHidden = Boolean(
                assignment.liveSchedule && !assignment.resultsPublishedAt,
              );
              const hasSubmittedLive = Boolean(isLiveResultsHidden && report?.hasAttempt);
              const latestAttempt = latestAttemptByAssignmentId.get(assignment.id);
              const reviewAvailable = canReviewAssignment(assignment, latestAttempt);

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
                        {liveWin && (
                          <span
                            className={`status-tag ${
                              liveWin.phase === 'live'
                                ? 'status-tag-passed'
                                : liveWin.phase === 'upcoming'
                                  ? 'status-tag-neutral'
                                  : 'status-tag-blocked'
                            }`}
                          >
                            {liveWin.phase === 'live'
                              ? `Live Now · ${formatTimerClock(liveWin.msRemaining)} left`
                              : liveWin.phase === 'upcoming'
                                ? `Starts in ${formatTimerClock(liveWin.msUntilStart)}`
                                : 'Live Ended'}
                          </span>
                        )}
                        {dueLabel && (
                          <span className={`status-tag ${overdue ? 'status-tag-blocked' : 'status-tag-neutral'}`}>
                            Due: {dueLabel}
                            {overdue ? ' (Overdue)' : ''}
                          </span>
                        )}
                        {hasMcq && hasSubmittedLive && (
                          <span className="status-tag status-tag-neutral">
                            Response Recorded
                          </span>
                        )}
                        {hasMcq && !hasSubmittedLive && report?.status === 'blocked' && (
                          <span className="status-tag status-tag-blocked">
                            Pending ({report.blockingMistakes})
                          </span>
                        )}
                        {hasMcq && !hasSubmittedLive && report?.status === 'passed' && (
                          <span className="status-tag status-tag-passed">Passed</span>
                        )}
                        {hasMcq && (!report || report.status === 'not-started') && (
                          <span className="status-tag status-tag-neutral">{total} Qs</span>
                        )}
                        {!hasMcq && (
                          <span className="status-tag status-tag-neutral">
                            {assignment.skills.map((s) => getSkillLabel(s)).join(' & ')}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="muted-copy" style={{ fontSize: '0.88rem' }}>
                      {assignment.description}
                    </p>
                    <div className="mistake-meta-strip">
                      <span className="meta-label">
                        Skills: {assignment.skills.map((s) => getSkillLabel(s)).join(', ')}
                      </span>
                      {assignment.topic && (
                        <span className="meta-label">Topic: {assignment.topic}</span>
                      )}
                      {assignment.teacherName && (
                        <span className="meta-label">Shared by {assignment.teacherName}</span>
                      )}
                      {liveWin && (
                        <span className="meta-label">
                          Live Schedule: {liveStartLabel ?? 'Scheduled'} · {liveWin.durationMinutes} min
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    {hasMcq && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={liveBlocked || hasSubmittedLive}
                        onClick={() => {
                          if (!checkLiveLaunchAllowed(assignment)) return;
                          playSound('start');
                          onStartAssignment(assignment);
                        }}
                      >
                        {hasSubmittedLive
                          ? 'Response Recorded'
                          : liveWin?.phase === 'upcoming'
                            ? `Opens at ${liveStartLabel ?? 'Scheduled Time'}`
                            : liveWin?.phase === 'ended'
                              ? 'Live Window Ended'
                              : 'Start Assignment'}
                      </button>
                    )}
                    {hasWriting && onOpenSkill && (
                      <button
                        type="button"
                        className={hasMcq ? 'btn btn-secondary' : 'btn btn-primary'}
                        disabled={liveBlocked}
                        onClick={() => {
                          if (!checkLiveLaunchAllowed(assignment)) return;
                          playSound('start');
                          onOpenSkill('writing', assignment);
                        }}
                      >
                        Open Writing Task
                      </button>
                    )}
                    {hasSpeaking && onOpenSkill && (
                      <button
                        type="button"
                        className={hasMcq || hasWriting ? 'btn btn-secondary' : 'btn btn-primary'}
                        disabled={liveBlocked}
                        onClick={() => {
                          if (!checkLiveLaunchAllowed(assignment)) return;
                          playSound('start');
                          onOpenSkill('speaking', assignment);
                        }}
                      >
                        Open Speaking Task
                      </button>
                    )}
                    {report && report.blockingMistakes > 0 && !isLiveResultsHidden && (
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
                    {reviewAvailable && latestAttempt && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          playSound('click');
                          setReviewAttemptId(latestAttempt.id);
                        }}
                      >
                        Review Assignment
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
                Completed Assignments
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
              {visibleAttemptReports.map(({ attempt, blockingMistakes, status }) => {
                const matchedAssignment = teacherAssignments.find((a) => a.id === attempt.assignmentId);
                const awaitingPublish = Boolean(
                  matchedAssignment?.liveSchedule && !matchedAssignment.resultsPublishedAt,
                );
                const reviewAvailable = canReviewAssignment(matchedAssignment, attempt);
                return (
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
                      {awaitingPublish ? (
                        <span className="status-tag status-tag-neutral">
                          Response Recorded
                        </span>
                      ) : (
                        <span className={`status-tag ${status === 'blocked' ? 'status-tag-blocked' : 'status-tag-passed'}`}>
                          {status === 'blocked' ? `Pending (${blockingMistakes})` : 'Passed'}
                        </span>
                      )}
                    </div>
                    {awaitingPublish ? (
                      <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                        Response recorded. Results and mistakes will appear once your teacher publishes them.
                      </p>
                    ) : (
                      <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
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
                        {reviewAvailable && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              playSound('click');
                              setReviewAttemptId(attempt.id);
                            }}
                          >
                            Review Assignment
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
