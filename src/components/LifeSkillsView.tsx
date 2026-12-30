import { useEffect, useMemo, useState } from 'react';
import {
  computeLifeSkillsCompletionPercent,
  getLifeSkillCategoryForSection,
  getQuestionsForLifeSkillSection,
  LIFE_SKILL_CATEGORIES,
  LIFE_SKILL_SECTIONS,
  loadLifeSkillsProgress,
  saveLifeSkillsSectionProgress,
  type LifeSkillCategoryId,
  type LifeSkillQuestion,
  type LifeSkillSection,
  type LifeSkillSectionId,
  type LifeSkillsProgressMap,
} from '../data/lifeSkills';
import { playSound } from '../domain/soundFx';
import { LifeSkillsIcon } from './Icons';

export interface LifeSkillsViewProps {
  studentId?: string;
  assignedTeacherId?: string;
  initialCategory?: LifeSkillCategoryId | null;
  searchQuery: string;
  onBackToHome: () => void;
  onProgressChange?: (progress: LifeSkillsProgressMap) => void;
}

function SectionGlyph({ id }: { id: LifeSkillSectionId }) {
  switch (id) {
    case 'problem-solving':
      return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 18H15M10 21H14M12 3C8.7 3 6 5.7 6 9C6 11.4 7.4 13.4 9.4 14.4V16H14.6V14.4C16.6 13.4 18 11.4 18 9C18 5.7 15.3 3 12 3Z" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
        </svg>
      );
    case 'innovation-creativity':
      return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3L14.2 9.2L20.5 11.5L14.2 13.8L12 20L9.8 13.8L3.5 11.5L9.8 9.2L12 3Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="miter" />
        </svg>
      );
    case 'critical-thinking':
      return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="11" cy="11" r="6" stroke="currentColor" strokeWidth="1.9" />
          <path d="M15.5 15.5L20 20M11 8V11.5L13 13" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
        </svg>
      );
    case 'leadership-skills':
      return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 20V5L18 8.5L5 12.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" strokeLinejoin="miter" />
        </svg>
      );
    case 'collaboration':
      return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="8" cy="8.5" r="2.8" stroke="currentColor" strokeWidth="1.9" />
          <circle cx="16" cy="8.5" r="2.8" stroke="currentColor" strokeWidth="1.9" />
          <path d="M3.5 19C3.5 16 5.5 14 8 14C10.5 14 12 15.5 12 18.5C12 15.5 13.5 14 16 14C18.5 14 20.5 16 20.5 19" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
        </svg>
      );
    case 'emotional-awareness':
      return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 20L5.2 13.4C3.6 11.8 3.6 9.1 5.2 7.5C6.8 5.9 9.4 5.9 11 7.5L12 8.5L13 7.5C14.6 5.9 17.2 5.9 18.8 7.5C20.4 9.1 20.4 11.8 18.8 13.4L12 20Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="miter" />
        </svg>
      );
    case 'compassion':
      return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 14C6 12 8.5 11.5 11 12.5L14 13.5C15.5 14 17 13.5 19.5 11.5L21 13L17.5 17C15.5 18.8 13 19.3 10.5 18.5L4 16.5V14Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="miter" />
          <path d="M12 9.5L9.6 7.3C8.8 6.5 8.8 5.2 9.6 4.4C10.4 3.6 11.5 3.8 12 4.5C12.5 3.8 13.6 3.6 14.4 4.4C15.2 5.2 15.2 6.5 14.4 7.3L12 9.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="miter" />
        </svg>
      );
    case 'resilience':
      return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3L19 6V11.5C19 16 15.9 19.5 12 21C8.1 19.5 5 16 5 11.5V6L12 3Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="miter" />
          <path d="M8.5 12L11 14.5L15.5 9.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="square" />
        </svg>
      );
    case 'ethics':
      return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 4V20M7 20H17M5 8H19M7 8L4.5 13H9.5L7 8ZM17 8L14.5 13H19.5L17 8Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="miter" strokeLinecap="square" />
        </svg>
      );
  }
}

export function LifeSkillsView({
  studentId,
  assignedTeacherId,
  initialCategory = null,
  searchQuery,
  onBackToHome,
  onProgressChange,
}: LifeSkillsViewProps) {
  const [progress, setProgress] = useState<LifeSkillsProgressMap>(() =>
    loadLifeSkillsProgress(studentId),
  );
  const [selectedCategory, setSelectedCategory] = useState<'all' | LifeSkillCategoryId>(
    initialCategory ?? 'all',
  );
  const [activeSectionId, setActiveSectionId] = useState<LifeSkillSectionId | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    setSelectedCategory(initialCategory ?? 'all');
  }, [initialCategory]);

  useEffect(() => {
    setProgress(loadLifeSkillsProgress(studentId));
  }, [studentId]);

  const activeSection: LifeSkillSection | null = useMemo(() => {
    const found = LIFE_SKILL_SECTIONS.find((s) => s.id === activeSectionId);
    if (!found) return null;
    const mergedQuestions: LifeSkillQuestion[] = getQuestionsForLifeSkillSection(found.id, {
      assignedTeacherId,
    });
    return { ...found, questions: mergedQuestions };
  }, [activeSectionId, assignedTeacherId]);

  const summary = useMemo(() => computeLifeSkillsCompletionPercent(progress), [progress]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleSections = useMemo(() => {
    return LIFE_SKILL_SECTIONS.filter((sec) => {
      if (selectedCategory !== 'all') {
        const cat = getLifeSkillCategoryForSection(sec.id);
        if (cat.id !== selectedCategory) return false;
      }
      if (!normalizedQuery) return true;
      const hay = `${sec.label} ${sec.tagline} ${sec.description}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [normalizedQuery, selectedCategory]);

  const startSection = (id: LifeSkillSectionId) => {
    playSound('click');
    setActiveSectionId(id);
    setQuestionIndex(0);
    setAnswers({});
    setFinished(false);
  };

  const exitSection = () => {
    playSound('click');
    setActiveSectionId(null);
    setQuestionIndex(0);
    setAnswers({});
    setFinished(false);
  };

  const currentQuestion = activeSection ? activeSection.questions[questionIndex] : null;
  const selectedOption = currentQuestion ? answers[currentQuestion.id] : undefined;

  const handleSelectOption = (optionIdx: number) => {
    if (!currentQuestion || finished) return;
    playSound('click');
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIdx }));
  };

  const handleAdvance = () => {
    if (!activeSection || !currentQuestion) return;
    if (answers[currentQuestion.id] === undefined) return;
    if (questionIndex < activeSection.questions.length - 1) {
      playSound('click');
      setQuestionIndex((prev) => prev + 1);
      return;
    }
    const score = activeSection.questions.reduce(
      (sum, q) => sum + (answers[q.id] === q.correctIndex ? 1 : 0),
      0,
    );
    const nextProgress = saveLifeSkillsSectionProgress(
      studentId,
      activeSection.id,
      score,
      activeSection.questions.length,
    );
    setProgress(nextProgress);
    onProgressChange?.(nextProgress);
    playSound(score >= Math.ceil(activeSection.questions.length * 0.75) ? 'success' : 'click');
    setFinished(true);
  };

  useEffect(() => {
    if (!activeSection || finished) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(target.tagName)) {
        return;
      }
      if (selectedOption !== undefined) {
        event.preventDefault();
        handleAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (activeSection) {
    const totalQ = activeSection.questions.length;
    const finalScore = activeSection.questions.reduce(
      (sum, q) => sum + (answers[q.id] === q.correctIndex ? 1 : 0),
      0,
    );
    const finalPercent = Math.round((finalScore / totalQ) * 100);

    return (
      <div className="stack-lg">
        <div className="page-header-row">
          <div className="page-title-block">
            <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
              <div className="skill-icon-box">
                <SectionGlyph id={activeSection.id} />
              </div>
              <h1>{activeSection.label}</h1>
            </div>
            <p className="page-subtitle">{activeSection.tagline}</p>
          </div>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={exitSection}>
              Back to Life Skills
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onBackToHome();
              }}
            >
              Back to Skill Lab
            </button>
          </div>
        </div>

        {!finished && currentQuestion ? (
          <section className="panel-card stack-md" aria-label={`${activeSection.label} scenario practice`}>
            <div className="row-between">
              <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                <span
                  className={`status-tag ${currentQuestion.source === 'teacher' ? 'status-tag-passed' : 'status-tag-neutral'}`}
                >
                  {currentQuestion.source === 'teacher' ? (currentQuestion.teacherName || 'Teacher') : 'CLSL'}
                </span>
                <span className="status-tag status-tag-neutral">
                  Scenario {questionIndex + 1} of {totalQ}
                </span>
              </div>
              <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
                Results reveal after completing all scenarios.
              </span>
            </div>

            <progress
              className="skill-progress-bar"
              value={questionIndex + (selectedOption !== undefined ? 1 : 0)}
              max={totalQ}
              aria-label={`Progress ${questionIndex + 1} of ${totalQ}`}
            />

            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-control)',
                background: 'var(--bg-pill)',
                border: '1px solid var(--border-control)',
              }}
            >
              <span className="meta-label" style={{ display: 'block', marginBottom: '6px' }}>
                Scenario
              </span>
              <p style={{ color: 'var(--text-primary)', lineHeight: 1.55, margin: 0 }}>
                {currentQuestion.scenario}
              </p>
            </div>

            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>{currentQuestion.prompt}</h2>

            <div className="stack-sm" role="radiogroup" aria-label={currentQuestion.prompt}>
              {currentQuestion.options.map((option, idx) => {
                const isSelected = selectedOption === idx;
                const letter = String.fromCharCode(65 + idx);
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`option-choice-btn ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => handleSelectOption(idx)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      width: '100%',
                      textAlign: 'left',
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-control)',
                      background: isSelected ? 'var(--accent-lime-soft)' : 'var(--bg-card-hover)',
                      border: `1px solid ${isSelected ? 'var(--accent-lime)' : 'var(--border-control)'}`,
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                    }}
                  >
                    <span
                      style={{
                        minWidth: '28px',
                        height: '28px',
                        borderRadius: '6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        background: isSelected ? 'var(--accent-lime)' : 'var(--bg-pill)',
                        color: isSelected ? '#000000' : 'var(--text-primary)',
                      }}
                    >
                      {letter}
                    </span>
                    <span style={{ lineHeight: 1.45 }}>{option}</span>
                  </button>
                );
              })}
            </div>

            <div className="row-between" style={{ paddingTop: '6px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={questionIndex === 0}
                onClick={() => {
                  playSound('click');
                  setQuestionIndex((prev) => Math.max(0, prev - 1));
                }}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={selectedOption === undefined}
                onClick={handleAdvance}
              >
                {questionIndex < totalQ - 1 ? 'Next Scenario' : 'Finish & Review'}
              </button>
            </div>
          </section>
        ) : (
          <div className="stack-lg">
            <section className="panel-card stack-md" aria-label="Life Skills practice summary">
              <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <span className="status-tag status-tag-passed" style={{ marginBottom: '6px' }}>
                    Session Complete
                  </span>
                  <h2 style={{ fontSize: '1.35rem', margin: 0 }}>
                    {activeSection.label}: {finalScore}/{totalQ} ({finalPercent}%)
                  </h2>
                </div>
                <div className="row-wrap" style={{ gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => startSection(activeSection.id)}
                  >
                    Retake Section
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={exitSection}>
                    Choose Another Section
                  </button>
                </div>
              </div>

              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-control)',
                  background: 'var(--bg-pill)',
                  border: '1px solid var(--border-control)',
                }}
              >
                <span className="meta-label" style={{ display: 'block', marginBottom: '8px' }}>
                  Key Takeaways
                </span>
                <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px' }}>
                  {activeSection.takeaways.map((tip) => (
                    <li key={tip} style={{ color: 'var(--text-primary)', fontSize: '0.9rem', lineHeight: 1.45 }}>
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="panel-card stack-md" aria-label="Answer review">
              <h3 style={{ fontSize: '1.08rem', margin: 0 }}>Correct &amp; Incorrect Review</h3>
              <div className="stack-md">
                {activeSection.questions.map((q, idx) => {
                  const chosen = answers[q.id];
                  const isCorrect = chosen === q.correctIndex;
                  return (
                    <article
                      key={q.id}
                      style={{
                        padding: '14px 16px',
                        borderRadius: 'var(--radius-control)',
                        background: isCorrect ? 'var(--accent-lime-soft)' : 'var(--accent-orange-soft)',
                        border: `1px solid ${isCorrect ? 'var(--accent-lime)' : 'var(--accent-orange)'}`,
                        display: 'grid',
                        gap: '8px',
                      }}
                    >
                      <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                        <strong>Scenario {idx + 1}: {q.prompt}</strong>
                        <span className={`status-tag ${isCorrect ? 'status-tag-passed' : 'status-tag-blocked'}`}>
                          {isCorrect ? 'Correct' : 'Incorrect'}
                        </span>
                      </div>
                      <p className="muted-copy" style={{ fontSize: '0.86rem', margin: 0 }}>
                        {q.scenario}
                      </p>
                      <p style={{ fontSize: '0.88rem', margin: 0, color: 'var(--text-primary)' }}>
                        <strong>Your answer:</strong>{' '}
                        {chosen !== undefined ? q.options[chosen] : 'Not answered'}
                      </p>
                      {!isCorrect && (
                        <p style={{ fontSize: '0.88rem', margin: 0, color: 'var(--text-primary)' }}>
                          <strong>Best answer:</strong> {q.options[q.correctIndex]}
                        </p>
                      )}
                      <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                        {q.explanation}
                      </p>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
            <div className="skill-icon-box">
              <LifeSkillsIcon size={20} />
            </div>
            <h1>Life Skills</h1>
          </div>
          <p className="page-subtitle">
            {summary.completedSections} of {summary.totalSections} sections completed ({summary.percent}%) · Scenario-based communication and decision practice
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            playSound('click');
            onBackToHome();
          }}
        >
          Back to Skill Lab
        </button>
      </div>

      <section className="panel-card stack-md" aria-labelledby="life-skills-sections-heading">
        <div className="section-header-row">
          <div>
            <h2 id="life-skills-sections-heading">
              {selectedCategory === 'all'
                ? '3 Categories · 9 Core Sections'
                : `${LIFE_SKILL_CATEGORIES.find((c) => c.id === selectedCategory)?.label ?? ''} Life Skills`}
            </h2>
            <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
              Thinking (Critical Thinking and Metacognition, Problem Solving and Decision Making, Innovation and Creativity), Feeling (Emotional Intelligence, Compassion, Resilience), and Collaborating (Leadership, Teamwork, Ethicality).
            </p>
          </div>
          <span className="meta-label">
            {visibleSections.length} {visibleSections.length === 1 ? 'Section' : 'Sections'}
          </span>
        </div>

        <div className="row-wrap" style={{ gap: '8px' }} role="group" aria-label="Filter Life Skills by category">
          <button
            type="button"
            aria-pressed={selectedCategory === 'all'}
            className={`btn btn-sm ${selectedCategory === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              playSound('select');
              setSelectedCategory('all');
            }}
          >
            All ({LIFE_SKILL_SECTIONS.length})
          </button>
          {LIFE_SKILL_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              aria-pressed={selectedCategory === cat.id}
              className={`btn btn-sm ${selectedCategory === cat.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                playSound('select');
                setSelectedCategory(cat.id);
              }}
            >
              {cat.label} ({cat.sectionIds.length})
            </button>
          ))}
        </div>

        {visibleSections.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Sections Match Search</h3>
            <p className="muted-copy">
              Clear your search filter in the top bar to view all 9 Life Skills sections.
            </p>
          </div>
        ) : (
          <div className="skills-grid">
            {visibleSections.map((sec) => {
              const secProg = progress[sec.id];
              const isDone = (secProg?.completedCount ?? 0) > 0;
              const bestPct =
                secProg && secProg.totalQuestions > 0
                  ? Math.round((secProg.bestScore / secProg.totalQuestions) * 100)
                  : 0;
              return (
                <article key={sec.id} className="skill-card">
                  <div className="skill-card-head">
                    <div className="skill-identity">
                      <div className="skill-icon-box">
                        <SectionGlyph id={sec.id} />
                      </div>
                      <div>
                        <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                          <h3 style={{ fontSize: '1.06rem' }}>{sec.label}</h3>
                          <span
                            className={`status-tag ${isDone ? 'status-tag-passed' : 'status-tag-neutral'}`}
                          >
                            {isDone ? `Best ${bestPct}%` : 'Not Started'}
                          </span>
                        </div>
                        <span className="skill-format-tag">
                          {getLifeSkillCategoryForSection(sec.id).label} · {sec.questions.length} Scenarios
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="muted-copy" style={{ fontSize: '0.86rem', lineHeight: 1.5, margin: 0 }}>
                    {sec.description}
                  </p>

                  <progress
                    className="skill-progress-bar"
                    value={isDone ? bestPct : 0}
                    max={100}
                    aria-label={`${sec.label} best score ${isDone ? bestPct : 0}%`}
                  />

                  <div style={{ marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => startSection(sec.id)}
                    >
                      {isDone ? 'Review / Retake' : 'Start Section'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
