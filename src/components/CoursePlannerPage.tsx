import { useMemo, useState } from 'react';
import {
  PLANNER_COVERAGE_MATRIX,
  PLANNER_MONTHS,
  PLANNER_WEEKS,
  type PlannerLevel,
  type PlannerSkillTag,
} from '../data/coursePlanner';
import { playSound } from '../domain/soundFx';
import type { ThemeMode } from '../domain/theme';
import { BrandSealIcon, InfoIcon, MoonIcon, PlannerIcon, SunIcon, SupportIcon } from './Icons';

export interface CoursePlannerPageProps {
  isSignedIn: boolean;
  theme?: ThemeMode;
  onToggleTheme?: (origin?: { x: number; y: number }) => void;
  onReturnToWorkspace: () => void;
  onNavigateToLogin: () => void;
  onOpenAbout: () => void;
  onOpenSupport: () => void;
}

const LEVEL_FILTERS: readonly ('all' | PlannerLevel)[] = [
  'all',
  'Foundational',
  'Independent',
  'Proficient',
];

const SKILL_FILTERS: readonly ('all' | PlannerSkillTag)[] = [
  'all',
  'Grammar',
  'Vocabulary',
  'Listening',
  'Speaking',
  'Reading',
  'Writing',
  'Life Skills',
  'Practice',
];

export function CoursePlannerPage({
  isSignedIn,
  theme = 'dark',
  onToggleTheme,
  onReturnToWorkspace,
  onNavigateToLogin,
  onOpenAbout,
  onOpenSupport,
}: CoursePlannerPageProps) {
  const [monthFilter, setMonthFilter] = useState<'all' | 1 | 2 | 3 | 4 | 5 | 6>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | PlannerLevel>('all');
  const [skillFilter, setSkillFilter] = useState<'all' | PlannerSkillTag>('all');
  const isLight = theme === 'light';

  const visibleWeeksByMonth = useMemo(() => {
    return PLANNER_MONTHS.filter((m) => monthFilter === 'all' || m.month === monthFilter)
      .map((monthMeta) => {
        const weeks = PLANNER_WEEKS.filter((w) => {
          if (w.month !== monthMeta.month) return false;
          if (levelFilter !== 'all' && w.level !== levelFilter) return false;
          if (skillFilter !== 'all' && !w.items.some((item) => item.skill === skillFilter)) {
            return false;
          }
          return true;
        });
        return { monthMeta, weeks };
      })
      .filter((group) => group.weeks.length > 0);
  }, [monthFilter, levelFilter, skillFilter]);

  const totalVisibleWeeks = visibleWeeksByMonth.reduce((sum, g) => sum + g.weeks.length, 0);

  return (
    <div className="about-page-shell">
      <header className="about-page-header">
        <div className="about-page-header-inner">
          <button
            type="button"
            className="about-page-brand"
            aria-label="CLSL Course Planner home"
            onClick={() => {
              playSound('click');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span className="about-page-brand-mark">
              <BrandSealIcon size={38} variant="tile" />
            </span>
            <span className="about-page-brand-text">
              <span className="about-page-brand-title">CLSL</span>
              <span className="about-page-brand-sub">Communication and Life Skills Lab</span>
            </span>
          </button>

          <div className="about-page-header-actions">
            {onToggleTheme && (
              <button
                type="button"
                className={`rail-icon-btn rail-theme-btn${isLight ? ' is-light' : ''}`}
                style={{ width: '36px', height: '36px' }}
                aria-pressed={isLight}
                aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
                title={isLight ? 'Theme: Light (switch to dark)' : 'Theme: Dark (switch to light)'}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  playSound('select');
                  onToggleTheme({
                    x: rect.left + rect.width / 2,
                    y: rect.top + rect.height / 2,
                  });
                }}
              >
                <span className="theme-icon-stack" aria-hidden="true">
                  <span className="theme-icon-layer theme-icon-sun">
                    <SunIcon size={17} />
                  </span>
                  <span className="theme-icon-layer theme-icon-moon">
                    <MoonIcon size={17} />
                  </span>
                </span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onOpenAbout();
              }}
            >
              <InfoIcon size={15} />
              <span>About Us</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onOpenSupport();
              }}
            >
              <SupportIcon size={15} />
              <span>Contact Us</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                playSound('click');
                if (isSignedIn) {
                  onReturnToWorkspace();
                } else {
                  onNavigateToLogin();
                }
              }}
            >
              {isSignedIn ? 'Back to Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main className="planner-page-main">
        {/* Prominent top notice */}
        <div className="planner-reference-banner" role="note" aria-label="Course planner reference notice">
          <span className="planner-reference-title">
            <PlannerIcon size={17} />
            <span>Only for Reference</span>
          </span>
          <p className="planner-reference-copy">
            This 6-month roadmap is a suggested guide. Teachers and learners can follow topics in any order or pace.
          </p>
        </div>

        {/* Hero summary */}
        <section className="planner-hero" aria-labelledby="planner-heading">
          <span className="status-tag status-tag-passed" style={{ alignSelf: 'flex-start' }}>
            Only for Reference · 6 Months · 25 Weekly Objectives
          </span>
          <h1 id="planner-heading">CLSL 6-Month Course Planner</h1>
          <p className="planner-hero-sub">
            All CLSL modules mapped across 6 months (25 weeks) from Foundational to Independent to Proficient.
            Every Grammar, Vocabulary, Listening, Speaking, Reading, Writing, and Life Skills topic appears with clear weekly goals and checkpoints.
          </p>
          <div className="planner-stats-grid">
            <div className="planner-stat-card">
              <span className="planner-stat-value">6 Months</span>
              <span className="planner-stat-label">25 weekly milestones</span>
            </div>
            <div className="planner-stat-card">
              <span className="planner-stat-value">3 Levels</span>
              <span className="planner-stat-label">Foundational, Independent, Proficient</span>
            </div>
            <div className="planner-stat-card">
              <span className="planner-stat-value">9 Skills</span>
              <span className="planner-stat-label">6 English + 3 Life Skills categories</span>
            </div>
            <div className="planner-stat-card">
              <span className="planner-stat-value">5 to 7 hrs</span>
              <span className="planner-stat-label">Suggested weekly study pace</span>
            </div>
          </div>
        </section>

        {/* Interactive Filters */}
        <section className="planner-filter-bar" aria-label="Filter course planner">
          <div className="planner-filter-row" role="group" aria-label="Filter by month">
            <span className="planner-filter-label">Month</span>
            <button
              type="button"
              aria-pressed={monthFilter === 'all'}
              className={`btn btn-sm ${monthFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                playSound('select');
                setMonthFilter('all');
              }}
            >
              All 6 Months
            </button>
            {PLANNER_MONTHS.map((m) => (
              <button
                key={m.month}
                type="button"
                aria-pressed={monthFilter === m.month}
                className={`btn btn-sm ${monthFilter === m.month ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  playSound('select');
                  setMonthFilter(m.month);
                }}
              >
                Month {m.month}
              </button>
            ))}
          </div>

          <div className="planner-filter-row" role="group" aria-label="Filter by level">
            <span className="planner-filter-label">Level</span>
            {LEVEL_FILTERS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                aria-pressed={levelFilter === lvl}
                className={`btn btn-sm ${levelFilter === lvl ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  playSound('select');
                  setLevelFilter(lvl);
                }}
              >
                {lvl === 'all' ? 'All Levels' : lvl}
              </button>
            ))}
          </div>

          <div className="planner-filter-row" role="group" aria-label="Filter by skill">
            <span className="planner-filter-label">Skill</span>
            {SKILL_FILTERS.map((sk) => (
              <button
                key={sk}
                type="button"
                aria-pressed={skillFilter === sk}
                className={`btn btn-sm ${skillFilter === sk ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  playSound('select');
                  setSkillFilter(sk);
                }}
              >
                {sk === 'all' ? 'All Skills' : sk}
              </button>
            ))}
          </div>

          <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
            <span className="meta-label">
              Showing {totalVisibleWeeks} of {PLANNER_WEEKS.length} weeks
            </span>
            {(monthFilter !== 'all' || levelFilter !== 'all' || skillFilter !== 'all') && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  setMonthFilter('all');
                  setLevelFilter('all');
                  setSkillFilter('all');
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        </section>

        {/* Month-by-Month Weekly Roadmap */}
        {visibleWeeksByMonth.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Weeks Match Selected Filters</h3>
            <p className="muted-copy">Reset Month, Level, or Skill filters to see the full 25-week roadmap.</p>
          </div>
        ) : (
          visibleWeeksByMonth.map(({ monthMeta, weeks }) => (
            <section
              key={monthMeta.month}
              className="planner-month-section"
              aria-label={monthMeta.title}
            >
              <div className="planner-month-head">
                <div>
                  <div className="row-wrap" style={{ gap: '8px', marginBottom: '4px' }}>
                    <span className="status-tag status-tag-neutral">{monthMeta.weeksLabel}</span>
                    <span
                      className={`status-tag ${
                        monthMeta.level === 'Proficient' ? 'status-tag-blocked' : 'status-tag-passed'
                      }`}
                    >
                      {monthMeta.level}
                    </span>
                  </div>
                  <h2>{monthMeta.title}</h2>
                  <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
                    {monthMeta.focus}
                  </p>
                </div>
              </div>

              <div className="planner-weeks-grid">
                {weeks.map((week) => (
                  <article
                    key={week.week}
                    className={`planner-week-card is-${week.level.toLowerCase()}`}
                  >
                    <div className="planner-week-top">
                      <span className="status-tag status-tag-neutral">Week {week.week}</span>
                      <span className="meta-label">
                        {week.level} · {week.hoursEstimate}
                      </span>
                    </div>
                    <h3 className="planner-week-title">{week.title}</h3>
                    <p className="planner-week-objective">{week.objective}</p>

                    <ul className="planner-item-list">
                      {week.items.map((item, idx) => (
                        <li key={`${week.week}-${item.skill}-${idx}`} className="planner-item-row">
                          <div className="planner-item-head">
                            <span
                              className={`planner-skill-pill${item.skill === 'Life Skills' ? ' is-life' : ''}`}
                            >
                              {item.skill}
                            </span>
                            <span className="planner-item-topic">{item.topic}</span>
                          </div>
                          <span className="planner-item-detail">{item.detail}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="planner-checkpoint">
                      <strong>Weekly Objective Check:</strong> {week.checkpoint}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))
        )}

        {/* Full Coverage Matrix */}
        <section className="planner-coverage-card" aria-labelledby="planner-coverage-heading">
          <div>
            <span className="status-tag status-tag-neutral" style={{ marginBottom: '6px' }}>
              Complete Material Index · Only for Reference
            </span>
            <h2 id="planner-coverage-heading" style={{ margin: 0, fontSize: '1.28rem' }}>
              Topic &amp; Section Coverage Across All 25 Weeks
            </h2>
            <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.86rem' }}>
              Quick lookup showing which weeks cover every Grammar, Vocabulary, Listening, Speaking, Reading, Writing, and Life Skills section in CLSL.
            </p>
          </div>

          <div className="planner-coverage-grid">
            {PLANNER_COVERAGE_MATRIX.map((group) => (
              <div key={group.skill} className="planner-coverage-box">
                <strong style={{ fontSize: '0.96rem', color: 'var(--accent-lime-text)' }}>
                  {group.skill}
                </strong>
                <ul className="planner-coverage-list">
                  {group.sections.map((sec) => (
                    <li key={sec.name} className="planner-coverage-row">
                      <span>{sec.name}</span>
                      <span className="planner-coverage-weeks">{sec.weeks}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
