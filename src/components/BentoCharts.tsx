import { ACTIVE_SKILLS, buildMistakeReminders, SKILL_META } from '../domain/levels';
import type {
  ActiveSkill,
  Difficulty,
  LanguaLabState,
  SectionNumber,
  SkillLevelReport,
} from '../types/domain';
import { SkillIcon } from './Icons';

export interface BentoChartsProps {
  state: LanguaLabState;
  skillLevels: SkillLevelReport[];
  activeSkillFilter: 'all' | ActiveSkill;
  activeDifficultyFilter: 'all' | Difficulty;
  onOpenAssessments: () => void;
  onOpenMistakes: () => void;
}

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

const SKILL_SHORT_CODES: Record<ActiveSkill, string> = {
  grammar: 'GR',
  vocabulary: 'VC',
  listening: 'LS',
  reading: 'RD',
};

export function BentoCharts({
  state,
  skillLevels,
  activeSkillFilter,
  activeDifficultyFilter,
  onOpenAssessments,
  onOpenMistakes,
}: BentoChartsProps) {
  const visibleSkills =
    activeSkillFilter === 'all' ? ACTIVE_SKILLS : ACTIVE_SKILLS.filter((s) => s === activeSkillFilter);

  const filteredBank = state.bank.filter((q) => {
    if (activeSkillFilter !== 'all' && q.skill !== activeSkillFilter) return false;
    if (activeDifficultyFilter !== 'all' && q.difficulty !== activeDifficultyFilter) return false;
    return true;
  });

  const filteredMistakes = state.mistakes.filter((m) => {
    if (activeSkillFilter !== 'all' && m.skill !== activeSkillFilter) return false;
    if (activeDifficultyFilter !== 'all' && m.difficulty !== activeDifficultyFilter) return false;
    return true;
  });

  const unresolvedMistakes = filteredMistakes.filter((m) => m.status === 'unresolved');
  const clearedMistakes = filteredMistakes.filter((m) => m.status === 'cleared');
  const blockedTiersCount = buildMistakeReminders(filteredMistakes).length;

  let totalAnswered = 0;
  let totalCorrect = 0;
  for (const skill of visibleSkills) {
    const stat = state.skillStats[skill];
    const uniqueAnswered = new Set(stat.answeredIds);
    const uniqueCorrect = new Set(stat.correctIds);
    totalAnswered += uniqueAnswered.size;
    for (const id of uniqueAnswered) {
      if (uniqueCorrect.has(id)) totalCorrect += 1;
    }
  }
  const overallAccuracyPercent =
    totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null;

  const recentAttempts = state.attempts.slice(-8);
  const accuracyPoints = recentAttempts.map((a) =>
    a.totalQuestions > 0 ? a.correctCount / a.totalQuestions : 0,
  );
  const missedPoints = recentAttempts.map((a) =>
    a.totalQuestions > 0 ? Math.min(1, a.wrongCount / a.totalQuestions) : 0,
  );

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

  const seenSet = new Set(state.seenQuestionIds);
  const allCorrectSet = new Set(ACTIVE_SKILLS.flatMap((s) => state.skillStats[s].correctIds));
  const filteredUnresolvedIds = new Set(unresolvedMistakes.map((m) => m.questionId));

  // Build 12 columns (4 skills x 3 difficulties) x 5 rows (bottom-up fill)
  type DotTone = 'dot-orange' | 'dot-lime' | 'dot-white' | 'dot-empty';
  const columns: DotTone[][] = [];
  for (const skill of ACTIVE_SKILLS) {
    for (const diff of DIFFICULTIES) {
      const slotQuestions = filteredBank.filter((q) => q.skill === skill && q.difficulty === diff);
      const pendingInSlot = slotQuestions.filter((q) => filteredUnresolvedIds.has(q.id)).length;
      const masteredInSlot = slotQuestions.filter(
        (q) => !filteredUnresolvedIds.has(q.id) && allCorrectSet.has(q.id),
      ).length;
      const unseenInSlot = slotQuestions.filter((q) => !seenSet.has(q.id)).length;

      const scaleUnit = Math.max(1, Math.ceil(slotQuestions.length / 5));
      const orangeDots = pendingInSlot > 0 ? Math.min(5, Math.max(1, Math.ceil(pendingInSlot / scaleUnit))) : 0;
      const limeDots =
        masteredInSlot > 0 ? Math.min(5 - orangeDots, Math.max(1, Math.ceil(masteredInSlot / scaleUnit))) : 0;
      const whiteDots =
        unseenInSlot > 0 ? Math.min(5 - orangeDots - limeDots, Math.ceil(unseenInSlot / scaleUnit)) : 0;

      const colDots: DotTone[] = [];
      for (let r = 0; r < 5; r++) {
        if (r < orangeDots) colDots.push('dot-orange');
        else if (r < orangeDots + limeDots) colDots.push('dot-lime');
        else if (r < orangeDots + limeDots + whiteDots) colDots.push('dot-white');
        else colDots.push('dot-empty');
      }
      columns.push(colDots);
    }
  }

  const matrixGridDots: Array<{ key: string; tone: DotTone }> = [];
  for (let rowFromTop = 4; rowFromTop >= 0; rowFromTop--) {
    for (let col = 0; col < 12; col++) {
      matrixGridDots.push({
        key: `r${rowFromTop}-c${col}`,
        tone: columns[col]?.[rowFromTop] ?? 'dot-empty',
      });
    }
  }

  const DIFFICULTY_SHORT_CODES: Record<Difficulty, string> = {
    easy: 'E',
    medium: 'M',
    hard: 'H',
  };

  const capsuleColumns = visibleSkills.flatMap((skill) => {
    const skillPool = filteredBank.filter((q) => q.skill === skill);

    const tiers =
      activeSkillFilter !== 'all'
        ? DIFFICULTIES.map((diff) => ({
            key: `${skill}-${diff}`,
            label: `${SKILL_SHORT_CODES[skill]}-${DIFFICULTY_SHORT_CODES[diff]}`,
            pool: skillPool.filter((q) => q.difficulty === diff),
          }))
        : activeDifficultyFilter !== 'all'
          ? [
              {
                key: `${skill}-${activeDifficultyFilter}`,
                label: `${SKILL_SHORT_CODES[skill]}-${DIFFICULTY_SHORT_CODES[activeDifficultyFilter]}`,
                pool: skillPool,
              },
            ]
          : [
              {
                key: `${skill}-easy`,
                label: `${SKILL_SHORT_CODES[skill]}-E`,
                pool: skillPool.filter((q) => q.difficulty === 'easy'),
              },
              {
                key: `${skill}-upper`,
                label: `${SKILL_SHORT_CODES[skill]}-MH`,
                pool: skillPool.filter((q) => q.difficulty === 'medium' || q.difficulty === 'hard'),
              },
            ];

    return tiers.map((tier) => {
      const pending = tier.pool.filter((q) => filteredUnresolvedIds.has(q.id)).length;
      const mastered = tier.pool.filter(
        (q) => !filteredUnresolvedIds.has(q.id) && allCorrectSet.has(q.id),
      ).length;
      const unseen = Math.max(0, tier.pool.length - pending - mastered);

      return {
        key: tier.key,
        label: tier.label,
        unseen,
        mastered,
        pending,
      };
    });
  });

  const sectionTimelineMeta: Array<{
    sectionNumber: SectionNumber;
    label: string;
    difficulty: Difficulty;
  }> = [
    { sectionNumber: 1, label: 'Sec 1 · Easy', difficulty: 'easy' },
    { sectionNumber: 2, label: 'Sec 2 · Med', difficulty: 'medium' },
    { sectionNumber: 3, label: 'Sec 3 · Hard', difficulty: 'hard' },
  ];

  const visibleSections =
    activeDifficultyFilter === 'all'
      ? sectionTimelineMeta
      : sectionTimelineMeta.filter((sec) => sec.difficulty === activeDifficultyFilter);

  interface TimelineRow {
    key: string;
    label: string;
    value: number;
    maxValue: number;
    tone: 'lime' | 'orange' | 'white';
    badgeText: string;
    skill?: ActiveSkill;
    sectionNum?: SectionNumber;
  }

  const timelineRows: TimelineRow[] = [
    ...visibleSections.map((sec) => {
      const pool = filteredBank.filter((q) => q.difficulty === sec.difficulty);
      const pendingInSec = unresolvedMistakes.filter(
        (m) => m.sectionNumber === sec.sectionNumber,
      ).length;
      const poolIdSet = new Set(pool.map((q) => q.id));
      const attemptedInSec = state.attempts.some(
        (a) =>
          a.sectionSummaries.some((s) => s.sectionNumber === sec.sectionNumber && s.totalQuestions > 0) &&
          (activeSkillFilter === 'all' || a.questionIds.some((qid) => poolIdSet.has(qid))),
      );
      const tone: 'lime' | 'orange' | 'white' =
        pendingInSec > 0 ? 'orange' : attemptedInSec ? 'lime' : 'white';

      return {
        key: `sec-${sec.sectionNumber}`,
        label: sec.label,
        value: pool.length,
        maxValue: pool.length,
        tone,
        badgeText: `${pool.length}`,
        sectionNum: sec.sectionNumber,
      };
    }),
    ...visibleSkills.map((skill) => {
      const report = skillLevels.find((s) => s.skill === skill);
      const pool = filteredBank.filter((q) => q.skill === skill);
      const pending = unresolvedMistakes.filter((m) => m.skill === skill).length;
      const answeredIdSet = new Set(state.skillStats[skill].answeredIds);
      const answered =
        activeDifficultyFilter === 'all'
          ? (report?.answeredCount ?? 0)
          : pool.filter((q) => answeredIdSet.has(q.id)).length;
      const tone: 'lime' | 'orange' | 'white' =
        pending > 0 ? 'orange' : answered > 0 ? 'lime' : 'white';

      return {
        key: `skill-${skill}`,
        label: SKILL_META[skill].label,
        value: pool.length,
        maxValue: pool.length,
        tone,
        badgeText: `${pool.length}`,
        skill,
      };
    }),
  ];

  const maxCount = Math.max(1, ...timelineRows.map((r) => r.maxValue));
  const axisTicks = [
    0,
    Math.ceil(maxCount * 0.25),
    Math.ceil(maxCount * 0.5),
    Math.ceil(maxCount * 0.75),
    maxCount,
  ];

  return (
    <section className="bento-charts-grid" aria-label="Skill and assessment analytics">
      <div className="bento-left-column">
        <div className="bento-top-pair">
          <article className="bento-card">
            <div className="bento-card-head">
              <h2 className="bento-card-title">Skill Accuracy</h2>
              <button
                type="button"
                className="bento-more-btn"
                aria-label="Open 3-section assessments"
                onClick={onOpenAssessments}
              >
                •••
              </button>
            </div>

            <div className="kpi-pair">
              <div className="kpi-item">
                <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                <span className="kpi-value">
                  {overallAccuracyPercent !== null ? `${overallAccuracyPercent}%` : '--'}
                </span>
                <span className="kpi-label">Accuracy Rate</span>
              </div>
              <div className="kpi-item">
                <span className="kpi-triangle-down" aria-hidden="true">▼</span>
                <span className="kpi-value">{unresolvedMistakes.length}</span>
                <span className="kpi-label">Pending Clear</span>
              </div>
            </div>

            <div className="sparkline-wrap">
              {recentAttempts.length === 0 ? (
                <>
                  <svg
                    className="sparkline-svg"
                    viewBox="0 0 240 56"
                    preserveAspectRatio="none"
                    role="img"
                    aria-label="No completed assessments yet"
                  >
                    <line
                      x1="8"
                      y1="42"
                      x2="232"
                      y2="42"
                      stroke="rgba(255, 255, 255, 0.16)"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />
                  </svg>
                  <p className="sparkline-empty">Complete an assessment to plot attempt trends</p>
                </>
              ) : recentAttempts.length === 1 ? (
                <svg
                  className="sparkline-svg"
                  viewBox="0 0 240 56"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={`Latest attempt: ${Math.round(accuracyPoints[0] * 100)}% accuracy`}
                >
                  <line
                    x1="12"
                    y1={mapPointY(accuracyPoints[0])}
                    x2="228"
                    y2={mapPointY(accuracyPoints[0])}
                    stroke="#B8F25A"
                    strokeWidth="2"
                    strokeOpacity="0.65"
                  />
                  <circle cx="120" cy={mapPointY(accuracyPoints[0])} r="4.5" fill="#B8F25A" />
                  <line
                    x1="12"
                    y1={mapPointY(missedPoints[0])}
                    x2="228"
                    y2={mapPointY(missedPoints[0])}
                    stroke="#FF8A1E"
                    strokeWidth="1.75"
                    strokeOpacity="0.65"
                  />
                  <circle cx="120" cy={mapPointY(missedPoints[0])} r="4" fill="#FF8A1E" />
                </svg>
              ) : (
                <svg
                  className="sparkline-svg"
                  viewBox="0 0 240 56"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={`Accuracy and error trend across ${recentAttempts.length} attempts`}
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
                    points={buildPolyline(missedPoints)}
                  />
                </svg>
              )}
            </div>
          </article>

          <article className="bento-card">
            <div className="bento-card-head">
              <h2 className="bento-card-title">Mistake Matrix</h2>
              <button
                type="button"
                className="bento-more-btn"
                aria-label="Open Mistake Vault"
                onClick={onOpenMistakes}
              >
                •••
              </button>
            </div>

            <div className="kpi-pair">
              <div className="kpi-item">
                <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                <span className="kpi-value">{clearedMistakes.length}</span>
                <span className="kpi-label">Cleared</span>
              </div>
              <div className="kpi-item">
                <span className="kpi-triangle-down" aria-hidden="true">▼</span>
                <span className="kpi-value">{blockedTiersCount}</span>
                <span className="kpi-label">Blocked Tiers</span>
              </div>
            </div>

            <div
              className="dot-matrix-grid"
              role="img"
              aria-label={`Mistake matrix across 4 skills and 3 tiers: ${clearedMistakes.length} cleared, ${unresolvedMistakes.length} pending clearance`}
            >
              {matrixGridDots.map((dot) => (
                <span key={dot.key} className={`matrix-dot ${dot.tone}`} />
              ))}
            </div>
          </article>
        </div>

        <article className="bento-card">
          <div className="bento-card-head">
            <h2 className="bento-card-title">Question Bank Mix</h2>
            <button
              type="button"
              className="bento-more-btn"
              aria-label="Open assessment builder"
              onClick={onOpenAssessments}
            >
              •••
            </button>
          </div>

          <div className="capsule-chart-cols" role="img" aria-label="Question bank breakdown by skill and tier">
            {capsuleColumns.map((col) => (
              <div key={col.key} className="capsule-col">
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
                <span className="capsule-col-label">{col.label}</span>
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
              Total: <strong>{filteredBank.length}</strong>
            </span>
          </div>
        </article>
      </div>

      <article className="bento-card bento-card-tall">
        <div className="bento-card-head">
          <h2 className="bento-card-title">3-Section Progress</h2>
          <button
            type="button"
            className="bento-more-btn"
            aria-label="View all 3-section assessments"
            onClick={onOpenAssessments}
          >
            •••
          </button>
        </div>

        <div className="timeline-chart-wrap">
          <div className="timeline-rows-area">
            <div className="timeline-gridlines" aria-hidden="true">
              {axisTicks.map((_, idx) => (
                <span key={idx} className="timeline-gridline" />
              ))}
            </div>

            {timelineRows.map((row) => {
              const pct = Math.max(18, Math.min(100, Math.round((row.value / maxCount) * 100)));
              return (
                <div key={row.key} className="timeline-row">
                  <span className="timeline-row-label">{row.label}</span>
                  <div className="timeline-bar-track">
                    <div
                      className={`timeline-capsule capsule-${row.tone}`}
                      style={{ width: `${pct}%` }}
                    >
                      <span className="timeline-icon-chip" aria-hidden="true">
                        {row.skill ? (
                          <SkillIcon skill={row.skill} size={13} />
                        ) : (
                          <span>{row.sectionNum}</span>
                        )}
                      </span>
                      <span>{row.badgeText}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="timeline-axis-ticks" aria-hidden="true">
            {axisTicks.map((tick, idx) => (
              <span key={`${tick}-${idx}`}>{tick}</span>
            ))}
          </div>

          <div className="bento-legend-row">
            <div className="legend-items">
              <span className="legend-item">
                <span className="legend-ring ring-lime" aria-hidden="true" />
                <span>Passed</span>
              </span>
              <span className="legend-item">
                <span className="legend-ring ring-orange" aria-hidden="true" />
                <span>Blocked</span>
              </span>
              <span className="legend-item">
                <span className="legend-ring ring-white" aria-hidden="true" />
                <span>Active</span>
              </span>
            </div>
            <span className="bento-total-readout">
              Total: <strong>{filteredBank.length}</strong>
            </span>
          </div>
        </div>
      </article>
    </section>
  );
}
