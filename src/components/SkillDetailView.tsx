import { useMemo } from 'react';
import { normalizeAccessId } from '../domain/accessIds';
import { computeSkillDetailAnalytics } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { formatDueDateLabel, isDueDateOverdue } from '../domain/time';
import { getQuestionTopic, topicKey } from '../domain/topics';
import type { ActiveSkill, Difficulty, LanguaLabState, ProgressionDeadline, Question } from '../types/domain';
import { ArrowLeftIcon, MistakeIcon, SkillIcon } from './Icons';

function compactMatrixHeader(topic: string): string {
  const words = topic.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'GEN';
  if (words.length === 1) return words[0].slice(0, 5).toUpperCase();
  const initials = words.map((w) => w[0] ?? '').join('').slice(0, 4).toUpperCase();
  return initials.length >= 2 ? initials : topic.slice(0, 5).toUpperCase();
}

function compactCapsuleLabel(topic: string): string {
  const clean = topic.trim();
  if (clean.length <= 12) return clean;
  return `${clean.slice(0, 10).trimEnd()}..`;
}

export interface SkillDetailViewProps {
  state: LanguaLabState;
  skill: ActiveSkill;
  studentTeacherId?: string;
  searchQuery?: string;
  onBackToHome: () => void;
  onStartProgressivePractice: (skill: ActiveSkill) => void;
  onStartSkillMistakeClearance: () => void;
  onPracticeTopic: (topic: string) => void;
}

export function SkillDetailView({
  state,
  skill,
  studentTeacherId,
  searchQuery = '',
  onBackToHome,
  onStartProgressivePractice,
  onStartSkillMistakeClearance,
  onPracticeTopic,
}: SkillDetailViewProps) {
  const detail = useMemo(() => computeSkillDetailAnalytics(state, skill), [state, skill]);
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

  const unlockedTopics = useMemo(
    () => detail.topicBreakdowns.filter((t) => t.unlockedTotal > 0),
    [detail.topicBreakdowns],
  );
  const lockedHigherTopicsCount = useMemo(
    () => detail.topicBreakdowns.filter((t) => t.unlockedTotal === 0 && t.lockedHigherCount > 0).length,
    [detail.topicBreakdowns],
  );

  const visibleTopics = useMemo(() => {
    if (!normalizedQuery) return unlockedTopics;
    return unlockedTopics.filter((t) =>
      t.topic.toLowerCase().includes(normalizedQuery),
    );
  }, [unlockedTopics, normalizedQuery]);

  const pool = useMemo(() => state.bank.filter((q) => q.skill === skill), [state.bank, skill]);
  const seenSet = useMemo(() => new Set(state.seenQuestionIds), [state.seenQuestionIds]);
  const correctSet = useMemo(
    () => new Set(state.skillStats[skill].correctIds),
    [state.skillStats, skill],
  );
  const unresolvedSet = useMemo(
    () =>
      new Set(
        state.mistakes
          .filter((m) => m.skill === skill && m.status === 'unresolved')
          .map((m) => m.questionId),
      ),
    [state.mistakes, skill],
  );

  // Bucket up to 6 topics dynamically for the Mistake Matrix and Question Bank Mix charts.
  const topicBuckets = useMemo(() => {
    const breakdowns = detail.topicBreakdowns;
    if (breakdowns.length === 0) {
      return [{ key: 'general', topic: 'General', headerLabel: 'GEN', capsuleLabel: 'General', questions: [] as Question[] }];
    }

    const head = breakdowns.length <= 6 ? breakdowns : breakdowns.slice(0, 5);
    const tail = breakdowns.length > 6 ? breakdowns.slice(5) : [];
    const tailKeys = new Set(tail.map((t) => topicKey(t.topic)));

    const buckets = head.map((tb) => {
      const key = topicKey(tb.topic);
      return {
        key,
        topic: tb.topic,
        headerLabel: compactMatrixHeader(tb.topic),
        capsuleLabel: compactCapsuleLabel(tb.topic),
        questions: pool.filter((q) => topicKey(getQuestionTopic(q)) === key),
      };
    });

    if (tail.length > 0) {
      buckets.push({
        key: '__other_topics__',
        topic: `Other (${tail.length} topics)`,
        headerLabel: 'OTHER',
        capsuleLabel: 'Other',
        questions: pool.filter((q) => tailKeys.has(topicKey(getQuestionTopic(q)))),
      });
    }

    return buckets;
  }, [detail.topicBreakdowns, pool]);

  // Build topic columns x 5 bottom-up status dots for this skill's Mistake Matrix.
  type DotTone = 'dot-orange' | 'dot-lime' | 'dot-white' | 'dot-empty';
  const matrixCols: DotTone[][] = topicBuckets.map((bucket) => {
    const slotQs = bucket.questions;
    const pending = slotQs.filter((q) => unresolvedSet.has(q.id)).length;
    const mastered = slotQs.filter((q) => !unresolvedSet.has(q.id) && correctSet.has(q.id)).length;
    const unseen = slotQs.filter((q) => !seenSet.has(q.id)).length;
    const scaleUnit = Math.max(1, Math.ceil(slotQs.length / 5));

    const orangeDots =
      pending > 0 ? Math.min(5, Math.max(1, Math.ceil(pending / scaleUnit))) : 0;
    const limeDots =
      mastered > 0
        ? Math.min(5 - orangeDots, Math.max(1, Math.ceil(mastered / scaleUnit)))
        : 0;
    const whiteDots =
      unseen > 0 ? Math.min(5 - orangeDots - limeDots, Math.ceil(unseen / scaleUnit)) : 0;

    const col: DotTone[] = [];
    for (let r = 0; r < 5; r++) {
      if (r < orangeDots) col.push('dot-orange');
      else if (r < orangeDots + limeDots) col.push('dot-lime');
      else if (r < orangeDots + limeDots + whiteDots) col.push('dot-white');
      else col.push('dot-empty');
    }
    return col;
  });

  const matrixGridDots: Array<{ key: string; tone: DotTone }> = [];
  for (let rowFromTop = 4; rowFromTop >= 0; rowFromTop--) {
    for (let col = 0; col < matrixCols.length; col++) {
      matrixGridDots.push({
        key: `r${rowFromTop}-c${col}`,
        tone: matrixCols[col]?.[rowFromTop] ?? 'dot-empty',
      });
    }
  }

  const mapPointY = (ratio: number) => {
    const safe = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
    return Number((48 - safe * 38).toFixed(1));
  };

  const buildPolyline = (ratios: number[]) => {
    if (ratios.length < 2) return '';
    const span = ratios.length - 1;
    return ratios
      .map((r, idx) => {
        const x = Number((12 + (idx / span) * 216).toFixed(1));
        const y = mapPointY(r);
        return `${x},${y}`;
      })
      .join(' ');
  };

  const accuracyPoints = detail.attemptTrend.map((t) => t.accuracyRatio);
  const missPoints = detail.attemptTrend.map((t) => t.missRatio);

  const topicCapsules = topicBuckets.map((bucket) => {
    const slotQs = bucket.questions;
    const pending = slotQs.filter((q) => unresolvedSet.has(q.id)).length;
    const mastered = slotQs.filter(
      (q) => !unresolvedSet.has(q.id) && correctSet.has(q.id),
    ).length;
    const unseen = Math.max(0, slotQs.length - pending - mastered);
    return {
      key: bucket.key,
      topic: bucket.topic,
      label: bucket.capsuleLabel,
      unseen,
      mastered,
      pending,
    };
  });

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
          <div className="row-wrap">
            <div className="skill-icon-box">
              <SkillIcon skill={skill} size={19} />
            </div>
            <h1>{detail.label}</h1>
            <span className="status-tag status-tag-neutral">
              Level {detail.level}/{detail.maxLevel}
            </span>
            <span className="status-tag status-tag-passed">
              {detail.levelCompletionPercent}% of Level {detail.level} Complete
            </span>
          </div>
          <p className="page-subtitle">
            {detail.formatLabel} · {detail.shortDescription}
          </p>
        </div>

        <div className="row-wrap">
          {detail.unresolvedMistakes > 0 && (
            <button
              type="button"
              className="btn btn-mistake"
              onClick={() => {
                playSound('start');
                onStartSkillMistakeClearance();
              }}
            >
              <MistakeIcon size={16} />
              <span>Clear {detail.unresolvedMistakes} Mistake{detail.unresolvedMistakes === 1 ? '' : 's'}</span>
            </button>
          )}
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

      <section className="panel-card scroll-reveal" aria-labelledby="skill-progress-heading">
        <div className="section-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h2 id="skill-progress-heading">Skill Progression</h2>
            <p className="muted-copy">
              {detail.activeTier
                ? detail.activeTier.stageNumber < 3
                  ? `${remainingInActiveTier} question${remainingInActiveTier === 1 ? '' : 's'} remaining in ${detail.activeTier.stageLabel} before harder bank questions open automatically.`
                  : `${remainingInActiveTier} question${remainingInActiveTier === 1 ? '' : 's'} remaining in ${detail.activeTier.stageLabel} to reach 100% completion.`
                : 'All questions across Foundation, Core, and Mastery tiers are 100% completed.'}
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
          <div className="continuous-meter-track">
            <progress
              className="skill-progress-bar skill-progress-bar-lg"
              value={detail.completionPercent}
              max={100}
              aria-label={`${detail.label} overall completion ${detail.completionPercent}%`}
            />
          </div>

          <div
            className="continuous-tick-bar"
            style={{ gridTemplateColumns: tickColumns }}
          >
            {tickTiers.map((tier) => {
              const isDone = tier.total > 0 && tier.isComplete;
              const isActive = detail.activeTier?.stageNumber === tier.stageNumber;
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
                  <span className="continuous-tick-meta">Level {tier.stageNumber}</span>
                  <span className="continuous-tick-title">{tier.stageLabel}</span>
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
                <div className="legend-inline" aria-hidden="true">
                  <span className="legend-item">
                    <span className="legend-ring ring-lime" />
                    <span>Hit</span>
                  </span>
                  <span className="legend-item">
                    <span className="legend-ring ring-orange" />
                    <span>Miss</span>
                  </span>
                </div>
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
                  <span className="kpi-triangle-down" aria-hidden="true">▼</span>
                  <span className="kpi-value">{detail.unresolvedMistakes}</span>
                  <span className="kpi-label">Pending Clear</span>
                </div>
              </div>

              <div className="sparkline-wrap">
                {detail.attemptTrend.length === 0 ? (
                  <p className="sparkline-empty">
                    Complete a {detail.label.toLowerCase()} practice to plot attempt trends
                  </p>
                ) : detail.attemptTrend.length === 1 ? (
                  <div
                    className="single-attempt-bars"
                    role="img"
                    aria-label={`Latest attempt: ${Math.round(accuracyPoints[0] * 100)}% accuracy`}
                  >
                    <div className="single-bar-row">
                      <span className="single-bar-label">Hit</span>
                      <div className="single-bar-track">
                        <span
                          className="single-bar-fill fill-lime"
                          style={{
                            width: `${Math.round(accuracyPoints[0] * 100) > 0 ? Math.max(6, Math.round(accuracyPoints[0] * 100)) : 0}%`,
                          }}
                        />
                      </div>
                      <span className="single-bar-val">{Math.round(accuracyPoints[0] * 100)}%</span>
                    </div>
                    <div className="single-bar-row">
                      <span className="single-bar-label">Miss</span>
                      <div className="single-bar-track">
                        <span
                          className="single-bar-fill fill-orange"
                          style={{
                            width: `${Math.round(missPoints[0] * 100) > 0 ? Math.max(6, Math.round(missPoints[0] * 100)) : 0}%`,
                          }}
                        />
                      </div>
                      <span className="single-bar-val">{Math.round(missPoints[0] * 100)}%</span>
                    </div>
                  </div>
                ) : (
                  <svg
                    className="sparkline-svg"
                    viewBox="0 0 240 56"
                    preserveAspectRatio="none"
                    role="img"
                    aria-label={`Accuracy and error trend across ${detail.attemptTrend.length} attempts`}
                  >
                    <polyline
                      fill="none"
                      stroke="#B8F25A"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={buildPolyline(accuracyPoints)}
                    />
                    <polyline
                      fill="none"
                      stroke="#FF8A1E"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={buildPolyline(missPoints)}
                    />
                  </svg>
                )}
              </div>
            </article>

            <article className="bento-card scroll-reveal">
              <div className="bento-card-head">
                <h2 className="bento-card-title">Mistake Matrix</h2>
                <div className="legend-inline" aria-hidden="true">
                  <span className="legend-item">
                    <span className="legend-ring ring-lime" />
                    <span>OK</span>
                  </span>
                  <span className="legend-item">
                    <span className="legend-ring ring-orange" />
                    <span>Due</span>
                  </span>
                </div>
              </div>

              <div className="kpi-pair">
                <div className="kpi-item">
                  <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                  <span className="kpi-value">{detail.clearedMistakes}</span>
                  <span className="kpi-label">Cleared</span>
                </div>
                <div className="kpi-item">
                  <span className="kpi-triangle-down" aria-hidden="true">▼</span>
                  <span className="kpi-value">{detail.unresolvedMistakes}</span>
                  <span className="kpi-label">Pending</span>
                </div>
              </div>

              <div>
                <div
                  className="dot-matrix-grid"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, topicBuckets.length)}, minmax(0, 1fr))`,
                  }}
                  role="img"
                  aria-label={`Topic mistake matrix for ${detail.label}: ${detail.clearedMistakes} cleared, ${detail.unresolvedMistakes} pending`}
                >
                  {matrixGridDots.map((dot) => (
                    <span key={dot.key} className={`matrix-dot ${dot.tone}`} />
                  ))}
                </div>
                <div
                  className="matrix-col-headers"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, topicBuckets.length)}, minmax(0, 1fr))`,
                  }}
                  aria-hidden="true"
                >
                  {topicBuckets.map((bucket) => (
                    <span key={bucket.key} title={bucket.topic}>
                      {bucket.headerLabel}
                    </span>
                  ))}
                </div>
              </div>
            </article>
          </div>

          <article className="bento-card scroll-reveal">
            <div className="bento-card-head">
              <h2 className="bento-card-title">Question Bank Mix</h2>
              <span className="bento-total-readout">
                Total: <strong>{detail.totalCount}</strong>
              </span>
            </div>

            <div className="capsule-chart-cols" role="img" aria-label={`${detail.label} question bank mix by topic`}>
              {topicCapsules.map((col) => (
                <div key={col.key} className="capsule-col" title={col.topic}>
                  <div className="capsule-track">
                    {col.unseen > 0 && (
                      <span className="capsule-pill capsule-white" title={`${col.unseen} unseen`}>
                        {col.unseen}
                      </span>
                    )}
                    {col.mastered > 0 && (
                      <span className="capsule-pill capsule-lime" title={`${col.mastered} mastered`}>
                        {col.mastered}
                      </span>
                    )}
                    {col.pending > 0 && (
                      <>
                        <span className="capsule-dot-sep" aria-hidden="true" />
                        <span className="capsule-pill capsule-orange" title={`${col.pending} pending`}>
                          {col.pending}
                        </span>
                      </>
                    )}
                    {col.unseen === 0 && col.mastered === 0 && col.pending === 0 && (
                      <span className="capsule-pill capsule-white">0</span>
                    )}
                  </div>
                  <span className="capsule-col-label" title={col.topic}>{col.label}</span>
                </div>
              ))}
            </div>

            <div className="bento-legend-row">
              <div className="legend-items">
                <span className="legend-item">
                  <span className="legend-ring ring-white" aria-hidden="true" />
                  <span>Unseen</span>
                </span>
                <span className="legend-item">
                  <span className="legend-ring ring-lime" aria-hidden="true" />
                  <span>Mastered</span>
                </span>
                <span className="legend-item">
                  <span className="legend-ring ring-orange" aria-hidden="true" />
                  <span>Pending</span>
                </span>
              </div>
              <span className="bento-total-readout">
                Answered: <strong>{detail.answeredCount}</strong>
              </span>
            </div>
          </article>
        </div>

        <article className="bento-card bento-card-tall scroll-reveal">
          <div className="bento-card-head">
            <h2 className="bento-card-title">Topic Breakdown</h2>
            <span className="bento-total-readout">
              <strong>{visibleTopics.length}</strong> Topic{visibleTopics.length === 1 ? '' : 's'}
            </span>
          </div>

          {visibleTopics.length === 0 ? (
            <div className="empty-state-box">
              <h3>{unlockedTopics.length === 0 ? 'No Unlocked Topics Yet' : 'No Topics Match Search'}</h3>
              <p className="muted-copy">
                {detail.totalCount === 0
                  ? `Ask your teacher to add ${detail.label} questions in Teacher Studio.`
                  : unlockedTopics.length === 0
                    ? `Complete all Level ${detail.level} questions to unlock higher-level topics.`
                    : `Clear your search filter to inspect all unlocked ${detail.label} topics.`}
              </p>
            </div>
          ) : (
            <>
              <ul className="section-breakdown-list">
                {visibleTopics.map((tb) => (
                  <li
                    key={tb.topic}
                    className="section-pill-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', padding: '12px' }}
                  >
                    <div className="row-between">
                      <strong>{tb.topic}</strong>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                        {tb.unlockedCompletionPercent}% ({tb.unlockedCompleted}/{tb.unlockedTotal})
                      </span>
                    </div>
                    <progress
                      className="skill-progress-bar"
                      value={tb.unlockedCompletionPercent}
                      max={100}
                      aria-label={`${tb.topic} completion ${tb.unlockedCompletionPercent}%`}
                    />
                    <div className="row-between" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      <span>
                        Accuracy: {tb.unlockedAccuracyPercent !== null ? `${tb.unlockedAccuracyPercent}%` : 'Not rated'}
                        {tb.unlockedUnresolvedMistakes > 0 ? ` · ${tb.unlockedUnresolvedMistakes} pending` : ''}
                        {tb.lockedHigherCount > 0 ? ` · Higher levels locked` : ''}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          playSound('start');
                          onPracticeTopic(tb.topic);
                        }}
                      >
                        Practice Topic
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              {lockedHigherTopicsCount > 0 && (
                <p className="muted-copy" style={{ fontSize: '0.82rem', marginTop: '8px' }}>
                  {lockedHigherTopicsCount} higher-level topic{lockedHigherTopicsCount === 1 ? '' : 's'} will unlock once you complete Level {detail.level} completely.
                </p>
              )}
            </>
          )}
        </article>
      </section>
    </div>
  );
}
