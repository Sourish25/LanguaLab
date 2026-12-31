import { useMemo, useState } from 'react';
import {
  WRITING_CRAFT_GUIDES,
  WRITING_SECTION_GUIDES,
  getWritingSectionGuide,
  type PhrasePurpose,
  type WritingSectionTitle,
} from '../data/writingStudyGuides';
import { playSound } from '../domain/soundFx';
import { ArrowLeftIcon, SkillIcon } from './Icons';
import { StudyResourceLinks } from './StudyResourceLinks';

const READ_STORAGE_KEY = 'clsl:writing-study:read:v1';
const CHECKLIST_STORAGE_KEY = 'clsl:writing-study:checklist:v1';

type IndexTab = 'formats' | 'craft';
type GuideTab = 'overview' | 'model' | 'examples' | 'checklist' | 'quiz';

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

const GUIDE_TABS: readonly { id: GuideTab; label: string }[] = [
  { id: 'overview', label: 'Overview & Structure' },
  { id: 'model', label: 'Sample Model' },
  { id: 'examples', label: 'Examples & Phrases' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'quiz', label: 'Self-Check' },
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
  const [indexTab, setIndexTab] = useState<IndexTab>('formats');
  const [guideTab, setGuideTab] = useState<GuideTab>('overview');
  const [phraseFilter, setPhraseFilter] = useState<'All' | PhrasePurpose>('All');
  const [craftFilter, setCraftFilter] = useState<
    'All' | 'Planning' | 'Drafting' | 'Revision' | 'Integrity'
  >('All');
  const [expandedCraftId, setExpandedCraftId] = useState<string | null>(null);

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

  const switchSection = (section: WritingSectionTitle | null) => {
    setPhraseFilter('All');
    setGuideTab('overview');
    onSelectSection(section);
  };

  // ---- OPENED WRITING SECTION GUIDE (Clean single-column, one tab at a time) ----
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
              {guide.readTime} read · {guide.typicalLength} · {guide.tone}
            </p>
          </div>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                switchSection(null);
              }}
            >
              <ArrowLeftIcon size={16} />
              <span>All Formats</span>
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

        <section
          className="panel-card stack-lg"
          aria-label={`${guide.section} writing study guide`}
          style={{ maxWidth: '820px', width: '100%' }}
        >
          {/* Simple 5-tab bar */}
          <div
            role="tablist"
            aria-label={`${guide.section} study sections`}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              paddingBottom: '14px',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            {GUIDE_TABS.map((tab) => {
              const active = guideTab === tab.id;
              const suffix =
                tab.id === 'checklist' ? ` (${completedChecks}/${guide.checklist.length})` : '';
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    playSound('click');
                    setGuideTab(tab.id);
                  }}
                >
                  {tab.label}
                  {suffix}
                </button>
              );
            })}
          </div>

          {/* TAB 1: Overview & Structure */}
          {guideTab === 'overview' && (
            <div className="stack-lg">
              <div className="stack-sm">
                <p className="muted-copy" style={{ margin: 0, fontSize: '0.84rem' }}>
                  Audience: {guide.audience}
                </p>
                {guide.overview.map((para, i) => (
                  <p
                    key={`${guide.code}-ov-${i}`}
                    style={{
                      margin: 0,
                      fontSize: '0.96rem',
                      lineHeight: 1.72,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {para}
                  </p>
                ))}
              </div>

              <div className="stack-md">
                <h2 style={{ fontSize: '1.12rem', margin: 0 }}>Structure Blueprint</h2>
                <div className="stack-sm">
                  {guide.blueprint.map((step) => (
                    <div
                      key={step.part}
                      style={{
                        padding: '12px 0',
                        borderBottom: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <strong style={{ fontSize: '0.96rem', color: 'var(--accent-lime-text)' }}>
                        {step.part}
                      </strong>
                      <span style={{ fontSize: '0.92rem', lineHeight: 1.55, color: 'var(--text-primary)' }}>
                        {step.goal}
                      </span>
                      <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                        Tip: {step.tip}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Sample Model */}
          {guideTab === 'model' && (
            <div className="stack-md">
              <div>
                <h2 style={{ fontSize: '1.16rem', margin: '0 0 4px' }}>
                  Annotated Model: {guide.annotatedModel.title}
                </h2>
                <p className="muted-copy" style={{ margin: 0, fontSize: '0.86rem' }}>
                  Read each part from top to bottom and note why it works.
                </p>
              </div>
              <div className="stack-md">
                {guide.annotatedModel.segments.map((seg) => (
                  <div
                    key={seg.label}
                    style={{
                      borderLeft: '3px solid var(--accent-lime)',
                      paddingLeft: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.74rem',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: 'var(--accent-lime-text)',
                        fontWeight: 700,
                      }}
                    >
                      {seg.label}
                    </span>
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.98rem',
                        lineHeight: 1.72,
                        color: 'var(--text-primary)',
                      }}
                    >
                      {seg.text}
                    </p>
                    <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                      Why it works: {seg.annotation}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: Examples & Phrases */}
          {guideTab === 'examples' && (
            <div className="stack-lg">
              <div className="stack-md">
                <h2 style={{ fontSize: '1.12rem', margin: 0 }}>Weak vs Strong Comparisons</h2>
                {guide.weakVsStrong.map((pair) => (
                  <article key={pair.label} className="stack-sm">
                    <strong style={{ fontSize: '0.94rem' }}>{pair.label}</strong>
                    <div
                      style={{
                        padding: '10px 14px',
                        borderLeft: '3px solid var(--accent-orange)',
                        background: 'var(--bg-card-hover)',
                        fontSize: '0.9rem',
                        lineHeight: 1.55,
                      }}
                    >
                      <strong style={{ color: 'var(--accent-orange-text)' }}>Weak: </strong>
                      <span>{pair.weak}</span>
                    </div>
                    <div
                      style={{
                        padding: '10px 14px',
                        borderLeft: '3px solid var(--accent-lime)',
                        background: 'var(--bg-card-hover)',
                        fontSize: '0.9rem',
                        lineHeight: 1.55,
                      }}
                    >
                      <strong style={{ color: 'var(--accent-lime-text)' }}>Strong: </strong>
                      <span>{pair.strong}</span>
                    </div>
                    <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                      {pair.why}
                    </span>
                  </article>
                ))}
              </div>

              <div
                className="stack-md"
                style={{ paddingTop: '16px', borderTop: '1px solid var(--border-subtle)' }}
              >
                <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '1.12rem', margin: 0 }}>Useful Phrase Bank</h2>
                  <div
                    className="row-wrap"
                    style={{ gap: '6px' }}
                    role="group"
                    aria-label="Filter phrases by purpose"
                  >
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
                <div className="stack-sm" style={{ gap: '4px' }}>
                  {filteredPhrases.map((entry) => (
                    <div
                      key={`${entry.purpose}-${entry.phrase}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '12px',
                        flexWrap: 'wrap',
                        padding: '10px 0',
                        borderBottom: '1px solid var(--border-subtle)',
                        fontSize: '0.92rem',
                      }}
                    >
                      <span>{entry.phrase}</span>
                      <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
                        {entry.purpose}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Revision Checklist & Related Handbooks */}
          {guideTab === 'checklist' && (
            <div className="stack-lg">
              <div className="stack-md">
                <div className="row-between" style={{ gap: '8px' }}>
                  <h2 style={{ fontSize: '1.12rem', margin: 0 }}>Revision Checklist</h2>
                  <span className="status-tag status-tag-passed">
                    {completedChecks}/{guide.checklist.length}
                  </span>
                </div>
                <div className="stack-sm" style={{ gap: '12px' }}>
                  {guide.checklist.map((item, i) => {
                    const key = `${guide.code}-${i}`;
                    const checked = checkedSet.has(key);
                    return (
                      <label
                        key={key}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '10px',
                          padding: '10px 0',
                          borderBottom: '1px solid var(--border-subtle)',
                          fontSize: '0.94rem',
                          lineHeight: 1.5,
                          cursor: 'pointer',
                          color: checked ? 'var(--accent-lime-text)' : 'var(--text-primary)',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleChecklist(key)}
                          style={{ marginTop: '4px', accentColor: '#B8F25A' }}
                        />
                        <span>{item}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {relatedCrafts.length > 0 && (
                <div className="stack-sm">
                  <h3 style={{ fontSize: '1rem', margin: 0 }}>Related Craft Handbooks</h3>
                  {relatedCrafts.map((craft) => (
                    <div
                      key={craft.id}
                      style={{
                        padding: '10px 0',
                        borderBottom: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <strong style={{ fontSize: '0.92rem' }}>{craft.title}</strong>
                      <span className="muted-copy" style={{ fontSize: '0.86rem', lineHeight: 1.5 }}>
                        {craft.takeaway}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: Quick Self-Check */}
          {guideTab === 'quiz' && (
            <div className="stack-lg">
              <div className="row-between" style={{ gap: '8px' }}>
                <h2 style={{ fontSize: '1.12rem', margin: 0 }}>Quick Self-Check</h2>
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
                      paddingBottom: '16px',
                      borderBottom:
                        qIdx < guide.selfCheck.length - 1
                          ? '1px solid var(--border-subtle)'
                          : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <p style={{ margin: 0, fontSize: '0.96rem', fontWeight: 600, lineHeight: 1.5 }}>
                      {qIdx + 1}. {item.prompt}
                    </p>
                    <div className="stack-sm" style={{ gap: '8px' }}>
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
                              padding: '10px 14px',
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
                          fontSize: '0.88rem',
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
          )}

          {/* Clean footer: Mark as Read + Prev / Next */}
          <div
            className="row-between"
            style={{
              flexWrap: 'wrap',
              gap: '10px',
              paddingTop: '14px',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div className="row-wrap" style={{ gap: '8px' }}>
              {prevGuide && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    switchSection(prevGuide.section);
                  }}
                >
                  Prev: {prevGuide.code}. {prevGuide.section}
                </button>
              )}
              {nextGuide && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    switchSection(nextGuide.section);
                  }}
                >
                  Next: {nextGuide.code}. {nextGuide.section}
                </button>
              )}
            </div>
            <button
              type="button"
              className={isRead ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm'}
              onClick={() => markRead(guide.section)}
            >
              {isRead ? 'Section Marked as Read' : 'Mark Section as Read'}
            </button>
          </div>
        </section>

        <StudyResourceLinks
          skillId="writing"
          sectionName={guide.section}
          compact
        />
      </div>
    );
  }

  // ---- CLEAN WRITING STUDY INDEX (Simple 2-tab switcher, no wall of text) ----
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
            Pick a format guide or browse core writing skills.
          </p>
        </div>
        <div className="row-wrap" style={{ gap: '8px' }}>
          <span className="status-tag status-tag-passed">
            Read: {readList.length}/6
          </span>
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

      {/* Simple 2-tab switch so students never face 12 stacked cards at once */}
      <div
        role="tablist"
        aria-label="Writing study resource categories"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={indexTab === 'formats'}
          className={`btn btn-sm ${indexTab === 'formats' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => {
            playSound('click');
            setIndexTab('formats');
          }}
        >
          Writing Formats (6)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={indexTab === 'craft'}
          className={`btn btn-sm ${indexTab === 'craft' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => {
            playSound('click');
            setIndexTab('craft');
          }}
        >
          Core Writing Skills (6)
        </button>
      </div>

      {indexTab === 'formats' ? (
        <section className="panel-card stack-md" aria-label="Writing Workshop format guides">
          <div className="skills-grid">
            {WRITING_SECTION_GUIDES.map((item) => {
              const isRead = readSet.has(item.section);
              return (
                <article
                  key={item.section}
                  className="skill-card"
                  style={{ gap: '10px', padding: '18px' }}
                >
                  <div className="row-between" style={{ gap: '8px', alignItems: 'flex-start' }}>
                    <h2 style={{ fontSize: '1.08rem', margin: 0 }}>{item.section}</h2>
                    {isRead ? (
                      <span className="status-tag status-tag-passed">Read</span>
                    ) : (
                      <span className="meta-label">{item.readTime}</span>
                    )}
                  </div>
                  <p className="muted-copy" style={{ fontSize: '0.88rem', margin: 0, lineHeight: 1.55 }}>
                    {item.tagline}
                  </p>
                  <div style={{ marginTop: 'auto', paddingTop: '4px' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        playSound('click');
                        switchSection(item.section);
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
      ) : (
        <section
          className="panel-card stack-md"
          aria-label="Core Writing Craft Toolkit"
          style={{ maxWidth: '820px', width: '100%' }}
        >
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <h2 style={{ fontSize: '1.16rem', margin: 0 }}>Core Writing Skills</h2>
            <div
              className="row-wrap"
              style={{ gap: '6px' }}
              role="group"
              aria-label="Filter craft handbooks"
            >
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

          <div className="stack-sm" style={{ gap: '0' }}>
            {visibleCraftGuides.map((craft) => {
              const open = expandedCraftId === craft.id;
              return (
                <article
                  key={craft.id}
                  style={{
                    padding: '14px 0',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div className="row-between" style={{ gap: '12px', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 260px' }}>
                      <h3 style={{ margin: 0, fontSize: '1rem' }}>{craft.title}</h3>
                      <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.86rem' }}>
                        {craft.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${open ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => {
                        playSound('click');
                        setExpandedCraftId(open ? null : craft.id);
                      }}
                    >
                      {open ? 'Hide' : 'Read'}
                    </button>
                  </div>

                  {open && (
                    <div className="stack-sm" style={{ paddingLeft: '14px', borderLeft: '3px solid var(--accent-lime)' }}>
                      <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '0.9rem', lineHeight: 1.65 }}>
                        {craft.steps.map((step, i) => (
                          <li key={`${craft.id}-st-${i}`}>{step}</li>
                        ))}
                      </ol>
                      <div
                        style={{
                          padding: '8px 12px',
                          borderLeft: '3px solid var(--accent-orange)',
                          background: 'var(--bg-card-hover)',
                          fontSize: '0.86rem',
                        }}
                      >
                        <strong style={{ color: 'var(--accent-orange-text)' }}>Weak: </strong>
                        <span>{craft.weakExample}</span>
                      </div>
                      <div
                        style={{
                          padding: '8px 12px',
                          borderLeft: '3px solid var(--accent-lime)',
                          background: 'var(--bg-card-hover)',
                          fontSize: '0.86rem',
                        }}
                      >
                        <strong style={{ color: 'var(--accent-lime-text)' }}>Strong: </strong>
                        <span>{craft.strongExample}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--accent-lime-text)' }}>
                        <strong>Key Takeaway:</strong> {craft.takeaway}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      <p className="muted-copy" style={{ margin: 0, fontSize: '0.78rem' }}>
        Workshop structure inspired by university writing-center guide libraries. All text, models, checklists, and self-checks are original CLSL study material.
      </p>
    </div>
  );
}
