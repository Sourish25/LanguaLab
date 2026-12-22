import { useMemo } from 'react';
import { getStudentsForTeacher, normalizeAccessId } from '../domain/accessIds';
import { scopeStateForStudent } from '../domain/actions';
import { computeAllSkillCards } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { formatDueDateLabel, formatDurationLabel, isDueDateOverdue } from '../domain/time';
import type { LanguaLabState, TeacherTab, UserSession } from '../types/domain';

export interface TeacherHomeDashboardProps {
  state: LanguaLabState;
  session: UserSession;
  avatarsByAccessId?: Record<string, string>;
  onNavigateTab: (tab: TeacherTab) => void;
}

interface RecentActivityRow {
  id: string;
  studentName: string;
  studentId: string;
  title: string;
  badgeText: string;
  badgeTone: 'passed' | 'neutral' | 'blocked';
  timestampMs: number;
  timeLabel: string;
}

interface StandingRow {
  studentId: string;
  name: string;
  initials: string;
  avgCompletion: number;
  accuracyPercent: number | null;
  attemptsCount: number;
  pendingMistakes: number;
  assignmentsDone: number;
  assignmentsTotal: number;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function compactAxisLabel(text: string): string {
  const clean = text.trim();
  if (clean.length <= 8) return clean;
  return `${clean.slice(0, 7).trimEnd()}…`;
}

export function TeacherHomeDashboard({
  state,
  session,
  avatarsByAccessId,
  onNavigateTab,
}: TeacherHomeDashboardProps) {
  const teacherId = session.accessId ?? '';
  const normTeacherId = normalizeAccessId(teacherId);

  const dashboard = useMemo(() => {
    const students = getStudentsForTeacher(state.accessIds, teacherId);

    const teacherAssignments = state.assignments.filter(
      (a) =>
        a.createdBy === 'teacher' &&
        (!a.teacherId || normalizeAccessId(a.teacherId) === normTeacherId),
    );

    let activeStudentCount = 0;
    let totalCorrect = 0;
    let totalAnswered = 0;
    let totalPendingMistakes = 0;
    let totalClearedMistakes = 0;
    let totalIntegrityAlerts = 0;
    let overdueAssignmentCount = 0;

    const assignmentCompletedSets = new Map<string, Set<string>>();
    for (const a of teacherAssignments) {
      assignmentCompletedSets.set(a.id, new Set<string>());
      if (a.dueDate && isDueDateOverdue(a.dueDate)) {
        overdueAssignmentCount += 1;
      }
    }

    const accuracyTrendRaw: Array<{
      id: string;
      label: string;
      studentName: string;
      hits: number;
      total: number;
      pct: number;
      timestampMs: number;
    }> = [];

    const recentRows: RecentActivityRow[] = [];
    const standings: StandingRow[] = [];

    for (const cred of students) {
      const sid = normalizeAccessId(cred.id);
      const scoped = scopeStateForStudent(state, sid);
      const attempts = state.attempts.filter(
        (a) => a.studentId && normalizeAccessId(a.studentId) === sid,
      );
      const mistakes = state.mistakes.filter(
        (m) => m.studentId && normalizeAccessId(m.studentId) === sid,
      );
      const writings = (state.writingSubmissions ?? []).filter(
        (w) => w.studentId && normalizeAccessId(w.studentId) === sid,
      );
      const speakings = (state.speakingAttempts ?? []).filter(
        (sp) => sp.studentId && normalizeAccessId(sp.studentId) === sid,
      );

      if (attempts.length > 0 || writings.length > 0 || speakings.length > 0) {
        activeStudentCount += 1;
      }

      const pending = mistakes.filter((m) => m.status === 'unresolved').length;
      const cleared = mistakes.filter((m) => m.status === 'cleared').length;
      totalPendingMistakes += pending;
      totalClearedMistakes += cleared;

      const blockedPaste = state.integrityBlockedByStudent?.[sid] ?? 0;
      const flaggedWritings = writings.filter((w) => w.authorship?.flagged).length;
      const flaggedSpeakings = speakings.filter((sp) => sp.authorship?.flagged).length;
      const flaggedAttempts = attempts.filter((a) => (a.integrityFlags?.length ?? 0) > 0).length;
      totalIntegrityAlerts += blockedPaste + flaggedWritings + flaggedSpeakings + flaggedAttempts;

      let stuCorrect = 0;
      let stuTotal = 0;
      for (const att of attempts) {
        totalCorrect += att.correctCount;
        totalAnswered += att.totalQuestions;
        stuCorrect += att.correctCount;
        stuTotal += att.totalQuestions;
        const doneSet = assignmentCompletedSets.get(att.assignmentId);
        if (doneSet) doneSet.add(sid);
        const pct = Math.round((att.correctCount / Math.max(1, att.totalQuestions)) * 100);
        const ts = new Date(att.completedAt).getTime();
        const safeTs = Number.isFinite(ts) ? ts : 0;
        accuracyTrendRaw.push({
          id: att.id,
          label: att.assignmentTitle,
          studentName: cred.label,
          hits: att.correctCount,
          total: att.totalQuestions,
          pct,
          timestampMs: safeTs,
        });
        recentRows.push({
          id: `att-${att.id}`,
          studentName: cred.label,
          studentId: sid,
          title: att.assignmentTitle,
          badgeText: `${pct}%`,
          badgeTone: pct >= 80 ? 'passed' : pct >= 50 ? 'neutral' : 'blocked',
          timestampMs: safeTs,
          timeLabel:
            att.totalDurationMs && att.totalDurationMs > 0
              ? formatDurationLabel(att.totalDurationMs)
              : 'Submitted',
        });
      }

      for (const w of writings) {
        const ts = new Date(w.submittedAt).getTime();
        recentRows.push({
          id: `wr-${w.id}`,
          studentName: cred.label,
          studentId: sid,
          title: `Writing: ${w.topic}`,
          badgeText: `${w.wordCount}w`,
          badgeTone: w.authorship?.flagged ? 'blocked' : 'neutral',
          timestampMs: Number.isFinite(ts) ? ts : 0,
          timeLabel: 'Essay',
        });
      }

      for (const sp of speakings) {
        const ts = new Date(sp.submittedAt).getTime();
        recentRows.push({
          id: `sp-${sp.id}`,
          studentName: cred.label,
          studentId: sid,
          title: `Speaking: ${sp.title}`,
          badgeText: sp.accuracyPercent !== null ? `${Math.round(sp.accuracyPercent)}%` : 'Done',
          badgeTone: sp.authorship?.flagged
            ? 'blocked'
            : sp.accuracyPercent !== null && sp.accuracyPercent >= 80
              ? 'passed'
              : sp.accuracyPercent !== null && sp.accuracyPercent < 50
                ? 'blocked'
                : 'neutral',
          timestampMs: Number.isFinite(ts) ? ts : 0,
          timeLabel: 'Speech',
        });
      }

      const cards = computeAllSkillCards({
        ...scoped,
        attempts,
        mistakes,
        writingSubmissions: writings,
        speakingAttempts: speakings,
      });
      const avgCompletion =
        cards.length > 0
          ? Math.round(cards.reduce((sum, c) => sum + c.completionPercent, 0) / cards.length)
          : 0;
      const doneCount = teacherAssignments.filter((a) =>
        assignmentCompletedSets.get(a.id)?.has(sid),
      ).length;

      standings.push({
        studentId: sid,
        name: cred.label,
        initials: getInitials(cred.label),
        avgCompletion,
        accuracyPercent: stuTotal > 0 ? Math.round((stuCorrect / stuTotal) * 100) : null,
        attemptsCount: attempts.length + writings.length + speakings.length,
        pendingMistakes: pending,
        assignmentsDone: doneCount,
        assignmentsTotal: teacherAssignments.length,
      });
    }

    const totalPossiblePairs = teacherAssignments.length * students.length;
    let completedPairs = 0;
    const assignmentPulse = teacherAssignments.map((a) => {
      const doneSet = assignmentCompletedSets.get(a.id) ?? new Set<string>();
      const doneCount = doneSet.size;
      completedPairs += doneCount;
      const pct = students.length > 0 ? Math.round((doneCount / students.length) * 100) : 0;
      const dueLabel = a.dueDate ? formatDueDateLabel(a.dueDate) : null;
      const overdue = a.dueDate ? isDueDateOverdue(a.dueDate) : false;
      return {
        id: a.id,
        title: a.title,
        shortLabel: compactAxisLabel(a.title),
        doneCount,
        totalStudents: students.length,
        pct,
        dueLabel,
        overdue,
      };
    });

    const classAccuracy =
      totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null;
    const assignmentRate =
      totalPossiblePairs > 0 ? Math.round((completedPairs / totalPossiblePairs) * 100) : null;
    const activeRate =
      students.length > 0 ? Math.round((activeStudentCount / students.length) * 100) : 0;

    standings.sort(
      (a, b) =>
        (b.accuracyPercent ?? -1) - (a.accuracyPercent ?? -1) ||
        b.avgCompletion - a.avgCompletion ||
        b.attemptsCount - a.attemptsCount ||
        a.name.localeCompare(b.name),
    );
    accuracyTrendRaw.sort((a, b) => a.timestampMs - b.timestampMs);
    recentRows.sort((a, b) => b.timestampMs - a.timestampMs);

    return {
      studentCount: students.length,
      activeStudentCount,
      inactiveStudentCount: Math.max(0, students.length - activeStudentCount),
      activeRate,
      assignmentCount: teacherAssignments.length,
      overdueAssignmentCount,
      completedPairs,
      totalPossiblePairs,
      assignmentRate,
      classAccuracy,
      totalCorrect,
      totalAnswered,
      totalPendingMistakes,
      totalClearedMistakes,
      totalIntegrityAlerts,
      assignmentPulse: assignmentPulse.slice(0, 6),
      accuracyTrend: accuracyTrendRaw.slice(-8),
      standings: standings.slice(0, 6),
      recentRows: recentRows.slice(0, 4),
    };
  }, [state, teacherId, normTeacherId]);

  const goTab = (tab: TeacherTab) => {
    playSound('click');
    onNavigateTab(tab);
  };

  const chartW = 280;
  const chartH = 92;
  const padL = 28;
  const padR = 12;
  const padT = 10;
  const padB = 12;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const trend = dashboard.accuracyTrend;
  const trendPoints = trend.map((item, idx) => {
    const x =
      trend.length <= 1
        ? padL + plotW / 2
        : Number((padL + (idx / (trend.length - 1)) * plotW).toFixed(1));
    const clamped = Math.max(0, Math.min(100, item.pct));
    const y = Number((padT + (1 - clamped / 100) * plotH).toFixed(1));
    return { ...item, x, y };
  });

  const linePath = trendPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  const areaPath =
    trendPoints.length >= 2
      ? `${linePath} L ${trendPoints[trendPoints.length - 1].x} ${padT + plotH} L ${trendPoints[0].x} ${padT + plotH} Z`
      : '';

  const totalMistakes = dashboard.totalClearedMistakes + dashboard.totalPendingMistakes;
  const clearedShare = totalMistakes > 0 ? (dashboard.totalClearedMistakes / totalMistakes) * 100 : 100;
  const pendingShare = totalMistakes > 0 ? (dashboard.totalPendingMistakes / totalMistakes) * 100 : 0;

  return (
    <div id="t-panel-home" role="region" aria-label="Teacher Home" className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="row-wrap">
            <h2 style={{ fontFamily: 'var(--font-display)', textTransform: 'uppercase', letterSpacing: '0.02em', fontSize: 'clamp(1.4rem, 1.15rem + 0.9vw, 1.9rem)' }}>Class Overview</h2>
            <span className="status-tag status-tag-neutral">
              {dashboard.studentCount} Student{dashboard.studentCount === 1 ? '' : 's'}
            </span>
            <span className="status-tag status-tag-passed">
              {dashboard.activeRate}% Active
            </span>
          </div>
          <p className="page-subtitle">
            Live class snapshot across assignments, accuracy, mistakes, and student standings.
          </p>
        </div>

        <div className="row-wrap">
          <button type="button" className="btn btn-primary" onClick={() => goTab('distribute')}>
            New Assignment
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => goTab('questions')}>
            Set Questions
          </button>
        </div>
      </div>

      <section className="bento-card scroll-reveal" aria-label="Class Progress">
        <div className="section-header-row" style={{ marginBottom: 0 }}>
          <div>
            <h3 className="bento-card-title">Class Progress</h3>
            <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
              {dashboard.activeStudentCount} of {dashboard.studentCount} student{dashboard.studentCount === 1 ? '' : 's'} active ·{' '}
              {dashboard.assignmentCount} published assignment{dashboard.assignmentCount === 1 ? '' : 's'}.
            </p>
          </div>
          <span className="bento-total-readout">
            <strong>{dashboard.totalCorrect}/{dashboard.totalAnswered}</strong> Graded Correct
          </span>
        </div>

        <div className="continuous-tick-bar" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div className="continuous-tick-item is-active">
            <progress
              className="skill-progress-bar skill-progress-bar-lg"
              value={dashboard.activeRate}
              max={100}
              aria-label={`Active students ${dashboard.activeRate}%`}
            />
            <span className="continuous-tick-title">Active Students</span>
            <span className="continuous-tick-meta">
              {dashboard.activeStudentCount}/{dashboard.studentCount} · {dashboard.inactiveStudentCount} not started
            </span>
          </div>

          <div className="continuous-tick-item is-active">
            <progress
              className="skill-progress-bar skill-progress-bar-lg"
              value={dashboard.assignmentRate ?? 0}
              max={100}
              aria-label={`Assignments done ${dashboard.assignmentRate ?? 0}%`}
            />
            <span className="continuous-tick-title">Assignments Done</span>
            <span className="continuous-tick-meta">
              {dashboard.completedPairs}/{dashboard.totalPossiblePairs} · {dashboard.assignmentRate ?? 0}% submitted
            </span>
          </div>

          <div className="continuous-tick-item is-active">
            <progress
              className="skill-progress-bar skill-progress-bar-lg"
              value={dashboard.classAccuracy ?? 0}
              max={100}
              aria-label={`Class accuracy ${dashboard.classAccuracy ?? 0}%`}
            />
            <span className="continuous-tick-title">Class Accuracy</span>
            <span className="continuous-tick-meta">
              {dashboard.classAccuracy !== null ? `${dashboard.classAccuracy}% avg` : 'No attempts yet'}
            </span>
          </div>
        </div>
      </section>

      <section className="bento-charts-grid" aria-label="Teacher analytics widgets">
        <div className="bento-left-column">
          <div className="bento-top-pair">
            <article className="bento-card scroll-reveal">
              <div className="bento-card-head">
                <h3 className="bento-card-title">Class Accuracy</h3>
                <span className="bento-total-readout">
                  <strong>{trend.length}</strong> Attempt{trend.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="kpi-pair">
                <div className="kpi-item">
                  <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                  <span className="kpi-value">
                    {dashboard.classAccuracy !== null ? `${dashboard.classAccuracy}%` : '--'}
                  </span>
                  <span className="kpi-label">Accuracy Rate</span>
                </div>
                <div className="kpi-item">
                  <span className="kpi-triangle-up" style={{ color: 'var(--text-muted)' }} aria-hidden="true">●</span>
                  <span className="kpi-value">
                    {dashboard.totalAnswered > 0 ? `${dashboard.totalCorrect}/${dashboard.totalAnswered}` : '--'}
                  </span>
                  <span className="kpi-label">Correct</span>
                </div>
              </div>

              <div className="accuracy-chart-wrap">
                {trendPoints.length === 0 ? (
                  <p className="sparkline-empty">
                    Class accuracy curve appears once students submit assessments.
                  </p>
                ) : trendPoints.length === 1 ? (
                  <div
                    className="single-attempt-bars"
                    role="img"
                    aria-label={`Latest attempt: ${trendPoints[0].pct}% accuracy (${trendPoints[0].hits} of ${trendPoints[0].total})`}
                  >
                    <div className="single-bar-row">
                      <span className="single-bar-label">A1</span>
                      <div className="single-bar-track">
                        <span
                          className={`single-bar-fill ${trendPoints[0].pct >= 50 ? 'fill-lime' : 'fill-orange'}`}
                          style={{
                            width: `${trendPoints[0].pct > 0 ? Math.max(8, trendPoints[0].pct) : 0}%`,
                          }}
                        />
                      </div>
                      <span className="single-bar-val">{trendPoints[0].pct}%</span>
                    </div>
                  </div>
                ) : (
                  <svg
                    className="accuracy-area-svg"
                    viewBox={`0 0 ${chartW} ${chartH}`}
                    role="img"
                    aria-label={`Class accuracy trend across ${trendPoints.length} attempts, latest ${trendPoints[trendPoints.length - 1].pct}%`}
                  >
                    <defs>
                      <linearGradient id="ll-tch-acc-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B8F25A" stopOpacity="0.3" />
                        <stop offset="100%" stopColor="#B8F25A" stopOpacity="0" />
                      </linearGradient>
                    </defs>

                    {[0, 0.5, 1].map((tick) => {
                      const y = Number((padT + (1 - tick) * plotH).toFixed(1));
                      return (
                        <g key={tick}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={chartW - padR}
                            y2={y}
                            stroke="rgba(255,255,255,0.08)"
                            strokeWidth="1"
                            strokeDasharray={tick === 0.5 ? '3 4' : undefined}
                          />
                          <text
                            x={padL - 6}
                            y={y + 3}
                            textAnchor="end"
                            fill="#A3A3A3"
                            fontSize="8.5"
                            fontFamily="var(--font-mono)"
                          >
                            {Math.round(tick * 100)}
                          </text>
                        </g>
                      );
                    })}

                    <path d={areaPath} fill="url(#ll-tch-acc-fill)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#B8F25A"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {trendPoints.map((pt, idx) => (
                      <circle
                        key={pt.id}
                        cx={pt.x}
                        cy={pt.y}
                        r="4"
                        fill="#161616"
                        stroke="#B8F25A"
                        strokeWidth="2.2"
                      >
                        <title>{`A${idx + 1}: ${pt.studentName} · ${pt.label} - ${pt.pct}% (${pt.hits}/${pt.total})`}</title>
                      </circle>
                    ))}
                  </svg>
                )}
              </div>
            </article>

            <article className="bento-card scroll-reveal">
              <div className="bento-card-head">
                <h3 className="bento-card-title">Assignment Progress</h3>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTab('distribute')}>
                  Manage
                </button>
              </div>

              <div className="kpi-pair">
                <div className="kpi-item">
                  <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                  <span className="kpi-value">
                    {dashboard.assignmentRate !== null ? `${dashboard.assignmentRate}%` : '--'}
                  </span>
                  <span className="kpi-label">Done Rate</span>
                </div>
                <div className="kpi-item">
                  <span className="kpi-triangle-down" aria-hidden="true">▼</span>
                  <span className="kpi-value">{dashboard.overdueAssignmentCount}</span>
                  <span className="kpi-label">Overdue</span>
                </div>
              </div>

              <div className="pace-bars-wrap">
                {dashboard.assignmentPulse.length === 0 ? (
                  <p className="sparkline-empty">
                    Publish an assignment to chart completion rates.
                  </p>
                ) : (
                  <div
                    className="pace-bars-grid"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, dashboard.assignmentPulse.length)}, minmax(0, 1fr))`,
                    }}
                    role="img"
                    aria-label={`Completion rates for ${dashboard.assignmentPulse.length} assignment(s)`}
                  >
                    {dashboard.assignmentPulse.map((item) => {
                      const heightPct = item.pct > 0 ? Math.max(20, item.pct) : 14;
                      const tone = item.overdue
                        ? 'pace-orange'
                        : item.pct >= 80
                          ? 'pace-lime'
                          : item.pct >= 40
                            ? 'pace-white'
                            : 'pace-orange';
                      return (
                        <div
                          key={item.id}
                          className="pace-bar-col"
                          title={`${item.title}: ${item.doneCount}/${item.totalStudents} submitted (${item.pct}%)${item.dueLabel ? ` · Due ${item.dueLabel}` : ''}`}
                        >
                          <span className="pace-bar-val">
                            {item.doneCount}/{item.totalStudents}
                          </span>
                          <div className="pace-bar-track">
                            <span
                              className={`pace-bar-fill ${tone}`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span className="pace-bar-label">{item.shortLabel}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </article>
          </div>

          <article className="bento-card scroll-reveal">
            <div className="bento-card-head">
              <h3 className="bento-card-title">Mistakes &amp; Integrity</h3>
              <span className="bento-total-readout">
                Mistakes: <strong>{totalMistakes}</strong>
              </span>
            </div>

            <div className="pool-summary-counts">
              <div className="pool-count-item">
                <span className="pool-count-val is-lime">{dashboard.totalClearedMistakes}</span>
                <span className="pool-count-label">Cleared</span>
              </div>
              <div className="pool-count-item">
                <span className={`pool-count-val ${dashboard.totalPendingMistakes > 0 ? 'is-orange' : ''}`}>
                  {dashboard.totalPendingMistakes}
                </span>
                <span className="pool-count-label">Pending</span>
              </div>
              <div className="pool-count-item">
                <span className={`pool-count-val ${dashboard.totalIntegrityAlerts > 0 ? 'is-orange' : ''}`}>
                  {dashboard.totalIntegrityAlerts}
                </span>
                <span className="pool-count-label">Integrity Alerts</span>
              </div>
            </div>

            <div
              className="topic-mastery-track"
              role="img"
              aria-label={`Mistakes cleared ${dashboard.totalClearedMistakes}, pending ${dashboard.totalPendingMistakes}`}
            >
              {totalMistakes > 0 && clearedShare > 0 && (
                <span
                  className="topic-mastery-seg seg-lime"
                  style={{ width: `${clearedShare}%` }}
                  title={`${dashboard.totalClearedMistakes} cleared`}
                />
              )}
              {totalMistakes > 0 && pendingShare > 0 && (
                <span
                  className="topic-mastery-seg seg-orange"
                  style={{ width: `${pendingShare}%` }}
                  title={`${dashboard.totalPendingMistakes} pending`}
                />
              )}
            </div>

            {dashboard.recentRows.length === 0 ? (
              <p className="sparkline-empty" style={{ marginTop: '6px' }}>
                Recent quizzes, essays, and read-aloud attempts appear here.
              </p>
            ) : (
              <ul className="recent-session-list" aria-label="Recent student submissions">
                {dashboard.recentRows.map((item) => (
                  <li key={item.id} className="recent-session-row">
                    <div style={{ minWidth: 0 }}>
                      <div className="recent-session-title">{item.title}</div>
                      <div className="muted-copy" style={{ fontSize: '0.76rem' }}>
                        {item.studentName} · {item.timeLabel}
                      </div>
                    </div>
                    <span className={`status-tag status-tag-${item.badgeTone}`}>
                      {item.badgeText}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>

        <article className="bento-card bento-card-tall scroll-reveal">
          <div className="bento-card-head">
            <h3 className="bento-card-title">Student Standings</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTab('students')}>
              All Students
            </button>
          </div>

          {dashboard.standings.length === 0 ? (
            <div className="empty-state-box">
              <h4>No Assigned Students</h4>
              <p className="muted-copy">Assigned students will appear here once provisioned.</p>
            </div>
          ) : (
            <ul className="standings-list" aria-label="Student standings">
              {dashboard.standings.map((row, idx) => (
                <li key={row.studentId} className="standings-row">
                  <div className="standings-top">
                    <div className="standings-identity">
                      <span className={`standings-rank ${idx === 0 && row.accuracyPercent !== null ? 'is-top' : ''}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="standings-avatar" aria-hidden="true">
                        {(() => {
                          const avatarUrl = avatarsByAccessId?.[normalizeAccessId(row.studentId)];
                          return avatarUrl ? (
                            <img src={avatarUrl} alt="" className="standings-avatar-img" />
                          ) : (
                            row.initials
                          );
                        })()}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="standings-name">{row.name}</div>
                        <div className="standings-id">{row.studentId}</div>
                      </div>
                    </div>
                    <span
                      className={`standings-score ${
                        row.accuracyPercent !== null && row.accuracyPercent >= 80
                          ? 'is-lime'
                          : row.accuracyPercent !== null && row.accuracyPercent < 50
                            ? 'is-orange'
                            : ''
                      }`}
                    >
                      {row.accuracyPercent !== null ? `${row.accuracyPercent}%` : '--'}
                    </span>
                  </div>
                  <progress
                    className="skill-progress-bar topic-clean-bar"
                    value={row.avgCompletion}
                    max={100}
                    aria-label={`${row.name} overall progress ${row.avgCompletion}%`}
                  />
                  <div className="standings-meta">
                    <span>{row.avgCompletion}% skill progress</span>
                    <span>
                      {row.assignmentsTotal > 0
                        ? `${row.assignmentsDone}/${row.assignmentsTotal} tasks`
                        : `${row.attemptsCount} attempt${row.attemptsCount === 1 ? '' : 's'}`}
                      {row.pendingMistakes > 0 && (
                        <span className="topic-clean-pending"> · {row.pendingMistakes} due</span>
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>
    </div>
  );
}
