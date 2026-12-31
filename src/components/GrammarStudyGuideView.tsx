import { useMemo, useState } from 'react';
import {
  GRAMMAR_STUDY_GUIDES,
  getGrammarGuide,
  type GrammarSectionTitle,
} from '../data/grammarStudyGuides';
import { playSound } from '../domain/soundFx';
import { ArrowLeftIcon, SkillIcon } from './Icons';
import { StudyResourceLinks } from './StudyResourceLinks';

const READ_STORAGE_KEY = 'langualab:grammar-study:read:v1';

function loadReadSections(): string[] {
  try {
    const raw = window.localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveReadSections(list: string[]): void {
  try {
    window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors.
  }
}

export interface GrammarStudyGuideViewProps {
  selectedSection: string | null;
  onSelectSection: (section: GrammarSectionTitle | null) => void;
  onBackToAllSkills: () => void;
  onBackToHome: () => void;
}

export function GrammarStudyGuideView({
  selectedSection,
  onSelectSection,
  onBackToAllSkills,
  onBackToHome,
}: GrammarStudyGuideViewProps) {
  const [readList, setReadList] = useState<string[]>(() => loadReadSections());
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const readSet = useMemo(() => new Set(readList), [readList]);
  const guide = selectedSection ? getGrammarGuide(selectedSection) : null;

  const markRead = (sec: string) => {
    playSound('success');
    setReadList((prev) => {
      if (prev.includes(sec)) return prev;
      const next = [...prev, sec];
      saveReadSections(next);
      return next;
    });
  };

  // ---- OPENED GRAMMAR SECTION GUIDE ----
  if (guide) {
    const idx = GRAMMAR_STUDY_GUIDES.findIndex((g) => g.section === guide.section);
    const prevGuide = idx > 0 ? GRAMMAR_STUDY_GUIDES[idx - 1] : null;
    const nextGuide = idx < GRAMMAR_STUDY_GUIDES.length - 1 ? GRAMMAR_STUDY_GUIDES[idx + 1] : null;
    const isRead = readSet.has(guide.section);

    return (
      <div className="stack-lg">
        <div className="page-header-row">
          <div className="page-title-block">
            <div className="skill-title-row">
              <div className="skill-icon-box">
                <SkillIcon skill="grammar" size={18} />
              </div>
              <h1>{guide.section}</h1>
            </div>
            <p className="page-subtitle">
              Grammar Dispatch · Section {guide.romanIndex} of VI · {guide.readTime} read
            </p>
          </div>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onSelectSection(null);
              }}
            >
              <ArrowLeftIcon size={16} />
              <span>Back to Grammar Sections</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onBackToAllSkills();
              }}
            >
              All 7 Skills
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

        <section className="panel-card stack-md" aria-label={`${guide.section} editorial study guide`}>
          {/* Broadsheet lead thesis */}
          <div
            style={{
              borderBottom: '2px solid var(--border-control)',
              paddingBottom: '14px',
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.74rem',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--accent-lime-text)',
              }}
            >
              Core Principle · {guide.section}
            </span>
            <p
              style={{
                fontSize: '1.14rem',
                lineHeight: 1.5,
                fontWeight: 600,
                margin: '6px 0 10px',
                color: 'var(--text-primary)',
              }}
            >
              {guide.thesis}
            </p>
            <div className="stack-sm">
              {guide.editorialIntro.map((para, i) => (
                <p
                  key={`${guide.section}-intro-${i}`}
                  className="muted-copy"
                  style={{ fontSize: '0.92rem', lineHeight: 1.65, margin: 0 }}
                >
                  {para}
                </p>
              ))}
            </div>
          </div>

          {/* 2-column broadsheet: Rules & Nota Bene */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
              gap: '20px',
              alignItems: 'start',
            }}
          >
            <div className="stack-md">
              <h2
                style={{
                  fontSize: '1.08rem',
                  margin: 0,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  borderTop: '2px solid var(--accent-lime)',
                  paddingTop: '10px',
                }}
              >
                Essential Rules &amp; Examples
              </h2>
              {guide.rules.map((rule) => (
                <article
                  key={rule.heading}
                  style={{
                    paddingBottom: '14px',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <h3 style={{ fontSize: '1rem', margin: 0 }}>{rule.heading}</h3>
                  <p className="muted-copy" style={{ fontSize: '0.86rem', margin: 0, lineHeight: 1.55 }}>
                    {rule.principle}
                  </p>
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-control)',
                      background: 'var(--accent-lime-soft)',
                      border: '1px solid var(--accent-lime)',
                      fontSize: '0.84rem',
                    }}
                  >
                    <strong style={{ color: 'var(--accent-lime-text)' }}>Precision: </strong>
                    <span>{rule.precisionExample}</span>
                  </div>
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-control)',
                      background: 'var(--accent-orange-soft)',
                      border: '1px solid var(--accent-orange)',
                      fontSize: '0.84rem',
                    }}
                  >
                    <strong style={{ color: 'var(--accent-orange-text)' }}>Pitfall: </strong>
                    <span>{rule.pitfallExample}</span>
                  </div>
                  <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
                    {rule.note}
                  </span>
                </article>
              ))}
            </div>

            <aside className="stack-md" aria-label={`Nota Bene traps for ${guide.section}`}>
              <div
                style={{
                  borderTop: '2px solid var(--accent-orange)',
                  paddingTop: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <h2
                  style={{
                    fontSize: '1.08rem',
                    margin: 0,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    color: 'var(--accent-orange-text)',
                  }}
                >
                  Nota Bene · Mark Well
                </h2>
                <ul className="stack-sm" style={{ margin: 0, paddingLeft: '18px' }}>
                  {guide.notaBene.map((item, i) => (
                    <li
                      key={`${guide.section}-nb-${i}`}
                      style={{ fontSize: '0.88rem', lineHeight: 1.55, color: 'var(--text-primary)' }}
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Quick self-check */}
              <div
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-tile)',
                  background: 'var(--bg-pill)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div className="row-between" style={{ gap: '8px' }}>
                  <strong style={{ fontSize: '0.92rem' }}>Quick Self-Check</strong>
                  <span className="meta-label">Study Only</span>
                </div>
                {guide.selfCheck.map((item, qIdx) => {
                  const chosen = answers[item.id];
                  const answered = typeof chosen === 'number';
                  const right = chosen === item.correctIndex;
                  return (
                    <div
                      key={item.id}
                      style={{
                        paddingTop: qIdx > 0 ? '10px' : 0,
                        borderTop: qIdx > 0 ? '1px solid var(--border-subtle)' : 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <p style={{ margin: 0, fontSize: '0.86rem', fontWeight: 600 }}>
                        {qIdx + 1}. {item.prompt}
                      </p>
                      <div className="stack-sm" style={{ gap: '5px' }}>
                        {item.options.map((opt, optIdx) => {
                          const isChosen = chosen === optIdx;
                          const isCorrectOpt = optIdx === item.correctIndex;
                          const borderColor = answered
                            ? isCorrectOpt
                              ? 'var(--accent-lime)'
                              : isChosen
                                ? 'var(--accent-orange)'
                                : 'var(--border-subtle)'
                            : 'var(--border-subtle)';
                          return (
                            <button
                              key={`${item.id}-${optIdx}`}
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{
                                justifyContent: 'flex-start',
                                textAlign: 'left',
                                fontWeight: isChosen ? 700 : 500,
                                borderColor,
                                background:
                                  answered && isCorrectOpt
                                    ? 'var(--accent-lime-soft)'
                                    : answered && isChosen && !isCorrectOpt
                                      ? 'var(--accent-orange-soft)'
                                      : 'var(--bg-card)',
                              }}
                              onClick={() => {
                                playSound(optIdx === item.correctIndex ? 'success' : 'click');
                                setAnswers((prev) => ({ ...prev, [item.id]: optIdx }));
                              }}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p
                          role="status"
                          style={{
                            margin: '2px 0 0',
                            fontSize: '0.8rem',
                            color: right ? 'var(--accent-lime-text)' : 'var(--accent-orange-text)',
                          }}
                        >
                          {right ? 'Correct: ' : 'Check rule: '}
                          {item.rationale}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className={isRead ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm'}
                onClick={() => markRead(guide.section)}
              >
                {isRead ? 'Section Marked as Read' : 'Mark Section as Read'}
              </button>
            </aside>
          </div>

          {/* Prev / Next editorial links */}
          <div
            className="row-between"
            style={{
              flexWrap: 'wrap',
              gap: '8px',
              paddingTop: '12px',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            {prevGuide ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  onSelectSection(prevGuide.section);
                }}
              >
                Prev: {prevGuide.romanIndex}. {prevGuide.section}
              </button>
            ) : (
              <span />
            )}
            {nextGuide && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  playSound('click');
                  onSelectSection(nextGuide.section);
                }}
              >
                Next: {nextGuide.romanIndex}. {nextGuide.section}
              </button>
            )}
          </div>
        </section>

        <StudyResourceLinks
          skillId="grammar"
          sectionName={guide.section}
          compact
        />
      </div>
    );
  }

  // ---- 6-SECTION GRAMMAR DISPATCH INDEX ----
  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="skill-title-row">
            <div className="skill-icon-box">
              <SkillIcon skill="grammar" size={18} />
            </div>
            <h1>Grammar Study Resources</h1>
          </div>
          <p className="page-subtitle">
            Editorial reference guides covering strictly our 6 Grammar sections.
          </p>
        </div>
        <div className="row-wrap" style={{ gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              playSound('click');
              onBackToAllSkills();
            }}
          >
            <ArrowLeftIcon size={16} />
            <span>All 7 Skills</span>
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

      <section className="panel-card stack-md" aria-label="Grammar Dispatch broadsheet index">
        <div
          style={{
            borderBottom: '2px solid var(--border-control)',
            paddingBottom: '12px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: '10px',
          }}
        >
          <div>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: 'var(--accent-lime-text)',
              }}
            >
              The Grammar Dispatch · 6 Core Guides
            </span>
            <h2 style={{ fontSize: '1.45rem', margin: '4px 0 0' }}>
              Principles, Pitfalls &amp; Nota Bene
            </h2>
          </div>
          <span className="status-tag status-tag-passed">
            Read: {readList.length}/6
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
            gap: '16px',
          }}
        >
          {GRAMMAR_STUDY_GUIDES.map((item) => {
            const isRead = readSet.has(item.section);
            return (
              <article
                key={item.section}
                style={{
                  borderTop: `2px solid ${isRead ? 'var(--accent-lime)' : 'var(--border-control)'}`,
                  paddingTop: '12px',
                  paddingBottom: '12px',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div className="row-between" style={{ gap: '6px' }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.72rem',
                      color: 'var(--accent-orange-text)',
                    }}
                  >
                    SECTION {item.romanIndex} · {item.readTime}
                  </span>
                  <span className={`status-tag ${isRead ? 'status-tag-passed' : 'status-tag-neutral'}`}>
                    {isRead ? 'Read' : 'Guide Ready'}
                  </span>
                </div>
                <h3 style={{ fontSize: '1.08rem', margin: 0 }}>{item.section}</h3>
                <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0, lineHeight: 1.5 }}>
                  {item.tagline}
                </p>
                <p style={{ fontSize: '0.82rem', margin: 0, lineHeight: 1.48, color: 'var(--text-primary)' }}>
                  {item.thesis}
                </p>
                <div style={{ marginTop: 'auto', paddingTop: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('click');
                      onSelectSection(item.section);
                    }}
                  >
                    Open {item.section}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
