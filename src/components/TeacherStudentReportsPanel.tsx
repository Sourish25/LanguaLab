import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_TEACHER_ID,
  getStudentsForTeacher,
  normalizeAccessId,
} from '../domain/accessIds';
import { scopeStateForStudent, type SendTeacherMessagePayload } from '../domain/actions';
import { computeAllSkillCards, SKILL_META, type UnifiedSkillCardReport } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { formatDurationLabel, formatTimerClock } from '../domain/time';
import type {
  LanguaLabState,
  StudentTeacherMessage,
  TeacherMessageKind,
  TestAttempt,
  UserSession,
} from '../types/domain';

export interface TeacherStudentReportsPanelProps {
  state: LanguaLabState;
  session: UserSession;
  searchQuery: string;
  onSendTeacherMessage: (payload: SendTeacherMessagePayload) => void;
  onRemoveTeacherMessage: (messageId: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface StudentSummary {
  studentId: string;
  displayName: string;
  attempts: TestAttempt[];
  totalQuestions: number;
  totalCorrect: number;
  accuracyPercent: number | null;
  totalDurationMs: number;
  avgQuestionMs: number | null;
  unresolvedMistakes: number;
  clearedMistakes: number;
  integrityBlockedCount: number;
  focusLossCount: number;
  flaggedExpressiveCount: number;
  skillLevels: UnifiedSkillCardReport[];
  messages: StudentTeacherMessage[];
}

export function TeacherStudentReportsPanel({
  state,
  session,
  searchQuery,
  onSendTeacherMessage,
  onRemoveTeacherMessage,
}: TeacherStudentReportsPanelProps) {
  const teacherId = session.accessId ?? DEMO_TEACHER_ID;
  const assignedStudentList = useMemo(
    () => getStudentsForTeacher(state.accessIds, teacherId),
    [state.accessIds, teacherId],
  );
  const assignedIdSet = useMemo(
    () => new Set(assignedStudentList.map((s) => normalizeAccessId(s.id))),
    [assignedStudentList],
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>('all');
  const [formStudentId, setFormStudentId] = useState<string>(() => {
    return assignedStudentList[0]?.id ?? '';
  });
  const [messageKind, setMessageKind] = useState<TeacherMessageKind>('remark');
  const [relatedAssignmentId, setRelatedAssignmentId] = useState<string>('');
  const [messageBody, setMessageBody] = useState<string>('');
  const [formFeedback, setFormFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const messageTextareaRef = useRef<HTMLTextAreaElement>(null);

  const studentRoster = useMemo(() => {
    const map = new Map<string, { studentId: string; displayName: string }>();

    for (const cred of assignedStudentList) {
      const norm = normalizeAccessId(cred.id);
      map.set(norm, {
        studentId: norm,
        displayName: cred.label,
      });
    }

    for (const attempt of state.attempts) {
      if (!attempt.studentId) continue;
      const norm = normalizeAccessId(attempt.studentId);
      if (!assignedIdSet.has(norm)) continue;
      const existing = map.get(norm);
      map.set(norm, {
        studentId: norm,
        displayName: attempt.studentName || existing?.displayName || norm,
      });
    }

    for (const msg of state.teacherMessages ?? []) {
      const norm = normalizeAccessId(msg.studentId);
      if (!assignedIdSet.has(norm)) continue;
      if (!map.has(norm)) {
        map.set(norm, {
          studentId: norm,
          displayName: msg.studentName || norm,
        });
      }
    }

    return Array.from(map.values());
  }, [assignedStudentList, assignedIdSet, state.attempts, state.teacherMessages]);

  useEffect(() => {
    if (
      studentRoster.length > 0 &&
      (!formStudentId || !studentRoster.some((s) => s.studentId === formStudentId))
    ) {
      setFormStudentId(studentRoster[0].studentId);
    }
  }, [formStudentId, studentRoster]);

  const studentSummaries: StudentSummary[] = useMemo(() => {
    const messages = state.teacherMessages ?? [];
    const blockedMap = state.integrityBlockedByStudent ?? {};
    const focusMap = state.focusLossByStudent ?? {};

    return studentRoster.map((student) => {
      const attempts = state.attempts
        .filter((a) => a.studentId && normalizeAccessId(a.studentId) === student.studentId)
        .slice()
        .reverse();

      let totalQuestions = 0;
      let totalCorrect = 0;
      let totalDurationMs = 0;
      let timedQuestionSumMs = 0;
      let timedQuestionCount = 0;

      for (const att of attempts) {
        totalQuestions += att.totalQuestions;
        totalCorrect += att.correctCount;
        totalDurationMs += att.totalDurationMs ?? 0;
        if (att.questionDetails && att.questionDetails.length > 0) {
          for (const qd of att.questionDetails) {
            timedQuestionSumMs += qd.timeSpentMs;
            timedQuestionCount += 1;
          }
        }
      }

      const studentMistakes = state.mistakes.filter(
        (m) => m.studentId && normalizeAccessId(m.studentId) === student.studentId,
      );
      const unresolvedMistakes = studentMistakes.filter((m) => m.status === 'unresolved').length;
      const clearedMistakes = studentMistakes.filter((m) => m.status === 'cleared').length;

      const studentMessages = messages.filter(
        (m) => normalizeAccessId(m.studentId) === student.studentId,
      );

      const accuracyPercent =
        totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : null;
      const avgQuestionMs =
        timedQuestionCount > 0
          ? Math.round(timedQuestionSumMs / timedQuestionCount)
          : totalQuestions > 0 && totalDurationMs > 0
            ? Math.round(totalDurationMs / totalQuestions)
            : null;

      const studentScoped = scopeStateForStudent(state, student.studentId);
      const skillLevels = computeAllSkillCards(studentScoped);
      const flaggedExpressiveCount =
        (studentScoped.writingSubmissions ?? []).filter((w) => w.authorship?.flagged).length +
        (studentScoped.speakingAttempts ?? []).filter((s) => s.authorship?.flagged).length;

      return {
        studentId: student.studentId,
        displayName: student.displayName,
        attempts,
        totalQuestions,
        totalCorrect,
        accuracyPercent,
        totalDurationMs,
        avgQuestionMs,
        unresolvedMistakes,
        clearedMistakes,
        integrityBlockedCount: blockedMap[student.studentId] ?? 0,
        focusLossCount: focusMap[student.studentId] ?? 0,
        flaggedExpressiveCount,
        skillLevels,
        messages: studentMessages,
      };
    });
  }, [
    studentRoster,
    state,
    state.attempts,
    state.mistakes,
    state.teacherMessages,
    state.integrityBlockedByStudent,
    state.focusLossByStudent,
  ]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSummaries = useMemo(() => {
    if (!normalizedQuery) return studentSummaries;
    return studentSummaries.filter((s) => {
      const attemptText = s.attempts
        .map((a) => {
          const detailText = (a.questionDetails ?? [])
            .map((d) => `${d.skill} ${d.topic} ${d.prompt}`)
            .join(' ');
          return `${a.assignmentTitle} ${detailText}`;
        })
        .join(' ');
      const msgTexts = s.messages.map((m) => m.message).join(' ');
      const haystack = `${s.studentId} ${s.displayName} ${attemptText} ${msgTexts}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [studentSummaries, normalizedQuery]);

  const scopedAttempts = useMemo(
    () =>
      state.attempts.filter(
        (a) => !a.studentId || assignedIdSet.has(normalizeAccessId(a.studentId)),
      ),
    [state.attempts, assignedIdSet],
  );

  const scopedMessages = useMemo(
    () =>
      (state.teacherMessages ?? []).filter((m) =>
        assignedIdSet.has(normalizeAccessId(m.studentId)),
      ),
    [state.teacherMessages, assignedIdSet],
  );

  const visibleAttempts = useMemo(() => {
    const base =
      selectedStudentId === 'all'
        ? scopedAttempts.slice().reverse()
        : scopedAttempts
            .filter((a) => a.studentId && normalizeAccessId(a.studentId) === selectedStudentId)
            .slice()
            .reverse();

    if (!normalizedQuery) return base;
    return base.filter((a) => {
      const detailText = (a.questionDetails ?? [])
        .map((d) => `${d.skill} ${d.topic} ${d.prompt}`)
        .join(' ');
      const haystack = `${a.assignmentTitle} ${a.studentId ?? ''} ${a.studentName ?? ''} ${detailText}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [scopedAttempts, selectedStudentId, normalizedQuery]);

  const visibleMessages = useMemo(() => {
    const scoped =
      selectedStudentId === 'all'
        ? scopedMessages
        : scopedMessages.filter((m) => normalizeAccessId(m.studentId) === selectedStudentId);
    if (!normalizedQuery) return scoped;
    return scoped.filter((m) => {
      const haystack = `${m.studentId} ${m.studentName} ${m.kind} ${m.message} ${m.assignmentTitle ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [scopedMessages, selectedStudentId, normalizedQuery]);

  const totalTimedQuestions = useMemo(
    () =>
      scopedAttempts.reduce(
        (acc, a) => acc + (a.questionDetails?.length ?? a.questionIds.length),
        0,
      ),
    [scopedAttempts],
  );

  const handleQuickCompose = (studentId: string, kind: TeacherMessageKind) => {
    setFormStudentId(studentId);
    setMessageKind(kind);
    setFormFeedback(null);
    window.requestAnimationFrame(() => {
      messageTextareaRef.current?.focus();
    });
  };

  const handleSubmitMessage = (event: React.FormEvent) => {
    event.preventDefault();
    setFormFeedback(null);

    const target = studentRoster.find((s) => s.studentId === formStudentId);
    if (!target) {
      setFormFeedback({ ok: false, text: 'Select a valid student before sending a message.' });
      return;
    }

    const cleanBody = messageBody.trim();
    if (cleanBody.length < 3) {
      playSound('error');
      setFormFeedback({ ok: false, text: 'Enter at least 3 characters for your remark or warning.' });
      return;
    }

    const linkedAssignment = relatedAssignmentId
      ? state.assignments.find((a) => a.id === relatedAssignmentId)
      : undefined;

    onSendTeacherMessage({
      studentId: target.studentId,
      studentName: target.displayName,
      teacherId: session.accessId ?? DEMO_TEACHER_ID,
      teacherName: session.displayName,
      kind: messageKind,
      message: cleanBody,
      ...(linkedAssignment
        ? { assignmentId: linkedAssignment.id, assignmentTitle: linkedAssignment.title }
        : {}),
    });

    playSound('success');
    setMessageBody('');
    setFormFeedback({
      ok: true,
      text: `Sent ${messageKind} to ${target.displayName} (${target.studentId}).`,
    });
  };

  return (
    <div
      id="t-panel-students"
      role="tabpanel"
      aria-labelledby="t-tab-students"
      style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}
    >
      <div className="section-header-row" style={{ marginBottom: 0 }}>
        <div>
          <h2>Student Performance, Question Timing &amp; Teacher Feedback</h2>
          <p className="muted-copy">
            Inspect every student's assessment details, time spent per question, and share remarks or warnings directly to any student.
          </p>
        </div>

        <label className="filter-pill-wrap" htmlFor="teacher-student-focus">
          <span className="filter-pill-prefix">Student View:</span>
          <select
            id="teacher-student-focus"
            className="filter-pill-select"
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
          >
            <option value="all">All Students ({studentSummaries.length})</option>
            {studentSummaries.map((s) => (
              <option key={s.studentId} value={s.studentId}>
                {s.displayName} ({s.studentId})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))',
          gap: '12px',
        }}
      >
        <div className="section-pill-row">
          <span>Active Students</span>
          <strong>{studentSummaries.length}</strong>
        </div>
        <div className="section-pill-row">
          <span>Submitted Assessments</span>
          <strong>{scopedAttempts.length}</strong>
        </div>
        <div className="section-pill-row">
          <span>Questions Timed</span>
          <strong>{totalTimedQuestions}</strong>
        </div>
        <div className="section-pill-row">
          <span>Remarks &amp; Warnings Sent</span>
          <strong>{scopedMessages.length}</strong>
        </div>
      </div>

      <div className="teacher-grid">
        <section
          aria-labelledby="student-roster-heading"
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <h3 id="student-roster-heading">Student Details &amp; Pace Summary</h3>
          {filteredSummaries.length === 0 ? (
            <div className="empty-state-box">
              <h4>No Students Match Current Filter</h4>
              <p className="muted-copy">Clear the workspace search query or issue a Student ID.</p>
            </div>
          ) : (
            filteredSummaries.map((student) => {
              const isSelected = selectedStudentId === student.studentId;
              return (
                <article
                  key={student.studentId}
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-tile)',
                    border: isSelected
                      ? '2px solid var(--accent-lime)'
                      : '1px solid var(--border-subtle)',
                    background: 'var(--bg-card-hover)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '1.02rem' }}>{student.displayName}</strong>
                      <div className="muted-copy" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-mono)' }}>
                        {student.studentId}
                      </div>
                    </div>
                    <span
                      className={`status-tag ${
                        student.unresolvedMistakes > 0
                          ? 'status-tag-blocked'
                          : student.attempts.length > 0
                            ? 'status-tag-passed'
                            : 'status-tag-neutral'
                      }`}
                    >
                      {student.attempts.length} Attempt{student.attempts.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="responsive-two-col">
                    <div className="section-pill-row">
                      <span>Accuracy</span>
                      <strong>
                        {student.accuracyPercent !== null
                          ? `${student.accuracyPercent}% (${student.totalCorrect}/${student.totalQuestions})`
                          : 'No attempts'}
                      </strong>
                    </div>
                    <div className="section-pill-row">
                      <span>Total Time / Avg per Q</span>
                      <strong style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                        {student.attempts.length > 0
                          ? `${formatDurationLabel(student.totalDurationMs)} (${student.avgQuestionMs !== null ? `${formatDurationLabel(student.avgQuestionMs)}/Q` : 'N/A'})`
                          : '0s'}
                      </strong>
                    </div>
                    <div className="section-pill-row">
                      <span>Pending / Cleared Mistakes</span>
                      <strong>
                        {student.unresolvedMistakes} pending · {student.clearedMistakes} cleared
                      </strong>
                    </div>
                    <div className="section-pill-row">
                      <span>Integrity Alerts / Focus Switches</span>
                      <strong>
                        {student.integrityBlockedCount} blocked · {student.focusLossCount} tab switch(es)
                        {student.flaggedExpressiveCount > 0 ? ` · ${student.flaggedExpressiveCount} flagged essay/speech` : ''}
                        {' · '}{student.messages.length} msg(s)
                      </strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {student.skillLevels.map((sk) => (
                      <span key={sk.skill} className="meta-label" style={{ fontSize: '0.74rem' }}>
                        {sk.label}: {sk.level}/4
                      </span>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() =>
                        setSelectedStudentId((prev) =>
                          prev === student.studentId ? 'all' : student.studentId,
                        )
                      }
                    >
                      {isSelected ? 'Showing This Student' : 'Inspect Question Timings'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleQuickCompose(student.studentId, 'remark')}
                    >
                      Share Remark
                    </button>
                    <button
                      type="button"
                      className="btn btn-mistake btn-sm"
                      onClick={() => handleQuickCompose(student.studentId, 'warning')}
                    >
                      Send Warning
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </section>

        <section
          aria-labelledby="teacher-feedback-heading"
          style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
        >
          <form
            id="teacher-remark-form"
            data-teacher-editor="true"
            onSubmit={handleSubmitMessage}
            style={{
              padding: '16px',
              borderRadius: 'var(--radius-tile)',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-card-hover)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <h3 id="teacher-feedback-heading">Share Remark or Send Warning</h3>
            <p className="muted-copy" style={{ fontSize: '0.85rem' }}>
              Remarks and warnings appear immediately on the selected student's dashboard.
            </p>

            <div className="responsive-two-col">
              <div className="field-group">
                <label htmlFor="remark-student-select">Student</label>
                <select
                  id="remark-student-select"
                  className="field-control"
                  value={formStudentId}
                  onChange={(e) => setFormStudentId(e.target.value)}
                >
                  {studentRoster.map((s) => (
                    <option key={s.studentId} value={s.studentId}>
                      {s.displayName} ({s.studentId})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="remark-kind-select">Message Type</label>
                <select
                  id="remark-kind-select"
                  className="field-control"
                  value={messageKind}
                  onChange={(e) => setMessageKind(e.target.value as TeacherMessageKind)}
                >
                  <option value="remark">Remark (Feedback)</option>
                  <option value="warning">Warning (Alert)</option>
                </select>
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="remark-assignment-select">Related Assessment (Optional)</label>
              <select
                id="remark-assignment-select"
                className="field-control"
                value={relatedAssignmentId}
                onChange={(e) => setRelatedAssignmentId(e.target.value)}
              >
                <option value="">General Classroom Notice</option>
                {state.assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="remark-message-input">
                {messageKind === 'warning' ? 'Warning Message' : 'Remark Message'}
              </label>
              <textarea
                ref={messageTextareaRef}
                id="remark-message-input"
                className="field-control"
                style={{ minBlockSize: '90px' }}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder={
                  messageKind === 'warning'
                    ? 'e.g., Please slow down and review each reading passage before selecting an option.'
                    : 'e.g., Strong accuracy on Grammar Section 1! Focus on Listening cue notes next.'
                }
                required
              />
            </div>

            {formFeedback && (
              <p role="status" className={formFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
                {formFeedback.text}
              </p>
            )}

            <div>
              <button
                type="submit"
                className={`btn ${messageKind === 'warning' ? 'btn-mistake' : 'btn-primary'}`}
              >
                {messageKind === 'warning' ? 'Send Warning to Student' : 'Share Remark with Student'}
              </button>
            </div>
          </form>

          <div
            style={{
              padding: '16px',
              borderRadius: 'var(--radius-tile)',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-card-hover)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div className="bento-card-head">
              <h3>Sent Remarks &amp; Warnings</h3>
              <span className="status-tag status-tag-neutral">{visibleMessages.length}</span>
            </div>

            {visibleMessages.length === 0 ? (
              <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                No remarks or warnings sent yet. Use the form above to notify any student.
              </p>
            ) : (
              <ul className="section-breakdown-list" aria-label="Sent remarks and warnings">
                {visibleMessages.map((msg) => (
                  <li
                    key={msg.id}
                    style={{
                      padding: '12px',
                      borderRadius: 'var(--radius-control)',
                      background: msg.kind === 'warning' ? 'var(--accent-orange-soft)' : 'var(--bg-pill)',
                      border: `1px solid ${msg.kind === 'warning' ? 'var(--accent-orange)' : 'var(--border-subtle)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          className={`status-tag ${msg.kind === 'warning' ? 'status-tag-blocked' : 'status-tag-passed'}`}
                        >
                          {msg.kind === 'warning' ? 'Warning' : 'Remark'}
                        </span>
                        <strong>
                          {msg.studentName} ({msg.studentId})
                        </strong>
                        {msg.assignmentTitle && (
                          <span className="meta-label">{msg.assignmentTitle}</span>
                        )}
                      </div>
                      <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                        {msg.readAt ? 'Read by student' : 'Unread'}
                      </span>
                    </div>
                    <p style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>{msg.message}</p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="muted-copy" style={{ fontSize: '0.76rem' }}>
                        Sent {new Date(msg.createdAt).toLocaleString()}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onRemoveTeacherMessage(msg.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section aria-labelledby="attempt-timings-heading" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="section-header-row" style={{ marginBottom: 0 }}>
          <div>
            <h3 id="attempt-timings-heading">
              Student Submissions &amp; Time Taken Per Question ({visibleAttempts.length})
            </h3>
            <p className="muted-copy">
              Every submitted assessment includes the student's ID, score, total time, and exact time spent on each question.
            </p>
          </div>
        </div>

        {visibleAttempts.length === 0 ? (
          <div className="empty-state-box">
            <h4>No Student Submissions Yet</h4>
            <p className="muted-copy">
              When students complete an assessment, their full details and per-question timers appear here.
            </p>
          </div>
        ) : (
          visibleAttempts.map((attempt) => {
            const scorePct = Math.round(
              (attempt.correctCount / Math.max(1, attempt.totalQuestions)) * 100,
            );
            const details = attempt.questionDetails ?? [];
            return (
              <article
                key={attempt.id}
                style={{
                  padding: '18px',
                  borderRadius: 'var(--radius-tile)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-card-hover)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div>
                    <h4 style={{ fontSize: '1.05rem' }}>{attempt.assignmentTitle}</h4>
                    <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                      Student:{' '}
                      <strong>
                        {attempt.studentName || 'Student'} ({attempt.studentId || 'Unattributed'})
                      </strong>{' '}
                      · Started {new Date(attempt.startedAt).toLocaleString()} · Submitted{' '}
                      {new Date(attempt.completedAt).toLocaleString()}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span
                      className={`status-tag ${attempt.wrongCount > 0 ? 'status-tag-blocked' : 'status-tag-passed'}`}
                    >
                      Score: {attempt.correctCount}/{attempt.totalQuestions} ({scorePct}%)
                    </span>
                    <span className="status-tag status-tag-neutral">
                      Total Time: {formatDurationLabel(attempt.totalDurationMs)}
                    </span>
                    {attempt.integrityFlags && attempt.integrityFlags.length > 0 && (
                      <span className="status-tag status-tag-blocked">
                        Integrity Flag: {attempt.integrityFlags.join('; ')}
                      </span>
                    )}
                  </div>
                </div>

                {details.length > 0 ? (
                  <div
                    className="data-table-wrap"
                    tabIndex={0}
                    role="region"
                    aria-label={`Per-question timing for ${attempt.assignmentTitle}`}
                  >
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">#</th>
                          <th scope="col">Section &amp; Skill</th>
                          <th scope="col">Topic</th>
                          <th scope="col">Question</th>
                          <th scope="col">Student Answer</th>
                          <th scope="col">Correct Answer</th>
                          <th scope="col">Result</th>
                          <th scope="col">Time Taken</th>
                        </tr>
                      </thead>
                      <tbody>
                        {details.map((d, qIdx) => {
                          const chosenLabel =
                            d.selectedIndex === -1
                              ? 'Skipped'
                              : `${OPTION_LETTERS[d.selectedIndex]}. ${d.options[d.selectedIndex] ?? ''}`;
                          const correctLabel = `${OPTION_LETTERS[d.correctIndex]}. ${d.options[d.correctIndex] ?? ''}`;
                          return (
                            <tr key={`${attempt.id}-${d.questionId}-${qIdx}`}>
                              <td style={{ fontFamily: 'var(--font-mono)' }}>{qIdx + 1}</td>
                              <td>
                                Sec {d.sectionNumber} ({d.difficulty}) · {SKILL_META[d.skill].label}
                              </td>
                              <td>{d.topic}</td>
                              <td>{d.prompt}</td>
                              <td>{chosenLabel}</td>
                              <td>{correctLabel}</td>
                              <td>
                                <span
                                  className={`status-tag ${d.isCorrect ? 'status-tag-passed' : 'status-tag-blocked'}`}
                                >
                                  {d.isCorrect ? 'Correct' : d.selectedIndex === -1 ? 'Blank' : 'Wrong'}
                                </span>
                              </td>
                              <td
                                style={{
                                  fontFamily: 'var(--font-mono)',
                                  fontVariantNumeric: 'tabular-nums',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {formatTimerClock(d.timeSpentMs)} ({formatDurationLabel(d.timeSpentMs)})
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                    Legacy attempt summary: {attempt.questionIds.length} question(s), {attempt.wrongQuestionIds.length} wrong.
                  </p>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
