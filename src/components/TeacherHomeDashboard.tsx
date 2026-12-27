import { useMemo, useState } from 'react';
import { getStudentsForTeacher, normalizeAccessId } from '../domain/accessIds';
import { scopeStateForStudent } from '../domain/actions';
import { loadTeacherCrIds, MAX_CRS_PER_TEACHER } from '../domain/crRegistry';
import { ALL_SKILLS, computeAllSkillCards } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import {
  formatDueDateLabel,
  formatDurationLabel,
  getLiveAssignmentWindow,
  isDueDateOverdue,
} from '../domain/time';
import type {
  AllSkill,
  LanguaLabState,
  MistakeRecord,
  SpeakingAttempt,
  TeacherTab,
  TestAttempt,
  UserSession,
  WritingSubmission,
} from '../types/domain';
import { SkillIcon } from './Icons';

const ALL_SKILL_LABELS: Record<AllSkill, string> = {
  vocabulary: 'Vocabulary',
  grammar: 'Grammar',
  listening: 'Listening',
  speaking: 'Speaking',
  reading: 'Reading',
  writing: 'Writing',
};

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
  kindLabel: string;
  badgeText: string;
  badgeTone: 'passed' | 'neutral' | 'blocked';
  timestampMs: number;
  timeLabel: string;
}

interface StandingRow {
  studentId: string;
  name: string;
  initials: string;
  isCr: boolean;
  avgCompletion: number;
  accuracyPercent: number | null;
  attemptsCount: number;
  pendingMistakes: number;
  integrityAlerts: number;
  assignmentsDone: number;
  assignmentsTotal: number;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function TeacherHomeDashboard({
  state,
  session,
  avatarsByAccessId,
  onNavigateTab,
}: TeacherHomeDashboardProps) {
  const teacherId = session.accessId ?? '';
  const normTeacherId = normalizeAccessId(teacherId);
  const [standingsTab, setStandingsTab] = useState<'top' | 'attention'>('top');

  const crIds = useMemo(() => new Set(loadTeacherCrIds(normTeacherId)), [normTeacherId]);

  const dashboard = useMemo(() => {
    const students = getStudentsForTeacher(state.accessIds, teacherId);

    const teacherAssignments = state.assignments.filter(
      (a) =>
        a.createdBy === 'teacher' &&
        (!a.teacherId || normalizeAccessId(a.teacherId) === normTeacherId),
    );

    const ownQuestionCount =
      state.bank.filter(
        (q) => q.source === 'teacher' && (!q.teacherId || normalizeAccessId(q.teacherId) === normTeacherId),
      ).length +
      (state.writingPrompts ?? []).filter(
        (w) => w.createdBy === 'teacher' && (!w.teacherId || normalizeAccessId(w.teacherId) === normTeacherId),
      ).length +
      (state.speakingParagraphs ?? []).filter(
        (s) => s.createdBy === 'teacher' && (!s.teacherId || normalizeAccessId(s.teacherId) === normTeacherId),
      ).length;

    // Pre-index per-student records in a single O(M) pass for fast rendering with 100+ students
    const attemptsByStudent = new Map<string, TestAttempt[]>();
    const mistakesByStudent = new Map<string, MistakeRecord[]>();
    const writingsByStudent = new Map<string, WritingSubmission[]>();
    const speakingsByStudent = new Map<string, SpeakingAttempt[]>();

    for (const att of state.attempts) {
      if (!att.studentId) continue;
      const key = normalizeAccessId(att.studentId);
      const list = attemptsByStudent.get(key);
      if (list) list.push(att);
      else attemptsByStudent.set(key, [att]);
    }
    for (const m of state.mistakes) {
      if (!m.studentId) continue;
      const key = normalizeAccessId(m.studentId);
      const list = mistakesByStudent.get(key);
      if (list) list.push(m);
      else mistakesByStudent.set(key, [m]);
    }
    for (const w of state.writingSubmissions ?? []) {
      if (!w.studentId) continue;
      const key = normalizeAccessId(w.studentId);
      const list = writingsByStudent.get(key);
      if (list) list.push(w);
      else writingsByStudent.set(key, [w]);
    }
    for (const sp of state.speakingAttempts ?? []) {
      if (!sp.studentId) continue;
      const key = normalizeAccessId(sp.studentId);
      const list = speakingsByStudent.get(key);
      if (list) list.push(sp);
      else speakingsByStudent.set(key, [sp]);
    }

    let activeStudentCount = 0;
    let totalCorrect = 0;
    let totalAnswered = 0;
    let totalQuestionDurationMs = 0;
    let timedQuestionCount = 0;
    let totalPendingMistakes = 0;
    let totalClearedMistakes = 0;
    let totalIntegrityAlerts = 0;
    let pendingWritingReviews = 0;
    let pendingSpeakingReviews = 0;
    let overdueAssignmentCount = 0;
    let unpublishedLiveCount = 0;

    const assignmentCompletedSets = new Map<string, Set<string>>();
    for (const a of teacherAssignments) {
      assignmentCompletedSets.set(a.id, new Set<string>());
      if (a.liveSchedule) {
        const win = getLiveAssignmentWindow(a.liveSchedule);
        if (win?.phase === 'ended' && !a.resultsPublishedAt) {
          unpublishedLiveCount += 1;
        }
      } else if (a.dueDate && isDueDateOverdue(a.dueDate)) {
        overdueAssignmentCount += 1;
      }
    }

    const skillBuckets = new Map<
      AllSkill,
      { answered: number; correct: number; submissions: number; pendingMistakes: number }
    >();
    for (const sk of ALL_SKILLS) {
      skillBuckets.set(sk, { answered: 0, correct: 0, submissions: 0, pendingMistakes: 0 });
    }

    const recentRows: RecentActivityRow[] = [];
    const activeStandings: StandingRow[] = [];
    const attentionStandings: StandingRow[] = [];

    for (const cred of students) {
      const sid = normalizeAccessId(cred.id);
      const attempts = attemptsByStudent.get(sid) ?? [];
      const mistakes = mistakesByStudent.get(sid) ?? [];
      const writings = writingsByStudent.get(sid) ?? [];
      const speakings = speakingsByStudent.get(sid) ?? [];

      const hasActivity = attempts.length > 0 || writings.length > 0 || speakings.length > 0;
      const pending = mistakes.filter((m) => m.status === 'unresolved').length;
      const cleared = mistakes.filter((m) => m.status === 'cleared').length;
      totalPendingMistakes += pending;
      totalClearedMistakes += cleared;

      for (const m of mistakes) {
        if (m.status === 'unresolved') {
          const b = skillBuckets.get(m.skill);
          if (b) b.pendingMistakes += 1;
        }
      }

      const blockedPaste = state.integrityBlockedByStudent?.[sid] ?? 0;
      const flaggedWritings = writings.filter((w) => w.authorship?.flagged).length;
      const flaggedSpeakings = speakings.filter((sp) => sp.authorship?.flagged).length;
      const flaggedAttempts = attempts.filter((a) => (a.integrityFlags?.length ?? 0) > 0).length;
      const studentIntegrity = blockedPaste + flaggedWritings + flaggedSpeakings + flaggedAttempts;
      totalIntegrityAlerts += studentIntegrity;

      if (!hasActivity && studentIntegrity === 0 && pending === 0) {
        continue;
      }
      if (hasActivity) activeStudentCount += 1;

      let stuCorrect = 0;
      let stuTotal = 0;
      for (const att of attempts) {
        totalCorrect += att.correctCount;
        totalAnswered += att.totalQuestions;
        stuCorrect += att.correctCount;
        stuTotal += att.totalQuestions;
        const doneSet = assignmentCompletedSets.get(att.assignmentId);
        if (doneSet) doneSet.add(sid);

        for (const d of att.questionDetails ?? []) {
          const b = skillBuckets.get(d.skill);
          if (b) {
            b.answered += 1;
            if (d.isCorrect) b.correct += 1;
          }
          if (d.timeSpentMs > 0) {
            totalQuestionDurationMs += d.timeSpentMs;
            timedQuestionCount += 1;
          }
        }

        const pct = Math.round((att.correctCount / Math.max(1, att.totalQuestions)) * 100);
        const ts = new Date(att.completedAt).getTime();
        recentRows.push({
          id: `att-${att.id}`,
          studentName: cred.label,
          studentId: sid,
          title: att.assignmentTitle,
          kindLabel: 'Quiz',
          badgeText: `${pct}%`,
          badgeTone: pct >= 80 ? 'passed' : pct >= 50 ? 'neutral' : 'blocked',
          timestampMs: Number.isFinite(ts) ? ts : 0,
          timeLabel:
            att.totalDurationMs && att.totalDurationMs > 0
              ? formatDurationLabel(att.totalDurationMs)
              : 'Submitted',
        });
      }

      for (const w of writings) {
        const b = skillBuckets.get('writing');
        if (b) b.submissions += 1;
        const needsReview = !w.teacherFeedback && !w.reviewedAt;
        if (needsReview) pendingWritingReviews += 1;
        const ts = new Date(w.submittedAt).getTime();
        recentRows.push({
          id: `wr-${w.id}`,
          studentName: cred.label,
          studentId: sid,
          title: w.topic,
          kindLabel: 'Writing',
          badgeText: w.authorship?.flagged ? 'Flagged' : needsReview ? 'Needs Review' : `${w.wordCount}w`,
          badgeTone: w.authorship?.flagged ? 'blocked' : needsReview ? 'neutral' : 'passed',
          timestampMs: Number.isFinite(ts) ? ts : 0,
          timeLabel: `${w.wordCount} words`,
        });
      }

      for (const sp of speakings) {
        const b = skillBuckets.get('speaking');
        if (b) {
          b.submissions += 1;
          if (sp.accuracyPercent !== null) {
            b.answered += 1;
            if (sp.accuracyPercent >= 80) b.correct += 1;
          }
        }
        const needsReview = !sp.teacherFeedback && !sp.reviewedAt;
        if (needsReview) pendingSpeakingReviews += 1;
        const ts = new Date(sp.submittedAt).getTime();
        recentRows.push({
          id: `sp-${sp.id}`,
          studentName: cred.label,
          studentId: sid,
          title: sp.title,
          kindLabel: 'Speaking',
          badgeText: sp.authorship?.flagged
            ? 'Flagged'
            : sp.accuracyPercent !== null
              ? `${Math.round(sp.accuracyPercent)}%`
              : needsReview
                ? 'Needs Review'
                : 'Done',
          badgeTone: sp.authorship?.flagged
            ? 'blocked'
            : sp.accuracyPercent !== null && sp.accuracyPercent >= 80
              ? 'passed'
              : sp.accuracyPercent !== null && sp.accuracyPercent < 50
                ? 'blocked'
                : 'neutral',
          timestampMs: Number.isFinite(ts) ? ts : 0,
          timeLabel: sp.durationMs > 0 ? formatDurationLabel(sp.durationMs) : 'Audio',
        });
      }

      const scoped = scopeStateForStudent(state, sid);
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

      const row: StandingRow = {
        studentId: sid,
        name: cred.label,
        initials: getInitials(cred.label),
        isCr: crIds.has(sid),
        avgCompletion,
        accuracyPercent: stuTotal > 0 ? Math.round((stuCorrect / stuTotal) * 100) : null,
        attemptsCount: attempts.length + writings.length + speakings.length,
        pendingMistakes: pending,
        integrityAlerts: studentIntegrity,
        assignmentsDone: doneCount,
        assignmentsTotal: teacherAssignments.length,
      };

      if (hasActivity) activeStandings.push(row);
      if (pending > 0 || studentIntegrity > 0 || (row.accuracyPercent !== null && row.accuracyPercent < 60)) {
        attentionStandings.push(row);
      }
    }

    const totalPossiblePairs = teacherAssignments.length * students.length;
    let completedPairs = 0;
    const assignmentPulse = teacherAssignments.map((a) => {
      const doneSet = assignmentCompletedSets.get(a.id) ?? new Set<string>();
      const doneCount = doneSet.size;
      completedPairs += doneCount;
      const pct = students.length > 0 ? Math.round((doneCount / students.length) * 100) : 0;
      const dueLabel = a.dueDate ? formatDueDateLabel(a.dueDate) : null;
      const overdue = !a.liveSchedule && a.dueDate ? isDueDateOverdue(a.dueDate) : false;
      const liveInfo = a.liveSchedule ? getLiveAssignmentWindow(a.liveSchedule) : null;
      const statusLabel = liveInfo
        ? liveInfo.phase === 'live'
          ? 'Live Now'
          : liveInfo.phase === 'upcoming'
            ? 'Scheduled'
            : a.resultsPublishedAt
              ? 'Published'
              : 'Results Pending'
        : overdue
          ? 'Overdue'
          : dueLabel
            ? `Due ${dueLabel}`
            : 'Open';
      const statusTone: 'passed' | 'neutral' | 'blocked' =
        liveInfo?.phase === 'live' || (liveInfo?.phase === 'ended' && !a.resultsPublishedAt)
          ? 'blocked'
          : overdue
            ? 'blocked'
            : pct >= 80
              ? 'passed'
              : 'neutral';
      return {
        id: a.id,
        title: a.title,
        doneCount,
        totalStudents: students.length,
        pct,
        statusLabel,
        statusTone,
      };
    });

    const classAccuracy =
      totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null;
    const assignmentRate =
      totalPossiblePairs > 0 ? Math.round((completedPairs / totalPossiblePairs) * 100) : null;
    const activeRate =
      students.length > 0 ? Math.round((activeStudentCount / students.length) * 100) : 0;
    const avgTimePerQuestionMs =
      timedQuestionCount > 0 ? Math.round(totalQuestionDurationMs / timedQuestionCount) : null;

    const skillBreakdown = ALL_SKILLS.map((sk) => {
      const b = skillBuckets.get(sk)!;
      const accuracy = b.answered > 0 ? Math.round((b.correct / b.answered) * 100) : null;
      return {
        skill: sk,
        label: ALL_SKILL_LABELS[sk],
        accuracy,
        answered: b.answered,
        submissions: b.submissions,
        pendingMistakes: b.pendingMistakes,
      };
    });

    activeStandings.sort(
      (a, b) =>
        (b.accuracyPercent ?? -1) - (a.accuracyPercent ?? -1) ||
        b.avgCompletion - a.avgCompletion ||
        b.attemptsCount - a.attemptsCount ||
        a.studentId.localeCompare(b.studentId, undefined, { numeric: true }),
    );
    attentionStandings.sort(
      (a, b) =>
        b.pendingMistakes - a.pendingMistakes ||
        b.integrityAlerts - a.integrityAlerts ||
        (a.accuracyPercent ?? 101) - (b.accuracyPercent ?? 101) ||
        a.studentId.localeCompare(b.studentId, undefined, { numeric: true }),
    );
    recentRows.sort((a, b) => b.timestampMs - a.timestampMs);

    const totalActionNeeded =
      pendingWritingReviews + pendingSpeakingReviews + unpublishedLiveCount;

    return {
      studentCount: students.length,
      activeStudentCount,
      inactiveStudentCount: Math.max(0, students.length - activeStudentCount),
      activeRate,
      ownQuestionCount,
      assignmentCount: teacherAssignments.length,
      overdueAssignmentCount,
      unpublishedLiveCount,
      pendingWritingReviews,
      pendingSpeakingReviews,
      totalActionNeeded,
      completedPairs,
      totalPossiblePairs,
      assignmentRate,
      classAccuracy,
      avgTimePerQuestionMs,
      totalCorrect,
      totalAnswered,
      totalPendingMistakes,
      totalClearedMistakes,
      totalIntegrityAlerts,
      assignmentPulse: assignmentPulse.slice(0, 6),
      skillBreakdown,
      activeStandings: activeStandings.slice(0, 6),
      attentionStandings: attentionStandings.slice(0, 6),
      recentRows: recentRows.slice(0, 6),
    };
  }, [state, teacherId, normTeacherId, crIds]);

  const goTab = (tab: TeacherTab) => {
    playSound('click');
    onNavigateTab(tab);
  };

  const totalMistakes = dashboard.totalClearedMistakes + dashboard.totalPendingMistakes;
  const visibleStandings =
    standingsTab === 'top' ? dashboard.activeStandings : dashboard.attentionStandings;

  return (
    <div id="t-panel-home" role="region" aria-label="Teacher Home" className="stack-lg">
      {/* Header + Quick Actions */}
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                textTransform: 'uppercase',
                letterSpacing: '0.02em',
                fontSize: 'clamp(1.4rem, 1.15rem + 0.9vw, 1.9rem)',
                margin: 0,
              }}
            >
              Class Overview
            </h2>
            <span className="status-tag status-tag-neutral">
              {dashboard.studentCount} Student{dashboard.studentCount === 1 ? '' : 's'}
            </span>
            <span className="status-tag status-tag-passed">
              {dashboard.activeRate}% Active
            </span>
            <span className="status-tag status-tag-neutral">
              CRs: {crIds.size}/{MAX_CRS_PER_TEACHER}
            </span>
          </div>
          <p className="page-subtitle">
            {dashboard.ownQuestionCount} question{dashboard.ownQuestionCount === 1 ? '' : 's'} you created · {dashboard.assignmentCount} assignment{dashboard.assignmentCount === 1 ? '' : 's'} published.
          </p>
        </div>

        <div className="row-wrap" style={{ gap: '8px' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => goTab('distribute')}>
            New Assignment
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTab('questions')}>
            Set Questions
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTab('students')}>
            View Students
          </button>
        </div>
      </div>

      {/* 4 High-Signal KPI Cards */}
      <section className="teacher-kpi-grid" aria-label="Key class metrics">
        <article className="teacher-kpi-card">
          <span className="teacher-kpi-label">Active Students</span>
          <span className="teacher-kpi-value is-lime">
            {dashboard.activeStudentCount}/{dashboard.studentCount}
          </span>
          <span className="teacher-kpi-sub">
            {dashboard.activeRate}% started · {dashboard.inactiveStudentCount} not started
          </span>
        </article>

        <article className="teacher-kpi-card">
          <span className="teacher-kpi-label">Class Accuracy</span>
          <span
            className={`teacher-kpi-value ${
              dashboard.classAccuracy !== null && dashboard.classAccuracy >= 80
                ? 'is-lime'
                : dashboard.classAccuracy !== null && dashboard.classAccuracy < 50
                  ? 'is-orange'
                  : ''
            }`}
          >
            {dashboard.classAccuracy !== null ? `${dashboard.classAccuracy}%` : '--'}
          </span>
          <span className="teacher-kpi-sub">
            {dashboard.totalAnswered > 0
              ? `${dashboard.totalCorrect}/${dashboard.totalAnswered} correct${
                  dashboard.avgTimePerQuestionMs !== null
                    ? ` · avg ${formatDurationLabel(dashboard.avgTimePerQuestionMs)}/Q`
                    : ''
                }`
              : 'No graded answers yet'}
          </span>
        </article>

        <article className="teacher-kpi-card">
          <span className="teacher-kpi-label">Needs Review</span>
          <span
            className={`teacher-kpi-value ${dashboard.totalActionNeeded > 0 ? 'is-orange' : ''}`}
          >
            {dashboard.totalActionNeeded}
          </span>
          <span className="teacher-kpi-sub">
            {dashboard.pendingWritingReviews} writing · {dashboard.pendingSpeakingReviews} audio · {dashboard.unpublishedLiveCount} live result{dashboard.unpublishedLiveCount === 1 ? '' : 's'}
          </span>
        </article>

        <article className="teacher-kpi-card">
          <span className="teacher-kpi-label">Mistakes &amp; Alerts</span>
          <span
            className={`teacher-kpi-value ${dashboard.totalPendingMistakes > 0 ? 'is-orange' : ''}`}
          >
            {dashboard.totalPendingMistakes}
          </span>
          <span className="teacher-kpi-sub">
            {dashboard.totalClearedMistakes}/{totalMistakes} cleared
            {dashboard.totalIntegrityAlerts > 0
              ? ` · ${dashboard.totalIntegrityAlerts} integrity alert${dashboard.totalIntegrityAlerts === 1 ? '' : 's'}`
              : ''}
          </span>
        </article>
      </section>

      {/* Main Split Grid */}
      <section className="bento-charts-grid" aria-label="Teacher analytics widgets">
        <div className="bento-left-column">
          {/* Skill Health Across All 6 English Communication Skills */}
          <article className="bento-card stack-sm" aria-labelledby="teacher-home-skill-health">
            <div className="bento-card-head">
              <div>
                <h3 id="teacher-home-skill-health" className="bento-card-title">
                  Class Skill Health
                </h3>
                <p className="muted-copy" style={{ fontSize: '0.8rem', margin: '2px 0 0' }}>
                  Spot which communication skill needs attention across your cohort.
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTab('questions')}>
                Add Questions
              </button>
            </div>

            <div className="skills-grid skills-grid-pairs">
              {dashboard.skillBreakdown.map((item) => {
                const isWriteOrSpeak = item.skill === 'writing' || item.skill === 'speaking';
                return (
                  <div
                    key={item.skill}
                    className="teacher-topic-card"
                    style={{ gap: '6px' }}
                  >
                    <div className="row-between" style={{ gap: '8px', alignItems: 'center' }}>
                      <span className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
                        <SkillIcon skill={item.skill} size={15} />
                        <strong style={{ fontSize: '0.9rem' }}>{item.label}</strong>
                      </span>
                      <span
                        className={`status-tag ${
                          item.accuracy !== null && item.accuracy >= 80
                            ? 'status-tag-passed'
                            : item.accuracy !== null && item.accuracy < 50
                              ? 'status-tag-blocked'
                              : 'status-tag-neutral'
                        }`}
                      >
                        {item.accuracy !== null ? `${item.accuracy}%` : '--'}
                      </span>
                    </div>
                    <progress
                      className="skill-progress-bar"
                      value={item.accuracy ?? 0}
                      max={100}
                      aria-label={`${item.label} class accuracy ${item.accuracy ?? 0}%`}
                    />
                    <div className="teacher-topic-meta">
                      <span>
                        {isWriteOrSpeak
                          ? `${item.submissions} submission${item.submissions === 1 ? '' : 's'}`
                          : `${item.answered} answer${item.answered === 1 ? '' : 's'}`}
                      </span>
                      {item.pendingMistakes > 0 && (
                        <span className="teacher-topic-pending">
                          {item.pendingMistakes} pending
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </article>

          {/* Clean Horizontal Assignment Progress */}
          <article className="bento-card stack-sm" aria-labelledby="teacher-home-assignments">
            <div className="bento-card-head">
              <div>
                <h3 id="teacher-home-assignments" className="bento-card-title">
                  Assignment Progress
                </h3>
                <p className="muted-copy" style={{ fontSize: '0.8rem', margin: '2px 0 0' }}>
                  {dashboard.assignmentRate !== null ? `${dashboard.assignmentRate}% overall submission rate` : 'No assignments published yet'}
                  {dashboard.overdueAssignmentCount > 0 ? ` · ${dashboard.overdueAssignmentCount} overdue` : ''}
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTab('distribute')}>
                Manage
              </button>
            </div>

            {dashboard.assignmentPulse.length === 0 ? (
              <p className="sparkline-empty">
                Publish an assignment to track class completion rates here.
              </p>
            ) : (
              <ul className="stack-sm" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {dashboard.assignmentPulse.map((item) => (
                  <li
                    key={item.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-control)',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-card-hover)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div className="row-between" style={{ gap: '8px', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.title}
                      </strong>
                      <div className="row-wrap" style={{ gap: '6px', flexShrink: 0 }}>
                        <span className="meta-label">
                          {item.doneCount}/{item.totalStudents} ({item.pct}%)
                        </span>
                        <span className={`status-tag status-tag-${item.statusTone}`}>
                          {item.statusLabel}
                        </span>
                      </div>
                    </div>
                    <progress
                      className="skill-progress-bar"
                      value={item.pct}
                      max={100}
                      aria-label={`${item.title} completion ${item.pct}%`}
                    />
                  </li>
                ))}
              </ul>
            )}
          </article>

          {/* Recent Class Activity */}
          <article className="bento-card stack-sm" aria-labelledby="teacher-home-recent">
            <div className="bento-card-head">
              <h3 id="teacher-home-recent" className="bento-card-title">
                Recent Class Activity
              </h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTab('students')}>
                Inspect
              </button>
            </div>

            {dashboard.recentRows.length === 0 ? (
              <p className="sparkline-empty">
                Recent quizzes, essays, and read-aloud attempts appear here once students start.
              </p>
            ) : (
              <ul className="recent-session-list" aria-label="Recent student submissions">
                {dashboard.recentRows.map((item) => (
                  <li key={item.id} className="recent-session-row">
                    <div style={{ minWidth: 0 }}>
                      <div className="recent-session-title">{item.title}</div>
                      <div className="muted-copy" style={{ fontSize: '0.76rem' }}>
                        {item.studentName} · {item.kindLabel} · {item.timeLabel}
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

        {/* Right Column: Actionable Active Performers vs Needs Attention */}
        <article className="bento-card bento-card-tall stack-sm" aria-labelledby="teacher-home-standings">
          <div className="bento-card-head">
            <h3 id="teacher-home-standings" className="bento-card-title">
              Student Spotlight
            </h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTab('students')}>
              All Students
            </button>
          </div>

          <div className="row-wrap" role="tablist" aria-label="Student spotlight filter" style={{ gap: '6px' }}>
            <button
              type="button"
              role="tab"
              aria-selected={standingsTab === 'top'}
              className={`btn btn-sm ${standingsTab === 'top' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                playSound('select');
                setStandingsTab('top');
              }}
            >
              Top Active ({dashboard.activeStandings.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={standingsTab === 'attention'}
              className={`btn btn-sm ${standingsTab === 'attention' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                playSound('select');
                setStandingsTab('attention');
              }}
            >
              Needs Attention ({dashboard.attentionStandings.length})
            </button>
          </div>

          {visibleStandings.length === 0 ? (
            <div className="empty-state-box">
              <h4>
                {standingsTab === 'top'
                  ? 'No Active Students Yet'
                  : 'All Clear'}
              </h4>
              <p className="muted-copy">
                {standingsTab === 'top'
                  ? `Share an assignment or practice link so your ${dashboard.studentCount} students start appearing here.`
                  : 'No students currently have pending mistakes, low accuracy, or integrity alerts.'}
              </p>
            </div>
          ) : (
            <ul className="standings-list" aria-label={standingsTab === 'top' ? 'Top active students' : 'Students needing attention'}>
              {visibleStandings.map((row, idx) => {
                const avatarUrl = avatarsByAccessId?.[normalizeAccessId(row.studentId)];
                return (
                  <li key={row.studentId} className="standings-row">
                    <div className="standings-top">
                      <div className="standings-identity">
                        <span
                          className={`standings-rank ${
                            standingsTab === 'top' && idx === 0 && row.accuracyPercent !== null ? 'is-top' : ''
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="standings-avatar" aria-hidden="true">
                          {avatarUrl ? (
                            <img src={avatarUrl} alt="" className="standings-avatar-img" />
                          ) : (
                            row.initials
                          )}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
                            <span className="standings-name">{row.name}</span>
                            {row.isCr && (
                              <span className="status-tag status-tag-passed" style={{ fontSize: '0.66rem' }}>
                                CR
                              </span>
                            )}
                          </div>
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
                          <span className="topic-clean-pending"> · {row.pendingMistakes} pending</span>
                        )}
                        {row.integrityAlerts > 0 && (
                          <span className="topic-clean-pending"> · {row.integrityAlerts} alert{row.integrityAlerts === 1 ? '' : 's'}</span>
                        )}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>
    </div>
  );
}
