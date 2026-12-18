import { useMemo, useState } from 'react';
import {
  DEMO_TEACHER_ID,
  getStudentsForTeacher,
  normalizeAccessId,
} from '../domain/accessIds';
import { scopeStateForStudent } from '../domain/actions';
import {
  buildStudentPerformanceWorkbook,
  downloadExcelWorkbook,
  type StudentExcelExportRow,
} from '../domain/excelExport';
import { computeAllSkillCards, SKILL_META } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { formatDurationLabel, formatTimerClock } from '../domain/time';
import type {
  LanguaLabState,
  UserSession,
} from '../types/domain';

export interface TeacherStudentReportsPanelProps {
  state: LanguaLabState;
  session: UserSession;
  searchQuery: string;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function TeacherStudentReportsPanel({
  state,
  session,
  searchQuery,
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
  const [studentIdFilter, setStudentIdFilter] = useState<string>('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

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

    return Array.from(map.values());
  }, [assignedStudentList, assignedIdSet, state.attempts]);

  const studentSummaries: StudentExcelExportRow[] = useMemo(() => {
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
  const normalizedIdFilter = studentIdFilter.trim().toLowerCase();

  const filteredSummaries = useMemo(() => {
    return studentSummaries.filter((s) => {
      if (selectedStudentId !== 'all' && s.studentId !== selectedStudentId) {
        return false;
      }
      if (normalizedIdFilter) {
        const idMatch =
          s.studentId.toLowerCase().includes(normalizedIdFilter) ||
          s.displayName.toLowerCase().includes(normalizedIdFilter);
        if (!idMatch) return false;
      }
      if (normalizedQuery) {
        const attemptText = s.attempts
          .map((a) => {
            const detailText = (a.questionDetails ?? [])
              .map((d) => `${d.skill} ${d.topic} ${d.prompt}`)
              .join(' ');
            return `${a.assignmentTitle} ${detailText}`;
          })
          .join(' ');
        const haystack = `${s.studentId} ${s.displayName} ${attemptText}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [studentSummaries, selectedStudentId, normalizedIdFilter, normalizedQuery]);

  const filteredStudentIdSet = useMemo(
    () => new Set(filteredSummaries.map((s) => s.studentId)),
    [filteredSummaries],
  );

  const scopedAttempts = useMemo(
    () =>
      state.attempts.filter(
        (a) => !a.studentId || assignedIdSet.has(normalizeAccessId(a.studentId)),
      ),
    [state.attempts, assignedIdSet],
  );

  const visibleAttempts = useMemo(() => {
    const base =
      selectedStudentId === 'all'
        ? scopedAttempts
            .filter((a) => {
              if (!a.studentId) {
                return !normalizedIdFilter;
              }
              return filteredStudentIdSet.has(normalizeAccessId(a.studentId));
            })
            .slice()
            .reverse()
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
  }, [scopedAttempts, selectedStudentId, filteredStudentIdSet, normalizedIdFilter, normalizedQuery]);

  const totalTimedQuestions = useMemo(
    () =>
      scopedAttempts.reduce(
        (acc, a) => acc + (a.questionDetails?.length ?? a.questionIds.length),
        0,
      ),
    [scopedAttempts],
  );

  const handleDownloadExcelForStudents = (
    rows: readonly StudentExcelExportRow[],
    filename: string,
    description: string,
  ) => {
    if (rows.length === 0) {
      playSound('error');
      setExportNotice('No matching students to export.');
      return;
    }
    const bytes = buildStudentPerformanceWorkbook(rows);
    downloadExcelWorkbook(filename, bytes);
    playSound('success');
    setExportNotice(`Downloaded Excel report (${filename}) for ${description}.`);
  };

  return (
    <div
      id="t-panel-students"
      role="region"
      aria-label="Assigned Students Performance"
      style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}
    >
      <div className="section-header-row" style={{ marginBottom: 0 }}>
        <div>
          <h2>Assigned Students Performance &amp; Question Timings</h2>
          <p className="muted-copy">
            Filter assigned students by ID, inspect final results and 6-skill performance cards, and export to Excel in one click.
          </p>
        </div>

        <div className="row-wrap">
          <label className="filter-pill-wrap" htmlFor="teacher-filter-student-id">
            <span className="filter-pill-prefix">Filter ID:</span>
            <input
              id="teacher-filter-student-id"
              type="search"
              className="filter-pill-select"
              style={{ minInlineSize: '185px' }}
              value={studentIdFilter}
              onChange={(e) => setStudentIdFilter(e.target.value)}
              placeholder="e.g., STU-00001-1-1"
            />
          </label>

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

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              handleDownloadExcelForStudents(
                filteredSummaries,
                `LanguaLab_All_Students_Report_${teacherId}.xlsx`,
                `${filteredSummaries.length} student(s)`,
              )
            }
          >
            Download All Reports (Excel)
          </button>
        </div>
      </div>

      {exportNotice && (
        <p role="status" className="alert-inline-pass">
          {exportNotice}
        </p>
      )}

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
          <span>Submitted Assignments</span>
          <strong>{scopedAttempts.length}</strong>
        </div>
        <div className="section-pill-row">
          <span>Questions Timed</span>
          <strong>{totalTimedQuestions}</strong>
        </div>
      </div>

      <section
        aria-labelledby="student-roster-heading"
        style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
      >
        <h3 id="student-roster-heading">Student Details, Final Results &amp; 6-Skill Cards</h3>
        {filteredSummaries.length === 0 ? (
          <div className="empty-state-box">
            <h4>No Students Match Current Filter</h4>
            <p className="muted-copy">
              Clear the Student ID filter to view assigned students.
            </p>
            {(studentIdFilter || selectedStudentId !== 'all') && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setStudentIdFilter('');
                  setSelectedStudentId('all');
                }}
              >
                Clear Student Filter
              </button>
            )}
          </div>
        ) : (
          filteredSummaries.map((student) => {
            const isSelected = selectedStudentId === student.studentId;
            const overallCompletion =
              student.skillLevels.length > 0
                ? Math.round(
                    student.skillLevels.reduce((sum, sk) => sum + sk.completionPercent, 0) /
                      student.skillLevels.length,
                  )
                : 0;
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
                  gap: '12px',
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
                    <strong style={{ fontSize: '1.04rem' }}>{student.displayName}</strong>
                    <div className="muted-copy" style={{ fontSize: '0.84rem', fontFamily: 'var(--font-mono)' }}>
                      {student.studentId}
                    </div>
                  </div>
                  <div className="row-wrap">
                    <span className="status-tag status-tag-passed">
                      Overall: {overallCompletion}%
                    </span>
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
                </div>

                <div className="responsive-two-col">
                  <div className="section-pill-row">
                    <span>Final Result (Accuracy)</span>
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
                      {student.integrityBlockedCount} paste alert(s) · {student.focusLossCount} tab switch(es)
                      {student.flaggedExpressiveCount > 0 ? ` · ${student.flaggedExpressiveCount} flagged essay/speech` : ''}
                    </strong>
                  </div>
                </div>

                <div
                  className="student-skill-cards-grid"
                  aria-label={`6-skill performance cards for ${student.studentId}`}
                >
                  {student.skillLevels.map((sk) => (
                    <div key={sk.skill} className="student-skill-mini-card">
                      <div className="row-between" style={{ gap: '4px' }}>
                        <strong style={{ fontSize: '0.82rem' }}>{sk.label}</strong>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.76rem',
                            color: 'var(--accent-lime-text)',
                            fontWeight: 700,
                          }}
                        >
                          {sk.completionPercent}%
                        </span>
                      </div>
                      <div className="row-between muted-copy" style={{ fontSize: '0.74rem' }}>
                        <span>{sk.label}: {sk.level}/4</span>
                        <span>{sk.tierName}</span>
                      </div>
                      <div className="muted-copy" style={{ fontSize: '0.72rem' }}>
                        {sk.metaSummary}
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      handleDownloadExcelForStudents(
                        [student],
                        `LanguaLab_Report_${student.studentId}.xlsx`,
                        `${student.displayName} (${student.studentId})`,
                      )
                    }
                  >
                    Download Excel
                  </button>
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
                </div>
              </article>
            );
          })
        )}
      </section>

      <section aria-labelledby="attempt-timings-heading" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="section-header-row" style={{ marginBottom: 0 }}>
          <div>
            <h3 id="attempt-timings-heading">
              Student Submissions &amp; Time Taken Per Question ({visibleAttempts.length})
            </h3>
            <p className="muted-copy">
              Every submitted assignment includes the student's ID, score, total time, and exact time spent on each question.
            </p>
          </div>
        </div>

        {visibleAttempts.length === 0 ? (
          <div className="empty-state-box">
            <h4>No Student Submissions Yet</h4>
            <p className="muted-copy">
              When students complete an assignment, their full details and per-question timers appear here.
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
