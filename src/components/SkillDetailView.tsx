import { useMemo, useState } from 'react';
import { normalizeAccessId } from '../domain/accessIds';
import { getQuestionAuthorLabel, isDefaultClslQuestion } from '../domain/actions';
import { computeSkillDetailAnalytics } from '../domain/levels';
import { getSkillSections, hasStructuredSections } from '../domain/skillSections';
import { playSound } from '../domain/soundFx';
import { formatDueDateLabel, isDueDateOverdue } from '../domain/time';
import { getQuestionTopic, topicKey } from '../domain/topics';
import type { ActiveSkill, Difficulty, LanguaLabState, ProgressionDeadline } from '../types/domain';
import { ArrowLeftIcon, MistakeIcon, SkillIcon } from './Icons';
import { BROADSHEET_DISPATCHES, type ReadingSectionName } from '../data/readingBroadsheet';
import { ListeningDictationStudio } from './ListeningDictationStudio';
import { ReadingBroadsheetHub } from './ReadingBroadsheetHub';
import { WordOfTheDayCard } from './WordOfTheDayCard';

function formatPaceSeconds(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '--';
  const sec = ms / 1000;
  return sec < 10 ? `${sec.toFixed(1)}s` : `${Math.round(sec)}s`;
}

export interface SkillDetailViewProps {
  state: LanguaLabState;
  skill: ActiveSkill;
  studentKey?: string;
  studentTeacherId?: string;
  searchQuery?: string;
  onBackToHome: () => void;
  onStartProgressivePractice: (skill: ActiveSkill) => void;
  onStartSkillMistakeClearance: () => void;
  onPracticeTopic: (topic: string) => void;
  onPracticeTeacherQuestions?: (skill: ActiveSkill) => void;
}

export function SkillDetailView({
  state,
  skill,
  studentKey = 'guest',
  studentTeacherId,
  searchQuery = '',
  onBackToHome,
  onStartProgressivePractice,
  onStartSkillMistakeClearance,
  onPracticeTopic,
  onPracticeTeacherQuestions,
}: SkillDetailViewProps) {
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const isStructured = hasStructuredSections(skill);
  const canonicalSections = useMemo(() => getSkillSections(skill), [skill]);

  // Scope analytics (Skill Progression, Accuracy, Pace & Focus, Practice Summary) to the opened section
  const scopedState = useMemo(() => {
    if (!isStructured || !selectedSection) return state;
    const targetKey = topicKey(selectedSection);
    const filteredBank = state.bank.filter(
      (q) => q.skill !== skill || topicKey(getQuestionTopic(q)) === targetKey,
    );
    const allowedIds = new Set(filteredBank.filter((q) => q.skill === skill).map((q) => q.id));
    const filteredMistakes = state.mistakes.filter(
      (m) => m.skill !== skill || allowedIds.has(m.questionId),
    );
    const filteredAttempts = state.attempts
      .map((a) => {
        const matchingDetails = (a.questionDetails ?? []).filter(
          (d) => d.skill !== skill || allowedIds.has(d.questionId),
        );
        const matchingSkillDetails = matchingDetails.filter((d) => d.skill === skill);
        if (matchingSkillDetails.length === 0) return null;
        return {
          ...a,
          questionDetails: matchingDetails,
          questionIds: a.questionIds.filter((id) => allowedIds.has(id)),
          wrongQuestionIds: a.wrongQuestionIds.filter((id) => allowedIds.has(id)),
        };
      })
      .filter((a): a is NonNullable<typeof a> => a !== null);
    const filteredSeen = state.seenQuestionIds.filter(
      (id) => !state.bank.some((q) => q.id === id && q.skill === skill) || allowedIds.has(id),
    );
    const prevStats = state.skillStats[skill];
    const answeredIds = (prevStats?.answeredIds ?? []).filter((id) => allowedIds.has(id));
    const correctIds = (prevStats?.correctIds ?? []).filter((id) => allowedIds.has(id));
    return {
      ...state,
      bank: filteredBank,
      mistakes: filteredMistakes,
      attempts: filteredAttempts,
      seenQuestionIds: filteredSeen,
      skillStats: {
        ...state.skillStats,
        [skill]: {
          ...prevStats,
          answeredIds,
          correctIds,
        },
      },
    };
  }, [isStructured, selectedSection, state, skill]);

  const detail = useMemo(() => computeSkillDetailAnalytics(scopedState, skill), [scopedState, skill]);
  const fullDetail = useMemo(() => computeSkillDetailAnalytics(state, skill), [state, skill]);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const skillDeadlines = useMemo(() => {
    const all = state.progressionDeadlines ?? [];
    const normTeacher = studentTeacherId ? normalizeAccessId(studentTeacherId) : '';
    return all.filter(
      (d) =>
        d.skill === skill &&
        (!normTeacher || !d.teacherId || normalizeAccessId(d.teacherId) === normTeacher),
    );
  }, [state.progressionDeadlines, skill, studentTeacherId]);

  const overallDeadline = useMemo(
    () => skillDeadlines.find((d) => !d.difficulty),
    [skillDeadlines],
  );
  const tierDeadlineMap = useMemo(() => {
    const map = new Map<Difficulty, ProgressionDeadline>();
    for (const d of skillDeadlines) {
      if (d.difficulty) map.set(d.difficulty, d);
    }
    return map;
  }, [skillDeadlines]);

  const sectionCards = useMemo(() => {
    if (!isStructured) return [];
    const skillQuestions = state.bank.filter((q) => q.skill === skill);
    const seenSet = new Set(state.seenQuestionIds);
    const unresolvedSet = new Set(
      state.mistakes.filter((m) => m.skill === skill && !m.clearedAt).map((m) => m.questionId),
    );
    const breakdownMap = new Map(
      fullDetail.topicBreakdowns.map((tb) => [topicKey(tb.topic), tb]),
    );
    return canonicalSections.map((sectionName) => {
      const key = topicKey(sectionName);
      const matchingQs = skillQuestions.filter((q) => topicKey(getQuestionTopic(q)) === key);
      const countDiff = (diff: Difficulty) => {
        const list = matchingQs.filter((q) => q.difficulty === diff);
        const done = list.filter((q) => seenSet.has(q.id) && !unresolvedSet.has(q.id)).length;
        return { total: list.length, done };
      };
      const easy = countDiff('easy');
      const medium = countDiff('medium');
      const hard = countDiff('hard');
      const tb = breakdownMap.get(key);
      const unlockedTotal = tb?.unlockedTotal ?? 0;
      const unlockedCompleted = tb?.unlockedCompleted ?? 0;
      const total = matchingQs.length;
      const completed = easy.done + medium.done + hard.done;
      const completionPercent =
        unlockedTotal > 0
          ? Math.round((unlockedCompleted / unlockedTotal) * 100)
          : total > 0
            ? Math.round((completed / total) * 100)
            : 0;
      return {
        sectionName,
        total,
        completed,
        unlockedTotal,
        unlockedCompleted,
        completionPercent,
        accuracyPercent: tb?.unlockedAccuracyPercent ?? tb?.accuracyPercent ?? null,
        unresolvedMistakes: tb?.unresolvedMistakes ?? 0,
        easy,
        medium,
        hard,
      };
    });
  }, [isStructured, canonicalSections, state.bank, state.seenQuestionIds, state.mistakes, skill, detail.topicBreakdowns]);

  const visibleSectionCards = useMemo(() => {
    if (!normalizedQuery) return sectionCards;
    return sectionCards.filter((s) => s.sectionName.toLowerCase().includes(normalizedQuery));
  }, [sectionCards, normalizedQuery]);

  const teacherOnlyQuestions = useMemo(
    () => state.bank.filter((q) => q.skill === skill && !isDefaultClslQuestion(q)),
    [state.bank, skill],
  );
  const teacherAuthorName = teacherOnlyQuestions[0]
    ? getQuestionAuthorLabel(teacherOnlyQuestions[0])
    : 'Your Teacher';

  const unlockedTopics = useMemo(
    () => detail.topicBreakdowns.filter((t) => t.unlockedTotal > 0),
    [detail.topicBreakdowns],
  );

  const visibleTopics = useMemo(() => {
    if (!normalizedQuery) return unlockedTopics;
    return unlockedTopics.filter((t) =>
      t.topic.toLowerCase().includes(normalizedQuery),
    );
  }, [unlockedTopics, normalizedQuery]);

  const trend = detail.attemptTrend;
  const chartW = 280;
  const chartH = 88;
  const padL = 28;
  const padR = 12;
  const padT = 10;
  const padB = 12;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const trendPoints = trend.map((item, idx) => {
    const x =
      trend.length <= 1
        ? padL + plotW / 2
        : Number((padL + (idx / (trend.length - 1)) * plotW).toFixed(1));
    const ratio = Number.isFinite(item.accuracyRatio)
      ? Math.max(0, Math.min(1, item.accuracyRatio))
      : 0;
    const y = Number((padT + (1 - ratio) * plotH).toFixed(1));
    return { ...item, x, y, pct: Math.round(ratio * 100) };
  });

  const linePath = trendPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  const areaPath =
    trendPoints.length >= 2
      ? `${linePath} L ${trendPoints[trendPoints.length - 1].x} ${padT + plotH} L ${trendPoints[0].x} ${padT + plotH} Z`
      : '';

  const totalAttemptQuestions = trend.reduce((sum, t) => sum + t.total, 0);
  const totalAttemptHits = trend.reduce((sum, t) => sum + t.hits, 0);
  const firstTryPercent =
    totalAttemptQuestions > 0 ? Math.round((totalAttemptHits / totalAttemptQuestions) * 100) : null;
  const timedAttempts = trend.filter((t) => t.avgTimeMs > 0);
  const avgPaceMs =
    timedAttempts.length > 0
      ? Math.round(timedAttempts.reduce((sum, t) => sum + t.avgTimeMs, 0) / timedAttempts.length)
      : 0;
  const maxPaceMs = Math.max(1000, ...trend.map((t) => t.avgTimeMs));

  const totalUnlocked = unlockedTopics.reduce((sum, tb) => sum + tb.unlockedTotal, 0);
  const masteredUnlocked = unlockedTopics.reduce((sum, tb) => sum + tb.unlockedCompleted, 0);
  const pendingUnlocked = unlockedTopics.reduce(
    (sum, tb) => sum + Math.min(tb.unlockedTotal - tb.unlockedCompleted, tb.unlockedUnresolvedMistakes),
    0,
  );
  const unseenUnlocked = Math.max(0, totalUnlocked - masteredUnlocked - pendingUnlocked);
  const masteredShare = totalUnlocked > 0 ? (masteredUnlocked / totalUnlocked) * 100 : 0;
  const pendingShare = totalUnlocked > 0 ? (pendingUnlocked / totalUnlocked) * 100 : 0;
  const recentSessions = trendPoints.slice(-4).reverse();

  const remainingInActiveTier = detail.activeTier
    ? Math.max(0, detail.activeTier.total - detail.activeTier.completed)
    : 0;
  const visibleTiers = detail.tiers.filter((t) => t.total > 0);
  const tickTiers = visibleTiers.length > 0 ? visibleTiers : detail.tiers;
  const tickColumns =
    visibleTiers.length > 0
      ? visibleTiers.map((t) => `minmax(min(72px, 30%), ${Math.max(1, t.total)}fr)`).join(' ')
      : 'repeat(3, minmax(0, 1fr))';

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="skill-title-row">
            <div className="skill-icon-box">
              <SkillIcon skill={skill} size={18} />
            </div>
            <h1>{detail.label}</h1>
          </div>
          <p className="page-subtitle skill-meta-line">
            Level {fullDetail.level}/{fullDetail.maxLevel} · {fullDetail.levelCompletionPercent}% of Level {fullDetail.level} Complete
          </p>
        </div>

        <div className="row-wrap">
          {fullDetail.unresolvedMistakes > 0 && (
            <button
              type="button"
              className="btn btn-mistake"
              onClick={() => {
                playSound('start');
                onStartSkillMistakeClearance();
              }}
            >
              <MistakeIcon size={16} />
              <span>Clear {fullDetail.unresolvedMistakes} Mistake{fullDetail.unresolvedMistakes === 1 ? '' : 's'}</span>
            </button>
          )}
          {!isStructured && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={detail.totalCount === 0}
              onClick={() => {
                playSound('start');
                onStartProgressivePractice(skill);
              }}
            >
              {detail.activeTier
                ? `Practice ${detail.label}`
                : `Review ${detail.label}`}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              playSound('click');
              onBackToHome();
            }}
          >
            <ArrowLeftIcon size={16} />
            <span>Back to Skill Lab</span>
          </button>
        </div>
      </div>

      {skill === 'vocabulary' && <WordOfTheDayCard />}

      {skill === 'listening' && (
        <ListeningDictationStudio
          studentKey={studentKey}
          studentTeacherId={studentTeacherId}
          videoQuestionCount={detail.totalCount}
          searchQuery={searchQuery}
          onStartVideoMcq={() => onStartProgressivePractice('listening')}
        />
      )}

      {teacherOnlyQuestions.length > 0 && onPracticeTeacherQuestions && (
        <section
          className="panel-card panel-card-emphasis scroll-reveal"
          aria-label={`Questions set by ${teacherAuthorName}`}
        >
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <span className="status-tag status-tag-passed" style={{ marginBottom: '6px' }}>
                {teacherAuthorName}
              </span>
              <h2 style={{ fontSize: '1.15rem', margin: 0 }}>
                Questions Set by {teacherAuthorName} ({teacherOnlyQuestions.length})
              </h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Attempt the {detail.label} questions added specifically by your teacher.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                playSound('start');
                onPracticeTeacherQuestions(skill);
              }}
            >
              Practice {teacherAuthorName}&apos;s Questions
            </button>
          </div>
        </section>
      )}

      {isStructured && !selectedSection && (
        <section className="panel-card scroll-reveal" aria-labelledby="skill-sections-heading">
          <div className="section-header-row" style={{ marginBottom: '12px' }}>
            <div>
              <h2 id="skill-sections-heading">Choose a {detail.label} Section</h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Open any section to see its progression, accuracy, pace analytics, and start practicing.
              </p>
            </div>
            <span className="meta-label">
              {visibleSectionCards.length} {visibleSectionCards.length === 1 ? 'Section' : 'Sections'}
            </span>
          </div>

          {visibleSectionCards.length === 0 ? (
            <div className="empty-state-box">
              <h3>No Sections Match Search</h3>
              <p className="muted-copy">
                Clear your search filter to view all {detail.label} sections.
              </p>
            </div>
          ) : (
            <div className="skills-grid">
              {visibleSectionCards.map((sec) => {
                const isDone = sec.total > 0 && sec.completed >= sec.total;
                return (
                  <article key={sec.sectionName} className="skill-card">
                    <div className="skill-card-head">
                      <div className="skill-identity">
                        <div className="skill-icon-box">
                          <SkillIcon skill={skill} size={18} />
                        </div>
                        <div>
                          <h3 style={{ fontSize: '1.04rem', margin: 0 }}>{sec.sectionName}</h3>
                          <span className="skill-format-tag">
                            {sec.total} Question{sec.total === 1 ? '' : 's'}
                            {skill === 'reading'
                              ? ` · ${BROADSHEET_DISPATCHES.filter((d) => d.linkedSection === sec.sectionName).length} Reads`
                              : ''}
                          </span>
                        </div>
                      </div>
                      <div className="skill-level-readout">
                        <span className={`level-fraction ${isDone ? 'is-done' : ''}`}>
                          {sec.completionPercent}%
                        </span>
                        <span className="level-tier-label">
                          {sec.completed}/{sec.total}
                        </span>
                      </div>
                    </div>

                    <progress
                      className="skill-progress-bar"
                      value={sec.completionPercent}
                      max={100}
                      aria-label={`${sec.sectionName} completion ${sec.completionPercent}%`}
                    />

                    <div className="row-wrap" style={{ gap: '6px', fontSize: '0.78rem' }}>
                      <span className="status-tag status-tag-neutral">
                        Foundational {sec.easy.done}/{sec.easy.total}
                      </span>
                      <span className="status-tag status-tag-neutral">
                        Independent {sec.medium.done}/{sec.medium.total}
                      </span>
                      <span className="status-tag status-tag-neutral">
                        Proficient {sec.hard.done}/{sec.hard.total}
                      </span>
                    </div>

                    <p className={`skill-status-note ${sec.unresolvedMistakes > 0 ? 'has-warning' : ''}`}>
                      Accuracy: {sec.accuracyPercent !== null ? `${sec.accuracyPercent}%` : 'Not attempted'}
                      {sec.unresolvedMistakes > 0 ? ` · ${sec.unresolvedMistakes} pending` : ''}
                    </p>

                    <div style={{ marginTop: 'auto' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          playSound('click');
                          setSelectedSection(sec.sectionName);
                        }}
                      >
                        Open {sec.sectionName}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {isStructured && selectedSection && (() => {
        const openedCard = sectionCards.find((s) => s.sectionName === selectedSection);
        const canPractice = Boolean(openedCard && openedCard.unlockedTotal > 0);
        const hasAny = Boolean(openedCard && openedCard.total > 0);
        return (
          <section className="panel-card panel-card-emphasis scroll-reveal" aria-label={`${selectedSection} controls`}>
            <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: '1.35rem', margin: 0 }}>{selectedSection}</h2>
                <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                  {openedCard
                    ? `${openedCard.total} question${openedCard.total === 1 ? '' : 's'} · Foundational ${openedCard.easy.done}/${openedCard.easy.total} · Independent ${openedCard.medium.done}/${openedCard.medium.total} · Proficient ${openedCard.hard.done}/${openedCard.hard.total}`
                    : ''}
                </p>
              </div>
              <div className="row-wrap" style={{ gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canPractice}
                  onClick={() => {
                    playSound('start');
                    onPracticeTopic(selectedSection);
                  }}
                >
                  {!hasAny
                    ? 'No Questions Yet'
                    : canPractice
                      ? 'Practice Now'
                      : 'Locked (Clear Lower Level)'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    playSound('click');
                    setSelectedSection(null);
                  }}
                >
                  <ArrowLeftIcon size={16} />
                  <span>Back to {fullDetail.label} Sections</span>
                </button>
              </div>
            </div>
          </section>
        );
      })()}

      {(!isStructured || selectedSection !== null) && (
        <>
      {skill === 'reading' && selectedSection && (
        <ReadingBroadsheetHub
          studentKey={studentKey}
          sectionFilter={selectedSection as ReadingSectionName}
          searchQuery={searchQuery}
          onPracticeSection={(sec) => onPracticeTopic(sec)}
        />
      )}
      <section className="panel-card scroll-reveal" aria-labelledby="skill-progress-heading">
        <div className="section-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h2 id="skill-progress-heading">
              {selectedSection ? `${selectedSection} Progression` : 'Skill Progression'}
            </h2>
            <p className="muted-copy">
              {detail.activeTier
                ? detail.activeTier.stageNumber < 3
                  ? `${remainingInActiveTier} question${remainingInActiveTier === 1 ? '' : 's'} remaining in Level ${detail.activeTier.stageNumber} to reach Level ${detail.activeTier.stageNumber + 1}.`
                  : `${remainingInActiveTier} question${remainingInActiveTier === 1 ? '' : 's'} remaining in Level ${detail.activeTier.stageNumber} to reach 100% completion.`
                : 'All 3 levels are 100% completed.'}
            </p>
          </div>
          <div className="row-wrap">
            {overallDeadline && detail.completionPercent < 100 && (() => {
              const label = formatDueDateLabel(overallDeadline.dueDate);
              if (!label) return null;
              const overdue = isDueDateOverdue(overallDeadline.dueDate);
              return (
                <span className={`status-tag ${overdue ? 'status-tag-blocked' : 'status-tag-neutral'}`}>
                  Due: {label}
                  {overdue ? ' (Overdue)' : ''}
                </span>
              );
            })()}
            <span className="bento-total-readout">
              <strong>Level {detail.level}/{detail.maxLevel}: {detail.levelCompletedCount}/{detail.levelTotalCount}</strong> ({detail.levelCompletionPercent}%) · Overall {detail.completedCount}/{detail.totalCount}
            </span>
          </div>
        </div>

        <div className="continuous-meter-wrap">
          <div
            className="continuous-tick-bar"
            style={{ gridTemplateColumns: tickColumns }}
          >
            {tickTiers.map((tier) => {
              const isDone = tier.total > 0 && tier.isComplete;
              const isActive = detail.activeTier?.stageNumber === tier.stageNumber;
              const tierPct = tier.total > 0 ? Math.round((tier.completed / tier.total) * 100) : 0;
              const tierDue = !isDone ? tierDeadlineMap.get(tier.difficulty) : undefined;
              const tierDueLabel = tierDue ? formatDueDateLabel(tierDue.dueDate) : null;
              const tierOverdue = tierDue ? isDueDateOverdue(tierDue.dueDate) : false;
              return (
                <div
                  key={tier.difficulty}
                  className={`continuous-tick-item ${isDone ? 'is-done' : ''} ${
                    isActive ? 'is-active' : ''
                  }`}
                >
                  <progress
                    className="skill-progress-bar skill-progress-bar-lg"
                    value={tierPct}
                    max={100}
                    aria-label={`${detail.label} Level ${tier.stageNumber} completion ${tierPct}%`}
                  />
                  <span className="continuous-tick-title">Level {tier.stageNumber}</span>
                  <span className="continuous-tick-meta">
                    {tier.completed}/{tier.total}
                    {isDone ? ' · Complete' : isActive ? ' · Active' : !tier.unlocked ? ' · Locked' : ''}
                  </span>
                  {tierDueLabel && (
                    <span
                      className="continuous-tick-meta"
                      style={{
                        color: tierOverdue ? 'var(--accent-orange-text)' : 'var(--text-primary)',
                        fontWeight: 600,
                      }}
                    >
                      Due: {tierDueLabel}
                      {tierOverdue ? ' (Overdue)' : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bento-charts-grid" aria-label={`${detail.label} detailed analytics`}>
        <div className="bento-left-column">
          <div className="bento-top-pair">
            <article className="bento-card scroll-reveal">
              <div className="bento-card-head">
                <h2 className="bento-card-title">Skill Accuracy</h2>
                <span className="bento-total-readout">
                  <strong>{trend.length}</strong> Attempt{trend.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="kpi-pair">
                <div className="kpi-item">
                  <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                  <span className="kpi-value">
                    {detail.accuracyPercent !== null ? `${detail.accuracyPercent}%` : '--'}
                  </span>
                  <span className="kpi-label">Accuracy Rate</span>
                </div>
                <div className="kpi-item">
                  <span className="kpi-triangle-up" style={{ color: 'var(--text-muted)' }} aria-hidden="true">●</span>
                  <span className="kpi-value">
                    {detail.answeredCount > 0 ? `${detail.correctCount}/${detail.answeredCount}` : '--'}
                  </span>
                  <span className="kpi-label">Correct</span>
                </div>
              </div>

              <div className="accuracy-chart-wrap">
                {trendPoints.length === 0 ? (
                  <p className="sparkline-empty">
                    Complete a {detail.label.toLowerCase()} practice to plot attempt accuracy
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
                    aria-label={`Accuracy trend across ${trendPoints.length} attempts, latest ${trendPoints[trendPoints.length - 1].pct}%`}
                  >
                    <defs>
                      <linearGradient id={`ll-acc-fill-${skill}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B8F25A" stopOpacity="0.28" />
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

                    <path d={areaPath} fill={`url(#ll-acc-fill-${skill})`} />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#B8F25A"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {trendPoints.map((pt, idx) => (
                      <g key={pt.attemptId}>
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r="4"
                          fill="#161616"
                          stroke="#B8F25A"
                          strokeWidth="2.2"
                        >
                          <title>{`A${idx + 1}: ${pt.title} - ${pt.pct}% (${pt.hits}/${pt.total})`}</title>
                        </circle>
                      </g>
                    ))}
                  </svg>
                )}
              </div>
            </article>

            <article className="bento-card scroll-reveal">
              <div className="bento-card-head">
                <h2 className="bento-card-title">Pace &amp; Focus</h2>
                <div className="legend-inline" aria-hidden="true">
                  <span className="legend-item">
                    <span className="legend-ring ring-lime" />
                    <span>80%+</span>
                  </span>
                  <span className="legend-item">
                    <span className="legend-ring ring-orange" />
                    <span>&lt;50%</span>
                  </span>
                </div>
              </div>

              <div className="kpi-pair">
                <div className="kpi-item">
                  <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                  <span className="kpi-value">
                    {avgPaceMs > 0 ? formatPaceSeconds(avgPaceMs) : '--'}
                  </span>
                  <span className="kpi-label">Avg / Question</span>
                </div>
                <div className="kpi-item">
                  <span className="kpi-triangle-up" style={{ color: 'var(--text-muted)' }} aria-hidden="true">●</span>
                  <span className="kpi-value">
                    {firstTryPercent !== null ? `${firstTryPercent}%` : '--'}
                  </span>
                  <span className="kpi-label">First-Try</span>
                </div>
              </div>

              <div className="pace-bars-wrap">
                {trendPoints.length === 0 ? (
                  <p className="sparkline-empty">
                    Practice to track average seconds per question and first-try rate
                  </p>
                ) : (
                  <div
                    className="pace-bars-grid"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, trendPoints.length)}, minmax(0, 1fr))`,
                    }}
                    role="img"
                    aria-label={`Pace per question across ${trendPoints.length} attempts, average ${formatPaceSeconds(avgPaceMs)}`}
                  >
                    {trendPoints.map((pt, idx) => {
                      const heightPct =
                        pt.avgTimeMs > 0
                          ? Math.max(18, Math.round((pt.avgTimeMs / maxPaceMs) * 100))
                          : 20;
                      const tone =
                        pt.pct >= 80 ? 'pace-lime' : pt.pct >= 50 ? 'pace-white' : 'pace-orange';
                      return (
                        <div
                          key={pt.attemptId}
                          className="pace-bar-col"
                          title={`A${idx + 1}: ${pt.title} · ${formatPaceSeconds(pt.avgTimeMs)}/q · ${pt.pct}% first-try`}
                        >
                          <span className="pace-bar-val">{formatPaceSeconds(pt.avgTimeMs)}</span>
                          <div className="pace-bar-track">
                            <span
                              className={`pace-bar-fill ${tone}`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span className="pace-bar-label">A{idx + 1}</span>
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
              <h2 className="bento-card-title">Practice Summary</h2>
              <span className="bento-total-readout">
                Active Pool: <strong>{totalUnlocked}</strong>
              </span>
            </div>

            <div className="pool-summary-counts">
              <div className="pool-count-item">
                <span className="pool-count-val is-lime">{masteredUnlocked}</span>
                <span className="pool-count-label">Mastered</span>
              </div>
              <div className="pool-count-item">
                <span className="pool-count-val is-orange">{pendingUnlocked}</span>
                <span className="pool-count-label">Pending</span>
              </div>
              <div className="pool-count-item">
                <span className="pool-count-val">{unseenUnlocked}</span>
                <span className="pool-count-label">Unseen</span>
              </div>
            </div>

            <div
              className="topic-mastery-track"
              role="img"
              aria-label={`${detail.label} active pool: ${masteredUnlocked} mastered, ${pendingUnlocked} pending, ${unseenUnlocked} unseen`}
            >
              {masteredShare > 0 && (
                <span
                  className="topic-mastery-seg seg-lime"
                  style={{ width: `${masteredShare}%` }}
                  title={`${masteredUnlocked} mastered`}
                />
              )}
              {pendingShare > 0 && (
                <span
                  className="topic-mastery-seg seg-orange"
                  style={{ width: `${pendingShare}%` }}
                  title={`${pendingUnlocked} pending`}
                />
              )}
            </div>

            {recentSessions.length === 0 ? (
              <p className="sparkline-empty" style={{ marginTop: '6px' }}>
                Your recent {detail.label.toLowerCase()} sessions will appear here after you practice.
              </p>
            ) : (
              <ul className="recent-session-list" aria-label={`Recent ${detail.label} sessions`}>
                {recentSessions.map((pt) => {
                  const badgeClass =
                    pt.pct >= 80
                      ? 'status-tag-passed'
                      : pt.pct >= 50
                        ? 'status-tag-neutral'
                        : 'status-tag-blocked';
                  return (
                    <li key={pt.attemptId} className="recent-session-row">
                      <span className="recent-session-title">{pt.title}</span>
                      <div className="recent-session-meta">
                        <span className="recent-session-stat">{pt.hits}/{pt.total}</span>
                        {pt.avgTimeMs > 0 && (
                          <span className="recent-session-stat">{formatPaceSeconds(pt.avgTimeMs)}/q</span>
                        )}
                        <span className={`status-tag ${badgeClass}`}>{pt.pct}%</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </article>
        </div>

        {!isStructured && (
        <article className="bento-card bento-card-tall scroll-reveal">
          <div className="bento-card-head">
            <h2 className="bento-card-title">Topic Breakdown</h2>
            <span className="bento-total-readout">
              <strong>{visibleTopics.length}</strong> Topic{visibleTopics.length === 1 ? '' : 's'}
            </span>
          </div>

          {visibleTopics.length === 0 ? (
            <div className="empty-state-box">
              <h3>{unlockedTopics.length === 0 ? 'No Topics Available Yet' : 'No Topics Match Search'}</h3>
              <p className="muted-copy">
                {detail.totalCount === 0
                  ? `Ask your teacher to add ${detail.label} questions in Teacher Studio.`
                  : unlockedTopics.length === 0
                    ? `Start practicing ${detail.label} to unlock topics.`
                    : `Clear your search filter to inspect all ${detail.label} topics.`}
              </p>
            </div>
          ) : (
            <ul className="topic-clean-list">
              {visibleTopics.map((tb) => {
                const isDone = tb.unlockedCompletionPercent === 100;
                return (
                  <li key={tb.topic} className="topic-clean-row">
                    <div className="topic-clean-head">
                      <strong className="topic-clean-name">{tb.topic}</strong>
                      <span className={`topic-clean-pct ${isDone ? 'is-done' : ''}`}>
                        {tb.unlockedCompletionPercent}%
                        <span className="topic-clean-frac">
                          {' '}({tb.unlockedCompleted}/{tb.unlockedTotal})
                        </span>
                      </span>
                    </div>
                    <progress
                      className="skill-progress-bar topic-clean-bar"
                      value={tb.unlockedCompletionPercent}
                      max={100}
                      aria-label={`${tb.topic} completion ${tb.unlockedCompletionPercent}%`}
                    />
                    <div className="topic-clean-foot">
                      <span className="topic-clean-meta">
                        Accuracy: {tb.unlockedAccuracyPercent !== null ? `${tb.unlockedAccuracyPercent}%` : 'Not rated'}
                        {tb.unlockedUnresolvedMistakes > 0 && (
                          <span className="topic-clean-pending">
                            {' '}· {tb.unlockedUnresolvedMistakes} pending
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        className="topic-clean-btn"
                        onClick={() => {
                          playSound('start');
                          onPracticeTopic(tb.topic);
                        }}
                      >
                        Practice Topic
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
        )}
      </section>
        </>
      )}
    </div>
  );
}
