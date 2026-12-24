import { useMemo, useState } from 'react';
import { getMistakeWrongSelections } from '../domain/actions';
import {
  ALL_SKILLS,
  getSkillLabel,
  type UnifiedSkillCardReport,
} from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { getMistakeTopic, resolveTopicResources, topicKey } from '../domain/topics';
import { parseYouTubeUrl } from '../domain/youtube';
import type {
  AllSkill,
  MistakeRecord,
  Question,
  SpeakingAttempt,
  TopicMaterial,
  WritingSubmission,
} from '../types/domain';
import {
  getLifeSkillSectionsByCategory,
  LIFE_SKILL_CATEGORIES,
} from '../data/lifeSkills';
import { LifeSkillCategoryIcon, SkillIcon } from './Icons';

interface MistakesViewProps {
  mistakes: MistakeRecord[];
  bank: Question[];
  topicMaterials: TopicMaterial[];
  skillCards?: UnifiedSkillCardReport[];
  writingSubmissions?: WritingSubmission[];
  speakingAttempts?: SpeakingAttempt[];
  searchQuery?: string;
  onPracticeTopic: (topic: string) => void;
  onOpenPracticeAgain: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function MistakesView({
  mistakes,
  bank,
  topicMaterials,
  skillCards,
  writingSubmissions = [],
  speakingAttempts = [],
  searchQuery = '',
  onPracticeTopic,
  onOpenPracticeAgain,
}: MistakesViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'unresolved' | 'cleared'>('all');
  const [skillFilter, setSkillFilter] = useState<'all' | AllSkill>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');

  const unresolvedCount = mistakes.filter((m) => m.status === 'unresolved').length;
  const clearedCount = mistakes.filter((m) => m.status === 'cleared').length;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const writingIssues = useMemo(
    () => writingSubmissions.filter((s) => Boolean(s.authorship?.flagged)),
    [writingSubmissions],
  );
  const speakingIssues = useMemo(
    () =>
      speakingAttempts.filter(
        (a) => Boolean(a.authorship?.flagged) || (a.accuracyPercent !== null && a.accuracyPercent < 50),
      ),
    [speakingAttempts],
  );

  const sixSkillCards = useMemo(() => {
    if (skillCards && skillCards.length === 6) return skillCards;
    return ALL_SKILLS.map((skill) => ({
      skill,
      label: getSkillLabel(skill),
      formatLabel: '',
      level: 1 as const,
      maxLevel: 3 as const,
      tierName: 'Foundation',
      levelCompletionPercent: 0,
      levelCompletedCount: 0,
      levelTotalCount: 0,
      completionPercent: 0,
      completedCount: 0,
      totalCount: 0,
      stageSummary: '',
      metrics: [],
      unresolvedMistakes: mistakes.filter((m) => m.skill === skill && m.status === 'unresolved').length,
      statusNote: '',
      actionLabel: '',
      metaSummary: '',
    }));
  }, [skillCards, mistakes]);

  const availableTopics = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of mistakes) {
      const t = getMistakeTopic(m);
      const k = topicKey(t);
      if (k && !map.has(k)) map.set(k, t);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [mistakes]);

  const filteredMistakes = useMemo(() => {
    if (skillFilter === 'writing' || skillFilter === 'speaking') return [];
    return mistakes.filter((m) => {
      const mTopic = getMistakeTopic(m);
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (skillFilter !== 'all' && m.skill !== skillFilter) return false;
      if (topicFilter !== 'all' && topicKey(mTopic) !== topicKey(topicFilter)) return false;
      if (normalizedQuery) {
        const haystack = `${m.prompt} ${m.assignmentTitle} ${m.skill} ${mTopic} ${m.studyNote ?? ''} ${m.explanation}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [mistakes, statusFilter, skillFilter, topicFilter, normalizedQuery]);

  const filteredWritingIssues = useMemo(() => {
    if (skillFilter !== 'all' && skillFilter !== 'writing') return [];
    if (statusFilter === 'cleared') return [];
    if (topicFilter !== 'all') return [];
    if (!normalizedQuery) return writingIssues;
    return writingIssues.filter((w) =>
      `${w.topic} ${w.responseText} ${w.authorship?.summary ?? ''}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [writingIssues, skillFilter, statusFilter, topicFilter, normalizedQuery]);

  const filteredSpeakingIssues = useMemo(() => {
    if (skillFilter !== 'all' && skillFilter !== 'speaking') return [];
    if (statusFilter === 'cleared') return [];
    if (topicFilter !== 'all') return [];
    if (!normalizedQuery) return speakingIssues;
    return speakingIssues.filter((s) =>
      `${s.title} ${s.topic} ${s.spokenTranscript} ${s.authorship?.summary ?? ''}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [speakingIssues, skillFilter, statusFilter, topicFilter, normalizedQuery]);

  const topicStudyGroups = useMemo(() => {
    const groups = new Map<
      string,
      { topic: string; pending: MistakeRecord[]; cleared: MistakeRecord[] }
    >();
    const hasNarrowingFilter =
      skillFilter !== 'all' ||
      topicFilter !== 'all' ||
      normalizedQuery.length > 0;
    const sourceList =
      filteredMistakes.length > 0
        ? filteredMistakes
        : statusFilter === 'unresolved' && unresolvedCount === 0 && !hasNarrowingFilter
          ? mistakes
          : [];
    for (const m of sourceList) {
      const t = getMistakeTopic(m);
      const k = topicKey(t);
      const bucket = groups.get(k) ?? { topic: t, pending: [], cleared: [] };
      if (m.status === 'unresolved') bucket.pending.push(m);
      else bucket.cleared.push(m);
      groups.set(k, bucket);
    }
    return Array.from(groups.values())
      .map((g) => ({
        ...g,
        resources: resolveTopicResources(g.topic, { bank, topicMaterials }, mistakes),
      }))
      .sort((a, b) => b.pending.length - a.pending.length || a.topic.localeCompare(b.topic));
  }, [
    filteredMistakes,
    mistakes,
    bank,
    topicMaterials,
    statusFilter,
    unresolvedCount,
    skillFilter,
    topicFilter,
    normalizedQuery,
  ]);

  const hasAnyVisibleWrongItems =
    filteredMistakes.length > 0 ||
    filteredWritingIssues.length > 0 ||
    filteredSpeakingIssues.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="panel-card scroll-reveal">
        <div className="section-header-row">
          <div>
            <h1>Mistake Vault &amp; Concept Review</h1>
            <p className="muted-copy">
              Review the questions you did wrong above, then study the topic materials at the bottom to improve across all 6 skills.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            {unresolvedCount > 0 && (
              <button
                type="button"
                className="btn btn-mistake"
                onClick={() => {
                  playSound('click');
                  onOpenPracticeAgain();
                }}
              >
                Practice Again ({unresolvedCount})
              </button>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
            gap: '0.85rem',
            marginTop: '0.5rem',
          }}
        >
          <div className="section-pill-row">
            <span>Pending Practice</span>
            <strong style={{ color: unresolvedCount > 0 ? 'var(--accent-orange-text)' : 'var(--accent-lime-text)' }}>
              {unresolvedCount}
            </strong>
          </div>
          <div className="section-pill-row">
            <span>Cleared History</span>
            <strong style={{ color: 'var(--accent-lime-text)' }}>{clearedCount}</strong>
          </div>
        </div>
      </div>

      <div className="home-skills-split" aria-label="All 6 English skills and 3 Life Skills categories in Mistakes">
        <section className="panel-card stack-md scroll-reveal" aria-label="All 6 skills in Mistakes">
          <div className="section-header-row" style={{ marginBottom: '4px' }}>
            <div>
              <h2>English Communication Skills</h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Select any skill to inspect its pending and cleared mistakes.
              </p>
            </div>
            <span className="meta-label">6 Skills</span>
          </div>
          <div className="skills-grid skills-grid-pairs">
            {sixSkillCards.map((card) => {
              const pendingCount =
                card.skill === 'writing'
                  ? writingIssues.length
                  : card.skill === 'speaking'
                    ? speakingIssues.length
                    : mistakes.filter((m) => m.skill === card.skill && m.status === 'unresolved').length;
              const skillClearedCount =
                card.skill === 'writing' || card.skill === 'speaking'
                  ? 0
                  : mistakes.filter((m) => m.skill === card.skill && m.status === 'cleared').length;
              const isSelected = skillFilter === card.skill;
              return (
                <button
                  key={card.skill}
                  type="button"
                  className={`skill-card ${isSelected ? 'is-selected' : ''}`}
                  aria-pressed={isSelected}
                  style={{
                    textAlign: 'left',
                    cursor: 'pointer',
                    border: isSelected ? '2px solid var(--accent-lime)' : '1px solid var(--border-subtle)',
                    background: isSelected ? 'var(--accent-lime-soft)' : 'var(--bg-card-hover)',
                  }}
                  onClick={() => {
                    playSound('click');
                    setSkillFilter((prev) => (prev === card.skill ? 'all' : card.skill));
                  }}
                >
                  <div className="skill-card-head">
                    <div className="skill-identity">
                      <div className="skill-icon-box">
                        <SkillIcon skill={card.skill} size={18} />
                      </div>
                      <div>
                        <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                          <strong style={{ fontSize: '1.02rem' }}>{card.label}</strong>
                          <span className="status-tag status-tag-neutral">
                            Level {card.level}/{card.maxLevel}
                          </span>
                        </div>
                        <span className="skill-format-tag">Level {card.level}: {card.levelCompletionPercent}%</span>
                      </div>
                    </div>
                  </div>
                  <div className="row-wrap" style={{ gap: '8px', marginTop: 'auto' }}>
                    <span
                      className={`status-tag ${pendingCount > 0 ? 'status-tag-blocked' : 'status-tag-neutral'}`}
                    >
                      Pending: {pendingCount}
                    </span>
                    <span
                      className={`status-tag ${skillClearedCount > 0 ? 'status-tag-passed' : 'status-tag-neutral'}`}
                    >
                      Cleared: {skillClearedCount}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="panel-card stack-md scroll-reveal" aria-label="Life Skills categories in Mistakes">
          <div className="section-header-row" style={{ marginBottom: '4px' }}>
            <div>
              <h2>Life Skills</h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Pending and cleared status across Thinking, Feeling, and Collaborating.
              </p>
            </div>
          </div>
          <div className="home-life-skills-stack">
            {LIFE_SKILL_CATEGORIES.map((cat) => {
              const catSections = getLifeSkillSectionsByCategory(cat.id);
              const catPending = 0;
              const catCleared = 0;
              return (
                <article key={cat.id} className="skill-card">
                  <div className="skill-card-head">
                    <div className="skill-identity">
                      <div className="skill-icon-box">
                        <LifeSkillCategoryIcon category={cat.id} size={18} />
                      </div>
                      <div>
                        <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                          <strong style={{ fontSize: '1.02rem' }}>{cat.label}</strong>
                          <span className="status-tag status-tag-neutral">
                            {catSections.length} Sections
                          </span>
                        </div>
                        <span className="skill-format-tag">Life Skills Category</span>
                      </div>
                    </div>
                  </div>
                  <p className="muted-copy" style={{ fontSize: '0.82rem', margin: 0 }}>
                    {catSections.map((s) => s.label).join(' · ')}
                  </p>
                  <div className="row-wrap" style={{ gap: '8px', marginTop: 'auto' }}>
                    <span className="status-tag status-tag-neutral">Pending: {catPending}</span>
                    <span className="status-tag status-tag-neutral">Cleared: {catCleared}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>

      <div role="search">
        <div className="filter-toolbar" aria-label="Filter mistakes">
          <div className="field-group">
            <label htmlFor="filter-mistake-status">Status</label>
            <select
              id="filter-mistake-status"
              className="field-control"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'unresolved' | 'cleared')}
            >
              <option value="all">All Stored ({mistakes.length})</option>
              <option value="unresolved">Pending Practice ({unresolvedCount})</option>
              <option value="cleared">Cleared History ({clearedCount})</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="filter-mistake-skill">Skill</label>
            <select
              id="filter-mistake-skill"
              className="field-control"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value as 'all' | AllSkill)}
            >
              <option value="all">All 6 Skills</option>
              <option value="grammar">Grammar</option>
              <option value="vocabulary">Vocabulary</option>
              <option value="listening">Listening</option>
              <option value="reading">Reading</option>
              <option value="writing">Writing</option>
              <option value="speaking">Speaking</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="filter-mistake-topic">Topic</label>
            <select
              id="filter-mistake-topic"
              className="field-control"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
            >
              <option value="all">All Topics ({availableTopics.length})</option>
              {availableTopics.map((topicName) => (
                <option key={topicName} value={topicName}>
                  {topicName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Wrong Questions Above */}
      {!hasAnyVisibleWrongItems ? (
        <div className="empty-state-box">
          <h3>
            {skillFilter === 'writing'
              ? 'No Writing Mistakes Recorded'
              : skillFilter === 'speaking'
                ? 'No Speaking Mistakes Recorded'
                : 'No Mistakes Match Current Filters'}
          </h3>
          <p className="muted-copy">
            {skillFilter === 'writing'
              ? 'Flagged or incomplete writing submissions appear here if detected. Keep typing original responses in Writing Practice.'
              : skillFilter === 'speaking'
                ? 'Flagged or low-match (<50%) speaking attempts appear here for review.'
                : mistakes.length === 0
                  ? 'You have zero recorded mistakes so far. Complete an assessment to test your skills across all three levels.'
                  : 'Try switching the status, skill filter, or search query to inspect other items.'}
          </p>
        </div>
      ) : (
        <div className="mistake-list">
          {filteredMistakes.map((mistake) => {
            const parsedYt = mistake.youtube
              ? parseYouTubeUrl(mistake.youtube.url) ??
                (mistake.youtube.videoId
                  ? parseYouTubeUrl(`https://www.youtube.com/watch?v=${mistake.youtube.videoId}`)
                  : null)
              : null;
            const mistakeTopic = getMistakeTopic(mistake);
            const topicResources = resolveTopicResources(
              mistakeTopic,
              { bank, topicMaterials },
              [mistake],
            );
            const rawWrongSelections = getMistakeWrongSelections(mistake);
            const wrongCounts = new Map<number, number>();
            const uniqueWrongSelections: Array<-1 | 0 | 1 | 2 | 3> = [];
            for (const wrongIdx of rawWrongSelections) {
              if (!wrongCounts.has(wrongIdx)) {
                uniqueWrongSelections.push(wrongIdx);
              }
              wrongCounts.set(wrongIdx, (wrongCounts.get(wrongIdx) ?? 0) + 1);
            }
            const formatWrongChoice = (idx: -1 | 0 | 1 | 2 | 3) =>
              idx === -1
                ? 'Skipped (no option selected)'
                : idx >= 0 && idx < mistake.options.length && mistake.options[idx] !== undefined
                  ? `${OPTION_LETTERS[idx]}. ${mistake.options[idx]}`
                  : 'Recorded incorrect option';

            return (
              <article
                key={mistake.id}
                className={`mistake-card scroll-reveal ${mistake.status === 'unresolved' ? 'mistake-card-pending' : ''}`}
              >
                <div className="mistake-meta-strip">
                  <span
                    className={`status-tag ${
                      mistake.status === 'unresolved' ? 'status-tag-blocked' : 'status-tag-passed'
                    }`}
                  >
                    {mistake.status === 'unresolved' ? 'Pending Practice' : 'Cleared'}
                  </span>
                  <span className="meta-label">Topic: {mistakeTopic}</span>
                  <span className="meta-label">Skill: {mistake.skill}</span>
                  <span className="meta-label">{mistake.assignmentTitle}</span>
                  <span className="meta-label">Attempts: {mistake.attemptCount}</span>
                </div>

                {mistake.passage && (
                  <details className="reading-passage-box" style={{ padding: '0.85rem 1rem' }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 700 }}>
                      Reading Passage: {mistake.passage.title} ({mistake.passage.paragraphs.length} paragraphs)
                    </summary>
                    <div style={{ marginTop: '0.75rem' }}>
                      {mistake.passage.paragraphs.map((para, idx) => (
                        <p key={idx} className="passage-paragraph" style={{ fontSize: '0.95rem' }}>
                          <span className="paragraph-index">[{idx + 1}]</span>
                          {para}
                        </p>
                      ))}
                    </div>
                  </details>
                )}

                {mistake.youtube && (
                  <div className="youtube-box" style={{ padding: '0.75rem 0.95rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                      <strong>
                        Listening Clip: {mistake.youtube.title} ({mistake.youtube.channel})
                      </strong>
                    </div>
                    {parsedYt && (
                      <div className="youtube-frame-wrap" style={{ marginTop: '8px' }}>
                        <iframe
                          src={parsedYt.embedUrl}
                          title={`Listening lesson: ${mistake.youtube.title}`}
                          loading="lazy"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                    )}
                  </div>
                )}

                <h3 style={{ fontSize: '1.08rem' }}>{mistake.prompt}</h3>

                <div
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--radius-control)',
                    background: 'var(--bg-pill)',
                    fontSize: '0.9rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  {uniqueWrongSelections.length <= 1 ? (
                    <span style={{ color: 'var(--accent-orange-text)' }}>
                      <strong>Your Answer (Incorrect):</strong>{' '}
                      {formatWrongChoice(uniqueWrongSelections[0] ?? mistake.lastWrongIndex)}
                      {(wrongCounts.get(uniqueWrongSelections[0] ?? mistake.lastWrongIndex) ?? 1) > 1
                        ? ` (${wrongCounts.get(uniqueWrongSelections[0] ?? mistake.lastWrongIndex)}x)`
                        : ''}
                    </span>
                  ) : (
                    <div
                      style={{
                        color: 'var(--accent-orange-text)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <strong>
                        Your Wrong Answers ({uniqueWrongSelections.length} options selected):
                      </strong>
                      <ul
                        style={{
                          margin: 0,
                          paddingLeft: '1.25rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '2px',
                        }}
                      >
                        {uniqueWrongSelections.map((wrongIdx) => {
                          const times = wrongCounts.get(wrongIdx) ?? 1;
                          return (
                            <li key={wrongIdx}>
                              {formatWrongChoice(wrongIdx)}
                              {times > 1 ? ` (${times}x)` : ''}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  <span style={{ color: 'var(--accent-lime-text)' }}>
                    <strong>Correct Answer:</strong>{' '}
                    {OPTION_LETTERS[mistake.correctIndex]}. {mistake.options[mistake.correctIndex]}
                  </span>
                  <span>
                    <strong>Logic / Concept:</strong> {mistake.explanation}
                  </span>
                </div>

                <div className="topic-notes-box" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <strong>Material to Improve ({mistakeTopic}):</strong>
                  {topicResources.studyNotes.length > 0 ? (
                    <span style={{ fontSize: '0.88rem' }}>{topicResources.studyNotes.join(' ')}</span>
                  ) : (
                    topicResources.links.length === 0 &&
                    topicResources.summary && (
                      <span style={{ fontSize: '0.88rem' }}>{topicResources.summary}</span>
                    )
                  )}
                  {topicResources.links.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {topicResources.links.map((link) => {
                        const linkYt = link.kind === 'youtube' ? parseYouTubeUrl(link.url) : null;
                        if (linkYt) {
                          return (
                            <details key={link.url}>
                              <summary style={{ cursor: 'pointer', fontSize: '0.84rem', color: 'var(--accent-lime-text)', fontWeight: 600 }}>
                                Play Video Lesson: {link.title}
                              </summary>
                              <div className="youtube-frame-wrap" style={{ marginTop: '8px' }}>
                                <iframe
                                  src={linkYt.embedUrl}
                                  title={`Material video: ${link.title}`}
                                  loading="lazy"
                                  referrerPolicy="strict-origin-when-cross-origin"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                  allowFullScreen
                                />
                              </div>
                            </details>
                          );
                        }
                        return (
                          <a
                            key={link.url}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                            style={{ width: 'fit-content' }}
                          >
                            Study: {link.title}
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {filteredWritingIssues.map((sub) => (
            <article key={sub.id} className="mistake-card scroll-reveal mistake-card-pending">
              <div className="mistake-meta-strip">
                <span className="status-tag status-tag-blocked">Integrity Flagged</span>
                <span className="meta-label">Skill: writing</span>
                <span className="meta-label">Topic: {sub.topic}</span>
                <span className="meta-label">{sub.wordCount} words</span>
              </div>
              <h3 style={{ fontSize: '1.08rem' }}>{sub.topic}</h3>
              <p className="muted-copy" style={{ fontSize: '0.88rem' }}>
                {sub.authorship?.summary ?? 'Submission flagged for review. Type your response word by word.'}
              </p>
              {sub.teacherFeedback && (
                <div className="topic-notes-box">
                  <strong>Teacher Feedback:</strong> {sub.teacherFeedback}
                </div>
              )}
            </article>
          ))}

          {filteredSpeakingIssues.map((att) => (
            <article key={att.id} className="mistake-card scroll-reveal mistake-card-pending">
              <div className="mistake-meta-strip">
                <span className="status-tag status-tag-blocked">
                  {att.authorship?.flagged ? 'Integrity Flagged' : `${att.accuracyPercent ?? 0}% Match (<50%)`}
                </span>
                <span className="meta-label">Skill: speaking</span>
                <span className="meta-label">Topic: {att.topic}</span>
              </div>
              <h3 style={{ fontSize: '1.08rem' }}>{att.title}</h3>
              <p className="muted-copy" style={{ fontSize: '0.88rem' }}>
                {att.authorship?.flagged
                  ? att.authorship.summary
                  : `Word match was ${att.accuracyPercent ?? 0}%. Practice reading the paragraph aloud slowly and clearly to reach 50%+ match.`}
              </p>
              {att.teacherFeedback && (
                <div className="topic-notes-box">
                  <strong>Teacher Feedback:</strong> {att.teacherFeedback}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Study Material at the Bottom */}
      {mistakes.length > 0 && topicStudyGroups.length > 0 && (
        <section className="panel-card scroll-reveal" aria-labelledby="topic-study-hub-heading">
          <div className="section-header-row" style={{ marginBottom: '12px' }}>
            <div>
              <h2 id="topic-study-hub-heading">Practice &amp; Study Material by Mistake Topic</h2>
              <p className="muted-copy">
                Review attached YouTube videos, study links, and notes for the topics where you made mistakes, then launch targeted practice questions.
              </p>
            </div>
          </div>

          <div className="topic-hub-grid">
            {topicStudyGroups.map((group) => (
              <article key={group.topic} className="topic-study-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
                  <h3>{group.topic}</h3>
                  <span
                    className={`status-tag ${group.pending.length > 0 ? 'status-tag-blocked' : 'status-tag-passed'}`}
                  >
                    {group.pending.length > 0
                      ? `${group.pending.length} pending`
                      : `${group.cleared.length} cleared`}
                  </span>
                </div>

                {group.resources.summary && (
                  <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                    {group.resources.summary}
                  </p>
                )}

                {group.resources.studyNotes.length > 0 && (
                  <div className="topic-notes-box">
                    <strong>Study Notes:</strong>{' '}
                    <span>{group.resources.studyNotes.join(' ')}</span>
                  </div>
                )}

                {group.resources.links.length > 0 && (
                  <div className="study-links-list">
                    {group.resources.links.map((link) => {
                      const yt = link.kind === 'youtube' ? parseYouTubeUrl(link.url) : null;
                      return (
                        <div key={link.url} className="study-link-item">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.85rem' }}>
                              <strong>{link.kind === 'youtube' ? 'YouTube:' : 'Material:'}</strong>{' '}
                              {link.title}
                              {link.channelOrSource ? ` (${link.channelOrSource})` : ''}
                            </span>
                            {!yt && (
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-secondary btn-sm"
                              >
                                Open Material
                              </a>
                            )}
                          </div>
                          {yt && (
                            <div className="youtube-frame-wrap" style={{ marginTop: '8px' }}>
                              <iframe
                                src={yt.embedUrl}
                                title={`Topic lesson: ${link.title}`}
                                loading="lazy"
                                referrerPolicy="strict-origin-when-cross-origin"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                allowFullScreen
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: 'auto' }}>
                  {group.resources.bankQuestions.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        playSound('start');
                        onPracticeTopic(group.topic);
                      }}
                    >
                      Practice Topic ({group.resources.bankQuestions.length} Qs)
                    </button>
                  )}
                  {group.pending.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-mistake btn-sm"
                      onClick={() => {
                        playSound('click');
                        onOpenPracticeAgain();
                      }}
                    >
                      Practice Again ({group.pending.length})
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
