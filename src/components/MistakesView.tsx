import { useMemo, useState } from 'react';
import { playSound } from '../domain/soundFx';
import { getMistakeTopic, resolveTopicResources, topicKey } from '../domain/topics';
import { parseYouTubeUrl } from '../domain/youtube';
import type {
  ActiveSkill,
  MistakeRecord,
  Question,
  TopicMaterial,
} from '../types/domain';

interface MistakesViewProps {
  mistakes: MistakeRecord[];
  bank: Question[];
  topicMaterials: TopicMaterial[];
  searchQuery?: string;
  onPracticeTopic: (topic: string) => void;
  onOpenPracticeAgain: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function MistakesView({
  mistakes,
  bank,
  topicMaterials,
  searchQuery = '',
  onPracticeTopic,
  onOpenPracticeAgain,
}: MistakesViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'unresolved' | 'cleared'>('all');
  const [skillFilter, setSkillFilter] = useState<'all' | ActiveSkill>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');

  const unresolvedCount = mistakes.filter((m) => m.status === 'unresolved').length;
  const clearedCount = mistakes.filter((m) => m.status === 'cleared').length;
  const normalizedQuery = searchQuery.trim().toLowerCase();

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="panel-card scroll-reveal">
        <div className="section-header-row">
          <div>
            <h1>Mistake Vault &amp; Concept Review</h1>
            <p className="muted-copy">
              Review your incorrect answers alongside the correct solution, underlying concept, and study materials to improve.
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
              onChange={(e) => setSkillFilter(e.target.value as 'all' | ActiveSkill)}
            >
              <option value="all">All 4 Skills</option>
              <option value="grammar">Grammar</option>
              <option value="vocabulary">Vocabulary</option>
              <option value="listening">Listening</option>
              <option value="reading">Reading</option>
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
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-secondary btn-sm"
                            >
                              {link.kind === 'youtube' ? 'Watch Video' : 'Open Material'}
                            </a>
                          </div>
                          {yt && (
                            <details style={{ marginTop: '6px' }}>
                              <summary style={{ cursor: 'pointer', fontSize: '0.82rem', color: 'var(--accent-lime-text)', fontWeight: 600 }}>
                                Play Video Lesson Inline
                              </summary>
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
                            </details>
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

      {filteredMistakes.length === 0 ? (
        <div className="empty-state-box">
          <h3>No Mistakes Match Current Filters</h3>
          <p className="muted-copy">
            {mistakes.length === 0
              ? 'You have zero recorded mistakes so far. Complete an assessment to test your skills across all three sections.'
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
                  <span className="meta-label">Section {mistake.sectionNumber}</span>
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
                      {parsedYt && (
                        <a
                          href={parsedYt.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          Open YouTube Video
                        </a>
                      )}
                    </div>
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
                  <span style={{ color: 'var(--accent-orange-text)' }}>
                    <strong>Your Answer (Incorrect):</strong>{' '}
                    {mistake.lastWrongIndex === -1
                      ? 'Skipped (no option selected)'
                      : mistake.lastWrongIndex >= 0 &&
                          mistake.lastWrongIndex < mistake.options.length &&
                          mistake.options[mistake.lastWrongIndex] !== undefined
                        ? `${OPTION_LETTERS[mistake.lastWrongIndex]}. ${mistake.options[mistake.lastWrongIndex]}`
                        : 'Recorded incorrect option'}
                  </span>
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
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {topicResources.links.map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          {link.kind === 'youtube' ? `Watch: ${link.title}` : `Study: ${link.title}`}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
