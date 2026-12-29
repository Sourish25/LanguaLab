import { useMemo, useState } from 'react';
import {
  WRITING_CRAFT_GUIDES,
  WRITING_SECTION_GUIDES,
  getWritingSectionGuide,
  type PhrasePurpose,
  type WritingSectionTitle,
} from '../data/writingStudyGuides';
import { playSound } from '../domain/soundFx';
import { ArrowLeftIcon, SkillIcon, StudyIcon } from './Icons';

const READ_STORAGE_KEY = 'clsl:writing-study:read:v1';
const CHECKLIST_STORAGE_KEY = 'clsl:writing-study:checklist:v1';

const PHRASE_FILTERS: readonly ('All' | PhrasePurpose)[] = [
  'All',
  'Opening',
  'Developing',
  'Contrasting',
  'Closing',
];

const CRAFT_FILTERS: readonly ('All' | 'Planning' | 'Drafting' | 'Revision' | 'Integrity')[] = [
  'All',
  'Planning',
  'Drafting',
  'Revision',
  'Integrity',
];

function loadStringList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveStringList(key: string, list: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors.
  }
}

export interface WritingStudyGuideViewProps {
  selectedSection: string | null;
  onSelectSection: (section: WritingSectionTitle | null) => void;
  onBackToAllSkills: () => void;
  onBackToHome: () => void;
}

export function WritingStudyGuideView({
  selectedSection,
  onSelectSection,
  onBackToAllSkills,
  onBackToHome,
}: WritingStudyGuideViewProps) {
  const [readList, setReadList] = useState<string[]>(() => loadStringList(READ_STORAGE_KEY));
  const [checkedItems, setCheckedItems] = useState<string[]>(() =>
    loadStringList(CHECKLIST_STORAGE_KEY),
  );
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [phraseFilter, setPhraseFilter] = useState<'All' | PhrasePurpose>('All');
  const [craftFilter, setCraftFilter] = useState<
    'All' | 'Planning' | 'Drafting' | 'Revision' | 'Integrity'
  >('All');
  const [expandedCraftId, setExpandedCraftId] = useState<string | null>(
    WRITING_CRAFT_GUIDES[0]?.id ?? null,
  );

  const readSet = useMemo(() => new Set(readList), [readList]);
  const checkedSet = useMemo(() => new Set(checkedItems), [checkedItems]);
  const guide = selectedSection ? getWritingSectionGuide(selectedSection) : null;

  const markRead = (sec: string) => {
    playSound('success');
    setReadList((prev) => {
      if (prev.includes(sec)) return prev;
      const next = [...prev, sec];
      saveStringList(READ_STORAGE_KEY, next);
      return next;
    });
  };

  const toggleChecklist = (itemKey: string) => {
    playSound('click');
    setCheckedItems((prev) => {
      const next = prev.includes(itemKey) ? prev.filter((k) => k !== itemKey) : [...prev, itemKey];
      saveStringList(CHECKLIST_STORAGE_KEY, next);
      return next;
    });
  };

  // ---- OPENED WRITING SECTION GUIDE ----
  if (guide) {
    const idx = WRITING_SECTION_GUIDES.findIndex((g) => g.section === guide.section);
    const prevGuide = idx > 0 ? WRITING_SECTION_GUIDES[idx - 1] : null;
    const nextGuide = idx < WRITING_SECTION_GUIDES.length - 1 ? WRITING_SECTION_GUIDES[idx + 1] : null;
    const isRead = readSet.has(guide.section);
    const filteredPhrases =
      phraseFilter === 'All'
        ? guide.phraseBank
        : guide.phraseBank.filter((p) => p.purpose === phraseFilter);
    const relatedCrafts = WRITING_CRAFT_GUIDES.filter((c) =>
      guide.relatedCraftIds.includes(c.id),
    );
    const completedChecks = guide.checklist.filter((_, i) =>
      checkedSet.has(`${guide.code}-${i}`),
    ).length;

    return (
      <div className="stack-lg">
        <div className="page-header-row">
          <div className="page-title-block">
            <div className="skill-title-row">
              <div className="skill-icon-box">
                <SkillIcon skill="writing" size={18} />
              </div>
              <h1>{guide.section}</h1>
            </div>
            <p className="page-subtitle">
              Writing Workshop · Guide {guide.code} of 6 · {guide.readTime} read
            </p>
          </div>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                setPhraseFilter('All');
                onSelectSection(null);
              }}
            >
              <ArrowLeftIcon size={16} />
              <span>Back to Writing Sections</span>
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

        <section className="panel-card stack-md" aria-label={`${guide.section} writing study guide`}>
          {/* Format quick facts */}
          <div
            style={{
              borderBottom: '2px solid var(--border-control)',
              paddingBottom: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div className="row-wrap" style={{ gap: '8px' }}>
              <span className="status-tag status-tag-passed">Tone: {guide.tone}</span>
              <span className="status-tag status-tag-neutral">Length: {guide.typicalLength}</span>
              <span className="status-tag status-tag-neutral">Audience: {guide.audience}</span>
            </div>
            <div className="stack-sm">
              {guide.overview.map((para, i) => (
                <p
                  key={`${guide.code}-ov-${i}`}
                  className="muted-copy"
                  style={{ fontSize: '0.92rem', lineHeight: 1.65, margin: 0 }}
                >
                  {para}
                </p>
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))',
              gap: '20px',
              alignItems: 'start',
            }}
          >
            {/* Left column: Blueprint, Annotated Model, Weak vs Strong, Phrase Bank */}
            <div className="stack-md">
              <div className="stack-sm">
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
                  Structure Blueprint
                </h2>
                {guide.blueprint.map((step) => (
                  <article
                    key={step.part}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-control)',
                      background: 'var(--bg-card-hover)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <strong style={{ fontSize: '0.94rem', color: 'var(--accent-lime-text)' }}>
                      {step.part}
                    </strong>
                    <span style={{ fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                      {step.goal}
                    </span>
                    <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
                      Tip: {step.tip}
                    </span>
                  </article>
                ))}
              </div>

              <div className="stack-sm">
                <h2
                  style={{
                    fontSize: '1.08rem',
                    margin: 0,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    borderTop: '2px solid var(--border-control)',
                    paddingTop: '10px',
                  }}
                >
                  Annotated Model: {guide.annotatedModel.title}
                </h2>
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
                  {guide.annotatedModel.segments.map((seg) => (
                    <div
                      key={seg.label}
                      style={{
                        borderLeft: '3px solid var(--accent-lime)',
                        paddingLeft: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.72rem',
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                          color: 'var(--accent-lime-text)',
                          fontWeight: 700,
                        }}
                      >
                        {seg.label}
                      </span>
                      <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.6, color: 'var(--text-primary)' }}>
                        {seg.text}
                      </p>
                      <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                        Why it works: {seg.annotation}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="stack-sm">
                <h2
                  style={{
                    fontSize: '1.08rem',
                    margin: 0,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    borderTop: '2px solid var(--accent-orange)',
                    paddingTop: '10px',
                  }}
                >
                  Weak vs Strong Comparisons
                </h2>
                {guide.weakVsStrong.map((pair) => (
                  <article key={pair.label} className="stack-sm">
                    <strong style={{ fontSize: '0.92rem' }}>{pair.label}</strong>
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-control)',
                        background: 'var(--accent-orange-soft)',
                        border: '1px solid var(--accent-orange)',
                        fontSize: '0.84rem',
                      }}
                    >
                      <strong style={{ color: 'var(--accent-orange-text)' }}>Weak: </strong>
                      <span>{pair.weak}</span>
                    </div>
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-control)',
                        background: 'var(--accent-lime-soft)',
                        border: '1px solid var(--accent-lime)',
                        fontSize: '0.84rem',
                      }}
                    >
                      <strong style={{ color: 'var(--accent-lime-text)' }}>Strong: </strong>
                      <span>{pair.strong}</span>
                    </div>
                    <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
                      {pair.why}
                    </span>
                  </article>
                ))}
              </div>

              <div className="stack-sm">
                <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '1.04rem', margin: 0 }}>Useful Phrase Bank</h2>
                  <div className="row-wrap" style={{ gap: '6px' }} role="group" aria-label="Filter phrases by purpose">
                    {PHRASE_FILTERS.map((pf) => (
                      <button
                        key={pf}
                        type="button"
                        className={`btn btn-sm ${phraseFilter === pf ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => {
                          playSound('click');
                          setPhraseFilter(pf);
                        }}
                      >
                        {pf}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="stack-sm" style={{ gap: '6px' }}>
                  {filteredPhrases.map((entry) => (
                    <div
                      key={`${entry.purpose}-${entry.phrase}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '10px',
                        flexWrap: 'wrap',
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-control)',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        fontSize: '0.84rem',
                      }}
                    >
                      <span>{entry.phrase}</span>
                      <span className="status-tag status-tag-neutral">{entry.purpose}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right sidebar: Revision Checklist, Related Craft Guides, Self-Check */}
            <aside className="stack-md" aria-label={`${guide.section} checklist and self-check`}>
              <div
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-tile)',
                  background: 'var(--bg-pill)',
                  border: '1px solid var(--border-subtle)',
                  borderTop: '2px solid var(--accent-lime)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div className="row-between" style={{ gap: '8px' }}>
                  <h2 style={{ fontSize: '1rem', margin: 0 }}>Revision Checklist</h2>
                  <span className="status-tag status-tag-passed">
                    {completedChecks}/{guide.checklist.length}
                  </span>
                </div>
                <div className="stack-sm" style={{ gap: '8px' }}>
                  {guide.checklist.map((item, i) => {
                    const key = `${guide.code}-${i}`;
                    const checked = checkedSet.has(key);
                    return (
                      <label
                        key={key}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '8px',
                          fontSize: '0.85rem',
                          lineHeight: 1.45,
                          cursor: 'pointer',
                          color: checked ? 'var(--accent-lime-text)' : 'var(--text-primary)',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleChecklist(key)}
                          style={{ marginTop: '3px', accentColor: '#B8F25A' }}
                        />
                        <span>{item}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {relatedCrafts.length > 0 && (
                <div
                  style={{
                    padding: '14px',
                    borderRadius: 'var(--radius-tile)',
                    background: 'var(--bg-pill)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <strong style={{ fontSize: '0.94rem' }}>Related Craft Handbooks</strong>
                  {relatedCrafts.map((craft) => (
                    <div
                      key={craft.id}
                      style={{
                        padding: '10px',
                        borderRadius: 'var(--radius-control)',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <strong style={{ fontSize: '0.86rem' }}>{craft.title}</strong>
                      <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
                        {craft.takeaway}
                      </span>
                    </div>
                  ))}
                </div>
              )}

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
                          {right ? 'Correct: ' : 'Check guide: '}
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
                  setPhraseFilter('All');
                  onSelectSection(prevGuide.section);
                }}
              >
                Prev: {prevGuide.code}. {prevGuide.section}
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
                  setPhraseFilter('All');
                  onSelectSection(nextGuide.section);
                }}
              >
                Next: {nextGuide.code}. {nextGuide.section}
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  // ---- WRITING WORKSHOP INDEX (6 Sections + Core Craft Toolkit) ----
  const visibleCraftGuides =
    craftFilter === 'All'
      ? WRITING_CRAFT_GUIDES
      : WRITING_CRAFT_GUIDES.filter((c) => c.category === craftFilter);

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="skill-title-row">
            <div className="skill-icon-box">
              <SkillIcon skill="writing" size={18} />
            </div>
            <h1>Writing Study Resources</h1>
          </div>
          <p className="page-subtitle">
            Structured blueprints, annotated models, revision checklists, and core craft handbooks for all 6 Writing sections.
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

      {/* Section Guides Index */}
      <section className="panel-card stack-md" aria-label="Writing Workshop format guides">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--accent-lime-text)',
              }}
            >
              CLSL Writing Workshop · 6 Formats
            </span>
            <h2 style={{ fontSize: '1.35rem', margin: '4px 0 0' }}>
              Format Blueprints &amp; Annotated Models
            </h2>
          </div>
          <span className="status-tag status-tag-passed">
            Read: {readList.length}/6
          </span>
        </div>

        <div className="skills-grid">
          {WRITING_SECTION_GUIDES.map((item) => {
            const isRead = readSet.has(item.section);
            const doneChecks = item.checklist.filter((_, i) =>
              checkedSet.has(`${item.code}-${i}`),
            ).length;
            return (
              <article key={item.section} className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <StudyIcon size={16} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.02rem', margin: 0 }}>{item.section}</h3>
                      <span className="skill-format-tag">
                        {item.code} · {item.readTime} · {item.typicalLength}
                      </span>
                    </div>
                  </div>
                  <span className={`status-tag ${isRead ? 'status-tag-passed' : 'status-tag-neutral'}`}>
                    {isRead ? 'Read' : `${doneChecks}/${item.checklist.length} Checked`}
                  </span>
                </div>
                <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0, lineHeight: 1.5 }}>
                  {item.tagline}
                </p>
                <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                  Tone: {item.tone}
                </span>
                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('click');
                      setPhraseFilter('All');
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

      {/* Core Craft Toolkit (inspired by university writing-center handbooks) */}
      <section className="panel-card stack-md" aria-label="Core Writing Craft Toolkit">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--accent-orange-text)',
              }}
            >
              Craft Toolkit · Cross-Format Handbooks
            </span>
            <h2 style={{ fontSize: '1.25rem', margin: '4px 0 0' }}>
              Core Writing Skills
            </h2>
          </div>
          <div className="row-wrap" style={{ gap: '6px' }} role="group" aria-label="Filter craft handbooks">
            {CRAFT_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`btn btn-sm ${craftFilter === cat ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  playSound('click');
                  setCraftFilter(cat);
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="stack-sm">
          {visibleCraftGuides.map((craft) => {
            const open = expandedCraftId === craft.id;
            return (
              <article
                key={craft.id}
                style={{
                  borderRadius: 'var(--radius-tile)',
                  background: 'var(--bg-pill)',
                  border: `1px solid ${open ? 'var(--accent-lime)' : 'var(--border-subtle)'}`,
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div className="row-between" style={{ gap: '10px', flexWrap: 'wrap' }}>
                  <div>
                    <div className="row-wrap" style={{ gap: '6px', marginBottom: '4px' }}>
                      <span className="status-tag status-tag-neutral">{craft.category}</span>
                      <span className="meta-label">{craft.readTime} read</span>
                    </div>
                    <h3 style={{ margin: 0, fontSize: '1.02rem' }}>{craft.title}</h3>
                    <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.84rem' }}>
                      {craft.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm ${open ? 'btn-secondary' : 'btn-primary'}`}
                    onClick={() => {
                      playSound('click');
                      setExpandedCraftId(open ? null : craft.id);
                    }}
                  >
                    {open ? 'Hide Guide' : 'Open Guide'}
                  </button>
                </div>

                {open && (
                  <div
                    className="stack-sm"
                    style={{ paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}
                  >
                    <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '0.86rem', lineHeight: 1.6 }}>
                      {craft.steps.map((step, i) => (
                        <li key={`${craft.id}-st-${i}`}>{step}</li>
                      ))}
                    </ol>
                    <div className="responsive-two-col" style={{ gap: '8px' }}>
                      <div
                        style={{
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-control)',
                          background: 'var(--accent-orange-soft)',
                          border: '1px solid var(--accent-orange)',
                          fontSize: '0.82rem',
                        }}
                      >
                        <strong style={{ color: 'var(--accent-orange-text)' }}>Weak: </strong>
                        <span>{craft.weakExample}</span>
                      </div>
                      <div
                        style={{
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-control)',
                          background: 'var(--accent-lime-soft)',
                          border: '1px solid var(--accent-lime)',
                          fontSize: '0.82rem',
                        }}
                      >
                        <strong style={{ color: 'var(--accent-lime-text)' }}>Strong: </strong>
                        <span>{craft.strongExample}</span>
                      </div>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--accent-lime-text)' }}>
                      <strong>Key Takeaway:</strong> {craft.takeaway}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <p className="muted-copy" style={{ margin: 0, fontSize: '0.78rem' }}>
          Workshop structure inspired by university writing-center guide libraries. All text, models, checklists, and self-checks are original CLSL study material.
        </p>
      </section>
    </div>
  );
}
